/* Retired. This URL used to be the Quran app's service worker at the domain
   root, and its caches are still on devices that opened the old root app.
   The app now lives at /quran-sharif/ with its own worker and its own cache
   keys, and this root is a page that needs no offline cache. So this worker
   takes the root scope once, deletes only the cache entries that belong to
   the old root app, drops the registration and gets out of the way.

   Entries under /quran-sharif/, /quran-nafis/, /adhkar/ and /quran/ stay, and
   so do the Nafis audio keys (/__audio/), which live at the root path but
   belong to the Nafis app. Cross-origin entries are left alone. */
var KEEP = ['/quran-sharif/', '/quran-nafis/', '/adhkar/', '/quran/', '/__audio/'];

self.addEventListener('install', function () { self.skipWaiting(); });

self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    var removed = 0;
    try {
      var names = await caches.keys();
      for (var n = 0; n < names.length; n++) {
        var c = await caches.open(names[n]);
        var reqs = await c.keys();
        for (var r = 0; r < reqs.length; r++) {
          var req = reqs[r];
          if (req.url.indexOf(self.location.origin) !== 0) continue;
          var p = new URL(req.url).pathname;
          var keep = false;
          for (var k = 0; k < KEEP.length; k++) if (p.indexOf(KEEP[k]) === 0) keep = true;
          if (keep) continue;
          try { if (await c.delete(req)) removed++; } catch (e) {}
        }
      }
    } catch (e) {}
    try { await self.registration.unregister(); } catch (e) {}
    if (removed) {
      var clients = await self.clients.matchAll({ type: 'window' });
      clients.forEach(function (c) { try { c.navigate(c.url); } catch (e) {} });
    }
  })());
});
