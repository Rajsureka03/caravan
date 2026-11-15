/* Caravan direct messages (prototype).
   window.CaravanDM.open({id, name, school}) opens a message panel for that student.
   Conversations are saved privately for the signed-in viewer at data/users/<id>/dms
   (only that viewer can read them). The students in this preview are sample profiles,
   so nobody replies; the panel says so. All text is rendered with textContent. */
(function () {
  function thaw(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); } // database snapshots are frozen; work on copies
  'use strict';
  var S = { db: null, uid: null, threads: {}, active: null, open: false, root: null, unsub: null, saving: false, ready: false };

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'style') e.style.cssText = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] != null && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function local(v) { try { if (v === undefined) return JSON.parse(localStorage.getItem('caravan.dms') || '{}'); localStorage.setItem('caravan.dms', JSON.stringify(v)); } catch (e) { return {}; } }

  var CSS = '' +
    '.cv-dm-back{position:fixed;inset:0;background:rgba(120,72,28,.35);z-index:1000;display:flex;justify-content:flex-end}' +
    '.cv-dm{width:min(440px,100%);height:100%;background:#FDFBF7;display:flex;flex-direction:column;font-family:Figtree,system-ui,sans-serif;color:#1E293B;box-shadow:-8px 0 24px rgba(0,0,0,.12)}' +
    '.cv-dm header{display:flex;align-items:center;gap:12px;padding:16px 18px;background:#1E293B;color:#F8F5EF}' +
    '.cv-dm header b{font-family:Newsreader,Georgia,serif;font-size:18px}' +
    '.cv-dm header .sub{font-size:13px;color:#CBD5E1}' +
    '.cv-dm .x{margin-left:auto;min-width:44px;min-height:44px;border:0;border-radius:10px;background:transparent;color:#F8F5EF;font-size:22px}' +
    '.cv-dm .tabs{display:flex;gap:6px;overflow-x:auto;padding:10px 14px;border-bottom:1px solid #EDE4D6;background:#fff}' +
    '.cv-dm .tabs button{flex:0 0 auto;min-height:34px;padding:0 12px;border-radius:999px;border:1px solid #D6CCBD;background:#fff;font-size:13px;font-weight:600;color:#1E293B}' +
    '.cv-dm .tabs button[aria-pressed=true]{background:#1E293B;border-color:#1E293B;color:#fff}' +
    '.cv-dm .note{margin:12px 14px 0;padding:10px 12px;border-radius:10px;background:#FBF1DE;color:#5C3F0B;font-size:13px;line-height:1.45}' +
    '.cv-dm .msgs{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:8px}' +
    '.cv-dm .m{align-self:flex-end;max-width:80%;padding:10px 12px;border-radius:14px 14px 4px 14px;background:#C2410C;color:#fff;font-size:14px;line-height:1.45;white-space:pre-wrap;word-wrap:break-word}' +
    '.cv-dm .t{align-self:flex-end;font-size:11px;color:#57534E;margin-top:-4px}' +
    '.cv-dm .empty{margin:auto;text-align:center;color:#57534E;font-size:14px;line-height:1.5;max-width:300px}' +
    '.cv-dm form{display:flex;gap:8px;padding:12px 14px;border-top:1px solid #EDE4D6;background:#fff}' +
    '.cv-dm textarea{flex:1;min-height:44px;max-height:120px;padding:10px 12px;border:1px solid #D6CCBD;border-radius:10px;font:inherit;font-size:15px;resize:vertical;color:#1E293B}' +
    '.cv-dm .send{min-width:72px;min-height:44px;border:0;border-radius:10px;background:#C2410C;color:#fff;font-weight:600;font-size:14px}' +
    '.cv-dm .err{padding:0 14px 8px;color:#B91C1C;font-size:13px}';

  function threadList() { return Object.keys(S.threads).sort(function (a, b) { return (S.threads[b].updated || '').localeCompare(S.threads[a].updated || ''); }); }

  function render() {
    if (!S.open) { if (S.root) { S.root.remove(); S.root = null; } return; }
    if (!S.root) {
      S.root = el('div', { class: 'cv-dm-back', onclick: function (e) { if (e.target === S.root) close(); } });
      document.body.appendChild(S.root);
      document.addEventListener('keydown', onKey);
    }
    var t = S.threads[S.active] || { name: '', msgs: [] };
    var r = S.root; r.textContent = '';
    r.appendChild(el('style', { text: CSS }));
    var panel = el('section', { class: 'cv-dm', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Messages with ' + (t.name || 'student') });
    r.appendChild(panel);
    panel.appendChild(el('header', null, [
      el('div', null, [el('b', { text: t.name || 'Messages' }), el('div', { class: 'sub', text: t.school || '' })]),
      el('button', { type: 'button', class: 'x', 'aria-label': 'Close messages', text: '×', onclick: close })
    ]));
    var ids = threadList();
    if (ids.length > 1) {
      panel.appendChild(el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Conversations' }, ids.map(function (id) {
        return el('button', { type: 'button', 'aria-pressed': String(id === S.active), text: S.threads[id].name || 'Student', onclick: function () { S.active = id; render(); } });
      })));
    }
    panel.appendChild(el('div', { class: 'note', text: 'This is a sample student in the Caravan preview, so they won’t reply. Your messages are saved privately to your account.' }));
    var box = el('div', { class: 'msgs', 'aria-live': 'polite' });
    if (!t.msgs || !t.msgs.length) box.appendChild(el('p', { class: 'empty', text: 'Say hello to ' + (t.name || 'this student').split(' ')[0] + '. Introduce yourself and what you’d like to talk about.' }));
    (t.msgs || []).forEach(function (m) {
      box.appendChild(el('div', { class: 'm', text: m.text }));
      box.appendChild(el('div', { class: 't', text: new Date(m.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) }));
    });
    panel.appendChild(box);
    var err = el('div', { class: 'err', role: 'alert' });
    var ta = el('textarea', { 'aria-label': 'Message', maxlength: '1000', placeholder: 'Write a message…' });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(ta, err); } });
    panel.appendChild(err);
    panel.appendChild(el('form', { onsubmit: function (e) { e.preventDefault(); send(ta, err); } }, [ta, el('button', { type: 'submit', class: 'send', text: 'Send' })]));
    box.scrollTop = box.scrollHeight;
    setTimeout(function () { ta.focus(); }, 0);
  }

  function onKey(e) { if (e.key === 'Escape' && S.open) close(); }
  function close() { S.open = false; document.removeEventListener('keydown', onKey); render(); }

  function persist() {
    if (S.db && S.uid) return S.db.doc('data/users/' + S.uid + '/dms').set({ threads: S.threads, updated: new Date().toISOString() });
    local(S.threads); return Promise.resolve();
  }

  function send(ta, err) {
    var text = (ta.value || '').trim();
    if (!text || !S.active) return;
    if (window.CaravanVerify && window.CaravanVerify.blocked()) { err.textContent = window.CaravanVerify.reason(); return; }   // current students must finish verifying (caravan-verify.js)
    var t = S.threads[S.active];
    t.msgs = (t.msgs || []).concat([{ text: text.slice(0, 1000), at: new Date().toISOString() }]).slice(-200);
    t.updated = new Date().toISOString();
    ta.value = '';
    render();
    persist().catch(function () { err.textContent = 'Couldn’t save this message. It will disappear if you reload.'; });
  }

  function open(st) {
    if (!st || !st.id) return;
    var id = String(st.id);
    if (!S.threads[id]) S.threads[id] = { name: st.name || 'Student', school: st.school || '', msgs: [], updated: new Date().toISOString() };
    else { S.threads[id].name = st.name || S.threads[id].name; S.threads[id].school = st.school || S.threads[id].school; }
    S.active = id; S.open = true; render();
  }

  function connect() {
    S.threads = local() || {};
    if (!window.claude || !window.claude.use) return;
    Promise.all([window.claude.use('db'), window.claude.use('user')]).then(function (r) {
      var db = r[0], user = r[1];
      if (!db || !user) return;
      return Promise.resolve(user.id()).then(function (uid) {
        if (!uid) return;
        S.db = db; S.uid = uid;
        S.unsub = db.doc('data/users/' + uid + '/dms').onSnapshot(function (snap) {
          var d = snap.exists ? thaw(snap.data()) : null;
          if (d && d.threads && typeof d.threads === 'object') {
            var merged = d.threads;
            if (S.open && S.active && !merged[S.active]) merged[S.active] = S.threads[S.active];
            S.threads = merged; if (S.open) render();
          }
        }, function () {});
      });
    }).catch(function () {});
  }

  // Post a message into a thread (e.g. "Share my college list" to a counselor) and open it.
  function post(st, text) {
    if (!st || !st.id || !text) return;
    open(st);
    var t = S.threads[S.active];
    t.msgs = (t.msgs || []).concat([{ text: String(text).slice(0, 1000), at: new Date().toISOString() }]).slice(-200);
    t.updated = new Date().toISOString(); render(); persist().catch(function () {});
  }
  window.CaravanDM = { open: open, post: post, threads: function () { return S.threads; } };   // threads: read by the My Messages panel (caravan-messages.js)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', connect); else connect();
})();
