// BUILD must equal version.txt and window.DAFTAR_BUILD in index.html
const BUILD = '2026-12-13 13:01';
const CACHE = 'daftar-v76';
const EXTRA = ['manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png',
  'icons/icon-maskable-512.png', 'icons/logo.svg'];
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
    await self.skipWaiting();
  })());
});

// activate: drop the old copies, take over, and if this is an update, reopen any open screen on the new version
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const old = (await caches.keys()).filter(k => k !== CACHE);
    await Promise.all(old.map(k => caches.delete(k)));
    await self.clients.claim();
    if (old.length) {
      const cs = await self.clients.matchAll({type: 'window'});
      await Promise.all(cs.map(c => c.navigate(c.url).catch(() => {})));
    }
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
    const hit = page ? (await fromCache(new Request(self.registration.scope + 'index.html'))) : await fromCache(req);
    if (hit) return hit;
    try {
      const r = await fetch(req);
      if (r && (r.ok || r.type === 'opaque') && !page) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(key(req), copy))); }
      return r;
    } catch (err) {
      return page ? offline() : new Response('', {status: 504});
    }
  })());
});
