/* Caravan: "My arrival checklist" for incoming international students (F-1 / J-1).
   Mounts into #caravan-checklist-root (data-school, data-help-name, data-help-url) on the Ask Caravan page,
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
  function mark(id, val) { if (val) S.done[id] = true; else delete S.done[id]; save(); render(); }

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
    '.cvc{background:#fff;border:1px solid #DCE4DF;border-radius:14px;padding:16px 18px;display:flex;flex-direction:column;gap:12px;font-family:Figtree,system-ui,sans-serif;color:#13261F}' +
    '.cvc .top{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px}' +
    '.cvc h2{margin:0;font-family:"Bricolage Grotesque",sans-serif;font-size:18px;font-weight:700}' +
    '.cvc .bar{flex:1 1 160px;height:8px;border-radius:99px;background:#E4EAE6;overflow:hidden}' +
    '.cvc .bar i{display:block;height:100%;background:#0E5A4A;border-radius:99px}' +
    '.cvc .count{font-size:14px;font-weight:600;color:#0E4A3D}' +
    '.cvc button.ghost{min-height:40px;padding:0 12px;border:1px solid #B9C7C0;border-radius:10px;background:#fff;color:#13261F;font:inherit;font-size:14px;font-weight:600;cursor:pointer}' +
    '.cvc .warn,.cvc .bad{padding:10px 12px;border-radius:10px;font-size:14px;line-height:1.45}' +
    '.cvc .warn{background:#FBF1DE;color:#5C3F0B}.cvc .bad{background:#FBE9E3;color:#7A2A12}' +
    '.cvc .note{font-size:13px;color:#4A5F57;line-height:1.45;margin:0}' +
    '.cvc .stage{border:1px solid #E3E9E5;border-radius:12px}' +
    '.cvc .stage>button{width:100%;min-height:44px;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:0 12px;border:0;background:transparent;font:inherit;font-size:15px;font-weight:600;color:#13261F;cursor:pointer;text-align:left}' +
    '.cvc .stage ul{list-style:none;margin:0;padding:0 12px 12px;display:flex;flex-direction:column;gap:8px}' +
    '.cvc li{display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px 10px;font-size:14px;line-height:1.45}' +
    '.cvc li label{display:flex;gap:10px;align-items:flex-start;flex:1 1 260px;cursor:pointer}' +
    '.cvc li input[type=checkbox]{width:20px;height:20px;margin:0;flex:0 0 20px;accent-color:#0E5A4A}' +
    '.cvc li input[type=date]{min-height:36px;padding:0 8px;border:1px solid #B9C7C0;border-radius:8px;font:inherit;font-size:14px}' +
    '.cvc li a{font-size:13px;color:#0E5A4A;font-weight:600}' +
    '.cvc .done span{color:#4A5F57;text-decoration:line-through}' +
    '.cvc .opt{font-size:12px;color:#4A5F57}';

  function render() {
    if (!S.host) return;
    var h = S.host; h.textContent = '';
    h.appendChild(el('style', { text: CSS }));
    var p = progress(), pct = Math.round(100 * p.done / Math.max(p.total, 1));
    var c = el('section', { class: 'cvc', 'aria-labelledby': 'cvc-title' }); h.appendChild(c);
    var bar = el('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(p.total), 'aria-valuenow': String(p.done), 'aria-label': 'Checklist progress' }, [el('i', { style: 'width:' + pct + '%' })]);
    c.appendChild(el('div', { class: 'top' }, [
      el('h2', { id: 'cvc-title', text: 'My arrival checklist' }), bar,
      el('span', { class: 'count', text: p.done + ' of ' + p.total + ' done' }),
      el('button', { type: 'button', class: 'ghost', 'aria-expanded': String(S.open), text: S.open ? 'Hide' : 'Open checklist', onclick: function () { S.open = !S.open; render(); } })
    ]));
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
      box.appendChild(el('button', { type: 'button', 'aria-expanded': String(open), onclick: function () { S.stageOpen = open ? -1 : si; render(); } },
        [el('span', { text: (si + 1) + '. ' + name }), el('span', { class: 'count', text: n + '/' + t + (open ? '  ▲' : '  ▼') })]));
      if (open) box.appendChild(el('ul', null, items.map(function (i) {
        var cb = el('input', { type: 'checkbox', checked: !!S.done[i.id], id: 'cvc-' + i.id });
        cb.addEventListener('change', function (e) { mark(i.id, e.target.checked); });
        var kids = [el('label', { for: 'cvc-' + i.id, class: S.done[i.id] ? 'done' : '' }, [cb, el('span', { text: i.label + (i.optional ? ' ' : '') }), i.optional ? el('span', { class: 'opt', text: '(if it applies)' }) : null])];
        if (i.date) {
          var d = el('input', { type: 'date', value: S.dates[i.date] || '', 'aria-label': i.dateLabel });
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
    if (root !== S.root) { S.root = root; render(); }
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
