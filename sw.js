/* Retired. This URL used to be the Quran app's service worker at the domain
   root. The app now lives at /quran/ with its own worker, and the root is a
   chooser page that needs no offline cache. This worker exists only to take
   over the old root registration once, drop it, and get out of the way. */
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try { await self.registration.unregister(); } catch (e) {}
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach((c) => { try { c.navigate(c.url); } catch (e) {} });
  })());
});
