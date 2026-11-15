/* Caravan showcase: section orbit backgrounds (Nov 12, 2026). The hero's language (dashed contour ellipses, people as
   points, orange caravans travelling between them) carried quietly into every section below it.
   Each section gets one "orbit system": 2-3 tilted dashed rings that rotate very slowly, an orange traveller riding
   each ring, and a sparse layer of drifting dust. Focal points change per section (behind the demo card on question
   rows, centred on the card's outer edge and mirrored on flipped rows) so it never sits behind the copy.
   Performance: CSS transforms only, one composited layer per ring; a system animates only while its section is on
   screen (IntersectionObserver); no canvas, no per-frame JS. Reduced motion: drawn once, still. Decorative only
   (aria-hidden, pointer-events: none). Authored markup only. */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // x / y: focal point (% of the section), r: inner ring radius (px, scaled down on phones), n: rings, tilt: degrees
  var SYSTEMS = [
    { sel: '.journey', x: 88, y: 18, r: 150, n: 3, tilt: -14 },
    { sel: '.qs > .q:not(.q-flip)', x: 97, y: 50, r: 170, n: 3, tilt: -10 },
    { sel: '.qs > .q.q-flip', x: 3, y: 50, r: 170, n: 3, tilt: 12 },
    { sel: '.also', x: 6, y: 78, r: 130, n: 2, tilt: 8 },
    { sel: '.colours', x: 92, y: 30, r: 130, n: 2, tilt: -12 },
    { sel: '.safety', x: 10, y: 34, r: 140, n: 3, tilt: 10 },
    { sel: '.staff', x: 86, y: 72, r: 130, n: 2, tilt: -8 },
    { sel: '.involved', x: 74, y: 46, r: 170, n: 3, tilt: -12 },
    { sel: '.faq', x: 4, y: 14, r: 120, n: 2, tilt: 10 }];
  function rand(seed) { var x = Math.sin(seed) * 10000; return x - Math.floor(x); }
  function dust(seed, count, w, h) {   // one 2px element, its other particles drawn as box-shadows (a single composited layer)
    var out = [];
    for (var i = 0; i < count; i++) {
      var x = Math.round(rand(seed + i * 3.1) * 100), y = Math.round(rand(seed + i * 7.7) * 100), warm = rand(seed + i * 1.3) < 0.18;
      out.push(Math.round(x / 100 * w) + 'px ' + Math.round(y / 100 * h) + 'px 0 ' + (rand(seed + i) < 0.3 ? '0.5px ' : '0 ') + (warm ? 'rgba(249,115,22,.45)' : 'rgba(243,244,246,.22)'));
    }
    return out.join(',');
  }
  function build(sec, cfg, idx) {
    if (sec.querySelector(':scope > .orb-bg')) return;
    var bg = document.createElement('div'); bg.className = 'orb-bg'; bg.setAttribute('aria-hidden', 'true');
    var sys = document.createElement('div'); sys.className = 'orb-sys';
    sys.style.setProperty('--x', cfg.x + '%'); sys.style.setProperty('--y', cfg.y + '%'); sys.style.setProperty('--r', cfg.r + 'px'); sys.style.setProperty('--tilt', cfg.tilt + 'deg');
    var tiltEl = document.createElement('div'); tiltEl.className = 'orb-tilt';
    for (var k = 1; k <= cfg.n; k++) {
      var ring = document.createElement('div'); ring.className = 'orb-ring';
      ring.style.setProperty('--k', String(1 + (k - 1) * 0.62));
      ring.style.setProperty('--t', (70 + k * 38 + (idx % 3) * 9) + 's');   // outer rings turn slower
      ring.style.setProperty('--dir', (k + idx) % 2 ? 'normal' : 'reverse');
      ring.style.setProperty('--a0', Math.round(rand(idx * 11 + k) * 360) + 'deg');
      var dot = document.createElement('i'); dot.className = 'orb-dot' + (k === 1 ? ' lead' : '');
      ring.appendChild(dot);
      if (k === cfg.n) { var d2 = document.createElement('i'); d2.className = 'orb-dot far'; ring.appendChild(d2); }
      tiltEl.appendChild(ring);
    }
    var core = document.createElement('div'); core.className = 'orb-core';
    sys.appendChild(tiltEl); sys.appendChild(core); bg.appendChild(sys);
    var ds = document.createElement('div'); ds.className = 'orb-dust'; ds.style.boxShadow = dust(idx * 97 + 13, window.innerWidth < 640 ? 10 : 18, Math.max(320, sec.offsetWidth), Math.max(400, sec.offsetHeight));
    bg.appendChild(ds);
    sec.classList.add('orb-host'); sec.insertBefore(bg, sec.firstChild);
    return bg;
  }
  function boot() {
    var all = [], i = 0;
    SYSTEMS.forEach(function (cfg) { Array.prototype.forEach.call(document.querySelectorAll(cfg.sel), function (sec) { var b = build(sec, cfg, i++); if (b) all.push(b); }); });
    if (reduce) { all.forEach(function (b) { b.classList.add('orb-still'); }); return; }
    if (!('IntersectionObserver' in window)) { all.forEach(function (b) { b.classList.add('orb-on'); }); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { var b = e.target.firstChild; b._in = e.isIntersecting; b.classList.toggle('orb-on', b._in && !document.hidden); }); }, { rootMargin: '80px 0px' });
    all.forEach(function (b) { io.observe(b.parentNode); });
    document.addEventListener('visibilitychange', function () { all.forEach(function (b) { b.classList.toggle('orb-on', !!b._in && !document.hidden); }); });   // pause in a hidden tab, resume where on screen
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
