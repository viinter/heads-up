/* Offline support. Good signal: newest files. No signal, or slower than 2 seconds: saved copies. */
const CACHE = 'heads-up-v2';
const FILES = ['./', './index.html', './app.js', './decks.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
let slowUntil = 0;
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const same = new URL(req.url).origin === location.origin;
  e.respondWith(caches.open(CACHE).then(async cache => {
    if (same) {
      const saved = await cache.match(req, { ignoreSearch: true });
      const net = fetch(req, { cache: 'no-cache' }).then(async res => {
        if (res.ok) await cache.put(req, res.clone());
        return res;
      });
      if (!saved) return net;
      e.waitUntil(net.catch(() => {}));
      /* weak signal: wait 2 seconds at most, then open the saved copy */
      if (Date.now() < slowUntil) return saved;
      const wait = new Promise(r => setTimeout(() => r(null), 2000));
      const res = await Promise.race([net.catch(() => saved), wait]);
      if (!res) slowUntil = Date.now() + 15000;
      return res && (res.ok || res === saved) ? res : saved;
    }
    const hit = await cache.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
    return res;
  }));
});
