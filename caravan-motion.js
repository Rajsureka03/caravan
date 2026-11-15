/* Caravan micro-interactions (Nov 9, 2026). One layer over the existing screens; no feature file changes.
   1. Ask Caravan: the logo "thinks" while it searches (the arc draws itself, a ripple, a 5-bar wave), and each answer
      arrives in steps: the card's parts rise in one after another, then its pills (sources, follow-ups) pop in.
   2. Cards (Community students, Events): lift + soft light that follows the pointer; when a filter changes, cards glide
      to their new places and new ones fade in (FLIP); Save / "In my plans" springs, sparks and shows a small toast.
   3. Progress: checklist and readiness rings fill up when they appear; ticking a step draws a check with a few
      confetti pieces; milestones (each section, 25 / 50 / 75 / 100 %) get a bigger burst and a toast.
   Performance: only transform and opacity animate (compositor-only), with the Web Animations API; pointer moves are
   batched to one update per frame; elements created for effects are removed when they finish.
   Accessibility: prefers-reduced-motion turns off movement (no lift, glide, spring or confetti; toasts just appear);
   toasts are announced politely; nothing here takes focus or blocks input. */
(function () {
  'use strict';
  var RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var FINE = window.matchMedia ? matchMedia('(hover: hover) and (pointer: fine)') : { matches: false };
  function calm() { return RM.matches; }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (k === 'text') e.textContent = attrs[k]; else if (attrs[k] != null) e.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function anim(node, frames, opts) { try { return node.animate(frames, opts); } catch (e) { return null; } }
  var SPRING = 'cubic-bezier(.2,1.3,.4,1)', OUT = 'cubic-bezier(.2,.9,.3,1)';
  var COLORS = ['#F59E0B', '#34D399', '#C2410C', '#FBBF24', '#60A5FA', '#F472B6'];

  var CSS = '' +
    // 1. Ask Caravan thinking + answer entrance
    '.ask-load .cv-avatar{position:relative}' +
    '.ask-load .cv-avatar::after{content:none}' +
    '.ask-load .cv-avatar svg path{stroke-dasharray:1;animation:cvm-draw 1.6s ease-in-out infinite}' +
    '.ask-load .cv-avatar svg{animation:none}' +
    '@keyframes cvm-ripple{0%{transform:scale(.9);opacity:.9}100%{transform:scale(1.45);opacity:0}}' +
    '@keyframes cvm-draw{0%{stroke-dashoffset:1}50%{stroke-dashoffset:0}100%{stroke-dashoffset:-1}}' +
    '@keyframes cvm-breathe{50%{transform:scale(1.08)}}' +
    // a soft light band sweeps across the "searching" row (CSS only: the row belongs to the app's renderer)
    '.ask-load{position:relative;overflow:hidden;isolation:isolate}' +
    '.ask-load::after{content:none}' +
    '@keyframes cvm-sweep{to{transform:translateX(330%)}}' +
    // 2. cards: lift + pointer light (fine pointers only)
    // Nov 12, 2026 calm pass: cards no longer scale or follow the pointer with a light; hover is a border brighten (caravan-calm.css)
    '@media (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference){' +
      '.cvm-card{transition:box-shadow .15s ease-out}' +
    '}' +
    // toasts + effects layer
    '#cvm-toasts{position:fixed;left:50%;bottom:24px;z-index:2147481200;transform:translateX(-50%);display:flex;flex-direction:column-reverse;align-items:center;gap:8px;pointer-events:none}' +
    '.cvm-toast{display:inline-flex;align-items:center;gap:8px;padding:10px 16px;border-radius:999px;background:#111827;color:#F9FAFB;border:1px solid #374151;box-shadow:0 14px 34px -12px rgba(0,0,0,.6);font:600 14px/1.3 var(--fx-body,Figtree,system-ui,sans-serif);white-space:nowrap}' +
    '.cvm-toast .ic{display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:#047857;color:#fff;font-size:13px}.cvm-toast.off .ic{background:#374151}' +
    '.cvm-fx{position:fixed;left:0;top:0;z-index:2147481300;pointer-events:none}' +
    '.cvm-bit{position:fixed;width:7px;height:7px;border-radius:2px;pointer-events:none;z-index:2147481300}' +
    '.cvm-check{position:fixed;pointer-events:none;z-index:2147481300}.cvm-check path{stroke-dasharray:1;stroke-dashoffset:1}' +
    '@media (prefers-reduced-motion:reduce){.ask-load .cv-avatar::after,.ask-load .cv-avatar svg,.ask-load .cv-avatar svg path,.ask-load::after{animation:none!important}.ask-load::after{display:none}' +
      '.cvm-card,.cvm-card:hover{scale:none!important;translate:none!important}}';
  function css() { if (!document.getElementById('cvmo-css')) document.head.appendChild(el('style', { id: 'cvmo-css', text: CSS })); }

  // ---------- toast ----------
  function toast(text, off) {
    var host = document.getElementById('cvm-toasts');
    if (!host) { host = el('div', { id: 'cvm-toasts', 'data-nx-skip': '', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(host); }
    var t = el('div', { class: 'cvm-toast' + (off ? ' off' : '') }, [el('span', { class: 'ic', 'aria-hidden': 'true', text: off ? '–' : '✓' }), text]);
    host.appendChild(t);
    while (host.children.length > 3) host.removeChild(host.firstChild);
    if (!calm()) anim(t, [{ opacity: 0, transform: 'translateY(14px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: SPRING });
    setTimeout(function () {
      var a = calm() ? null : anim(t, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(8px)' }], { duration: 220, easing: 'ease-in', fill: 'forwards' });
      if (a) a.onfinish = function () { t.remove(); }; else t.remove();
    }, 2300);
  }

  // ---------- particles ----------
  function burst(x, y, n, spread, palette) {
    if (calm()) return;
    for (var i = 0; i < n; i++) {
      var b = el('span', { class: 'cvm-bit', 'data-nx-skip': '', 'aria-hidden': 'true' });
      b.style.left = (x - 3) + 'px'; b.style.top = (y - 3) + 'px'; b.style.background = (palette || COLORS)[i % (palette || COLORS).length];
      if (i % 3 === 0) b.style.borderRadius = '50%';
      document.body.appendChild(b);
      var ang = (Math.PI * 2 * i) / n + Math.random() * .5, dist = spread * (.55 + Math.random() * .6);
      var dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist - spread * .25, rot = (Math.random() * 540 - 270) | 0;
      var a = anim(b, [
        { transform: 'translate(0,0) scale(.6) rotate(0deg)', opacity: 1 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(1) rotate(' + rot / 2 + 'deg)', opacity: 1, offset: .55 },
        { transform: 'translate(' + dx * 1.1 + 'px,' + (dy + spread * .55) + 'px) scale(.8) rotate(' + rot + 'deg)', opacity: 0 }
      ], { duration: 700 + Math.random() * 350, easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'forwards' });
      (function (node, an) { if (an) an.onfinish = function () { node.remove(); }; else node.remove(); })(b, a);
    }
  }
  function drawCheck(x, y, size) {
    var s = size || 26, ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg'); svg.setAttribute('class', 'cvm-check'); svg.setAttribute('width', s); svg.setAttribute('height', s); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('data-nx-skip', '');
    svg.style.left = (x - s / 2) + 'px'; svg.style.top = (y - s / 2) + 'px';
    var p = document.createElementNS(ns, 'path'); p.setAttribute('d', 'M5 12.5l4.5 4.5L19 7.5'); p.setAttribute('pathLength', '1'); p.setAttribute('fill', 'none'); p.setAttribute('stroke', '#34D399'); p.setAttribute('stroke-width', '3.2'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(p); document.body.appendChild(svg);
    anim(p, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 380, easing: OUT, fill: 'forwards' });
    var a = anim(svg, [{ opacity: 1, transform: 'scale(1.6)' }, { opacity: 1, transform: 'scale(1.9)', offset: .6 }, { opacity: 0, transform: 'scale(2.1) translateY(-6px)' }], { duration: 900, easing: 'ease-out', fill: 'forwards' });
    if (a) a.onfinish = function () { svg.remove(); }; else setTimeout(function () { svg.remove(); }, 900);
  }

  // ---------- 1. Ask Caravan ----------
  var seenPills = {}, seenCards = {}, booted = false;
  function askScan() {
    var load = document.querySelector('.ask-load');
    if (load) {
      var path = load.querySelector('.cv-avatar svg path'); if (path && !path.getAttribute('pathLength')) path.setAttribute('pathLength', '1');
    }
    var turns = document.querySelectorAll('.ask-list > .ask-turn');
    [].forEach.call(turns, function (turn, ti) {
      var card = turn.querySelector('.ask-card'); if (!card) return;
      var key = ti + '|' + (turn.textContent || '').slice(0, 24);
      var fresh = !seenCards[key]; seenCards[key] = 1;
      if (fresh && booted && !calm()) {
        [].forEach.call(card.children, function (c, i) { anim(c, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: i * 80, easing: OUT, fill: 'backwards' }); });
      }
      // pills: sources, follow-up questions, links that look like chips
      var pills = [].filter.call(card.querySelectorAll('span,a,button'), function (n) { var r = n.style && n.style.borderRadius; return r && /999px/.test(r) && n.textContent.trim(); }).slice(0, 30);
      var j = 0;
      pills.forEach(function (n) {
        var pk = ti + '|' + n.textContent.trim().slice(0, 40);
        if (seenPills[pk]) return; seenPills[pk] = 1;
        if (!booted || calm()) return;
        anim(n, [{ opacity: 0, transform: 'scale(.85) translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 150, delay: Math.min(150, j++ * 18), easing: 'ease-out', fill: 'backwards' });
      });
    });
  }

  // ---------- 2. cards ----------
  var CARD_SEL = '.cv-ev article.card, .cv-ev article.feature, .cv-ev article.mini, main article';
  function cardScan() {
    [].forEach.call(document.querySelectorAll(CARD_SEL), function (c) {
      if (c.classList.contains('cvm-card') || c.closest('#cvc,#cvq-room,[role=dialog]')) return;
      var w = c.offsetWidth; if (!w || w > 900) return;
      c.classList.add('cvm-card');
      if (getComputedStyle(c).position === 'static') c.style.position = 'relative';
      if (w > 560) c.style.setProperty('--cvm-s', '1.008');   // wide cards barely scale (text stays crisp)
    });
  }
  var lightRaf = 0, lightEv = null;
  document.addEventListener('pointermove', function (e) {
    if (!FINE.matches) return; lightEv = e; if (lightRaf) return;
    lightRaf = requestAnimationFrame(function () {
      lightRaf = 0; var t = lightEv && lightEv.target, c = t && t.closest && t.closest('.cvm-card'); if (!c) return;
      var r = c.getBoundingClientRect(); c.style.setProperty('--mx', (lightEv.clientX - r.left) + 'px'); c.style.setProperty('--my', (lightEv.clientY - r.top) + 'px');
    });
  }, { passive: true });

  // FLIP: remember where cards were when a filter is used, then glide them to where they are after the re-render
  function cardKey(c, i) { var h = c.querySelector('h2,h3,h4,b,strong'); return (h ? h.textContent.trim().slice(0, 60) : '') || ('#' + i); }
  function snapshot() {
    var m = {}; [].forEach.call(document.querySelectorAll(CARD_SEL), function (c, i) { if (c.closest('#cvc,[role=dialog]')) return; var r = c.getBoundingClientRect(); if (r.width) m[cardKey(c, i)] = r; });
    return m;
  }
  var FILTER_SEL = 'main [role=group] button, main [role=tablist] button, .cv-ev .chips button, .cv-ev .seg button, main button.chip';
  function flip(before) {
    var n = 0, vh = innerHeight;
    [].forEach.call(document.querySelectorAll(CARD_SEL), function (c, i) {
      if (c.closest('#cvc,[role=dialog]')) return;
      var r = c.getBoundingClientRect(); if (!r.width || r.top > vh + 200 || r.bottom < -200) return;
      var was = before[cardKey(c, i)];
      if (was) {
        var dx = was.left - r.left, dy = was.top - r.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        if (Math.abs(dy) > vh * 1.2) dy = dy > 0 ? 80 : -80;
        anim(c, [{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.2,0,0,1)' });
      } else if (n < 24) {
        anim(c, [{ opacity: 0 }, { opacity: 1 }], { duration: 150, delay: Math.min(150, n++ * 15), easing: 'ease-out', fill: 'backwards' });
      }
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest(FILTER_SEL);
    if (!b || calm() || b.closest('#cvc,#cvq-room,[role=dialog],header')) return;
    var before = snapshot();
    requestAnimationFrame(function () { requestAnimationFrame(function () { flip(before); }); });
  }, true);

  // Save / plans: spring + sparks + toast (reads the new state after the app's own click handler)
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.cv-save, .cv-ev button.plan');
    if (!b) return;
    var r = b.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, plan = b.classList.contains('plan');
    var name = (function () { var c = b.closest('article'); var h = c && c.querySelector('h2,h3,h4,b,strong'); return h ? h.textContent.trim() : ''; })();
    setTimeout(function () {
      var now = document.elementFromPoint(cx, cy); now = now && now.closest && now.closest('.cv-save, button.plan') || b;
      var on = now.getAttribute('aria-pressed') === 'true';
      if (!calm()) {
        anim(now, [{ transform: 'scale(1)' }, { transform: on ? 'scale(1.12)' : 'scale(.94)', offset: .45 }, { transform: 'scale(1)' }], { duration: 200, easing: 'ease-out' });   // calm: one quick pulse, no sparks
      }
      if (plan) toast(on ? 'Added to your plans' + (name ? ': ' + name.slice(0, 40) : '') : 'Removed from your plans', !on);
      else toast(on ? 'Saved' + (name ? ' ' + name.split(' ')[0] : '') + ' to your list' : 'Removed from saved', !on);
    }, 30);
  });

  // ---------- 3. progress ----------
  var seenRings = typeof WeakSet === 'function' ? new WeakSet() : null;
  function ringScan() {
    if (!seenRings || calm()) return;
    [].forEach.call(document.querySelectorAll('.cvc-ring .arc, .rdy-arc'), function (arc) {
      if (seenRings.has(arc)) return; seenRings.add(arc);
      var full = parseFloat(arc.getAttribute('stroke-dasharray')) || (2 * Math.PI * parseFloat(arc.getAttribute('r') || 34));
      var to = getComputedStyle(arc).strokeDashoffset || arc.getAttribute('stroke-dashoffset');
      if (to == null || to === '') return;
      anim(arc, [{ strokeDashoffset: String(full) }, { strokeDashoffset: to }], { duration: 400, easing: 'cubic-bezier(.2,0,0,1)' });
    });
  }
  var lastPct = null, lastSections = null;
  function prog() { try { return window.CaravanChecklist && window.CaravanChecklist.progress ? window.CaravanChecklist.progress() : null; } catch (e) { return null; } }
  function sectionsDone() {   // names of fully ticked sections in the open checklist
    var out = {};
    [].forEach.call(document.querySelectorAll('#caravan-checklist-root ul'), function (ul) {
      var boxes = ul.querySelectorAll('input[type=checkbox]'); if (!boxes.length) return;
      if ([].every.call(boxes, function (b) { return b.checked; })) { var sec = ul.closest('details,section,li,div'); var h = sec && sec.querySelector('summary,h3,h4,b'); out[h ? h.textContent.trim().replace(/\s*\d+\s*\/\s*\d+.*$/, '') : 'Section'] = 1; }
    });
    return out;
  }
  document.addEventListener('change', function (e) {   // capture: the checklist re-renders on change
    var cb = e.target;
    if (!cb || cb.type !== 'checkbox' || !(cb.closest('#caravan-checklist-root') || cb.closest('.rdy, [class*=rdy]'))) return;
    var r = cb.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, on = cb.checked;
    if (on) drawCheck(x, y, 24);   // calm: confetti only for milestones below
    setTimeout(function () {
      var p = prog(), pct = p && p.total ? Math.floor(100 * p.done / p.total) : null;
      var secs = sectionsDone();
      if (on && lastSections) Object.keys(secs).forEach(function (k) { if (!lastSections[k]) { toast(k + ' complete'); var ring = document.querySelector('.cvc-ring'); var rr = ring && ring.getBoundingClientRect(); burst(rr ? rr.left + rr.width / 2 : x, rr ? rr.top + rr.height / 2 : y, 26, 90); } });
      lastSections = secs;
      if (on && pct != null && lastPct != null) {
        [25, 50, 75, 100].forEach(function (m) {
          if (lastPct < m && pct >= m) {
            toast(m === 100 ? 'Checklist complete. You’re ready!' : m === 50 ? 'Halfway there: ' + p.done + ' of ' + p.total : m + '% done: ' + p.done + ' of ' + p.total);
            var ring2 = document.querySelector('.cvc-ring') || document.querySelector('.cvk-btn'); var q = ring2 && ring2.getBoundingClientRect();
            burst(q ? q.left + q.width / 2 : innerWidth / 2, q ? q.top + q.height / 2 : innerHeight / 3, m === 100 ? 60 : 32, m === 100 ? 180 : 110);
          }
        });
      }
      if (pct != null) lastPct = pct;
    }, 60);
  }, true);

  // ---------- watch the page ----------
  var pend = false;
  function scan() { pend = false; askScan(); cardScan(); ringScan(); if (lastSections === null && document.querySelector('#caravan-checklist-root ul')) lastSections = sectionsDone(); if (lastPct === null) { var p = prog(); if (p && p.total) lastPct = Math.floor(100 * p.done / p.total); } }
  function boot() {
    css(); scan(); booted = true;
    new MutationObserver(function () { if (!pend) { pend = true; requestAnimationFrame(scan); } }).observe(document.body, { childList: true, subtree: true });
  }
  window.CaravanMotion = { toast: toast, burst: burst, check: drawCheck };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
