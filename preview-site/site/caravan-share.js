/* Caravan: Share a Feed post (Nov 8, 2026).
   window.CaravanShare.open(item, opener) opens a dialog with:
   1. Send to a Caravan friend: on the website, your Supabase connections (my_friends) get the post as a card in My Messages
      (send_message with CaravanMessages.postBody). In the claude.ai preview, the sample students you've connected with
      get it in their preview chat (CaravanDM.post); nobody real receives it.
   2. Share to other apps: WhatsApp, LinkedIn, X and Telegram share links (each opens in a new tab), plus the link as text to copy.
   item: { url, title, source, kind }. All text is set with textContent. */
(function () {
  'use strict';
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
  function sb() { return window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); }
  function signedIn() {
    var c = sb(); if (!c || !c.auth) return Promise.resolve(false);
    return c.auth.getSession().then(function (r) { return !!(r && r.data && r.data.session); }).catch(function () { return false; });
  }
  var CSS = '' +
    '.cvsh-ov{position:fixed;inset:0;z-index:2147481000;background:rgba(10,10,10,.5);display:flex;align-items:flex-end;justify-content:center;padding:max(16px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom))}' +
    '@media (min-width:640px){.cvsh-ov{align-items:center}}' +
    '.cvsh{width:min(460px,100%);max-height:min(640px,100%);overflow:auto;display:flex;flex-direction:column;gap:16px;padding:20px;border-radius:16px;background:var(--fx-card,#fff);color:var(--n-800,#1E293B);border:1px solid var(--n-200,#EDE4D6);box-shadow:0 24px 60px rgba(0,0,0,.35);font-family:var(--fx-body,Figtree,system-ui,sans-serif)}' +
    '.cvsh h2{margin:0;font:600 19px/1.25 var(--fx-display,"Bricolage Grotesque",sans-serif);color:var(--n-900,#0F2E23)}' +
    '.cvsh .it{display:flex;flex-direction:column;gap:2px;padding:10px 12px;border-radius:10px;background:var(--n-100,#F4EFE6)}' +
    '.cvsh .it b{font-size:14px;line-height:1.35}.cvsh .it span,.cvsh .note{font-size:13px;line-height:1.45;color:var(--n-600,#57534E)}' +
    '.cvsh h3{margin:0;font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--n-600,#57534E)}' +
    '.cvsh .sec{display:flex;flex-direction:column;gap:10px}' +
    '.cvsh .list{display:flex;flex-direction:column;gap:2px;max-height:200px;overflow:auto}' +
    '.cvsh label.f{display:flex;align-items:center;gap:10px;padding:8px;border-radius:8px;cursor:pointer;font-size:14px}.cvsh label.f:hover{background:var(--n-100,#F4EFE6)}' +
    '.cvsh label.f input{width:18px;height:18px;accent-color:var(--accent,#C2410C)}' +
    '.cvsh textarea{min-height:56px;padding:10px 12px;border-radius:10px;border:1px solid var(--n-300,#D6CCBD);background:transparent;color:inherit;font:inherit;font-size:14px;resize:vertical}' +
    '.cvsh .apps{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}' +
    '.cvsh .apps a,.cvsh .btn,.cvsh .ghost{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 14px;border-radius:10px;font:600 14px/1 inherit;text-decoration:none;cursor:pointer}' +
    '.cvsh .apps a,.cvsh .ghost{border:1px solid var(--n-300,#D6CCBD);background:transparent;color:inherit}.cvsh .apps a:hover,.cvsh .ghost:hover{background:var(--n-100,#F4EFE6)}' +
    '.cvsh .btn{border:0;background:#C2410C;color:#fff}' +
    'html[data-theme=forest] .cvsh .btn{background:var(--n-900);color:var(--n-50)}html[data-tone=dusk] .cvsh .btn{background:var(--hc-coral);color:var(--hc-on-coral,#07090E)}' +
    '.cvsh .row{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}' +
    '.cvsh .lnk{display:flex;gap:8px;align-items:center}.cvsh .lnk input{flex:1;min-width:0;min-height:40px;padding:0 10px;border-radius:10px;border:1px solid var(--n-300,#D6CCBD);background:transparent;color:inherit;font:13px/1 ui-monospace,Menlo,monospace}' +
    '.cvsh .ok{padding:10px 12px;border-radius:10px;background:rgba(52,211,153,.14);color:inherit;font-size:14px}.cvsh .bad{padding:10px 12px;border-radius:10px;background:rgba(248,113,113,.14);color:inherit;font-size:14px}' +
    '.cvsh :focus-visible{outline:2px solid var(--accent,#C2410C);outline-offset:2px}';
  function css() { if (!document.getElementById('cvsh-css')) document.head.appendChild(el('style', { id: 'cvsh-css', text: CSS })); }

  var cur = null;
  function close() {
    if (!cur) return;
    var c = cur; cur = null;
    document.removeEventListener('keydown', c.onKey, true);
    if (c.ov.parentNode) c.ov.parentNode.removeChild(c.ov);
    if (c.back && document.contains(c.back)) { try { c.back.focus({ preventScroll: true }); } catch (e) {} }
  }
  function shareText(it) { return (it.title || 'Worth a look') + ' (shared from Caravan)'; }

  function friendsBlock(it, sec) {
    var body = el('div', { class: 'sec' }, [el('p', { class: 'note', text: 'Loading your connections…' })]);
    sec.appendChild(body);
    var M = window.CaravanMessages;
    var website = window.CARAVAN_WEBSITE === true;
    var ready = website ? signedIn().then(function (yes) {
      if (!yes || !M || !M.postBody) return { off: 'Log in to Caravan to send posts to your connections.' };
      return sb().rpc('my_friends').then(function (r) { if (r.error) throw r.error; return { list: (r.data || []).map(function (f) { return { id: f.id, name: ((f.first_name || '') + ' ' + (f.last_name || '')).trim() || 'A Caravan student', school: f.school || '', real: f }; }) }; });
    }) : Promise.resolve({ list: (window.CaravanSampleFriends && window.CaravanSampleFriends()) || [], preview: true });
    ready.then(function (st) {
      body.textContent = '';
      if (st.off) { body.appendChild(el('p', { class: 'note', text: st.off })); return; }
      if (!st.list.length) { body.appendChild(el('p', { class: 'note', text: 'You aren’t connected with anyone yet. Connect with students on the Community page, then share posts with them here.' })); return; }
      var chosen = {}, note = '';
      body.appendChild(el('div', { class: 'list', role: 'group', 'aria-label': 'Connections' }, st.list.map(function (f) {
        return el('label', { class: 'f' }, [el('input', { type: 'checkbox', onchange: function (e) { chosen[f.id] = e.target.checked; } }),
          el('span', null, [el('b', { text: f.name }), f.school ? el('span', { class: 'note', text: ' · ' + f.school }) : null])]);
      })));
      body.appendChild(el('textarea', { maxlength: '300', 'aria-label': 'Add a message (optional)', placeholder: 'Add a message (optional), e.g. “This answers your OPT question”', oninput: function (e) { note = e.target.value; } }));
      if (st.preview) body.appendChild(el('p', { class: 'note', text: 'Preview: these are sample students, so the post lands in your preview chat with them and nobody real gets it.' }));
      var err = el('div');
      var send = el('button', { type: 'button', class: 'btn', text: 'Send' });
      send.addEventListener('click', function () {
        var picked = st.list.filter(function (f) { return chosen[f.id]; });
        err.textContent = '';
        if (!picked.length) { err.appendChild(el('div', { class: 'bad', role: 'alert', text: 'Pick at least one connection.' })); return; }
        send.disabled = true; send.textContent = 'Sending…';
        var done;
        if (st.preview) {
          picked.forEach(function (f) { if (window.CaravanDM) window.CaravanDM.post(f, 'Shared from the Feed: ' + (it.title || 'a post') + (it.url ? '\n' + it.url : '') + (note.trim() ? '\n' + note.trim() : '')); });
          done = Promise.resolve(picked.map(function () { return ''; }));
        } else {
          var b = M.postBody(it, note);
          done = Promise.all(picked.map(function (f) { return sb().rpc('send_message', { p_to: f.id, p_body: b }).then(function (r) { return r.error ? (r.error.message || 'error') : ''; }, function () { return 'error'; }); }));
        }
        done.then(function (errs) {
          var ok = picked.filter(function (f, i) { return !errs[i]; }), bad = errs.filter(Boolean);
          body.textContent = '';
          if (ok.length) body.appendChild(el('div', { class: 'ok', role: 'status', text: 'Sent to ' + ok.map(function (f) { return f.name; }).join(', ') + '.' }));
          if (bad.length) body.appendChild(el('div', { class: 'bad', role: 'alert', text: /send_message|schema/.test(bad[0]) ? 'Messages aren’t set up yet. Try again later.' : 'Some didn’t go through. Try again.' }));
          if (!st.preview && ok.length && M.show) body.appendChild(el('div', { class: 'row' }, [el('button', { type: 'button', class: 'ghost', text: 'Open My Messages', onclick: function () { close(); M.show(ok.length === 1 ? ok[0].real : null); } })]));
          try { if (M && M.refresh) M.refresh(); } catch (e) {}
        });
      });
      body.appendChild(err);
      body.appendChild(el('div', { class: 'row' }, [send]));
    }, function () { body.textContent = ''; body.appendChild(el('p', { class: 'note', text: 'Couldn’t load your connections. Check your connection and try again.' })); });
  }

  function open(it, opener) {
    if (!it || !it.url) return;
    css(); close();
    var url = it.url, text = shareText(it), enc = encodeURIComponent;
    var hid = 'cvsh-h-' + Date.now();
    var dlg = el('div', { class: 'cvsh', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': hid });
    var ov = el('div', { class: 'cvsh-ov', 'data-nx-skip': '', onclick: function (e) { if (e.target === ov) close(); } }, [dlg]);
    dlg.appendChild(el('h2', { id: hid, text: 'Share' }));
    dlg.appendChild(el('div', { class: 'it' }, [el('b', { text: it.title || 'This post' }), it.source ? el('span', { text: it.source }) : null]));
    var f = el('div', { class: 'sec', role: 'group', 'aria-labelledby': hid + 'f' }, [el('h3', { id: hid + 'f', text: 'Send to a Caravan friend' })]);
    dlg.appendChild(f); friendsBlock(it, f);
    var apps = [
      ['WhatsApp', 'https://wa.me/?text=' + enc(text + ' ' + url)],
      ['LinkedIn', 'https://www.linkedin.com/sharing/share-offsite/?url=' + enc(url)],
      ['X', 'https://twitter.com/intent/tweet?text=' + enc(text) + '&url=' + enc(url)],
      ['Telegram', 'https://t.me/share/url?url=' + enc(url) + '&text=' + enc(text)]
    ];
    var linkBox = el('input', { type: 'text', readonly: true, value: url, 'aria-label': 'Link to this post', onfocus: function (e) { e.target.select(); } });
    linkBox.value = url;
    var copyMsg = el('span', { class: 'note', role: 'status' });
    dlg.appendChild(el('div', { class: 'sec', role: 'group', 'aria-labelledby': hid + 'a' }, [el('h3', { id: hid + 'a', text: 'Share to other apps' }),
      el('div', { class: 'apps' }, apps.map(function (a) { return el('a', { href: a[1], target: '_blank', rel: 'noopener noreferrer', text: a[0] + ' ↗' }); })),
      el('div', { class: 'lnk' }, [linkBox, el('button', { type: 'button', class: 'ghost', text: 'Copy', onclick: function () {
        var ok = function () { copyMsg.textContent = 'Link copied.'; }, fail = function () { linkBox.focus(); linkBox.select(); copyMsg.textContent = 'Press Ctrl+C (⌘C on a Mac) to copy.'; };
        try { var p = navigator.clipboard && navigator.clipboard.writeText(url); if (p && p.then) p.then(ok, fail); else fail(); } catch (e) { fail(); }
      } })]), copyMsg]));
    var x = el('button', { type: 'button', class: 'ghost', text: 'Done', onclick: close });
    dlg.appendChild(el('div', { class: 'row' }, [x]));
    var onKey = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
      if (e.key !== 'Tab') return;
      var fs = [].slice.call(dlg.querySelectorAll('a[href],button:not([disabled]),input,textarea')).filter(function (n) { return n.offsetParent !== null; });
      if (!fs.length) return;
      if (e.shiftKey && document.activeElement === fs[0]) { e.preventDefault(); fs[fs.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === fs[fs.length - 1]) { e.preventDefault(); fs[0].focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(ov);
    cur = { ov: ov, onKey: onKey, back: opener || document.activeElement };
    try { dlg.querySelector('h2').setAttribute('tabindex', '-1'); dlg.querySelector('h2').focus({ preventScroll: true }); } catch (e) {}
  }
  window.CaravanShare = { open: open, close: close };
})();
