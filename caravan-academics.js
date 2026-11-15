/* Caravan Academics: a tab for verified current students with four pages, reached from the "Academics ▾" menu
   (/academics/textbooks, /academics/tutoring, /academics/classes, /academics/support).
     - Textbooks: the school's own free options (course reserves, affordable-textbook programs), free OpenStax books,
       used books from verified students (the Marketplace's "Textbooks" category) and Caravan partner discounts.
     - Tutoring: the school's free tutoring and writing centers, plus verified peer tutors (profiles, reviews, messages).
     - Class help: a page per course code at the student's school with questions and study groups.
     - Academic support: advising, disability services, English language support and the international office.
   Mounts into #caravan-academics-root (data-tab, data-school, data-name, data-verified, data-segment).
   Official pages come from caravan-academics-data.js (each school's own site only). Nothing here hosts textbook copies.
   Where student content lives:
     - Caravan website: Supabase (academics.sql): academic_tutors, academic_reviews, class_posts, class_replies,
       academic_reports, academic_offers. Row-level security lets only verified students read and write.
     - claude.ai preview: the page's database: actutors/<student>, acreviews/<student>, acposts/<student>,
       acreports/<student> (team reads), acpartners (team writes), achidden/list (team writes).
   All text is set with textContent. */
(function () {
  'use strict';
  var TABS = [
    { tab: 'textbooks', icon: '📚', label: 'Textbooks', sub: 'Free course reserves, open textbooks, used books and partner discounts' },
    { tab: 'tutoring', icon: '🧑‍🏫', label: 'Tutoring', sub: 'Your school’s free tutoring and verified peer tutors' },
    { tab: 'classes', icon: '💬', label: 'Class help', sub: 'Questions and study groups for each of your classes' },
    { tab: 'support', icon: '🎓', label: 'Academic support', sub: 'Advising, accessibility, English support and your international office' },
    { tab: 'ready', icon: '✅', label: 'Readiness', sub: 'Your arrival checklist, one step at a time', local: true }];   // 'ready' lives inside this page (no app route); it hosts caravan-checklist.js
  var CATINFO = {
    tutoring: { icon: '🧑‍🏫', label: 'Tutoring & academic success' }, writing: { icon: '✍️', label: 'Writing center' },
    textbooks: { icon: '📚', label: 'Textbooks & course reserves' }, advising: { icon: '🧭', label: 'Academic advising' },
    access: { icon: '♿', label: 'Disability & accessibility services' }, english: { icon: '🗣️', label: 'English language support' },
    intl: { icon: '🌍', label: 'International student office' } };
  var FORMATS = ['Online', 'In person', 'Online or in person'];
  var D = function () { return window.CaravanAcademicsData || { names: {}, schools: {}, openstax: [] }; };
  var S = {
    root: null, host: null, tab: 'textbooks', school: '', key: '', name: '', verified: false, segment: '', teamPeek: false,
    mode: '', db: null, sb: null, uid: '', canEdit: false, isTeam: false, loaded: false, loadErr: '', gen: 0, unsubs: [],
    tutors: [], reviews: [], posts: [], replies: [], offers: [], hidden: {}, myPostsDoc: null, myReviewsDoc: null,
    msg: '', err: '', busy: false, osQ: '', osSub: '', tq: '', tform: null, openRev: '', revForm: null,
    course: '', courseQ: '', bkLevel: '', bkSubject: '', bkFree: false, bkQ: '', bkOnly: '', bkForm: null, bookReports: [], myBooksDoc: null, classAdd: '', classAddName: '', libMore: false, editClass: '', editCode: '', editName: '', ckind: 'question', pform: null, openPost: '', replyText: {}, offerForm: null, menu: null, menuBtn: null
  };

  // ---------- helpers ----------
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (k === 'text') e.textContent = v;
      else if (k === 'value') e.value = v;
      else if (k === 'checked') e.checked = !!v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function thaw(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); }
  function now() { return new Date().toISOString(); }
  function rid() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function norm(s) { return String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/\bthe\b/g, ' ').replace(/-?\s*main campus/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim(); }
  function keyFor(name) {
    var n = norm(name), names = D().names || {}, hit = '';
    if (!n) return '';
    Object.keys(names).some(function (k) { if (names[k].aliases.some(function (a) { return norm(a) === n; })) { hit = k; return true; } return false; });
    return hit;
  }
  function short() { var n = D().names[S.key]; return n ? n.short : (S.school || 'your school'); }
  function firstLast(n) { var p = String(n || '').trim().split(/\s+/); return p.length > 1 ? p[0] + ' ' + p[p.length - 1].charAt(0) + '.' : (p[0] || 'A student'); }
  function courseCode(s) {
    var t = String(s || '').toUpperCase().replace(/[^A-Z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim();
    var m = /^([A-Z&]{1,8}(?: [A-Z&]{1,8})?) ?(\d{1,4}[A-Z]{0,2})$/.exec(t);
    return m ? m[1] + ' ' + m[2] : '';
  }
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
  function when(iso) { var d = new Date(iso); if (isNaN(d)) return ''; var s = (Date.now() - d) / 1000; return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' h ago' : d.toLocaleDateString([], { month: 'short', day: 'numeric' }); }
  function stars(n) { n = Math.round(n * 2) / 2; var o = ''; for (var i = 1; i <= 5; i++) o += n >= i ? '★' : n >= i - 0.5 ? '⯪' : '☆'; return o; }
  function go(detail) { window.dispatchEvent(new CustomEvent('caravan-go', { detail: detail })); }
  function resFor(cats) { var l = (D().schools || {})[S.key] || []; return l.filter(function (x) { return cats.indexOf(x.cat) >= 0; }); }

  // ---------- data ----------
  function auth() { return window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); }
  function stop() { S.unsubs.forEach(function (u) { try { u(); } catch (e) {} }); S.unsubs = []; }
  function load() {
    var gen = ++S.gen; stop(); S.loaded = false; S.loadErr = ''; S.mode = ''; render();
    var giveUp = setTimeout(function () { if (gen === S.gen && !S.loaded) { S.loaded = true; S.loadErr = 'This is taking too long to load. Refresh to try again.'; render(); } }, 10000);
    var sb = auth();
    var viaDb = function () { return connectDb(gen, giveUp); };
    if (!sb) { viaDb(); return; }
    sb.auth.getSession().then(function (r) {
      var ses = r && r.data && r.data.session;
      if (!ses) return viaDb();
      return sb.from('academic_tutors').select('user_id').limit(1).then(function (q) {
        if (gen !== S.gen) return;
        if (q.error && /academic_tutors|schema cache|relation/.test(q.error.message || '')) { clearTimeout(giveUp); S.mode = 'off'; S.loaded = true; render(); return; }
        S.mode = 'sb'; S.sb = sb; S.uid = ses.user.id;
        return Promise.resolve(sb.rpc('market_is_team')).then(function (t) { S.isTeam = !!(t && t.data === true); }, function () {}).then(function () { return sbReload(gen); })
          .then(function () { clearTimeout(giveUp); });
      });
    }, viaDb);
  }
  function sbReload(gen) {
    var sb = S.sb;
    return Promise.all([
      sb.from('academic_tutors').select('*').limit(1000), sb.from('academic_reviews').select('*').limit(5000),
      sb.from('class_posts').select('*').order('created_at', { ascending: false }).limit(1000), sb.from('class_replies').select('*').order('created_at').limit(5000),
      sb.from('academic_offers').select('*').limit(200),
      sb.from('class_textbooks').select('*').limit(10000)
    ]).then(function (r) {
      if (gen != null && gen !== S.gen) return;
      S.tutors = (r[0].data || []).map(function (x) { return { id: x.user_id, name: x.name, school: x.school, courses: x.courses || [], paid: !!x.paid, rate: Number(x.rate) || 0, format: x.format, about: x.about, avail: x.avail, active: x.active !== false, updated: x.updated_at }; });
      S.reviews = (r[1].data || []).map(function (x) { return { by: x.reviewer_id, tutor: x.tutor_id, stars: x.stars, text: x.body, course: x.course, at: x.created_at }; });
      S.posts = (r[2].data || []).filter(function (x) { return !x.hidden; }).map(function (x) { return { id: x.id, by: x.author_id, name: x.author_name, school: x.school, course: x.course, kind: x.kind, title: x.title, text: x.body, when: x.meet_when, where: x.meet_where, at: x.created_at }; });
      S.replies = (r[3].data || []).filter(function (x) { return !x.hidden; }).map(function (x) { return { id: x.id, by: x.author_id, name: x.author_name, post: x.post_id, text: x.body, at: x.created_at }; });
      S.offers = (r[4].data || []).filter(function (x) { return x.active !== false; }).map(function (x) { return { id: x.id, provider: x.provider, title: x.title, details: x.details, code: x.code, url: x.url, schools: x.schools || [], until: x.valid_until || '' }; });
      S.bookReports = ((r[5] && r[5].data) || []).filter(function (x) { return !x.hidden; }).map(function (x) { return { id: x.id, by: x.reporter_id, school: x.school, course: x.course, title: x.title, authors: x.authors, book: x.book_id, status: x.status, at: x.created_at }; });
      S.hidden = {}; S.loaded = true; render();
    });
  }
  function connectDb(gen, giveUp) {
    if (!window.claude || !window.claude.use) { clearTimeout(giveUp); S.mode = 'none'; S.loaded = true; render(); return; }
    return Promise.all([window.claude.use('db'), window.claude.use('user')]).then(function (r) {
      var db = r[0], user = r[1];
      if (gen !== S.gen) return;
      if (!db) { clearTimeout(giveUp); S.mode = 'none'; S.loaded = true; render(); return; }
      S.db = db; S.mode = 'db';
      if (user && user.canEdit) Promise.resolve(user.canEdit()).then(function (v) { if (gen === S.gen) { S.canEdit = v === true; S.isTeam = S.canEdit; render(); } }, function () {});
      var sub = function (col, fn) { S.unsubs.push(db.collection(col).onSnapshot(function (snap) { fn(snap.docs.map(function (d) { return { id: d.id, v: thaw(d.data()) || {} }; })); render(); }, function () {})); };
      sub('actutors', function (docs) { S.tutors = docs.map(function (d) { return Object.assign({}, d.v, { id: d.id }); }); });
      sub('acreviews', function (docs) {
        var out = []; docs.forEach(function (d) { var m = d.v.reviews || {}; Object.keys(m).forEach(function (t) { out.push(Object.assign({}, m[t], { by: d.id, tutor: t })); }); });
        S.reviews = out; S.myReviewsDoc = (docs.filter(function (d) { return d.id === S.uid; })[0] || {}).v || null;
      });
      sub('acposts', function (docs) {
        var ps = [], rs = [];
        docs.forEach(function (d) { (d.v.posts || []).forEach(function (p) { ps.push(Object.assign({}, p, { by: d.id })); }); (d.v.replies || []).forEach(function (x) { rs.push(Object.assign({}, x, { by: d.id })); }); });
        S.posts = ps.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); }); S.replies = rs.sort(function (a, b) { return String(a.at).localeCompare(String(b.at)); });
        S.myPostsDoc = (docs.filter(function (d) { return d.id === S.uid; })[0] || {}).v || null;
      });
      sub('acbooks', function (docs) {
        var out = []; docs.forEach(function (d) { (d.v.reports || []).forEach(function (r) { out.push(Object.assign({}, r, { by: d.id })); }); });
        S.bookReports = out; S.myBooksDoc = (docs.filter(function (d) { return d.id === S.uid; })[0] || {}).v || null;
      });
      sub('acpartners', function (docs) { S.offers = docs.map(function (d) { return Object.assign({ schools: [] }, d.v, { id: d.id }); }).filter(function (o) { return o.active !== false; }); });
      sub('achidden', function (docs) { var h = {}; docs.forEach(function (d) { (d.v.ids || []).forEach(function (i) { h[i] = true; }); }); S.hidden = h; });
      clearTimeout(giveUp); S.loaded = true; render();
      if (user && user.id) return Promise.resolve(user.id()).then(function (uid) { if (gen === S.gen) { S.uid = uid || ''; render(); } });
    }).catch(function () { clearTimeout(giveUp); S.loaded = true; S.loadErr = 'Couldn’t load Academics.'; render(); });
  }
  function done(m) { S.busy = false; S.msg = m || ''; S.err = ''; render(); }
  function fail(m) { return function (e) { S.busy = false; S.err = m + (e && /not_verified/.test(String(e.message || e)) ? ' Only students who confirmed their school email can do this.' : ''); render(); }; }
  function sbOk(p) { return Promise.resolve(p).then(function (r) { if (r && r.error) throw r.error; return r; }); }
  function after() { return S.mode === 'sb' ? sbReload() : Promise.resolve(); }

  // writes
  function saveTutor(t) {
    S.busy = true; render();
    var p = S.mode === 'sb'
      ? sbOk(S.sb.from('academic_tutors').upsert({ user_id: S.uid, name: t.name, school: t.school, courses: t.courses, paid: t.paid, rate: t.rate, format: t.format, about: t.about, avail: t.avail, active: t.active, updated_at: now() }))
      : S.db.doc('actutors/' + S.uid).set(t);
    return p.then(after).then(function () { done(t.active ? 'Your tutor profile is live. Students at ' + short() + ' can message you.' : 'Your tutor profile is paused.'); }, fail('Couldn’t save your tutor profile.'));
  }
  function removeTutor() {
    if (!window.confirm('Delete your tutor profile? Reviews about you are removed from view too.')) return;
    var p = S.mode === 'sb' ? sbOk(S.sb.from('academic_tutors').delete().eq('user_id', S.uid)) : S.db.doc('actutors/' + S.uid).delete();
    p.then(after).then(function () { S.tform = null; done('Your tutor profile was deleted.'); }, fail('Couldn’t delete it.'));
  }
  function saveReview(tutorId, r) {
    S.busy = true; render();
    var p;
    if (S.mode === 'sb') p = sbOk(S.sb.from('academic_reviews').upsert({ tutor_id: tutorId, reviewer_id: S.uid, stars: r.stars, body: r.text, course: r.course }));
    else { var m = thaw((S.myReviewsDoc || {}).reviews) || {}; m[tutorId] = r; p = S.db.doc('acreviews/' + S.uid).set({ reviews: m, updated: now() }); }
    return p.then(after).then(function () { S.revForm = null; done('Thanks! Your review is posted.'); }, fail('Couldn’t post your review.'));
  }
  function addBookReport(r) {
    if (!S.uid) { S.err = 'Log in to add a book.'; render(); return; }
    if (!S.verified && !S.teamPeek) { S.err = 'Confirm your school email in My profile to add books, so class lists only come from real classmates.'; render(); return; }
    var dup = S.bookReports.some(function (x) { return x.by === S.uid && x.course === r.course && norm(x.title) === norm(r.title) && (x.school === S.school); });
    if (dup) { S.msg = 'You already added that book for ' + r.course + '.'; render(); return; }
    S.busy = true; render();
    var e = { id: rid(), school: S.school, course: r.course, title: r.title, authors: r.authors || '', book: r.book || '', status: r.status || 'required', at: now() }, q;
    if (S.mode === 'sb') q = sbOk(S.sb.from('class_textbooks').insert({ reporter_id: S.uid, school: S.school, course: e.course, title: e.title, authors: e.authors, book_id: e.book || null, status: e.status }));
    else { var d = thaw(S.myBooksDoc) || {}; d.reports = (d.reports || []).concat([e]).slice(-200); d.updated = now(); q = S.db.doc('acbooks/' + S.uid).set(d); }
    q.then(after).then(function () { S.bkForm = null; done('Thanks! Classmates in ' + r.course + ' will see it.'); }, fail('Couldn’t add the book.'));
  }
  function myDoc() { var d = thaw(S.myPostsDoc) || {}; d.posts = d.posts || []; d.replies = d.replies || []; d.name = firstLast(S.name); return d; }
  function addPost(p) {
    S.busy = true; render();
    var q;
    if (S.mode === 'sb') q = sbOk(S.sb.from('class_posts').insert({ author_id: S.uid, author_name: p.name, school: p.school, course: p.course, kind: p.kind, title: p.title, body: p.text, meet_when: p.when || null, meet_where: p.where || null }));
    else { var d = myDoc(); d.posts = d.posts.concat([p]).slice(-200); d.updated = now(); q = S.db.doc('acposts/' + S.uid).set(d); }
    return q.then(after).then(function () { S.pform = null; done(p.kind === 'group' ? 'Study group posted.' : 'Question posted.'); }, fail('Couldn’t post that.'));
  }
  function addReply(postId, text) {
    var r = { id: rid(), post: postId, name: firstLast(S.name), text: text, at: now() }, q;
    if (S.mode === 'sb') q = sbOk(S.sb.from('class_replies').insert({ post_id: postId, author_id: S.uid, author_name: r.name, body: text }));
    else { var d = myDoc(); d.replies = d.replies.concat([r]).slice(-500); d.updated = now(); q = S.db.doc('acposts/' + S.uid).set(d); }
    return q.then(after).then(function () { S.replyText[postId] = ''; done(''); }, fail('Couldn’t send your reply.'));
  }
  function deletePost(id) {
    if (!window.confirm('Delete this post?')) return;
    var q;
    if (S.mode === 'sb') q = sbOk(S.sb.from('class_posts').delete().eq('id', id));
    else { var d = myDoc(); d.posts = d.posts.filter(function (p) { return p.id !== id; }); d.replies = d.replies.filter(function (r) { return r.id !== id; }); q = S.db.doc('acposts/' + S.uid).set(d); }
    q.then(after).then(function () { done('Deleted.'); }, fail('Couldn’t delete it.'));
  }
  function report(kind, id) {
    var why = window.prompt('What’s wrong with this ' + (kind === 'tutor' ? 'tutor profile' : 'post') + '? (For example: exam answers, doing graded work for others, spam, harassment)');
    if (!why || why.trim().length < 5) return;
    var q;
    if (S.mode === 'sb') q = sbOk(S.sb.from('academic_reports').insert({ kind: kind, target_id: String(id), reporter_id: S.uid, reason: why.trim().slice(0, 500) }));
    else q = S.db.doc('acreports/' + S.uid).get().then(function (s) { var it = (s.exists && thaw(s.data()).items) || []; return S.db.doc('acreports/' + S.uid).set({ items: it.concat([{ kind: kind, id: String(id), reason: why.trim().slice(0, 500), at: now() }]).slice(-50) }); });
    q.then(function () { done('Thanks. The Caravan team will look at it.'); }, fail('Couldn’t send the report.'));
  }
  function teamHide(id, kind) {
    var q;
    if (S.mode === 'sb') q = sbOk(S.sb.from(kind === 'reply' ? 'class_replies' : 'class_posts').update({ hidden: true }).eq('id', id));
    else q = S.db.doc('achidden/list').get().then(function (s) { var ids = (s.exists && thaw(s.data()).ids) || []; return S.db.doc('achidden/list').set({ ids: ids.concat([id]).slice(-2000) }); });
    q.then(after).then(function () { done('Hidden from students.'); }, fail('Couldn’t hide it.'));
  }
  function saveOffer(o) {
    var id = o.id || rid();
    S.db.doc('acpartners/' + id).set({ provider: o.provider, title: o.title, details: o.details, code: o.code, url: o.url, schools: o.schools, until: o.until, active: true, updated: now() })
      .then(function () { S.offerForm = null; done('Partner offer saved.'); }, fail('Couldn’t save the offer. Only the Caravan team can add offers.'));
  }
  function deleteOffer(o) { if (window.confirm('Remove the offer from ' + o.provider + '?')) S.db.doc('acpartners/' + o.id).delete().then(function () { done('Offer removed.'); }, fail('Couldn’t remove it.')); }

  // ---------- shared pieces ----------
  function resCard(x) {
    var ci = CATINFO[x.cat] || { icon: '🔗', label: '' };
    return el('a', { class: 'res', href: x.url, target: '_blank', rel: 'noopener noreferrer' }, [
      el('span', { class: 'ri', 'aria-hidden': 'true', text: ci.icon }),
      el('span', { class: 'rb' }, [el('b', { text: x.name }), x.desc ? el('span', { text: x.desc }) : null, el('span', { class: 'rh', text: host(x.url) + ' ↗' })])]);
  }
  function resSection(title, cats, emptyText) {
    var list = resFor(cats);
    return el('section', { class: 'sec' }, [el('h2', { text: title }),
      list.length ? el('div', { class: 'resg' }, list.map(resCard))
        : el('p', { class: 'muted', text: S.key && (D().schools[S.key] || []).length ? emptyText : 'Caravan hasn’t gathered ' + short() + '’s official pages yet. Search your school’s website for “' + (cats[0] === 'textbooks' ? 'course reserves' : cats[0] === 'tutoring' ? 'tutoring center' : 'academic advising') + '”.' })]);
  }
  function notice(text, tone) { return el('p', { class: 'note' + (tone ? ' ' + tone : ''), text: text }); }
  function input(attrs, onval) { var i = el(attrs.rows ? 'textarea' : 'input', attrs); i.addEventListener('input', function (e) { onval(e.target.value); }); return i; }
  function field(label, ctl, hint) { return el('label', { class: 'field' }, [el('span', { text: label }), ctl, hint ? el('span', { class: 'hint', text: hint }) : null]); }

  // ---------- Textbooks ----------
  var LEVELS = { u: 'Undergrad', m: 'Master’s', p: 'PhD' };
  function bookById(id) { return (D().books || []).filter(function (b) { return b.id === id; })[0] || null; }
  function subjectOf(code) {
    var dept = String(code || '').split(' ')[0], map = D().subjectOf || {}, hit = '';
    Object.keys(map).some(function (s) { if ((' ' + map[s] + ' ').indexOf(' ' + dept + ' ') >= 0) { hit = s; return true; } return false; });
    return hit;
  }
  function levelOf(code) {
    var m = / (\d+)/.exec(String(code || '')); if (!m) return '';
    var n = parseInt(m[1], 10), d = m[1].length >= 4 ? Math.floor(n / 1000) : Math.floor(n / 100);
    return d <= 4 ? 'u' : (m[1].length >= 4 ? d <= 7 : d <= 6) ? 'm' : 'p';   // 4-digit: 5000–7999 master’s; 3-digit: 500–699
  }
  function classNames(v) {
    var k = 'caravan.acad.classnames.' + (S.key || 'x');
    try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || '{}'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
    return v || {};
  }
  function words(s) { return String(s || '').toLowerCase().split(/[^a-z0-9&]+/).filter(function (w) { return w.length > 2 && ['and', 'the', 'for', 'intro', 'introduction', 'class', 'course', 'with'].indexOf(w) < 0; }); }
  function libraryFor(code, name, loose) {   // common books for this class's subject and level, best keyword matches first
    var subj = subjectOf(code), lv = levelOf(code), w = words(name);
    var list = (D().books || []).filter(function (b) { return (!subj || b.subject === subj) && (!lv || b.levels.indexOf(lv) >= 0); });
    if (!subj && !w.length) return [];
    var scored = list.map(function (b) { var t = (b.title + ' ' + b.kw).toLowerCase(); return { b: b, s: w.reduce(function (a, x) { return a + (t.indexOf(x) >= 0 ? 1 : 0); }, 0) }; });
    if (w.length) { var top = scored.reduce(function (a, x) { return Math.max(a, x.s); }, 0); scored = scored.filter(function (x) { return x.s > 0 && (loose ? x.s >= 2 : (top < 2 || x.s === top)); }); }
    return scored.sort(function (a, b) { return b.s - a.s || (b.b.free ? 1 : 0) - (a.b.free ? 1 : 0); }).map(function (x) { return x.b; });
  }
  function reportsFor(code) {   // students at this school who said their class uses a book, most reported first
    var g = {};
    S.bookReports.forEach(function (r) {
      if (r.course !== code || S.hidden[r.id] || !(r.school === S.school || (S.key && keyFor(r.school) === S.key))) return;
      var k = norm(r.title); if (!k) return;
      var x = g[k] || (g[k] = { title: r.title, authors: r.authors, book: r.book, n: 0, mine: false, ids: [] });
      x.n++; x.ids.push(r.id); if (r.by === S.uid) x.mine = true; if (!x.authors && r.authors) x.authors = r.authors;
    });
    return Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return b.n - a.n; });
  }
  function freeOk(b) { return !S.bkFree || (b && b.free); }
  function textMatch(t) { var q = S.bkQ.trim().toLowerCase(); return !q || String(t).toLowerCase().indexOf(q) >= 0; }
  function bookRow(o) {   // o: {title, authors, book (library entry or null), badge, source, note, count, onAdd}
    var b = o.book;
    return el('div', { class: 'bk' }, [
      el('div', { class: 'bkt' }, [el('b', { text: o.title || (b && b.title) }), el('span', { class: 'muted small', text: [o.authors || (b && b.authors), o.edition ? o.edition + ' ed.' : ''].filter(Boolean).join(' · ') })]),
      el('div', { class: 'chips' }, [o.badge ? el('span', { class: 'tag ' + (o.badgeTone || ''), text: o.badge }) : null, o.count ? el('span', { class: 'tag', text: o.count + (o.count === 1 ? ' student' : ' students') }) : null,
        b && b.free ? el('span', { class: 'tag ok', text: '✓ Free copy' }) : el('span', { class: 'tag soft', text: 'No free copy' })]),
      o.note ? el('p', { class: 'muted small', text: o.note }) : null,
      el('div', { class: 'acts' }, [
        b && b.free ? el('a', { class: 'btn sm', href: b.free, target: '_blank', rel: 'noopener noreferrer', text: 'Read free ↗' }) : null,
        b && b.free ? el('span', { class: 'muted small', text: 'from ' + b.freeBy + (b.note ? '. ' + b.note : '') }) : el('button', { type: 'button', class: 'ghost sm', text: 'Find it used', onclick: function () { marketIntent({ cat: 'textbooks', q: (o.title || b.title).split(':')[0] }); } }),
        o.source ? el('a', { class: 'link', href: o.source, target: '_blank', rel: 'noopener noreferrer', text: 'Syllabus ↗' }) : null,
        o.onAdd ? el('button', { type: 'button', class: 'link', text: '+ My class uses this', onclick: o.onAdd }) : null])]);
  }
  function classCard(code) {
    var names = classNames(), name = names[code] || '', lv = levelOf(code), subj = subjectOf(code);
    var syl = ((D().classBooks || {})[S.key] || []).filter(function (x) { return x.course === code; });
    var reps = reportsFor(code), lib = libraryFor(code, name || syl.map(function (x) { var b = x.book ? bookById(x.book) : null; return (x.title || '') + ' ' + (b ? b.kw : ''); }).concat(reps.map(function (r) { return r.title; })).join(' '), !name);   // no class name: match on the class's known books
    var shown = {}, rows = [];
    syl.forEach(function (x) {
      var b = x.book ? bookById(x.book) : null;
      if (x.status === 'none') { rows.push(el('p', { class: 'note', text: '📄 ' + short() + '’s syllabus: no textbook to buy. ' + (x.note || '') })); return; }
      if (!freeOk(b) || !textMatch(x.title + ' ' + x.authors)) return;
      if (b) shown[b.id] = 1; shown[norm(x.title)] = 1;
      rows.push(bookRow({ title: x.title, authors: x.authors, edition: x.edition, book: b, badge: '📄 Syllabus · ' + x.status, badgeTone: x.status === 'required' ? 'req' : '', source: x.source, note: x.note }));
    });
    reps.forEach(function (r) {
      var b = r.book ? bookById(r.book) : null;
      if (shown[norm(r.title)] || (b && shown[b.id]) || !freeOk(b) || !textMatch(r.title + ' ' + r.authors)) return;
      if (b) shown[b.id] = 1; shown[norm(r.title)] = 1;
      rows.push(bookRow({ title: r.title, authors: r.authors, book: b, badge: '🙋 Students report', count: r.n, onAdd: r.mine ? null : function () { addBookReport({ course: code, title: r.title, authors: r.authors || '', book: r.book || '', status: 'required' }); } }));
    });
    var libRows = lib.filter(function (b) { return !shown[b.id] && freeOk(b) && textMatch(b.title + ' ' + b.authors); }).slice(0, 4);
    var card = el('article', { class: 'ccard' }, [
      el('div', { class: 'bar' }, [el('h3', { text: code + (name ? ' · ' + name : '') }), el('span', { class: 'tag soft', text: [LEVELS[lv], subj].filter(Boolean).join(' · ') || 'Class' }), el('span', { class: 'sp' }),
        el('button', { type: 'button', class: 'ghost sm', text: '✏️ Edit', 'aria-expanded': String(S.editClass === code), onclick: function () { S.editClass = S.editClass === code ? '' : code; S.editCode = code; S.editName = name; S.err = ''; render(); var t = document.getElementById('cva-ec-code'); if (t) t.focus(); } }),
        el('button', { type: 'button', class: 'ghost sm', text: '🗑 Delete', onclick: function () { deleteClass(code); } })])]);
    if (S.editClass === code) card.appendChild(classEditForm(code));
    rows.forEach(function (r) { card.appendChild(r); });
    if (libRows.length) {
      card.appendChild(el('p', { class: 'muted small', text: (syl.length || reps.length ? 'Also common' : 'Commonly used') + ' for ' + ([LEVELS[lv], subj].filter(Boolean).join(' ').toLowerCase() || 'this subject') + (name ? ' classes like “' + name + '”' : ' classes') + '. Check your syllabus.' }));
      libRows.forEach(function (b) { card.appendChild(bookRow({ book: b, badge: '📚 Common', onAdd: function () { addBookReport({ course: code, title: b.title, authors: b.authors, book: b.id, status: 'required' }); } })); });
    }
    if (!rows.length && !libRows.length) card.appendChild(el('p', { class: 'muted small', text: S.bkFree || S.bkQ ? 'Nothing matches your filters for this class.' : 'No books known for this class yet. Add a class name above, or tell other students which book it uses.' }));
    card.appendChild(S.bkForm && S.bkForm.course === code ? bookForm() : el('button', { type: 'button', class: 'ghost sm', text: '+ Add the book this class uses', onclick: function () { S.bkForm = { course: code, title: '', authors: '', status: 'required' }; render(); var t = document.getElementById('cva-bk-t'); if (t) t.focus(); } }));
    return card;
  }
  function quickRemove(code) {   // the × on a class chip: remove right away, with Undo
    var l = myClasses(), idx = l.indexOf(code), m = classNames();
    S.undo = { code: code, name: m[code] || '', index: idx };
    myClasses(l.filter(function (c) { return c !== code; })); delete m[code]; classNames(m);
    if (S.bkOnly === code) S.bkOnly = ''; if (S.editClass === code) S.editClass = '';
    S.msg = ''; render();
  }
  function deleteClass(code) {
    if (!window.confirm('Remove ' + code + ' from your classes?')) return;
    myClasses(myClasses().filter(function (c) { return c !== code; }));
    var m = classNames(); delete m[code]; classNames(m);
    if (S.bkOnly === code) S.bkOnly = ''; if (S.editClass === code) S.editClass = '';
    S.msg = code + ' removed from your classes.'; render();
  }
  function classEditForm(code) {
    return el('form', { class: 'box', onsubmit: function (e) {
      e.preventDefault();
      var nc = courseCode(S.editCode);
      if (!nc) { S.err = 'Type a class code like CS 1331 or MATH 1554.'; render(); return; }
      var list = myClasses();
      if (nc !== code && list.indexOf(nc) >= 0) { S.err = nc + ' is already in your classes.'; render(); return; }
      myClasses(list.map(function (c) { return c === code ? nc : c; }));
      var m = classNames(); delete m[code]; if (S.editName.trim()) m[nc] = S.editName.trim().slice(0, 60); classNames(m);
      if (S.bkOnly === code) S.bkOnly = nc;
      S.editClass = ''; S.err = ''; S.msg = 'Saved ' + nc + '.'; render();
    } }, [el('b', { text: 'Edit ' + code }),
      el('div', { class: 'two' }, [field('Class code', input({ id: 'cva-ec-code', value: S.editCode, maxlength: 20, placeholder: 'e.g. MATH 1554' }, function (v) { S.editCode = v; })),
        field('Class name (optional)', input({ value: S.editName, maxlength: 60, placeholder: 'e.g. Linear Algebra' }, function (v) { S.editName = v; }), 'A name helps Caravan match common books.')]),
      el('div', { class: 'acts' }, [el('button', { type: 'submit', class: 'btn sm', text: 'Save' }), el('button', { type: 'button', class: 'ghost sm', text: 'Cancel', onclick: function () { S.editClass = ''; S.err = ''; render(); } }),
        el('button', { type: 'button', class: 'link', text: 'Delete this class', onclick: function () { deleteClass(code); } })])]);
  }
  function bookForm() {
    var f = S.bkForm, st = el('select', { 'aria-label': 'Required or recommended' }, [['required', 'Required'], ['recommended', 'Recommended'], ['optional', 'Optional']].map(function (x) { var o = el('option', { value: x[0], text: x[1] }); if (f.status === x[0]) o.selected = true; return o; }));
    st.addEventListener('change', function (e) { f.status = e.target.value; });
    return el('form', { class: 'box', onsubmit: function (e) {
      e.preventDefault();
      if (!S.uid) { S.err = 'Log in to add a book.'; render(); return; }
      if (f.title.trim().length < 3) { S.err = 'Type the book’s title.'; render(); return; }
      var b = (D().books || []).filter(function (x) { return norm(x.title) === norm(f.title); })[0];
      addBookReport({ course: f.course, title: f.title.trim().slice(0, 160), authors: (f.authors.trim() || (b ? b.authors : '')).slice(0, 120), book: b ? b.id : '', status: f.status });
    } }, [el('b', { text: 'Which book does ' + f.course + ' use?' }),
      el('div', { class: 'two' }, [field('Title', input({ id: 'cva-bk-t', list: 'cva-bk-list', value: f.title, maxlength: 160, placeholder: 'Start typing, e.g. Calculus' }, function (v) { f.title = v; })),
        field('Author (optional)', input({ value: f.authors, maxlength: 120, placeholder: 'e.g. Stewart' }, function (v) { f.authors = v; }))]),
      el('datalist', { id: 'cva-bk-list' }, (D().books || []).map(function (b) { return el('option', { value: b.title, label: b.authors }); })),
      el('div', { class: 'two' }, [field('Your professor says it’s', st), el('span')]),
      el('p', { class: 'muted small', text: 'Other students at ' + short() + ' see the title and how many students reported it, not who. Don’t upload or link copies of paid books.' }),
      el('div', { class: 'acts' }, [el('button', { type: 'submit', class: 'btn sm', disabled: S.busy || false, text: 'Add book' }), el('button', { type: 'button', class: 'ghost sm', text: 'Cancel', onclick: function () { S.bkForm = null; S.err = ''; render(); } })])]);
  }
  function bkFilters(subs) {
    var sel = el('select', { 'aria-label': 'Subject' }, [el('option', { value: '', text: 'All subjects' })].concat(subs.map(function (s) { var o = el('option', { value: s, text: s }); if (S.bkSubject === s) o.selected = true; return o; })));
    sel.addEventListener('change', function (e) { S.bkSubject = e.target.value; render(); });
    var fr = el('input', { type: 'checkbox', checked: S.bkFree }); fr.addEventListener('change', function (e) { S.bkFree = e.target.checked; render(); });
    return el('div', { class: 'filt' }, [
      el('div', { class: 'pills', role: 'group', 'aria-label': 'Level' }, [['', 'All levels'], ['u', 'Undergrad'], ['m', 'Master’s'], ['p', 'PhD']].map(function (x) { return el('button', { type: 'button', class: 'pill', 'aria-pressed': String(S.bkLevel === x[0]), text: x[1], onclick: function () { S.bkLevel = x[0]; render(); } }); })),
      sel, input({ type: 'search', id: 'cva-bk-q', value: S.bkQ, placeholder: 'Search books', 'aria-label': 'Search books' }, function (v) { S.bkQ = v; render(); }),
      el('label', { class: 'c' }, [fr, 'Free copies only'])]);
  }
  function textbooks(page) {
    var subs = []; (D().books || []).forEach(function (b) { if (subs.indexOf(b.subject) < 0) subs.push(b.subject); }); subs.sort();
    var mine = myClasses(), names = classNames();
    if (!S.verified && !S.teamPeek) page.appendChild(notice('You can browse every textbook now. Confirm your school email in My profile to add the book your class uses, and to open Tutoring and Class help.'));
    var sec = el('section', { class: 'sec' }, [el('h2', { text: 'Textbooks for your classes' }),
      el('p', { class: 'muted', text: 'Add your classes to see the book each one uses: from ' + short() + '’s syllabus when Caravan has it, from what classmates report, and the books commonly used for that subject. Free copies are linked only when the author or publisher offers one.' })]);
    var ci = input({ id: 'cva-tb-code', value: S.classAdd, maxlength: 20, placeholder: 'Class code, e.g. MATH 1554', 'aria-label': 'Class code' }, function (v) { S.classAdd = v; });
    var cn = input({ id: 'cva-tb-name', value: S.classAddName, maxlength: 60, placeholder: 'Class name (optional), e.g. Linear Algebra', 'aria-label': 'Class name' }, function (v) { S.classAddName = v; });
    sec.appendChild(el('form', { class: 'row', onsubmit: function (e) {
      e.preventDefault(); var c = courseCode(S.classAdd);
      if (!c) { S.err = 'Type a class code like CS 1331 or MATH 1554.'; render(); return; }
      var mc = myClasses(); if (mc.indexOf(c) < 0) myClasses([c].concat(mc));
      if (S.classAddName.trim()) { var m = classNames(); m[c] = S.classAddName.trim().slice(0, 60); classNames(m); }
      S.classAdd = ''; S.classAddName = ''; S.bkOnly = ''; S.err = ''; render();
    } }, [ci, cn, el('button', { type: 'submit', class: 'btn', text: '+ Add class' })]));
    if (mine.length) {
      sec.appendChild(el('div', { class: 'pills', role: 'group', 'aria-label': 'Show classes' }, [el('button', { type: 'button', class: 'pill', 'aria-pressed': String(!S.bkOnly), text: 'All my classes', onclick: function () { S.bkOnly = ''; render(); } })]
        .concat(mine.map(function (c) { return el('span', { class: 'pillx' + (S.bkOnly === c ? ' on' : '') }, [
          el('button', { type: 'button', class: 'pill', 'aria-pressed': String(S.bkOnly === c), text: c, onclick: function () { S.bkOnly = S.bkOnly === c ? '' : c; render(); } }),
          el('button', { type: 'button', class: 'px', 'aria-label': 'Remove ' + c + ' from my classes', title: 'Remove ' + c, text: '×', onclick: function () { quickRemove(c); } })]); }))));
    if (S.undo) sec.appendChild(el('div', { class: 'ok', role: 'status' }, [S.undo.code + ' removed from your classes. ', el('button', { type: 'button', class: 'link', text: 'Undo', onclick: function () {
      var u = S.undo, l = myClasses(); if (l.indexOf(u.code) < 0) { l.splice(Math.min(u.index, l.length), 0, u.code); myClasses(l); } if (u.name) { var m = classNames(); m[u.code] = u.name; classNames(m); } S.undo = null; render(); } })]));
      sec.appendChild(bkFilters(subs));
      var show = mine.filter(function (c) { return (!S.bkOnly || c === S.bkOnly) && (!S.bkLevel || levelOf(c) === S.bkLevel) && (!S.bkSubject || subjectOf(c) === S.bkSubject); });
      if (!show.length) sec.appendChild(el('p', { class: 'muted', text: 'None of your classes match these filters.' }));
      show.forEach(function (c) { sec.appendChild(classCard(c)); });
    } else {
      var syl = ((D().classBooks || {})[S.key] || []).map(function (x) { return x.course; }).filter(function (c, i, a) { return a.indexOf(c) === i; });
      sec.appendChild(el('p', { class: 'muted', text: syl.length ? 'Caravan has syllabus books for ' + syl.length + ' ' + short() + ' classes. Tap one to add it:' : 'You haven’t added any classes yet.' }));
      if (syl.length) sec.appendChild(el('div', { class: 'chips' }, syl.map(function (c) { return el('button', { type: 'button', class: 'chip', text: c, onclick: function () { myClasses([c].concat(myClasses())); render(); } }); })));
    }
    page.appendChild(sec);
    // the whole library
    var lib = (D().books || []).filter(function (b) { return (!S.bkLevel || b.levels.indexOf(S.bkLevel) >= 0) && (!S.bkSubject || b.subject === S.bkSubject) && freeOk(b) && textMatch(b.title + ' ' + b.authors + ' ' + b.kw + ' ' + b.subject); })
      .sort(function (a, b) { return (b.free ? 1 : 0) - (a.free ? 1 : 0) || a.subject.localeCompare(b.subject); });
    var lsec = el('section', { class: 'sec', id: 'cva-library' }, [el('h2', { text: 'Textbook library' + (S.bkOnly ? ' (all classes)' : '') }),
      el('p', { class: 'muted', text: (D().books || []).length + ' textbooks widely used in undergrad, master’s and PhD classes. ' + (D().books || []).filter(function (b) { return b.free; }).length + ' have a free, legal copy from the author, publisher or an open-textbook project (links checked ' + (D().booksChecked || '') + ').' })]);
    if (!mine.length) lsec.appendChild(bkFilters(subs));
    var cap = S.libMore ? lib.length : 18;
    lsec.appendChild(lib.length ? el('div', { class: 'bkg' }, lib.slice(0, cap).map(function (b) { return bookRow({ book: b, badge: b.subject + ' · ' + b.levels.split('').map(function (l) { return LEVELS[l]; }).join(', ') }); }))
      : el('p', { class: 'muted', text: 'No textbook matches these filters.' }));
    if (lib.length > cap) lsec.appendChild(el('button', { type: 'button', class: 'ghost', text: 'Show all ' + lib.length, onclick: function () { S.libMore = true; render(); } }));
    page.appendChild(lsec);
    page.appendChild(resSection('Free from ' + short(), ['textbooks'], 'No textbook program found on ' + short() + '’s site yet. Ask at the library circulation desk: most libraries keep required textbooks on course reserve to borrow for a few hours.'));
    page.appendChild(el('section', { class: 'sec' }, [el('h2', { text: 'Used textbooks from students at ' + short() }),
      el('p', { class: 'muted', text: 'Buy, sell or swap books with verified students. Listings go through the same checks as the Marketplace, and you message the seller on Caravan.' }),
      el('div', { class: 'acts' }, [
        el('button', { type: 'button', class: 'btn', text: '📚 Browse textbooks for sale', onclick: function () { marketIntent({ cat: 'textbooks' }); } }),
        el('button', { type: 'button', class: 'ghost', text: '+ Sell a textbook', onclick: function () { marketIntent({ cat: 'textbooks', sell: true }); } })])]));
    // partner offers
    var offers = S.offers.filter(function (o) { return (!o.schools || !o.schools.length || o.schools.indexOf(S.key) >= 0) && (!o.until || o.until >= now().slice(0, 10)); });
    var psec = el('section', { class: 'sec' }, [el('h2', { text: 'Caravan partner discounts' })]);
    if (!offers.length) psec.appendChild(el('p', { class: 'muted', text: 'No partner offers yet. Caravan is asking textbook sellers and rental services for discounts only Caravan students get, and they’ll show up here.' }));
    else psec.appendChild(el('div', { class: 'resg' }, offers.map(function (o) {
      return el('div', { class: 'res offer' }, [el('span', { class: 'ri', 'aria-hidden': 'true', text: '🏷️' }), el('span', { class: 'rb' }, [
        el('b', { text: o.provider + ': ' + o.title }), o.details ? el('span', { text: o.details }) : null,
        o.code ? el('span', { class: 'code' }, ['Code: ', el('b', { text: o.code })]) : null,
        o.until ? el('span', { class: 'rh', text: 'Valid until ' + o.until }) : null,
        el('span', { class: 'acts' }, [o.url ? el('a', { class: 'ghost sm', href: o.url, target: '_blank', rel: 'noopener noreferrer', text: 'Get the offer ↗' }) : null,
          S.mode === 'db' && S.canEdit ? el('button', { type: 'button', class: 'ghost sm', text: 'Remove', onclick: function () { deleteOffer(o); } }) : null])])]);
    })));
    if (S.mode === 'db' && S.canEdit) psec.appendChild(offerTeam());
    if (S.mode === 'sb' && S.isTeam) psec.appendChild(el('p', { class: 'muted small', text: 'Team: add offers as rows in Supabase → academic_offers (leave schools empty for every school).' }));
    page.appendChild(psec);
  }
  function marketIntent(o) { try { sessionStorage.setItem('caravan.market.intent', JSON.stringify(o)); } catch (e) {} go('market'); }
  function offerTeam() {
    if (!S.offerForm) return el('button', { type: 'button', class: 'ghost', text: '🛡️ Team: add a partner offer', onclick: function () { S.offerForm = { provider: '', title: '', details: '', code: '', url: '', schools: '', until: '' }; render(); } });
    var f = S.offerForm, b = function (k, attrs) { return input(Object.assign({ value: f[k] }, attrs || {}), function (v) { f[k] = v; }); };
    return el('form', { class: 'box', onsubmit: function (e) {
      e.preventDefault();
      if (!f.provider.trim() || !f.title.trim()) { S.err = 'Add the provider and the offer.'; render(); return; }
      if (f.url && !/^https:\/\//.test(f.url.trim())) { S.err = 'The link must start with https://'; render(); return; }
      saveOffer({ provider: f.provider.trim().slice(0, 80), title: f.title.trim().slice(0, 120), details: f.details.trim().slice(0, 500), code: f.code.trim().slice(0, 40), url: f.url.trim().slice(0, 300),
        schools: f.schools.split(/[,\s]+/).map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean), until: f.until });
    } }, [el('b', { text: 'Team: add a partner offer (only offers a partner has agreed to)' }),
      el('div', { class: 'two' }, [field('Provider', b('provider', { maxlength: 80, placeholder: 'e.g. a textbook rental service' })), field('Offer', b('title', { maxlength: 120, placeholder: '15% off textbook rentals' }))]),
      field('Details', b('details', { rows: 2, maxlength: 500 })),
      el('div', { class: 'two' }, [field('Code (optional)', b('code', { maxlength: 40 })), field('Link (https)', b('url', { maxlength: 300 }))]),
      el('div', { class: 'two' }, [field('Schools (keys, blank = all)', b('schools', { placeholder: 'gatech, gsu' })), field('Valid until (optional)', b('until', { type: 'date' }))]),
      el('div', { class: 'acts' }, [el('button', { type: 'submit', class: 'btn', text: 'Save offer' }), el('button', { type: 'button', class: 'ghost', text: 'Cancel', onclick: function () { S.offerForm = null; render(); } })])]);
  }

  // ---------- Tutoring ----------
  function ratingOf(id) { var r = S.reviews.filter(function (x) { return x.tutor === id; }); return { n: r.length, avg: r.length ? r.reduce(function (a, x) { return a + (+x.stars || 0); }, 0) / r.length : 0, list: r }; }
  function schoolTutors() {
    var sk = S.key;
    return S.tutors.filter(function (t) { return t.active !== false && (t.school === S.school || (sk && keyFor(t.school) === sk)); });
  }
  function tutorCard(t, compact) {
    var rt = ratingOf(t.id), mine = t.id === S.uid, open = S.openRev === t.id;
    return el('article', { class: 'tcard' }, [
      el('div', { class: 'thead' }, [el('span', { class: 'av', 'aria-hidden': 'true', text: (t.name || '?').charAt(0).toUpperCase() }),
        el('div', null, [el('b', { text: t.name + (mine ? ' (you)' : '') }), el('span', { class: 'muted', text: '✓ Verified student · ' + (t.format || 'Online or in person') })]),
        el('span', { class: 'rate' + (t.paid ? '' : ' free'), text: t.paid ? '$' + t.rate + '/hr' : 'Free' })]),
      el('div', { class: 'chips' }, (t.courses || []).slice(0, 12).map(function (c) { return el('button', { type: 'button', class: 'chip', text: c, title: 'Open the ' + c + ' class page', onclick: function () { openCourse(c); } }); })),
      !compact && t.about ? el('p', { class: 'desc', text: t.about }) : null,
      !compact && t.avail ? el('p', { class: 'muted small', text: '🗓 ' + t.avail }) : null,
      el('div', { class: 'acts' }, [
        rt.n ? el('span', { class: 'stars', 'aria-label': rt.avg.toFixed(1) + ' out of 5 from ' + rt.n + ' reviews', text: stars(rt.avg) + ' ' + rt.avg.toFixed(1) + ' (' + rt.n + ')' }) : el('span', { class: 'muted small', text: 'No reviews yet' }),
        mine ? null : el('button', { type: 'button', class: 'btn sm', text: 'Message', onclick: function () { if (window.CaravanDM) window.CaravanDM.open({ id: t.id, name: t.name, school: t.school }); else { S.err = 'Messages aren’t available here yet.'; render(); } } }),
        el('button', { type: 'button', class: 'ghost sm', 'aria-expanded': String(open), text: open ? 'Hide reviews' : 'Reviews', onclick: function () { S.openRev = open ? '' : t.id; S.revForm = null; render(); } }),
        mine ? null : el('button', { type: 'button', class: 'link', text: 'Report', onclick: function () { report('tutor', t.id); } })]),
      open ? reviewsBox(t, rt) : null]);
  }
  function reviewsBox(t, rt) {
    var box = el('div', { class: 'revs' });
    if (!rt.list.length) box.appendChild(el('p', { class: 'muted small', text: 'No reviews yet.' }));
    rt.list.slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); }).forEach(function (r) {
      box.appendChild(el('div', { class: 'rev' }, [el('span', { class: 'stars', text: stars(r.stars) }), r.course ? el('span', { class: 'muted small', text: ' · ' + r.course }) : null, el('p', { text: r.text || '' }), el('span', { class: 'muted small', text: when(r.at) })]));
    });
    if (t.id !== S.uid) {
      if (!S.revForm) box.appendChild(el('button', { type: 'button', class: 'ghost sm', text: '★ Leave a review', onclick: function () { var mine = rt.list.filter(function (r) { return r.by === S.uid; })[0]; S.revForm = { stars: mine ? mine.stars : 5, text: mine ? mine.text : '', course: mine ? mine.course || '' : '' }; render(); } }));
      else {
        var f = S.revForm, sel = el('select', { 'aria-label': 'Stars' }, [5, 4, 3, 2, 1].map(function (n) { var o = el('option', { value: String(n), text: stars(n) + ' (' + n + ')' }); if (+f.stars === n) o.selected = true; return o; }));
        sel.addEventListener('change', function (e) { f.stars = +e.target.value; });
        box.appendChild(el('form', { class: 'box', onsubmit: function (e) { e.preventDefault(); if (f.text.trim().length < 10) { S.err = 'Write at least a sentence about how the session went.'; render(); return; } saveReview(t.id, { stars: +f.stars, text: f.text.trim().slice(0, 600), course: courseCode(f.course) || '', at: now() }); } }, [
          el('p', { class: 'muted small', text: 'Only review a tutor you’ve had a session with. One review per tutor; posting again updates it.' }),
          el('div', { class: 'two' }, [field('Rating', sel), field('Class (optional)', input({ value: f.course, maxlength: 20, placeholder: 'CS 1331' }, function (v) { f.course = v; }))]),
          field('Your review', input({ rows: 3, maxlength: 600, value: f.text, placeholder: 'How did they help? Were they on time and clear?' }, function (v) { f.text = v; })),
          el('div', { class: 'acts' }, [el('button', { type: 'submit', class: 'btn sm', disabled: S.busy || false, text: 'Post review' }), el('button', { type: 'button', class: 'ghost sm', text: 'Cancel', onclick: function () { S.revForm = null; render(); } })])]));
      }
    }
    return box;
  }
  function tutoring(page) {
    page.appendChild(resSection('Free tutoring at ' + short(), ['tutoring', 'writing'], 'No tutoring center found on ' + short() + '’s site yet.'));
    var mine = S.tutors.filter(function (t) { return t.id === S.uid; })[0];
    var q = S.tq.trim().toLowerCase(), cc = courseCode(S.tq);
    var list = schoolTutors().filter(function (t) { return !q || (t.name + ' ' + (t.courses || []).join(' ') + ' ' + (t.about || '')).toLowerCase().indexOf(q) >= 0 || (cc && (t.courses || []).indexOf(cc) >= 0); })
      .sort(function (a, b) { return ratingOf(b.id).avg - ratingOf(a.id).avg || String(b.updated).localeCompare(String(a.updated)); });
    var sec = el('section', { class: 'sec' }, [el('div', { class: 'bar' }, [el('h2', { text: 'Peer tutors at ' + short() }), el('span', { class: 'sp' }),
      S.tform ? null : el('button', { type: 'button', class: mine ? 'ghost' : 'btn', text: mine ? '✏️ Edit my tutor profile' : '+ Become a peer tutor', onclick: function () { S.tform = tutorForm(mine); render(); } })]),
      el('p', { class: 'muted', text: 'Verified students at ' + short() + ' who did well in a class and offer to help. Message them on Caravan to set up a session.' })]);
    if (S.tform) sec.appendChild(tutorFormEl());
    sec.appendChild(input({ type: 'search', id: 'cva-tq', value: S.tq, placeholder: 'Search by class (e.g. MATH 1552) or name', 'aria-label': 'Search tutors' }, function (v) { S.tq = v; render(); }));
    sec.appendChild(list.length ? el('div', { class: 'tg' }, list.map(function (t) { return tutorCard(t); }))
      : el('p', { class: 'muted', text: schoolTutors().length ? 'No tutor matches that search yet.' : 'No peer tutors at ' + short() + ' yet. Did well in a class? Be the first to offer help.' }));
    sec.appendChild(notice('Peer tutors help you learn. They won’t do graded homework, take-home exams or projects for you, and asking them to is an academic integrity violation at every school.'));
    page.appendChild(sec);
  }
  function tutorForm(t) {
    t = t || {};
    return { courses: (t.courses || []).join(', '), paid: !!t.paid, rate: t.rate || '', format: t.format || FORMATS[2], about: t.about || '', avail: t.avail || '', ok1: !!t.courses, ok2: !!t.paid, active: t.active !== false, existing: !!t.courses };
  }
  function tutorFormEl() {
    var f = S.tform, fmt = el('select', null, FORMATS.map(function (x) { var o = el('option', { value: x, text: x }); if (f.format === x) o.selected = true; return o; }));
    fmt.addEventListener('change', function (e) { f.format = e.target.value; });
    var paid = el('select', null, [['free', 'Free (volunteer)'], ['paid', 'Paid']].map(function (x) { var o = el('option', { value: x[0], text: x[1] }); if ((f.paid ? 'paid' : 'free') === x[0]) o.selected = true; return o; }));
    paid.addEventListener('change', function (e) { f.paid = e.target.value === 'paid'; render(); });
    var c1 = el('input', { type: 'checkbox', checked: f.ok1 }); c1.addEventListener('change', function (e) { f.ok1 = e.target.checked; });
    var c2 = el('input', { type: 'checkbox', checked: f.ok2 }); c2.addEventListener('change', function (e) { f.ok2 = e.target.checked; });
    return el('form', { class: 'box', onsubmit: function (e) {
      e.preventDefault();
      var courses = f.courses.split(/[,;\n]+/).map(courseCode).filter(Boolean).filter(function (c, i, a) { return a.indexOf(c) === i; }).slice(0, 15);
      if (!S.uid) { S.err = 'Log in to become a tutor.'; render(); return; }
      if (!courses.length) { S.err = 'Add at least one class code, like MATH 1552 or CS 1331.'; render(); return; }
      if (f.about.trim().length < 30) { S.err = 'Tell students a bit more about how you can help (at least 30 characters).'; render(); return; }
      if (f.paid && !(+f.rate > 0 && +f.rate <= 200)) { S.err = 'Enter an hourly rate between $1 and $200.'; render(); return; }
      if (!f.ok1 || (f.paid && !f.ok2)) { S.err = 'Confirm the statements at the bottom.'; render(); return; }
      saveTutor({ name: firstLast(S.name), school: S.school, courses: courses, paid: f.paid, rate: f.paid ? Math.round(+f.rate) : 0, format: f.format, about: f.about.trim().slice(0, 800), avail: f.avail.trim().slice(0, 160), active: f.active, updated: now() })
        .then(function () { if (!S.err) S.tform = null; render(); });
    } }, [el('b', { text: f.existing ? 'Your tutor profile' : 'Become a peer tutor' }),
      el('p', { class: 'muted small', text: 'Students see your first name, last initial, school and what you write here. Don’t add your phone number or email. Students message you on Caravan.' }),
      field('Classes you can help with', input({ value: f.courses, maxlength: 300, placeholder: 'MATH 1552, CS 1331, PHYS 2211' }, function (v) { f.courses = v; }), 'Use the course codes from your school’s catalog, separated by commas.'),
      field('About you', input({ rows: 3, maxlength: 800, value: f.about, placeholder: 'Your major and year, the grade you got, how you like to explain things, languages you can tutor in…' }, function (v) { f.about = v; })),
      el('div', { class: 'two' }, [field('Format', fmt), field('When you’re free (optional)', input({ value: f.avail, maxlength: 160, placeholder: 'Weekday evenings, Sunday afternoons' }, function (v) { f.avail = v; }))]),
      el('div', { class: 'two' }, [field('Free or paid', paid), f.paid ? field('Rate (USD per hour)', input({ type: 'number', min: 1, max: 200, step: 1, value: f.rate }, function (v) { f.rate = v; })) : el('span')]),
      f.paid ? notice('On an F-1 or J-1 visa? Being paid for tutoring outside a job your university runs can count as unauthorized employment and put your status at risk. Ask your international student office before you charge anything, or tutor for free.', 'warn') : null,
      el('label', { class: 'c' }, [c1, 'I’ll help students learn. I won’t complete graded work, exams or take-home tests for anyone, and I’ll follow ' + short() + '’s academic integrity rules.']),
      f.paid ? el('label', { class: 'c' }, [c2, 'I’m allowed to be paid for tutoring (for example, I’m a U.S. citizen or permanent resident, or my international office confirmed it’s allowed).']) : null,
      f.existing ? el('label', { class: 'c' }, [(function () { var c = el('input', { type: 'checkbox', checked: f.active }); c.addEventListener('change', function (e) { f.active = e.target.checked; }); return c; })(), 'Show my profile to students (untick to pause)']) : null,
      el('div', { class: 'acts' }, [el('button', { type: 'submit', class: 'btn', disabled: S.busy || false, text: S.busy ? 'Saving…' : f.existing ? 'Save changes' : 'Publish my tutor profile' }),
        el('button', { type: 'button', class: 'ghost', text: 'Cancel', onclick: function () { S.tform = null; S.err = ''; render(); } }),
        f.existing ? el('button', { type: 'button', class: 'link', text: 'Delete my tutor profile', onclick: removeTutor }) : null])]);
  }

  // ---------- Class help ----------
  function myClasses(v) {
    var k = 'caravan.acad.classes.' + (S.key || 'x');
    try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || '[]'); localStorage.setItem(k, JSON.stringify(v.slice(0, 12))); } catch (e) {}
    return v || [];
  }
  function openCourse(c) {
    var code = courseCode(c); if (!code) return;
    S.course = code; S.pform = null; S.openPost = ''; S.err = ''; S.msg = '';
    var mc = myClasses(); if (mc.indexOf(code) < 0) myClasses([code].concat(mc));
    if (S.tab !== 'classes') { S.tab = 'classes'; go('acad-classes'); }
    render(); window.scrollTo && window.scrollTo(0, 0);
  }
  function schoolPosts() { return S.posts.filter(function (p) { return !S.hidden[p.id] && (p.school === S.school || (S.key && keyFor(p.school) === S.key)); }); }
  function classes(page) {
    if (S.course) { classPage(page); return; }
    var qi = input({ id: 'cva-cq', value: S.courseQ, maxlength: 20, placeholder: 'e.g. CS 1331', 'aria-label': 'Class code' }, function (v) { S.courseQ = v; });
    page.appendChild(el('section', { class: 'sec' }, [el('h2', { text: 'Find your class' }),
      el('p', { class: 'muted', text: 'Each class at ' + short() + ' has a page where verified students ask questions and set up study groups.' }),
      el('form', { class: 'row', role: 'search', onsubmit: function (e) { e.preventDefault(); if (!courseCode(S.courseQ)) { S.err = 'Type a class code like CS 1331 or MATH 1552.'; render(); return; } openCourse(S.courseQ); S.courseQ = ''; } },
        [qi, el('button', { type: 'submit', class: 'btn', text: 'Open class' })])]));
    var mc = myClasses();
    if (mc.length) page.appendChild(el('section', { class: 'sec' }, [el('h2', { text: 'Your classes' }), el('div', { class: 'chips' }, mc.map(function (c) {
      return el('span', { class: 'chipx' }, [el('button', { type: 'button', class: 'chip', text: c, onclick: function () { openCourse(c); } }),
        el('button', { type: 'button', class: 'x', 'aria-label': 'Remove ' + c, text: '×', onclick: function () { myClasses(myClasses().filter(function (x) { return x !== c; })); render(); } })]);
    }))]));
    var counts = {}; schoolPosts().forEach(function (p) { var c = counts[p.course] || (counts[p.course] = { n: 0, last: '' }); c.n++; if (p.at > c.last) c.last = p.at; });
    var act = Object.keys(counts).sort(function (a, b) { return counts[b].last.localeCompare(counts[a].last); }).slice(0, 30);
    page.appendChild(el('section', { class: 'sec' }, [el('h2', { text: 'Active classes at ' + short() }),
      act.length ? el('div', { class: 'resg' }, act.map(function (c) {
        return el('button', { type: 'button', class: 'res cls', onclick: function () { openCourse(c); } }, [el('span', { class: 'ri', 'aria-hidden': 'true', text: '💬' }), el('span', { class: 'rb' }, [el('b', { text: c }), el('span', { class: 'muted', text: counts[c].n + (counts[c].n === 1 ? ' post' : ' posts') + ' · last ' + when(counts[c].last) })])]);
      })) : el('p', { class: 'muted', text: 'No class pages have posts yet. Open one of your classes and ask the first question.' })]));
    page.appendChild(notice('Don’t post exam questions, graded homework answers or anything your syllabus says not to share. Ask about concepts, and find study partners.'));
  }
  function classPage(page) {
    var c = S.course, posts = schoolPosts().filter(function (p) { return p.course === c; });
    var qs = posts.filter(function (p) { return p.kind !== 'group'; }), gs = posts.filter(function (p) { return p.kind === 'group'; });
    var tutors = schoolTutors().filter(function (t) { return (t.courses || []).indexOf(c) >= 0; });
    page.appendChild(el('div', { class: 'bar' }, [el('button', { type: 'button', class: 'ghost sm', text: '← All classes', onclick: function () { S.course = ''; S.pform = null; render(); } }),
      el('h2', { class: 'big', text: c }), el('span', { class: 'muted', text: short() })]));
    var main = el('div', { class: 'cmain' }), side = el('aside', { class: 'cside', 'aria-label': 'Help for ' + c });
    page.appendChild(el('div', { class: 'cgrid' }, [main, side]));
    main.appendChild(el('div', { class: 'seg', role: 'tablist', 'aria-label': 'Posts' }, [['question', 'Questions (' + qs.length + ')'], ['group', 'Study groups (' + gs.length + ')']].map(function (x) {
      return el('button', { type: 'button', role: 'tab', 'aria-selected': String(S.ckind === x[0]), text: x[1], onclick: function () { S.ckind = x[0]; S.pform = null; render(); } });
    })));
    if (!S.pform) main.appendChild(el('button', { type: 'button', class: 'btn', text: S.ckind === 'group' ? '+ Start a study group' : '+ Ask a question', onclick: function () { S.pform = { title: '', text: '', when: '', where: '' }; render(); var t = document.getElementById('cva-pt'); if (t) t.focus(); } }));
    else main.appendChild(postForm());
    var list = S.ckind === 'group' ? gs : qs;
    if (!list.length) main.appendChild(el('p', { class: 'muted', text: S.ckind === 'group' ? 'No study groups for ' + c + ' yet. Start one: pick a time and a place on campus or online.' : 'No questions about ' + c + ' yet.' }));
    list.forEach(function (p) { main.appendChild(postCard(p)); });
    side.appendChild(el('h3', { text: 'Tutors for ' + c }));
    if (tutors.length) tutors.slice(0, 4).forEach(function (t) { side.appendChild(tutorCard(t, true)); });
    else side.appendChild(el('p', { class: 'muted small', text: 'No peer tutors list ' + c + ' yet.' }));
    side.appendChild(el('button', { type: 'button', class: 'ghost sm', text: 'All peer tutors →', onclick: function () { S.tq = c; S.tab = 'tutoring'; go('acad-tutoring'); render(); } }));
    var free = resFor(['tutoring']).slice(0, 2);
    if (free.length) { side.appendChild(el('h3', { text: 'Free help at ' + short() })); free.forEach(function (x) { side.appendChild(resCard(x)); }); }
    side.appendChild(el('h3', { text: 'Books for ' + c }));
    side.appendChild(el('div', { class: 'acts' }, [el('button', { type: 'button', class: 'ghost sm', text: 'Used books', onclick: function () { marketIntent({ cat: 'textbooks', q: c }); } }),
      el('button', { type: 'button', class: 'ghost sm', text: 'Free textbooks', onclick: function () { S.tab = 'textbooks'; go('acad-textbooks'); render(); } })]));
  }
  function postForm() {
    var f = S.pform, grp = S.ckind === 'group';
    return el('form', { class: 'box', onsubmit: function (e) {
      e.preventDefault();
      if (!S.uid) { S.err = 'Log in to post.'; render(); return; }
      if (f.title.trim().length < 6) { S.err = grp ? 'Give the study group a short title (e.g. “Midterm 2 review”).' : 'Write your question in a sentence (at least 6 characters).'; render(); return; }
      if (grp && (!f.when.trim() || !f.where.trim())) { S.err = 'Add when and where the group meets.'; render(); return; }
      addPost({ id: rid(), name: firstLast(S.name), school: S.school, course: S.course, kind: grp ? 'group' : 'question', title: f.title.trim().slice(0, 140), text: f.text.trim().slice(0, 2000),
        when: grp ? f.when.trim().slice(0, 80) : '', where: grp ? f.where.trim().slice(0, 120) : '', at: now() });
    } }, [
      field(grp ? 'Title' : 'Your question', input({ id: 'cva-pt', value: f.title, maxlength: 140, placeholder: grp ? 'Midterm 2 review session' : 'How do I know when to use recursion vs. a loop?' }, function (v) { f.title = v; })),
      grp ? el('div', { class: 'two' }, [field('When', input({ value: f.when, maxlength: 80, placeholder: 'Thu 7 pm, weekly' }, function (v) { f.when = v; })), field('Where', input({ value: f.where, maxlength: 120, placeholder: 'Library 2nd floor, or online' }, function (v) { f.where = v; }))]) : null,
      field(grp ? 'Details (optional)' : 'Details (optional)', input({ rows: 3, maxlength: 2000, value: f.text, placeholder: grp ? 'What you’ll cover, group size, language…' : 'What you tried and where you got stuck. Don’t paste graded homework or exam questions.' }, function (v) { f.text = v; })),
      el('div', { class: 'acts' }, [el('button', { type: 'submit', class: 'btn', disabled: S.busy || false, text: grp ? 'Post study group' : 'Post question' }), el('button', { type: 'button', class: 'ghost', text: 'Cancel', onclick: function () { S.pform = null; S.err = ''; render(); } })])]);
  }
  function postCard(p) {
    var reps = S.replies.filter(function (r) { return r.post === p.id && !S.hidden[r.id]; }), open = S.openPost === p.id, mine = p.by === S.uid;
    var card = el('article', { class: 'post' }, [
      el('div', { class: 'ph' }, [el('b', { text: p.title }), el('span', { class: 'muted small', text: p.name + ' · ' + when(p.at) })]),
      p.kind === 'group' ? el('p', { class: 'meet', text: '🗓 ' + p.when + '   📍 ' + p.where }) : null,
      p.text ? el('p', { class: 'desc', text: p.text }) : null,
      el('div', { class: 'acts' }, [
        el('button', { type: 'button', class: 'ghost sm', 'aria-expanded': String(open), text: (p.kind === 'group' ? 'Replies' : 'Answers') + ' (' + reps.length + ')', onclick: function () { S.openPost = open ? '' : p.id; render(); } }),
        p.kind === 'group' && !mine && window.CaravanDM ? el('button', { type: 'button', class: 'ghost sm', text: 'Message ' + String(p.name).split(' ')[0], onclick: function () { window.CaravanDM.open({ id: p.by, name: p.name, school: p.school }); } }) : null,
        mine ? el('button', { type: 'button', class: 'link', text: 'Delete', onclick: function () { deletePost(p.id); } }) : el('button', { type: 'button', class: 'link', text: 'Report', onclick: function () { report('post', p.id); } }),
        S.isTeam && !mine ? el('button', { type: 'button', class: 'link', text: '🛡️ Hide', onclick: function () { teamHide(p.id, 'post'); } }) : null])]);
    if (open) {
      var box = el('div', { class: 'reps' });
      reps.forEach(function (r) {
        box.appendChild(el('div', { class: 'rep' }, [el('span', { class: 'muted small', text: r.name + ' · ' + when(r.at) }), el('p', { text: r.text }),
          r.by !== S.uid ? el('button', { type: 'button', class: 'link', text: 'Report', onclick: function () { report('reply', r.id); } }) : null,
          S.isTeam && r.by !== S.uid ? el('button', { type: 'button', class: 'link', text: '🛡️ Hide', onclick: function () { teamHide(r.id, 'reply'); } }) : null]));
      });
      var ta = input({ rows: 2, maxlength: 1500, value: S.replyText[p.id] || '', placeholder: p.kind === 'group' ? 'I’m in! / Can we do online?' : 'Explain the idea; don’t post graded answers.', 'aria-label': 'Your reply' }, function (v) { S.replyText[p.id] = v; });
      box.appendChild(el('form', { class: 'row', onsubmit: function (e) { e.preventDefault(); var t = (S.replyText[p.id] || '').trim(); if (t.length < 2) return; if (!S.uid) { S.err = 'Log in to reply.'; render(); return; } addReply(p.id, t.slice(0, 1500)); } }, [ta, el('button', { type: 'submit', class: 'btn sm', text: 'Reply' })]));
      card.appendChild(box);
    }
    return card;
  }

  // ---------- Academic support ----------
  function support(page) {
    [['advising', 'Academic advising'], ['access', 'Disability & accessibility services'], ['english', 'English language support'], ['writing', 'Writing help'], ['intl', 'Your international student office']].forEach(function (x) {
      var l = resFor([x[0]]);
      if (!l.length) return;
      page.appendChild(el('section', { class: 'sec' }, [el('h2', { text: x[1] }), el('div', { class: 'resg' }, l.map(resCard))]));
    });
    if (!(D().schools[S.key] || []).length) page.appendChild(el('p', { class: 'muted', text: 'Caravan hasn’t gathered ' + short() + '’s official pages yet. Your school’s website lists advising, disability services and the international student office.' }));
    page.appendChild(el('section', { class: 'sec tips' }, [el('h2', { text: 'Good to know on a student visa' }),
      el('ul', null, [
        el('li', { text: 'F-1 students must stay enrolled full time (usually 12 credits for undergraduates) each fall and spring. Talk to your international student office BEFORE you drop or withdraw from a class.' }),
        el('li', { text: 'A reduced course load for academic difficulty or a medical reason is possible, but it must be approved by your international office in advance.' }),
        el('li', { text: 'Disability accommodations (extra exam time, note-taking help and more) are open to international students too, and they’re confidential.' }),
        el('li', { text: 'Struggling in a class? Go to office hours and tutoring early. Professors expect it, and it’s free.' })]),
      el('p', { class: 'muted small', text: 'General information, not legal advice. Your international office has the final word on your visa.' })]));
  }

  // ---------- page ----------
  var CSS = '' +
    '.cva{display:flex;flex-direction:column;gap:18px;font-family:Figtree,system-ui,sans-serif;color:#1E293B;padding:0 16px 40px;box-sizing:border-box}' +
    '.cva h1{margin:0;font-family:Newsreader,Georgia,serif;font-weight:600;font-size:38px;line-height:1.1}.cva h2{margin:0;font-family:Newsreader,Georgia,serif;font-weight:600;font-size:22px}.cva h2.big{font-size:28px}.cva h3{margin:6px 0 0;font-size:15px}' +
    '.cva .lead{margin:6px 0 0;font-size:16px;line-height:1.6;color:#57534E;max-width:720px}.cva .muted{color:#78716C;font-size:14px;line-height:1.5;margin:0}.cva .small{font-size:12.5px}' +
    '.cva .tabs{display:flex;flex-wrap:wrap;gap:8px}.cva .tabs button{min-height:42px;padding:0 16px;border-radius:999px;border:1px solid #E7DCCB;background:#fff;color:#44403C;font:inherit;font-size:14.5px;font-weight:600;cursor:pointer}.cva .tabs button[aria-current=page]{background:#1E293B;border-color:#1E293B;color:#fff}' +
    '.cva .sec{display:flex;flex-direction:column;gap:12px;padding:18px;border-radius:18px;background:#fff;border:1px solid #EDE4D6}' +
    '.cva .resg{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px}' +
    '.cva .res{display:flex;gap:12px;align-items:flex-start;padding:14px;border-radius:14px;border:1px solid #EDE4D6;background:#FFFDF8;color:inherit;text-decoration:none;text-align:left;font:inherit;cursor:pointer}.cva .res:hover{border-color:#C2410C;box-shadow:0 6px 18px rgba(120,72,28,.08)}' +
    '.cva .ri{flex:0 0 38px;width:38px;height:38px;border-radius:11px;background:#FFF7ED;border:1px solid #FED7AA;display:inline-flex;align-items:center;justify-content:center;font-size:19px}' +
    '.cva .rb{display:flex;flex-direction:column;gap:4px;min-width:0}.cva .rb b{font-size:15px}.cva .rb>span{font-size:13.5px;color:#57534E;line-height:1.45}.cva .rh{color:#9A3412!important;font-weight:600;font-size:12.5px!important;word-break:break-all}' +
    '.cva .res.offer{cursor:default}.cva .code b{font-family:ui-monospace,Menlo,monospace}' +
    '.cva .osg{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}.cva .os{display:flex;gap:10px;align-items:center;padding:10px 12px;border-radius:12px;border:1px solid #EDE4D6;text-decoration:none;color:inherit}.cva .os:hover{border-color:#C2410C}.cva .os b{display:block;font-size:14.5px}.cva .osb{font-size:22px}' +
    '.cva .btn{min-height:42px;padding:0 18px;border:0;border-radius:999px;background:#C2410C;color:#fff;font:inherit;font-weight:700;font-size:14px;cursor:pointer}.cva .btn:hover{background:#9A3412}.cva .btn[disabled]{background:#D6CCBD}' +
    '.cva a.btn{display:inline-flex;align-items:center;justify-content:center;text-align:center;text-decoration:none;line-height:1;box-sizing:border-box}' +
    '.cva .ghost{min-height:42px;padding:0 16px;border:1px solid #E5DCCD;border-radius:999px;background:#fff;color:#44403C;font:inherit;font-weight:600;font-size:14px;cursor:pointer;display:inline-flex;align-items:center;text-decoration:none}' +
    '.cva .sm{min-height:36px;padding:0 13px;font-size:13.5px}.cva .link{border:0;background:none;color:#9A3412;font:inherit;font-size:13.5px;font-weight:600;cursor:pointer;padding:6px 4px;min-height:36px}' +
    '.cva .acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.cva .bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.cva .sp{flex:1}.cva .row{display:flex;gap:8px;flex-wrap:wrap}.cva .row>input,.cva .row>textarea{flex:1;min-width:200px}' +
    '.cva .pills,.cva .chips{display:flex;flex-wrap:wrap;gap:6px}.cva .pill{min-height:36px;padding:0 13px;border:1px solid #E5DCCD;border-radius:999px;background:#fff;color:#44403C;font:inherit;font-size:13.5px;font-weight:600;cursor:pointer}.cva .pill[aria-pressed=true]{background:#1E293B;border-color:#1E293B;color:#fff}' +
    '.cva .chip{min-height:32px;padding:0 11px;border-radius:999px;border:1px solid #FED7AA;background:#FFF7ED;color:#9A3412;font:inherit;font-size:13px;font-weight:700;cursor:pointer}.cva .chipx{display:inline-flex;align-items:center}.cva .chipx .x{border:0;background:none;font-size:18px;color:#78716C;cursor:pointer;min-width:32px;min-height:32px}' +
    '.cva input[type=text],.cva input[type=search],.cva input[type=number],.cva input[type=date],.cva input:not([type]),.cva textarea,.cva select{min-height:42px;padding:8px 12px;border:1px solid #D6CCBD;border-radius:10px;font:inherit;font-size:14.5px;background:#fff;color:#1E293B;box-sizing:border-box;width:100%}.cva textarea{resize:vertical}' +
    '.cva .field{display:flex;flex-direction:column;gap:5px;font-size:13.5px;font-weight:600;color:#44403C}.cva .hint{font-weight:400;color:#78716C;font-size:12.5px}.cva .two{display:grid;grid-template-columns:1fr 1fr;gap:10px}' +
    '.cva .c{display:flex;gap:10px;align-items:flex-start;font-size:14px;line-height:1.45}.cva .c input{margin-top:3px;width:18px;height:18px;flex:0 0 18px}' +
    '.cva .box{display:flex;flex-direction:column;gap:12px;padding:16px;border-radius:14px;background:#FBF7F0;border:1px solid #EDE4D6}' +
    '.cva .note{margin:0;padding:10px 14px;border-radius:12px;background:#F5F0E8;color:#44403C;font-size:13.5px;line-height:1.5}.cva .note.warn{background:#FEF3C7;color:#78350F}' +
    '.cva .ok{padding:10px 14px;border-radius:12px;background:#ECFDF5;color:#065F46;font-size:14px}.cva .bad{padding:10px 14px;border-radius:12px;background:#FEF2F2;color:#991B1B;font-size:14px}' +
    '.cva .tg{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}.cva .tcard{display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:14px;border:1px solid #EDE4D6;background:#FFFDF8}' +
    '.cva .thead{display:flex;gap:10px;align-items:center}.cva .thead>div{display:flex;flex-direction:column;flex:1;min-width:0}.cva .av{flex:0 0 40px;width:40px;height:40px;border-radius:50%;background:#1E293B;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-weight:700}' +
    '.cva .rate{padding:3px 10px;border-radius:999px;background:#FFEDD5;color:#9A3412;font-weight:700;font-size:13px;white-space:nowrap}.cva .rate.free{background:#ECFDF5;color:#065F46}.cva .stars{color:#B45309;font-size:13.5px;font-weight:600}' +
    '.cva .desc{margin:0;font-size:14px;line-height:1.55;color:#44403C;white-space:pre-wrap}.cva .revs,.cva .reps{display:flex;flex-direction:column;gap:10px;padding-top:8px;border-top:1px solid #EDE4D6}.cva .rev p,.cva .rep p{margin:4px 0;font-size:14px;line-height:1.5}' +
    '.cva .seg{display:inline-flex;border:1px solid #E5DCCD;border-radius:999px;overflow:hidden;background:#fff;align-self:flex-start}.cva .seg button{min-height:40px;padding:0 16px;border:0;background:none;font:inherit;font-size:14px;font-weight:600;color:#44403C;cursor:pointer}.cva .seg button[aria-selected=true]{background:#FFEDD5;color:#9A3412}' +
    '.cva .pillx{display:inline-flex;align-items:center;border:1px solid #E5DCCD;border-radius:999px;background:#fff;overflow:hidden}.cva .pillx .pill{border:0;border-radius:0;padding-right:6px}.cva .pillx .px{border:0;background:none;min-width:34px;min-height:36px;font-size:18px;line-height:1;color:#78716C;cursor:pointer;padding:0 10px 0 4px}.cva .pillx .px:hover{color:#991B1B}.cva .pillx.on{background:#1E293B;border-color:#1E293B}.cva .pillx.on .px{color:#CBD5E1}' +
    '.cva .ccard{display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:14px;border:1px solid #EDE4D6;background:#FFFDF8}.cva .ccard h3{margin:0;font-size:17px}' +
    '.cva .bk{display:flex;flex-direction:column;gap:6px;padding:12px;border-radius:12px;background:#fff;border:1px solid #EDE4D6}.cva .bkt{display:flex;flex-direction:column;gap:2px}.cva .bkt b{font-size:15px}' +
    '.cva .bkg{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px}.cva .filt{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.cva .filt select,.cva .filt input[type=search]{width:auto;min-width:180px;flex:1}' +
    '.cva .tag{padding:2px 9px;border-radius:999px;background:#FEF3C7;color:#92400E;font-size:12px;font-weight:600}.cva .tag.soft{background:#F5F0E8;color:#57534E}.cva .tag.ok{background:#ECFDF5;color:#065F46}.cva .tag.req{background:#FFEDD5;color:#9A3412}' +
    '.cva .cmain>.btn{align-self:flex-start}.cva .cgrid{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:16px;align-items:start}.cva .cmain,.cva .cside{display:flex;flex-direction:column;gap:12px}.cva .cside{padding:16px;border-radius:18px;background:#fff;border:1px solid #EDE4D6}' +
    '.cva .post{display:flex;flex-direction:column;gap:8px;padding:14px;border-radius:14px;background:#fff;border:1px solid #EDE4D6}.cva .ph{display:flex;flex-direction:column;gap:2px}.cva .ph b{font-size:16px}.cva .meet{margin:0;font-weight:600;font-size:14px;color:#065F46}' +
    '.cva .lock{display:flex;flex-direction:column;gap:12px;padding:24px;border-radius:18px;border:1px dashed #D6CCBD;background:#FFFDF8;max-width:760px}.cva .lock ul,.cva .tips ul{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px;font-size:14.5px;line-height:1.5}' +
    '.cva .skel{height:140px;border-radius:18px;background:linear-gradient(90deg,#F5F0E8 25%,#FBF7F0 50%,#F5F0E8 75%);background-size:200% 100%;animation:cvash 1.2s infinite}@keyframes cvash{to{background-position:-200% 0}}' +
    '.cva button:focus-visible,.cva a:focus-visible,.cva input:focus-visible,.cva select:focus-visible,.cva textarea:focus-visible,.cva-menu button:focus-visible{outline:3px solid #D97706;outline-offset:2px}' +
    '@media (max-width:760px){.cva h1{font-size:30px}.cva .two,.cva .cgrid{grid-template-columns:1fr}.cva .resg,.cva .tg{grid-template-columns:1fr}.cva .sec{padding:14px}}' +
    '@media (prefers-reduced-motion:reduce){.cva .skel{animation:none}}' +
    '.cva-menu{position:fixed;z-index:1000;min-width:300px;max-width:calc(100vw - 24px);background:#fff;border:1px solid #EDE4D6;border-radius:16px;box-shadow:0 12px 36px rgba(120,72,28,.16);padding:6px;font-family:Figtree,system-ui,sans-serif}' +
    '.cva-menu button{display:flex;gap:12px;align-items:flex-start;width:100%;text-align:left;border:0;background:none;padding:10px 12px;border-radius:12px;cursor:pointer;font:inherit;color:#1E293B}.cva-menu button:hover,.cva-menu button:focus-visible{background:#FFF7ED}.cva-menu button[aria-current=page]{background:#FFEDD5}' +
    '.cva-menu .ic{font-size:20px;line-height:1.2}.cva-menu b{display:block;font-size:15px}.cva-menu span.s{display:block;font-size:13px;color:#57534E;line-height:1.35}';
  function css() { if (!document.getElementById('cva-acad-css')) document.head.appendChild(el('style', { id: 'cva-acad-css', text: CSS })); }

  function gate(page) {
    var team = S.canEdit || S.isTeam;
    if (S.teamPeek && team) return false;
    if (S.tab === 'textbooks' || S.tab === 'support') return false;   // reading books and school pages is open to every student; adding books still needs a confirmed school email
    if (S.segment && S.segment !== 'current') {
      page.appendChild(el('div', { class: 'lock' }, [el('h2', { text: (S.tab === 'tutoring' ? 'Peer tutoring' : 'Class help') + ' opens once you’re taking classes' }),
        el('p', { class: 'muted', text: 'Tutors and class pages are for current students who confirmed their school email. Textbooks and Academic support are open to you now. If you’ve started classes, switch your status to “Current student” in My profile.' }),
        el('div', { class: 'acts' }, [el('button', { type: 'button', class: 'btn', text: '📚 Browse textbooks', onclick: function () { go('acad-textbooks'); } }),
          el('button', { type: 'button', class: 'ghost', text: 'Go to My profile', onclick: function () { go('profile'); } }),
          team ? el('button', { type: 'button', class: 'ghost', text: '🛡️ Preview as the Caravan team', onclick: function () { S.teamPeek = true; render(); } }) : null])]));
      return true;
    }
    if (!S.verified) {
      page.appendChild(el('div', { class: 'lock' }, [el('h2', { text: '🔒 Confirm your school email to unlock Academics' }),
        el('p', { class: 'muted', text: 'Academics is only for verified students at ' + short() + ', so every tutor, question and book listing comes from a real classmate. It takes a minute in My profile.' }),
        el('ul', null, ['Free tutoring and writing centers at your school, in one place', 'Verified peer tutors for your classes, with reviews', 'Questions and study groups for each class', 'Free course reserves, open textbooks, used books and partner discounts'].map(function (t) { return el('li', { text: t }); })),
        el('div', { class: 'acts' }, [el('button', { type: 'button', class: 'btn', text: 'Confirm my school email', onclick: function () { go('profile'); } }),
          team ? el('button', { type: 'button', class: 'ghost', text: '🛡️ Preview as the Caravan team', onclick: function () { S.teamPeek = true; render(); } }) : null])]));
      return true;
    }
    return false;
  }
  function render() {
    if (!S.host) return;
    css();
    var ae = document.activeElement, keepId = ae && S.host.contains(ae) ? ae.id : '', selStart = keepId && ae.selectionStart;
    S.host.textContent = '';
    var page = el('div', { class: 'cva' }); S.host.appendChild(page);
    var curTab = S.ready ? 'ready' : S.tab;
    var cur = TABS.filter(function (t) { return t.tab === curTab; })[0] || TABS[0];
    page.appendChild(el('div', null, [el('h1', { text: 'Academics' }), el('p', { class: 'lead', text: cur.sub + (S.school ? ' · ' + short() : '') + '.' })]));
    page.appendChild(el('nav', { class: 'tabs', 'aria-label': 'Academics' }, TABS.map(function (t) {
      return el('button', { type: 'button', 'aria-current': t.tab === curTab ? 'page' : null, onclick: function () {
        if (t.local) { if (!S.ready) { S.ready = true; render(); } return; }
        if (S.ready) { S.ready = false; if (t.tab === S.tab) { render(); return; } }
        if (t.tab !== S.tab) { S.msg = ''; S.err = ''; go('acad-' + t.tab); } } }, [el('span', { 'aria-hidden': 'true', text: t.icon + ' ' }), t.label]);
    })));
    if (S.ready) { readiness(page); return; }
    if (gate(page)) return;
    if (S.teamPeek) page.appendChild(notice('🛡️ Team preview: students only see this after confirming their school email.', 'warn'));
    if (S.msg) page.appendChild(el('div', { class: 'ok', role: 'status', text: S.msg }));
    if (S.err) page.appendChild(el('div', { class: 'bad', role: 'alert', text: S.err }));
    var needsData = S.tab === 'tutoring' || S.tab === 'classes' || S.tab === 'textbooks';
    if (needsData && !S.loaded) page.appendChild(el('div', { class: 'skel', 'aria-busy': 'true', 'aria-label': 'Loading' }));
    else if (S.loadErr) page.appendChild(el('p', { class: 'bad', text: S.loadErr }));
    else if (S.mode === 'off' && S.tab !== 'support' && S.tab !== 'textbooks') page.appendChild(el('p', { class: 'note warn', text: 'Peer tutoring and class pages aren’t switched on yet (the Caravan team needs to run academics.sql in Supabase).' }));
    if (S.loaded || !needsData) {
      if (S.tab === 'textbooks') textbooks(page);
      else if (S.tab === 'tutoring' && S.mode !== 'off') tutoring(page);
      else if (S.tab === 'tutoring') page.appendChild(resSection('Free tutoring at ' + short(), ['tutoring', 'writing'], 'No tutoring center found on ' + short() + '’s site yet.'));
      else if (S.tab === 'classes' && S.mode !== 'off') classes(page);
      else if (S.tab === 'support') support(page);
    }
    if (keepId) { var k = document.getElementById(keepId); if (k) { k.focus(); try { if (selStart != null) k.setSelectionRange(selStart, selStart); } catch (e) {} } }
  }

  // ---------- Readiness: the arrival checklist with a live progress ring ----------
  var RING = 2 * Math.PI * 34, ringHooked = false;
  function ringState() {
    var CL = window.CaravanChecklist, p = CL && CL.progress ? CL.progress() : { done: 0, total: 0 };
    return { done: p.done, total: p.total, pct: p.total ? Math.round(100 * p.done / p.total) : 0, next: CL && CL.next ? CL.next() : null };
  }
  function paintRing() {
    if (!S.host) return;
    var r = ringState(), arc = S.host.querySelector('.rdy-arc'); if (!arc) return;
    arc.style.strokeDashoffset = String(RING * (1 - r.pct / 100));
    var t = S.host.querySelector('.rdy-pct'); if (t) t.textContent = r.pct + '%';
    var c = S.host.querySelector('.rdy-count'); if (c) c.textContent = r.done + ' of ' + r.total + ' steps done';
    var n = S.host.querySelector('.rdy-next'); if (n) n.textContent = r.next ? r.next.label : 'Everything’s done. Nice work.';
    var ring = S.host.querySelector('.rdy-ring'); if (ring) { ring.classList.remove('bump'); void ring.offsetWidth; ring.classList.add('bump'); }
  }
  function readiness(page) {
    if (!document.getElementById('rdy-css')) document.head.appendChild(el('style', { id: 'rdy-css', text:
      '.rdy{display:grid;grid-template-columns:auto 1fr auto;gap:18px;align-items:center;padding:18px 20px;border-radius:16px;background:#0F2E23;color:#F7F2E8;box-shadow:0 1px 2px rgba(15,46,35,.2),0 14px 30px -16px rgba(15,46,35,.55)}' +
      '.rdy-ring{position:relative;width:84px;height:84px}.rdy-ring svg{width:84px;height:84px;transform:rotate(-90deg)}' +
      '.rdy-arc{transition:stroke-dashoffset .4s cubic-bezier(.2,0,0,1)}.rdy-ring.bump{animation:rdyb .45s cubic-bezier(.2,.9,.3,1.3)}@keyframes rdyb{45%{transform:scale(1.06)}}' +
      '.rdy-pct{position:absolute;inset:0;display:grid;place-items:center;font-weight:700;font-size:18px;color:#FBF7EF}' +
      '.rdy h2{margin:0;font-size:19px;color:#FBF7EF !important}.rdy .rdy-count{display:block;font-size:13.5px;color:rgba(247,242,232,.7);margin-top:2px}' +
      '.rdy .lbl{display:block;margin-top:10px;font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#F59E0B}.rdy .rdy-next{display:block;font-size:14.5px;color:#FBF7EF}' +
      '.rdy button{min-height:40px;padding:0 14px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#F7F2E8;font:600 14px Figtree,system-ui,sans-serif;cursor:pointer}' +
      '.rdy button:hover{background:rgba(255,255,255,.14)}@media (max-width:640px){.rdy{grid-template-columns:auto 1fr}.rdy button{grid-column:1/-1}}' +
      '.rdy-list{margin-top:14px}@media (prefers-reduced-motion:reduce){.rdy-arc,.rdy-ring{transition:none;animation:none}}' }));
    var r = ringState();
    var svg = '<svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="34" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="8"/><circle class="rdy-arc" cx="42" cy="42" r="34" fill="none" stroke="#F59E0B" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + RING.toFixed(1) + '" stroke-dashoffset="' + (RING * (1 - r.pct / 100)).toFixed(1) + '"/></svg>';
    var ring = el('div', { class: 'rdy-ring', role: 'img', 'aria-label': 'Checklist ' + r.pct + '% done' }); ring.innerHTML = svg; ring.appendChild(el('span', { class: 'rdy-pct', text: r.pct + '%' }));
    var nextAsk = el('button', { type: 'button', text: 'Ask how', onclick: function () { var n = ringState().next; if (n && window.CaravanAskAbout) window.CaravanAskAbout(n.ask || n.label); } });
    page.appendChild(el('section', { class: 'rdy', 'aria-label': 'Readiness' }, [ring,
      el('div', null, [el('h2', { text: 'Arrival readiness' }), el('span', { class: 'rdy-count', text: r.done + ' of ' + r.total + ' steps done' }),
        el('span', { class: 'lbl', text: 'Next up' }), el('span', { class: 'rdy-next', text: r.next ? r.next.label : 'Everything’s done. Nice work.' })]),
      nextAsk]));
    if (!window.CaravanChecklist) page.appendChild(notice('The checklist didn’t load. Refresh the page to try again.', 'warn'));
    page.appendChild(el('div', { class: 'rdy-list' }, [el('div', { id: 'caravan-checklist-root', 'data-expanded': '' })]));
    if (!ringHooked && window.CaravanChecklist && window.CaravanChecklist.onChange) { ringHooked = true; window.CaravanChecklist.onChange(function () { if (S.ready) paintRing(); }); }
  }

  // ---------- menu (nav "Academics ▾") ----------
  function visibleBtn() {
    var a = document.activeElement; if (a && a.getAttribute && a.getAttribute('data-nav') === 'academics') return a;
    var all = document.querySelectorAll('button[data-nav="academics"]');
    for (var i = 0; i < all.length; i++) if (all[i].offsetParent) return all[i];
    return all[0] || null;
  }
  function closeMenu(refocus) {
    if (!S.menu) return; S.menu.remove(); S.menu = null;
    document.removeEventListener('mousedown', outside, true); window.removeEventListener('resize', closeMenu); window.removeEventListener('scroll', onScroll, true);
    if (S.menuBtn) { S.menuBtn.setAttribute('aria-expanded', 'false'); if (refocus) S.menuBtn.focus(); }
  }
  function onScroll() { closeMenu(); }
  function outside(e) { if (S.menu && !S.menu.contains(e.target) && !(S.menuBtn && S.menuBtn.contains(e.target))) closeMenu(); }
  function openMenu() {
    css(); S.menuBtn = visibleBtn();
    var root = document.getElementById('caravan-academics-root'), cur = root ? root.getAttribute('data-tab') : '';
    var m = el('div', { class: 'cva-menu', role: 'menu', 'aria-label': 'Academics' }, TABS.map(function (t) {
      return el('button', { type: 'button', role: 'menuitem', 'aria-current': cur === t.tab ? 'page' : null, onclick: function () {
        closeMenu();
        if (t.local) { if (S.root && document.contains(S.root)) { S.ready = true; render(); } else { S.readyNext = true; go('acad-textbooks'); } return; }
        S.ready = false; go('acad-' + t.tab); } },
        [el('span', { class: 'ic', 'aria-hidden': 'true', text: t.icon }), el('span', null, [el('b', { text: t.label }), el('span', { class: 's', text: t.sub })])]);
    }));
    m.addEventListener('keydown', function (e) {
      var bs = [].slice.call(m.querySelectorAll('button')), i = bs.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); closeMenu(true); } else if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); } else if (e.key === 'Tab') closeMenu();
    });
    document.body.appendChild(m); S.menu = m;
    var r = S.menuBtn ? S.menuBtn.getBoundingClientRect() : { left: 12, bottom: 60 };
    m.style.left = Math.max(12, Math.min(r.left, window.innerWidth - m.offsetWidth - 12)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
    if (S.menuBtn) { S.menuBtn.setAttribute('aria-haspopup', 'menu'); S.menuBtn.setAttribute('aria-expanded', 'true'); }
    m.querySelector('button').focus();
    setTimeout(function () { document.addEventListener('mousedown', outside, true); window.addEventListener('resize', closeMenu); window.addEventListener('scroll', onScroll, true); }, 0);
  }
  function toggle() { if (S.menu) closeMenu(true); else openMenu(); }

  // ---------- mount ----------
  function attach() {
    var root = document.getElementById('caravan-academics-root');
    if (!root) { if (S.root) S.root = null; return; }
    if (!S.host) S.host = document.createElement('div');
    var a = function (k) { return root.getAttribute('data-' + k) || ''; };
    var tab = TABS.some(function (t) { return t.tab === a('tab'); }) ? a('tab') : 'textbooks';
    var changed = root !== S.root || tab !== S.tab || a('school') !== S.school || (a('verified') === '1') !== S.verified || a('segment') !== S.segment;
    var first = root !== S.root && !S.mode;
    S.root = root; S.name = a('name') || S.name;
    if (changed) {
      if (tab !== S.tab) { S.msg = ''; S.err = ''; S.tform = null; S.pform = null; }
      S.ready = !!S.readyNext; S.readyNext = false;
      S.tab = tab; S.school = a('school'); S.key = keyFor(S.school); S.verified = a('verified') === '1'; S.segment = a('segment');
      if (first) load(); else render();
    }
    if (S.host.parentNode !== root) root.appendChild(S.host);
  }
  function boot() {
    attach();
    new MutationObserver(function () {
      attach();
      document.querySelectorAll('button[data-nav="academics"]').forEach(function (b) { if (!b.hasAttribute('aria-haspopup')) { b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', S.menu ? 'true' : 'false'); } });
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-tab', 'data-school', 'data-verified', 'data-segment'] });
  }
  window.CaravanAcademics = { toggle: toggle, open: openMenu, close: closeMenu, openCourse: openCourse, _debug: { courseCode: courseCode, keyFor: keyFor } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
