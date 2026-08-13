const CACHE = 'ntu-planner-v18';
const ASSETS = [
  './?release=18',
  'index.html?v=18',
  'styles.css?v=18',
  'calendar-fixes.css?v=18',
  'photo-import.css?v=18',
  'multi-photo-import.css?v=18',
  'week-data.css?v=18',
  'wish-only.css?v=18',
  'app.js?v=18',
  'manifest.webmanifest?v=18',
  'icon.svg?v=18',
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then(response => {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
        return response;
      })
      .catch(() => caches.match(request).then(cached => cached || caches.match('./')))
  );
});
