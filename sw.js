// Offline support. Serves cached files at once and refreshes them in the
// background, so new versions appear on the next launch.
const CACHE = 'k8s-cert-prep-v3';
const FILES = [
  './', 'index.html', 'css/styles.css', 'manifest.webmanifest',
  'js/data.js', 'js/lessons.js', 'js/content-kcna.js', 'js/content-kcsa.js',
  'js/content-ckad.js', 'js/content-cks.js', 'js/certs.js', 'js/tasks-cka.js', 'js/tasks-ckad.js', 'js/tasks-cks.js',
  'js/practical.js', 'js/app.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then(res => {
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    }).catch(() => cached);
    if (cached) { e.waitUntil(fresh); return cached; }
    return fresh;
  }));
});
