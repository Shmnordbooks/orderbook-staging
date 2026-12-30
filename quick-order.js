/* ============================================================
   QUICK ORDER: paste a list of item codes, or load an Excel / CSV
   file (an earlier order from this portal works as it is), check
   the lines, and add them to the order in one go.
   - Works on every page; adds to all catalogs at once.
   - Codes, names and stock are read from the catalog pages
     themselves when the window opens, so they are always the same
     as what the pages show. Nothing to maintain here.
   - Nothing is sent anywhere: the file is read in the browser.
   Opens from: "Quick Order" in the menu, the cart panel, the main
   page, the Order Summary, or  ShimanoQuickOrder.open('CODE 2')
   ============================================================ */
(function () {
  'use strict';
  if (window.ShimanoQuickOrder) return;
  var PAGES = [['hardgoods', 'HARDGOODS'], ['shoes', 'SHOES'], ['pedals', 'PEDALS'], ['lazer', 'LAZER'], ['eyewear', 'EYEWEAR'],
    ['pro', 'PRO'], ['softgoods', 'SOFTGOODS'], ['bikefitting', 'BIKEFITTING.COM']];
  var KEY = 'shimano_all_orders', PEDALS_KEY = 'shimano_pedals_order';
  var XLSX_URL = 'https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js';
  var MAX_LINES = 1000, MAX_QTY = 9999;
  var index = null, loading = null, lines = [], dlg = null, lastFocus = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function $(q) { return dlg.querySelector(q); }
  function pageId() { return (document.body && document.body.getAttribute('data-catalog') || '').toLowerCase(); }
  function cart() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }

  /* ---------- product index, read from the catalog pages ---------- */
  function field(o, names) {
    var m = new RegExp('(?:^|[{,\\s])["\']?(?:' + names + ')["\']?\\s*:\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|\'((?:[^\'\\\\]|\\\\.)*)\')').exec(o);
    if (!m) return null;
    var v = m[1] != null ? m[1] : m[2];
    return v.replace(/\\u([0-9a-fA-F]{4})/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); }).replace(/\\(.)/g, '$1').trim();
  }
  function parsePage(text, cat, into) {
    var re = /\{[^{}]*\}/g, m, o, code, st, etd, s;
    while ((m = re.exec(text))) {
      o = m[0];
      if (o.length > 3000) continue;
      code = field(o, 'code|sku|s');
      if (!code || !/^[A-Za-z0-9._-]{5,}$/.test(code)) continue;
      st = field(o, 'status|st'); etd = field(o, 'etd|ed') || '';
      if (st == null && !/etd/.test(o)) continue;
      s = String(st == null ? etd : st).toLowerCase();
      if (s === 'available' || s === 'a') s = 'available';
      else if (s === 'etd' || s === 'e') s = 'etd';
      else if (st == null && s && !/^unavail|^n\/a$/.test(s)) s = 'etd';
      else s = 'unavailable';
      var k = norm(code), old = into[k];
      if (old && (old.status !== 'unavailable' || s === 'unavailable')) continue;     /* same item in a groupset: keep the first orderable one */
      into[k] = { code: code, cat: cat, d1: field(o, 'desc1|d1') || '', d2: field(o, 'desc2|d2') || '', status: s, etd: s === 'etd' ? etd : '' };
    }
  }
  function loadIndex() {
    if (index) return Promise.resolve(index);
    if (loading) return loading;
    var idx = {}, failed = [];
    loading = Promise.all(PAGES.map(function (p) {
      return fetch(p[0] + '.html').then(function (r) {
        if (!r.ok) throw 0;
        return r.text();
      }).then(function (t) { var part = {}; parsePage(t, p[0], part); return part; })
        .catch(function () { failed.push(p[1]); return {}; });
    })).then(function (parts) {
      parts.forEach(function (part) { Object.keys(part).forEach(function (k) { if (!idx[k] || idx[k].status === 'unavailable') idx[k] = part[k]; }); });
      loading = null;
      if (!Object.keys(idx).length) throw new Error('offline');
      idx = { items: idx, failed: failed };
      if (!failed.length) index = idx;
      return idx;
    });
    loading.catch(function () { loading = null; });
    return loading;
  }
  function script(url) {
    return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = url; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  }
  function loadEAN() {
    if (window.SHIMANO_PRODUCT_INFO) return Promise.resolve();
    return script('product-info.js?v=' + Math.floor(Date.now() / 3600000)).catch(function () {});
  }

  /* ---------- reading the list ---------- */
  function toQty(v) {
    if (typeof v === 'number') return v > 0 ? Math.round(v) : 0;
    var m = /^\s*[x\u00d7*]?\s*(\d{1,5})(?:[.,]0+)?\s*(?:[x\u00d7*]|pcs?\.?|pieces?|ea|units?)?\s*$/i.exec(String(v == null ? '' : v));
    return m ? parseInt(m[1], 10) : 0;
  }
  /* one text line -> {code, qty}; the known code wins, then the first token that looks like one */
  function readLine(line, known) {
    var cells = line.split(/[\t;|,]+|\s+/).map(function (x) { return x.replace(/^["'(]+|["'):]+$/g, ''); }).filter(Boolean);
    if (!cells.length) return null;
    var at = -1, i, k;
    for (i = 0; i < cells.length && at < 0; i++) if (known(cells[i])) at = i;
    if (at < 0) for (i = 0; i < cells.length && at < 0; i++) { k = norm(cells[i]); if (k.length >= 6 && /\d/.test(k) && !toQty(cells[i])) at = i; }
    if (at < 0) return null;
    var q = 0;
    q = toQty(cells[at + 1]);                                                  /* right after the code, else the last number on the line */
    for (i = cells.length - 1; i > at && !q; i--) q = toQty(cells[i]);
    for (i = at - 1; i >= 0 && !q; i--) q = toQty(cells[i]);
    return { code: cells[at], qty: q || 1 };
  }
  function readText(t, known) {
    var tab = t.split(/\r?\n/).filter(function (l) { return l.trim(); }).map(function (l) { return l.split('\t'); });
    if (tab.some(function (r) { return r.length > 2; })) { var sh = readSheet(tab, known); if (sh.rows.length) return sh; }   /* whole rows copied from Excel */
    var out = [], skipped = 0;
    t.split(/\r?\n/).forEach(function (l) {
      if (!l.trim()) return;
      var r = readLine(l, known);
      if (r) out.push(r); else skipped++;
    });
    return { rows: out, skipped: skipped };
  }
  /* sheet = array of rows. Uses the "Item Code" and "QTY" headings; without them, finds the columns by content */
  function readSheet(rows, known) {
    var H_CODE = /^(item\s*(code|no\.?|number)?|sku|code|article(\s*(code|no\.?|number))?|part\s*(no\.?|number)|product\s*code|ean|barcode)$/i,
        H_QTY = /^(qty|quantity|order\s*(qty|quantity)|pcs|pieces|amount\s*ordered|adet|miktar)\.?$/i;
    var c = -1, q = -1, start = 0, i, j, r;
    for (i = 0; i < Math.min(rows.length, 40) && c < 0; i++) {
      r = rows[i] || [];
      var cc = -1, qq = -1;
      for (j = 0; j < r.length; j++) {
        var h = String(r[j] == null ? '' : r[j]).trim();
        if (cc < 0 && H_CODE.test(h)) cc = j;
        if (qq < 0 && H_QTY.test(h)) qq = j;
      }
      if (cc >= 0 && qq >= 0) { c = cc; q = qq; start = i + 1; }
    }
    if (c < 0) {
      var hits = {}, best = 0;
      rows.forEach(function (x) { (x || []).forEach(function (v, n) { if (v !== '' && v != null && known(String(v))) { hits[n] = (hits[n] || 0) + 1; if (hits[n] > best) { best = hits[n]; c = n; } } }); });
      if (c < 0) return { rows: [], skipped: 0 };
      var width = 0, top = 0;
      rows.forEach(function (x) { width = Math.max(width, (x || []).length); });
      for (j = 0; j < width; j++) {
        if (j === c) continue;
        var n = 0;
        rows.forEach(function (x) { if (x && x[c] != null && known(String(x[c])) && toQty(x[j]) && toQty(x[j]) <= MAX_QTY) n++; });
        if (n > top) { top = n; q = j; }
      }
    }
    var out = [], sk = 0;
    for (i = start; i < rows.length; i++) {
      r = rows[i] || [];
      var code = String(r[c] == null ? '' : r[c]).trim();
      if (!code || !/\d/.test(code) || norm(code).length < 5) continue;
      var qty = q < 0 ? 1 : toQty(r[q]);
      if (!qty) { if (known(code)) sk++; continue; }           /* price lists: only the lines with a quantity count */
      out.push({ code: code, qty: qty });
    }
    return { rows: out, skipped: sk };
  }
  function readFile(file) {
    return new Promise(function (ok, no) {
      var fr = new FileReader();
      fr.onerror = no; fr.onload = function () { ok(fr.result); };
      if (/\.(csv|txt|tsv)$/i.test(file.name)) fr.readAsText(file); else fr.readAsArrayBuffer(file);
    });
  }
  function csvRows(t) {
    var first = t.split(/\r?\n/).slice(0, 5).join('\n'), sep = [';', '\t', ','].sort(function (a, b) { return first.split(b).length - first.split(a).length; })[0];
    return t.replace(/^\ufeff/, '').split(/\r?\n/).map(function (l) {
      var out = [], cur = '', q = false;
      for (var i = 0; i < l.length; i++) {
        var ch = l[i];
        if (ch === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
        else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch;
      }
      out.push(cur); return out;
    });
  }

  /* ---------- check: match lines with the catalogs ---------- */
  function check(res, idx) {
    var by = {}, order = [], eans = {}, info = window.SHIMANO_PRODUCT_INFO || {};
    if (res.rows.some(function (r) { return /^\d{12,14}$/.test(norm(r.code)); }))
      Object.keys(info).forEach(function (c) { if (info[c][0]) eans[String(info[c][0]).replace(/^0+/, '')] = c; });
    res.rows.slice(0, MAX_LINES).forEach(function (r) {
      var k = norm(r.code), it = idx.items[k];
      if (!it && eans[k.replace(/^0+/, '')]) { k = norm(eans[k.replace(/^0+/, '')]); it = idx.items[k]; }
      if (by[k]) { by[k].qty = Math.min(MAX_QTY, by[k].qty + r.qty); by[k].merged = true; return; }
      by[k] = { typed: r.code, item: it || null, qty: Math.min(MAX_QTY, r.qty) };
      order.push(k);
    });
    var rank = function (l) { return !l.item ? 0 : l.item.status === 'unavailable' ? 1 : 2; };   /* problems first */
    lines = order.map(function (k) { return by[k]; });
    lines = lines.map(function (l, i) { return [l, i]; }).sort(function (a, b) { return rank(a[0]) - rank(b[0]) || a[1] - b[1]; }).map(function (x) { return x[0]; });
  }
  function etdText(v) {
    if (window.ShimanoPricing && ShimanoPricing.fmtEtd) return ShimanoPricing.fmtEtd(v);
    var m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(v || '');
    return m ? +m[3] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1] + ' ' + m[1] : (v || '');
  }
  function good(l) { return l.item && l.item.status !== 'unavailable' && l.qty > 0; }
  function label(cat) { for (var i = 0; i < PAGES.length; i++) if (PAGES[i][0] === cat) return PAGES[i][1]; return cat; }

  /* ---------- add to the order ---------- */
  function addAll() {
    var shared = cart(), here = pageId(), n = 0, pcs = 0, touched = [];
    lines.filter(good).forEach(function (l) {
      var it = l.item, slot = shared[it.cat] || (shared[it.cat] = {}), cur = slot[it.code];
      var qty = Math.min(MAX_QTY, (cur ? parseInt(cur.qty, 10) || 0 : 0) + l.qty);
      var e = { qty: qty, desc1: (cur && cur.desc1) || it.d1, desc2: (cur && cur.desc2) || it.d2, price: '' };
      if (it.cat === 'softgoods' || it.cat === 'bikefitting') { e.status = it.status; e.etd = it.etd; }
      slot[it.code] = e; n++; pcs += l.qty;
      if (it.cat === here) {                                   /* the open page keeps its own copy: fill it too */
        if (here === 'hardgoods' && window.orderList) window.orderList[it.code] = { qty: qty, desc: e.desc1, desc2: e.desc2 };
        else if (window.orderMap) window.orderMap[it.code] = { qty: qty, desc1: e.desc1, desc2: e.desc2, status: it.status, etd: it.etd, price: '' };
        touched.push([it.code, qty]);
      } else if (it.cat === 'pedals') {
        try {
          var own = JSON.parse(localStorage.getItem(PEDALS_KEY)) || {};
          if (Object.keys(own).length) { own[it.code] = { qty: qty, desc1: e.desc1, desc2: e.desc2, status: it.status, etd: it.etd, price: '' }; localStorage.setItem(PEDALS_KEY, JSON.stringify(own)); }
        } catch (x) {}
      }
    });
    try { localStorage.setItem(KEY, JSON.stringify(shared)); } catch (x) { return null; }
    if (touched.length && typeof window._aoSetQty === 'function') touched.forEach(function (t) { window._aoSetQty(here, t[0], t[1]); });
    if (typeof window._aoRefresh === 'function') window._aoRefresh();
    try { if (typeof summaryPageOpen !== 'undefined' && summaryPageOpen && typeof renderSummaryPage === 'function') renderSummaryPage(); } catch (x) {}
    try { if (typeof updateSummaryChip === 'function') updateSummaryChip(); } catch (x) {}
    return { n: n, pcs: pcs };
  }

  /* ---------- window ---------- */
  function css() {
    var s = document.createElement('style');
    s.textContent = [
      '#qo{position:fixed;inset:0;z-index:20000;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.62);font-family:Barlow,Arial,sans-serif;color:#e8eef5;font-size:15px;line-height:1.45}',
      '#qo.on{display:flex}#qo *{box-sizing:border-box}',
      '#qo .qo-w{display:flex;flex-direction:column;width:min(920px,calc(100vw - 32px));max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);background:#111823;border:1px solid rgba(255,255,255,.16);border-radius:12px;overflow:hidden;text-align:left}',
      '#qo .qo-h{display:flex;align-items:center;justify-content:space-between;padding:16px 20px 12px}',
      '#qo h2{margin:0;font:700 24px/1.1 "Barlow Condensed",Arial,sans-serif;letter-spacing:.02em;color:#fff;text-transform:none}',
      '#qo .qo-x{width:40px;height:40px;margin:-6px -8px -6px 0;border:0;border-radius:8px;background:none;color:#fff;font-size:26px;line-height:1;cursor:pointer}#qo .qo-x:hover{background:rgba(255,255,255,.1)}',
      '#qo .qo-b{padding:0 20px 16px;overflow:auto;-webkit-overflow-scrolling:touch;min-height:0}',
      '#qo p{margin:0 0 10px;color:#b9c6d6;font-size:15px}',
      '#qo textarea{display:block;width:100%;height:190px;padding:12px;border:1px solid rgba(255,255,255,.22);border-radius:8px;background:#0a0f17;color:#fff;font:16px/1.5 ui-monospace,Consolas,Menlo,monospace;resize:vertical}',
      '#qo textarea::placeholder{color:#8596a9}',
      '#qo .qo-file{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:12px;padding:12px;border:1px dashed rgba(255,255,255,.28);border-radius:8px;color:#b9c6d6}#qo .qo-file.drag{border-color:#1a9be6;background:rgba(26,155,230,.1)}',
      '#qo .qo-file span{flex:1 1 220px}#qo input[type=file]{position:absolute;width:1px;height:1px;opacity:0}',
      '#qo .btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 18px;border:1px solid rgba(255,255,255,.28);border-radius:8px;background:none;color:#fff;font:600 16px/1 Barlow,Arial,sans-serif;letter-spacing:0;text-transform:none;text-decoration:none;cursor:pointer}',
      '#qo .btn:hover{background:rgba(255,255,255,.08)}#qo .btn.go{background:#0077b8;border-color:#0077b8}#qo .btn.go:hover{background:#0a8ad0}#qo .btn[disabled]{opacity:.45;cursor:default}',
      '#qo .qo-b:focus{outline:none}#qo :focus-visible:not(.qo-b){outline:3px solid #7cc8f5;outline-offset:2px}',
      '#qo .qo-f{display:flex;align-items:center;gap:10px;padding:14px 20px;border-top:1px solid rgba(255,255,255,.12)}#qo .qo-f .sp{flex:1;color:#b9c6d6}',
      '#qo .qo-msg{margin:12px 0 0;padding:10px 12px;border-radius:8px;background:rgba(245,166,35,.14);color:#ffd48a}#qo .qo-msg:empty{display:none}',
      '#qo .qo-sum{display:flex;flex-wrap:wrap;gap:6px 18px;margin:0 0 12px;color:#d3deea}#qo .qo-sum b{color:#fff}#qo .bad{color:#ff9d9d}#qo .etd{color:#ffc266}#qo .ok{color:#3fdcaa}',
      '#qo table{width:100%;border-collapse:collapse}#qo th{padding:6px 10px 6px 0;text-align:left;font-weight:600;font-size:13px;color:#9fb0c2;background:none;letter-spacing:0;text-transform:none;border:0}',
      '#qo td{padding:9px 10px 9px 0;border-top:1px solid rgba(255,255,255,.1);vertical-align:middle;font-size:15px;color:#e8eef5;background:none}#qo td small{display:block;color:#9fb0c2;font-size:13px}',
      '#qo .r{text-align:right}#qo .c{font-weight:600;white-space:nowrap}#qo .st{white-space:nowrap;font-weight:600}',
      '#qo td input{width:70px;height:38px;border:1px solid rgba(255,255,255,.24);border-radius:6px;background:#0a0f17;color:#fff;text-align:center;font:16px Barlow,Arial,sans-serif}',
      '#qo .del{width:36px;height:36px;border:0;border-radius:6px;background:none;color:#9fb0c2;font-size:20px;cursor:pointer}#qo .del:hover{background:rgba(255,255,255,.1);color:#fff}',
      '#qo .done{padding:26px 0 20px;text-align:center}#qo .done b{display:block;margin-bottom:6px;font:700 26px/1.2 "Barlow Condensed",Arial,sans-serif;color:#fff}',
      '@media(max-width:640px){#qo .qo-w{width:100vw;height:100vh;height:100dvh;max-height:none;border:0;border-radius:0}#qo .qo-b{flex:1}#qo .qo-h,#qo .qo-b,#qo .qo-f{padding-left:16px;padding-right:16px}#qo .qo-f{flex-wrap:wrap}#qo .qo-f .sp{flex:1 0 100%}#qo .qo-f .btn{flex:1}',
        '#qo thead{display:none}#qo tr{display:grid;grid-template-columns:1fr auto auto;gap:2px 10px;padding:12px 0;border-top:1px solid rgba(255,255,255,.12)}#qo td{padding:0;border:0}#qo td.c{grid-column:1;grid-row:1}#qo td.d{grid-column:1/-1;grid-row:2}#qo td.st{grid-column:1;grid-row:3;align-self:center}#qo td.q{grid-column:2;grid-row:3}#qo td.p{grid-column:2/-1;grid-row:1}#qo td.x{grid-column:3;grid-row:3}}'
    ].join('\n');
    document.head.appendChild(s);
  }
  function build() {
    css();
    dlg = document.createElement('div'); dlg.id = 'qo';
    dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-labelledby', 'qoT');
    dlg.innerHTML = '<div class="qo-w"><div class="qo-h"><h2 id="qoT">Quick order</h2><button type="button" class="qo-x" aria-label="Close">\u00d7</button></div><div class="qo-b" tabindex="-1"></div><div class="qo-f"></div></div>';
    document.body.appendChild(dlg);
    $('.qo-x').onclick = close;
    dlg.addEventListener('mousedown', function (e) { if (e.target === dlg && !lines.length) close(); });
    dlg.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
      if (e.key !== 'Tab') return;
      var f = [].filter.call(dlg.querySelectorAll('button,input,textarea,a[href]'), function (x) { return !x.disabled && x.offsetWidth; });
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
  }
  function msg(t) { var m = $('.qo-msg'); if (m) m.textContent = t || ''; }
  var draft = '';
  function stepInput() {
    lines = [];
    $('.qo-b').innerHTML = '<p>Paste your list below, one item per line: item code (or EAN), then the quantity. You can copy the two columns straight from Excel.</p>' +
      '<textarea spellcheck="false" autocapitalize="characters" autocomplete="off" aria-label="Item codes and quantities" placeholder="ICSM8100051  10&#10;IPDR9300  2&#10;ESHRC910MCB01S42000  1"></textarea>' +
      '<div class="qo-file"><span>Or load an Excel or CSV file. An order you exported from this site works as it is.</span><button type="button" class="btn" id="qoPick">Choose file</button><input type="file" tabindex="-1" aria-hidden="true" accept=".xlsx,.xls,.csv,.txt"></div>' +
      '<div class="qo-msg" role="status"></div>';
    $('.qo-f').innerHTML = '<span class="sp"></span><button type="button" class="btn go" id="qoCheck">Check list</button>';
    var ta = $('textarea'), fi = $('input[type=file]'), box = $('.qo-file');
    ta.value = draft; ta.oninput = function () { draft = ta.value; };
    $('#qoPick').onclick = function () { fi.click(); };
    fi.onchange = function () { if (fi.files[0]) useFile(fi.files[0]); fi.value = ''; };
    ['dragover', 'dragleave', 'drop'].forEach(function (ev) {
      box.addEventListener(ev, function (e) { e.preventDefault(); box.classList.toggle('drag', ev === 'dragover'); if (ev === 'drop' && e.dataTransfer.files[0]) useFile(e.dataTransfer.files[0]); });
    });
    $('#qoCheck').onclick = function () {
      if (!ta.value.trim()) { msg('Paste at least one item code first.'); ta.focus(); return; }
      run(function (known) { return readText(ta.value, known); });
    };
    if (window.matchMedia('(hover:hover)').matches) ta.focus(); else $('.qo-b').focus();
  }
  function busy(on) { [].forEach.call(dlg.querySelectorAll('.qo-f .btn,#qoPick'), function (b) { b.disabled = on; }); var g = $('#qoCheck'); if (g) g.textContent = on ? 'Checking\u2026' : 'Check list'; }
  function run(reader) {
    busy(true); msg('');
    return Promise.all([loadIndex(), loadEAN()]).then(function (r) {
      var idx = r[0], info = window.SHIMANO_PRODUCT_INFO || {}, eans = null;
      var known = function (c) {
        var k = norm(c);
        if (idx.items[k]) return true;
        if (!/^\d{12,14}$/.test(k)) return false;
        if (!eans) { eans = {}; Object.keys(info).forEach(function (x) { if (info[x][0]) eans[String(info[x][0]).replace(/^0+/, '')] = 1; }); }
        return !!eans[k.replace(/^0+/, '')];
      };
      return Promise.resolve(reader(known)).then(function (res) {
        if (!dlg.classList.contains('on')) return;
        busy(false);
        if (!res.rows.length) { msg('No item codes with a quantity were found. Check that the list has a code and a quantity on each line.'); return; }
        check(res, idx);
        stepCheck(res, idx);
      });
    }).catch(function () { busy(false); msg('The list could not be read. Check your internet connection and the file, then try again.'); });
  }
  function useFile(f) {
    if (f.size > 15e6) { msg('This file is larger than 15 MB. Save only the order lines to a new file and try again.'); return; }
    run(function (known) {
      return readFile(f).then(function (data) {
        if (typeof data === 'string') return readSheet(csvRows(data), known);
        var prev = window.XLSX;
        return (prev && prev.read ? Promise.resolve(prev) : script(XLSX_URL).then(function () { return window.XLSX; })).then(function (X) {
          var wb = X.read(new Uint8Array(data), { type: 'array' }), all = { rows: [], skipped: 0 };
          for (var i = 0; i < wb.SheetNames.length && !all.rows.length; i++)       /* first sheet that holds an order */
            all = readSheet(X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[i]], { header: 1, raw: true, defval: '' }), known);
          return all;
        });
      });
    });
  }
  function stepCheck(res, idx) {
    var P = window.ShimanoPricing, inCart = cart();
    function draw() {
      var a = lines.filter(function (l) { return good(l) && l.item.status === 'available'; }).length,
          e = lines.filter(function (l) { return good(l) && l.item.status === 'etd'; }).length,
          na = lines.filter(function (l) { return l.item && l.item.status === 'unavailable'; }).length,
          nf = lines.filter(function (l) { return !l.item; }).length, ok = lines.filter(good).length, total = 0, noPrice = 0;
      if (P) lines.filter(good).forEach(function (l) { var p = P.info(l.item.code, l.item.status); if (p) total += p.net * l.qty; else noPrice++; });
      $('.qo-sum').innerHTML = '<span><b>' + a + '</b> <span class="ok">in stock</span></span>' + (e ? '<span><b>' + e + '</b> <span class="etd">arriving later</span></span>' : '') +
        (na ? '<span><b>' + na + '</b> <span class="bad">not available</span></span>' : '') + (nf ? '<span><b>' + nf + '</b> <span class="bad">not found</span></span>' : '');
      $('.sp').textContent = P && total ? 'List total ' + P.eur(total) + (noPrice ? ' + ' + noPrice + ' on request' : '') : '';
      var b = $('#qoAdd'); b.disabled = !ok; b.textContent = ok ? 'Add ' + ok + (ok === 1 ? ' item' : ' items') + ' to order' : 'Nothing to add';
    }
    var h = '<div class="qo-sum" role="status"></div>';
    if (idx.failed.length) h += '<div class="qo-msg" style="margin:0 0 12px">Could not load: ' + esc(idx.failed.join(', ')) + '. Items from there show as not found. Go back and check the list again.</div>';
    if (res.rows.length > MAX_LINES) h += '<div class="qo-msg" style="margin:0 0 12px">Only the first ' + MAX_LINES + ' lines are shown. Add the rest as a second list.</div>';
    if (res.skipped) h += '<p>' + res.skipped + (res.skipped === 1 ? ' line without a code or quantity was' : ' lines without a code or quantity were') + ' left out.</p>';
    h += '<table><thead><tr><th>Item code</th><th>Description</th><th>Stock</th>' + (P ? '<th class="r">Price</th>' : '') + '<th>Qty</th><th></th></tr></thead><tbody>';
    lines.forEach(function (l, i) {
      var it = l.item, p = P && it ? P.info(it.code, it.status) : null, had = it && inCart[it.cat] && inCart[it.cat][it.code];
      var st = !it ? '<span class="bad">Not found</span>' : it.status === 'available' ? '<span class="ok">In stock</span>' : it.status === 'etd' ? '<span class="etd">' + (it.etd ? 'ETD ' + esc(etdText(it.etd)) : 'ETD') + '</span>' : '<span class="bad">Not available</span>';
      h += '<tr data-i="' + i + '"><td class="c">' + esc(it ? it.code : l.typed) + '</td><td class="d">' + (it ? esc(it.d1) + '<small>' + esc(label(it.cat) + (it.d2 ? ' \u00b7 ' + it.d2 : '')) +
        (l.merged ? ' \u00b7 listed more than once, quantities added up' : '') + (had ? ' \u00b7 ' + (parseInt(had.qty, 10) || 0) + ' already in your order' : '') + '</small>' :
        '<small>This code is not in the catalogues. Check it, or it may have been discontinued.</small>') + '</td><td class="st">' + st + '</td>' +
        (P ? '<td class="r p">' + (it && it.status === 'unavailable' ? '' : p ? P.eur(p.net) : it ? '<small>On request</small>' : '') + '</td>' : '') +
        '<td class="q">' + (it && it.status !== 'unavailable' ? '<input type="number" inputmode="numeric" min="1" max="' + MAX_QTY + '" value="' + l.qty + '" aria-label="Quantity of ' + esc(it.code) + '">' : '') + '</td>' +
        '<td class="x"><button type="button" class="del" aria-label="Remove ' + esc(it ? it.code : l.typed) + '">\u00d7</button></td></tr>';
    });
    $('.qo-b').innerHTML = h + '</tbody></table>';
    $('.qo-f').innerHTML = '<span class="sp"></span><button type="button" class="btn" id="qoBack">Back</button><button type="button" class="btn go" id="qoAdd"></button>';
    $('.qo-b').scrollTop = 0;
    var tb = $('tbody');
    tb.addEventListener('input', function (e) { var l = lines[e.target.closest('tr').dataset.i]; l.qty = Math.max(0, Math.min(MAX_QTY, parseInt(e.target.value, 10) || 0)); draw(); });
    tb.addEventListener('click', function (e) {
      if (!e.target.classList.contains('del')) return;
      var tr = e.target.closest('tr'); lines[tr.dataset.i] = { item: null, gone: true, qty: 0 };
      var next = tr.nextElementSibling || tr.previousElementSibling; tr.remove();
      var left = lines; lines = lines.filter(function (l) { return !l.gone; });
      [].forEach.call(tb.children, function (r) { r.dataset.i = lines.indexOf(left[r.dataset.i]); });
      if (!lines.length) { stepInput(); return; }
      draw(); if (next) next.querySelector('.del').focus();
    });
    $('#qoBack').onclick = stepInput;
    $('#qoAdd').onclick = function () {
      var r = addAll();
      if (!r) { $('.sp').textContent = 'Your browser did not save the order. Free some space and try again.'; return; }
      draft = ''; lines = [];
      $('.qo-b').innerHTML = '<div class="done" role="status"><b>' + r.n + (r.n === 1 ? ' item' : ' items') + ' added to your order</b><p>' + r.pcs + ' pcs. Check the quantities and export the order from the Order Summary.</p></div>';
      $('.qo-f').innerHTML = '<button type="button" class="btn" id="qoMore">Add another list</button><span class="sp"></span><a class="btn go" href="hardgoods.html?skip=true#openOrderSummary" id="qoGo">Open Order Summary</a>';
      $('#qoMore').onclick = stepInput;
      $('#qoGo').onclick = function (e) {
        close();
        if (pageId() === 'hardgoods' && typeof openSummaryPage === 'function') { e.preventDefault(); if (typeof window._aoClose === 'function') window._aoClose(); openSummaryPage(); }
      };
      $('#qoGo').focus();
    };
    draw();
    $('#qoAdd').disabled ? $('#qoBack').focus() : $('#qoAdd').focus();
  }
  function open(text) {
    if (!dlg) build();
    if (typeof text === 'string' && text) draft = text;
    lastFocus = document.activeElement;
    document.documentElement.classList.remove('mnav-open');
    dlg.classList.add('on'); document.documentElement.style.overflow = 'hidden';
    stepInput();
    loadIndex().catch(function () {}); loadEAN();          /* start early, so "Check list" answers at once */
  }
  function close() {
    dlg.classList.remove('on'); document.documentElement.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  /* ---------- ways in ---------- */
  function links() {
    var os = document.getElementById('summaryChip') || document.getElementById('sharedOrderSummaryBtn') || document.querySelector('.sidebar a[href*="openOrderSummary"]');
    if (os && !document.getElementById('qoChip')) {
      var c = document.createElement('button'); c.type = 'button'; c.id = 'qoChip'; c.className = os.classList.contains('sb-chip') ? 'sb-chip' : 'cat-chip';
      c.style.cssText = 'margin:2px 8px;width:calc(100% - 16px);text-align:left;cursor:pointer;';
      c.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px;flex-shrink:0"><path d="M9 6h12M9 12h12M9 18h7"/><path d="M4 5v3M2.5 6.5h3M4 11v3M2.5 12.5h3"/></svg> Quick Order';
      c.onclick = function () { open(); };
      os.insertAdjacentElement('afterend', c);
    }
    var btns = document.querySelector('.ao-btns');
    if (btns && !document.querySelector('.qo-link')) {
      var l = document.createElement('button'); l.type = 'button'; l.className = 'qo-link'; l.textContent = 'Quick order: paste or load a list';
      l.onclick = function () { if (typeof window._aoClose === 'function') window._aoClose(); open(); };
      btns.insertAdjacentElement('afterend', l);
    }
    var back = document.querySelector('.os-header .os-btn-secondary');
    if (back && !document.getElementById('qoOs')) {
      var o = document.createElement('button'); o.type = 'button'; o.id = 'qoOs'; o.className = 'os-btn os-btn-secondary'; o.textContent = '+ Quick order';
      o.onclick = function () { open(); };
      back.insertAdjacentElement('beforebegin', o);
    }
  }
  window.ShimanoQuickOrder = { open: open, _read: { text: readText, sheet: readSheet, csv: csvRows, page: parsePage } };
  function start() { css2(); links(); [400, 1200, 3000].forEach(function (t) { setTimeout(links, t); }); }
  function css2() { var s = document.createElement('style'); s.textContent = '.qo-link{display:block;width:100%;min-height:38px;margin-top:8px;border:1px solid var(--border,#2a2a3e);border-radius:8px;background:none;color:var(--text,#e8eef5);font:600 14px Barlow,Arial,sans-serif;cursor:pointer}.qo-link:hover{border-color:#0082CA}'; document.head.appendChild(s); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
