/* Retired. The Nafis Quran app used to be served from this path.

   This URL used to be the service worker for the app at /quran-nafis/. The app now
   lives on https://rokaya-apps.github.io/quran-nafis/ with its own worker and its own
   cache keys, and this old address is a redirect. Devices that opened the old
   app still hold this worker and its cached files, so this one takes the scope
   once, deletes only the entries that belong to the old app at /quran-nafis/ and the /__audio/ keys it kept for its downloaded surahs,
   drops the registration and gets out of the way. Cross-origin entries are
   left alone. It has no fetch handler, so every request goes straight to the
   network, which serves the redirect page. */
var PREFIXES = ['/quran-nafis/', '/__audio/'];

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
          var hit = false;
          for (var k = 0; k < PREFIXES.length; k++) if (p.indexOf(PREFIXES[k]) === 0) hit = true;
          if (!hit) continue;
          try { if (await c.delete(req)) removed++; } catch (e) {}
        }
      }
    } catch (e) {}
    try { await self.clients.claim(); } catch (e) {}
    try { await self.registration.unregister(); } catch (e) {}
    /* Only reload when something was actually cleared: a second visit
       registers this worker again, finds nothing, and must not navigate. */
    if (removed) {
      var clients = await self.clients.matchAll({ type: 'window' });
      clients.forEach(function (c) { try { c.navigate(c.url); } catch (e) {} });
    }
  })());
});
