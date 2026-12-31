/* ============================================================
   COMPARE: shoes, pedals or helmets side by side.
   - "Compare" on every model row and Top Picks card; up to 3 models (2 on phones).
   - Everything shown comes from the page's own data: photos,
     sizes, colours, stock, price, weight and features.
   Used on shoes.html, pedals.html and lazer.html.
   ============================================================ */
(function () {
  'use strict';
  var page = (document.body.getAttribute('data-catalog') || '').toLowerCase();
  if (!{ shoes: 1, pedals: 1, lazer: 1 }[page]) return;
  var PHONE = window.matchMedia('(max-width: 640px)');
  var NOUN = { shoes: 'shoes', pedals: 'pedals', lazer: 'helmets' }[page];
  var picked = [], bar, dlg, lastFocus;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function max() { return PHONE.matches ? 2 : 3; }

  /* ---------- model data ---------- */
  function stat(it) {
    if (page !== 'lazer') return it.status === 'available' ? 'a' : it.status === 'etd' ? 'e' : 'u';
    var e = String(it.etd || '').toLowerCase();
    return e === 'available' ? 'a' : !e || /^unavail|^n\/a$/.test(e) ? 'u' : 'e';
  }
  var LSIZE = /\s+((?:XXS|XS|S|M|L|XL|XXL|Uni)(?:\s?[-&+\/]\s?(?:XS|S|M|L|XL|XXL))*)(?=\s|$)/i, LORD = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'UNI'];
  function split(d2) {                                       /* "Blue 42.0" -> colour, size */
    var m;
    d2 = String(d2 || '').trim();
    if (page === 'shoes') { m = /^(.*?)\s+(\d{2}(?:\.\d)?)(?:\s*(Wide|W|E|Narrow))?\b.*$/i.exec(d2); return m ? { c: m[1], s: parseFloat(m[2]) } : { c: '', s: null }; }
    if (page === 'lazer') { m = LSIZE.exec(d2); return m ? { c: d2.slice(0, m.index).trim(), s: m[1].toUpperCase().replace(/\s/g, '') } : { c: d2, s: null }; }
    return { c: '', s: null };
  }
  /* arrival dates come as 2027-02-03, 20270203 or 3 Feb 2027 */
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function when(e) {
    var m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(String(e || '').trim()), d;
    if (m) return m[1] + m[2] + m[3];
    m = /^(\d{1,2})\s+([a-z]{3})[a-z]*\s+(\d{4})/i.exec(String(e || '').trim());
    d = m ? MON.map(function (x) { return x.toLowerCase(); }).indexOf(m[2].toLowerCase()) : -1;
    return d < 0 ? null : m[3] + ('0' + (d + 1)).slice(-2) + ('0' + m[1]).slice(-2);
  }
  function nice(w) { return w ? +w.slice(6) + ' ' + MON[+w.slice(4, 6) - 1] + ' ' + w.slice(0, 4) : ''; }
  /* one clear line per model, and how many of its items that covers */
  function stockText(m) {
    var t = m.n.a + m.n.e + m.n.u, w = page === 'pedals' ? ' versions' : ' items', etd = 'ETD ' + (nice(m.next) || 'to be confirmed');
    if (m.n.a) return '<b class="cm-s cm-a">In stock</b>' + (t > 1 ? '<small>' + (m.n.a === t ? 'All ' + t + w : m.n.a + ' of ' + t + w) + '</small>' : '') + (m.n.e ? '<small>' + m.n.e + ' more, ' + (m.n.e > 1 ? 'first ' : '') + etd + '</small>' : '');
    if (m.n.e) return '<b class="cm-s cm-e">' + etd + '</b>' + (t > 1 ? '<small>' + (m.n.e === t ? 'All ' + t : m.n.e + ' of ' + t) + w + ' on the way</small>' : '');
    return '<b class="cm-s cm-u">N/A</b><small>Not available right now</small>';
  }
  function get(key) {
    var m, d, code;
    if (page === 'lazer') { m = RAW[key]; if (!m) return null; d = LAZER_DETAILS[key] || {}; }
    else { m = (page === 'shoes' ? SHOE_DATA : PEDAL_DATA).filter(function (x) { return x.group === key; })[0]; if (!m) return null; d = (page === 'shoes' ? SHOE_DETAILS : PEDAL_DETAILS)[key] || {}; }
    var o = { key: key, name: m.name || (m.items[0] && m.items[0].desc1) || key, cat: String(m.cat || ''), tag: d.tagline || '', features: d.features || [], colours: [], sizes: [], inStock: [], n: { a: 0, e: 0, u: 0 }, net: [], srp: [], variants: [], next: null };
    /* the "weight" text is a real weight on some models only */
    if (/\d\s*g\b/.test(String(d.weight || ''))) o.weight = String(d.weight).split(' \u00b7 ')[0];   /* the text may go on with sizes and colours */
    m.items.forEach(function (it) {
      code = it.code || it.sku;
      var s = stat(it), p = split(it.desc2);
      o.n[s]++;
      if (s === 'e') { var w = when(it.etd); if (w && (!o.next || w < o.next)) o.next = w; }
      if (p.c && o.colours.indexOf(p.c) < 0) o.colours.push(p.c);
      if (p.s != null) { if (o.sizes.indexOf(p.s) < 0) o.sizes.push(p.s); if (s === 'a' && o.inStock.indexOf(p.s) < 0) o.inStock.push(p.s); }
      if (page === 'pedals') o.variants.push([it.desc2 || code, s, it.etd, code]);
      if (window.ShimanoPricing) { var i = ShimanoPricing.info(code, s === 'a' ? 'available' : s === 'e' ? 'etd' : 'unavailable'); if (i) { o.net.push(i.net); if (i.srp) o.srp.push(i.srp); } }
    });
    var ord = function (a, b) { return page === 'shoes' ? a - b : LORD.indexOf(String(a).split(/[-&+\/]/)[0]) - LORD.indexOf(String(b).split(/[-&+\/]/)[0]) || String(a).length - String(b).length; };
    o.sizes.sort(ord); o.inStock.sort(ord);
    return o;
  }
  /* all picture addresses of a model, best first */
  function photos(key) {
    if (page === 'lazer') {
      var cols = Object.keys(RAW[key].colors || {}), out = [];
      RAW[key].items.forEach(function (it) { var c = split(it.desc2).c; if (c && cols.indexOf(c) < 0) cols.push(c); });
      cols.forEach(function (c) { try { out = out.concat(imgCandidates(key, c, 'thumb') || []); } catch (e) {} });
      return Promise.resolve(out);
    }
    /* pedals keep a plain list of pictures, shoes keep them per colour */
    var all = function () { var o = []; (galCache[key] || []).forEach(function (x) { if (typeof x === 'string') o.push(x); else if (x && x.images) o = o.concat(x.images); }); return o; };
    if (galCache[key] !== undefined) return Promise.resolve(all());
    return Promise.resolve(loadGallery(key)).then(all, function () { return []; });
  }
  /* Same route as the photos on the cards. The Shimano shop server answers over http only,
     so its pictures come through the image proxy, asked for with http. */
  function routes(u) {
    if (/wsrv\.nl/.test(u)) return [u];
    var abs = u.replace(/^\/\//, 'https://'), via = 'https://wsrv.nl/?url=' + encodeURIComponent(abs.replace(/^https:/, 'http:')) + '&w=900&we&output=jpg';
    return /shimanoshop-eu\.com/.test(u) ? [via, abs] : [abs, via];
  }
  function load(list, done) {
    var tries = []; list.slice(0, 4).forEach(function (u) { tries = tries.concat(routes(u)); });
    (function next() {
      var u = tries.shift(); if (!u) return;
      var i = new Image(), over = false, t = setTimeout(function () { if (!over) { over = true; i.src = ''; next(); } }, 9000);
      i.onload = function () { if (over) return; over = true; clearTimeout(t); if (i.naturalWidth > 1) done(i); else next(); };
      i.onerror = function () { if (over) return; over = true; clearTimeout(t); next(); };
      i.src = u;
    })();
  }

  /* ---------- table ---------- */
  function money(a) { if (!a.length) return ''; var lo = Math.min.apply(0, a), hi = Math.max.apply(0, a); return (hi > lo ? 'from ' : '') + ShimanoPricing.eur(lo); }
  function rangeText(list, all) {                            /* 38, 39, 39.5 ... -> "38 \u2013 48" when nothing is missing */
    if (!list.length) return 'None right now';
    if (page !== 'shoes' || list.length < 4) return list.join(', ');
    var out = [], from = null, prev = null, idx = function (x) { return all.indexOf(x); };
    list.concat([null]).forEach(function (x) {
      if (from !== null && (x === null || idx(x) !== idx(prev) + 1)) { out.push(from === prev ? from : idx(prev) - idx(from) === 1 ? from + ', ' + prev : from + ' \u2013 ' + prev); from = x; }
      if (from === null) from = x;
      prev = x;
    });
    return out.join(', ');
  }
  function render() {
    var ms = picked.map(get).filter(Boolean), P = window.ShimanoPricing, rows = [];
    function row(label, f) { var v = ms.map(f); if (v.some(Boolean)) rows.push([label, v]); }
    row('Stock', stockText);
    if (P) { row('Dealer price', function (m) { return money(m.net) ? '<b>' + money(m.net) + '</b>' : 'On request'; }); row('SRP', function (m) { return money(m.srp); }); }
    row('Category', function (m) { return esc(page === 'pedals' ? m.cat : m.cat.length < 4 ? m.cat.toUpperCase() : m.cat.charAt(0).toUpperCase() + m.cat.slice(1).toLowerCase()); });
    row('Weight', function (m) { return esc(m.weight); });
    if (page !== 'pedals') {
      row('Sizes', function (m) { return m.sizes.length ? esc(rangeText(m.sizes, m.sizes)) : 'One size'; });
      row('In stock now', function (m) { return m.sizes.length ? esc(rangeText(m.inStock, m.sizes)) : m.n.a ? 'Yes' : 'None right now'; });
      row('Colours', function (m) { return m.colours.map(esc).join('<br>'); });
    } else row('Versions', function (m) { return m.variants.map(function (v) { var twin = m.variants.filter(function (x) { return x[0] === v[0]; }).length > 1; return esc(v[0]) + (twin ? ' (' + esc(v[3]) + ')' : '') + ' <span class="cm-' + v[1] + '">' + ({ a: 'In stock', e: 'ETD ' + nice(when(v[2])), u: 'N/A' })[v[1]] + '</span>'; }).join('<br>'); });
    /* features all models share are said once; the rest is what sets them apart */
    var low = function (x) { return x.toLowerCase(); }, shared = ms.length > 1 ? ms[0].features.filter(function (f) { return ms.every(function (m) { return m.features.map(low).indexOf(low(f)) >= 0; }); }) : [];
    row(shared.length ? 'What sets it apart' : 'Features', function (m) { var f = m.features.filter(function (x) { return shared.map(low).indexOf(low(x)) < 0; }); return f.length ? '<ul>' + f.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '\u2013'; });
    var h = '<table style="--n:' + ms.length + '"><thead><tr><th class="cm-l"><span class="cm-sr">Model</span></th>' + ms.map(function (m) {
      return '<th scope="col"><div class="cm-ph" data-k="' + esc(m.key) + '"><span>' + esc(m.key) + '</span></div><b>' + esc(m.key) + '</b><i>' + esc(m.tag || m.name) + '</i><button type="button" class="cm-see" data-k="' + esc(m.key) + '">Sizes and order</button></th>';
    }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr><th scope="row" class="cm-l">' + r[0] + '</th>' + r[1].map(function (v) { return '<td>' + (v || '\u2013') + '</td>'; }).join('') + '</tr>'; }).join('') +
      (shared.length ? '<tr><th scope="row" class="cm-l">All of them have</th><td colspan="' + ms.length + '">' + shared.map(esc).join(' \u00b7 ') + '</td></tr>' : '') + '</tbody></table>';
    dlg.querySelector('.cm-b').innerHTML = h;
    ms.forEach(function (m) {
      photos(m.key).then(function (list) {
        load(list, function (i) {
          var b = [].filter.call(dlg.querySelectorAll('.cm-ph'), function (x) { return x.dataset.k === m.key; })[0];
          if (b) { i.alt = m.key; b.innerHTML = ''; b.appendChild(i); }
        });
      });
    });
  }

  /* ---------- page parts ---------- */
  function css() {
    var s = document.createElement('style');
    s.textContent = [
      '.cm-btn{flex-shrink:0;min-height:32px;padding:0 11px;border:1px solid var(--border-hover,#2a2a3e);border-radius:6px;background:none;color:var(--text-muted,#a9a9be);font:600 13px/1 Barlow,Arial,sans-serif;cursor:pointer;white-space:nowrap}',
      '.cm-btn:hover{border-color:#0082CA;color:var(--text,#fff)}.cm-btn[aria-pressed=true]{background:#0077b8;border-color:#0077b8;color:#fff}.cm-btn[disabled]{opacity:.4;cursor:default}',
      /* Top Picks: next to the stock text on wide cards, in the top corner on narrow ones */
      '#bestSellers .tp-card{position:relative;container-type:inline-size}.tp-card .cm-btn{min-height:26px;padding:0 9px;font-size:12px;border-radius:5px;margin-left:auto}@container (max-width:289px){.tp-card .cm-btn{position:absolute;top:6px;right:6px}}@media(max-width:768px){.tp-card .cm-btn{min-height:32px}}',
      '.model-card-header>.cm-btn{margin-left:auto}.model-card-header>.cm-btn~.model-toggle{margin-left:0}',
      '#cmBar{position:fixed;left:50%;bottom:46px;z-index:9998;display:none;align-items:center;gap:8px;max-width:calc(100vw - 180px);padding:8px;transform:translateX(-50%);background:#152131;border:1px solid rgba(255,255,255,.22);border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.45);font:600 15px Barlow,Arial,sans-serif;color:#fff}#cmBar.on{display:flex}',
      '#cmBar .t{display:inline-flex;align-items:center;gap:2px;padding-left:10px;border-radius:6px;background:rgba(255,255,255,.1);white-space:nowrap}#cmBar button{min-height:38px;border:0;border-radius:6px;cursor:pointer;font:600 15px/1 Barlow,Arial,sans-serif}#cmBar .x{width:34px;background:none;color:#c9d6e4;font-size:18px}#cmBar .go{padding:0 16px;background:#0077b8;color:#fff;white-space:nowrap}#cmBar .go[disabled]{background:rgba(255,255,255,.12);color:#c9d6e4;cursor:default}',
      '#cm{position:fixed;inset:0;z-index:20000;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.62);font:15px/1.45 Barlow,Arial,sans-serif;color:#e8eef5}#cm.on{display:flex}#cm *{box-sizing:border-box}',
      '#cm .cm-w{display:flex;flex-direction:column;width:min(1080px,calc(100vw - 32px));max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);background:#111823;border:1px solid rgba(255,255,255,.16);border-radius:12px;overflow:hidden}',
      '#cm .cm-h{display:flex;align-items:center;justify-content:space-between;padding:14px 20px}#cm h2{margin:0;font:700 24px/1.1 "Barlow Condensed",Arial,sans-serif;color:#fff;letter-spacing:.02em;text-transform:none}#cm .cm-x{width:40px;height:40px;margin-right:-8px;border:0;border-radius:8px;background:none;color:#fff;font-size:26px;line-height:1;cursor:pointer}#cm .cm-x:hover{background:rgba(255,255,255,.1)}',
      '#cm .cm-b{overflow:auto;-webkit-overflow-scrolling:touch;padding:0 20px 20px}#cm table{width:100%;border-collapse:collapse;table-layout:fixed}#cm th,#cm td{padding:11px 14px 11px 0;border-top:1px solid rgba(255,255,255,.1);text-align:left;vertical-align:top;font-weight:400;font-size:15px;letter-spacing:0;text-transform:none;background:none;color:#e8eef5}#cm thead th{border:0;padding-top:0}',
      '#cm .cm-l{width:138px;color:#9fb0c2;font-weight:600;font-size:14px}#cm thead b{display:block;margin-top:10px;font:700 22px/1.1 "Barlow Condensed",Arial,sans-serif;color:#fff}#cm thead i{display:block;margin:4px 0 10px;font-style:normal;font-size:14px;color:#b9c6d6}',
      '#cm .cm-ph{display:flex;align-items:center;justify-content:center;height:190px;border-radius:8px;background:#fff;overflow:hidden}#cm .cm-ph span{font:700 22px "Barlow Condensed",Arial,sans-serif;color:#8a97a6}#cm .cm-ph img{width:100%;height:100%;object-fit:contain}',
      '#cm .cm-see{min-height:38px;padding:0 14px;border:1px solid rgba(255,255,255,.3);border-radius:7px;background:none;color:#fff;font:600 14px/1 Barlow,Arial,sans-serif;cursor:pointer}#cm .cm-see:hover{background:#0077b8;border-color:#0077b8}#cm td b{color:#fff;font-size:18px}',
      '#cm td b.cm-s{display:block;font-size:16px;font-weight:700}#cm td b.cm-a{color:#3fdcaa}#cm td b.cm-e{color:#ffc266}#cm td b.cm-u{color:#ff9d9d}#cm td small{display:block;font-size:14px;color:#b9c6d6}',
      '#cm ul{margin:0;padding-left:17px}#cm li{margin:0 0 3px}.cm-a{color:#3fdcaa}.cm-e{color:#ffc266}.cm-u{color:#ff9d9d}#cm .cm-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}',
      '#cm :focus-visible,#cmBar :focus-visible,.cm-btn:focus-visible{outline:3px solid #7cc8f5;outline-offset:2px}',
      '@media(max-width:768px){#cmBar{left:8px;right:8px;bottom:calc(var(--mbar,58px) + 42px);max-width:none;transform:none}#cmBar .go{margin-left:auto}#cmBar .t{overflow:hidden}.cm-btn{padding:0 9px}}',
      '@media(max-width:640px){#cm .cm-w{width:100vw;height:100vh;height:100dvh;max-height:none;border:0;border-radius:0}#cm .cm-h,#cm .cm-b{padding-left:16px;padding-right:16px}#cm table,#cm tbody,#cm thead{display:block}#cm tr{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:0 14px;padding:9px 0;border-top:1px solid rgba(255,255,255,.1)}#cm thead tr{border:0;padding-top:0}#cm th,#cm td{padding:0;border:0}#cm .cm-l{grid-column:1/-1;width:auto;font-size:13px;margin-bottom:2px}#cm thead .cm-l{position:absolute}#cm td[colspan]{grid-column:1/-1}#cm .cm-ph{height:130px}#cm .cm-see{width:100%;padding:0 6px}}'
    ].join('\n');
    document.head.appendChild(s);
  }
  function keyOf(header) {
    if (page === 'lazer') { var t = header.querySelector('.model-tag'); return t ? t.textContent.trim() : ''; }
    return header.parentElement.id.replace(/^mc-/, '');
  }
  var TODO = '.model-card-header:not(:has(.cm-btn)),#bestSellers .tp-card:not(:has(.cm-btn))';
  function decorate() {
    document.querySelectorAll(TODO).forEach(function (h) {
      var top = h.classList.contains('tp-card'), k = top ? h.dataset.k : keyOf(h), m = k && (page === 'lazer' ? RAW[k] : (page === 'shoes' ? SHOE_DATA : PEDAL_DATA).filter(function (x) { return x.group === k; })[0]);
      if (!m || /cleat|accessor|parts|lens|spare/i.test(m.cat + ' ' + k)) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'cm-btn'; b.dataset.k = k; b.textContent = 'Compare';
      if (top) h.querySelector('.tp-foot').insertBefore(b, h.querySelector('.tp-add')); else h.insertBefore(b, h.querySelector('.model-toggle'));
    });
    paint();
  }
  function paint() {
    document.querySelectorAll('.cm-btn').forEach(function (b) {
      var on = picked.indexOf(b.dataset.k) >= 0;
      if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', on);
      b.setAttribute('aria-label', (on ? 'Remove from comparison: ' : 'Compare ') + b.dataset.k);
      b.disabled = !on && picked.length >= max();
    });
    if (!bar) return;
    bar.classList.toggle('on', picked.length > 0);
    bar.innerHTML = picked.map(function (k) { return '<span class="t">' + esc(k) + '<button type="button" class="x" data-k="' + esc(k) + '" aria-label="Remove ' + esc(k) + '">\u00d7</button></span>'; }).join('') +
      '<button type="button" class="go"' + (picked.length < 2 ? ' disabled' : '') + '>' + (picked.length < 2 ? 'Pick one more' : 'Compare ' + picked.length) + '</button>';
  }
  function toggle(k) { var i = picked.indexOf(k); if (i >= 0) picked.splice(i, 1); else if (picked.length < max()) picked.push(k); paint(); }
  function open() {
    lastFocus = document.activeElement; render(); dlg.classList.add('on'); document.documentElement.style.overflow = 'hidden';
    dlg.querySelector('.cm-b').scrollTop = 0; dlg.querySelector('.cm-x').focus();
  }
  function close() { dlg.classList.remove('on'); document.documentElement.style.overflow = ''; if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true }); }
  /* open the model's own card, with its sizes and quantity boxes */
  function show(k) {
    close();
    var h = [].filter.call(document.querySelectorAll('.model-card-header'), function (x) { return keyOf(x) === k; })[0];
    if (!h) return;
    if (!h.parentElement.classList.contains('open')) h.click();
    setTimeout(function () {
      h = [].filter.call(document.querySelectorAll('.model-card-header'), function (x) { return keyOf(x) === k; })[0];
      if (h) window.scrollTo({ top: h.getBoundingClientRect().top + scrollY - 90, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }, 120);
  }
  function start() {
    css();
    bar = document.createElement('div'); bar.id = 'cmBar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Comparison'); document.body.appendChild(bar);
    dlg = document.createElement('div'); dlg.id = 'cm'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-labelledby', 'cmT');
    dlg.innerHTML = '<div class="cm-w"><div class="cm-h"><h2 id="cmT">Compare ' + NOUN + '</h2><button type="button" class="cm-x" aria-label="Close">\u00d7</button></div><div class="cm-b"></div></div>';
    document.body.appendChild(dlg);
    bar.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; if (b.classList.contains('x')) toggle(b.dataset.k); else if (picked.length > 1) open(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.closest('.cm-x')) close(); else { var s = e.target.closest('.cm-see'); if (s) show(s.dataset.k); } });
    dlg.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') close();
      if (e.key !== 'Tab') return;
      var f = dlg.querySelectorAll('button');
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    /* the row itself opens and closes on click; catch ours first */
    document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('.cm-btn'); if (!b) return; e.stopPropagation(); e.preventDefault(); toggle(b.dataset.k); }, true);
    PHONE.addEventListener('change', function () { picked = picked.slice(0, max()); paint(); });
    decorate();
    var t; new MutationObserver(function () { clearTimeout(t); t = setTimeout(function () { if (document.querySelector(TODO)) decorate(); }, 60); }).observe(document.querySelector('.main') || document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
