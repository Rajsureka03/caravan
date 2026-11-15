/* Caravan mascot (Nov 12, 2026): a small traveller whose head carries the Caravan arch, with a scarf and a backpack.
   Original, brand-only character (not a school mascot). Drawn inline into every [data-mascot] placeholder:
   - hero: floats 3px on a slow 3s loop beside "Ask Caravan" and nods once on load;
   - trip: rides the q1 timeline (motion.js moves it);
   - cta: peeks up over the "Help Caravan reach more students" card and waves once when you reach the bottom.
   Reduced motion: it simply stands there. Authored markup only; nothing from data is interpolated. */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SVG = '<svg class="m-svg" viewBox="0 0 48 56" aria-hidden="true" focusable="false">' +
    '<ellipse class="m-shadow" cx="24" cy="53" rx="11" ry="2.2"/>' +
    '<rect class="m-pack" x="8.5" y="27" width="9" height="15" rx="3.5"/>' +
    '<g class="m-body-g"><rect class="m-body" x="13" y="26" width="22" height="22" rx="10"/>' +
    '<path class="m-strap" d="M17 28.5c1.5 6 1.5 11 0 16"/></g>' +
    '<g class="m-arm"><path class="m-limb" d="M34 33.5c3.5-1.2 6-3.6 7-7"/><circle class="m-hand" cx="41.3" cy="25.8" r="2.4"/></g>' +
    '<path class="m-scarf" d="M14.5 26.5c6 2.6 13 2.6 19 0l-.6 4c-6 2.2-11.8 2.2-17.8 0z"/>' +
    '<path class="m-scarf" d="M28.5 29.5l2.2 7.5 3.4-1-1.2-7.2z"/>' +
    '<circle class="m-head" cx="24" cy="16" r="11.5"/>' +
    '<path class="m-arch" d="M13.8 15.2c3.4-5 6.7-7.6 10.2-7.6s6.8 2.6 10.2 7.6"/>' +
    '<circle class="m-eye" cx="20.2" cy="18" r="1.55"/><circle class="m-eye" cx="27.8" cy="18" r="1.55"/>' +
    '<path class="m-smile" d="M21.6 21.6c1.5 1.3 3.3 1.3 4.8 0"/>' +
    '<ellipse class="m-foot" cx="19" cy="49.5" rx="3.6" ry="2"/><ellipse class="m-foot" cx="29" cy="49.5" rx="3.6" ry="2"/>' +
    '</svg>';
  function draw() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-mascot]'), function (m) { if (!m.firstChild) m.innerHTML = SVG; });
    var hero = document.querySelector('.m-hero');
    if (hero && !reduce) { hero.classList.add('nod'); setTimeout(function () { hero.classList.remove('nod'); hero.classList.add('float'); }, 900); }
    var cta = document.querySelector('.m-cta');
    if (!cta) return;
    if (reduce || !('IntersectionObserver' in window)) { cta.classList.add('up'); return; }
    new IntersectionObserver(function (es, ob) {
      if (!es[0].isIntersecting) return; ob.disconnect();
      cta.classList.add('up'); setTimeout(function () { cta.classList.add('wave'); }, 520);
    }, { threshold: 0.6 }).observe(cta.parentNode);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', draw); else draw();
})();
