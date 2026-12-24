/* Retired. This URL was the Quran app's service worker at the domain root,
   and its caches are still on devices that opened the old root app. All three
   apps have moved to https://rokaya-apps.github.io/ and this whole origin is now
   redirects only, so this worker takes the root scope once, deletes every
   cached entry that belongs to this origin, drops the registration and gets
   out of the way. Cross-origin entries are left alone. It has no fetch
   handler, so every request goes straight to the network, which serves the
   redirect page. */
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
          try { if (await c.delete(req)) removed++; } catch (e) {}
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
