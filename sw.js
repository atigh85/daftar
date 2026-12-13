const CACHE = 'daftar-v74';
const FILES = ['./', 'index.html', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png', 'icons/icon-maskable-512.png', 'icons/logo.svg'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
// keep the previous copy's files until the new cache has them, then drop the old caches
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// the app's own files are saved without their ?query, so repeated update checks don't pile up copies
const key = req => { const u = new URL(req.url); return u.origin === self.location.origin ? u.origin + u.pathname : req; };
const put = (req, r) => { if (r && (r.ok || r.type === 'opaque')) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(key(req), copy)); } return r; };
const cached = req => caches.match(req, {ignoreSearch: true});
// last resort: a plain page with a retry button, never a blank screen
const offline = () => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body dir="rtl" style="font:17px/1.7 system-ui,sans-serif;padding:40px 22px;text-align:center;color:#14213d;background:#f4f7fd"><h2>دفتر التجارة</h2><p>تعذّر فتح التطبيق الآن لأن الإنترنت ضعيف أو مقطوع.<br>بياناتك محفوظة في الهاتف.</p><button onclick="location.reload()" style="font:inherit;padding:12px 22px;border:0;border-radius:12px;background:#2457d6;color:#fff">إعادة المحاولة</button></body>', {headers: {'Content-Type': 'text/html; charset=utf-8'}});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // fonts and other outside files never change: saved copy first, so a slow network can't hold up the screen
  if (url.origin !== self.location.origin) {
    e.respondWith(cached(req).then(c => c || fetch(req).then(r => put(req, r))).catch(() => new Response('', {status: 504})));
    return;
  }
  // the app's own files: fresh from the network, but if it takes more than 3 seconds use the saved copy
  e.respondWith(new Promise(resolve => {
    let done = false;
    const finish = r => { if (!done && r) { done = true; resolve(r); } };
    const fallback = () => cached(req).then(c => c || (req.mode === 'navigate' ? cached('index.html') : null));
    const net = fetch(new Request(req.url, {cache: 'no-cache'})).then(r => put(req, r));
    const timer = setTimeout(() => fallback().then(finish), 3000);
    net.then(r => { clearTimeout(timer); finish(r); })
      .catch(() => fallback().then(c => { clearTimeout(timer); finish(c || (req.mode === 'navigate' ? offline() : new Response('', {status: 504}))); }));
  }));
});
