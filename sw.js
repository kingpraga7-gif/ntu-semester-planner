const CACHE = 'ntu-planner-v20';
const ASSETS = [
  './?release=20',
  'index.html?v=20',
  'styles.css?v=20',
  'calendar-fixes.css?v=20',
  'photo-import.css?v=20',
  'multi-photo-import.css?v=20',
  'week-data.css?v=20',
  'wish-only.css?v=20',
  'sync.css?v=20',
  'venue-guide.css?v=20',
  'venue-data.js?v=20',
  'venue-guide.js?v=20',
  'app.js?v=20',
  'manifest.webmanifest?v=20',
  'icon.svg?v=20',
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
