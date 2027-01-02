/* 牛马记 PWA · 离线缓存 */
const CACHE = 'niuomaji-v133';
// 只预缓存打开页面必需的轻量资源；吉祥物视频体积大，改为联网播放时按需缓存，避免拖住 Service Worker 激活。
const ASSETS = [
  './index.html',
  './manifest.json',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './favicon-64.png',
  './mascot.png',
  './bg-1.svg', './bg-2.svg', './bg-3.svg', './bg-4.svg', './bg-5.svg', './bg-6.svg'
];

function cacheOne(c, u, timeoutMs) {
  return new Promise((resolve) => {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let done = false;
    const finish = () => { if (done) return; done = true; clearTimeout(timer); resolve(); };
    const timer = setTimeout(() => { try { ctl && ctl.abort(); } catch (err) {} finish(); }, timeoutMs || 5000);
    // 复用浏览器刚加载页面留下的 HTTP 缓存，安装时不必重新下载 1MB 的 index.html。
    const opts = { cache: 'default' };
    if (ctl) opts.signal = ctl.signal;
    fetch(new Request(u, opts))
      .then((r) => {
        if (r && (r.ok || r.type === 'opaque')) {
          return c.put(u, r.clone()).catch(() => {}).then(finish);
        }
        finish();
      })
      .catch(finish);
  });
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // 先把页面本体和清单写入缓存，断网也能马上打开；其余小图标并行缓存。
    await Promise.all(['./index.html', './manifest.json'].map((u) => cacheOne(c, u, 3000)));
    // 其余图标/背景不阻塞激活：页面加载完即可离线打开，后台再慢慢补齐。
    ASSETS.filter((u) => u !== './index.html' && u !== './manifest.json')
      .forEach((u) => { cacheOne(c, u, 8000).catch(() => {}); });
  })());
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
        .catch(() => caches.match('./index.html').then((m) => m || caches.match(req, { ignoreSearch: true })))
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
