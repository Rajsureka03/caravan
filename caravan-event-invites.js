/* Caravan: invite friends to a specific event, and see the events friends invited you to.
   - Events page: each event card gets "Invite friends" (window.CaravanEventInvites.picker(event) returns the panel).
   - My profile: #caravan-event-invites-root shows "Event invites": invites you received (answer Going / Can't go)
     and invites you sent (with each friend's answer).
   Data lives in Supabase (event_invites.sql): only friends can invite each other, only the two of them can see
   the invite, and the friend's name is the only personal detail shown. In the claude.ai preview there are no
   Caravan accounts, so the section explains that it works on Caravan's website. All text is set with textContent. */
(function () {
  'use strict';
  var S = { root: null, host: null, sbIn: false, loaded: false, loading: false, items: [], friends: null, err: '', showPast: false, busy: {} };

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
  function sb() { return window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); }
  function signedIn() {
    var c = sb(); if (!c) return Promise.resolve(false);
    return c.auth.getSession().then(function (r) { return !!(r && r.data && r.data.session); }).catch(function () { return false; });
  }
  function nameOf(x) { return ((x.first_name || '') + ' ' + (x.last_name || '')).trim() || 'A Caravan friend'; }
  function safeUrl(u) { return /^https:\/\//i.test(u || '') ? u : ''; }
  function when(ev) {
    var d = new Date(ev.start); if (isNaN(d)) return '';
    var o = { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };
    try { if (ev.tz) o.timeZone = ev.tz; return d.toLocaleString([], o); } catch (e) { delete o.timeZone; return d.toLocaleString([], o); }
  }
  function isPast(ev) { var end = new Date(ev.end || ev.start); return !isNaN(end) && end.getTime() + (ev.end ? 0 : 3 * 3600e3) < Date.now(); }
  function friendlyErr(m) {
    m = m || '';
    return /too_many/.test(m) ? 'You’ve sent a lot of event invites today. Try again tomorrow.'
      : /schema cache|send_event_invite|my_event_invites|respond_event_invite/.test(m) ? 'Event invites aren’t set up in Caravan’s database yet (run event_invites.sql in Supabase).'
      : 'Something went wrong. Try again.';
  }

  var CSS = '' +
    '.cvx{background:#fff;border:1px solid #EDE4D6;border-radius:14px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07);padding:20px;display:flex;flex-direction:column;gap:14px;font-family:Figtree,system-ui,sans-serif;color:#1E293B}' +
    '.cvx h2{margin:0;font-family:Newsreader,Georgia,serif;font-size:20px;font-weight:700}' +
    '.cvx h3{margin:4px 0 0;font-size:15px;font-weight:700}' +
    '.cvx p{margin:0;font-size:15px;line-height:1.5;color:#57534E}' +
    '.cvx .top{display:flex;flex-wrap:wrap;align-items:center;gap:10px}' +
    '.cvx .count{padding:3px 10px;border-radius:999px;background:#D97706;color:#1E293B;font-size:13px;font-weight:700}' +
    '.cvx ul{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:10px}' +
    '.cvx li{border:1px solid #EDE4D6;border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:6px}' +
    '.cvx li.new{border-color:#C2410C;box-shadow:inset 3px 0 0 #C2410C}' +
    '.cvx .who{font-size:13px;color:#57534E}' +
    '.cvx .ttl{font-size:16px;font-weight:700;line-height:1.35}' +
    '.cvx .meta{font-size:14px;color:#44403C;line-height:1.45}' +
    '.cvx .quote{font-size:14px;line-height:1.45;padding:8px 10px;border-radius:8px;background:#FBF7F0;color:#1E293B}' +
    '.cvx .row,.cvp .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:4px}' +
    '.cvx .btn,.cvp .btn{min-height:44px;padding:0 16px;border:0;border-radius:10px;background:#C2410C;color:#fff;font:inherit;font-size:14px;font-weight:600;cursor:pointer}' +
    '.cvx .ghost,.cvp .ghost{min-height:44px;padding:0 14px;border:1px solid #D6CCBD;border-radius:10px;background:#fff;color:#1E293B;font:inherit;font-size:14px;font-weight:600;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}' +
    '.cvx .ghost[aria-pressed="true"]{background:#FDF1E7;border-color:#C2410C;color:#9A3412}' +
    '.cvx .pill{align-self:flex-start;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:#F4EEE4;color:#44403C}' +
    '.cvx .pill.yes{background:#FDF1E7;color:#9A3412}.cvx .pill.no{background:#FEF2F2;color:#991B1B}' +
    '.cvx .note,.cvp .note{font-size:13px;color:#57534E;line-height:1.45}' +
    '.cvx .bad,.cvp .bad{padding:10px 12px;border-radius:10px;background:#FEF2F2;color:#991B1B;font-size:14px}' +
    '.cvp .ok{padding:10px 12px;border-radius:10px;background:#FDF1E7;color:#9A3412;font-size:14px}' +
    '.cvp{margin-top:8px;border:1px solid #EDE4D6;border-radius:12px;padding:14px;background:#FBF7F0;display:flex;flex-direction:column;gap:10px;font-family:Figtree,system-ui,sans-serif;color:#1E293B}' +
    '.cvp .list{display:flex;flex-direction:column;gap:6px;max-height:240px;overflow:auto}' +
    '.cvp label.f{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 10px;border:1px solid #EDE4D6;border-radius:10px;background:#fff;font-size:14px;cursor:pointer}' +
    '.cvp label.f input{width:20px;height:20px;accent-color:#C2410C}' +
    '.cvp [hidden]{display:none !important}' +
    '.cv-ev .cvp .note,.cvp .note{padding:0;border-radius:0;background:none;color:#57534E;font-size:13px;line-height:1.45}' +
    '.cvp label.f{padding:8px 10px}.cvp label.f > span{flex:1;min-width:0;line-height:1.35}' +
        '.cvp textarea{padding:10px 12px;border:1px solid #D6CCBD;border-radius:10px;font:inherit;font-size:14px;min-height:64px;resize:vertical;width:100%;box-sizing:border-box}';
  function css() { if (!document.getElementById('cvx-css')) document.head.appendChild(el('style', { id: 'cvx-css', text: CSS })); }

  // ---------- data ----------
  function load() {
    if (S.loading) return; S.loading = true;
    signedIn().then(function (yes) {
      S.sbIn = yes;
      if (!yes) { S.items = []; S.loaded = true; S.loading = false; render(); return; }
      sb().rpc('my_event_invites').then(function (r) {
        S.loading = false; S.loaded = true;
        if (r.error) { S.err = friendlyErr(r.error.message); S.items = []; } else { S.err = ''; S.items = r.data || []; }
        render();
      }, function () { S.loading = false; S.loaded = true; S.err = friendlyErr(''); render(); });
    });
  }
  function friends() {
    if (S.friends) return Promise.resolve(S.friends);
    return sb().rpc('my_friends').then(function (r) { if (r.error) throw new Error(r.error.message); S.friends = r.data || []; return S.friends; });
  }
  function respond(it, status) {
    S.busy[it.id] = true; render();
    sb().rpc('respond_event_invite', { p_id: it.id, p_status: status }).then(function (r) {
      S.busy[it.id] = false;
      if (r.error) { S.err = friendlyErr(r.error.message); } else { it.status = status; S.err = ''; }
      render();
    }, function () { S.busy[it.id] = false; S.err = friendlyErr(''); render(); });
  }
  function remove(it) {
    sb().from('event_invites').delete().eq('id', it.id).then(function (r) {
      if (!r.error) S.items = S.items.filter(function (x) { return x.id !== it.id; }); else S.err = friendlyErr(r.error.message);
      render();
    });
  }

  // ---------- "Invite friends" panel on an event card ----------
  // ev: {id, title, start, end, tz, venue, city, online, host, url}
  // opts.inDialog: the panel sits inside dialog(), which owns the heading and removes itself on close.
  function picker(ev, onClose, opts) {
    css(); opts = opts || {};
    var box = el('div', opts.inDialog ? { class: 'cvp' } : { class: 'cvp', role: 'group', 'aria-label': 'Invite friends to ' + (ev.title || 'this event') });
    var chosen = {}, note = '';
    function close() { if (!opts.inDialog && box.parentNode) box.parentNode.removeChild(box); if (onClose) onClose(); }
    function msg(cls, t) { return el('div', { class: cls, role: cls === 'bad' ? 'alert' : 'status', text: t }); }
    if (!opts.inDialog) box.appendChild(el('strong', { text: 'Invite friends to this event' }));
    var body = el('div', { style: 'display:flex;flex-direction:column;gap:10px' }); box.appendChild(body);
    body.appendChild(el('p', { class: 'note', text: 'Loading your friends…' }));
    signedIn().then(function (yes) {
      body.textContent = '';
      if (!yes) {
        body.appendChild(el('p', { class: 'note', text: 'Log in on Caravan’s website to invite your Caravan friends. In this preview there are no Caravan accounts, so friends can’t be invited here.' }));
        body.appendChild(el('div', { class: 'row' }, [el('button', { type: 'button', class: 'ghost', text: 'Close', onclick: close })]));
        return;
      }
      friends().then(function (list) {
        if (!list.length) {
          body.appendChild(el('p', { class: 'note', text: 'You don’t have Caravan friends yet. Invite classmates from the Community page; once they join, you can invite them to events.' }));
          body.appendChild(el('div', { class: 'row' }, [el('button', { type: 'button', class: 'ghost', text: 'Close', onclick: close })]));
          return;
        }
        var err = el('div');
        body.appendChild(el('div', { class: 'list' }, list.map(function (f) {
          var cb = el('input', { type: 'checkbox', onchange: function (e) { chosen[f.id] = e.target.checked; } });
          return el('label', { class: 'f' }, [cb, el('span', null, [el('strong', { text: nameOf(f) }), f.school ? el('span', { class: 'note', text: ' · ' + f.school }) : null])]);
        })));
        var ta = el('textarea', { maxlength: '200', placeholder: 'Add a note (optional), e.g. “Want to go together?”', 'aria-label': 'Note to your friends', oninput: function (e) { note = e.target.value; } });
        body.appendChild(ta);
        body.appendChild(el('p', { class: 'note', text: 'Your friends see the event, your name and your note in their profile. Nothing else is shared.' }));
        var send = el('button', { type: 'button', class: 'btn', text: 'Send invites' });
        send.addEventListener('click', function () {
          var ids = Object.keys(chosen).filter(function (k) { return chosen[k]; });
          err.textContent = '';
          if (!ids.length) { err.appendChild(msg('bad', 'Pick at least one friend.')); return; }
          send.disabled = true; send.textContent = 'Sending…';
          sb().rpc('send_event_invite', { p_friend_ids: ids, p_event: ev, p_note: note.trim() }).then(function (r) {
            if (r.error) { send.disabled = false; send.textContent = 'Send invites'; err.appendChild(msg('bad', friendlyErr(r.error.message))); return; }
            var n = r.data || 0;
            body.textContent = '';
            body.appendChild(msg('ok', n ? 'Invited ' + n + (n === 1 ? ' friend' : ' friends') + '. They’ll see it in My profile → Event invites.' : 'Those friends were already invited to this event.'));
            body.appendChild(el('div', { class: 'row' }, [el('button', { type: 'button', class: 'ghost', text: 'Done', onclick: close })]));
            S.loaded = false; load();
          }, function () { send.disabled = false; send.textContent = 'Send invites'; err.appendChild(msg('bad', friendlyErr(''))); });
        });
        body.appendChild(err);
        body.appendChild(el('div', { class: 'row' }, [send, el('button', { type: 'button', class: 'ghost', text: 'Cancel', onclick: close })]));
      }).catch(function (e) { body.appendChild(msg('bad', friendlyErr(e && e.message))); });
    });
    return box;
  }

  // ---------- "Share to DM" panel on an event card (Nov 9, 2026) ----------
  // Sends the event as an event-invite card in your Messages chat with each connection you pick (searchable list),
  // with an optional note. Website: share_event_dm RPC (friends only, checked in the database; falls back to
  // send_message if that RPC isn't installed). claude.ai preview: the sample students, via CaravanDM.post (nobody real).
  // Preview: your sample connections first (marked), then the other sample students, so sharing can be tried right away.
  function previewPeople() {
    var mine = (window.CaravanSampleFriends && window.CaravanSampleFriends()) || [], ids = {};
    mine.forEach(function (f) { ids[String(f.id)] = 1; });
    var all = (window.CaravanSampleStudents && window.CaravanSampleStudents()) || [];
    return mine.map(function (f) { return { id: String(f.id), name: f.name, school: f.school || '', role: 'Connected' }; })
      .concat(all.filter(function (x) { return !ids[String(x.id)]; }).map(function (x) { return { id: String(x.id), name: x.name, school: x.school || '', role: x.type === 'current' ? 'Current student' : 'Incoming student' }; }));
  }
  function sharePicker(ev, onClose, opts) {
    css(); opts = opts || {};
    var box = el('div', opts.inDialog ? { class: 'cvp' } : { class: 'cvp', role: 'group', 'aria-label': 'Share ' + (ev.title || 'this event') + ' to DM' });
    var chosen = {}, note = '';
    function close() { if (!opts.inDialog && box.parentNode) box.parentNode.removeChild(box); if (onClose) onClose(); }
    function msg(cls, t) { return el('div', { class: cls, role: cls === 'bad' ? 'alert' : 'status', text: t }); }
    var M = window.CaravanMessages, website = window.CARAVAN_WEBSITE === true;
    if (!opts.inDialog) box.appendChild(el('strong', { text: 'Share to DM' }));
    var body = el('div', { style: 'display:flex;flex-direction:column;gap:10px' }); box.appendChild(body);
    body.appendChild(el('p', { class: 'note', text: 'Loading your connections…' }));
    var ready = website ? signedIn().then(function (yes) {
      if (!yes || !M || !M.eventBody) return { off: true };
      return friends().then(function (l) { return { list: l.map(function (f) { return { id: f.id, name: nameOf(f), school: f.school || '', raw: f }; }) }; });
    }) : Promise.resolve({ list: previewPeople(), preview: true });
    ready.then(function (st) {
      body.textContent = '';
      if (st.off || !M || !M.eventBody) {
        body.appendChild(el('p', { class: 'note', text: 'Log in to Caravan to share events with your connections in Messages.' }));
        body.appendChild(el('div', { class: 'row' }, [el('button', { type: 'button', class: 'ghost', text: 'Close', onclick: close })]));
        return;
      }
      var list = st.list;
      if (!list.length) {
        body.appendChild(el('p', { class: 'note', text: 'You aren’t connected with anyone yet. Connect with students on the Community page, then share events with them here.' }));
        body.appendChild(el('div', { class: 'row' }, [el('button', { type: 'button', class: 'ghost', text: 'Close', onclick: close })]));
        return;
      }
      var count = el('span', { class: 'note', 'aria-live': 'polite', text: '' });
      function setCount() { var n = list.filter(function (f) { return chosen[f.id]; }).length; count.textContent = n ? n + ' selected' : ''; }
      var rows = list.map(function (f) {
        var cb = el('input', { type: 'checkbox', onchange: function (e) { chosen[f.id] = e.target.checked; setCount(); } });
        var lab = el('label', { class: 'f' }, [cb, el('span', null, [el('strong', { text: f.name }), f.school ? el('span', { class: 'note', text: ' · ' + f.school }) : null, f.role === 'Connected' ? el('span', { class: 'note', style: 'color:#15803D;font-weight:600', text: ' · Connected' }) : null])]);
        return { f: f, lab: lab, key: (f.name + ' ' + f.school + ' ' + (f.role || '')).toLowerCase() };
      });
      var none = el('p', { class: 'note', hidden: true, text: 'No connection matches that search.' });
      var search = el('input', { type: 'search', placeholder: 'Search your connections by name or school', 'aria-label': 'Search your connections', autocomplete: 'off',
        style: 'box-sizing:border-box;width:100%;min-height:40px;padding:0 12px;border:1px solid var(--n-300,#DDD6CA);border-radius:10px;background:var(--surface,#FFFDF9);color:inherit;font:inherit;font-size:14px',
        oninput: function (e) { var q = e.target.value.trim().toLowerCase(), shown = 0; rows.forEach(function (r) { var on = !q || r.key.indexOf(q) >= 0; r.lab.hidden = !on; if (on) shown++; }); none.hidden = shown > 0; } });
      body.appendChild(search);
      body.appendChild(el('div', { class: 'list', role: 'group', 'aria-label': 'Your connections', style: 'max-height:240px;overflow:auto' }, rows.map(function (r) { return r.lab; })));
      body.appendChild(none);
      body.appendChild(count);
      var ta = el('textarea', { maxlength: '300', placeholder: 'Add a message (optional), e.g. “Hey! Check out this event”', 'aria-label': 'Message with the event', oninput: function (e) { note = e.target.value; } });
      body.appendChild(ta);
      body.appendChild(el('p', { class: 'note', text: st.preview ? 'Preview: these are sample students, so the invite lands in your preview chat with them and nobody real gets it.'
        : 'The event and your message go into your chat as an invite card. They can open the event or answer “I’m in” right in the chat.' }));
      var err = el('div');
      var send = el('button', { type: 'button', class: 'btn', text: 'Send invitation' });
      send.addEventListener('click', function () {
        var picked = list.filter(function (f) { return chosen[f.id]; });
        err.textContent = '';
        if (!picked.length) { err.appendChild(msg('bad', 'Pick at least one connection.')); return; }
        send.disabled = true; send.textContent = 'Sending…';
        var b = M.eventBody(ev, note), done;
        if (st.preview) {
          picked.forEach(function (f) { if (window.CaravanDM) window.CaravanDM.post(f, b, { quiet: true }); });
          done = Promise.resolve(picked.map(function () { return ''; }));
        } else {
          done = sb().rpc('share_event_dm', { p_to: picked.map(function (f) { return f.id; }), p_event: JSON.parse(b.slice(b.indexOf('{'))).ev, p_note: note })
            .then(function (r) {
              if (!r.error) { var okIds = (r.data || []).map(function (x) { return String(x.recipient_id || x); }); return picked.map(function (f) { return okIds.indexOf(String(f.id)) >= 0 ? '' : 'not_friends'; }); }
              if (!/schema cache|share_event_dm|function/.test(r.error.message || '')) return picked.map(function () { return r.error.message || 'error'; });
              return Promise.all(picked.map(function (f) {   // RPC not installed yet: the older one message at a time
                return sb().rpc('send_message', { p_to: f.id, p_body: b }).then(function (x) { return x.error ? (x.error.message || 'error') : ''; }, function () { return 'error'; });
              }));
            }, function () { return picked.map(function () { return 'error'; }); });
        }
        done.then(function (errs) {
          var okList = picked.filter(function (f, i) { return !errs[i]; }), bad = errs.filter(Boolean);
          body.textContent = '';
          if (okList.length) body.appendChild(msg('ok', 'Invitation sent to ' + okList.map(function (f) { return f.name; }).join(', ') + '.'));
          if (bad.length) body.appendChild(msg('bad', /too_many/.test(bad[0]) ? 'You’ve sent a lot of messages today. Try again tomorrow.' : /friend/.test(bad[0]) ? 'You can only share with students you’re connected with.' : /schema cache|send_message/.test(bad[0]) ? 'Messages aren’t set up in Caravan’s database yet.' : 'Some invitations didn’t send. Try again.'));
          var row = el('div', { class: 'row' }), first = okList[0];
          if (first && M.show) row.appendChild(el('button', { type: 'button', class: 'btn', text: okList.length === 1 ? 'Open chat with ' + first.name.split(' ')[0] : 'Open Messages',
            onclick: function () { close(); M.show(okList.length === 1 ? (first.raw ? { id: first.id, first_name: first.raw.first_name, last_name: first.raw.last_name, school: first.school } : { id: first.id, name: first.name, school: first.school }) : null); } }));
          row.appendChild(el('button', { type: 'button', class: 'ghost', text: 'Done', onclick: close }));
          body.appendChild(row);
          try { if (!st.preview && M.refresh) M.refresh(); if (window.CaravanConnect) window.CaravanConnect.refresh(); } catch (e) {}
        });
      });
      body.appendChild(err);
      body.appendChild(el('div', { class: 'row' }, [send, el('button', { type: 'button', class: 'ghost', text: 'Cancel', onclick: close })]));
      setTimeout(function () { try { search.focus(); } catch (e) {} }, 380);
    }).catch(function (e) { body.textContent = ''; body.appendChild(msg('bad', friendlyErr(e && e.message))); });
    return box;
  }

  // ---------- modal dialog around a picker (Events page) ----------
  // role="dialog" + aria-modal, labelled heading, focus moves in and is trapped, Esc / scrim close,
  // focus returns to the opener. 340ms slide/fade (250ms scrim), none with prefers-reduced-motion.
  // Styled with Forest tokens and marked data-nx-skip so the theme's colour remapping leaves it alone.
  var MCSS = '' +
    '.cvm{position:fixed;inset:0;z-index:2147480000;display:flex;align-items:center;justify-content:center;padding:16px;font-family:Figtree,system-ui,sans-serif;color:var(--n-800,#1E2A24)}' +
    '.cvm-scrim{position:absolute;inset:0;background:var(--scrim,rgba(15,30,24,.36));opacity:0;transition:opacity var(--dur-scrim,250ms) ease-out}' +
    '.cvm-panel{position:relative;box-sizing:border-box;width:min(480px,100%);max-height:calc(100vh - 32px);overflow:auto;display:flex;flex-direction:column;gap:14px;padding:18px;background:var(--surface,#FFFDF9);border:1px solid var(--n-200,#EAE6DF);border-radius:var(--radius-panel,20px);box-shadow:var(--shadow-3,0 1px 3px rgba(15,46,35,.06),0 28px 64px -18px rgba(15,46,35,.3));opacity:0;transform:translateY(16px);transition:opacity var(--dur-drawer,340ms) ease-out,transform var(--dur-drawer,340ms) ease-out}' +
    '.cvm.in .cvm-scrim{opacity:1}.cvm.in .cvm-panel{opacity:1;transform:none}' +
    '.cvm .cvm-panel:focus,.cvm .cvm-panel:focus-visible{outline:none !important}' +
    '.cvm-head{display:flex;align-items:flex-start;gap:12px}.cvm-head > div{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}' +
    '.cvm .cvm-h{margin:0;font-family:var(--font-display,"Bricolage Grotesque",Figtree,system-ui,sans-serif) !important;font-size:18px !important;line-height:1.3;font-weight:600;letter-spacing:-.022em;color:var(--n-900,#C2410C) !important}' +
    '.cvm-sub{margin:0;font-size:13px;line-height:1.45;color:var(--n-600,#5F5C55);overflow-wrap:anywhere}' +
    '.cvm-x{flex:0 0 36px;width:36px;height:36px;display:inline-flex;align-items:center;justify-content:center;border:1px solid var(--n-300,#DDD6CA);border-radius:var(--radius-button,8px);background:var(--surface,#FFFDF9);color:var(--n-900,#0F2E23);font:inherit;font-size:20px;line-height:1;cursor:pointer;transition:background-color var(--dur,160ms) ease-out,transform var(--dur,160ms) ease-out}' +
    '.cvm-x:hover{background:var(--n-100,#F4EFE6)}' +
    '.cvm :focus-visible{outline:2px solid var(--accent,#D97706) !important;outline-offset:2px !important}' +
    // the picker inside: no box in a box, Forest controls
    '.cvm .cvp{margin:0;padding:0;border:0;border-radius:0;background:none;color:var(--n-800,#1E2A24)}' +
    '.cvm .cvp .note{font-size:13px;color:var(--n-600,#5F5C55)}' +
    '.cvm .cvp .btn{min-height:36px;padding:0 14px;border-radius:var(--radius-button,8px);background:var(--n-900,#0F2E23);color:var(--n-50,#FAF8F5);font-size:13px;box-shadow:var(--shadow-button,inset 0 1px 0 rgba(255,255,255,.1),0 1px 2px rgba(15,46,35,.22));transition:background-color var(--dur,160ms) ease-out,transform var(--dur,160ms) ease-out}' +
    '.cvm .cvp .btn:hover:not(:disabled){background:var(--n-950,#0A1F18)}' +
    '.cvm .cvp .ghost{min-height:36px;padding:0 14px;border:1px solid var(--n-300,#DDD6CA);border-radius:var(--radius-button,8px);background:var(--surface,#FFFDF9);color:var(--n-900,#0F2E23);font-size:13px;transition:background-color var(--dur,160ms) ease-out,transform var(--dur,160ms) ease-out}' +
    '.cvm .cvp .ghost:hover{background:var(--n-100,#F4EFE6)}' +
    '.cvm .cvp :is(.btn,.ghost,.cvm-x):not(:disabled):active,.cvm-x:active{transform:translateY(1px)}' +
    '.cvm .cvp :is(.btn,.ghost):disabled{opacity:.5;cursor:not-allowed}' +
    '.cvm .cvp label.f{min-height:44px;border:1px solid var(--n-200,#EAE6DF);border-radius:var(--radius-input,10px);background:var(--surface,#FFFDF9);transition:background-color var(--dur,160ms) ease-out,border-color var(--dur,160ms) ease-out}' +
    '.cvm .cvp label.f:hover{border-color:var(--n-300,#DDD6CA)}.cvm .cvp label.f:has(input:checked){background:var(--n-50,#FAF8F5);border-color:var(--n-900,#0F2E23)}' +
    '.cvm .cvp label.f input{accent-color:var(--n-900,#0F2E23)}' +
    '.cvm .cvp textarea{border-color:var(--n-300,#DDD6CA);background:var(--surface,#FFFDF9);color:var(--n-800,#1E2A24)}' +
    '.cvm .cvp textarea:focus{outline:none;border-color:var(--n-900,#0F2E23);box-shadow:0 0 0 3px rgba(15,46,35,.1)}' +
    '.cvm .cvp .ok{background:var(--n-100,#F4EFE6);color:var(--n-800,#1E2A24)}' +
    '.cvm .cvp .bad{background:var(--danger-soft,#FBEAE6);color:var(--danger,#B42318)}' +
    '@media (max-width:560px){.cvm{align-items:flex-end;padding:0}.cvm-panel{width:100%;max-height:88vh;border-radius:20px 20px 0 0;transform:translateY(100%)}.cvm .cvp :is(.btn,.ghost){min-height:44px}.cvm-x{flex-basis:44px;width:44px;height:44px}}' +
    '@media (prefers-reduced-motion:reduce){.cvm-scrim,.cvm-panel{transition:none !important}.cvm-panel{transform:none !important}}';
  var D = { close: null, seq: 0 };
  var FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  // kind: 'invite' | 'share'. opener: the button that opened it. opts.restore(): a fallback opener if the list re-rendered.
  function dialog(kind, ev, opener, opts) {
    css(); opts = opts || {};
    if (!document.getElementById('cvm-css')) document.head.appendChild(el('style', { id: 'cvm-css', text: MCSS }));
    if (D.close) D.close(true);
    var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var n = ++D.seq, hid = 'cvm-h-' + n, sid = 'cvm-s-' + n, closed = false;
    var content = (kind === 'share' ? sharePicker : picker)(ev, function () { close(); }, { inDialog: true });
    var xBtn = el('button', { type: 'button', class: 'cvm-x', 'aria-label': 'Close', text: '×', onclick: function () { close(); } });
    var panel = el('div', { class: 'cvm-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': hid, 'aria-describedby': sid, tabindex: '-1' }, [
      el('div', { class: 'cvm-head' }, [
        el('div', null, [
          el('h2', { id: hid, class: 'cvm-h', text: kind === 'share' ? 'Share to DM' : 'Invite friends' }),
          el('p', { id: sid, class: 'cvm-sub', text: [ev.title, when(ev)].filter(Boolean).join(' · ') })]),
        xBtn]),
      content]);
    var scrim = el('div', { class: 'cvm-scrim', 'aria-hidden': 'true', onclick: function () { close(); } });
    var root = el('div', { class: 'cvm', 'data-nx-skip': '' }, [scrim, panel]);
    function items() { return [].filter.call(panel.querySelectorAll(FOCUSABLE), function (x) { return x.offsetParent !== null || x === document.activeElement; }); }
    function onKey(e) {
      if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key !== 'Tab') return;
      var f = items(); if (!f.length) { e.preventDefault(); panel.focus(); return; }
      var a = document.activeElement, i = f.indexOf(a);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
    }
    function onFocusIn(e) { if (!panel.contains(e.target)) panel.focus(); }   // focus that escapes (e.g. after content swaps) comes back
    function close(now) {
      if (closed) return; closed = true; D.close = null;
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('focusin', onFocusIn, true);
      document.documentElement.style.overflow = prevOverflow;
      root.classList.remove('in');
      if (now || reduce) { if (root.parentNode) root.parentNode.removeChild(root); }
      else setTimeout(function () { if (root.parentNode) root.parentNode.removeChild(root); }, 340);
      var back = opener && opener.isConnected ? opener : (opts.restore && opts.restore());
      if (back && back.focus && !now) back.focus();
      if (opts.onClose) opts.onClose();
    }
    var prevOverflow = document.documentElement.style.overflow;
    document.body.appendChild(root);
    document.documentElement.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocusIn, true);
    D.close = close;
    void panel.offsetWidth;   // commit the start state so the slide/fade runs
    root.classList.add('in');
    panel.focus();
    return { close: close, panel: panel };
  }

  // ---------- My profile section ----------
  function eventLines(ev) {
    var where = ev.online ? 'Online' : [ev.venue, ev.city].filter(Boolean).join(', ');
    return [
      el('div', { class: 'ttl', text: ev.title || 'Event' }),
      el('div', { class: 'meta', text: [when(ev), where].filter(Boolean).join(' · ') }),
      ev.host ? el('div', { class: 'meta', text: 'Hosted by ' + ev.host }) : null
    ];
  }
  function receivedItem(it) {
    var ev = it.event || {}, url = safeUrl(ev.url), busy = !!S.busy[it.id];
    var going = el('button', { type: 'button', class: 'ghost', 'aria-pressed': String(it.status === 'going'), disabled: busy, text: it.status === 'going' ? '✓ Going' : 'Going', onclick: function () { respond(it, 'going'); } });
    var no = el('button', { type: 'button', class: 'ghost', 'aria-pressed': String(it.status === 'not_going'), disabled: busy, text: 'Can’t go', onclick: function () { respond(it, 'not_going'); } });
    return el('li', { class: it.status === 'pending' && !isPast(ev) ? 'new' : '' }, [
      el('div', { class: 'who', text: nameOf(it) + ' invited you' + (it.created_at ? ' · ' + new Date(it.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '') })
    ].concat(eventLines(ev), [
      it.note ? el('div', { class: 'quote', text: '“' + it.note + '”' }) : null,
      isPast(ev) ? el('span', { class: 'pill', text: 'This event has passed' }) : el('div', { class: 'row' }, [going, no,
        url ? el('a', { class: 'ghost', href: url, target: '_blank', rel: 'noopener noreferrer', text: 'Event details ↗' }) : null,
        el('button', { type: 'button', class: 'ghost', text: 'Remove', 'aria-label': 'Remove this invite', onclick: function () { remove(it); } })])
    ]));
  }
  function sentItem(it) {
    var ev = it.event || {};
    var pill = it.status === 'going' ? el('span', { class: 'pill yes', text: 'Going' }) : it.status === 'not_going' ? el('span', { class: 'pill no', text: 'Can’t go' }) : el('span', { class: 'pill', text: 'No reply yet' });
    return el('li', null, [el('div', { class: 'who', text: 'You invited ' + nameOf(it) })].concat(eventLines(ev), [pill]));
  }
  function render() {
    if (!S.host) return; css();
    var c = el('section', { class: 'cvx', 'aria-labelledby': 'cvx-h' });
    var rec = S.items.filter(function (x) { return x.direction === 'received'; });
    var sent = S.items.filter(function (x) { return x.direction === 'sent'; });
    var recNow = rec.filter(function (x) { return !isPast(x.event || {}); }), recPast = rec.filter(function (x) { return isPast(x.event || {}); });
    var fresh = recNow.filter(function (x) { return x.status === 'pending'; }).length;
    c.appendChild(el('div', { class: 'top' }, [el('h2', { id: 'cvx-h', text: 'Event invites' }), fresh ? el('span', { class: 'count', text: fresh + ' new' }) : null]));
    c.appendChild(el('p', { text: 'Events your Caravan friends invited you to. Invite friends yourself with “Invite friends” on any event in Events.' }));
    if (S.err) c.appendChild(el('div', { class: 'bad', role: 'alert', text: S.err }));
    if (!S.loaded) c.appendChild(el('p', { class: 'note', text: 'Loading…' }));
    else if (!S.sbIn) c.appendChild(el('p', { class: 'note', text: 'Event invites come from your Caravan friends, so they appear once you’re logged in on Caravan’s website. This preview has no Caravan accounts.' }));
    else {
      if (!recNow.length) c.appendChild(el('p', { class: 'note', text: 'No upcoming invites yet. When a friend invites you to an event, it shows up here.' }));
      else c.appendChild(el('ul', { 'aria-label': 'Invites you received' }, recNow.map(receivedItem)));
      if (recPast.length) {
        c.appendChild(el('button', { type: 'button', class: 'ghost', 'aria-expanded': String(S.showPast), style: 'align-self:flex-start',
          text: (S.showPast ? 'Hide' : 'Show') + ' past invites (' + recPast.length + ')', onclick: function () { S.showPast = !S.showPast; render(); } }));
        if (S.showPast) c.appendChild(el('ul', { 'aria-label': 'Past invites' }, recPast.map(receivedItem)));
      }
      var sentNow = sent.filter(function (x) { return !isPast(x.event || {}); });
      if (sentNow.length) { c.appendChild(el('h3', { text: 'Invites you sent' })); c.appendChild(el('ul', { 'aria-label': 'Invites you sent' }, sentNow.slice(0, 20).map(sentItem))); }
    }
    S.host.textContent = ''; S.host.appendChild(c);
  }

  function attach() {
    var root = document.getElementById('caravan-event-invites-root');
    if (!root) { S.root = null; return; }
    if (!S.host) S.host = document.createElement('div');
    if (root !== S.root) { S.root = root; render(); load(); }
    if (S.host.parentNode !== root) root.appendChild(S.host);
  }
  function boot() {
    attach();
    new MutationObserver(attach).observe(document.body, { childList: true, subtree: true });
    var tries = 0, t = setInterval(function () { tries++; if (!S.sbIn) { S.loading = false; load(); } if (tries >= 4) clearInterval(t); }, 2500);
    window.addEventListener('focus', function () { if (S.root) load(); });
    try { if (window.CaravanAuth && window.CaravanAuth.onChange) window.CaravanAuth.onChange(function () { S.friends = null; S.loaded = false; load(); }); } catch (e) {}
  }
  window.CaravanEventInvites = { picker: picker, sharePicker: sharePicker, dialog: dialog, refresh: load };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
