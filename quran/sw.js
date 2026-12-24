/* Retired. The Quran app used to live at /quran/ and left a service worker
   here. It now lives at /quran-sharif/ with its own worker, and this URL is a
   redirect. This worker exists only to take over the old registration once,
   drop the cached copies of the old path, and get out of the way. It never
   touches /quran-sharif/, /quran-nafis/ or /adhkar/ entries. */
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      for (const name of await caches.keys()) {
        const c = await caches.open(name);
        for (const req of await c.keys()) {
          try {
            if (new URL(req.url).pathname.indexOf('/quran/') === 0) await c.delete(req);
          } catch (e) {}
        }
      }
    } catch (e) {}
    try { await self.registration.unregister(); } catch (e) {}
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach((c) => { try { c.navigate(c.url); } catch (e) {} });
  })());
});
