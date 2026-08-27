const CACHE = 'ntu-planner-v35-account-label-credits';
const ASSETS = [
  './?release=35',
  'index.html?v=35',
  'styles.css?v=26',
  'calendar-fixes.css?v=26',
  'photo-import.css?v=34',
  'multi-photo-import.css?v=26',
  'week-data.css?v=26',
  'wish-only.css?v=26',
  'sync.css?v=31',
  'venue-guide.css?v=26',
  'day-overview.css?v=26',
  'todo.css?v=26',
  'calendar-colors.css?v=26',
  'item-form.css?v=26',
  'academic-platform.css?v=29',
  'academic-platform-overrides.css?v=35',
  'app-tour.css?v=34',
  'academic-platform.js?v=35',
  'app-tour.js?v=34',
  'data/modules-2026-s1.json',
  'data/programme-au-requirements.json',
  'venue-data.js?v=26',
  'venue-guide.js?v=26',
  'app.js?v=35',
  'manifest.webmanifest?v=26',
  'icon.svg?v=26',
  'assets/registration-upload-guide-v1.png',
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
      .catch(() => caches.match(request).then(cached => cached || caches.match('./?release=35') || caches.match('index.html?v=35')))
  );
});
