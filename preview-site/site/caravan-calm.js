/* Caravan calm layer: the gliding active indicator (Nov 12, 2026). Pairs with caravan-calm.css.
   When the active tab changes, one indicator glides from the old tab to the new one (180ms ease-out, transform only),
   so the state change is easy to follow. It never moves on its own: only when the active tab actually changes.
   - Header nav: a 2px accent bar under the active item (both looks).
   - Sub-tab pills (Community / Marketplace), Academics tabs, the Map's For You toggle: the active pill's wash and
     edge are drawn by the indicator (dark look only; the light look keeps its solid active pill).
   The app re-renders these bars on every click, so the last position is remembered per bar and the glide starts
   from there (FLIP). prefers-reduced-motion: the indicator jumps. */
(function () {
  'use strict';
  var RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var BARS = [
    { key: 'top', sel: 'header.cv-top nav.cv-nav', kind: 'bar', items: 'button.cv-nav-i', cur: '[aria-current="page"]' },
    { key: 'sub', sel: 'nav.cv-subnav', kind: 'pill', items: 'button', cur: '[aria-current="page"],[aria-current="true"]', dark: true },
    { key: 'acad', sel: '.cva nav.tabs', kind: 'pill', items: 'button', cur: '[aria-current="page"]', dark: true },
    { key: 'scope', sel: '.cv-map .cvm-scope', kind: 'pill', items: 'button', cur: '[aria-pressed="true"]', dark: true }];
  var last = {};   // key -> { label, x, y, w, h }
  function dark() { return document.documentElement.getAttribute('data-tone') === 'dusk' && document.documentElement.getAttribute('data-theme') === 'forest'; }
  function place(n, b) {
    var cur = n.querySelector(':scope > ' + b.items.split(',').map(function (s) { return s.trim() + ':is(' + b.cur + ')'; }).join(', :scope > '));
    var ind = n.querySelector(':scope > .calm-ind');
    if (b.dark && !dark()) { if (ind) ind.remove(); n.removeAttribute('data-calm'); return; }
    if (!cur || !cur.offsetParent) { if (ind) ind.style.opacity = '0'; return; }
    if (!ind) { ind = document.createElement('span'); ind.className = 'calm-ind'; ind.setAttribute('aria-hidden', 'true'); ind.setAttribute('data-nx-skip', '');   /* the theme tagger must not repaint it */ n.insertBefore(ind, n.firstChild); }
    n.setAttribute('data-calm', b.kind);
    var nr = n.getBoundingClientRect(), cr = cur.getBoundingClientRect();
    var r = { x: cr.left - nr.left + n.scrollLeft, y: cr.top - nr.top + n.scrollTop, w: cr.width, h: cr.height, label: (cur.textContent || '').trim() };
    if (b.kind === 'bar') { r.x += r.w * 0.22; r.w *= 0.56; r.y = nr.height - 2; r.h = 2; }
    ind.style.width = r.w + 'px'; ind.style.height = r.h + 'px'; ind.style.opacity = '1';
    var to = 'translate(' + r.x + 'px,' + r.y + 'px)', prev = last[b.key];
    var moved = prev && prev.label !== r.label && (Math.abs(prev.x - r.x) > 1 || Math.abs(prev.w - r.w) > 1);
    if (ind._a) { try { ind._a.cancel(); } catch (e) {} ind._a = null; }
    ind.style.transform = to;
    if (moved && !RM.matches && ind.animate) {
      ind._a = ind.animate([{ transform: 'translate(' + prev.x + 'px,' + prev.y + 'px) scale(' + (prev.w / r.w) + ',' + (prev.h / r.h) + ')' }, { transform: to }], { duration: 180, easing: 'cubic-bezier(.2,0,0,1)' });
    }
    last[b.key] = r;
  }
  var pend = false;
  function scan() {
    pend = false;
    BARS.forEach(function (b) { [].forEach.call(document.querySelectorAll(b.sel), function (n) { place(n, b); }); });
  }
  function soon() { if (!pend) { pend = true; requestAnimationFrame(scan); } }
  function boot() {
    scan();
    new MutationObserver(soon).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-current', 'aria-pressed'] });
    new MutationObserver(soon).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tone', 'data-theme'] });
    window.addEventListener('resize', soon);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(soon);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
