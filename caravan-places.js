/* Caravan Food & nightlife (Nov 13, 2026): student reviews of restaurants, cafés, bars, clubs, dessert spots and
   international grocery stores near campus, on the same page as Deals (Marketplace → Food & nightlife).
   Mounts into #caravan-places-root (data-school, data-verified). A Reviews | Deals switch at the top shows this module or
   the Deals module (#caravan-deals-root, caravan-deals.js); the choice is remembered on this device.

   Who can do what: everyone signed in reads reviews from their school; only students verified through their school
   email can write one (one review per place, editable). Anyone can report a review; 3 reports hide it until the team looks.
   Where data lives:
     - Caravan website: Supabase (supabase/migrations/20261113_event_rsvps_place_reviews.sql): place_reviews via
       place_reviews_list / place_review_upsert / place_review_delete / place_review_report.
     - claude.ai preview: the page's database: placereviews/<student> {school, reviews: [...]}; reports in
       placereports/<student>.
   Caravan never writes or invents reviews. All text is set with textContent. */
(function () {
  'use strict';
  if (window.CaravanPlaces) return;
  var KINDS = [['restaurant', 'Restaurants'], ['cafe', 'Cafés'], ['bar', 'Bars'], ['club', 'Clubs'], ['dessert', 'Desserts'], ['grocery', 'International groceries']];
  var KIND1 = { restaurant: 'Restaurant', cafe: 'Café', bar: 'Bar', club: 'Club', dessert: 'Dessert', grocery: 'Grocery store' };
  var TAGS = [['home', 'Taste of home'], ['halal', 'Halal'], ['veg', 'Vegetarian / vegan'], ['cheap', 'Cheap eats (under $15)'], ['late', 'Open late'],
    ['discount', 'Student discount'], ['groups', 'Good for groups'], ['study', 'Good to study'], ['welcoming', 'Welcoming to international students']];
  var TAG_LABEL = {}; TAGS.forEach(function (t) { TAG_LABEL[t[0]] = t[1]; });
  var S = { root: null, host: null, school: '', verified: false, view: 'reviews', mode: '', loaded: false, err: '', reviews: [], canPost: null,
    db: null, uid: '', kind: '', tags: {}, q: '', sort: 'top', open: {}, form: null, formErr: '', busy: false, msg: '', reported: {} };
  try { var v0 = localStorage.getItem('caravan.places.view'); if (v0 === 'deals' || v0 === 'reviews') S.view = v0; } catch (e) {}

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'text') e.textContent = v; else if (k === 'class') e.className = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function keyOf(name) { return String(name || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 160); }
  function stars(n) { n = Math.round(n * 2) / 2; var o = ''; for (var i = 1; i <= 5; i++) o += n >= i ? '★' : n >= i - 0.5 ? '⯪' : '☆'; return o; }
  function price(n) { return n ? '$$$'.slice(0, n) : ''; }
  function sb() { return window.CARAVAN_WEBSITE === true && window.CaravanAuth && window.CaravanAuth.client ? window.CaravanAuth.client() : null; }

  var CSS = '' +
    '.cvp{display:flex;flex-direction:column;gap:16px;font-family:var(--fx-body,Figtree,system-ui,sans-serif);color:var(--n-800,#1E2A24)}' +
    '.cvp h2{margin:0;font-family:Newsreader,Georgia,serif;font-weight:700;font-size:30px;letter-spacing:-.015em;color:var(--n-900,#0F2E23)}' +
    '.cvp .lede{margin:0;font-size:15px;line-height:1.5;color:var(--n-600,#5F5C55)}' +
    '.cvp .seg{display:inline-flex;padding:3px;border-radius:999px;background:var(--n-100,#F4EFE6);gap:2px;align-self:flex-start}' +
    '.cvp .seg button{min-height:36px;padding:0 16px;border:0;border-radius:999px;background:transparent;color:var(--n-700,#3F443E);font:inherit;font-size:14px;font-weight:600;cursor:pointer}' +
    '.cvp .seg button[aria-pressed=true]{background:var(--n-900,#0F2E23);color:var(--n-50,#FAF8F5)}' +
    '.cvp .bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center}' +
    '.cvp input[type=search],.cvp select,.cvp .fld input[type=text],.cvp textarea{min-height:44px;padding:0 12px;border:1px solid var(--n-300,#DDD6CA);border-radius:10px;background:var(--surface,#FFFDF9);font:inherit;font-size:15px;color:inherit;box-sizing:border-box}' +
    '.cvp input[type=search]{flex:1 1 260px;min-width:0}.cvp textarea{padding:10px 12px;min-height:110px;width:100%;resize:vertical}' +
    '.cvp .chips{display:flex;flex-wrap:wrap;gap:8px}' +
    '.cvp .chip{min-height:36px;padding:0 12px;border-radius:999px;border:1px solid var(--n-300,#DDD6CA);background:var(--surface,#FFFDF9);color:var(--n-700,#3F443E);font:inherit;font-size:13px;font-weight:500;cursor:pointer}' +
    '.cvp .chip[aria-pressed=true]{background:var(--n-900,#0F2E23);border-color:var(--n-900,#0F2E23);color:var(--n-50,#FAF8F5)}' +
    '.cvp .btn{min-height:40px;padding:0 16px;border:0;border-radius:var(--radius-button,8px);background:var(--n-900,#0F2E23);color:var(--n-50,#FAF8F5);font:inherit;font-size:14px;font-weight:600;cursor:pointer}' +
    '.cvp .btn[disabled]{opacity:.5;cursor:not-allowed}' +
    '.cvp .ghost{min-height:36px;padding:0 12px;border:1px solid var(--n-300,#DDD6CA);border-radius:var(--radius-button,8px);background:var(--surface,#FFFDF9);color:inherit;font:inherit;font-size:13px;font-weight:600;cursor:pointer}' +
    '.cvp .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}' +
    '.cvp .card{display:flex;flex-direction:column;gap:8px;padding:16px;border:1px solid var(--n-200,#EAE6DF);border-radius:14px;background:var(--surface,#FFFDF9)}' +
    '.cvp .card h3{margin:0;font-size:17px;font-weight:700;color:var(--n-900,#0F2E23)}' +
    '.cvp .meta{font-size:13px;color:var(--n-500,#8E897F)}' +
    '.cvp .rate{display:flex;gap:8px;align-items:baseline;font-size:14px}.cvp .rate .st{color:var(--accent,#D97706);letter-spacing:1px}' +
    '.cvp .tags{display:flex;flex-wrap:wrap;gap:6px}.cvp .tag{padding:3px 8px;border-radius:999px;background:var(--n-100,#F4EFE6);color:var(--n-700,#3F443E);font-size:12px;font-weight:500}' +
    '.cvp .rev{display:flex;flex-direction:column;gap:6px;padding:12px 0;border-top:1px solid var(--n-200,#EAE6DF)}' +
    '.cvp .rev p{margin:0;font-size:14px;line-height:1.55;white-space:pre-wrap}' +
    '.cvp .rev .acts{display:flex;gap:8px}.cvp .rev .acts button{min-height:32px;padding:0 10px;border:0;background:transparent;color:var(--n-600,#5F5C55);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;text-decoration:underline}' +
    '.cvp .note{padding:12px 14px;border-radius:10px;border:1px solid var(--n-200,#EAE6DF);background:var(--n-50,#FAF8F5);font-size:13.5px;line-height:1.5}' +
    '.cvp .bad{color:#B42318;font-size:13.5px}.cvp .ok{font-size:13.5px;color:var(--n-800,#1E2A24)}' +
    '.cvp .empty{padding:28px;border:1px dashed var(--n-300,#DDD6CA);border-radius:14px;text-align:center;color:var(--n-600,#5F5C55)}' +
    '.cvp form.write{display:flex;flex-direction:column;gap:14px;padding:18px;border:1px solid var(--n-200,#EAE6DF);border-radius:14px;background:var(--surface,#FFFDF9)}' +
    '.cvp .fld{display:flex;flex-direction:column;gap:6px;font-size:13.5px;font-weight:600}' +
    '.cvp fieldset{border:0;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}.cvp legend{font-size:13.5px;font-weight:600;margin-bottom:6px}' +
    '.cvp .radios{display:flex;flex-wrap:wrap;gap:8px}.cvp .radios label{display:inline-flex;gap:6px;align-items:center;min-height:36px;padding:0 12px;border:1px solid var(--n-300,#DDD6CA);border-radius:999px;font-weight:500;font-size:13.5px;cursor:pointer}' +
    '.cvp .muted{color:var(--n-500,#8E897F);font-size:12.5px}' +
    '@media (max-width:520px){.cvp h2{font-size:24px}.cvp .grid{grid-template-columns:1fr}}';

  // ---------- data ----------
  function load() {
    S.loaded = false; S.err = ''; render();
    var c = sb();
    if (c) {
      c.rpc('place_reviews_list', { p_limit: 1000 }).then(function (r) {
        S.mode = 'sb'; S.loaded = true;
        if (r.error) { S.err = /not_signed_in/.test(r.error.message || '') ? 'Log in to read and write reviews.' : /function|schema cache/.test(r.error.message || '') ? 'Reviews aren’t set up in Caravan’s database yet.' : 'Couldn’t load reviews. Try again in a moment.'; render(); return; }
        S.canPost = !!(r.data && r.data.can_post);
        S.reviews = ((r.data && r.data.reviews) || []).map(norm).filter(Boolean); render();
      }, function () { S.loaded = true; S.err = 'Couldn’t load reviews. Check your connection.'; render(); });
      return;
    }
    if (!window.claude || !window.claude.use || window.CARAVAN_WEBSITE === true) { S.loaded = true; S.err = 'Reviews aren’t available here yet.'; render(); return; }
    Promise.all([window.claude.use('db'), window.claude.use('user')]).then(function (r) {
      var db = r[0], user = r[1]; S.mode = 'db'; S.db = db;
      if (!db) { S.loaded = true; S.err = 'Log in to read and write reviews.'; render(); return; }
      if (user && user.id) Promise.resolve(user.id()).then(function (id) { S.uid = id || ''; render(); });
      if (S.unsub) try { S.unsub(); } catch (e) {}
      S.unsub = db.collection('placereviews').limit(1000).onSnapshot(function (snap) {
        var out = [];
        snap.docs.forEach(function (d) {
          var v = d.data() || {};
          (v.reviews || []).forEach(function (x) { var n = norm(Object.assign({}, x, { owner: d.id, mine: d.id === S.uid })); if (n && (!S.school || n.school === S.school)) out.push(n); });
        });
        S.reviews = out; S.loaded = true; render();
      }, function () { S.loaded = true; S.err = 'Couldn’t load reviews.'; render(); });
    }, function () { S.loaded = true; S.err = 'Couldn’t load reviews.'; render(); });
  }
  function norm(x) {
    if (!x || !x.place_name || !(x.rating >= 1 && x.rating <= 5)) return null;
    return { id: String(x.id || ''), key: x.place_key || keyOf(x.place_name), name: String(x.place_name).slice(0, 120), kind: KIND1[x.kind] ? x.kind : 'restaurant',
      address: String(x.address || '').slice(0, 200), rating: +x.rating, price: +x.price || 0, tags: (x.tags || []).map(String).slice(0, 10),
      body: String(x.body || '').slice(0, 1200), at: x.updated_at || x.created_at || '', author: String(x.author || 'A student'), country: String(x.country || ''),
      mine: !!x.mine, school: String(x.school || ''), owner: x.owner || '' };
  }
  function places() {
    var by = {};
    S.reviews.forEach(function (r) {
      var p = by[r.key] || (by[r.key] = { key: r.key, name: r.name, kind: r.kind, address: '', revs: [], sum: 0, prices: [], tagN: {} });
      p.revs.push(r); p.sum += r.rating; if (r.price) p.prices.push(r.price); if (r.address && !p.address) p.address = r.address;
      r.tags.forEach(function (t) { p.tagN[t] = (p.tagN[t] || 0) + 1; });
    });
    return Object.keys(by).map(function (k) {
      var p = by[k]; p.revs.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
      p.n = p.revs.length; p.avg = p.sum / p.n; p.price = p.prices.length ? Math.round(p.prices.reduce(function (a, b) { return a + b; }, 0) / p.prices.length) : 0;
      var kc = {}; p.revs.forEach(function (r) { kc[r.kind] = (kc[r.kind] || 0) + 1; }); p.kind = Object.keys(kc).sort(function (a, b) { return kc[b] - kc[a]; })[0];
      p.topTags = Object.keys(p.tagN).sort(function (a, b) { return p.tagN[b] - p.tagN[a]; });
      p.latest = p.revs[0].at;
      return p;
    });
  }
  function filtered() {
    var q = S.q.trim().toLowerCase(), want = Object.keys(S.tags).filter(function (t) { return S.tags[t]; });
    var list = places().filter(function (p) {
      if (S.kind && p.kind !== S.kind) return false;
      if (want.some(function (t) { return !p.tagN[t]; })) return false;
      if (q && (p.name + ' ' + p.address + ' ' + p.revs.map(function (r) { return r.body + ' ' + r.tags.map(function (t) { return TAG_LABEL[t] || t; }).join(' '); }).join(' ')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    // "Top rated" ranks with a small prior so one 5-star review doesn't beat twenty 4.6s
    var score = function (p) { return (p.sum + 3.5 * 2) / (p.n + 2); };
    list.sort(S.sort === 'new' ? function (a, b) { return String(b.latest).localeCompare(String(a.latest)); }
      : S.sort === 'most' ? function (a, b) { return b.n - a.n || b.avg - a.avg; } : function (a, b) { return score(b) - score(a) || b.n - a.n; });
    return list;
  }

  // ---------- writing ----------
  function canWrite() { return S.mode === 'sb' ? S.canPost === true : S.mode === 'db' ? !!(S.uid && S.verified) : false; }
  function whyNot() {
    if (S.mode === 'sb' && S.err) return S.err;
    if (S.mode === 'db' && !S.uid) return 'Log in to write a review.';
    return 'Only students who confirmed their school email can write reviews. Confirm yours in My profile.';
  }
  function openForm(r) {
    S.form = r ? { id: r.id, name: r.name, kind: r.kind, address: r.address, rating: r.rating, price: r.price, tags: r.tags.reduce(function (o, t) { o[t] = true; return o; }, {}), body: r.body }
      : { id: '', name: '', kind: S.kind || 'restaurant', address: '', rating: 0, price: 0, tags: {}, body: '' };
    S.formErr = ''; S.msg = ''; render();
    setTimeout(function () { var i = document.getElementById('cvp-name'); if (i) i.focus(); }, 0);
  }
  function submit(ev) {
    ev.preventDefault();
    var f = S.form, err = '';
    if (f.name.trim().length < 2) err = 'Add the name of the place.';
    else if (!f.rating) err = 'Pick a star rating.';
    else if (f.body.trim().length < 20) err = 'Write at least a couple of sentences (20 characters or more).';
    if (err) { S.formErr = err; render(); return; }
    var tags = Object.keys(f.tags).filter(function (t) { return f.tags[t] && TAG_LABEL[t]; });
    S.busy = true; render();
    var done = function (ok, msg) { S.busy = false; if (ok) { S.form = null; S.msg = 'Thanks! Your review is up.'; load(); } else { S.formErr = msg; render(); } };
    if (S.mode === 'sb') {
      sb().rpc('place_review_upsert', { p_place_name: f.name.trim(), p_kind: f.kind, p_address: f.address.trim(), p_rating: f.rating, p_price: f.price || null, p_tags: tags, p_body: f.body.trim() })
        .then(function (r) { done(!r.error, r.error ? (/not_verified/.test(r.error.message) ? whyNot() : 'Couldn’t save your review. Try again.') : ''); }, function () { done(false, 'Couldn’t save your review. Check your connection.'); });
      return;
    }
    var mine = S.reviews.filter(function (r) { return r.mine && r.key !== keyOf(f.name); }).map(raw);
    if (mine.length >= 100) { done(false, 'You can have up to 100 reviews.'); return; }
    var now = new Date().toISOString();
    mine.push({ id: f.id || 'r-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), place_key: keyOf(f.name), place_name: f.name.trim().slice(0, 120), kind: f.kind,
      address: f.address.trim().slice(0, 200), rating: f.rating, price: f.price || null, tags: tags, body: f.body.trim().slice(0, 1200), school: S.school,
      author: S.author || 'A student', country: S.country || '', created_at: now, updated_at: now });
    S.db.doc('placereviews/' + S.uid).set({ school: S.school, reviews: mine, updated: now }).then(function () { done(true); }, function (e) {
      done(false, e && (e.code === 'permission_denied' || e.code === 'not_granted') ? 'You don’t have permission to post here.' : 'Couldn’t save your review. Try again.'); });
  }
  function raw(r) { return { id: r.id, place_key: r.key, place_name: r.name, kind: r.kind, address: r.address, rating: r.rating, price: r.price || null, tags: r.tags, body: r.body, school: r.school, author: r.author, country: r.country, created_at: r.at, updated_at: r.at }; }
  function del(r) {
    if (!window.confirm('Delete your review of ' + r.name + '?')) return;
    if (S.mode === 'sb') { sb().rpc('place_review_delete', { p_id: r.id }).then(function () { load(); }); return; }
    var mine = S.reviews.filter(function (x) { return x.mine && x.id !== r.id; }).map(raw);
    S.db.doc('placereviews/' + S.uid).set({ school: S.school, reviews: mine, updated: new Date().toISOString() }).catch(function () {});
  }
  function report(r) {
    var why = window.prompt('What’s wrong with this review? (spam, hateful, fake, personal information…)', '');
    if (why == null) return;
    S.reported[r.id] = 1;
    if (S.mode === 'sb') sb().rpc('place_review_report', { p_id: r.id, p_reason: why.slice(0, 500) }).then(function () {}, function () {});
    else if (S.db && S.uid) S.db.doc('placereports/' + S.uid).set({ reports: Object.keys(S.reported), reasons: {}, updated: new Date().toISOString() }).catch(function () {});
    S.msg = 'Thanks. The Caravan team will take a look.'; render();
  }

  // ---------- rendering ----------
  function setView(v) {
    S.view = v; try { localStorage.setItem('caravan.places.view', v); } catch (e) {}
    applyView(); render();
  }
  function applyView() {
    var deals = document.getElementById('caravan-deals-root');
    if (deals) deals.style.display = S.view === 'deals' ? '' : 'none';
  }
  function render() {
    if (!S.host) return;
    applyView();
    var keep = document.activeElement && S.host.contains(document.activeElement) ? document.activeElement.id : '';
    S.host.textContent = '';
    S.host.appendChild(el('style', { text: CSS }));
    var w = el('div', { class: 'cvp', 'data-nx-skip': '' }); S.host.appendChild(w);
    w.appendChild(el('div', { class: 'seg', role: 'group', 'aria-label': 'Food and nightlife' }, [['reviews', 'Reviews'], ['deals', 'Deals']].map(function (v) {
      return el('button', { type: 'button', id: 'cvp-view-' + v[0], 'aria-pressed': String(S.view === v[0]), text: v[1], onclick: function () { if (S.view !== v[0]) setView(v[0]); } });
    })));
    if (S.view !== 'reviews') { if (keep) { var k0 = document.getElementById(keep); if (k0) k0.focus(); } return; }

    w.appendChild(el('div', { style: 'display:flex;flex-direction:column;gap:6px' }, [
      el('h2', { text: 'Where to eat and go out' }),
      el('p', { class: 'lede', text: 'Honest reviews from verified students' + (S.school ? ' at ' + S.school : '') + ': restaurants, cafés, bars, clubs, dessert spots and grocery stores that sell food from home.' })]));

    var search = el('input', { type: 'search', id: 'cvp-q', placeholder: 'Search places, dishes or cuisines: biryani, pho, jollof…', 'aria-label': 'Search reviews', value: S.q,
      oninput: function (e) { S.q = e.target.value; render(); } });
    var sort = el('select', { id: 'cvp-sort', 'aria-label': 'Sort places', onchange: function (e) { S.sort = e.target.value; render(); } },
      [['top', 'Top rated'], ['most', 'Most reviewed'], ['new', 'Newest reviews']].map(function (x) { var o = el('option', { value: x[0], text: x[1] }); if (S.sort === x[0]) o.selected = true; return o; }));
    var writeBtn = el('button', { type: 'button', class: 'btn', id: 'cvp-write', disabled: !canWrite() || null, title: canWrite() ? null : whyNot(), text: '+ Write a review', onclick: function () { openForm(null); } });
    w.appendChild(el('div', { class: 'bar' }, [search, sort, writeBtn]));
    w.appendChild(el('div', { class: 'chips', role: 'group', 'aria-label': 'Type of place' }, [['', 'All']].concat(KINDS).map(function (k) {
      return el('button', { type: 'button', class: 'chip', id: 'cvp-kind-' + (k[0] || 'all'), 'aria-pressed': String(S.kind === k[0]), text: k[1], onclick: function () { S.kind = S.kind === k[0] ? '' : k[0]; render(); } });
    })));
    w.appendChild(el('div', { class: 'chips', role: 'group', 'aria-label': 'Good for' }, TAGS.map(function (t) {
      return el('button', { type: 'button', class: 'chip', id: 'cvp-tag-' + t[0], 'aria-pressed': String(!!S.tags[t[0]]), text: t[1], onclick: function () { S.tags[t[0]] = !S.tags[t[0]]; render(); } });
    })));
    if (S.kind === 'bar' || S.kind === 'club') w.appendChild(el('div', { class: 'note', role: 'note', text: 'Bars and clubs in the US are 21+ and check ID at the door. Bring your passport: many places don’t accept foreign ID cards or driver’s licenses. Bar and club deals are on the Deals tab.' }));
    if (!canWrite() && S.loaded && !S.err) w.appendChild(el('p', { class: 'muted', text: whyNot() }));
    if (S.msg) w.appendChild(el('p', { class: 'ok', role: 'status', text: S.msg }));
    if (S.form) w.appendChild(formView());

    if (!S.loaded) { w.appendChild(el('div', { class: 'empty', 'aria-busy': 'true', text: 'Loading reviews…' })); return; }
    if (S.err) { w.appendChild(el('div', { class: 'empty', role: 'alert' }, [el('p', { style: 'margin:0 0 10px', text: S.err }), el('button', { type: 'button', class: 'ghost', text: 'Try again', onclick: load })])); return; }
    var list = filtered();
    if (!S.reviews.length) w.appendChild(el('div', { class: 'empty' }, [el('p', { style: 'margin:0', text: 'No reviews yet' + (S.school ? ' at ' + S.school : '') + '. Know a place that tastes like home, a café that’s good for studying, or a bar with a student night? Be the first to review it.' })]));
    else if (!list.length) w.appendChild(el('div', { class: 'empty', text: 'No places match these filters.' }));
    else {
      w.appendChild(el('p', { class: 'muted', role: 'status', text: list.length + (list.length === 1 ? ' place' : ' places') + ' · ' + S.reviews.length + (S.reviews.length === 1 ? ' review' : ' reviews') }));
      w.appendChild(el('div', { class: 'grid' }, list.map(placeCard)));
    }
    w.appendChild(el('p', { class: 'muted', text: 'Reviews are students’ own opinions. Caravan doesn’t edit them or take payment for them. Report anything that looks fake, hateful or unsafe.' }));
    if (keep) { var k = document.getElementById(keep); if (k) { k.focus(); if (k.type === 'search' && k.setSelectionRange) k.setSelectionRange(k.value.length, k.value.length); } }
  }
  function placeCard(p) {
    var open = !!S.open[p.key], shown = open ? p.revs : p.revs.slice(0, 1);
    return el('article', { class: 'card' }, [
      el('h3', { text: p.name }),
      el('div', { class: 'meta', text: [KIND1[p.kind], price(p.price), p.address].filter(Boolean).join(' · ') }),
      el('div', { class: 'rate' }, [el('span', { class: 'st', 'aria-hidden': 'true', text: stars(p.avg) }), el('b', { text: p.avg.toFixed(1) }), el('span', { class: 'meta', text: '(' + p.n + (p.n === 1 ? ' review)' : ' reviews)') })]),
      el('span', { class: 'sr', style: 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)', text: 'Rated ' + p.avg.toFixed(1) + ' out of 5' }),
      p.topTags.length ? el('div', { class: 'tags' }, p.topTags.slice(0, 4).map(function (t) { return el('span', { class: 'tag', text: TAG_LABEL[t] || t }); })) : null,
      el('div', null, shown.map(reviewView)),
      p.n > 1 ? el('button', { type: 'button', class: 'ghost', 'aria-expanded': String(open), text: open ? 'Show less' : 'Read all ' + p.n + ' reviews', onclick: function () { S.open[p.key] = !open; render(); } }) : null,
      canWrite() && !p.revs.some(function (r) { return r.mine; }) ? el('button', { type: 'button', class: 'ghost', text: 'Review ' + p.name, onclick: function () { openForm(null); S.form.name = p.name; S.form.kind = p.kind; S.form.address = p.address; render(); } }) : null
    ]);
  }
  function reviewView(r) {
    var d = r.at ? new Date(r.at) : null;
    return el('div', { class: 'rev' }, [
      el('div', { class: 'rate' }, [el('span', { class: 'st', 'aria-label': r.rating + ' out of 5 stars', text: stars(r.rating) }),
        el('span', { class: 'meta', text: [r.mine ? 'You' : r.author, r.country ? 'from ' + r.country : '', d && !isNaN(d) ? d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : ''].filter(Boolean).join(' · ') })]),
      r.tags.length ? el('div', { class: 'tags' }, r.tags.map(function (t) { return el('span', { class: 'tag', text: TAG_LABEL[t] || t }); })) : null,
      el('p', { text: r.body }),
      el('div', { class: 'acts' }, r.mine ? [el('button', { type: 'button', text: 'Edit', onclick: function () { openForm(r); } }), el('button', { type: 'button', text: 'Delete', onclick: function () { del(r); } })]
        : [S.reported[r.id] ? el('span', { class: 'muted', text: 'Reported' }) : el('button', { type: 'button', text: 'Report', 'aria-label': 'Report this review of ' + r.name, onclick: function () { report(r); } })])
    ]);
  }
  function formView() {
    var f = S.form;
    var names = places().map(function (p) { return p.name; });
    var inp = function (id, label, key, ph, max) {
      var i = el('input', { type: 'text', id: id, maxlength: String(max), placeholder: ph, value: f[key], list: key === 'name' ? 'cvp-names' : null });
      i.addEventListener('input', function (e) { f[key] = e.target.value; });
      return el('label', { class: 'fld', for: id }, [label, i]);
    };
    var radios = function (name, legend, opts, key) {
      return el('fieldset', null, [el('legend', { text: legend }), el('div', { class: 'radios' }, opts.map(function (o) {
        var r = el('input', { type: 'radio', name: name, value: String(o[0]), checked: f[key] === o[0] || null, onchange: function () { f[key] = o[0]; } });
        return el('label', null, [r, o[1]]);
      }))]);
    };
    var kind = el('select', { id: 'cvp-f-kind', onchange: function (e) { f.kind = e.target.value; } }, KINDS.map(function (k) { var o = el('option', { value: k[0], text: KIND1[k[0]] }); if (f.kind === k[0]) o.selected = true; return o; }));
    var body = el('textarea', { id: 'cvp-f-body', maxlength: '1200', placeholder: 'What did you order? Does it taste like home? Prices, portions, how busy it gets, whether they take student ID…' });
    body.value = f.body; body.addEventListener('input', function (e) { f.body = e.target.value; });
    return el('form', { class: 'write', 'aria-label': 'Write a review', onsubmit: submit }, [
      el('b', { style: 'font-size:16px', text: f.id ? 'Edit your review' : 'Write a review' }),
      inp('cvp-name', 'Place name', 'name', 'e.g. Bawarchi Biryanis', 120),
      el('datalist', { id: 'cvp-names' }, names.map(function (n) { return el('option', { value: n }); })),
      el('label', { class: 'fld', for: 'cvp-f-kind' }, ['Type of place', kind]),
      inp('cvp-f-addr', 'Street or neighborhood (optional)', 'address', 'e.g. 5th St NW, Midtown', 200),
      radios('cvp-rating', 'Your rating', [[1, '★ 1'], [2, '★ 2'], [3, '★ 3'], [4, '★ 4'], [5, '★ 5']], 'rating'),
      radios('cvp-price', 'Price (optional)', [[1, '$ under $15'], [2, '$$ $15–30'], [3, '$$$ over $30']], 'price'),
      el('fieldset', null, [el('legend', { text: 'Good for (optional)' }), el('div', { class: 'radios' }, TAGS.map(function (t) {
        var c = el('input', { type: 'checkbox', checked: f.tags[t[0]] || null, onchange: function (e) { f.tags[t[0]] = e.target.checked; } });
        return el('label', null, [c, t[1]]);
      }))]),
      el('label', { class: 'fld', for: 'cvp-f-body' }, ['Your review', body]),
      el('p', { class: 'muted', style: 'margin:0', text: 'Shown with your first name, last initial and home country. Don’t include anyone’s personal information.' }),
      S.formErr ? el('p', { class: 'bad', role: 'alert', text: S.formErr }) : null,
      el('div', { class: 'bar' }, [el('button', { type: 'submit', class: 'btn', disabled: S.busy || null, text: S.busy ? 'Saving…' : f.id ? 'Save changes' : 'Post review' }),
        el('button', { type: 'button', class: 'ghost', text: 'Cancel', onclick: function () { S.form = null; S.formErr = ''; render(); } })])
    ]);
  }

  // ---------- mount ----------
  function attach() {
    var root = document.getElementById('caravan-places-root');
    if (!root) { S.root = null; return; }
    if (!S.host) S.host = document.createElement('div');
    var sch = root.getAttribute('data-school') || '', ver = root.getAttribute('data-verified') === '1';
    var nm = (root.getAttribute('data-name') || '').trim().split(/\s+/); if (nm.join(' ') === 'Your name') nm = [''];
    S.author = nm[0] ? nm[0] + (nm.length > 1 ? ' ' + nm[nm.length - 1].charAt(0) + '.' : '') : ''; S.country = root.getAttribute('data-country') || '';
    var fresh = root !== S.root || sch !== S.school || ver !== S.verified;
    S.root = root; S.school = sch; S.verified = ver;
    if (S.host.parentNode !== root) root.appendChild(S.host);
    if (fresh) { if (S.mode !== 'db' || !S.unsub) load(); else render(); }
    applyView();
  }
  function boot() {
    attach(); new MutationObserver(function () { attach(); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-verified', 'data-school', 'data-name', 'data-country'] });
    if (window.CARAVAN_WEBSITE === true) window.addEventListener('caravan-auth', function () { if (S.root) load(); });
  }
  window.CaravanPlaces = { reload: load };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
