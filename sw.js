// BUILD must equal version.txt and window.DAFTAR_BUILD in index.html
const BUILD = '2026-12-20 14:33';
const CACHE = 'daftar-v94';
const EXTRA = ['manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png',
  'icons/icon-maskable-512.png', 'icons/logo.svg'];
// the fonts keep their own copy across versions, so an update while offline still shows the app's fonts
const FONTS = 'daftar-fonts';
const isFont = u => u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com';
const HTML = {'Content-Type': 'text/html; charset=utf-8'};

// install: fetch the page fresh (never from the browser's cache) and only accept it if it is this version.
// If the network gives an old copy, the install fails and the phone simply tries again later.
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const r = await fetch('index.html?sw=' + Date.now(), {cache: 'reload'});
    const t = r.ok ? await r.text() : '';
    if (t.indexOf(BUILD) < 0) throw new Error('old page');
    const c = await caches.open(CACHE);
    await c.put('index.html', new Response(t, {headers: HTML}));
    await c.put('./', new Response(t, {headers: HTML}));
    // small files: a failure here must not block the update
    await Promise.all(EXTRA.map(u => fetch(u, {cache: 'reload'}).then(x => x.ok && c.put(u, x)).catch(() => {})));
    // keep the fonts the older version had already saved
    try {
      const fc = await caches.open(FONTS);
      for (const k of await caches.keys()) {
        if (k === FONTS || k === CACHE) continue;
        const oc = await caches.open(k);
        for (const r of await oc.keys()) { const u = new URL(r.url); if (isFont(u)) { const m = await oc.match(r); if (m) await fc.put(r.url, m); } }
      }
    } catch (e2) {}
    await self.skipWaiting();
  })());
});

// activate: drop the old copies and take over; the open screen reloads itself (once) when it sees the new copy
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const old = (await caches.keys()).filter(k => k !== CACHE && k !== FONTS);
    await Promise.all(old.map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

const key = req => { const u = new URL(req.url); return u.origin === self.location.origin ? u.origin + u.pathname : req; };
const fromCache = req => caches.open(CACHE).then(c => c.match(key(req), {ignoreSearch: true}));
const offline = () => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body dir="rtl" style="font:17px/1.7 system-ui,sans-serif;padding:40px 22px;text-align:center;color:#14213d;background:#f4f7fd"><h2>دفتر التجارة</h2><p>تعذّر فتح التطبيق الآن لأن الإنترنت ضعيف أو مقطوع.<br>بياناتك محفوظة في الهاتف.</p><button onclick="location.reload()" style="font:inherit;padding:12px 22px;border:0;border-radius:12px;background:#2457d6;color:#fff">إعادة المحاولة</button></body>', {headers: HTML});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const own = url.origin === self.location.origin;
  // version.txt and sw.js always go straight to the network
  if (own && /\/(version\.txt|sw\.js)$/.test(url.pathname)) return;
  const page = req.mode === 'navigate' || (own && /\/(index\.html)?$/.test(url.pathname));
  // the app opens instantly from the copy this version saved; a new version arrives as a new sw.js
  e.respondWith((async () => {
    const font = !own && isFont(url);
    const hit = page ? (await fromCache(new Request(self.registration.scope + 'index.html')))
      : font ? ((await caches.open(FONTS).then(c => c.match(req.url))) || (await fromCache(req))) : await fromCache(req);
    if (hit) return hit;
    try {
      const r = await fetch(req);
      if (r && (r.ok || r.type === 'opaque') && !page) { const copy = r.clone(); e.waitUntil(caches.open(font ? FONTS : CACHE).then(c => c.put(font ? req.url : key(req), copy))); }
      return r;
    } catch (err) {
      return page ? offline() : new Response('', {status: 504});
    }
  })());
});
