const CACHE = 'ntu-planner-v36-calendar-onboarding';
const ASSETS = [
  './?release=36',
  'index.html?v=36',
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
  'academic-platform-overrides.css?v=36',
  'app-tour.css?v=34',
  'academic-platform.js?v=36',
  'app-tour.js?v=36',
  'data/modules-2026-s1.json',
  'data/programme-au-requirements.json',
  'venue-data.js?v=26',
  'venue-guide.js?v=26',
  'app.js?v=36',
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
      .catch(() => caches.match(request).then(cached => cached || caches.match('./?release=36') || caches.match('index.html?v=36')))
  );
});
