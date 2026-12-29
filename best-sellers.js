/* "Best sellers" strip for shoes, pedals, lazer and pro: the best selling MODELS of
   the category on screen, as photo cards. A click opens that model in the list.
   (Hardgoods has its own strip, top-picks.js, because its items are ordered by code.)

   Order: a blend of 2026 revenue (60%) and units (40%) from the full-year sales
   report (29 Dec 2026). Only the order is kept here, never the figures: this file is
   public. Models with nothing to order are skipped, the next one steps in; fewer than
   three left hides the strip. To switch it off, remove the script line from the page. */
(function () {
  'use strict';
  var DATA = {"shoes": {"ROAD": ["RC910", "RC810", "RC703", "RC503", "RC302", "RC903PWR", "RC102", "RP102"],
      "MTB": ["XC503", "XC102", "XC302", "XC903", "XC703"],
      "SHOE CLEATS": ["Shoe Cleats SPD-SL", "Shoe Cleats SPD-SLR", "Shoe Cleats SPD (MTB)"]},
    "pedals": {"SPD-SL": ["PD-R7000", "PD-R550", "PD-R9100", "PD-R8000", "PD-RS500"],
      "SPD": ["PD-M9220", "PD-M8100", "PD-M540", "PD-M324", "PD-MT520", "PD-M9200", "PD-EH500", "PD-EH510"],
      "FLAT": ["PD-EF102", "PD-EF202", "PD-GR400", "PD-GR500", "PD-M8240", "PD-G8040"]},
    "lazer": {"on-road": ["Tonic", "Z1", "Tempo", "VOLANTE", "Sphere", "VICTOR"],
      "all": ["Tonic", "Z1", "Tempo", "Nutz", "Pnut", "VOLANTE", "Sphere", "VICTOR"]},
    "pro": {"road": ["PRO Saddle Stealth 3D Team|road|saddles", "PRO Stem LT|road|stems", "PRO Saddle Stealth Curved Perf|road|saddles", "PRO Saddle Stealth 3D Perform|road|saddles", "PRO Saddle Stealth Curved Team|road|saddles", "PRO Saddle Stealth Superlight|road|saddles", "PRO Handlebar PLT|road|handlebars", "PRO Saddle Sirin Performance|road|saddles"],
      "ALL": ["PRO Bottle Cage Performance|accessories|bottles", "PRO Saddle Stealth 3D Team|road|saddles", "PRO Bottle Cage Team|accessories|bottles", "PRO Saddle Stealth Curved Perf|road|saddles", "PRO Saddle Stealth 3D Perform|road|saddles", "PRO Stem LT|road|stems", "PRO Floorpump Competition|accessories|pumps", "PRO Tool Mini Tool 9F Perform|tools|minitools"],
      "accessories": ["PRO Bottle Cage Performance|accessories|bottles", "PRO Bottle Cage Team|accessories|bottles", "PRO Floorpump Competition|accessories|pumps", "PRO Tape Pioneer Sport|accessories|bartape", "PRO Bottle Cage Side|accessories|bottles", "PRO Saddlebag M Performance|accessories|bags", "PRO Computer Mount Top Cap MTB|accessories|mounts", "PRO Bags Bike travel case|accessories|bags"],
      "tools": ["PRO Tool Mini Tool 9F Perform|tools|minitools", "PRO Tool Tire levers tubeless|tools|maintenance", "PRO Tool Mini Tool 22F Perform|tools|minitools", "PRO Tool Mini Tool 13F Perform|tools|minitools", "PRO Tool Minitool 10|tools|minitools", "PRO Tool Torque Wrench|tools|torque", "PRO Tool Tire Levers|tools|maintenance", "PRO Tool Bike Repair Stand|tools|bikestands"]}};
  var MIN = 3, MAX = 5, YEAR = '2026';
  var page = (location.pathname.split('/').pop() || '').replace(/\.html$/, '');
  if (!DATA[page]) return;

  function st(s) { return s === 'a' || s === 'available' ? 'available' : s === 'e' || s === 'etd' || /^\d{8}$/.test(s || '') ? 'etd' : 'unavailable'; }
  function norm(code, s, etd) { return { code: code, status: st(s), etd: etd || '' }; }

  /* photo from ride.shimano.com, like the galleries on these pages */
  function shopPhoto(handle) {
    if (!handle) return Promise.resolve('');
    return fetch('https://ride.shimano.com/products/' + handle + '.js').then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (d) {
        var u = d.featured_image || (d.images || [])[0] || '';
        if (u && typeof u === 'object') u = u.src || '';
        if (u.indexOf('//') === 0) u = 'https:' + u;
        return u ? u + (u.indexOf('?') < 0 ? '?' : '&') + 'width=360' : '';
      }).catch(function () { return ''; });
  }
  /* first part of the tagline that says more than the model name does */
  function subtitle(t, key) {
    return String(t).split(' \u2014 ').filter(function (x) { return x.indexOf(key.replace(/^PD-/, '')) < 0; })[0] || '';
  }
  function byGroup(list, handles, details, extra) {
    return function (key) {
      var m = list().find(function (x) { return x.group === key; });
      return m && {
        title: m.group.replace(/^Shoe Cleats /, 'Cleats '), sub: subtitle((details()[key] || {}).tagline || m.name, key), items: m.items.map(function (i) { return norm(i.code, i.status, i.etd); }),
        photo: function () { var s = extra && extra(key); return s ? Promise.resolve(s) : shopPhoto(handles()[key]); },
        open: function () {
          var c = document.getElementById('mc-' + key);
          if (c && !c.classList.contains('open')) toggleCard(key);
          return c;
        }
      };
    };
  }

  var PAGES = {
    shoes: {
      info: 'resultsInfo', list: 'catalogContent', search: 'searchInput', draw: 'renderCatalog',
      cat: function () { return currentCat; },
      model: byGroup(function () { return SHOE_DATA; }, function () { return SHIMANO_HANDLES; }, function () { return SHOE_DETAILS; }, function (k) {
        var g = STATIC_GALLERY[k]; return g && g[0] && g[0].images[0];
      })
    },
    pedals: {
      info: 'resultsInfo', list: 'catalogContent', search: 'searchInput', draw: 'renderCatalog',
      cat: function () { return currentCat; },
      model: byGroup(function () { return PEDAL_DATA; }, function () { return PEDAL_HANDLES; }, function () { return PEDAL_DETAILS; })
    },
    lazer: {
      info: 'sBar', list: 'pSec', search: 'sI', draw: 'render',
      cat: function () { return curC; },
      model: function (key) {
        var m = RAW[key]; if (!m) return null;
        return {
          title: key, sub: CL[m.cat] || '', items: m.items.map(function (i) { return norm(i.sku, i.etd, i.etd); }),
          photo: function () {
            var u = ''; Object.keys(m.colors || {}).some(function (c) { u = imgCandidates(key, c)[0] || ''; return u; });
            return Promise.resolve(u);
          },
          open: function () {
            if (!openModels.has(key)) toggleModel(key);
            return Array.prototype.find.call(document.querySelectorAll('.model-card'), function (c) {
              var t = c.querySelector('.model-tag'); return t && t.textContent === key;
            });
          }
        };
      }
    },
    pro: {
      info: 'resultsInfo', list: 'catalogContent', search: 'searchInput', draw: 'renderCatalog',
      cat: function () { return currentSub === 'ALL' ? currentCat : ''; },
      model: function (key) {
        var k = key.split('|');
        var m = PRO_MODELS.find(function (x) { return x.name === k[0] && x.disc === k[1] && x.sub === k[2]; });
        return m && {
          title: m.name.replace(/^PRO (Tool )?/, ''), sub: SUB_LABELS[m.sub] || '', items: m.items.map(function (i) { return norm(i.s, i.st, i.ed); }),
          photo: function () { return Promise.resolve(proImgSrc(proModelImages(m)[0])); },
          open: function () {
            var id = slugify(m.name + '-' + m.disc + '-' + m.sub), c = document.getElementById('mc-' + id);
            if (c && !c.classList.contains('open')) toggleCard(id);
            return c;
          }
        };
      }
    }
  };
  var P = PAGES[page];

  var css = document.createElement('style');
  css.textContent =
    '#bestSellers{margin:0 0 18px;min-width:0;max-width:100%}#bestSellers[hidden]{display:none}' +
    '#resultsInfo[style*="none"]~#bestSellers,#sBar[style*="none"]~#bestSellers{display:none}' +
    '.bs-head{display:flex;align-items:baseline;gap:10px;margin:0 0 7px 2px}' +
    '.bs-title{font-family:"Barlow Condensed",Arial,sans-serif;font-weight:700;font-size:16px;letter-spacing:.1em;text-transform:uppercase;color:var(--text,#fff)}' +
    '.bs-title i{font-style:normal;color:#0082CA}.bs-sub{font-size:12px;color:var(--text-muted,#a9a9be)}' +
    '.bs-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}' +
    '.bs-card{position:relative;display:flex;align-items:center;gap:11px;min-width:0;padding:8px 10px 8px 8px;text-align:left;cursor:pointer;color:var(--text,#fff);' +
      'background:var(--surface,#111118);border:1px solid var(--border,#1e1e2e);border-radius:9px;box-shadow:inset 0 2px 0 #0082CA;font-family:Barlow,Arial,sans-serif;transition:border-color .15s,transform .15s}' +
    '.bs-card:hover,.bs-card:focus-visible{border-color:#0082CA;transform:translateY(-2px);outline:none}' +
    '.bs-ph{flex:0 0 78px;height:78px;border-radius:6px;background:#fff;overflow:hidden;display:flex;align-items:center;justify-content:center}' +
    '.bs-ph img{width:100%;height:100%;object-fit:contain}.bs-ph.none{display:none}' +
    '.bs-tx{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}' +
    '.bs-tx b{font-family:"Barlow Condensed",Arial,sans-serif;font-size:17px;font-weight:700;line-height:1.08;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
    '.bs-nm{font-size:11.5px;line-height:1.25;color:var(--text-muted,#a9a9be);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
    '.bs-pr{font-family:"Barlow Condensed",Arial,sans-serif;font-size:15px;font-weight:700}.bs-pr small{font-size:11.5px;font-weight:500;color:var(--text-muted,#a9a9be)}' +
    '.bs-st{font-size:10.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#00c896}.bs-st.etd{color:#f5a623}' +
    'html.light .bs-st{color:#00805f}html.light .bs-st.etd{color:#a35a00}' +
    '.bs-hit{animation:bsHit 1.6s ease-out}@keyframes bsHit{0%,45%{box-shadow:0 0 0 2px #0082CA}100%{box-shadow:0 0 0 2px transparent}}' +
    '@media(max-width:1250px){.bs-ph{flex-basis:60px;height:60px}.bs-card{gap:8px}}' +
    '@media(max-width:1050px){.bs-grid{display:flex;overflow-x:auto;scroll-snap-type:x proximity;padding-bottom:5px}.bs-card{flex:0 0 215px;scroll-snap-align:start}}' +
    '@media(prefers-reduced-motion:reduce){.bs-card{transition:none}.bs-hit{animation:none}}';
  document.head.appendChild(css);

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function price(items) {
    var S = window.ShimanoPricing, best = null, more = false; if (!S) return '';
    items.forEach(function (i) {
      var p = S.info(i.code, i.status); if (!p || !p.net) return;
      if (best && p.net !== best) more = true;
      if (!best || p.net < best) best = p.net;
    });
    return best ? '<span class="bs-pr">' + (more ? '<small>from</small> ' : '') + S.eur(best) + '</span>' : '';
  }
  function stock(items, all) {
    var n = items.filter(function (i) { return i.status === 'available'; }).length;
    if (!n) return '<span class="bs-st etd">Arriving soon</span>';
    return '<span class="bs-st">' + (n === all ? 'In stock' : n > all / 2 ? 'Most in stock' : 'Some in stock') + '</span>';
  }

  var host, photos = {}, shown = '';
  function draw() {
    var list = document.getElementById(P.list); if (!list) return;
    if (!host) { host = document.createElement('div'); host.id = 'bestSellers'; host.lang = 'en'; list.parentNode.insertBefore(host, list); }
    var box = document.getElementById(P.search), cat = P.cat();
    var keys = box && box.value.trim() ? [] : (DATA[page][cat] || []), cards = [];
    keys.forEach(function (k) {
      if (cards.length >= MAX) return;
      var m = P.model(k); if (!m) return;
      var can = m.items.filter(function (i) { return i.status !== 'unavailable'; });
      if (can.length) { m.key = k; m.can = can; cards.push(m); }
    });
    host.hidden = cards.length < MIN;
    if (host.hidden) { shown = ''; host.innerHTML = ''; return; }
    var sig = cat + cards.map(function (m) { return m.key; }); if (sig === shown) return; shown = sig;
    host.innerHTML = '<div class="bs-head"><span class="bs-title"><i>\u2605</i> Best sellers</span><span class="bs-sub">' + YEAR + ' \u00b7 click to open the model</span></div>' +
      '<div class="bs-grid">' + cards.map(function (m) {
        return '<button type="button" class="bs-card"><span class="bs-ph none"></span><span class="bs-tx"><b>' + esc(m.title) + '</b><span class="bs-nm">' + esc(m.sub) + '</span>' +
          price(m.can) + stock(m.can, m.items.length) + '</span></button>';
      }).join('') + '</div>';
    Array.prototype.forEach.call(host.querySelectorAll('.bs-card'), function (el, n) {
      var m = cards[n], ph = el.querySelector('.bs-ph');
      el.addEventListener('click', function () { go(m); });
      (photos[m.key] = photos[m.key] || m.photo()).then(function (u) {
        if (!u) return;
        var img = new Image(); img.alt = ''; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
        img.onerror = function () {   // same fallback as the galleries: image proxy, then no picture
          if (u.indexOf('shimanoshop-eu.com') > 0 && !img.dataset.px) { img.dataset.px = 1; img.src = 'https://wsrv.nl/?url=' + encodeURIComponent(u.replace(/^https:/, 'http:')) + '&w=360&we&output=jpg'; }
          else ph.classList.add('none');
        };
        ph.classList.remove('none'); ph.appendChild(img); img.src = u;
      });
    });
  }
  /* Jump to the model. Galleries on the way load and change the page height, so keep
     correcting for a moment, unless the user starts scrolling. */
  var settle = 0;
  function go(m) {
    var c = m.open(); if (!c) return;
    clearInterval(settle);
    var t0 = Date.now(), stop = function () { clearInterval(settle); };
    function aim() {
      if (!c.isConnected) return stop();
      var hd = document.querySelector('header'), top = (hd ? hd.offsetHeight : 0) + 12, d = c.getBoundingClientRect().top - top;
      if (Math.abs(d) > 2) window.scrollTo({ top: window.pageYOffset + d, behavior: 'instant' });
      if (Date.now() - t0 > 2500) stop();
    }
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (e) { window.addEventListener(e, stop, { once: true, passive: true }); });
    aim(); settle = setInterval(aim, 80);
    c.classList.add('bs-hit'); setTimeout(function () { c.classList.remove('bs-hit'); }, 1700);
  }

  /* redraw with the page's own list (category, search, filter) */
  var orig = window[P.draw];
  if (typeof orig === 'function') window[P.draw] = function () { var r = orig.apply(this, arguments); try { draw(); } catch (e) { console.warn('best sellers', e); } return r; };
  try { draw(); } catch (e) { console.warn('best sellers', e); }
})();
