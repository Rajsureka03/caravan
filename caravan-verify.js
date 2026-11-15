/* Caravan: current-student verification = confirmed school email + a clear face photo AND a photo of the student ID card,
   each approved by the Caravan team (Raj, Nov 6, 2026; student ID added Nov 7, 2026).
   - The student ID photo lives in the same photoreview/<user> doc (idPhoto, idSubmitted) and its decision in the same
     photoapproved/<user> doc (idStatus, idReason, idSubmitted), so no new database rules are needed. Students may cover the
     ID number. When the team approves an ID, the ID image is removed from the review doc (only the decision is kept).
   - Students upload a clear photo of their face (resized in the browser to a small JPEG). It becomes their profile picture
     and, for current students, goes to the team's review list.
   - Data (claude.ai preview database): photoreview/<user> = the student's submitted photo (only they and the team can read
     it); photoapproved/<user> = the team's decision (only the team can write it). A decision only counts for the photo it
     was made on, so changing the photo sends it for review again.
   - Until both steps are done, a current student can browse Caravan but can't message, share in the Feed, sell or offer
     tutoring. Students who were already on Caravan get a 14-day grace period from the first time they see this.
   - Caravan website: Supabase (supabase/verification.sql) — private storage bucket "verification", table
     verification_submissions and RPCs submit_verification_photo / verification_queue / review_verification / verify_is_team.
     Until that SQL has been run, the website keeps asking for the school email only (as before).
   Mount points: #caravan-verify-root (My profile, data-show="1"), #caravan-verify-banner (home pages, data-show="1"),
   #caravan-photo-review-root (My profile; shows only for the Caravan team). The app passes context with
   CaravanVerify.ctx({...}) on every render. All text is set with textContent. */
(function () {
  'use strict';
  var GRACE_DAYS = 14, GKEY = 'caravan.verifyGraceStart';
  var REASONS = ['The photo doesn’t clearly show your face', 'It looks like a stock or edited image', 'More than one person is in the photo',
    'It shows an ID card or a document (use the student ID step for that)', 'Something else: please upload a different photo'];
  var ID_REASONS = ['The ID is blurry, dark or cut off', 'The name doesn’t match your Caravan profile', 'The school on the ID doesn’t match your profile',
    'It isn’t a student ID card', 'The ID looks expired', 'Something else: please upload a different photo of your student ID'];
  var S = { ctx: { current: false, emailOk: false, name: '', school: '', photo: '' }, mode: '', db: null, uid: '', canEdit: false,
    review: null, decision: null, queue: [], decisions: {}, busy: false, msg: '', err: '', unsubs: [], started: false, lastSig: '', reject: {} };

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function thaw(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); }
  var CSS = '' +
    '.cvx{background:#fff;border:1px solid #EDE4D6;border-radius:16px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07);padding:22px;display:flex;flex-direction:column;gap:14px;font-family:Figtree,system-ui,sans-serif;color:#1E293B}' +
    '.cvx h2{margin:0;font-family:Newsreader,Georgia,serif;font-weight:600;font-size:20px}.cvx p{margin:0;font-size:15px;line-height:1.5;color:#57534E}' +
    '.cvx .step{display:flex;gap:14px;align-items:flex-start;padding:14px;border:1px solid #EDE4D6;border-radius:12px;background:#FDFBF7}' +
    '.cvx .dot{flex:0 0 auto;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;background:#EDE4D6;color:#44403C}' +
    '.cvx .dot.ok{background:#047857;color:#fff}.cvx .dot.wait{background:#D97706;color:#fff}.cvx .dot.no{background:#B91C1C;color:#fff}' +
    '.cvx .body{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}.cvx b{font-size:15px}.cvx .s{font-size:14px;color:#57534E;line-height:1.45}' +
    '.cvx .row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.cvx img.th{width:64px;height:64px;border-radius:50%;object-fit:cover;border:2px solid #fff;box-shadow:0 0 0 1px #EDE4D6}' +
    '.cvx .btn{min-height:44px;padding:0 18px;border:0;border-radius:10px;background:#C2410C;color:#fff;font:inherit;font-weight:600;font-size:14px;cursor:pointer;display:inline-flex;align-items:center;position:relative}' +
    '.cvx .ghost{min-height:44px;padding:0 16px;border:1px solid #D6CCBD;border-radius:10px;background:#fff;color:#44403C;font:inherit;font-weight:600;font-size:14px;cursor:pointer}' +
    '.cvx .btn input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%}.cvx .btn:focus-within,.cvx button:focus-visible{outline:3px solid #D97706;outline-offset:2px}' +
    '.cvx .note{padding:10px 12px;border-radius:10px;background:#FBF1DE;color:#5C3F0B;font-size:14px;line-height:1.45}.cvx .bad{padding:10px 12px;border-radius:10px;background:#FEF2F2;color:#991B1B;font-size:14px;line-height:1.45}' +
    '.cvx .okmsg{padding:10px 12px;border-radius:10px;background:#ECFDF5;color:#065F46;font-size:14px}' +
    '.cvx .q{display:flex;gap:14px;align-items:center;flex-wrap:wrap;padding:12px;border:1px solid #EDE4D6;border-radius:12px}.cvx .q img{width:96px;height:96px;border-radius:12px;object-fit:cover}' +
    '.cvx img.th.idth{width:96px;height:64px;border-radius:8px}.cvx .q img.idq{width:150px;height:96px;object-fit:contain;background:#F4EFE6}' +
    '.cvx select{min-height:44px;border:1px solid #D6CCBD;border-radius:10px;padding:0 10px;font:inherit;font-size:14px;max-width:100%}' +
    '.cvxb{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-radius:14px;background:#FFF7ED;border:1px solid #FED7AA;color:#7C2D12;font-family:Figtree,system-ui,sans-serif;font-size:15px;line-height:1.45;width:100%;max-width:1180px;margin:0 auto;box-sizing:border-box}' +
    '.cvxb button{min-height:44px;padding:0 18px;border:0;border-radius:10px;background:#C2410C;color:#fff;font:inherit;font-weight:600;font-size:14px;cursor:pointer}.cvxb button:focus-visible{outline:3px solid #D97706;outline-offset:2px}';
  function css() { if (!document.getElementById('cvx-css')) document.head.appendChild(el('style', { id: 'cvx-css', text: CSS })); }

  // ---------- status ----------
  function photoStepOn() { return S.mode === 'db' || S.mode === 'sb'; }   // preview database or Supabase (website)
  function faceStatus() {
    if (!photoStepOn()) return 'off';
    if (!S.review || !(S.review.photo || S.review.submitted)) return 'none';
    if (S.decision && S.decision.submitted === S.review.submitted) return S.decision.status === 'approved' ? 'approved' : 'rejected';
    return 'pending';
  }
  function idStatus() {
    if (!photoStepOn()) return 'off';
    if (!S.review || !S.review.idSubmitted) return 'none';
    if (S.decision && S.decision.idSubmitted === S.review.idSubmitted) return S.decision.idStatus === 'approved' ? 'approved' : 'rejected';
    return 'pending';
  }
  // Combined step-2 status (face photo + student ID): off | none | pending | rejected | approved
  function photoStatus() {
    var f = faceStatus(), i = idStatus();
    if (f === 'off') return 'off';
    if (f === 'rejected' || i === 'rejected') return 'rejected';
    if (f === 'approved' && i === 'approved') return 'approved';
    if (f === 'none' || i === 'none') return 'none';
    return 'pending';
  }
  function photoOk() { var p = photoStatus(); return p === 'off' || p === 'approved'; }
  function graceUntil() {
    var t = 0;
    try { t = Date.parse(localStorage.getItem(GKEY) || '') || 0; if (!t && S.ctx.current) { t = Date.now(); localStorage.setItem(GKEY, new Date(t).toISOString()); } } catch (e) {}
    return t ? t + GRACE_DAYS * 864e5 : 0;
  }
  function inGrace() { var g = graceUntil(); return !!g && Date.now() < g; }
  function verified() { return !!(S.ctx.current && S.ctx.emailOk && photoOk()); }
  function blocked() { return !!(S.ctx.current && !verified() && !inGrace()); }
  function reason() {
    var left = [];
    if (!S.ctx.emailOk) left.push('confirm your school email');
    if (!photoOk()) {
      var f = faceStatus(), i = idStatus();
      if (f === 'none' || f === 'rejected') left.push('add a clear photo of your face');
      if (i === 'none' || i === 'rejected') left.push('add a photo of your student ID');
      if (!left.length || (f === 'pending' || i === 'pending')) left.push('wait for the Caravan team to approve your photos');
    }
    return 'To keep Caravan safe, current students need to finish verifying first: ' + left.join(' and ') + ' (My profile → Verify you’re a current student).';
  }
  function fireChange() {
    var sig = [faceStatus(), idStatus(), S.canEdit].join('|');
    if (sig === S.lastSig) return; S.lastSig = sig;
    window.dispatchEvent(new Event('caravan-verify-change'));
  }

  // ---------- photo ----------
  function resize(file) {
    return new Promise(function (res, rej) {
      if (!file || !/^image\//.test(file.type || '')) { rej(new Error('type')); return; }
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var side = Math.min(img.naturalWidth, img.naturalHeight), out = Math.min(360, side), c = document.createElement('canvas');
        c.width = out; c.height = out;
        c.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, out, out);
        URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('read')); };
      img.src = url;
    });
  }
  function resizeId(file) {
    return new Promise(function (res, rej) {
      if (!file || !/^image\//.test(file.type || '')) { rej(new Error('type')); return; }
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var k = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('read')); };
      img.src = url;
    });
  }
  function setId(file) {
    S.err = ''; S.msg = '';
    return resizeId(file).then(function (data) {
      if (S.mode === 'sb') return sbSend('id', data);
      if (!photoStepOn() || !S.uid) { render(); return; }
      S.busy = true; render();
      var doc = Object.assign({}, S.review || {}, { idPhoto: data, idSubmitted: new Date().toISOString(), name: S.ctx.name || '', school: S.ctx.school || '' });
      return S.db.doc('photoreview/' + S.uid).set(doc).then(function () {
        S.busy = false; S.review = doc; S.msg = 'Thanks! Your student ID is with the Caravan team for review (usually within a day).'; render(); fireChange();
      }, function () { S.busy = false; S.err = 'Couldn’t send your student ID for review. Try again.'; render(); });
    }, function () { S.err = 'That file couldn’t be read as a photo. Try a JPG or PNG.'; render(); });
  }
  function setPhoto(file) {
    S.err = ''; S.msg = '';
    return resize(file).then(function (data) {
      window.dispatchEvent(new CustomEvent('caravan-photo', { detail: data }));   // becomes the profile picture
      if (S.ctx.current) return submit(data);
    }, function () { S.err = 'That file couldn’t be read as a photo. Try a JPG or PNG.'; render(); });
  }
  function submit(data) {
    if (S.mode === 'sb') return sbSend('face', data);
    if (!photoStepOn() || !S.uid) { render(); return; }
    S.busy = true; render();
    var doc = Object.assign({}, S.review || {}, { photo: data, name: S.ctx.name || '', school: S.ctx.school || '', submitted: new Date().toISOString(), status: 'pending' });   // keeps the ID fields
    return S.db.doc('photoreview/' + S.uid).set(doc).then(function () {
      S.busy = false; S.review = doc; S.msg = 'Thanks! Your photo is with the Caravan team for review (usually within a day).'; render(); fireChange();
    }, function () { S.busy = false; S.err = 'Couldn’t send your photo for review. Try again.'; render(); });
  }
  function decide(item, ok, why, kind) {
    if (S.mode === 'sb') return sbDecide(item, ok, why, kind);
    S.busy = true; render();
    var prev = S.decisions[item.id] || {}, now = new Date().toISOString(), d = Object.assign({}, prev);
    if (kind === 'id') Object.assign(d, { idStatus: ok ? 'approved' : 'rejected', idReason: ok ? '' : (why || ID_REASONS[0]), idSubmitted: item.idSubmitted, idAt: now });
    else Object.assign(d, { status: ok ? 'approved' : 'rejected', reason: ok ? '' : (why || REASONS[0]), submitted: item.submitted, at: now });
    S.db.doc('photoapproved/' + item.id).set(d).then(function () {
      S.busy = false; S.decisions[item.id] = d;
      S.msg = (item.name || 'Student') + (kind === 'id' ? '’s student ID ' : '’s photo ') + (ok ? 'is approved.' : 'was sent back.');
      // An approved ID image isn't kept: drop it from the review doc, keep only the submission time the decision points to.
      if (kind === 'id' && ok) { var r = Object.assign({}, item); delete r.id; delete r.idPhoto; S.db.doc('photoreview/' + item.id).set(r).catch(function () {}); }
      render();
    }, function () { S.busy = false; S.err = 'Couldn’t save that review.'; render(); });
  }

  // ---------- Supabase (Caravan website) ----------
  var BUCKET = 'verification';
  function sbClient() { return window.CaravanAuth && window.CaravanAuth.client ? window.CaravanAuth.client() : null; }
  function sign(paths) {   // short-lived links to private images (owner or team only, enforced by storage policies)
    paths = paths.filter(Boolean);
    if (!paths.length) return Promise.resolve({});
    return S.sb.storage.from(BUCKET).createSignedUrls(paths, 900).then(function (r) {
      var m = {}; (r.data || []).forEach(function (x) { if (x.signedUrl) m[x.path] = x.signedUrl; }); return m;
    }, function () { return {}; });
  }
  // Map a verification_submissions row onto the same review/decision shape the preview uses.
  function fromRow(row, urls) {
    row = row || {};
    var review = { photo: row.face_path ? (urls[row.face_path] || '') : '', submitted: row.face_submitted_at || '',
      idPhoto: row.id_path ? (urls[row.id_path] || '') : '', idSubmitted: row.id_submitted_at || '', name: [row.first_name, row.last_name].filter(Boolean).join(' '), school: row.school || '' };
    var decision = {
      status: row.face_status, reason: row.face_reason || '', submitted: row.face_status === 'approved' || row.face_status === 'rejected' ? row.face_submitted_at : null,
      idStatus: row.id_status, idReason: row.id_reason || '', idSubmitted: row.id_status === 'approved' || row.id_status === 'rejected' ? row.id_submitted_at : null };
    return { review: row.face_submitted_at || row.id_submitted_at ? review : null, decision: decision };
  }
  function sbLoad() {
    return S.sb.from('verification_submissions').select('*').eq('user_id', S.uid).maybeSingle().then(function (r) {
      if (r.error) throw r.error;
      var row = r.data;
      return sign(row ? [row.face_path, row.id_path] : []).then(function (urls) {
        var m = fromRow(row, urls); S.review = m.review; S.decision = m.decision; render(); fireChange();
      });
    });
  }
  function sbQueue() {
    if (!S.canEdit) return Promise.resolve();
    return S.sb.rpc('verification_queue').then(function (r) {
      if (r.error) return;
      var rows = r.data || [];
      return sign([].concat.apply([], rows.map(function (x) { return [x.face_path, x.id_path]; }))).then(function (urls) {
        var dec = {};
        S.queue = rows.map(function (x) {
          var m = fromRow(x, urls), it = Object.assign({ id: x.user_id }, m.review || {});
          if (x.face_status !== 'pending') it.photoDone = true;   // still shown next to the ID for comparison
          dec[x.user_id] = m.decision; return it;
        });
        S.decisions = dec; render();
      });
    });
  }
  function dataBlob(dataUrl) { return fetch(dataUrl).then(function (r) { return r.blob(); }); }
  function sbSend(kind, dataUrl) {
    S.busy = true; S.err = ''; render();
    var path = S.uid + '/' + kind + '-' + Date.now() + '.jpg';
    return dataBlob(dataUrl).then(function (blob) {
      return S.sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
    }).then(function (u) {
      if (u.error) throw u.error;
      return S.sb.rpc('submit_verification_photo', { p_kind: kind, p_path: path });
    }).then(function (r) {
      if (r.error) throw r.error;
      if (r.data) S.sb.storage.from(BUCKET).remove([r.data]).catch(function () {});   // the replaced photo isn't kept
      S.busy = false;
      S.msg = kind === 'id' ? 'Thanks! Your student ID is with the Caravan team for review (usually within a day).' : 'Thanks! Your photo is with the Caravan team for review (usually within a day).';
      return sbLoad().then(sbQueue);
    }).catch(function () {
      S.busy = false; S.err = kind === 'id' ? 'Couldn’t send your student ID for review. Try again.' : 'Couldn’t send your photo for review. Try again.'; render();
    });
  }
  function sbDecide(item, ok, why, kind) {
    S.busy = true; render();
    var isId = kind === 'id';
    return S.sb.rpc('review_verification', { p_user: item.id, p_kind: isId ? 'id' : 'face', p_ok: !!ok, p_submitted: isId ? item.idSubmitted : item.submitted,
      p_reason: ok ? null : (why || (isId ? ID_REASONS[0] : REASONS[0])) }).then(function (r) {
      if (r.error) throw r.error;
      if (r.data) return S.sb.storage.from(BUCKET).remove([r.data]).then(function (x) { if (x && x.error) S.err = 'Approved, but the ID image couldn’t be deleted. Try again from the queue.'; }, function () {});
    }).then(function () {
      S.busy = false; S.msg = (item.name || 'Student') + (isId ? '’s student ID ' : '’s photo ') + (ok ? 'is approved.' : 'was sent back.');
      return sbQueue();
    }).catch(function (e) {
      S.busy = false; S.err = /changed/.test((e && e.message) || '') ? 'That student sent a new photo since you opened this. Refreshing the list.' : 'Couldn’t save that review.';
      render(); sbQueue();
    });
  }
  function connectSb(tries) {
    var sb = sbClient();
    if (!sb) { if ((tries || 0) < 40) setTimeout(function () { connectSb((tries || 0) + 1); }, 500); else { S.mode = 'none'; render(); fireChange(); } return; }
    sb.auth.getSession().then(function (r) {
      var ses = r && r.data && r.data.session;
      if (!ses) { S.mode = 'none'; render(); fireChange(); return; }
      S.sb = sb; S.uid = ses.user.id;
      return sb.from('verification_submissions').select('user_id').limit(1).then(function (q) {
        if (q.error) { S.mode = 'none'; render(); fireChange(); return; }   // verification.sql not run yet: email-only, as before
        S.mode = 'sb';
        // while a photo or ID is in review, pick up the team's decision without a reload
        setInterval(function () { if (!document.hidden && !S.busy && (faceStatus() === 'pending' || idStatus() === 'pending')) sbLoad().catch(function () {}); }, 60000);
        return Promise.all([sbLoad(), sb.rpc('verify_is_team').then(function (t) {
          S.canEdit = t.data === true;
          if (S.canEdit) {   // keep the team's review list current: every minute and whenever the tab comes back
            setInterval(function () { if (!document.hidden && !S.busy) sbQueue(); }, 60000);
            document.addEventListener('visibilitychange', function () { if (!document.hidden && !S.busy) sbQueue(); });
          }
          return sbQueue();
        })]);
      });
    }).catch(function () { S.mode = 'none'; render(); fireChange(); });
  }

  // ---------- database ----------
  function connect() {
    if (S.started) return; S.started = true;
    if (window.CARAVAN_WEBSITE === true) { connectSb(0); return; }
    if (!window.claude || !window.claude.use) { S.mode = 'none'; render(); fireChange(); return; }
    Promise.all([window.claude.use('db'), window.claude.use('user')]).then(function (r) {
      var db = r[0], user = r[1];
      if (!db || !user || !user.id) { S.mode = 'none'; render(); fireChange(); return; }
      S.db = db;
      if (user.canEdit) Promise.resolve(user.canEdit()).then(function (v) { if (v === true) { S.canEdit = true; watchQueue(); render(); } }, function () {});
      return Promise.resolve(user.id()).then(function (uid) {
        if (!uid) { S.mode = 'none'; render(); fireChange(); return; }
        S.uid = uid; S.mode = 'db';
        S.unsubs.push(db.doc('photoreview/' + uid).onSnapshot(function (s) { S.review = s.exists ? thaw(s.data()) : null; render(); fireChange(); }, function () {}));
        S.unsubs.push(db.doc('photoapproved/' + uid).onSnapshot(function (s) { S.decision = s.exists ? thaw(s.data()) : null; render(); fireChange(); }, function () {}));
        render(); fireChange();
      });
    }).catch(function () { S.mode = 'none'; render(); fireChange(); });
  }
  function watchQueue() {
    S.unsubs.push(S.db.collection('photoreview').onSnapshot(function (snap) {
      S.queue = snap.docs.map(function (d) { var x = thaw(d.data()) || {}; x.id = d.id; return x; }); render();
    }, function () {}));
    S.unsubs.push(S.db.collection('photoapproved').onSnapshot(function (snap) {
      var m = {}; snap.docs.forEach(function (d) { m[d.id] = thaw(d.data()); }); S.decisions = m; render();
    }, function () {}));
  }

  // ---------- UI ----------
  function fmt(t) { try { return new Date(t).toLocaleDateString([], { month: 'long', day: 'numeric' }); } catch (e) { return ''; } }
  function uploadBtn(label, onFile) {
    return el('label', { class: 'btn' }, [label, el('input', { type: 'file', accept: 'image/*', 'aria-label': label, disabled: S.busy || null,
      onchange: function (e) { var f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) (onFile || setPhoto)(f); } })]);
  }
  // One verification step row: status dot, title, status line and upload button
  function stepRow(num, title, st, texts, thumb, onFile, labels) {
    var body = el('div', { class: 'body' }, [el('b', { text: title })]), dot = 'dot', mark = num, row = el('div', { class: 'row' });
    if (thumb) row.appendChild(thumb);
    if (st === 'none') { body.appendChild(el('span', { class: 's', text: texts.none })); row.appendChild(uploadBtn(S.busy ? 'Sending…' : labels[0], onFile)); }
    if (st === 'pending') { dot = 'dot wait'; mark = '…'; body.appendChild(el('span', { class: 's', text: texts.pending })); row.appendChild(uploadBtn(labels[1], onFile)); }
    if (st === 'approved') { dot = 'dot ok'; mark = '✓'; body.appendChild(el('span', { class: 's', text: texts.approved })); row.appendChild(uploadBtn(labels[1], onFile)); }
    if (st === 'rejected') { dot = 'dot no'; mark = '!'; body.appendChild(el('span', { class: 's', text: texts.rejected })); row.appendChild(uploadBtn(labels[2], onFile)); }
    body.appendChild(row);
    return el('div', { class: 'step' }, [el('span', { class: dot, 'aria-hidden': 'true', text: mark }), body]);
  }
  function card() {
    var p = photoStatus(), c = el('section', { class: 'cvx', 'aria-labelledby': 'cvv-h' });
    c.appendChild(el('h2', { id: 'cvv-h', text: verified() ? '✓ You’re a verified current student' : 'Verify you’re a current student' }));
    c.appendChild(el('p', { text: 'Incoming students rely on Caravan to talk to real students. Current students verify with a confirmed school email, a clear photo of their face and a photo of their student ID, both checked by the Caravan team.' }));
    var e1 = S.ctx.emailOk;
    c.appendChild(el('div', { class: 'step' }, [el('span', { class: 'dot' + (e1 ? ' ok' : ''), 'aria-hidden': 'true', text: e1 ? '✓' : '1' }),
      el('div', { class: 'body' }, [el('b', { text: 'School email' }), el('span', { class: 's', text: e1 ? 'Confirmed.' : 'Not confirmed yet. Use “Confirm your school email” above.' })])]));
    if (p === 'off') c.appendChild(el('div', { class: 'step' }, [el('span', { class: 'dot', 'aria-hidden': 'true', text: '2' }),
      el('div', { class: 'body' }, [el('b', { text: 'Face photo and student ID' }), el('span', { class: 's', text: 'Photo and ID checks start once they’re switched on for the Caravan website. For now your school email is enough.' })])]));
    else {
      var fs = faceStatus(), is = idStatus(), dc = S.decision || {};
      c.appendChild(stepRow('2', 'Face photo', fs, {
        none: 'A clear, recent photo of your face: just you, facing the camera, no sunglasses. It becomes your profile picture.',
        pending: 'In review by the Caravan team (usually within a day). Sent ' + fmt(S.review && S.review.submitted) + '.',
        approved: 'Approved. Changing your photo sends the new one for review.',
        rejected: 'Not approved: ' + (dc.reason || 'please upload a different photo') + '.' },
        S.review && S.review.photo ? el('img', { class: 'th', src: S.review.photo, alt: 'Your submitted face photo' }) : null, setPhoto,
        ['Upload a face photo', 'Change photo', 'Upload a new photo']));
      c.appendChild(stepRow('3', 'Student ID', is, {
        none: 'A photo of the front of your student ID card, showing your name, photo and school. You can cover the ID number. Only the Caravan team sees it, and it’s deleted once it’s approved.',
        pending: 'In review by the Caravan team (usually within a day). Sent ' + fmt(S.review && S.review.idSubmitted) + '.',
        approved: 'Approved. The ID image has been deleted; only the approval is kept.',
        rejected: 'Not approved: ' + (dc.idReason || 'please upload a different photo of your student ID') + '.' },
        S.review && S.review.idPhoto ? el('img', { class: 'th idth', src: S.review.idPhoto, alt: 'Your submitted student ID' }) : null, setId,
        ['Upload student ID', 'Replace ID photo', 'Upload a new ID photo']));
    }
    if (!verified()) c.appendChild(el('p', { class: 'note', text: inGrace()
      ? 'You have full access until ' + fmt(graceUntil()) + '. After that, messaging, sharing in the Feed, selling and offering tutoring need all three steps.'
      : 'Until all three steps are done you can browse Caravan, but you can’t message students, share in the Feed, sell, or offer tutoring and class help.' }));
    if (S.msg) c.appendChild(el('p', { class: 'okmsg', role: 'status', text: S.msg }));
    if (S.err) c.appendChild(el('p', { class: 'bad', role: 'alert', text: S.err }));
    return c;
  }
  function queueCard() {
    var faceP = function (x) { var d = S.decisions[x.id]; return (x.photo || x.submitted) && !x.photoDone && !(d && d.submitted === x.submitted); };
    var idP = function (x) { var d = S.decisions[x.id]; return x.idPhoto && x.idSubmitted && !(d && d.idSubmitted === x.idSubmitted); };
    var items = [];
    S.queue.forEach(function (x) { if (faceP(x)) items.push({ x: x, kind: 'face' }); if (idP(x)) items.push({ x: x, kind: 'id' }); });
    var c = el('section', { class: 'cvx', 'aria-labelledby': 'cvq-h' }, [el('h2', { id: 'cvq-h', text: 'Photo & ID review (Caravan team only) · ' + items.length + ' waiting' }),
      el('p', { text: 'Face photo: approve when it clearly shows one real person’s face. Student ID: approve when the name and school match the profile and the photo matches the face photo. Approved ID images are deleted. Students never see this list.' })]);
    if (!items.length) c.appendChild(el('p', { class: 's', text: 'Nothing waiting for review.' }));
    items.forEach(function (it) {
      var x = it.x, isId = it.kind === 'id', reasons = isId ? ID_REASONS : REASONS;
      var sel = el('select', { 'aria-label': 'Reason for sending ' + (x.name || 'this student') + '’s ' + (isId ? 'student ID' : 'photo') + ' back' }, reasons.map(function (r) { return el('option', { value: r, text: r }); }));
      var imgs = [el('img', { src: isId ? x.idPhoto : x.photo, class: isId ? 'idq' : '', alt: (isId ? 'Student ID' : 'Face photo') + ' submitted by ' + (x.name || 'a student') })];
      if (isId && x.photo) imgs.push(el('img', { src: x.photo, alt: 'Face photo of ' + (x.name || 'the student') + ', to compare' }));
      c.appendChild(el('div', { class: 'q' }, imgs.concat([el('div', { class: 'body' }, [el('b', { text: (x.name || 'Student') + (isId ? ' · student ID' : ' · face photo') }),
        el('span', { class: 's', text: (x.school || 'School not set') + ' · sent ' + fmt(isId ? x.idSubmitted : x.submitted) }),
        el('div', { class: 'row' }, [el('button', { type: 'button', class: 'btn', disabled: S.busy || null, text: 'Approve', onclick: function () { decide(x, true, '', it.kind); } }), sel,
          el('button', { type: 'button', class: 'ghost', disabled: S.busy || null, text: 'Send back', onclick: function () { decide(x, false, sel.value, it.kind); } })])])])));
    });
    if (S.msg && !document.getElementById('cvv-h')) c.appendChild(el('p', { class: 'okmsg', role: 'status', text: S.msg }));
    return c;
  }
  function mount(id, build) {
    var root = document.getElementById(id);
    if (!root) return;
    var show = root.getAttribute('data-show') === '1' || id === 'caravan-photo-review-root';
    var node = show ? build() : null;
    var host = root.firstElementChild;
    if (!node) { if (host) root.textContent = ''; return; }
    css(); var a = document.activeElement, keep = a && root.contains(a) ? a.textContent : null;
    root.textContent = ''; root.appendChild(node);
    if (keep != null) { var b = [].slice.call(root.querySelectorAll('button,label.btn')).filter(function (x) { return x.textContent === keep; })[0]; if (b) (b.querySelector('input') || b).focus(); }
  }
  function render() {
    mount('caravan-verify-root', function () { return S.ctx.current ? card() : null; });
    mount('caravan-photo-review-root', function () { return S.canEdit && (S.mode === 'db' || S.mode === 'sb') ? queueCard() : null; });
    mount('caravan-verify-banner', function () {
      if (!S.ctx.current || verified()) return null;
      var p = photoStatus();
      var t = !S.ctx.emailOk && !photoOk() ? 'Confirm your school email and add a face photo and your student ID to verify you’re a current student.'
        : !S.ctx.emailOk ? 'Confirm your school email to finish verifying you’re a current student.'
        : p === 'pending' ? 'Your photos are in review. You’ll be fully verified once the Caravan team approves them.'
        : p === 'rejected' ? (faceStatus() === 'rejected' ? 'Your face photo wasn’t approved. ' : 'Your student ID wasn’t approved. ') + 'Upload a new one to finish verifying.'
        : faceStatus() === 'none' && idStatus() === 'none' ? 'Add a face photo and your student ID to finish verifying you’re a current student.'
        : faceStatus() === 'none' ? 'Add a clear photo of your face to finish verifying you’re a current student.'
        : 'Add a photo of your student ID to finish verifying you’re a current student.';
      if (inGrace()) t += ' Full access until ' + fmt(graceUntil()) + '.';
      return el('div', { class: 'cvxb', role: 'status' }, [el('span', { text: t }), p === 'pending' && S.ctx.emailOk ? null :
        el('button', { type: 'button', text: 'Finish verifying', onclick: function () { window.dispatchEvent(new CustomEvent('caravan-go', { detail: 'profile' })); } })]);
    });
  }
  var pend = false;
  function soon() { if (!pend) { pend = true; requestAnimationFrame(function () { pend = false; render(); }); } }

  window.CaravanVerify = {
    ctx: function (c) {
      var n = { current: !!c.current, emailOk: !!c.emailOk, name: c.name || '', school: c.school || '', photo: c.photo || '' };
      var ch = JSON.stringify(n) !== JSON.stringify(S.ctx); S.ctx = n; if (S.ctx.current) graceUntil(); if (ch) soon();
    },
    status: photoStatus, faceStatus: faceStatus, idStatus: idStatus, photoOk: photoOk, verified: verified, blocked: blocked, reason: reason, inGrace: inGrace, setPhoto: setPhoto
  };
  function boot() {
    connect();
    new MutationObserver(function (ms) {
      if (ms.some(function (m) { return [].some.call(m.addedNodes, function (n) { return n.nodeType === 1 && (n.id === 'caravan-verify-root' || n.id === 'caravan-verify-banner' || n.id === 'caravan-photo-review-root' || (n.querySelector && n.querySelector('#caravan-verify-root,#caravan-verify-banner,#caravan-photo-review-root'))); }) || (m.type === 'attributes' && /^caravan-(verify|photo)/.test(m.target.id || '')); })) soon();
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-show'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
