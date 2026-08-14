const CACHE = 'ntu-planner-v24';
const ASSETS = [
  './?release=24',
  'index.html?v=24',
  'styles.css?v=24',
  'calendar-fixes.css?v=24',
  'photo-import.css?v=24',
  'multi-photo-import.css?v=24',
  'week-data.css?v=24',
  'wish-only.css?v=24',
  'sync.css?v=24',
  'venue-guide.css?v=24',
  'day-overview.css?v=24',
  'todo.css?v=24',
  'venue-data.js?v=24',
  'venue-guide.js?v=24',
  'app.js?v=24',
  'manifest.webmanifest?v=24',
  'icon.svg?v=24',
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
