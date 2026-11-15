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
    '.cvx{background:#fff;border:1px solid #DCE4DF;border-radius:14px;padding:20px;display:flex;flex-direction:column;gap:14px;font-family:Figtree,system-ui,sans-serif;color:#13261F}' +
    '.cvx h2{margin:0;font-family:"Bricolage Grotesque",sans-serif;font-size:20px;font-weight:700}' +
    '.cvx h3{margin:4px 0 0;font-size:15px;font-weight:700}' +
    '.cvx p{margin:0;font-size:15px;line-height:1.5;color:#4A5F57}' +
    '.cvx .top{display:flex;flex-wrap:wrap;align-items:center;gap:10px}' +
    '.cvx .count{padding:3px 10px;border-radius:999px;background:#F2B544;color:#13261F;font-size:13px;font-weight:700}' +
    '.cvx ul{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:10px}' +
    '.cvx li{border:1px solid #DCE4DF;border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:6px}' +
    '.cvx li.new{border-color:#0E5A4A;box-shadow:inset 3px 0 0 #0E5A4A}' +
    '.cvx .who{font-size:13px;color:#4A5F57}' +
    '.cvx .ttl{font-size:16px;font-weight:700;line-height:1.35}' +
    '.cvx .meta{font-size:14px;color:#3E4F48;line-height:1.45}' +
    '.cvx .quote{font-size:14px;line-height:1.45;padding:8px 10px;border-radius:8px;background:#F7F9F7;color:#13261F}' +
    '.cvx .row,.cvp .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:4px}' +
    '.cvx .btn,.cvp .btn{min-height:44px;padding:0 16px;border:0;border-radius:10px;background:#0E5A4A;color:#fff;font:inherit;font-size:14px;font-weight:600;cursor:pointer}' +
    '.cvx .ghost,.cvp .ghost{min-height:44px;padding:0 14px;border:1px solid #B9C7C0;border-radius:10px;background:#fff;color:#13261F;font:inherit;font-size:14px;font-weight:600;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}' +
    '.cvx .ghost[aria-pressed="true"]{background:#E4F0EA;border-color:#0E5A4A;color:#0E4A3D}' +
    '.cvx .pill{align-self:flex-start;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:#ECEFED;color:#3E4F48}' +
    '.cvx .pill.yes{background:#E4F0EA;color:#0E4A3D}.cvx .pill.no{background:#FBE9E3;color:#7A2A12}' +
    '.cvx .note,.cvp .note{font-size:13px;color:#4A5F57;line-height:1.45}' +
    '.cvx .bad,.cvp .bad{padding:10px 12px;border-radius:10px;background:#FBE9E3;color:#7A2A12;font-size:14px}' +
    '.cvp .ok{padding:10px 12px;border-radius:10px;background:#E4F0EA;color:#0E4A3D;font-size:14px}' +
    '.cvp{margin-top:8px;border:1px solid #DCE4DF;border-radius:12px;padding:14px;background:#F7F9F7;display:flex;flex-direction:column;gap:10px;font-family:Figtree,system-ui,sans-serif;color:#13261F}' +
    '.cvp .list{display:flex;flex-direction:column;gap:6px;max-height:240px;overflow:auto}' +
    '.cvp label.f{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 10px;border:1px solid #DCE4DF;border-radius:10px;background:#fff;font-size:14px;cursor:pointer}' +
    '.cvp label.f input{width:20px;height:20px;accent-color:#0E5A4A}' +
    '.cvp textarea{padding:10px 12px;border:1px solid #B9C7C0;border-radius:10px;font:inherit;font-size:14px;min-height:64px;resize:vertical;width:100%;box-sizing:border-box}';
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
  function picker(ev, onClose) {
    css();
    var box = el('div', { class: 'cvp', role: 'group', 'aria-label': 'Invite friends to ' + (ev.title || 'this event') });
    var chosen = {}, note = '';
    function close() { if (box.parentNode) box.parentNode.removeChild(box); if (onClose) onClose(); }
    function msg(cls, t) { return el('div', { class: cls, role: cls === 'bad' ? 'alert' : 'status', text: t }); }
    box.appendChild(el('strong', { text: 'Invite friends to this event' }));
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
  window.CaravanEventInvites = { picker: picker, refresh: load };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
