/* STAGING ONLY — this file must never be copied to the live orderbook repo.
   1) Keeps the test site's cart/login separate from the live site (same github.io origin)
      by prefixing every localStorage/sessionStorage key with "STG_".
   2) Shows a red TEST ENVIRONMENT bar on every page. */
(function () {
  // never send Google Analytics hits from the test site
  window['ga-disable-G-R5E515WN5S'] = true;
  window.gtag = function () {};
  // holiday decorations are off on the test site (open a page with ?xmas=1 to see them)
  window.XMAS_OFF = true;
  var P = 'STG_';
  var proto = Storage.prototype;
  var g = proto.getItem, s = proto.setItem, r = proto.removeItem;
  function k(x) { x = String(x); return x.indexOf(P) === 0 ? x : P + x; }
  proto.getItem = function (x) { return g.call(this, k(x)); };
  proto.setItem = function (x, v) { return s.call(this, k(x), v); };
  proto.removeItem = function (x) { return r.call(this, k(x)); };
  function bar() {
    if (document.getElementById('stg-bar')) return;
    var b = document.createElement('div');
    b.id = 'stg-bar';
    b.textContent = 'TEST ENVIRONMENT — not the live dealer portal · build 09.11-1535';
    b.setAttribute('style', 'position:fixed;left:50%;bottom:0;transform:translateX(-50%);z-index:2147483647;' +
      'background:#d00;color:#fff;font:700 12px/1 Arial,sans-serif;letter-spacing:.08em;' +
      'padding:6px 14px;border-radius:6px 6px 0 0;pointer-events:none;opacity:.92');
    if (window.innerWidth <= 768) { b.style.bottom = 'auto'; b.style.top = '0'; b.style.font = '700 9px/1 Arial,sans-serif'; b.style.padding = '3px 8px'; b.style.borderRadius = '0 0 5px 5px'; b.style.whiteSpace = 'nowrap'; b.style.opacity = '.85'; }
    document.body.appendChild(b);
  }
  if (document.body) bar(); else document.addEventListener('DOMContentLoaded', bar);
})();
