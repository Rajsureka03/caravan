/* Caravan Studio launcher (Nov 21, 2026). Added to the v2 app's page by build.sh; the app's own code is untouched.
 * - Computers: a "Create" button in the top bar, before the Ask pill.
 * - Phones: "Create a post or story" at the top of the + sheet ("Make something").
 * Both open /studio/. */
(function () {
  if (window.__caravanStudio) return; window.__caravanStudio = true;
  var css = document.createElement('style');
  css.textContent = '.app-head .studio-go{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 14px;border-radius:999px;border:1.5px solid rgba(255,255,255,.55);color:#fff;text-decoration:none;font-weight:700;font-size:14px;white-space:nowrap;margin-left:auto;margin-right:8px}'
    + '.app-head .studio-go:hover{background:rgba(255,255,255,.12);border-color:#fff}'
    + '.app-head .studio-go:focus-visible{outline:3px solid #F6C342;outline-offset:3px}'
    + '@media (max-width:760px){.app-head .studio-go{display:none}}';
  document.head.appendChild(css);

  function addTop() {
    var bar = document.querySelector('.app-head .bar');
    if (!bar || bar.querySelector('.studio-go')) return;
    var a = document.createElement('a');
    a.className = 'studio-go'; a.href = '/studio/';
    a.setAttribute('aria-label', 'Create a post or story in Caravan Studio');
    a.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Create';
    var pill = bar.querySelector('.cbpill');
    bar.insertBefore(a, pill || null);
  }
  function addSheet() {
    var sheet = document.querySelector('#msheet .msheet');
    if (!sheet || sheet.querySelector('[data-mc-studio]')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.setAttribute('data-mc-studio', '');
    b.innerHTML = '<span class="mc-ic t-blue" aria-hidden="true">✦</span><span><b>Create a post or story</b><small>Animated, made with the Studio assistant</small></span>';
    b.addEventListener('click', function (e) { e.stopPropagation(); location.href = '/studio/'; });
    var h = sheet.querySelector('h2');
    sheet.insertBefore(b, h ? h.nextSibling : sheet.firstChild);
  }
  function check() { addTop(); addSheet(); }
  new MutationObserver(check).observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check); else check();
})();
