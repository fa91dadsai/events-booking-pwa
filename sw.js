// App-shell cache so the installed PWA opens without a connection (rule 21).
// Booking data is kept by the app's local store, not by this worker; the rules are in sw-policy.js.
importScripts('./sw-policy.js');
const { SHELL_FILES, cacheStrategy, isStorable, canReuseCachedAsset } = self.EB_SW_POLICY;
// The build replaces the placeholders: a hash of every built file, and the built /assets/ files as
// [url, size in bytes] pairs (the size lets the install reuse an unchanged file from the previous build).
const BUILD_ID = 'a9f7067fb092';
const CACHE_PREFIX = 'events-booking-shell-';
const CACHE = `${CACHE_PREFIX}${BUILD_ID}`;
const BUILT_ASSETS = [["./assets/App-BLCpHWy0.js", 367070], ["./assets/GuestImportSection-Bsf8pmmy.css", 973], ["./assets/PlatformRoot-cb1siwcj.js", 178144], ["./assets/SetupScreen-DgGHPo6J.js", 197272], ["./assets/bookingView-C7tTxlyz.js", 196618], ["./assets/browserBackups-DnT0fZtI.js", 51090], ["./assets/config-CNy9lUXc.js", 792], ["./assets/guest_import_bodies-DpszTyrM.js", 4230], ["./assets/index-2gDNL9t-.js", 6250], ["./assets/index-CyiqvIHU.css", 204210], ["./assets/inviteFlow-uoxZ4qSL.js", 8349], ["./assets/model-CU9RSCno.js", 4494], ["./assets/paymentMethods-DyUl6qgc.js", 4425], ["./assets/pdfMeasure--qNJWvil.js", 1185], ["./assets/pdfPaper-BEwUjP02.js", 2896], ["./assets/pdfSettings-DJF4NRhM.js", 8133], ["./assets/rolldown-runtime-aKtaBQYM.js", 1084], ["./assets/tags-B9mtl-Py.js", 154376], ["./assets/transport-3YFlsGUt.js", 4209], ["./assets/typeof-B5XbjTb1.js", 271], ["./assets/unsavedGuard-B3DsreqL.js", 10885], ["./assets/vendor-dexie-CaEXagPP.js", 97797], ["./assets/vendor-icons-CSKa3lku.js", 34844], ["./assets/vendor-phone-CVLVXCTc.js", 194754], ["./assets/vendor-react-DtbkTs89.js", 189644], ["./assets/vendor-supabase-B9nbruCH.js", 203178], ["./assets/vendor-zod-07f_kCYx.js", 53660], ["./assets/xlsx-VbvCrdQS.js", 7793]];
// Without the shell pages and every built asset the app cannot start offline, so a failed fetch fails the install.
// The shell pages and the optional files always come from the network.
const OPTIONAL = SHELL_FILES.map((file) => `./${file}`);

// This app's own older caches, listed once per install. Any error just means nothing can be reused.
async function openOlderCaches() {
  try {
    const names = (await caches.keys()).filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE);
    const opened = await Promise.all(names.map((name) => caches.open(name).catch(() => null)));
    return opened.filter(Boolean);
  } catch {
    return [];
  }
}

// Copies an unchanged built file from an older cache. Returns false on any miss or error, so the caller downloads it.
async function copyFromOlder(url, size, olderCaches) {
  try {
    for (const older of olderCaches) {
      const cached = await older.match(url, { ignoreVary: true });
      if (!cached) continue;
      // Reading the body consumes it, so the size is measured on a clone and the original is stored.
      const bytes = await cached.clone().arrayBuffer();
      if (!canReuseCachedAsset(cached, bytes.byteLength, size, url)) continue;
      await (await caches.open(CACHE)).put(url, cached);
      return true;
    }
  } catch {
    /* A broken older cache must never fail the install: the file is downloaded instead. */
  }
  return false;
}

async function precache(url, required) {
  try {
    const response = await fetch(url, { cache: 'reload' });
    if (!isStorable(response)) throw new Error(`not storable: ${url}`);
    await (await caches.open(CACHE)).put(url, response);
  } catch (error) {
    if (required) throw error;
  }
}

async function precacheBuiltAsset([url, size], olderCaches) {
  if (!(await copyFromOlder(url, size, olderCaches))) await precache(url, true);
}

// No skipWaiting here: a new worker waits until the page asks (see src/lib/serviceWorker.ts), so an
// open tab never loses the old build's files while it is still lazy-loading them.
self.addEventListener('install', (event) => {
  event.waitUntil(openOlderCaches().then((olderCaches) => Promise.all([
    ...['./', './index.html', './sw-policy.js'].map((url) => precache(url, true)),
    ...BUILT_ASSETS.map((asset) => precacheBuiltAsset(asset, olderCaches)),
    ...OPTIONAL.map((url) => precache(url, false)),
  ])));
});
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  // Only this app's caches: other apps on the same origin keep theirs.
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE).map((k) => caches.delete(k)),
  )));
  self.clients.claim();
});

async function store(request, response) {
  if (isStorable(response)) await (await caches.open(CACHE)).put(request, response.clone());
  return response;
}
async function networkFirst(request) {
  try {
    return await store(request, await fetch(request));
  } catch {
    // Offline: the cached copy, or the app shell for a page that was never cached.
    return (await caches.match(request)) ?? (await caches.match('./index.html')) ?? Response.error();
  }
}
async function cacheFirst(request) {
  return (await caches.match(request)) ?? store(request, await fetch(request));
}

self.addEventListener('fetch', (event) => {
  const strategy = cacheStrategy(event.request, self.location.origin);
  if (strategy === 'bypass') return;
  event.respondWith(strategy === 'cache-first' ? cacheFirst(event.request) : networkFirst(event.request));
});
