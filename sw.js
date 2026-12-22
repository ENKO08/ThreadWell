// Keeps Threadwell usable without internet. Always tries the network first, so updates show up right away.
const CACHE = 'threadwell-v1';
const SHELL = ['/', '/host.js', '/logo.png', '/icon-192.png', '/manifest.webmanifest'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok && r.status === 200) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(url.pathname, copy))); }
    return r;
  }).catch(async () => (await caches.match(url.pathname)) || (e.request.mode === 'navigate' ? caches.match('/') : Response.error())));
});
