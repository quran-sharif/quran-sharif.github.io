/* Web bridge for iPhone (Safari / home-screen web app).
   Exposes the same Nafis interface the Android build exposes, backed by the
   Cache API for audio and an <audio> element for playback. */
(function () {
  var BASE = 'https://cdn.mp3quran.net/audio/ahmad-nufais/r1/';
  var CACHE = 'nafis-audio-v1';
  var NAMES = {};
  (window.QDATA ? window.QDATA.surahs : []).forEach(function (s) { NAMES[s.n] = s.ar; });

  var ids = [];
  var st = {}, bytes = {}, pct = {};
  var wifiOnly = true;
  var queue = [], idx = -1;
  var pending = [], running = false, cancelled = {};
  var noticeText = '';
  var curId = '', curUrl = '';
  var audio = new Audio();
  audio.preload = 'auto';

  function key(id) { return '/__audio/' + id; }
  function save() {
    try { localStorage.setItem('nafis.dl', JSON.stringify({ st: st, bytes: bytes })); } catch (e) {}
  }
  try {
    var o = JSON.parse(localStorage.getItem('nafis.dl') || '{}');
    st = o.st || {}; bytes = o.bytes || {};
  } catch (e) {}

  function cacheOk() { return typeof caches !== 'undefined' && !!caches.open; }

  /* iOS evicts storage without asking, so a surah is only "kept" if it is
     actually in the cache right now. */
  function verify() {
    if (!cacheOk()) return;
    caches.open(CACHE).then(function (c) {
      ids.forEach(function (id) {
        if (st[id] !== 2) return;
        c.match(key(id)).then(function (hit) {
          if (!hit) { st[id] = 0; bytes[id] = 0; save(); }
        }).catch(function () {});
      });
    }).catch(function () {});
  }

  function connWifi() {
    var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!c || !c.type) return null;          // iOS gives us nothing here
    return c.type === 'wifi' || c.type === 'ethernet';
  }

  function setSrc(url) {
    if (curUrl && curUrl.indexOf('blob:') === 0) { try { URL.revokeObjectURL(curUrl); } catch (e) {} }
    curUrl = url;
    audio.src = url;
    var p = audio.play();
    if (p && p.catch) p.catch(function () {});
    meta();
  }

  function meta() {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: NAMES[curId] || curId,
        artist: 'الشيخ أحمد النفيس',
        album: 'القرآن الكريم',
        artwork: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }
        ]
      });
    } catch (e) {}
  }

  function playId(id) {
    curId = id;
    var stream = BASE + id + '.mp3';
    if (!cacheOk()) { setSrc(stream); return; }
    caches.open(CACHE).then(function (c) {
      return c.match(key(id)).then(function (hit) {
        if (!hit) { setSrc(stream); return; }
        return hit.blob().then(function (b) { setSrc(URL.createObjectURL(b)); });
      });
    }).catch(function () { setSrc(stream); });
  }

  function step(d) {
    if (!queue.length) return;
    var n = idx + d;
    if (n < 0 || n >= queue.length) return;
    idx = n;
    playId(queue[idx]);
  }

  /* ---------------- downloads ---------------- */

  async function grab(id) {
    var cache = await caches.open(CACHE);
    var res = await fetch(BASE + id + '.mp3', { mode: 'cors' });
    if (!res.ok) throw new Error('http ' + res.status);
    var total = parseInt(res.headers.get('content-length') || '0', 10);
    if (res.body && res.body.tee) {
      var parts = res.body.tee();
      var put = cache.put(key(id), new Response(parts[1], {
        headers: { 'content-type': 'audio/mpeg', 'content-length': String(total) }
      }));
      var reader = parts[0].getReader();
      var got = 0;
      for (;;) {
        var r = await reader.read();
        if (r.done) break;
        if (cancelled[id]) { try { await reader.cancel(); } catch (e) {} throw new Error('cancelled'); }
        got += r.value.length;
        if (total) pct[id] = Math.min(99, Math.floor(got * 100 / total));
      }
      await put;
    } else {
      await cache.add(BASE + id + '.mp3');   /* no progress available */
    }
    bytes[id] = total;
    st[id] = 2;
    pct[id] = -1;
    save();
  }

  function pump() {
    if (running) return;
    var id = pending.shift();
    if (!id) return;
    if (st[id] === 2) { pump(); return; }
    running = true;
    st[id] = 1; pct[id] = 0; save();
    grab(id).then(function () {
      st[id] = 2; save();
    }).catch(function () {
      st[id] = 3; pct[id] = -1; save();
    }).then(function () { running = false; pump(); });
  }

  /* ---------------- interface ---------------- */

  window.Nafis = {
    probe: function () {},
    mode: function () { return -1; },          /* the web keeps the original mp3 */
    setIds: function (csv) { ids = csv.split(','); verify(); },
    online: function () { return navigator.onLine !== false; },
    onWifi: function () { var w = connWifi(); return w === null ? false : w; },
    netKnown: function () { return connWifi() !== null; },
    wifiOnly: function () { return wifiOnly; },
    setWifiOnly: function (v) { wifiOnly = !!v; },
    notice: function () { return noticeText; },
    clearNotice: function () { noticeText = ''; },

    dlAll: function () {
      return ids.map(function (id) {
        return id + '|' + (st[id] || 0) + '|' + (bytes[id] || 0) + '|' + (pct[id] === undefined ? -1 : pct[id]);
      }).join('\n');
    },
    download: function (csv) {
      csv.split(',').forEach(function (id) {
        if (st[id] === 2) return;
        if (pending.indexOf(id) < 0) pending.push(id);
      });
      pump();
    },
    stopDownloads: function () { pending.length = 0; },
    cancelDownload: function (id) {
      cancelled[id] = true;
      var at = pending.indexOf(id);
      if (at >= 0) pending.splice(at, 1);
      st[id] = 0; pct[id] = -1; save();
    },
    removeDownload: function (id) {
      if (!cacheOk()) return;
      caches.open(CACHE).then(function (c) { return c.delete(key(id)); }).then(function () {
        st[id] = 0; bytes[id] = 0; pct[id] = -1; save();
      });
    },
    usedBytes: function () {
      var n = 0; ids.forEach(function (id) { if (st[id] === 2) n += bytes[id] || 0; }); return n;
    },
    doneCount: function () {
      var n = 0; ids.forEach(function (id) { if (st[id] === 2) n++; }); return n;
    },

    setQueue: function (lines, keepId) {
      queue = (lines || '').split('\n').filter(Boolean).map(function (l) { return l.split('\t')[0]; });
      if (keepId) { var at = queue.indexOf(keepId); if (at >= 0) idx = at; }
    },
    queueIds: function () { return queue.join(','); },
    playAt: function (i) { idx = i; playId(queue[i] || ''); },
    play: function () { var p = audio.play(); if (p && p.catch) p.catch(function () {}); },
    pause: function () { audio.pause(); },
    toggle: function () { if (audio.paused) this.play(); else audio.pause(); },
    next: function () { step(1); },
    prev: function () { step(-1); },
    seek: function (ms) { try { audio.currentTime = ms / 1000; } catch (e) {} },

    state: function () {
      var d = isFinite(audio.duration) ? audio.duration : 0;
      return (audio.paused ? '0' : '1') + '\u0001' + curId + '\u0001' +
        Math.round((audio.currentTime || 0) * 1000) + '\u0001' + Math.round(d * 1000) + '\u0001' + idx + '\u0001';
    }
  };

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', function () { var p = audio.play(); if (p && p.catch) p.catch(function () {}); });
      navigator.mediaSession.setActionHandler('pause', function () { audio.pause(); });
      navigator.mediaSession.setActionHandler('nexttrack', function () { step(1); });
      navigator.mediaSession.setActionHandler('previoustrack', function () { step(-1); });
      navigator.mediaSession.setActionHandler('seekto', function (d) {
        if (d && d.seekTime != null) { try { audio.currentTime = d.seekTime; } catch (e) {} }
      });
    } catch (e) {}
  }
  audio.addEventListener('play', meta);
  audio.addEventListener('ended', function () { step(1); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') verify();
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
})();
