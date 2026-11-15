/* Caravan Marketplace deals (Nov 11, 2026): the "Message seller" drawer and everything a sale needs inside it.
   window.CaravanDeal { open, interested, stateOf, parse, plain, chatCard, register, openFromChat }

   - A slide-over drawer over the Marketplace (the page keeps its scroll position). Pinned at the top: the listing
     (photo, title, price, pickup, status pill). Quick replies start a new conversation.
   - Toolbar: Make an offer (price, 10% / 15% off) and Propose meetup spot (campus spots + date and time). Both post
     structured cards the other person answers: Accept / Decline / Counter, and Confirm / Suggest another.
   - Seller, in a buyer's thread: "Sell to <name> & reserve" locks the listing (Reserved), Cancel reservation frees it,
     "Confirm payment & mark sold" finishes it. Other buyers see Reserved and can join the waitlist, but can't pay.
   - Buyer, once reserved for them: Pay seller opens the payment sheet (Zelle, Venmo, Apple Cash only): agreed price,
     the seller's handles (only now, never on the public listing), Copy, memo "Caravan: <title>", a safety reminder, and
     "I've sent payment", which posts a system card and gives the seller "Confirm payment & mark sold".
   Lifecycle: available -> reserved -> paid (payment sent) -> sold. Cancel reservation goes back to available.

   Every deal message is an ordinary chat message whose body starts with [[caravan-deal]] + JSON, so the same thread is
   in the Messages tab (caravan-chat.js renders the cards there too).
   Where the thread and the deal state live:
   - Website (Supabase): messages via send_message / conversation; listing state in market_listings.deal, changed only by
     the market_reserve / market_unreserve / market_mark_sent / market_mark_sold functions; payment handles in
     market_payout, readable only through market_pay_info by the seller and the buyer it's reserved for
     (supabase/market-deals.sql).
   - Sample listings: an interactive demo. The seller is simulated and labelled; "See the seller's side" switches roles.
     State is kept in this browser only.
   - claude.ai preview with real listings: the thread is saved privately to the viewer's Messages store; state in this browser.
   All text is set with textContent. */
(function () {
  'use strict';
  var TAG = '[[caravan-deal]]';
  var METHODS = [
    { id: 'zelle', label: 'Zelle', what: 'Email or US phone on your Zelle', ph: 'name@school.edu or (404) 555-0123' },
    { id: 'venmo', label: 'Venmo', what: 'Venmo username', ph: '@your-name' },
    { id: 'applecash', label: 'Apple Cash', what: 'Phone or email you use with Apple Cash', ph: '(404) 555-0123' }];
  var QUICK = ['Hi! Is this still available?', 'Can we meet on campus today?', 'I’d like to buy this at full price'];
  var GT_SPOTS = ['Tech Green', 'John Lewis Student Center', 'Clough Undergraduate Learning Commons (CULC)', 'Klaus Atrium', 'Tech Square'];
  var STATE_LABEL = { available: 'Available', reserved: 'Reserved', paid: 'Payment sent', sold: 'Sold' };
  var STORE = 'caravan.market.deals.v1';

  // ---------- helpers ----------
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (k === 'text') e.textContent = v;
      else if (k === 'value') e.value = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function money(n) { n = Math.round((Number(n) || 0) * 100) / 100; return '$' + (n % 1 ? n.toFixed(2) : n.toLocaleString('en-US')); }
  function first(n) { return String(n || '').split(' ')[0] || 'them'; }
  function rid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function nowIso() { return new Date().toISOString(); }
  function cut(s, n) { return String(s == null ? '' : s).slice(0, n); }
  function sb() { return window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); }
  function website() { return window.CARAVAN_WEBSITE === true; }
  function whenText(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function cover(l) { var m = (l.media || []).filter(function (x) { return x.type === 'image' || x.type === 'poster'; })[0]; return m ? m.url : ''; }
  function methodLabel(id) { var m = METHODS.filter(function (x) { return x.id === id; })[0]; return m ? m.label : id; }

  // ---------- deal messages ----------
  function body(o) { return TAG + JSON.stringify(o); }
  function parse(b) {
    if (typeof b !== 'string' || b.indexOf(TAG) !== 0) return null;
    try { var o = JSON.parse(b.slice(TAG.length)); return o && o.k && o.l && o.l.id ? o : null; } catch (e) { return null; }
  }
  function lref(l) { return { id: String(l.id), t: cut(l.title, 90), p: Number(l.price) || 0, img: /^https:\/\//.test(cover(l)) ? cut(cover(l), 400) : '' }; }
  function plain(b) {
    var o = parse(b); if (!o) return null;
    var t = o.l.t || 'a listing';
    switch (o.k) {
      case 'ask': return o.text || 'Asked about ' + t;
      case 'offer': return 'Offer: ' + money(o.a) + ' for ' + t;
      case 'offer_re': return o.r === 'accept' ? 'Offer accepted: ' + money(o.a) : o.r === 'decline' ? 'Offer declined' : 'Counter-offer: ' + money(o.a);
      case 'meet': return 'Meetup: ' + o.spot + (o.when ? ', ' + whenText(o.when) : '');
      case 'meet_re': return o.r === 'confirm' ? 'Meetup confirmed' : 'Asked for another time or spot';
      case 'reserve': return 'Reserved ' + t + ' for ' + (o.bn || 'a buyer');
      case 'unreserve': return 'Reservation cancelled: ' + t;
      case 'sent': return (o.bn || 'Buyer') + ' marked ' + money(o.a) + ' as sent via ' + methodLabel(o.m);
      case 'sold': return 'Sold: ' + t + ' for ' + money(o.a);
      case 'waitlist': return 'Joined the waitlist for ' + t;
    }
    return 'Marketplace: ' + t;
  }

  // ---------- where listings come from (caravan-market.js registers them) ----------
  var SRC = { find: null, ctx: null };
  function register(find, ctx) { SRC.find = find; SRC.ctx = ctx; }
  function ctx() { return (SRC.ctx && SRC.ctx()) || { mode: '', me: { id: '', name: 'You', school: '' } }; }

  // ---------- state (website: market_listings.deal; elsewhere: this browser) ----------
  function localStates() { return load(STORE, {}); }
  function stateOf(l) {
    if (!l) return { state: 'available' };
    if (!l.sample && ctx().mode === 'sb') { var d = l.deal || {}; return { state: STATE_LABEL[d.state] ? d.state : (l.status === 'sold' ? 'sold' : 'available'), buyerId: d.buyer_id || '', buyerName: d.buyer_name || '', amount: d.amount, method: d.method || '' }; }
    var s = localStates()[l.id]; if (s && STATE_LABEL[s.state]) return s;
    return { state: l.status === 'sold' ? 'sold' : 'available' };
  }
  function setLocalState(l, s) { var all = localStates(); if (s) all[l.id] = s; else delete all[l.id]; save(STORE, all); notify(); }
  function notify() { try { window.dispatchEvent(new CustomEvent('caravan-deal-changed')); } catch (e) {} }

  // ---------- threads ----------
  // Returns [{ mine, role ('buyer'|'seller'), body, at }] for one buyer-seller pair (all listings between them).
  function demoId(l) { return 'mk-demo-' + l.id; }
  function localThread(id) {
    var t = window.CaravanDM && window.CaravanDM.thread ? window.CaravanDM.thread(id) : load('caravan.market.threads', {})[id];
    return (t && t.msgs) || [];
  }
  function localAppend(st, text, them) {
    if (window.CaravanDM && window.CaravanDM.append) { window.CaravanDM.append(st, text, { them: !!them, quiet: true }); return; }
    var all = load('caravan.market.threads', {}), t = all[st.id] || (all[st.id] = { name: st.name, school: st.school, msgs: [] });
    t.msgs.push({ text: text, at: nowIso(), from: them ? 'them' : undefined }); save('caravan.market.threads', all);
  }

  // ---------- the drawer ----------
  var D = null;   // { l, role, other: {id,name,school}, demo, msgs, pop, sheet, poll, root, back }
  function isMine(l) { var me = ctx().me || {}; return !!(l.sellerId && me.id && l.sellerId === me.id); }

  function open(l, opts) {
    opts = opts || {};
    if (!l) return;
    close(true);
    try { if (window.CaravanMessages && window.CaravanMessages.isOpen && window.CaravanMessages.isOpen()) window.CaravanMessages.close(); } catch (e) {}
    var c = ctx(), own = isMine(l);
    var d = { l: l, demo: !!l.sample, role: own ? 'seller' : 'buyer', msgs: [], pop: '', sheet: false, err: '', busy: false, back: document.activeElement };
    if (d.demo) { d.other = { id: demoId(l), name: 'Sample S. (demo seller)', school: l.school || '' }; d.buyer = { id: (c.me && c.me.id) || 'you', name: (c.me && c.me.name) || 'You' }; if (opts.asSeller) d.role = 'seller'; }
    else if (own) { if (!opts.buyer) { interested(l); return; } d.other = opts.buyer; d.buyer = opts.buyer; }
    else { d.other = { id: l.sellerId, name: l.sellerFirst || 'Seller', school: l.school || '' }; d.buyer = { id: (c.me && c.me.id) || '', name: (c.me && c.me.name) || 'You' }; }
    if (!d.demo && c.mode !== 'sb' && !d.other.id) { alert('Messaging opens once you’re logged in to Caravan.'); return; }
    D = d; css(); build(); refresh(true);
    if (!d.demo && c.mode === 'sb') d.poll = setInterval(function () { if (D === d && !document.hidden) refresh(false); }, 4000);
    if (opts.pay) setTimeout(function () { if (D === d && canPay()) { d.sheet = true; paint(); } }, 300);
  }
  function close(now) {
    if (!D) return;
    var d = D; D = null; clearInterval(d.poll); clearTimeout(d.sim);
    document.removeEventListener('keydown', onKey, true);
    var done = function () { if (d.root) d.root.remove(); };
    if (now === true || matchMedia('(prefers-reduced-motion: reduce)').matches) done(); else { d.root.classList.add('out'); setTimeout(done, 170); }
    if (d.back && document.contains(d.back) && d.back.focus) try { d.back.focus({ preventScroll: true }); } catch (e) {}
  }
  function onKey(e) {
    if (!D) return;
    if (e.key === 'Escape') { e.stopPropagation(); if (D.sheet) { D.sheet = false; paint(); } else if (D.pop) { D.pop = ''; paint(); } else close(); return; }
    if (e.key === 'Tab') {
      var f = [].slice.call(D.panel.querySelectorAll('button:not([disabled]),input,select,textarea,a[href]')).filter(function (x) { return x.offsetParent !== null; });
      if (!f.length) return; var a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  }
  function build() {
    var d = D;
    d.root = el('div', { class: 'cvdl', 'data-nx-skip': '' });
    var scrim = el('div', { class: 'cvdl-scrim', onclick: function () { close(); } });
    d.panel = el('aside', { class: 'cvdl-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cvdl-h', 'data-nx-skip': '' });
    d.root.appendChild(scrim); d.root.appendChild(d.panel);
    document.body.appendChild(d.root);
    document.addEventListener('keydown', onKey, true);
    requestAnimationFrame(function () { d.root.classList.add('in'); });
  }

  // load the thread for this pair, keep only what belongs to this listing (plus plain text in between)
  function refresh(scroll) {
    var d = D; if (!d) return;
    var c = ctx();
    if (!d.demo && c.mode === 'sb') {
      var cl = sb(); if (!cl) { d.err = 'Log in to message the seller.'; paint(); return; }
      cl.rpc('conversation', { p_with: d.other.id }).then(function (r) {
        if (D !== d) return;
        if (r.error) { d.err = 'Couldn’t load messages. Check your connection.'; paint(); return; }
        var had = d.msgs.length;
        d.msgs = (r.data || []).map(function (m) { return { mine: !!m.from_me, body: m.body, at: m.created_at }; });
        paint(scroll || d.msgs.length !== had);
        if (d.msgs.length && !d.marked) { d.marked = true; cl.rpc('mark_read', { p_with: d.other.id }).then(function () {}, function () {}); }
      });
      return;
    }
    var id = d.demo ? demoId(d.l) : d.other.id;
    d.msgs = localThread(id).map(function (m) { return { mine: m.from !== 'them', body: m.text || m.body || '', at: m.at }; });
    paint(scroll);
  }
  // who sent a message, as a role
  function roleOf(m) {
    var d = D;
    if (d.demo) return m.mine ? 'buyer' : 'seller';   // demo threads are stored from the buyer's side
    return m.mine ? d.role : (d.role === 'seller' ? 'buyer' : 'seller');
  }
  function events() {   // this listing's deal messages, in order, with their sender's role
    var d = D;
    return d.msgs.map(function (m) { var o = parse(m.body); return o && o.l.id === String(d.l.id) ? { o: o, role: roleOf(m), at: m.at } : null; }).filter(Boolean);
  }
  function shown() {   // messages to draw: this listing's deal cards and plain text (deal cards for other listings are summarised)
    var d = D;
    return d.msgs.map(function (m) { var o = parse(m.body); return { m: m, o: o, role: roleOf(m), other: o && o.l.id !== String(d.l.id) }; });
  }
  function offers() {   // id -> { a, by, status }
    var out = {}, order = [];
    events().forEach(function (e) {
      if (e.o.k === 'offer') { out[e.o.id] = { id: e.o.id, a: e.o.a, by: e.role, status: 'open' }; order.push(e.o.id); }
      if (e.o.k === 'offer_re' && out[e.o.ref]) {
        out[e.o.ref].status = e.o.r === 'accept' ? 'accepted' : e.o.r === 'decline' ? 'declined' : 'countered';
        if (e.o.r === 'counter') { var cid = e.o.id || e.o.ref + 'c'; out[cid] = { id: cid, a: e.o.a, by: e.role, status: 'open' }; order.push(cid); }
      }
    });
    return { map: out, order: order };
  }
  function agreed() {   // the price both agreed on: the last accepted offer, else the listing price
    var o = offers(), p = null;
    o.order.forEach(function (id) { if (o.map[id].status === 'accepted') p = o.map[id].a; });
    return p == null ? Number(D.l.price) || 0 : p;
  }
  function meets() {
    var out = {};
    events().forEach(function (e) {
      if (e.o.k === 'meet') out[e.o.id] = { id: e.o.id, spot: e.o.spot, when: e.o.when, by: e.role, status: 'open' };
      if (e.o.k === 'meet_re' && out[e.o.ref]) out[e.o.ref].status = e.o.r === 'confirm' ? 'confirmed' : 'other';
    });
    return out;
  }
  function confirmedMeet() { var m = meets(), best = null; Object.keys(m).forEach(function (k) { if (m[k].status === 'confirmed') best = m[k]; }); return best; }
  function st() { return stateOf(D.l); }
  function forThisBuyer(s) { var d = D; return d.demo ? true : (s.buyerId && d.buyer && String(s.buyerId) === String(d.buyer.id)); }
  function canPay() { var s = st(); return D.role === 'buyer' && s.state === 'reserved' && forThisBuyer(s); }

  // ---------- sending ----------
  function send(text, o, asRole) {
    var d = D; if (!d || d.busy) return Promise.resolve();
    var me = ctx().me || {}, role = asRole || d.role;
    var b = o ? body(Object.assign({ v: 1, l: lref(d.l), n: role === 'buyer' ? first(d.buyer.name || me.name) : first(d.l.sellerFirst) }, o)) : String(text || '').trim();
    if (!b) return Promise.resolve();
    if (window.CaravanVerify && window.CaravanVerify.blocked && window.CaravanVerify.blocked()) { d.err = window.CaravanVerify.reason(); paint(); return Promise.resolve(); }
    d.err = '';
    if (!d.demo && ctx().mode === 'sb') {
      d.busy = true; paint();
      return sb().rpc('send_message', { p_to: d.other.id, p_body: b }).then(function (r) {
        d.busy = false;
        if (r.error) { d.err = /not_friends/.test(r.error.message) ? 'This listing isn’t open for messages any more.' : /too_many/.test(r.error.message) ? 'You’ve sent a lot of messages today. Try again tomorrow.' : 'Couldn’t send. Check your connection and try again.'; paint(); return; }
        d.msgs.push({ mine: true, body: b, at: nowIso() }); paint(true);
      }, function () { d.busy = false; d.err = 'Couldn’t send. Check your connection and try again.'; paint(); });
    }
    // demo and preview: the thread lives in this viewer's Messages store
    var st2 = d.demo ? { id: demoId(d.l), name: d.other.name, school: d.other.school } : { id: d.other.id, name: d.other.name, school: d.other.school };
    var them = d.demo && role === 'seller';
    localAppend(st2, b, them);
    d.msgs.push({ mine: !them, body: b, at: nowIso() }); paint(true);
    if (d.demo && role === 'buyer') simSeller(o, b);
    return Promise.resolve();
  }
  function ask(text) { var started = events().length > 0; return started ? send(text) : send(null, { k: 'ask', text: cut(text, 500) }); }

  // ---------- state changes ----------
  function act(kind, extra) {   // reserve | unreserve | sent | sold
    var d = D, l = d.l, c = ctx(), amount = agreed();
    if (!d.demo && c.mode === 'sb') {
      var rpc = { reserve: ['market_reserve', { p_id: l.id, p_buyer: d.buyer.id, p_amount: amount }], unreserve: ['market_unreserve', { p_id: l.id }],
        sent: ['market_mark_sent', { p_id: l.id, p_method: extra && extra.m }], sold: ['market_mark_sold', { p_id: l.id }] }[kind];
      d.busy = true; paint();
      return sb().rpc(rpc[0], rpc[1]).then(function (r) {
        d.busy = false;
        if (r.error) { d.err = errText(r.error.message); paint(); return; }
        if (r.data && typeof r.data === 'object') l.deal = r.data;
        if (kind === 'sold') l.status = 'sold';
        notify(); return post(kind, extra, amount);
      }, function () { d.busy = false; d.err = 'Couldn’t update the listing. Check your connection and try again.'; paint(); });
    }
    var s = kind === 'reserve' ? { state: 'reserved', buyerId: d.buyer.id, buyerName: first(d.buyer.name), amount: amount, at: nowIso() }
      : kind === 'unreserve' ? null
      : kind === 'sent' ? Object.assign({}, stateOf(l), { state: 'paid', method: extra.m, at: nowIso() })
      : Object.assign({}, stateOf(l), { state: 'sold', at: nowIso() });
    setLocalState(l, s);
    return post(kind, extra, amount);
  }
  function post(kind, extra, amount) {
    var d = D; if (!d) return;
    var bn = first(d.buyer && d.buyer.name);
    if (kind === 'reserve') return send(null, { k: 'reserve', b: String(d.buyer.id), bn: bn, a: amount }, 'seller');
    if (kind === 'unreserve') return send(null, { k: 'unreserve' }, 'seller');
    if (kind === 'sent') return send(null, { k: 'sent', a: amount, m: extra.m, bn: bn }, 'buyer');
    if (kind === 'sold') return send(null, { k: 'sold', a: amount }, 'seller');
  }
  function errText(m) {
    return /not_available|bad_state/.test(m) ? 'Someone else got there first: this listing isn’t available any more.' : /no_conversation/.test(m) ? 'This buyer needs to message you first.'
      : /not_reserved/.test(m) ? 'This item isn’t reserved for you.' : /bad_method/.test(m) ? 'The seller doesn’t accept that method.' : 'Couldn’t update the listing. Try again in a moment.';
  }

  // ---------- simulated seller (sample listings only) ----------
  function simSeller(o, b) {
    var d = D; if (!d || !d.demo) return;
    clearTimeout(d.sim);
    d.typing = true; paint();
    d.sim = setTimeout(function () {
      if (D !== d) return; d.typing = false;
      var price = Number(d.l.price) || 0, s = stateOf(d.l);
      if (o && o.k === 'offer') {
        if (o.a >= price * 0.85) send(null, { k: 'offer_re', ref: o.id, r: 'accept', a: o.a }, 'seller');
        else { var ca = Math.round((o.a + price) / 2); send(null, { k: 'offer_re', ref: o.id, id: rid(), r: 'counter', a: ca }, 'seller'); }
      } else if (o && o.k === 'offer_re' && o.r === 'accept') send('Deal! Want to pick a spot on campus to meet?', null, 'seller');
      else if (o && o.k === 'meet') {
        send(null, { k: 'meet_re', ref: o.id, r: 'confirm' }, 'seller').then(function () {
          if (s.state === 'available') d.sim = setTimeout(function () { if (D === d) act('reserve'); }, 1400);
        });
      } else if (o && o.k === 'sent') d.sim = setTimeout(function () { if (D === d) act('sold'); }, 600);
      else if (o && o.k === 'waitlist') send('Got it, I’ll message you if it frees up.', null, 'seller');
      else if (/full price|buy/i.test(b)) send('Great! Pick a time and a spot on campus with “Propose meetup spot” and I’ll hold it for you.', null, 'seller');
      else if (/today|meet/i.test(b)) send('Today works after 3pm. Propose a spot and time and I’ll confirm.', null, 'seller');
      else send('Hi! Yes, it’s still available. When would you like to meet?', null, 'seller');
    }, 1300);
  }

  // ---------- render ----------
  function paint(scroll) {
    var d = D; if (!d) return;
    var p = d.panel, oldStream = p.querySelector('.cvdl-stream'), keep = oldStream ? oldStream.scrollTop : 0;
    var ae = document.activeElement, keepSel = ae && p.contains(ae) && ae.getAttribute('data-k');
    var draft = p.querySelector('#cvdl-text'); if (draft) d.draft = draft.value;
    p.textContent = '';
    var s = st(), l = d.l, price = agreed();
    // header
    p.appendChild(el('header', { class: 'cvdl-head' }, [
      el('div', { class: 'who' }, [el('h2', { id: 'cvdl-h', text: d.role === 'seller' ? (d.demo ? 'You, as the seller' : 'Chat with ' + first(d.other.name)) : 'Message ' + (d.demo ? d.l.sellerFirst : first(d.other.name)) }),
        el('span', { text: d.demo ? 'Demo: the seller is simulated' : (d.other.school ? d.other.school + ' · ' : '') + 'Also in Messages' })]),
      el('button', { type: 'button', class: 'x', 'aria-label': 'Close chat', 'data-k': 'x', onclick: function () { close(); } }, [xIcon()])]));
    // pinned listing
    var pill = s.state === 'reserved' ? (forThisBuyer(s) && d.role === 'buyer' ? 'Reserved for you' : 'Reserved' + (s.buyerName && (d.role === 'seller' || d.demo) ? ' for ' + s.buyerName : '')) : STATE_LABEL[s.state];
    var img = cover(l);
    p.appendChild(el('div', { class: 'cvdl-pin' }, [
      img ? el('img', { src: img, alt: '' }) : el('span', { class: 'ph', 'aria-hidden': 'true', text: '🛍️' }),
      el('div', { class: 'pi' }, [el('b', { text: l.title }),
        el('span', { class: 'row' }, [
          price !== (Number(l.price) || 0) ? el('span', { class: 'pr' }, [el('s', { text: money(l.price) }), ' ' + money(price) + ' agreed']) : el('span', { class: 'pr', text: l.price ? money(l.price) : 'Free' }),
          el('span', { class: 'tg', text: (l.pickup || []).indexOf('campus') >= 0 ? 'Meet on campus' : 'Pickup to arrange' })])]),
      el('span', { class: 'pill ' + s.state, text: pill })]));
    if (d.demo) p.appendChild(el('div', { class: 'cvdl-demo' }, [
      el('span', { text: 'Sample listing: try the whole flow. Nothing is sent to anyone.' }),
      el('button', { type: 'button', class: 'lnk', 'data-k': 'role', text: d.role === 'buyer' ? 'See the seller’s side' : 'Back to the buyer’s side', onclick: function () { d.role = d.role === 'buyer' ? 'seller' : 'buyer'; d.pop = ''; d.sheet = false; paint(); } }),
      el('button', { type: 'button', class: 'lnk', 'data-k': 'reset', text: 'Start over', onclick: function () { resetDemo(); } })]));
    // banner for the state of the sale
    var banner = bannerFor(s);
    if (banner) p.appendChild(banner);
    // stream
    var stream = el('div', { class: 'cvdl-stream', 'aria-live': 'polite' });
    var items = shown();
    if (!items.length) stream.appendChild(el('p', { class: 'empty', text: d.role === 'seller' ? 'No messages from this buyer yet.' : 'Ask ' + first(d.other.name) + ' about “' + l.title + '”. Your chat also appears in Messages.' }));
    items.forEach(function (x) { stream.appendChild(x.o ? (x.other ? otherListing(x) : cardFor(x)) : textBubble(x)); });
    if (d.typing) stream.appendChild(el('div', { class: 'typing', 'aria-label': first(d.other.name) + ' is typing' }, [el('i'), el('i'), el('i')]));
    p.appendChild(stream);
    // quick replies (new conversations, buyer)
    if (d.role === 'buyer' && !events().length && s.state !== 'sold') p.appendChild(el('div', { class: 'cvdl-quick', role: 'group', 'aria-label': 'Quick replies' },
      QUICK.map(function (q, i) { return el('button', { type: 'button', 'data-k': 'q' + i, text: q, onclick: function () { ask(q); } }); })));
    // popovers
    if (d.pop === 'offer') p.appendChild(offerPop());
    if (d.pop === 'meet') p.appendChild(meetPop());
    if (d.err) p.appendChild(el('p', { class: 'cvdl-err', role: 'alert', text: d.err }));
    // toolbar + composer
    var closed = s.state === 'sold';
    p.appendChild(el('div', { class: 'cvdl-tools' }, [
      d.role === 'buyer' && !closed && s.state === 'available' ? el('button', { type: 'button', class: 'tool', 'data-k': 'offer', 'aria-expanded': String(d.pop === 'offer'), onclick: function () { d.pop = d.pop === 'offer' ? '' : 'offer'; paint(); focusPop(); } }, [tagIcon(), 'Make an offer']) : null,
      !closed ? el('button', { type: 'button', class: 'tool', 'data-k': 'meet', 'aria-expanded': String(d.pop === 'meet'), onclick: function () { d.pop = d.pop === 'meet' ? '' : 'meet'; paint(); focusPop(); } }, [pinIcon(), 'Propose meetup spot']) : null]));
    var ta = el('textarea', { id: 'cvdl-text', 'data-k': 'text', rows: '1', maxlength: '1000', 'aria-label': 'Message', placeholder: closed ? 'This listing is sold' : 'Write a message…', disabled: closed });
    ta.value = d.draft || '';
    var submit = function () { var v = ta.value.trim(); if (!v) return; d.draft = ''; ta.value = ''; (events().length || d.role === 'seller' ? send(v) : ask(v)); };
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } });
    p.appendChild(el('form', { class: 'cvdl-comp', onsubmit: function (e) { e.preventDefault(); submit(); } }, [ta, el('button', { type: 'submit', class: 'send', 'aria-label': 'Send', disabled: closed || d.busy }, [sendIcon()])]));
    if (d.sheet) p.appendChild(paySheet());
    // keep scroll + focus
    var ns = p.querySelector('.cvdl-stream');
    if (scroll || !oldStream) ns.scrollTop = ns.scrollHeight; else ns.scrollTop = keep;
    if (keepSel) { var f = p.querySelector('[data-k="' + keepSel + '"]'); if (f) try { f.focus({ preventScroll: true }); } catch (e) {} }
    else if (!oldStream) setTimeout(function () { var t = p.querySelector('#cvdl-text'); if (t && !t.disabled) t.focus(); }, 60);
  }
  function focusPop() { setTimeout(function () { var f = D && D.panel.querySelector('.cvdl-pop input, .cvdl-pop select'); if (f) f.focus(); }, 30); }
  function resetDemo() {
    var d = D; if (!d || !d.demo) return;
    if (window.CaravanDM && window.CaravanDM.clear) window.CaravanDM.clear(demoId(d.l));
    else { var all = load('caravan.market.threads', {}); delete all[demoId(d.l)]; save('caravan.market.threads', all); }
    setLocalState(d.l, null); d.role = 'buyer'; d.pop = ''; d.sheet = false; refresh(true);
  }

  function bannerFor(s) {
    var d = D, buyer = d.role === 'buyer', mineRes = forThisBuyer(s), bn = s.buyerName || first(d.buyer && d.buyer.name);
    var box = function (cls, kids) { return el('div', { class: 'cvdl-state ' + cls }, kids); };
    var btn = function (k, text, cls, fn) { return el('button', { type: 'button', class: 'b ' + (cls || ''), 'data-k': k, text: text, disabled: d.busy, onclick: fn }); };
    if (s.state === 'sold') return box('sold', [el('b', { text: 'Sold' + (s.amount != null ? ' for ' + money(s.amount) : '') }), el('span', { text: buyer && mineRes ? 'Enjoy it! The listing is archived.' : 'This listing is archived.' })]);
    if (buyer) {
      if (s.state === 'reserved' && mineRes) return box('go', [el('div', null, [el('b', { text: 'Reserved for you at ' + money(s.amount != null ? s.amount : agreed()) }), el('span', { text: 'Check the item at your meetup, then pay.' })]),
        btn('pay', 'Pay seller', 'pri', function () { d.sheet = true; paint(); setTimeout(function () { var f = D && D.panel.querySelector('.cvdl-sheet [role=tab][aria-selected=true]'); if (f) f.focus(); }, 40); })]);
      if (s.state === 'paid' && mineRes) return box('wait', [el('b', { text: 'Payment sent via ' + methodLabel(s.method) }), el('span', { text: 'Waiting for ' + first(d.other.name) + ' to confirm and mark it sold.' })]);
      if (s.state === 'reserved' || s.state === 'paid') return box('held', [el('div', null, [el('b', { text: 'Reserved for another buyer' }), el('span', { text: 'You can’t pay for it now, but you can join the waitlist in case it frees up.' })]),
        btn('wait', 'Join waitlist', '', function () { send(null, { k: 'waitlist' }); })]);
      return null;
    }
    // seller
    if (s.state === 'available') {
      if (!events().length && !d.msgs.length) return null;
      return box('sell', [el('div', null, [el('b', { text: 'Ready to sell to ' + first(d.buyer.name) + '?' }), el('span', { text: 'Reserving at ' + money(agreed()) + ' unlocks their Pay seller button. Other buyers see “Reserved”.' })]),
        btn('reserve', 'Sell to ' + first(d.buyer.name) + ' & reserve', 'pri', function () { if (window.confirm('Reserve “' + d.l.title + '” for ' + first(d.buyer.name) + ' at ' + money(agreed()) + '?')) act('reserve'); })]);
    }
    if (!mineRes) return box('held', [el('b', { text: 'Reserved for ' + (s.buyerName || 'another buyer') }), el('span', { text: 'Cancel that reservation first to sell to ' + first(d.buyer.name) + '.' })]);
    if (s.state === 'reserved') return box('held', [el('div', null, [el('b', { text: 'Reserved for ' + bn + ' at ' + money(s.amount) }), el('span', { text: 'Waiting for their payment. If they stop replying, cancel to reopen the listing.' })]),
      btn('unres', 'Cancel reservation', '', function () { if (window.confirm('Cancel the reservation? The listing becomes available again.')) act('unreserve'); })]);
    if (s.state === 'paid') return box('go', [el('div', null, [el('b', { text: bn + ' sent ' + money(s.amount) + ' via ' + methodLabel(s.method) }), el('span', { text: 'Check your ' + methodLabel(s.method) + ' app before confirming.' })]),
      el('div', { class: 'bb' }, [btn('sold', 'Confirm payment & mark sold', 'pri', function () { act('sold'); }), btn('unres', 'Not received', '', function () { if (window.confirm('Didn’t get the money? This cancels the reservation and reopens the listing.')) act('unreserve'); })])]);
    return null;
  }

  function textBubble(x) {
    var mine = x.role === D.role;
    return el('div', { class: 'msg ' + (mine ? 'me' : 'them') }, [el('span', { text: x.m.body }), el('small', { text: whenText(x.m.at) })]);
  }
  function otherListing(x) { return el('div', { class: 'sys', text: (x.role === D.role ? 'You' : first(D.other.name)) + ': ' + plain(x.m.body) }); }
  function cardFor(x) {
    var d = D, o = x.o, mine = x.role === d.role, who = mine ? 'You' : (x.role === 'seller' ? first(d.l.sellerFirst) : first(d.buyer.name));
    var s = st(), live = s.state === 'available';
    var btn = function (k, text, cls, fn) { return el('button', { type: 'button', class: 'b ' + (cls || ''), 'data-k': k, text: text, disabled: d.busy, onclick: fn }); };
    switch (o.k) {
      case 'ask': return el('div', { class: 'msg ' + (mine ? 'me' : 'them') }, [el('span', { text: o.text || 'Is this still available?' }), el('small', { text: whenText(x.at) })]);
      case 'offer': case 'offer_re': {
        if (o.k === 'offer_re' && o.r !== 'counter') return el('div', { class: 'sys ' + (o.r === 'accept' ? 'ok' : ''), text: who + (o.r === 'accept' ? ' accepted the ' + money(o.a) + ' offer. That’s the price now.' : ' declined the offer.') });
        var id = o.k === 'offer' ? o.id : (o.id || o.ref + 'c'), of = offers().map[id] || { status: 'open' }, pct = d.l.price ? Math.round((1 - o.a / d.l.price) * 100) : 0;
        var answer = !mine && of.status === 'open' && live;
        var kids = [el('span', { class: 'k', text: o.k === 'offer' ? (mine ? 'Your offer' : who + '’s offer') : (mine ? 'Your counter-offer' : who + '’s counter-offer') }),
          el('b', { class: 'amt', text: money(o.a) }), el('span', { class: 'sub', text: pct > 0 ? pct + '% off ' + money(d.l.price) : 'Listed at ' + money(d.l.price) }),
          el('span', { class: 'st ' + of.status, text: of.status === 'open' ? (live ? 'Waiting for an answer' : 'Closed') : of.status === 'accepted' ? 'Accepted' : of.status === 'declined' ? 'Declined' : 'Countered' })];
        if (answer) {
          var counter = el('div', { class: 'ctr', hidden: true });
          var ci = el('input', { type: 'number', min: '1', step: '1', inputmode: 'decimal', 'aria-label': 'Counter-offer in dollars', value: String(Math.round((o.a + (Number(d.l.price) || o.a)) / 2)) });
          counter.appendChild(el('span', { class: 'cur', text: '$' })); counter.appendChild(ci);
          counter.appendChild(btn('ctrs' + id, 'Send counter', 'pri', function () { var v = Math.round(Number(ci.value) * 100) / 100; if (!(v > 0)) { ci.focus(); return; } send(null, { k: 'offer_re', ref: id, id: rid(), r: 'counter', a: v }); }));
          kids.push(el('div', { class: 'acts' }, [btn('acc' + id, 'Accept', 'pri', function () { send(null, { k: 'offer_re', ref: id, r: 'accept', a: o.a }); }),
            btn('dec' + id, 'Decline', '', function () { send(null, { k: 'offer_re', ref: id, r: 'decline', a: o.a }); }),
            btn('ctr' + id, 'Counter', '', function () { counter.hidden = !counter.hidden; if (!counter.hidden) ci.focus(); })]));
          kids.push(counter);
        }
        return el('div', { class: 'card offer ' + (mine ? 'me' : 'them') }, kids);
      }
      case 'meet': {
        var mt = meets()[o.id] || { status: 'open' };
        return el('div', { class: 'card meet ' + (mine ? 'me' : 'them') }, [
          el('span', { class: 'k', text: mine ? 'You proposed a meetup' : who + ' proposed a meetup' }),
          el('b', { text: o.spot }), el('span', { class: 'sub', text: whenText(o.when) || 'Time to agree' }),
          el('span', { class: 'st ' + (mt.status === 'confirmed' ? 'accepted' : mt.status === 'other' ? 'declined' : 'open'), text: mt.status === 'confirmed' ? 'Confirmed' : mt.status === 'other' ? 'Asked for another time or spot' : 'Waiting for an answer' }),
          !mine && mt.status === 'open' && s.state !== 'sold' ? el('div', { class: 'acts' }, [btn('mc' + o.id, 'Confirm', 'pri', function () { send(null, { k: 'meet_re', ref: o.id, r: 'confirm' }); }),
            btn('mo' + o.id, 'Suggest another time/spot', '', function () { send(null, { k: 'meet_re', ref: o.id, r: 'other' }); d.pop = 'meet'; d.meetPre = { spot: o.spot }; paint(); focusPop(); })]) : null]);
      }
      case 'meet_re': return el('div', { class: 'sys ' + (o.r === 'confirm' ? 'ok' : ''), text: o.r === 'confirm' ? who + ' confirmed the meetup.' : who + ' asked for another time or spot.' });
      case 'reserve': return el('div', { class: 'sys gold', text: d.role === 'buyer' ? first(d.l.sellerFirst) + ' reserved this for you at ' + money(o.a) + '. Pay seller is unlocked.' : 'You reserved this for ' + (o.bn || 'the buyer') + ' at ' + money(o.a) + '.' });
      case 'unreserve': return el('div', { class: 'sys', text: (mine ? 'You' : who) + ' cancelled the reservation. The listing is available again.' });
      case 'sent': return el('div', { class: 'sys gold', text: (mine ? 'You' : (o.bn || 'The buyer')) + ' marked ' + money(o.a) + ' as sent via ' + methodLabel(o.m) + '.' });
      case 'sold': return el('div', { class: 'sys ok', text: (mine ? 'You' : who) + ' confirmed the payment. Sold for ' + money(o.a) + '.' });
      case 'waitlist': return el('div', { class: 'sys', text: (mine ? 'You' : who) + ' joined the waitlist.' });
    }
    return el('div', { class: 'sys', text: plain(x.m.body) || '' });
  }

  function offerPop() {
    var d = D, price = Number(d.l.price) || 0;
    var inp = el('input', { type: 'number', min: '1', step: '1', inputmode: 'decimal', 'aria-label': 'Your offer in dollars', 'data-k': 'offerv', value: String(Math.round(price * 0.9)) });
    var chip = function (pct) { var v = Math.round(price * (1 - pct / 100) * 100) / 100; return el('button', { type: 'button', class: 'chip', 'data-k': 'off' + pct, text: pct + '% off · ' + money(v), onclick: function () { inp.value = String(v); inp.focus(); } }); };
    var go = function () { var v = Math.round(Number(inp.value) * 100) / 100; if (!(v > 0) || v > price * 2) { inp.focus(); return; } d.pop = ''; send(null, { k: 'offer', id: rid(), a: v }); };
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    return el('div', { class: 'cvdl-pop', role: 'group', 'aria-label': 'Make an offer' }, [
      el('div', { class: 'ph' }, [el('b', { text: 'Make an offer' }), el('span', { text: 'Listed at ' + money(price) })]),
      el('label', { class: 'amt' }, [el('span', { class: 'cur', text: '$' }), inp]),
      el('div', { class: 'chips' }, [chip(10), chip(15)]),
      el('div', { class: 'acts' }, [el('button', { type: 'button', class: 'b', 'data-k': 'offc', text: 'Cancel', onclick: function () { d.pop = ''; paint(); } }), el('button', { type: 'button', class: 'b pri', 'data-k': 'offs', text: 'Send offer', onclick: go })])]);
  }
  function spots() {
    var school = D.l.school || '';
    if (/Georgia Institute of Technology|Georgia Tech/i.test(school)) return GT_SPOTS;
    var v = (window.CaravanMeetup && Array.isArray(window.CaravanMeetup.venues) ? window.CaravanMeetup.venues : []).filter(function (x) { return x.school === school; }).map(function (x) { return x.name; });
    return v.length ? v : ['Student center, main entrance', 'Main library entrance', 'Campus bookstore'];
  }
  function meetPop() {
    var d = D, pre = d.meetPre || {}, list = spots();
    var t = new Date(Date.now() + 2 * 36e5); t.setMinutes(t.getMinutes() < 30 ? 30 : 60, 0, 0);
    if (t.getHours() < 9 || t.getHours() >= 20) { if (t.getHours() >= 20) t.setDate(t.getDate() + 1); t.setHours(12, 0, 0, 0); }   // suggest a daytime slot
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var date = el('input', { type: 'date', 'data-k': 'md', 'aria-label': 'Date', value: t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate()), min: new Date().toISOString().slice(0, 10) });
    var time = el('input', { type: 'time', 'data-k': 'mt', 'aria-label': 'Time', value: pad(t.getHours()) + ':' + pad(t.getMinutes()), step: '900' });
    var pick = pre.spot && list.indexOf(pre.spot) >= 0 ? list[(list.indexOf(pre.spot) + 1) % list.length] : list[0];
    var radios = el('div', { class: 'spots', role: 'radiogroup', 'aria-label': 'Meetup spot' }, list.map(function (n, i) {
      return el('label', { class: 'spot' }, [el('input', { type: 'radio', name: 'cvdl-spot', value: n, checked: n === pick, 'data-k': 'sp' + i }), el('span', { text: n })]);
    }));
    var go = function () {
      var sel = radios.querySelector('input:checked'), when = new Date(date.value + 'T' + (time.value || '12:00'));
      if (!sel) return; if (isNaN(when) || when < new Date(Date.now() - 5 * 6e4)) { date.focus(); return; }
      d.pop = ''; d.meetPre = null; send(null, { k: 'meet', id: rid(), spot: cut(sel.value, 120), when: when.toISOString() });
    };
    return el('div', { class: 'cvdl-pop', role: 'group', 'aria-label': 'Propose a meetup spot' }, [
      el('div', { class: 'ph' }, [el('b', { text: 'Propose a meetup spot' }), el('span', { text: 'Busy, well-lit campus spots' })]), radios,
      el('div', { class: 'dt' }, [el('label', null, ['Date', date]), el('label', null, ['Time', time])]),
      el('div', { class: 'acts' }, [el('button', { type: 'button', class: 'b', 'data-k': 'mcx', text: 'Cancel', onclick: function () { d.pop = ''; d.meetPre = null; paint(); } }), el('button', { type: 'button', class: 'b pri', 'data-k': 'msd', text: 'Send proposal', onclick: go })])]);
  }

  // ---------- payment sheet ----------
  function payInfo() {   // -> Promise<{ zelle: {handle, qr}, ... }>
    var d = D, l = d.l;
    if (d.payInfo) return Promise.resolve(d.payInfo);
    if (l.sample) {
      var demo = { zelle: { handle: 'sample.seller@school.edu' }, venmo: { handle: '@Sample-Seller' }, applecash: { handle: '(404) 555-0142' } }, out = {};
      (l.pays || []).forEach(function (p) { if (demo[p]) out[p] = demo[p]; });
      return Promise.resolve(d.payInfo = out);
    }
    if (ctx().mode === 'sb') return sb().rpc('market_pay_info', { p_id: l.id }).then(function (r) { if (r.error) throw new Error(errText(r.error.message)); return (d.payInfo = r.data || {}); });
    return Promise.resolve(d.payInfo = l.payout || {});   // claude.ai preview
  }
  function paySheet() {
    var d = D, s = st(), amount = s.amount != null ? s.amount : agreed(), memo = 'Caravan: ' + d.l.title;
    var body2 = el('div', { class: 'sbody' }, [el('p', { class: 'muted', text: 'Loading the seller’s payment details…' })]);
    var sheet = el('div', { class: 'cvdl-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cvdl-ph' }, [
      el('div', { class: 'sh' }, [el('h3', { id: 'cvdl-ph', text: 'Pay ' + first(d.l.sellerFirst) + ' ' + money(amount) }),
        el('button', { type: 'button', class: 'x', 'aria-label': 'Close payment', 'data-k': 'shx', onclick: function () { d.sheet = false; paint(); } }, [xIcon()])]),
      el('div', { class: 'who' }, [el('span', { class: 'av', 'aria-hidden': 'true', text: (d.l.sellerFirst || '?')[0] }),
        el('div', null, [el('b', { text: d.l.sellerFirst }), el('span', { class: 'edu' }, [checkIcon(), d.l.sample ? 'Sample seller (demo)' : 'Verified .edu · ' + d.l.school])]),
        el('span', { class: 'amt', text: money(amount) })]),
      body2]);
    payInfo().then(function (info) {
      if (!D || !D.sheet) return;
      var ids = METHODS.filter(function (m) { return info[m.id] && info[m.id].handle; }).map(function (m) { return m.id; });
      body2.textContent = '';
      if (!ids.length) { body2.appendChild(el('p', { class: 'muted', text: 'The seller hasn’t added payment details. Ask them in the chat.' })); return; }
      var cur = d.payTab && ids.indexOf(d.payTab) >= 0 ? d.payTab : ids[0];
      var panel = el('div', { class: 'tabp', role: 'tabpanel' });
      var tabs = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Payment method' });
      var show = function () {
        [].forEach.call(tabs.children, function (b) { var on = b.getAttribute('data-m') === cur; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
        var x = info[cur]; panel.textContent = '';
        panel.appendChild(row(METHODS.filter(function (m) { return m.id === cur; })[0].label + (cur === 'zelle' || cur === 'applecash' ? ' (phone or email)' : ' username'), x.handle, 'handle'));
        panel.appendChild(row('Memo', memo, 'memo'));
        if (x.qr && /^https:\/\//.test(x.qr)) panel.appendChild(el('img', { class: 'qr', src: x.qr, alt: methodLabel(cur) + ' QR code for ' + d.l.sellerFirst }));
        panel.appendChild(el('p', { class: 'how', text: cur === 'zelle' ? 'Open your bank’s app → Zelle → Send, paste the email or phone.' : cur === 'venmo' ? 'Open Venmo → Pay, search the username, add the memo.' : 'Open Messages or Wallet → Apple Cash, send to this phone or email.' }));
      };
      ids.forEach(function (id) { tabs.appendChild(el('button', { type: 'button', role: 'tab', 'data-m': id, 'data-k': 'tab' + id, class: 'tab ' + id, text: methodLabel(id), onclick: function () { cur = d.payTab = id; show(); },
        onkeydown: function (e) { var i = ids.indexOf(cur); if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); cur = d.payTab = ids[(i + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length]; show(); tabs.querySelector('[data-m="' + cur + '"]').focus(); } } })); });
      body2.appendChild(tabs); body2.appendChild(panel); show();
      body2.appendChild(el('p', { class: 'safe' }, [el('b', { text: 'Pay only after you’ve seen the item. ' }), 'Meet at your agreed campus spot' + (confirmedMeet() ? ' (' + confirmedMeet().spot + ')' : '') + ', check it works, then send. Zelle, Venmo and Apple Cash transfers usually can’t be reversed.']));
      body2.appendChild(el('button', { type: 'button', class: 'b pri wide', 'data-k': 'sent', disabled: d.busy, text: 'I’ve sent ' + money(amount) + ' via ' + methodLabel(cur), onclick: function () {
        if (!window.confirm('Mark ' + money(amount) + ' as sent via ' + methodLabel(cur) + '? ' + first(d.l.sellerFirst) + ' will be asked to confirm.')) return;
        d.sheet = false; act('sent', { m: cur }); } }));
    }, function (e) { if (!D) return; body2.textContent = ''; body2.appendChild(el('p', { class: 'muted', text: e && e.message ? e.message : 'Couldn’t load the payment details.' })); });
    return el('div', { class: 'cvdl-sheetwrap', onclick: function (e) { if (e.target === e.currentTarget) { d.sheet = false; paint(); } } }, [sheet]);
  }
  function row(label, value, k) {
    var b = el('button', { type: 'button', class: 'b sm', 'data-k': 'cp' + k, 'aria-label': 'Copy ' + label, text: 'Copy', onclick: function () {
      var done = function (ok) { b.textContent = ok ? 'Copied' : 'Copy failed'; setTimeout(function () { b.textContent = 'Copy'; }, 1600); };
      try { navigator.clipboard.writeText(value).then(function () { done(true); }, function () { done(false); }); } catch (x) { done(false); } } });
    return el('div', { class: 'cp' }, [el('div', null, [el('small', { text: label }), el('code', { text: value })]), b]);
  }

  // ---------- Payment section on the listing itself (caravan-market.js puts it in the listing window) ----------
  // The same lifecycle as the drawer, without opening it: a progress tracker, the seller's methods (locked until the
  // item is reserved for you), then handle + memo + Copy, QR, the safety note and "I've sent payment". Sellers get
  // Confirm payment & mark sold / Cancel reservation. Every step is also posted to the chat, so both stay in sync.
  function otherFor(l, role, buyer) {
    if (l.sample) return { id: demoId(l), name: 'Sample S. (demo seller)', school: l.school || '' };
    return role === 'buyer' ? { id: l.sellerId, name: l.sellerFirst, school: l.school || '' } : buyer;
  }
  function postDeal(l, role, o, buyer) {
    var me = ctx().me || {}, other = otherFor(l, role, buyer);
    var b = body(Object.assign({ v: 1, l: lref(l), n: role === 'buyer' ? first(me.name || 'You') : first(l.sellerFirst) }, o));
    if (!l.sample && ctx().mode === 'sb') return sb().rpc('send_message', { p_to: other.id, p_body: b }).then(function (r) { if (r.error) throw r.error; });
    localAppend({ id: other.id, name: other.name, school: other.school }, b, !!l.sample && role === 'seller');
    return Promise.resolve();
  }
  function change(l, kind, x) {   // sent | sold | unreserve, outside the drawer
    if (!l.sample && ctx().mode === 'sb') {
      var rpc = { sent: ['market_mark_sent', { p_id: l.id, p_method: x && x.m }], sold: ['market_mark_sold', { p_id: l.id }], unreserve: ['market_unreserve', { p_id: l.id }] }[kind];
      return sb().rpc(rpc[0], rpc[1]).then(function (r) { if (r.error) throw new Error(errText(r.error.message)); if (r.data && typeof r.data === 'object') l.deal = r.data; if (kind === 'sold') l.status = 'sold'; notify(); });
    }
    var cur = stateOf(l);
    setLocalState(l, kind === 'unreserve' ? null : Object.assign({}, cur, kind === 'sent' ? { state: 'paid', method: x.m, at: nowIso() } : { state: 'sold', at: nowIso() }));
    return Promise.resolve();
  }
  function fetchPay(l) {
    if (l.sample) { var demo = { zelle: { handle: 'sample.seller@school.edu' }, venmo: { handle: '@Sample-Seller' }, applecash: { handle: '(404) 555-0142' } }, out = {}; (l.pays || []).forEach(function (p) { if (demo[p]) out[p] = demo[p]; }); return Promise.resolve(out); }
    if (ctx().mode === 'sb') return sb().rpc('market_pay_info', { p_id: l.id }).then(function (r) { if (r.error) throw new Error(errText(r.error.message)); return r.data || {}; });
    return Promise.resolve(l.payout || {});
  }
  function inlinePay(l, opts) {
    css(); opts = opts || {};
    var box = el('section', { class: 'cvpay', 'aria-labelledby': 'cvpay-h', 'data-nx-skip': '' });
    var tab = null, info = null, busy = false, err = '';
    var meId = (ctx().me || {}).id, own = isMine(l);
    var onChg = function () { if (!document.contains(box)) { window.removeEventListener('caravan-deal-changed', onChg); return; } paint(); };
    window.addEventListener('caravan-deal-changed', onChg);
    var btn = function (text, cls, fn, dis) { return el('button', { type: 'button', class: 'b ' + (cls || ''), text: text, disabled: busy || dis, onclick: fn }); };
    var run = function (p) { busy = true; err = ''; paint(); return p.then(function () { busy = false; paint(); }, function (e) { busy = false; err = (e && e.message) || 'Couldn’t update the listing. Try again.'; paint(); }); };
    function paint() {
      var s = stateOf(l), amount = s.amount != null ? s.amount : Number(l.price) || 0, mine = l.sample ? s.state !== 'available' : !!(s.buyerId && meId && String(s.buyerId) === String(meId));
      var methods = METHODS.filter(function (m) { return (l.pays || []).indexOf(m.id) >= 0; });
      box.textContent = '';
      box.appendChild(el('div', { class: 'ph' }, [el('h3', { id: 'cvpay-h', text: 'Payment' }), el('span', { class: 'amt', text: money(amount) + (s.amount != null && s.amount !== l.price ? ' agreed' : '') })]));
      // tracker
      var idx = { available: 0, reserved: 2, paid: 3, sold: 4 }[s.state] || 0;   // steps finished; the next one is current
      box.appendChild(el('ol', { class: 'cvp-trk', 'aria-label': 'Purchase progress' }, ['Message & agree', 'Seller reserves', 'Payment sent', 'Sold'].map(function (t, i) {
        return el('li', { class: i < idx ? 'done' : i === idx ? 'cur' : '', 'aria-current': i === idx ? 'step' : null }, [el('i', { 'aria-hidden': 'true', text: i < idx ? '✓' : String(i + 1) }), el('span', { text: t })]); })));
      if (!methods.length) { box.appendChild(el('p', { class: 'muted', text: 'The seller hasn’t chosen payment methods. Ask them in the chat.' })); return; }
      // seller
      if (own) {
        box.appendChild(el('p', { class: 'muted', text: 'You accept ' + methods.map(function (m) { return m.label; }).join(', ') + '. Buyers see your details only after you reserve the item for them in the chat.' }));
        if (s.state === 'reserved') box.appendChild(el('div', { class: 'row' }, [el('span', { text: 'Reserved for ' + (s.buyerName || 'a buyer') + ' at ' + money(amount) + '. Waiting for their payment.' }),
          btn('Cancel reservation', '', function () { if (window.confirm('Cancel the reservation? The listing becomes available again.')) run(change(l, 'unreserve').then(function () { return postDeal(l, 'seller', { k: 'unreserve' }, { id: s.buyerId, name: s.buyerName }); })); })]));
        if (s.state === 'paid') box.appendChild(el('div', { class: 'row go' }, [el('span', { text: (s.buyerName || 'The buyer') + ' sent ' + money(amount) + ' via ' + methodLabel(s.method) + '. Check your ' + methodLabel(s.method) + ' app first.' }),
          el('div', { class: 'bb' }, [btn('Confirm payment & mark sold', 'pri', function () { run(change(l, 'sold').then(function () { return postDeal(l, 'seller', { k: 'sold', a: amount }, { id: s.buyerId, name: s.buyerName }); })); }),
            btn('Not received', '', function () { if (window.confirm('Didn’t get the money? This cancels the reservation and reopens the listing.')) run(change(l, 'unreserve').then(function () { return postDeal(l, 'seller', { k: 'unreserve' }, { id: s.buyerId, name: s.buyerName }); })); })])]));
        if (s.state === 'sold') box.appendChild(el('p', { class: 'ok', text: 'Sold for ' + money(amount) + '. The listing is archived.' }));
        if (err) box.appendChild(el('p', { class: 'err', role: 'alert', text: err }));
        return;
      }
      // buyer: method tabs
      if (!tab || !methods.some(function (m) { return m.id === tab; })) tab = methods[0].id;
      var tabs = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Payment method' }, methods.map(function (m) {
        return el('button', { type: 'button', role: 'tab', class: 'tab', 'aria-selected': String(m.id === tab), tabindex: m.id === tab ? '0' : '-1', text: m.label, onclick: function () { tab = m.id; paint(); var f = box.querySelector('[role=tab][aria-selected=true]'); if (f) f.focus(); },
          onkeydown: function (e) { var i = methods.map(function (x) { return x.id; }).indexOf(tab); if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); tab = methods[(i + (e.key === 'ArrowRight' ? 1 : methods.length - 1)) % methods.length].id; paint(); var f = box.querySelector('[role=tab][aria-selected=true]'); if (f) f.focus(); } } });
      }));
      box.appendChild(tabs);
      var panel = el('div', { class: 'tabp', role: 'tabpanel' }); box.appendChild(panel);
      if (s.state === 'sold') { panel.appendChild(el('p', { class: mine ? 'ok' : 'muted', text: mine ? 'Paid and sold. Enjoy it!' : 'This item has been sold.' })); return; }
      if (!mine && s.state !== 'available') { panel.appendChild(el('div', { class: 'lock' }, [lockIcon(), el('span', { text: 'Reserved for another buyer, so payment is closed. Message the seller to join the waitlist.' })])); return; }
      if (s.state === 'available') {
        panel.appendChild(el('div', { class: 'lock' }, [lockIcon(), el('span', { text: 'The seller’s ' + methodLabel(tab) + ' details unlock here once they reserve the item for you. Message them to agree on a price and a campus meetup.' })]));
        panel.appendChild(btn(l.sample ? 'Message seller to start (demo)' : 'Message seller to start', 'pri wide', function () { if (opts.message) opts.message(); }));
        return;
      }
      if (s.state === 'paid') { panel.appendChild(el('p', { class: 'ok', text: 'You marked ' + money(amount) + ' as sent via ' + methodLabel(s.method) + '. Waiting for the seller to confirm.' })); return; }
      // reserved for me: the handle
      var memo = 'Caravan: ' + l.title, hold = el('div', { class: 'hold' }, [el('p', { class: 'muted', text: 'Loading payment details…' })]);
      panel.appendChild(hold);
      (info ? Promise.resolve(info) : fetchPay(l)).then(function (x) {
        info = x; hold.textContent = '';
        var h = info[tab] && info[tab].handle;
        if (!h) { hold.appendChild(el('p', { class: 'muted', text: 'The seller hasn’t added ' + methodLabel(tab) + ' details. Try another method or ask in the chat.' })); return; }
        hold.appendChild(row(methodLabel(tab) + (tab === 'venmo' ? ' username' : ' (phone or email)'), h, 'h'));
        hold.appendChild(row('Memo', memo, 'm'));
        if (info[tab].qr && /^https:\/\//.test(info[tab].qr)) hold.appendChild(el('img', { class: 'qr', src: info[tab].qr, alt: methodLabel(tab) + ' QR code' }));
        hold.appendChild(el('p', { class: 'safe' }, [el('b', { text: 'Pay only after you’ve seen the item. ' }), 'Meet at your agreed campus spot, check it, then send. These transfers usually can’t be reversed.']));
        hold.appendChild(btn('I’ve sent ' + money(amount) + ' via ' + methodLabel(tab), 'pri wide', function () {
          if (!window.confirm('Mark ' + money(amount) + ' as sent via ' + methodLabel(tab) + '? The seller will be asked to confirm.')) return;
          var m = tab;
          run(change(l, 'sent', { m: m }).then(function () { return postDeal(l, 'buyer', { k: 'sent', a: amount, m: m, bn: first((ctx().me || {}).name) }); }).then(function () {
            if (l.sample) setTimeout(function () { change(l, 'sold').then(function () { postDeal(l, 'seller', { k: 'sold', a: amount }); }); }, 2200);   // demo seller confirms
          }));
        }));
      }, function (e) { hold.textContent = ''; hold.appendChild(el('p', { class: 'err', text: e.message || 'Couldn’t load the payment details.' })); });
      if (err) box.appendChild(el('p', { class: 'err', role: 'alert', text: err }));
    }
    paint();
    return box;
  }
  function lockIcon() { return svgEl('M7 11V8a5 5 0 0 1 10 0v3|M5.5 11h13v9h-13z', 16); }

  // ---------- interested buyers (seller) ----------
  function interested(l) {
    css();
    var list = el('div', { class: 'ib' }, [el('p', { class: 'muted', text: 'Loading…' })]);
    var wrap = el('div', { class: 'cvdl-sheetwrap solo', 'data-nx-skip': '' });
    var shut = function () { wrap.remove(); document.removeEventListener('keydown', esc, true); };
    var esc = function (e) { if (e.key === 'Escape') { e.stopPropagation(); shut(); } };
    wrap.addEventListener('click', function (e) { if (e.target === wrap) shut(); });
    var s = stateOf(l);
    wrap.appendChild(el('div', { class: 'cvdl-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cvdl-ib' }, [
      el('div', { class: 'sh' }, [el('h3', { id: 'cvdl-ib', text: 'Interested buyers' }), el('button', { type: 'button', class: 'x', 'aria-label': 'Close', onclick: shut }, [xIcon()])]),
      el('p', { class: 'muted', text: '“' + l.title + '” · ' + STATE_LABEL[s.state] + (s.state !== 'available' && s.buyerName ? ' (' + s.buyerName + ')' : '') }), list]));
    document.body.appendChild(wrap); document.addEventListener('keydown', esc, true);
    var c = ctx(), done = function (buyers) {
      list.textContent = '';
      if (!buyers.length) { list.appendChild(el('p', { class: 'muted', text: 'No one has messaged about this listing yet. Buyers who do show up here.' })); return; }
      buyers.forEach(function (b) {
        list.appendChild(el('button', { type: 'button', class: 'buyer', onclick: function () { shut(); open(l, { buyer: { id: b.id, name: b.name, school: '' } }); } }, [
          el('span', { class: 'av', 'aria-hidden': 'true', text: (b.name || '?')[0] }),
          el('span', { class: 'bt' }, [el('b', { text: b.name + (s.buyerId && String(s.buyerId) === String(b.id) ? ' · ' + STATE_LABEL[s.state] : '') }), el('small', { text: b.last + ' · ' + whenText(b.at) })])]));
      });
      var f = list.querySelector('button'); if (f) f.focus();
    };
    if (c.mode === 'sb') {
      var cl = sb(); if (!cl) { done([]); return; }
      cl.from('messages').select('sender_id, body, created_at').eq('recipient_id', c.me.id).like('body', TAG + '%').ilike('body', '%"id":"' + String(l.id).replace(/[%_]/g, '') + '"%').order('created_at', { ascending: false }).limit(300)
        .then(function (r) {
          var by = {}, out = [];
          (r.data || []).forEach(function (m) { var o = parse(m.body); if (!o || o.l.id !== String(l.id)) return; if (!by[m.sender_id]) { by[m.sender_id] = { id: m.sender_id, name: o.n || 'A student', last: plain(m.body), at: m.created_at }; out.push(by[m.sender_id]); } });
          done(out);
        }, function () { done([]); });
      return;
    }
    // preview: buyers can't reach you here, so this lists nothing
    done([]);
  }

  // ---------- Messages tab (caravan-chat.js) ----------
  function chatCard(m, fromMe, cls) {
    var o = parse(m.body); if (!o) return null;
    var find = SRC.find, l = find ? find(o.l.id) : null;
    return el('div', { class: cls + ' card deal' }, [
      el('span', { class: 'k', text: 'Marketplace · ' + (o.l.t || 'Listing') }),
      el('b', { text: plain(m.body) }),
      el('button', { type: 'button', class: 'ghost sm', text: 'Open in Marketplace', onclick: function () { openFromChat(o.l.id, o); } })]);
  }
  function openFromChat(id, o) {
    var l = SRC.find ? SRC.find(String(id)) : null;
    if (!l) { alert('That listing isn’t available any more.'); return; }
    try { if (window.CaravanMessages && window.CaravanMessages.close) window.CaravanMessages.close(); } catch (e) {}
    var a = window.CaravanMessages && window.CaravanMessages.activeOther ? window.CaravanMessages.activeOther() : null;
    if (isMine(l) && a) open(l, { buyer: { id: a.id, name: a.name, school: a.school || '' } }); else open(l);
  }

  // ---------- icons ----------
  function svgEl(d, size) { var NS = 'http://www.w3.org/2000/svg', v = document.createElementNS(NS, 'svg'); v.setAttribute('viewBox', '0 0 24 24'); v.setAttribute('width', size || 18); v.setAttribute('height', size || 18); v.setAttribute('aria-hidden', 'true'); v.setAttribute('fill', 'none'); v.setAttribute('stroke', 'currentColor'); v.setAttribute('stroke-width', '1.9'); v.setAttribute('stroke-linecap', 'round'); v.setAttribute('stroke-linejoin', 'round'); d.split('|').forEach(function (p) { var e = document.createElementNS(NS, 'path'); e.setAttribute('d', p); v.appendChild(e); }); return v; }
  function xIcon() { return svgEl('M6 6l12 12|M18 6L6 18', 20); }
  function sendIcon() { return svgEl('M5 12h13|M13 6l6 6-6 6'); }
  function tagIcon() { return svgEl('M3.5 12.5l8-8h7v7l-8 8z|M15 8.5h.01'); }
  function pinIcon() { return svgEl('M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z|M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'); }
  function checkIcon() { return svgEl('M5 12.5l4.5 4.5L19 7.5', 14); }

  // ---------- styles: dark navy, gold, crimson. Selectors are long because the theme forces colours with !important ----------
  function css() {
    if (document.getElementById('cvdl-css')) return;
    var R = 'html body .cvdl.cvdl.cvdl.cvdl.cvdl ', W = 'html body .cvdl-sheetwrap.cvdl-sheetwrap.cvdl-sheetwrap.cvdl-sheetwrap.cvdl-sheetwrap ';   // beats the theme’s html[data-theme] :is(input:not(...)) rules
    var t = [
      '.cvdl{position:fixed;inset:0;z-index:2147482600}',
      R + '.cvdl-scrim{position:absolute;inset:0;background:rgba(2,6,23,.55)!important;opacity:0;transition:opacity .2s ease-out}',
      R + '.cvdl-panel{position:absolute;top:0;right:0;bottom:0;width:min(440px,100%);display:flex;flex-direction:column;background:#0B1120!important;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important;border-left:1px solid #1E293B;box-shadow:-24px 0 60px -20px rgba(0,0,0,.7);transform:translateX(100%);transition:transform .2s cubic-bezier(.16,1,.3,1);font:400 15px/1.45 var(--fx-body,Figtree,system-ui,sans-serif)}',
      'html body .cvdl.cvdl.cvdl.cvdl.cvdl.in .cvdl-scrim{opacity:1}html body .cvdl.cvdl.cvdl.cvdl.cvdl.in .cvdl-panel{transform:none}html body .cvdl.cvdl.cvdl.cvdl.cvdl.out .cvdl-scrim{opacity:0}html body .cvdl.cvdl.cvdl.cvdl.cvdl.out .cvdl-panel{transform:translateX(100%)}',
      '@media (prefers-reduced-motion:reduce){' + R + '.cvdl-panel,' + R + '.cvdl-scrim{transition:none}}',
      R + '*{box-sizing:border-box}',
      R + 'button{font:inherit;cursor:pointer}' + R + 'button:focus-visible,' + R + 'input:focus-visible,' + R + 'textarea:focus-visible{outline:2px solid #FACC15!important;outline-offset:2px}',
      R + '.cvdl-head{display:flex;align-items:center;gap:12px;padding:14px 12px 12px 18px;border-bottom:1px solid #1E293B}',
      R + '.cvdl-head .who{flex:1;min-width:0}' + R + '.cvdl-head h2{margin:0;font:600 18px/1.25 var(--fx-display,Newsreader,Georgia,serif);color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important}',
      R + '.cvdl-head .who span{display:block;font-size:12.5px;color:#94A3B8!important;-webkit-text-fill-color:#94A3B8!important}',
      R + '.x{flex:none;width:44px;height:44px;border:0!important;border-radius:50%;display:grid;place-items:center;background:transparent!important;color:#CBD5E1!important}' + R + '.x:hover{background:#17233D!important}',
      R + '.cvdl-pin{display:flex;align-items:center;gap:12px;margin:12px 14px 0;padding:10px;border:1px solid #1E293B;border-radius:14px;background:#131B2E!important}',
      R + '.cvdl-pin img,' + R + '.cvdl-pin .ph{flex:none;width:56px;height:56px;border-radius:10px;object-fit:cover;background:#17233D;display:grid;place-items:center;font-size:24px}',
      R + '.cvdl-pin .pi{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}' + R + '.cvdl-pin b{font-size:14.5px;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important}',
      R + '.cvdl-pin .row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}',
      R + '.cvdl-pin .pr{font-weight:700;font-variant-numeric:tabular-nums;color:#FACC15!important;-webkit-text-fill-color:#FACC15!important}' + R + '.cvdl-pin .pr s{font-weight:500;color:#94A3B8!important;-webkit-text-fill-color:#94A3B8!important}',
      R + '.cvdl-pin .tg{padding:1px 8px;border-radius:999px;border:1px solid #334155;font-size:12px;color:#CBD5E1!important;-webkit-text-fill-color:#CBD5E1!important}',
      R + '.pill{flex:none;align-self:flex-start;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700;white-space:nowrap;border:1px solid}',
      R + '.pill.available{color:#86EFAC!important;-webkit-text-fill-color:#86EFAC!important;border-color:rgba(134,239,172,.45);background:rgba(22,101,52,.25)!important}',
      R + '.pill.reserved,' + R + '.pill.paid{color:#FACC15!important;-webkit-text-fill-color:#FACC15!important;border-color:rgba(250,204,21,.5);background:rgba(250,204,21,.1)!important}',
      R + '.pill.sold{color:#CBD5E1!important;-webkit-text-fill-color:#CBD5E1!important;border-color:#334155;background:#17233D!important}',
      R + '.cvdl-demo{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;margin:10px 14px 0;padding:8px 12px;border-radius:10px;border:1px dashed #334155;font-size:12.5px;color:#CBD5E1!important;-webkit-text-fill-color:#CBD5E1!important}',
      R + '.lnk{min-height:32px;padding:0;border:0!important;background:none!important;color:#FACC15!important;-webkit-text-fill-color:#FACC15!important;font-weight:600;font-size:12.5px;text-decoration:underline;text-underline-offset:3px}',
      R + '.cvdl-state{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin:10px 14px 0;padding:12px;border-radius:12px;border:1px solid #334155;background:#131B2E!important}',
      R + '.cvdl-state b{display:block;font-size:14px;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important}' + R + '.cvdl-state span{display:block;font-size:12.5px;color:#94A3B8!important;-webkit-text-fill-color:#94A3B8!important}',
      R + '.cvdl-state.go,' + R + '.cvdl-state.sell{border-color:rgba(250,204,21,.55);background:linear-gradient(180deg,rgba(250,204,21,.08),rgba(250,204,21,.02)),#131B2E!important}',
      R + '.cvdl-state.sold{border-color:#334155}' + R + '.cvdl-state .bb{display:flex;flex-wrap:wrap;gap:8px}',
      R + '.b{min-height:40px;padding:0 14px;border-radius:10px;border:1px solid #334155!important;background:transparent!important;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important;font-weight:600;font-size:14px}',
      R + '.b:hover{background:#17233D!important}' + R + '.b.pri{border-color:rgb(194,0,47)!important;background:rgb(194,0,47)!important;color:#FFFFFF!important;-webkit-text-fill-color:#FFFFFF!important}' + R + '.b.pri:hover{background:rgb(168,0,41)!important}',
      R + '.b[disabled]{opacity:.55;cursor:default}' + R + '.b.sm{min-height:34px;padding:0 12px;font-size:13px}' + R + '.b.wide{width:100%;min-height:48px;font-size:15px}',
      R + '.cvdl-stream{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:14px;display:flex;flex-direction:column;gap:10px}',
      R + '.empty{margin:auto;max-width:300px;text-align:center;font-size:14px;color:#94A3B8!important;-webkit-text-fill-color:#94A3B8!important}',
      R + '.msg{max-width:82%;display:flex;flex-direction:column;gap:2px;padding:9px 12px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word;font-size:14.5px}',
      R + '.msg small{font-size:11px;opacity:.75}',
      R + '.msg.me{align-self:flex-end;border-bottom-right-radius:4px;background:rgb(194,0,47)!important;color:#FFFFFF!important;-webkit-text-fill-color:#FFFFFF!important}',
      R + '.msg.them{align-self:flex-start;border-bottom-left-radius:4px;background:#17233D!important;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important}',
      R + '.sys{align-self:center;max-width:92%;padding:6px 12px;border-radius:999px;border:1px solid #334155;font-size:12.5px;text-align:center;color:#CBD5E1!important;-webkit-text-fill-color:#CBD5E1!important}',
      R + '.sys.ok{border-color:rgba(134,239,172,.45);color:#86EFAC!important;-webkit-text-fill-color:#86EFAC!important}' + R + '.sys.gold{border-color:rgba(250,204,21,.55);color:#FACC15!important;-webkit-text-fill-color:#FACC15!important}',
      R + '.card{max-width:86%;display:flex;flex-direction:column;gap:4px;padding:12px;border-radius:14px;border:1px solid #334155;background:#131B2E!important}',
      R + '.card.me{align-self:flex-end}' + R + '.card.them{align-self:flex-start}' + R + '.card.offer{border-color:rgba(250,204,21,.6)}',
      R + '.card .k{font-size:12px;font-weight:600;letter-spacing:.02em;text-transform:uppercase;color:#94A3B8!important;-webkit-text-fill-color:#94A3B8!important}',
      R + '.card b{font-size:15px;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important}' + R + '.card .amt{font-size:24px;font-variant-numeric:tabular-nums;color:#FACC15!important;-webkit-text-fill-color:#FACC15!important}',
      R + '.card .sub{font-size:13px;color:#CBD5E1!important;-webkit-text-fill-color:#CBD5E1!important}',
      R + '.card .st{align-self:flex-start;margin-top:2px;padding:1px 8px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid #334155;color:#CBD5E1!important;-webkit-text-fill-color:#CBD5E1!important}',
      R + '.card .st.accepted{border-color:rgba(134,239,172,.45);color:#86EFAC!important;-webkit-text-fill-color:#86EFAC!important}' + R + '.card .st.declined,' + R + '.card .st.countered{color:#94A3B8!important;-webkit-text-fill-color:#94A3B8!important}',
      R + '.card .acts,' + R + '.cvdl-pop .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}',
      R + '.ctr{display:flex;align-items:center;gap:6px;margin-top:6px}' + R + '.ctr[hidden]{display:none}',
      R + 'input[type=number],' + R + 'input[type=date],' + R + 'input[type=time]{min-height:40px;padding:0 10px;border-radius:10px;border:1px solid #334155!important;background:#0B1120!important;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important;font:inherit;color-scheme:dark}',
      R + '.ctr input{width:110px}' + R + '.cur{font-weight:700;color:#FACC15!important;-webkit-text-fill-color:#FACC15!important}',
      R + '.typing{align-self:flex-start;display:flex;gap:4px;padding:12px 14px;border-radius:14px;background:#17233D!important}' + R + '.typing i{width:6px;height:6px;border-radius:50%;background:#94A3B8;animation:cvdlb 1s infinite}' + R + '.typing i:nth-child(2){animation-delay:.15s}' + R + '.typing i:nth-child(3){animation-delay:.3s}',
      '@keyframes cvdlb{0%,60%,100%{opacity:.35;transform:none}30%{opacity:1;transform:translateY(-3px)}}',
      R + '.cvdl-quick{display:flex;gap:8px;overflow-x:auto;padding:0 14px 10px}' + R + '.cvdl-quick button{flex:none;min-height:36px;padding:0 14px;border-radius:999px;border:1px solid rgba(250,204,21,.5)!important;background:rgba(250,204,21,.06)!important;color:#FDE68A!important;-webkit-text-fill-color:#FDE68A!important;font-size:13.5px;font-weight:600}',
      R + '.cvdl-quick button:hover{background:rgba(250,204,21,.14)!important}',
      R + '.cvdl-pop{margin:0 14px 10px;padding:14px;border-radius:14px;border:1px solid rgba(250,204,21,.5);background:#131B2E!important;display:flex;flex-direction:column;gap:10px;box-shadow:0 -12px 30px -16px rgba(0,0,0,.8)}',
      R + '.cvdl-pop .ph{display:flex;align-items:baseline;justify-content:space-between;gap:8px}' + R + '.cvdl-pop .ph b{font-size:15px;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important}' + R + '.cvdl-pop .ph span{font-size:12.5px;color:#94A3B8!important;-webkit-text-fill-color:#94A3B8!important}',
      R + '.cvdl-pop .amt{display:flex;align-items:center;gap:6px}' + R + '.cvdl-pop .amt .cur{font-size:22px}' + R + '.cvdl-pop .amt input{flex:1;min-height:48px;font-size:22px;font-weight:700}',
      R + '.chips{display:flex;flex-wrap:wrap;gap:8px}' + R + '.chip{min-height:36px;padding:0 12px;border-radius:999px;border:1px solid #334155!important;background:#0B1120!important;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important;font-size:13px;font-weight:600}' + R + '.chip:hover{border-color:#FACC15!important}',
      R + '.spots{display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto}',
      R + '.spot{display:flex;align-items:center;gap:10px;min-height:42px;padding:0 12px;border-radius:10px;border:1px solid #334155;cursor:pointer;font-size:14px;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important}',
      R + '.spot:has(input:checked){border-color:#FACC15;background:rgba(250,204,21,.07)!important}' + R + '.spot input{accent-color:#FACC15;width:18px;height:18px}',
      R + '.dt{display:grid;grid-template-columns:1fr 1fr;gap:8px}' + R + '.dt label{display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:#94A3B8!important;-webkit-text-fill-color:#94A3B8!important}',
      R + '.cvdl-err{margin:0 14px 8px;font-size:13px;color:#FCA5A5!important;-webkit-text-fill-color:#FCA5A5!important}',
      R + '.cvdl-tools{display:flex;gap:8px;padding:10px 14px 0;border-top:1px solid #1E293B}',
      R + '.tool{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 12px;border-radius:999px;border:1px solid #334155!important;background:transparent!important;color:#E2E8F0!important;-webkit-text-fill-color:#E2E8F0!important;font-size:13px;font-weight:600}',
      R + '.tool:hover,' + R + '.tool[aria-expanded=true]{border-color:#FACC15!important;color:#FACC15!important;-webkit-text-fill-color:#FACC15!important}',
      R + '.cvdl-comp{display:flex;align-items:flex-end;gap:8px;padding:10px 14px max(14px,env(safe-area-inset-bottom))}',
      R + 'textarea{flex:1;min-height:44px;max-height:120px;padding:11px 12px;border-radius:12px;border:1px solid #334155!important;background:#131B2E!important;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important;font:inherit;font-size:15px;resize:none}',
      R + 'textarea::placeholder{color:#64748B;-webkit-text-fill-color:#64748B}',
      R + '.send{flex:none;width:44px;height:44px;border:0!important;border-radius:12px;display:grid;place-items:center;background:rgb(194,0,47)!important;color:#FFFFFF!important}' + R + '.send[disabled]{opacity:.5}',
      // payment sheet + interested buyers (also used on its own, outside the drawer)
      '.cvdl-sheetwrap{position:absolute;inset:0;z-index:5;display:flex;align-items:flex-end;background:rgba(2,6,23,.6)!important}',
      '.cvdl-sheetwrap.solo{position:fixed;z-index:2147482600;align-items:center;justify-content:center;padding:16px;font:400 15px/1.45 var(--fx-body,Figtree,system-ui,sans-serif)}',
      R + '.cvdl-sheet,' + W + '.cvdl-sheet{width:100%;max-height:92%;overflow-y:auto;padding:16px 16px max(18px,env(safe-area-inset-bottom));border-radius:18px 18px 0 0;border:1px solid #334155;border-bottom:0;background:#0B1120!important;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important;display:flex;flex-direction:column;gap:12px;box-shadow:0 -20px 50px -20px rgba(0,0,0,.8)}',
      W + '.cvdl-sheet{max-width:440px;border-radius:18px;border-bottom:1px solid #334155}',
      R + '.sh,' + W + '.sh{display:flex;align-items:center;justify-content:space-between;gap:8px}' + R + '.sh h3,' + W + '.sh h3{margin:0;font:600 19px/1.3 var(--fx-display,Newsreader,Georgia,serif);color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important}',
      W + '.x{width:44px;height:44px;border:0!important;border-radius:50%;display:grid;place-items:center;background:transparent!important;color:#CBD5E1!important;cursor:pointer}',
      R + '.cvdl-sheet .who{display:flex;align-items:center;gap:12px;padding:12px;border-radius:12px;border:1px solid #1E293B;background:#131B2E!important}',
      R + '.av,' + W + '.av{flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:#17233D!important;font-weight:700;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important}',
      R + '.cvdl-sheet .who div{flex:1;min-width:0}' + R + '.cvdl-sheet .who b{display:block;font-size:14.5px}',
      R + '.edu{display:inline-flex;align-items:center;gap:4px;font-size:12.5px;color:#86EFAC!important;-webkit-text-fill-color:#86EFAC!important}',
      R + '.cvdl-sheet .who .amt{font-size:22px;font-weight:700;font-variant-numeric:tabular-nums;color:#FACC15!important;-webkit-text-fill-color:#FACC15!important}',
      R + '.tabs{display:flex;gap:6px;padding:4px;border-radius:12px;background:#131B2E!important;border:1px solid #1E293B}',
      R + '.tab{flex:1;min-height:40px;border:0!important;border-radius:9px;background:transparent!important;color:#CBD5E1!important;-webkit-text-fill-color:#CBD5E1!important;font-weight:600;font-size:14px}',
      R + '.tab[aria-selected=true]{background:#F8FAFC!important;color:#0B1120!important;-webkit-text-fill-color:#0B1120!important}',
      R + '.tabp{display:flex;flex-direction:column;gap:8px}',
      R + '.cp{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:12px;border:1px solid #1E293B;background:#131B2E!important}',
      R + '.cp small{display:block;font-size:12px;color:#94A3B8!important;-webkit-text-fill-color:#94A3B8!important}' + R + '.cp code{display:block;font:600 15px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;overflow-wrap:anywhere;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important}',
      R + '.qr{width:160px;height:160px;align-self:center;border-radius:10px;background:#fff;object-fit:contain}',
      R + '.how,' + R + '.muted,' + W + '.muted{margin:0;font-size:13px;color:#94A3B8!important;-webkit-text-fill-color:#94A3B8!important}',
      R + '.safe{margin:0;padding:10px 12px;border-radius:12px;border:1px solid rgba(250,204,21,.35);background:rgba(250,204,21,.06)!important;font-size:13px;color:#E2E8F0!important;-webkit-text-fill-color:#E2E8F0!important}',
      R + '.safe b{color:#FDE68A!important;-webkit-text-fill-color:#FDE68A!important}',
      W + '.ib{display:flex;flex-direction:column;gap:8px}',
      W + '.buyer{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;padding:8px 12px;border-radius:12px;border:1px solid #1E293B!important;background:#131B2E!important;text-align:left;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important;cursor:pointer;font:inherit}',
      W + '.buyer:hover{border-color:#FACC15!important}' + W + '.bt{display:flex;flex-direction:column;min-width:0}' + W + '.bt small{font-size:12.5px;color:#94A3B8!important;-webkit-text-fill-color:#94A3B8!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      W + 'button:focus-visible{outline:2px solid #FACC15!important;outline-offset:2px}',
      '.cvpay{display:flex;flex-direction:column;gap:12px;padding:16px;border-radius:14px;background:#0B1120!important;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important;border:1px solid #1E293B;font:400 14px/1.45 var(--fx-body,Figtree,system-ui,sans-serif)}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .ph{display:flex;align-items:baseline;justify-content:space-between;gap:8px}html body .cvpay.cvpay.cvpay.cvpay.cvpay h3{margin:0;font:600 17px/1.3 var(--fx-display,Newsreader,Georgia,serif);color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .amt{font-weight:700;font-size:18px;font-variant-numeric:tabular-nums;color:#FACC15!important;-webkit-text-fill-color:#FACC15!important}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .cvp-trk{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(4,1fr);gap:6px}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .cvp-trk li::before,html body .cvpay.cvpay.cvpay.cvpay.cvpay .cvp-trk li::after{content:none!important;display:none!important}html body .cvpay.cvpay.cvpay.cvpay.cvpay .cvp-trk li::marker{content:""}html body .cvpay.cvpay.cvpay.cvpay.cvpay .cvp-trk li{list-style:none!important;margin:0;padding:0;border:0!important;background:transparent!important;box-shadow:none!important;display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center;font-size:11.5px;line-height:1.25;color:#64748B!important;-webkit-text-fill-color:#64748B!important}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .cvp-trk i{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-weight:700;font-size:12px;border:1.5px solid #334155;color:#94A3B8!important;-webkit-text-fill-color:#94A3B8!important}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .cvp-trk li.done{color:#CBD5E1!important;-webkit-text-fill-color:#CBD5E1!important}html body .cvpay.cvpay.cvpay.cvpay.cvpay .cvp-trk li.done i{background:#FACC15!important;border-color:#FACC15;color:#0B1120!important;-webkit-text-fill-color:#0B1120!important}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .cvp-trk li.cur{color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important;font-weight:600}html body .cvpay.cvpay.cvpay.cvpay.cvpay .cvp-trk li.cur i{border-color:#FACC15;color:#FACC15!important;-webkit-text-fill-color:#FACC15!important}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .tabs{display:flex;gap:6px;padding:4px;border-radius:12px;background:#131B2E!important;border:1px solid #1E293B}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .tab{flex:1;min-height:40px;border:0!important;border-radius:9px;background:transparent!important;color:#CBD5E1!important;-webkit-text-fill-color:#CBD5E1!important;font:600 14px var(--fx-body,Figtree,system-ui,sans-serif);cursor:pointer;box-shadow:none!important}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .tab[aria-selected=true]{background:#F8FAFC!important;color:#0B1120!important;-webkit-text-fill-color:#0B1120!important}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .tabp,html body .cvpay.cvpay.cvpay.cvpay.cvpay .hold{display:flex;flex-direction:column;gap:8px}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .lock{display:flex;align-items:flex-start;gap:8px;padding:10px 12px;border-radius:12px;border:1px dashed #334155;font-size:13px;color:#CBD5E1!important;-webkit-text-fill-color:#CBD5E1!important}html body .cvpay.cvpay.cvpay.cvpay.cvpay .lock svg{flex:none;margin-top:2px;color:#FACC15}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .cp{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:12px;border:1px solid #1E293B;background:#131B2E!important}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .cp small{display:block;font-size:12px;color:#94A3B8!important;-webkit-text-fill-color:#94A3B8!important}html body .cvpay.cvpay.cvpay.cvpay.cvpay .cp code{display:block;font:600 15px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;overflow-wrap:anywhere;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important;background:none!important}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .qr{width:150px;height:150px;align-self:center;border-radius:10px;background:#fff;object-fit:contain}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .safe{margin:0;padding:10px 12px;border-radius:12px;border:1px solid rgba(250,204,21,.35);background:rgba(250,204,21,.06)!important;font-size:13px;color:#E2E8F0!important;-webkit-text-fill-color:#E2E8F0!important}html body .cvpay.cvpay.cvpay.cvpay.cvpay .safe b{color:#FDE68A!important;-webkit-text-fill-color:#FDE68A!important}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .muted{margin:0;font-size:13px;color:#94A3B8!important;-webkit-text-fill-color:#94A3B8!important}html body .cvpay.cvpay.cvpay.cvpay.cvpay .ok{margin:0;font-size:13.5px;color:#86EFAC!important;-webkit-text-fill-color:#86EFAC!important}html body .cvpay.cvpay.cvpay.cvpay.cvpay .err{margin:0;font-size:13px;color:#FCA5A5!important;-webkit-text-fill-color:#FCA5A5!important}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:12px;border:1px solid #334155;font-size:13.5px;color:#E2E8F0!important;-webkit-text-fill-color:#E2E8F0!important}html body .cvpay.cvpay.cvpay.cvpay.cvpay .row.go{border-color:rgba(250,204,21,.55)}html body .cvpay.cvpay.cvpay.cvpay.cvpay .bb{display:flex;flex-wrap:wrap;gap:8px}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .b{min-height:40px;padding:0 14px;border-radius:10px;border:1px solid #334155!important;background:transparent!important;color:#F8FAFC!important;-webkit-text-fill-color:#F8FAFC!important;font:600 14px var(--fx-body,Figtree,system-ui,sans-serif);cursor:pointer;box-shadow:none!important}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .b.pri{border-color:rgb(194,0,47)!important;background:rgb(194,0,47)!important;color:#FFFFFF!important;-webkit-text-fill-color:#FFFFFF!important}html body .cvpay.cvpay.cvpay.cvpay.cvpay .b.pri:hover{background:rgb(168,0,41)!important}html body .cvpay.cvpay.cvpay.cvpay.cvpay .b.wide{width:100%;min-height:46px}html body .cvpay.cvpay.cvpay.cvpay.cvpay .b[disabled]{opacity:.55;cursor:default}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay button:focus-visible{outline:2px solid #FACC15!important;outline-offset:2px}',
      'html body .cvpay.cvpay.cvpay.cvpay.cvpay .cp .b{min-height:34px;padding:0 12px;font-size:13px}'];
    document.head.appendChild(el('style', { id: 'cvdl-css', text: t.join('\n') }));
  }

  window.CaravanDeal = { open: open, close: close, interested: interested, stateOf: stateOf, parse: parse, plain: plain, chatCard: chatCard, register: register, openFromChat: openFromChat,
    methods: METHODS, label: function (s) { return STATE_LABEL[s] || s; }, isOpen: function () { return !!D; }, inlinePay: inlinePay };
})();
