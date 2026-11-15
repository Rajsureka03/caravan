/* Caravan: "My Messages" panel on the Community page.
   - A collapsible panel on the RIGHT side of the Community page, opened and closed with the ‹ › button.
   - Collapsed: a slim rail with your connections' initials (unread dots); the page leaves room for it.
   - Expanded: "My Messages" lists everyone you're connected with (last message, unread count);
     tap a friend to chat inside the panel. Phones get the same rail, slimmer, opening almost full width.
   - Shown while #caravan-messages-root (data-name, data-school) is on the page (Community; Find colleges for prospective
     students) and the student is logged in to a Caravan account; in the claude.ai preview it shows this device's chats.
   Data: Supabase messages.sql (send_message, my_conversations, conversation, mark_read) — friends only,
   only the two people in a conversation can read it. Without a Caravan account (the claude.ai preview)
   it lists the conversations kept on this device by CaravanDM and says messages aren't delivered there.
   All text is set with textContent. */
(function () {
  'use strict';
  var S = { root: null, host: null, open: false, view: 'list', friend: null, convs: [], msgs: [], sbIn: false, loaded: false,
    err: '', draft: '', sending: false, timer: null, mobile: false };
  try { S.open = localStorage.getItem('caravan.msgs.open') === '1'; } catch (e) {}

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
  function isPreview() { return !!(window.claude && window.claude.use) && !window.CARAVAN_WEBSITE; }   // claude.ai preview: no Caravan accounts
  function nm(x) { return ((x.first_name || '') + ' ' + (x.last_name || '')).trim() || x.name || 'Caravan friend'; }
  function initials(n) { return String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join('') || '?'; }
  var HUES = ['#D97706', '#FED7AA', '#F4A68C', '#FDBA74', '#E8C1E0', '#C9DC8E'];
  function hue(id) { var h = 0; String(id).split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return HUES[h % HUES.length]; }
  function ago(t) {
    if (!t) return ''; var d = (Date.now() - Date.parse(t)) / 6e4;
    if (d < 1) return 'now'; if (d < 60) return Math.floor(d) + 'm'; if (d < 1440) return Math.floor(d / 60) + 'h';
    return new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
  }
  function totalUnread() { return S.convs.reduce(function (a, c) { return a + (c.unread || 0); }, 0); }
  function attr(k) { return S.root ? (S.root.getAttribute('data-' + k) || '').trim() : ''; }
  function friendlyErr(m) {
    m = m || '';
    return /not_friends/.test(m) ? 'You can only message students you’re connected with.'
      : /too_many/.test(m) ? 'You’ve sent a lot of messages today. Try again tomorrow.'
      : /too_long/.test(m) ? 'That message is too long (2,000 characters max).'
      : /schema cache|send_message|my_conversations|conversation|mark_read/.test(m) ? 'Messages aren’t set up in Caravan’s database yet (run messages.sql in Supabase).'
      : 'Couldn’t reach Caravan. Check your connection and try again.';
  }

  var CSS = '' +
    '#cvm{position:fixed;z-index:900;font-family:Figtree,system-ui,sans-serif;color:#1E293B}' +
    '#cvm *{box-sizing:border-box}' +
    '#cvm .card{background:#fff;border:1px solid #EDE4D6;border-radius:18px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07);box-shadow:0 10px 30px rgba(120,72,28,.14);display:flex;flex-direction:column;height:100%;overflow:hidden}' +
    '#cvm{right:16px;top:100px;bottom:16px}' +
    '#cvm.closed{width:112px}#cvm.opened{width:460px}' +
    '#cvm.mob{right:8px;bottom:8px}#cvm.mob.closed{width:60px}#cvm.mob.opened{width:calc(100vw - 24px);max-width:480px}' +
    '#cvm.mob.closed .av{width:38px;height:38px;font-size:13px}#cvm.mob.closed .logo{width:32px;height:32px}' +
    '#cvm .tog{position:absolute;left:-14px;top:22px;width:30px;height:30px;border-radius:50%;border:1px solid #EDE4D6;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.12);display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:2;color:#1E293B}' +
    '#cvm .tog:focus-visible,#cvm button:focus-visible,#cvm textarea:focus-visible{outline:3px solid #D97706;outline-offset:2px}' +
    '#cvm .head{display:flex;align-items:center;gap:10px;padding:18px 18px 14px}' +
    '#cvm.closed .head{justify-content:center;padding:18px 0 14px}' +
    '#cvm .logo{width:36px;height:36px;border-radius:10px;background:#1E293B;color:#D97706;display:flex;align-items:center;justify-content:center;flex:0 0 auto;position:relative}' +
    '#cvm .logo .n{position:absolute;top:-6px;right:-8px;min-width:20px;height:20px;padding:0 5px;border-radius:999px;background:#E2622B;color:#fff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;border:2px solid #fff}' +
    '#cvm h2{margin:0;font-family:Newsreader,Georgia,serif;font-size:20px;font-weight:700}' +
    '#cvm .list{flex:1;overflow-y:auto;padding:6px 10px;display:flex;flex-direction:column;gap:2px}' +
    '#cvm .row{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;padding:8px 10px;border:0;border-radius:14px;background:transparent;text-align:left;font:inherit;color:inherit;cursor:pointer}' +
    '#cvm .row:hover{background:#FBF7F0}#cvm .row.on{background:#FDF1E7}' +
    '#cvm.closed .row{justify-content:center;padding:6px 0}' +
    '#cvm .av{position:relative;flex:0 0 auto;width:42px;height:42px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;color:#1E293B}' +
    '#cvm .av .dot{position:absolute;left:-1px;bottom:1px;width:11px;height:11px;border-radius:50%;background:#E2622B;border:2px solid #fff}' +
    '#cvm .who{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}' +
    '#cvm .who b{font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '#cvm .who span{font-size:13px;color:#57534E;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '#cvm .who span.unread{color:#1E293B;font-weight:600}' +
    '#cvm .when{font-size:12px;color:#57534E;flex:0 0 auto;align-self:flex-start;margin-top:4px}' +
    '#cvm .badge{flex:0 0 auto;min-width:22px;height:22px;padding:0 6px;border-radius:999px;background:#E2622B;color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center}' +
    '#cvm .sep{height:1px;background:#F0E9DD;margin:4px 0}' +
    '#cvm .bring{margin:4px 14px 8px;padding:10px 12px;border-radius:12px;background:#FFF7ED;border:1px solid #F3E2CC;display:flex;flex-direction:column;gap:8px}#cvm .bring b{font-size:13.5px;color:#1E293B}' +
    '#cvm .bbtns{display:flex;flex-wrap:wrap;gap:6px}#cvm .bb{min-height:34px;padding:0 12px;border-radius:999px;border:1px solid #E5DCCD;background:#fff;color:#44403C;font:inherit;font-size:13px;font-weight:700;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}' +
    '#cvm .bb.wa{background:#25D366;border-color:#25D366;color:#073B1E}#cvm .bb.li{background:#0A66C2;border-color:#0A66C2;color:#fff}#cvm .bb:focus-visible{outline:3px solid #D97706;outline-offset:2px}' +
    '#cvm .bn{font-size:12.5px;line-height:1.4;color:#57534E}' +
    '#cvm .note{margin:6px 14px;padding:10px 12px;border-radius:12px;background:#FBF7F0;font-size:13px;line-height:1.45;color:#44403C}' +
    '#cvm .bad{margin:6px 14px;padding:10px 12px;border-radius:12px;background:#FEF2F2;color:#991B1B;font-size:13px;line-height:1.45}' +
    '#cvm .me{display:flex;align-items:center;gap:12px;padding:14px 18px;border-top:1px solid #F0E9DD}' +
    '#cvm.closed .me{justify-content:center;padding:14px 0}' +
    '#cvm .me small{display:block;font-size:12px;color:#57534E}#cvm .me b{font-size:15px}' +
    '#cvm .chead{display:flex;align-items:center;gap:10px;padding:14px 14px 12px;border-bottom:1px solid #F0E9DD}' +
    '#cvm .back{min-width:40px;min-height:40px;border:0;border-radius:10px;background:transparent;font-size:20px;cursor:pointer;color:#1E293B}' +
    '#cvm .msgs{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:6px;background:#FBF7F0}' +
    '#cvm .m{max-width:82%;padding:9px 12px;border-radius:16px;font-size:14px;line-height:1.45;white-space:pre-wrap;word-wrap:break-word}' +
    '#cvm .m.me{align-self:flex-end;background:#C2410C;color:#fff;border-bottom-right-radius:4px}' +
    '#cvm .m.them{align-self:flex-start;background:#fff;border:1px solid #EDE4D6;border-bottom-left-radius:4px}' +
    '#cvm .mt{font-size:11px;color:#57534E}#cvm .mt.me{align-self:flex-end}' +
    '#cvm .empty{margin:auto;text-align:center;font-size:14px;color:#57534E;line-height:1.5;padding:0 10px}' +
    '#cvm form{display:flex;gap:8px;padding:10px 12px;border-top:1px solid #F0E9DD;background:#fff}' +
    '#cvm textarea{flex:1;min-height:44px;max-height:120px;padding:10px 12px;border:1px solid #D6CCBD;border-radius:12px;font:inherit;font-size:15px;resize:none;color:#1E293B}' +
    '#cvm .send{min-width:64px;min-height:44px;border:0;border-radius:12px;background:#C2410C;color:#fff;font:inherit;font-weight:600;font-size:14px;cursor:pointer}' +
    '#cvm .send[disabled]{opacity:.6;cursor:default}' +
    '#cvm .x{margin-left:auto;min-width:44px;min-height:44px;border:0;border-radius:10px;background:transparent;font-size:22px;cursor:pointer;color:#1E293B}' +
    '#cvm .m.ev{display:flex;flex-direction:column;gap:4px;max-width:88%;padding:10px 12px;border-radius:14px;background:#FFFFFF;color:#1E293B;border:1px solid #EDE4D6;white-space:normal}' +
    '#cvm .m.ev.me{align-self:flex-end;border-color:#C2410C;background:#FBF7F0}#cvm .m.ev.them{align-self:flex-start}' +
    '#cvm .evk{font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#7A4E0B}#cvm .evt{font-size:15px;line-height:1.3}' +
    '#cvm .evm{font-size:13px;color:#57534E}#cvm .evn{font-size:14px;padding:6px 8px;border-radius:8px;background:#FBF1DE}#cvm .evl{font-size:13px;font-weight:600;color:#C2410C}' +
    '#cvm .eva{display:flex;gap:6px;margin-top:4px}#cvm .eva button{min-height:36px;padding:0 12px;border-radius:999px;font:inherit;font-size:13px;font-weight:600;cursor:pointer}' +
    '#cvm .eva .yes{border:0;background:#C2410C;color:#fff}#cvm .eva .no{border:1px solid #D6CCBD;background:#fff;color:#1E293B}';
  var ICON_MSG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  function icon(html) { var s = document.createElement('span'); s.innerHTML = html; s.style.display = 'inline-flex'; return s; }   // fixed SVG markup only, never user text
  function chev(dir) { return icon('<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="' + (dir === 'right' ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6') + '"/></svg>'); }

  // ---------- shared events ----------
  // An event shared in chat is a normal message whose body is EV_TAG + JSON {v, ev:{id,title,start,end,tz,venue,city,online,host,url}, note}.
  var EV_TAG = '[[caravan-event]]';
  function cut(v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }
  function eventBody(ev, note) {
    var e = { id: cut(String(ev.id || ''), 80), title: cut(ev.title, 200) || 'Event', start: cut(ev.start, 40), end: cut(ev.end || '', 40), tz: cut(ev.tz, 60),
      venue: cut(ev.venue, 150), city: cut(ev.city, 80), online: !!ev.online, host: cut(ev.host, 150), url: /^https:\/\//i.test(ev.url || '') ? cut(ev.url, 500) : '' };
    return EV_TAG + JSON.stringify({ v: 1, ev: e, note: cut(String(note || '').trim(), 300) });
  }
  function parseEvent(body) {
    if (typeof body !== 'string' || body.indexOf(EV_TAG) !== 0) return null;
    try { var o = JSON.parse(body.slice(EV_TAG.length)); return o && o.ev && o.ev.title ? o : null; } catch (e) { return null; }
  }
  // Feed posts shared from the Feed's Share button (caravan-share.js), Nov 8, 2026
  var POST_TAG = '[[caravan-post]]';
  function postBody(it, note) {
    var x = { url: /^https:\/\//i.test(it.url || '') ? cut(it.url, 500) : '', title: cut(it.title, 200) || 'A post', source: cut(it.source || '', 120), kind: cut(it.kind || '', 20) };
    return POST_TAG + JSON.stringify({ v: 1, post: x, note: cut(String(note || '').trim(), 300) });
  }
  function parsePost(body) {
    if (typeof body !== 'string' || body.indexOf(POST_TAG) !== 0) return null;
    try { var o = JSON.parse(body.slice(POST_TAG.length)); return o && o.post && o.post.title ? o : null; } catch (e) { return null; }
  }
  function postCard(m) {
    var o = parsePost(m.body), x = o.post;
    return el('div', { class: 'm ev ' + (m.from_me ? 'me' : 'them') }, [
      el('span', { class: 'evk', text: m.from_me ? 'You shared from the Feed' : 'Shared from the Feed' }),
      el('b', { class: 'evt', text: x.title }),
      x.source ? el('span', { class: 'evm', text: x.source }) : null,
      o.note ? el('span', { class: 'evn', text: o.note }) : null,
      x.url ? el('a', { class: 'evl', href: x.url, target: '_blank', rel: 'noopener noreferrer', text: (x.kind === 'news' ? 'Read it' : 'Watch it') + ' ↗' }) : null]);
  }
  function plain(body) { var o = parseEvent(body); if (o) return 'Shared an event: ' + o.ev.title; var q = parsePost(body); return q ? 'Shared: ' + q.post.title : String(body || ''); }
  function evWhen(ev) {
    var d = new Date(ev.start); if (isNaN(d)) return '';
    var o = { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };
    try { if (ev.tz) o.timeZone = ev.tz; return d.toLocaleString([], o); } catch (e) { delete o.timeZone; return d.toLocaleString([], o); }
  }
  var REPLY_IN = 'I’m in for “', REPLY_OUT = 'I can’t make it to “';
  function evCard(m, idx) {
    var o = parseEvent(m.body), ev = o.ev;
    var where = ev.online ? 'Online' : [ev.venue, ev.city].filter(Boolean).join(', ');
    var past = (function () { var t = new Date(ev.end || ev.start); return !isNaN(t) && t.getTime() + (ev.end ? 0 : 3 * 3600e3) < Date.now(); })();
    var answered = S.msgs.slice(idx + 1).some(function (x) { return x.from_me && typeof x.body === 'string' && (x.body.indexOf(REPLY_IN + ev.title + '”') === 0 || x.body.indexOf(REPLY_OUT + ev.title + '”') === 0); });
    var kids = [
      el('span', { class: 'evk', text: m.from_me ? 'You shared an event' : 'Want to go together?' }),
      el('b', { class: 'evt', text: ev.title }),
      el('span', { class: 'evm', text: [evWhen(ev), where].filter(Boolean).join(' · ') }),
      ev.host ? el('span', { class: 'evm', text: 'Hosted by ' + ev.host }) : null,
      o.note ? el('span', { class: 'evn', text: o.note }) : null,
      ev.url ? el('a', { class: 'evl', href: ev.url, target: '_blank', rel: 'noopener noreferrer', text: 'View event ↗' }) : null
    ];
    if (!m.from_me && !answered && !past) kids.push(el('div', { class: 'eva' }, [
      el('button', { type: 'button', class: 'yes', text: 'I’m in', onclick: function () { sendBody(REPLY_IN + ev.title + '”. Let’s go together!'); } }),
      el('button', { type: 'button', class: 'no', text: 'Can’t make it', onclick: function () { sendBody(REPLY_OUT + ev.title + '”, sorry.'); } })]));
    if (past) kids.push(el('span', { class: 'evm', text: 'This event has ended.' }));
    return el('div', { class: 'm ev ' + (m.from_me ? 'me' : 'them') }, kids);
  }

  // ---------- data ----------
  function previewThreads() {
    var t = (window.CaravanDM && window.CaravanDM.threads && window.CaravanDM.threads()) || {};
    return Object.keys(t).map(function (id) {
      var th = t[id] || {}, last = (th.msgs || [])[(th.msgs || []).length - 1];
      return { friend_id: id, name: th.name, school: th.school, last_body: last ? last.text || last.body || '' : '', last_at: last ? last.at || th.updated : th.updated, last_from_me: true, unread: 0, local: true };
    }).sort(function (a, b) { return String(b.last_at || '').localeCompare(String(a.last_at || '')); });
  }
  function loadConvs() {
    return signedIn().then(function (yes) {
      S.sbIn = yes;
      if (!yes && isPreview()) { S.convs = previewThreads(); S.loaded = true; if (S.host) S.host.style.display = ''; render(); return; }
      if (!yes) { S.convs = []; S.loaded = true; if (S.host) S.host.style.display = 'none'; unPad(); return; }
      return sb().rpc('my_conversations').then(function (r) {
        S.loaded = true;
        if (r.error) { S.err = friendlyErr(r.error.message); } else { S.err = ''; S.convs = r.data || []; }
        render();
      }, function () { S.loaded = true; S.err = friendlyErr(''); render(); });
    });
  }
  function loadChat(scroll) {
    if (!S.friend || !S.sbIn) return Promise.resolve();
    var fid = S.friend.friend_id;
    return sb().rpc('conversation', { p_with: fid }).then(function (r) {
      if (!S.friend || S.friend.friend_id !== fid) return;
      if (r.error) { S.err = friendlyErr(r.error.message); render(); return; }
      var had = S.msgs.length; S.msgs = r.data || [];
      if (S.friend.unread) { S.friend.unread = 0; sb().rpc('mark_read', { p_with: fid }).then(bell, function () {}); }
      render(scroll || S.msgs.length !== had);
    });
  }
  function send(e) {
    if (e) e.preventDefault();
    var body = S.draft.trim(); if (!body) return;
    sendBody(body, true);
  }
  function sendBody(body, fromBox) {
    if (!body || S.sending || !S.friend) return;
    if (window.CaravanVerify && window.CaravanVerify.blocked()) { S.err = window.CaravanVerify.reason(); render(); return; }   // current students must finish verifying (caravan-verify.js)
    S.sending = true; S.err = ''; render();
    sb().rpc('send_message', { p_to: S.friend.friend_id, p_body: body }).then(function (r) {
      S.sending = false;
      if (r.error) { S.err = friendlyErr(r.error.message); render(); return; }
      if (fromBox) S.draft = ''; S.msgs.push({ id: r.data, from_me: true, body: body, created_at: new Date().toISOString() });
      S.friend.last_body = body; S.friend.last_at = new Date().toISOString(); S.friend.last_from_me = true;
      render(true);
      var t = document.getElementById('cvm-text'); if (t) t.focus();
    }, function () { S.sending = false; S.err = friendlyErr(''); render(); });
  }
  function poll() {
    clearTimeout(S.timer);
    if (!S.root || document.hidden) { S.timer = setTimeout(poll, 20000); return; }
    var p = S.open && S.view === 'chat' ? loadChat(false) : loadConvs();
    Promise.resolve(p).then(function () { S.timer = setTimeout(poll, S.open && S.view === 'chat' ? 6000 : 20000); });
  }

  // ---------- actions ----------
  function setOpen(v) { S.open = v; if (!v) S.view = 'list'; try { localStorage.setItem('caravan.msgs.open', v ? '1' : '0'); } catch (e) {} render(); }
  function openFriend(c) {
    if (c.local || !S.sbIn) { if (window.CaravanDM) window.CaravanDM.open({ id: c.friend_id, name: c.name || nm(c), school: c.school || '' }); return; }
    S.friend = c; S.view = 'chat'; S.msgs = []; S.err = ''; S.open = true; render(); loadChat(true);
  }

  // ---------- render ----------
  function avatar(c, small) {
    var n = c.name || nm(c);
    return el('span', { class: 'av', style: 'background:' + hue(c.friend_id) + (small ? ';width:36px;height:36px' : ''), 'aria-hidden': 'true' }, [initials(n), c.unread ? el('span', { class: 'dot' }) : null]);
  }
  function listView(card) {
    var collapsed = !S.open;
    var n = totalUnread();
    card.appendChild(el('div', { class: 'head' }, [
      el('span', { class: 'logo' }, [icon(ICON_MSG), collapsed && n ? el('span', { class: 'n', text: n > 99 ? '99+' : String(n) }) : null]),
      collapsed ? null : el('h2', { id: 'cvm-h', text: 'My Messages' }),
      null
    ]));
    if (!collapsed && S.err) card.appendChild(el('div', { class: 'bad', role: 'alert', text: S.err }));
    if (!collapsed) card.appendChild(bringFriend());
    if (!collapsed && S.loaded && !S.sbIn) card.appendChild(el('div', { class: 'note', text: S.convs.length
      ? 'In this preview, messages are saved on this device only. On Caravan’s website they go to your friend.'
      : 'Your connections appear here once you’re logged in on Caravan’s website. Invite classmates from My profile.' }));
    var list = el('div', { class: 'list', role: 'list', 'aria-label': 'Your connections' });
    if (!S.loaded) list.appendChild(el('div', { class: collapsed ? '' : 'note', text: collapsed ? '' : 'Loading…' }));
    if (S.loaded && S.sbIn && !S.convs.length && !collapsed) list.appendChild(el('div', { class: 'note', text: 'No connections yet. Invite classmates from My profile — once they join, you can message them here.' }));
    S.convs.forEach(function (c) {
      var name = c.name || nm(c), unread = c.unread || 0;
      var preview = c.last_body ? (c.last_from_me ? 'You: ' : '') + plain(c.last_body) : (c.school || 'Say hello 👋');
      var b = el('button', { type: 'button', class: 'row' + (S.friend && S.friend.friend_id === c.friend_id && S.view === 'chat' ? ' on' : ''), role: 'listitem',
        title: collapsed ? name : null, 'aria-label': name + (unread ? ', ' + unread + ' unread' : '') + (collapsed ? '' : ''),
        onclick: function () { openFriend(c); } }, collapsed ? [avatar(c)] : [
          avatar(c),
          el('span', { class: 'who' }, [el('b', { text: name }), el('span', { class: unread ? 'unread' : '', text: preview })]),
          unread ? el('span', { class: 'badge', text: String(unread) }) : (c.last_at ? el('span', { class: 'when', text: ago(c.last_at) }) : null)
        ]);
      list.appendChild(b);
    });
    card.appendChild(list);
    var me = attr('name') || 'You';
    card.appendChild(el('div', { class: 'me' }, [
      el('span', { class: 'av', style: 'background:#1E293B;color:#D97706', 'aria-hidden': 'true', text: initials(me) }),
      collapsed ? null : el('span', null, [el('small', { text: attr('school') || 'Your messages' }), el('b', { text: me })])
    ]));
  }
  // Invites live only on My profile (Nov 7, 2026): the panel just points there.
  function bringFriend() {
    return el('div', { class: 'bring' }, [el('b', { text: 'Invite friends' }),
      el('button', { type: 'button', class: 'bb', text: 'Open my invite link', onclick: function () {
        setOpen(false);
        try { window.dispatchEvent(new CustomEvent('caravan-go', { detail: 'profile' })); } catch (e) {}
        setTimeout(function () { var r = document.getElementById('caravan-invite-root'); if (r) { r.scrollIntoView({ block: 'start', behavior: 'smooth' }); var f = r.querySelector('button,a[href],input'); if (f) f.focus({ preventScroll: true }); } }, 120);
      } }),
      el('span', { class: 'bn', text: 'Your personal invite link, QR code and share buttons are on My profile.' })]);
  }
  function chatView(card, scroll) {
    var f = S.friend, name = nm(f);
    card.appendChild(el('div', { class: 'chead' }, [
      el('button', { type: 'button', class: 'back', 'aria-label': 'Back to all messages', text: '‹', onclick: function () { S.view = 'list'; S.friend = null; S.err = ''; render(); loadConvs(); } }),
      avatar(f, true),
      el('span', { class: 'who' }, [el('b', { text: name }), el('span', { text: f.school || 'Caravan friend' })]),
      null
    ]));
    var box = el('div', { class: 'msgs', role: 'log', 'aria-live': 'polite', 'aria-label': 'Conversation with ' + name });
    if (!S.msgs.length) box.appendChild(el('p', { class: 'empty', text: 'No messages yet. Say hello to ' + (f.first_name || name) + '!' }));
    S.msgs.forEach(function (m, i) {
      box.appendChild(parseEvent(m.body) ? evCard(m, i) : parsePost(m.body) ? postCard(m) : el('div', { class: 'm ' + (m.from_me ? 'me' : 'them'), text: m.body }));
    });
    var last = S.msgs[S.msgs.length - 1];
    if (last) box.appendChild(el('span', { class: 'mt' + (last.from_me ? ' me' : ''), text: ago(last.created_at) + (last.from_me && last.read_at ? ' · Seen' : '') }));
    card.appendChild(box);
    if (S.err) card.appendChild(el('div', { class: 'bad', role: 'alert', text: S.err }));
    var ta = el('textarea', { id: 'cvm-text', maxlength: '2000', rows: '1', placeholder: 'Message ' + (f.first_name || name) + '…', 'aria-label': 'Message ' + name, value: S.draft,
      oninput: function (e) { S.draft = e.target.value; },
      onkeydown: function (e) { if (e.key === 'Enter' && !e.shiftKey) send(e); } });
    card.appendChild(el('form', { onsubmit: send }, [ta, el('button', { type: 'submit', class: 'send', disabled: S.sending, text: S.sending ? '…' : 'Send' })]));
    if (scroll) setTimeout(function () { box.scrollTop = box.scrollHeight; }, 0);
    else setTimeout(function () { box.scrollTop = box.scrollHeight; }, 0);
  }
  // Leave room for the collapsed rail on wide screens so it never covers the Community page.
  function makeRoom() {
    unPad();
    if (!S.root || window.CARAVAN_DRAWER) return;   // Forest theme: the rail is a slide-over drawer opened from the header, so it never needs room
    var el0 = S.root.parentElement, box = null;
    while (el0 && el0 !== document.body) { var cs = getComputedStyle(el0); if (cs.maxWidth !== 'none' || el0.tagName === 'MAIN') { box = el0; break; } el0 = el0.parentElement; }
    box = box || (S.root.parentElement && S.root.parentElement.parentElement);
    if (!box) return;
    var r = box.getBoundingClientRect(), pr = parseFloat(getComputedStyle(box).paddingRight || 0);
    var rail = S.mobile ? 8 + 60 + 10 : 16 + 112 + 20, gap = window.innerWidth - r.right + pr, need = rail - gap;
    if (need > 0) { S.pad = { el: box, orig: box.style.paddingRight }; box.style.paddingRight = (pr + need) + 'px'; }
  }
  // Keep the rail below the site header (the header scrolls away, then the rail moves up).
  function place() {
    if (!S.host || !S.root) return;
    var hd = [].slice.call(document.querySelectorAll('header')).filter(function (x) { return x.offsetHeight > 0 && !S.host.contains(x); })[0];
    var b = hd ? hd.getBoundingClientRect().bottom : 84;
    S.host.style.top = Math.max(S.mobile ? 8 : 16, b + 16) + 'px';
  }
  function render(scroll) {
    if (!S.host) return;
    var a = document.activeElement, typing = a && a.id === 'cvm-text';
    S.mobile = window.matchMedia ? window.matchMedia('(max-width: 959px)').matches : window.innerWidth < 960;
    var h = S.host; h.textContent = '';
    h.className = (S.mobile ? 'mob' : 'desk') + ' ' + (S.open ? 'opened' : 'closed');
    makeRoom(); place();
    h.appendChild(el('button', { type: 'button', class: 'tog', 'aria-expanded': String(S.open), 'aria-controls': 'cvm-card',
      'aria-label': (S.open ? 'Close' : 'Open') + ' messages' + (totalUnread() ? ', ' + totalUnread() + ' unread' : ''),
      onclick: function () { setOpen(!S.open); } }, [chev(S.open ? 'right' : 'left')]));
    var card = el('section', { class: 'card', id: 'cvm-card', 'aria-label': 'My Messages' });
    if (S.open && S.view === 'chat' && S.friend) chatView(card, scroll); else listView(card);
    h.appendChild(card);
    if (typing) { var t = document.getElementById('cvm-text'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }
  }

  // ---------- mount ----------
  function attach() {
    var root = document.getElementById('caravan-messages-root');
    if (!root) { unPad(); S.root = null; if (S.host) S.host.style.display = 'none'; return; }
    if (!document.getElementById('cvm-css')) document.head.appendChild(el('style', { id: 'cvm-css', text: CSS }));
    if (!S.host) { S.host = el('div', { id: 'cvm' }); document.body.appendChild(S.host); }
    // Only for students logged in to a Caravan account; hidden otherwise (including the claude.ai preview).
    S.host.style.display = S.sbIn || isPreview() ? '' : 'none';
    if (root !== S.root) {
      S.root = root;
      signedIn().then(function (yes) {
        S.sbIn = yes;
        if (S.root !== root) return;
        if (!yes && !isPreview()) { if (S.host) S.host.style.display = 'none'; unPad(); return; }
        S.host.style.display = ''; render(); loadConvs().then(function () { poll(); applyPending(); });
      });
    }
  }
  function bell() { try { if (window.CaravanConnect && window.CaravanConnect.refresh) window.CaravanConnect.refresh(); } catch (e) {} }
  // From the bell: go to Community and open My Messages (or one chat) once the panel is there.
  function applyPending() {
    var f = S.pending; if (!f || !S.root || !(S.sbIn || isPreview())) return;
    S.pending = null;
    if (f === 'list') { S.view = 'list'; S.friend = null; setOpen(true); } else window.CaravanMessages.open(f);
  }
  function unPad() { if (S.pad && S.pad.el) { S.pad.el.style.paddingRight = S.pad.orig; S.pad = null; } }
  function boot() {
    attach();
    new MutationObserver(attach).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', function () { if (S.root) render(); });
    var tick = false; window.addEventListener('scroll', function () { if (tick) return; tick = true; requestAnimationFrame(function () { tick = false; place(); }); }, { passive: true });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.open && S.root) setOpen(false); });
    try { if (window.CaravanAuth && window.CaravanAuth.onChange) window.CaravanAuth.onChange(function () { S.loaded = false; S.root = null; S.view = 'list'; S.friend = null; attach(); }); } catch (e) {}
    setTimeout(function () { if (!S.sbIn) { S.root = null; attach(); } }, 3000);   // Caravan accounts can take a moment to load
  }
  // Other parts of Caravan (e.g. the friends list) can open a chat: CaravanMessages.open({id, first_name, last_name, school})
  window.CaravanMessages = {
    postBody: postBody,
    open: function (f, opts) {   // opts.draft: pre-fills the message box (not sent)
      var c = S.convs.filter(function (x) { return x.friend_id === f.id; })[0] || { friend_id: f.id, first_name: f.first_name, last_name: f.last_name, school: f.school, unread: 0 };
      if (!S.sbIn) { if (window.CaravanDM) window.CaravanDM.open({ id: 'f-' + f.id, name: nm(f), school: f.school || '' }, opts); return; }
      openFriend(c);
      if (opts && opts.draft) { S.draft = String(opts.draft).slice(0, 2000); setTimeout(function () { var ta = document.getElementById('cvm-text'); if (ta) { ta.value = S.draft; ta.focus(); } }, 120); }
    },
    refresh: loadConvs,
    close: function () { setOpen(false); },
    isOpen: function () { return !!S.open; },
    eventBody: eventBody, parseEvent: parseEvent, plain: plain,
    show: function (f) {
      S.pending = f || 'list';
      if (S.root && (S.sbIn || isPreview())) applyPending(); else setTimeout(function () { attach(); applyPending(); }, 0);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
