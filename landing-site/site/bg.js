/* Caravan hero background. Decorative only: lives in .hero-bg (pointer-events: none), never touches content layout.
   Idea: points are people scattered across a map; now and then a caravan travels an arc from one to another.
   - Cursor (fine pointers only): a soft eased light follows it; nearby people brighten and lean away a little.
   - Scroll: layers move at different speeds (contours slowest, people fastest) and the light fades as the hero leaves.
   - Pauses when the tab is hidden or the hero is off screen. Reduced motion: one still frame, no loop, no cursor light.
   Exposes window.CaravanHeroBg = { mount(section), destroy() } so the same module can sit on another page later. */
(function () {
  'use strict';

  function mount(section) {
    if (!section) return null;
    var canvas = section.querySelector('.hero-canvas'), contours = section.querySelector('.hero-contours'), glow = section.querySelector('.hero-glow');
    if (!canvas || !canvas.getContext) return null;
    var ctx = canvas.getContext('2d');
    var mq = function (q) { return window.matchMedia && window.matchMedia(q).matches; };
    var reduce = mq('(prefers-reduced-motion: reduce)');
    var finePointer = mq('(hover: hover) and (pointer: fine)');
    var rings = [];   // arrival ring-waves (Nov 12, 2026)
    var W = 0, H = 0, dpr = 1, people = [], arcs = [], raf = 0, visible = true, last = 0, nextArc = 0, alive = true;
    var mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999, on: false };
    var scrollP = 0;
    var CORAL = [249, 115, 22];
    var accent = function () { var v = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(); var m = /^#([0-9a-f]{6})$/i.exec(v); if (!m) return CORAL; return [0, 2, 4].map(function (i) { return parseInt(m[1].substr(i, 2), 16); }); };
    var col = CORAL;

    function count() { return W < 640 ? 16 : W < 1024 ? 26 : 44; }
    function seed() {
      people = [];
      var n = count();
      for (var i = 0; i < n; i++) {
        var z = 0.35 + Math.random() * 0.65;   // depth: farther points are smaller, dimmer and slower
        people.push({ x: Math.random() * W, y: Math.random() * H, z: z, vx: (Math.random() - .5) * 0.06 * z, vy: (Math.random() - .5) * 0.05 * z,
          r: 0.8 + z * 1.6, a: 0.18 + z * 0.4, ox: 0, oy: 0, glow: 0, warm: Math.random() < 0.18 });
      }
    }
    function size() {
      var r = section.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
      canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
    }
    function newArc(now) {
      if (people.length < 4) return;
      for (var tries = 0; tries < 12; tries++) {
        var a = people[(Math.random() * people.length) | 0], b = people[(Math.random() * people.length) | 0];
        var d = Math.hypot(a.x - b.x, a.y - b.y);
        if (a !== b && d > 160 && d < Math.min(560, W * 0.6)) { arcs.push({ a: a, b: b, t0: now, dur: 5200 + Math.random() * 1800, lift: 0.22 + Math.random() * 0.12 }); return; }
      }
    }
    function pt(p) { return { x: p.x + p.ox, y: p.y + p.oy }; }
    function draw(now, dt) {
      ctx.clearRect(0, 0, W, H);
      // ease the light toward the cursor
      if (mouse.on) { mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 0.006); mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 0.006); }
      // arcs: a curved route between two people, drawn on, a caravan dot travelling along it, then fading
      for (var i = arcs.length - 1; i >= 0; i--) {
        var A = arcs[i], k = (now - A.t0) / A.dur;
        if (k >= 1) { arcs.splice(i, 1); continue; }
        var p0 = pt(A.a), p2 = pt(A.b), mx = (p0.x + p2.x) / 2, my = (p0.y + p2.y) / 2, dist = Math.hypot(p2.x - p0.x, p2.y - p0.y);
        var cx = mx, cy = my - dist * A.lift;
        var draw01 = Math.min(1, k / 0.55), fade = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
        var steps = 36, upto = Math.max(1, Math.round(steps * draw01));
        ctx.beginPath();
        for (var s = 0; s <= upto; s++) { var t = s / steps, u = 1 - t; var x = u * u * p0.x + 2 * u * t * cx + t * t * p2.x, y = u * u * p0.y + 2 * u * t * cy + t * t * p2.y; if (s) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
        ctx.strokeStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + (0.28 * fade).toFixed(3) + ')';
        ctx.lineWidth = 1; ctx.setLineDash([2, 5]); ctx.lineDashOffset = -now * 0.012; ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;   // the route flows toward its destination
        var tt = draw01, uu = 1 - tt, hx = uu * uu * p0.x + 2 * uu * tt * cx + tt * tt * p2.x, hy = uu * uu * p0.y + 2 * uu * tt * cy + tt * tt * p2.y;
        ctx.beginPath(); ctx.arc(hx, hy, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + (0.85 * fade).toFixed(3) + ')'; ctx.fill();
        A.a.glow = Math.max(A.a.glow, 0.6 * fade); if (draw01 > 0.98) { A.b.glow = Math.max(A.b.glow, fade); if (!A.rang) { A.rang = true; rings.push({ p: A.b, t0: now }); } }
      }
      // ring-waves where a caravan arrives: two soft rings expand and fade
      for (var r = rings.length - 1; r >= 0; r--) {
        var R = rings[r], rk = (now - R.t0) / 1600; if (rk >= 1) { rings.splice(r, 1); continue; }
        var rp = pt(R.p);
        [0, 0.28].forEach(function (lag) { var e = rk - lag; if (e <= 0) return; var ease = 1 - Math.pow(1 - e, 3);
          ctx.beginPath(); ctx.arc(rp.x, rp.y, 4 + ease * 26, 0, Math.PI * 2); ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + (0.45 * (1 - e)).toFixed(3) + ')'; ctx.stroke(); });
      }
      // people
      for (var j = 0; j < people.length; j++) {
        var P = people[j];
        if (dt) {
          P.x += P.vx * dt * 0.06 * 16; P.y += P.vy * dt * 0.06 * 16;
          if (P.x < -20) P.x = W + 20; else if (P.x > W + 20) P.x = -20;
          if (P.y < -20) P.y = H + 20; else if (P.y > H + 20) P.y = -20;
          // lean away from a nearby cursor, then settle back
          var tx = 0, ty = 0, near = 0;
          if (mouse.on) { var dx = P.x - mouse.x, dy = P.y - mouse.y, dd = Math.hypot(dx, dy); if (dd < 150 && dd > 0.1) { near = 1 - dd / 150; tx = dx / dd * near * 14 * P.z; ty = dy / dd * near * 14 * P.z; } }
          P.ox += (tx - P.ox) * Math.min(1, dt * 0.004); P.oy += (ty - P.oy) * Math.min(1, dt * 0.004);
          P.glow = Math.max(near * 0.8, P.glow - dt * 0.0006);
        }
        var q = pt(P), a = Math.min(1, P.a + P.glow * 0.5);
        if (P.glow > 0.05) { ctx.beginPath(); ctx.arc(q.x, q.y, P.r + 5 * P.glow, 0, Math.PI * 2); ctx.fillStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + (0.12 * P.glow).toFixed(3) + ')'; ctx.fill(); }
        ctx.beginPath(); ctx.arc(q.x, q.y, P.r, 0, Math.PI * 2);
        ctx.fillStyle = P.warm || P.glow > 0.3 ? 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + a.toFixed(3) + ')' : 'rgba(243,244,246,' + (a * 0.75).toFixed(3) + ')';
        ctx.fill();
      }
    }
    function parallax() {
      var y = scrollP * H;
      canvas.style.transform = 'translate3d(0,' + (y * 0.28).toFixed(1) + 'px,0)';
      if (contours) contours.style.transform = 'translate3d(0,' + (y * 0.12).toFixed(1) + 'px,0) scale(' + (1 + scrollP * 0.04).toFixed(3) + ')';
      if (glow) glow.style.opacity = String(Math.max(0, 1 - scrollP * 1.1).toFixed(3));
      section.style.setProperty('--lx', mouse.x + 'px'); section.style.setProperty('--ly', mouse.y + 'px');
    }
    function frame(now) {
      raf = 0; if (!alive) return;
      var dt = last ? Math.min(50, now - last) : 16; last = now;
      if (now > nextArc && arcs.length < 3) { newArc(now); nextArc = now + 1800 + Math.random() * 1600; }
      draw(now, dt); parallax();
      if (visible && !document.hidden) raf = requestAnimationFrame(frame);
    }
    function start() { if (!raf && alive && !reduce && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

    // ---- listeners (all passive; removed in destroy) ----
    var onScroll = function () { var r = section.getBoundingClientRect(); scrollP = Math.max(0, Math.min(1, -r.top / Math.max(1, r.height))); if (reduce) parallax(); };
    var onMove = function (e) { var r = section.getBoundingClientRect(); mouse.tx = e.clientX - r.left; mouse.ty = e.clientY - r.top; if (!mouse.on) { mouse.x = mouse.tx; mouse.y = mouse.ty; mouse.on = true; section.classList.add('lit'); } };
    var onLeave = function () { mouse.on = false; section.classList.remove('lit'); };
    var onVis = function () { if (document.hidden) stop(); else start(); };
    var rT = 0, onResize = function () { clearTimeout(rT); rT = setTimeout(function () { var w = W; size(); if (reduce) still(); else if (w !== W) arcs = []; }, 150); };
    var onAccent = function () { col = accent(); };

    function still() { col = accent(); var now = performance.now(); arcs = []; rings = []; newArc(now - 2600); draw(now, 0); parallax(); }

    size(); col = accent();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVis);
    document.addEventListener('caravan-accent', onAccent);
    if (finePointer && !reduce) { section.addEventListener('pointermove', onMove, { passive: true }); section.addEventListener('pointerleave', onLeave, { passive: true }); }
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) start(); else stop(); }) : null;
    if (io) io.observe(section);
    onScroll();
    if (reduce) still(); else start();

    return {
      destroy: function () {
        alive = false; stop(); if (io) io.disconnect();
        window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onResize);
        document.removeEventListener('visibilitychange', onVis); document.removeEventListener('caravan-accent', onAccent);
        section.removeEventListener('pointermove', onMove); section.removeEventListener('pointerleave', onLeave);
      }
    };
  }

  var inst = null;
  window.CaravanHeroBg = { mount: function (el) { if (inst) inst.destroy(); inst = mount(el); return inst; }, destroy: function () { if (inst) inst.destroy(); inst = null; } };
  var go = function () { window.CaravanHeroBg.mount(document.getElementById('hero')); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
