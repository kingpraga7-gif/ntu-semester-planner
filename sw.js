const CACHE = 'ntu-planner-v54-timetable-review';
const ASSETS = [
  './?release=54',
  'index.html?v=54',
  'styles.css?v=26',
  'calendar-fixes.css?v=26',
  'photo-import.css?v=34',
  'multi-photo-import.css?v=26',
  'week-data.css?v=26',
  'wish-only.css?v=26',
  'sync.css?v=53',
  'venue-guide.css?v=26',
  'day-overview.css?v=26',
  'todo.css?v=26',
  'calendar-colors.css?v=26',
  'item-form.css?v=26',
  'academic-platform.css?v=42',
  'academic-platform-overrides.css?v=54',
  'app-tour.css?v=34',
  'planner-preferences.js?v=49',
  'planner-engine.js?v=49',
  'planner-assistant.js?v=53',
  'academic-platform.js?v=49',
  'app-tour.js?v=53',
  'data/catalogues.json',
  'data/modules-2026-s2-ntumods.json',
  'data/modules-2026-s1.json',
  'data/modules-2026-s2.json',
  'data/modules-2026-s1-part-time.json',
  'data/modules-2026-s2-part-time.json',
  'data/programme-au-requirements.json',
  'venue-official.js?v=49',
  'venue-data.js?v=49',
  'venue-guide.js?v=49',
  'app.js?v=54',
  'academic-records.js?v=49',
  'manifest.webmanifest?v=42',
  'inbox.css?v=51',
  'inbox-core.js?v=51',
  'inbox.js?v=53',
  'credit-requests.js?v=53',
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
  if (new URL(request.url).pathname.startsWith('/api/') || new URL(request.url).pathname.startsWith('/outlook-callback')) return;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then(response => {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
        return response;
      })
      .catch(() => caches.match(request).then(cached => cached || caches.match('./?release=54') || caches.match('index.html?v=54')))
  );
});

self.addEventListener('push', event => {
  let payload = {};
  try { payload = event.data?.json() || {}; } catch { payload = { body: event.data?.text() || 'You have an upcoming planner reminder.' }; }
  const title = payload.title || 'NTU Planner reminder';
  event.waitUntil(self.registration.showNotification(title, {
    body: payload.body || 'Open the planner to see what is coming up.',
    tag: payload.tag || `ntu-push-${Date.now()}`,
    data: { url: payload.url || './?from-notification=1' }
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const destination = new URL(event.notification.data?.url || './?from-notification=1', self.location.origin).href;
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
    const existing = windows.find(client => new URL(client.url).origin === self.location.origin);
    if (existing) return existing.navigate(destination).then(client => client.focus());
    return clients.openWindow(destination);
  }));
});
