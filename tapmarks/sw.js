// Tap Marks offline cache (only used when the page is served over https, e.g. GitHub Pages).
// Network first, so an installed copy picks up a new tapmarks.html whenever it's online. Bump VERSION if FILES change.
const VERSION = 'tapmarks-v1';
const FILES = ['tapmarks.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('tapmarks-') && k !== VERSION).map((k) => caches.delete(k)))
      )
  );
  self.clients.claim();
});

// network first (so a new version shows up when online), the cached copy when offline
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        const copy = r.clone();
        if (r.ok) caches.open(VERSION).then((c) => c.put(e.request, copy));
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
