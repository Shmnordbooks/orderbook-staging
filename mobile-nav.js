/* ============================================================
   PHONE MENU  (self-contained, 768px and narrower only)
   - One bar at the bottom of every page: Menu, Finder (where the page has
     one) and the order; the news line sits on top of it
   - Opens the page's own sidebar as a full-screen menu, so links,
     categories and badges always match the desktop menu
   - Catalog covers get category buttons, so a dealer can go
     straight from the cover to the products
   ============================================================ */
(function () {
  var MQ = window.matchMedia('(max-width: 768px)');
  var root = document.documentElement;
  var bar, btn, top, lastFocus = null;

  var css =
    '#mnavBar,#mnavTop,.mnav-cover{display:none}#mnavTop [hidden]{display:none!important}' +
    '@media (max-width:768px){' +
    ':root{--mbar:calc(58px + env(safe-area-inset-bottom,0px))}' +
    '#mnavBar{position:fixed;left:0;right:0;bottom:0;z-index:9999;display:flex;height:var(--mbar);padding-bottom:env(safe-area-inset-bottom,0px);box-sizing:border-box;' +
      'background:#0d1420;border-top:1px solid rgba(255,255,255,.14)}' +
    '#mnavBar button{position:relative;flex:1 1 0;min-width:0;border:0;background:none;color:#e8eef5;display:flex;align-items:center;justify-content:center;gap:8px;' +
      'font:700 16px/1 "Barlow Condensed",Arial,sans-serif;letter-spacing:.04em;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '#mnavBar button+button{border-left:1px solid rgba(255,255,255,.1)}' +
    '#mnavBar button:active{background:rgba(255,255,255,.08)}' +
    '#mnavBar svg{flex-shrink:0;color:#4db4f0}' +
    '#mnavBar .mnav-n{min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;border-radius:10px;background:#0077b8;color:#fff;font-size:13px;line-height:20px;letter-spacing:0;text-align:center}' +
    '#mnavBar .mnav-n:empty,#mnavBar [hidden]{display:none!important}' +
    '#mnavBar button:focus-visible,#mnavTop button:focus-visible,.mnav-cover button:focus-visible{outline:3px solid #fff;outline-offset:-3px}' +
    'html body .ao-fab.ao-fab,html body .ca-fab.ca-fab,html body .ca-tip.ca-tip{display:none!important}' +
    'html body #shimano-ticker{bottom:var(--mbar)!important;left:0!important}' +
    'html body .os-sticky{bottom:calc(var(--mbar) + 34px)!important}' +
    'html body #xmasToggle{bottom:calc(var(--mbar) + 42px)!important}' +
    'html body{padding-bottom:calc(var(--mbar) + 34px)}' +
    'html.mnav-open,html.mnav-open body{overflow:hidden!important}' +
    'html.mnav-open #mnavBar,html.mnav-open #shimano-ticker,html.mnav-open #xmasToggle,html.mnav-open .xmas-logohat{display:none!important}' +
    'html.mnav-open #mnavTop{position:fixed;left:0;right:0;top:0;height:56px;z-index:10021;display:flex;align-items:center;justify-content:space-between;' +
      'padding:0 8px 0 18px;background:#0d1420;border-bottom:1px solid rgba(255,255,255,.12);color:#fff;' +
      'font:700 20px/1 "Barlow Condensed",Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase}' +
    '#mnavTop .mnav-r{display:flex;align-items:center;gap:6px}' +
    '#mnavTop button.mnav-theme{width:auto;height:40px;padding:0 14px;border:1px solid rgba(255,255,255,.2);border-radius:20px;font:600 15px/1 "Barlow Condensed",Arial,sans-serif;letter-spacing:.04em}' +
    '#mnavTop button{width:48px;height:48px;border:0;background:none;color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer}' +
    /* the sidebar itself, turned into a two-column menu */
    'html.mnav-open .sidebar.sidebar.sidebar{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-auto-rows:min-content;align-content:start;gap:8px;' +
      'position:fixed!important;left:0!important;right:0!important;top:56px!important;bottom:0!important;width:auto!important;height:auto!important;' +
      'max-height:none!important;min-width:0!important;max-width:none!important;z-index:10020!important;padding:14px 14px 90px!important;margin:0!important;' +
      'overflow-x:hidden!important;overflow-y:auto!important;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;' +
      'background:#0b111b!important;border:0!important;transform:none!important}' +
    'html.mnav-open .sidebar #catFilters,html.mnav-open .sidebar .sidebar-cat-group{display:contents!important}' +
    'html.mnav-open .sidebar .sidebar-sep,html.mnav-open .sidebar .sb-sep,html.mnav-open .sidebar .sidebar-donut-wrap{display:none!important}' +
    'html.mnav-open .sidebar>div:not([class]):not([id]){grid-column:1/-1;padding:10px 4px 0!important}' +
    'html.mnav-open .sidebar .sidebar-section-label:not(#sidebarStockLabel),html.mnav-open .sidebar .sb-heading{display:block!important;grid-column:1/-1;' +
      'margin:12px 0 0!important;padding:0 4px!important;background:none!important;color:#5bb8f0!important;' +
      'font:700 14px/1.3 "Barlow Condensed",Arial,sans-serif!important;letter-spacing:.12em!important;text-transform:uppercase}' +
    'html.mnav-open .sidebar .cat-chip,html.mnav-open .sidebar .sb-chip{display:flex!important;align-items:center!important;flex-wrap:nowrap!important;gap:9px!important;' +
      'width:auto!important;min-width:0!important;min-height:48px!important;height:auto!important;margin:0!important;padding:8px 12px!important;' +
      'border:1px solid rgba(255,255,255,.12)!important;border-radius:10px!important;background:#141d2b!important;color:#e8eef5!important;opacity:1!important;' +
      'font:600 16px/1.2 "Barlow Condensed",Arial,sans-serif!important;letter-spacing:.03em!important;text-align:left!important;white-space:normal!important}' +
    'html.mnav-open .sidebar .cat-chip.active,html.mnav-open .sidebar .sb-chip.active{background:#0077b8!important;border-color:#0077b8!important;color:#fff!important}' +
    'html.mnav-open .sidebar .cat-chip::before,html.mnav-open .sidebar .cat-chip::after{display:none!important}' +
    'html.mnav-open .sidebar .cat-chip *{opacity:1!important}' +
    'html.mnav-open .sidebar #sharedOrderSummaryBtn.cat-chip.cat-chip,html.mnav-open .sidebar #sharedOrderSummaryBtn.sb-chip.sb-chip{background:#141d2b!important;border:1px solid rgba(255,255,255,.12)!important}' +
    'html.mnav-open .sidebar.sidebar{-webkit-mask-image:none!important;mask-image:none!important}' +
    'html.mnav-open .sidebar.sidebar::after,html.mnav-open .sidebar.sidebar::before{display:none!important}' +
    /* every product group uses the full phone width */
    '.catalog-layout>:not(.sidebar),.catalog-layout .main{width:100%!important;max-width:100%!important;min-width:0!important;box-sizing:border-box}' +
    '.gs-section.gs-section{padding:0 12px 110px!important}' +
    /* header in one row: logo, dealer logo and a usable search box */
    '#main-content>header{padding-left:12px!important;padding-right:12px!important}' +
    '#main-content>header .header-inner{gap:10px!important;padding:0!important;min-width:0}' +
    '#main-content>header .header-date,#main-content>header .header-divider,#main-content>header .theme-toggle-label,' +
      '#main-content>header .header-inner>.header-search~:not(.theme-toggle):not(script){display:none!important}' +
    '#main-content>header .logo{flex-shrink:0}' +
    '#main-content>header .logo img{height:22px!important;width:auto!important}' +
    '#main-content>header .header-search{flex:1 1 0!important;min-width:0!important;max-width:none!important;margin:0!important}' +
    '#main-content>header .header-search input{height:44px;font-size:16px!important;padding:0 34px 0 34px!important;min-width:0;text-overflow:ellipsis}' +
    '#main-content>header .search-icon{left:10px!important}' +
    '#main-content>header .theme-toggle{display:none!important}' +   /* moved into the menu's top bar */
    '#main-content>header .logo img:not(:first-child),#main-content>header #dealerLogo img{max-width:84px;object-fit:contain}' +
    /* category buttons under the catalog cover */
    '#coverPageView.mnav-has{height:auto!important;min-height:0!important}' +
    '#coverPageView.mnav-has>div:first-child{min-height:44vh!important;height:auto!important}' +
    '.mnav-cover{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:20px 0 120px}' +
    '.mnav-cover h2{grid-column:1/-1;margin:0;color:var(--text,#fff);font:700 20px/1.2 "Barlow Condensed",Arial,sans-serif;letter-spacing:.03em}' +
    '.mnav-cover button{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:52px;padding:8px 14px;border-radius:10px;' +
      'border:1px solid var(--border,rgba(255,255,255,.14));background:var(--surface,#141d2b);color:var(--text,#fff);cursor:pointer;text-align:left;' +
      'font:600 17px/1.2 "Barlow Condensed",Arial,sans-serif;letter-spacing:.02em}' +
    '.mnav-cover button svg{flex-shrink:0;color:#0a90dc}' +
    '}';

  function sidebar() { return document.querySelector('.sidebar'); }
  function isOpen() { return root.classList.contains('mnav-open'); }

  function open() {
    var s = sidebar(); if (!s || !MQ.matches) return;
    lastFocus = document.activeElement;
    root.classList.add('mnav-open');
    btn.setAttribute('aria-expanded', 'true');
    s.scrollTop = 0;
    top.querySelector('.mnav-x').focus({ preventScroll: true });
  }
  function close(keepFocus) {
    if (!isOpen()) return;
    root.classList.remove('mnav-open');
    btn.setAttribute('aria-expanded', 'false');
    if (!keepFocus && lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  /* Category buttons of this page: the chips after the "Categories" heading */
  function categoryChips() {
    var s = sidebar(); if (!s) return [];
    var out = [], on = false;
    s.querySelectorAll('.sidebar-section-label,.cat-chip').forEach(function (e) {
      if (e.classList.contains('sidebar-section-label')) { on = /^categories$/i.test(e.textContent.trim()); return; }
      if (on && e.tagName === 'BUTTON') out.push(e);
    });
    return out;
  }
  function label(chip) {
    var c = chip.cloneNode(true);
    c.querySelectorAll('svg').forEach(function (x) { x.remove(); });
    return c.textContent.replace(/\s+/g, ' ').trim().replace(/\s*NEW$/, '');
  }
  function buildCover() {
    var cover = document.getElementById('coverPageView');
    if (!cover || cover.querySelector('.mnav-cover')) return;
    var chips = categoryChips(); if (!chips.length) return;
    var box = document.createElement('div'); box.className = 'mnav-cover';
    var h = document.createElement('h2'); h.textContent = 'Browse products'; box.appendChild(h);
    chips.forEach(function (chip) {
      var b = document.createElement('button'); b.type = 'button';
      var t = document.createElement('span'); t.textContent = label(chip); b.appendChild(t);
      b.insertAdjacentHTML('beforeend', '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>');
      b.addEventListener('click', function () { chip.click(); window.scrollTo(0, 0); });
      box.appendChild(b);
    });
    cover.classList.add('mnav-has');
    cover.appendChild(box);
  }

  function init() {
    if (!sidebar()) return;
    var st = document.createElement('style'); st.id = 'mnavCss'; st.textContent = css; document.head.appendChild(st);

    var I = function (p) { return '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; };
    bar = document.createElement('div'); bar.id = 'mnavBar';
    bar.innerHTML = '<button type="button" id="mnavBtn" aria-expanded="false">' + I('<path d="M4 6h16M4 12h16M4 18h16"/>') + 'Menu</button>' +
      '<button type="button" id="mnavFind" hidden>' + I('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.8-3.8"/>') + 'Finder</button>' +
      '<button type="button" id="mnavOrder">' + I('<path d="M6 7h12l1 13H5z"/><path d="M9 10V6a3 3 0 016 0v4"/>') + 'My order<span class="mnav-n"></span></button>';
    btn = bar.querySelector('#mnavBtn');
    btn.addEventListener('click', open);
    bar.querySelector('#mnavFind').addEventListener('click', function () { var f = document.querySelector('.ca-fab'); if (f) f.click(); });
    bar.querySelector('#mnavOrder').addEventListener('click', function () {
      var f = document.querySelector('.ao-fab');
      if (f) f.click(); else location.href = 'hardgoods.html?skip=true#openOrderSummary';
    });
    /* number of order lines, and the finder button once its own script has loaded */
    var sync = function () {
      var n = 0;
      try { var o = JSON.parse(localStorage.getItem('shimano_all_orders') || '{}'); Object.keys(o).forEach(function (k) { if (o[k] && typeof o[k] === 'object') n += Object.keys(o[k]).length; }); } catch (e) {}
      var b = bar.querySelector('.mnav-n'); if (b.textContent !== (n ? String(n) : '')) b.textContent = n ? n : '';
      bar.querySelector('#mnavFind').hidden = !document.querySelector('.ca-fab');
    };
    sync(); setInterval(function () { if (MQ.matches && !document.hidden) sync(); }, 800);

    top = document.createElement('div'); top.id = 'mnavTop';
    top.innerHTML = '<span>Menu</span><div class="mnav-r"><button type="button" class="mnav-theme" hidden></button><button type="button" class="mnav-x" aria-label="Close menu"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
    top.querySelector('.mnav-x').addEventListener('click', function () { close(); });
    var pageToggle = document.querySelector('#main-content>header .theme-toggle'), themeBtn = top.querySelector('.mnav-theme');
    var themeText = function () { themeBtn.textContent = root.classList.contains('light') ? 'Dark mode' : 'Light mode'; };
    if (pageToggle) {
      themeBtn.hidden = false; themeText();
      themeBtn.addEventListener('click', function () { pageToggle.click(); setTimeout(themeText, 60); });
    }
    document.body.appendChild(bar); document.body.appendChild(top);

    /* a choice in the menu runs its normal action, then the menu closes */
    document.addEventListener('click', function (e) {
      if (!isOpen() || !e.target.closest) return;
      var c = e.target.closest('.sidebar .cat-chip, .sidebar .sb-chip');
      if (c) setTimeout(function () { close(true); if (c.tagName === 'BUTTON') window.scrollTo(0, 0); }, 0);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpen()) close(); });
    window.addEventListener('pageshow', function () { close(true); });
    var onMq = function () { if (!MQ.matches) close(true); };
    if (MQ.addEventListener) MQ.addEventListener('change', onMq); else MQ.addListener(onMq);

    var q = document.querySelector('#main-content>header .header-search input');
    if (q && MQ.matches) q.placeholder = 'Search';

    buildCover();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

/* Desktop and tablet: when a product page opens, the left menu slides up by itself
   so its product groups are in view. It stays put once the dealer touches the menu. */
(function () {
  /* Hardgoods has 32 product groups, so its brand list scrolls out of view.
     A small brand bar then stays at the top of the menu; it hides again while
     the full brand list is on screen. */
  var SHORT = { 'hardgoods': 'Hard', 'softgoods': 'Soft', 'bikefitting.com': 'Bikefit' };
  function brandPins(sb) {
    if (!document.getElementById('productGroupsLabel') || sb.querySelector('.brand-pins')) return;
    var css = document.createElement('style');
    css.textContent = '.brand-pins{display:none}@media (min-width:769px){' +
      '.brand-pins{display:block;position:sticky;top:-10px;height:0;margin:0;z-index:5}' +
      '.brand-pins-in{position:absolute;top:0;left:0;right:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:2px;padding:6px 4px;box-sizing:border-box;' +
        'background:#0f1520;border-bottom:1px solid rgba(255,255,255,.14);opacity:0;visibility:hidden;transition:opacity .15s}' +
      '.brand-pins.on .brand-pins-in{opacity:1;visibility:visible}' +
      '.sidebar .brand-pins-in a.bp,.sidebar .brand-pins-in button.bp{display:flex!important;flex-direction:column;align-items:center;justify-content:center;gap:3px;height:36px;min-width:0;margin:0;padding:0;border:0!important;border-radius:5px;' +
        'background:transparent!important;color:#c6d0dc!important;text-decoration:none;cursor:pointer;font:600 10px/1 "Barlow Condensed",Arial,sans-serif;letter-spacing:0;white-space:nowrap}' +
      '.sidebar .brand-pins-in .bp svg{width:15px;height:15px;display:block;flex-shrink:0}' +
      '.sidebar .brand-pins-in .bp:hover{background:rgba(255,255,255,.1)!important;color:#fff!important}' +
      '.sidebar .brand-pins-in .bp.cur{background:#0077b8!important;color:#fff!important}' +
      '.sidebar .brand-pins-in .bp:focus-visible{outline:2px solid #4db4f0;outline-offset:-2px}' +
      'html.light .brand-pins-in{background:#fff;border-bottom-color:#cfd8e3}' +
      'html.light .sidebar .brand-pins-in a.bp{color:#33414f!important}' +
      'html.light .sidebar .brand-pins-in a.bp:hover{background:#e6eef6!important;color:#0b1a28!important}}';
    document.head.appendChild(css);
    var pins = document.createElement('div'), box = document.createElement('nav');
    pins.className = 'brand-pins'; box.className = 'brand-pins-in'; box.setAttribute('aria-label', 'Brands');
    pins.appendChild(box); sb.insertBefore(pins, sb.firstChild);
    var list = [], sig = '';
    function build() {
      var lb = document.getElementById('productGroupsLabel'), on = false; list = [];
      if (!lb) return;
      [].some.call(lb.parentNode.children, function (e) {
        if (e === lb) return true;
        if (/^\s*products\s*$/i.test(e.textContent) && e.classList.contains('sidebar-section-label')) on = true;
        else if (on && e.classList.contains('cat-chip')) list.push(e);
      });
      var s = list.map(function (e) { return e.textContent.trim(); }).join('|');
      if (s === sig) return;
      sig = s; box.textContent = '';
      list.forEach(function (chip) {
        var name = chip.textContent.replace(/[^\w.& ]/g, '').trim(), href = chip.getAttribute('href');
        var el = document.createElement(href ? 'a' : 'button'), svg = chip.querySelector('svg');
        el.className = 'bp' + (href ? '' : ' cur'); el.title = name; el.setAttribute('aria-label', name);
        if (href) el.href = href; else { el.type = 'button'; el.setAttribute('aria-current', 'page'); el.addEventListener('click', function () { chip.click(); }); }
        if (svg) { svg = svg.cloneNode(true); svg.removeAttribute('style'); svg.setAttribute('aria-hidden', 'true'); el.appendChild(svg); }
        var k = name.toLowerCase(), tx = document.createElement('span');
        tx.textContent = SHORT[k] || (name.length < 4 ? name : name.charAt(0) + name.slice(1).toLowerCase());
        el.appendChild(tx); box.appendChild(el);
      });
    }
    function show() {
      build();
      var end = list[list.length - 1];
      pins.classList.toggle('on', !!end && end.getBoundingClientRect().bottom < sb.getBoundingClientRect().top + box.offsetHeight);
    }
    var due = 0;
    function later() { if (!due) due = requestAnimationFrame(function () { due = 0; show(); }); }
    sb.addEventListener('scroll', later, { passive: true }); addEventListener('resize', later);
    new MutationObserver(later).observe(document.getElementById('catFilters') || sb, { childList: true });
    show();
  }
  function init() {
    var sb = document.querySelector('.sidebar');
    if (!sb || matchMedia('(max-width:768px)').matches || location.hash === '#openOrderSummary') return;
    brandPins(sb);
    /* The menu can appear late (opening video) and is rebuilt while the page loads.
       So line it up the moment it is visible and again after every rebuild,
       until the dealer touches the menu. */
    var stop = false, moved = false, due = 0, check = 0;
    var calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (e) { sb.addEventListener(e, function () { stop = true; clearInterval(poll); clearTimeout(check); }, { passive: true }); });
    function target() {
      var lb = [].filter.call(sb.querySelectorAll('.sidebar-section-label'), function (e) { return /^\s*(categories|product groups)\s*$/i.test(e.textContent) && e.offsetParent; })[0];
      if (!lb || !sb.clientHeight) return -1;
      var pins = sb.querySelector('.brand-pins-in');
      var y = sb.scrollTop + lb.getBoundingClientRect().top - sb.getBoundingClientRect().top - (pins ? pins.offsetHeight : 8);
      return Math.max(0, Math.min(y, sb.scrollHeight - sb.clientHeight));
    }
    function line(jump) {
      if (stop) return;
      var y = target();
      if (y < 0 || Math.abs(sb.scrollTop - y) < 3) return;
      /* slide once, when somebody can see it; later corrections are instant */
      var slide = !jump && !moved && !calm && !document.hidden;
      moved = true;
      sb.scrollTo({ top: y, behavior: slide ? 'smooth' : 'instant' });
      clearTimeout(check);
      if (slide) check = setTimeout(function () { check = 0; line(true); }, 900);
    }
    function soon() { if (!stop && !due) due = setTimeout(function () { due = 0; if (!check) line(); }, 60); }
    new MutationObserver(soon).observe(sb, { childList: true, subtree: true });
    if (window.ResizeObserver) new ResizeObserver(soon).observe(sb);
    addEventListener('load', soon); addEventListener('pageshow', soon);
    document.addEventListener('visibilitychange', soon);
    /* safety net for changes the observers cannot see */
    var left = 240, poll = setInterval(function () { if (stop || !left--) clearInterval(poll); else soon(); }, 500);
    soon();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
