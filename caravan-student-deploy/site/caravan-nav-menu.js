/* Caravan navigation menus (Phase 1, Nov 12, 2026). On desktop (wide screens with a mouse), hovering or focusing a
   top-level item (Discover, Explore, Opportunities, Marketplace, Academics) opens a small menu of its pages with a one-line
   description each. Data: window.CaravanNavGroups, published by index.html on every render (the same groups that feed the
   sub-nav strip). Keyboard: ArrowDown on an item opens its menu, arrows move, Enter opens a page, Escape closes.
   Phones and tablets don't use it: there the item opens the group's first page and the sub-nav strip lists the rest.
   Text is set with textContent; the root has data-nx-skip so the theme tagger leaves it alone. */
(function () {
  'use strict';
  var pop, btn = null, hideT = 0, reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var CSS = '' +
    '.cvm-pop{position:fixed;z-index:2147480500;min-width:280px;max-width:340px;padding:8px;border-radius:14px;background:var(--hc-card,#FFFFFF);border:1px solid var(--hc-hair-hi,#EDE4D6);box-shadow:0 18px 44px rgba(15,23,42,.18);' +
    'font-family:var(--fx-body,Figtree,system-ui,sans-serif);opacity:0;transform:translateY(-4px);transition:opacity 150ms cubic-bezier(.22,1,.36,1),transform 150ms cubic-bezier(.22,1,.36,1);pointer-events:none}' +
    '.cvm-pop.on{opacity:1;transform:none;pointer-events:auto}' +
    '.cvm-pop button{display:flex;gap:12px;align-items:flex-start;width:100%;padding:10px 12px;border:0;border-radius:10px;background:transparent;color:var(--hc-head,#1E293B);text-align:left;cursor:pointer;font:inherit}' +
    '.cvm-pop button:hover,.cvm-pop button:focus-visible{background:var(--hc-hover,#F4EEE4);outline:none}' +
    '.cvm-pop button[aria-current="page"] b{color:var(--accent,#C2410C)}' +
    '.cvm-pop .ic{flex:none;width:22px;font-size:16px;line-height:22px;text-align:center}' +
    '.cvm-pop b{display:block;font-size:14.5px;font-weight:600;line-height:1.3}.cvm-pop small{display:block;margin-top:2px;font-size:12.5px;line-height:1.35;color:var(--hc-muted,#57534E)}' +
    '@media (prefers-reduced-motion:reduce){.cvm-pop{transition:none;transform:none}}';
  function wide() { return window.matchMedia('(min-width: 1024px) and (hover: hover)').matches; }
  function group(b) { var k = b && b.getAttribute('data-nav'); return (window.CaravanNavGroups || []).filter(function (g) { return g.key === k; })[0]; }
  function build() {
    if (pop) return;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    pop = document.createElement('div'); pop.className = 'cvm-pop'; pop.setAttribute('role', 'menu'); pop.setAttribute('data-nx-skip', '');
    pop.addEventListener('mouseenter', function () { clearTimeout(hideT); });
    pop.addEventListener('mouseleave', soon);
    pop.addEventListener('keydown', function (e) {
      var items = Array.prototype.slice.call(pop.querySelectorAll('button')), i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      else if (e.key === 'Escape' || e.key === 'Tab') { var b = btn; hide(); if (e.key === 'Escape' && b) { e.preventDefault(); b.focus(); } }
    });
    document.body.appendChild(pop);
  }
  function show(b, focusFirst) {
    var g = group(b);
    if (!g || !g.subs || g.subs.length < 2) { hide(); return; }
    build(); clearTimeout(hideT);
    if (btn && btn !== b) btn.setAttribute('aria-expanded', 'false');
    btn = b; b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'true');
    pop.textContent = ''; pop.setAttribute('aria-label', g.label);
    g.subs.forEach(function (x) {
      var it = document.createElement('button'); it.type = 'button'; it.setAttribute('role', 'menuitem');
      if (x.on) it.setAttribute('aria-current', 'page');
      var ic = document.createElement('span'); ic.className = 'ic'; ic.setAttribute('aria-hidden', 'true'); ic.textContent = x.icon || '';
      var tx = document.createElement('span'), lb = document.createElement('b'), ds = document.createElement('small');
      lb.textContent = x.label + (x.key === 'oncampus' ? ' · Soon' : ''); ds.textContent = x.desc || '';
      tx.appendChild(lb); tx.appendChild(ds); it.appendChild(ic); it.appendChild(tx);
      it.addEventListener('click', function () { hide(); x.go(); });
      pop.appendChild(it);
    });
    var r = b.getBoundingClientRect(), w = Math.max(280, Math.min(340, pop.offsetWidth || 300));
    pop.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px';
    pop.style.top = (r.bottom + 8) + 'px';
    pop.classList.add('on');
    if (focusFirst) { var f = pop.querySelector('button'); if (f) f.focus(); }
  }
  function hide() { clearTimeout(hideT); if (pop) pop.classList.remove('on'); if (btn) btn.setAttribute('aria-expanded', 'false'); btn = null; }
  function soon() { clearTimeout(hideT); hideT = setTimeout(hide, reduce ? 0 : 160); }
  function navBtn(t) { return t && t.closest ? t.closest('header nav.cv-nav button.cv-nav-i') : null; }
  document.addEventListener('mouseover', function (e) { var b = navBtn(e.target); if (b && wide()) show(b); }, true);
  document.addEventListener('mouseout', function (e) { var b = navBtn(e.target); if (b && !(e.relatedTarget && (b.contains(e.relatedTarget) || (pop && pop.contains(e.relatedTarget))))) soon(); }, true);
  document.addEventListener('keydown', function (e) { var b = navBtn(e.target); if (b && e.key === 'ArrowDown' && wide()) { e.preventDefault(); show(b, true); } });
  document.addEventListener('click', function (e) { if (pop && !pop.contains(e.target)) hide(); }, true);
  window.addEventListener('scroll', function () { if (btn) hide(); }, { passive: true });
  window.addEventListener('resize', hide);
})();
