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
    '@media (prefers-reduced-motion: reduce){.xmas-hat{animation:none}}';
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

  function start() { addHat(); toggle(); snow(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
