const CACHE = 'ntu-planner-v25';
const ASSETS = [
  './?release=25',
  'index.html?v=25',
  'styles.css?v=25',
  'calendar-fixes.css?v=25',
  'photo-import.css?v=25',
  'multi-photo-import.css?v=25',
  'week-data.css?v=25',
  'wish-only.css?v=25',
  'sync.css?v=25',
  'venue-guide.css?v=25',
  'day-overview.css?v=25',
  'todo.css?v=25',
  'calendar-colors.css?v=25',
  'venue-data.js?v=25',
  'venue-guide.js?v=25',
  'app.js?v=25',
  'manifest.webmanifest?v=25',
  'icon.svg?v=25',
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
