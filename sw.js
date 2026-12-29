// Keeps the last good copy of the site for offline use. Prices are never cached here;
// the page keeps its own last known prices and labels them.
const CACHE = "arthaguard-a7eaa9e00af6";
const FILES = ["./", "fd-after-tax/", "lic-policy-return/", "scam-check/", "gold-bill-check/", "no-cost-emi/", "credit-card-cost/", "rent-or-buy/", "old-or-new-regime/", "home-loan-prepayment/", "fd-ladder/", "break-fd/", "health-policy-check/", "find-lost-money/", "manifest.webmanifest", "icon-192.png", "icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("arthaguard-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  // A page is kept under its own address without any ?query, so each opens offline as itself.
  const url = new URL(request.url);
  const key = request.mode === "navigate" ? url.origin + url.pathname.replace(/index\.html$/, "") : request;
  // Online first, so an update or an edited rate shows at once.
  e.respondWith(
    fetch(request).then((res) => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy))); }
      return res;
    }).catch(() => caches.match(key).then((hit) => hit || (request.mode === "navigate" ? caches.match("./") : null)).then((hit) => hit || Response.error())),
  );
});
