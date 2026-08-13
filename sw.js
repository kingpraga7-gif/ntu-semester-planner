const CACHE = 'ntu-planner-v23';
const ASSETS = [
  './?release=23',
  'index.html?v=23',
  'styles.css?v=23',
  'calendar-fixes.css?v=23',
  'photo-import.css?v=23',
  'multi-photo-import.css?v=23',
  'week-data.css?v=23',
  'wish-only.css?v=23',
  'sync.css?v=23',
  'venue-guide.css?v=23',
  'day-overview.css?v=23',
  'venue-data.js?v=23',
  'venue-guide.js?v=23',
  'app.js?v=23',
  'manifest.webmanifest?v=23',
  'icon.svg?v=23',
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
