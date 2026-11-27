// Keeps the player running when the Wi-Fi drops: the last slides and their photos play from cache.
const CACHE = "gnn-display-v2";

self.addEventListener("install", (e) => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // ponytail: only photos and logos are cache-first; pages, code and data go network-first so updates always land
  const fresh = !url.pathname.includes("/uploads/") && !url.pathname.includes("/img/");
  e.respondWith(
    fresh
      ? // network first, so changes from the admin arrive; cache only as the fallback
        fetch(e.request)
          .then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((k) => k.put(e.request, c)); } return r; })
          .catch(() => caches.match(e.request))
      : // photos and logos: cache first (uploads get new names, so they never go stale)
        caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => {
          if (r.ok) { const c = r.clone(); caches.open(CACHE).then((k) => k.put(e.request, c)); }
          return r;
        }))
  );
});
