const CACHE = 'ntu-planner-v22';
const ASSETS = [
  './?release=22',
  'index.html?v=22',
  'styles.css?v=22',
  'calendar-fixes.css?v=22',
  'photo-import.css?v=22',
  'multi-photo-import.css?v=22',
  'week-data.css?v=22',
  'wish-only.css?v=22',
  'sync.css?v=22',
  'venue-guide.css?v=22',
  'venue-data.js?v=22',
  'venue-guide.js?v=22',
  'app.js?v=22',
  'manifest.webmanifest?v=22',
  'icon.svg?v=22',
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
