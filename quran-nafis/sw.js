/* Offline shell for the home-screen web app. Audio lives in its own cache
   (nafis-audio-v1) and is never touched here. */
const SHELL = 'nafis-shell-v3';
const FILES = [
  './',
  'index.html',
  'style.css',
  'ios.css',
  'app.js',
  'data.js',
  'web.js',
  'manifest.webmanifest',
  'fonts/Amiri-Regular.ttf',
  'fonts/Amiri-Bold.ttf',
  'fonts/Almarai-Regular.ttf',
  'fonts/Almarai-Bold.ttf',
  'img/mark.png',
  'img/illus-quran.png',
  'img/illus-headphones.png',
  'img/illus-mushaf.png',
  'img/illus-rugs.png',
  'img/illus-scroll.png',
  'img/illus-pencil.png',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      /* only this app's caches: the same origin also hosts the other two apps */
      Promise.all(keys.filter((k) => k !== SHELL && k !== 'nafis-audio-v1' && k.indexOf('nafis-') === 0).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin !== location.origin) return;            // CDN audio goes straight to the network
  if (url.pathname.startsWith('/__audio/')) return;      // handled by the Cache API only
  e.respondWith(
    caches.match(e.request).then((hit) =>
      hit || fetch(e.request).then((res) => {
        const copy = res.clone();
        caches.open(SHELL).then((c) => c.put(e.request, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match('index.html'))
    )
  );
});
