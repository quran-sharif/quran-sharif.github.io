/* Retired. The Quran app used to live at /quran/ and left a service worker
   here. It now lives on https://rokaya-apps.github.io/quran-sharif/ with its own
   worker, and this old address is a redirect. This worker exists only to take
   over the old registration once, drop the cached copies of the old path, and
   get out of the way. It never touches the other apps' entries. It has no
   fetch handler, so every request goes straight to the network. */
self.addEventListener('install', function () { self.skipWaiting(); });

self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    var removed = 0;
    try {
      var names = await caches.keys();
      for (var n = 0; n < names.length; n++) {
        var c = await caches.open(names[n]);
        for (var req of await c.keys()) {
          try {
            if (new URL(req.url).pathname.indexOf('/quran/') === 0) {
              if (await c.delete(req)) removed++;
            }
          } catch (e) {}
        }
      }
    } catch (e) {}
    try { await self.clients.claim(); } catch (e) {}
    try { await self.registration.unregister(); } catch (e) {}
    if (removed) {
      var clients = await self.clients.matchAll({ type: 'window' });
      clients.forEach(function (c) { try { c.navigate(c.url); } catch (e) {} });
    }
  })());
});
