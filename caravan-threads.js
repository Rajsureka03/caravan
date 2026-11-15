/* Caravan Threads (Nov 12, 2026): Discover → Threads, a per-school question and discussion board (Piazza folders, statuses
   and resolved / endorsed answers + LinkedIn-style discussions), ranked for each student by Caravan.
   Mounts into #caravan-threads-root (data-school, data-major, data-degree, data-grad, data-segment, data-country, data-hobbies).
   Where threads live:
     - Caravan website, signed in: Supabase (supabase/migrations/20261112_threads.sql) through security-definer functions only:
       threads_list, thread_get, thread_create, thread_reply, thread_vote, thread_reply_vote, thread_save, thread_resolve,
       thread_endorse (Caravan team), thread_report, thread_hide. Anonymous posts never send the author to other students.
       Reading needs a school on the profile; posting, replying and voting need a verified school email.
     - claude.ai preview / signed out: posts stay in this browser (localStorage 'caravan.threads.local'), clearly labeled.
   Sample threads (caravan-threads-data.js) are labeled "Sample" and shown until a school has 5 real threads.
   Ranking: a client-side 0-100 relevance score from the profile, the resume profile (caravan_resume_profile_v1), the visa
   timeline (caravan.agent.visa) and the student's interest tags. "For you" hides threads under 50% and says why each is shown.
   With an AI key on the Worker, /api/agent/threads re-ranks a typed request and writes thread summaries (same output shape).
   window.CaravanThreads = { filter(text), open(id), save(id), draft(fields), visible(), tags() } for the Caravan Agent.
   All text is set with textContent. */
(function () {
  'use strict';
  var FOLDERS = [['all', 'All threads', '🗂️'], ['visa', 'Visa & OPT/CPT', '🛂'], ['internships', 'Internships & Referrals', '💼'], ['tech', 'Tech & Design', '💻'],
    ['housing', 'Housing & Roommates', '🏠'], ['campus', 'Campus Life', '🎉'], ['academics', 'Coursework & Academics', '📚']];
  var FLABEL = {}; FOLDERS.forEach(function (f) { FLABEL[f[0]] = f[1]; });
  var STATUS = [['all', 'All'], ['open', 'Unresolved questions'], ['verified', 'Verified / endorsed'], ['mine', 'My threads'], ['saved', 'Saved']];
  var PREF_KEY = 'caravan.threads.prefs', LOCAL_KEY = 'caravan.threads.local', THRESHOLD = 50, SAMPLES_UNTIL = 5;
  var S = { root: null, host: null, mode: 'local', sb: null, real: [], canPost: false, isTeam: false, loaded: false, err: '',
    folder: 'all', status: 'all', ai: true, query: '', nl: null, remote: null, openId: null, detail: null, composing: false, draft: null, busy: '', summary: {}, P: {} };

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === 'text') e.textContent = v; else if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c != null && c !== false) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function prefs() { return load(PREF_KEY, { tags: [], off: [], focus: [], saved: {}, voted: {} }); }
  function setPrefs(p) { save(PREF_KEY, p); }
  function ago(t) { var d = (Date.now() - new Date(t).getTime()) / 60000; return d < 60 ? Math.max(1, Math.round(d)) + 'm' : d < 1440 ? Math.round(d / 60) + 'h' : Math.round(d / 1440) + 'd'; }
  function initials(n) { return String(n || '?').split(/\s+/).map(function (w) { return w[0] || ''; }).join('').slice(0, 2).toUpperCase(); }

  // ---------- who is looking ----------
  function readProfile() {
    var r = S.root, a = function (k) { return (r && r.getAttribute('data-' + k)) || ''; };
    var rp = load('caravan_resume_profile_v1', null), visa = load('caravan.agent.visa', null);
    S.P = { school: a('school'), major: a('major'), degree: a('degree'), grad: a('grad'), segment: a('segment'), country: a('country'),
      hobbies: a('hobbies').split('|').filter(Boolean), resume: rp && rp.resume ? rp.resume : null, visa: visa && visa.input ? visa.input : {} };
  }
  function shortSchool(n) { return String(n || '').replace(/^The /, '').replace(/University of /, 'U of ').replace(/ University$/, '').replace(/Georgia Institute of Technology/, 'Georgia Tech').replace(/Massachusetts Institute of Technology/, 'MIT'); }
  function autoTags() {
    var P = S.P, out = [], y = parseInt(P.grad, 10), now = new Date();
    if (P.school) out.push(shortSchool(P.school));
    if (P.major) out.push(P.major.replace(/Human-Computer Interaction/, 'HCI'));
    if (P.segment === 'current' || P.segment === 'incoming') out.push('F-1 / OPT');
    if (y) { var summer = now.getMonth() >= 7 ? now.getFullYear() + 1 : now.getFullYear(); out.push('Summer ' + Math.min(summer, y)); }
    if (P.segment === 'incoming') out.push('Arrival');
    var R = P.resume; if (R) { (R.tracks || []).slice(0, 2).forEach(function (t) { out.push(t.replace(' & ', ' & ')); }); (R.skills || []).slice(0, 3).forEach(function (s) { out.push(s); }); }
    return out.filter(function (x, i, a) { return x && a.indexOf(x) === i; }).slice(0, 9);
  }
  function tagsAll() { var p = prefs(); return autoTags().concat(p.tags || []).filter(function (x, i, a) { return a.indexOf(x) === i; }); }
  function tagsOn() { var off = prefs().off || []; return tagsAll().filter(function (t) { return off.indexOf(t) < 0; }); }

  // ---------- relevance ----------
  var SYN = { 'f-1 / opt': ['opt', 'cpt', 'f-1', 'i-20', 'visa', 'stem opt', 'h-1b', 'sevis', 'dso'], hci: ['hci', 'ux', 'user research', 'usability', 'design', 'human-computer'],
    'product & design': ['product', 'design', 'ux', 'figma', 'prototype'], 'software engineering': ['software', 'swe', 'coding', 'react', 'python', 'interview'], 'data & ai': ['data', 'machine learning', 'ml', 'analytics', 'python'],
    arrival: ['arrive', 'arrival', 'first month', 'first winter', 'incoming', 'lease', 'orientation'] };
  function words(t) { return String(t || '').toLowerCase().split(/[^a-z0-9+#./-]+/).filter(function (w) { return w.length > 1; }); }
  function tagHit(tag, text) {
    var k = tag.toLowerCase(), list = SYN[k] || [k];
    if (/^summer \d{4}$/.test(k)) list = [k, 'internship', 'intern'];
    return list.some(function (w) { return text.indexOf(w) >= 0; });
  }
  function affinity(f) {
    var P = S.P, seg = P.segment, intl = seg === 'current' || seg === 'incoming', tr = ((P.resume && P.resume.tracks) || []).join(' ') + ' ' + P.major, focus = prefs().focus || [];
    var a = { visa: intl ? 0.85 : 0.4, internships: seg === 'current' ? 0.8 : 0.55, tech: /software|data|design|computer|engineering|hci|human-computer|information/i.test(tr) ? 0.8 : 0.35,
      housing: seg === 'incoming' ? 0.85 : 0.45, campus: seg === 'incoming' ? 0.8 : 0.5, academics: seg === 'current' ? 0.6 : 0.45 }[f] || 0.4;
    if (focus.indexOf(f) >= 0) a = Math.min(1, a + 0.25);
    return a;
  }
  function score(t) {
    var text = (t.title + ' ' + t.body + ' ' + (t.tags || []).join(' ') + ' ' + ((t.answer && t.answer.body) || '')).toLowerCase(), why = [];
    var pts = 12 + 30 * affinity(t.folder);
    var hits = tagsOn().filter(function (g) { return tagHit(g, text); });
    pts += Math.min(36, hits.length * 13);
    if (hits.length) why.push('Matches your ' + hits.slice(0, 2).join(' & ') + ' interests');
    var kw = words(S.P.major).concat(((S.P.resume && S.P.resume.skills) || []).map(function (s) { return s.toLowerCase(); })).filter(function (w) { return w.length > 2 && !/^(and|of|the|science|studies)$/.test(w); });
    var kh = kw.filter(function (w, i, a) { return a.indexOf(w) === i && text.indexOf(w) >= 0; });
    pts += Math.min(14, kh.length * 5); if (kh.length && !hits.length) why.push('Mentions ' + kh.slice(0, 2).join(' & ') + ' from your profile');
    var V = S.P.visa || {}; if (t.folder === 'visa' && (V.program_end_date || V.stage) && /opt|cpt|stem/.test(text)) { pts += 8; why.unshift('Fits your visa timeline'); }
    var days = (Date.now() - new Date(t.created).getTime()) / 864e5; pts += days < 3 ? 8 : days < 7 ? 5 : days < 14 ? 3 : 0;
    if (t.answer && (t.answer.endorsed || t.answer.resolution)) pts += 4;
    if (!why.length) why.push('Popular in ' + FLABEL[t.folder]);
    return { score: Math.max(5, Math.min(99, Math.round(pts))), why: why[0] };
  }

  // ---------- natural-language filter ----------
  var HINT = [[/visa|opt\b|cpt|h-?1b|i-?20|stem|sevis|dso|travel signature|grace/, 'visa'], [/intern|referr|job|interview|career|recruit|offer|sponsor/, 'internships'],
    [/hous|roommate|lease|apartment|sublease|rent|dorm/, 'housing'], [/ux|design|react|code|coding|software|\bml\b|machine learning|data|figma|research/, 'tech'],
    [/class|course|study|exam|professor|credit|grade/, 'academics'], [/friend|club|event|party|lonely|meet people|winter/, 'campus']];
  var STOP = /^(show|me|only|threads?|about|with|and|or|the|a|an|in|my|for|on|of|to|find|any|people|posts?|that|have|are|is|looking|questions?|answers?|verified|unresolved|unanswered|endorsed|saved|field|major|near|campus)$/;
  function parseNL(q) {
    var t = String(q || '').toLowerCase(); if (!t.trim()) return null;
    var n = { text: q, folders: [], status: '', kw: [] };
    HINT.forEach(function (h) { if (h[0].test(t) && n.folders.indexOf(h[1]) < 0) n.folders.push(h[1]); });
    if (/verified|endorsed|answered|resolved answer/.test(t)) n.status = 'verified'; else if (/unresolved|unanswered|open question/.test(t)) n.status = 'open'; else if (/\bsaved\b/.test(t)) n.status = 'saved'; else if (/my threads|i posted/.test(t)) n.status = 'mine';
    if (/my field|my major/.test(t)) n.kw = n.kw.concat(words(S.P.major)).concat((S.P.resume && S.P.resume.tracks || []).map(function (x) { return x.toLowerCase().split(' ')[0]; }));
    n.kw = n.kw.concat(words(t).filter(function (w) { return !STOP.test(w) && !HINT.some(function (h) { return h[0].test(w); }) && w.length > 2; }));
    if (/roommate/.test(t)) n.kw.push('roommate');
    if (/h-?1b/.test(t)) n.kw.push('h-1b'); if (/\bopt\b/.test(t)) n.kw.push('opt'); if (/\bcpt\b/.test(t)) n.kw.push('cpt'); if (/ux research/.test(t)) n.kw.push('ux research');
    n.kw = n.kw.filter(function (w, i, a) { return w && a.indexOf(w) === i; });
    return n;
  }
  function nlOk(t, n) {
    if (!n) return true;
    var text = (t.title + ' ' + t.body + ' ' + (t.tags || []).join(' ')).toLowerCase();
    var fOk = !n.folders.length || n.folders.indexOf(t.folder) >= 0, kOk = !n.kw.length || n.kw.some(function (w) { return text.indexOf(w) >= 0; });
    return (n.folders.length && n.kw.length) ? (fOk || kOk) : (fOk && kOk);   // a topic OR a matching word when both are given
  }

  // ---------- data ----------
  function client() { return window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); }
  function sampleThreads() {
    var p = prefs();
    return (window.CARAVAN_THREAD_SAMPLES || []).map(function (s) {
      var ans = (s.replies || []).filter(function (r) { return r.endorsed || r.resolution; })[0];
      return { id: s.id, sample: true, kind: s.kind, folder: s.folder, title: s.title, body: s.body, tags: s.tags, status: s.status, created: new Date(Date.now() - s.days * 864e5 - 3600e3 * 3).toISOString(),
        anonymous: s.anonymous, author: s.anonymous ? null : s.author, mine: false, helpful: s.helpful + (p.voted[s.id] ? 1 : 0), voted: !!p.voted[s.id], saved: !!p.saved[s.id],
        replies: (s.replies || []).length, answer: ans ? { body: ans.body, endorsed: !!ans.endorsed, resolution: !!ans.resolution, author: ans.author } : null, _replies: s.replies };
    });
  }
  function localThreads() { var p = prefs(); return load(LOCAL_KEY, []).map(function (t) { t.saved = !!p.saved[t.id]; t.mine = true; return t; }); }
  function fromRow(r) {
    return { id: r.id, kind: r.kind, folder: r.folder, title: r.title, body: r.body, tags: r.tags || [], status: r.status, created: r.created_at, anonymous: r.anonymous,
      author: r.author && !r.author.name ? null : r.author, mine: r.mine, helpful: +r.helpful || 0, voted: r.voted, saved: r.saved, replies: +r.replies || 0,
      answer: r.answer ? { body: r.answer.body, endorsed: r.answer.endorsed, resolution: r.answer.resolution, author: r.answer.author && r.answer.author.name ? r.answer.author : null } : null };
  }
  function all() {
    var list = S.mode === 'sb' ? S.real.slice() : localThreads();
    if (S.mode !== 'sb' || S.real.length < SAMPLES_UNTIL) list = list.concat(sampleThreads());
    return list;
  }
  function refresh() {
    var c = client();
    if (!c || !c.auth) { S.mode = 'local'; S.loaded = true; render(); return; }
    c.auth.getSession().then(function (r) {
      if (!r || !r.data || !r.data.session) { S.mode = 'local'; S.loaded = true; render(); return; }
      S.sb = c; S.mode = 'sb';
      return c.rpc('threads_list', { p_limit: 200 }).then(function (res) {
        if (res.error) throw res.error;
        var d = res.data || {}; S.real = (d.threads || []).map(fromRow); S.canPost = !!d.can_post; S.isTeam = !!d.is_team; S.loaded = true; S.err = ''; render();
      });
    }).catch(function (e) { console.error('Caravan Threads: loading failed', e); S.err = 'Threads couldn’t load. Try again in a moment.'; S.loaded = true; render(); });
  }
  function rpc(name, args) { return S.sb.rpc(name, args).then(function (r) { if (r.error) throw r.error; return r.data; }); }
  function friendly(e) { var m = String((e && e.message) || e || ''); return /not_verified/.test(m) ? 'Verify your school email to post, reply or vote.' : /too_many/.test(m) ? 'You’ve posted a lot today. Try again tomorrow.' : /not_signed_in/.test(m) ? 'Log in to take part.' : 'That didn’t go through. Try again.'; }

  // ---------- views of the list ----------
  function visible() {
    var p = prefs();
    var list = all().map(function (t) { var s = score(t); t._score = s.score; t._why = s.why; return t; });
    var n = S.nl;
    list = list.filter(function (t) {
      if (S.folder !== 'all' && t.folder !== S.folder) return false;
      var st = (n && n.status) || S.status;
      if (st === 'open' && !(t.kind === 'question' && t.status !== 'resolved')) return false;
      if (st === 'verified' && !(t.answer && (t.answer.endorsed || t.answer.resolution))) return false;
      if (st === 'mine' && !t.mine) return false;
      if (st === 'saved' && !t.saved) return false;
      return nlOk(t, n);
    });
    if (S.remote && n) { var R = S.remote; list.forEach(function (t) { if (R[t.id]) { t._score = R[t.id].score; t._why = R[t.id].why || t._why; } }); }
    var total = list.length;
    if (S.ai) list = list.filter(function (t) { return t._score >= THRESHOLD; }).sort(function (a, b) { return b._score - a._score || new Date(b.created) - new Date(a.created); });
    else list.sort(function (a, b) { return new Date(b.created) - new Date(a.created); });
    return { list: list, total: total, all: all().length };
  }

  // ---------- styles ----------
  var CSS = '' +
    '.th{display:grid;grid-template-columns:232px minmax(0,1fr);gap:22px;align-items:start;font-family:Figtree,system-ui,sans-serif;color:#1E293B}.th *,.th-detail,.th-detail *{box-sizing:border-box}.th-detail{font-family:Figtree,system-ui,sans-serif;color:#1E293B}' +
    '.th.split{grid-template-columns:232px minmax(0,1fr) minmax(360px,440px)}' +
    '.th-side{position:sticky;top:96px;display:flex;flex-direction:column;gap:18px}.th-side h4{margin:0 0 6px;font-size:11.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#78716C}' +
    '.th-nav{display:flex;flex-direction:column;gap:2px}.th-nav button{display:flex;align-items:center;gap:9px;width:100%;min-height:36px;padding:0 10px;border:0;border-radius:9px;background:transparent;color:#44403C;font:inherit;font-size:14px;font-weight:500;text-align:left;cursor:pointer}' +
    '.th-nav button:hover{background:#F4EEE4}.th-nav button[aria-current=true]{background:#FDF1E7;color:#9A3412;font-weight:700}.th-nav .n{margin-left:auto;font-size:12px;color:#A8A29E;font-weight:600}' +
    '.th-tags{display:flex;flex-wrap:wrap;gap:6px}.th-tag{min-height:28px;padding:0 10px;border-radius:999px;border:1px solid #D6CCBD;background:#fff;color:#44403C;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer}.th-tag[aria-pressed=true]{background:#1E293B;border-color:#1E293B;color:#fff}' +
    '.th-add{display:flex;gap:6px;margin-top:6px}.th-add input{flex:1;min-width:0;height:32px;padding:0 10px;border:1px solid #D6CCBD;border-radius:8px;font:inherit;font-size:13px;background:#fff;color:#1E293B}' +
    '.th-main{display:flex;flex-direction:column;gap:14px;min-width:0}' +
    '.th-ai{display:flex;flex-direction:column;gap:10px;padding:14px 16px;border-radius:16px;background:#fff;border:1px solid #F3D3B5}' +
    '.th-ai-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.th-mark{display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:#C2410C;color:#fff;flex:none}' +
    '.th-seg{display:inline-flex;padding:3px;border-radius:999px;background:#F4EEE4;margin-left:auto}.th-seg button{min-height:30px;padding:0 12px;border:0;border-radius:999px;background:transparent;font:inherit;font-size:13px;font-weight:600;color:#57534E;cursor:pointer}.th-seg button[aria-pressed=true]{background:#1E293B;color:#fff}' +
    '.th-sum{margin:0;font-size:13.5px;line-height:1.5;color:#44403C}.th-ask{display:flex;gap:8px}.th-ask input{flex:1;min-width:0;height:40px;padding:0 14px;border:1px solid #D6CCBD;border-radius:999px;font:inherit;font-size:14px;background:#fff;color:#1E293B}' +
    '.th-chips{display:flex;flex-wrap:wrap;gap:6px}.th-chip{min-height:30px;padding:0 12px;border-radius:999px;border:1px dashed #D6CCBD;background:transparent;color:#57534E;font:inherit;font-size:12.5px;cursor:pointer}.th-chip:hover{border-color:#C2410C;color:#9A3412}' +
    '.th-nlon{display:inline-flex;align-items:center;gap:8px;padding:4px 6px 4px 12px;border-radius:999px;background:#FDF1E7;border:1px solid #FED7AA;font-size:12.5px;font-weight:600;color:#7C2D12}.th-nlon button{border:0;background:#fff;border-radius:999px;min-height:24px;padding:0 9px;font:inherit;font-size:12px;font-weight:700;color:#C2410C;cursor:pointer}' +
    '.th-cal{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:12px;background:#FBF7F0;border:1px solid #EDE4D6}.th-cal p{margin:0;font-size:13.5px;font-weight:600}' +
    '.th-btn{min-height:40px;padding:0 16px;border:0;border-radius:10px;background:#C2410C;color:#fff;font:inherit;font-weight:700;font-size:14px;cursor:pointer}.th-btn[disabled]{opacity:.5;cursor:default}.th-ghost{min-height:36px;padding:0 12px;border:1px solid #D6CCBD;border-radius:9px;background:#fff;color:#44403C;font:inherit;font-weight:600;font-size:13px;cursor:pointer}' +
    '.th-comp{display:flex;flex-direction:column;gap:10px;padding:14px 16px;border-radius:16px;background:#fff;border:1px solid #EDE4D6}.th-start{display:flex;align-items:center;gap:10px;width:100%;min-height:46px;padding:0 14px;border:1px solid #EDE4D6;border-radius:12px;background:#fff;color:#78716C;font:inherit;font-size:14.5px;text-align:left;cursor:pointer}' +
    '.th-f{display:grid;gap:8px}.th-f input,.th-f textarea,.th-f select{width:100%;min-height:40px;padding:8px 12px;border:1px solid #D6CCBD;border-radius:10px;font:inherit;font-size:14px;background:#fff;color:#1E293B}.th-f textarea{min-height:110px;resize:vertical;line-height:1.5}' +
    '.th-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.th-kind{display:inline-flex;padding:3px;border-radius:10px;background:#F4EEE4}.th-kind button{min-height:32px;padding:0 12px;border:0;border-radius:8px;background:transparent;font:inherit;font-size:13px;font-weight:600;color:#57534E;cursor:pointer}.th-kind button[aria-pressed=true]{background:#fff;color:#1E293B;box-shadow:0 1px 2px rgba(0,0,0,.1)}' +
    '.th-anon{display:flex;gap:8px;align-items:flex-start;font-size:12.5px;color:#57534E;line-height:1.45}.th-note{margin:0;font-size:12.5px;color:#78716C}' +
    '.th-card{display:flex;flex-direction:column;gap:8px;padding:16px;border-radius:16px;background:#fff;border:1px solid #EDE4D6;cursor:pointer;transition:border-color 150ms ease-out,box-shadow 150ms ease-out}.th-card:hover{border-color:#D6CCBD;box-shadow:0 6px 18px rgba(120,72,28,.08)}.th-card[aria-current=true]{border-color:#C2410C}' +
    '.th-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12.5px;color:#78716C}.th-av{display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#1E293B;color:#fff;font-size:11px;font-weight:700;flex:none}.th-av.anon{background:#A8A29E}' +
    '.th-meta b{color:#1E293B;font-size:13px}.th-pill{display:inline-flex;align-items:center;min-height:22px;padding:0 8px;border-radius:999px;font-size:11.5px;font-weight:700}' +
    '.th-p-folder{background:#F4EEE4;color:#57534E}.th-p-open{background:#FEF3C7;color:#92400E}.th-p-res{background:#DCFCE7;color:#166534}.th-p-sample{background:#EEF2FF;color:#4338CA}.th-p-match{background:#C2410C;color:#fff}.th-ver{color:#166534;font-weight:700}' +
    '.th-why{font-size:12.5px;color:#9A3412;font-weight:600}.th-t{margin:0;font-size:16.5px;font-weight:700;line-height:1.35;color:#1E293B}.th-b{margin:0;font-size:14px;line-height:1.55;color:#44403C;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
    '.th-ans{padding:10px 12px;border-radius:12px;background:#F0FDF4;border:1px solid #BBF7D0;font-size:13.5px;line-height:1.5;color:#14532D}.th-ans b{display:block;font-size:12px;margin-bottom:2px}' +
    '.th-acts{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.th-act{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 10px;border:1px solid transparent;border-radius:8px;background:transparent;color:#57534E;font:inherit;font-size:13px;font-weight:600;cursor:pointer}.th-act:hover{background:#F4EEE4}.th-act[aria-pressed=true]{color:#C2410C}' +
    '.th-empty{padding:28px;text-align:center;border:1px dashed #D6CCBD;border-radius:16px;color:#57534E;font-size:14.5px;line-height:1.55;background:#fff}' +
    '.th-detail{position:sticky;top:96px;max-height:calc(100vh - 120px);overflow:auto;display:flex;flex-direction:column;gap:12px;padding:18px;border-radius:18px;background:#fff;border:1px solid #EDE4D6}' +
    '.th-dt{margin:0;font-size:20px;font-weight:700;line-height:1.3;color:#1E293B}.th-dbody{margin:0;font-size:14.5px;line-height:1.6;color:#1E293B;white-space:pre-wrap}' +
    '.th-aibox{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:12px;background:#FFFDF9;border:1px solid #F3D3B5}.th-aibox ul{margin:0;padding-left:18px;font-size:13.5px;line-height:1.5}.th-aibox h5{margin:0;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#9A3412}' +
    '.th-reply{display:flex;flex-direction:column;gap:6px;padding:12px;border-radius:12px;border:1px solid #EDE4D6;background:#fff}.th-reply.best{border-color:#86EFAC;background:#F0FDF4}.th-reply.child{margin-left:22px}.th-reply p{margin:0;font-size:14px;line-height:1.55;white-space:pre-wrap}' +
    '.th-x{position:absolute;top:12px;right:12px}.th-scrim{position:fixed;inset:0;z-index:1190;background:rgba(15,23,42,.35)}.th-drawer{position:fixed;top:0;right:0;bottom:0;z-index:1200;width:min(560px,100vw);max-height:none;border-radius:0;overflow:auto}' +
    '.th :is(button,input,textarea,select):focus-visible,.th-detail :is(button,input,textarea,select):focus-visible{outline:2px solid #D97706;outline-offset:2px}' +
    '@media (max-width:1279px){.th.split{grid-template-columns:232px minmax(0,1fr)}}' +
    '@media (max-width:860px){.th,.th.split{grid-template-columns:minmax(0,1fr)}.th-side{position:static;gap:10px}.th-nav{flex-direction:row;overflow-x:auto;scrollbar-width:none;gap:6px}.th-nav button{width:auto;white-space:nowrap;border:1px solid #EDE4D6;border-radius:999px}.th-nav .n{margin-left:4px}.th-side h4{display:none}.th-seg{margin-left:0}}' +
    '@media (prefers-reduced-motion:reduce){.th-card{transition:none}}';

  // ---------- render ----------
  function render() {
    if (!S.host) return;
    readProfile();
    var h = S.host; h.textContent = '';
    if (S.portal) { S.portal.remove(); S.portal = null; }   // the phone/tablet drawer lives on <body>: a transformed page ancestor would trap position:fixed
    h.appendChild(el('style', { text: CSS }));
    var V = visible(), wide = window.innerWidth >= 1280;
    var w = el('div', { class: 'th' + (S.openId && wide ? ' split' : '') });
    w.appendChild(sidebar());
    var main = el('div', { class: 'th-main' });
    main.appendChild(aiBar(V));
    main.appendChild(composer());
    if (!S.loaded) main.appendChild(el('div', { class: 'th-empty', text: 'Loading threads…' }));
    else if (S.err) main.appendChild(el('div', { class: 'th-empty', role: 'alert' }, [S.err, el('div', { style: 'margin-top:10px' }, [el('button', { type: 'button', class: 'th-ghost', text: 'Try again', onclick: refresh })])]));
    else if (!V.list.length) main.appendChild(el('div', { class: 'th-empty' }, [S.ai && V.total ? 'No threads here match you at 50% or more. ' : 'No threads match. ', el('button', { type: 'button', class: 'th-ghost', text: S.ai && V.total ? 'Show all recent threads' : 'Start a thread', onclick: function () { if (S.ai && V.total) { S.ai = false; render(); } else { S.composing = true; render(); } } })]));
    else V.list.forEach(function (t) { main.appendChild(card(t)); });
    w.appendChild(main);
    if (S.openId && wide) w.appendChild(detail(false));
    h.appendChild(w);
    if (S.openId && !wide) { S.portal = el('div', { class: 'th-portal' }, [el('style', { text: CSS }), el('div', { class: 'th-scrim', onclick: closeDetail }), detail(true)]); document.body.appendChild(S.portal); }
  }
  function sidebar() {
    var A = all(), side = el('aside', { class: 'th-side', 'aria-label': 'Thread folders and filters' });
    var nav = el('nav', { class: 'th-nav', 'aria-label': 'Topic folders' });
    FOLDERS.forEach(function (f) {
      var n = f[0] === 'all' ? A.length : A.filter(function (t) { return t.folder === f[0]; }).length;
      nav.appendChild(el('button', { type: 'button', 'aria-current': String(S.folder === f[0]), onclick: function () { S.folder = f[0]; render(); } }, [el('span', { 'aria-hidden': 'true', text: f[2] }), f[1], el('span', { class: 'n', text: String(n) })]));
    });
    side.appendChild(el('div', {}, [el('h4', { text: 'Folders' }), nav]));
    var st = el('nav', { class: 'th-nav', 'aria-label': 'Status' });
    STATUS.forEach(function (s) { st.appendChild(el('button', { type: 'button', 'aria-current': String(S.status === s[0]), onclick: function () { S.status = s[0]; S.nl = null; S.query = ''; render(); } }, [s[1]])); });
    side.appendChild(el('div', {}, [el('h4', { text: 'Status' }), st]));
    var p = prefs(), tg = el('div', { class: 'th-tags', role: 'group', 'aria-label': 'Your interest tags' });
    tagsAll().forEach(function (t) {
      var on = (p.off || []).indexOf(t) < 0;
      tg.appendChild(el('button', { type: 'button', class: 'th-tag', 'aria-pressed': String(on), title: on ? 'Turn off' : 'Turn on', text: t, onclick: function () { var q = prefs(); q.off = q.off || []; var i = q.off.indexOf(t); if (i >= 0) q.off.splice(i, 1); else q.off.push(t); setPrefs(q); render(); } }));
    });
    var add = el('input', { type: 'text', placeholder: 'Add an interest', 'aria-label': 'Add an interest tag', maxlength: '32' });
    var addIt = function () { var v = add.value.trim(); if (!v) return; var q = prefs(); q.tags = (q.tags || []).concat([v]).slice(-12); setPrefs(q); render(); };
    add.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addIt(); } });
    side.appendChild(el('div', {}, [el('h4', { text: 'Your interests' }), tg, el('div', { class: 'th-add' }, [add, el('button', { type: 'button', class: 'th-ghost', text: 'Add', onclick: addIt })])]));
    return side;
  }
  function aiBar(V) {
    var box = el('section', { class: 'th-ai', 'aria-label': 'Caravan curation' });
    var seg = el('div', { class: 'th-seg', role: 'group', 'aria-label': 'Ranking' }, [['ai', 'For you'], ['all', 'All recent']].map(function (o) {
      return el('button', { type: 'button', 'aria-pressed': String((o[0] === 'ai') === S.ai), text: o[1], onclick: function () { S.ai = o[0] === 'ai'; render(); } });
    }));
    box.appendChild(el('div', { class: 'th-ai-top' }, [el('span', { class: 'th-mark', 'aria-hidden': 'true' }, [mark()]), el('b', { text: 'Caravan' }), seg]));
    var where = S.P.school ? shortSchool(S.P.school) : 'your school', on = tagsOn().filter(function (t) { return t !== shortSchool(S.P.school) && t !== String(S.P.major).replace(/Human-Computer Interaction/, 'HCI'); });
    var basis = [S.P.major ? S.P.major.replace(/Human-Computer Interaction/, 'HCI') + (S.P.degree ? ' ' + S.P.degree.replace(/’/g, '\'') : '') + ' profile' : 'profile', (S.P.visa && (S.P.visa.program_end_date || S.P.visa.stage)) ? 'visa timeline' : '', on.length ? on.slice(0, 3).join(', ') + ' interests' : ''].filter(Boolean);
    var sum = S.ai ? 'Caravan narrowed ' + V.total + ' thread' + (V.total === 1 ? '' : 's') + ' at ' + where + ' to ' + V.list.length + ' that match your ' + basis.join(', ').replace(/, ([^,]*)$/, ' and $1') + '.' : 'All ' + V.total + ' threads at ' + where + ', newest first.';
    if (S.mode !== 'sb') sum += ' Preview: your posts stay in this browser.';
    else if (S.real.length < SAMPLES_UNTIL) sum += ' Sample threads are shown until your school has a few of its own.';
    box.appendChild(el('p', { class: 'th-sum', 'aria-live': 'polite', text: sum }));
    var inp = el('input', { type: 'text', placeholder: 'Ask Caravan to filter or find…', 'aria-label': 'Ask Caravan to filter threads', value: S.query });
    var go = function () { applyNL(inp.value); };
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    box.appendChild(el('div', { class: 'th-ask' }, [inp, el('button', { type: 'button', class: 'th-btn', text: 'Filter', onclick: go })]));
    if (S.nl) box.appendChild(el('div', {}, [el('span', { class: 'th-nlon' }, ['Filtered: “' + S.nl.text + '”', el('button', { type: 'button', text: 'Clear', onclick: function () { S.nl = null; S.query = ''; S.remote = null; render(); } })])]));
    else box.appendChild(el('div', { class: 'th-chips' }, ['Only OPT/CPT threads with verified answers', 'Internships & referrals in my field', 'People looking for roommates near campus'].map(function (c) {
      return el('button', { type: 'button', class: 'th-chip', text: c, onclick: function () { applyNL(c); } });
    })));
    if (S.ai && on.length < 3) {   // thin profile: calibrate in one tap
      var focus = prefs().focus || [];
      box.appendChild(el('div', { class: 'th-cal' }, [el('p', { text: 'What should your threads focus on? Pick a couple.' }), el('div', { class: 'th-chips' }, [['visa', 'Visa & OPT'], ['internships', 'Internships'], ['housing', 'Housing'], ['tech', 'Tech & design'], ['campus', 'Making friends'], ['academics', 'Coursework']].map(function (f) {
        var on2 = focus.indexOf(f[0]) >= 0;
        return el('button', { type: 'button', class: 'th-tag', 'aria-pressed': String(on2), text: f[1], onclick: function () { var q = prefs(); q.focus = q.focus || []; var i = q.focus.indexOf(f[0]); if (i >= 0) q.focus.splice(i, 1); else q.focus.push(f[0]); q.tags = (q.tags || []); if (i < 0 && q.tags.indexOf(f[1]) < 0) q.tags.push(f[1]); setPrefs(q); render(); } });
      }))]));
    }
    return box;
  }
  function applyNL(q) {
    S.query = String(q || '').trim(); S.nl = parseNL(S.query); S.ai = true; S.remote = null; render();
    if (!S.nl) return;
    remoteRank(S.query).then(function (r) { if (r && S.nl && S.nl.text === S.query) { S.remote = r; render(); } });
  }
  function mark() { var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '18'); s.setAttribute('height', '18'); var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM5.5 14.5c2.2-3.3 4.4-5 6.5-5s4.3 1.7 6.5 5'); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2'); p.setAttribute('stroke-linecap', 'round'); s.appendChild(p); return s; }

  function composer() {
    var box = el('section', { class: 'th-comp', 'aria-label': 'Start a thread' });
    if (!S.composing) { box.appendChild(el('button', { type: 'button', class: 'th-start', onclick: function () { S.composing = true; render(); } }, [el('span', { 'aria-hidden': 'true', text: '✎' }), 'Ask a question or start a discussion…'])); return box; }
    if (S.mode === 'sb' && !S.canPost) {
      box.appendChild(el('p', { class: 'th-note', text: 'Verify your school email to post, reply and vote. Anyone at your school can already read threads.' }));
      box.appendChild(el('div', { class: 'th-row' }, [el('button', { type: 'button', class: 'th-btn', text: 'Verify my school email', onclick: function () { if (window.CaravanApp) window.CaravanApp.profile(); } }), el('button', { type: 'button', class: 'th-ghost', text: 'Cancel', onclick: function () { S.composing = false; render(); } })]));
      return box;
    }
    var D = S.draft = S.draft || { kind: 'question', folder: S.folder !== 'all' ? S.folder : 'visa', title: '', body: '', tags: '', anon: false };
    var kind = el('div', { class: 'th-kind', role: 'group', 'aria-label': 'Thread type' }, [['question', 'Question'], ['discussion', 'Discussion / resource']].map(function (k) {
      return el('button', { type: 'button', 'aria-pressed': String(D.kind === k[0]), text: k[1], onclick: function () { D.kind = k[0]; render(); } });
    }));
    var folder = el('select', { 'aria-label': 'Folder', onchange: function (e) { D.folder = e.target.value; } }, FOLDERS.slice(1).map(function (f) { var o = el('option', { value: f[0], text: f[1] }); if (D.folder === f[0]) o.selected = true; return o; }));
    var title = el('input', { type: 'text', maxlength: '160', placeholder: D.kind === 'question' ? 'Your question in one line' : 'Title', 'aria-label': 'Title', oninput: function (e) { D.title = e.target.value; } }); title.value = D.title;
    var body = el('textarea', { maxlength: '6000', placeholder: 'Details (optional). Don’t share passport, SEVIS or I-20 numbers.', 'aria-label': 'Details', oninput: function (e) { D.body = e.target.value; } }); body.value = D.body;
    var tags = el('input', { type: 'text', placeholder: 'Tags, comma separated (e.g. OPT, HCI)', 'aria-label': 'Tags', oninput: function (e) { D.tags = e.target.value; } }); tags.value = D.tags;
    var anon = el('input', { type: 'checkbox', id: 'th-anon', onchange: function (e) { D.anon = e.target.checked; } }); anon.checked = D.anon;
    box.appendChild(el('div', { class: 'th-row' }, [kind, folder]));
    box.appendChild(el('div', { class: 'th-f' }, [title, body, tags]));
    box.appendChild(el('label', { class: 'th-anon', for: 'th-anon' }, [anon, el('span', { text: 'Post anonymously. Classmates see “Anonymous · verified student”; the Caravan team can see who posted if it’s reported.' })]));
    var post = el('button', { type: 'button', class: 'th-btn', text: S.busy === 'post' ? 'Posting…' : 'Post', disabled: S.busy === 'post', onclick: function () { createThread(D); } });
    box.appendChild(el('div', { class: 'th-row' }, [post, el('button', { type: 'button', class: 'th-ghost', text: 'Cancel', onclick: function () { S.composing = false; S.draft = null; render(); } }),
      S.mode !== 'sb' ? el('span', { class: 'th-note', text: 'Preview: this post stays in this browser.' }) : null]));
    if (S.cErr) box.appendChild(el('p', { class: 'th-note', role: 'alert', style: 'color:#B91C1C', text: S.cErr }));
    return box;
  }
  function createThread(D) {
    var title = String(D.title || '').trim(); S.cErr = '';
    if (title.length < 5) { S.cErr = 'Add a title of at least 5 characters.'; render(); return; }
    var tags = String(D.tags || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 8);
    if (S.mode !== 'sb') {
      var L = load(LOCAL_KEY, []);
      var t = { id: 'l-' + Date.now().toString(36), kind: D.kind, folder: D.folder, title: title, body: String(D.body || '').trim(), tags: tags, status: 'open', created: new Date().toISOString(), anonymous: !!D.anon,
        author: D.anon ? null : { name: 'You', major: S.P.major, segment: S.P.segment }, mine: true, helpful: 0, voted: false, saved: false, replies: 0, answer: null, _replies: [] };
      L.unshift(t); save(LOCAL_KEY, L.slice(0, 50)); S.composing = false; S.draft = null; openThread(t.id); return;
    }
    S.busy = 'post'; render();
    rpc('thread_create', { p_kind: D.kind, p_folder: D.folder, p_title: title, p_body: String(D.body || '').trim(), p_tags: tags, p_anonymous: !!D.anon }).then(function (id) {
      S.busy = ''; S.composing = false; S.draft = null; refresh(); openThread(id);
    }, function (e) { S.busy = ''; S.cErr = friendly(e); render(); });
  }

  function authorLine(t, small) {
    var anon = !t.author;
    return el('div', { class: 'th-meta' }, [el('span', { class: 'th-av' + (anon ? ' anon' : ''), 'aria-hidden': 'true', text: anon ? '?' : initials(t.author.name) }),
      el('b', { text: anon ? 'Anonymous' : t.author.name }), anon ? el('span', { class: 'th-ver', text: '✓ verified student' }) : el('span', { text: [t.author.major, t.author.segment === 'incoming' ? 'Incoming' : ''].filter(Boolean).join(' · ') }),
      small ? null : el('span', { text: '· ' + ago(t.created) })]);
  }
  function card(t) {
    var c = el('article', { class: 'th-card', tabindex: '0', 'aria-current': String(S.openId === t.id), 'aria-label': t.title, onclick: function (e) { if (e.target.closest('.th-act')) return; openThread(t.id); }, onkeydown: function (e) { if (e.key === 'Enter' && e.target === c) openThread(t.id); } });
    var pills = el('div', { class: 'th-meta' }, [el('span', { class: 'th-pill th-p-folder', text: FLABEL[t.folder] || t.folder }),
      t.kind === 'question' ? el('span', { class: 'th-pill ' + (t.status === 'resolved' ? 'th-p-res' : 'th-p-open'), text: t.status === 'resolved' ? '✓ Resolved' : 'Unresolved' }) : el('span', { class: 'th-pill th-p-folder', text: 'Discussion' }),
      t.sample ? el('span', { class: 'th-pill th-p-sample', text: 'Sample' }) : null,
      S.ai ? el('span', { class: 'th-pill th-p-match', text: t._score + '% match' }) : null]);
    c.appendChild(authorLine(t)); c.appendChild(pills);
    if (S.ai && t._why) c.appendChild(el('span', { class: 'th-why', text: t._why }));
    c.appendChild(el('h3', { class: 'th-t', text: t.title }));
    if (t.body) c.appendChild(el('p', { class: 'th-b', text: t.body }));
    if (t.answer) c.appendChild(el('div', { class: 'th-ans' }, [el('b', { text: t.answer.endorsed ? (t.sample ? '✓ Endorsed answer (sample)' : '✓ Endorsed by the Caravan team') : '✓ Accepted answer' }), t.answer.body.length > 220 ? t.answer.body.slice(0, 220) + '…' : t.answer.body]));
    c.appendChild(el('div', { class: 'th-acts' }, [
      el('button', { type: 'button', class: 'th-act', 'aria-pressed': String(!!t.voted), 'aria-label': 'Helpful (' + t.helpful + ')', onclick: function () { vote(t); } }, ['▲ ', String(t.helpful), ' helpful']),
      el('span', { class: 'th-act', text: '💬 ' + t.replies }),
      el('button', { type: 'button', class: 'th-act', 'aria-pressed': String(!!t.saved), onclick: function () { toggleSave(t); } }, [t.saved ? '★ Saved' : '☆ Save'])]));
    return c;
  }
  function vote(t) {
    if (t.sample || S.mode !== 'sb') { var p = prefs(); p.voted[t.id] = !p.voted[t.id]; setPrefs(p); if (!t.sample) { var L = load(LOCAL_KEY, []); L.forEach(function (x) { if (x.id === t.id) { x.voted = !x.voted; x.helpful += x.voted ? 1 : -1; } }); save(LOCAL_KEY, L); } render(); return; }
    rpc('thread_vote', { p_thread: t.id }).then(function (on) { t.voted = on; t.helpful += on ? 1 : -1; render(); }, function (e) { alertMsg(friendly(e)); });
  }
  function toggleSave(t) {
    if (t.sample || S.mode !== 'sb') { var p = prefs(); p.saved[t.id] = !p.saved[t.id]; if (!p.saved[t.id]) delete p.saved[t.id]; setPrefs(p); render(); return; }
    rpc('thread_save', { p_thread: t.id }).then(function (on) { t.saved = on; render(); }, function (e) { alertMsg(friendly(e)); });
  }
  function alertMsg(m) { S.err2 = m; render(); setTimeout(function () { S.err2 = ''; }, 4000); }

  // ---------- detail ----------
  function openThread(id) {
    S.openId = id; S.detail = null; S.summary[id] = S.summary[id] || null; render();
    var t = all().filter(function (x) { return x.id === id; })[0];
    if (t && (t.sample || S.mode !== 'sb')) { S.detail = Object.assign({}, t, { replyList: (t._replies || []).map(function (r, i) { return Object.assign({ id: t.id + '-r' + i, created: t.created }, r, { author: r.author || null }); }) }); render(); return; }
    rpc('thread_get', { p_id: id }).then(function (d) {
      S.detail = Object.assign(fromRow(Object.assign({}, d, { replies: (d.replies || []).length })), { replyList: (d.replies || []).map(function (r) { return { id: r.id, parent: r.parent_id, body: r.body, created: r.created_at, endorsed: r.endorsed, resolution: r.resolution, mine: r.mine, helpful: +r.helpful || 0, voted: r.voted, author: r.author && r.author.name ? r.author : null }; }), resolved_reply: d.resolved_reply });
      render();
    }, function (e) { S.detail = { error: friendly(e) }; render(); });
  }
  function closeDetail() { S.openId = null; S.detail = null; render(); }
  function detail(drawer) {
    var D = S.detail, box = el('section', { class: 'th-detail' + (drawer ? ' th-drawer' : ''), role: drawer ? 'dialog' : 'region', 'aria-label': 'Thread', 'aria-modal': drawer ? 'true' : null, style: 'position:' + (drawer ? 'fixed' : 'sticky') });
    box.appendChild(el('div', { class: 'th-row', style: 'justify-content:space-between' }, [el('span', { class: 'th-pill th-p-folder', text: D && D.folder ? FLABEL[D.folder] : 'Thread' }), el('button', { type: 'button', class: 'th-ghost', 'aria-label': 'Close thread', text: '✕ Close', onclick: closeDetail })]));
    if (!D) { box.appendChild(el('p', { class: 'th-note', text: 'Loading…' })); return box; }
    if (D.error) { box.appendChild(el('p', { class: 'th-note', role: 'alert', text: D.error })); return box; }
    box.appendChild(authorLine(D));
    box.appendChild(el('div', { class: 'th-meta' }, [D.kind === 'question' ? el('span', { class: 'th-pill ' + (D.status === 'resolved' ? 'th-p-res' : 'th-p-open'), text: D.status === 'resolved' ? '✓ Resolved' : 'Unresolved' }) : null, D.sample ? el('span', { class: 'th-pill th-p-sample', text: 'Sample thread' }) : null]));
    box.appendChild(el('h2', { class: 'th-dt', text: D.title }));
    if (D.body) box.appendChild(el('p', { class: 'th-dbody', text: D.body }));
    if ((D.tags || []).length) box.appendChild(el('div', { class: 'th-tags' }, D.tags.map(function (x) { return el('span', { class: 'th-pill th-p-folder', text: '#' + x }); })));
    box.appendChild(el('div', { class: 'th-acts' }, [
      el('button', { type: 'button', class: 'th-act', 'aria-pressed': String(!!D.voted), onclick: function () { vote(D); openThread(D.id); } }, ['▲ ', String(D.helpful), ' helpful']),
      el('button', { type: 'button', class: 'th-act', 'aria-pressed': String(!!D.saved), onclick: function () { toggleSave(D); D.saved = !D.saved; render(); } }, [D.saved ? '★ Saved' : '☆ Save']),
      D.mine && !D.sample ? el('button', { type: 'button', class: 'th-act', text: 'Delete', onclick: function () { hideThread(D); } }) : null,
      !D.mine && !D.sample && S.mode === 'sb' ? el('button', { type: 'button', class: 'th-act', text: 'Report', onclick: function () { report(D, null); } }) : null]));
    box.appendChild(aiBox(D));
    var reps = D.replyList || [], best = reps.filter(function (r) { return r.endorsed || r.resolution; });
    best.forEach(function (r) { box.appendChild(replyEl(D, r, true)); });
    box.appendChild(el('h4', { style: 'margin:6px 0 0;font-size:13px;color:#78716C', text: reps.length ? reps.length + ' repl' + (reps.length === 1 ? 'y' : 'ies') : 'No replies yet' }));
    reps.filter(function (r) { return best.indexOf(r) < 0; }).forEach(function (r) { box.appendChild(replyEl(D, r, false)); });
    box.appendChild(replyBox(D, null));
    if (S.err2) box.appendChild(el('p', { class: 'th-note', role: 'alert', style: 'color:#B91C1C', text: S.err2 }));
    if (drawer) setTimeout(function () { var b = box.querySelector('button'); if (b && !box.contains(document.activeElement)) b.focus(); }, 30);
    return box;
  }
  function replyEl(D, r, best) {
    var x = el('div', { class: 'th-reply' + (best ? ' best' : '') + (r.parent ? ' child' : '') });
    if (best) x.appendChild(el('b', { style: 'font-size:12px;color:#166534', text: r.endorsed ? (D.sample ? '✓ Endorsed answer (sample)' : '✓ Endorsed by the Caravan team') : '✓ Marked as the answer by the asker' }));
    x.appendChild(authorLine({ author: r.author, created: r.created }, true));
    x.appendChild(el('p', { text: r.body }));
    var acts = el('div', { class: 'th-acts' }, [el('span', { class: 'th-act', text: '▲ ' + (r.helpful || 0) })]);
    if (!D.sample && S.mode === 'sb') {
      acts.textContent = '';
      acts.appendChild(el('button', { type: 'button', class: 'th-act', 'aria-pressed': String(!!r.voted), onclick: function () { rpc('thread_reply_vote', { p_reply: r.id }).then(function () { openThread(D.id); }, function (e) { alertMsg(friendly(e)); }); } }, ['▲ ', String(r.helpful || 0)]));
      if (D.mine && D.kind === 'question' && !r.resolution) acts.appendChild(el('button', { type: 'button', class: 'th-act', text: '✓ Mark as answer', onclick: function () { rpc('thread_resolve', { p_thread: D.id, p_reply: r.id }).then(function () { refresh(); openThread(D.id); }, function (e) { alertMsg(friendly(e)); }); } }));
      if (S.isTeam) acts.appendChild(el('button', { type: 'button', class: 'th-act', text: r.endorsed ? 'Remove endorsement' : 'Endorse', onclick: function () { rpc('thread_endorse', { p_reply: r.id, p_on: !r.endorsed }).then(function () { refresh(); openThread(D.id); }); } }));
      if (!r.mine) acts.appendChild(el('button', { type: 'button', class: 'th-act', text: 'Report', onclick: function () { report(D, r); } }));
      if (!r.parent) acts.appendChild(el('button', { type: 'button', class: 'th-act', text: 'Reply', onclick: function () { S.replyTo = r.id; render(); } }));
    }
    x.appendChild(acts);
    if (S.replyTo === r.id) x.appendChild(replyBox(D, r.id));
    return x;
  }
  function replyBox(D, parent) {
    if (D.sample) return el('p', { class: 'th-note', text: 'This is a sample thread, so replies are off. Start your own thread to ask your school.' });
    if (S.mode === 'sb' && !S.canPost) return el('p', { class: 'th-note', text: 'Verify your school email to reply.' });
    var ta = el('textarea', { placeholder: parent ? 'Reply…' : 'Add a reply…', 'aria-label': 'Reply', maxlength: '4000' });
    var anon = el('input', { type: 'checkbox', id: 'th-ra-' + (parent || 'top') });
    return el('div', { class: 'th-f' }, [ta, el('label', { class: 'th-anon', for: 'th-ra-' + (parent || 'top') }, [anon, el('span', { text: 'Reply anonymously' })]),
      el('div', { class: 'th-row' }, [el('button', { type: 'button', class: 'th-btn', text: 'Reply', onclick: function () { sendReply(D, parent, ta.value, anon.checked); } })])]);
  }
  function sendReply(D, parent, text, anon) {
    text = String(text || '').trim(); if (!text) return;
    if (S.mode !== 'sb') {
      var L = load(LOCAL_KEY, []); L.forEach(function (t) { if (t.id === D.id) { t._replies = (t._replies || []).concat([{ body: text, author: anon ? null : { name: 'You', major: S.P.major }, helpful: 0 }]); t.replies = t._replies.length; } });
      save(LOCAL_KEY, L); S.replyTo = null; openThread(D.id); return;
    }
    rpc('thread_reply', { p_thread: D.id, p_parent: parent, p_body: text, p_anonymous: !!anon }).then(function () { S.replyTo = null; refresh(); openThread(D.id); }, function (e) { alertMsg(friendly(e)); });
  }
  function report(D, r) {
    var why = window.prompt('Why are you reporting this? The Caravan team reviews every report.', '');
    if (why == null) return;
    rpc('thread_report', { p_thread: D.id, p_reply: r ? r.id : null, p_reason: why }).then(function () { alertMsg('Thanks. The Caravan team will take a look.'); }, function (e) { alertMsg(friendly(e)); });
  }
  function hideThread(D) {
    if (!window.confirm('Delete this thread? Replies go with it.')) return;
    if (S.mode !== 'sb') { save(LOCAL_KEY, load(LOCAL_KEY, []).filter(function (t) { return t.id !== D.id; })); closeDetail(); return; }
    rpc('thread_hide', { p_thread: D.id, p_reply: null }).then(function () { closeDetail(); refresh(); }, function (e) { alertMsg(friendly(e)); });
  }

  // ---------- thread summaries ----------
  function aiBox(D) {
    var s = S.summary[D.id], box = el('div', { class: 'th-aibox' });
    box.appendChild(el('div', { class: 'th-row' }, [el('button', { type: 'button', class: 'th-ghost', text: s === 'busy' ? 'Summarizing…' : '✦ Summarize thread', disabled: s === 'busy', onclick: function () { summarize(D); } }),
      el('button', { type: 'button', class: 'th-ghost', text: 'Ask Caravan about this', onclick: function () { if (window.CaravanAgent) window.CaravanAgent.send('About the thread “' + D.title + '”: what should I do next, given my profile?'); } })]));
    if (s && s !== 'busy') {
      box.appendChild(el('h5', { text: 'Key takeaways' })); box.appendChild(el('ul', {}, s.takeaways.map(function (x) { return el('li', { text: x }); })));
      if (s.next.length) { box.appendChild(el('h5', { text: 'Next steps for you' })); box.appendChild(el('ul', {}, s.next.map(function (x) { return el('li', { text: x }); }))); }
      if (D.folder === 'visa') box.appendChild(el('p', { class: 'th-note', text: 'Informational, not legal advice. Confirm critical dates with your DSO.' }));
    }
    return box;
  }
  function firstSentence(t) { var m = String(t || '').match(/^.*?[.!?](\s|$)/); return (m ? m[0] : String(t || '')).trim(); }
  function localSummary(D) {
    var reps = (D.replyList || []).slice().sort(function (a, b) { return (b.endorsed ? 100 : 0) + (b.resolution ? 50 : 0) + (b.helpful || 0) - ((a.endorsed ? 100 : 0) + (a.resolution ? 50 : 0) + (a.helpful || 0)); });
    var take = reps.slice(0, 3).map(function (r) { return firstSentence(r.body); }).filter(Boolean);
    if (!take.length) take = [D.kind === 'question' ? 'No answers yet. You could be the first to reply.' : firstSentence(D.body) || D.title];
    var NEXT = { visa: ['Check the dates on your I-20 and your program end date.', 'Book a quick check with your international office (DSO) before you file anything.'],
      internships: ['Tailor your resume to the role, then ask for a referral.', 'Use the Job board to check the employer’s H-1B filings.'],
      housing: ['Compare places near campus on the Map and Subleases.', 'Never send a deposit before you’ve seen the lease.'],
      tech: ['Add one small project that shows this skill to your portfolio or GitHub.'], campus: ['Pick one club that meets weekly and go twice.'], academics: ['Talk to your advisor before changing your course load.'] };
    return { takeaways: take, next: NEXT[D.folder] || [] };
  }
  function summarize(D) {
    S.summary[D.id] = 'busy'; render();
    remoteSummary(D).then(function (r) { S.summary[D.id] = r || localSummary(D); render(); });
  }

  // ---------- Worker AI (when configured) ----------
  var aiOn = null;
  function aiEnabled() {
    if (!window.CARAVAN_WEBSITE || S.mode !== 'sb') return Promise.resolve(false);
    if (aiOn !== null) return Promise.resolve(aiOn);
    return fetch('/api/agent').then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { aiOn = !!j.enabled; return aiOn; }, function () { aiOn = false; return false; });
  }
  function aiCall(body) {
    return aiEnabled().then(function (on) {
      if (!on) return null;
      return S.sb.auth.getSession().then(function (r) {
        var tok = r && r.data && r.data.session ? r.data.session.access_token : ''; if (!tok) return null;
        return fetch('/api/agent/threads', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify(body) }).then(function (x) { return x.ok ? x.json() : null; });
      });
    }).catch(function () { return null; });
  }
  function profileBrief() { return { school: S.P.school, major: S.P.major, degree: S.P.degree, grad: S.P.grad, segment: S.P.segment, interests: tagsOn(), visa_stage: (S.P.visa || {}).stage || '' }; }
  function remoteRank(q) {
    var list = all().slice(0, 80).map(function (t) { return { id: t.id, folder: t.folder, kind: t.kind, title: t.title, body: String(t.body || '').slice(0, 400), tags: t.tags, status: t.status }; });
    return aiCall({ query: q, profile: profileBrief(), threads: list }).then(function (r) {
      if (!r || !Array.isArray(r.ranked)) return null; var o = {}; r.ranked.forEach(function (x) { if (x && x.id != null && isFinite(x.score)) o[x.id] = { score: Math.round(x.score), why: String(x.why || '') }; }); return o;
    });
  }
  function remoteSummary(D) {
    return aiCall({ summarize: { title: D.title, body: D.body, folder: D.folder, replies: (D.replyList || []).slice(0, 40).map(function (r) { return { body: String(r.body).slice(0, 1200), endorsed: !!r.endorsed, accepted: !!r.resolution, helpful: r.helpful || 0 }; }) }, profile: profileBrief() })
      .then(function (r) { return r && Array.isArray(r.takeaways) ? { takeaways: r.takeaways.slice(0, 5).map(String), next: (r.next_steps || []).slice(0, 4).map(String) } : null; });
  }

  // ---------- mount ----------
  function attach() {
    var root = document.getElementById('caravan-threads-root');
    if (!root) { S.root = null; if (S.portal) { S.portal.remove(); S.portal = null; } return; }
    if (!S.host) S.host = document.createElement('div');
    if (root !== S.root) { S.root = root; S.loaded = false; render(); refresh(); }
    if (S.host.parentNode !== root) root.appendChild(S.host);
  }
  window.addEventListener('resize', function () { if (S.openId && S.root) render(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.openId && S.root && window.innerWidth < 1280) closeDetail(); });
  window.CaravanThreads = {
    filter: function (q) { applyNL(q); return visible().list.length; },
    open: function (id) { openThread(id); },
    save: function (id) { var t = all().filter(function (x) { return x.id === id; })[0]; if (t) toggleSave(t); return !!t; },
    draft: function (f) { f = f || {}; S.composing = true; S.draft = { kind: f.kind === 'discussion' ? 'discussion' : 'question', folder: FLABEL[f.folder] ? f.folder : 'visa', title: f.title || '', body: f.body || '', tags: (f.tags || []).join(', '), anon: !!f.anonymous }; render(); },
    visible: function () { return visible().list.map(function (t) { return { id: t.id, title: t.title, folder: t.folder, status: t.status, score: t._score, why: t._why, sample: !!t.sample }; }); },
    tags: tagsOn, ready: function () { return !!S.root && S.loaded; }
  };
  function boot() { attach(); new MutationObserver(attach).observe(document.body, { childList: true, subtree: true }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
