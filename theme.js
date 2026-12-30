/* ============================================================
   THEME: the site always opens dark.
   - A dealer can switch to light with the button in the header;
     that choice lasts for the current visit (this browser tab)
     and follows him from page to page.
   - A new visit starts dark again: nothing is remembered.
   Load in <head>, before the page's own scripts.
   ============================================================ */
(function () {
  var KEY = 'themeThisVisit', root = document.documentElement;
  /* choices saved by earlier versions of the pages would open the site light */
  try { ['shimano-theme', 'pro_theme'].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}

  var light = false;
  try { light = sessionStorage.getItem(KEY) === 'light'; } catch (e) {}

  function sync() {
    var on = root.classList.contains('light');
    var icon = document.getElementById('themeIcon'), label = document.getElementById('themeLabel');
    if (icon) icon.textContent = on ? '\u2600\uFE0F' : '\uD83C\uDF19';
    if (label) label.textContent = on ? 'Light' : 'Dark';
  }
  function start() {
    /* only pages with a theme button have a light version */
    if (!document.getElementById('themeToggle')) { root.classList.remove('light'); return; }
    sync();
    new MutationObserver(function () {
      var on = root.classList.contains('light');
      try { sessionStorage.setItem(KEY, on ? 'light' : 'dark'); localStorage.removeItem('shimano-theme'); localStorage.removeItem('pro_theme'); } catch (e) {}
      sync();
    }).observe(root, { attributes: true, attributeFilter: ['class'] });
  }
  if (light) root.classList.add('light');
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
