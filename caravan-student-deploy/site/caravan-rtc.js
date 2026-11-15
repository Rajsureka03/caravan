/* Caravan: 1:1 audio/video calls with the "Ping First" protocol and WebRTC (Nov 10, 2026).
   Replaces instant Daily.co calls in Messages (caravan-calls.js → CaravanRTC.request). Scheduled calls keep their own flow.

   Ping First (no cold calls):
     1. Only between connected students. Not connected → the Call button is disabled with
        "You must be connected with this student to initiate a call."
     2. The recipient's status is checked first: Focus Mode / Do Not Disturb → no request, the caller sees
        "<Name> is currently in Focus Mode. Send a direct message instead."; offline → "…is offline…".
        Available or In a meeting → a Sync Request is sent.
     3. The caller may add a topic (optional, under 10 words). The request lives 45 seconds.
     4. The recipient gets a small banner (never full screen, never a ringtone, no "urgent" option):
        "<Caller> requested a quick 1:1 sync", the topic, a 45-second timer bar and
        Join Now (ACCEPT_CALL) · Give me 2 mins (DELAY_CALL, 120 s) · Reply in Text (OPEN_TEXT) · Busy (DECLINE_CALL).
     5. No action in 45 s → EXPIRED for both: the caller sees "<Name> didn't answer. Leave a message?"; the recipient's banner
        disappears quietly and the chat keeps one line: "Missed sync request from <Caller>". Nothing else is created.
   Data contract (website: public.sync_requests, supabase/migrations/20261110_sync_requests.sql), e.g.
     { request_id, scope: "ONE_TO_ONE", caller_id, recipient_id, topic, ttl_seconds: 45, allow_emergency_override: false, actions: [...] }
   Call: WebRTC peer-to-peer. Signaling (offer / answer / ice-candidate / bye) over Supabase Realtime broadcast on
   "rtc:<request id>". STUN by default; TURN relays from the Worker (/api/rtc/ice) when Cloudflare TURN keys are set.
   Hang-up, the other side leaving, or leaving the page stops every camera/mic/screen track and closes the connection.
   claude.ai preview: sample students answer like their chat replies (simulated; your own camera/mic is real).
   All text is set with textContent; the only innerHTML is fixed icon markup in this file. */
(function () {
  'use strict';
  var WEBSITE = window.CARAVAN_WEBSITE === true;
  var TTL = 45, DELAY = 120;
  var STATUS_KEY = 'caravan.rtc.status', MISSED_KEY = 'caravan.rtc.missed';
  var STUN = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
  var STATUSES = [['available', 'Available', 'Friends can send you a sync request.'], ['meeting', 'In a meeting', 'Requests still reach you, quietly.'], ['focus', 'Focus Mode', 'No sync requests. Friends are asked to message you instead.']];
  var R = { me: null, ch: null, out: null, inc: {}, call: null, hb: 0, ice: null, missed: [] };

  // ---------- tiny DOM helpers ----------
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (k === 'text') e.textContent = v;
      else if (k === 'value') e.value = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  var ICO = {   // fixed markup only
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>',
    micoff: '<path d="M2 2l20 20M9 9v3a3 3 0 0 0 5.1 2.1M15 9.3V5a3 3 0 0 0-5.9-.7"/><path d="M17 16.9A7 7 0 0 1 5 12v-2M19 10v2c0 .8-.1 1.5-.4 2.2M12 19v3"/>',
    cam: '<path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/>',
    camoff: '<path d="M2 2l20 20M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2M9.7 5H14a2 2 0 0 1 2 2v3.3l1 1L23 7v10"/>',
    screen: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4M9 10l3-3 3 3M12 7v6"/>',
    end: '<path d="M10.7 13.3a16 16 0 0 0 3.4 2.6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3" transform="rotate(135 12 12)"/>',
    min: '<path d="M5 12h14"/>', max: '<path d="M4 14v6h6M20 10V4h-6M14 10l6-6M4 20l6-6"/>', phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>'
  };
  function ic(name, size) { var s = el('span', { class: 'ic', 'aria-hidden': 'true' }); s.innerHTML = '<svg width="' + (size || 18) + '" height="' + (size || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICO[name] + '</svg>'; return s; }
  function first(n) { return String(n || '').split(' ')[0] || 'They'; }
  function initials(n) { return String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join('') || '?'; }
  function sb() { return window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function words(t) { return String(t || '').trim().split(/\s+/).filter(Boolean).length; }
  function rid() { return 'sync_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function openText(p) { try { if (WEBSITE && window.CaravanMessages && window.CaravanMessages.open) window.CaravanMessages.open({ id: p.id, first_name: first(p.name), last_name: '', school: p.school || '' }); else if (window.CaravanDM) window.CaravanDM.open({ id: p.id, name: p.name, school: p.school || '' }); } catch (e) {} }
  function announce(t) { var a = document.getElementById('cvr-live'); if (!a) { a = el('div', { id: 'cvr-live', class: 'cvr-sr', 'aria-live': 'polite', role: 'status' }); document.body.appendChild(a); } a.textContent = ''; setTimeout(function () { a.textContent = t; }, 30); }

  // ---------- the request object (the protocol's JSON contract) ----------
  function syncRequest(o) {
    return { request_id: o.id || rid(), scope: 'ONE_TO_ONE', caller_id: o.caller, recipient_id: o.recipient, topic: o.topic || '', media: o.media === 'video' ? 'video' : 'audio',
      ttl_seconds: TTL, allow_emergency_override: false, status: o.status || 'pending', created_at: o.created || new Date().toISOString(),
      actions: [{ label: 'Join Now', action: 'ACCEPT_CALL' }, { label: 'Give me 2 mins', action: 'DELAY_CALL', delay_seconds: DELAY }, { label: 'Reply in Text', action: 'OPEN_TEXT' }, { label: 'Busy', action: 'DECLINE_CALL' }] };
  }

  // ---------- my availability ----------
  function myStatus() { try { var s = localStorage.getItem(STATUS_KEY); return ['available', 'meeting', 'focus'].indexOf(s) >= 0 ? s : 'available'; } catch (e) { return 'available'; } }
  function setMyStatus(s) {
    try { localStorage.setItem(STATUS_KEY, s); } catch (e) {}
    heartbeat(); paintStatus();
    if (s === 'focus') Object.keys(R.inc).forEach(function (k) { dropBanner(k); });   // focus mode silences pending banners too
    announce('Status: ' + STATUSES.filter(function (x) { return x[0] === s; })[0][1]);
  }
  function heartbeat() {
    var c = sb(); if (!WEBSITE || !c || !R.me) return;   // also from background tabs: a hidden Caravan tab is still reachable
    var me = R.me;
    c.rpc('rtc_heartbeat', { p_status: myStatus() }).then(function (r) {
      if (!r.error) return;
      // Nov 11, 2026: a 401 means this tab's sign-in is no longer valid (signed out elsewhere, or switched account).
      // Refresh it once; if that fails, re-read the session so the heartbeat stops or restarts as the right person.
      if (r.status === 401 || /JWT|expired/i.test(r.error.message || '')) {
        if (R.me !== me) return;
        Promise.resolve(c.auth.refreshSession ? c.auth.refreshSession() : null).then(function (x) { if (!x || x.error || !x.data || !x.data.session) startRealtime(); }).catch(startRealtime);
        return;
      }
      if (!/rtc_heartbeat|schema cache/.test(r.error.message || '')) console.error('Caravan calls error (heartbeat):', r.error);
    });
  }
  function statusControl() {   // a small select, placed in the Messages drawer by caravan-chat.js
    var s = el('select', { class: 'cvr-status', 'aria-label': 'Your call availability', onchange: function (e) { setMyStatus(e.target.value); } },
      STATUSES.map(function (x) { var o = el('option', { value: x[0], text: (x[0] === 'focus' ? '🔕 ' : x[0] === 'meeting' ? '🗓️ ' : '🟢 ') + x[1] }); if (myStatus() === x[0]) o.selected = true; return o; }));
    s.title = STATUSES.filter(function (x) { return x[0] === myStatus(); })[0][2];
    return s;
  }
  function paintStatus() { [].forEach.call(document.querySelectorAll('select.cvr-status'), function (s) { s.value = myStatus(); s.title = STATUSES.filter(function (x) { return x[0] === s.value; })[0][2]; }); }

  // ---------- is this person someone I'm connected with? ----------
  function connected(p) {
    if (!p || p.id == null) return false;
    if (WEBSITE) return !!(window.CaravanConnect && window.CaravanConnect.status && window.CaravanConnect.status(String(p.id)) === 'friends');
    try { return (window.CaravanSampleFriends ? window.CaravanSampleFriends() : []).some(function (f) { return String(f.id) === String(p.id); }); } catch (e) { return false; }
  }
  var NOT_CONNECTED = 'You must be connected with this student to initiate a call.';

  // ---------- peer status (website: server; preview: simulated like chat presence) ----------
  function peerStatus(p) {
    if (WEBSITE) {
      return sb().rpc('rtc_peer_status', { p_with: p.id }).then(function (r) { if (r.error) throw r.error; return r.data; });
    }
    var pr = window.CaravanPresence ? window.CaravanPresence.state(p.id) : 'online';
    if (hash('focus:' + p.id) % 5 === 0 && pr !== 'offline') return Promise.resolve('focus');   // one in five sample friends keeps Focus Mode on
    return Promise.resolve(pr === 'online' ? 'available' : pr === 'idle' ? 'meeting' : 'offline');
  }

  // Nov 11, 2026: the server's answer, cached ~20 s, so the chat header can show it beside the online dot. The dot is
  // Realtime presence (the browser's word); this is the heartbeat the call check actually uses. When they disagree the
  // person sees why before pressing Call.
  var PS = {};
  function callStatus(p) {
    if (!WEBSITE || !R.me || !p || p.id == null || !connected(p)) return null;
    var k = String(p.id), e = PS[k];
    if (!e || (!e.busy && Date.now() - e.at > 20000)) {
      var prev = e ? e.st : null, me = R.me;
      e = PS[k] = { st: prev, at: Date.now(), busy: true };
      peerStatus(p).then(function (st) {
        e.busy = false; e.at = Date.now(); if (R.me !== me) return;
        if (e.st !== st) { e.st = st; try { if (window.CaravanMessages && window.CaravanMessages.repaint) window.CaravanMessages.repaint(); } catch (x) {} }
      }, function () { e.busy = false; e.at = Date.now(); });
    }
    return e.st;
  }
  function offlineText(p) {
    var on = window.CaravanPresence && window.CaravanPresence.online(p.id);
    return on ? first(p.name) + ' shows as online, but their Caravan isn’t answering calls right now (their tab may be closed or signed out). Send a direct message instead.'
              : first(p.name) + ' is offline right now. Send a direct message instead.';
  }

  // ---------- caller: compose → wait → result ----------
  function panelHost() { var h = document.getElementById('cvr-host'); if (!h) { h = el('div', { id: 'cvr-host', 'data-nx-skip': '' }); document.body.appendChild(h); } return h; }
  function closeOut() { if (!R.out) return; clearInterval(R.out.tick); clearTimeout(R.out.sim); if (R.out.node) R.out.node.remove(); R.out = null; }
  function outPanel(p, kids, cls) {
    if (R.out && R.out.node) R.out.node.remove();
    var node = el('section', { class: 'cvr-panel ' + (cls || ''), role: 'dialog', 'aria-modal': 'false', 'aria-label': 'Sync request to ' + p.name }, kids);
    panelHost().appendChild(node); R.out = Object.assign(R.out || {}, { node: node, p: p });
    return node;
  }
  function request(p, media) {
    css();
    if (R.call) { toast('You’re already on a call.'); return; }
    if (!connected(p)) { toast(NOT_CONNECTED); return; }
    closeOut(); R.out = { p: p, media: media };
    outPanel(p, [el('b', { text: 'Checking if ' + first(p.name) + ' is free…' })]);
    peerStatus(p).then(function (st) {
      if (WEBSITE) PS[String(p.id)] = { st: st, at: Date.now(), busy: false };
      if (!R.out || R.out.p !== p) return;
      if (st === 'focus') return result(p, first(p.name) + ' is currently in Focus Mode. Send a direct message instead.', 'focus');
      if (st === 'offline') return result(p, offlineText(p), 'offline');
      compose(p, media, st);
    }).catch(function (e) {
      var m = (e && e.message) || '';
      console.error('Caravan calls error (status):', e);
      result(p, /not_friends/.test(m) ? NOT_CONNECTED : /rtc_peer_status|schema cache/.test(m) ? 'Calls aren’t set up in Caravan’s database yet. Send a message instead.' : 'Couldn’t check if ' + first(p.name) + ' is free. Try again.', 'error');
    });
  }
  function compose(p, media, st) {
    var topic = el('input', { type: 'text', class: 'cvr-topic', maxlength: '80', placeholder: 'Topic (optional, under 10 words)', 'aria-describedby': 'cvr-topic-h', autocomplete: 'off' });
    var err = el('p', { class: 'cvr-err', role: 'alert', hidden: true });
    var go = function () {
      var t = topic.value.trim();
      if (words(t) >= 10) { err.textContent = 'Keep the topic under 10 words.'; err.hidden = false; topic.focus(); return; }
      send(p, media, t);
    };
    topic.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    outPanel(p, [
      el('div', { class: 'cvr-ph' }, [el('span', { class: 'cvr-av', 'aria-hidden': 'true', text: initials(p.name) }), el('div', null, [el('b', { text: 'Quick 1:1 ' + (media === 'video' ? 'video' : 'audio') + ' sync with ' + first(p.name) }),
        el('small', { text: st === 'meeting' ? first(p.name) + ' is in a meeting, so they may answer later.' : first(p.name) + ' is available.' })])]),
      topic, el('small', { id: 'cvr-topic-h', class: 'cvr-hint', text: 'They’ll see a small request for 45 seconds, never a ringing call. They can join, ask for 2 minutes, reply in text, or say they’re busy.' }), err,
      el('div', { class: 'cvr-acts' }, [el('button', { type: 'button', class: 'cvr-ghost', text: 'Cancel', onclick: closeOut }), el('button', { type: 'button', class: 'cvr-go', text: 'Send sync request', onclick: go })])]);
    topic.focus();
  }
  function send(p, media, topic) {
    var started = Date.now(), bar = el('i'), left = el('span', { class: 'cvr-left', text: TTL + 's' });
    var cancel = el('button', { type: 'button', class: 'cvr-ghost', text: 'Cancel', onclick: function () { if (R.out && R.out.id && WEBSITE) sb().rpc('close_sync_request', { p_id: R.out.id, p_status: 'cancelled' }).then(function () {}); closeOut(); announce('Sync request cancelled.'); } });
    outPanel(p, [el('div', { class: 'cvr-ph' }, [el('span', { class: 'cvr-av', 'aria-hidden': 'true', text: initials(p.name) }), el('div', null, [el('b', { text: 'Waiting for ' + first(p.name) + '…' }), el('small', { text: topic ? '“' + topic + '”' : 'No topic' })])]),
      el('div', { class: 'cvr-bar', role: 'progressbar', 'aria-label': 'Time left for ' + first(p.name) + ' to respond', 'aria-valuemin': '0', 'aria-valuemax': String(TTL), 'aria-valuenow': String(TTL) }, [bar]), left,
      el('div', { class: 'cvr-acts' }, [cancel])], 'wait');
    var out = R.out; out.media = media; out.topic = topic;
    out.tick = setInterval(function () {
      var s = Math.max(0, TTL - (Date.now() - started) / 1000);
      bar.style.width = (s / TTL * 100) + '%'; left.textContent = Math.ceil(s) + 's';
      var pb = bar.parentNode; if (pb) pb.setAttribute('aria-valuenow', String(Math.ceil(s)));
      if (s <= 0) { clearInterval(out.tick); if (R.out === out && !out.done) expireOut(p, out); }
    }, 250);
    announce('Sync request sent to ' + first(p.name) + '.');
    if (WEBSITE) {
      sb().rpc('create_sync_request', { p_with: p.id, p_topic: topic || null, p_media: media }).then(function (r) {
        if (R.out !== out) { if (r.data && r.data.id) sb().rpc('close_sync_request', { p_id: r.data.id, p_status: 'cancelled' }).then(function () {}); return; }
        if (r.error) throw r.error;
        out.id = r.data.id; out.req = syncRequest({ id: r.data.id, caller: R.me, recipient: p.id, topic: topic, media: media });
        out.sig = rtSignal(out.id, p.id);   // listen early, so the recipient's "ready" isn't missed
      }).catch(function (e) {
        var m = (e && e.message) || ''; console.error('Caravan calls error (create sync request):', e);
        if (R.out !== out) return;
        clearInterval(out.tick);
        result(p, /focus_mode/.test(m) ? first(p.name) + ' is currently in Focus Mode. Send a direct message instead.' : /offline/.test(m) ? offlineText(p)
          : /already_pending/.test(m) ? 'You already have a request waiting for ' + first(p.name) + '.' : /too_many/.test(m) ? 'You’ve sent a lot of sync requests this hour. Send a message instead.'
          : /not_friends/.test(m) ? NOT_CONNECTED : /create_sync_request|schema cache/.test(m) ? 'Calls aren’t set up in Caravan’s database yet. Send a message instead.' : 'Couldn’t send the request. Try again.', 'error');
      });
    } else simRespond(p, out);
  }
  function onCallerUpdate(row) {   // website: the recipient answered
    var out = R.out; if (!out || out.id !== row.id || out.done) return;
    handleAnswer(out.p, out, row.status);
  }
  function handleAnswer(p, out, status) {
    out.done = true; clearInterval(out.tick);
    if (status === 'accepted') { var sig = out.sig; out.sig = null; closeOut(); startCall({ id: out.id, peer: p, media: out.media, role: 'caller', sig: sig, topic: out.topic }); return; }
    if (out.sig) { out.sig.close(); out.sig = null; }
    if (status === 'delayed') return delayed(p, out);
    if (status === 'texted') { closeOut(); openText(p); announce(first(p.name) + ' replied in text.'); return; }
    if (status === 'declined') { if (!WEBSITE && Math.random() < 0.5) simPingBack(p); return result(p, first(p.name) + ' is busy right now. Try again later or send a message.', 'busy'); }
    if (status === 'expired') return expireOut(p, out);
  }
  function expireOut(p, out) {
    out.done = true; clearInterval(out.tick);
    if (out.sig) { out.sig.close(); out.sig = null; }
    if (WEBSITE && out.id) sb().rpc('close_sync_request', { p_id: out.id, p_status: 'expired' }).then(function () {});
    if (!WEBSITE && Math.random() < 0.5) simPingBack(p);
    result(p, first(p.name) + ' didn’t answer. Leave a message?', 'expired');
  }
  function delayed(p, out) {
    var until = Date.now() + DELAY * 1000, left = el('b', { class: 'cvr-count' }), again = el('button', { type: 'button', class: 'cvr-go', text: 'Ping again', disabled: true, onclick: function () { closeOut(); request(p, out.media); } });
    outPanel(p, [el('div', { class: 'cvr-ph' }, [el('span', { class: 'cvr-av', 'aria-hidden': 'true', text: initials(p.name) }), el('div', null, [el('b', { text: first(p.name) + ' asked for 2 minutes' }), el('small', { text: 'You can ping again when the timer ends.' })])]),
      left, el('div', { class: 'cvr-acts' }, [el('button', { type: 'button', class: 'cvr-ghost', text: 'Close', onclick: closeOut }), again])], 'delay');
    announce(first(p.name) + ' asked for 2 minutes.');
    var o = R.out; o.tick = setInterval(function () {
      var s = Math.max(0, Math.ceil((until - Date.now()) / 1000)); left.textContent = Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2);
      if (!s) { clearInterval(o.tick); again.disabled = false; left.textContent = first(p.name) + ' should be ready now.'; announce(first(p.name) + ' should be ready now.'); }
    }, 500);
  }
  function result(p, text, kind) {
    outPanel(p, [el('p', { class: 'cvr-msg', role: 'status', text: text }),
      el('div', { class: 'cvr-acts' }, [el('button', { type: 'button', class: 'cvr-ghost', text: 'Close', onclick: closeOut }),
        kind === 'focus' || kind === 'offline' || kind === 'expired' || kind === 'busy' ? el('button', { type: 'button', class: 'cvr-go', text: kind === 'expired' ? 'Leave a message' : 'Send a message', onclick: function () { closeOut(); openText(p); } }) : null])], 'result');
    var b = R.out.node.querySelector('.cvr-go,.cvr-ghost'); if (b) b.focus();
  }

  // ---------- recipient: the quiet banner ----------
  function bannerHost() { var h = document.getElementById('cvr-banners'); if (!h) { h = el('div', { id: 'cvr-banners', 'data-nx-skip': '', 'aria-live': 'polite' }); document.body.appendChild(h); } return h; }
  function showBanner(req, caller) {
    css();
    if (myStatus() === 'focus' || R.inc[req.request_id]) return;   // focus mode: nothing shows (the server refuses these anyway)
    var started = new Date(req.created_at).getTime() || Date.now(), bar = el('i');
    var act = function (a) { return function () { respond(req, caller, a); }; };
    var node = el('section', { class: 'cvr-banner', role: 'region', 'aria-label': 'Sync request from ' + caller.name }, [
      el('div', { class: 'cvr-ph' }, [el('span', { class: 'cvr-av', 'aria-hidden': 'true', text: initials(caller.name) }), el('div', null, [
        el('b', { text: caller.name + ' requested a quick 1:1 sync' }),
        el('span', { class: 'cvr-tag', text: req.topic ? req.topic : 'No topic' }), el('small', { text: req.media === 'video' ? 'Video call' : 'Audio call' })])]),
      el('div', { class: 'cvr-bar', 'aria-hidden': 'true' }, [bar]),
      el('div', { class: 'cvr-acts four' }, [
        el('button', { type: 'button', class: 'cvr-go', text: 'Join Now', onclick: act('ACCEPT_CALL') }),
        el('button', { type: 'button', class: 'cvr-ghost', text: 'Give me 2 mins', onclick: act('DELAY_CALL') }),
        el('button', { type: 'button', class: 'cvr-ghost', text: 'Reply in Text', onclick: act('OPEN_TEXT') }),
        el('button', { type: 'button', class: 'cvr-ghost', text: 'Busy', onclick: act('DECLINE_CALL') })])]);
    bannerHost().appendChild(node);
    var b = { node: node, req: req, caller: caller };
    b.tick = setInterval(function () {
      var s = Math.max(0, TTL - (Date.now() - started) / 1000); bar.style.width = (s / TTL * 100) + '%';
      if (s <= 0) { expireIn(req, caller); }
    }, 250);
    R.inc[req.request_id] = b;
    announce(caller.name + ' requested a quick 1:1 sync' + (req.topic ? ': ' + req.topic : '') + '.');
  }
  function dropBanner(id) { var b = R.inc[id]; if (!b) return; clearInterval(b.tick); b.node.remove(); delete R.inc[id]; }
  function expireIn(req, caller) {   // quietly: the banner goes, one line stays in the chat
    if (!R.inc[req.request_id]) return;
    dropBanner(req.request_id);
    addMissed({ id: req.request_id, from: String(caller.id), name: caller.name, at: new Date().toISOString() });
    if (WEBSITE) sb().rpc('close_sync_request', { p_id: req.request_id, p_status: 'expired' }).then(function () {});
  }
  function respond(req, caller, action) {
    var b = R.inc[req.request_id]; if (!b) return;
    dropBanner(req.request_id);
    if (action === 'OPEN_TEXT') openText(caller);
    if (!WEBSITE) { if (req.sim) req.sim(action); return; }
    sb().rpc('respond_sync_request', { p_id: req.request_id, p_action: action }).then(function (r) {
      if (r.error) throw r.error;
      if (action === 'ACCEPT_CALL') startCall({ id: req.request_id, peer: caller, media: req.media, role: 'callee', sig: rtSignal(req.request_id, caller.id) });
      if (action === 'DELAY_CALL') announce(first(caller.name) + ' will see that you need 2 minutes.');
    }).catch(function (e) {
      console.error('Caravan calls error (respond):', e);
      toast(/expired|not_pending/.test((e && e.message) || '') ? 'That request already ended.' : 'Couldn’t answer the request. Try again.');
    });
  }
  // missed requests: one line in the chat with that person ("Missed sync request from …")
  function loadMissed() { try { R.missed = JSON.parse(localStorage.getItem(MISSED_KEY) || '[]') || []; } catch (e) { R.missed = []; } }
  function addMissed(m) {
    if (R.missed.some(function (x) { return x.id === m.id; })) return;
    R.missed = R.missed.concat([m]).slice(-100); try { localStorage.setItem(MISSED_KEY, JSON.stringify(R.missed)); } catch (e) {}
    try { if (window.CaravanMessages && window.CaravanMessages.repaint) window.CaravanMessages.repaint(); } catch (e) {}
  }
  function missedFor(fid) {
    return R.missed.filter(function (m) { return m.from === String(fid); }).map(function (m) {
      return { at: m.at, node: el('div', { class: 'cvr-missed', role: 'note', text: 'Missed sync request from ' + m.name + ' · ' + new Date(m.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) }) };
    });
  }

  // ---------- website: realtime ----------
  function startRealtime() {
    if (!WEBSITE) return;
    var c = sb(); if (!c || !c.auth) return;
    c.auth.getSession().then(function (r) {
      var uid = r && r.data && r.data.session ? r.data.session.user.id : null;
      if (uid === R.me) return;
      if (R.ch) { try { c.removeChannel(R.ch); } catch (e) {} R.ch = null; }
      // Nov 11, 2026: signed out or switched account: stop the old heartbeat and drop the old person's requests and call
      clearInterval(R.hb); R.hb = 0; PS = {};
      if (R.me) {
        closeOut(); Object.keys(R.inc).forEach(dropBanner);
        if (R.call && R.call.peer) { try { R.call.peer.hangup('local'); } catch (e) {} }
      }
      R.me = uid; if (!uid) return;
      heartbeat(); clearInterval(R.hb); R.hb = setInterval(heartbeat, 30000);
      // requests that are still live when the page opens
      c.from('sync_requests').select('*').eq('recipient_id', uid).eq('status', 'pending').gt('expires_at', new Date().toISOString()).then(function (q) { (q.data || []).forEach(incomingRow); });
      c.from('sync_requests').select('id,caller_id,created_at').eq('recipient_id', uid).eq('status', 'expired').order('created_at', { ascending: false }).limit(50).then(function (q) {
        (q.data || []).forEach(function (x) { addMissed({ id: x.id, from: x.caller_id, name: nameOf(x.caller_id), at: x.created_at }); });
      });
      R.ch = c.channel('caravan-sync:' + uid)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'sync_requests', filter: 'recipient_id=eq.' + uid }, function (p) { incomingRow(p.new); })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sync_requests', filter: 'recipient_id=eq.' + uid }, function (p) { if (p.new.status !== 'pending' && R.inc[p.new.id] && p.new.status !== 'expired') dropBanner(p.new.id); if (p.new.status === 'cancelled') dropBanner(p.new.id); })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sync_requests', filter: 'caller_id=eq.' + uid }, function (p) { onCallerUpdate(p.new); })
        .subscribe(function (s) { if (s === 'CHANNEL_ERROR') console.error('Caravan calls error: realtime channel failed'); });
    });
  }
  function nameOf(id) { try { var p = window.CaravanMessages && window.CaravanMessages.person && window.CaravanMessages.person(id); return (p && p.name) || 'a friend'; } catch (e) { return 'a friend'; } }
  function incomingRow(row) {
    if (!row || row.status !== 'pending' || new Date(row.expires_at).getTime() < Date.now()) return;
    showBanner(syncRequest({ id: row.id, caller: row.caller_id, recipient: row.recipient_id, topic: row.topic, media: row.media, created: row.created_at }), { id: row.caller_id, name: nameOf(row.caller_id) });
  }
  // signaling on "rtc:<request id>" (Supabase Realtime broadcast)
  function rtSignal(id, peerId) {
    var c = sb(), handlers = [], queue = [], ready = false;
    var ch = c.channel('rtc:' + id, { config: { broadcast: { self: false, ack: false } } })
      .on('broadcast', { event: 'sig' }, function (m) { var d = m.payload || {}; if (d.to !== R.me || d.from !== String(peerId)) return; handlers.forEach(function (h) { h(d); }); })
      .subscribe(function (s) { if (s === 'SUBSCRIBED') { ready = true; queue.splice(0).forEach(function (x) { ch.send(x); }); } if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') console.error('Caravan calls error: signaling channel', s); });
    return {
      send: function (d) { var x = { type: 'broadcast', event: 'sig', payload: Object.assign({ from: R.me, to: String(peerId) }, d) }; if (ready) ch.send(x); else queue.push(x); },
      on: function (h) { handlers.push(h); },
      close: function () { try { c.removeChannel(ch); } catch (e) {} handlers = []; }
    };
  }
  function iceServers() {
    if (R.ice) return Promise.resolve(R.ice);
    if (!WEBSITE) return Promise.resolve(STUN);
    var c = sb();
    return (c ? c.auth.getSession().then(function (r) { return r && r.data && r.data.session ? r.data.session.access_token : ''; }) : Promise.resolve(''))
      .then(function (t) { return fetch('/api/rtc/ice', { cache: 'no-store', headers: t ? { authorization: 'Bearer ' + t } : {} }); }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { R.ice = (j && j.iceServers && j.iceServers.length) ? j.iceServers : STUN; return R.ice; }, function () { return STUN; });
  }

  // ---------- WebRTC engine (1:1). signal = { send(obj), on(fn), close() } ----------
  function Peer(opts) {
    var self = this, pc = null, mic = null, cam = null, screen = null, pend = [], closed = false, vSender = null, aSender = null, timers = [];
    self.local = new MediaStream(); self.remote = new MediaStream(); self.micOn = true; self.camOn = opts.media === 'video'; self.sharing = false;
    var emit = function (k, v) { try { (opts['on' + k] || function () {})(v); } catch (e) { console.error(e); } };
    function getMic() { return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false }).then(function (s) { mic = s.getAudioTracks()[0]; self.local.addTrack(mic); return mic; }); }
    function getCam() { return navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false }).then(function (s) { cam = s.getVideoTracks()[0]; self.local.addTrack(cam); return cam; }); }
    function setup(ice) {
      pc = new RTCPeerConnection({ iceServers: ice });
      pc.onicecandidate = function (e) { if (e.candidate) opts.signal.send({ t: 'ice', c: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); };
      pc.ontrack = function (e) { if (self.remote.getTracks().indexOf(e.track) < 0) self.remote.addTrack(e.track); e.track.onunmute = function () { emit('Remote', self.remote); }; emit('Remote', self.remote); };
      pc.onconnectionstatechange = function () {
        var s = pc.connectionState; emit('State', s);
        if (s === 'disconnected') timers.push(setTimeout(function () { if (pc && pc.connectionState === 'disconnected') self.hangup('lost'); }, 12000));
        if (s === 'failed') self.hangup('failed');
      };
    }
    function addRemoteIce(c) { if (pc && pc.remoteDescription && pc.remoteDescription.type) pc.addIceCandidate(c).catch(function (e) { console.error('Caravan calls error (ICE):', e); }); else pend.push(c); }
    function flushIce() { pend.splice(0).forEach(addRemoteIce); }
    opts.signal.on(function (d) {
      if (closed) return;
      if (d.t === 'ready' && opts.role === 'caller' && !self.offered) { self.offered = true; ready.then(makeOffer); }
      else if (d.t === 'offer' && opts.role === 'callee' && !self.answered) { self.answered = true; ready.then(function () { return answer(d.sdp); }); }
      else if (d.t === 'answer' && opts.role === 'caller') pc.setRemoteDescription(d.sdp).then(flushIce).catch(function (e) { console.error('Caravan calls error (answer):', e); self.hangup('failed'); });
      else if (d.t === 'ice') addRemoteIce(d.c);
      else if (d.t === 'media') emit('PeerMedia', d);
      else if (d.t === 'bye') self.hangup('remote');
    });
    function makeOffer() {
      var at = pc.addTransceiver('audio', { direction: 'sendrecv' }), vt = pc.addTransceiver('video', { direction: 'sendrecv' });
      aSender = at.sender; vSender = vt.sender;
      return Promise.all([aSender.replaceTrack(mic || null), vSender.replaceTrack(cam || null)])
        .then(function () { return pc.createOffer(); }).then(function (o) { return pc.setLocalDescription(o); })
        .then(function () { opts.signal.send({ t: 'offer', sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); })
        .catch(function (e) { console.error('Caravan calls error (offer):', e); self.hangup('failed'); });
    }
    function answer(sdp) {
      return pc.setRemoteDescription(sdp).then(function () {
        pc.getTransceivers().forEach(function (t) {
          var k = t.receiver && t.receiver.track && t.receiver.track.kind; t.direction = 'sendrecv';
          if (k === 'audio') aSender = t.sender; if (k === 'video') vSender = t.sender;
        });
        return Promise.all([aSender ? aSender.replaceTrack(mic || null) : null, vSender ? vSender.replaceTrack(cam || null) : null]);
      }).then(function () { return pc.createAnswer(); }).then(function (a) { return pc.setLocalDescription(a); })
        .then(function () { opts.signal.send({ t: 'answer', sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); flushIce(); })
        .catch(function (e) { console.error('Caravan calls error (answer):', e); self.hangup('failed'); });
    }
    // media first (a denied camera falls back to audio; a denied mic still lets you join and listen)
    var ready = getMic().catch(function (e) { console.error('Caravan calls: microphone unavailable', e); self.micOn = false; emit('Notice', 'Your microphone isn’t available, so the other person can’t hear you.'); })
      .then(function () { return self.camOn ? getCam().catch(function (e) { console.error('Caravan calls: camera unavailable', e); self.camOn = false; emit('Notice', 'Your camera isn’t available, so this is an audio call.'); }) : null; })
      .then(function () { emit('Local', self.local); return opts.iceServers || iceServers(); })
      .then(function (ice) { if (closed) throw new Error('closed'); setup(ice); emit('State', 'connecting'); });
    if (opts.role === 'callee') { var n = 0, ping = function () { if (closed || self.answered || n++ > 10) return; opts.signal.send({ t: 'ready' }); timers.push(setTimeout(ping, 1500)); }; ready.then(ping); }
    function shareState() { opts.signal.send({ t: 'media', mic: self.micOn, cam: self.camOn || self.sharing, screen: self.sharing }); }
    self.toggleMic = function () { if (!mic) return Promise.resolve(false); self.micOn = !self.micOn; mic.enabled = self.micOn; shareState(); return Promise.resolve(self.micOn); };
    self.toggleCam = function () {
      if (self.camOn) {   // off: stop the camera (its light goes off) and send nothing
        self.camOn = false; if (cam) { cam.stop(); self.local.removeTrack(cam); cam = null; }
        var p = !self.sharing && vSender ? vSender.replaceTrack(null) : Promise.resolve();
        return p.then(function () { shareState(); emit('Local', self.local); return false; });
      }
      return getCam().then(function (t) { self.camOn = true; return (!self.sharing && vSender ? vSender.replaceTrack(t) : null); })
        .then(function () { shareState(); emit('Local', self.local); return true; });
    };
    self.toggleScreen = function () {
      if (self.sharing) return stopShare();
      if (!navigator.mediaDevices.getDisplayMedia) return Promise.reject(new Error('no_screen_share'));
      return navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }).then(function (s) {
        screen = s.getVideoTracks()[0]; self.sharing = true;
        screen.onended = function () { if (self.sharing) stopShare(); };
        return vSender ? vSender.replaceTrack(screen) : null;
      }).then(function () { shareState(); emit('Local', self.local); return true; });
    };
    function stopShare() {
      self.sharing = false; if (screen) { screen.onended = null; screen.stop(); screen = null; }
      return (vSender ? vSender.replaceTrack(self.camOn ? cam : null) : Promise.resolve()).then(function () { shareState(); emit('Local', self.local); return false; });
    }
    self.screenTrack = function () { return screen; };
    self.hangup = function (why) {   // every exit goes through here: tracks stopped, connection closed, signaling closed
      if (closed) return; closed = true;
      timers.forEach(clearTimeout);
      if (why !== 'remote') try { opts.signal.send({ t: 'bye' }); } catch (e) {}
      [mic, cam, screen].forEach(function (t) { if (t) try { t.stop(); } catch (e) {} });
      self.local.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
      if (pc) { try { pc.getSenders().forEach(function (s) { if (s.track) s.track.stop(); }); } catch (e) {} try { pc.close(); } catch (e) {} }
      setTimeout(function () { try { opts.signal.close(); } catch (e) {} }, 300);   // let "bye" go out first
      mic = cam = screen = null; pc = null;
      emit('End', why || 'local');
    };
    self.pc = function () { return pc; };
  }

  // ---------- the call window (floating, dockable) ----------
  function startCall(o) {
    css();
    if (R.call) return;
    var p = o.peer, video = o.media === 'video';
    var remoteV = el('video', { class: 'cvr-rv', autoplay: true, playsinline: true }), localV = el('video', { class: 'cvr-lv', autoplay: true, playsinline: true, muted: true });
    localV.muted = true;
    var who = el('div', { class: 'cvr-who' }, [el('span', { class: 'cvr-av big', 'aria-hidden': 'true', text: initials(p.name) }), el('b', { text: p.name })]);
    var stateT = el('span', { class: 'cvr-state', role: 'status', text: 'Connecting…' }), clock = el('span', { class: 'cvr-clock', 'aria-label': 'Call length', text: '0:00' });
    var note = el('p', { class: 'cvr-note', role: 'status', hidden: true });
    var btn = function (cls, label, icon, fn) { return el('button', { type: 'button', class: 'cvr-ctl ' + cls, 'aria-label': label, title: label, onclick: fn }, [ic(icon, 20)]); };
    var micB = btn('', 'Mute microphone', 'mic', function () { peer.toggleMic().then(paintCtl); });
    var camB = btn('', video ? 'Turn camera off' : 'Turn camera on', video ? 'cam' : 'camoff', function () { camB.disabled = true; peer.toggleCam().then(paintCtl, function (e) { console.error(e); say('Couldn’t turn on your camera.'); }).then(function () { camB.disabled = false; }); });
    var scrB = btn('', 'Share your screen', 'screen', function () { peer.toggleScreen().then(paintCtl, function (e) { if (e && e.name !== 'NotAllowedError') { console.error(e); say('Screen sharing isn’t available here.'); } }); });
    var endB = btn('end', 'End call', 'end', function () { peer.hangup('local'); });
    var minB = el('button', { type: 'button', class: 'cvr-ico', 'aria-label': 'Minimise call window', title: 'Minimise', onclick: function () { win.classList.toggle('docked'); var d = win.classList.contains('docked'); minB.setAttribute('aria-label', d ? 'Expand call window' : 'Minimise call window'); minB.replaceChildren(ic(d ? 'max' : 'min', 16)); } }, [ic('min', 16)]);
    var bar = el('div', { class: 'cvr-top' }, [el('span', { class: 'cvr-title' }, [el('b', { text: (video ? 'Video' : 'Audio') + ' sync · ' + first(p.name) }), stateT, clock]), minB]);
    var stage = el('div', { class: 'cvr-stage' }, [remoteV, who, localV]);
    var win = el('section', { id: 'cvr-call', class: 'cvr-call', role: 'dialog', 'aria-modal': 'false', 'aria-label': 'Call with ' + p.name, 'data-nx-skip': '' },
      [bar, stage, note, el('div', { class: 'cvr-ctls', role: 'toolbar', 'aria-label': 'Call controls' }, [micB, camB, scrB, endB])]);
    document.body.appendChild(win);
    drag(win, bar);
    function say(t) { note.textContent = t; note.hidden = !t; }
    var t0 = 0, tick = setInterval(function () { if (!t0) return; var s = Math.floor((Date.now() - t0) / 1000); clock.textContent = Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }, 1000);
    function paintCtl() {
      micB.setAttribute('aria-pressed', String(!peer.micOn)); micB.setAttribute('aria-label', peer.micOn ? 'Mute microphone' : 'Unmute microphone'); micB.replaceChildren(ic(peer.micOn ? 'mic' : 'micoff', 20)); micB.title = micB.getAttribute('aria-label');
      camB.setAttribute('aria-pressed', String(!peer.camOn)); camB.setAttribute('aria-label', peer.camOn ? 'Turn camera off' : 'Turn camera on'); camB.replaceChildren(ic(peer.camOn ? 'cam' : 'camoff', 20)); camB.title = camB.getAttribute('aria-label');
      scrB.setAttribute('aria-pressed', String(peer.sharing)); scrB.setAttribute('aria-label', peer.sharing ? 'Stop sharing your screen' : 'Share your screen'); scrB.title = scrB.getAttribute('aria-label');
      localV.hidden = !(peer.camOn || peer.sharing);
      if (peer.sharing && peer.screenTrack()) localV.srcObject = new MediaStream([peer.screenTrack()]); else localV.srcObject = peer.local;
    }
    var peer, sim = !WEBSITE;
    var common = {
      onLocal: function () { paintCtl(); },
      onRemote: function (s) { remoteV.srcObject = s; var hasV = s.getVideoTracks().some(function (t) { return t.readyState === 'live' && !t.muted; }); who.hidden = hasV; },
      onPeerMedia: function (d) { who.hidden = !d.cam; },
      onState: function (s) { stateT.textContent = s === 'connected' ? 'Connected' : s === 'connecting' || s === 'new' ? 'Connecting…' : s === 'disconnected' ? 'Reconnecting…' : s === 'failed' ? 'Connection failed' : s; if (s === 'connected' && !t0) { t0 = Date.now(); announce('Connected with ' + first(p.name) + '.'); } },
      onNotice: say,
      onEnd: function (why) {
        clearInterval(tick); window.removeEventListener('pagehide', bye); window.removeEventListener('beforeunload', bye);
        [remoteV, localV].forEach(function (v) { try { v.pause(); v.srcObject = null; } catch (e) {} });
        win.remove(); R.call = null;
        if (WEBSITE && o.id) sb().rpc('close_sync_request', { p_id: o.id, p_status: 'ended' }).then(function () {});
        toast(why === 'remote' ? first(p.name) + ' ended the call.' : why === 'failed' ? 'The call couldn’t connect. It may be your network; try again or send a message.' : why === 'lost' ? 'The connection dropped.' : 'Call ended.');
      }
    };
    if (sim) peer = simPeer(o, common);
    else peer = new Peer(Object.assign({ media: o.media, role: o.role, signal: o.sig }, common));
    R.call = { peer: peer, win: win, id: o.id };
    var bye = function () { if (R.call && R.call.peer) R.call.peer.hangup('local'); };
    window.addEventListener('pagehide', bye); window.addEventListener('beforeunload', bye);
    endB.focus();
  }
  function drag(win, handle) {   // move the window by its title bar (mouse or touch); keyboard users can dock it with the button
    var sx, sy, ox, oy, on = false;
    handle.addEventListener('pointerdown', function (e) { if (e.target.closest('button') || win.classList.contains('docked')) return; on = true; sx = e.clientX; sy = e.clientY; var r = win.getBoundingClientRect(); ox = r.left; oy = r.top; handle.setPointerCapture(e.pointerId); });
    handle.addEventListener('pointermove', function (e) { if (!on) return; var x = Math.max(8, Math.min(innerWidth - win.offsetWidth - 8, ox + e.clientX - sx)), y = Math.max(8, Math.min(innerHeight - 60, oy + e.clientY - sy)); win.style.left = x + 'px'; win.style.top = y + 'px'; win.style.right = 'auto'; win.style.bottom = 'auto'; });
    handle.addEventListener('pointerup', function () { on = false; });
  }

  // ---------- claude.ai preview: sample students ----------
  function simRespond(p, out) {
    var st = window.CaravanPresence ? window.CaravanPresence.state(p.id) : 'online', r = (hash(p.id + ':' + Math.floor(Date.now() / 60000)) % 100) / 100;
    var plan = st === 'online' ? (r < 0.6 ? 'accepted' : r < 0.75 ? 'delayed' : r < 0.85 ? 'texted' : r < 0.93 ? 'declined' : 'none') : (r < 0.35 ? 'accepted' : r < 0.55 ? 'delayed' : 'none');
    out.id = rid();
    if (plan === 'none') return;   // the 45-second timer expires it
    out.sim = setTimeout(function () { if (R.out === out && !out.done) { if (plan === 'texted') { try { window.CaravanDM.post({ id: p.id, name: p.name, school: p.school }, 'Can’t talk right now, what’s up?', { quiet: true }); } catch (e) {} } handleAnswer(p, out, plan); } }, 2500 + r * 4000);
  }
  function simPeer(o, cb) {   // your real camera/mic; the sample student is a picture (there's no one on the other end)
    var self = { micOn: true, camOn: o.media === 'video', sharing: false, local: new MediaStream() }, cam = null, mic = null, screen = null, closed = false;
    var getCam = function () { return navigator.mediaDevices.getUserMedia({ video: true }).then(function (s) { cam = s.getVideoTracks()[0]; self.local.addTrack(cam); }); };
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) { mic = s.getAudioTracks()[0]; self.local.addTrack(mic); }, function () { self.micOn = false; })
      .then(function () { return self.camOn ? getCam().catch(function () { self.camOn = false; cb.onNotice('Your camera isn’t available, so this is an audio call.'); }) : null; })
      .then(function () { if (closed) { self.hangup('local'); return; } cb.onLocal(self.local); cb.onState('connecting'); setTimeout(function () { if (!closed) { cb.onState('connected'); cb.onNotice('Preview: ' + first(o.peer.name) + ' is a sample student, so there’s no one on the other end. Your camera and microphone are real.'); } }, 1200); });
    self.toggleMic = function () { self.micOn = !self.micOn; if (mic) mic.enabled = self.micOn; return Promise.resolve(); };
    self.toggleCam = function () { if (self.camOn) { self.camOn = false; if (cam) { cam.stop(); self.local.removeTrack(cam); cam = null; } return Promise.resolve(cb.onLocal(self.local)); } return getCam().then(function () { self.camOn = true; cb.onLocal(self.local); }); };
    self.toggleScreen = function () {
      if (self.sharing) { self.sharing = false; if (screen) { screen.stop(); screen = null; } cb.onLocal(self.local); return Promise.resolve(); }
      return navigator.mediaDevices.getDisplayMedia({ video: true }).then(function (s) { screen = s.getVideoTracks()[0]; self.sharing = true; screen.onended = function () { self.sharing = false; screen = null; cb.onLocal(self.local); }; cb.onLocal(self.local); });
    };
    self.screenTrack = function () { return screen; };
    self.hangup = function (why) { if (closed) return; closed = true; [mic, cam, screen].forEach(function (t) { if (t) t.stop(); }); self.local.getTracks().forEach(function (t) { t.stop(); }); cb.onEnd(why); };
    return self;
  }
  function simPingBack(p, ms, topic, media) {   // after a missed or declined request, a sample friend sometimes pings you back
    setTimeout(function () {
      if (R.call || myStatus() === 'focus') return;
      var req = syncRequest({ caller: String(p.id), recipient: 'me', topic: topic != null ? topic : 'Sorry I missed you', media: media || 'audio' });
      req.sim = function (action) {
        if (action === 'ACCEPT_CALL') startCall({ id: req.request_id, peer: p, media: req.media, role: 'callee' });
      };
      showBanner(req, p);
    }, ms != null ? ms : 20000 + Math.random() * 15000);
  }

  // ---------- toast + styles ----------
  function toast(t) {
    css(); var h = panelHost(), n = el('div', { class: 'cvr-toast', role: 'status', text: t }); h.appendChild(n);
    setTimeout(function () { n.remove(); }, 5000);
  }
  // Contrast (dark panels #111827): text #F3F4F6 16:1, muted #9CA3AF 6.9:1; primary #FDE68A on #07090E text 15.9:1; end button white on #B91C1C 6.5:1.
  var CSS = '' +
    '.cvr-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}' +
    '#cvr-host,#cvr-banners{position:fixed;right:16px;top:88px;z-index:2147481500;display:flex;flex-direction:column;gap:10px;width:min(380px,calc(100vw - 32px));pointer-events:none}' +
    '#cvr-host>*,#cvr-banners>*{pointer-events:auto}#cvr-banners{top:auto;bottom:24px}' +
    '.cvr-panel,.cvr-banner,.cvr-toast{box-sizing:border-box;padding:14px;border-radius:16px;background:#111827;color:#F3F4F6;border:1px solid #374151;box-shadow:0 18px 50px -12px rgba(0,0,0,.55);font:400 14px/1.45 Figtree,system-ui,sans-serif;display:flex;flex-direction:column;gap:10px;animation:cvr-in .2s ease-out both}' +
    '@keyframes cvr-in{from{opacity:0;transform:translateY(6px)}}' +
    '.cvr-ph{display:flex;gap:10px;align-items:flex-start}.cvr-ph>div{display:flex;flex-direction:column;gap:3px;min-width:0}.cvr-ph b{font-size:15px;color:#fff}.cvr-ph small,.cvr-hint{color:#9CA3AF;font-size:12.5px}' +
    '.cvr-av{flex:0 0 38px;width:38px;height:38px;border-radius:50%;display:grid;place-items:center;background:#FDE68A;color:#07090E;font-weight:800;font-size:14px}.cvr-av.big{width:84px;height:84px;flex-basis:84px;font-size:30px}' +
    '.cvr-tag{align-self:flex-start;padding:2px 9px;border-radius:999px;background:#1F2937;border:1px solid #4B5563;color:#E5E7EB;font-size:12.5px;font-weight:600}' +
    '.cvr-topic{font:inherit;font-size:14.5px;padding:10px 12px;border-radius:10px;border:1px solid #4B5563;background:#0B1220;color:#F3F4F6}.cvr-topic::placeholder{color:#9CA3AF}' +
    '.cvr-err{margin:0;padding:6px 10px;border-radius:8px;background:#450A0A;color:#FECACA;font-size:13px}.cvr-msg{margin:0;font-size:15px;color:#F3F4F6}' +
    '.cvr-bar{height:6px;border-radius:999px;background:#1F2937;overflow:hidden}.cvr-bar i{display:block;height:100%;width:100%;background:#FDE68A;transition:width .25s linear}.cvr-left{font-size:12.5px;color:#9CA3AF}' +
    '.cvr-count{font-size:22px;color:#fff;font-variant-numeric:tabular-nums}' +
    '.cvr-acts{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}.cvr-acts.four{display:grid;grid-template-columns:1fr 1fr;gap:6px}' +
    '.cvr-go,.cvr-ghost{min-height:40px;padding:0 14px;border-radius:999px;font:700 14px/1 Figtree,system-ui,sans-serif;cursor:pointer}.cvr-go{border:0;background:#FDE68A;color:#07090E}.cvr-go:disabled{opacity:.55;cursor:default}' +
    '.cvr-ghost{border:1px solid #4B5563;background:transparent;color:#F3F4F6}.cvr-ghost:hover{background:#1F2937}' +
    '.cvr-panel :focus-visible,.cvr-banner :focus-visible,.cvr-call :focus-visible{outline:3px solid #FDE68A;outline-offset:2px}' +
    '.cvr-toast{flex-direction:row;font-size:14px}' +
    '.cvr-missed{align-self:center;margin:4px 0;padding:3px 10px;border-radius:999px;background:rgba(148,163,184,.14);color:inherit;font-size:12.5px;opacity:.9}' +
    'select.cvr-status{min-height:32px;padding:0 8px;border-radius:999px;border:1px solid currentColor;background:transparent;color:inherit;font:600 12.5px Figtree,system-ui,sans-serif;max-width:150px}' +
    /* call window */
    '.cvr-call{position:fixed;right:16px;bottom:16px;z-index:2147481600;width:min(420px,calc(100vw - 32px));border-radius:18px;overflow:hidden;background:#07090E;color:#F3F4F6;border:1px solid #374151;box-shadow:0 24px 60px -12px rgba(0,0,0,.7);font:400 14px/1.4 Figtree,system-ui,sans-serif;display:flex;flex-direction:column}' +
    '.cvr-top{display:flex;align-items:center;gap:8px;padding:8px 8px 8px 12px;background:#111827;cursor:grab;touch-action:none}.cvr-title{flex:1;display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;min-width:0}.cvr-title b{font-size:14px}' +
    '.cvr-state{font-size:12.5px;color:#9CA3AF}.cvr-clock{font-size:12.5px;color:#D1D5DB;font-variant-numeric:tabular-nums}' +
    '.cvr-ico{width:32px;height:32px;border-radius:8px;border:0;background:transparent;color:#F3F4F6;cursor:pointer;display:grid;place-items:center}.cvr-ico:hover{background:#1F2937}' +
    '.cvr-stage{position:relative;aspect-ratio:16/10;background:#0B1220}.cvr-rv{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#0B1220}' +
    '.cvr-who{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:#0B1220}.cvr-who[hidden]{display:none}' +
    '.cvr-lv{position:absolute;right:10px;bottom:10px;width:30%;max-width:132px;aspect-ratio:4/3;object-fit:cover;border-radius:10px;border:2px solid #fff;background:#111827;transform:scaleX(-1)}.cvr-lv[hidden]{display:none}' +
    '.cvr-note{margin:0;padding:8px 12px;background:#1F2937;color:#E5E7EB;font-size:13px}' +
    '.cvr-ctls{display:flex;justify-content:center;gap:10px;padding:10px}.cvr-ctl{width:48px;height:48px;border-radius:50%;border:0;background:#1F2937;color:#F3F4F6;cursor:pointer;display:grid;place-items:center}' +
    '.cvr-ctl:hover{background:#374151}.cvr-ctl[aria-pressed=true]{background:#F3F4F6;color:#07090E}.cvr-ctl.end{background:#B91C1C;color:#fff}.cvr-ctl.end:hover{background:#991B1B}.cvr-ctl:disabled{opacity:.5}' +
    '.cvr-call.docked{width:260px}.cvr-call.docked .cvr-stage{aspect-ratio:auto;height:0}.cvr-call.docked .cvr-ctls{padding:6px;gap:6px}.cvr-call.docked .cvr-ctl{width:38px;height:38px}' +
    '@media (max-width:640px){#cvr-host{top:72px}#cvr-banners{bottom:84px}.cvr-call{left:8px;right:8px;width:auto;bottom:84px}}' +
    '@media (prefers-reduced-motion:reduce){.cvr-panel,.cvr-banner,.cvr-toast{animation:none}.cvr-bar i{transition:none}}';
  function css() { if (!document.getElementById('cvr-css')) document.head.appendChild(el('style', { id: 'cvr-css', text: CSS })); }

  // ---------- boot ----------
  function boot() {
    loadMissed(); css();
    startRealtime(); setTimeout(startRealtime, 3000);
    try { if (window.CaravanAuth && window.CaravanAuth.onChange) window.CaravanAuth.onChange(startRealtime); } catch (e) {}
    document.addEventListener('visibilitychange', function () { if (!document.hidden) heartbeat(); });
  }
  window.CaravanRTC = {
    request: request, connected: connected, callStatus: callStatus, NOT_CONNECTED: NOT_CONNECTED, statusControl: statusControl, myStatus: myStatus, setStatus: setMyStatus,
    missedFor: missedFor, Peer: Peer, syncRequest: syncRequest,
    _simPingBack: simPingBack, _showBanner: showBanner, _state: function () { return { out: R.out && { done: !!R.out.done, id: R.out.id }, banners: Object.keys(R.inc), call: !!R.call }; }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
