/* Caravan Agent: tool registry (Nov 12, 2026). Every tool reads or changes the app's real state through the app's own APIs:
     CaravanApp (index.html bridge: state, tabs, a few profile fields), CaravanJobs (My jobs), CaravanEvents (Add to my plans),
     CaravanMarket.draft (opens the real sell / sublease form), CaravanDM (direct messages), CaravanVerify (verification),
     CaravanEngine.context (official-page knowledge base), CaravanVisa (timeline math), CaravanDeals._debug.campusFor (campus).
   window.CaravanAgentTools = { schemas, run(name, input, ctx), view(), profile(), ... }
   ctx (from caravan-agent.js): { card(spec), confirm(spec) -> Promise<{ ok, values }>, upload(kind, reason) }
   run() resolves { result } (a plain object, sent back to the model as the tool result) after rendering any cards.
   Tools that send, publish, submit or change the profile go through ctx.confirm first (Confirm & Execute / Edit).
   Nothing from data is put into markup here: cards are plain data, rendered with textContent by caravan-agent.js. */
(function () {
  'use strict';
  var LS = { visa: 'caravan.agent.visa', mates: 'caravan.agent.roommate', resume: 'caravan.agent.resume', remind: 'caravan.agent.remind' };
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function st() { try { return (window.CaravanApp && window.CaravanApp.state()) || {}; } catch (e) { return {}; } }
  function wait(test, ms) { return new Promise(function (res) { var t0 = Date.now(); (function tick() { var v = test(); if (v || Date.now() - t0 > ms) res(v); else setTimeout(tick, 150); })(); }); }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function words(q) { return String(q || '').toLowerCase().split(/[^a-z0-9+#.]+/).filter(function (w) { return w.length > 1 && !/^(the|and|for|with|near|me|my|a|an|in|at|on|to|of|jobs?|find|show)$/.test(w); }); }

  // ---------- where the student is and who they are ----------
  var VIEWS = { threads: 'Threads', recs: 'People', search: 'People', careers: 'People', feed: 'Feed', events: 'Events', map: 'Map', essentials: 'People', jobs: 'Job board', market: 'Marketplace', sublease: 'Subleases', deals: 'Deals' };
  function view() {
    var s = st();
    if (window.CaravanMessages && window.CaravanMessages.isOpen && window.CaravanMessages.isOpen()) return 'Messages';
    if (s.mode === 'profile') return 'Profile';
    if (/^acad-/.test(s.homeTab || '')) return 'Academics';
    return VIEWS[s.homeTab] || 'Community';
  }
  function profile() {
    var s = st();
    var v = window.CaravanVerify;
    return { first: s.first || '', school: s.school || '', country: s.country || '', major: s.major || '', degree: s.degree || '', gradYear: s.gradYear || '',
      segment: s.segment || '', field: s.field || '', hobbies: s.myHobbies || [], orgs: s.myOrgs || [],
      verification: v && v.status ? v.status() : 'unknown', signedIn: !!(window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client()) };
  }

  // ---------- navigation ----------
  function navigate(viewName) {
    var A = window.CaravanApp, v = String(viewName || '').toLowerCase();
    if (v === 'messages') { var M = window.CaravanMessages; if (M && M.show) M.show('list'); return 'Messages'; }
    if (!A) return '';
    if (v === 'profile') { A.profile(); return 'Profile'; }
    if (v === 'ask') return 'Caravan Agent';   // Nov 12, 2026: Ask Caravan is this assistant now
    var JOBS = { internships: 'internships', fulltime: 'fulltime', 'full-time': 'fulltime', oncampus: 'oncampus', 'on-campus': 'oncampus', myjobs: 'myjobs', 'my-jobs': 'myjobs' };
    if (JOBS[v]) { A.go('jobs', JOBS[v]); return 'Job board'; }
    var tab = { threads: 'threads', people: 'recs', community: 'recs', discover: 'recs', feed: 'feed', events: 'events', map: 'map', explore: 'map', jobs: 'jobs', opportunities: 'jobs', marketplace: 'market', subleases: 'sublease', sublease: 'sublease', deals: 'deals', academics: 'acad-classes' }[v];
    if (!tab) return '';
    A.go(tab); return VIEWS[tab] || 'Academics';
  }

  // ---------- A. visa timeline ----------
  function visaState() { return load(LS.visa, { input: {}, done: {}, remind: {} }); }
  function visaSave(v) {
    save(LS.visa, v);
    try {   // signed in: keep it with the account too (auth user metadata), so it follows the student between devices
      var c = window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client();
      if (c && c.auth) c.auth.getSession().then(function (r) { if (r && r.data && r.data.session) c.auth.updateUser({ data: { visa_timeline: { input: v.input, done: v.done, remind: v.remind } } }); });
    } catch (e) {}
  }
  var VISA_FIELDS = ['program_end_date', 'degree_level', 'stem', 'stage', 'employment_start_date', 'dso_recommendation_date', 'i765_filed_date', 'ead_start_date', 'ead_end_date'];
  function visaRun(input, ctx) {
    var v = visaState();
    if (input.action === 'mark_done' && input.milestone_id) v.done[input.milestone_id] = !v.done[input.milestone_id];
    VISA_FIELDS.forEach(function (k) { if (input[k] != null && input[k] !== '') v.input[k] = input[k]; });
    if (!v.input.degree_level && st().degree) v.input.degree_level = /master/i.test(st().degree) ? "Master's" : /phd|doctor/i.test(st().degree) ? 'PhD' : /under|bachelor/i.test(st().degree) ? 'Undergraduate' : 'Other';
    visaSave(v);
    var t = window.CaravanVisa.build(Object.assign({}, v.input, { done: v.done }));
    ctx.card({ type: 'visa', data: { t: t, remind: v.remind } });
    return { result: { summary: t.summary, missing: t.missing, today: t.today, milestones: t.milestones.map(function (m) { return { id: m.id, title: m.title, status: m.status, start: m.startISO, end: m.endISO, days: m.countdown }; }),
      saved: 'Saved to the student\'s Caravan profile (this device' + (profile().signedIn ? ' and their account' : '') + ').' } };
  }

  // ---------- B. roommates ----------
  var AREAS = ['Near campus', 'Downtown', 'Midtown', 'Old town', 'University district', 'Riverside', 'North side', 'East side', 'West end'];
  function prefsOf(stu) {   // sample students' roommate preferences: seeded from their id (they're made-up profiles)
    var h = hash('mate:' + stu.id), pick = function (a, s) { return a[(h >>> s) % a.length]; };
    var lo = 600 + ((h >>> 3) % 9) * 100;
    var mi = [0.3, 0.5, 0.8, 1.1, 1.4, 1.9, 2.4, 3.1, 4.2][(h >>> 21) % 9];
    return { budget_min: lo, budget_max: lo + 300 + ((h >>> 7) % 4) * 100, move_in: '2027-0' + (1 + (h >>> 9) % 8) + '-' + (h % 2 ? '01' : '15'),
      lease_months: pick([6, 9, 12, 12], 11), sleep: pick(['early', 'late', 'flexible'], 13), cleanliness: pick(['very tidy', 'tidy', 'relaxed'], 15),
      guests: pick(['rarely', 'sometimes', 'often'], 17), vibe: pick(['quiet study', 'balanced', 'social'], 19), diet: pick(['vegetarian', 'cooks a lot', 'no preference', 'halal', 'eats out'], 23),
      smoking: (h >>> 25) % 9 === 0, pets: (h >>> 27) % 5 === 0, area: mi < 1 ? 'Near campus' : pick(AREAS.slice(1), 29), miles: mi };
  }
  var NEED = ['budget_max', 'move_in', 'sleep', 'cleanliness', 'vibe'];
  function mateRun(input, ctx) {
    var p = Object.assign(load(LS.mates, {}), {});
    Object.keys(input).forEach(function (k) { if (input[k] != null && input[k] !== '') p[k] = input[k]; });
    save(LS.mates, p);
    var missing = NEED.filter(function (k) { return p[k] == null || p[k] === ''; });
    var me = st(), list = (window.CaravanSampleStudents ? window.CaravanSampleStudents() : []).filter(function (x) { return x.school === me.school; });
    if (!me.school) return { result: { error: 'no_school', note: 'The student has no school on their profile yet.' } };
    var near = (function () { try { return window.CaravanDeals._debug.campusFor(me.school); } catch (e) { return null; } })();
    var scored = list.map(function (stu) {
      var q = prefsOf(stu), pts = 0, max = 0, shared = [];
      function crit(w, ok, label) { max += w; if (ok) { pts += w; if (label) shared.push(label); } }
      if (p.budget_max) { var lo = Number(p.budget_min) || 0; crit(25, q.budget_min <= p.budget_max && q.budget_max >= lo, 'Budget $' + q.budget_min + '-' + q.budget_max); }
      if (p.move_in) { var d = Math.abs((Date.parse(q.move_in) - Date.parse(p.move_in)) / 864e5); crit(15, d <= 31, 'Moves in ' + q.move_in); }
      if (p.lease_months) crit(5, Math.abs(q.lease_months - p.lease_months) <= 3, q.lease_months + '-month lease');
      if (p.sleep) crit(12, p.sleep === 'flexible' || q.sleep === 'flexible' || q.sleep === p.sleep, q.sleep === 'early' ? 'Early sleeper' : q.sleep === 'late' ? 'Night owl' : 'Flexible schedule');
      if (p.cleanliness) crit(12, q.cleanliness === p.cleanliness || (p.cleanliness !== 'relaxed' && q.cleanliness !== 'relaxed'), q.cleanliness === 'very tidy' ? 'Very tidy' : q.cleanliness === 'tidy' ? 'Tidy' : 'Relaxed about mess');
      if (p.guests) crit(6, q.guests === p.guests, 'Guests ' + q.guests);
      if (p.vibe) crit(10, q.vibe === p.vibe || q.vibe === 'balanced' || p.vibe === 'balanced', q.vibe === 'quiet study' ? 'Quiet, studies at home' : q.vibe === 'social' ? 'Social' : 'Balanced');
      if (p.diet) crit(5, new RegExp(String(p.diet).split(/\W+/)[0] || 'x', 'i').test(q.diet) || q.diet === 'no preference', q.diet);
      if (p.smoking != null) crit(5, !!p.smoking === q.smoking, q.smoking ? 'Smoker' : 'Non-smoker');
      if (p.pets != null) crit(5, !!p.pets === q.pets || (!p.pets && !q.pets), q.pets ? 'Has a pet' : 'No pets');
      if (p.neighborhood) crit(5, /campus/i.test(p.neighborhood) ? q.miles < 1 : new RegExp(String(p.neighborhood).split(/\W+/)[0] || 'x', 'i').test(q.area), q.area);
      var bonus = (stu.country && stu.country === me.country ? 4 : 0) + (stu.major && stu.major === me.major ? 3 : 0);
      if (stu.country && stu.country === me.country) shared.push('Also from ' + stu.country);
      if (stu.major && stu.major === me.major) shared.push('Same major');
      var score = max ? Math.min(99, Math.round(pts / max * 92 + bonus)) : 50 + bonus;
      return { id: String(stu.id), name: stu.name, school: stu.school, type: stu.type, major: stu.major, degree: stu.degree, country: stu.country, score: score, shared: shared.slice(0, 5),
        area: q.area, miles: q.miles, walk: Math.round(q.miles * 20), bike: Math.max(2, Math.round(q.miles * 5)), prefs: q };
    }).sort(function (a, b) { return b.score - a.score; }).slice(0, 5);
    if (scored.length) ctx.card({ type: 'mates', data: { matches: scored, prefs: p, campus: near ? { lat: near[0], lng: near[1], city: near[2] } : null, missing: missing } });
    if (p.has_place) ctx.upload('room_photos', 'Add photos or a floorplan of your room so matches can see it.');
    return { result: { missing: missing, considered: list.length, matches: scored.map(function (m) { return { id: m.id, name: m.name, score: m.score, shared: m.shared, commute: m.miles + ' mi (' + m.walk + ' min walk)' }; }),
      note: 'These are Caravan sample students at the student\'s school; their roommate preferences are sample data.' } };
  }

  // ---------- messages ----------
  function msgRun(input, ctx) {
    var all = window.CaravanSampleStudents ? window.CaravanSampleStudents() : [];
    var to = all.filter(function (x) { return String(x.id) === String(input.to_id); })[0];
    if (!to) return Promise.resolve({ result: { error: 'unknown_student', note: 'No student with that id here. Use find_students or roommate_matcher first.' } });
    return ctx.confirm({ kind: 'message', title: 'Send a message to ' + to.name, fields: [{ key: 'text', label: 'Message', value: String(input.text || ''), multiline: true }], cta: 'Send message' }).then(function (r) {
      if (!r.ok) return { result: { declined: true } };
      window.CaravanDM.post({ id: String(to.id), name: to.name, school: to.school }, r.values.text, { quiet: true });
      ctx.card({ type: 'receipt', data: { text: 'Message sent to ' + to.name + '.', action: 'Open chat', run: 'dm:' + to.id } });
      return { result: { sent: true, to: to.name, text: r.values.text } };
    });
  }
  function findRun(input, ctx) {
    var w = words(input.query), all = window.CaravanSampleStudents ? window.CaravanSampleStudents() : [];
    var hits = all.map(function (x) { var hay = (x.name + ' ' + x.school + ' ' + x.major + ' ' + x.country + ' ' + (x.orgs || []).join(' ')).toLowerCase(); return { x: x, n: w.filter(function (t) { return hay.indexOf(t) >= 0; }).length }; })
      .filter(function (h) { return h.n > 0; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 6).map(function (h) { return h.x; });
    if (hits.length) ctx.card({ type: 'people', data: { people: hits.map(function (x) { return { id: String(x.id), name: x.name, school: x.school, major: x.major, country: x.country, type: x.type }; }) } });
    return { result: { students: hits.map(function (x) { return { id: String(x.id), name: x.name, major: x.major, country: x.country, type: x.type }; }) } };
  }

  // ---------- C. job board ----------
  function boardResume() {   // the Job board's resume-first profile (resume-matcher.js), so students don't upload twice
    var p = window.CaravanResumeMatcher && window.CaravanResumeMatcher.load(); if (!p || !p.resume) return null;
    var R = p.resume; return { name: 'your Job board resume', text: (R.skills || []).join(', ') + '\n' + (R.experience || []).map(function (e) { return e.title + ' ' + e.organization; }).join('\n') };
  }
  function jobTags(j) {
    var t = [];
    if (j.sponsorship === 'yes') t.push('Sponsors visas');
    if (j.h1b && j.h1b.ef) t.push(j.h1b.ef + ' H-1B filings');
    if (j.remote || /remote/i.test(j.workplace || '')) t.push('Remote'); else if (/hybrid/i.test(j.workplace || '')) t.push('Hybrid'); else if (j.workplace) t.push(j.workplace);
    if (j.type) t.push(j.type);
    if (j.source === 'YC' || j.startup) t.push('Startup');
    return t.slice(0, 5);
  }
  function jobRun(input, ctx) {
    return wait(function () { return window.CaravanJobs && window.CaravanJobs.list().length; }, 5000).then(function () {
      var J = window.CaravanJobs, jobs = J ? J.list() : [];
      if (!jobs.length) return { result: { error: 'jobs_not_loaded', note: 'The job board has no jobs loaded yet. Open the Job board and try again.' } };
      var a = input.action;
      if (a === 'save' || a === 'apply') {
        var j = jobs.filter(function (x) { return x.id === input.job_id; })[0];
        if (!j) return { result: { error: 'unknown_job' } };
        if (a === 'save') { J.setStatus(j.id, 'saved'); ctx.card({ type: 'receipt', data: { text: 'Saved “' + j.title + '” at ' + j.company + ' to My jobs.', action: 'Open My jobs', run: 'nav:jobs' } }); return { result: { saved: true } }; }
        return ctx.confirm({ kind: 'apply', title: 'Apply: ' + j.title + ' at ' + j.company, note: 'Caravan opens the official posting so you can submit there, marks the job Applied in My jobs and copies your note to paste in.',
          fields: [{ key: 'note', label: 'Cover note', value: String(input.cover_note || ''), multiline: true }], cta: 'Open posting & mark applied' }).then(function (r) {
          if (!r.ok) return { result: { declined: true } };
          J.setStatus(j.id, 'applied');
          try { if (r.values.note && navigator.clipboard) navigator.clipboard.writeText(r.values.note); } catch (e) {}
          var url = j.apply_url || j.url; if (/^https:\/\//.test(url || '')) window.open(url, '_blank', 'noopener');
          ctx.card({ type: 'receipt', data: { text: 'Marked “' + j.title + '” as Applied' + (r.values.note ? ' and copied your note' : '') + '. The posting opened in a new tab.', action: 'Open My jobs', run: 'nav:jobs' } });
          return { result: { applied: true, opened: url } };
        });
      }
      var w = words(input.query), resume = a === 'match_resume' ? (load(LS.resume, null) || boardResume() || {}) : null;
      if (a === 'match_resume' && !resume.text) { ctx.upload('resume', 'Add your resume (PDF, DOCX or TXT) and I\'ll rank jobs against it.'); return { result: { error: 'no_resume', note: 'Asked the student to upload a resume.' } }; }
      var rw = resume ? words(resume.text).filter(function (x, i, arr) { return arr.indexOf(x) === i; }) : [];
      var me = st(), majorW = words(me.major);
      var res = jobs.filter(function (j) {
        var wa = input.work_auth || 'any';
        if (wa === 'h1b_sponsor' && !(j.sponsorship === 'yes' || (j.h1b && j.h1b.ef))) return false;
        if (wa !== 'any' && wa !== 'h1b_sponsor' && j.sponsorship === 'no') return false;
        var md = input.mode || 'any', wp = (j.workplace || '') + (j.remote ? ' remote' : '');
        if (md === 'remote' && !/remote/i.test(wp)) return false; if (md === 'hybrid' && !/hybrid/i.test(wp)) return false; if (md === 'onsite' && !/on-?site/i.test(wp)) return false;
        var lv = input.level || 'any'; if (lv === 'internship' && !/intern/i.test(j.type || j.title)) return false; if (lv === 'fulltime' && /intern/i.test(j.type || j.title)) return false;
        if (input.startups && !(j.source === 'YC' || j.startup)) return false;
        return true;
      }).map(function (j) {
        var hay = (j.title + ' ' + j.company + ' ' + (j.skills || []).join(' ') + ' ' + (j.category || '') + ' ' + (j.snippet || '')).toLowerCase();
        var q = w.length ? w.filter(function (t) { return hay.indexOf(t) >= 0; }).length / w.length : 0;
        var sk = rw.length ? (j.skills || []).filter(function (s) { return rw.indexOf(String(s).toLowerCase().split(/\s+/)[0]) >= 0 || (resume.text.toLowerCase().indexOf(String(s).toLowerCase()) >= 0); }) : [];
        var m = majorW.filter(function (t) { return hay.indexOf(t) >= 0; }).length ? 0.1 : 0;
        var spon = j.sponsorship === 'yes' || (j.h1b && j.h1b.ef) ? 0.1 : 0;
        var score = (w.length ? q * 0.5 : 0.2) + (rw.length ? Math.min(1, sk.length / Math.max(3, (j.skills || []).length)) * 0.5 : 0.1) + m + spon;
        return { j: j, score: score, skills: sk };
      }).filter(function (x) { return !w.length || x.score > 0.25; }).sort(function (a, b) { return b.score - a.score; }).slice(0, 6);
      var tr = J.tracker();
      ctx.card({ type: 'jobs', data: { jobs: res.map(function (x) { var j = x.j; return { id: j.id, title: j.title, company: j.company, where: (j.locations || [])[0] || (j.remote ? 'Remote' : ''), tags: jobTags(j), match: Math.min(99, Math.round(x.score * 100)), skills: x.skills.slice(0, 4), url: j.apply_url || j.url, status: tr[j.id] ? tr[j.id].status : '' }; }), resume: !!rw.length } });
      return { result: { count: res.length, jobs: res.map(function (x) { return { id: x.j.id, title: x.j.title, company: x.j.company, sponsorship: x.j.sponsorship, h1b_filings: x.j.h1b ? x.j.h1b.ef : null, match: Math.round(x.score * 100), matched_skills: x.skills }; }),
        note: 'Job postings rarely say "OPT" or "CPT": any US job related to the student\'s major can usually be done on OPT/CPT. The filter drops postings that say they don\'t sponsor.' } };
    });
  }

  // ---------- verification ----------
  function verifyRun(input, ctx) {
    var V = window.CaravanVerify, s = st();
    if (!V) return { result: { error: 'unavailable' } };
    var steps = [
      { id: 'email', label: 'Confirm your school email', done: !!s.verified || V.status() === 'approved' },
      { id: 'face', label: 'Add a face photo', done: /pending|approved/.test(V.faceStatus ? String(V.faceStatus()) : '') },
      { id: 'id', label: 'Add a photo of your student ID', done: /pending|approved/.test(V.idStatus ? String(V.idStatus()) : '') }];
    ctx.card({ type: 'verify', data: { status: V.status(), reason: V.reason ? V.reason() : '', steps: steps } });
    if (input.action === 'start' || input.action === 'submit') { if (!steps[1].done) ctx.upload('face_photo', 'A clear photo of your face, for the Caravan team to match with your ID.'); }
    return { result: { status: V.status(), steps: steps, grace: V.inGrace ? V.inGrace() : null } };
  }

  // ---------- profile ----------
  function profileRun(input, ctx) {
    var s = st(), keys = ['major', 'degree', 'gradYear', 'country', 'field', 'hobbies', 'orgs'], map = { hobbies: 'myHobbies', orgs: 'myOrgs' };
    var fields = keys.filter(function (k) { return input[k] != null; }).map(function (k) { var v = input[k]; return { key: k, label: k === 'gradYear' ? 'Graduating year' : k.charAt(0).toUpperCase() + k.slice(1), value: Array.isArray(v) ? v.join(', ') : String(v), was: String((s[map[k] || k] || '')).replace(/,/g, ', ') }; });
    if (!fields.length) return Promise.resolve({ result: { error: 'nothing_to_change' } });
    return ctx.confirm({ kind: 'profile', title: 'Update your profile', fields: fields, cta: 'Save to profile' }).then(function (r) {
      if (!r.ok) return { result: { declined: true } };
      var patch = {}; fields.forEach(function (f) { var v = r.values[f.key]; patch[map[f.key] || f.key] = /hobbies|orgs/.test(f.key) ? String(v).split(/\s*,\s*/).filter(Boolean) : v; });
      var changed = window.CaravanApp.setProfile(patch);
      ctx.card({ type: 'receipt', data: { text: 'Profile updated: ' + changed.join(', ') + '.', action: 'Open profile', run: 'nav:profile' } });
      return { result: { updated: changed } };
    });
  }

  // ---------- marketplace ----------
  function listingRun(input, ctx) {
    var sub = input.category === 'sublease';
    return ctx.confirm({ kind: 'listing', title: sub ? 'Draft a sublease' : 'Draft a Marketplace listing', note: 'This opens the ' + (sub ? 'sublease' : 'sell') + ' form filled in. You add photos' + (sub ? ' and the video tour' : '') + ' there, and the Caravan team reviews it before it goes live.',
      fields: [{ key: 'title', label: 'Title', value: String(input.title || '') }, { key: 'price', label: sub ? 'Monthly rent ($)' : 'Price ($)', value: String(input.price == null ? '' : input.price) }, { key: 'desc', label: 'Description', value: String(input.description || ''), multiline: true }], cta: 'Open the form' }).then(function (r) {
      if (!r.ok) return { result: { declined: true } };
      var d = { kind: sub ? 'sublease' : 'item', title: r.values.title, price: Number(r.values.price) || 0, desc: r.values.desc, category: sub ? '' : (input.category === 'textbook' ? 'textbooks' : '') };
      var out = window.CaravanMarket ? window.CaravanMarket.draft(d) : 'unavailable';
      if (out === 'unverified') return { result: { error: 'not_verified', note: 'Only verified students can post. Offer to start verification.' } };
      navigate(sub ? 'subleases' : 'marketplace');
      if (out === 'queued') setTimeout(function () { if (window.CaravanMarket) window.CaravanMarket.draft(d); }, 600);
      ctx.card({ type: 'receipt', data: { text: 'Opened the ' + (sub ? 'sublease' : 'sell') + ' form with your draft. Add photos and submit it for review.', action: 'Go there', run: 'nav:' + (sub ? 'subleases' : 'marketplace') } });
      return { result: { form_opened: true } };
    });
  }

  // ---------- events ----------
  function eventsRun(input, ctx) {
    var E = window.CaravanEvents;
    return wait(function () { return E && E.list && E.list().length; }, 4000).then(function () {
      var all = E && E.list ? E.list() : [], now = Date.now();
      if (input.action === 'rsvp') {
        var e = all.filter(function (x) { return x.id === input.event_id; })[0];
        if (!e) return { result: { error: 'unknown_event' } };
        E.save(e.id, true);
        ctx.card({ type: 'receipt', data: { text: 'Added “' + e.title + '” to My plans.', action: 'Open Events', run: 'nav:events' } });
        return { result: { saved: true, title: e.title } };
      }
      var w = words(input.query), saved = E && E.saved ? E.saved() : {};
      var hits = all.filter(function (e) { return Date.parse(e.end || e.start) >= now; }).map(function (e) {
        var hay = (e.title + ' ' + (e.description || '') + ' ' + (e.host || '') + ' ' + (e.event_types || []).join(' ') + ' ' + (e.tags || []).join(' ')).toLowerCase();
        return { e: e, n: w.length ? w.filter(function (t) { return hay.indexOf(t) >= 0; }).length : 1 };
      }).filter(function (h) { return h.n > 0; }).sort(function (a, b) { return b.n - a.n || Date.parse(a.e.start) - Date.parse(b.e.start); }).slice(0, 6).map(function (h) { return h.e; });
      ctx.card({ type: 'events', data: { events: hits.map(function (e) { return { id: e.id, title: e.title, start: e.start, venue: e.online ? 'Online' : e.venue || '', host: e.host || '', url: e.url, saved: !!saved[e.id] }; }) } });
      return { result: { count: hits.length, events: hits.map(function (e) { return { id: e.id, title: e.title, start: e.start, venue: e.venue, host: e.host }; }), loaded: all.length } };
    });
  }

  // ---------- map ----------
  function mapRun(input, ctx) {
    navigate('map');
    return wait(function () { return document.getElementById('cv-map-q'); }, 4000).then(function (box) {
      if (box) { box.value = String(input.query || ''); box.dispatchEvent(new Event('input', { bubbles: true })); }
      ctx.card({ type: 'receipt', data: { text: box ? 'Searching the map for “' + input.query + '”.' : 'Opened the map.', action: 'Show map', run: 'nav:map' } });
      return { result: { searched: !!box } };
    });
  }

  // ---------- academics ----------
  function acadRun(input, ctx) {
    var q = String(input.query || '').toLowerCase();
    var tab = /textbook|book/.test(q) ? 'acad-textbooks' : /tutor/.test(q) ? 'acad-tutoring' : /class|course|lecture|homework|study/.test(q) ? 'acad-classes' : 'acad-support';
    var code = /\b([A-Za-z]{2,5})\s?-?(\d{3,4}[A-Za-z]?)\b/.exec(input.query || '');
    window.CaravanApp && window.CaravanApp.go(tab);
    if (code && window.CaravanAcademics && window.CaravanAcademics.openCourse) setTimeout(function () { try { window.CaravanAcademics.openCourse(code[1].toUpperCase() + ' ' + code[2]); } catch (e) {} }, 500);
    var label = { 'acad-textbooks': 'Textbooks', 'acad-tutoring': 'Tutoring', 'acad-classes': 'Class help', 'acad-support': 'Academic support' }[tab];
    ctx.card({ type: 'receipt', data: { text: 'Opened Academics → ' + label + (code ? ' for ' + code[1].toUpperCase() + ' ' + code[2] : '') + '.', action: 'Go there', run: 'go:' + tab } });
    return { result: { opened: label } };
  }

  // ---------- school knowledge base ----------
  function schoolRun(input, ctx) {
    var E = window.CaravanEngine, me = st();
    if (!E || !E.context || !me.school) return { result: { error: 'no_kb', note: 'No official-page guide for this school here; answer from general knowledge and say so.' } };
    return Promise.resolve(E.context(input.question, { sel: me.school, own: me.school })).then(function (chunks) {
      chunks = (chunks || []).slice(0, 5);
      if (chunks.length) ctx.card({ type: 'sources', data: { sources: chunks.map(function (c) { return { title: c.title, url: c.url }; }) } });
      return { result: { sources: chunks.map(function (c) { return { title: c.title, url: c.url, text: String(c.text || '').slice(0, 2400) }; }) } };
    }, function () { return { result: { error: 'kb_failed' } }; });
  }

  // ---------- Threads (caravan-threads.js) ----------
  function threadsRun(input, ctx) {
    navigate('threads');
    return wait(function () { return window.CaravanThreads && window.CaravanThreads.ready(); }, 5000).then(function () {
      var T2 = window.CaravanThreads; if (!T2) return { result: { error: 'threads_unavailable' } };
      var a = input.action;
      if (a === 'open' && input.thread_id) { T2.open(input.thread_id); return { result: { opened: input.thread_id } }; }
      if (a === 'save' && input.thread_id) return { result: { saved: T2.save(input.thread_id) } };
      if (a === 'draft') { T2.draft({ kind: input.kind, folder: input.folder, title: input.title, body: input.body, tags: input.tags || [] }); ctx.card({ type: 'receipt', data: { text: 'Drafted your thread on the Threads page. Check it and press Post.', action: 'Go there', run: 'nav:threads' } }); return { result: { drafted: true, note: 'The student posts it themselves from the composer.' } }; }
      var n = T2.filter(input.query || '');
      return { result: { shown: n, threads: T2.visible().slice(0, 8), note: 'Threads marked sample are Caravan examples, not real posts.' } };
    });
  }

  // ---------- registry ----------
  var RUN = {
    navigate: function (i, ctx) { var n = navigate(i.view); if (n) ctx.card({ type: 'receipt', data: { text: 'Opened ' + n + '.' } }); return { result: { opened: n || null } }; },
    visa_timeline_tracker: visaRun, roommate_matcher: mateRun, send_message: msgRun, find_students: findRun, job_board_assistant: jobRun,
    student_verifier: verifyRun, update_profile: profileRun, create_listing: listingRun, events: eventsRun, map_search: mapRun,
    academics_lookup: acadRun, school_answer: schoolRun, threads: threadsRun,
    request_upload: function (i, ctx) { ctx.upload(i.kind, i.reason || ''); return { result: { shown: true, note: 'The dropzone is in the chat; the student\'s file comes back in their next message.' } }; }
  };
  function run(name, input, ctx) {
    var f = RUN[name];
    if (!f) return Promise.resolve({ result: { error: 'unknown_tool' } });
    try { return Promise.resolve(f(input || {}, ctx)).catch(function (e) { console.error('Caravan Agent tool failed', name, e); return { result: { error: 'tool_failed' } }; }); }
    catch (e) { console.error('Caravan Agent tool failed', name, e); return Promise.resolve({ result: { error: 'tool_failed' } }); }
  }

  // Schemas for the in-preview engine (claude.ai sample). The website's /api/agent keeps its own copy on the server.
  var O = function (props, req) { return { type: 'object', properties: props, required: req || [], additionalProperties: false }; };
  var s = function (d) { return { type: 'string', description: d || '' }; };
  var schemas = [
    { name: 'threads', description: 'Threads (school Q&A and discussions): filter the board with a natural-language request, open or save a thread, or draft a new thread for the student to post.', inputSchema: O({ action: { type: 'string', enum: ['filter', 'open', 'save', 'draft'] }, query: s('For filter'), thread_id: s(), kind: { type: 'string', enum: ['question', 'discussion'] }, folder: { type: 'string', enum: ['visa', 'internships', 'tech', 'housing', 'campus', 'academics'] }, title: s(), body: s(), tags: { type: 'array', items: { type: 'string' } } }, ['action']) },
    { name: 'navigate', description: 'Open a page of the app.', inputSchema: O({ view: { type: 'string', enum: ['people', 'threads', 'feed', 'map', 'events', 'internships', 'fulltime', 'oncampus', 'myjobs', 'marketplace', 'subleases', 'deals', 'academics', 'messages', 'profile'] } }, ['view']) },
    { name: 'visa_timeline_tracker', description: 'Build, update or show the student\'s F-1/CPT/OPT/STEM OPT/H-1B cap-gap timeline (computes windows and countdowns, shows a timeline card, saves it to the profile). Pass only known fields.', inputSchema: O({ action: { type: 'string', enum: ['build', 'update', 'show', 'mark_done'] }, program_end_date: s('YYYY-MM-DD'), degree_level: { type: 'string', enum: ['Undergraduate', "Master's", 'PhD', 'Other'] }, stem: { type: 'boolean' }, stage: { type: 'string', enum: ['studying', 'cpt', 'opt_pending', 'opt_active', 'stem_opt', 'h1b_cap_gap', 'grace_period'] }, employment_start_date: s('YYYY-MM-DD'), dso_recommendation_date: s('YYYY-MM-DD'), i765_filed_date: s('YYYY-MM-DD'), ead_start_date: s('YYYY-MM-DD'), ead_end_date: s('YYYY-MM-DD'), milestone_id: s() }, ['action']) },
    { name: 'roommate_matcher', description: 'Rank compatible roommates at the student\'s school (score, shared traits, commute). Pass only known criteria.', inputSchema: O({ budget_min: { type: 'number' }, budget_max: { type: 'number' }, move_in: s('YYYY-MM-DD'), lease_months: { type: 'number' }, neighborhood: s(), sleep: { type: 'string', enum: ['early', 'late', 'flexible'] }, cleanliness: { type: 'string', enum: ['very tidy', 'tidy', 'relaxed'] }, guests: { type: 'string', enum: ['rarely', 'sometimes', 'often'] }, vibe: { type: 'string', enum: ['quiet study', 'balanced', 'social'] }, diet: s(), smoking: { type: 'boolean' }, pets: { type: 'boolean' }, has_place: { type: 'boolean' } }) },
    { name: 'send_message', description: 'Send a direct message to a student by id (the student previews it first).', inputSchema: O({ to_id: s(), to_name: s(), text: s() }, ['to_id', 'text']) },
    { name: 'find_students', description: 'Search Caravan students by name, major, country or club.', inputSchema: O({ query: s() }, ['query']) },
    { name: 'job_board_assistant', description: 'Search the job board, rank jobs against the uploaded resume, save a job to My jobs, or apply (opens the posting and marks Applied, after a preview).', inputSchema: O({ action: { type: 'string', enum: ['search', 'match_resume', 'save', 'apply'] }, query: s(), work_auth: { type: 'string', enum: ['any', 'opt', 'cpt', 'stem_opt', 'h1b_sponsor', 'f1_friendly'] }, mode: { type: 'string', enum: ['any', 'remote', 'hybrid', 'onsite'] }, level: { type: 'string', enum: ['any', 'internship', 'fulltime'] }, startups: { type: 'boolean' }, job_id: s(), cover_note: s() }, ['action']) },
    { name: 'student_verifier', description: 'Check or start the student\'s verification (school email, face photo, student ID).', inputSchema: O({ action: { type: 'string', enum: ['status', 'start', 'submit'] } }, ['action']) },
    { name: 'update_profile', description: 'Change profile fields (previewed first).', inputSchema: O({ major: s(), degree: s(), gradYear: s(), country: s(), field: s(), hobbies: { type: 'array', items: { type: 'string' } }, orgs: { type: 'array', items: { type: 'string' } } }) },
    { name: 'create_listing', description: 'Draft a Marketplace listing or sublease; opens the real form filled in (previewed first).', inputSchema: O({ title: s(), price: { type: 'number' }, category: { type: 'string', enum: ['item', 'sublease', 'textbook'] }, description: s() }, ['title', 'price', 'category']) },
    { name: 'events', description: 'Find upcoming events at the student\'s school, or add one to My plans.', inputSchema: O({ action: { type: 'string', enum: ['search', 'rsvp'] }, query: s(), event_id: s() }, ['action']) },
    { name: 'map_search', description: 'Search the campus map for a place.', inputSchema: O({ query: s() }, ['query']) },
    { name: 'academics_lookup', description: 'Open academic resources (tutoring, textbooks, class help, support) or a course.', inputSchema: O({ query: s() }, ['query']) },
    { name: 'school_answer', description: 'Get official-page excerpts with links about the student\'s school to answer a question.', inputSchema: O({ question: s() }, ['question']) },
    { name: 'request_upload', description: 'Show an upload dropzone for a document or photo.', inputSchema: O({ kind: { type: 'string', enum: ['i20', 'ead', 'i797c', 'resume', 'student_id', 'face_photo', 'room_photos', 'floorplan', 'profile_photo'] }, reason: s() }, ['kind']) }
  ];

  window.CaravanAgentTools = { schemas: schemas, run: run, view: view, profile: profile, navigate: navigate, visaState: visaState, visaSave: visaSave, prefsOf: prefsOf,
    mates: function () { return load(LS.mates, {}); }, saveResume: function (r) { save(LS.resume, r); }, resume: function () { return load(LS.resume, null) || boardResume(); }, NEED: NEED };
})();
