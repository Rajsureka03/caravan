/* Caravan age check (face): 18+ check at signup. In the main build since Nov 24, 2026 (was an experiment Nov 23).
 *
 * v2 (Nov 24): the camera check now ESTIMATES AGE to confirm a new member is 18+. Face scans only estimate,
 * so it uses a "challenge age" buffer (CHALLENGE = 25): anyone who looks 25+ passes; anyone else is sent to a
 * photo-ID check instead (mocked here; a real build would hand off to Stripe Identity / Persona / Yoti).
 * The estimated age is never shown or saved; only { at, method, over18 } is kept in this browser.
 * Age model: @vladmandic/face-api (tiny face detector + age/gender net), run on the device.
 *
 *
 * A liveness check on the signup page: after "Create account", the member does a 10-second camera check
 * (centre your face, then two random prompts: blink / turn left / turn right / smile). It proves a real
 * person is signing up, not a bot or a photo held to the camera. It does NOT identify who the person is.
 *
 * Privacy: face tracking runs on the device with MediaPipe Face Landmarker. No image or face data is
 * saved or sent anywhere. The only thing kept is a line in this browser: { at, method: 'liveness-v1' }.
 *
 * Lives outside the app's main script (an IIFE), so it hooks in from the outside:
 *   - a capture-phase submit listener on the signup form (#acct while "Create account")
 *   - a MutationObserver that adds an "18+ verified" badge (or a "Verify 18+" button) next to the passport's Status
 * Demo mode (no camera needed, simulated prompts) for previews: add ?facedemo to the URL.
 */
(function () {
  'use strict';
  var MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  var MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  var KEY = 'caravan2x.facecheck';
  var FA = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15';
  var CHALLENGE = 25;   // must LOOK this old to pass on the face scan alone (18 + a safety buffer)
  var DEMO = /[?&]facedemo\b/.test(location.search) || !!window.CARAVAN_FC_DEMO, DEMO_YOUNG = /[?&]facedemo=young\b/.test(location.search);   // CARAVAN_FC_DEMO: set on the claude.ai artifact, where the camera and CDNs are blocked
  var passedForSubmit = false;

  function rec() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function keep(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
  function el(h) { var d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstChild; }

  var CH = {
    blink: { t: 'Blink slowly', i: '👁' },
    left: { t: 'Turn your head a little to the left', i: '←' },
    right: { t: 'Turn your head a little to the right', i: '→' },
    smile: { t: 'Give us a smile', i: '☺' }
  };
  function pick() { var k = Object.keys(CH).sort(function () { return Math.random() - 0.5; }); return ['center', k[0], k[1]]; }

  /* ---------- sheet ---------- */
  var ui = null;
  function open(done, later) {
    ui = { later: !!later, done: done, frames: [], tries: 0, steps: pick(), at: 0, stream: null, raf: 0, lm: null, timer: 0, state: {} };
    var s = el(
      '<div class="fc" role="dialog" aria-modal="true" aria-labelledby="fc-h">' +
        '<div class="fc-card">' +
          '<p class="fc-kick">' + (later ? 'Your passport' : 'Sign up · last step') + '</p>' +
          '<h2 id="fc-h">Confirm you’re 18+</h2>' +
          '<div class="fc-body"></div>' +
        '</div>' +
      '</div>');
    document.body.appendChild(s); ui.el = s; document.documentElement.classList.add('fc-lock');
    intro();
  }
  function body(h) { var b = ui.el.querySelector('.fc-body'); b.innerHTML = h; return b; }
  function close() {
    if (!ui) return; cancelAnimationFrame(ui.raf); (ui.seq || []).forEach(clearTimeout);
    if (ui.stream) ui.stream.getTracks().forEach(function (t) { t.stop(); });
    ui.el.remove(); document.documentElement.classList.remove('fc-lock'); ui = null;
  }
  function finish(ok) { var d = ui.done; close(); d(ok); }

  function intro() {
    var b = body(
      '<p class="fc-lead">Caravan members are 18 and over. A 10-second camera check estimates your age and makes sure you’re a real person.</p>' +
      '<ul class="fc-list">' +
        '<li><b>Stays on your phone.</b> Your face is checked on this device. No photo, face data or age is saved or sent.</li>' +
        '<li><b>Three quick prompts.</b> Look at the camera, then follow two simple moves.</li>' +
        '<li><b>Rather not?</b> Use a photo ID instead. We only learn “18+: yes”, never your birthday.</li>' +
      '</ul>' +
      (DEMO ? '<p class="fc-demo">Demo mode: the camera is simulated for this preview.</p>' : '') +
      '<div class="fc-acts"><button type="button" class="btn" data-fc-go>Start camera check</button>' +
      '<button type="button" class="rd-link" data-fc-id>Use a photo ID instead</button>' +
      '<button type="button" class="rd-link fc-quiet" data-fc-skip>' + (ui.later ? 'Not now' : 'Cancel sign-up') + '</button></div>');
    b.querySelector('[data-fc-go]').onclick = start;
    b.querySelector('[data-fc-id]').onclick = idCheck;
    b.querySelector('[data-fc-skip]').onclick = function () { finish(false); };
    b.querySelector('[data-fc-go]').focus();
  }

  function camHTML() {
    return '<div class="fc-cam"><video playsinline muted autoplay></video><div class="fc-sim" hidden><span></span></div>' +
      '<svg class="fc-ring" viewBox="0 0 100 125" aria-hidden="true"><ellipse cx="50" cy="60" rx="36" ry="47"/></svg></div>' +
      '<ol class="fc-steps" aria-hidden="true">' + ui.steps.map(function () { return '<li></li>'; }).join('') + '</ol>' +
      '<p class="fc-say" role="status" aria-live="polite">Starting camera…</p><p class="fc-hint"></p>' +
      '<div class="fc-acts"><button type="button" class="rd-link" data-fc-cancel>Cancel</button></div>';
  }
  function say(t, hint) { if (!ui) return; ui.el.querySelector('.fc-say').textContent = t; ui.el.querySelector('.fc-hint').textContent = hint || ''; }
  function mark() {
    if (!ui) return;
    [].forEach.call(ui.el.querySelectorAll('.fc-steps li'), function (li, i) { li.className = i < ui.at ? 'ok' : i === ui.at ? 'on' : ''; });
    var k = ui.steps[ui.at];
    if (k) say(k === 'center' ? 'Fit your face inside the oval' : CH[k].t, k === 'center' ? (matchMedia('(pointer: fine)').matches ? 'Good light helps. Sit about an arm’s length from your screen.' : 'Good light helps. Hold your phone at eye level.') : 'Step ' + (ui.at + 1) + ' of ' + ui.steps.length);
  }

  function start() {
    var b = body(camHTML());
    b.querySelector('[data-fc-cancel]').onclick = function () { finish(false); };
    if (DEMO) return demo();
    loadAge().catch(function () {});
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return fail('This browser can’t open the camera.', 'Try Safari or Chrome on your phone.');
    var v = ui.el.querySelector('video');
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false })
      .then(function (st) { if (!ui) { st.getTracks().forEach(function (t) { t.stop(); }); return; } ui.stream = st; v.srcObject = st; return v.play(); })
      .then(function () { if (!ui) return; say('Loading face tracking…'); return load(); })
      .then(function (lm) { if (!ui || !lm) return; ui.lm = lm; ui.at = 0; mark(); ui.t0 = performance.now(); loop(); })
      .catch(function (e) {
        if (!ui) return;
        if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) fail('Camera access is off.', 'Allow the camera for Caravan in your browser settings, then try again.');
        else if (e && e.name === 'NotFoundError') fail('No camera found on this device.', 'You can skip and do the check later on your phone.');
        else fail('Face tracking didn’t load.', 'Check your connection and try again.');
      });
  }

  var lmPromise = null;
  function load() {
    if (!lmPromise) lmPromise = import(MP + '/vision_bundle.mjs').then(function (V) {
      return V.FilesetResolver.forVisionTasks(MP + '/wasm').then(function (fs) {
        return V.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' }, runningMode: 'VIDEO', numFaces: 2, outputFaceBlendshapes: true })
          .catch(function () { return V.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' }, runningMode: 'VIDEO', numFaces: 2, outputFaceBlendshapes: true }); });
      });
    });
    lmPromise.catch(function () { lmPromise = null; });
    return lmPromise;
  }

  /* ---------- liveness logic ---------- */
  function bs(r, name) { var c = r.faceBlendshapes && r.faceBlendshapes[0]; if (!c) return 0; for (var i = 0; i < c.categories.length; i++) if (c.categories[i].categoryName === name) return c.categories[i].score; return 0; }
  function loop() {
    if (!ui || !ui.lm) return;
    var v = ui.el.querySelector('video');
    if (v.readyState >= 2) {
      var r = ui.lm.detectForVideo(v, performance.now());
      step(r);
    }
    if (ui && performance.now() - ui.t0 > 45000) return fail('That took too long.', 'Make sure your whole face is in the oval with good light, then try again.', true);
    if (ui) ui.raf = requestAnimationFrame(loop);
  }
  function step(r) {
    var f = r.faceLandmarks || [], k = ui.steps[ui.at], st = ui.state, ring = ui.el.querySelector('.fc-cam');
    if (f.length === 0) { ring.className = 'fc-cam'; st.hold = 0; if (k === 'center') say('Fit your face inside the oval', 'We can’t see a face yet.'); return; }
    var wid = function (F) { var x = F.map(function (p) { return p.x; }); return Math.max.apply(null, x) - Math.min.apply(null, x); };
    if (f.length > 1) {   // a small face in the background (a poster, someone walking past) is ignored; two similar-sized faces are not
      f = f.slice().sort(function (a, b) { return wid(b) - wid(a); });
      if (wid(f[1]) > wid(f[0]) * 0.6) { ring.className = 'fc-cam bad'; st.hold = 0; say('Only one person, please', 'Make sure you’re the only face in view.'); return; }
    }
    var L = f[0], xs = L.map(function (p) { return p.x; }), ys = L.map(function (p) { return p.y; });
    var w = Math.max.apply(null, xs) - Math.min.apply(null, xs), cx = (Math.max.apply(null, xs) + Math.min.apply(null, xs)) / 2, cy = (Math.max.apply(null, ys) + Math.min.apply(null, ys)) / 2;
    var yaw = (L[1].x - L[234].x) / ((L[454].x - L[234].x) || 1);   // 0.5 looking straight; raw (unmirrored) camera frame
    // Forgiving on purpose (Nov 24): works with phones held low, laptop webcams further away, and faces a bit off-centre.
    st.seen = (st.seen || 0) + 1;
    var inOval = (w > 0.13 && w < 0.92 && Math.abs(cx - 0.5) < 0.3 && Math.abs(cy - 0.5) < 0.32) || (k === 'center' && st.seen > 75 && w > 0.08);   // a clearly visible face for ~2.5 s counts even if framing isn't perfect
    ring.className = 'fc-cam' + (inOval ? ' good' : '');
    var box = [Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys)];
    if (Math.abs(yaw - 0.5) < 0.2 && ui.frames.length < 10 && st.seen % 4 === 0 && ui.at > 0) grab(box);   // more frames for the age estimate while the face is roughly frontal
    if (k === 'center') {
      if (!inOval) { st.hold = 0; say('Fit your face inside the oval', w <= 0.13 ? 'Move a little closer.' : w >= 0.92 ? 'Move back a little.' : 'Move your face toward the middle.'); return; }
      if (Math.abs(yaw - 0.5) > 0.24) { st.hold = Math.max(0, (st.hold || 0) - 1); say('Look toward the camera'); return; }
      st.hold = (st.hold || 0) + 1;
      if (st.hold % 2 === 0 && ui.frames.length < 6) grab(box);
      if (st.hold > 8) next(); else say('Hold still…');
      return;
    }
    if (k !== 'blink' && !st.swapped && performance.now() - ui.t0 > 12000) { ui.steps[ui.at] = ui.steps.indexOf('blink') < 0 ? 'blink' : (k === 'smile' ? 'left' : 'smile'); ui.state = { swapped: true, seen: st.seen }; ui.t0 = performance.now(); mark(); return; }   // a move that isn't registering after 12 s is swapped for an easier one, once
    if (w < 0.08) { say('Keep your face in view'); return; }
    if (k === 'blink') { var e = Math.max(bs(r, 'eyeBlinkLeft'), bs(r, 'eyeBlinkRight')); if (e < 0.35) st.open = true; if (st.open && e > 0.45) st.shut = true; if (st.shut && e < 0.32) next(); }   // glasses and low light lower blink scores
    if (k === 'left' && yaw > 0.6) next();    // the member's left is the camera image's right
    if (k === 'right' && yaw < 0.4) next();
    if (k === 'smile') { var s = (bs(r, 'mouthSmileLeft') + bs(r, 'mouthSmileRight')) / 2; if (s > 0.4) { st.sm = (st.sm || 0) + 1; if (st.sm > 2) next(); } else st.sm = Math.max(0, (st.sm || 0) - 1); }
  }
  function next() {
    ui.at++; ui.state = {};
    if (ui.at >= ui.steps.length) return DEMO ? null : pass();
    mark(); ui.t0 = performance.now();
    var c = ui.el.querySelector('.fc-cam'); c.classList.add('tick'); setTimeout(function () { c && c.classList.remove('tick'); }, 450);
  }
  function grab(b) {   // crop around the face (with a wide margin) so a small face on a laptop webcam still gets a good age estimate
    var v = ui.el.querySelector('video'), W = v.videoWidth, H = v.videoHeight; if (!W) return;
    var x0 = 0, y0 = 0, cw = W, ch = H;
    if (b) { var fw = (b[2] - b[0]) * W, fh = (b[3] - b[1]) * H, m = Math.max(fw, fh) * 0.8, cxp = (b[0] + b[2]) / 2 * W, cyp = (b[1] + b[3]) / 2 * H, side = Math.min(Math.max(fw, fh) + 2 * m, W, H);
      x0 = Math.max(0, Math.min(W - side, cxp - side / 2)); y0 = Math.max(0, Math.min(H - side, cyp - side / 2)); cw = ch = side; }
    var c = document.createElement('canvas'), sc = Math.max(1, 320 / cw); c.width = Math.round(cw * sc); c.height = Math.round(ch * sc);
    c.getContext('2d').drawImage(v, x0, y0, cw, ch, 0, 0, c.width, c.height); ui.frames.push(c);
  }
  var faPromise = null;
  function loadAge() {
    if (!faPromise) faPromise = import(FA + '/dist/face-api.esm.js').then(function (F) {
      return Promise.all([F.nets.tinyFaceDetector.loadFromUri(FA + '/model'), F.nets.ageGenderNet.loadFromUri(FA + '/model')]).then(function () { return F; });
    });
    faPromise.catch(function () { faPromise = null; });
    return faPromise;
  }
  function median(a) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? a[Math.floor(a.length / 2)] : NaN; }
  function pass() {
    cancelAnimationFrame(ui.raf);
    if (ui.stream) ui.stream.getTracks().forEach(function (t) { t.stop(); }); ui.stream = null;
    thinking();
    loadAge().then(function (F) {
      var opt = new F.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.25 });
      return ui.frames.reduce(function (p, c) {
        return p.then(function (ages) { return F.detectSingleFace(c, opt).withAgeAndGender().then(function (r) { if (r) ages.push(r.age); return ages; }); });
      }, Promise.resolve([]));
    }).then(function (ages) {
      if (!ui) return; ui.frames = [];                       // drop the frames: nothing from the camera is kept
      if (ages.length < 1) return young(true);
      var a = median(ages); ages.length = 0;
      if (a >= CHALLENGE) ok('camera'); else young(false);
    }).catch(function () { if (ui) { ui.frames = []; fail('The age check didn’t load.', 'Check your connection and try again, or use a photo ID.', true); } });
  }
  function thinking() {
    body('<div class="fc-done"><span class="fc-big fc-spin" aria-hidden="true"></span><h3 role="status">Checking your age…</h3><p>This happens on your phone. The camera is already off.</p></div>');
  }
  function young(unclear) {
    ui.tries++;
    var b = body(
      '<div class="fc-done warn"><span class="fc-big" aria-hidden="true">ID</span>' +
      '<h3>' + (unclear ? 'We couldn’t get a clear look' : 'We need one more step') + '</h3>' +
      '<p>' + (unclear ? 'The camera couldn’t see your face clearly enough to estimate your age.'
        : 'Face scans are only an estimate, so we play it safe: if the camera can’t be sure you’re over 18, we ask for a photo ID instead. Many people in their late teens and early 20s get this step.') + '</p>' +
      '<p class="fc-fine">Your estimated age isn’t shown, saved or sent.</p></div>' +
      '<div class="fc-acts"><button type="button" class="btn" data-fc-id>Verify with a photo ID</button>' +
      (ui.tries < 2 ? '<button type="button" class="rd-link" data-fc-again>Try the camera again</button>' : '') +
      '<button type="button" class="rd-link fc-quiet" data-fc-skip>' + (ui.later ? 'Not now' : 'Cancel sign-up') + '</button></div>');
    b.querySelector('[data-fc-id]').onclick = idCheck;
    var ag = b.querySelector('[data-fc-again]'); if (ag) ag.onclick = again;
    b.querySelector('[data-fc-skip]').onclick = function () { finish(false); };
  }
  function idCheck() {
    if (ui.stream) { ui.stream.getTracks().forEach(function (t) { t.stop(); }); ui.stream = null; } cancelAnimationFrame(ui.raf);
    var b = body(
      '<div class="fc-idcard" aria-hidden="true"><i></i><b></b><b></b><b></b></div>' +
      '<h3 class="fc-h3">Verify with a photo ID</h3>' +
      '<p class="fc-lead">Scan your passport, national ID or driver’s licence. A verification partner checks it and tells Caravan only one thing: <b>18+: yes or no</b>. We never see or keep your ID.</p>' +
      '<p class="fc-demo">Prototype: the ID scan isn’t built. A real version would open a partner such as Stripe Identity, Persona or Yoti here.</p>' +
      '<div class="fc-acts"><button type="button" class="btn" data-fc-sim>Simulate: ID approved (18+)</button>' +
      '<button type="button" class="rd-link fc-quiet" data-fc-back>Back</button></div>');
    b.querySelector('[data-fc-sim]').onclick = function () { ok('id'); };
    b.querySelector('[data-fc-back]').onclick = intro;
  }
  function again() { ui.steps = pick(); ui.at = 0; ui.state = {}; ui.frames = []; start(); }
  function ok(method) {
    keep({ at: new Date().toISOString(), method: method === 'id' ? 'photo-id' : 'face-age-liveness-v2', over18: true });
    var b = body(
      '<div class="fc-done"><span class="fc-big" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg></span>' +
      '<h3>You’re all set: 18+ confirmed</h3>' +
      '<p>' + (method === 'id' ? 'Your ID checked out. Caravan only kept “18+: yes”.' : 'You’re a real person and 18 or over. The camera is off, and nothing from it was saved.') + ' “18+ verified” is now on your passport.</p></div>' +
      '<div class="fc-acts"><button type="button" class="btn" data-fc-next>' + (ui.later ? 'Done' : 'Finish creating my account') + '</button></div>');
    b.querySelector('[data-fc-next]').onclick = function () { finish(true); };
    b.querySelector('[data-fc-next]').focus();
  }
  function fail(t, hint, retry) {
    if (!ui) return; cancelAnimationFrame(ui.raf);
    if (ui.stream) ui.stream.getTracks().forEach(function (x) { x.stop(); }); ui.stream = null;
    var b = body(
      '<div class="fc-done bad"><span class="fc-big" aria-hidden="true">!</span><h3>' + t + '</h3><p>' + (hint || '') + '</p></div>' +
      '<div class="fc-acts"><button type="button" class="btn" data-fc-again>Try again</button>' +
      '<button type="button" class="rd-link" data-fc-id>Use a photo ID instead</button>' +
      '<button type="button" class="rd-link fc-quiet" data-fc-skip>' + (ui.later ? 'Not now' : 'Cancel sign-up') + '</button></div>');
    b.querySelector('[data-fc-id]').onclick = idCheck;
    b.querySelector('[data-fc-again]').onclick = again;
    b.querySelector('[data-fc-skip]').onclick = function () { finish(false); };
  }

  /* demo: a simulated camera so the flow can be previewed without a face in front of a webcam */
  function demo() {
    var sim = ui.el.querySelector('.fc-sim'); sim.hidden = false; ui.el.querySelector('video').hidden = true;
    var seq = [], d = 0;
    function at(ms, f) { d += ms; seq.push(setTimeout(function () { if (ui) f(); }, d)); }
    at(700, function () { ui.at = 0; mark(); });
    at(1300, function () { ui.el.querySelector('.fc-cam').className = 'fc-cam good'; sim.className = 'fc-sim'; say('Hold still…'); });
    ui.steps.slice(1).forEach(function (k) {
      at(1100, function () { next(); sim.className = 'fc-sim'; });
      at(1300, function () { sim.className = 'fc-sim do-' + k; });
    });
    at(1100, function () { cancelAnimationFrame(ui.raf); thinking(); });
    at(1800, function () { if (DEMO_YOUNG) young(false); else ok('camera'); });
    ui.seq = seq;
  }

  /* ---------- hook: signup form ---------- */
  var EM = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  document.addEventListener('submit', function (ev) {
    var f = ev.target;
    if (!f || f.id !== 'acct') return;
    var go = f.querySelector('#ac-go'); if (!go || !/create account/i.test(go.textContent)) return;
    if (passedForSubmit) { passedForSubmit = false; return; }
    var em = (f.querySelector('#ac-email') || {}).value || '', pw = (f.querySelector('#ac-pw') || {}).value || '';
    if (!EM.test(em.trim()) || pw.length < 8 || !/[a-z]/i.test(pw) || !/\d/.test(pw)) return;   // let the app show its own errors
    ev.preventDefault(); ev.stopImmediatePropagation();
    open(function (ok) { if (!ok) return; passedForSubmit = true; f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); });
  }, true);

  /* note under the Create account button, and the passport badge */
  function decorate() {
    var go = document.getElementById('ac-go');
    if (go && /create account/i.test(go.textContent) && !document.querySelector('.fc-note')) {
      go.insertAdjacentHTML('afterend', '<p class="fc-note"><span aria-hidden="true">◉</span> Next: a quick camera check that you’re 18+. No photo is saved.</p>');
    }
    var r = rec();
    [].forEach.call(document.querySelectorAll('dt'), function (dt) {
      if (dt.textContent.trim() !== 'Status') return;
      var dd = dt.nextElementSibling; if (!dd || dd.querySelector('.fc-badge')) return;
      dd.insertAdjacentHTML('beforeend', r
        ? ' <span class="pp-badge ok fc-badge" title="' + (r.method === 'photo-id' ? 'Photo ID' : 'Camera age check') + ', ' + new Date(r.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + '">18+ verified ✓</span>'
        : ' <button type="button" class="pp-badge fc-badge fc-go" data-fc-open>Verify 18+</button>');
    });
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-fc-open]'); if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    open(function (ok) { if (ok) [].forEach.call(document.querySelectorAll('.fc-badge'), function (x) { x.remove(); }); decorate(); }, true);
  }, true);
  var q = 0; new MutationObserver(function () { if (!q) q = requestAnimationFrame(function () { q = 0; decorate(); }); }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', decorate);
})();
