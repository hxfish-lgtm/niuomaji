/* 牛马记 PWA · 离线缓存 */
const CACHE = 'niuomaji-v27';
const ASSETS = [
  './index.html',
  './manifest.json',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './favicon-64.png',
  './mascot.png',
  './mascot/mascot_idle.webm', './mascot/mascot_work.webm',
  './bg-1.svg', './bg-2.svg', './bg-3.svg', './bg-4.svg', './bg-5.svg', './bg-6.svg'
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then(async (c) => {
      for (const u of ASSETS) {
        try {
          const r = await fetch(new Request(u, { cache: 'reload' }));
          if (r && (r.ok || r.type === 'opaque')) await c.put(u, r.clone());
        } catch (err) {}
      }
    })
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // 页面导航：网络优先（取最新版），断网回落缓存
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((r) => {
          if (r && r.ok) {
            const cp = r.clone();
            caches.open(CACHE).then((c) => c.put('./index.html', cp)).catch(() => {});
          }
          return r;
        })
        .catch(() => caches.match('./index.html').then((m) => m || caches.match(req)))
    );
    return;
  }

  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit && (hit.ok || hit.type === 'opaque')) return hit;
      return fetch(req).then((r) => {
        if (r && r.ok) {
          const cp = r.clone();
          caches.open(CACHE).then((c) => c.put(req, cp)).catch(() => {});
        }
        return r;
      }).catch(() => hit);
    })
  );
});