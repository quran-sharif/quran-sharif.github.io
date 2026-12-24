window.QURAN_FILES = ["audio/sharif/012.m4a", "audio/sharif/013.m4a", "audio/sharif/015.m4a", "audio/sharif/018.m4a", "audio/sharif/019.m4a", "audio/sharif/020.m4a", "audio/sharif/029.m4a", "audio/sharif/031.m4a", "audio/sharif/032.m4a", "audio/sharif/036.m4a", "audio/sharif/053.m4a", "audio/sharif/055.m4a", "audio/sharif/056.m4a", "audio/sharif/057.m4a", "audio/sharif/059.m4a", "audio/sharif/060.m4a", "audio/sharif/061.m4a", "audio/sharif/062.m4a", "audio/sharif/063.m4a", "audio/sharif/064.m4a", "audio/sharif/065.m4a", "audio/sharif/066.m4a", "audio/sharif/067.m4a", "audio/sharif/068.m4a", "audio/sharif/069.m4a", "audio/sharif/071.m4a", "audio/sharif/072.m4a", "audio/sharif/073.m4a", "audio/sharif/075.m4a", "audio/sharif/076.m4a", "audio/sharif/077.m4a", "audio/sharif/079.m4a", "audio/sharif/089.m4a", "audio/sharif/901.m4a", "audio/sharif/902.m4a", "audio/sharif/903.m4a", "audio/sharif/904.m4a"];
// First-run download of the recitations into the cache, resumable file by file.
(function () {
  var AUDIO_CACHE = 'quran-audio-v1';
  var DONE_KEY = 'quran-audio-complete-v1';
  var FILES = window.QURAN_FILES || [];
  var overlay, bar, label, sub, btn, err;
  var running = false;

  function ui() {
    overlay = document.createElement('div');
    overlay.id = 'dlov';
    overlay.innerHTML =
      '<div class="dlcard">' +
      '<div class="dltitle">تنزيل التلاوات</div>' +
      '<div class="dlsub" id="dlsub">هنزّل ٣٧ تلاوة مرة واحدة، وبعد كده التطبيق يشتغل من غير نت خالص.</div>' +
      '<div class="dlbar"><div class="dlfill" id="dlfill"></div></div>' +
      '<div class="dlnum" id="dlnum">٠٪</div>' +
      '<button class="dlbtn" id="dlbtn" type="button">ابدأ التنزيل</button>' +
      '<div class="dlerr" id="dlerr"></div>' +
      '</div>';
    document.body.appendChild(overlay);
    bar = document.getElementById('dlfill');
    label = document.getElementById('dlnum');
    sub = document.getElementById('dlsub');
    btn = document.getElementById('dlbtn');
    err = document.getElementById('dlerr');
  }

  function fmtMB(b) { return (b / 1048576).toFixed(1); }

  function paint(done, total, bytes) {
    var pct = total ? Math.round((done / total) * 100) : 0;
    bar.style.width = pct + '%';
    label.textContent = pct + '٪ — ' + done + ' من ' + total + (bytes ? ' (' + fmtMB(bytes) + ' م.ب)' : '');
  }

  async function cacheNames() {
    var c = await caches.open(AUDIO_CACHE);
    var keys = await c.keys();
    var have = {};
    keys.forEach(function (k) { have[new URL(k.url).pathname] = true; });
    return have;
  }

  async function run() {
    if (running) return;
    running = true;
    btn.disabled = true;
    btn.textContent = 'جاري التنزيل…';
    var c = await caches.open(AUDIO_CACHE);
    var have = await cacheNames();
    var total = FILES.length;
    var done = 0, bytes = 0;
    for (var i = 0; i < FILES.length; i++) {
      var rel = FILES[i];
      var url = new URL(rel, location.href).pathname;
      if (have[url]) { done++; continue; }
      var ok = false;
      for (var attempt = 0; attempt < 3 && !ok; attempt++) {
        try {
          var ctrl = new AbortController();
          var to = setTimeout(function () { ctrl.abort(); }, 90000);
          var res = await fetch(rel + '?dl=1', { cache: 'no-store', signal: ctrl.signal });
          clearTimeout(to);
          if (!res.ok) throw new Error('HTTP ' + res.status);
          var copy = res.clone();
          var blob = await res.blob();
          bytes += blob.size;
          await c.put(new Request(new URL(rel, location.href).href), copy);
          ok = true;
        } catch (e) {
          err.textContent = 'تعذّر تنزيل جزء، بنعيد المحاولة…';
          await new Promise(function (r) { setTimeout(r, 1500 * (attempt + 1)); });
        }
      }
      if (!ok) {
        err.textContent = 'النت قطع. اضغطي «كمّلي التنزيل» وكل حاجة نزلت محفوظة.';
        btn.disabled = false;
        btn.textContent = 'كمّلي التنزيل';
        running = false;
        paint(done, total, bytes);
        return;
      }
      done++;
      paint(done, total, bytes);
    }
    localStorage.setItem(DONE_KEY, '1');
    err.textContent = '';
    overlay.style.opacity = '0';
    setTimeout(function () { overlay.style.display = 'none'; }, 400);
    running = false;
  }

  async function init() {
    if (!('caches' in window) || !FILES.length) return;
    if (localStorage.getItem(DONE_KEY) === '1') return;
    ui();
    if (navigator.storage && navigator.storage.persist) {
      try { await navigator.storage.persist(); } catch (e) {}
    }
    var have = await cacheNames();
    var done = 0;
    FILES.forEach(function (f) { if (have[new URL(f, location.href).pathname]) done++; });
    paint(done, FILES.length, 0);
    if (done === FILES.length) {
      localStorage.setItem(DONE_KEY, '1');
      overlay.style.display = 'none';
      return;
    }
    if (done > 0) btn.textContent = 'كمّلي التنزيل';
    btn.onclick = run;
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(function () { init(); });
  } else {
    init();
  }
})();
