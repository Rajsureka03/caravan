/* Caravan showcase motion (Nov 12, 2026). Dependency-free; animates transform, opacity and SVG strokes only.
   1. Section previews (q1 trip + checklist, q2 cohort, q3 chat, q4 F-1 rules, q5 housing, q6 events): each plays once
      when ~35% of it is in view (400-600ms steps, cubic-bezier(.22,1,.36,1)), then rests in its finished state.
   2. School ticker: the schools Caravan has guides for, as a slow seamless marquee (pauses on hover).
   3. Scroll reveals: sections and cards fade up once, with a small capped stagger.
   4. Journey: the year's track draws in and its stops appear in turn the first time it's seen.
   prefers-reduced-motion: every preview shows its finished state, the ticker becomes a wrapped list, reveals are instant. */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var IO = 'IntersectionObserver' in window;
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  var ICON = {   // authored line icons, one stroke weight
    meet: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
    home: '<path d="M4 11 12 4l8 7M6 10v10h12V10"/><path d="M10 20v-5h4v5"/>',
    ask: '<path d="M4 5h16v11H9l-5 4z"/><path d="M9.5 9.2a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.7-.9 1.3M12 14.6h.01"/>',
    check: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.4 2.4 4.6-4.8"/>',
    people: '<path d="M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M22 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8"/>',
    job: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/>',
    event: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M8 3v4M16 3v4M3.5 10h17"/>' };
  function icon(k) { var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICON[k]; return s; }   // authored markup only

  // ---------- 1. Section previews: each plays once when ~35% of it is in view ----------
  // CSS holds the finished state; when motion is allowed, .pre sets the starting state and .play runs the sequence.
  function once(node, fn) {
    if (!node) return;
    if (reduce || !IO) { fn(true); return; }
    node.classList.add('pre');
    new IntersectionObserver(function (es, ob) {
      if (!es[0].isIntersecting) return; ob.disconnect();
      requestAnimationFrame(function () { node.classList.add('play'); fn(false); });
    }, { threshold: 0.35 }).observe(node);
  }
  function later(ms, fn) { return setTimeout(fn, ms); }
  // q1, beat 1: the trip line draws, documents reveal 120ms apart, the mascot rides to "Ready to fly"
  function trip() {
    var t = $('#trip'); if (!t) return;
    var place = function () { var rail = $('.trip-rail', t), m = $('.m-trip', t); if (rail && m) t.style.setProperty('--trip-x', Math.max(0, rail.clientWidth - m.offsetWidth - 36) + 'px'); };
    place(); window.addEventListener('resize', place, { passive: true });
    once(t, function (still) { if (!still) later(1300, function () { t.classList.add('ready'); }); else t.classList.add('ready'); });
  }
  // q1, beat 2: the remaining checklist rows tick themselves (the box fills, the check draws) and the meter fills up
  function checklist() {
    var d = $('#check-demo'); if (!d) return;
    $$('.box', d).forEach(function (b) { if (!b.firstChild) b.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.6 8.4l2.9 2.9 5.9-6" pathLength="1"/></svg>'; });   // authored markup
    var rows = $$('.checks input', d).filter(function (c) { return !c.checked; });
    var tick = function (c) { c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); };
    var user = false; d.addEventListener('click', function (e) { if (e.isTrusted) user = true; }, true);   // a student's own click ends the auto-play
    once(d, function (still) {
      if (still) { rows.forEach(tick); return; }
      rows.forEach(function (c, k) { later(1500 + k * 520, function () { if (!user) tick(c); }); });
    });
  }
  // q2: students from around the world drift in around the university, with one slow ripple
  function cohort() { once($('#cohort'), function () {}); }
  // q3: message, a 600ms typing indicator, then the reply
  function chat() { var c = $('#chat'); once(c, function (still) { if (still) return; later(450, function () { c.classList.add('ty'); }); later(1050, function () { c.classList.remove('ty'); }); }); }
  // q4: rule badges reveal in turn, then a soft highlight glides across the summary
  function policy() { once($('#policy'), function () {}); }
  // q5: comparison cards stack up, then "Best match" slides onto the top card
  function stack() { once($('#stack'), function () {}); }
  // q6: the mixer card fades up, the avatars make room, a new one pops in and the count ticks 24 -> 25
  function events() {
    var e = $('#event-demo'), n = $('#ev-n'); if (!e || !n) return;
    once(e, function (still) { if (still) { n.textContent = '25'; return; } n.textContent = '24'; later(900, function () { n.textContent = '25'; n.classList.add('tick'); }); });
  }

  // ---------- 2. School ticker ----------
  var SCHOOLS = ['UC Berkeley', 'Duke', 'Georgia Tech', 'Penn State', 'Stanford', 'Virginia Tech', 'NYU', 'Arizona State', 'UIUC', 'Purdue', 'UC Davis', 'UC San Diego',
    'Boston University', 'UW–Madison', 'University of Washington', 'UC Irvine', 'Ohio State', 'USF', 'Rutgers', 'USC', 'FIU', 'Michigan', 'UCLA', 'Berklee', 'Northeastern',
    'University at Buffalo', 'The New School', 'SCAD', 'University of Houston', 'Michigan State', 'UC Santa Barbara', 'Minnesota', 'UT Austin', 'UMass Amherst', 'Columbia',
    'BYU–Hawaii', 'Stony Brook', 'UCF', 'Indiana University', 'UIC', 'University of Arizona', 'SVA', 'Cincinnati', 'Cornell', 'UT Arlington', 'University of Utah',
    'George Mason', 'Rochester', 'Syracuse'];
  function ticker() {
    var t = $('#ticker'); if (!t) return;
    var track = el('div', 'tk-track');
    var group = function (hidden) { var u = el('ul', 'tk-group'); if (hidden) u.setAttribute('aria-hidden', 'true'); SCHOOLS.forEach(function (s) { u.appendChild(el('li', null, s)); }); return u; };
    track.appendChild(group(false));
    if (!reduce) track.appendChild(group(true));   // the copy makes the loop seamless; screen readers hear the list once
    t.appendChild(track);
    if (reduce) t.classList.add('still');
    else if (IO) new IntersectionObserver(function (es) { t.classList.toggle('run', es[0].isIntersecting); }).observe(t);
    else t.classList.add('run');
  }

  // ---------- 3. Scroll reveals ----------
  var REVEAL = ['.jr-head', '.jr', '.q-copy', '.q .demo', '.also .wrap > *', '.col-in > *', '.safety-in > *', '.rules > li', '.staff-in > *', '.staff-cols > *', '.inv-copy', '.inv-box', '.faq-in > *', '.faq-list > *'];
  function reveals() {
    if (reduce || !IO) return;
    var seen = [];
    REVEAL.forEach(function (sel) { $$(sel).forEach(function (n) { if (seen.indexOf(n) < 0 && !n.closest('.hero')) seen.push(n); }); });
    seen = seen.filter(function (n) { return !seen.some(function (o) { return o !== n && n.contains(o); }); });   // innermost targets only: no reveal inside a reveal
    document.documentElement.classList.add('rv-on');
    var io = new IntersectionObserver(function (es) {
      var batch = es.filter(function (e) { return e.isIntersecting; }).map(function (e) { return e.target; });
      batch.forEach(function (n, k) { n.style.setProperty('--rv-d', Math.min(k * 80, 320) + 'ms'); n.classList.add('rv-in'); io.unobserve(n); });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    seen.forEach(function (n) { n.classList.add('rv'); io.observe(n); });
  }

  // ---------- 4. Journey: draw the track once ----------
  function journey() {
    var jr = $('.jr'); if (!jr || reduce || !IO) return;
    jr.classList.add('jr-pre');
    new IntersectionObserver(function (es, ob) { if (!es[0].isIntersecting) return; ob.disconnect(); requestAnimationFrame(function () { jr.classList.add('jr-drawn'); }); }, { threshold: 0.35 }).observe(jr);
  }

  function boot() { trip(); checklist(); cohort(); chat(); policy(); stack(); events(); ticker(); reveals(); journey(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
