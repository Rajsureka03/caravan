/* Caravan: "Your suggestions" under Ask Caravan.
   Shows a student every answer they flagged and every question Caravan couldn't answer, with what a person on the
   Caravan team did about it (from the same records the team review screen updates: feedback/<id>, gaps/<id>).
   Mounts into #caravan-reports-root. Read-only; all text is set with textContent. */
(function () {
  'use strict';
  var S = { host: null, root: null, fb: [], gaps: [], open: false, ready: false, unsubs: [] };
  var STATUS = {
    fb: {
      'new': ['Waiting for a person', 'Someone on the Caravan team will read this and fix the answer for every student.', 'wait'],
      fixed: ['Fixed', 'The Caravan team checked the official page and updated this answer for everyone.', 'done'],
      dismissed: ['Reviewed', 'The Caravan team read this and decided the answer can stay as it is.', 'seen']
    },
    other: {   // bugs, ideas and general feedback from the Feedback drawer (caravan-feedback.js)
      'new': ['Waiting for a person', 'Someone on the Caravan team will read this.', 'wait'],
      fixed: ['Done', 'The Caravan team acted on this. Thank you.', 'done'],
      dismissed: ['Reviewed', 'The Caravan team read this. Thank you, it helps.', 'seen']
    },
    gap: {
      'new': ['Passed to the team', 'Caravan didn’t have this yet, so it went to a person to look up.', 'wait'],
      researched: ['Looked into', 'The Caravan team researched this. Ask again to see what’s new.', 'done']
    }
  };
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] != null && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function when(ts) { return ts ? new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' }) : ''; }
  var CSS = '' +
    '.cvr{display:flex;flex-direction:column;gap:12px;padding:16px 18px;border-radius:18px;background:#fff;border:1px solid #EDE4D6;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07);font-family:Figtree,system-ui,sans-serif;color:#1E293B}' +
    '.cvr .hd{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}' +
    '.cvr h2{margin:0;font-family:Newsreader,Georgia,serif;font-weight:600;font-size:20px}' +
    '.cvr p{margin:0;font-size:14px;line-height:1.55;color:#57534E}' +
    '.cvr .tog{min-height:36px;padding:0 12px;border:1px solid #E7DCCB;border-radius:999px;background:#FBF7F0;color:#9A3412;font:inherit;font-size:13px;font-weight:600;cursor:pointer}' +
    '.cvr ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}' +
    '.cvr li{display:flex;flex-direction:column;gap:6px;padding:12px 14px;border-radius:14px;background:#FBF7F0;border:1px solid #F0E6D6}' +
    '.cvr .q{font-size:15px;font-weight:600;line-height:1.4}' +
    '.cvr .row{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;font-size:13px;color:#57534E}' +
    '.cvr .st{display:inline-flex;align-items:center;gap:6px;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:700}' +
    '.cvr .st.wait{background:#FEF3C7;color:#92400E}.cvr .st.done{background:#ECFDF5;color:#065F46}.cvr .st.seen{background:#F1F5F9;color:#334155}' +
    '.cvr .st:before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}' +
    '.cvr .why{font-size:13.5px;line-height:1.5;color:#44403C}' +
    '.cvr .tag{padding:1px 8px;border-radius:999px;background:#fff;border:1px solid #EDE4D6;font-size:12px}' +
    '.cvr button:focus-visible{outline:3px solid #D97706;outline-offset:2px}';
  function items() {
    var a = S.fb.filter(function (f) { return f.rating === 'down'; }).map(function (f) { return { kind: 'fb', q: f.q, ts: f.ts, status: f.status || 'new', reasons: f.reasons || [], note: f.note || '', school: f.schoolName || '' }; })
      .concat(S.fb.filter(function (f) { return ['bug', 'idea', 'general'].indexOf(f.rating) >= 0; }).map(function (f) { return { kind: 'other', q: f.q, ts: f.ts, status: f.status || 'new', reasons: [({ bug: 'Bug', idea: 'Idea', general: 'General' })[f.rating]].concat(f.section ? [f.section] : []), note: f.note || '', school: '' }; }))
      .concat(S.gaps.map(function (g) { return { kind: 'gap', q: g.q, ts: g.ts, status: g.status || 'new', reasons: [], note: '', school: g.schoolName || '' }; }));
    return a.sort(function (x, y) { return (y.ts || 0) - (x.ts || 0); });
  }
  function render() {
    if (!S.host) return;
    if (!document.getElementById('cvr-css')) document.head.appendChild(el('style', { id: 'cvr-css', text: CSS }));
    S.host.textContent = '';
    var list = items();
    if (!S.ready || !list.length) return;   // nothing to show until the student has flagged something
    var open = list.filter(function (x) { return x.status === 'new'; }).length;
    var box = el('section', { class: 'cvr', 'aria-labelledby': 'cvr-h' });
    box.appendChild(el('div', { class: 'hd' }, [
      el('h2', { id: 'cvr-h', text: 'Your feedback' }),
      el('button', { type: 'button', class: 'tog', 'aria-expanded': String(S.open), 'aria-controls': 'cvr-list', text: S.open ? 'Hide' : 'Show ' + list.length,
        onclick: function () { S.open = !S.open; render(); } })]));
    box.appendChild(el('p', { text: open ? open + (open === 1 ? ' is' : ' are') + ' with the Caravan team now. You’ll see here when a person has looked at ' + (open === 1 ? 'it' : 'them') + '.'
      : 'A person on the Caravan team has looked at everything you sent. Thank you, it helps every student who asks next.' }));
    if (S.open) {
      box.appendChild(el('ul', { id: 'cvr-list' }, list.slice(0, 12).map(function (x) {
        var st = (STATUS[x.kind] || {})[x.status] || STATUS[x.kind]['new'];
        return el('li', null, [
          el('span', { class: 'q', text: '“' + x.q + '”' }),
          el('div', { class: 'row' }, [el('span', { class: 'st ' + st[2], text: st[0] }), x.school ? el('span', { text: x.school }) : null, el('span', { text: when(x.ts) })]
            .concat(x.reasons.map(function (r) { return el('span', { class: 'tag', text: r }); }))),
          el('span', { class: 'why', text: st[1] }),
          x.note ? el('span', { class: 'why', text: 'Your note: “' + x.note + '”' }) : null]);
      })));
    }
    S.host.appendChild(box);
  }
  function connect() {
    if (!window.claude || !window.claude.use) return;
    Promise.all([window.claude.use('db'), window.claude.use('user')]).then(function (r) {
      var db = r[0], user = r[1]; if (!db || !user || !user.id) return;
      return user.id().then(function (uid) {
        if (!uid) return;
        S.unsubs.forEach(function (u) { try { u(); } catch (e) {} });
        var pick = function (snap) { var d = snap && snap.exists ? snap.data() || {} : {}; return Array.isArray(d.items) ? JSON.parse(JSON.stringify(d.items)) : []; };
        S.unsubs = [
          db.doc('feedback/' + uid).onSnapshot(function (s) { S.fb = pick(s); S.ready = true; render(); }, function () {}),
          db.doc('gaps/' + uid).onSnapshot(function (s) { S.gaps = pick(s); S.ready = true; render(); }, function () {})
        ];
      });
    }).catch(function () {});
  }
  function attach() {
    var root = document.getElementById('caravan-reports-root');
    if (!root) { S.root = null; return; }
    if (!S.host) S.host = document.createElement('div');
    if (root !== S.root) { S.root = root; render(); }
    if (S.host.parentNode !== root) root.appendChild(S.host);
  }
  function boot() {
    attach(); connect();
    new MutationObserver(attach).observe(document.body, { childList: true, subtree: true });
  }
  window.CaravanReports = { refresh: function () { render(); } };   // snapshots keep it live; this just repaints
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
