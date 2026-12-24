// Quran app — offline shell and audio cache.
const SHELL = 'quran-shell-v1';
const AUDIO = 'quran-audio-v1';
const SHELL_FILES = ['./', './index.html', './manifest.json', './dl.js', './dl.css',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== SHELL && k !== AUDIO && k.startsWith('quran-')).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isAudio = /\.m4a$/.test(url.pathname);
  // the first-run downloader stores the file itself; do not cache it twice
  if (url.searchParams.has('dl')) { e.respondWith(fetch(req)); return; }
  e.respondWith((async () => {
    const cacheName = isAudio ? AUDIO : SHELL;
    const cache = await caches.open(cacheName);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && res.ok && (isAudio || url.origin === self.location.origin)) {
        cache.put(req, res.clone());
      }
      return res;
    } catch (err) {
      if (req.mode === 'navigate') {
        const shell = await caches.open(SHELL);
        const page = await shell.match('./index.html');
        if (page) return page;
      }
      return new Response('', { status: 504, statusText: 'offline' });
    }
  })());
});
