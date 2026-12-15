/* ============================================================
   CHRISTMAS / NEW YEAR DECORATIONS  (self-contained)
   - Light snowfall for a few seconds every time a page opens
   - Small Santa hat on the HARDGOODS title of the main menu
   - Active only between ACTIVE_FROM and ACTIVE_TO (month-day)
   - Dealers can switch snow off with the small ❄ button
   To remove everything: delete this file's <script> tags.
   ============================================================ */
(function () {
  var ACTIVE_FROM = '12-01', ACTIVE_TO = '01-07';
  var SNOW_SECONDS = 5;          /* how long new flakes keep falling */
  var FLAKES = 70;

  var d = new Date(), md = ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  var force = /[?&]xmas=1/.test(location.search);
  if (!force && !(md >= ACTIVE_FROM || md <= ACTIVE_TO)) return;

  var store = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
                set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  var KEY = 'xmasSnowOff';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Santa hat ---------- */
  var HAT = '<svg viewBox="0 0 64 56" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<path d="M8 44 C14 22 28 6 46 8 C54 9 58 16 57 24 C52 18 45 17 41 22 C37 28 40 38 44 44 Z" fill="#d7263d"/>' +
    '<path d="M46 8 C54 9 58 16 57 24 C55 21 52 19 49 19 C50 15 49 11 46 8 Z" fill="#a51b2d"/>' +
    '<circle cx="57" cy="26" r="6" fill="#fff"/>' +
    '<rect x="3" y="40" width="46" height="12" rx="6" fill="#fff"/>' +
    '<rect x="3" y="40" width="46" height="5" rx="2.5" fill="#e9eef3"/>' +
    '</svg>';

  function addHat() {
    var t = Array.prototype.filter.call(document.querySelectorAll('.cover-title'), function (el) {
      return el.textContent.trim() === 'HARDGOODS';
    })[0];
    if (!t || t.querySelector('.xmas-hat')) return;
    if (getComputedStyle(t).position === 'static') t.style.position = 'relative';
    var h = document.createElement('span');
    h.className = 'xmas-hat';
    h.innerHTML = HAT;
    t.appendChild(h);
  }


  /* ---------- garlands with classic baubles (main menu) ---------- */
  var BALLS = [['#e0213a','#8e0f20'],['#f5c542','#a8780a'],['#d9dde3','#7d8590'],['#1f7a3a','#0c3f1c'],['#2a6fdb','#123a7d']];
  var gid = 0;
  function garlandSVG(W, H, span, dip, rBall, strLen) {
    var n = Math.max(2, Math.round(W / span)), seg = W / n, id = 'xg' + (gid++);
    var defs = '<defs>' + BALLS.map(function (b, i) {
      return '<radialGradient id="' + id + 'b' + i + '" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".18" stop-color="' + b[0] + '"/><stop offset="1" stop-color="' + b[1] + '"/></radialGradient>';
    }).join('') + '</defs>';
    var rope = 'M0,4', i;
    for (i = 0; i < n; i++) rope += ' Q' + (seg * i + seg / 2).toFixed(1) + ',' + (4 + dip * 2) + ' ' + (seg * (i + 1)).toFixed(1) + ',4';
    var out = '<svg class="xmas-g" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + defs +
      '<path d="' + rope + '" fill="none" stroke="#1e5a2e" stroke-width="' + (rBall > 6 ? 5 : 3.5) + '" stroke-linecap="round"/>' +
      '<path d="' + rope + '" fill="none" stroke="#3f9a55" stroke-width="' + (rBall > 6 ? 2 : 1.4) + '" stroke-dasharray="2 5" stroke-linecap="round"/>';
    var k = 0;
    function ball(x, y, len, r) {
      var c = k++ % BALLS.length, delay = (-(k * 0.37) % 3).toFixed(2);
      out += '<g class="xmas-b" style="transform-origin:' + x.toFixed(1) + 'px ' + y.toFixed(1) + 'px;animation-delay:' + delay + 's">' +
        '<line x1="' + x.toFixed(1) + '" y1="' + y.toFixed(1) + '" x2="' + x.toFixed(1) + '" y2="' + (y + len).toFixed(1) + '" stroke="#c9a227" stroke-width="1"/>' +
        '<rect x="' + (x - r * .32).toFixed(1) + '" y="' + (y + len - 1).toFixed(1) + '" width="' + (r * .64).toFixed(1) + '" height="' + (r * .4).toFixed(1) + '" rx="1" fill="#d4af37"/>' +
        '<circle cx="' + x.toFixed(1) + '" cy="' + (y + len + r * .3 + r).toFixed(1) + '" r="' + r + '" fill="url(#' + id + 'b' + c + ')"/></g>';
    }
    for (i = 0; i < n; i++) {
      var x0 = seg * i;
      ball(x0 + seg / 2, 4 + dip, strLen, rBall);                       /* big one at the bottom of the swag */
      ball(x0 + seg * .22, 4 + dip * .62, strLen * .45, rBall * .62);   /* small ones on the sides */
      ball(x0 + seg * .78, 4 + dip * .62, strLen * .45, rBall * .62);
    }
    return out + '</svg>';
  }
  function garlands() {
    var bar = document.querySelector('#coverPage .cover-topbar');
    if (bar) {
      var g = document.getElementById('xmasTop');
      if (!g) { g = document.createElement('div'); g.id = 'xmasTop'; document.getElementById('coverPage').appendChild(g); }
      var cp = document.getElementById('coverPage').getBoundingClientRect(), br = bar.getBoundingClientRect();
      var W = Math.round(cp.width), small = W < 800;
      var evp = document.getElementById('evPanel');
      if (evp && !small) {                                     /* stop the top garland before the events panel */
        var er = evp.getBoundingClientRect();
        if (er.width && er.left > cp.width * .5) W = Math.round(er.left - cp.left - 24);
      }
      g.style.top = Math.round(br.bottom - cp.top - 6) + 'px';
      g.innerHTML = garlandSVG(W, small ? 60 : 90, small ? 150 : 240, small ? 14 : 22, small ? 7 : 10, small ? 14 : 22);
    }
    var ev = document.getElementById('evPanel');
    if (ev) {
      var e = document.getElementById('xmasEv');
      if (!e) { e = document.createElement('div'); e.id = 'xmasEv'; ev.appendChild(e); }
      var w = Math.round(ev.getBoundingClientRect().width);
      e.innerHTML = garlandSVG(w, 46, 68, 9, 5.5, 9);
    }
  }
  function startGarlands() {
    if (!document.getElementById('coverPage')) return;
    garlands();
    var tries = 0, iv = setInterval(function () {               /* the events panel is built by its own script */
      if (document.getElementById('evPanel') || ++tries > 40) { clearInterval(iv); garlands(); }
    }, 250);
    var rt; addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(garlands, 150); });
  }

  /* ---------- styles ---------- */
  var css = document.createElement('style');
  css.textContent =
    '.xmas-hat{position:absolute;left:-.2em;top:-.4em;width:.72em;height:.63em;transform:rotate(-24deg);transform-origin:50% 100%;pointer-events:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));animation:xmasHat 3.5s ease-in-out infinite;}' +
    '.xmas-hat svg{width:100%;height:100%;display:block}' +
    '@keyframes xmasHat{0%,100%{transform:rotate(-24deg)}50%{transform:rotate(-18deg)}}' +
    '#xmasSnow{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483000;transition:opacity 1.2s ease}' +
    '#xmasToggle{position:fixed;left:14px;bottom:14px;z-index:2147483001;width:34px;height:34px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(4,16,31,.65);color:#fff;font-size:17px;line-height:1;cursor:pointer;opacity:.55;transition:opacity .2s}' +
    '#xmasToggle:hover{opacity:1}' +
    '#xmasToggle.off{text-decoration:line-through;opacity:.35}' +
    '#xmasTop{position:absolute;left:0;right:0;z-index:2;pointer-events:none;filter:drop-shadow(0 3px 4px rgba(0,0,0,.45))}' +
    '#xmasTop svg,#xmasEv svg{display:block;overflow:visible}' +
    '#xmasEv{position:absolute;left:0;right:0;top:-33px;pointer-events:none;z-index:5;filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))}' +
    '.xmas-b{animation:xmasSwing 3s ease-in-out infinite}' +
    '@keyframes xmasSwing{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}' +
    '@media (prefers-reduced-motion: reduce){.xmas-hat,.xmas-b{animation:none}}';
  (document.head || document.documentElement).appendChild(css);

  /* ---------- snowfall ---------- */
  function snow() {
    if (reduce || store.get(KEY) === '1' || document.getElementById('xmasSnow')) return;
    var c = document.createElement('canvas'); c.id = 'xmasSnow';
    document.body.appendChild(c);
    var x = c.getContext('2d'), W, H, dpr = Math.min(window.devicePixelRatio || 1, 2);
    function size() { W = innerWidth; H = innerHeight; c.width = W * dpr; c.height = H * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0); }
    size(); addEventListener('resize', size);
    var flakes = [], t0 = performance.now(), stopAt = SNOW_SECONDS * 1000;
    function flake(top) {
      return { x: Math.random() * W, y: top ? -10 - Math.random() * H * .3 : Math.random() * -H,
               r: 1.2 + Math.random() * 2.8, vy: 0.6 + Math.random() * 1.4, vx: -0.3 + Math.random() * 0.6,
               ph: Math.random() * 6.28, a: 0.55 + Math.random() * 0.4 };
    }
    for (var i = 0; i < FLAKES; i++) flakes.push(flake(false));
    function frame(now) {
      var el = now - t0;
      x.clearRect(0, 0, W, H);
      var alive = 0;
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.ph += 0.02; f.y += f.vy; f.x += f.vx + Math.sin(f.ph) * 0.35;
        if (f.y > H + 10) { if (el < stopAt) flakes[i] = f = flake(true); else continue; }
        alive++;
        x.beginPath(); x.arc(f.x, f.y, f.r, 0, 6.283);
        x.fillStyle = 'rgba(255,255,255,' + f.a + ')'; x.fill();
      }
      if (el > stopAt + 1500) c.style.opacity = '0';
      if (alive && el < stopAt + 3000) requestAnimationFrame(frame);
      else c.remove();
    }
    requestAnimationFrame(frame);
  }

  /* ---------- on/off button ---------- */
  function toggle() {
    var b = document.createElement('button');
    b.id = 'xmasToggle'; b.type = 'button';
    b.textContent = '❄';
    function sync() {
      var off = store.get(KEY) === '1';
      b.classList.toggle('off', off);
      b.title = off ? 'Turn snow on' : 'Turn snow off';
      b.setAttribute('aria-label', b.title);
    }
    b.addEventListener('click', function () {
      var off = store.get(KEY) !== '1';
      store.set(KEY, off ? '1' : '0'); sync();
      var c = document.getElementById('xmasSnow');
      if (off && c) c.remove(); else if (!off) snow();
    });
    sync();
    document.body.appendChild(b);
  }

  function start() { addHat(); startGarlands(); toggle(); snow(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
