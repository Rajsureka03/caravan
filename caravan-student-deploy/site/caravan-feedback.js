/* Caravan: Feedback, everywhere (Nov 8, 2026). Replaces the "Caravan team: assistant feedback" block at the page foot.
   - A Feedback button in the header, next to Messages and the Checklist, opens a slide-over drawer on the right
     over whatever page you're on (same pattern as the Messages drawer: scrim, Esc, focus kept inside, focus returned).
   - Four kinds: Report a bug, Feature idea, AI answer quality, General feedback. The page you're on is filled in
     automatically (and, for AI answers, the last question you asked if Caravan knows it).
   - Saved where the team review already reads: feedback/<your id> (CaravanEngine.feedback). AI answers keep
     rating "up"/"down"; bugs, ideas and general feedback use their kind as the rating.
   - "Your feedback" (caravan-reports.js) lives in the drawer: what you sent and what the team did.
   - Caravan team members get a "Team inbox" tab: the review screen (caravan-review.js) moves into the drawer.
   All text is set with textContent. */
(function () {
  'use strict';
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'value') e.value = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] != null && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  var KINDS = [
    { id: 'bug', label: 'Report a bug', short: 'Bug', lead: 'Something broken or confusing? Tell us what happened.' },
    { id: 'idea', label: 'Feature idea', short: 'Idea', lead: 'What would make Caravan more useful to you?' },
    { id: 'ai', label: 'AI answer quality', short: 'AI answer', lead: 'Was an Ask Caravan answer wrong, missing or hard to follow?' },
    { id: 'general', label: 'General feedback', short: 'General', lead: 'Anything else on your mind about Caravan.' }
  ];
  var REASONS = ['Wrong or out of date', 'Not about my school', 'Missing a step', 'Too long', 'Hard to understand', 'No official source'];
  var S = { open: false, kind: 'bug', f: {}, state: 'form', err: '', team: false, last: null };

  function section() {   // what page the student is on, read from the header's current tab
    var cur = document.querySelector('header nav button[aria-current="page"]');
    var sub = document.querySelector('nav.cv-subnav button[aria-current="page"]');
    var drawer = document.querySelector('.cv-view h1');
    var t = cur ? cur.textContent.replace('▾', '').trim() : document.querySelector('main h1') ? 'My profile' : 'Caravan';
    if (sub) t += ' › ' + sub.textContent.trim();
    if (drawer) t += ' › ' + drawer.textContent.trim() + '’s profile';
    return t;
  }
  function profile() { try { return JSON.parse(localStorage.getItem('caravan.session') || '{}') || {}; } catch (e) { return {}; } }
  function lastQuestion() { try { var a = JSON.parse(localStorage.getItem('caravan.feed.asked') || '[]'); var x = a[a.length - 1]; return x && x.q ? String(x.q) : ''; } catch (e) { return ''; } }

  var CSS = '' +
    '#fbk-btn{position:relative;display:inline-flex;align-items:center;gap:7px;min-height:40px;padding:0 12px;border-radius:10px;font:600 14px var(--fx-body,Figtree,sans-serif);cursor:pointer;border:1px solid #D6CCBD;background:#fff;color:#1E293B;transition:background-color 160ms ease-out,border-color 160ms ease-out,box-shadow 160ms ease-out,transform 160ms ease-out}' +
    '#fbk-btn:active{transform:translateY(1px)}#fbk-btn[aria-expanded=true]{box-shadow:0 0 0 3px var(--accent-soft,rgba(194,65,12,.2))}' +
    '@media (max-width:1499px){#fbk-btn{width:40px;padding:0;justify-content:center}#fbk-btn .lbl{display:none}}' +
    /* "Your feedback" (caravan-reports.js) inside the drawer, in the drawer's own colours */
    '#fbk .cvr{background:var(--fx-card,#fff)!important;border:1px solid var(--n-200,#EAE6DF)!important;box-shadow:none!important;color:var(--n-800,#1E293B)!important;border-radius:14px!important;padding:14px 16px!important}' +
    '#fbk .cvr h2{font:600 16px/1.3 var(--fx-display,sans-serif)!important;color:var(--n-900,#0F2E23)!important}#fbk .cvr p,#fbk .cvr .row,#fbk .cvr .why{color:var(--n-600,#5F5C55)!important}' +
    '#fbk .cvr li{background:var(--n-100,#F4EFE6)!important;border-color:var(--n-200,#EAE6DF)!important}#fbk .cvr .q{color:var(--n-800,#1E293B)!important}' +
    '#fbk .cvr .tog{background:transparent!important;border-color:var(--n-300,#DDD6CA)!important;color:var(--n-800,#1E293B)!important}#fbk .cvr .tag{background:transparent!important;border-color:var(--n-300,#DDD6CA)!important}' +
    '#fbk-scrim{position:fixed;inset:0;z-index:2147480500;background:rgba(7,9,14,.55);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:fbk-fade .2s ease-out both}' +
    '#fbk{position:fixed;top:0;right:0;bottom:0;z-index:2147480600;width:min(460px,100%);display:flex;flex-direction:column;background:var(--fx-canvas,#FAF8F5);color:var(--n-800,#1E293B);border-left:1px solid var(--n-200,#EAE6DF);box-shadow:-24px 0 60px rgba(0,0,0,.35);font-family:var(--fx-body,Figtree,system-ui,sans-serif);animation:fbk-in .26s cubic-bezier(.2,.9,.3,1) both;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}' +
    '#fbk.out{animation:fbk-out .18s ease-in both}#fbk-scrim.out{animation:fbk-fadeout .18s ease-in both}' +
    '@keyframes fbk-in{from{transform:translateX(104%)}to{transform:none}}@keyframes fbk-out{to{transform:translateX(104%)}}@keyframes fbk-fade{from{opacity:0}}@keyframes fbk-fadeout{to{opacity:0}}' +
    '#fbk .hd{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 18px 12px;border-bottom:1px solid var(--n-200,#EAE6DF)}' +
    '#fbk h2{margin:0;font:600 20px/1.2 var(--fx-display,"Bricolage Grotesque",sans-serif);color:var(--n-900,#0F2E23)}' +
    '#fbk .x{min-height:36px;padding:0 12px;border-radius:10px;border:1px solid var(--n-200,#EAE6DF);background:transparent;color:inherit;font:600 14px inherit;cursor:pointer}' +
    '#fbk .bd{flex:1;overflow-y:auto;padding:16px 18px 24px;display:flex;flex-direction:column;gap:16px}' +
    '#fbk .ctx{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:13px;color:var(--n-600,#5F5C55)}' +
    '#fbk .ctx b{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:var(--n-100,#F4EFE6);border:1px solid var(--n-200,#EAE6DF);color:var(--n-800,#1E293B);font-weight:600}' +
    '#fbk .tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}' +
    '#fbk .tabs.t3{grid-template-columns:repeat(3,minmax(0,1fr))}' +
    '#fbk [role=tab]{min-height:44px;padding:8px 10px;border-radius:12px;border:1px solid var(--n-200,#EAE6DF);background:var(--fx-card,#fff);color:var(--n-700,#3F443E);font:600 13.5px/1.25 inherit;cursor:pointer;text-align:left;transition:background-color 160ms ease-out,border-color 160ms ease-out,box-shadow 160ms ease-out}' +
    '#fbk [role=tab]:hover{border-color:var(--n-300,#DDD6CA)}' +
    '#fbk [role=tab][aria-selected=true]{border-color:var(--accent,#C2410C);background:var(--accent-soft,#FDF3E1);color:var(--n-900,#0F2E23);box-shadow:0 0 0 3px var(--accent-soft,rgba(194,65,12,.12))}' +
    '#fbk .lead{margin:0;font-size:14px;line-height:1.5;color:var(--n-600,#5F5C55)}' +
    '#fbk form{display:flex;flex-direction:column;gap:14px}' +
    '#fbk label.fl{display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:600;color:var(--n-800,#1E293B)}#fbk label.fl small{font-weight:400;color:var(--n-600,#5F5C55)}' +
    '#fbk textarea,#fbk input[type=text]{min-height:44px;padding:10px 12px;border-radius:12px;border:1px solid var(--n-300,#DDD6CA);background:var(--fx-card,#fff);color:inherit;font:400 15px/1.45 inherit;resize:vertical}' +
    '#fbk textarea{min-height:96px}' +
    '#fbk fieldset{border:0;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}#fbk legend{padding:0;margin-bottom:6px;font-size:14px;font-weight:600}' +
    '#fbk .seg,#fbk .chips{display:flex;flex-wrap:wrap;gap:8px}' +
    '#fbk .seg button,#fbk .chips button{min-height:36px;padding:0 14px;border-radius:999px;border:1px solid var(--n-300,#DDD6CA);background:transparent;color:var(--n-700,#3F443E);font:600 13px inherit;cursor:pointer;transition:background-color 160ms ease-out,border-color 160ms ease-out}' +
    '#fbk .seg button[aria-pressed=true],#fbk .chips button[aria-pressed=true]{border-color:var(--accent,#C2410C);background:var(--accent-soft,#FDF3E1);color:var(--n-900,#0F2E23)}' +
    '#fbk .ck{display:flex;gap:10px;align-items:flex-start;font-size:14px;line-height:1.4;cursor:pointer}#fbk .ck input{width:18px;height:18px;margin-top:1px;accent-color:var(--accent,#C2410C)}' +
    '#fbk .send{min-height:48px;border-radius:12px;border:0;background:var(--n-900,#0F2E23);color:var(--n-50,#FAF8F5);font:700 15px inherit;cursor:pointer;transition:transform 160ms ease-out,opacity 160ms ease-out,box-shadow 160ms ease-out}' +
    'html[data-tone=dusk] #fbk .send{background:var(--hc-coral);color:var(--hc-on-coral,#07090E)}' +
    '#fbk .send:hover:not(:disabled){box-shadow:0 8px 22px -10px var(--accent,#C2410C)}#fbk .send:active:not(:disabled){transform:translateY(1px)}#fbk .send:disabled{opacity:.5;cursor:not-allowed}' +
    '#fbk .err{padding:10px 12px;border-radius:10px;background:rgba(248,113,113,.14);font-size:14px}' +
    '#fbk .done{display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px;padding:28px 8px 8px}' +
    '#fbk .tick{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;background:var(--accent-soft,#FDF3E1);border:2px solid var(--accent,#C2410C);animation:fbk-pop .5s cubic-bezier(.2,1.4,.4,1) both}' +
    '#fbk .tick svg{width:30px;height:30px;stroke:var(--accent,#C2410C);stroke-dasharray:30;stroke-dashoffset:30;animation:fbk-draw .4s .18s ease-out forwards}' +
    '@keyframes fbk-pop{from{transform:scale(.4);opacity:0}to{transform:none;opacity:1}}@keyframes fbk-draw{to{stroke-dashoffset:0}}' +
    '#fbk .done h3{margin:0;font:600 18px var(--fx-display,sans-serif);color:var(--n-900,#0F2E23)}#fbk .done p{margin:0;font-size:14px;color:var(--n-600,#5F5C55);max-width:34ch}' +
    '#fbk .again{min-height:40px;padding:0 16px;border-radius:10px;border:1px solid var(--n-300,#DDD6CA);background:transparent;color:inherit;font:600 14px inherit;cursor:pointer}' +
    '#fbk .mine{border-top:1px solid var(--n-200,#EAE6DF);padding-top:16px}' +
    '#fbk :focus-visible{outline:2px solid var(--accent,#C2410C);outline-offset:2px}' +
    '@media (prefers-reduced-motion:reduce){#fbk,#fbk-scrim,#fbk .tick,#fbk .tick svg{animation:none!important}#fbk .tick svg{stroke-dashoffset:0}}' +
    /* dark look: header button like the other header tools */
    'html[data-theme=forest] #fbk-btn{background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.14);color:var(--fx-cream,#F7F2E8)}' +
    'html[data-tone=dusk] #fbk-btn{background:var(--hc-card);border-color:var(--hc-line);color:var(--hc-body)}html[data-tone=dusk] #fbk-btn:hover{background:var(--hc-hover)}' +
    '#caravan-team{display:none!important}';
  function css() { if (!document.getElementById('fbk-css')) document.head.appendChild(el('style', { id: 'fbk-css', text: CSS })); }

  // ---------- header button ----------
  var ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M12 8v4M12 14.5v.01"/></svg>';
  function placeButton() {
    var hdr = document.querySelector('header.cv-top'); if (!hdr) return;
    var ck = hdr.querySelector('.caravan-ck-root'), box = ck ? ck.parentElement : hdr.lastElementChild;
    if (!box) return;
    var b = document.getElementById('fbk-btn');
    if (b && b.parentElement === box) return;
    if (b) b.remove();
    b = el('button', { id: 'fbk-btn', type: 'button', 'data-nx-skip': '', 'aria-haspopup': 'dialog', 'aria-expanded': String(S.open), 'aria-label': 'Send feedback', title: 'Send feedback to the Caravan team', onclick: function () { S.open ? close() : open(); } });
    b.innerHTML = ICON; b.appendChild(el('span', { class: 'lbl', text: 'Feedback' }));
    box.insertBefore(b, ck || box.firstChild);
  }

  // ---------- drawer ----------
  var D = null;
  function open(kind, extra) {
    css(); if (D) close(true);
    S.open = true; S.state = 'form'; S.err = '';
    if (kind) S.kind = kind;
    S.f = Object.assign({ contact: true, reasons: {}, severity: '', rating: '' }, extra || {});
    if (S.kind === 'ai' && !S.f.question) S.f.question = lastQuestion();
    S.ctx = section();
    var back = document.activeElement;
    var scrim = el('div', { id: 'fbk-scrim', 'data-nx-skip': '', onclick: function () { close(); } });
    var dlg = el('aside', { id: 'fbk', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fbk-h', 'data-nx-skip': '' });
    document.body.appendChild(scrim); document.body.appendChild(dlg);
    D = { scrim: scrim, dlg: dlg, back: back };
    document.documentElement.classList.add('fx-drawer-open');
    document.addEventListener('keydown', onKey, true);
    var b = document.getElementById('fbk-btn'); if (b) b.setAttribute('aria-expanded', 'true');
    render();
    setTimeout(function () { var t = dlg.querySelector('[role=tab][aria-selected=true]'); if (t) t.focus(); }, 30);
  }
  function close(now) {
    if (!D) return;
    var d = D; D = null; S.open = false;
    document.removeEventListener('keydown', onKey, true);
    document.documentElement.classList.remove('fx-drawer-open');
    var b = document.getElementById('fbk-btn'); if (b) b.setAttribute('aria-expanded', 'false');
    parkTeam();
    var done = function () { d.scrim.remove(); d.dlg.remove(); };
    if (now === true || matchMedia('(prefers-reduced-motion: reduce)').matches) done(); else { d.scrim.classList.add('out'); d.dlg.classList.add('out'); setTimeout(done, 180); }
    var tgt = d.back && document.contains(d.back) ? d.back : document.getElementById('fbk-btn');
    if (tgt && tgt.focus) { try { tgt.focus({ preventScroll: true }); } catch (e) {} }
  }
  function onKey(e) {
    if (!D) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
    if (e.key !== 'Tab') return;
    var fs = [].slice.call(D.dlg.querySelectorAll('button:not([disabled]),a[href],input,textarea,select,[tabindex="0"]')).filter(function (n) { return n.offsetParent !== null; });
    if (!fs.length) return;
    if (!D.dlg.contains(document.activeElement)) { e.preventDefault(); fs[0].focus(); return; }
    if (e.shiftKey && document.activeElement === fs[0]) { e.preventDefault(); fs[fs.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === fs[fs.length - 1]) { e.preventDefault(); fs[0].focus(); }
  }

  // Team inbox: caravan-review.js builds the review screen in #gt-assistant-review and un-hides #caravan-team for team members.
  function teamRoot() { return document.getElementById('gt-assistant-review'); }
  function isTeam() { var t = document.getElementById('caravan-team'); return !!(t && !t.hidden && teamRoot()); }
  function parkTeam() { var r = teamRoot(), home = document.getElementById('caravan-team'); if (r && home && r.parentElement !== home) home.appendChild(r); }
  function parkReports() {
    var r = document.getElementById('caravan-reports-root'), home = document.getElementById('fbk-reports-home');
    if (r && home && r.parentElement !== home) home.appendChild(r);
  }

  function field(label, hint, input) { return el('label', { class: 'fl' }, [el('span', null, [label, hint ? el('small', { text: ' ' + hint }) : null]), input]); }
  function ta(key, ph, req) { return el('textarea', { maxlength: '1500', placeholder: ph, required: req ? true : null, value: S.f[key] || '', oninput: function (e) { S.f[key] = e.target.value; validate(); } }); }
  function seg(key, opts, legend) {
    return el('fieldset', null, [el('legend', { text: legend }), el('div', { class: 'seg' }, opts.map(function (o) {
      return el('button', { type: 'button', 'aria-pressed': String(S.f[key] === o[0]), text: o[1], onclick: function (e) { S.f[key] = S.f[key] === o[0] ? '' : o[0]; [].forEach.call(e.currentTarget.parentElement.children, function (c, i) { c.setAttribute('aria-pressed', String(S.f[key] === opts[i][0])); }); validate(); } });
    }))]);
  }
  function ready() {
    var f = S.f, k = S.kind;
    if (k === 'bug') return !!(f.what || '').trim();
    if (k === 'idea') return !!(f.idea || '').trim();
    if (k === 'ai') return !!f.rating && (f.rating === 'up' || Object.keys(f.reasons).some(function (r) { return f.reasons[r]; }) || !!(f.note || '').trim());
    return !!(f.note || '').trim();
  }
  function validate() { var b = D && D.dlg.querySelector('.send'); if (b) b.disabled = !ready(); }

  function form() {
    var k = S.kind, kids = [];
    if (k === 'bug') {
      kids.push(field('What happened?', '', ta('what', 'e.g. The Connect button on Priya’s card didn’t do anything', true)));
      kids.push(field('What did you expect?', '(optional)', ta('expected', 'e.g. A “Request sent” label')));
      kids.push(seg('severity', [['blocking', 'Blocks me'], ['annoying', 'Annoying'], ['minor', 'Minor']], 'How much does it get in your way?'));
    } else if (k === 'idea') {
      kids.push(field('Your idea', '', ta('idea', 'e.g. Let me filter events by my student orgs', true)));
      kids.push(field('What would it help you do?', '(optional)', ta('why', 'e.g. Find events where I already know people')));
    } else if (k === 'ai') {
      kids.push(field('Which question?', '(optional)', el('input', { type: 'text', maxlength: '300', value: S.f.question || '', placeholder: 'e.g. How do I apply for CPT?', oninput: function (e) { S.f.question = e.target.value; } })));
      kids.push(seg('rating', [['up', 'Helpful'], ['down', 'Not helpful']], 'Was the answer helpful?'));
      kids.push(el('fieldset', null, [el('legend', { text: 'What was wrong? (pick any)' }), el('div', { class: 'chips' }, REASONS.map(function (r) {
        return el('button', { type: 'button', 'aria-pressed': String(!!S.f.reasons[r]), text: r, onclick: function (e) { S.f.reasons[r] = !S.f.reasons[r]; e.currentTarget.setAttribute('aria-pressed', String(S.f.reasons[r])); if (S.f.reasons[r] && !S.f.rating) { S.f.rating = 'down'; render(); } validate(); } });
      }))]));
      kids.push(field('Anything else?', '(optional)', ta('note', 'e.g. The deadline it gave is from last year')));
    } else {
      kids.push(field('Your feedback', '', ta('note', 'Tell us anything: what you like, what’s missing, what to change', true)));
    }
    kids.push(el('label', { class: 'ck' }, [el('input', { type: 'checkbox', checked: S.f.contact ? true : null, onchange: function (e) { S.f.contact = e.target.checked; } }),
      el('span', { text: 'The Caravan team can message me about this' })]));
    if (S.err) kids.push(el('div', { class: 'err', role: 'alert', text: S.err }));
    var send = el('button', { type: 'submit', class: 'send', text: S.state === 'sending' ? 'Sending…' : 'Send feedback', disabled: !ready() || S.state === 'sending' ? true : null });
    kids.push(send);
    return el('form', { novalidate: true, onsubmit: function (e) { e.preventDefault(); submit(); } }, kids);
  }

  function submit() {
    if (!ready() || S.state === 'sending') return;
    var f = S.f, k = S.kind, p = profile();
    var summary = k === 'bug' ? f.what : k === 'idea' ? f.idea : k === 'ai' ? (f.question || 'An Ask Caravan answer') : f.note;
    var details = k === 'bug' ? [f.expected ? 'Expected: ' + f.expected : '', f.severity ? 'Severity: ' + f.severity : ''] : k === 'idea' ? [f.why ? 'Would help: ' + f.why : ''] : k === 'ai' ? [f.note || ''] : [];
    var fb = { id: 'fbk' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind: k, section: S.ctx, q: String(summary || '').trim().slice(0, 600), school: p.school || '', stage: p.segment || '', contact: !!f.contact, severity: f.severity || '', page: location.hash || '' };
    var rating = k === 'ai' ? f.rating : k;
    var reasons = k === 'ai' ? Object.keys(f.reasons).filter(function (r) { return f.reasons[r]; }) : [];
    var note = details.filter(Boolean).join(' · ').slice(0, 1200);
    S.state = 'sending'; S.err = ''; render();
    var E = window.CaravanEngine;
    var p2 = E && E.feedback ? E.feedback(fb, rating, reasons, note) : Promise.resolve(false);
    Promise.resolve(p2).then(function (ok) {
      if (!D) return;
      if (!ok) { S.state = 'form'; S.err = window.CARAVAN_WEBSITE ? 'Feedback isn’t connected on this site yet. Please try again later.' : 'Couldn’t send that. Check your connection and try again.'; render(); return; }
      S.state = 'done'; S.last = KINDS.filter(function (x) { return x.id === k; })[0];
      try { if (window.CaravanReports && window.CaravanReports.refresh) window.CaravanReports.refresh(); } catch (e) {}
      render();
      var a = D.dlg.querySelector('.again'); if (a) a.focus();
    }, function () { if (!D) return; S.state = 'form'; S.err = 'Couldn’t send that. Check your connection and try again.'; render(); });
  }

  function render() {
    if (!D) return;
    var dlg = D.dlg, keep = document.activeElement && dlg.contains(document.activeElement) ? (document.activeElement.getAttribute('data-k') || '') : '';
    parkTeam(); parkReports();
    dlg.textContent = '';
    S.team = isTeam();
    if (S.kind === 'team' && !S.team) S.kind = 'bug';
    dlg.appendChild(el('div', { class: 'hd' }, [el('h2', { id: 'fbk-h', text: S.kind === 'team' ? 'Team inbox' : 'Feedback' }), el('button', { type: 'button', class: 'x', text: 'Close', onclick: function () { close(); } })]));
    var bd = el('div', { class: 'bd' }); dlg.appendChild(bd);
    var tabs = KINDS.map(function (x) { return [x.id, x.label]; }); if (S.team) tabs.push(['team', 'Team inbox']);
    var tl = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Kind of feedback' }, tabs.map(function (t, i) {
      var on = S.kind === t[0];
      return el('button', { type: 'button', role: 'tab', id: 'fbk-t-' + t[0], 'data-k': 'tab-' + t[0], 'aria-selected': String(on), 'aria-controls': 'fbk-p', tabindex: on ? '0' : '-1', text: t[1],
        onclick: function () { if (S.state === 'sending') return; S.kind = t[0]; S.state = 'form'; S.err = ''; if (t[0] === 'ai' && !S.f.question) S.f.question = lastQuestion(); render(); var n = D && D.dlg.querySelector('#fbk-t-' + t[0]); if (n) n.focus(); },
        onkeydown: function (e) { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); var d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1; var n = tabs[(i + d + tabs.length) % tabs.length]; S.kind = n[0]; S.state = 'form'; render(); var b = D && D.dlg.querySelector('#fbk-t-' + n[0]); if (b) b.focus(); } });
    }));
    bd.appendChild(tl);
    var panel = el('div', { id: 'fbk-p', role: 'tabpanel', 'aria-labelledby': 'fbk-t-' + S.kind, style: 'display:flex;flex-direction:column;gap:14px' });
    bd.appendChild(panel);
    if (S.kind === 'team') {
      panel.appendChild(el('p', { class: 'lead', text: 'Answers students flagged, questions Caravan couldn’t answer, and bugs, ideas and general feedback. Only the Caravan team sees this.' }));
      var r = teamRoot(); if (r) panel.appendChild(r);
    } else if (S.state === 'done') {
      panel.appendChild(el('div', { class: 'done', role: 'status' }, [
        (function () { var t = el('div', { class: 'tick', 'aria-hidden': 'true' }); t.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'; return t; })(),
        el('h3', { text: 'Thanks, it’s with the Caravan team' }),
        el('p', { text: (S.last ? S.last.short + ' · ' : '') + 'from ' + S.ctx + '. A person reads every one; you’ll see what they did under Your feedback below.' }),
        el('button', { type: 'button', class: 'again', 'data-k': 'again', text: 'Send more feedback', onclick: function () { S.state = 'form'; S.f = { contact: true, reasons: {}, severity: '', rating: '' }; render(); } })]));
    } else {
      var k = KINDS.filter(function (x) { return x.id === S.kind; })[0];
      panel.appendChild(el('p', { class: 'lead', text: k.lead }));
      panel.appendChild(el('div', { class: 'ctx' }, [el('span', { text: 'About' }), el('b', { text: S.ctx }), el('span', { text: '(added automatically)' })]));
      panel.appendChild(form());
    }
    if (S.kind !== 'team') {
      var mine = el('div', { class: 'mine', id: 'fbk-reports-home' });
      bd.appendChild(mine);
      if (!document.getElementById('caravan-reports-root')) mine.appendChild(el('div', { id: 'caravan-reports-root' }));   // caravan-reports.js fills it
      parkReports();
    }
    if (keep) { var n = dlg.querySelector('[data-k="' + keep + '"]'); if (n) n.focus(); }
  }

  // ---------- wiring ----------
  var pend = false;
  function tick() { pend = false; css(); placeButton(); }
  function start() {
    tick();
    new MutationObserver(function () { if (!pend) { pend = true; setTimeout(tick, 150); } }).observe(document.body, { childList: true, subtree: true });
  }
  window.CaravanFeedback = { open: open, close: close };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
