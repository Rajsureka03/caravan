/* Caravan Amenities: the "Amenities ▾" menu in the top navigation (Deals, Subleases, Marketplace) and the
   sub-tab strip shown above those pages (#caravan-amenities-strip, data-tab = deals | sublease | market).
   Choosing an item dispatches the app's `caravan-go` event, which switches the home tab and the URL
   (/deals, /subleases, /marketplace). All text is set with textContent. */
(function () {
  'use strict';
  var ITEMS = [
    { tab: 'deals', icon: '🏷️', label: 'Deals', sub: 'Student discounts at restaurants near campus' },
    { tab: 'sublease', icon: '🏠', label: 'Subleases', sub: 'Rooms from verified students, each with a video tour' },
    { tab: 'market', icon: '🛍️', label: 'Marketplace', sub: 'Clothing, costumes, jewelry and textbooks from verified students' }];
  var S = { menu: null, btn: null, strip: null, host: null, tab: '' };
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  var CSS = '' +
    '.cva-menu{position:fixed;z-index:1000;min-width:290px;max-width:calc(100vw - 24px);background:#fff;border:1px solid #EDE4D6;border-radius:16px;box-shadow:0 12px 36px rgba(120,72,28,.16);padding:6px;font-family:Figtree,system-ui,sans-serif}' +
    '.cva-menu button{display:flex;gap:12px;align-items:flex-start;width:100%;text-align:left;border:0;background:none;padding:10px 12px;border-radius:12px;cursor:pointer;font:inherit;color:#1E293B}' +
    '.cva-menu button:hover,.cva-menu button:focus-visible{background:#FFF7ED;outline:none}.cva-menu button[aria-current="page"]{background:#FFEDD5}' +
    '.cva-menu .ic{font-size:20px;line-height:1.2}.cva-menu b{display:block;font-size:15px}.cva-menu span.s{display:block;font-size:13px;color:#57534E;line-height:1.35}' +
    '.cva-strip{display:flex;flex-wrap:wrap;gap:8px;padding:6px 16px 0;font-family:Figtree,system-ui,sans-serif}' +
    '.cva-strip button{min-height:40px;padding:0 16px;border-radius:999px;border:1px solid #E7DCCB;background:#fff;color:#44403C;font:inherit;font-size:14.5px;font-weight:600;cursor:pointer;display:inline-flex;gap:8px;align-items:center}' +
    '.cva-strip button[aria-current="page"]{background:#1E293B;border-color:#1E293B;color:#fff}' +
    '.cva-strip button:focus-visible{outline:3px solid #D97706;outline-offset:2px}';
  function css() { if (!document.getElementById('cva-css')) document.head.appendChild(el('style', { id: 'cva-css', text: CSS })); }
  function go(tab) { close(); window.dispatchEvent(new CustomEvent('caravan-go', { detail: tab })); }
  function visibleBtn() {
    var a = document.activeElement;
    if (a && a.getAttribute && a.getAttribute('data-nav') === 'amenities') return a;
    var all = document.querySelectorAll('button[data-nav="amenities"]');
    for (var i = 0; i < all.length; i++) if (all[i].offsetParent) return all[i];
    return all[0] || null;
  }
  function close(refocus) {
    if (!S.menu) return;
    S.menu.remove(); S.menu = null;
    document.removeEventListener('mousedown', outside, true); window.removeEventListener('resize', onMove); window.removeEventListener('scroll', onMove, true);
    if (S.btn) { S.btn.setAttribute('aria-expanded', 'false'); if (refocus) S.btn.focus(); }
  }
  function outside(e) { if (S.menu && !S.menu.contains(e.target) && !(S.btn && S.btn.contains(e.target))) close(); }
  function onMove() { close(); }
  function open() {
    css(); S.btn = visibleBtn();
    var cur = (document.getElementById('caravan-amenities-strip') || { getAttribute: function () { return ''; } }).getAttribute('data-tab') || '';
    var m = el('div', { class: 'cva-menu', role: 'menu', 'aria-label': 'Amenities' }, ITEMS.map(function (it) {
      return el('button', { type: 'button', role: 'menuitem', 'aria-current': cur === it.tab ? 'page' : null, onclick: function () { go(it.tab); } },
        [el('span', { class: 'ic', 'aria-hidden': 'true', text: it.icon }), el('span', null, [el('b', { text: it.label }), el('span', { class: 's', text: it.sub })])]);
    }));
    m.addEventListener('keydown', function (e) {
      var bs = [].slice.call(m.querySelectorAll('button')), i = bs.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); close(true); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
      else if (e.key === 'Tab') close();
    });
    document.body.appendChild(m); S.menu = m;
    var r = S.btn ? S.btn.getBoundingClientRect() : { left: 12, bottom: 60 };
    var left = Math.max(12, Math.min(r.left, window.innerWidth - m.offsetWidth - 12));
    m.style.left = left + 'px'; m.style.top = (r.bottom + 6) + 'px';
    if (S.btn) { S.btn.setAttribute('aria-haspopup', 'menu'); S.btn.setAttribute('aria-expanded', 'true'); }
    m.querySelector('button').focus();
    setTimeout(function () { document.addEventListener('mousedown', outside, true); window.addEventListener('resize', onMove); window.addEventListener('scroll', onMove, true); }, 0);
  }
  function toggle() { if (S.menu) close(true); else open(); }
  function renderStrip() {
    var root = document.getElementById('caravan-amenities-strip');
    if (!root) { S.strip = null; return; }
    var tab = root.getAttribute('data-tab') || '';
    if (root === S.strip && tab === S.tab && S.host && S.host.parentNode === root) return;
    css(); S.strip = root; S.tab = tab;
    if (!S.host) S.host = el('nav', { class: 'cva-strip', 'aria-label': 'Amenities' });
    S.host.textContent = '';
    ITEMS.forEach(function (it) {
      S.host.appendChild(el('button', { type: 'button', 'aria-current': tab === it.tab ? 'page' : null, onclick: function () { go(it.tab); } },
        [el('span', { 'aria-hidden': 'true', text: it.icon }), it.label]));
    });
    if (S.host.parentNode !== root) root.appendChild(S.host);
  }
  function boot() {
    renderStrip();
    new MutationObserver(function () {
      renderStrip();
      document.querySelectorAll('button[data-nav="amenities"]').forEach(function (b) { if (!b.hasAttribute('aria-haspopup')) { b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', S.menu ? 'true' : 'false'); } });
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-tab'] });
  }
  window.CaravanAmenities = { toggle: toggle, open: open, close: close };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
