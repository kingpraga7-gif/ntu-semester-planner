const CACHE = 'ntu-planner-v21';
const ASSETS = [
  './?release=21',
  'index.html?v=21',
  'styles.css?v=21',
  'calendar-fixes.css?v=21',
  'photo-import.css?v=21',
  'multi-photo-import.css?v=21',
  'week-data.css?v=21',
  'wish-only.css?v=21',
  'sync.css?v=21',
  'venue-guide.css?v=21',
  'venue-data.js?v=21',
  'venue-guide.js?v=21',
  'app.js?v=21',
  'manifest.webmanifest?v=21',
  'icon.svg?v=21',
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
