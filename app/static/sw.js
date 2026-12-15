// Kotozuki's service worker (website only; served at /sw.js so it covers the whole site).
//
// It does one thing: when a page can't be loaded because the device is offline, it shows the
// offline page instead of the browser's error. Everything else goes to the network as usual, so
// nothing is ever served stale: the learner's data lives on the server, and the app needs it.
// The server writes the image's version in place of __VERSION__, so each update installs afresh.
const VERSION = "__VERSION__";
const CACHE = `kotozuki-offline-${VERSION}`;
const OFFLINE = "/static/offline.html";

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.add(new Request(OFFLINE, { cache: "reload" }))));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name !== CACHE) await caches.delete(name);
    }
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  // Only page loads on this site; never the API (sign-in links, downloads), files or other sites.
  if (event.request.mode !== "navigate" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  event.respondWith((async () => {
    try {
      return (await event.preloadResponse) || await fetch(event.request);
    } catch {
      return (await caches.match(OFFLINE)) || Response.error();
    }
  })());
});
