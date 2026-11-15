/* Caravan: LinkedIn-style connection requests and the notification bell.
   - Connect on a student's card sends a real request (Supabase connections.sql).
   - The bell (in the header, next to Log out, for students logged in to a Caravan account) shows a count of new
     requests; its panel lists each request with Accept / Decline, and tells you when someone accepted yours.
   - The bell also lists your conversations (unread first; unread messages count toward the red number).
     Tapping one opens that chat in My Messages on the Community page, from any page.
   - Accept makes you friends (My Messages, event invites). Decline is private: the sender keeps seeing "Request sent".
   API: window.CaravanConnect = { status(uid) -> 'friends'|'incoming'|'pending'|'', send(uid), accept(uid), signedIn() }
   and a 'caravan-connect' window event whenever anything changes. All text is set with textContent. */
(function () {
  'use strict';
  var S = { sbIn: false, items: [], friends: {}, convs: [], open: false, busy: {}, err: '', loaded: false, timer: null };
  var SEEN_KEY = 'caravan.bell.seen';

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
    var c = sb(); if (!c) return Promise.resolve(false);
    return c.auth.getSession().then(function (r) { return !!(r && r.data && r.data.session); }).catch(function () { return false; });
  }
  function nm(x) { return ((x.first_name || '') + ' ' + (x.last_name || '')).trim() || 'A Caravan student'; }
  function initials(n) { return n.split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join(''); }
  function seen() { try { return localStorage.getItem(SEEN_KEY) || ''; } catch (e) { return ''; } }
  function markSeen() { try { localStorage.setItem(SEEN_KEY, new Date().toISOString()); } catch (e) {} }
  function changed() { try { window.dispatchEvent(new Event('caravan-connect')); } catch (e) {} drawBells(); }
  function friendly(m) {
    m = m || '';
    return /not_visible/.test(m) ? 'This student isn’t accepting requests right now.'
      : /too_many/.test(m) ? 'You’ve sent a lot of requests today. Try again tomorrow.'
      : /schema cache|connection_request/.test(m) ? 'Connection requests aren’t set up in Caravan’s database yet (run connections.sql in Supabase).'
      : 'Couldn’t reach Caravan. Try again.';
  }

  // ---------- data ----------
  function load() {
    return signedIn().then(function (yes) {
      S.sbIn = yes;
      if (!yes) { S.items = []; S.friends = {}; S.convs = []; S.loaded = true; changed(); return; }
      var convs = sb().rpc('my_conversations').then(function (r) { if (!r.error) S.convs = r.data || []; }, function () {});   // messages (messages.sql); quiet if not set up
      return Promise.all([sb().rpc('my_connection_requests'), sb().rpc('my_friends'), convs]).then(function (r) {
        S.loaded = true;
        if (r[0].error) S.err = friendly(r[0].error.message); else { S.err = ''; S.items = r[0].data || []; celebrateAccepted(); }
        if (!r[1].error) { S.friends = {}; (r[1].data || []).forEach(function (f) { S.friends[f.id] = true; }); }
        changed();
      }, function () { S.loaded = true; changed(); });
    });
  }
  function status(uid) {
    if (!uid) return '';
    if (S.friends[uid]) return 'friends';
    var it = S.items.filter(function (x) { return x.other_id === uid; })[0];
    if (!it) return '';
    return it.kind === 'incoming' ? 'incoming' : it.kind === 'accepted' ? 'friends' : 'pending';   // a declined request still reads "pending" to the sender
  }
  function send(uid) {
    if (!S.sbIn || !uid) return Promise.resolve('');
    return sb().rpc('send_connection_request', { p_to: uid }).then(function (r) {
      if (r.error) { S.err = friendly(r.error.message); changed(); throw new Error(S.err); }
      if (r.data === 'connected' || r.data === 'already_friends') { S.friends[uid] = true; refreshOthers(); }
      return load().then(function () { return r.data; });
    });
  }
  function respond(it, accept) {
    S.busy[it.id] = true; drawBells();
    sb().rpc('respond_connection_request', { p_id: it.id, p_accept: accept }).then(function (r) {
      S.busy[it.id] = false;
      if (r.error) { S.err = friendly(r.error.message); drawBells(); return; }
      if (accept) { S.friends[it.other_id] = true; refreshOthers(); celebrateIt(it); }
      S.items = S.items.filter(function (x) { return x.id !== it.id; });
      load();
    }, function () { S.busy[it.id] = false; S.err = friendly(''); drawBells(); });
  }
  // School celebration (caravan-school.js) when a connection is made: you accepted, or someone accepted yours (once each, last 7 days)
  var CEL_KEY = 'caravan.celebrated';
  function celebrateIt(it) {
    try { if (window.CaravanSchool) window.CaravanSchool.celebrate({ name: nm(it), school: it.school || '' }, { source: 'bell' }); } catch (e) {}   // bell / accepted elsewhere: not a Connect tap on Community, so the short notice
    try { window.dispatchEvent(new CustomEvent('caravan-connected', { detail: { id: String(it.other_id), name: nm(it), school: it.school || '', type: it.segment || '', major: it.major || '', country: it.country || '', real: true } })); } catch (e) {}   // caravan-meetup.js: one-time "meet up?" card
  }
  function celebrateAccepted() {
    var seen = {}; try { seen = JSON.parse(localStorage.getItem(CEL_KEY) || '{}') || {}; } catch (e) {}
    var fresh = S.items.filter(function (x) { return x.kind === 'accepted' && !seen[x.id] && x.responded_at && Date.now() - new Date(x.responded_at).getTime() < 7 * 864e5; });
    if (!fresh.length) return;
    fresh.forEach(function (x) { seen[x.id] = 1; });
    try { localStorage.setItem(CEL_KEY, JSON.stringify(seen)); } catch (e) {}
    celebrateIt(fresh[0]);   // one moment at a time; the bell lists the rest
  }
  function accept(uid) { var it = S.items.filter(function (x) { return x.kind === 'incoming' && x.other_id === uid; })[0]; if (it) respond(it, true); }
  function refreshOthers() {   // new friend: update My Messages and the friends list
    try { if (window.CaravanMessages && window.CaravanMessages.refresh) window.CaravanMessages.refresh(); } catch (e) {}
  }

  // ---------- bell ----------
  var CSS = '' +
    '.cvb{position:relative;display:inline-flex}' +
    '.cvb .bell{position:relative;width:44px;height:44px;border:1px solid #D6CCBD;border-radius:10px;background:#fff;color:#44403C;display:flex;align-items:center;justify-content:center;cursor:pointer}' +
    '.cvb .bell:focus-visible,.cvb button:focus-visible{outline:3px solid #D97706;outline-offset:2px}' +
    '.cvb .n{position:absolute;top:-6px;right:-6px;min-width:20px;height:20px;padding:0 5px;border-radius:999px;background:#E2622B;color:#fff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;border:2px solid #FFFDF8;font-family:Figtree,system-ui,sans-serif}' +
    '.cvb .panel{position:absolute;right:0;top:calc(100% + 8px);z-index:1000;width:min(360px,calc(100vw - 24px));max-height:70vh;overflow:auto;background:#fff;color:#1E293B;border:1px solid #EDE4D6;border-radius:14px;box-shadow:0 14px 34px rgba(120,72,28,.22);font-family:Figtree,system-ui,sans-serif;text-align:left}' +
    '.cvb .ph{display:flex;align-items:center;justify-content:space-between;padding:14px 16px 10px;border-bottom:1px solid #F0E9DD}.cvb .ph b{font-family:Newsreader,Georgia,serif;font-size:17px}' +
    '.cvb h4{margin:10px 16px 4px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#57534E}' +
    '.cvb .it{display:flex;gap:12px;padding:10px 16px;align-items:flex-start}.cvb .it+.it{border-top:1px solid #FBF7F0}' +
    '.cvb .av{flex:0 0 40px;width:40px;height:40px;border-radius:50%;background:#FED7AA;color:#1E293B;font-weight:700;font-size:14px;display:flex;align-items:center;justify-content:center}' +
    '.cvb .tx{flex:1;min-width:0;font-size:14px;line-height:1.4}.cvb .tx b{font-weight:700}.cvb .tx small{display:block;color:#57534E;font-size:13px}' +
    '.cvb .acts{display:flex;gap:8px;margin-top:8px}' +
    '.cvb .acts button{min-height:36px;padding:0 14px;border-radius:999px;font:inherit;font-size:14px;font-weight:600;cursor:pointer}' +
    '.cvb .ok{border:0;background:#C2410C;color:#fff}.cvb .no{border:1px solid #D6CCBD;background:#fff;color:#1E293B}' +
    '.cvb .msg{width:100%;border:0;background:#fff;font:inherit;color:inherit;text-align:left;cursor:pointer;align-items:center}.cvb .msg:hover{background:#FDFBF7}.cvb .msg.new .tx small{color:#1E293B;font-weight:600}' +
    '.cvb .msg .tx small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cvb .cnt{min-width:22px;height:22px;padding:0 6px;border-radius:999px;background:#C2410C;color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center}.cvb .when{font-size:12px;color:#57534E}' +
    '.cvb .all{display:block;width:calc(100% - 32px);margin:6px 16px 14px;min-height:40px;border:1px solid #C2410C;border-radius:10px;background:#fff;color:#C2410C;font:inherit;font-size:14px;font-weight:600;cursor:pointer}' +
    '.cvb .empty{padding:18px 16px;font-size:14px;color:#57534E;line-height:1.5}.cvb .bad{margin:10px 16px;padding:8px 10px;border-radius:8px;background:#FEF2F2;color:#991B1B;font-size:13px}';
  var ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
  function counts() {
    var inc = S.items.filter(function (x) { return x.kind === 'incoming'; });
    var s0 = seen();
    var acc = S.items.filter(function (x) { return x.kind === 'accepted' && (!s0 || String(x.responded_at) > s0); });
    var unread = S.convs.reduce(function (a, x) { return a + (x.unread || 0); }, 0);
    var convs = S.convs.filter(function (x) { return x.last_at; }).sort(function (a, b) { return ((b.unread ? 1 : 0) - (a.unread ? 1 : 0)) || String(b.last_at).localeCompare(String(a.last_at)); });
    return { inc: inc, acc: S.items.filter(function (x) { return x.kind === 'accepted'; }), newAcc: acc, unread: unread, convs: convs, n: inc.length + acc.length + unread };
  }
  function ago(t) {
    var d = (Date.now() - new Date(t).getTime()) / 60000;
    if (!(d >= 0)) return '';
    return d < 1 ? 'now' : d < 60 ? Math.floor(d) + 'm' : d < 1440 ? Math.floor(d / 60) + 'h' : Math.floor(d / 1440) + 'd';
  }
  // Opens My Messages (on the Community page) from anywhere, optionally straight into one chat.
  function openMessages(f) {
    if (window.CaravanMessages && window.CaravanMessages.show) window.CaravanMessages.show(f);
  }
  function bellFor(root) {
    var c = counts();
    var wrap = el('div', { class: 'cvb' });
    var btn = el('button', { type: 'button', class: 'bell', 'aria-haspopup': 'true', 'aria-expanded': String(S.open),
      'aria-label': 'Notifications' + (c.n ? ', ' + c.n + ' new' : ''), onclick: function (e) { e.stopPropagation(); S.open = !S.open; if (!S.open) markSeen(); drawBells(); } });
    btn.innerHTML = ICON;   // fixed icon markup only
    if (c.n) btn.appendChild(el('span', { class: 'n', 'aria-hidden': 'true', text: c.n > 99 ? '99+' : String(c.n) }));
    wrap.appendChild(btn);
    if (S.open) {
      var p = el('div', { class: 'panel', role: 'dialog', 'aria-label': 'Notifications', onclick: function (e) { e.stopPropagation(); } });
      p.appendChild(el('div', { class: 'ph' }, [el('b', { text: 'Notifications' })]));
      if (S.err) p.appendChild(el('div', { class: 'bad', role: 'alert', text: S.err }));
      if (c.inc.length) {
        p.appendChild(el('h4', { text: 'Connection requests (' + c.inc.length + ')' }));
        c.inc.forEach(function (it) {
          var n = nm(it), busy = !!S.busy[it.id];
          p.appendChild(el('div', { class: 'it' }, [
            el('span', { class: 'av', 'aria-hidden': 'true', text: initials(n) }),
            el('div', { class: 'tx' }, [el('b', { text: n }), ' wants to connect',
              el('small', { text: [it.segment === 'current' ? 'Current student' : it.segment === 'incoming' ? 'Incoming student' : '', it.school, it.country ? 'From ' + it.country : ''].filter(Boolean).join(' · ') }),
              el('div', { class: 'acts' }, [
                el('button', { type: 'button', class: 'ok', disabled: busy, 'aria-label': 'Accept request from ' + n, text: 'Accept', onclick: function () { respond(it, true); } }),
                el('button', { type: 'button', class: 'no', disabled: busy, 'aria-label': 'Decline request from ' + n, text: 'Decline', onclick: function () { respond(it, false); } })])])
          ]));
        });
      }
      if (c.acc.length) {
        p.appendChild(el('h4', { text: 'Accepted your request' }));
        c.acc.forEach(function (it) {
          var n = nm(it);
          p.appendChild(el('div', { class: 'it' }, [el('span', { class: 'av', 'aria-hidden': 'true', text: initials(n) }),
            el('div', { class: 'tx' }, [el('b', { text: n }), ' accepted your request. You can message them now.', el('small', { text: it.school || '' })])]));
        });
      }
      if (c.convs.length || S.convs.length) {
        p.appendChild(el('h4', { text: 'Messages' + (c.unread ? ' (' + c.unread + ' unread)' : '') }));
        c.convs.slice(0, 5).forEach(function (cv) {
          var n = nm(cv), u = cv.unread || 0;
          p.appendChild(el('button', { type: 'button', class: 'it msg' + (u ? ' new' : ''), 'aria-label': 'Open chat with ' + n + (u ? ', ' + u + ' unread' : ''),
            onclick: function () { S.open = false; markSeen(); drawBells(); openMessages({ id: cv.friend_id, first_name: cv.first_name, last_name: cv.last_name, school: cv.school }); } }, [
            el('span', { class: 'av', 'aria-hidden': 'true', text: initials(n) }),
            el('span', { class: 'tx' }, [el('b', { text: n }), el('small', { text: (cv.last_from_me ? 'You: ' : '') + (window.CaravanMessages && window.CaravanMessages.plain ? window.CaravanMessages.plain(cv.last_body) : String(cv.last_body || '')).slice(0, 80) })]),
            u ? el('span', { class: 'cnt', 'aria-hidden': 'true', text: String(u) }) : el('span', { class: 'when', text: ago(cv.last_at) })]));
        });
        if (!c.convs.length) p.appendChild(el('div', { class: 'empty', text: 'No messages yet. Message a student you’re connected with from Community.' }));
        p.appendChild(el('button', { type: 'button', class: 'all', text: 'Open My Messages', onclick: function () { S.open = false; markSeen(); drawBells(); openMessages(null); } }));
      }
      if (!c.inc.length && !c.acc.length && !S.convs.length) p.appendChild(el('div', { class: 'empty', text: 'No new notifications. Connection requests and messages show up here.' }));
      wrap.appendChild(p);
    }
    return wrap;
  }
  function drawBells() {
    if (!document.getElementById('cvb-css')) document.head.appendChild(el('style', { id: 'cvb-css', text: CSS }));
    [].slice.call(document.querySelectorAll('.caravan-bell-root')).forEach(function (root) {
      root.textContent = '';
      if (S.sbIn) root.appendChild(bellFor(root));
    });
  }

  function boot() {
    var mo = new MutationObserver(function () {
      var roots = document.querySelectorAll('.caravan-bell-root');
      for (var i = 0; i < roots.length; i++) if (!roots[i].firstChild && S.sbIn) { drawBells(); break; }
    });
    mo.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('click', function () { if (S.open) { S.open = false; markSeen(); drawBells(); } });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.open) { S.open = false; markSeen(); drawBells(); } });
    window.addEventListener('focus', load);
    try { if (window.CaravanAuth && window.CaravanAuth.onChange) window.CaravanAuth.onChange(function () { load(); }); } catch (e) {}
    load(); setTimeout(load, 3000);
    S.timer = setInterval(function () { if (!document.hidden) load(); }, 30000);
  }
  window.CaravanConnect = { status: status, send: send, accept: accept, refresh: load, signedIn: function () { return S.sbIn; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
