/* Caravan: "My arrival checklist" for incoming international students (F-1 / J-1).
   Mounts into #caravan-checklist-root (data-help-name, data-help-url; data-expanded = always show the full list;
   data-drawer = it is the header drawer, which adds the Readiness head with the progress ring), which
   caravan-ckbutton.js puts in the panel opened from the header's "☑ Checklist" button,
   and gives Ask Caravan what it needs to ask about and remind students of unfinished items.
   PRIVACY (Raj, 2026-10-26): status only. Caravan saves which items a student ticks and a few dates they add.
   It never asks for, uploads or stores documents, passport / SEVIS / I-94 / DS-160 / visa numbers,
   bank details or SSNs. Those stay with the student and their school's secure portal.
   Saved to: this browser, the student's Supabase profile (profiles.checklist) when signed in on the website,
   or the private preview store (data/users/<id>/checklist) inside claude.ai. All text is set with textContent. */
(function () {
  'use strict';
  var L = {
    sevis: 'https://www.fmjfee.com',
    ds160: 'https://ceac.state.gov/genniv/',
    visa: 'https://travel.state.gov/content/travel/en/us-visas/study/student-visa.html',
    waits: 'https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/global-visa-wait-times.html',
    passport: 'https://travel.state.gov/content/travel/en/us-visas/study/student-visa.html',
    i94: 'https://i94.cbp.dhs.gov',
    sits: 'https://studyinthestates.dhs.gov',
    ssn: 'https://www.ssa.gov/number-card'
  };
  var STAGES = ['Identity & contact', 'Your school & program', 'Visa documents', 'Money & proof of funds', 'Before you fly', 'After you arrive'];
  // ask = the question Ask Caravan answers when the student taps "Not yet, how do I do it?"
  var ITEMS = [
    { id: 'name_match', stage: 0, label: 'My name is spelled the same on my passport and my I-20 or DS-2019', ask: 'What should I do if my name on my I-20 doesn’t match my passport?' },
    { id: 'emergency', stage: 0, label: 'I gave my school my emergency contacts (in the school’s own portal)', ask: 'Where do I give my school my emergency contacts?' },
    { id: 'us_address', stage: 0, label: 'I know the address where I’ll stay when I first arrive', ask: 'Where can I stay my first nights near campus?' },
    { id: 'accepted', stage: 1, label: 'I accepted my admission offer and paid any deposit', ask: 'How do I accept my admission offer?' },
    { id: 'start_date', stage: 1, label: 'I know my program start date (it’s on my I-20 or DS-2019)', date: 'start', dateLabel: 'Program start date', ask: 'When does my program start?' },
    { id: 'orientation', stage: 1, label: 'I know my international student orientation dates', date: 'orientation', dateLabel: 'Orientation starts', ask: 'When is international student orientation?' },
    { id: 'dso', stage: 1, label: 'I know how to contact my international student office', ask: 'How do I contact the international student office?' },
    { id: 'i20', stage: 2, label: 'I received my I-20 (F-1) or DS-2019 (J-1), checked it and signed it', ask: 'What should I check on my I-20 when I receive it?' },
    { id: 'passport', stage: 2, label: 'My passport will still be valid long enough (check the rule for my country)', link: L.passport, ask: 'How long does my passport need to be valid for a student visa?' },
    { id: 'sevis_fee', stage: 2, label: 'I paid the SEVIS I-901 fee and saved the receipt', link: L.sevis, ask: 'How do I pay the SEVIS I-901 fee?' },
    { id: 'ds160', stage: 2, label: 'I submitted the DS-160 and saved the confirmation page', link: L.ds160, ask: 'How do I fill in the DS-160 for a student visa?' },
    { id: 'visa_fee', stage: 2, label: 'I paid the visa application fee', link: L.visa, ask: 'How do I pay the U.S. visa application fee?' },
    { id: 'interview', stage: 2, label: 'I booked my visa interview', date: 'interview', dateLabel: 'Interview date', link: L.waits, ask: 'How do I book my student visa interview?' },
    { id: 'visa', stage: 2, label: 'I have my F-1 or J-1 visa in my passport', ask: 'What should I do after I get my student visa?' },
    { id: 'funding', stage: 3, label: 'My funding covers the total on my I-20 or DS-2019', ask: 'Check my proof of funds' },
    { id: 'fund_docs', stage: 3, label: 'My proof-of-funds papers are ready (bank, sponsor, scholarship or loan letters)', ask: 'What proof of funds documents do I need for my visa interview?' },
    { id: 'tuition', stage: 3, label: 'I know when my first tuition bill is due and how to pay it', ask: 'When is tuition due and how do international students pay?' },
    { id: 'flight', stage: 4, label: 'I booked my flight', date: 'arrival', dateLabel: 'Arrival date', ask: 'When can I arrive before my program starts?' },
    { id: 'housing', stage: 4, label: 'My housing is confirmed', ask: 'How do I get housing?' },
    { id: 'insurance', stage: 4, label: 'I enrolled in health insurance or submitted a waiver', ask: 'Do I need health insurance?' },
    { id: 'immunizations', stage: 4, label: 'I submitted my immunization records to my school', ask: 'What immunizations does my school require?' },
    { id: 'docs_carry', stage: 4, label: 'I’ll carry my passport, visa, I-20 or DS-2019 and funding papers in my hand luggage', ask: 'What documents should I carry when I enter the U.S.?' },
    { id: 'checkin', stage: 5, label: 'I completed check-in with my international student office', ask: 'How do I check in with the international student office after I arrive?' },
    { id: 'i94', stage: 5, label: 'I downloaded my I-94 record and checked it', link: L.i94, ask: 'How do I get my I-94 after I arrive?' },
    { id: 'phone', stage: 5, label: 'I have a U.S. phone number', ask: 'How do I get a U.S. phone number?' },
    { id: 'bank', stage: 5, label: 'I opened a U.S. bank account', ask: 'How do I open a bank account as an international student?' },
    { id: 'ssn', stage: 5, label: 'If I get a campus job: I applied for a Social Security number', link: L.ssn, optional: true, ask: 'How do I get a Social Security number for an on-campus job?' },
    { id: 'work_rules', stage: 5, label: 'I know I must talk to my school before any off-campus work (CPT/OPT)', optional: true, ask: 'What are the work rules for international students?' }
  ];
  var KEY = 'caravan.checklist';
  var S = { done: {}, dates: {}, open: false, stageOpen: 2, snoozed: false, root: null, host: null, listeners: [] };

  function load() {
    try { var v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (v) { S.done = v.done || {}; S.dates = v.dates || {}; } } catch (e) {}
  }
  function payload() { return { done: S.done, dates: S.dates, updated: new Date().toISOString() }; }
  var saveTimer = null;
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(payload())); } catch (e) {}
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      var sb = window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client();
      if (sb) sb.auth.getSession().then(function (r) {
        var ses = r && r.data && r.data.session; if (!ses) return;
        sb.from('profiles').update({ checklist: payload() }).eq('id', ses.user.id).then(function () {}, function () {});
      }).catch(function () {});
      if (S.db && S.uid) S.db.doc('data/users/' + S.uid + '/checklist').set(payload()).catch(function () {});
    }, 700);
    S.listeners.forEach(function (fn) { try { fn(); } catch (e) {} });
  }
  function merge(v) {
    if (!v || typeof v !== 'object') return;
    var copy = JSON.parse(JSON.stringify(v));
    Object.keys(copy.done || {}).forEach(function (k) { if (copy.done[k]) S.done[k] = true; });
    Object.keys(copy.dates || {}).forEach(function (k) { if (copy.dates[k] && !S.dates[k]) S.dates[k] = copy.dates[k]; });
    try { localStorage.setItem(KEY, JSON.stringify(payload())); } catch (e) {}
    render(); S.listeners.forEach(function (fn) { try { fn(); } catch (e) {} });
  }
  function connect() {
    // Website: the student's Supabase profile.
    var tries = 0, t = setInterval(function () {
      tries++;
      var sb = window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client();
      if (sb) sb.auth.getSession().then(function (r) {
        var ses = r && r.data && r.data.session; if (!ses) return;
        clearInterval(t);
        sb.from('profiles').select('checklist').eq('id', ses.user.id).maybeSingle().then(function (q) { if (q && q.data) merge(q.data.checklist); }, function () {});
      });
      if (tries > 6) clearInterval(t);
    }, 2000);
    // claude.ai preview: the private per-viewer store.
    if (window.claude && window.claude.use) Promise.all([window.claude.use('db'), window.claude.use('user')]).then(function (r) {
      var db = r[0], user = r[1]; if (!db || !user || !user.id) return;
      return Promise.resolve(user.id()).then(function (uid) {
        if (!uid) return; S.db = db; S.uid = uid;
        return db.doc('data/users/' + uid + '/checklist').get().then(function (snap) { if (snap.exists) merge(snap.data()); });
      });
    }).catch(function () {});
  }

  // ---------- reminders ----------
  function daysUntil(iso) { if (!iso) return null; var d = new Date(iso + 'T12:00:00'); if (isNaN(d)) return null; return Math.round((d - Date.now()) / 864e5); }
  function warnings() {
    var out = [], start = S.dates.start, arr = S.dates.arrival, iv = S.dates.interview;
    if (start && arr) {
      var gap = Math.round((new Date(start + 'T12:00:00') - new Date(arr + 'T12:00:00')) / 864e5);
      if (gap > 30) out.push({ kind: 'bad', text: 'Your arrival date is ' + gap + ' days before your program starts. New F-1 and J-1 students generally can’t enter the U.S. on a student visa more than 30 days before the start date. Check with your school before you change anything.' });
      if (gap < 0) out.push({ kind: 'bad', text: 'Your arrival date is after your program start date. Contact your international student office before you travel; arriving late can affect your status.' });
    }
    var ds = daysUntil(start);
    if (ds != null && ds >= 0) {
      var visaLeft = ITEMS.filter(function (i) { return i.stage === 2 && !S.done[i.id]; }).length;
      if (visaLeft && ds <= 90) out.push({ kind: 'warn', text: 'Your program starts in ' + ds + ' days and ' + visaLeft + (visaLeft === 1 ? ' visa step is' : ' visa steps are') + ' still open.' });
    }
    var di = daysUntil(iv);
    if (di != null && di >= 0 && di <= 21) out.push({ kind: 'warn', text: 'Your visa interview is in ' + di + (di === 1 ? ' day' : ' days') + '. Bring your passport, I-20 or DS-2019, the SEVIS fee receipt, the DS-160 confirmation page and your funding papers.' });
    return out;
  }
  function required() { return ITEMS.filter(function (i) { return !i.optional; }); }
  function progress() { var r = required(); return { done: r.filter(function (i) { return S.done[i.id]; }).length, total: r.length }; }
  function next() {
    var ds = daysUntil(S.dates.start);
    var open = ITEMS.filter(function (i) { return !S.done[i.id] && !i.optional; });
    // Before arrival, don't nag about after-arrival items.
    var pre = open.filter(function (i) { return i.stage < 5; });
    var list = (ds == null || ds > 0) && pre.length ? pre : open;
    return list[0] || null;
  }
  function summary() {
    var p = progress(), open = ITEMS.filter(function (i) { return !S.done[i.id] && !i.optional; });
    var parts = ['Arrival checklist: ' + p.done + ' of ' + p.total + ' done.'];
    if (S.dates.start) parts.push('Program start date (student-entered): ' + S.dates.start + '.');
    if (S.dates.arrival) parts.push('Planned arrival (student-entered): ' + S.dates.arrival + '.');
    if (S.dates.interview) parts.push('Visa interview (student-entered): ' + S.dates.interview + '.');
    if (open.length) parts.push('Not done yet: ' + open.slice(0, 8).map(function (i) { return i.label.replace(/^I /, '').replace(/^My /, ''); }).join('; ') + '.');
    return parts.join(' ');
  }
  function mark(id, val) { if (val) S.done[id] = true; else delete S.done[id]; S.just = val ? id : ''; save(); render(); S.just = ''; }

  // ---------- view ----------
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'value') e.value = attrs[k];
      else if (k === 'checked') e.checked = !!attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] != null && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  var CSS = '' +
    '.cvc{background:#fff;border:1px solid #EDE4D6;border-radius:14px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07);padding:16px 18px;display:flex;flex-direction:column;gap:12px;font-family:Figtree,system-ui,sans-serif;color:#1E293B}' +
    '.cvc .top{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px}' +
    '.cvc h2{margin:0;font-family:Newsreader,Georgia,serif;font-size:18px;font-weight:700}' +
    '.cvc .bar{flex:1 1 160px;height:8px;border-radius:99px;background:#FBF7F0;overflow:hidden}' +
    '.cvc .bar i{display:block;height:100%;background:#C2410C;border-radius:99px}' +
    '.cvc .count{font-size:14px;font-weight:600;color:#9A3412}' +
    '.cvc button.ghost{min-height:40px;padding:0 12px;border:1px solid #D6CCBD;border-radius:10px;background:#fff;color:#1E293B;font:inherit;font-size:14px;font-weight:600;cursor:pointer}' +
    '.cvc .warn,.cvc .bad{padding:10px 12px;border-radius:10px;font-size:14px;line-height:1.45}' +
    '.cvc .warn{background:#FBF1DE;color:#5C3F0B}.cvc .bad{background:#FEF2F2;color:#991B1B}' +
    '.cvc .note{font-size:13px;color:#57534E;line-height:1.45;margin:0}' +
    '.cvc .stage{border:1px solid #F0E9DD;border-radius:12px}' +
    '.cvc .stage>button{width:100%;min-height:44px;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:0 12px;border:0;background:transparent;font:inherit;font-size:15px;font-weight:600;color:#1E293B;cursor:pointer;text-align:left}' +
    '.cvc .stage ul{list-style:none;margin:0;padding:0 12px 12px;display:flex;flex-direction:column;gap:8px}' +
    '.cvc li{display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px 10px;font-size:14px;line-height:1.45}' +
    '.cvc li label{display:flex;gap:10px;align-items:flex-start;flex:1 1 260px;cursor:pointer}' +
    '.cvc li input[type=checkbox]{width:20px;height:20px;margin:0;flex:0 0 20px;accent-color:#C2410C}' +
    '.cvc li input[type=date]{min-height:36px;padding:0 8px;border:1px solid #D6CCBD;border-radius:8px;font:inherit;font-size:14px}' +
    '.cvc li a{font-size:13px;color:#C2410C;font-weight:600}' +
    '.cvc .done span{color:#57534E;text-decoration:line-through}' +
    '.cvc .opt{font-size:12px;color:#57534E}' +
    '.cvc-wrap{display:flex;flex-direction:column;gap:16px}' +
    '.cvc input.cvc-pop{animation:cvc-pop .32s ease-out}@keyframes cvc-pop{40%{transform:scale(1.28)}}' +
    '.cvc-bump{display:inline-block;animation:cvc-bump .32s ease-out}@keyframes cvc-bump{40%{transform:scale(1.12)}}' +
    /* Readiness head (drawer only): forest panel, 84px amber ring, count, next step, "Ask how" */
    '.cvc-rdy{display:grid;grid-template-columns:84px minmax(0,1fr);gap:16px;align-items:center;padding:16px;border-radius:20px;background:var(--n-900,#0F2E23);color:#F7F2E8;font-family:var(--font-body,Figtree,system-ui,sans-serif)}' +
    '.cvc-ring{position:relative;width:84px;height:84px}.cvc-ring svg{display:block;width:84px;height:84px;transform:rotate(-90deg)}' +
    '.cvc-ring .trk{stroke:rgba(255,255,255,.12)}.cvc-ring .arc{stroke:var(--accent-on-dark,#F59E0B);transition:stroke-dashoffset .55s cubic-bezier(.2,.9,.3,1),opacity .16s ease-out}' +
    '.cvc-pct{position:absolute;inset:0;display:grid;place-items:center;font:500 12.5px/1 var(--font-mono,"JetBrains Mono",ui-monospace,monospace);letter-spacing:.04em;font-variant-numeric:tabular-nums;color:#FBF7EF}' +
    '.cvc-rdy-txt{display:flex;flex-direction:column;align-items:flex-start;gap:6px;min-width:0}' +
    '.cvc-rdy p{margin:0}.cvc-rdy-count{font:600 15.5px/1.3 var(--font-display,"Bricolage Grotesque",Figtree,system-ui,sans-serif);letter-spacing:-.01em;font-variant-numeric:tabular-nums;color:#FBF7EF}' +
    '.cvc-rdy-next{display:flex;flex-direction:column;gap:2px;font-size:13px;line-height:1.45;color:rgba(247,242,232,.86)}' +
    '.cvc-rdy-lbl{font:500 11px/1.4 var(--font-mono,"JetBrains Mono",ui-monospace,monospace);letter-spacing:.1em;text-transform:uppercase;color:rgba(247,242,232,.6)}' +
    '.cvc-ask{min-height:36px;padding:0 14px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:#F7F2E8;font:600 14px var(--font-body,Figtree,system-ui,sans-serif);cursor:pointer;transition:background-color .16s ease-out,transform .16s ease-out}' +
    '.cvc-ask:hover{background:rgba(255,255,255,.12)}.cvc-ask:active{transform:translateY(1px)}.cvc-ask[hidden]{display:none}' +
    '.cvc-ask:focus-visible{outline:2px solid var(--accent-on-dark,#F59E0B);outline-offset:2px}' +
    /* Forest rows: forest checkbox, muted done rows, neutral tags, hairline stages, amber focus */
    'html[data-theme="forest"] .cvc{color:var(--n-800,#1E2A24);gap:12px}' +
    'html[data-theme="forest"] .cvc h2{font-family:var(--font-display,"Bricolage Grotesque",Figtree,sans-serif);font-weight:600;color:var(--n-900,#0F2E23)}' +
    'html[data-theme="forest"] .cvc .bar{background:var(--n-150,#EFE8DB)}html[data-theme="forest"] .cvc .bar i{background:var(--accent,#D97706);transition:width .55s cubic-bezier(.2,.9,.3,1)}' +
    'html[data-theme="forest"] .cvc .count{font:500 12px/1.4 var(--font-mono,"JetBrains Mono",ui-monospace,monospace);letter-spacing:.08em;font-variant-numeric:tabular-nums;color:var(--n-500,#8E897F)}' +
    'html[data-theme="forest"] .cvc .warn{background:transparent;border-left:2px solid var(--accent,#D97706);border-radius:0;padding:2px 0 2px 12px;color:var(--n-800,#1E2A24);font-size:13px}' +
    'html[data-theme="forest"] .cvc .bad{background:var(--danger-soft,#FBEAE6);color:var(--danger,#B42318);font-size:13px}' +
    'html[data-theme="forest"] .cvc .stage{border:1px solid var(--n-200,#EAE6DF);border-radius:12px;background:var(--surface,#FFFDF9)}' +
    'html[data-theme="forest"] .cvc .stage>button{font:600 15.5px/1.3 var(--font-display,"Bricolage Grotesque",Figtree,sans-serif);letter-spacing:-.01em;color:var(--n-900,#0F2E23);border-radius:12px;transition:background-color .16s ease-out}' +
    'html[data-theme="forest"] .cvc .stage>button:hover{background:var(--n-100,#F4EFE6)}' +
    'html[data-theme="forest"] .cvc li{color:var(--n-800,#1E2A24);transition:color .16s ease-out}' +
    'html[data-theme="forest"] .cvc li input[type=checkbox]{width:18px;height:18px;flex:0 0 18px;margin-top:2px;accent-color:var(--n-900,#0F2E23)}' +
    'html[data-theme="forest"] .cvc .done span{color:var(--n-500,#8E897F);text-decoration:none;transition:color .16s ease-out}' +
    'html[data-theme="forest"] .cvc .opt{display:inline-block;align-self:flex-start;padding:3px 9px;border-radius:6px;background:var(--n-100,#F4EFE6);color:var(--n-700,#3F443E)!important;font-size:12px;font-weight:500;line-height:1.4;white-space:nowrap}' +
    'html[data-theme="forest"] .cvc li input[type=date]{min-height:36px;padding:0 10px;border:1px solid var(--n-300,#DDD6CA);border-radius:10px;background:var(--surface,#FFFDF9);color:var(--n-800,#1E2A24);transition:border-color .16s ease-out,box-shadow .16s ease-out}' +
    'html[data-theme="forest"] .cvc li input[type=date]:hover{border-color:var(--n-400,#B7B0A4)}html[data-theme="forest"] .cvc li input[type=date]:focus{border-color:var(--n-900,#0F2E23);box-shadow:0 0 0 3px rgba(15,46,35,.1);outline:0}' +
    'html[data-theme="forest"] .cvc li a{color:var(--n-900,#0F2E23);font-weight:500;text-decoration:underline;text-decoration-color:var(--n-300,#DDD6CA);text-underline-offset:3px;transition:text-decoration-color .16s ease-out}' +
    'html[data-theme="forest"] .cvc li a:hover{text-decoration-color:currentColor}' +
    'html[data-theme="forest"] .cvc :is(button,a,input):focus-visible{outline:2px solid var(--accent,#D97706);outline-offset:2px}' +
    '@media (prefers-reduced-motion:reduce){.cvc input.cvc-pop,.cvc-bump{animation:none}.cvc-ring .arc,.cvc .bar i,.cvc-ask{transition:none}.cvc-ask:active{transform:none}}';

  // Readiness head for the header drawer. Built once and kept, so the ring animates from its last value.
  var RING = 2 * Math.PI * 34, SVGNS = 'http://www.w3.org/2000/svg';
  function circle(cls) {
    var c = document.createElementNS(SVGNS, 'circle');
    c.setAttribute('class', cls); c.setAttribute('cx', '42'); c.setAttribute('cy', '42'); c.setAttribute('r', '34');
    c.setAttribute('fill', 'none'); c.setAttribute('stroke-width', '8');
    return c;
  }
  function bump(node) { node.classList.remove('cvc-bump'); void node.offsetWidth; node.classList.add('cvc-bump'); }
  function head(p, pct) {
    if (!S.head) {
      var svg = document.createElementNS(SVGNS, 'svg');
      svg.setAttribute('viewBox', '0 0 84 84'); svg.setAttribute('aria-hidden', 'true');
      var arc = circle('arc');
      arc.setAttribute('stroke-linecap', 'round'); arc.setAttribute('stroke-dasharray', RING.toFixed(2));
      arc.style.strokeDashoffset = String(RING);
      svg.appendChild(circle('trk')); svg.appendChild(arc);
      S.head = el('section', { class: 'cvc-rdy', 'aria-label': 'Readiness' }, [
        el('div', { class: 'cvc-ring', role: 'img' }, [svg, el('span', { class: 'cvc-pct', 'aria-hidden': 'true' })]),
        el('div', { class: 'cvc-rdy-txt' }, [
          el('p', { class: 'cvc-rdy-count', 'aria-live': 'polite' }),
          el('p', { class: 'cvc-rdy-next' }, [el('span', { class: 'cvc-rdy-lbl', text: 'Next up' }), el('span', { class: 'cvc-rdy-step' })]),
          // data-ask: the drawer closes on this, like it does for the items' "Ask Caravan" links
          el('button', { type: 'button', class: 'cvc-ask', 'data-ask': '1', text: 'Ask how', onclick: function () { var n = next(); if (n && window.CaravanAskAbout) window.CaravanAskAbout(n.ask || n.label); } })
        ])
      ]);
      S.ringShown = RING;
    }
    var hd = S.head, nx = next(), to = RING * (1 - pct / 100);
    var ring = hd.querySelector('.cvc-ring'), al = 'Checklist ' + pct + '% done';
    if (ring.getAttribute('aria-label') !== al) ring.setAttribute('aria-label', al);
    hd.querySelector('.cvc-pct').textContent = pct + '%';
    var cnt = hd.querySelector('.cvc-rdy-count'), ct = p.done + ' of ' + p.total + ' steps done';
    if (cnt.textContent !== ct) cnt.textContent = ct;
    hd.querySelector('.cvc-rdy-lbl').hidden = !nx;
    hd.querySelector('.cvc-rdy-step').textContent = nx ? nx.label : 'Everything’s done. Nice work.';
    hd.querySelector('.cvc-ask').hidden = !(nx && window.CaravanAskAbout);
    var changed = S.lastDone != null && S.lastDone !== p.done;
    S.lastDone = p.done;
    // Paint after the head is in the page: set the last painted value, flush, then the new one, so the 550ms transition runs.
    requestAnimationFrame(function () {
      var arc = hd.querySelector('.arc');
      if (!document.body.contains(arc)) return;
      arc.style.opacity = pct ? '1' : '0';   // hide the round cap's dot at 0%
      arc.style.strokeDashoffset = String(S.ringShown);
      void arc.getBoundingClientRect();
      arc.style.strokeDashoffset = String(to); S.ringShown = to;
      if (changed) bump(cnt);
    });
    return hd;
  }

  function render() {
    if (!S.host) return;
    // Re-rendering replaces the rows, so put focus back on the same control (keyboard users, the drawer's focus trap).
    var ae = document.activeElement, keep = ae && ae.id && S.host.contains(ae) ? ae.id : '';
    draw();
    if (keep) { var f = document.getElementById(keep); if (f && S.host.contains(f)) f.focus(); }
  }
  function draw() {
    var h = S.host;
    [].slice.call(h.childNodes).forEach(function (n) { if (n !== S.head) h.removeChild(n); });
    h.className = 'cvc-wrap';
    h.insertBefore(el('style', { text: CSS }), h.firstChild);
    var full = !!(S.root && S.root.hasAttribute('data-expanded'));   // inside the header's slide-in panel: always the full list
    var inDrawer = full && S.root.hasAttribute('data-drawer');       // the header drawer gets the Readiness head
    if (full) S.open = true;
    var p = progress(), pct = Math.round(100 * p.done / Math.max(p.total, 1));
    if (inDrawer) h.appendChild(head(p, pct));
    else if (S.head && S.head.parentNode === h) h.removeChild(S.head);
    var c = el('section', full ? { class: 'cvc', 'aria-label': 'Checklist steps' } : { class: 'cvc', 'aria-labelledby': 'cvc-title' }); h.appendChild(c);
    if (!inDrawer) {
      var bar = el('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(p.total), 'aria-valuenow': String(p.done), 'aria-label': 'Checklist progress' }, [el('i', { style: 'width:' + pct + '%' })]);
      c.appendChild(el('div', { class: 'top' }, [
        full ? null : el('h2', { id: 'cvc-title', text: 'My arrival checklist' }), bar,
        el('span', { class: 'count', text: p.done + ' of ' + p.total + ' done' }),
        full ? null : el('button', { type: 'button', class: 'ghost', 'aria-expanded': String(S.open), text: S.open ? 'Hide' : 'Open checklist', onclick: function () { S.open = !S.open; render(); } })
      ]));
    }
    warnings().forEach(function (w) { c.appendChild(el('div', { class: w.kind, role: w.kind === 'bad' ? 'alert' : 'status', text: w.text })); });
    var nx = next();
    if (!S.open) {
      if (nx) c.appendChild(el('p', { class: 'note', text: 'Next up: ' + nx.label + '.' }));
      return;
    }
    c.appendChild(el('p', { class: 'note', text: 'Tick items as you finish them. Caravan only saves your ticks and the dates you add. Never type or upload passport, SEVIS, I-94, visa or bank numbers here; keep those for your school’s secure portal.' }));
    var help = S.root ? { name: S.root.getAttribute('data-help-name') || '', url: S.root.getAttribute('data-help-url') || '' } : {};
    STAGES.forEach(function (name, si) {
      var items = ITEMS.filter(function (i) { return i.stage === si; });
      var n = items.filter(function (i) { return !i.optional && S.done[i.id]; }).length, t = items.filter(function (i) { return !i.optional; }).length;
      var open = S.stageOpen === si;
      var box = el('div', { class: 'stage' });
      box.appendChild(el('button', { type: 'button', id: 'cvc-s-' + si, 'aria-expanded': String(open), onclick: function () { S.stageOpen = open ? -1 : si; render(); } },
        [el('span', { text: (si + 1) + '. ' + name }), el('span', { class: 'count', text: n + '/' + t + (open ? '  ▲' : '  ▼') })]));
      if (open) box.appendChild(el('ul', null, items.map(function (i) {
        var cb = el('input', { type: 'checkbox', checked: !!S.done[i.id], id: 'cvc-' + i.id, class: S.just === i.id ? 'cvc-pop' : null });
        cb.addEventListener('change', function (e) { mark(i.id, e.target.checked); });
        var kids = [el('label', { for: 'cvc-' + i.id, class: S.done[i.id] ? 'done' : '' }, [cb, el('span', { text: i.label + (i.optional ? ' ' : '') }), i.optional ? el('span', { class: 'opt', text: '(if it applies)' }) : null])];
        if (i.date) {
          var d = el('input', { type: 'date', id: 'cvc-d-' + i.id, value: S.dates[i.date] || '', 'aria-label': i.dateLabel });
          d.addEventListener('change', function (e) { S.dates[i.date] = e.target.value; save(); render(); });
          kids.push(d);
        }
        if (i.link) kids.push(el('a', { href: i.link, target: '_blank', rel: 'noopener', text: 'Official info' }));
        if (i.id === 'dso' && help.url && help.url !== '#') kids.push(el('a', { href: help.url, target: '_blank', rel: 'noopener', text: help.name || 'International office' }));
        if (!S.done[i.id] && window.CaravanAskAbout) kids.push(el('a', { href: '#', text: 'Ask Caravan', onclick: function (e) { e.preventDefault(); window.CaravanAskAbout(i.ask); } }));
        return el('li', null, kids);
      })));
      c.appendChild(box);
    });
    c.appendChild(el('p', { class: 'note', text: 'General U.S. rules come from Study in the States, travel.state.gov and CBP. Your school’s international office has the final word on anything about your status.' }));
  }

  function attach() {
    var root = document.getElementById('caravan-checklist-root');
    if (!root) { S.root = null; return; }
    if (!S.host) S.host = document.createElement('div');
    if (root !== S.root) { S.root = root; S.ringShown = RING; S.lastDone = null; render(); }   // a newly opened drawer fills its ring from 0
    if (S.host.parentNode !== root) root.appendChild(S.host);
  }
  load();
  window.CaravanChecklist = {
    next: function () { return S.snoozed ? null : next(); }, mark: mark, summary: summary, progress: progress,
    snooze: function () { S.snoozed = true; S.listeners.forEach(function (fn) { try { fn(); } catch (e) {} }); },
    onChange: function (fn) { S.listeners.push(fn); }
  };
  function boot() { attach(); connect(); new MutationObserver(attach).observe(document.body, { childList: true, subtree: true }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
