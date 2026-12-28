// Keeps the last good copy of the site for offline use. Prices are never cached here;
// the page keeps its own last known prices and labels them.
const CACHE = "arthaguard-fa415308e8ad";
const FILES = ["./", "manifest.webmanifest", "icon-192.png", "icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("arthaguard-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  // Online first, so an update or an edited rate shows at once.
  e.respondWith(
    fetch(request).then((res) => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(request.mode === "navigate" ? "./" : request, copy))); }
      return res;
    }).catch(() => caches.match(request.mode === "navigate" ? "./" : request).then((hit) => hit || Response.error())),
  );
});
