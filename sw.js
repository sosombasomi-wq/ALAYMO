// ALAYMO service worker: works offline after the first visit.
// Bump VERSION whenever you change any file listed in PRECACHE so everyone gets the update.
const VERSION = "alaymo-v2";
const SHELL = VERSION + "-shell";
const RUNTIME = VERSION + "-runtime";

const PRECACHE = [
  "./",
  "index.html",
  "about.html",
  "manifest.json",
  "icon.png",
  "icon-192.png",
  "icon-512.png",
  "am.svg",
  "pg.svg",
  "playgama.svg",
  "bg.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(SHELL).then(cache =>
      // allSettled: one missing file must not break the whole install
      Promise.allSettled(PRECACHE.map(url => cache.add(new Request(url, { cache: "reload" }))))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => !k.startsWith(VERSION)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const cacheable = res => res && (res.ok || res.type === "opaque");

// Show the cached copy right away, refresh it in the background.
const staleWhileRevalidate = async (request, cacheName) => {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const fresh = fetch(request).then(res => {
    if (cacheable(res)) cache.put(request, res.clone());
    return res;
  }).catch(() => cached);
  return cached || fresh;
};

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Pages: try the network first so updates show up, fall back to the cache when offline.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then(res => {
        if (cacheable(res) && url.origin === location.origin) {
          const copy = res.clone();
          caches.open(SHELL).then(c => c.put(req, copy));
        }
        return res;
      }).catch(async () =>
        (await caches.match(req, { ignoreSearch: true })) ||
        (await caches.match("index.html")) ||
        Response.error()
      )
    );
    return;
  }

  // Google Fonts (CSS + font files)
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    event.respondWith(staleWhileRevalidate(req, RUNTIME));
    return;
  }

  // Everything else from this site (images, svg, json...)
  if (url.origin === location.origin) {
    event.respondWith(staleWhileRevalidate(req, SHELL));
  }
  // Other sites (Playgama, games) are never touched.
});
