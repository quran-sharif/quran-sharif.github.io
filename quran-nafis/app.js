(function () {
  var S = window.QDATA.surahs;      // 114
  var J = window.QDATA.juz;         // 4 playlist rows
  var byId = {};
  S.forEach(function (s) { byId[s.n] = s; });

  var lang = 'ar';
  var mode = 'browse';
  var sel = {};
  var queue = [];
  var curId = S[0].n;
  var curPos = 0, curDur = S[0].dur, playing = false, curIndex = -1;
  var seeking = false;
  var dl = {};                      // id -> {st, bytes, pct}
  var rowEls = {};
  var pendingIds = null;            // ids waiting for a data confirmation
  var idsCsv = S.map(function (s) { return s.n; }).join(',');

  var listEl = document.getElementById('list');
  var scrollEl = document.getElementById('scroll');
  var pName = document.getElementById('pName');
  var tNow = document.getElementById('tNow');
  var tAll = document.getElementById('tAll');
  var fill = document.getElementById('fill');
  var knob = document.getElementById('knob');
  var scrub = document.getElementById('scrub');
  var playBtn = document.getElementById('playBtn');
  var hint = document.getElementById('hint');
  var langBtn = document.getElementById('langBtn');
  var toolbar = document.getElementById('toolbar');
  var selbar = document.getElementById('selbar');
  var selCount = document.getElementById('selCount');
  var emptyDl = document.getElementById('emptyDl');
  var qInput = document.getElementById('qInput');
  var qClear = document.getElementById('qClear');
  var noRes = document.getElementById('noRes');
  var query = '';
  var pIdle = document.getElementById('pIdle');
  var pLive = document.getElementById('pLive');
  var strip = document.getElementById('strip');
  var autoLine = document.getElementById('autoLine');
  var alText = document.getElementById('alText');
  var alBtn = document.getElementById('alBtn');
  var toastEl = document.getElementById('toast');

  var AR = '٠١٢٣٤٥٦٧٨٩';
  function arD(s) { return lang === 'ar' ? String(s).replace(/[0-9]/g, function (d) { return AR[+d]; }) : String(s); }
  function fmt(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    sec = Math.floor(sec);
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function fmtDur(sec) {
    sec = Math.floor(sec || 0);
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), ss = sec % 60;
    if (h > 0) return h + ':' + (m < 10 ? '0' : '') + m + ':' + (ss < 10 ? '0' : '') + ss;
    return (m < 10 ? '0' : '') + m + ':' + (ss < 10 ? '0' : '') + ss;
  }
  function fmtLong(sec) {
    sec = Math.floor(sec || 0);
    var h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
    if (h > 0) return h + ':' + (m < 10 ? '0' : '') + m;
    return m + '';
  }
  function size(bytes) {
    if (!bytes || bytes < 1) return '';
    var mb = bytes / 1048576;
    var num, unit;
    if (mb >= 1000) { num = (mb / 1024).toFixed(2); unit = lang === 'ar' ? 'ج.ب' : 'GB'; }
    else if (mb >= 100) { num = String(Math.round(mb)); unit = lang === 'ar' ? 'م.ب' : 'MB'; }
    else if (mb >= 10) { num = mb.toFixed(0); unit = lang === 'ar' ? 'م.ب' : 'MB'; }
    else { num = mb.toFixed(1); unit = lang === 'ar' ? 'م.ب' : 'MB'; }
    if (lang === 'ar') num = num.replace('.', '\u066B');
    return arD(num) + ' ' + unit;
  }
  var capMode = 0;                       // 0 unknown, 1 opus, -1 mp3
  function transfer(id) {
    var s = byId[id];
    return s ? (s.bytes || 0) : 0;
  }
  function retained(id) {
    var s = byId[id];
    if (!s) return 0;
    if (capMode === 1) return Math.round(s.dur * 4000);
    return transfer(id);
  }
  function estBytes(id) { return transfer(id); }
  function name(id) { var s = byId[id]; return s ? (lang === 'ar' ? s.ar : s.en) : ''; }
  function dur(id) { var s = byId[id]; return s ? s.dur : 0; }
  function bridge() { return (typeof Nafis !== 'undefined') ? Nafis : null; }
  function st(id) { return dl[id] ? dl[id].st : 0; }

  /* ---------------- list ---------------- */

  function juzObj(id) { for (var i = 0; i < J.length; i++) if (J[i].n === id) return J[i]; return null; }
  function juzLabel(id) { var j = juzObj(id); return j ? (lang === 'ar' ? j.ar : j.en) : ''; }
  function juzList(id) { var j = juzObj(id); return j ? j.list : []; }
  function juzBadge(id) { return id === '901' ? '١' : id === '902' ? '٢' : id === '903' ? '٣' : '٤'; }

  function stateHtml(id) {
    var d = dl[id] || { st: 0, bytes: 0, pct: -1 };
    if (d.st === 2) {
      return '<div class="state s-done"><span class="sz">' + fmtDur(dur(id)) + '</span>' +
        '<svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>';
    }
    if (d.st === 1) {
      var pct = d.pct >= 0 ? d.pct : 0;
      return '<div class="state s-dl"><span class="sz">' + arD(pct) + '٪</span>' +
        '<svg viewBox="0 0 24 24"><path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg></div>';
    }
    if (d.st === 3) {
      return '<div class="state s-fail"><span class="sz">' + (lang === 'ar' ? 'إعادة' : 'Retry') + '</span>' +
        '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 1 2.6 5.9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M4 6.5V12h5.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></div>';
    }
    return '<div class="state s-none"><span class="sz">' + size(transfer(id)) + '</span>' +
      '<svg viewBox="0 0 24 24"><path d="M12 4.5v10.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M7.6 10.6 12 15l4.4-4.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 19.5h13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></div>';
  }

  function rowHtml(id, isJuz) {
    var checked = sel[id] ? ' checked' : '';
    var active = (id === curId && queue.length) ? ' on' : '';
    var label = isJuz ? juzLabel(id) : name(id);
    var badge = isJuz ? arD(juzBadge(id)) : arD(parseInt(id, 10));
    var extra = isJuz ? '<span class="juzsub">' + arD(juzList(id).length) + ' ' + (lang === 'ar' ? 'سور' : 'surahs') + '</span>' : '';
    return '<li class="row' + (isJuz ? ' juz' : '') + active + checked + ((!isJuz && pinned[id]) ? ' pinned' : '') + '" data-id="' + id + '">' +
      '<div class="medal">' + badge + '</div>' +
      '<div class="name">' + label + extra + (isJuz ? '' : '<span class="sub"></span>') + '</div>' +
      (isJuz ? '<div class="state s-juz"></div>' : stateHtml(id)) +
      '<div class="check"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>' +
      '<div class="prog"></div>' +
      '</li>';
  }

  function normAr(v) {
    return String(v == null ? '' : v)
      .replace(/[\u064B-\u0652\u0670\u06D6-\u06ED\u0640]/g, '')
      .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/\u0624/g, '\u0648')
      .replace(/\u0626/g, '\u064A')
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 1632); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 1776); })
      .replace(/\s+/g, ' ')
      .toLowerCase().trim();
  }

  function hit(id, ar, en, isJuz) {
    if (!query) return true;
    if (/^[0-9]+$/.test(query)) {
      if (isJuz) return false;
      return parseInt(id, 10) === parseInt(query, 10);
    }
    return normAr(ar).indexOf(query) >= 0 || normAr(en).indexOf(query) >= 0;
  }

  function render() {
    var html = '', shown = 0;
    S.forEach(function (s) { if (hit(s.n, s.ar, s.en)) { html += rowHtml(s.n, false); shown++; } });
    var jz = [];
    J.forEach(function (j) { if (hit(j.n, j.ar, j.en, true)) { jz.push(j); shown++; } });
    if (jz.length) {
      html += '<li class="sect"><div class="rule"></div><div class="label">' +
        (lang === 'ar' ? 'جزء عمّ' : "Juz 'Amma") + '</div><div class="rule"></div></li>';
      jz.forEach(function (j) { html += rowHtml(j.n, true); });
    }
    listEl.innerHTML = html;
    if (noRes) noRes.hidden = !(query && !shown);
    rowEls = {};
    Array.prototype.forEach.call(listEl.querySelectorAll('.row'), function (el) {
      rowEls[el.getAttribute('data-id')] = el;
      bindRow(el);
    });
    markActive();
    paintStates();
  }

  function subText(id) {
    var d = dl[id] || { st: 0, bytes: 0 };
    if (d.st === 2) return t('onPhone') + ' ' + size(d.bytes || retained(id));
    if (d.st === 1) return t('downloading');
    if (pinned[id]) {
      var w = autoWait();
      if (w === 'wifi') return t('waitWifi');
      if (w === 'offline') return t('waitNet');
    }
    if (capMode === -1) return t('keptAsIs') + ' ' + size(transfer(id));
    return t('kept') + ' ' + size(retained(id));
  }

  function paintStates() {
    Object.keys(rowEls).forEach(function (id) {
      var el = rowEls[id];
      if (!el || el.classList.contains('juz')) return;
      var holder = el.querySelector('.state');
      if (holder) holder.outerHTML = stateHtml(id);
      var sub = el.querySelector('.sub');
      if (sub) sub.textContent = subText(id);
      var p = dl[id] && dl[id].st === 1 ? Math.max(0, dl[id].pct) : -1;
      var bar = el.querySelector('.prog');
      if (bar) bar.style.width = p >= 0 ? p + '%' : '0%';
      if (!el.classList.contains('juz')) el.classList.toggle('pinned', !!pinned[id]);
    });
    paintStrip();
    paintAuto();
  }

  function paintStrip() {
    var done = 0, bytes = 0;
    S.forEach(function (s) { if (st(s.n) === 2) { done++; bytes += (dl[s.n].bytes || 0); } });
    var box = strip.querySelector('.used');
    var busy = false;
    S.forEach(function (s2) { if (st(s2.n) === 1) busy = true; });
    if (emptyDl) emptyDl.hidden = done > 0 || !!query || busy || pendingKeep().length > 0;
    if (!done) {
      box.innerHTML = '<span class="lbl">' + t('nothingYet') + '</span>';
      return;
    }
    var cnt = lang === 'ar' ? arD(done) + ' \u0645\u0646 ' + arD(114) : done + ' of 114';
    box.innerHTML =
      '<span class="lbl">' + t('onPhone') + '</span>' +
      '<span class="val">' + size(bytes) + '</span>' +
      '<span class="sep"></span>' +
      '<span class="val">' + cnt + '</span>';
  }

  function markActive() {
    Object.keys(rowEls).forEach(function (id) {
      rowEls[id].classList.toggle('on', queue.length > 0 && id === curId);
    });
  }

  function refreshSelMarks() {
    Object.keys(rowEls).forEach(function (id) {
      rowEls[id].classList.toggle('checked', !!sel[id]);
    });
    selCount.textContent = arD(Object.keys(sel).length);
  }

  /* ---------------- downloads ---------------- */

  function confirmSheet(title, body, okLabel, onOk, danger) {
    var w = document.getElementById('cfWrap');
    document.getElementById('cfTitle').textContent = title;
    document.getElementById('cfBody').textContent = body;
    var ok = document.getElementById('cfOk');
    ok.textContent = okLabel;
    ok.className = 'sheet-close' + (danger ? ' danger' : '');
    ok.onclick = function () { w.hidden = true; onOk(); };
    w.hidden = false;
  }
  document.getElementById('cfCancel').onclick = function () { document.getElementById('cfWrap').hidden = true; };

  function gate(ids) {
    var b = bridge();
    if (!b) return false;
    if (!b.online()) {
      confirmSheet(t('noNetTitle'), t('noNetBody'), t('close'), function () {}, false);
      return false;
    }
    if (b.wifiOnly() && !b.onWifi()) {
      pendingIds = ids;
      document.getElementById('mdSize').textContent = size(idsBytes(ids));
      document.getElementById('mdWrap').hidden = false;
      return false;
    }
    return true;
  }
  document.getElementById('mdCancel').onclick = function () { document.getElementById('mdWrap').hidden = true; pendingIds = null; };
  document.getElementById('mdOk').onclick = function () {
    document.getElementById('mdWrap').hidden = true;
    var ids = pendingIds; pendingIds = null;
    var b = bridge();
    if (b) { b.setWifiOnly(false); setWifiPressed(false); }
    if (ids) startDownload(ids);
  };

  function idsBytes(ids) {
    var n = 0;
    ids.forEach(function (id) { n += transfer(id); });
    return n;
  }
  function idsRetained(ids) {
    var n = 0;
    ids.forEach(function (id) { n += retained(id); });
    return n;
  }

  function startDownload(ids) {
    var b = bridge();
    if (!b || !ids.length) return;
    b.download(ids.join(','));
    /* the service takes them one at a time, so only the first is really running */
    ids.forEach(function (id, i) {
      if (!dl[id] || dl[id].st !== 2) dl[id] = { st: i === 0 ? 1 : 0, bytes: 0, pct: i === 0 ? 0 : -1 };
    });
    paintStates();
  }

  function askDownload(ids) {
    if (!ids.length) return;
    if (!gate(ids)) return;
    startDownload(ids);
  }

  function stateTap(id) {
    var s = st(id);
    if (s === 1) { bridge().cancelDownload(id); dl[id] = { st: 0, bytes: 0, pct: -1 }; paintStates(); return; }
    if (s === 2) {
      if (pinned[id]) {
        confirmSheet(name(id), t('keepBody'), t('keepOk'), function () { unpin(id); }, false);
        return;
      }
      confirmSheet(name(id), size(dl[id].bytes || estBytes(id)) + ' · ' + fmtLong(dur(id)) + ' ' + (lang === 'ar' ? 'ساعة' : 'h'),
        t('delete'), function () {
          bridge().removeDownload(id);
          dl[id] = { st: 0, bytes: 0, pct: -1 };
          paintStates();
        }, true);
      return;
    }
    askDownload([id]);
  }

  function rowPlay(id) {
    if (st(id) !== 2) { askDownload([id]); return; }
    playIds([id], 0);
  }

  /* ---------------- always-kept surahs ---------------- */

  var KEEP_DEFAULT = ['002', '018', '036', '055'];
  var pinned = {}, pinList = [], skip = {}, tries = {}, retryAt = {};
  var lpTimer = null, lpFired = false;

  function loadPins() {
    var raw = null;
    try { raw = localStorage.getItem('nafis.pins'); } catch (e) {}
    var arr = raw === null ? KEEP_DEFAULT.slice() : raw.split(',').filter(Boolean);
    pinList = arr.filter(function (id) { return !!byId[id]; });
    pinned = {};
    pinList.forEach(function (id) { pinned[id] = true; });
  }
  function savePins() {
    try { localStorage.setItem('nafis.pins', pinList.join(',')); } catch (e) {}
  }

  function toast(msg) {
    if (!toastEl) return;
    toastEl.setAttribute('data-msg', msg);
    toastEl.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.hidden = true; }, 2600);
  }

  function pin(id) {
    if (!byId[id] || pinned[id]) return;
    pinned[id] = true; pinList.push(id); savePins();
    delete skip[id]; delete retryAt[id];
    paintStates();
    toast(t('pinnedNow'));
    if (st(id) !== 2) askDownload([id]);
  }
  function unpin(id) {
    if (!pinned[id]) return;
    delete pinned[id];
    pinList = pinList.filter(function (x) { return x !== id; });
    savePins();
    paintStates();
    toast(t('unpinnedNow'));
  }
  function togglePin(id) { if (pinned[id]) unpin(id); else pin(id); }

  function pendingKeep() {
    return pinList.filter(function (id) {
      var v = st(id);
      return v !== 2 && v !== 1 && !skip[id];
    });
  }

  /* 'ok', 'wifi' (kept for Wi-Fi) or 'offline' */
  function autoWait() {
    var b = bridge();
    if (!b) return '';
    if (!pendingKeep().length) return '';
    if (!b.online()) return 'offline';
    if (b.wifiOnly() && !b.onWifi()) {
      /* iOS tells a web page nothing about the connection, so we cannot say
         "waiting for Wi-Fi" honestly there. Ask instead of assuming. */
      if (typeof b.netKnown === 'function' && !b.netKnown()) return 'unknown';
      return 'wifi';
    }
    return 'ok';
  }

  function autoPump() {
    var ids = pendingKeep();
    if (!ids.length) return;
    if (autoWait() !== 'ok') { paintAuto(); return; }
    var now = Date.now();
    var go = ids.filter(function (id) { return !retryAt[id] || retryAt[id] <= now; });
    if (!go.length) { paintAuto(); return; }
    go.forEach(function (id) {
      tries[id] = (tries[id] || 0) + 1;
      retryAt[id] = now + Math.min(300, Math.pow(3, tries[id]) * 5) * 1000;
    });
    startDownload(go);
  }

  function paintAuto() {
    if (!autoLine) return;
    var w = autoWait();
    if (!w || w === 'ok') { autoLine.hidden = true; return; }
    autoLine.hidden = false;
    alText.textContent = w === 'offline' ? t('waitNetLine') : (w === 'unknown' ? t('waitUnknownLine') : t('waitWifiLine'));
    alBtn.hidden = !(w === 'wifi' || w === 'unknown');
    alBtn.textContent = w === 'unknown' ? t('dlNow') : t('allowMobile');
  }

  if (alBtn) alBtn.addEventListener('click', function () {
    var b = bridge();
    if (!b) return;
    b.setWifiOnly(false);
    setWifiPressed(false);
    retryAt = {};
    autoPump();
    paintStates();
  });

  function setWifiPressed(on) {
    var sw = document.getElementById('wifiSw');
    if (sw) sw.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function bindRow(el) {
    var id = el.getAttribute('data-id');
    var isJuz = el.classList.contains('juz');
    el.addEventListener('click', function (ev) {
      if (lpFired) { lpFired = false; return; }
      if (ev.target.closest && ev.target.closest('.state') && !isJuz) { stateTap(id); return; }
      if (mode === 'select') { toggleSel(id); return; }
      if (byId[id]) rowPlay(id);
      else playIds(juzList(id).slice(), 0);
    });
    if (isJuz) return;
    el.addEventListener('pointerdown', function (ev) {
      if (ev.target.closest && ev.target.closest('.state')) return;
      lpFired = false;
      var x0 = ev.clientX, y0 = ev.clientY;
      clearTimeout(lpTimer);
      lpTimer = setTimeout(function () { lpFired = true; togglePin(id); }, 550);
      el.addEventListener('pointermove', function (mv) {
        if (Math.abs(mv.clientX - x0) > 10 || Math.abs(mv.clientY - y0) > 10) clearTimeout(lpTimer);
      }, { once: true });
    });
    el.addEventListener('pointerup', function () { clearTimeout(lpTimer); });
    el.addEventListener('pointercancel', function () { clearTimeout(lpTimer); });
  }

  /* ---------------- queue + playback ---------------- */

  function pushQueue(keepId) {
    var b = bridge();
    if (!b) return;
    b.setQueue(queue.map(function (id) { return id + '\t' + name(id); }).join('\n'), keepId || '');
  }

  function playIds(ids, startAt) {
    queue = ids.slice();
    pushQueue('');
    var b = bridge();
    if (b) b.playAt(startAt || 0);
    curIndex = startAt || 0;
    curId = queue[curIndex] || curId;
    curPos = 0; curDur = dur(curId);
    paintPlayer();
    markActive();
    if (!b) hint.textContent = t('noBridge');
  }

  function paintPlayer() {
    var idle = queue.length === 0;
    if (pIdle) pIdle.hidden = !idle;
    if (pLive) pLive.hidden = idle;
    pName.textContent = name(curId);
    tAll.textContent = fmtDur(curDur);
    tNow.textContent = fmt(curPos);
    var pct = curDur ? Math.min(100, curPos / curDur * 100) : 0;
    fill.style.width = pct + '%';
    knob.style.insetInlineStart = pct + '%';
    playBtn.classList.toggle('playing', playing);
  }

  function poll() {
    var b = bridge();
    if (!b) return;
    var stt;
    try { stt = b.state(); } catch (e) { return; }
    if (stt) {
      var p = stt.split('\u0001');
      playing = p[0] === '1';
      var id = p[1] || '';
      curPos = (parseInt(p[2], 10) || 0) / 1000;
      var d = (parseInt(p[3], 10) || 0) / 1000;
      curIndex = parseInt(p[4], 10);
      if (id && id !== curId) { curId = id; curDur = d || dur(id); }
      if (d > 0) curDur = d;
      if (!seeking) paintPlayer();
      playBtn.classList.toggle('playing', playing);
      markActive();
      if (!document.getElementById('qWrap').hidden) renderQueue();
    }
    var nt = '';
    try { nt = b.notice(); } catch (e) {}
    if (nt && nt.indexOf('missing:') === 0) {
      var mid = nt.substring(8);
      hint.textContent = t('missingA') + ' ' + name(mid) + ' ' + t('missingB');
    } else if (!hint.dataset.fixed) {
      hint.textContent = '';
    }
    refreshDownloads();
  }

  function refreshMode() {
    var b = bridge();
    if (!b) return;
    var m = 0;
    try { m = b.mode(); } catch (e) { return; }
    if (m === capMode) return;
    capMode = m;
    document.body.classList.toggle('mp3', capMode === -1);
    var note = document.getElementById('note');
    if (note) {
      note.hidden = capMode !== -1;
      note.textContent = capMode === -1 ? t('mp3Note') : '';
    }
    paintStates();
  }

  function refreshDownloads() {
    var b = bridge();
    if (!b) return;
    var raw;
    try { raw = b.dlAll(); } catch (e) { return; }
    if (!raw) return;
    var changed = false;
    raw.split('\n').forEach(function (line) {
      if (!line) return;
      var p = line.split('|');
      var id = p[0], s = parseInt(p[1], 10), bytes = parseInt(p[2], 10), pct = parseInt(p[3], 10);
      var prev = dl[id];
      if (!prev || prev.st !== s || prev.bytes !== bytes || prev.pct !== pct) {
        dl[id] = { st: s, bytes: bytes, pct: pct };
        changed = true;
      }
    });
    if (changed) paintStates();
    refreshMode();
  }

  /* ---------------- controls ---------------- */

  playBtn.addEventListener('click', function () {
    var b = bridge();
    if (!b) return;
    if (!queue.length) {
      if (st(curId) === 2) playIds([curId], 0); else askDownload([curId]);
      return;
    }
    b.toggle();
    setTimeout(poll, 120);
  });
  document.getElementById('nextBtn').addEventListener('click', function () { var b = bridge(); if (b) { b.next(); setTimeout(poll, 200); } });
  document.getElementById('prevBtn').addEventListener('click', function () { var b = bridge(); if (b) { b.prev(); setTimeout(poll, 200); } });

  function seekFromEvent(e) {
    var r = scrub.getBoundingClientRect();
    var x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    var frac = document.documentElement.dir === 'rtl' ? 1 - x / r.width : x / r.width;
    frac = Math.max(0, Math.min(1, frac));
    fill.style.width = (frac * 100) + '%';
    knob.style.insetInlineStart = (frac * 100) + '%';
    tNow.textContent = fmt(frac * curDur);
    return Math.round(frac * curDur * 1000);
  }
  scrub.addEventListener('pointerdown', function (e) { seeking = true; scrub.setPointerCapture(e.pointerId); seekFromEvent(e); });
  scrub.addEventListener('pointermove', function (e) { if (seeking) seekFromEvent(e); });
  scrub.addEventListener('pointerup', function (e) {
    if (!seeking) return;
    var ms = seekFromEvent(e);
    seeking = false;
    var b = bridge();
    if (b) b.seek(ms);
  });
  scrub.addEventListener('pointercancel', function () { seeking = false; });

  /* ---------------- search ---------------- */

  function runSearch() {
    query = normAr(qInput.value);
    if (qClear) qClear.hidden = !qInput.value;
    document.body.classList.toggle('searching', !!query);
    render();
    paintStrip();
  }
  if (qInput) {
    qInput.addEventListener('input', runSearch);
    qInput.addEventListener('search', runSearch);
  }
  if (qClear) qClear.addEventListener('click', function () {
    qInput.value = ''; qInput.focus(); runSearch();
  });

  /* ---------------- selection ---------------- */

  function toggleSel(id) { if (sel[id]) delete sel[id]; else sel[id] = true; refreshSelMarks(); }

  document.getElementById('selectBtn').addEventListener('click', function () {
    mode = 'select'; toolbar.hidden = true; selbar.hidden = false;
    document.body.classList.add('selecting'); refreshSelMarks();
  });
  document.getElementById('cancelSelBtn').addEventListener('click', function () {
    mode = 'browse'; sel = {}; toolbar.hidden = false; selbar.hidden = true;
    document.body.classList.remove('selecting'); refreshSelMarks();
  });
  document.getElementById('playSelBtn').addEventListener('click', function () {
    var ids = S.map(function (s) { return s.n; }).filter(function (id) { return sel[id]; });
    if (!ids.length) return;
    var missing = ids.filter(function (id) { return st(id) !== 2; });
    document.getElementById('cancelSelBtn').click();
    if (missing.length) {
      confirmSheet(t('needTitle'), arD(missing.length) + ' ' + t('needBody'), t('dlThem'), function () {
        askDownload(missing);
      }, false);
      return;
    }
    playIds(ids, 0);
  });
  document.getElementById('playAllBtn').addEventListener('click', function () {
    playIds(S.map(function (s) { return s.n; }), 0);
    scrollEl.scrollTop = 0;
  });
  document.getElementById('dlAllBtn').addEventListener('click', function () {
    var ids = S.map(function (s) { return s.n; }).filter(function (id) { return st(id) !== 2; });
    if (!ids.length) return;
    confirmSheet(t('dlAllTitle'),
      arD(ids.length) + ' ' + t('dlAllBody') + ' ' + size(idsBytes(ids)) +
      ' · ' + t('dlAllKeeps') + ' ' + size(idsRetained(ids)),
      t('dlAllOk'), function () { askDownload(ids); }, false);
  });

  /* ---------------- queue sheet ---------------- */

  function renderQueue() {
    var el = document.getElementById('qList');
    if (!queue.length) { el.innerHTML = ''; document.getElementById('qEmpty').hidden = false; return; }
    document.getElementById('qEmpty').hidden = true;
    var html = '';
    queue.forEach(function (id, i) {
      var miss = st(id) !== 2 ? ' miss' : '';
      html += '<li class="qrow' + (id === curId ? ' on' : '') + miss + '" data-i="' + i + '">' +
        '<div class="qidx">' + arD(i + 1) + '</div>' +
        '<div class="qname">' + name(id) + (miss ? ' <span class="qmiss">' + t('notDl') + '</span>' : '') + '</div>' +
        '<div class="qacts">' +
        '<button class="qact" data-act="up" aria-label="up"><svg viewBox="0 0 24 24"><path d="M6 14.5 12 8.5 18 14.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
        '<button class="qact" data-act="down" aria-label="down"><svg viewBox="0 0 24 24"><path d="M6 9.5 12 15.5 18 9.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
        '<button class="qact" data-act="rm" aria-label="remove"><svg viewBox="0 0 24 24"><path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>' +
        '</div></li>';
    });
    el.innerHTML = html;
    Array.prototype.forEach.call(el.querySelectorAll('.qact'), function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var i = +btn.parentNode.parentNode.getAttribute('data-i');
        var act = btn.getAttribute('data-act');
        var keep = curId;
        if (act === 'rm') {
          if (queue[i] === keep && queue.length > 1) return;
          queue.splice(i, 1);
        } else if (act === 'up' && i > 0) {
          var t1 = queue[i - 1]; queue[i - 1] = queue[i]; queue[i] = t1;
        } else if (act === 'down' && i < queue.length - 1) {
          var t2 = queue[i + 1]; queue[i + 1] = queue[i]; queue[i] = t2;
        }
        pushQueue(keep);
        renderQueue();
      });
    });
  }

  document.getElementById('queueBtn').addEventListener('click', function () {
    document.getElementById('qWrap').hidden = false; renderQueue();
  });
  document.getElementById('qClose').onclick = function () { document.getElementById('qWrap').hidden = true; };
  document.getElementById('qScrim').onclick = function () { document.getElementById('qWrap').hidden = true; };

  /* ---------------- wifi switch ---------------- */

  document.getElementById('wifiSw').addEventListener('click', function () {
    var b = bridge();
    if (!b) return;
    var now = b.wifiOnly();
    b.setWifiOnly(!now);
    this.setAttribute('aria-pressed', !now ? 'true' : 'false');
  });

  /* ---------------- language ---------------- */

  var T = {
    ar: { eyebrow: 'القرآن الكريم', sheikh: 'أحمد النفيس', playAll: 'تشغيل الكل', select: 'اختيار',
          selected: 'محددة', playSelected: 'تشغيل المختارة', cancel: 'إلغاء', queue: 'القائمة',
          queueTitle: 'قائمة التشغيل', qEmpty: 'القائمة فارغة', about: 'عن التطبيق', close: 'إغلاق',
          k_reciter: 'التلاوة', k_audio: 'الصوت', k_offline: 'بدون إنترنت', k_fonts: 'الخطوط',
          v_offline: 'التلاوات تُنزَّل مرة واحدة وتُحفظ في الهاتف، ثم تعمل بدون أي اتصال.',
          colophon: 'تلاوة الشيخ أحمد النفيس · الصوت من mp3quran.net',
          dlAll: 'تنزيل الكل', wifi: 'واي فاي فقط', dlAllTitle: 'تنزيل كل السور',
          dlAllBody: 'سورة · ينزل', dlAllKeeps: 'يبقى نحو', dlAllOk: 'ابدأ التنزيل', delete: 'حذف التنزيل',
          onPhone: 'على الهاتف', searchPh: 'ابحث باسم السورة أو رقمها', noRes: 'لا توجد سورة بهذا الاسم أو الرقم',
          pinnedNow: 'محفوظة دائمًا على الهاتف', unpinnedNow: 'لم تعد محفوظة دائمًا',
          keepBody: 'هذه السورة محفوظة دائمًا على الهاتف. لو ألغيتِ الحفظ تقدرين تمسحينها بعدها.', keepOk: 'إلغاء الحفظ',
          waitWifi: 'بانتظار الواي فاي', waitNet: 'بانتظار الاتصال',
          waitWifiLine: 'السور المحفوظة بانتظار الواي فاي لتنزيلها.',
          waitUnknownLine: 'السور المحفوظة محتاجة تتنزّل مرة واحدة. مش هقدر أعرف إنتي على واي فاي ولا بيانات، فمش هنزّل من غير ما تقولي.', dlNow: 'تنزيل الآن',
          waitNetLine: 'لا يوجد اتصال. ستُنزَّل السور المحفوظة لما يرجع الإنترنت.',
          allowMobile: 'تنزيل ببيانات الموبايل', idleLine: 'لم تبدأ التلاوة بعد', emptyDl: 'لم تنزّل شيئًا بعد. نزّل ما تحب سماعه وستبقى السور على هاتفك.', nothingYet: 'لم ينزل شيء بعد', kept: 'يبقى', keptAsIs: 'يبقى كما هو', downloading: 'ينزل الآن',
          needTitle: 'سور غير منزّلة', needBody: 'من المختارة ليست على الهاتف بعد.', dlThem: 'تنزيلها الآن',
          notDl: 'غير منزّلة', noBridge: 'المشغّل غير متاح', noNetTitle: 'لا يوجد اتصال',
          noNetBody: 'التنزيل يحتاج اتصالًا بالإنترنت. التلاوات المنزّلة تعمل بدونه.',
          missingA: 'سورة', missingB: 'غير منزّلة، فتوقف التشغيل.',
          mp3Note: 'جهازك لا يستطيع ضغط الصوت، فتُحفظ السور كما هي وأحجامها أكبر.' },
    en: { eyebrow: 'The Holy Qur’an', sheikh: 'Ahmed Al-Nafis', playAll: 'Play all', select: 'Select',
          selected: 'selected', playSelected: 'Play selected', cancel: 'Cancel', queue: 'Queue',
          queueTitle: 'Play queue', qEmpty: 'The queue is empty', about: 'About', close: 'Close',
          k_reciter: 'Recitation', k_audio: 'Audio', k_offline: 'Offline', k_fonts: 'Typefaces',
          v_offline: 'Each surah downloads once and stays on the phone, then plays with no connection.',
          colophon: 'Recited by Sheikh Ahmed Al-Nafis · Audio from mp3quran.net',
          dlAll: 'Download all', wifi: 'Wi-Fi only', dlAllTitle: 'Download every surah',
          dlAllBody: 'surahs · downloads', dlAllKeeps: 'keeps about', dlAllOk: 'Start download', delete: 'Delete download',
          onPhone: 'on phone', searchPh: 'Search by name or number', noRes: 'No surah matches that name or number',
          pinnedNow: 'Always kept on the phone', unpinnedNow: 'No longer always kept',
          keepBody: 'This surah is always kept on the phone. Turn that off and you can delete it.', keepOk: 'Stop keeping it',
          waitWifi: 'waiting for Wi-Fi', waitNet: 'waiting for a connection',
          waitWifiLine: 'The kept surahs are waiting for Wi-Fi.',
          waitUnknownLine: 'The kept surahs need one download. This browser does not say whether you are on Wi-Fi, so nothing starts on its own.', dlNow: 'Download now',
          waitNetLine: 'No connection. The kept surahs download when it is back.',
          allowMobile: 'Download on mobile data', idleLine: 'nothing playing yet', emptyDl: 'Nothing downloaded yet. Download what you like and the surahs stay on your phone.', nothingYet: 'nothing downloaded yet', kept: 'kept', keptAsIs: 'kept as is', downloading: 'downloading',
          needTitle: 'Not downloaded', needBody: 'of the selection is not on the phone yet.', dlThem: 'Download them',
          notDl: 'not downloaded', noBridge: 'Player unavailable', noNetTitle: 'No connection',
          noNetBody: 'Downloading needs a connection. Downloaded surahs play without one.',
          missingA: 'Surah', missingB: 'is not downloaded, so playback stopped.',
          mp3Note: 'This device cannot compress audio, so surahs are kept as they are and take more space.' }
  };
  function t(k) { return T[lang][k] || k; }

  function applyLang() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.body.dir = lang === 'ar' ? 'rtl' : 'ltr';
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
      var k = el.getAttribute('data-i18n');
      if (T[lang][k]) el.textContent = T[lang][k];
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-ph]'), function (el) {
      var k = el.getAttribute('data-i18n-ph');
      if (T[lang][k]) el.setAttribute('placeholder', T[lang][k]);
    });
    langBtn.textContent = lang === 'ar' ? 'EN' : 'ع';
    render(); refreshSelMarks(); paintPlayer();
  }
  langBtn.addEventListener('click', function () { lang = lang === 'ar' ? 'en' : 'ar'; applyLang(); });

  document.getElementById('infoBtn').addEventListener('click', function () { document.getElementById('sheetWrap').hidden = false; });
  document.getElementById('scrim').addEventListener('click', function () { document.getElementById('sheetWrap').hidden = true; });
  document.getElementById('sheetClose').addEventListener('click', function () { document.getElementById('sheetWrap').hidden = true; });

  var b0 = bridge();
  if (b0) {
    try { b0.probe(); } catch (e) {}
    b0.setIds(idsCsv);
    b0.clearNotice();
    var qs = '';
    try { qs = b0.queueIds(); } catch (e) {}
    if (qs) { queue = qs.split(',').filter(Boolean); curDur = dur(queue[0] || curId); }
  }
  loadPins();
  render();
  curDur = dur(curId);
  paintPlayer();
  refreshDownloads();
  paintAuto();
  setTimeout(autoPump, 800);
  setInterval(function () { autoPump(); }, 30000);
  setInterval(poll, 500);
  poll();
})();
