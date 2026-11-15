/* Caravan showcase: small, dependency-free interactions. Nothing here talks to a server. */
(function () {
  'use strict';

  // ---- configuration ----
  // PLACEHOLDER contact address (Nov 11, 2026): replace with the real inbox before sharing the link widely.
  var CONTACT_EMAIL = 'hello@caravan-placeholder.example';
  window.CaravanContact = CONTACT_EMAIL;   // staff.js uses the same address
  var APP_URL = 'https://caravan-preview.rajsureka03.workers.dev/';

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function press(group, btn) { $$('button', group).forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); }); }

  $$('[data-app]').forEach(function (a) { a.href = APP_URL; });

  // ---- mobile menu ----
  var menu = $('.menu-btn'), nav = $('#nav');
  if (menu && nav) {
    var setMenu = function (open) { nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', String(open)); menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); };
    menu.addEventListener('click', function () { setMenu(!nav.classList.contains('open')); });
    $$('a', nav).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menu.focus(); } });
  }

  // ---- hero: Ask Caravan. Facts from each school's official page (collected Oct 2026). Type your own question or pick one. ----
  var SH = window.CaravanShowcase, SCHOOLS = SH.SCHOOLS;
  var ask = $('#ask');
  if (ask) {
    var qEl = $('#ask-q'), aBox = $('#ask-a'), aEl = $('#ask-a-text'), src = $('#ask-src'), srcT = $('#ask-src-t'), qWrap = $('.ask-q', ask);
    var form = $('#ask-form'), input = $('#ask-in'), sugg = $('#ask-sugg');
    var school = 'pomona', idx = 0, timers = [], auto = !reduce, paused = false;
    var clear = function () { timers.forEach(clearTimeout); timers = []; };
    var answer = function (d, typed, animate) {
      clear();
      var q = typed || d.q;
      var put = function () {
        qWrap.classList.remove('typing');
        if (d) { aEl.textContent = d.a; aEl.className = ''; src.hidden = false; src.href = d.src; srcT.textContent = d.label; }
        else { aEl.textContent = 'This page only knows a few ' + SCHOOLS[school].name + ' answers. Try one below, or ask in the app, which covers much more of each school’s official pages.'; aEl.className = 'ask-miss'; src.hidden = true; }
        aBox.classList.remove('pending');
      };
      if (!animate) { qEl.textContent = q; put(); return; }
      aBox.classList.add('pending');
      if (typed) { qEl.textContent = q; timers.push(setTimeout(put, 420)); return; }
      qWrap.classList.add('typing'); qEl.textContent = '';
      var n = 0;
      (function type() { n++; qEl.textContent = q.slice(0, n); if (n < q.length) timers.push(setTimeout(type, 26 + Math.random() * 28)); else timers.push(setTimeout(put, 420)); })();
    };
    var paintSugg = function (skip) {
      sugg.textContent = '';
      SCHOOLS[school].qa.forEach(function (d, i) { if (i === skip) return; var b = document.createElement('button'); b.type = 'button'; b.className = 'sugg'; b.textContent = d.q;
        b.addEventListener('click', function () { auto = false; idx = i; answer(d, null, !reduce); paintSugg(i); }); sugg.appendChild(b); });
    };
    var setSchool = function (k, animate) {
      school = k; idx = 0;
      press($('.ask-schools', ask), $('.chip[data-school="' + k + '"]', ask));
      input.placeholder = 'Ask about ' + SCHOOLS[k].name + '…'; $$('.ask-school-name', ask).forEach(function (e) { e.textContent = SCHOOLS[k].name; });
      answer(SCHOOLS[k].qa[0], null, animate); paintSugg(0);
    };
    var match = function (text) {
      var words = text.toLowerCase().replace(/[^a-z0-9\- ]/g, ' ').split(/\s+/).filter(function (w) { return w.length > 2; });
      var best = null, score = 0;
      SCHOOLS[school].qa.forEach(function (d) { var keys = (d.k + ' ' + d.q.toLowerCase()).split(/\s+/); var sc = words.filter(function (w) { return keys.some(function (k) { return k.indexOf(w) === 0 || w.indexOf(k) === 0 && k.length > 3; }); }).length; if (sc > score) { score = sc; best = d; } });
      return best;
    };
    form.addEventListener('submit', function (e) { e.preventDefault(); var t = input.value.trim(); if (!t) { input.focus(); return; } auto = false; answer(match(t), t, !reduce); input.value = ''; });
    $$('.chip', ask).forEach(function (b) { b.addEventListener('click', function () { auto = false; setSchool(b.getAttribute('data-school'), !reduce); }); });
    ['mouseenter', 'focusin'].forEach(function (ev) { ask.addEventListener(ev, function () { paused = true; }); });
    ['mouseleave', 'focusout'].forEach(function (ev) { ask.addEventListener(ev, function () { paused = false; }); });
    paintSugg(0);
    // gentle autoplay through one question per school until the visitor takes over
    var order = ['pomona', 'cmc', 'tufts', 'uw'], step = 0;
    var cycle = function () { if (!auto) return; if (paused) { timers.push(setTimeout(cycle, 900)); return; } step = (step + 1) % order.length; setSchool(order[step], true); timers.push(setTimeout(cycle, 7600)); };
    if (auto && 'IntersectionObserver' in window) {
      var started = false;
      new IntersectionObserver(function (es, ob) { if (!started && es[0].isIntersecting) { started = true; ob.disconnect(); setSchool('pomona', true); timers.push(setTimeout(cycle, 7600)); } }, { threshold: .4 }).observe(ask);
    }
  }

  // ---- arrival checklist ----
  var check = $('#check-demo');
  if (check) {
    var boxes = $$('input[type=checkbox]', check), count = $('#check-count'), meter = $('#check-meter');
    var upd = function () { var d = boxes.filter(function (b) { return b.checked; }).length; count.textContent = d + ' of ' + boxes.length + ' done'; meter.style.transform = 'scaleX(' + (d / boxes.length).toFixed(4) + ')'; };
    boxes.forEach(function (b) { b.addEventListener('change', upd); }); upd();
  }

  // ---- community connect with meetup consent ----
  var cbtn = $('#connect-btn');
  if (cbtn) {
    var consent = $('#consent'), sent = $('#sent'), meet = $('#meet-ok');
    cbtn.addEventListener('click', function () { cbtn.hidden = true; consent.hidden = false; sent.hidden = true; meet.focus(); });
    $('#cancel-req').addEventListener('click', function () { consent.hidden = true; cbtn.hidden = false; cbtn.focus(); });
    $('#send-req').addEventListener('click', function () {
      consent.hidden = true; sent.hidden = false;
      sent.textContent = 'Request sent. Ananya decides whether to connect' + (meet.checked ? ', and you’ve allowed future meetup requests from her.' : '. Meetup requests stay off.');
      cbtn.hidden = false; cbtn.textContent = 'Start over'; cbtn.classList.remove('btn-primary'); cbtn.classList.add('btn-secondary');
      cbtn.onclick = function () { sent.hidden = true; meet.checked = false; cbtn.textContent = 'Connect'; cbtn.classList.add('btn-primary'); cbtn.classList.remove('btn-secondary'); cbtn.onclick = null; };
    });
  }

  // ---- Ping First request: 45 s, then it quietly expires ----
  var call = $('#call-demo');
  if (call) {
    var banner = $('#ping'), result = $('#call-result'), replay = $('#call-replay'), arc = $('#ttl-arc'), num = $('#ttl-n');
    var TTL = 45, left = TTL, tick = null, running = false, C = 94.25;
    var paint = function () { num.textContent = left; arc.style.strokeDashoffset = String(C * (1 - left / TTL)); };
    var stop = function () { clearInterval(tick); tick = null; running = false; };
    var end = function (msg) { stop(); banner.classList.add('gone'); setTimeout(function () { banner.hidden = true; }, reduce ? 0 : 350); result.textContent = msg; replay.hidden = false; };
    var start = function () { stop(); left = TTL; banner.hidden = false; banner.classList.remove('gone'); result.textContent = ''; replay.hidden = true; paint(); running = true;
      tick = setInterval(function () { left--; paint(); if (left <= 0) end('The request expired quietly. Daniel sees a short “missed” line in your chat, not a missed call.'); }, 1000); };
    var MSG = {
      join: 'You joined. The call opens in a small window you can move or dock, with mute, camera and screen share.',
      delay: 'Daniel sees “Give me 2 mins” and can ping again after two minutes.',
      text: 'Your chat with Daniel opens so you can answer in writing instead.',
      busy: 'Daniel sees that you’re busy, with a button to send a message instead.'
    };
    $$('[data-ans]', call).forEach(function (b) { b.addEventListener('click', function () { end(MSG[b.getAttribute('data-ans')]); replay.focus(); }); });
    replay.addEventListener('click', start);
    window.__caravanStartPing = start;
    paint();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { if (es[0].isIntersecting) { if (!running && !banner.hidden && left === TTL) start(); } else if (running) { stop(); } }, { threshold: .5 }).observe(call);
      // resume the countdown when scrolled back into view
      new IntersectionObserver(function (es) { if (es[0].isIntersecting && !running && !banner.hidden && left > 0 && left < TTL) { running = true; tick = setInterval(function () { left--; paint(); if (left <= 0) end('The request expired quietly. Daniel sees a short “missed” line in your chat, not a missed call.'); }, 1000); } }, { threshold: .5 }).observe(call);
    }
  }

  // ---- job board filters ----
  var jobs = $('#jobs-demo');
  if (jobs) {
    var seg = $('.seg', jobs), items = $$('#jobs > li', jobs), jc = $('#jobs-count');
    $$('button', seg).forEach(function (b) { b.addEventListener('click', function () {
      press(seg, b); var f = b.getAttribute('data-f'), n = 0;
      items.forEach(function (li) { var on = f === 'all' || (' ' + li.getAttribute('data-v') + ' ').indexOf(' ' + f + ' ') >= 0; li.hidden = !on; if (on) n++; });
      jc.textContent = n + (n === 1 ? ' posting' : ' postings') + (f === 'all' ? '' : ' with ' + f.toUpperCase() + ' confirmed');
    }); });
  }

  // ---- sublease application steps ----
  var steps = $('#steps');
  if (steps) {
    var TXT = [
      'Your name, school and program. Caravan fills these in from your profile.',
      'Move-in and move-out dates, checked against the lease term (Jan to May).',
      'Quiet hours, guests, cooking: what matters to you in a shared place.',
      'A short note to the subleaser. Supporting documents are optional and private.'
    ];
    var s = 1, back = $('#step-back'), next = $('#step-next'), txt = $('#step-text');
    var render = function (done) {
      $$('li', steps).forEach(function (li) { var n = +li.getAttribute('data-s'); li.classList.toggle('on', n === s && !done); li.classList.toggle('done', n < s || done); if (n === s && !done) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
      txt.textContent = done ? 'Application sent. The subleaser can view it, shortlist you, or reply in Messages.' : TXT[s - 1];
      back.disabled = s === 1 && !done; next.textContent = done ? 'Start over' : s === 4 ? 'Send application' : 'Next';
    };
    var done = false;
    next.addEventListener('click', function () { if (done) { done = false; s = 1; } else if (s === 4) done = true; else s++; render(done); });
    back.addEventListener('click', function () { if (done) { done = false; } else if (s > 1) s--; render(done); });
    render(false);
  }

  // ---- get involved ----
  var WHO = {
    student: { h: 'Test it and tell us what’s missing.', p: 'Try Caravan at your school, report what’s wrong, or help bring it to your classmates.', s: 'I’m a student interested in Caravan', b: 'Hi Caravan team,\n\nI’m a student at [school]. I’d like to help by:\n\n' },
    staff: { h: 'See how it could help your students.', p: 'Advisors and international-office staff: tell us what students ask you most, or ask for a walkthrough of advisor mode.', s: 'University staff interested in Caravan', b: 'Hi Caravan team,\n\nI work at [office] at [university]. I’m interested in:\n\n' },
    uni: { h: 'Explore Caravan for your school.', p: 'If your university wants to look at Caravan for its international students, we’d like to start a conversation.', s: 'A university interested in Caravan', b: 'Hi Caravan team,\n\nI’m writing on behalf of [university]. We’d like to talk about:\n\n' },
    other: { h: 'Support the work another way.', p: 'Mentors, alumni, developers, funders and anyone else who wants to help international students: tell us how.', s: 'Interested in supporting Caravan', b: 'Hi Caravan team,\n\nI’d like to support Caravan. A bit about me:\n\n' }
  };
  var inv = $('.inv-box');
  if (inv) {
    var mail = $('#inv-mail'), h = $('#inv-h2'), p = $('#inv-p'), seg2 = $('.seg', inv);
    $('#inv-addr').textContent = CONTACT_EMAIL;
    var set = function (k) { var w = WHO[k]; h.textContent = w.h; p.textContent = w.p; mail.href = 'mailto:' + CONTACT_EMAIL + '?subject=' + encodeURIComponent(w.s) + '&body=' + encodeURIComponent(w.b); };
    $$('button', seg2).forEach(function (b) { b.addEventListener('click', function () { press(seg2, b); set(b.getAttribute('data-who')); }); });
    set('student');
  }

  // ---- journey: from acceptance to first job ----
  var IC = {
    check: '<path d="M9 11l3 3 8-8M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11"/>',
    ask: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    people: '<path d="M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M22 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8"/>',
    cal: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    call: '<path d="m22 8-6 4 6 4V8zM2 6h14v12H2z"/>',
    bag: '<path d="M3 8h18v12H3zM8 8V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v3"/>',
    home: '<path d="M3 11 12 4l9 7M5 10v10h14V10"/>',
    shop: '<path d="M4 7h16l-1 13H5zM9 7a3 3 0 0 1 6 0"/>',
    plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>'
  };
  var STAGES = [
    { s: 'Admitted', when: 'Spring before you arrive', t: 'You said yes. Now the paperwork starts.', b: 'Caravan builds an arrival checklist for your school, so the I-20, SEVIS fee and visa interview happen in the right order.',
      f: [['check', 'Arrival checklist', 'I-20 → SEVIS fee → visa appointment, with your school’s own steps'], ['ask', 'Ask Caravan', '“What do I bring to the visa interview?” answered from the school’s page'], ['people', 'Community', 'Other admitted students from your school and program']] },
    { s: 'Visa', when: 'Early summer', t: 'Interview booked, flights next.', b: 'Answers come with the official page they came from, so you can double-check anything that affects your visa.',
      f: [['ask', 'Ask Caravan', '“How early can I arrive?” → not more than 30 days before your program start'], ['check', 'Checklist', 'Health insurance, housing and meal plan, each with its deadline'], ['people', 'Community', 'See who’s flying in the same week']] },
    { s: 'Landing', when: 'Arrival week', t: 'You’re here. The first 72 hours.', b: 'Airport pickup, checking in with the international office, a phone plan, groceries: the list shrinks as you tick things off.',
      f: [['plane', 'Arrival steps', 'Airport pickup registration and international office check-in'], ['people', 'Community', 'Classmates who are online right now'], ['call', 'Ping First calls', 'A quick call with someone you’ve connected with, never out of nowhere']] },
    { s: 'First week', when: 'Orientation', t: 'Find your people.', b: 'Events at your school and short videos about campus life, plus students with the same program, home country or start date.',
      f: [['cal', 'Events', 'Orientation, club fairs and this week’s events, with invites for friends'], ['people', 'Community', 'Match reasons like “Same program” or “From India”'], ['shop', 'Marketplace', 'Furniture and books from students who are moving out']] },
    { s: 'Semester', when: 'Fall term', t: 'Settling in.', b: 'Messages, study calls and meetups, with consent built in: meetup requests stay off until you allow them.',
      f: [['call', 'Ping First calls', 'Join now, give me 2 mins, reply in text, or busy'], ['people', 'Meetups', 'Only with students who’ve allowed meetup requests from you'], ['ask', 'Ask Caravan', 'Course and academic questions for your school']] },
    { s: 'Internships', when: 'Second year', t: 'Your first US work experience.', b: 'The job board shows visa signals on every posting. The CPT filter only shows postings where CPT was confirmed.',
      f: [['bag', 'Job board', 'CPT-confirmed postings, with visa badges on each one'], ['ask', 'Ask Caravan', '“Can I do an internship?” with your school’s CPT approval steps'], ['home', 'Subleases', 'A room near your internship for the summer']] },
    { s: 'Graduation', when: 'Final term', t: 'What comes after.', b: 'OPT-confirmed postings, sponsor signals, and somewhere to live when your lease ends.',
      f: [['bag', 'Job board', 'OPT-confirmed postings and H-1B sponsor signals'], ['home', 'Subleases', 'Rent, utilities, distance and lease terms up front; apply in four steps'], ['people', 'Community', 'Stay in touch with the students you met']] }
  ];
  var jr = $('#journey');
  if (jr) {
    var range = $('#jr-range'), stops = $('#jr-stops'), fill = $('#jr-fill');
    STAGES.forEach(function (st, i) { var li = document.createElement('li'); var b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', st.s + ': ' + st.when);
      b.innerHTML = '<i class="jr-dot" aria-hidden="true"></i><span class="jr-l"></span>'; b.querySelector('.jr-l').textContent = st.s;
      b.addEventListener('click', function () { setStage(i); range.focus(); }); li.appendChild(b); stops.appendChild(li); });
    var setStage = function (i) {
      var st = STAGES[i]; range.value = i; range.setAttribute('aria-valuetext', st.s + ', ' + st.when);
      fill.style.transform = 'scaleX(' + (i / (STAGES.length - 1)).toFixed(4) + ')';   // transform, not width: no layout work per step
      $$('li', stops).forEach(function (li, j) { li.className = j < i ? 'past' : j === i ? 'now' : ''; });
      $('#jr-when').textContent = st.when; $('#jr-title').textContent = st.t; $('#jr-body').textContent = st.b;
      var feed = $('#jr-feed'); feed.textContent = '';
      st.f.forEach(function (f) { var li = document.createElement('li'); li.innerHTML = '<span class="jr-ic"><svg viewBox="0 0 24 24" aria-hidden="true">' + IC[f[0]] + '</svg></span><div><b></b><span></span></div>';
        li.querySelector('b').textContent = f[1]; li.querySelector('div span').textContent = f[2]; feed.appendChild(li); });
    };
    range.addEventListener('input', function () { setStage(+range.value); });
    setStage(0);
  }

  // ---- school colours: recolour the page the way the app does (accent lightened to 5.3:1 on the canvas) ----
  var US = SH.US, CANVAS = SH.CANVAS, rgb = SH.rgb, contrast = SH.contrast, lighten = SH.lighten, accentOf = SH.accentOf;
  var col = $('#col-form');
  if (col) {
    var cin = $('#col-in'), msg = $('#col-msg'), reset = $('#col-reset'), dl = $('#col-list'), quick = $('#col-quick'), root = document.documentElement;
    US.forEach(function (x) { var o = document.createElement('option'); o.value = x[0]; dl.appendChild(o); });
    var apply = function (x) {
      var acc = accentOf(x[2], x[3]), r = rgb(acc);
      root.style.setProperty('--primary', acc);
      root.style.setProperty('--orange-text', lighten(acc, 7));
      root.style.setProperty('--sel-wash', 'rgba(' + r.join(',') + ',.16)');
      $('#mini-school').textContent = x[0]; $('#mini-cap').textContent = x[1] + ' accent ' + acc + ' · ' + contrast(acc, CANVAS).toFixed(1) + ':1 on the dark canvas';
      msg.textContent = 'This page now uses ' + x[1] + '’s colours. Colours come from public brand guides; Caravan isn’t affiliated with ' + x[1] + '.';
      reset.hidden = false; $$('button', quick).forEach(function (b) { b.setAttribute('aria-pressed', String(b.textContent === x[1])); });
    };
    var find = function (v) { v = v.trim().toLowerCase(); if (!v) return null; return US.filter(function (x) { return x[0].toLowerCase() === v || x[1].toLowerCase() === v; })[0] || (v.length > 2 ? US.filter(function (x) { return x[0].toLowerCase().indexOf(v) >= 0 || x[1].toLowerCase().indexOf(v) === 0; })[0] : null); };
    var tryIt = function (final) { var x = find(cin.value); if (x) apply(x); else if (final && cin.value.trim()) msg.textContent = 'No colours for “' + cin.value.trim() + '” yet. Try another school, or the quick picks.'; };
    cin.addEventListener('change', function () { tryIt(true); });
    cin.addEventListener('input', function () { if (US.some(function (x) { return x[0] === cin.value; })) tryIt(false); });
    col.addEventListener('submit', function (e) { e.preventDefault(); tryIt(true); });
    reset.addEventListener('click', function () { ['--primary', '--orange-text', '--sel-wash'].forEach(function (k) { root.style.removeProperty(k); }); cin.value = ''; msg.textContent = ''; reset.hidden = true; $('#mini-school').textContent = 'Your school'; $('#mini-cap').textContent = 'Caravan’s default coral'; $$('button', quick).forEach(function (b) { b.setAttribute('aria-pressed', 'false'); }); cin.focus(); });
    ['Georgia Tech', 'Michigan', 'NYU', 'UT Austin', 'Stanford', 'Purdue'].forEach(function (n) { var x = US.filter(function (y) { return y[1] === n; })[0]; if (!x) return; var b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = n; b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', function () { cin.value = x[0]; apply(x); }); quick.appendChild(b); });
  }

  // ---- Ping First composer: topic is optional and under 10 words (the server enforces the same rule) ----
  var compose = $('#compose');
  if (compose) {
    var tin = $('#topic'), tn = $('#topic-n'), bh = $('.banner-h'), bt = $('.banner-topic'), bav = $('#ping .av');
    var words = function () { var t = tin.value.trim(); return t ? t.split(/\s+/).length : 0; };
    var upd2 = function () { var n = words(), bad = n >= 10; tn.textContent = n ? n + (n === 1 ? ' word' : ' words') + (bad ? ' · keep it under 10' : ' · under 10 words') : 'Optional · under 10 words'; tn.classList.toggle('bad', bad); tin.setAttribute('aria-invalid', String(bad)); return !bad; };
    tin.addEventListener('input', upd2);
    compose.addEventListener('submit', function (e) {
      e.preventDefault(); if (!upd2()) { tin.focus(); return; }
      var t = tin.value.trim();
      bh.textContent = 'You requested a quick 1:1 sync'; bt.textContent = (t ? '“' + t + '” · ' : '') + 'Video call · this is what your friend sees'; bav.textContent = 'YOU';
      if (window.__caravanStartPing) window.__caravanStartPing();
    });
  }

  // ---- question rail: where you are among the five questions ----
  var rail = $('#rail'), qs = $$('.q');
  if (rail && qs.length && 'IntersectionObserver' in window) {
    var list = $('#rail-list'), lab = $('#rail-label');
    qs.forEach(function (q, i) { q.id = q.id || 'q' + (i + 1); var li = document.createElement('li'); var a = document.createElement('a'); a.href = '#' + q.id; a.textContent = i + 1; a.setAttribute('aria-label', 'Question ' + (i + 1) + ': ' + $('.q-h', q).textContent); li.appendChild(a); list.appendChild(li); });
    var cur = -1;
    var mark = function (i) { if (i === cur) return; cur = i; $$('a', list).forEach(function (a, j) { a.setAttribute('aria-current', String(j === i)); }); lab.textContent = $('.q-h', qs[i]).textContent; };
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) mark(qs.indexOf(e.target)); }); }, { rootMargin: '-45% 0px -45% 0px' });
    qs.forEach(function (q) { io.observe(q); });
    var sec = $('#questions');
    new IntersectionObserver(function (es) { rail.hidden = !es[0].isIntersecting; }, { rootMargin: '-30% 0px -30% 0px' }).observe(sec);
  }
})();
