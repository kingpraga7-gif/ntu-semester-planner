const CACHE = 'ntu-planner-v19';
const ASSETS = [
  './?release=19',
  'index.html?v=19',
  'styles.css?v=19',
  'calendar-fixes.css?v=19',
  'photo-import.css?v=19',
  'multi-photo-import.css?v=19',
  'week-data.css?v=19',
  'wish-only.css?v=19',
  'sync.css?v=19',
  'app.js?v=19',
  'manifest.webmanifest?v=19',
  'icon.svg?v=19',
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
