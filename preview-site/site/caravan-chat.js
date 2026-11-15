/* Caravan: Messages with "Active now" (Nov 8, 2026). One slide-over drawer from the header replaces the old right-hand
   "My Messages" rail (caravan-messages.js) and the sample-student pop-up (caravan-dm.js); both APIs live on here:
   window.CaravanMessages { open, show, close, isOpen, refresh, postBody, eventBody, parseEvent, plain } and
   window.CaravanDM { open, post, threads }, so everything that opened a chat before opens this drawer.
   Layout: header (title, Online now / All messages toggle, search) -> Active now strip -> list view, or the chat view
   (header with live status, message stream with typing indicator, toolbar: emoji, photo, code, send).
   Presence:
   - Website, signed in: Supabase Realtime presence on channel "caravan-presence" (no database change). Each tab tracks
     { name, school, page, state: online|idle, at }; idle after 2 minutes without input or when the tab is hidden.
     Typing: broadcast on "dm:<idA>:<idB>". Messages: messages.sql RPCs (friends only), polled every 5 s in a chat.
   - claude.ai preview: sample students with simulated presence that changes every 40 s, replies that are simulated and
     labelled as such, chats saved to the viewer's private store (data/users/<id>/dms) like before.
   All text is set with textContent; message text is split into text / link / code nodes, never parsed as HTML. */
(function () {
  'use strict';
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
  function svg(paths, size) { var s = el('span', { class: 'ic', 'aria-hidden': 'true' }); s.innerHTML = '<svg width="' + (size || 18) + '" height="' + (size || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg>'; return s; }   // fixed markup only
  var IC = { msg: '<path d="M4 5h16v11H9l-5 4z"/>', back: '<path d="M15 6l-6 6 6 6"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>',
    smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.5c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2M9 9.8h.01M15 9.8h.01"/>', image: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-8 8"/>',
    code: '<path d="M9 8l-4 4 4 4M15 8l4 4-4 4"/>', send: '<path d="M5 12h13M13 6l6 6-6 6"/>', user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6"/>' };

  var WEBSITE = window.CARAVAN_WEBSITE === true;
  var S = { open: false, view: 'list', filter: 'online', q: '', people: [], convs: [], active: null, msgs: [], draft: '', loading: true,
    sbIn: false, me: null, err: '', sending: false, typing: {}, emoji: false, banner: '', threads: {}, poll: null, presence: {}, lastSeen: {} };

  // ---------- helpers ----------
  function sb() { return window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); }
  function nm(x) { return ((x.first_name || '') + ' ' + (x.last_name || '')).trim() || x.name || 'Caravan student'; }
  function first(n) { return String(n || '').split(' ')[0] || n; }
  function initials(n) { return String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join('') || '?'; }
  function ago(t) {
    if (!t) return ''; var d = (Date.now() - (typeof t === 'number' ? t : Date.parse(t))) / 6e4;
    if (d < 1) return 'just now'; if (d < 60) return Math.floor(d) + 'm ago'; if (d < 1440) return Math.floor(d / 60) + 'h ago';
    return new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
  }
  function clock(t) { return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
  function dayLabel(t) { var d = new Date(t), n = new Date(); var k = function (x) { return x.toDateString(); }; if (k(d) === k(n)) return 'Today'; n.setDate(n.getDate() - 1); if (k(d) === k(n)) return 'Yesterday'; return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }); }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function page() { var c = document.querySelector('header nav button[aria-current="page"]'); return c ? c.textContent.replace('▾', '').trim() : 'Caravan'; }
  function friendlyErr(m) {
    m = m || '';
    return /not_friends/.test(m) ? 'You can only message students you’re connected with.' : /too_many/.test(m) ? 'You’ve sent a lot of messages today. Try again tomorrow.'
      : /too_long/.test(m) ? 'That message is too long (2,000 characters max).' : /schema cache|send_message|conversation/.test(m) ? 'Messages aren’t set up in Caravan’s database yet.'
      : 'Couldn’t reach Caravan. Check your connection and try again.';
  }

  // ---------- shared cards (events from Events, posts from the Feed) ----------
  var EV_TAG = '[[caravan-event]]', POST_TAG = '[[caravan-post]]', IMG_TAG = '[[caravan-img]]';
  function cut(v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }
  function eventBody(ev, note) {
    var e = { id: cut(String(ev.id || ''), 80), title: cut(ev.title, 200) || 'Event', start: cut(ev.start, 40), end: cut(ev.end || '', 40), tz: cut(ev.tz, 60),
      venue: cut(ev.venue, 150), city: cut(ev.city, 80), online: !!ev.online, host: cut(ev.host, 150), url: /^https:\/\//i.test(ev.url || '') ? cut(ev.url, 500) : '' };
    return EV_TAG + JSON.stringify({ v: 1, ev: e, note: cut(String(note || '').trim(), 300) });
  }
  function parseEvent(b) { if (typeof b !== 'string' || b.indexOf(EV_TAG) !== 0) return null; try { var o = JSON.parse(b.slice(EV_TAG.length)); return o && o.ev && o.ev.title ? o : null; } catch (e) { return null; } }
  function postBody(it, note) {
    var x = { url: /^https:\/\//i.test(it.url || '') ? cut(it.url, 500) : '', title: cut(it.title, 200) || 'A post', source: cut(it.source || '', 120), kind: cut(it.kind || '', 20) };
    return POST_TAG + JSON.stringify({ v: 1, post: x, note: cut(String(note || '').trim(), 300) });
  }
  function parsePost(b) { if (typeof b !== 'string' || b.indexOf(POST_TAG) !== 0) return null; try { var o = JSON.parse(b.slice(POST_TAG.length)); return o && o.post && o.post.title ? o : null; } catch (e) { return null; } }
  function plain(b) {
    var dl = window.CaravanDeal && window.CaravanDeal.plain(b); if (dl) return dl;   // Marketplace deal cards (caravan-market-deal.js)
    var o = parseEvent(b); if (o) return 'Shared an event: ' + o.ev.title;
    var p = parsePost(b); if (p) return 'Shared: ' + p.post.title;
    var mt = window.CaravanMeetup && window.CaravanMeetup.parse(b); if (mt) return 'Meetup idea: ' + (mt.kind === 'event' ? mt.title : mt.place);
    if (typeof b === 'string' && b.indexOf(IMG_TAG) === 0) return 'Sent a photo';
    return String(b || '').replace(/```[\s\S]*?```/g, '[code]');
  }

  // ---------- people + presence ----------
  // A person: { id, name, school, role, real }. Presence: { state: online|idle|offline, page, at }.
  function samplePeople() {
    var list = (window.CaravanSampleStudents && window.CaravanSampleStudents()) || [];
    return list.map(function (s) { return { id: String(s.id), name: s.name, school: s.school || '', role: s.type === 'current' ? 'Current student' : 'Incoming student', real: false }; });
  }
  var PAGES = ['Community', 'Feed', 'Events', 'Job board', 'Academics', 'Marketplace', 'Ask Caravan'];
  function simPresence(id) {   // the preview: about a third online, some idle; changes every 40 s so status changes can be seen
    var slot = Math.floor(Date.now() / 40000), h = hash(id + ':' + slot), r = h % 100;
    var st = r < 34 ? 'online' : r < 50 ? 'idle' : 'offline';
    return { state: st, page: PAGES[(h >>> 8) % PAGES.length], at: st === 'online' ? Date.now() : Date.now() - (2 + (h >>> 12) % (st === 'idle' ? 9 : 300)) * 60000 };
  }
  function presenceOf(id) {
    id = String(id);
    if (!WEBSITE || !S.sbIn) return simPresence(id);
    var p = S.presence[id];
    if (p) return p;
    return { state: 'offline', page: '', at: S.lastSeen[id] || 0 };
  }
  function statusText(p, long) {
    if (p.state === 'online') return long && p.page ? 'Online · Viewing ' + p.page : 'Online';
    if (p.state === 'idle') return 'Idle · active ' + ago(p.at);
    return p.at ? 'Offline · last seen ' + ago(p.at) : 'Offline';
  }

  // Website presence: Supabase Realtime (no tables). Track this tab; keep everyone's latest state.
  var RT = { ch: null, uid: null, idleT: null, state: 'online', dm: null, dmKey: '', wired: false };
  function rtTrack() { if (!RT.ch || !S.me) return; try { RT.ch.track({ id: S.me.id, name: S.me.name, school: S.me.school || '', page: page(), state: RT.state, at: Date.now() }); } catch (e) {} }
  function rtActive() {
    if (RT.state !== 'online') { RT.state = 'online'; rtTrack(); }
    clearTimeout(RT.idleT); RT.idleT = setTimeout(function () { RT.state = 'idle'; rtTrack(); }, 120000);
  }
  function rtStart() {
    var c = sb(); if (!c || !c.channel || RT.ch || !S.me) return;
    RT.uid = S.me.id;
    var ch = RT.ch = c.channel('caravan-presence', { config: { presence: { key: S.me.id } } });
    ch.on('presence', { event: 'sync' }, function () {
      if (RT.ch !== ch) return;   // a channel closed after a sign-out or account switch must not repaint
      var st = ch.presenceState(), next = {};
      Object.keys(st).forEach(function (k) { var metas = st[k] || []; var best = metas.reduce(function (a, m) { return !a || m.state === 'online' ? m : a; }, null); if (best) next[k] = { state: best.state || 'online', page: best.page || '', at: best.at || Date.now() }; });
      setPresence(next);
    }).subscribe(function (status) { if (status === 'SUBSCRIBED' && RT.ch === ch) { rtTrack(); rtActive(); } });
    rtWire();
  }
  function setPresence(next) {
    Object.keys(S.presence).forEach(function (k) { if (!next[k]) S.lastSeen[k] = Date.now(); });
    changedPresence(S.presence, next);
    var sig = function (o) { return Object.keys(o).sort().map(function (k) { return k + ':' + o[k].state; }).join('|'); };
    var moved = sig(S.presence) !== sig(next);
    S.presence = next; paint();
    if (moved) { try { window.dispatchEvent(new CustomEvent('caravan-presence')); } catch (e) {} }   // Nov 10, 2026: student cards update their online dot
  }
  // Nov 11, 2026: leave presence when this tab signs out or switches account. Before this, the channel stayed joined under the
  // OLD user's id (logging out doesn't reload the page, and signing in on another tab switches every tab), so friends kept
  // seeing that person online while the call check (server heartbeat) correctly said offline.
  function rtStop() {
    var c = sb(), ch = RT.ch, dm = RT.dm;
    RT.ch = null; RT.uid = null; RT.dm = null; RT.dmKey = ''; clearTimeout(RT.idleT);
    if (ch) { try { ch.untrack(); } catch (e) {} try { c && c.removeChannel ? c.removeChannel(ch) : ch.unsubscribe(); } catch (e) {} }
    if (dm) { try { c && c.removeChannel ? c.removeChannel(dm) : dm.unsubscribe(); } catch (e) {} }
    S.typing = {}; setPresence({});
  }
  function rtWire() {   // page-level listeners, added once; they act on whichever channel is current
    if (RT.wired) return; RT.wired = true;
    // leaving the page: drop out of presence at once instead of waiting for the connection to time out
    window.addEventListener('pagehide', function () { try { RT.ch && RT.ch.untrack(); } catch (e) {} });
    ['pointerdown', 'keydown', 'scroll'].forEach(function (ev) { window.addEventListener(ev, function () { if (RT.ch) rtActive(); }, { passive: true }); });
    document.addEventListener('visibilitychange', function () { if (!RT.ch) return; if (document.hidden) { RT.state = 'idle'; rtTrack(); } else rtActive(); });
    new MutationObserver(function () { if (!RT.ch) return; var p = page(); if (p !== RT.page) { RT.page = p; rtTrack(); } }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['aria-current'] });
  }
  function dmJoin(otherId) {   // typing indicator channel for the open chat (website)
    var c = sb(); if (!c || !c.channel || !S.me) return;
    var key = 'dm:' + [S.me.id, otherId].sort().join(':');
    if (RT.dmKey === key) return;
    if (RT.dm) { try { c.removeChannel(RT.dm); } catch (e) {} }
    RT.dmKey = key;
    RT.dm = c.channel(key).on('broadcast', { event: 'typing' }, function (m) { var p = m.payload || {}; if (p.from && p.from !== S.me.id) setTyping(p.from, !!p.on); }).subscribe();
  }
  var typingSent = 0;
  function sendTyping(on) {
    if (WEBSITE && RT.dm && S.me) { var now = Date.now(); if (on && now - typingSent < 2500) return; typingSent = on ? now : 0; try { RT.dm.send({ type: 'broadcast', event: 'typing', payload: { from: S.me.id, on: on } }); } catch (e) {} }
  }
  var typingT = {};
  function setTyping(id, on) { S.typing[id] = on; clearTimeout(typingT[id]); if (on) typingT[id] = setTimeout(function () { S.typing[id] = false; paint(); }, 5000); paint(); }

  // Status changes while you're looking: announce the open chat's person going offline / coming back.
  function changedPresence(before, after) {
    if (!S.active) return;
    var id = S.active.id, a = (before[id] || {}).state || 'offline', b = (after[id] || {}).state || 'offline';
    if (a !== 'offline' && b === 'offline') { S.banner = first(S.active.name) + ' went offline. They’ll see your messages next time they open Caravan.'; announce(first(S.active.name) + ' went offline'); }
    else if (a === 'offline' && b !== 'offline') { S.banner = ''; announce(first(S.active.name) + ' is online'); }
  }
  var simPrev = {};
  function simTick() {   // preview: re-read simulated presence and announce changes for the open chat
    if (WEBSITE && S.sbIn) return;
    var now = {}; S.people.forEach(function (p) { now[p.id] = simPresence(p.id); });
    var b = {}, a = {}; Object.keys(now).forEach(function (k) { b[k] = simPrev[k] || now[k]; a[k] = now[k]; });
    changedPresence(b, a); simPrev = now; paint();
  }

  // ---------- conversations ----------
  function local(v) { try { if (v === undefined) return JSON.parse(localStorage.getItem('caravan.dms') || '{}'); localStorage.setItem('caravan.dms', JSON.stringify(v)); } catch (e) { return {}; } }
  var PV = { db: null, uid: null };
  function persist() { if (PV.db && PV.uid) return PV.db.doc('data/users/' + PV.uid + '/dms').set({ threads: S.threads, updated: new Date().toISOString() }).catch(function () {}); local(S.threads); return Promise.resolve(); }
  function threadMsgs(t) { return (t.msgs || []).map(function (m, i) { return { id: 'l' + i, from_me: m.from !== 'them', body: m.text || m.body || '', created_at: m.at, read_at: m.seen || null }; }); }
  function convsFromThreads() {
    return Object.keys(S.threads).map(function (id) {
      var t = S.threads[id] || {}, ms = t.msgs || [], last = ms[ms.length - 1];
      return { id: id, name: t.name || 'Student', school: t.school || '', last_body: last ? (last.text || last.body || '') : '', last_at: last ? last.at : t.updated, last_from_me: last ? last.from !== 'them' : false, unread: t.unread || 0, real: false };
    }).filter(function (c) { return c.last_body; }).sort(function (a, b) { return String(b.last_at || '').localeCompare(String(a.last_at || '')); });
  }
  var loadSeq = 0;
  function load() {
    var c = sb(), seq = ++loadSeq;
    var signed = c && c.auth ? c.auth.getSession().then(function (r) { return r && r.data && r.data.session; }).catch(function () { return null; }) : Promise.resolve(null);
    return signed.then(function (ses) {
      if (seq !== loadSeq) return;   // a newer load (e.g. after a sign-in change) owns the state
      S.sbIn = !!ses;
      if (!S.sbIn || (RT.uid && RT.uid !== ses.user.id)) rtStop();   // signed out, or this browser switched to another account
      if (!S.sbIn) {
        S.me = null; if (S.active && S.active.real) { S.active = null; S.view = 'list'; S.msgs = []; }
        S.people = samplePeople(); S.convs = convsFromThreads(); S.loading = false;
        if (!simPrev || !Object.keys(simPrev).length) S.people.forEach(function (p) { simPrev[p.id] = simPresence(p.id); });
        paint(); return;
      }
      var uid = ses.user.id;
      return Promise.all([c.rpc('my_friends'), c.rpc('my_conversations'), c.from('profiles').select('first_name,last_name,school').eq('id', uid).maybeSingle()]).then(function (r) {
        if (seq !== loadSeq) return;
        if (RT.uid && RT.uid !== uid) rtStop();
        var pr = (r[2] && r[2].data) || {};
        S.me = { id: uid, name: nm(pr), school: pr.school || '' };
        S.people = ((r[0] && r[0].data) || []).map(function (f) { return { id: String(f.id), name: nm(f), school: f.school || '', role: f.segment === 'current' ? 'Current student' : f.segment === 'incoming' ? 'Incoming student' : 'Caravan friend', real: true }; });
        S.convs = ((r[1] && r[1].data) || []).map(function (x) { return { id: String(x.friend_id), name: nm(x), school: x.school || '', last_body: x.last_body || '', last_at: x.last_at, last_from_me: !!x.last_from_me, unread: x.unread || 0, real: true }; });
        if (r[1] && r[1].error) S.err = friendlyErr(r[1].error.message);
        S.loading = false; rtStart(); paint();
      });
    });
  }
  function personById(id) {
    id = String(id);
    return S.people.filter(function (p) { return p.id === id; })[0] || S.convs.filter(function (p) { return p.id === id; })[0] || null;
  }
  function loadChat(scroll) {
    var a = S.active; if (!a) return Promise.resolve();
    if (!a.real) { var t = S.threads[a.id] || { msgs: [] }; if (t.unread) { t.unread = 0; persist(); } S.msgs = threadMsgs(t); paint(scroll); return Promise.resolve(); }
    var c = sb();
    return c.rpc('conversation', { p_with: a.id }).then(function (r) {
      if (!S.active || S.active.id !== a.id) return;
      if (r.error) { S.err = friendlyErr(r.error.message); paint(); return; }
      var had = S.msgs.length; S.msgs = (r.data || []).map(function (m) { return { id: m.id, from_me: !!m.from_me, body: m.body, created_at: m.created_at, read_at: m.read_at }; });
      var cv = S.convs.filter(function (x) { return x.id === a.id; })[0];
      if (cv && cv.unread) { cv.unread = 0; c.rpc('mark_read', { p_with: a.id }).then(function () { try { window.CaravanConnect && window.CaravanConnect.refresh(); } catch (e) {} }, function () {}); }
      paint(scroll || S.msgs.length !== had);
    });
  }

  // Preview: sample students answer (simulated, and labelled), so the typing indicator and replies can be tried.
  var REPLIES = ['Hey! Good to meet you here 👋', 'That’s a great question. When I started, I emailed the international office first and they were really helpful.',
    'Happy to help! Are you coming in the fall?', 'Ha, same. Want to grab coffee once you’re on campus?', 'I’d check the official page, but from my experience it took about two weeks.',
    'Nice! I’m in a couple of clubs you might like, I can send you the links.'];
  var MT_REPLIES = ['Yes! That works for me. See you there 🙌', 'Love this idea. I might be 10 minutes late but I’ll be there!', 'Perfect, I was hoping we’d meet up. See you then!'];
  var EV_REPLIES = ['Ooh, that looks fun. I’m in! Want to meet outside 10 minutes before?', 'Thanks for the invite! I have class until 5 but I’ll try to make it.',
    'I went to something like this last year, it was great. Count me in 🙌', 'Can’t make that one, sorry! Send me the next one though.'];
  function simReply(p) {
    if (/^mk-demo-/.test(String(p.id))) return;   // Marketplace demo sellers answer from caravan-market-deal.js
    var pr = simPresence(p.id); if (pr.state === 'offline') return;
    setTimeout(function () { setTyping(p.id, true); }, pr.state === 'idle' ? 2500 : 700);
    setTimeout(function () {
      setTyping(p.id, false);
      var t = S.threads[p.id]; if (!t) return;
      (t.msgs || []).forEach(function (m) { if (m.from !== 'them' && !m.seen) m.seen = new Date().toISOString(); });
      var lastMine = (t.msgs || []).filter(function (m) { return m.from !== 'them'; }).slice(-1)[0], evo = lastMine && parseEvent(lastMine.text || lastMine.body);
      var mto = lastMine && window.CaravanMeetup && window.CaravanMeetup.parse(lastMine.text || lastMine.body);
      var reply = mto ? MT_REPLIES[hash(p.id + ':' + t.msgs.length) % MT_REPLIES.length] : evo ? EV_REPLIES[hash(p.id + ':' + t.msgs.length) % EV_REPLIES.length].replace('{t}', evo.ev.title) : REPLIES[hash(p.id + ':' + t.msgs.length) % REPLIES.length];
      t.msgs.push({ from: 'them', text: reply, at: new Date().toISOString() });
      t.updated = new Date().toISOString();
      if (!(S.open && S.view === 'chat' && S.active && S.active.id === p.id)) t.unread = (t.unread || 0) + 1;
      persist(); S.convs = convsFromThreads(); if (S.active && S.active.id === p.id) S.msgs = threadMsgs(t); paint(true); badge();
    }, (pr.state === 'idle' ? 2500 : 700) + 1800 + (hash(p.id) % 1200));
  }

  function send(body) {
    var a = S.active; body = String(body || '').trim(); if (!a || !body || S.sending) return;
    if (window.CaravanVerify && window.CaravanVerify.blocked && window.CaravanVerify.blocked()) { S.err = window.CaravanVerify.reason(); paint(); return; }
    S.err = '';
    if (!a.real) {
      var t = S.threads[a.id] || (S.threads[a.id] = { name: a.name, school: a.school, msgs: [] });
      t.msgs = (t.msgs || []).concat([{ text: body.slice(0, 200000), at: new Date().toISOString() }]).slice(-200); t.updated = new Date().toISOString();
      S.draft = ''; persist(); S.convs = convsFromThreads(); S.msgs = threadMsgs(t); paint(true); simReply(a); return;
    }
    S.sending = true; paint();
    sb().rpc('send_message', { p_to: a.id, p_body: body }).then(function (r) {
      S.sending = false;
      if (r.error) { S.err = friendlyErr(r.error.message); paint(); return; }
      S.draft = ''; sendTyping(false);
      S.msgs.push({ id: r.data, from_me: true, body: body, created_at: new Date().toISOString() });
      var cv = S.convs.filter(function (x) { return x.id === a.id; })[0];
      if (cv) { cv.last_body = body; cv.last_at = new Date().toISOString(); cv.last_from_me = true; } else S.convs.unshift({ id: a.id, name: a.name, school: a.school, last_body: body, last_at: new Date().toISOString(), last_from_me: true, unread: 0, real: true });
      paint(true);
    }, function () { S.sending = false; S.err = friendlyErr(''); paint(); });
  }

  // ---------- drawer ----------
  var D = null, liveEl = null;
  function announce(t) { if (liveEl) { liveEl.textContent = ''; setTimeout(function () { if (liveEl) liveEl.textContent = t; }, 30); } }
  function openDrawer() {
    css();
    if (D) return;
    S.open = true; S.emoji = false;
    var back = document.activeElement;
    var scrim = el('div', { id: 'cvc-scrim', 'data-nx-skip': '', onclick: function () { closeDrawer(); } });
    var dlg = el('aside', { id: 'cvc', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cvc-h', 'data-nx-skip': '' });
    liveEl = el('div', { class: 'sr', 'aria-live': 'polite' });
    document.body.appendChild(scrim); document.body.appendChild(dlg);
    D = { scrim: scrim, dlg: dlg, back: back };
    document.documentElement.classList.add('fx-drawer-open');
    var b = document.getElementById('cvc-btn'); if (b) b.setAttribute('aria-expanded', 'true');
    if (S.loading) load();
    paint();
    setTimeout(function () { var f = dlg.querySelector(S.view === 'chat' ? '#cvc-text' : '.seg button[aria-pressed=true]'); if (f) f.focus(); }, 40);
    clearInterval(S.poll); S.poll = setInterval(function () { if (!S.open || document.hidden) return; if (S.view === 'chat') loadChat(false); else if (S.sbIn) load(); }, 5000);
  }
  function closeDrawer(now) {
    if (!D) return;
    var d = D; D = null; S.open = false; S.emoji = false; clearInterval(S.poll);
    document.documentElement.classList.remove('fx-drawer-open');
    var b = document.getElementById('cvc-btn'); if (b) b.setAttribute('aria-expanded', 'false');
    var done = function () { d.scrim.remove(); d.dlg.remove(); };
    if (now === true || matchMedia('(prefers-reduced-motion: reduce)').matches) done(); else { d.scrim.classList.add('out'); d.dlg.classList.add('out'); setTimeout(done, 180); }
    var tgt = d.back && document.contains(d.back) ? d.back : document.getElementById('cvc-btn');
    if (tgt && tgt.focus) { try { tgt.focus({ preventScroll: true }); } catch (e) {} }
  }
  function openChat(p, from) {
    if (!p) return;
    var cv = S.convs.filter(function (x) { return x.id === String(p.id); })[0];
    S.active = { id: String(p.id), name: p.name || (cv && cv.name) || 'Student', school: p.school || (cv && cv.school) || '', role: p.role || '', real: p.real != null ? p.real : !!(cv && cv.real) };
    if (!S.active.real && !S.threads[S.active.id]) S.threads[S.active.id] = { name: S.active.name, school: S.active.school, msgs: [], updated: new Date().toISOString() };
    S.view = 'chat'; S.msgs = []; S.err = ''; S.banner = ''; S.emoji = false; S.anim = from || 'list';
    if (S.active.real) dmJoin(S.active.id);
    if (!D) openDrawer(); else paint();
    loadChat(true);
    setTimeout(function () { var t = D && D.dlg.querySelector('#cvc-text'); if (t) t.focus(); }, 60);
  }
  function backToList() { S.view = 'list'; S.active = null; S.anim = 'back'; S.emoji = false; paint(); setTimeout(function () { var f = D && D.dlg.querySelector('.seg button[aria-pressed=true]'); if (f) f.focus(); }, 30); }

  // ---------- render ----------
  function avatar(p, size) {
    var pr = presenceOf(p.id);
    return el('span', { class: 'av' + (size === 'lg' ? ' lg' : size === 'sm' ? ' sm' : ''), style: '--h:' + (hash(p.id) % 360), 'aria-hidden': 'true' }, [
      el('span', { class: 'ini', text: initials(p.name) }),
      pr.state !== 'offline' ? el('span', { class: 'pres ' + pr.state }) : null]);
  }
  function richText(body) {   // text, https links and ``` code ``` blocks, as nodes
    var out = el('span', { class: 'tx' });
    String(body).split(/(```[\s\S]*?```)/).forEach(function (part) {
      if (/^```[\s\S]*```$/.test(part)) { out.appendChild(el('pre', { class: 'code' }, [el('code', { text: part.replace(/^```\w*\n?/, '').replace(/```$/, '') })])); return; }
      part.split(/(https:\/\/[^\s<>"]+)/).forEach(function (seg, i) {
        if (i % 2 === 1) out.appendChild(el('a', { href: seg, target: '_blank', rel: 'noopener noreferrer', text: seg.length > 48 ? seg.slice(0, 46) + '…' : seg }));
        else if (seg) seg.split(/(`[^`\n]+`)/).forEach(function (s2, j) { if (j % 2 === 1) out.appendChild(el('code', { class: 'ic2', text: s2.slice(1, -1) })); else if (s2) out.appendChild(document.createTextNode(s2)); });
      });
    });
    return out;
  }
  // "I'm in": on the website, mark the matching proposal accepted (meetup_respond), then tell the Map page (caravan-map.js)
  function agreeMeetup(a, mt) {
    var tell = function () { try { window.dispatchEvent(new CustomEvent('caravan-meetup-agreed')); } catch (e) {} };
    var c = a && a.real ? sb() : null;
    if (!c) { setTimeout(tell, 50); return; }
    c.from('meetup_proposals').select('id').eq('proposer', a.id).eq('status', 'proposed').eq('place', mt.place).order('created_at', { ascending: false }).limit(1)
      .then(function (r) { var id = r && r.data && r.data[0] && r.data[0].id; return id ? c.rpc('meetup_respond', { p_id: id, p_status: 'accepted' }) : null; })
      .then(function (r) { if (r && r.error) console.error('Caravan: accepting the meetup failed:', r.error); tell(); }, function (e) { console.error('Caravan: accepting the meetup failed:', e); tell(); });
  }
  function meetupCard(m, mt, cls) {   // caravan-meetup.js plans: where, when, Add to calendar, and a one-tap yes for the other person
    var a = S.active || {}, title = mt.kind === 'event' ? mt.title : mt.place;
    // Meetup requests turned off for this connection in the Connect popup: their plan arrives as a plain line, no invitation card or "I'm in".
    if (!m.from_me && window.CaravanConnectPrefs && window.CaravanConnectPrefs.blocked(a.id)) return el('div', { class: cls }, [el('span', { class: 'tx', text: first(a.name) + ' suggested meeting up. You turned off meetup requests from ' + first(a.name) + ' when you connected.' })]);
    var when = mt.when ? new Date(mt.when).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Time to decide here';
    return el('div', { class: cls + ' card meet' }, [
      el('span', { class: 'k', text: m.from_me ? 'You suggested meeting up' : first(a.name) + ' suggested meeting up' }),
      el('b', { text: title }),
      el('span', { class: 'sub', text: (mt.kind === 'event' ? mt.place + ' · ' : mt.area ? mt.area + ' · ' : '') + when }),
      mt.url ? el('a', { href: mt.url, target: '_blank', rel: 'noopener noreferrer', text: 'Event details ↗' }) : null,
      el('span', { class: 'acts' }, [
        mt.when && window.CaravanMeetup ? el('button', { type: 'button', class: 'ghost sm', text: 'Add to calendar', onclick: function () { window.CaravanMeetup.download(mt, a.name); } }) : null,
        !m.from_me ? el('button', { type: 'button', class: 'ghost sm yes', text: 'I’m in 👍', onclick: function () { send('I’m in! See you at ' + mt.place + (mt.when ? ', ' + when : '') + ' 🙌'); agreeMeetup(a, mt); } }) : null])]);
  }
  function bubble(m) {
    var o = parseEvent(m.body), p = !o && parsePost(m.body);
    var cls = 'm ' + (m.from_me ? 'me' : 'them');
    var mt = window.CaravanMeetup && window.CaravanMeetup.parse(m.body); if (mt) return meetupCard(m, mt, cls);
    var dc = window.CaravanDeal && window.CaravanDeal.chatCard(m, m.from_me, cls); if (dc) return dc;
    if (o) return eventCard(m, o, cls);
    if (p) return el('div', { class: cls + ' card' }, [el('span', { class: 'k', text: m.from_me ? 'You shared from the Feed' : 'Shared from the Feed' }), el('b', { text: p.post.title }),
      p.post.source ? el('span', { class: 'sub', text: p.post.source }) : null, p.note ? el('span', { class: 'note', text: p.note }) : null,
      p.post.url ? el('a', { href: p.post.url, target: '_blank', rel: 'noopener noreferrer', text: (p.post.kind === 'news' ? 'Read it' : 'Watch it') + ' ↗' }) : null]);
    if (typeof m.body === 'string' && m.body.indexOf(IMG_TAG) === 0) { var src = m.body.slice(IMG_TAG.length); if (/^data:image\/(jpeg|png|webp);base64,/.test(src)) return el('div', { class: cls + ' pic' }, [el('img', { src: src, alt: 'Photo' })]);
      var mm = /^dm-photos:([0-9a-f-]{36}\/[0-9a-f-]{36}\/[\w-]+\.(jpg|png|webp))$/.exec(src);
      if (mm) { var img = el('img', { alt: 'Photo', width: '240', height: '180' }); signed(mm[1]).then(function (u) { if (u) { img.src = u; img.removeAttribute('width'); img.removeAttribute('height'); } else img.alt = 'Photo unavailable'; }); return el('div', { class: cls + ' pic' }, [img]); } }
    return el('div', { class: cls }, [richText(m.body)]);
  }
  // Event invite card (Nov 9, 2026): banner with the date, title, time, place, the sender's note,
  // "View event" (opens it on Caravan's Events page), the organiser's page, and quick replies for the person invited.
  function evWhen(ev) {
    var d = new Date(ev.start); if (!ev.start || isNaN(d)) return '';
    var o = { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };
    try { if (ev.tz) o.timeZone = ev.tz; return d.toLocaleString([], o); } catch (e) { delete o.timeZone; return d.toLocaleString([], o); }
  }
  function evDay(ev) {
    var d = new Date(ev.start); if (!ev.start || isNaN(d)) return null;
    var o = function (x) { var y = { timeZone: ev.tz || undefined }; Object.assign(y, x); try { return d.toLocaleString([], y); } catch (e) { delete y.timeZone; return d.toLocaleString([], y); } };
    return { mon: o({ month: 'short' }).toUpperCase(), day: o({ day: 'numeric' }) };
  }
  function viewEvent(ev) {
    var nav = [].filter.call(document.querySelectorAll('nav[aria-label="Main"] button, nav[aria-label="Main"] a'), function (b) { return b.textContent.trim() === 'Events' && b.offsetParent !== null; })[0];
    if (nav && window.CaravanEvents && window.CaravanEvents.focus) {
      closeDrawer();
      nav.click(); window.CaravanEvents.focus(ev); return;
    }
    if (ev.url) window.open(ev.url, '_blank', 'noopener');
  }
  var RSVP_IN = 'I’m in for “', RSVP_OUT = 'I can’t make it to “';
  function eventCard(m, o, cls) {
    var ev = o.ev, dd = evDay(ev), where = ev.online ? 'Online' : [ev.venue, ev.city].filter(Boolean).join(', ');
    var title = o.ev.title, answered = !m.from_me && S.msgs.some(function (x) { return x.from_me && typeof x.body === 'string' && (x.body.indexOf(RSVP_IN + title) === 0 || x.body.indexOf(RSVP_OUT + title) === 0) && String(x.created_at || '') >= String(m.created_at || ''); });
    var acts = el('div', { class: 'eacts' }, [
      el('button', { type: 'button', class: 'eview', 'aria-label': 'View event: ' + title, text: 'View event', onclick: function () { viewEvent(ev); } }),
      ev.url ? el('a', { href: ev.url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Organiser’s page for ' + title + ' (opens in a new tab)', text: 'Organiser’s page ↗' }) : null]);
    var rsvp = !m.from_me ? (answered ? el('span', { class: 'sub', text: 'You answered this invite.' }) : el('div', { class: 'rsvp', role: 'group', 'aria-label': 'Answer the invite' }, [
      el('button', { type: 'button', class: 'yes', text: 'I’m in', onclick: function () { send(RSVP_IN + title + '”. Let’s go together!'); } }),
      el('button', { type: 'button', class: 'no', text: 'Can’t make it', onclick: function () { send(RSVP_OUT + title + '”, sorry.'); } })])) : null;
    return el('div', { class: cls + ' card evc' }, [
      el('div', { class: 'eban', 'aria-hidden': 'true' }, dd ? [el('span', { class: 'emon', text: dd.mon }), el('span', { class: 'eday', text: dd.day })] : [el('span', { class: 'eday', text: '★' })]),
      el('div', { class: 'ebody' }, [
        el('span', { class: 'k', text: m.from_me ? 'You sent an event invite' : 'Event invite · Want to go together?' }),
        el('b', { text: title }),
        evWhen(ev) ? el('span', { class: 'sub', text: evWhen(ev) }) : null,
        where ? el('span', { class: 'sub', text: where }) : null,
        o.note ? el('span', { class: 'note', text: '“' + o.note + '”' }) : null,
        acts, rsvp])]);
  }
  var SIGNED = {};
  function signed(path) {   // short-lived link to a private photo (only the two people in the chat can get one)
    var c = SIGNED[path]; if (c && c.exp > Date.now()) return c.p;
    var p = sb().storage.from('dm-photos').createSignedUrl(path, 3600).then(function (r) { return r && r.data ? r.data.signedUrl : ''; }, function () { return ''; });
    SIGNED[path] = { p: p, exp: Date.now() + 50 * 60000 }; return p;
  }
  function skeleton(n) { var w = el('div', { class: 'skel', 'aria-hidden': 'true' }); for (var i = 0; i < n; i++) w.appendChild(el('div', { class: 'srow' }, [el('span', { class: 'sav' }), el('span', { class: 'sl' }, [el('i'), el('i')])])); return w; }

  function people() {   // everyone you can message, with presence, filtered by the search
    var q = S.q.trim().toLowerCase();
    var seen = {}, all = [];
    S.people.concat(S.convs).forEach(function (p) { if (!seen[p.id]) { seen[p.id] = 1; all.push(p); } });
    return all.filter(function (p) { return !q || (p.name + ' ' + (p.school || '') + ' ' + (p.role || '')).toLowerCase().indexOf(q) >= 0; })
      .map(function (p) { return { p: p, pr: presenceOf(p.id), cv: S.convs.filter(function (c) { return c.id === p.id; })[0] }; });
  }
  function listView(box) {
    var rows = people();
    // call availability (caravan-rtc.js): Available / In a meeting / Focus Mode
    if (window.CaravanRTC) box.appendChild(el('div', { class: 'rtcst' }, [el('span', { text: 'Calls' }), window.CaravanRTC.statusControl()]));
    var online = rows.filter(function (r) { return r.pr.state !== 'offline'; }).sort(function (a, b) { return (a.pr.state === 'online' ? 0 : 1) - (b.pr.state === 'online' ? 0 : 1) || a.p.name.localeCompare(b.p.name); });
    // Active now strip
    if (online.length) {
      var strip = el('div', { class: 'strip', role: 'list', 'aria-label': 'Active now' });
      online.slice(0, 16).forEach(function (r, i) {
        strip.appendChild(el('button', { type: 'button', role: 'listitem', class: 'chip', 'aria-label': 'Message ' + r.p.name + ', ' + statusText(r.pr, true), title: r.p.name + ' · ' + statusText(r.pr, true),
          onclick: function () { openChat(r.p, 'strip'); },
          onkeydown: function (e) { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; e.preventDefault(); var sib = e.currentTarget[e.key === 'ArrowRight' ? 'nextElementSibling' : 'previousElementSibling']; if (sib) sib.focus(); } },
          [avatar(r.p), el('span', { class: 'nm', text: first(r.p.name) })]));
      });
      box.appendChild(el('div', { class: 'stripw' }, [el('span', { class: 'lbl', text: 'Active now · ' + online.filter(function (r) { return r.pr.state === 'online'; }).length + ' online' }), strip]));
    }
    var list = el('div', { class: 'list', role: 'list', 'aria-label': S.filter === 'online' ? 'Online now' : 'All messages' });
    var shown = S.filter === 'online' ? online : rows.filter(function (r) { return r.cv; }).sort(function (a, b) { return String(b.cv.last_at || '').localeCompare(String(a.cv.last_at || '')); });
    shown.forEach(function (r) {
      var cv = r.cv, unread = cv && cv.unread;
      list.appendChild(el('button', { type: 'button', role: 'listitem', class: 'row' + (unread ? ' un' : ''), onclick: function () { openChat(r.p, 'list'); },
        'aria-label': r.p.name + ', ' + statusText(r.pr, true) + (unread ? ', ' + unread + ' unread' : '') + (cv && cv.last_body ? ', last message: ' + plain(cv.last_body).slice(0, 80) : '') }, [
        avatar(r.p),
        el('span', { class: 'who' }, [el('span', { class: 'top' }, [el('b', { text: r.p.name }), cv && cv.last_at ? el('span', { class: 'when', text: ago(cv.last_at) }) : null]),
          el('span', { class: 'st ' + r.pr.state, text: statusText(r.pr, true) + (r.p.school ? ' · ' + r.p.school : '') }),
          cv && cv.last_body ? el('span', { class: 'pv', text: (cv.last_from_me ? 'You: ' : '') + plain(cv.last_body).slice(0, 90) }) : null]),
        unread ? el('span', { class: 'badge', text: String(unread) }) : null]));
    });
    if (!shown.length) {
      var none = !S.people.length && !S.convs.length;
      list.appendChild(el('div', { class: 'zero' }, [svg(S.filter === 'online' ? IC.user : IC.msg, 28),
        el('b', { text: none ? 'No one to message yet' : S.q ? 'No one matches “' + S.q + '”' : S.filter === 'online' ? 'No one’s online right now' : 'No messages yet' }),
        el('span', { text: none ? 'Connect with students on Community, then chat with them here.' : S.q ? 'Try a different name or school.' : S.filter === 'online' ? 'You’ll see classmates here the moment they open Caravan. You can still message anyone from All messages.' : 'Pick someone from Active now to say hello.' }),
        none && !S.q ? el('button', { type: 'button', class: 'ghost', text: 'Go to Community', onclick: function () { closeDrawer(); try { window.dispatchEvent(new CustomEvent('caravan-go', { detail: 'community' })); } catch (e) {} } }) : null]));
    }
    box.appendChild(list);
  }
  // Calls (caravan-calls.js): real friends on the website; sample students (simulated calls) in the claude.ai preview
  function callsOn(a) { return !!window.CaravanCalls && (WEBSITE ? !!a.real : !a.real); }
  // Nov 11, 2026: what the call check says (server heartbeat), shown only when it adds something to the presence line
  function callNote(a, pr) {
    if (!WEBSITE || !a.real || pr.state === 'offline' || !window.CaravanRTC || !window.CaravanRTC.callStatus) return '';
    var st = window.CaravanRTC.callStatus(a);
    return st === 'focus' ? ' · Focus Mode, calls off' : st === 'meeting' ? ' · In a meeting' : st === 'offline' ? ' · Not reachable for calls' : '';
  }
  function chatView(box) {
    var a = S.active, pr = presenceOf(a.id);
    var head = el('div', { class: 'chead' }, [
      el('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Back to all messages', title: 'Back (Alt + ←)', onclick: backToList }, [svg(IC.back)]),
      avatar(a, 'lg'),
      el('span', { class: 'who' }, [el('b', { id: 'cvc-h', text: a.name }), el('span', { class: 'st ' + pr.state, text: S.typing[a.id] ? 'typing…' : statusText(pr, true) + callNote(a, pr) })]),
      callsOn(a) ? window.CaravanCalls.headerButtons(a) : null,
      window.CaravanMeetup ? el('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Plan a meetup with ' + a.name, title: 'Plan a meetup', onclick: function () {
        var full = (!a.real && window.CaravanSampleStudents ? window.CaravanSampleStudents().filter(function (x) { return String(x.id) === a.id; })[0] : null) || {};
        window.CaravanMeetup.open(Object.assign({}, full, { id: a.id, name: a.name, school: a.school || full.school, real: !!a.real }), { force: true }); } }, [svg('<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>')]) : null,
      el('button', { type: 'button', class: 'ghost sm', text: 'View profile', onclick: function () {
        closeDrawer(); if (window.CaravanViewStudent && !a.real) window.CaravanViewStudent(a.id); else try { window.dispatchEvent(new CustomEvent('caravan-go', { detail: 'community' })); } catch (e) {} } })]);
    box.appendChild(head);
    if (!a.real) box.appendChild(el('p', { class: 'hint', text: 'Sample student: replies are simulated in this preview. Real students reply on Caravan’s website.' }));
    if (S.banner) box.appendChild(el('div', { class: 'banner', role: 'status', text: S.banner }));
    var stream = el('div', { class: 'stream', id: 'cvc-stream', role: 'log', 'aria-label': 'Conversation with ' + a.name });
    if (!S.msgs.length && !(callsOn(a) && window.CaravanCalls.cardsFor(a.id).length)) stream.appendChild(el('div', { class: 'zero' }, [avatar(a, 'lg'), el('b', { text: 'Say hello to ' + first(a.name) }), el('span', { text: pr.state === 'online' ? first(a.name) + ' is online now' + (pr.page ? ', on ' + pr.page : '') + '.' : 'They’ll see your message next time they open Caravan.' })]));
    var lastDay = '';
    var items = S.msgs.map(function (m) { return { at: m.created_at, m: m }; });
    if (callsOn(a)) items = items.concat(window.CaravanCalls.cardsFor(a.id)).sort(function (x, y) { return String(x.at).localeCompare(String(y.at)); });
    items.forEach(function (it) { var d = dayLabel(it.at); if (d !== lastDay) { lastDay = d; stream.appendChild(el('div', { class: 'day', text: d })); } stream.appendChild(it.m ? bubble(it.m) : it.node); });
    var last = S.msgs[S.msgs.length - 1];
    if (last) stream.appendChild(el('span', { class: 'meta' + (last.from_me ? ' me' : ''), text: clock(last.created_at) + (last.from_me ? (last.read_at ? ' · Seen' : ' · Sent') : '') }));
    if (S.typing[a.id]) stream.appendChild(el('div', { class: 'm them typing', 'aria-label': first(a.name) + ' is typing' }, [el('i'), el('i'), el('i')]));
    box.appendChild(stream);
    if (S.err) box.appendChild(el('div', { class: 'err', role: 'alert', text: S.err }));
    // toolbar
    var ta = el('textarea', { id: 'cvc-text', rows: '1', maxlength: '2000', value: S.draft, placeholder: 'Message ' + first(a.name) + '…', 'aria-label': 'Message ' + a.name,
      oninput: function (e) { S.draft = e.target.value; grow(e.target); sendTyping(!!S.draft.trim()); },
      onkeydown: function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(S.draft); } } });
    var pick = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', class: 'sr', tabindex: '-1', 'aria-hidden': 'true', onchange: function (e) { var f = e.target.files && e.target.files[0]; if (f) photo(f); e.target.value = ''; } });
    var tools = el('div', { class: 'tools' }, [
      el('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Add emoji', 'aria-expanded': String(S.emoji), title: 'Emoji', onclick: function () { S.emoji = !S.emoji; paint(); } }, [svg(IC.smile)]),
      el('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Send a photo', title: 'Photo', disabled: S.sending ? true : null, onclick: function () { pick.click(); } }, [svg(IC.image)]),
      el('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Insert a code block', title: 'Code block', onclick: function () { var t = D.dlg.querySelector('#cvc-text'); S.draft = (S.draft ? S.draft + '\n' : '') + '```\n\n```'; t.value = S.draft; t.focus(); var p = S.draft.length - 4; t.setSelectionRange(p, p); grow(t); } }, [svg(IC.code)]),
      pick]);
    var emo = S.emoji ? el('div', { class: 'emoji', role: 'group', 'aria-label': 'Emoji' }, ['👋', '😊', '😂', '🙌', '👍', '🙏', '🎉', '❤️', '🔥', '😅', '🤔', '👀', '📚', '☕', '✈️', '🎓'].map(function (x) {
      return el('button', { type: 'button', text: x, 'aria-label': 'Insert ' + x, onclick: function () { var t = D.dlg.querySelector('#cvc-text'); var s0 = t.selectionStart || S.draft.length; S.draft = S.draft.slice(0, s0) + x + S.draft.slice(s0); S.emoji = false; paint(); var t2 = D.dlg.querySelector('#cvc-text'); t2.focus(); t2.setSelectionRange(s0 + x.length, s0 + x.length); } });
    })) : null;
    box.appendChild(el('form', { class: 'composer', onsubmit: function (e) { e.preventDefault(); send(S.draft); } }, [emo, el('div', { class: 'cbar' }, [tools, ta,
      el('button', { type: 'submit', class: 'sendbtn', 'aria-label': 'Send', disabled: S.sending ? true : null }, [svg(IC.send)])])]));
  }
  function grow(t) { t.style.height = '40px'; t.style.height = Math.min(t.scrollHeight, 140) + 'px'; }
  function photo(f) {   // resized to 1280 px (website) or 640 px (preview), re-encoded as JPEG so photo metadata such as location is dropped
    var a = S.active; if (!a) return;
    if (f.size > 15 * 1048576) { S.err = 'That photo is too large. Pick one under 15 MB.'; paint(); return; }
    var r = new FileReader();
    r.onerror = function () { S.err = 'Couldn’t read that photo.'; paint(); };
    r.onload = function () { var img = new Image(); img.onerror = r.onerror; img.onload = function () {
      var max = a.real ? 1280 : 640, k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      if (!a.real) { send(IMG_TAG + c.toDataURL('image/jpeg', 0.8)); return; }
      S.sending = true; S.err = ''; paint();
      c.toBlob(function (blob) {
        var path = S.me.id + '/' + a.id + '/' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
        sb().storage.from('dm-photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false }).then(function (res) {
          S.sending = false;
          if (res.error) { S.err = /row-level|policy|403/i.test(res.error.message || '') ? 'You can only send photos to students you’re connected with.' : 'Couldn’t upload that photo. Try again.'; paint(); return; }
          send(IMG_TAG + 'dm-photos:' + path);
        }, function () { S.sending = false; S.err = 'Couldn’t upload that photo. Try again.'; paint(); });
      }, 'image/jpeg', 0.82);
    }; img.src = r.result; };
    r.readAsDataURL(f);
  }

  function paint(scroll) {
    badge();
    if (!D) return;
    var dlg = D.dlg, ae = document.activeElement, keepId = ae && dlg.contains(ae) ? ae.id : '', sel = keepId === 'cvc-text' ? [ae.selectionStart, ae.selectionEnd] : null;
    var oldStream = dlg.querySelector('#cvc-stream'), atBottom = oldStream ? oldStream.scrollHeight - oldStream.scrollTop - oldStream.clientHeight < 60 : true;
    dlg.textContent = '';
    if (S.view === 'chat' && S.active) {
      var cbox = el('div', { class: 'view chat' + (S.anim ? ' in-' + S.anim : '') }); chatView(cbox); dlg.appendChild(cbox);
    } else {
      var head = el('div', { class: 'hd' }, [el('h2', { id: 'cvc-h', text: 'Messages' }), el('button', { type: 'button', class: 'ghost sm', text: 'Close', onclick: function () { closeDrawer(); } })]);
      var nOnline = people().filter(function (r) { return r.pr.state === 'online'; }).length;
      var seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'Show' }, [['online', 'Online now' + (nOnline ? ' (' + nOnline + ')' : '')], ['all', 'All messages']].map(function (o) {
        return el('button', { type: 'button', 'aria-pressed': String(S.filter === o[0]), id: 'cvc-f-' + o[0], text: o[1], onclick: function () { S.filter = o[0]; paint(); var b = D && D.dlg.querySelector('#cvc-f-' + o[0]); if (b) b.focus(); } });
      }));
      var search = el('label', { class: 'search' }, [svg(IC.search, 16), el('input', { id: 'cvc-q', type: 'search', placeholder: 'Search by name, school or role', 'aria-label': 'Search people', value: S.q,
        oninput: function (e) { S.q = e.target.value; paint(); } })]);
      var lbox = el('div', { class: 'view list-v' + (S.anim === 'back' ? ' in-back' : '') }, [head, seg, search]);
      if (!WEBSITE || S.sbIn || S.loading) { if (S.loading) lbox.appendChild(skeleton(5)); else listView(lbox); }
      else lbox.appendChild(el('div', { class: 'zero' }, [svg(IC.msg, 28), el('b', { text: 'Log in to message students' }), el('span', { text: 'Messages and who’s online are for Caravan members.' })]));
      if (S.err && !S.loading) lbox.appendChild(el('div', { class: 'err', role: 'alert', text: S.err }));
      dlg.appendChild(lbox);
    }
    dlg.appendChild(liveEl);
    S.anim = '';
    var st = dlg.querySelector('#cvc-stream'); if (st && (scroll || atBottom)) st.scrollTop = st.scrollHeight;
    var ta = dlg.querySelector('#cvc-text'); if (ta) grow(ta);
    if (keepId) { var n = dlg.querySelector('#' + keepId); if (n) { n.focus(); if (sel && n.setSelectionRange) n.setSelectionRange(sel[0], sel[1]); } }
  }

  // ---------- Messages sidebar (right edge; a round button on phones) ----------
  // Messages button with the unread count, then the faces of who's online (click one to open that chat).
  function badge() {
    var b = document.getElementById('cvc-btn'); if (!b) return;
    var n = S.convs.reduce(function (a, c) { return a + (c.unread || 0); }, 0);
    var on = S.loading ? [] : people().filter(function (r) { return r.pr.state !== 'offline'; }).sort(function (a, c) { return (a.pr.state === 'online' ? 0 : 1) - (c.pr.state === 'online' ? 0 : 1) || a.p.name.localeCompare(c.p.name); });
    var live = on.filter(function (r) { return r.pr.state === 'online'; }).length;
    var c = b.querySelector('.n'); c.textContent = n ? String(n > 99 ? '99+' : n) : '';
    b.classList.toggle('live', live > 0);
    b.setAttribute('aria-label', 'Messages' + (n ? ', ' + n + ' unread' : '') + (live ? ', ' + live + ' online' : ''));
    var faces = document.getElementById('cvc-faces'); if (!faces) return;
    var sig = on.slice(0, 7).map(function (r) { return r.p.id + r.pr.state; }).join() + '|' + on.length;
    if (faces.getAttribute('data-sig') === sig) return;
    faces.setAttribute('data-sig', sig); faces.textContent = '';
    on.slice(0, 7).forEach(function (r) {
      faces.appendChild(el('button', { type: 'button', class: 'face', title: r.p.name + ' · ' + statusText(r.pr, true), 'aria-label': 'Message ' + r.p.name + ', ' + statusText(r.pr, true), onclick: function () { openChat(r.p, 'strip'); } }, [avatar(r.p, 'sm')]));
    });
    if (on.length > 7) faces.appendChild(el('button', { type: 'button', class: 'more', text: '+' + (on.length - 7), 'aria-label': 'See everyone online', onclick: function () { S.view = 'list'; S.active = null; S.filter = 'online'; openDrawer(); } }));
    var lbl = document.getElementById('cvc-live'); if (lbl) lbl.textContent = live ? live + ' online' : '';
  }
  function placeButton() {
    var hdr = document.querySelector('header.cv-top'), rail = document.getElementById('cvc-rail');
    if (!hdr || document.querySelector('[data-cv-auth]')) { if (rail) rail.remove(); document.documentElement.classList.remove('cvc-has-rail'); return; }
    var top = Math.max(0, Math.round(hdr.getBoundingClientRect().bottom));
    if (rail) { if (rail.style.getPropertyValue('--top') !== top + 'px') rail.style.setProperty('--top', top + 'px'); return; }
    rail = el('nav', { id: 'cvc-rail', 'aria-label': 'Messages', 'data-nx-skip': '', style: '--top:' + top + 'px' }, [
      el('button', { id: 'cvc-btn', type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': String(S.open), title: 'Messages (Alt + M)', onclick: function () { if (S.open) closeDrawer(); else { S.view = 'list'; S.active = null; openDrawer(); } } },
        [svg(IC.msg, 20), el('span', { class: 'lbl', text: 'Messages' }), el('b', { class: 'n' })]),
      el('span', { id: 'cvc-live', class: 'live-lbl', 'aria-hidden': 'true' }),
      el('div', { id: 'cvc-faces', class: 'faces', role: 'group', 'aria-label': 'Active now' })]);
    document.body.appendChild(rail);
    document.documentElement.classList.add('cvc-has-rail');
    badge();
  }
  window.addEventListener('resize', function () { var r = document.getElementById('cvc-rail'), h = document.querySelector('header.cv-top'); if (r && h) r.style.setProperty('--top', Math.max(0, Math.round(h.getBoundingClientRect().bottom)) + 'px'); });

  var CSS = '' +
    '#cvc .rtcst{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 14px 2px;font-size:13px;font-weight:600}' +
    '#cvc-rail{position:fixed;right:0;top:0;bottom:0;z-index:2147480000;width:72px;display:flex;flex-direction:column;align-items:center;gap:10px;padding:6px 0 14px;box-sizing:border-box;background:var(--fx-canvas,#FAF8F5);border-left:1px solid var(--n-200,#EAE6DF);font-family:var(--fx-body,Figtree,system-ui,sans-serif);overflow-y:auto;scrollbar-width:none}' +
    'html.cvc-has-rail body{padding-right:72px!important;box-sizing:border-box}' +
    'html[data-tone=dusk] #cvc-rail{background:#07090E;border-left-color:var(--hc-line,#374151)}' +
    '#cvc-btn{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;width:56px;min-height:56px;padding:6px 0;border-radius:14px;border:0;background:transparent;color:var(--n-800,#1E293B);font:600 11px var(--fx-body,Figtree,sans-serif);cursor:pointer;transition:background-color 160ms ease-out,transform 160ms ease-out}' +
    '#cvc-btn:hover,#cvc-btn[aria-expanded=true]{background:var(--n-100,#F4EFE6)}html[data-tone=dusk] #cvc-btn{color:#E5E7EB!important}#cvc-btn .ic{color:inherit}html[data-tone=dusk] #cvc-btn:hover,html[data-tone=dusk] #cvc-btn[aria-expanded=true]{background:var(--hc-hover,#1F2937)}' +
    '#cvc-btn:active{transform:translateY(1px)}#cvc-btn .n:empty{display:none}#cvc-btn .n{position:absolute;top:2px;right:4px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--accent,#C2410C);color:var(--hc-on-coral,#fff);font-size:11px;display:grid;place-items:center;border:2px solid var(--fx-canvas,#fff)}html[data-tone=dusk] #cvc-btn .n{border-color:#07090E}' +
    '#cvc-rail::before{content:"";position:absolute;left:0;right:0;top:var(--top,68px);border-top:1px solid var(--n-200,#EAE6DF)}html[data-tone=dusk] #cvc-rail::before{border-top-color:var(--hc-line,#374151)}#cvc-btn{margin-bottom:max(0px,calc(var(--top,68px) - 62px))}#cvc-rail .ini{display:block;width:100%;line-height:40px;text-align:center;color:#fff!important}#cvc-rail .more{color:#374151!important}html[data-tone=dusk] #cvc-rail .more{color:#E5E7EB!important}' +
    '#cvc-rail .live-lbl{font-size:10.5px;font-weight:700;color:#047857;text-align:center;line-height:1.2}#cvc-rail .live-lbl:empty{display:none}html[data-tone=dusk] #cvc-rail .live-lbl{color:#34D399}' +
    '#cvc-rail .faces{display:flex;flex-direction:column;align-items:center;gap:8px}#cvc-rail .face,#cvc-rail .more{display:grid;place-items:center;width:48px;height:48px;padding:0;border:0!important;border-radius:50%;background:transparent;cursor:pointer;transition:transform 160ms ease-out;box-shadow:none!important}' +
    '#cvc-rail .face:hover{transform:scale(1.06)}#cvc-rail .face:active{transform:scale(.97)}#cvc-rail .more{width:40px;height:40px;background:var(--n-100,#F4EFE6);color:#374151;font:700 12px inherit}html[data-tone=dusk] #cvc-rail .more{background:var(--hc-card,#111827);color:var(--hc-body,#E5E7EB)}' +
    '#cvc-rail .av{position:relative;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:hsl(var(--h) 45% 30%);color:#fff;font:700 13px var(--fx-body,Figtree,sans-serif)}' +
    '#cvc-rail .pres{position:absolute;right:-1px;bottom:-1px;width:12px;height:12px;border-radius:50%;border:2.5px solid var(--fx-canvas,#FAF8F5)}html[data-tone=dusk] #cvc-rail .pres{border-color:#07090E}#cvc-rail .pres.online{background:#34D399}#cvc-rail .pres.idle{background:#FBBF24}' +
    '#cvc-rail .pres.online::after{content:"";position:absolute;inset:-2.5px;border-radius:50%;border:2px solid #34D399;opacity:.55}' +
    '#cvc-rail :focus-visible{outline:2px solid var(--accent,#C2410C);outline-offset:2px}' +
    '@media (max-width:900px){html.cvc-has-rail body{padding-right:0!important}html #cvc-rail,html[data-tone=dusk] #cvc-rail{top:auto;bottom:calc(16px + env(safe-area-inset-bottom));right:16px;width:auto;padding:0;background:none;border:0;overflow:visible}#cvc-rail::before{display:none}html #cvc-btn{margin:0}#cvc-rail .faces,#cvc-rail .live-lbl{display:none}' +
      '#cvc-btn{width:56px;height:56px;border-radius:50%;background:var(--accent,#C2410C)!important;color:var(--hc-on-coral,#fff)!important;box-shadow:0 10px 28px -8px rgba(0,0,0,.5)}#cvc-btn .lbl{display:none}#cvc-btn.live::after{content:"";position:absolute;left:4px;bottom:4px;width:12px;height:12px;border-radius:50%;background:#34D399;border:2px solid #07090E}}' +
    '@media (prefers-reduced-motion:reduce){#cvc-rail .pres::after{animation:none}}' +
    '#cvc-scrim{position:fixed;inset:0;z-index:2147480500;background:rgba(7,9,14,.35);animation:cvc-fade .2s ease-out both}' +
    '#cvc{position:fixed;top:0;right:0;bottom:0;z-index:2147480600;width:min(440px,100%);display:flex;flex-direction:column;overflow:hidden;background:var(--fx-canvas,#FAF8F5);color:var(--n-800,#1E293B);border-left:1px solid var(--n-200,#EAE6DF);box-shadow:-24px 0 60px rgba(0,0,0,.3);font-family:var(--fx-body,Figtree,system-ui,sans-serif);animation:cvc-in .26s cubic-bezier(.2,.9,.3,1) both;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}' +
    '#cvc.out{animation:cvc-out .18s ease-in both}#cvc-scrim.out{animation:cvc-fadeout .18s ease-in both}' +
    '@keyframes cvc-in{from{transform:translateX(104%)}}@keyframes cvc-out{to{transform:translateX(104%)}}@keyframes cvc-fade{from{opacity:0}}@keyframes cvc-fadeout{to{opacity:0}}' +
    '#cvc .view{display:flex;flex-direction:column;min-height:0;flex:1}#cvc .in-list,#cvc .in-strip{animation:cvc-push .22s cubic-bezier(.2,.9,.3,1) both}#cvc .in-back{animation:cvc-pop .22s cubic-bezier(.2,.9,.3,1) both}' +
    '@keyframes cvc-push{from{transform:translateX(24px);opacity:0}}@keyframes cvc-pop{from{transform:translateX(-24px);opacity:0}}' +
    '#cvc .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}' +
    '#cvc .hd{display:flex;align-items:center;justify-content:space-between;padding:16px 16px 10px}#cvc h2{margin:0;font:600 20px/1.2 var(--fx-display,"Bricolage Grotesque",sans-serif);color:var(--n-900,#0F2E23)}' +
    '#cvc .ghost{min-height:36px;padding:0 12px;border-radius:10px;border:1px solid var(--n-300,#DDD6CA);background:transparent;color:inherit;font:600 13.5px inherit;cursor:pointer}#cvc .ghost:hover{background:var(--n-100,#F4EFE6)}' +
    '#cvc .seg{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:0 16px;padding:4px;border-radius:12px;background:var(--n-100,#F4EFE6)}' +
    '#cvc .seg button{min-height:36px;border:0;border-radius:9px;background:transparent;color:var(--n-600,#5F5C55);font:600 13.5px inherit;cursor:pointer;transition:background-color 160ms ease-out,color 160ms ease-out}' +
    '#cvc .seg button[aria-pressed=true]{background:var(--fx-card,#fff);color:var(--n-900,#0F2E23);box-shadow:0 1px 3px rgba(0,0,0,.18)}' +
    '#cvc .search{display:flex;align-items:center;gap:8px;margin:10px 16px 4px;padding:0 12px;min-height:40px;border-radius:12px;border:1px solid var(--n-300,#DDD6CA);background:var(--fx-card,#fff);color:var(--n-600,#5F5C55)}' +
    '#cvc .search input{flex:1;min-width:0;border:0!important;background:transparent!important;box-shadow:none!important;color:var(--n-800,#1E293B);font:400 14px inherit;outline:none;padding:0;min-height:38px}' +
    '#cvc .stripw{padding:10px 0 4px}#cvc .stripw .lbl{display:block;padding:0 16px 8px;font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--n-600,#5F5C55)}' +
    '#cvc .strip{display:flex;gap:6px;overflow-x:auto;padding:2px 12px 6px;scrollbar-width:none}#cvc .strip::-webkit-scrollbar{display:none}' +
    '#cvc .chip{flex:0 0 64px;display:flex;flex-direction:column;align-items:center;gap:6px;padding:4px 0;border:0;background:none;color:var(--n-700,#3F443E);font:500 12px inherit;cursor:pointer;border-radius:12px;transition:transform 160ms ease-out}#cvc .chip:hover{transform:translateY(-2px)}#cvc .chip:active{transform:translateY(1px)}' +
    '#cvc .chip .nm{max-width:60px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '#cvc .av{position:relative;flex:0 0 auto;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:hsl(var(--h) 45% 30%);color:#fff;font:700 14px inherit}#cvc .av.lg{width:40px;height:40px}#cvc .chip .av{width:52px;height:52px;font-size:16px}' +
    '#cvc .chip .av::before{content:"";position:absolute;inset:-3px;border-radius:50%;border:2px solid transparent}#cvc .chip .av:has(.pres.online)::before{border-color:#34D399}' +
    '#cvc .pres{position:absolute;right:-1px;bottom:-1px;width:13px;height:13px;border-radius:50%;border:2.5px solid var(--fx-canvas,#FAF8F5)}#cvc .pres.online{background:#34D399}#cvc .pres.idle{background:#FBBF24}' +
    '#cvc .pres.online::after{content:"";position:absolute;inset:-2.5px;border-radius:50%;border:2px solid #34D399;opacity:.55}' +
    '@keyframes cvc-pulse{0%{transform:scale(.9);opacity:.8}80%,100%{transform:scale(2);opacity:0}}' +
    '#cvc .list{flex:1;overflow-y:auto;padding:4px 8px 16px;display:flex;flex-direction:column;gap:2px}' +
    '#cvc .row{display:flex;align-items:center;gap:12px;width:100%;padding:10px 8px;border:0;border-radius:12px;background:transparent;color:inherit;text-align:left;font:inherit;cursor:pointer;transition:background-color 160ms ease-out}#cvc .row:hover{background:var(--n-100,#F4EFE6)}' +
    '#cvc .who{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}#cvc .top{display:flex;align-items:baseline;justify-content:space-between;gap:8px}' +
    '#cvc .who b{font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--n-900,#0F2E23)}#cvc .when{flex:0 0 auto;font-size:12px;color:var(--n-500,#8E897F)}' +
    '#cvc .st{font-size:12.5px;color:var(--n-600,#5F5C55);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#cvc .st.online{color:#047857}html[data-tone=dusk] #cvc .st.online{color:#34D399}#cvc .st.idle{color:#B45309}html[data-tone=dusk] #cvc .st.idle{color:#FBBF24}' +
    '#cvc .pv{font-size:13.5px;color:var(--n-600,#5F5C55);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#cvc .row.un .pv{color:var(--n-900,#0F2E23);font-weight:600}' +
    '#cvc .badge{flex:0 0 auto;min-width:22px;height:22px;padding:0 6px;border-radius:11px;background:var(--accent,#C2410C);color:var(--hc-on-coral,#fff);font-size:12px;font-weight:700;display:grid;place-items:center}' +
    '#cvc .zero{margin:28px 16px;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;color:var(--n-600,#5F5C55);font-size:14px;line-height:1.5}#cvc .zero b{color:var(--n-900,#0F2E23);font-size:15px}#cvc .zero .ic{color:var(--n-500,#8E897F)}' +
    '#cvc .skel{padding:8px 16px;display:flex;flex-direction:column;gap:14px}#cvc .srow{display:flex;gap:12px;align-items:center}#cvc .sav{width:44px;height:44px;border-radius:50%}#cvc .sl{flex:1;display:flex;flex-direction:column;gap:6px}#cvc .sl i{display:block;height:10px;border-radius:5px}#cvc .sl i+i{width:60%}' +
    '#cvc .sav,#cvc .sl i{background:linear-gradient(90deg,var(--n-100,#F4EFE6),var(--n-200,#EAE6DF),var(--n-100,#F4EFE6));background-size:200% 100%;animation:cvc-shim 1.2s linear infinite}@keyframes cvc-shim{to{background-position:-200% 0}}' +
    '#cvc .chead{display:flex;align-items:center;gap:10px;padding:12px 12px 10px;border-bottom:1px solid var(--n-200,#EAE6DF)}#cvc .chead .who b{font-size:16px}' +
    '#cvc .iconbtn{flex:0 0 auto;width:40px;height:40px;display:grid;place-items:center;border:0;border-radius:10px;background:transparent;color:var(--n-700,#3F443E);cursor:pointer;transition:background-color 160ms ease-out}#cvc .iconbtn:hover:not(:disabled){background:var(--n-100,#F4EFE6)}#cvc .iconbtn:disabled{opacity:.4;cursor:not-allowed}' +
    '#cvc .ghost.sm{min-height:32px;font-size:12.5px}' +
    '#cvc .hint{margin:8px 12px 0;font-size:12.5px;color:var(--n-600,#5F5C55)}#cvc .banner{margin:8px 12px 0;padding:8px 12px;border-radius:10px;background:rgba(251,191,36,.14);border:1px solid rgba(251,191,36,.4);font-size:13px}' +
    '#cvc .stream{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:6px}' +
    '#cvc .day{align-self:center;margin:8px 0 4px;font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--n-500,#8E897F)}' +
    '#cvc .m{max-width:82%;padding:9px 12px;border-radius:16px;font-size:14.5px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere;animation:cvc-rise .18s ease-out both}@keyframes cvc-rise{from{transform:translateY(6px);opacity:0}}' +
    '#cvc .m.me{align-self:flex-end;background:var(--accent,#C2410C);color:var(--hc-on-coral,#fff);border-bottom-right-radius:5px}#cvc .m.me a{color:inherit}' +
    '#cvc .m.them{align-self:flex-start;background:var(--fx-card,#fff);border:1px solid var(--n-200,#EAE6DF);border-bottom-left-radius:5px}' +
    '#cvc .m .code{margin:6px 0;padding:8px 10px;border-radius:8px;background:rgba(0,0,0,.28);overflow-x:auto;font:12.5px/1.45 ui-monospace,Menlo,monospace;white-space:pre}#cvc .m .ic2{padding:1px 5px;border-radius:5px;background:rgba(0,0,0,.2);font:12.5px ui-monospace,Menlo,monospace}' +
    '#cvc .m.card{display:flex;flex-direction:column;gap:4px;white-space:normal;background:var(--fx-card,#fff);color:var(--n-800,#1E293B);border:1px solid var(--n-200,#EAE6DF)}#cvc .m.card.me{border-color:var(--accent,#C2410C)}#cvc .m.card .k{font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--n-500,#8E897F)}#cvc .m.card .sub{font-size:13px;color:var(--n-600,#5F5C55)}#cvc .m.card .note{font-size:13.5px}#cvc .m.card a{font-size:13px;font-weight:600}#cvc .m.card.evc{flex-direction:row;align-items:flex-start;gap:12px;padding:12px;max-width:min(330px,88%)}#cvc .evc .eban{flex:0 0 52px;height:56px;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:linear-gradient(160deg,#C2410C,#D97706);color:#fff;box-shadow:0 6px 14px -8px rgba(194,65,12,.7)}#cvc .evc .emon{font-size:10.5px;font-weight:700;letter-spacing:.08em}#cvc .evc .eday{font-size:21px;font-weight:700;line-height:1}#cvc .evc .ebody{display:flex;flex-direction:column;gap:3px;min-width:0}#cvc .evc .ebody b{font-size:14.5px;line-height:1.3;overflow-wrap:anywhere}#cvc .evc .eacts{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;margin-top:6px}#cvc .evc .eview{min-height:32px;padding:0 12px;border:0;border-radius:8px;background:var(--accent,#C2410C);color:#fff;font:inherit;font-size:13px;font-weight:600;cursor:pointer}#cvc .evc .eview:hover{filter:brightness(1.08)}#cvc .evc .rsvp{display:flex;gap:6px;margin-top:6px}#cvc .evc .rsvp button{min-height:30px;padding:0 10px;border-radius:999px;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;border:1px solid var(--n-300,#DDD6CA);background:var(--fx-card,#fff);color:var(--n-800,#1E293B)}#cvc .evc .rsvp .yes{border-color:#15803D;color:#15803D}#cvc .evc .rsvp button:hover{background:var(--n-100,#F4EFE6)}' +
    '#cvc .m.pic{padding:4px;background:var(--fx-card,#fff);border:1px solid var(--n-200,#EAE6DF)}#cvc .m.pic img{display:block;max-width:100%;border-radius:12px}' +
    '#cvc .meta{font-size:11.5px;color:var(--n-500,#8E897F)}#cvc .meta.me{align-self:flex-end}' +
    '#cvc .typing{display:flex;gap:4px;padding:12px 14px}#cvc .typing i{width:7px;height:7px;border-radius:50%;background:var(--n-500,#8E897F);animation:cvc-dot 1.2s ease-in-out infinite}#cvc .typing i:nth-child(2){animation-delay:.15s}#cvc .typing i:nth-child(3){animation-delay:.3s}' +
    '@keyframes cvc-dot{0%,60%,100%{transform:translateY(0);opacity:.4}30%{transform:translateY(-4px);opacity:1}}' +
    '#cvc .m.card.meet{gap:5px}#cvc .m.card.meet .acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}#cvc .m.card.meet .yes{border-color:var(--accent,#C2410C)}' +
    '#cvc .err{margin:6px 12px;padding:8px 12px;border-radius:10px;background:rgba(248,113,113,.14);font-size:13px}' +
    '#cvc .composer{border-top:1px solid var(--n-200,#EAE6DF);padding:8px 10px 10px;background:var(--fx-canvas,#FAF8F5)}' +
    '#cvc .cbar{display:flex;align-items:flex-end;gap:4px}#cvc .tools{display:flex}#cvc .tools .iconbtn{width:36px;height:40px}' +
    '#cvc textarea{flex:1;min-width:0;min-height:40px;max-height:140px;padding:9px 12px;border-radius:12px;border:1px solid var(--n-300,#DDD6CA);background:var(--fx-card,#fff);color:inherit;font:400 15px/1.4 inherit;resize:none}' +
    '#cvc .sendbtn{flex:0 0 auto;width:40px;height:40px;display:grid;place-items:center;border:0;border-radius:12px;background:var(--accent,#C2410C);color:var(--hc-on-coral,#fff);cursor:pointer;transition:transform 160ms ease-out}#cvc .sendbtn:active{transform:translateY(1px)}#cvc .sendbtn:disabled{opacity:.5}' +
    '#cvc .emoji{display:grid;grid-template-columns:repeat(8,1fr);gap:2px;margin-bottom:6px;padding:6px;border-radius:12px;background:var(--fx-card,#fff);border:1px solid var(--n-200,#EAE6DF)}#cvc .emoji button{height:36px;border:0;border-radius:8px;background:transparent;font-size:20px;cursor:pointer}#cvc .emoji button:hover{background:var(--n-100,#F4EFE6)}' +
    '#cvc :focus-visible{outline:2px solid var(--accent,#C2410C);outline-offset:2px}' +
    '@media (prefers-reduced-motion:reduce){#cvc,#cvc-scrim,#cvc .view,#cvc .m,#cvc .pres::after,#cvc .typing i,#cvc .sav,#cvc .sl i{animation:none!important}}' +
    '@media (max-width:520px){#cvc{width:100%;border-left:0}}' +
    '#cvc button{outline-offset:2px}#cvc .seg button,#cvc .seg button[aria-pressed=true]{border:0!important;outline:0;box-shadow:none}#cvc .seg button[aria-pressed=true]{box-shadow:0 1px 3px rgba(0,0,0,.25)!important}#cvc .seg button:focus-visible{outline:2px solid var(--accent,#C2410C)}' +
    '#cvc .chip,#cvc .row,#cvc .iconbtn{border:0!important;background-color:transparent;box-shadow:none!important}#cvc .row:hover,#cvc .iconbtn:hover:not(:disabled){background-color:var(--n-100,#F4EFE6)}html[data-tone=dusk] #cvc .row:hover,html[data-tone=dusk] #cvc .iconbtn:hover:not(:disabled){background-color:var(--hc-hover)}' +
    '#cvc .m a{color:inherit!important;-webkit-text-fill-color:currentColor;text-decoration:underline;text-underline-offset:2px}#cvc .m.card a{color:var(--accent,#C2410C)!important}' +
    'html[data-tone=dusk] #cvc-scrim{background:rgba(0,0,0,.55)}#cvc-scrim{backdrop-filter:blur(2px)}' +
    '#cvc textarea{box-sizing:border-box;min-height:40px!important;line-height:1.4!important;padding:9px 12px!important}' +
    '#cvm{display:none!important}';
  function css() { if (!document.getElementById('cvc-css')) document.head.appendChild(el('style', { id: 'cvc-css', text: CSS })); }

  // ---------- keyboard ----------
  document.addEventListener('keydown', function (e) {
    if (e.altKey && e.code === 'KeyM') { e.preventDefault(); S.open ? closeDrawer() : openDrawer(); return; }
    if (!D) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (S.emoji) { S.emoji = false; paint(); return; } closeDrawer(); return; }
    if (e.altKey && e.key === 'ArrowLeft' && S.view === 'chat') { e.preventDefault(); backToList(); return; }
    var t = e.target, typing = t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT');
    if (e.key === '/' && !typing && S.view === 'list') { e.preventDefault(); var q = D.dlg.querySelector('#cvc-q'); if (q) q.focus(); return; }
    if (e.key !== 'Tab') return;   // keep focus inside the drawer
    var fs = [].slice.call(D.dlg.querySelectorAll('button:not([disabled]),a[href],input:not([type=file]),textarea')).filter(function (n) { return n.offsetParent !== null; });
    if (!fs.length) return;
    if (!D.dlg.contains(document.activeElement)) { e.preventDefault(); fs[0].focus(); return; }
    if (e.shiftKey && document.activeElement === fs[0]) { e.preventDefault(); fs[fs.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === fs[fs.length - 1]) { e.preventDefault(); fs[0].focus(); }
  }, true);

  // ---------- public API (replaces caravan-messages.js and caravan-dm.js) ----------
  function personFrom(f) {
    if (!f) return null;
    var id = String(f.id != null ? f.id : f.friend_id || '');
    var known = personById(id);
    return known ? Object.assign({}, known) : { id: id, name: f.name || nm(f), school: f.school || '', real: !!(S.sbIn && WEBSITE), role: '' };
  }
  window.CaravanMessages = {
    open: function (f) { var p = personFrom(f); if (p) openChat(p); },
    show: function (f) { if (!f || f === 'list') { S.view = 'list'; S.active = null; openDrawer(); return; } var p = personFrom(f); if (p) openChat(p); },
    close: function () { closeDrawer(); }, isOpen: function () { return !!S.open; },
    refresh: function () { return load(); },
    repaint: function () { if (S.open) paint(); },                                   // caravan-calls.js: call cards changed
    me: function () { return S.me; }, person: function (id) { return personById(String(id)); },
    activeId: function () { return S.open && S.view === 'chat' && S.active ? S.active.id : null; },
    activeOther: function () { return S.active ? { id: S.active.id, name: S.active.name, school: S.active.school } : null; },
    postBody: postBody, eventBody: eventBody, parseEvent: parseEvent, plain: plain,
    sendTo: function (f, body) {   // caravan-meetup.js: send one message to a friend without opening the chat
      var c = sb(), id = String(f && (f.id != null ? f.id : f.friend_id) || '');
      if (!c || !id) return Promise.reject(new Error('Log in to send messages.'));
      return c.rpc('send_message', { p_to: id, p_body: String(body) }).then(function (r) {
        if (r.error) throw new Error(friendlyErr(r.error.message));
        if (S.active && S.active.id === id) loadChat(true); else load();
        return r.data;
      });
    }
  };
  window.CaravanDM = {
    // opts.draft (Nov 10, 2026): pre-fills the message box (not sent), e.g. Marketplace "Contact seller"
    open: function (st, opts) { if (!st || st.id == null) return; openChat({ id: String(st.id), name: st.name || 'Student', school: st.school || '', real: false });
      if (opts && opts.draft) { S.draft = String(opts.draft).slice(0, 2000); paint(); setTimeout(function () { var ta = document.getElementById('cvc-text'); if (ta) { ta.value = S.draft; try { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) {} } }, 60); } },
    post: function (st, text, opts) {   // opts.quiet: don't open the chat (sharing to several people at once)
      if (!st || st.id == null || !text) return;
      var id = String(st.id), t = S.threads[id] || (S.threads[id] = { name: st.name || 'Student', school: st.school || '', msgs: [] });
      t.msgs = (t.msgs || []).concat([{ text: String(text).slice(0, 2000), at: new Date().toISOString() }]).slice(-200); t.updated = new Date().toISOString();
      persist(); S.convs = convsFromThreads();
      var p = { id: id, name: t.name, school: t.school, real: false };
      if (opts && opts.quiet) { if (S.active && S.active.id === id) S.msgs = threadMsgs(t); paint(); } else openChat(p);
      if (parseEvent(String(text)) || (window.CaravanMeetup && window.CaravanMeetup.parse(String(text)))) simReply(p);
    },
    threads: function () { return S.threads; },
    // caravan-market-deal.js (Marketplace drawer): read one thread, add a message without opening the drawer, clear a demo thread
    thread: function (id) { return S.threads[String(id)] || null; },
    append: function (st, text, opts) {
      if (!st || st.id == null || !text) return;
      var id = String(st.id), t = S.threads[id] || (S.threads[id] = { name: st.name || 'Student', school: st.school || '', msgs: [] }), at = new Date().toISOString();
      t.msgs = (t.msgs || []).concat([opts && opts.them ? { from: 'them', text: String(text).slice(0, 4000), at: at } : { text: String(text).slice(0, 4000), at: at }]).slice(-200); t.updated = at;
      persist(); S.convs = convsFromThreads(); if (S.active && S.active.id === id) S.msgs = threadMsgs(t); paint(); badge();
    },
    clear: function (id) { delete S.threads[String(id)]; persist(); S.convs = convsFromThreads(); paint(); badge(); }
  };
  window.CaravanPresence = { state: function (id) { return presenceOf(id).state; }, online: function (id) { return presenceOf(id).state === 'online'; } };

  // ---------- boot ----------
  function connectStore() {
    S.threads = local() || {};
    if (!window.claude || !window.claude.use) return;
    Promise.all([window.claude.use('db'), window.claude.use('user')]).then(function (r) {
      var db = r[0], user = r[1]; if (!db || !user) return;
      return Promise.resolve(user.id()).then(function (uid) {
        if (!uid) return; PV.db = db; PV.uid = uid;
        db.doc('data/users/' + uid + '/dms').onSnapshot(function (snap) {
          var d = snap.exists ? JSON.parse(JSON.stringify(snap.data())) : null;
          if (d && d.threads && typeof d.threads === 'object') { if (S.active && !d.threads[S.active.id] && S.threads[S.active.id]) d.threads[S.active.id] = S.threads[S.active.id]; S.threads = d.threads; S.convs = S.sbIn ? S.convs : convsFromThreads(); if (S.active && !S.active.real && S.threads[S.active.id]) S.msgs = threadMsgs(S.threads[S.active.id]); paint(); }
        }, function () {});
      });
    }).catch(function () {});
  }
  var pend = false;
  function boot() {
    css(); connectStore(); placeButton(); setTimeout(load, 800);
    new MutationObserver(function () { if (!pend) { pend = true; setTimeout(function () { pend = false; placeButton(); }, 150); } }).observe(document.body, { childList: true, subtree: true });
    setInterval(simTick, 10000);
    try { if (window.CaravanAuth && window.CaravanAuth.onChange) window.CaravanAuth.onChange(function () { S.loading = true; load(); }); } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
