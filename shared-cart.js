/* ═══════════════════════════════════════════════════════════════
   SHIMANO ALL ORDERS — Cross-Catalog Order Sync  v3.0
   ═══════════════════════════════════════════════════════════════ */
(function(){
  'use strict';

  // Sayfalar kendi export'ları için klasik SheetJS yüklüyor olabilir (ör. eyewear.html
  // 0.18.5 yüklüyor); klasik build cell.s stillerini sessizce yok sayar. Bu yüzden
  // stil destekli fork'u AYRI bir referansa yüklüyor, sayfanın window.XLSX'ini
  // olduğu gibi geri koyuyoruz — hiçbir sayfa kodu etkilenmiyor.
  var STYLE_URL = 'https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js';
  var PLAIN_URLS = [
    'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'
  ];
  var _styledXLSX = null;

  function injectScript(url) {
    return new Promise(function(resolve, reject) {
      var el = document.createElement('script');
      el.src = url;
      el.onload = function(){ resolve(); };
      el.onerror = function(){ try { document.head.removeChild(el); } catch(e){} reject(); };
      document.head.appendChild(el);
    });
  }

  function loadSheetJS() {
    if (_styledXLSX) return Promise.resolve();

    var prev = window.XLSX; // sayfanın kendi kütüphanesi (varsa)
    return injectScript(STYLE_URL).then(function() {
      _styledXLSX = window.XLSX;                  // stil destekli fork
      if (prev) window.XLSX = prev;               // sayfanınkini geri ver
    }).catch(function() {
      // Stil build'i gelmezse: sayfanınki varsa onunla devam (stiller görünmez),
      // yoksa klasik CDN'leri sırayla dene.
      if (window.XLSX) { _styledXLSX = window.XLSX; return; }
      var idx = 0;
      return (function tryNext() {
        if (idx >= PLAIN_URLS.length) return Promise.reject();
        return injectScript(PLAIN_URLS[idx++])
          .then(function(){ _styledXLSX = window.XLSX; })
          .catch(tryNext);
      })();
    });
  }

  /* Product master data (EAN, HS code, origin, weight) — written daily by the
     stock update tool into product-info.js. Loaded only when exporting. */
  function loadProductInfo() {
    if (window.SHIMANO_PRODUCT_INFO) return Promise.resolve();
    return injectScript('product-info.js?v=' + Date.now()).catch(function(){});
  }
  function infoFor(code) {
    var db = window.SHIMANO_PRODUCT_INFO || {};
    var r = db[String(code || '').trim().toUpperCase().replace(/^\+/, '')];
    return r ? { ean: r[0] || '', hs: r[1] || '', origin: r[2] || '', kg: Number(r[3]) || 0 } : { ean: '', hs: '', origin: '', kg: 0 };
  }

  var SHARED_KEY   = 'shimano_all_orders';
  var PAGE_LABELS  = { hardgoods:'HARDGOODS', shoes:'SHOES', pedals:'PEDALS', lazer:'LAZER',
                       eyewear:'EYEWEAR', pro:'PRO BIKEGEAR', softgoods:'SOFTGOODS', bikefitting:'BIKEFITTING.COM', catalogues:'CATALOGUES' };
  var PAGE_COLORS  = { hardgoods:'#0ea5e9', shoes:'#f59e0b', pedals:'#10b981', lazer:'#ff3c00',
                       eyewear:'#06b6d4', pro:'#ff6b35', softgoods:'#84cc16', bikefitting:'#818cf8', catalogues:'#8b5cf6' };
  var PAGE_ORDER   = ['hardgoods','shoes','pedals','lazer','softgoods','eyewear','pro','bikefitting','catalogues'];

  /* Known catalogs first, then ANY other catalog found in the shared cart,
     so a new page never silently disappears from the panel / export. */
  function pageOrderFor(shared) {
    var out = [], seen = {}, i;
    for (i = 0; i < PAGE_ORDER.length; i++) { out.push(PAGE_ORDER[i]); seen[PAGE_ORDER[i]] = 1; }
    var extra = Object.keys(shared || {});
    for (i = 0; i < extra.length; i++) if (!seen[extra[i]]) out.push(extra[i]);
    return out;
  }
  function labelOf(pg){ return PAGE_LABELS[pg] || pg.toUpperCase(); }
  function colorOf(pg){ return PAGE_COLORS[pg] || '#888'; }
  var POLL_MS      = 400;
  var PAGE_ID      = null; // lazy — set in init()

  function getPageId() {
    if (!PAGE_ID) {
      PAGE_ID = (document.body && document.body.getAttribute('data-catalog') || 'unknown').toLowerCase();
    }
    return PAGE_ID;
  }

  function getShared() {
    try { return JSON.parse(localStorage.getItem(SHARED_KEY)) || {}; } catch(e){ return {}; }
  }
  function saveShared(d) {
    try { localStorage.setItem(SHARED_KEY, JSON.stringify(d)); } catch(e){}
  }

  /* ─── Snapshot current page orders ──────────────────── */
  function snapshotPage() {
    var result = {};
    if (window.orderList && typeof window.orderList === 'object') {
      var keys = Object.keys(window.orderList);
      for (var i = 0; i < keys.length; i++) {
        var code = keys[i], v = window.orderList[code];
        if (typeof v === 'object' && v) {
          result[code] = { qty:v.qty||0, desc1:v.desc||v.desc1||'', desc2:v.desc2||'', price:v.price||'' };
        } else {
          result[code] = { qty:Number(v)||0, desc1:code, desc2:'', price:'' };
        }
      }
    }
    if (window.orderMap && typeof window.orderMap === 'object') {
      var keys2 = Object.keys(window.orderMap);
      for (var j = 0; j < keys2.length; j++) {
        var code2 = keys2[j], v2 = window.orderMap[code2];
        if (typeof v2 === 'object' && v2) {
          result[code2] = { qty:v2.qty||0, desc1:v2.desc1||v2.desc||'', desc2:v2.desc2||'', price:v2.price||'' };
          // Pages that keep status on the item (e.g. bikefitting) pass it on so the
          // Order Summary can show ETD / on-request correctly.
          if (getPageId() === 'bikefitting' || getPageId() === 'softgoods') {
            var st2 = v2.status, et2 = v2.etd;
            if (!st2) {
              var inp2 = document.querySelector('.qty-input[data-code="' + code2 + '"]');
              if (inp2) { st2 = inp2.dataset.status; et2 = inp2.dataset.etd; }
            }
            if (st2) { result[code2].status = st2; result[code2].etd = et2 || ''; }
          }
        }
      }
    }
    return result;
  }

  /* ─── Sync: ONLY update this page's slot, NEVER touch others ── */
  var _lastHash = '';
  var _restored = false; // set to true after restorePageFromShared runs
  function syncToShared() {
    var pid = getPageId();
    if (pid === 'unknown') return;
    var snap = snapshotPage();
    var hash = JSON.stringify(snap);
    if (hash === _lastHash) return;
    _lastHash = hash;

    var shared = getShared();
    // Only write THIS page's data — never delete other pages
    if (Object.keys(snap).length === 0) {
      // Don't wipe the shared slot until restore has had a chance to run
      if (!_restored) return;
      // Page has no orders — remove only this page's entry
      if (shared[pid]) {
        delete shared[pid];
        saveShared(shared);
      }
    } else {
      shared[pid] = snap;
      saveShared(shared);
    }
    updateBadge();
  }

  /* ─── Delete single item from shared cart ───────────── */
  function deleteItem(catalog, code) {
    var shared = getShared();
    if (!shared[catalog] || !shared[catalog][code]) return;
    delete shared[catalog][code];
    if (Object.keys(shared[catalog]).length === 0) delete shared[catalog];
    saveShared(shared);

    // If deleting from current page, also remove from live order
    var pid = getPageId();
    if (catalog === pid) {
      if (window.orderList && window.orderList[code]) {
        delete window.orderList[code];
        if (typeof window.updateOrderPanel === 'function') window.updateOrderPanel();
        // Clear the input field too
        var inputs = document.querySelectorAll('.qty-input[data-code="' + code + '"]');
        for (var i = 0; i < inputs.length; i++) { inputs[i].value = ''; inputs[i].dataset.hasValue = 'false'; }
      }
      if (window.orderMap && window.orderMap[code]) {
        delete window.orderMap[code];
        if (typeof window.saveOrder === 'function') window.saveOrder();
        if (typeof window.updateOrderPanel === 'function') window.updateOrderPanel();
        if (typeof window.updateStats === 'function') window.updateStats();
        if (typeof window.updB === 'function') window.updB();   // lazer.html badge
        var inputs2 = document.querySelectorAll('.qty-input[data-code="' + code + '"], .qty-input[data-sku="' + code + '"]');
        for (var j = 0; j < inputs2.length; j++) { inputs2[j].value = ''; inputs2[j].dataset.hasValue = 'false'; }
      }
      _lastHash = ''; // force re-sync
    } else if (catalog === 'pedals') {
      try {
        var own = JSON.parse(localStorage.getItem('shimano_pedals_order')) || {};
        delete own[code];
        localStorage.setItem('shimano_pedals_order', JSON.stringify(own));
      } catch (e) {}
    }

    updateBadge();
    try { if (typeof summaryPageOpen !== 'undefined' && summaryPageOpen && typeof renderSummaryPage === 'function') renderSummaryPage(); } catch (e) {}
    var pn = document.getElementById('aoPanel');
    if (pn && pn.classList.contains('open')) renderPanel();
  }
  // Expose globally for onclick
  window._aoDeleteItem = deleteItem;

  /* ─── Change quantity of one item (from the panel or the Order Summary) ── */
  function setQty(catalog, code, qty) {
    qty = parseInt(qty, 10);
    if (!qty || qty <= 0) { deleteItem(catalog, code); return; }
    var shared = getShared();
    if (!shared[catalog] || !shared[catalog][code]) return;
    shared[catalog][code].qty = qty;
    saveShared(shared);
    var pid = getPageId();
    if (catalog === pid) {   // keep the open catalog page in step, or its next sync would undo the change
      if (window.orderList && window.orderList[code] !== undefined) {
        if (typeof window.orderList[code] === 'object') window.orderList[code].qty = qty; else window.orderList[code] = qty;
        if (typeof window.updateOrderPanel === 'function') window.updateOrderPanel();
      }
      if (window.orderMap && window.orderMap[code]) {
        if (typeof window.orderMap[code] === 'object') window.orderMap[code].qty = qty; else window.orderMap[code] = qty;
        if (typeof window.saveOrder === 'function') window.saveOrder();
        if (typeof window.updateOrderPanel === 'function') window.updateOrderPanel();
        if (typeof window.updateStats === 'function') window.updateStats();
        if (typeof window.updB === 'function') window.updB();
      }
      var ins = document.querySelectorAll('.qty-input[data-code="' + code + '"], .qty-input[data-sku="' + code + '"]');
      for (var i = 0; i < ins.length; i++) { ins[i].value = qty; ins[i].dataset.hasValue = 'true'; }
      _lastHash = '';
    } else if (catalog === 'pedals') {   // pedals keeps its own copy of the order
      try {
        var own = JSON.parse(localStorage.getItem('shimano_pedals_order')) || {};
        if (own[code] !== undefined) { if (typeof own[code] === 'object') own[code].qty = qty; else own[code] = qty; }
        localStorage.setItem('shimano_pedals_order', JSON.stringify(own));
      } catch (e) {}
    }
    afterChange();
  }
  function afterChange() {
    updateBadge();
    var pn = document.getElementById('aoPanel');
    if (pn && pn.classList.contains('open')) renderPanel();
    try { if (typeof summaryPageOpen !== 'undefined' && summaryPageOpen && typeof renderSummaryPage === 'function') renderSummaryPage(); } catch (e) {}
  }
  window._aoSetQty = setQty;
  // live update while typing / using the arrows; empty or 0 removes only when the box is left
  window._aoQtyInput = function (pg, code, val) { var v = parseInt(val, 10); if (v > 0) setQty(pg, code, v); };
  window._aoStep = function (pg, code, d) {
    var s = getShared(), cur = s[pg] && s[pg][code] ? (parseInt(s[pg][code].qty, 10) || 0) : 0;
    setQty(pg, code, Math.max(1, cur + d));
  };
  window._aoQtyChange = function (pg, code, val) { var v = parseInt(val, 10); if (v > 0) setQty(pg, code, v); else deleteItem(pg, code); };

  function goToSummary() {
    if (getPageId() === 'hardgoods' && typeof openSummaryPage === 'function') { togglePanel(); openSummaryPage(); return; }
    location.href = 'hardgoods.html?skip=true#openOrderSummary';
  }

  /* unit price cell: net unit price; list price struck through when a discount applies */
  function unitCell(ln) {
    var PR = window.ShimanoPricing;
    if (!ln || !ln.p || ln.unit == null) return '<span class="ao-up">\u2014</span>';
    var deal = ln.unit < ln.p.list;
    return '<span class="ao-up' + (deal ? ' deal' : '') + '" title="' + (ln.label || 'List price') + '">' +
      (deal ? '<s>' + PR.eur(ln.p.list) + '</s>' : '') + PR.eur(ln.unit) + '</span>';
  }

  /* ─── Totals block (same layout as the Order Summary bar) ── */
  function summaryHTML(items) {
    var PR = window.ShimanoPricing, T = PR.totals(items), note = PR.minOrderNote(T);
    var pct = Math.min(100, T.available / T.min * 100);
    var tiers = (PR.tiers || []).map(function (x, i, a) {
      var on = T.tier && T.tier.min === x.min;
      return '<em' + (on ? ' class="on"' : '') + '>\u20ac' + Number(x.min).toLocaleString('en-US') + (i === a.length - 1 ? '+' : '') + ' ' + PR.pctLabel(x.pct) + '</em>';
    }).join(' ');
    return '<div class="aos">' +
      '<div class="aos-top"><div class="aos-small">' +
        '<div><span>Order total after discount</span><b>' + PR.eur(T.grand) + '</b></div>' +
        (T.etd > 0 ? '<div><span>ETD (backorder)</span><b>' + PR.eur(T.etd) + '</b></div>' : '') +
        (T.campaignSavings > 0 ? '<div class="save"><span>Campaign savings</span><b>' + PR.eur(T.campaignSavings) + '</b></div>' : '') +
        (T.volumeSavings > 0 ? '<div class="save"><span>Volume discount ' + PR.pctLabel(T.tier.pct) + '</span><b>' + PR.eur(T.volumeSavings) + '</b></div>' : '') +
      '</div><div class="aos-big"><span>Shippable amount</span><b>' + PR.eur(T.available) + '</b></div></div>' +
      '<div class="aos-bar"><i style="width:' + pct.toFixed(1) + '%"' + (T.ok ? ' class="ok"' : '') + '></i></div>' +
      '<div class="aos-note ' + (T.ok ? 'ok' : 'warn') + '">' + note.text + '</div>' +
      (T.next && T.ok ? '<div class="aos-nudge"><span class="nd-ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 010-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 000-5C13 2 12 7 12 7z"/></svg></span><div class="nd-tx">' +
            '<b>Add <span class="nd-amt">' + PR.eur(T.next.missing) + '</span> more and get <span class="nd-pct">' + PR.pctLabel(T.next.pct) + ' OFF</span></b>' +
            '<small>on your whole shippable order \u00b7 available items, at list price</small></div></div>' : '') +
      (T.noPrice > 0 ? '<div class="aos-note muted">' + T.noPrice + ' pcs without a list price (price on request) are not included.</div>' : '') +
      (tiers ? '<div class="aos-tiers">Volume discount on shippable amount: ' + tiers + '</div>' : '') +
      (PR.disclaimer ? '<div class="aos-disc">\u24D8 ' + PR.disclaimer + '</div>' : '') +
    '</div>';
  }

  /* ─── Totals ────────────────────────────────────────── */
  function getTotals() {
    var shared = getShared(), totalItems = 0;
    var pages = Object.keys(shared);
    for (var p = 0; p < pages.length; p++) {
      var items = shared[pages[p]], codes = Object.keys(items);
      for (var c = 0; c < codes.length; c++) totalItems += (items[codes[c]].qty || 0);
    }
    return totalItems;
  }

  function collectAll() {
    var shared = getShared(), all = [], order = pageOrderFor(shared);
    for (var o = 0; o < order.length; o++) {
      var pg = order[o], items = shared[pg];
      if (!items) continue;
      var codes = Object.keys(items);
      for (var c = 0; c < codes.length; c++) {
        var code = codes[c], v = items[code];
        all.push({ source:labelOf(pg), catalog:pg, code:code,
          desc1:v.desc1||'', desc2:v.desc2||'', qty:v.qty||0, price:v.price||'' });
      }
    }
    return all;
  }

  /* ═══════════════════════════════════════════════════════
     UI
     ═══════════════════════════════════════════════════════ */
  function injectUI() {
    var css = document.createElement('style');
    css.textContent = '\
/* Order Summary count sits on the cart icon so it never runs past the narrow sidebar */\
:has(> #sharedCartBadge),:has(> #summaryBadge),:has(> #oBdg){position:relative}#sharedCartBadge,#summaryBadge,#oBdg{position:absolute!important;left:15px!important;top:0!important;margin:0!important;min-width:15px!important;height:15px!important;padding:0 4px!important;font-size:9px!important;line-height:15px!important;border-radius:8px!important;justify-content:center;align-items:center;box-shadow:0 0 0 2px var(--sidebar-bg,#0d1117);pointer-events:none}\
.ao-fab{position:fixed;bottom:20px;right:20px;z-index:9999;width:56px;height:56px;border-radius:14px;\
background:linear-gradient(135deg,#0066cc,#0044aa);border:none;cursor:pointer;\
display:flex;align-items:center;justify-content:center;\
box-shadow:0 4px 20px rgba(0,102,204,.35);transition:all .25s}\
.ao-fab:hover{transform:translateY(-2px);box-shadow:0 6px 28px rgba(0,102,204,.5)}\
.ao-fab svg{width:24px;height:24px;color:#fff}\
.ao-badge{position:absolute;top:-5px;right:-5px;background:#e8003d;color:#fff;font-size:11px;\
font-weight:700;min-width:21px;height:21px;border-radius:99px;display:flex;align-items:center;\
justify-content:center;padding:0 5px;font-family:"Barlow Condensed",Arial,sans-serif;\
transform:scale(0);transition:transform .3s cubic-bezier(.34,1.56,.64,1)}\
.ao-badge.vis{transform:scale(1)}\
.ao-overlay{position:fixed;inset:0;background:rgba(0,0,0,.5);backdrop-filter:blur(3px);\
z-index:10000;opacity:0;pointer-events:none;transition:opacity .3s}\
.ao-overlay.open{opacity:1;pointer-events:all}\
.ao-panel{position:fixed;top:0;right:0;width:580px;max-width:96vw;height:100vh;\
background:var(--surface,#111118);border-left:1px solid var(--border,#1e1e2e);\
z-index:10001;display:flex;flex-direction:column;transform:translateX(100%);\
transition:transform .35s cubic-bezier(.22,1,.36,1);box-shadow:-8px 0 40px rgba(0,0,0,.45)}\
.ao-panel.open{transform:translateX(0)}\
.ao-head{padding:16px 20px;border-bottom:1px solid var(--border,#1e1e2e);display:flex;\
align-items:center;justify-content:space-between}\
.ao-head h3{font-family:"Barlow Condensed",Arial,sans-serif;font-size:17px;font-weight:700;\
letter-spacing:.08em;text-transform:uppercase;color:var(--text,#e8e8f0);margin:0;\
display:flex;align-items:center;gap:8px}\
.ao-count{font-size:12px;color:var(--text-muted,#6b6b82);font-weight:400;text-transform:none;letter-spacing:0}\
.ao-close{background:none;border:none;color:var(--text-muted,#6b6b82);cursor:pointer;\
padding:6px;border-radius:6px;display:flex;transition:all .2s}\
.ao-close:hover{color:var(--text,#e8e8f0);background:rgba(255,255,255,.06)}\
.ao-body{flex:1;overflow-y:auto;padding:0}\
.ao-body::-webkit-scrollbar{width:4px}\
.ao-body::-webkit-scrollbar-thumb{background:var(--border,#1e1e2e);border-radius:4px}\
.ao-sh{padding:10px 20px;font-family:"Barlow Condensed",Arial,sans-serif;font-size:11px;\
font-weight:700;letter-spacing:.12em;text-transform:uppercase;display:flex;\
align-items:center;gap:8px;position:sticky;top:0;\
background:var(--surface,#111118);z-index:1;border-bottom:1px solid rgba(255,255,255,.04)}\
.ao-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0}\
.ao-sc{color:var(--text-muted,#6b6b82);font-weight:400;letter-spacing:.04em}\
.ao-row{display:grid;grid-template-columns:100px 1fr 36px 24px;gap:6px;padding:6px 20px;\
border-bottom:1px solid rgba(255,255,255,.025);font-size:12px;align-items:center}\
.ao-rc{font-family:"Barlow Condensed",Arial,sans-serif;font-weight:700;font-size:12px;\
color:var(--text,#e8e8f0);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\
.ao-rd{color:var(--text-muted,#6b6b82);white-space:nowrap;overflow:hidden;\
text-overflow:ellipsis;font-size:11px}\
.ao-rq{font-family:"Barlow Condensed",Arial,sans-serif;font-weight:700;font-size:13px;\
color:var(--avail,#00c896);text-align:right}\
.ao-rx{background:none;border:none;color:var(--text-muted,#6b6b82);cursor:pointer;\
padding:2px;border-radius:4px;display:flex;align-items:center;justify-content:center;\
transition:all .15s;opacity:.5}\
.ao-rx:hover{opacity:1;color:#ef4444;background:rgba(239,68,68,.1)}\
.ao-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;\
height:100%;color:var(--text-muted,#6b6b82);gap:12px;padding:40px;opacity:.5}\
.ao-foot{border-top:1px solid var(--border,#1e1e2e);padding:16px 20px;background:var(--card,#16161f)}\
.ao-fr{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}\
.ao-fl{font-size:12px;color:var(--text-muted,#6b6b82)}\
.ao-ft{font-family:"Barlow Condensed",Arial,sans-serif;font-size:22px;font-weight:700;color:var(--text,#e8e8f0)}\
.ao-chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:4px}\
.ao-chip{font-size:10px;padding:2px 8px;border-radius:4px;font-weight:600;\
font-family:"Barlow Condensed",Arial,sans-serif;letter-spacing:.05em}\
.ao-export{width:100%;padding:12px;border-radius:8px;border:none;\
background:linear-gradient(135deg,#0066cc,#0044aa);\
color:#fff;font-family:"Barlow Condensed",Arial,sans-serif;font-size:13px;font-weight:700;\
letter-spacing:.08em;text-transform:uppercase;cursor:pointer;transition:all .25s;\
display:flex;align-items:center;justify-content:center;gap:8px}\
.ao-export:hover{background:linear-gradient(135deg,#3399ff,#0066cc);box-shadow:0 4px 16px rgba(0,102,204,.3)}\
.ao-export:disabled{opacity:.4;cursor:not-allowed}\
.ao-spin{display:none;width:14px;height:14px;border:2px solid rgba(255,255,255,.3);\
border-top-color:#fff;border-radius:50%;animation:aospin .6s linear infinite}\
@keyframes aospin{to{transform:rotate(360deg)}}\
.ao-clear{width:100%;padding:8px;border-radius:6px;border:1px solid rgba(239,68,68,.2);\
background:rgba(239,68,68,.06);color:#ef4444;font-family:"Barlow Condensed",Arial,sans-serif;\
font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;cursor:pointer;\
margin-top:8px;transition:all .2s}\
.ao-clear:hover{background:rgba(239,68,68,.12)}\
.ao-qi{width:46px;padding:3px 4px;border-radius:6px;border:1px solid var(--border,#2a2a3a);background:var(--bg,#0d0d14);\
color:var(--text,#e8e8f0);font-family:"Barlow Condensed",Arial,sans-serif;font-size:13px;font-weight:700;text-align:center}\
.ao-qi:focus{outline:none;border-color:#0082ca}\
.ao-step{display:inline-flex;align-items:center;border:1px solid var(--border,#2a2a3a);border-radius:6px;overflow:hidden;background:var(--bg,#0d0d14)}\
.ao-step button{width:20px;height:24px;border:0;background:transparent;color:var(--text,#e8e8f0);font-size:14px;font-weight:700;cursor:pointer;line-height:1;padding:0}\
.ao-step button:hover{background:rgba(0,130,202,.18);color:#5bb4ff}\
.ao-step .ao-qi{width:34px;border:0;border-radius:0;padding:3px 0}\
.ao-qi::-webkit-inner-spin-button,.ao-qi::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}.ao-qi{-moz-appearance:textfield;appearance:textfield}\
.ao-row.pp-ao{grid-template-columns:96px 1fr 72px 80px 74px 22px !important}\
.aos{font-family:"Barlow Condensed",Arial,sans-serif;margin-bottom:10px}\
.aos-top{display:flex;justify-content:space-between;align-items:flex-end;gap:12px}\
.aos-small div{display:flex;gap:10px;justify-content:space-between;font-size:12px;color:var(--text-muted,#8a8aa0);min-width:150px}\
.aos-small b{color:var(--text,#e8e8f0);font-weight:700}\
.aos-small .save b{color:#00c896}\
.aos-big{text-align:right}\
.aos-big span{display:block;font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--text,#e8e8f0);font-weight:700}\
.aos-big b{font-size:26px;color:#00c896;line-height:1.05}\
.aos-bar{height:5px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden;margin:10px 0 6px}\
.aos-bar i{display:block;height:100%;background:#f59e0b}.aos-bar i.ok{background:#00c896}\
.aos-note{font-family:Barlow,Arial,sans-serif;font-size:11px;line-height:1.35;padding:5px 8px;border-radius:6px;margin-top:4px}\
.aos-note.ok{background:rgba(0,200,150,.1);color:#00c896}.aos-note.warn{background:rgba(245,158,11,.12);color:#f5b544}\
.aos-note.tier{background:rgba(0,130,202,.14);color:#5bb4ff;font-weight:600}.aos-note.muted{color:var(--text-muted,#8a8aa0);padding:0 8px}\
.aos-tiers{margin-top:6px;font-family:Barlow,Arial,sans-serif;font-size:11px;font-weight:600;color:var(--text,#e8e8f0);line-height:1.7}\
.aos-tiers em{font-style:normal;padding:1px 5px;border-radius:4px;white-space:nowrap}.aos-tiers em.on{background:#0082ca;color:#fff}\
.ao-btns{display:flex;gap:8px}.ao-btns .ao-export{flex:1.25}\
.ao-goto{flex:1;padding:12px 8px;border-radius:8px;border:1px solid #0082ca;background:transparent;color:#5bb4ff;cursor:pointer;\
font-family:"Barlow Condensed",Arial,sans-serif;font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}\
.ao-goto:hover{background:rgba(0,130,202,.12)}\
.aos-disc{margin-top:8px;padding:6px 9px;border-left:3px solid #ffc400;border-radius:6px;background:rgba(255,196,0,.13);font-family:Barlow,Arial,sans-serif;font-size:11px;font-weight:600;line-height:1.35;color:#ffc400}\
.aos-nudge{display:flex;align-items:center;gap:10px;margin-top:6px;padding:9px 12px;border-radius:9px;color:#fff;background:linear-gradient(90deg,#0062c4,#0096e8);box-shadow:0 0 0 0 rgba(0,150,232,.55);animation:ndPulse 2.2s ease-out infinite}.aos-nudge .nd-ic{flex-shrink:0;display:flex}.aos-nudge .nd-tx{display:flex;flex-direction:column;line-height:1.25}.aos-nudge b{font-family:"Barlow Condensed",Arial,sans-serif;font-size:16px;font-weight:700;letter-spacing:.02em}.aos-nudge .nd-amt{font-size:18px}.aos-nudge .nd-pct{display:inline-block;background:#ffd23f;color:#111;border-radius:5px;padding:0 6px;margin-left:2px;font-size:16px}.aos-nudge small{font-family:Barlow,Arial,sans-serif;font-size:11px;opacity:.85}@keyframes ndPulse{0%{box-shadow:0 0 0 0 rgba(0,150,232,.55)}70%{box-shadow:0 0 0 9px rgba(0,150,232,0)}100%{box-shadow:0 0 0 0 rgba(0,150,232,0)}}\
.ao-up{font-family:"Barlow Condensed",Arial,sans-serif;font-size:12px;text-align:right;color:var(--text-muted,#8a8aa0);line-height:1.1}\
.ao-up.deal{color:#00c896}.ao-up s{display:block;font-size:10px;color:var(--text-muted,#6b6b82)}\
.ao-hdr{display:grid;grid-template-columns:96px 1fr 72px 80px 74px 22px;gap:6px;padding:6px 20px 4px;font-family:"Barlow Condensed",Arial,sans-serif;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--text-muted,#6b6b82);border-bottom:1px solid var(--border,#1e1e2e)}\
.ao-hdr span:nth-child(n+3){text-align:right}.ao-hdr span:nth-child(4){text-align:center}\
#aoPanel .ao-row.pp-ao{grid-template-columns:96px 1fr 72px 80px 74px 22px !important}\
@media(max-width:768px){#aoPanel .ao-row.pp-ao{grid-template-columns:70px 1fr 78px 56px 20px !important}.ao-step .ao-qi{width:30px}\
.ao-up,.ao-hdr{display:none !important}\
.aos-big b{font-size:22px}.ao-goto{font-size:11px;padding:12px 4px;white-space:nowrap}.ao-export{font-size:12px}\
.ao-foot{padding:12px 14px}.ao-fr{margin-bottom:8px}.ao-fr .ao-chips{display:none}.ao-ft{font-size:16px;white-space:nowrap}\
.aos-tiers{font-size:10px;line-height:1.6}.aos-note{font-size:10.5px}}\
.ao-ft{white-space:nowrap}\
@media(max-width:768px){.ao-panel{width:100vw}.ao-fab{bottom:14px;right:14px;width:50px;height:50px;border-radius:12px}\
.ao-row{grid-template-columns:80px 1fr 30px 22px}}';
    document.head.appendChild(css);

    var fab = document.createElement('button');
    fab.className = 'ao-fab';
    fab.title = 'All Orders';
    fab.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 01-8 0"/></svg><span class="ao-badge" id="aoBadge">0</span>';
    fab.onclick = togglePanel;
    document.body.appendChild(fab);

    var ov = document.createElement('div');
    ov.className = 'ao-overlay'; ov.id = 'aoOverlay'; ov.onclick = togglePanel;
    document.body.appendChild(ov);

    var pn = document.createElement('div');
    pn.className = 'ao-panel'; pn.id = 'aoPanel';
    pn.innerHTML = '<div class="ao-head">' +
      '<h3><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 01-8 0"/></svg> ALL ORDERS <span class="ao-count" id="aoCount"></span></h3>' +
      '<button class="ao-close" id="aoClose"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div>' +
      '<div class="ao-body" id="aoBody"></div>' +
      '<div class="ao-foot" id="aoFoot">' +
        '<div class="ao-fr"><div><div class="ao-fl">Total SKUs</div><div class="ao-chips" id="aoChips"></div></div>' +
        '<div class="ao-ft" id="aoTotal">0</div></div>' +
        '<div class="ao-btns"><button class="ao-export" id="aoExport"><span class="ao-spin" id="aoSpin"></span>' +
        '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> EXPORT TO EXCEL</button>' +
        '<button class="ao-goto" id="aoGoto">Order Summary \u2192</button></div>' +
        '<button class="ao-clear" id="aoClear">\u2715 Clear All Orders</button>' +
      '</div>';
    document.body.appendChild(pn);

    document.getElementById('aoClose').onclick = togglePanel;
    document.getElementById('aoExport').onclick = doExport;
    document.getElementById('aoGoto').onclick = goToSummary;
    document.getElementById('aoClear').onclick = doClear;
  }

  function togglePanel() {
    var ov = document.getElementById('aoOverlay'), pn = document.getElementById('aoPanel');
    if (!ov || !pn) return;
    var isOpen = pn.classList.contains('open');
    ov.classList.toggle('open', !isOpen);
    pn.classList.toggle('open', !isOpen);
    if (!isOpen) renderPanel();
  }

  function updateBadge() {
    var badge = document.getElementById('aoBadge');
    if (!badge) return;
    var t = getTotals();
    badge.textContent = t;
    badge.classList.toggle('vis', t > 0);
  }

  function renderPanel() {
    var body = document.getElementById('aoBody'), chips = document.getElementById('aoChips'),
        totalEl = document.getElementById('aoTotal'), foot = document.getElementById('aoFoot'),
        countEl = document.getElementById('aoCount');
    if (!body) return;

    var shared = getShared(), allCount = 0, html = '', totalQty = 0;
    var PRT = window.ShimanoPricing ? window.ShimanoPricing.totals(collectAll()) : null, LNS = {};
    if (PRT) PRT.lines.forEach(function (l) { LNS[l.item.catalog + '|' + l.item.code] = l; });
    var pageOrder = pageOrderFor(shared);

    if (PRT) html += '<div class="ao-hdr"><span>Item code</span><span>Description</span><span>Unit price</span><span>Qty</span><span>Total</span><span></span></div>';
    for (var p = 0; p < pageOrder.length; p++) {
      var pg = pageOrder[p], items = shared[pg];
      if (!items || Object.keys(items).length === 0) continue;
      var entries = Object.entries(items), qtySum = 0;
      for (var e = 0; e < entries.length; e++) qtySum += (entries[e][1].qty || 0);
      allCount += entries.length;
      totalQty += qtySum;
      var color = colorOf(pg), label = labelOf(pg);

      html += '<div><div class="ao-sh"><span class="ao-dot" style="background:' + color + '"></span> ' +
        label + ' <span class="ao-sc">(' + entries.length + ' SKUs, ' + qtySum + ' pcs)</span></div>';

      for (var i = 0; i < entries.length; i++) {
        var code = entries[i][0], v = entries[i][1];
        var desc = [v.desc1, v.desc2].filter(Boolean).join(' \u00B7 ');
        var PR = window.ShimanoPricing, pi = PR ? PR.info(code) : null;
        html += '<div class="ao-row' + (PR ? ' pp-ao' : '') + '">' +
          '<span class="ao-rc">' + code + '</span>' +
          '<span class="ao-rd" title="' + desc.replace(/"/g,'&quot;') + '">' + desc + '</span>' +
          (PR ? unitCell(LNS[pg + '|' + code]) : '') +
          '<span class="ao-rq"><span class="ao-step"><button type="button" onclick="_aoStep(\'' + pg + '\',\'' + code.replace(/'/g,"\\'") + '\',-1)">\u2212</button>' +
            '<input class="ao-qi" type="number" min="1" value="' + (v.qty || 0) + '" data-ao-key="' + pg + '|' + code.replace(/"/g, '&quot;') + '"' +
            ' oninput="_aoQtyInput(\'' + pg + '\',\'' + code.replace(/'/g,"\\'") + '\',this.value)"' +
            ' onchange="_aoQtyChange(\'' + pg + '\',\'' + code.replace(/'/g,"\\'") + '\',this.value)">' +
            '<button type="button" onclick="_aoStep(\'' + pg + '\',\'' + code.replace(/'/g,"\\'") + '\',1)">+</button></span></span>' +
          (PR ? '<span class="pp-ao-p' + (pi && pi.status !== 'available' ? ' etd' : '') + '" title="' +
            (pi ? (pi.status === 'available' ? 'Available' : 'ETD \u2014 backorder') : 'Price on request') + '">' +
            (pi && LNS[pg + '|' + code] ? PR.eur(LNS[pg + '|' + code].total) : '\u2014') + '</span>' : '') +
          '<button class="ao-rx" onclick="_aoDeleteItem(\'' + pg + '\',\'' + code.replace(/'/g,"\\'") + '\')" title="Remove">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
          '</button></div>';
      }
      html += '</div>';
    }

    if (allCount === 0) {
      body.innerHTML = '<div class="ao-empty"><svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 01-8 0"/></svg><span style="font-size:13px">No orders yet</span><span style="font-size:11px;opacity:.7">Add items from any catalog</span></div>';
      foot.style.display = 'none'; countEl.textContent = ''; return;
    }

    foot.style.display = '';
    var _ae = document.activeElement, _fk = _ae && _ae.dataset ? _ae.dataset.aoKey : null, _st = body.scrollTop;
    body.innerHTML = html;
    body.scrollTop = _st;
    if (_fk) {
      var _in = body.querySelectorAll('input[data-ao-key]');
      for (var _i = 0; _i < _in.length; _i++) if (_in[_i].dataset.aoKey === _fk) { _in[_i].focus(); break; }
    }
    totalEl.textContent = totalQty + ' pcs';
    countEl.textContent = ' \u2014 ' + allCount + ' SKUs';

    var chipHtml = '';
    for (var cp = 0; cp < pageOrder.length; cp++) {
      var cpg = pageOrder[cp], ci = shared[cpg];
      if (!ci || Object.keys(ci).length === 0) continue;
      var cq = 0, cv = Object.values(ci);
      for (var cx = 0; cx < cv.length; cx++) cq += (cv[cx].qty || 0);
      chipHtml += '<span class="ao-chip" style="background:' + colorOf(cpg) + '22;color:' + colorOf(cpg) + '">' + labelOf(cpg) + ': ' + cq + '</span>';
    }
    chips.innerHTML = chipHtml;

    // Prices, in-stock vs ETD totals and the minimum-order note (pricing.js)
    var money = document.getElementById('aoMoney');
    if (window.ShimanoPricing) {
      if (!money) {
        money = document.createElement('div');
        money.id = 'aoMoney';
        foot.insertBefore(money, foot.firstChild);
      }
      money.innerHTML = summaryHTML(collectAll());
    }

    // Optional add-on: cross-sell.js appends its suggestions under the list
    if (window.__crossSell && typeof window.__crossSell.render === 'function') {
      try { window.__crossSell.render(); } catch (e) {}
    }
  }

  // Hooks for add-ons (cross-sell.js) that change the shared cart directly
  window._aoRefresh = function () { renderPanel(); updateBadge(); };
  window._aoClose = function () {
    var pn = document.getElementById('aoPanel');
    if (pn && pn.classList.contains('open')) togglePanel();
  };

  /* ═══════════════════════════════════════════════════════
     EXPORT
     ═══════════════════════════════════════════════════════ */
  function doExport() {
    var allItems = collectAll();
    if (!allItems.length) return;

    var dealerName = prompt('Dealer / Company Name:', '');
    if (dealerName === null) return;
    dealerName = (dealerName || '').trim() || '\u2014';

    var btn = document.getElementById('aoExport'), spin = document.getElementById('aoSpin');
    if (btn) btn.disabled = true;
    if (spin) spin.style.display = 'inline-block';
    if (typeof window.ShimanoOrderExport === 'function') {   // priced export (order-export.js)
      window.ShimanoOrderExport(allItems, dealerName)
        .catch(function() { exportXML(allItems, dealerName); })
        .finally(function() { if (btn) btn.disabled = false; if (spin) spin.style.display = 'none'; });
      return;
    }
    Promise.all([loadSheetJS(), loadProductInfo()]).then(function() { exportSheetJS(allItems, dealerName); })
      .catch(function() { exportXML(allItems, dealerName); })
      .finally(function() { if (btn) btn.disabled = false; if (spin) spin.style.display = 'none'; });
  }

  window._aoDoExport = doExport;   // pages' own "Export" buttons use this (pricing.js)

  function exportSheetJS(items, dealerName) {
    var X = _styledXLSX || window.XLSX, wb = X.utils.book_new();

    var now = new Date();
    var dateStr = now.getFullYear() + String(now.getMonth()+1).padStart(2,'0') + String(now.getDate()).padStart(2,'0');
    var orderNo = 'SHM-' + dateStr + '-' + String(Math.floor(Math.random()*9000)+1000);
    var dateDisplay = String(now.getDate()).padStart(2,'0') + '/' + String(now.getMonth()+1).padStart(2,'0') + '/' + now.getFullYear();

    var noBorder  = {top:{style:'none'}, bottom:{style:'none'}, left:{style:'none'}, right:{style:'none'}};
    var labelFont = {font:{bold:true, sz:10, color:{rgb:'555555'}}, border:noBorder, alignment:{horizontal:'left'}};
    var valueFont = {font:{sz:10, color:{rgb:'000000'}}, border:noBorder, alignment:{horizontal:'left'}};

    var rows = [];
    var HEAD = ['Catalog', 'Item Code', 'Description', 'Model / Spec', 'QTY', 'EAN', 'HS Code', 'Origin', 'Weight (kg)'];
    var NC = HEAD.length, LAST = NC - 1, QTY = 4, KG = 8;
    var blank = function(){ var a = []; for (var k = 0; k < NC; k++) a.push(''); return a; };
    var r0 = blank(); r0[0]='Order:'; r0[1]=orderNo; r0[2]='Date:'; r0[3]=dateDisplay; r0[4]='Dealer:'; r0[5]=dealerName;
    rows.push(r0);                 // 0
    rows.push(blank());            // 1 spacer
    rows.push(HEAD.slice());       // 2 header

    var totQty = 0, totKg = 0, anyKg = false;
    for (var i = 0; i < items.length; i++) {
      var it = items[i], inf = infoFor(it.code);
      var kg = inf.kg ? Math.round(inf.kg * it.qty * 1000) / 1000 : '';
      if (inf.kg) { totKg += inf.kg * it.qty; anyKg = true; }
      totQty += Number(it.qty) || 0;
      rows.push([it.source, it.code, it.desc1, it.desc2, it.qty, inf.ean, inf.hs, inf.origin, kg]);
    }
    var tr = blank(); tr[3] = 'TOTAL'; tr[QTY] = totQty; tr[KG] = anyKg ? Math.round(totKg * 100) / 100 : '';
    rows.push(blank());
    rows.push(tr);
    var totalRow = rows.length - 1;

    var ws = X.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{wch:16},{wch:22},{wch:40},{wch:28},{wch:8},{wch:16},{wch:12},{wch:14},{wch:11}];
    // EAN and HS codes must stay text (no 4.9E+12, no lost leading zeros)
    for (var rr = 3; rr < totalRow - 1; rr++) [5, 6].forEach(function(cc){
      var a = X.utils.encode_cell({r:rr, c:cc}); if (ws[a] && ws[a].v !== '') { ws[a].t = 's'; ws[a].v = String(ws[a].v); ws[a].z = '@'; }
    });

    if (!ws['!sheetViews']) ws['!sheetViews'] = [{}];
    ws['!sheetViews'][0].showGridLines = false;

    var range = X.utils.decode_range(ws['!ref']), r, c, addr;
    for (r = range.s.r; r <= range.e.r; r++) {
      for (c = range.s.c; c <= range.e.c; c++) {
        addr = X.utils.encode_cell({r:r, c:c});
        if (!ws[addr]) ws[addr] = {v:'', t:'s'};
        ws[addr].s = {font:{sz:10, color:{rgb:'222222'}}, border:noBorder};
      }
    }

    ['A1','C1','E1'].forEach(function(a){ if(ws[a]) ws[a].s = labelFont; });
    ['B1','D1','F1'].forEach(function(a){ if(ws[a]) ws[a].s = valueFont; });

    for (c = 0; c <= LAST; c++) {
      addr = X.utils.encode_cell({r:1, c:c});
      if (ws[addr]) ws[addr].s = {border:noBorder, font:{sz:4}};
    }

    var hdrStyle = {
      font:{bold:true, sz:10, color:{rgb:'FFFFFF'}},
      fill:{fgColor:{rgb:'0082CA'}},
      alignment:{horizontal:'center', vertical:'center'},
      border:noBorder
    };
    for (c = 0; c <= LAST; c++) { addr = X.utils.encode_cell({r:2, c:c}); if (ws[addr]) ws[addr].s = hdrStyle; }

    for (r = 3; r <= range.e.r; r++) {
      for (c = 0; c <= LAST; c++) {
        addr = X.utils.encode_cell({r:r, c:c});
        if (ws[addr]) {
          ws[addr].s = {
            font:{sz:10, bold: r === totalRow, color:{rgb: c >= 5 && r !== totalRow ? '555555' : '222222'}},
            border: r === totalRow ? {top:{style:'thin', color:{rgb:'0082CA'}}} : noBorder,
            alignment: (c === QTY || c === KG) ? {horizontal:'center'} : {horizontal:'left'}
          };
        }
      }
    }

    X.utils.book_append_sheet(wb, ws, 'Order');
    X.writeFile(wb, 'Shimano_Order_' + dateStr + '_' + String(dealerName).replace(/[^a-zA-Z0-9]/g,'_') + '.xlsx');
  }

  function exportXML(items, dealerName) {
    var tq=0; for(var t=0;t<items.length;t++) tq+=items[t].qty;
    var x='<?xml version="1.0"?>\n<?mso-application progid="Excel.Sheet"?>\n'+
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n'+
      '<Styles><Style ss:ID="h"><Font ss:Bold="1" ss:Size="11"/><Interior ss:Color="#D9E1F2" ss:Pattern="Solid"/></Style>'+
      '<Style ss:ID="t"><Font ss:Bold="1" ss:Size="11"/></Style><Style ss:ID="d"><Font ss:Size="10"/></Style></Styles>\n'+
      '<Worksheet ss:Name="All Orders"><Table>\n'+
      '<Column ss:Width="80"/><Column ss:Width="130"/><Column ss:Width="220"/><Column ss:Width="200"/><Column ss:Width="55"/><Column ss:Width="80"/>\n'+
      '<Row ss:StyleID="h"><Cell><Data ss:Type="String">Catalog</Data></Cell><Cell><Data ss:Type="String">SKU</Data></Cell>'+
      '<Cell><Data ss:Type="String">Description 1</Data></Cell><Cell><Data ss:Type="String">Description 2</Data></Cell>'+
      '<Cell><Data ss:Type="String">QTY</Data></Cell><Cell><Data ss:Type="String">Price</Data></Cell>'+
      '<Cell><Data ss:Type="String">EAN</Data></Cell><Cell><Data ss:Type="String">HS Code</Data></Cell><Cell><Data ss:Type="String">Origin</Data></Cell></Row>\n';
    for(var i=0;i<items.length;i++){var it=items[i];
      x+='<Row ss:StyleID="d"><Cell><Data ss:Type="String">'+esc(it.source)+'</Data></Cell>'+
        '<Cell><Data ss:Type="String">'+esc(it.code)+'</Data></Cell>'+
        '<Cell><Data ss:Type="String">'+esc(it.desc1)+'</Data></Cell>'+
        '<Cell><Data ss:Type="String">'+esc(it.desc2)+'</Data></Cell>'+
        '<Cell><Data ss:Type="Number">'+it.qty+'</Data></Cell>'+
        '<Cell><Data ss:Type="'+(it.price!==''&&!isNaN(Number(it.price))?'Number':'String')+'">'+esc(String(it.price||''))+'</Data></Cell>'+
        (function(f){return '<Cell><Data ss:Type="String">'+esc(f.ean)+'</Data></Cell><Cell><Data ss:Type="String">'+esc(f.hs)+'</Data></Cell><Cell><Data ss:Type="String">'+esc(f.origin)+'</Data></Cell>';})(infoFor(it.code))+'</Row>\n';
    }
    x+='<Row/><Row ss:StyleID="t"><Cell/><Cell/><Cell/><Cell><Data ss:Type="String">TOTAL</Data></Cell>'+
      '<Cell><Data ss:Type="Number">'+tq+'</Data></Cell><Cell/></Row>\n</Table></Worksheet></Workbook>';
    var b=new Blob([x],{type:'application/vnd.ms-excel'}),u=URL.createObjectURL(b),a=document.createElement('a');
    a.href=u; a.download='shimano_all_orders_'+new Date().toISOString().slice(0,10)+'.xls'; a.click();
    setTimeout(function(){URL.revokeObjectURL(u);},1000);
  }
  function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}

  function doClear() {
    if (!confirm('All orders from every catalog will be cleared.\nAre you sure?')) return;

    // 1. Wipe the shared cart key
    localStorage.removeItem(SHARED_KEY);

    // 2. Wipe known page-specific localStorage keys so they
    //    cannot resurrect orders on the next page load.
    //    (Pedals keeps its own key: shimano_pedals_order)
    var PAGE_LS_KEYS = ['shimano_pedals_order'];
    for (var lk = 0; lk < PAGE_LS_KEYS.length; lk++) {
      try { localStorage.removeItem(PAGE_LS_KEYS[lk]); } catch(e){}
    }

    // 3. Empty the in-memory order objects on the current page
    if (window.orderList) { var k=Object.keys(window.orderList); for(var i=0;i<k.length;i++) delete window.orderList[k[i]]; }
    if (window.orderMap)  { var k2=Object.keys(window.orderMap);  for(var j=0;j<k2.length;j++) delete window.orderMap[k2[j]]; }

    // 4. Persist the now-empty state through the page's own save function
    if (typeof window.saveOrder === 'function') window.saveOrder();

    // 5. Reset every qty input in the DOM so stale values
    //    cannot leak back into the order on re-render or interaction
    var allInputs = document.querySelectorAll('.qty-input');
    for (var q = 0; q < allInputs.length; q++) {
      allInputs[q].value = '';
      allInputs[q].dataset.hasValue = 'false';
    }

    // 6. Refresh the page's own UI panels
    if (typeof window.updateOrderPanel === 'function') window.updateOrderPanel();
    if (typeof window.updateStats === 'function') window.updateStats();
    // Re-render catalog so inputs are rebuilt from the (now-empty) orderMap
    if (typeof window.renderCatalog === 'function') window.renderCatalog();

    // 7. Reset sync state and refresh the shared-cart UI
    _lastHash = '';
    updateBadge(); renderPanel();
  }

  window.addEventListener('storage', function(e) {
    if (e.key === SHARED_KEY) { updateBadge(); var pn=document.getElementById('aoPanel'); if(pn&&pn.classList.contains('open')) renderPanel(); }
  });

  /* ─── Restore current page's orders from shared localStorage on load ── */
  function restorePageFromShared() {
    var pid = getPageId();
    if (pid === 'unknown') return;
    var shared = getShared();
    var saved = shared[pid];
    if (!saved || Object.keys(saved).length === 0) return;

    var codes = Object.keys(saved);

    // HARDGOODS: uses window.orderList + setQty()
    if (pid === 'hardgoods' && window.orderList && typeof window.orderList === 'object') {
      if (Object.keys(window.orderList).length > 0) return; // page already has live orders, don't overwrite
      for (var i = 0; i < codes.length; i++) {
        var c = codes[i], v = saved[c];
        window.orderList[c] = { qty: v.qty||0, desc: v.desc1||c, desc2: v.desc2||'' };
        // Also update the qty input fields in the DOM
        var inputs = document.querySelectorAll('.qty-input[data-code="' + c + '"]');
        for (var k = 0; k < inputs.length; k++) {
          inputs[k].value = v.qty;
          inputs[k].dataset.hasValue = 'true';
        }
      }
      if (typeof window.updateOrderPanel === 'function') window.updateOrderPanel();
    }

    // SHOES: uses window.orderMap (no own localStorage)
    if (pid === 'shoes' && window.orderMap && typeof window.orderMap === 'object') {
      if (Object.keys(window.orderMap).length > 0) return;
      for (var j = 0; j < codes.length; j++) {
        var c2 = codes[j], v2 = saved[c2];
        window.orderMap[c2] = { qty: v2.qty||0, desc1: v2.desc1||'', desc2: v2.desc2||'', price: v2.price||'' };
        var inputs2 = document.querySelectorAll('.qty-input[data-code="' + c2 + '"]');
        for (var m = 0; m < inputs2.length; m++) {
          inputs2[m].value = v2.qty;
          inputs2[m].dataset.hasValue = 'true';
        }
      }
      if (typeof window.updateOrderPanel === 'function') window.updateOrderPanel();
      if (typeof window.updateStats === 'function') window.updateStats();
    }

    // PEDALS: already has its own localStorage persistence (shimano_pedals_order),
    // but if that key is empty and shared cart has data, restore from shared
    if (pid === 'pedals' && window.orderMap && typeof window.orderMap === 'object') {
      if (Object.keys(window.orderMap).length > 0) return;
      for (var n = 0; n < codes.length; n++) {
        var c3 = codes[n], v3 = saved[c3];
        window.orderMap[c3] = { qty: v3.qty||0, desc1: v3.desc1||'', desc2: v3.desc2||'', price: v3.price||'' };
        var inputs3 = document.querySelectorAll('.qty-input[data-code="' + c3 + '"]');
        for (var p = 0; p < inputs3.length; p++) {
          inputs3[p].value = v3.qty;
          inputs3[p].dataset.hasValue = 'true';
        }
      }
      if (typeof window.saveOrder === 'function') window.saveOrder();
      if (typeof window.updateOrderPanel === 'function') window.updateOrderPanel();
      if (typeof window.updateStats === 'function') window.updateStats();
    }

    // LAZER: uses window.orderMap
    if (pid === 'lazer' && window.orderMap && typeof window.orderMap === 'object') {
      if (Object.keys(window.orderMap).length > 0) return;
      for (var q = 0; q < codes.length; q++) {
        var c4 = codes[q], v4 = saved[c4];
        window.orderMap[c4] = { qty: v4.qty||0, desc1: v4.desc1||'', desc2: v4.desc2||'', price: v4.price||'' };
      }
      if (typeof window.updateOrderPanel === 'function') window.updateOrderPanel();
      if (typeof window.updateStats === 'function') window.updateStats();
    }

    // ANY OTHER orderMap-based catalog (eyewear, pro, future pages)
    var HANDLED = { hardgoods:1, shoes:1, pedals:1, lazer:1 };
    if (!HANDLED[pid] && window.orderMap && typeof window.orderMap === 'object') {
      if (Object.keys(window.orderMap).length > 0) return;
      for (var r = 0; r < codes.length; r++) {
        var c5 = codes[r], v5 = saved[c5];
        window.orderMap[c5] = { qty: v5.qty||0, desc1: v5.desc1||'', desc2: v5.desc2||'', price: v5.price||'' };
        var inputs5 = document.querySelectorAll('.qty-input[data-code="' + c5 + '"]');
        for (var t = 0; t < inputs5.length; t++) {
          inputs5[t].value = v5.qty;
          inputs5[t].dataset.hasValue = 'true';
        }
      }
      if (typeof window.saveOrder === 'function') window.saveOrder();
      if (typeof window.updateOrderPanel === 'function') window.updateOrderPanel();
      if (typeof window.updateStats === 'function') window.updateStats();
    }
  }

  function startPolling() { syncToShared(); setInterval(syncToShared, POLL_MS); }

  function init() {
    var oldFab = document.querySelector('.sc-fab'); if(oldFab) oldFab.remove();
    var oldOv = document.getElementById('scOverlay'); if(oldOv) oldOv.remove();
    var oldPn = document.getElementById('scPanel'); if(oldPn) oldPn.remove();
    getPageId(); // initialize PAGE_ID now that body exists
    injectUI();
    setTimeout(function() {
      restorePageFromShared();
      _restored = true;
      startPolling();
    }, 350);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else setTimeout(init, 150);
})();
