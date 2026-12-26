/* Keeps the app itself for offline use: newest from the internet first, the saved copy when there is none.
   Family data and photos are never handled here. */
const NAME = 'konekta-2', SHELL = ['/konekta/app/', '/konekta/assets/app.css', '/konekta/assets/config.js', '/konekta/assets/core.js', '/konekta/assets/demo.js', '/konekta/assets/install-card.js', '/konekta/assets/app.js', '/konekta/assets/icon.svg'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NAME).then(c => c.addAll(SHELL))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('konekta-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !SHELL.includes(u.pathname)) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(NAME).then(x => x.put(u.pathname, c))); } return r; }).catch(() => caches.match(u.pathname)));
});
