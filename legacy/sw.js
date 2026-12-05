const CACHE = 'mazadna-v19';
const SHELL = [
  './', './index.html', './auction.html', './account.html', './admin.html', './orders.html', './users.html', './privacy.html', './dashboard.html', './logs.html',
  './manifest.webmanifest',
  './assets/css/style.css',
  './assets/js/config.js', './assets/js/db.js', './assets/js/ui.js', './assets/js/reports.js', './assets/js/i18n.js', './assets/js/theme.js', './assets/js/chrome.js',
  './assets/js/home.js', './assets/js/auction.js', './assets/js/account.js', './assets/js/admin.js', './assets/js/orders.js', './assets/js/users.js', './assets/js/dashboard.js', './assets/js/logs.js',
  './assets/img/logo.jpg', './assets/img/icon-192.png', './assets/img/icon-512.png', './assets/img/icon-maskable-512.png',
  './assets/img/product-watch.jpg', './assets/img/product-car.jpg', './assets/img/product-phone.jpg'
];
const IS_LOCAL = self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1';

self.addEventListener('install', e => {
  if (IS_LOCAL) { self.skipWaiting(); return; }
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => IS_LOCAL || k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', e => {
  if (IS_LOCAL) return;
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => {
      const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r;
    }).catch(() => caches.match(e.request).then(m => m || caches.match('./index.html'))));
    return;
  }
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return r;
    }))
  );
});
