/* Caravan: academic counselors and tutors for prospective students.
   Mounts into #caravan-counselors-root:
   - data-show="1" (prospective students, My profile): "Counselors & tutors" — find verified counselors and tutors by the help
     they give (Academic support · SAT / ACT prep · College prep · Essay writing), add them, message them, book a session with
     their own booking link, keep "My college list" and share it with a counselor.
   - data-role="advisor" (accounts that signed up as "Counselor or tutor"): their dashboard — create/edit their profile, see
     its review status, and (website) the students who added them and the college lists they shared.
   Students never see an apply form. The Caravan team verifies every profile (team tools appear for the team).
   Data: claude.ai preview: counselors/<id> (listed, team writes), counselorapps/<user> (profiles under review), mycounselors/<user>.
         Website: Supabase counselors.sql (counselors, my_counselors, college_lists + RPCs; profiles.segment 'advisor').
   All text is set with textContent; links are https only. */
(function () {
  'use strict';
  // What prospective students can get help with. Each counselor or tutor picks the specialties they cover.
  var CATS = [
    { id: 'academic', label: 'Academic support', specs: ['Math', 'Science', 'English', 'AP / IB subjects', 'Study skills'] },
    { id: 'tests', label: 'SAT / ACT prep', specs: ['SAT', 'ACT', 'TOEFL', 'IELTS', 'Duolingo English Test', 'GRE', 'GMAT'] },
    { id: 'college', label: 'College prep', specs: ['Choosing colleges', 'Undergraduate admissions', 'Graduate admissions', 'MBA admissions', 'Scholarships & financial aid', 'Student visa (F-1) preparation', 'Community college & transfer'] },
    { id: 'essays', label: 'Essay writing', specs: ['College application essays', 'Personal statements', 'Scholarship essays'] }];
  var ALLSPECS = CATS.reduce(function (a, c) { return a.concat(c.specs); }, []);
  var KIND = { counselor: { one: 'counselor', badge: '✓ Verified counselor' }, tutor: { one: 'tutor', badge: '✓ Verified tutor' } };
  function catOf(id) { return CATS.filter(function (c) { return c.id === id; })[0] || null; }
  function specsFor(cat) { var c = catOf(cat); return c ? c.specs : ALLSPECS; }
  var S = { root: null, host: null, show: false, mode: '', db: null, sb: null, uid: '', canEdit: false, loaded: false, list: [], mine: { saved: {}, colleges: [], shared: {} }, apps: [], myApp: null,
    q: '', spec: '', cat: '', role: '', students: [], mineOnly: false, fromMyCountry: true, msg: '', err: '', form: null, busy: false, open: null, gen: 0, unsubs: [], newCollege: '' };
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (k === 'text') e.textContent = v; else if (k === 'value') e.value = v; else if (k === 'checked') e.checked = !!v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function attr(k) { return S.root ? (S.root.getAttribute('data-' + k) || '').trim() : ''; }
  function auth() { return window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); }
  function https(u) { u = String(u || '').trim(); return /^https:\/\/[^\s]+\.[^\s]+/.test(u) ? u.slice(0, 300) : ''; }
  function arr(v, n) { return (Array.isArray(v) ? v : String(v || '').split(/[,;]\s*/)).map(function (x) { return String(x).trim(); }).filter(Boolean).slice(0, n || 12); }
  function norm(x, id) {
    x = x || {};
    return { id: String(x.id || x.user_id || id || ''), uid: x.uid || x.user_id || '', name: String(x.name || '').slice(0, 80), title: String(x.title || '').slice(0, 80), org: String(x.org || x.organization || '').slice(0, 120),
      specs: arr(x.specs || x.specialties, 8), countries: arr(x.countries, 20), languages: arr(x.languages, 10), booking: https(x.booking || x.booking_url), website: https(x.website),
      kind: x.kind === 'tutor' ? 'tutor' : 'counselor', format: ['online', 'in-person', 'both'].indexOf(x.format || x.session_format) >= 0 ? (x.format || x.session_format) : '', fee: ['free', 'paid', 'varies'].indexOf(x.fee) >= 0 ? x.fee : 'varies', bio: String(x.bio || '').slice(0, 800), credentials: String(x.credentials || '').slice(0, 300), status: x.status || 'verified' };
  }
  // Team-only layout preview before real counselors are verified (never stored, never shown to students).
  var SAMPLES = [
    { id: 'sample-1', name: 'Sample Counselor A', title: 'International Admissions Counselor', org: 'Example University (sample)', specs: ['Undergraduate admissions', 'Scholarships & financial aid'], countries: ['India', 'Nepal', 'Bangladesh'], languages: ['English', 'Hindi'], fee: 'free', bio: 'SAMPLE PROFILE for previewing the layout. Not a real person.', booking: 'https://calendly.com', website: 'https://example.com' },
    { id: 'sample-2', name: 'Sample Counselor B', title: 'Independent College Counselor', org: 'Example Counseling (sample)', specs: ['Graduate admissions', 'STEM programs', 'Essays & applications'], countries: ['All countries'], languages: ['English', 'Spanish'], fee: 'paid', bio: 'SAMPLE PROFILE for previewing the layout. Not a real person.', booking: '', website: 'https://example.com' },
    { id: 'sample-3', kind: 'tutor', name: 'Sample Tutor C', title: 'SAT & TOEFL Tutor', org: 'Independent (sample)', specs: ['SAT', 'TOEFL', 'Math'], countries: ['All countries'], languages: ['English', 'Mandarin'], fee: 'paid', format: 'online', bio: 'SAMPLE PROFILE for previewing the layout. Not a real person.', booking: 'https://calendly.com', website: 'https://example.com' }].map(function (x) { return norm(x); });
  var FEE = { free: 'Free', paid: 'Paid (fees set by the counselor)', varies: 'Free and paid options' };

  // ---------- data ----------
  function stop() { S.unsubs.forEach(function (u) { try { u(); } catch (e) {} }); S.unsubs = []; }
  // Website: the Supabase client is created a moment after this script runs (supabase-js loads from a CDN). Wait for it
  // (up to 8 s) instead of falling back to the preview database, which is empty on the website.
  function sbReady() {
    return new Promise(function (res) { var n = 0, t = setInterval(function () { var c = window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); if (c || ++n > 53) { clearInterval(t); res(c || null); } }, 150); });
  }
  function load() {
    if (window.CARAVAN_WEBSITE === true && !(window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client()) && !S.sbWaited) { S.sbWaited = true; S.loaded = false; render(); sbReady().then(function () { load(); }); return; }
    var gen = ++S.gen; stop(); S.loaded = false; render();
    var sb = auth();
    var preview = function () { return connectDb(gen); };
    if (!sb || window.CARAVAN_WEBSITE !== true) { preview(); return; }
    sb.auth.getSession().then(function (r) {
      var ses = r && r.data && r.data.session;
      if (!ses) { S.loaded = true; S.mode = 'none'; render(); return; }
      S.sb = sb; S.uid = ses.user.id; S.mode = 'sb';
      return sbRefresh(gen);
    }).catch(function () { S.loaded = true; S.mode = 'none'; render(); });
  }
  function sbRefresh(gen) {
    var sb = S.sb;
    return Promise.all([
      sb.from('counselors').select('user_id, name, title, organization, website, booking_url, credentials, specialties, countries, languages, fee, kind, session_format, bio, status, created_at').eq('status', 'verified').order('created_at', { ascending: false }).limit(300),
      sb.from('my_counselors').select('counselor_id, added_at, shared_at'),
      sb.from('college_lists').select('colleges').maybeSingle(),
      sb.from('counselors').select('user_id, name, title, organization, website, booking_url, credentials, specialties, countries, languages, fee, kind, session_format, bio, status, created_at').eq('user_id', S.uid).maybeSingle(),
      sb.rpc('counselor_is_team')]).then(function (r) {
      if (gen != null && gen !== S.gen) return;
      if (r[0].error && /counselors|schema cache|relation/.test(r[0].error.message || '')) { S.loaded = true; S.mode = 'setup'; render(); return; }
      S.list = (r[0].data || []).map(function (x) { return norm(x); });
      var saved = {}, shared = {}; (r[1].data || []).forEach(function (x) { saved[x.counselor_id] = x.added_at; if (x.shared_at) shared[x.counselor_id] = x.shared_at; });
      S.mine = { saved: saved, shared: shared, colleges: (r[2].data && r[2].data.colleges) || [] };
      S.myApp = r[3].data ? norm(r[3].data) : null;
      S.canEdit = r[4].data === true;
      if (S.myApp && S.myApp.status === 'verified') sb.rpc('my_students').then(function (q) { if (!q.error) { S.students = q.data || []; render(); } });
      if (!S.canEdit) { S.loaded = true; render(); return; }
      return sb.rpc('counselor_queue').then(function (q) { S.apps = (q.data || []).map(function (x) { return norm(x); }); S.loaded = true; render(); });
    }).catch(function () { S.loaded = true; S.err = 'Couldn’t load counselors.'; render(); });
  }
  function connectDb(gen) {
    if (!window.claude || !window.claude.use) { S.loaded = true; S.mode = 'none'; render(); return; }
    Promise.all([window.claude.use('db'), window.claude.use('user')]).then(function (r) {
      var db = r[0], user = r[1];
      if (gen !== S.gen) return;
      if (!db) { S.loaded = true; S.mode = 'none'; render(); return; }
      S.db = db; S.mode = 'db';
      if (user && user.canEdit) Promise.resolve(user.canEdit()).then(function (v) { if (gen === S.gen && v === true) { S.canEdit = true; watchApps(gen); render(); } }, function () {});
      S.unsubs.push(db.collection('counselors').onSnapshot(function (snap) { S.list = snap.docs.map(function (d) { return norm(d.data(), d.id); }); S.loaded = true; soft(); },
        function () { S.loaded = true; soft(); }));
      if (!user || !user.id) return;
      return user.id().then(function (uid) {
        if (!uid || gen !== S.gen) return; S.uid = uid;
        S.unsubs.push(db.doc('mycounselors/' + uid).onSnapshot(function (s) { var d = s.exists ? s.data() || {} : {}; S.mine = { saved: Object.assign({}, d.saved), shared: Object.assign({}, d.shared), colleges: (d.colleges || []).slice() }; soft(); }, function () {}));
        S.unsubs.push(db.doc('counselorapps/' + uid).onSnapshot(function (s) { S.myApp = s.exists ? norm(s.data(), uid) : null; soft(); }, function () {}));
      });
    }).catch(function () { S.loaded = true; render(); });
  }
  function watchApps(gen) {
    S.unsubs.push(S.db.collection('counselorapps').onSnapshot(function (snap) { if (gen !== S.gen) return; S.apps = snap.docs.map(function (d) { return norm(d.data(), d.id); }).filter(function (a) { return a.status === 'pending'; }); soft(); }, function () {}));
  }
  function soft() { if (S.form) return; render(); }
  var chain = Promise.resolve();
  function saveMine(patch) {
    if (S.mode === 'sb') return Promise.resolve();
    chain = chain.then(function () {
      var ref = S.db.doc('mycounselors/' + S.uid);
      return ref.get().then(function (s) { var d = s.exists ? s.data() || {} : {}; var n = Object.assign({ saved: {}, shared: {}, colleges: [] }, JSON.parse(JSON.stringify(d))); patch(n); return ref.set(n); });
    });
    return chain;
  }

  // ---------- actions ----------
  function add(c) {
    S.err = ''; S.msg = '';
    var done = function () { S.msg = 'Added ' + c.name + ' to My counselors and tutors.' + (S.mode === 'sb' ? ' They’ll get a connection request; once they accept, you can message them.' : ''); render(); };
    if (S.mode === 'sb') {
      return S.sb.from('my_counselors').upsert({ counselor_id: c.id }).then(function (r) {
        if (r.error) throw r.error;
        S.mine.saved[c.id] = new Date().toISOString();
        S.sb.rpc('connect_with_counselor', { p_counselor: c.id }).then(function () { if (window.CaravanConnect && window.CaravanConnect.refresh) window.CaravanConnect.refresh(); });
        done();
      }).catch(function () { S.err = 'Couldn’t add this counselor. Try again.'; render(); });
    }
    S.mine.saved[c.id] = new Date().toISOString(); render();
    return saveMine(function (n) { n.saved[c.id] = new Date().toISOString(); }).then(done, function () { S.err = 'Couldn’t save that. Try again.'; render(); });
  }
  function remove(c) {
    delete S.mine.saved[c.id]; render();
    if (S.mode === 'sb') return S.sb.from('my_counselors').delete().eq('counselor_id', c.id);
    return saveMine(function (n) { delete n.saved[c.id]; delete n.shared[c.id]; });
  }
  function message(c) {
    if (S.mode === 'sb') {
      var st = window.CaravanConnect && c.uid ? window.CaravanConnect.status(c.uid) : '';
      if (st !== 'friends') { S.msg = st === 'pending' ? 'Your connection request is waiting for ' + c.name + ' to accept. You can message them once they do.' : 'Add ' + c.name + ' first: they’ll get a connection request.'; render(); return; }
      if (window.CaravanMessages) window.CaravanMessages.show({ id: c.uid, first_name: c.name, school: c.org });
      return;
    }
    if (window.CaravanDM) window.CaravanDM.open({ id: 'counselor-' + c.id, name: c.name, school: c.org });
  }
  function listText() { return 'Hi ' + c0(S.open) + ', here’s the list of colleges I’m considering: ' + S.mine.colleges.join('; ') + '. I’d love your advice on it.'; }
  function c0(c) { return c ? c.name.split(' ')[0] : 'there'; }
  function share(c) {
    if (!S.mine.colleges.length) { S.err = 'Add the colleges you’re considering to My college list first.'; render(); return; }
    S.open = c;
    var text = listText(), when = new Date().toISOString();
    if (S.mode === 'sb') {
      var st = window.CaravanConnect && c.uid ? window.CaravanConnect.status(c.uid) : '';
      if (st !== 'friends') { S.err = 'You can share your list once ' + c.name + ' accepts your connection request.'; render(); return; }
      return S.sb.rpc('send_message', { p_to: c.uid, p_body: text }).then(function (r) {
        if (r.error) throw r.error;
        return S.sb.from('my_counselors').update({ shared_at: when }).eq('counselor_id', c.id);
      }).then(function () { S.mine.shared[c.id] = when; S.msg = 'Sent your college list to ' + c.name + '. Their reply will show in My Messages.'; render(); },
        function () { S.err = 'Couldn’t send your list. Try again.'; render(); });
    }
    if (window.CaravanDM && window.CaravanDM.post) window.CaravanDM.post({ id: 'counselor-' + c.id, name: c.name, school: c.org }, text);
    S.mine.shared[c.id] = when;
    saveMine(function (n) { n.shared[c.id] = when; });
    S.msg = 'Sent your college list to ' + c.name + ' (in this preview it’s saved in your messages; counselors here are samples).'; render();
  }
  function setColleges(list) {
    S.mine.colleges = list; render();
    if (S.mode === 'sb') return S.sb.from('college_lists').upsert({ user_id: S.uid, colleges: list, updated_at: new Date().toISOString() });
    return saveMine(function (n) { n.colleges = list; });
  }
  function submitApp(e) {
    e.preventDefault();
    var f = S.form;
    if (f.name.trim().length < 3 || !f.org.trim() || !f.title.trim()) { S.err = 'Add your name, title and organization.'; render(); return; }
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(f.email.trim())) { S.err = 'Add your work email (at your school or organization).'; render(); return; }
    if (!https(f.website)) { S.err = 'Add a link to your organization’s website or your LinkedIn profile (https://…).'; render(); return; }
    if (f.booking.trim() && !https(f.booking)) { S.err = 'The booking link must start with https://'; render(); return; }
    if (!f.specs.length) { S.err = 'Pick at least one specialty.'; render(); return; }
    if (f.bio.trim().length < 60) { S.err = 'Write a short bio (at least 60 characters).'; render(); return; }
    if (!f.ok1 || !f.ok2) { S.err = 'Please confirm both statements.'; render(); return; }
    var doc = { name: f.name.trim(), title: f.title.trim(), org: f.org.trim(), email: f.email.trim().toLowerCase(), website: https(f.website), booking: https(f.booking), credentials: f.credentials.trim(),
      specs: f.specs, countries: arr(f.countries, 20), languages: arr(f.languages, 10), fee: f.fee, kind: f.kind, format: f.format, bio: f.bio.trim(), status: 'pending', submitted: new Date().toISOString() };
    S.busy = true; S.err = ''; render();
    var p = S.mode === 'sb'
      ? S.sb.rpc('apply_counselor', { p: { name: doc.name, title: doc.title, organization: doc.org, work_email: doc.email, website: doc.website, booking_url: doc.booking, credentials: doc.credentials,
          specialties: doc.specs, countries: doc.countries, languages: doc.languages, fee: doc.fee, kind: doc.kind, session_format: doc.format, bio: doc.bio } }).then(function (r) { if (r.error) throw r.error; return sbRefresh(); })
      : S.db.doc('counselorapps/' + S.uid).set(doc);
    p.then(function () { S.busy = false; S.form = null; S.msg = 'Thanks! The Caravan team will review your profile (usually within a few days) and email you at ' + doc.email + '.'; render(); },
      function () { S.busy = false; S.err = 'Couldn’t send your application. Try again.'; render(); });
  }
  function review(a, ok) {
    var p;
    if (S.mode === 'sb') p = S.sb.rpc('review_counselor', { p_user: a.id, p_decision: ok ? 'verified' : 'rejected' }).then(function (r) { if (r.error) throw r.error; return sbRefresh(); });
    else {
      var ref = S.db.doc('counselorapps/' + a.id);
      p = ref.get().then(function (s) {
        var d = s.exists ? s.data() || {} : {};
        var upd = Object.assign({}, d, { status: ok ? 'verified' : 'rejected', reviewed: new Date().toISOString() });
        return ref.set(upd).then(function () { if (ok) return S.db.doc('counselors/' + a.id).set(Object.assign({}, upd, { uid: a.id, email: null })); });
      });
    }
    p.then(function () { S.msg = ok ? a.name + ' is now listed as a verified ' + KIND[a.kind].one + '.' : 'Application declined.'; render(); }, function () { S.err = 'Couldn’t save that review.'; render(); });
  }

  // ---------- render ----------
  var CSS = '' +
    '.cvc2 .rtw{overflow-x:auto;border:1px solid #EAE6DF;border-radius:12px}.cvc2 .rt{width:100%;min-width:620px;border-collapse:collapse;font-size:14px}.cvc2 .rt th{text-align:left;font:500 11px "JetBrains Mono",ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;color:#8E897F;padding:10px 16px;border-bottom:1px solid #EAE6DF;background:#FAF8F5}.cvc2 .rt td{padding:12px 16px;border-bottom:1px solid #EAE6DF;vertical-align:middle}.cvc2 .rt tr:last-child td{border-bottom:0}.cvc2 .rt tbody tr{transition:background-color 160ms ease-out}.cvc2 .rt tbody tr:hover{background:#F4EFE6}.cvc2 .rt .num{font-variant-numeric:tabular-nums;white-space:nowrap}.cvc2 .rt button:disabled{opacity:.5;cursor:not-allowed}' +
    '.cvc2{font-family:Figtree,system-ui,sans-serif;color:#1E293B;background:#fff;border:1px solid #EDE4D6;border-radius:16px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07);padding:22px;display:flex;flex-direction:column;gap:14px}' +
    '.cvc2 h2{margin:0;font-family:Newsreader,Georgia,serif;font-weight:600;font-size:20px}.cvc2 h3{margin:0;font-size:15.5px}.cvc2 p{margin:0;font-size:14.5px;line-height:1.5;color:#57534E}' +
    '.cvc2 .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.cvc2 .sp{flex:1}' +
    '.cvc2 .btn{min-height:40px;padding:0 16px;border:0;border-radius:999px;background:#C2410C;color:#fff;font:inherit;font-weight:700;font-size:14px;cursor:pointer}.cvc2 .btn:hover{background:#9A3412}.cvc2 .btn[disabled]{background:#D6CCBD;cursor:not-allowed}' +
    '.cvc2 .ghost{min-height:40px;padding:0 14px;border:1px solid #E5DCCD;border-radius:999px;background:#fff;color:#44403C;font:inherit;font-weight:600;font-size:14px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}' +
    '.cvc2 .pill{min-height:34px;padding:0 12px;border:1px solid #E5DCCD;border-radius:999px;background:#fff;color:#44403C;font:inherit;font-size:13px;font-weight:600;cursor:pointer}.cvc2 .pill[aria-pressed=true]{background:#1E293B;border-color:#1E293B;color:#fff}' +
    '.cvc2 input[type=search],.cvc2 input[type=text],.cvc2 input[type=email],.cvc2 input[type=url],.cvc2 select,.cvc2 textarea{font:inherit;font-size:14.5px;padding:9px 12px;border:1px solid #D6CCBD;border-radius:12px;background:#fff;color:#1E293B;width:100%;box-sizing:border-box}' +
    '.cvc2 input[type=search]{max-width:300px;border-radius:999px}.cvc2 textarea{min-height:90px}' +
    '.cvc2 .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}' +
    '.cvc2 .card{border:1px solid #EDE4D6;border-radius:14px;background:#FFFDF8;padding:14px;display:flex;flex-direction:column;gap:8px}' +
    '.cvc2 .who{display:flex;gap:12px;align-items:center}.cvc2 .av{width:46px;height:46px;flex:0 0 46px;border-radius:50%;background:#FED7AA;display:flex;align-items:center;justify-content:center;font-family:Newsreader,Georgia,serif;font-weight:700;font-size:17px}' +
    '.cvc2 .vb{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:700;color:#065F46}.cvc2 .meta{font-size:13px;color:#57534E}.cvc2 .tags{display:flex;flex-wrap:wrap;gap:6px}' +
    '.cvc2 .tag{padding:2px 9px;border-radius:999px;background:#FEF3C7;color:#92400E;font-size:12px;font-weight:600}.cvc2 .tag.soft{background:#F5EFE6;color:#57534E}' +
    '.cvc2 .ok{padding:9px 12px;border-radius:12px;background:#ECFDF5;color:#065F46;font-size:14px}.cvc2 .bad{padding:9px 12px;border-radius:12px;background:#FEF2F2;color:#991B1B;font-size:14px}' +
    '.cvc2 .note{font-size:13px;color:#78716C;line-height:1.5}.cvc2 .box{border:1px solid #F3E2CC;background:linear-gradient(160deg,#FFF7ED,#FFFDF8 70%);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:10px}' +
    '.cvc2 .chips{display:flex;flex-wrap:wrap;gap:6px}.cvc2 .chip{display:inline-flex;align-items:center;gap:6px;padding:4px 6px 4px 12px;border-radius:999px;background:#fff;border:1px solid #E5DCCD;font-size:13.5px}' +
    '.cvc2 .chip button{width:24px;height:24px;border-radius:50%;border:0;background:#F5EFE6;cursor:pointer}' +
    '.cvc2 label.f{display:flex;flex-direction:column;gap:5px;font-size:13.5px;font-weight:600;color:#44403C}.cvc2 .fg{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}' +
    '.cvc2 label.c{display:flex;gap:9px;align-items:flex-start;font-size:14px;color:#44403C}.cvc2 label.c input{margin-top:3px;accent-color:#C2410C}' +
    '.cvc2 button:focus-visible,.cvc2 a:focus-visible,.cvc2 input:focus-visible,.cvc2 select:focus-visible,.cvc2 textarea:focus-visible{outline:3px solid #D97706;outline-offset:2px}';
  function initials(n) { return String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join(''); }
  function card(c, mine) {
    var saved = !!S.mine.saved[c.id];
    var acts = saved ? [
      el('button', { type: 'button', class: 'btn', text: 'Message', onclick: function () { message(c); } }),
      c.booking ? el('a', { class: 'ghost', href: c.booking, target: '_blank', rel: 'noopener noreferrer', text: 'Book a meeting ↗' }) : null,
      c.kind === 'counselor' ? el('button', { type: 'button', class: 'ghost', text: S.mine.shared[c.id] ? 'Share list again' : 'Share my college list', onclick: function () { share(c); } }) : null,
      el('button', { type: 'button', class: 'ghost', text: 'Remove', 'aria-label': 'Remove ' + c.name + ' from My counselors and tutors', onclick: function () { remove(c); } })
    ] : [
      el('button', { type: 'button', class: 'btn', text: '+ Add ' + KIND[c.kind].one, onclick: function () { add(c); } }),
      c.booking ? el('a', { class: 'ghost', href: c.booking, target: '_blank', rel: 'noopener noreferrer', text: 'Book a meeting ↗' }) : null
    ];
    return el('article', { class: 'card' }, [
      el('div', { class: 'who' }, [el('div', { class: 'av', 'aria-hidden': 'true', text: initials(c.name) }), el('div', null, [el('h3', { text: c.name }), el('div', { class: 'meta', text: [c.title, c.org].filter(Boolean).join(' · ') }),
        el('span', { class: 'vb', text: KIND[c.kind].badge })])]),
      c.bio ? el('p', { style: 'font-size:13.5px', text: c.bio.length > 220 && !mine ? c.bio.slice(0, 217) + '…' : c.bio }) : null,
      el('div', { class: 'tags' }, c.specs.slice(0, 4).map(function (t) { return el('span', { class: 'tag', text: t }); })),
      el('div', { class: 'meta', text: [c.countries.length ? 'Works with students from: ' + c.countries.slice(0, 6).join(', ') : '', c.languages.length ? 'Speaks: ' + c.languages.join(', ') : ''].filter(Boolean).join(' · ') }),
      el('div', { class: 'meta', text: FEE[c.fee] + (c.format ? ' · ' + { online: 'Online sessions', 'in-person': 'In person', both: 'Online or in person' }[c.format] : '') + (c.website ? ' · ' : '') }, [c.website ? el('a', { href: c.website, target: '_blank', rel: 'noopener noreferrer', text: 'Website ↗', style: 'color:#9A3412' }) : null]),
      el('div', { class: 'row' }, acts)]);
  }
  function collegeBox() {
    var box = el('div', { class: 'box' }, [el('h3', { text: 'My college list' }),
      el('p', { class: 'note', text: 'The colleges you’re considering. Only shared when you press “Share my college list” on a counselor.' })]);
    var chips = el('div', { class: 'chips' }, S.mine.colleges.map(function (n, i) {
      return el('span', { class: 'chip' }, [n, el('button', { type: 'button', 'aria-label': 'Remove ' + n, text: '×', onclick: function () { var l = S.mine.colleges.slice(); l.splice(i, 1); setColleges(l); } })]);
    }));
    if (S.mine.colleges.length) box.appendChild(chips);
    var inp = el('input', { type: 'text', placeholder: 'Add a college, e.g. Georgia Tech', 'aria-label': 'Add a college', value: S.newCollege, maxlength: '100', oninput: function (e) { S.newCollege = e.target.value; } });
    var addIt = function () { var v = S.newCollege.trim(); if (!v || S.mine.colleges.length >= 30) return; if (S.mine.colleges.some(function (x) { return x.toLowerCase() === v.toLowerCase(); })) { S.newCollege = ''; render(); return; } S.newCollege = ''; setColleges(S.mine.colleges.concat([v])); };
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addIt(); } });
    box.appendChild(el('div', { class: 'row' }, [el('div', { style: 'flex:1;min-width:200px' }, [inp]), el('button', { type: 'button', class: 'ghost', text: 'Add', onclick: addIt })]));
    return box;
  }
  // The counselor's or tutor's own dashboard (My profile for accounts that signed up as "Counselor or tutor").
  function blankForm() {
    var a = S.myApp;
    return a ? { kind: a.kind, name: a.name, title: a.title, org: a.org, email: '', website: a.website, booking: a.booking, credentials: a.credentials, specs: a.specs.slice(), countries: a.countries.join(', '), languages: a.languages.join(', '), fee: a.fee, format: a.format || 'online', bio: a.bio, ok1: false, ok2: false }
      : { kind: 'counselor', name: attr('name'), title: '', org: '', email: '', website: '', booking: '', credentials: '', specs: [], countries: '', languages: 'English', fee: 'free', format: 'online', bio: '', ok1: false, ok2: false };
  }
  function dashboard(sec) {
    var a = S.myApp, st = a ? a.status : '';
    sec.appendChild(el('div', null, [el('h2', { id: 'cvc2-h', text: 'Your counselor & tutor dashboard' }),
      el('p', { text: 'Prospective international students find you here for academic support, SAT / ACT prep, college prep and essay writing. The Caravan team verifies every profile before students can see it.' })]));
    if (S.msg) sec.appendChild(el('div', { class: 'ok', role: 'status', text: S.msg }));
    if (S.err) sec.appendChild(el('div', { class: 'bad', role: 'alert', text: S.err }));
    if (!S.form) {
      sec.appendChild(el('div', { class: 'box' }, [el('h3', { text: !a ? 'Step 1: Create your profile' : st === 'verified' ? '✓ Your profile is live' : st === 'rejected' ? 'Your profile wasn’t approved' : 'Your profile is being reviewed' }),
        el('p', { text: !a ? 'Tell students what you help with, how you work, and how to book you. You’ll appear to students after the Caravan team checks your details.'
          : st === 'verified' ? 'Students can find you, add you, book sessions with your link and message you once you accept their connection request (the bell at the top).'
          : st === 'rejected' ? 'Reply to the Caravan team’s email if you think this is a mistake, or update your profile and send it again.'
          : 'The Caravan team usually reviews profiles within a few days and will email you.' }),
        a ? el('div', { class: 'card', style: 'background:#fff' }, [el('h3', { text: a.name + ' · ' + a.title }), el('div', { class: 'meta', text: [KIND[a.kind].one === 'tutor' ? 'Tutor' : 'Academic counselor', a.org].filter(Boolean).join(' · ') }),
          el('div', { class: 'tags' }, a.specs.map(function (t) { return el('span', { class: 'tag', text: t }); }))]) : null,
        el('div', { class: 'row' }, [el('button', { type: 'button', class: a ? 'ghost' : 'btn', text: a ? 'Edit profile' : 'Create my profile', onclick: function () { S.form = blankForm(); S.err = ''; S.msg = ''; render(); } })])]));
      var stBox = el('div', { class: 'box' }, [el('h3', { text: 'Students who added you' })]);
      if (S.mode !== 'sb') stBox.appendChild(el('p', { class: 'note', text: 'On Caravan’s website, the students who add you, and the college lists they share with you, show up here.' }));
      else if (!S.students.length) stBox.appendChild(el('p', { class: 'note', text: st === 'verified' ? 'No students have added you yet.' : 'Students can add you once your profile is live.' }));
      else S.students.forEach(function (x) {
        stBox.appendChild(el('div', { class: 'card', style: 'background:#fff' }, [el('b', { text: x.name }), el('span', { class: 'meta', text: [x.country ? 'From ' + x.country : '', 'added ' + new Date(x.added_at).toLocaleDateString()].filter(Boolean).join(' · ') }),
          x.colleges && x.colleges.length ? el('span', { class: 'meta', text: 'College list: ' + x.colleges.join(', ') }) : null]));
      });
      sec.appendChild(stBox);
      sec.appendChild(el('p', { class: 'note', text: 'Connection requests from students arrive in the bell at the top; accept them to chat in My Messages (the panel on the right).' }));
      return;
    }
    sec.appendChild(applyForm());
  }
  function applyForm() {
    var f = S.form;
    var inp = function (k, label, type, ph, hint) { return el('label', { class: 'f' }, [label, el(type === 'area' ? 'textarea' : 'input', { type: type === 'area' ? null : type, value: f[k], placeholder: ph || '', maxlength: type === 'area' ? '800' : '300', oninput: function (e) { f[k] = e.target.value; } }), hint ? el('span', { class: 'note', style: 'font-weight:400', text: hint }) : null]); };
    var fee = el('select', { onchange: function (e) { f.fee = e.target.value; } }, [['free', 'Free'], ['paid', 'Paid'], ['varies', 'Free and paid options']].map(function (o) { var op = el('option', { value: o[0], text: o[1] }); if (f.fee === o[0]) op.selected = true; return op; }));
    return el('form', { class: 'box', onsubmit: submitApp, novalidate: true }, [
      el('div', { class: 'row' }, [el('h3', { text: S.myApp ? 'Edit your profile' : 'Create your profile' }), el('span', { class: 'sp' }), el('button', { type: 'button', class: 'ghost', text: 'Cancel', onclick: function () { S.form = null; S.err = ''; render(); } })]),
      el('div', { class: 'tags', role: 'group', 'aria-label': 'I am a' }, [['counselor', 'Academic counselor'], ['tutor', 'Tutor']].map(function (o) { return el('button', { type: 'button', class: 'pill', 'aria-pressed': String(f.kind === o[0]), text: o[1], onclick: function () { f.kind = o[0]; render(); } }); })),
      el('div', { class: 'fg' }, [inp('name', 'Full name', 'text'), inp('title', 'Job title', 'text', f.kind === 'tutor' ? 'e.g. SAT & ACT Tutor' : 'e.g. International Admissions Counselor'), inp('org', f.kind === 'tutor' ? 'Tutoring company, school, or “Independent”' : 'School or organization', 'text'),
        inp('email', 'Work email', 'email', 'you@yourschool.edu', 'At your school or organization. Not shown to students.'), inp('website', 'Organization website or your LinkedIn', 'url', 'https://'),
        inp('booking', 'Booking link (optional)', 'url', 'https://calendly.com/…'), inp('countries', 'Countries of students you work with', 'text', 'e.g. India, Nigeria, Vietnam'), inp('languages', 'Languages', 'text'),
        el('label', { class: 'f' }, ['Fees', fee]),
        el('label', { class: 'f' }, ['Sessions', (function () { var se = el('select', { onchange: function (e) { f.format = e.target.value; } }, [['online', 'Online'], ['in-person', 'In person'], ['both', 'Online or in person']].map(function (o) { var op = el('option', { value: o[0], text: o[1] }); if (f.format === o[0]) op.selected = true; return op; })); return se; })()])]),
      inp('credentials', 'Credentials or memberships (optional)', 'text', f.kind === 'tutor' ? 'e.g. your own SAT/ACT/TOEFL scores, teaching certification, years tutoring' : 'e.g. NACAC, IECA, HECA, certified school counselor'),
      el('fieldset', { style: 'border:0;padding:0;margin:0;display:flex;flex-direction:column;gap:8px' }, [el('legend', { style: 'font-size:13.5px;font-weight:600;color:#44403C;margin-bottom:6px', text: 'What you help with (pick all that apply)' })].concat(CATS.map(function (cg) { return el('div', { style: 'display:flex;flex-direction:column;gap:4px' }, [el('span', { class: 'note', style: 'font-weight:700;color:#57534E', text: cg.label }),
        el('div', { class: 'tags' }, cg.specs.map(function (t) { var on = f.specs.indexOf(t) >= 0; return el('button', { type: 'button', class: 'pill', 'aria-pressed': String(on), text: t, onclick: function () { if (on) f.specs.splice(f.specs.indexOf(t), 1); else f.specs.push(t); render(); } }); }))]); }))),
      inp('bio', 'Short bio', 'area', 'Who you help, your experience, and how you work with international students.'),
      el('label', { class: 'c' }, [el('input', { type: 'checkbox', checked: f.ok1, onchange: function (e) { f.ok1 = e.target.checked; } }), f.kind === 'tutor' ? 'I’ll never guarantee a score, and I’ll tell students my fees before any paid session.' : 'I’ll never guarantee admission, scholarships or visas, and I’ll tell students my fees before any paid work.']),
      el('label', { class: 'c' }, [el('input', { type: 'checkbox', checked: f.ok2, onchange: function (e) { f.ok2 = e.target.checked; } }), f.kind === 'tutor' ? 'I won’t take tests or do graded work for students, or share real or leaked test questions.' : 'I won’t write applications or essays for students, or help anyone give false information on an application or visa form.']),
      el('div', { class: 'row' }, [el('button', { type: 'submit', class: 'btn', disabled: S.busy || false, text: S.busy ? 'Sending…' : (S.myApp ? 'Save and send for review' : 'Send for review') })])]);
  }
  function teamBox() {
    if (!S.canEdit || !S.apps.length) return null;
    return el('div', { class: 'box', style: 'background:#F8FAFC;border-color:#E2E8F0' }, [el('h3', { text: 'Caravan team: counselor and tutor applications (' + S.apps.length + ')' }),
      el('p', { class: 'note', text: 'Check the work email domain matches the organization, the website or LinkedIn, and any credentials, before approving.' })].concat(S.apps.map(function (a) {
      return el('div', { class: 'card' }, [el('h3', { text: (a.kind === 'tutor' ? 'Tutor: ' : 'Counselor: ') + a.name + ' · ' + a.title }), el('div', { class: 'meta', text: a.org + (a.credentials ? ' · ' + a.credentials : '') }),
        el('div', { class: 'meta' }, [a.website ? el('a', { href: a.website, target: '_blank', rel: 'noopener noreferrer', text: a.website, style: 'color:#9A3412' }) : null]),
        el('p', { style: 'font-size:13.5px', text: a.bio }),
        el('div', { class: 'row' }, [el('button', { type: 'button', class: 'btn', text: 'Approve', onclick: function () { review(a, true); } }), el('button', { type: 'button', class: 'ghost', text: 'Decline', onclick: function () { review(a, false); } })])]);
    })));
  }

  // Student roster (counselors and tutors): everyone who added this advisor, as a searchable, sortable table.
  // On Caravan's website the rows come from the my_students RPC; the claude.ai preview shows clearly marked sample rows.
  var ROSTER_SAMPLES = [
    { name: 'Sample: Lina Haddad', country: 'Jordan', added_at: '2026-10-28', colleges: ['Boston University', 'Northeastern University', 'UMass Amherst'] },
    { name: 'Sample: Tomás Silva', country: 'Brazil', added_at: '2026-10-19', colleges: ['Purdue University', 'Georgia Tech'] },
    { name: 'Sample: Ananya Rao', country: 'India', added_at: '2026-09-30', colleges: [] }];
  function roster(sec) {
    var live = S.mode === 'sb', rows = (live ? S.students : ROSTER_SAMPLES).slice(), q = (S.rq || '').trim().toLowerCase();
    if (q) rows = rows.filter(function (x) { return ((x.name || '') + ' ' + (x.country || '') + ' ' + (x.colleges || []).join(' ')).toLowerCase().indexOf(q) >= 0; });
    var sort = S.rsort || 'new';
    rows.sort(function (a, b) {
      if (sort === 'name') return String(a.name || '').localeCompare(String(b.name || ''));
      if (sort === 'country') return String(a.country || '').localeCompare(String(b.country || ''));
      return String(b.added_at || '').localeCompare(String(a.added_at || ''));
    });
    sec.appendChild(el('div', null, [el('h2', { id: 'cvc2-h', text: 'Student roster' }),
      el('p', { text: live ? (S.students.length + ' student' + (S.students.length === 1 ? '' : 's') + ' added you.') : 'Students who add you appear here on Caravan’s website. Sample rows below.' })]));
    sec.appendChild(el('div', { class: 'row' }, [
      el('input', { type: 'search', placeholder: 'Search name, country, college', 'aria-label': 'Search roster', value: S.rq || '', oninput: function (e) { S.rq = e.target.value; render(); } }),
      el('select', { 'aria-label': 'Sort roster', onchange: function (e) { S.rsort = e.target.value; render(); } }, [['new', 'Newest first'], ['name', 'Name'], ['country', 'Country']].map(function (o) {
        var op = el('option', { value: o[0], text: o[1] }); if (o[0] === sort) op.selected = true; return op; }))]));
    if (!rows.length) { sec.appendChild(el('p', { class: 'note', text: q ? 'No students match that search.' : (S.myApp && S.myApp.status === 'verified' ? 'No students have added you yet.' : 'Students can add you once your profile is live.') })); return; }
    var tb = el('tbody');
    rows.forEach(function (x) {
      var id = x.id || x.user_id || x.student_id;
      tb.appendChild(el('tr', null, [
        el('td', null, [el('b', { text: x.name || 'Student' })]),
        el('td', { text: x.country || '—' }),
        el('td', { class: 'num', text: x.added_at ? new Date(/^\d{4}-\d\d-\d\d$/.test(x.added_at) ? x.added_at + 'T12:00:00' : x.added_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—' }),
        el('td', { text: x.colleges && x.colleges.length ? x.colleges.join(', ') : 'Not shared' }),
        el('td', null, [el('button', { type: 'button', class: 'ghost', disabled: !live || !id, 'aria-label': 'Message ' + (x.name || 'student'), text: 'Message',
          onclick: function () { var n = String(x.name || '').split(' '); if (window.CaravanMessages) window.CaravanMessages.open({ id: id, first_name: n[0], last_name: n.slice(1).join(' '), school: '' }); } })])]));
    });
    sec.appendChild(el('div', { class: 'rtw' }, [el('table', { class: 'rt' }, [el('thead', null, [el('tr', null, ['Student', 'From', 'Added', 'College list', ''].map(function (h) { return el('th', { scope: 'col', text: h }); }))]), tb])]));
  }
  function render() {
    if (!S.host) return;
    if (!document.getElementById('cvc2-css')) document.head.appendChild(el('style', { id: 'cvc2-css', text: CSS }));
    S.host.textContent = '';
    if (!S.loaded) return;
    var focusLabel = document.activeElement && S.root && S.root.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null;
    if (S.mode === 'none') return;
    if (S.mode === 'setup') { if (S.show) S.host.appendChild(el('section', { class: 'cvc2' }, [el('h2', { text: 'Counselors & tutors' }), el('p', { text: 'Counselors and tutors aren’t switched on yet (the Caravan team needs to run counselors.sql in Supabase).' })])); return; }
    var sec = el('section', { class: 'cvc2', 'aria-labelledby': 'cvc2-h' });
    if (S.role === 'advisor') { if (S.view === 'roster') roster(sec); else dashboard(sec); var tb = teamBox(); if (tb) sec.appendChild(tb); S.host.appendChild(sec); return; }
    if (S.show) {
      sec.appendChild(el('div', null, [el('h2', { id: 'cvc2-h', text: 'Counselors & tutors' }), el('p', { text: 'Verified academic counselors who help you choose colleges and apply, and tutors for the SAT, ACT, TOEFL and IELTS. Add one to message them, book a session, or share your college list with a counselor.' })]));
      if (S.msg) sec.appendChild(el('div', { class: 'ok', role: 'status', text: S.msg }));
      if (S.err) sec.appendChild(el('div', { class: 'bad', role: 'alert', text: S.err }));
      var pool = S.list.length ? S.list : (S.sample ? SAMPLES : []);
      var mineList = pool.filter(function (c) { return S.mine.saved[c.id]; });
      if (mineList.length) { sec.appendChild(el('h3', { text: 'My counselors and tutors' })); var g1 = el('div', { class: 'grid' }); mineList.forEach(function (c) { g1.appendChild(card(c, true)); }); sec.appendChild(g1); }
      sec.appendChild(collegeBox());
      var country = attr('country');
      var others = pool.filter(function (c) {
        if (S.mine.saved[c.id]) return false;
        if (S.fromMyCountry && country && c.countries.length && !c.countries.some(function (x) { return x.toLowerCase() === country.toLowerCase() || /^(all|any|worldwide|global)/i.test(x); })) return false;
        if (S.cat && !c.specs.some(function (x) { return catOf(S.cat).specs.indexOf(x) >= 0; })) return false;
        if (S.spec && c.specs.indexOf(S.spec) < 0) return false;
        if (S.q) { var t = (c.name + ' ' + c.org + ' ' + c.title + ' ' + c.specs.join(' ') + ' ' + c.languages.join(' ')).toLowerCase(); if (S.q.toLowerCase().split(/\s+/).some(function (w) { return w && t.indexOf(w) < 0; })) return false; }
        return true;
      });
      sec.appendChild(el('h3', { text: 'Find a counselor or tutor' }));
      sec.appendChild(el('div', { class: 'row' }, [
        el('input', { type: 'search', placeholder: 'Search name, school, specialty, language', 'aria-label': 'Search counselors', value: S.q, oninput: function (e) { S.q = e.target.value; render(); } }),
        country ? el('button', { type: 'button', class: 'pill', 'aria-pressed': String(S.fromMyCountry), text: 'Works with students from ' + country, onclick: function () { S.fromMyCountry = !S.fromMyCountry; render(); } }) : null,
        el('div', { class: 'tags', role: 'group', 'aria-label': 'Type of help' }, [{ id: '', label: 'All' }].concat(CATS).map(function (o) { return el('button', { type: 'button', class: 'pill', 'aria-pressed': String(S.cat === o.id), text: o.label, onclick: function () { S.cat = o.id; if (S.spec && specsFor(o.id).indexOf(S.spec) < 0) S.spec = ''; render(); } }); })),
        el('select', { 'aria-label': 'Specialty', onchange: function (e) { S.spec = e.target.value; render(); } }, [el('option', { value: '', text: S.cat ? 'Everything in ' + catOf(S.cat).label : 'All specialties' })].concat(specsFor(S.cat).map(function (t) { var o = el('option', { value: t, text: t }); if (S.spec === t) o.selected = true; return o; })))]));
      if (!S.list.length && S.canEdit && S.mode === 'db') sec.appendChild(el('div', { class: 'row' }, [el('button', { type: 'button', class: 'ghost', text: S.sample ? 'Hide samples' : 'Preview with samples (team only)', onclick: function () { S.sample = !S.sample; render(); } })]));
      if (!S.list.length && !S.sample) sec.appendChild(el('p', { class: 'note', text: 'No counselors or tutors are listed yet. They’re added after the Caravan team verifies them; check back soon.' }));
      else if (!others.length) sec.appendChild(el('p', { class: 'note', text: 'No one matches. Try another filter or turn off the country filter.' }));
      else { var g2 = el('div', { class: 'grid' }); others.forEach(function (c) { g2.appendChild(card(c, false)); }); sec.appendChild(g2); }
      sec.appendChild(el('p', { class: 'note', text: 'Counselors and tutors set their own fees. Caravan verifies who they are, not the advice they give. No one can guarantee admission, a score or a visa. Never pay someone to write your application or take a test for you.' }));
    } else {
      if (S.msg) sec.appendChild(el('div', { class: 'ok', role: 'status', text: S.msg }));
      if (S.err) sec.appendChild(el('div', { class: 'bad', role: 'alert', text: S.err }));
    }
    var t = teamBox(); if (t) sec.appendChild(t);
    if (!sec.childNodes.length) return;
    S.host.appendChild(sec);
    if (focusLabel) { var f = S.host.querySelector('[aria-label="' + focusLabel.replace(/"/g, '') + '"]'); if (f) { f.focus(); if (f.setSelectionRange && f.value) f.setSelectionRange(f.value.length, f.value.length); } }
  }
  function attach() {
    var root = document.getElementById('caravan-counselors-root');
    if (!root) { S.root = null; return; }
    if (!S.host) S.host = document.createElement('div');
    var show = root.getAttribute('data-show') === '1', role = root.getAttribute('data-role') || '', view = root.getAttribute('data-view') || 'dash';
    if (root !== S.root) { S.root = root; S.show = show; S.role = role; S.view = view; if (!S.mode || !S.loaded) load(); else render(); }
    else if (show !== S.show || view !== S.view) { S.show = show; S.view = view; render(); }
    if (S.host.parentNode !== root) root.appendChild(S.host);
  }
  function boot() { attach(); new MutationObserver(attach).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-show', 'data-view'] }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
