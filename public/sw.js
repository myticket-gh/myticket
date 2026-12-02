const CACHE = "myticket-pass-v1";
const SHELL = ["/manifest.webmanifest", "/fonts/inter-latin.woff2", "/fonts/syne.woff2", "/fonts/jetbrains.woff2", "/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  const cacheable =
    url.pathname.startsWith("/c/") ||
    url.pathname.startsWith("/pass/") ||
    url.pathname.startsWith("/tickets/example") ||
    url.pathname.startsWith("/gate/") ||
    url.pathname.startsWith("/api/tickets/pass") ||
    url.pathname.startsWith("/api/checkout/status") ||
    url.pathname.startsWith("/fonts/") ||
    url.pathname.startsWith("/_next/static/") ||
    url.pathname === "/sw.js" ||
    url.pathname === "/manifest.webmanifest";
  if (!cacheable) return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request)),
  );
});
