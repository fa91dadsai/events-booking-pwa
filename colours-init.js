// TEMPORARY colours switch (EB-COLOUR-VERSION-SWITCH-01): lets the owner compare today's colours with the colours from
// before the colour review (#569) and with four world-standard palettes. "new" = the normal bundle, untouched. "fluent", "carbon",
// "atlassian" and "tailwind" only set <html data-colours>; src/styles/colourPalettes.css reacts to it. "old" = public/colours-before569.css (the old build's CSS plus a
// small shim) is loaded and every other stylesheet in <head> is switched off with media="not all" (not disabled: Vite's lazy CSS
// chunks wait for the load event, which a disabled link never fires). To remove the switch: delete this file, that CSS file, the
// <script> tag in index.html, and the Colours group in the account menu.
// A blocking same-origin script (so a strict script-src 'self' allows it), before first paint. Device-only: stored under eb.colours.
(function () {
  var KEY = 'eb.colours';
  var SHEET_URL = './colours-before569.css';
  var SHEET_ATTR = 'data-colours-sheet';
  var MEDIA_ATTR = 'data-colours-media';
  var MUTED_MEDIA = 'not all';
  var OTHER_SHEETS = 'link[rel~="stylesheet"]:not([data-colours-sheet]), style[data-vite-dev-id]';
  var VERSIONS = ['new', 'old', 'fluent', 'carbon', 'atlassian', 'tailwind'];
  var CHANGE_EVENT = 'eb-colours-change';
  var root = document.documentElement;
  var observer = null;
  var wantOld = false;
  var chosen = 'new';
  var painted = 'new';

  function readStored() {
    try {
      var value = localStorage.getItem(KEY);
      return VERSIONS.indexOf(value) >= 0 ? value : 'new';
    } catch (e) {
      /* Blocked storage: the normal colours. */
      return 'new';
    }
  }

  function store(version) {
    try {
      localStorage.setItem(KEY, version);
    } catch (e) {
      /* Blocked storage: the choice lasts until the page closes. */
    }
  }

  function paint(version) {
    painted = version;
    root.setAttribute('data-colours', version);
  }

  function announce() {
    try {
      window.dispatchEvent(new window.CustomEvent(CHANGE_EVENT));
    } catch (e) {
      /* No events (an old browser or a test): the menu reads the value when it opens. */
    }
  }

  function mute(node) {
    if (!node.hasAttribute(MEDIA_ATTR)) node.setAttribute(MEDIA_ATTR, node.getAttribute('media') || '');
    node.setAttribute('media', MUTED_MEDIA);
  }

  function muteAll() {
    var nodes = document.head.querySelectorAll(OTHER_SHEETS);
    for (var i = 0; i < nodes.length; i++) mute(nodes[i]);
  }

  function restoreAll() {
    var nodes = document.head.querySelectorAll('[' + MEDIA_ATTR + ']');
    for (var i = 0; i < nodes.length; i++) {
      var saved = nodes[i].getAttribute(MEDIA_ATTR);
      if (saved) nodes[i].setAttribute('media', saved);
      else nodes[i].removeAttribute('media');
      nodes[i].removeAttribute(MEDIA_ATTR);
    }
  }

  function removeSheets() {
    var sheets = document.head.querySelectorAll('link[' + SHEET_ATTR + ']');
    for (var i = 0; i < sheets.length; i++) sheets[i].parentNode.removeChild(sheets[i]);
  }

  // The old stylesheet could not load: never leave the app unstyled, go back to the normal colours.
  function fail() {
    wantOld = false;
    chosen = 'new';
    stopObserver();
    restoreAll();
    removeSheets();
    paint('new');
    store('new');
    announce();
  }

  function watchSheet(node) {
    if (node.ebWatched) return;
    node.ebWatched = true;
    node.addEventListener('error', fail);
  }

  function onMutations(records) {
    for (var i = 0; i < records.length; i++) {
      var added = records[i].addedNodes;
      for (var j = 0; j < added.length; j++) {
        var node = added[j];
        if (node.nodeType !== 1) continue;
        if (node.hasAttribute(SHEET_ATTR)) watchSheet(node);
        else if (node.matches(OTHER_SHEETS)) mute(node);
      }
    }
  }

  function startObserver() {
    if (observer || typeof MutationObserver !== 'function') return;
    observer = new MutationObserver(onMutations);
    observer.observe(document.head, { childList: true });
  }

  function stopObserver() {
    if (observer) observer.disconnect();
    observer = null;
  }

  function sweep() {
    if (wantOld && painted === 'old') muteAll();
  }

  function enableOld() {
    var link = document.createElement('link');
    link.setAttribute('rel', 'stylesheet');
    link.setAttribute('href', SHEET_URL);
    link.setAttribute(SHEET_ATTR, '');
    link.addEventListener('load', function () {
      if (!wantOld) return;
      muteAll();
      startObserver();
      paint('old');
    });
    watchSheet(link);
    document.head.appendChild(link);
  }

  function disableOld() {
    stopObserver();
    restoreAll();
    removeSheets();
    paint('new');
  }

  function set(next) {
    if (VERSIONS.indexOf(next) < 0) next = 'new';
    store(next);
    if (next === chosen) return;
    var wanted = next === 'old';
    chosen = next;
    if (wanted !== wantOld) {
      wantOld = wanted;
      if (wanted) enableOld();
      else disableOld();
    }
    if (!wanted) paint(next);
    announce();
  }

  chosen = readStored();
  if (chosen === 'old') {
    wantOld = true;
    // Parser-inserted, so the page waits for it: no flash of the normal colours.
    document.write('<link rel="stylesheet" ' + SHEET_ATTR + ' href="' + SHEET_URL + '">');
    paint('old');
    startObserver();
    document.addEventListener('readystatechange', sweep);
    document.addEventListener('DOMContentLoaded', sweep);
  } else {
    paint(chosen);
  }

  window.EB_COLOURS = {
    get: function () { return chosen; },
    set: set,
  };
})();
