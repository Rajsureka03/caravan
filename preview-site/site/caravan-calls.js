/* Caravan: audio/video calls in direct messages (Nov 9, 2026). Website only, between connected friends.
   Hooks into the Messages drawer (caravan-chat.js):
     CaravanCalls.headerButtons(person) -> "Call" (Audio / Video menu) + "Schedule call" buttons for the chat header
     CaravanCalls.cardsFor(friendId)    -> [{ at, node }] scheduled-call cards and call history, merged into the chat by time
   and uses CaravanMessages.{ me, person, repaint, activeId, open }.
   Pieces (the spec's names in brackets):
     - Realtime listener [useDMCallNotifications]: Supabase Realtime on system_notifications (user_id = me) and on
       dm_calls (host_id = me, participant_id = me). RLS makes sure only my rows arrive.
     - Incoming call pop-up [IncomingCallToast] with a ringtone, Accept / Decline.
     - Schedule dialog [ScheduleCallModal]: date, time, audio or video.
     - In-chat card [DMCallCard]: date and time, type badge, live countdown; Join opens 5 minutes before.
     - Call window [DMCallRoomOverlay]: Daily.co prebuilt in an iframe, with our own top bar: who's here, mute,
       camera, minimise, End call. Ending marks the call completed.
   Server: POST /api/dm/calls/{instant,schedule,join} (the Worker, src/routes/dmMeetings.ts); status changes go through
   the set_dm_call_status() RPC. Rooms are private: joining always needs a meeting token from /join.
   claude.ai preview (not the website): the same buttons, cards, pop-up and call window with the SAMPLE students, simulated
   like their chat replies: online students answer, away ones might, offline ones don't (and may call you back); in a
   scheduled call they join when you do, or ring you at the start time. Your own camera/mic show if the browser allows it.
   Scheduled calls and call history are saved privately for the viewer (data/users/<id>/calls, plus this browser).
   All text is set with textContent; the only innerHTML is fixed icon markup defined in this file. */
(function () {
  'use strict';
  var WEBSITE = window.CARAVAN_WEBSITE === true, SIM = !WEBSITE;
  var DAILY_SRC = './vendor/daily-iframe-0.94.0.js';
  var RING_MS = 45000;             // an unanswered call stops ringing (and is marked missed) after 45 s
  var EARLY_MS = 5 * 60 * 1000;    // scheduled calls open 5 minutes early
  var LATE_MS = 3 * 3600 * 1000;   // ...and can be joined until 3 hours after the start
  var C = { me: null, calls: {}, ch: null, toasts: {}, room: null, reminded: {}, timers: {}, menu: null, sched: null, seenNotes: {}, confirm: {}, simDb: null, simSaveT: 0 };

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
  var IC = {   // fixed markup only
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
    video: '<path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/>',
    cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M12 14v4M10 16h4"/>',
    caret: '<path d="M6 9l6 6 6-6"/>',
    mic: '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8"/>',
    micOff: '<path d="M1 1l22 22M9 9v3a3 3 0 0 0 5.1 2.1M15 9.3V4a3 3 0 0 0-5.9-.6"/><path d="M17 16.9A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.1 1.2M12 19v4M8 23h8"/>',
    camOff: '<path d="M1 1l22 22M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2m5.7 0H14a2 2 0 0 1 2 2v3.3l1 1L23 7v10"/>',
    min: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
    max: '<path d="M15 3h6v6M9 21H3v-15M21 3l-7 7M3 21l7-7"/>',
    end: '<path d="M10.7 13.3a16 16 0 0 0 3.4 2.4l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8"/><path d="M23 1L1 23"/>'
  };
  function ic(name, size) { var s = el('span', { class: 'ic', 'aria-hidden': 'true' }); s.innerHTML = '<svg width="' + (size || 18) + '" height="' + (size || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + IC[name] + '</svg>'; return s; }
  function sb() { return window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); }
  function M() { return window.CaravanMessages || {}; }
  function initials(n) { return String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join('') || '?'; }
  function first(n) { return String(n || '').split(' ')[0] || 'They'; }
  function other(c) { return c.host_id === C.me ? c.participant_id : c.host_id; }
  function nameOf(id, fallback) { var p = M().person && M().person(id); return (p && p.name) || fallback || 'Caravan student'; }
  function kind(c) { return c.type === 'video' ? 'Video call' : 'Audio call'; }
  function when(t) { return new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
  function tz() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' '); } catch (e) { return 'your time zone'; } }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function span(ms) {   // 2d 3h · 1h 05m · 12:30
    var s = Math.max(0, Math.round(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    if (d) return d + 'd ' + h + 'h'; if (h) return h + 'h ' + pad(m) + 'm'; return m + ':' + pad(s % 60);
  }
  var ERR = {
    not_friends: 'You can call students you’re connected with.',
    calls_not_configured: 'Calls aren’t switched on yet. Try again later.',
    too_many_calls: 'You’ve started a lot of calls today. Try again tomorrow.',
    bad_time: 'Pick a time at least a few minutes from now and within the next 90 days.',
    too_early: 'This call opens 5 minutes before it starts.',
    call_over: 'This call has ended.',
    room_missing: 'This call’s room has closed.',
    not_signed_in: 'Log in again to make calls.',
    bad_transition: 'This call has already changed. Refresh and try again.'
  };
  function errText(e) { var k = e && (e.code || e.message); return ERR[k] || 'Couldn’t connect the call. Check your connection and try again.'; }
  function fail(code) { var e = new Error(code); e.code = code; return e; }

  // ---------- server ----------
  function accessToken() {
    var c = sb(); if (!c) return Promise.resolve(null);
    return c.auth.getSession().then(function (r) { return r && r.data && r.data.session ? r.data.session.access_token : null; }, function () { return null; });
  }
  function api(path, body) {
    return accessToken().then(function (t) {
      if (!t) throw fail('not_signed_in');
      return fetch('/api/dm/calls/' + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + t }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw fail(j.error || 'server_error'); return j; }); });
    });
  }
  function setStatus(id, status) {
    if (SIM || (C.calls[id] && C.calls[id].sim)) return Promise.resolve(simSet(id, status));
    return sb().rpc('set_dm_call_status', { p_call: id, p_status: status }).then(function (r) {
      if (r.error) throw fail(r.error.message);
      if (r.data) put(r.data);
      return r.data;
    });
  }
  function put(c) {
    if (!c || !c.id) return;
    C.calls[c.id] = c;
    remind(c);
    var t = C.toasts[c.id]; if (t && t.ring && c.status !== 'pending') dismiss(c.id);   // caller hung up / answered elsewhere
    if (C.room && C.room.call.id === c.id) roomUpdate(c);
    if (M().repaint) M().repaint();
  }

  // ---------- realtime listener (spec: useDMCallNotifications) ----------
  function start() {
    if (!WEBSITE) return;
    var c = sb(); if (!c || !c.auth) return;
    c.auth.getSession().then(function (r) {
      var uid = r && r.data && r.data.session ? r.data.session.user.id : null;
      if (uid === C.me) return;
      stop(); C.me = uid; if (!uid) return;
      c.from('dm_calls').select('*').order('created_at', { ascending: false }).limit(200).then(function (res) { (res.data || []).forEach(function (x) { C.calls[x.id] = x; remind(x); }); if (M().repaint) M().repaint(); });
      // Notifications that arrived while this tab was closed: a call still ringing, or meetings scheduled with me
      c.from('system_notifications').select('*').eq('read', false).order('created_at', { ascending: false }).limit(20).then(function (res) { (res.data || []).reverse().forEach(onNote); });
      C.ch = c.channel('caravan-calls:' + uid)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'system_notifications', filter: 'user_id=eq.' + uid }, function (p) { onNote(p.new); })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'dm_calls', filter: 'host_id=eq.' + uid }, function (p) { put(p.new); })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'dm_calls', filter: 'participant_id=eq.' + uid }, function (p) { put(p.new); })
        .subscribe();
    });
  }
  function stop() {
    if (C.ch) { try { sb().removeChannel(C.ch); } catch (e) {} C.ch = null; }
    Object.keys(C.toasts).forEach(dismiss); Object.keys(C.timers).forEach(function (k) { clearTimeout(C.timers[k]); });
    C.calls = {}; C.timers = {}; C.reminded = {}; C.me = null;
  }
  function markRead(ids) { if (ids.length) sb().rpc('mark_notifications_read', { p_ids: ids }).then(function () {}, function () {}); }
  function onNote(n) {
    if (!n || !n.id || C.seenNotes[n.id]) return; C.seenNotes[n.id] = 1;
    var p = n.payload || {}, id = p.call_id;
    markRead([n.id]);
    if (n.type === 'incoming_call' && id) {
      if (Date.now() - Date.parse(n.created_at) > RING_MS) return;   // stale: missed while away
      var show = function (c) { if (c && c.status === 'pending') { C.calls[c.id] = c; ringToast(c, p.sender_name); } };
      if (C.calls[id]) show(C.calls[id]);
      else sb().from('dm_calls').select('*').eq('id', id).maybeSingle().then(function (r) { show(r.data); });
    } else if (n.type === 'scheduled_meeting' && id) {
      var nm = nameOf(n.sender_id, p.sender_name);
      infoToast(id, nm + ' scheduled a ' + (p.call_type === 'video' ? 'video' : 'audio') + ' call with you', when(p.scheduled_at), 'View', function () { openChatWith(n.sender_id, nm); });
      sb().from('dm_calls').select('*').eq('id', id).maybeSingle().then(function (r) { if (r.data) put(r.data); });
    }
  }
  function openChatWith(id, nm) { try { M().open({ id: id, name: nm, real: !SIM }); } catch (e) {} }

  // Reminder 5 minutes before a scheduled call (while Caravan is open)
  function remind(c) {
    if (c.call_mode !== 'scheduled' || c.status !== 'scheduled' || C.reminded[c.id]) return;
    var ms = Date.parse(c.scheduled_at) - EARLY_MS - Date.now();
    clearTimeout(C.timers[c.id]);
    if (ms < -EARLY_MS || ms > 24 * 3600 * 1000) return;
    C.timers[c.id] = setTimeout(function () {
      var cur = C.calls[c.id]; if (!cur || cur.status !== 'scheduled' || C.reminded[c.id]) return;
      C.reminded[c.id] = 1;
      var nm = nameOf(other(cur));
      infoToast(c.id, kind(cur) + ' with ' + nm + ' starts soon', when(cur.scheduled_at), 'Join', function () { join(cur); });
      notify(kind(cur) + ' with ' + nm, 'Starts at ' + new Date(cur.scheduled_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    }, Math.max(0, ms));
    if (c.sim) {
      clearTimeout(C.timers['r' + c.id]);
      var atMs = Date.parse(c.scheduled_at) + 20000 - Date.now();
      if (atMs > -10 * 60 * 1000 && atMs < 24 * 3600 * 1000) C.timers['r' + c.id] = setTimeout(function () {
        var cur = C.calls[c.id]; if (!cur || cur.status !== 'scheduled' || (C.room && C.room.call.id === c.id)) return;
        ringToast(cur, nameOf(other(cur)), first(nameOf(other(cur))) + ' is calling for your scheduled ' + kind(cur).toLowerCase());
      }, Math.max(800, atMs));
    }
  }

  // ---------- sound + system notification ----------
  function ring() {   // two-tone ring, every 1.8 s, until stopped (browsers may block sound before the first click)
    try {
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return function () {};
      var ctx = new A(), on = true;
      var burst = function () {
        if (!on) return; var t = ctx.currentTime;
        [[0, 880], [0.28, 660]].forEach(function (b) {
          var o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = b[1];
          g.gain.setValueAtTime(0.0001, t + b[0]); g.gain.exponentialRampToValueAtTime(0.16, t + b[0] + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + b[0] + 0.24);
          o.connect(g); g.connect(ctx.destination); o.start(t + b[0]); o.stop(t + b[0] + 0.26);
        });
      };
      burst(); var iv = setInterval(burst, 1800);
      return function () { on = false; clearInterval(iv); try { ctx.close(); } catch (e) {} };
    } catch (e) { return function () {}; }
  }
  function askNotify() { try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {} }
  function notify(title, body) { try { if (document.hidden && window.Notification && Notification.permission === 'granted') new Notification(title, { body: body, tag: 'caravan-call' }); } catch (e) {} }

  // ---------- toasts (spec: IncomingCallToast) ----------
  function toastHost() { var h = document.getElementById('cvq-toasts'); if (!h) { h = el('div', { id: 'cvq-toasts', 'data-nx-skip': '' }); document.body.appendChild(h); } return h; }
  function dismiss(id) {
    var t = C.toasts[id]; if (!t) return; delete C.toasts[id];
    if (t.stopRing) t.stopRing(); clearTimeout(t.timer);
    t.node.classList.add('out'); setTimeout(function () { t.node.remove(); }, 220);
  }
  function ringToast(c, senderName, line) {
    if (C.toasts[c.id] || (C.room && C.room.call.id === c.id)) return;
    css();
    var nm = nameOf(other(c), senderName), id = c.id;
    var acc = el('button', { type: 'button', class: 'acc', onclick: function () { accept(id); } }, [ic(c.type === 'video' ? 'video' : 'phone', 16), 'Accept']);
    var node = el('div', { class: 'cvq-toast ring', role: 'alertdialog', 'aria-labelledby': 'cvq-t-' + id, 'aria-describedby': 'cvq-d-' + id }, [
      el('span', { class: 'av pulse', 'aria-hidden': 'true', text: initials(nm) }),
      el('div', { class: 'tx' }, [el('b', { id: 'cvq-t-' + id, text: nm }), el('span', { id: 'cvq-d-' + id, text: line || 'Incoming ' + kind(c).toLowerCase() + '…' })]),
      el('div', { class: 'acts' }, [el('button', { type: 'button', class: 'dec', onclick: function () { decline(id); } }, [ic('end', 16), 'Decline']), acc])]);
    toastHost().appendChild(node);
    C.toasts[id] = { node: node, ring: true, stopRing: ring(), timer: setTimeout(function () { dismiss(id); var cur = C.calls[id]; if (cur && cur.sim && cur.status === 'pending') simSet(id, 'missed'); }, RING_MS) };
    setTimeout(function () { try { acc.focus(); } catch (e) {} }, 60);
    notify(nm + ' is calling you', kind(c) + ' on Caravan');
  }
  function infoToast(id, title, sub, action, fn) {
    css(); var key = 'i' + id; if (C.toasts[key]) return;
    var node = el('div', { class: 'cvq-toast', role: 'status' }, [
      el('span', { class: 'av', 'aria-hidden': 'true' }, [ic('cal', 18)]),
      el('div', { class: 'tx' }, [el('b', { text: title }), el('span', { text: sub })]),
      el('div', { class: 'acts' }, [el('button', { type: 'button', class: 'ghost', text: 'Dismiss', onclick: function () { dismiss(key); } }),
        action ? el('button', { type: 'button', class: 'acc', text: action, onclick: function () { dismiss(key); fn(); } }) : null])]);
    toastHost().appendChild(node);
    C.toasts[key] = { node: node, timer: setTimeout(function () { dismiss(key); }, 15000) };
  }
  function errorToast(e) { var k = 'e' + Date.now(); infoToast(k, 'Call problem', errText(e), null); }
  function accept(id) {
    dismiss(id); var c = C.calls[id]; if (!c) return;
    setStatus(id, 'active').then(function (c2) { openRoom(c2 || c, { accepted: true }); }, errorToast);
  }
  function decline(id) { dismiss(id); var c = C.calls[id]; if (c && c.sim && c.status === 'scheduled') return; setStatus(id, 'declined').catch(function () {}); }

  // ---------- "Call" menu + "Schedule call" (DM header actions) ----------
  function headerButtons(p) {
    css();
    // Nov 10, 2026: calls only between connected students (caravan-rtc.js); otherwise the buttons are disabled with a tooltip
    if (window.CaravanRTC && !window.CaravanRTC.connected(p)) {
      var tid = 'cvq-tip-' + p.id;
      return el('span', { class: 'cvq-hb' }, [el('span', { class: 'cvq-tipwrap', id: 'cvq-tw-' + p.id, tabindex: '0', 'aria-describedby': tid }, [   // the id keeps focus across chat repaints
        el('button', { type: 'button', class: 'cvq-callbtn', disabled: true, 'aria-label': 'Call ' + p.name + ' (not available)', 'aria-describedby': tid }, [ic('phone', 16), el('span', { class: 'l', text: 'Call' })]),
        el('button', { type: 'button', class: 'iconbtn cvq-schedbtn', disabled: true, 'aria-label': 'Schedule a call with ' + p.name + ' (not available)', 'aria-describedby': tid }, [ic('cal', 18)]),
        el('span', { class: 'cvq-tip', role: 'tooltip', id: tid, text: window.CaravanRTC.NOT_CONNECTED })])]);
    }
    return el('span', { class: 'cvq-hb' }, [
      el('button', { type: 'button', class: 'cvq-callbtn', 'aria-haspopup': 'menu', 'aria-expanded': String(!!(C.menu && C.menu.pid === p.id)), id: 'cvq-call-' + p.id, title: 'Call ' + p.name,
        onclick: function (e) { toggleMenu(p, e.currentTarget); } }, [ic('phone', 16), el('span', { class: 'l', text: 'Call' }), ic('caret', 14)]),
      el('button', { type: 'button', class: 'iconbtn cvq-schedbtn', id: 'cvq-sched-' + p.id, 'aria-label': 'Schedule a call with ' + p.name, title: 'Schedule call', onclick: function () { openSchedule(p); } }, [ic('cal', 18)])]);
  }
  function closeMenu() { if (!C.menu) return; C.menu.node.remove(); document.removeEventListener('pointerdown', C.menu.out, true); var b = document.getElementById('cvq-call-' + C.menu.pid); if (b) b.setAttribute('aria-expanded', 'false'); C.menu = null; }
  function toggleMenu(p, btn) {
    if (C.menu) { var same = C.menu.pid === p.id; closeMenu(); if (same) return; }
    var r = btn.getBoundingClientRect();
    var pick = function (type) { closeMenu(); callNow(p, type); };
    var items = [['audio', 'phone', 'Audio call'], ['video', 'video', 'Video call']].map(function (o) {
      return el('button', { type: 'button', role: 'menuitem', onclick: function () { pick(o[0]); } }, [ic(o[1], 16), o[2]]);
    });
    var node = el('div', { class: 'cvq-menu', 'data-nx-skip': '', role: 'menu', 'aria-label': 'Call ' + p.name, style: 'top:' + Math.round(r.bottom + 6) + 'px;right:' + Math.round(innerWidth - r.right) + 'px',
      onkeydown: function (e) {
        var i = items.indexOf(document.activeElement);
        if (e.key === 'Escape') { e.preventDefault(); closeMenu(); var b = document.getElementById('cvq-call-' + p.id); if (b) b.focus(); }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); }
      } }, items);
    document.body.appendChild(node);
    var out = function (e) { if (!node.contains(e.target) && e.target !== btn && !btn.contains(e.target)) closeMenu(); };
    document.addEventListener('pointerdown', out, true);
    C.menu = { pid: p.id, node: node, out: out };
    btn.setAttribute('aria-expanded', 'true');
    items[0].focus();
  }
  function callNow(p, type) {
    if (C.room) { errorToast(fail('busy')); return; }
    if (window.CaravanRTC) { window.CaravanRTC.request(p, type); return; }   // Ping First + WebRTC (caravan-rtc.js)
    askNotify();
    if (SIM) { simCallNow(p, type); return; }
    var pending = { id: null, host_id: C.me, participant_id: p.id, type: type, call_mode: 'instant', status: 'pending' };
    openRoom(pending, { calling: true, name: p.name });
    api('instant', { participantId: p.id, type: type }).then(function (j) {
      if (!C.room || C.room.call !== pending) { if (j.call) setStatus(j.call.id, 'cancelled').catch(function () {}); return; }   // hung up while it was being set up
      C.room.call = j.call; put(j.call); connect(C.room);
      C.room.ringT = setTimeout(function () {   // nobody answered
        var cur = C.calls[j.call.id]; if (C.room && C.room.call.id === j.call.id && cur && cur.status === 'pending') { setStatus(j.call.id, 'missed').catch(function () {}); roomNote(first(p.name) + ' didn’t answer.', true); }
      }, RING_MS);
    }, function (e) { roomNote(errText(e), true); });
  }

  // ---------- schedule dialog (spec: ScheduleCallModal) ----------
  function openSchedule(p) {
    askNotify(); closeSchedule(); css();
    var d = new Date(Date.now() + 60 * 60 * 1000); d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);   // default: the next half hour, at least an hour out
    var iso = function (x) { return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); };
    var today = new Date(), max = new Date(Date.now() + 89 * 86400000);
    var st = { type: 'video', busy: false };
    var date = el('input', { type: 'date', id: 'cvq-date', required: true, value: iso(d), min: iso(today), max: iso(max) });
    var time = el('input', { type: 'time', id: 'cvq-time', required: true, value: pad(d.getHours()) + ':' + pad(d.getMinutes()) });
    var err = el('p', { class: 'err', role: 'alert' });
    var typeBtns = [['video', 'video', 'Video'], ['audio', 'phone', 'Audio']].map(function (o) {
      return el('button', { type: 'button', 'aria-pressed': String(st.type === o[0]), 'data-t': o[0], onclick: function () { st.type = o[0]; typeBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-t') === st.type)); }); } }, [ic(o[1], 16), o[2]]);
    });
    var submit = el('button', { type: 'submit', class: 'acc', text: 'Schedule call' });
    var form = el('form', { class: 'cvq-modal', 'data-nx-skip': '', novalidate: true, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cvq-sh',
      onsubmit: function (e) {
        e.preventDefault(); if (st.busy) return;
        var at = new Date(date.value + 'T' + time.value);
        if (!date.value || !time.value || isNaN(at)) { err.textContent = 'Pick a date and a time.'; return; }
        if (at.getTime() < Date.now() + 3 * 60 * 1000) { err.textContent = 'Pick a time at least a few minutes from now.'; return; }
        st.busy = true; submit.disabled = true; submit.textContent = 'Scheduling…'; err.textContent = '';
        (SIM ? Promise.resolve({ call: simNew(p.id, 'scheduled', st.type, at.toISOString()) }) : api('schedule', { participantId: p.id, scheduledAt: at.toISOString(), type: st.type })).then(function (j) {
          put(j.call); closeSchedule();
          infoToast(j.call.id, (st.type === 'video' ? 'Video' : 'Audio') + ' call scheduled', when(j.call.scheduled_at) + ' · ' + first(p.name) + ' gets a notification', null);
        }, function (e2) { st.busy = false; submit.disabled = false; submit.textContent = 'Schedule call'; err.textContent = errText(e2); });
      },
      onkeydown: function (e) {
        if (e.key === 'Escape') { e.preventDefault(); closeSchedule(); }
        if (e.key === 'Tab') { var f = [].slice.call(form.querySelectorAll('button:not([disabled]),input')); if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } }
      } }, [
      el('div', { class: 'mh' }, [el('h2', { id: 'cvq-sh', text: 'Schedule a call' }), el('button', { type: 'button', class: 'ghost', text: 'Cancel', onclick: function () { closeSchedule(); } })]),
      el('div', { class: 'who' }, [el('span', { class: 'av', 'aria-hidden': 'true', text: initials(p.name) }), el('div', {}, [el('b', { text: p.name }), el('span', { text: p.school || 'Caravan friend' })])]),
      el('div', { class: 'row2' }, [
        el('label', { for: 'cvq-date' }, [el('span', { text: 'Date' }), date]),
        el('label', { for: 'cvq-time' }, [el('span', { text: 'Time' }), time])]),
      el('p', { class: 'hint', text: 'Times are in your time zone (' + tz() + '). ' + first(p.name) + ' sees it in theirs.' }),
      el('div', { class: 'grp', role: 'group', 'aria-label': 'Call type' }, [el('span', { class: 'lbl', text: 'Type' }), el('div', { class: 'seg' }, typeBtns)]),
      err, submit]);
    var scrim = el('div', { class: 'cvq-scrim', 'data-nx-skip': '', onclick: function () { closeSchedule(); } });
    document.body.appendChild(scrim); document.body.appendChild(form);
    C.sched = { form: form, scrim: scrim, back: document.getElementById('cvq-sched-' + p.id), pid: p.id };
    setTimeout(function () { date.focus(); }, 40);
  }
  function closeSchedule() {
    if (!C.sched) return; var s = C.sched; C.sched = null; s.form.remove(); s.scrim.remove();
    var b = document.getElementById('cvq-sched-' + s.pid); if (b) b.focus();
  }

  // ---------- in-chat cards (spec: DMCallCard) + call history ----------
  function cardsFor(fid) {
    css();
    return Object.keys(C.calls).map(function (k) { return C.calls[k]; })
      .filter(function (c) { return c.id && other(c) === String(fid); })
      .map(function (c) { return { at: c.created_at, node: c.call_mode === 'scheduled' ? card(c) : logRow(c) }; })
      .filter(function (x) { return x.node; })
      .concat(window.CaravanRTC ? window.CaravanRTC.missedFor(fid) : []);   // "Missed sync request from …"
  }
  function logRow(c) {
    if (c.status === 'pending' || c.status === 'active') return el('div', { class: 'cvq-log live' }, [ic(c.type === 'video' ? 'video' : 'phone', 14), kind(c) + (c.status === 'active' ? ' in progress' : ' ringing…')]);
    var mine = c.host_id === C.me, txt;
    if (c.status === 'completed' && c.started_at && c.ended_at) txt = kind(c) + ' · ' + span(Date.parse(c.ended_at) - Date.parse(c.started_at));
    else if (c.status === 'declined') txt = mine ? kind(c) + ' declined' : 'You declined a ' + kind(c).toLowerCase();
    else if (c.status === 'missed' || c.status === 'cancelled') txt = mine ? kind(c) + ' · no answer' : 'Missed ' + kind(c).toLowerCase();
    else txt = kind(c);
    return el('div', { class: 'cvq-log' + (!mine && (c.status === 'missed' || c.status === 'cancelled') ? ' miss' : '') }, [ic(c.type === 'video' ? 'video' : 'phone', 14), txt]);
  }
  function card(c) {
    var mine = c.host_id === C.me;
    var joinB = el('button', { type: 'button', class: 'acc join', id: 'cvq-join-' + c.id, onclick: function () { join(C.calls[c.id] || c); } }, [ic(c.type === 'video' ? 'video' : 'phone', 15), 'Join call']);
    var sure = C.confirm[c.id] && C.confirm[c.id] > Date.now();
    var cancelB = el('button', { type: 'button', class: 'ghost' + (sure ? ' sure' : ''), id: 'cvq-cancel-' + c.id, text: sure ? 'Confirm cancel' : 'Cancel',
      'aria-label': sure ? 'Confirm: cancel this call. ' + first(nameOf(other(c))) + ' will see it’s cancelled.' : 'Cancel this call', onclick: function (e) {
        if (!(C.confirm[c.id] && C.confirm[c.id] > Date.now())) {   // first click arms it for 5 s
          C.confirm[c.id] = Date.now() + 5000; e.currentTarget.textContent = 'Confirm cancel'; e.currentTarget.classList.add('sure');
          var b = e.currentTarget; setTimeout(function () { if (document.contains(b)) { b.textContent = 'Cancel'; b.classList.remove('sure'); } }, 5000); return;
        }
        delete C.confirm[c.id]; setStatus(c.id, 'cancelled').catch(errorToast);
      } });
    var node = el('div', { class: 'cvq-card ' + (mine ? 'me' : 'them'), 'data-call': c.id }, [
      el('div', { class: 'top' }, [ic('cal', 16), el('b', { text: 'Scheduled call' }), el('span', { class: 'badge ' + c.type }, [ic(c.type === 'video' ? 'video' : 'phone', 12), c.type === 'video' ? 'Video' : 'Audio'])]),
      el('div', { class: 'when', text: when(c.scheduled_at) }),
      el('div', { class: 'by', text: mine ? 'You scheduled this' : first(nameOf(c.host_id)) + ' scheduled this' }),
      el('div', { class: 'cd', 'aria-live': 'off' }),
      el('div', { class: 'acts' }, [joinB, cancelB])]);
    refreshCard(node, c);
    return node;
  }
  function refreshCard(node, c) {
    var at = Date.parse(c.scheduled_at), now = Date.now(), cd = node.querySelector('.cd'), jb = node.querySelector('.join'), cb = node.querySelector('[id^=cvq-cancel-]');
    var txt, open = false, live = c.status === 'scheduled' || c.status === 'active', cls = '';
    if (c.status === 'cancelled') { txt = 'Cancelled'; cls = 'off'; }
    else if (c.status === 'completed') { txt = 'Ended'; cls = 'off'; }
    else if (now > at + LATE_MS) { txt = c.started_at ? 'Ended' : 'Missed'; cls = 'off'; live = false; }
    else if (now < at - EARLY_MS) txt = 'Starts in ' + span(at - now) + ' · Join opens 5 min before';
    else if (now < at) { txt = 'Starts in ' + span(at - now); open = true; cls = 'soon'; }
    else { txt = c.status === 'active' ? 'Live now' : 'Started ' + span(now - at) + ' ago'; open = true; cls = 'soon'; }
    if (cd.textContent !== txt) cd.textContent = txt;
    cd.className = 'cd ' + cls;
    jb.hidden = !live; cb.hidden = !(c.status === 'scheduled' && now < at + 15 * 60 * 1000);
    jb.disabled = !open;
    jb.setAttribute('aria-label', open ? 'Join ' + kind(c).toLowerCase() : 'Join ' + kind(c).toLowerCase() + ', opens 5 minutes before ' + when(c.scheduled_at));
  }
  setInterval(function () {   // live countdowns on visible cards
    [].forEach.call(document.querySelectorAll('.cvq-card[data-call]'), function (n) { var c = C.calls[n.getAttribute('data-call')]; if (c) refreshCard(n, c); });
  }, 1000);
  function join(c) {
    if (C.room) { if (C.room.call.id === c.id) { C.room.node.classList.remove('mini'); return; } errorToast(fail('busy')); return; }
    var go = c.status === 'scheduled' && !(c.sim && Date.parse(c.scheduled_at) - Date.now() > EARLY_MS) ? setStatus(c.id, 'active').catch(function () { return c; }) : Promise.resolve(c);
    go.then(function (c2) { openRoom(c2 || c); });
  }

  // ---------- call window (spec: DMCallRoomOverlay) ----------
  function openRoom(c, opt) {
    opt = opt || {}; css(); closeMenu();
    var nm = opt.name || nameOf(other(c)), video = c.type === 'video';
    var R = { sim: !!c.sim, call: c, frame: null, name: nm, me: false, them: false, muted: false, camOff: !video, t0: 0, ending: false, back: document.activeElement };
    var dots = el('span', { class: 'dots', 'aria-hidden': 'true' }, [el('i', { class: 'me', title: 'You' }), el('i', { class: 'them', title: nm })]);
    var status = el('span', { class: 'st', role: 'status', text: opt.calling ? 'Calling ' + first(nm) + '…' : 'Connecting…' });
    var mic = el('button', { type: 'button', class: 'tb', 'aria-pressed': 'false', 'aria-label': 'Mute microphone', title: 'Mute', onclick: function () { if (R.sim) return simToggle(R, 'audio'); if (!R.frame) return; R.frame.setLocalAudio(R.muted); } }, [ic('mic')]);
    var cam = el('button', { type: 'button', class: 'tb', hidden: !video, 'aria-pressed': 'false', 'aria-label': 'Turn camera off', title: 'Camera', onclick: function () { if (R.sim) return simToggle(R, 'video'); if (!R.frame) return; R.frame.setLocalVideo(R.camOff); } }, [ic('video')]);
    var mini = el('button', { type: 'button', class: 'tb', 'aria-label': 'Minimise call window', title: 'Minimise', onclick: function () { var m = R.node.classList.toggle('mini'); mini.replaceChildren(ic(m ? 'max' : 'min')); mini.setAttribute('aria-label', m ? 'Expand call window' : 'Minimise call window'); } }, [ic('min')]);
    var end = el('button', { type: 'button', class: 'end', onclick: function () { leave(); } }, [ic('end', 16), 'End call']);
    var stage = el('div', { class: 'stage' }, [el('div', { class: 'wait' }, [el('span', { class: 'av big pulse', 'aria-hidden': 'true', text: initials(nm) }), el('b', { text: nm }), el('span', { class: 'k', text: kind(c) })])]);
    var node = el('div', { id: 'cvq-room', 'data-nx-skip': '', role: 'dialog', 'aria-modal': 'false', 'aria-label': kind(c) + ' with ' + nm,
      onkeydown: function (e) { if (e.key === 'Escape' && !node.classList.contains('mini')) { e.preventDefault(); mini.click(); } } }, [
      el('div', { class: 'bar' }, [
        el('div', { class: 'who' }, [el('span', { class: 'av', 'aria-hidden': 'true', text: initials(nm) }), el('div', {}, [el('b', { text: nm }), el('span', { class: 'line' }, [dots, status])])]),
        el('div', { class: 'ctl' }, [mic, cam, mini, end])]),
      stage]);
    document.body.appendChild(node);
    R.node = node; R.status = status; R.stage = stage; R.mic = mic; R.cam = cam; R.dots = dots;
    C.room = R;
    if (opt.calling) R.stopRing = ringback();
    setTimeout(function () { end.focus(); }, 60);
    if (c.sim) simConnect(R, opt);
    else if (!opt.calling) connect(R);
    return R;
  }
  function ringback() {   // quiet "ringing" for the caller
    var stopFn = function () {}, iv;
    try {
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return stopFn;
      var ctx = new A();
      var beep = function () { var t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 440; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.05); g.gain.setValueAtTime(0.06, t + 1); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1); o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 1.15); };
      beep(); iv = setInterval(beep, 3000);
      return function () { clearInterval(iv); try { ctx.close(); } catch (e) {} };
    } catch (e) { return stopFn; }
  }
  function loadDaily() {
    if (window.DailyIframe) return Promise.resolve(window.DailyIframe);
    if (loadDaily.p) return loadDaily.p;
    loadDaily.p = new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = DAILY_SRC; s.async = true;
      s.onload = function () { window.DailyIframe ? ok(window.DailyIframe) : no(fail('video_lib')); };
      s.onerror = function () { loadDaily.p = null; no(fail('video_lib')); };
      document.head.appendChild(s);
    });
    return loadDaily.p;
  }
  function connect(R) {
    Promise.all([api('join', { callId: R.call.id }), loadDaily()]).then(function (r) {
      if (C.room !== R || R.ending) return;
      var j = r[0], Daily = r[1];
      var iframe = el('iframe', { title: kind(R.call) + ' with ' + R.name, allow: 'camera; microphone; display-capture; autoplay; fullscreen; speaker-selection' });
      R.stage.appendChild(iframe);
      R.frame = Daily.wrap(iframe, { showLeaveButton: false, showFullscreenButton: false, theme: { colors: { accent: '#C2410C', accentText: '#FFFFFF', background: '#07090E', backgroundAccent: '#111827', baseText: '#E5E7EB', border: '#374151', mainAreaBg: '#07090E', mainAreaBgAccent: '#111827', mainAreaText: '#F9FAFB', supportiveText: '#9CA3AF' } } });
      var upd = function () { participants(R); };
      R.frame.on('joined-meeting', function () { R.me = true; if (!R.stopRing) setRoomStatus(R, 'Waiting for ' + first(R.name) + '…'); upd(); })
        .on('participant-joined', upd).on('participant-updated', upd).on('participant-left', function () { upd(); if (R.them === false && R.t0) roomNote(first(R.name) + ' left the call.', true); })
        .on('left-meeting', function () { finish(R); })
        .on('error', function () { roomNote('The call dropped. Check your connection and try again.', true); });
      return R.frame.join({ url: j.url, token: j.token, startVideoOff: R.call.type !== 'video' });
    }).catch(function (e) { roomNote(errText(e), true); });
  }
  function participants(R) {
    if (!R.frame) return;
    var ps = R.frame.participants() || {}, local = ps.local, others = Object.keys(ps).filter(function (k) { return k !== 'local'; });
    var was = R.them; R.them = others.length > 0;
    if (local) {
      R.muted = !local.audio; R.camOff = !local.video;
      R.mic.setAttribute('aria-pressed', String(R.muted)); R.mic.setAttribute('aria-label', R.muted ? 'Unmute microphone' : 'Mute microphone'); R.mic.replaceChildren(ic(R.muted ? 'micOff' : 'mic'));
      R.cam.setAttribute('aria-pressed', String(R.camOff)); R.cam.setAttribute('aria-label', R.camOff ? 'Turn camera on' : 'Turn camera off'); R.cam.replaceChildren(ic(R.camOff ? 'camOff' : 'video'));
    }
    R.dots.querySelector('.me').classList.toggle('on', !!R.me);
    R.dots.querySelector('.them').classList.toggle('on', R.them);
    if (R.them && !was) {
      if (R.stopRing) { R.stopRing(); R.stopRing = null; }
      clearTimeout(R.ringT); R.t0 = R.t0 || Date.now(); R.node.classList.add('live');
      clearInterval(R.tick); R.tick = setInterval(function () { setRoomStatus(R, 'Connected · ' + span(Date.now() - R.t0)); }, 1000);
      setRoomStatus(R, 'Connected');
    }
  }
  function setRoomStatus(R, t) { if (R.status.textContent !== t) R.status.textContent = t; }
  function roomUpdate(c) {
    var R = C.room; R.call = c;
    if (c.status === 'declined') roomNote(first(R.name) + ' declined the call.', true);
    else if ((c.status === 'cancelled' || c.status === 'missed') && c.host_id !== C.me) roomNote('The call ended.', true);
  }
  function roomNote(t, endSoon) {
    var R = C.room; if (!R) return;
    if (R.stopRing) { R.stopRing(); R.stopRing = null; }
    setRoomStatus(R, t);
    if (endSoon && !R.noteT) R.noteT = setTimeout(function () { leave(); }, 2600);
  }
  function leave() {
    var R = C.room; if (!R || R.ending) return; R.ending = true;
    if (R.frame) { R.frame.leave().catch(function () {}).then(function () { finish(R); }); setTimeout(function () { finish(R); }, 2500); }
    else finish(R);
  }
  function finish(R) {
    if (R.done) return; R.done = true;
    if (R.stopRing) R.stopRing(); clearTimeout(R.ringT); clearTimeout(R.noteT); clearInterval(R.tick);
    try { if (R.frame) R.frame.destroy(); } catch (e) {}
    var c = R.call && R.call.id ? C.calls[R.call.id] || R.call : null;
    if (c) {
      if (c.status === 'active') setStatus(c.id, 'completed').catch(function () {});
      else if (c.status === 'pending' && c.host_id === C.me) setStatus(c.id, 'cancelled').catch(function () {});
    }
    if (R.stream) { try { R.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} }
    R.node.classList.add('out'); setTimeout(function () { R.node.remove(); }, 200);
    if (C.room === R) C.room = null;
    try { if (R.back && document.contains(R.back)) R.back.focus(); } catch (e) {}
  }

  // ---------- claude.ai preview: simulated calls with the sample students ----------
  function presence(id) { try { return (window.CaravanPresence && window.CaravanPresence.state(id)) || 'offline'; } catch (e) { return 'offline'; } }
  function simNew(withId, mode, type, at) {
    var now = new Date().toISOString();
    var c = { id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), sim: true, host_id: C.me, participant_id: String(withId),
      dm_channel_id: [C.me, String(withId)].sort().join(':'), call_mode: mode, type: type, scheduled_at: at || null,
      status: mode === 'instant' ? 'pending' : 'scheduled', created_at: now, started_at: null, ended_at: null, updated: Date.now() };
    put(c); simSave(); return c;
  }
  function simSet(id, status) {
    var c = C.calls[id]; if (!c) return null;
    var n = JSON.parse(JSON.stringify(c)); n.status = status; n.updated = Date.now();
    if (status === 'active' && !n.started_at) n.started_at = new Date().toISOString();
    if (/^(completed|declined|cancelled|missed)$/.test(status)) n.ended_at = new Date().toISOString();
    put(n); simSave(); return n;
  }
  function simCallNow(p, type) {
    var c = simNew(p.id, 'instant', type, null), st = presence(p.id), R = openRoom(c, { calling: true, name: p.name });
    // online: answers in 3-5 s (sometimes declines); away: might answer; offline: no answer (and may ring you back later)
    var r = Math.random(), plan = st === 'online' ? (r < 0.12 ? 'decline' : 'answer') : st === 'idle' ? (r < 0.5 ? 'answer' : 'none') : 'none';
    var wait = plan === 'answer' ? (st === 'online' ? 3000 : 6500) + Math.random() * 2000 : plan === 'decline' ? 4000 : 22000;
    R.simT = setTimeout(function () {
      if (C.room !== R || R.ending) return;
      if (plan === 'answer') { simSet(c.id, 'active'); simJoined(R); return; }
      if (plan === 'decline') { simSet(c.id, 'declined'); return; }   // roomUpdate shows "declined"
      simSet(c.id, 'missed'); roomNote(first(p.name) + ' didn’t answer.', true);
      if (st !== 'offline' || Math.random() < 0.5) setTimeout(function () {   // they ring back
        if (C.room) return;
        var back = simNew(p.id, 'instant', type, null); back.host_id = String(p.id); back.participant_id = C.me; put(back); simSave();
        ringToast(back, p.name, first(p.name) + ' is calling you back…');
      }, 15000 + Math.random() * 10000);
    }, wait);
  }
  function simConnect(R, opt) {
    var c = R.call, nm = R.name, video = c.type === 'video';
    var them = el('div', { class: 'tile them' }, [el('span', { class: 'av big', 'aria-hidden': 'true', text: initials(nm) }), el('b', { text: nm }), el('span', { class: 'bars', 'aria-hidden': 'true' }, [el('i'), el('i'), el('i'), el('i')])]);
    var mine = el('div', { class: 'tile me' }, [el('span', { class: 'av', 'aria-hidden': 'true', text: 'You' }), el('span', { class: 'cap', text: 'You' })]);
    R.stage.appendChild(el('div', { class: 'simgrid' }, [them, mine, el('p', { class: 'simnote', text: 'Sample student: this call is simulated. Calls with real students run on Caravan’s website.' })]));
    R.themTile = them; R.meTile = mine;
    try {   // your own camera / mic, if this browser and page allow it
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) navigator.mediaDevices.getUserMedia({ audio: true, video: video }).then(function (stream) {
        if (R.done) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
        R.stream = stream;
        if (video && stream.getVideoTracks().length) { var v = el('video', { autoplay: true, playsinline: true, 'aria-label': 'Your camera' }); v.muted = true; v.srcObject = stream; mine.insertBefore(v, mine.firstChild); mine.classList.add('cam'); }
        R.camOff = !video; simUi(R);
      }, function () { mine.appendChild(el('span', { class: 'cap2', text: 'Camera and mic aren’t available here' })); });
    } catch (e) {}
    R.me = true; simUi(R);
    if (!opt.calling) R.simT = setTimeout(function () { if (C.room === R && !R.ending) simJoined(R); }, c.call_mode === 'scheduled' && !opt.accepted ? 2500 + Math.random() * 1500 : 600);
    if (!opt.calling) setRoomStatus(R, c.call_mode === 'scheduled' ? 'Waiting for ' + first(nm) + '…' : 'Connecting…');
  }
  function simJoined(R) {
    R.them = true; if (R.stopRing) { R.stopRing(); R.stopRing = null; }
    clearTimeout(R.ringT); R.t0 = R.t0 || Date.now(); R.node.classList.add('live');
    clearInterval(R.tick); R.tick = setInterval(function () { setRoomStatus(R, 'Connected · ' + span(Date.now() - R.t0)); }, 1000);
    setRoomStatus(R, 'Connected'); simUi(R);
    clearInterval(R.talkT); clearTimeout(R.simT); R.talkT = setInterval(function () { if (R.themTile) R.themTile.classList.toggle('talk', Math.random() < 0.55); }, 1400);
  }
  function simToggle(R, kindName) {
    if (kindName === 'audio') R.muted = !R.muted; else R.camOff = !R.camOff;
    if (R.stream) R.stream.getTracks().forEach(function (t) { if (t.kind === kindName) t.enabled = kindName === 'audio' ? !R.muted : !R.camOff; });
    simUi(R);
  }
  function simUi(R) {
    R.mic.setAttribute('aria-pressed', String(R.muted)); R.mic.setAttribute('aria-label', R.muted ? 'Unmute microphone' : 'Mute microphone'); R.mic.replaceChildren(ic(R.muted ? 'micOff' : 'mic'));
    R.cam.setAttribute('aria-pressed', String(R.camOff)); R.cam.setAttribute('aria-label', R.camOff ? 'Turn camera on' : 'Turn camera off'); R.cam.replaceChildren(ic(R.camOff ? 'camOff' : 'video'));
    if (R.meTile) { R.meTile.classList.toggle('camoff', R.camOff); R.meTile.classList.toggle('muted', R.muted); }
    R.dots.querySelector('.me').classList.toggle('on', !!R.me); R.dots.querySelector('.them').classList.toggle('on', !!R.them);
  }
  // saved privately for the viewer (claude.ai database) and in this browser
  function simList() { return Object.keys(C.calls).map(function (k) { return C.calls[k]; }).filter(function (c) { return c.sim; }).sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); }).slice(0, 200); }
  function simSave() {
    clearTimeout(C.simSaveT);
    C.simSaveT = setTimeout(function () {
      var list = simList();
      try { localStorage.setItem('caravan.calls', JSON.stringify(list)); } catch (e) {}
      if (C.simDb) C.simDb.doc.set({ calls: list, updated: new Date().toISOString() }).catch(function () {});
    }, 300);
  }
  function simMerge(list) {
    (list || []).forEach(function (c) { if (c && c.id && c.sim && (!C.calls[c.id] || (c.updated || 0) > (C.calls[c.id].updated || 0))) { C.calls[c.id] = c; remind(c); } });
    if (M().repaint) M().repaint();
  }
  function simBoot() {
    C.me = 'me';
    try { simMerge(JSON.parse(localStorage.getItem('caravan.calls') || '[]')); } catch (e) {}
    if (!window.claude || !window.claude.use) return;
    Promise.all([window.claude.use('db'), window.claude.use('user')]).then(function (r) {
      var db = r[0], user = r[1]; if (!db || !user) return;
      return Promise.resolve(user.id()).then(function (uid) {
        if (!uid) return;
        var doc = db.doc('data/users/' + uid + '/calls'); C.simDb = { doc: doc };
        return doc.get().then(function (snap) { var d = snap && (snap.data ? snap.data() : snap); simMerge(d && d.calls); });
      });
    }).catch(function () {});
  }

  // ---------- styles (Caravan dark palette; light where the drawer is light) ----------
  var CSS = '' +
    '.cvq-hb{display:inline-flex;align-items:center;gap:4px;margin-left:auto}' +
    '#cvc .chead .cvq-hb+.ghost{margin-left:0}' +
    '.cvq-tipwrap{position:relative;display:inline-flex;gap:6px;border-radius:10px}.cvq-tipwrap button:disabled{cursor:not-allowed}.cvq-tipwrap .cvq-callbtn:disabled,.cvq-tipwrap .cvq-schedbtn:disabled{background:#374151!important;color:#D1D5DB!important;border-color:#4B5563!important;opacity:1}' +
    '.cvq-tip{position:absolute;right:0;top:calc(100% + 8px);z-index:20;width:max-content;max-width:240px;padding:8px 10px;border-radius:10px;background:#111827;color:#F3F4F6;border:1px solid #374151;font:500 13px/1.4 Figtree,system-ui,sans-serif;box-shadow:0 10px 24px rgba(0,0,0,.4);opacity:0;visibility:hidden;transition:opacity .12s}' +
    '.cvq-tipwrap:hover .cvq-tip,.cvq-tipwrap:focus .cvq-tip,.cvq-tipwrap:focus-within .cvq-tip{opacity:1;visibility:visible}.cvq-tipwrap:focus-visible{outline:3px solid #FDE68A;outline-offset:2px}' +
    '.cvq-callbtn{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 10px 0 12px;border:0;border-radius:10px;background:#047857;color:#fff;font:600 13.5px var(--fx-body,Figtree,system-ui,sans-serif);cursor:pointer;transition:background-color .16s ease-out,transform .16s ease-out}' +
    '.cvq-callbtn:hover{background:#065F46}.cvq-callbtn:active{transform:translateY(1px)}.cvq-callbtn[aria-expanded=true]{background:#065F46}' +
    '.cvq-callbtn:focus-visible,.cvq-menu button:focus-visible,.cvq-toast button:focus-visible,.cvq-modal :is(button,input):focus-visible,.cvq-card button:focus-visible,#cvq-room button:focus-visible{outline:2px solid #F59E0B;outline-offset:2px}' +
    '@media (max-width:420px){.cvq-callbtn .l{display:none}}' +
    '.cvq-menu{position:fixed;z-index:2147480800;min-width:170px;padding:6px;border-radius:12px;background:#111827;border:1px solid #374151;box-shadow:0 18px 40px -12px rgba(0,0,0,.6);display:flex;flex-direction:column;gap:2px;animation:cvq-pop .14s ease-out both}' +
    '.cvq-menu button{display:flex;align-items:center;gap:10px;min-height:40px;padding:0 12px;border:0;border-radius:8px;background:transparent;color:#F3F4F6;font:600 14px var(--fx-body,Figtree,system-ui,sans-serif);cursor:pointer;text-align:left}.cvq-menu button:hover{background:#1F2937}' +
    '@keyframes cvq-pop{from{opacity:0;transform:translateY(-4px) scale(.98)}}' +
    // toasts
    '#cvq-toasts{position:fixed;z-index:2147481000;top:16px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;gap:10px;width:min(420px,calc(100vw - 32px));pointer-events:none}' +
    '.cvq-toast{pointer-events:auto;display:grid;grid-template-columns:auto 1fr;gap:10px 12px;align-items:center;padding:14px;border-radius:16px;background:#111827;color:#F3F4F6;border:1px solid #374151;box-shadow:0 24px 50px -16px rgba(0,0,0,.7);font:500 14px/1.4 var(--fx-body,Figtree,system-ui,sans-serif);animation:cvq-in .3s cubic-bezier(.2,1.2,.4,1) both}' +
    '.cvq-toast.out{animation:cvq-outk .2s ease-in forwards}@keyframes cvq-in{from{opacity:0;transform:translateY(-14px) scale(.97)}}@keyframes cvq-outk{to{opacity:0;transform:translateY(-10px)}}' +
    '.cvq-toast.ring{border-color:#047857;box-shadow:0 0 0 1px #047857,0 24px 50px -16px rgba(0,0,0,.7)}' +
    '.cvq-toast .tx{display:flex;flex-direction:column;min-width:0}.cvq-toast .tx b{color:#fff;font-size:15px}.cvq-toast .tx span{color:#9CA3AF;font-size:13px}' +
    '.cvq-toast .acts{grid-column:1/-1;display:flex;justify-content:flex-end;gap:8px}' +
    '.cvq-toast .av,.cvq-modal .av,#cvq-room .av{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:#7C2D12;color:#FDE68A;font:700 14px var(--fx-body,Figtree,sans-serif);flex:0 0 auto}' +
    '.av.pulse{box-shadow:0 0 0 0 rgba(52,211,153,.6);animation:cvq-pulse 1.6s ease-out infinite}@keyframes cvq-pulse{70%{box-shadow:0 0 0 12px rgba(52,211,153,0)}100%{box-shadow:0 0 0 0 rgba(52,211,153,0)}}' +
    ':is(.cvq-toast,.cvq-modal,.cvq-card) .acc{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:40px;padding:0 16px;border:0;border-radius:10px;background:#047857;color:#fff;font:600 14px var(--fx-body,Figtree,sans-serif);cursor:pointer}' +
    ':is(.cvq-toast,.cvq-modal,.cvq-card) .acc:hover:not(:disabled){background:#065F46}:is(.cvq-toast,.cvq-modal,.cvq-card) .acc:disabled{background:#374151;color:#9CA3AF;cursor:not-allowed}' +
    '.cvq-toast .dec{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 16px;border:1px solid #7F1D1D;border-radius:10px;background:#450A0A;color:#FCA5A5;font:600 14px var(--fx-body,Figtree,sans-serif);cursor:pointer}.cvq-toast .dec:hover{background:#7F1D1D;color:#fff}' +
    ':is(.cvq-toast,.cvq-modal) .ghost{min-height:40px;padding:0 14px;border:1px solid #374151;border-radius:10px;background:transparent;color:#E5E7EB;font:600 14px var(--fx-body,Figtree,sans-serif);cursor:pointer}:is(.cvq-toast,.cvq-modal) .ghost:hover{background:#1F2937}' +
    // schedule dialog
    '.cvq-scrim{position:fixed;inset:0;z-index:2147480850;background:rgba(7,9,14,.6);animation:cvq-fade .2s ease-out both}@keyframes cvq-fade{from{opacity:0}}' +
    '.cvq-modal{position:fixed;z-index:2147480900;left:50%;top:50%;transform:translate(-50%,-50%);width:min(420px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;box-sizing:border-box;padding:20px;border-radius:18px;background:#111827;color:#F3F4F6;border:1px solid #374151;box-shadow:0 30px 70px -20px rgba(0,0,0,.8);display:flex;flex-direction:column;gap:16px;font:500 14px/1.45 var(--fx-body,Figtree,system-ui,sans-serif);animation:cvq-pop .18s ease-out both}' +
    '.cvq-modal .mh{display:flex;align-items:center;justify-content:space-between}.cvq-modal h2{margin:0;font:600 20px/1.2 var(--font-display,"Bricolage Grotesque",Figtree,sans-serif);color:#fff;letter-spacing:-.01em}' +
    '.cvq-modal .who{display:flex;align-items:center;gap:12px;padding:12px;border-radius:12px;background:#0B1220;border:1px solid #1F2937}.cvq-modal .who div{display:flex;flex-direction:column}.cvq-modal .who b{color:#fff}.cvq-modal .who span{color:#9CA3AF;font-size:13px}' +
    '.cvq-modal .row2{display:grid;grid-template-columns:1fr 1fr;gap:12px}.cvq-modal label{display:flex;flex-direction:column;gap:6px;font-weight:600;color:#E5E7EB}' +
    '.cvq-modal input{height:44px;padding:0 12px;border-radius:10px;border:1px solid #374151;background:#0B1220;color:#F9FAFB;-webkit-text-fill-color:#F9FAFB;font:500 15px var(--fx-body,Figtree,sans-serif);color-scheme:dark;box-sizing:border-box;width:100%}' +
    '.cvq-modal .hint{margin:-6px 0 0;color:#9CA3AF;font-size:12.5px}.cvq-modal .err{margin:0;color:#FCA5A5;font-size:13px}.cvq-modal .err:empty{display:none}' +
    '.cvq-modal .grp{display:flex;flex-direction:column;gap:6px}.cvq-modal .lbl{font-weight:600;color:#E5E7EB}.cvq-modal .seg{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:12px;background:#0B1220;border:1px solid #1F2937}' +
    '.cvq-modal .seg button{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:40px;border:0;border-radius:9px;background:transparent;color:#9CA3AF;font:600 14px var(--fx-body,Figtree,sans-serif);cursor:pointer;transition:background-color .16s,color .16s}' +
    '.cvq-modal .seg button[aria-pressed=true]{background:#1F2937;color:#fff;box-shadow:inset 0 0 0 1px #374151}.cvq-modal button[type=submit]{min-height:46px}' +
    // cards + history in the chat
    '.cvq-card{align-self:center;width:min(100%,320px);box-sizing:border-box;margin:6px 0;padding:12px 14px;border-radius:14px;background:var(--hc-card,#FFFDF9);border:1px solid var(--n-200,#EAE6DF);display:flex;flex-direction:column;gap:4px;font:500 13.5px/1.4 var(--fx-body,Figtree,sans-serif);color:var(--n-800,#1E293B)}' +
    'html[data-tone=dusk] .cvq-card{background:#111827;border-color:#374151;color:#E5E7EB}' +
    '.cvq-card .top{display:flex;align-items:center;gap:8px;color:var(--n-600,#57534E)}html[data-tone=dusk] .cvq-card .top{color:#9CA3AF}.cvq-card .top b{flex:1;font-size:12px;letter-spacing:.06em;text-transform:uppercase}' +
    '.cvq-card .badge{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:700}.cvq-card .badge.video{background:rgba(124,58,237,.14);color:#7C3AED}.cvq-card .badge.audio{background:rgba(4,120,87,.14);color:#047857}' +
    'html[data-tone=dusk] .cvq-card .badge.video{color:#C4B5FD}html[data-tone=dusk] .cvq-card .badge.audio{color:#6EE7B7}' +
    '.cvq-card .when{font-size:16px;font-weight:700;color:inherit}.cvq-card .by{font-size:12.5px;color:var(--n-600,#57534E)}html[data-tone=dusk] .cvq-card .by{color:#9CA3AF}' +
    '.cvq-card .cd{font-size:12.5px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--n-700,#3F443E)}.cvq-card .cd.soon{color:#047857}.cvq-card .cd.off{color:#9CA3AF}html[data-tone=dusk] .cvq-card .cd{color:#D1D5DB}html[data-tone=dusk] .cvq-card .cd.soon{color:#34D399}html[data-tone=dusk] .cvq-card .cd.off{color:#6B7280}' +
    '.cvq-card .acts{display:flex;gap:8px;margin-top:6px}.cvq-card .acts .acc{flex:1;min-height:38px}.cvq-card .acts .ghost{min-height:38px;padding:0 12px;border-radius:10px;border:1px solid var(--n-300,#DDD6CA);background:transparent;color:inherit;font:600 13px var(--fx-body,Figtree,sans-serif);cursor:pointer}' +
    'html[data-tone=dusk] .cvq-card .acts .ghost{border-color:#374151}.cvq-card [hidden]{display:none!important}' +
    '.cvq-card .cd.soon~.acts .acc:not(:disabled){animation:cvq-glow 2s ease-in-out infinite}@keyframes cvq-glow{50%{box-shadow:0 0 0 4px rgba(52,211,153,.25)}}' +
    '.cvq-log{align-self:center;display:inline-flex;align-items:center;gap:6px;margin:4px 0;padding:4px 10px;border-radius:999px;background:var(--n-100,#F4EFE6);color:var(--n-600,#57534E);font:600 12px var(--fx-body,Figtree,sans-serif)}' +
    'html[data-tone=dusk] .cvq-log{background:#1F2937;color:#9CA3AF}.cvq-log.miss{color:#B91C1C}html[data-tone=dusk] .cvq-log.miss{color:#FCA5A5}.cvq-log.live{color:#047857}html[data-tone=dusk] .cvq-log.live{color:#34D399}' +
    // call window
    '#cvq-room{position:fixed;inset:0;z-index:2147481100;display:flex;flex-direction:column;background:#07090E;color:#F3F4F6;font:500 14px/1.4 var(--fx-body,Figtree,system-ui,sans-serif);animation:cvq-fade .2s ease-out both;transition:inset .3s cubic-bezier(.2,.9,.3,1),border-radius .3s}' +
    '#cvq-room.out{animation:cvq-outk .2s ease-in forwards}' +
    '#cvq-room.mini{inset:auto auto 16px 16px;width:min(360px,calc(100vw - 32px));height:270px;border-radius:16px;overflow:hidden;border:1px solid #374151;box-shadow:0 24px 60px -16px rgba(0,0,0,.8)}' +
    '#cvq-room .bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;border-bottom:1px solid #1F2937;background:#0B1220}' +
    '#cvq-room .who{display:flex;align-items:center;gap:10px;min-width:0}#cvq-room .who>div{display:flex;flex-direction:column;min-width:0}#cvq-room .who b{color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '#cvq-room .line{display:flex;align-items:center;gap:8px;color:#9CA3AF;font-size:12.5px}#cvq-room .st{font-variant-numeric:tabular-nums}' +
    '#cvq-room .dots{display:inline-flex;gap:4px}#cvq-room .dots i{width:8px;height:8px;border-radius:50%;background:#374151;transition:background-color .3s}#cvq-room .dots i.on{background:#34D399}' +
    '#cvq-room .ctl{display:flex;align-items:center;gap:6px}#cvq-room .tb{display:grid;place-items:center;width:40px;height:40px;border:1px solid #374151;border-radius:12px;background:#111827;color:#E5E7EB;cursor:pointer;transition:background-color .16s}' +
    '#cvq-room .tb:hover{background:#1F2937}#cvq-room .tb[aria-pressed=true]{background:#7F1D1D;border-color:#991B1B;color:#fff}' +
    '#cvq-room .end{display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 14px;border:0;border-radius:12px;background:#DC2626;color:#fff;font:700 14px var(--fx-body,Figtree,sans-serif);cursor:pointer}#cvq-room .end:hover{background:#B91C1C}' +
    '#cvq-room .stage{position:relative;flex:1;min-height:0}#cvq-room iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:#07090E}' +
    '#cvq-room .wait{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;text-align:center}#cvq-room .wait b{font-size:20px;color:#fff}#cvq-room .wait .k{color:#9CA3AF}' +
    '#cvq-room .av.big{width:96px;height:96px;font-size:30px;margin-bottom:8px}#cvq-room.live .wait{display:none}#cvq-room.mini .av.big{width:56px;height:56px;font-size:18px}' +
    '#cvq-room .who{flex:1}#cvq-room .line{min-width:0}#cvq-room .st{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#cvq-room.mini .bar{padding:8px 10px}#cvq-room.mini .tb{width:36px;height:36px}#cvq-room.mini .end{width:40px;padding:0;justify-content:center;font-size:0;gap:0}#cvq-room.mini .who .av{width:34px;height:34px;font-size:12px}#cvq-room.mini .wait{gap:2px}#cvq-room.mini .wait .k{display:none}@media (max-width:520px){#cvq-room .end{padding:0 10px}#cvq-room .who .line{display:none}}' +
    '#cvq-room .simgrid{position:absolute;inset:0;display:none;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;padding:16px;box-sizing:border-box}#cvq-room.live .simgrid{display:grid}' +
    '#cvq-room .tile{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;border-radius:16px;background:#111827;border:1px solid #1F2937;overflow:hidden;min-height:0}' +
    '#cvq-room .tile b{color:#fff;font-size:16px}#cvq-room .tile.them.talk{border-color:#34D399;box-shadow:inset 0 0 0 2px rgba(52,211,153,.5)}' +
    '#cvq-room .tile .bars{display:flex;align-items:flex-end;gap:3px;height:18px}#cvq-room .tile .bars i{width:4px;height:4px;border-radius:2px;background:#34D399;opacity:.35}' +
    '#cvq-room .tile.talk .bars i{opacity:1;animation:cvq-bar .5s ease-in-out infinite alternate}#cvq-room .tile.talk .bars i:nth-child(2){animation-delay:.12s}#cvq-room .tile.talk .bars i:nth-child(3){animation-delay:.24s}#cvq-room .tile.talk .bars i:nth-child(4){animation-delay:.08s}' +
    '@keyframes cvq-bar{to{height:18px}}' +
    '#cvq-room .tile.me video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1)}#cvq-room .tile.me.cam:not(.camoff) .av{display:none}#cvq-room .tile.me.camoff video{display:none}' +
    '#cvq-room .tile .cap{position:absolute;left:10px;bottom:10px;padding:2px 8px;border-radius:999px;background:rgba(7,9,14,.7);color:#E5E7EB;font-size:12px;font-weight:600}#cvq-room .tile.me.muted .cap::after{content:" · muted";color:#FCA5A5}' +
    '#cvq-room .tile .cap2{color:#9CA3AF;font-size:12px;text-align:center;padding:0 12px}' +
    '#cvq-room .simnote{grid-column:1/-1;margin:0;text-align:center;color:#9CA3AF;font-size:12.5px}' +
    '@media (max-width:640px){#cvq-room .simgrid{grid-template-columns:1fr;grid-template-rows:2fr 1fr auto}}#cvq-room.mini .simgrid{grid-template-columns:1fr;padding:8px;gap:8px}#cvq-room.mini .tile.me,#cvq-room.mini .simnote{display:none}' +
    '.cvq-card .acts .ghost.sure{border-color:#B91C1C!important;color:#B91C1C}html[data-tone=dusk] .cvq-card .acts .ghost.sure{color:#FCA5A5;border-color:#7F1D1D!important}' +
    '@media (prefers-reduced-motion:reduce){.cvq-toast,.cvq-menu,.cvq-modal,#cvq-room,.cvq-scrim{animation:none!important;transition:none!important}.av.pulse,.cvq-card .acc{animation:none!important}}';
  function css() { if (!document.getElementById('cvq-css')) document.head.appendChild(el('style', { id: 'cvq-css', text: CSS })); }

  window.CaravanCalls = { headerButtons: headerButtons, cardsFor: cardsFor, callNow: callNow, schedule: openSchedule, join: join, refresh: start };
  function boot() {
    if (SIM) { simBoot(); return; }
    var tries = 0, t = setInterval(function () {   // CaravanAuth connects to Supabase a moment after load
      var c = sb(); if (c && c.auth) { clearInterval(t); start(); try { c.auth.onAuthStateChange(function () { start(); }); } catch (e) {} } else if (++tries > 60) clearInterval(t);
    }, 500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
