/* Caravan: Meetup Concierge (Nov 10, 2026).
   When two students connect, a one-time card (after the school celebration) nudges them to meet in person:
     1. What they bring each other: differences in major, year, school, home country, degree or student organisation
        (never ethnicity or anything sensitive), plus one icebreaker for that kind of pair.
     2. A suggested place: a campus spot (cafe, study lounge, quad, student centre) ranked by distance from the
        halfway point when both locations are known, from you when only yours is, or from the middle of campus;
        or an in-person Caravan event this week. "Change" opens every spot and event, or type your own place.
     3. A time (spots) or the event's time, then one tap: the plan goes to your chat as a card with Add to calendar.
   Location: asked only when you tap "Use my location"; rounded to about 100 m and never shown to the other person.
   Preview (claude.ai): sample students' locations are simulated near their campus, labelled as such.
   Website: works today with your location + campus spots + Caravan events, sent through the existing messages.
   supabase/meetups.sql (applied Nov 10, 2026) adds the server-side halfway point, saved proposals and the
   once-per-pair rule across devices (RPCs meetup_prompt_claim, meetup_share_location, meetup_suggest, meetup_propose).
   API: window.CaravanMeetup = { open(person, { force }), parse(body), body(plan), ics(plan) }.
   Listens for window 'caravan-connected' events { id, name, school, major, type, gradYear, degree, country, orgs, real }. */
(function () {
  'use strict';
  var WEBSITE = window.CARAVAN_WEBSITE === true;
  var RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var TAG = '[[caravan-meetup]]', SEEN_KEY = 'caravan.meetup.v1';

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k]; else if (k === 'value') e.value = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] != null && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function svg(paths, size) { var s = el('span', { class: 'ic', 'aria-hidden': 'true' }); s.innerHTML = '<svg width="' + (size || 18) + '" height="' + (size || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg>'; return s; }   // fixed markup only
  var IC = {
    cafe: '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M12 3v3"/>',
    study: '<path d="M4 5h6a3 3 0 0 1 2 1 3 3 0 0 1 2-1h6v13h-6a2 2 0 0 0-2 1 2 2 0 0 0-2-1H4z"/>',
    outdoor: '<path d="M12 3l5 7h-3l4 6H6l4-6H7zM12 16v5"/>',
    student_center: '<path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6M3 20h18"/>',
    dining: '<path d="M7 3v8a2 2 0 0 0 4 0V3M9 11v10M16 3c-1.5 1-2 3-2 6s1 3 2 3v9"/>',
    event: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
    pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    locate: '<circle cx="12" cy="12" r="3.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7.5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
    shuffle: '<path d="M4 7h3c5 0 5 10 10 10h3M4 17h3c1.6 0 2.7-1 3.6-2.4M14 8.4C14.9 7.3 15.9 7 17 7h3M18 4l3 3-3 3M18 14l3 3-3 3"/>'
  };

  // ---------- campus spots (mirror of the campus_venues seed in supabase/meetups.sql; coordinates approximate) ----------
  var CAMPUS = {
    'Georgia Institute of Technology': { short: 'Georgia Tech', lat: 33.7756, lng: -84.3963 },
    'Emory University': { short: 'Emory', lat: 33.7925, lng: -84.3240 }
  };
  var VENUES = [
    { id: 'gt-jlsc', school: 'Georgia Institute of Technology', name: 'John Lewis Student Center', kind: 'student_center', lat: 33.7739, lng: -84.3988, note: 'Lounges, food court and the Bagel Break crowd' },
    { id: 'gt-culc', school: 'Georgia Institute of Technology', name: 'Clough Commons (CULC)', kind: 'study', lat: 33.7746, lng: -84.3964, note: 'Open study tables, easy to find' },
    { id: 'gt-green', school: 'Georgia Institute of Technology', name: 'Tech Green', kind: 'outdoor', lat: 33.7748, lng: -84.3972, note: 'The big lawn in the middle of campus' },
    { id: 'gt-library', school: 'Georgia Institute of Technology', name: 'Price Gilbert Library', kind: 'study', lat: 33.7743, lng: -84.3955, note: 'Quiet floors and group rooms' },
    { id: 'gt-techsq', school: 'Georgia Institute of Technology', name: 'Tech Square cafes', kind: 'cafe', lat: 33.7768, lng: -84.3893, note: 'Coffee and food on 5th Street' },
    { id: 'gt-kendeda', school: 'Georgia Institute of Technology', name: 'Kendeda Building', kind: 'study', lat: 33.7787, lng: -84.3996, note: 'Bright atrium with seating' },
    { id: 'gt-crc', school: 'Georgia Institute of Technology', name: 'Campus Recreation Center', kind: 'outdoor', lat: 33.7756, lng: -84.4038, note: 'Grab a smoothie or shoot hoops' },
    { id: 'gt-moore', school: 'Georgia Institute of Technology', name: 'Bill Moore Student Success Center', kind: 'student_center', lat: 33.7727, lng: -84.3930, note: 'Next to Bobby Dodd Stadium' },
    { id: 'em-esc', school: 'Emory University', name: 'Emory Student Center', kind: 'student_center', lat: 33.7893, lng: -84.3238, note: 'Dining, lounges and the main hangout' },
    { id: 'em-quad', school: 'Emory University', name: 'The Quad', kind: 'outdoor', lat: 33.7908, lng: -84.3245, note: 'The green heart of campus' },
    { id: 'em-woodruff', school: 'Emory University', name: 'Woodruff Library', kind: 'study', lat: 33.7904, lng: -84.3237, note: 'Cox Hall and group study nearby' },
    { id: 'em-village', school: 'Emory University', name: 'Emory Village cafes', kind: 'cafe', lat: 33.7956, lng: -84.3243, note: 'Coffee just off campus' }
  ];
  var KIND = { cafe: 'Cafe', study: 'Study spot', outdoor: 'Outdoors', student_center: 'Student center', dining: 'Dining' };

  // ---------- geo ----------
  var R = 6371000, rad = Math.PI / 180;
  function dist(a, b) {   // haversine, metres
    var dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function midpoint(a, b) {   // geographic midpoint (average of unit vectors), correct at any distance
    var p = [a, b].map(function (q) { var la = q.lat * rad, lo = q.lng * rad; return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)]; });
    var x = (p[0][0] + p[1][0]) / 2, y = (p[0][1] + p[1][1]) / 2, z = (p[0][2] + p[1][2]) / 2;
    return { lat: Math.atan2(z, Math.sqrt(x * x + y * y)) / rad, lng: Math.atan2(y, x) / rad };
  }
  function round3(q) { return { lat: Math.round(q.lat * 1000) / 1000, lng: Math.round(q.lng * 1000) / 1000 }; }   // ~100 m
  function walk(m) { var min = Math.max(1, Math.round(m / 80)); return min > 45 ? (m / 1609).toFixed(1) + ' mi away' : '~' + min + ' min walk'; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ---------- who's who ----------
  function me() {
    var s = {}; try { s = JSON.parse(localStorage.getItem('caravan.session') || '{}') || {}; } catch (e) {}
    return { id: 'me', first: s.first || 'You', school: s.school || '', major: s.major || '', type: s.segment || '', gradYear: s.gradYear || '', degree: s.degree || '', country: s.country || '', orgs: Array.isArray(s.myOrgs) ? s.myOrgs : [] };
  }
  function first(n) { return String(n || '').split(' ')[0] || 'them'; }
  function short(school) { var c = CAMPUS[school]; if (c) return c.short; var f = window.CaravanSchool && window.CaravanSchool.find && window.CaravanSchool.find(school); return (f && f.short) || school; }
  var TYPE = { incoming: 'Incoming', current: 'Current student', prospective: 'Prospective', advisor: 'Advisor' };

  // What each brings the other, and an icebreaker that fits. Only things students chose to show on their profile.
  function same(x, y) { var n = function (v) { return String(v || '').replace(/[’‘]/g, "'").trim().toLowerCase(); }; return n(x) === n(y); }
  function bridge(a, b) {
    var chips = [], ice = [], fb = first(b.name);
    if (a.major && b.major && !same(a.major, b.major)) { chips.push(a.major + ' × ' + b.major); ice.push('Ask ' + fb + ' what pulled them into ' + b.major + ', and share the one ' + a.major + ' class you’d recommend to anyone.'); }
    if (a.type && b.type && !same(a.type, b.type)) {
      chips.push((TYPE[a.type] || a.type) + ' × ' + (TYPE[b.type] || b.type));
      if (a.type === 'incoming' && b.type === 'current') ice.push('Ask ' + fb + ': what do you wish you’d known in your first month at ' + short(b.school) + '?');
      else if (a.type === 'current' && b.type === 'incoming') ice.push('Tell ' + fb + ' the one thing you wish you’d known your first month, and ask what they’re most curious about.');
    }
    if (a.school && b.school && !same(a.school, b.school)) { chips.push(short(a.school) + ' × ' + short(b.school)); ice.push('Trade your favourite hidden spot on each campus, then pick whose you’ll visit first.'); }
    if (a.country && b.country && !same(a.country, b.country)) { chips.push(a.country + ' × ' + b.country); ice.push('Swap the snack you miss most from home, and where you’ve found the closest thing nearby.'); }
    var theirOrg = (b.orgs || []).filter(function (o) { return !(a.orgs || []).some(function (x) { return same(x, o); }); })[0];
    if (theirOrg) { chips.push(fb + ' is in ' + theirOrg); ice.push('Ask ' + fb + ' what a normal week in ' + theirOrg + ' looks like, and whether newcomers can drop in.'); }
    if (a.degree && b.degree && !same(a.degree, b.degree)) chips.push(a.degree + ' × ' + b.degree);
    if (a.gradYear && b.gradYear && a.gradYear !== b.gradYear && chips.length < 3) chips.push('Class of ' + a.gradYear + ' × ' + b.gradYear);
    if (!ice.length) ice.push('Ask ' + fb + ' about the best thing they’ve done on campus this month, then plan to do the next one together.');
    if (!chips.length) chips.push('Same path, different stories');
    return { chips: chips.slice(0, 3), ice: ice };
  }

  // ---------- events (Caravan's Events data: eventsets/<school>, split into up to 8 parts) ----------
  function slug(n) { return n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  var DB = null;
  function db() { if (DB) return DB; DB = window.claude && window.claude.use ? window.claude.use('db').catch(function () { return null; }) : Promise.resolve(null); return DB; }
  var EVCACHE = {};
  function eventsFor(school) {
    if (!school) return Promise.resolve([]);
    if (EVCACHE[school]) return EVCACHE[school];
    var ids = [slug(school)]; for (var n = 2; n <= 8; n++) ids.push(slug(school) + '--' + n);
    EVCACHE[school] = db().then(function (d) {
      if (!d) return [];
      return Promise.all(ids.map(function (id) { return d.doc('eventsets/' + id).get().then(function (s) { var x = s && s.exists ? s.data() : null; return x && Array.isArray(x.events) ? x.events : []; }, function () { return []; }); }))
        .then(function (parts) { return [].concat.apply([], parts); });
    });
    return EVCACHE[school];
  }
  var SOCIAL = /social|cultur|food|festival|arts?\b|music|sport|game|party|mixer|meet|career fair|community|wellness|club/i;
  function venueFor(e) { var v = String(e.venue || '').toLowerCase(); return VENUES.filter(function (x) { return v.indexOf(x.name.toLowerCase().replace(/ \(.*\)| cafes$/g, '')) >= 0; })[0] || null; }
  function pickEvents(list, schools) {
    var now = Date.now(), soon = now + 7 * 864e5, seen = {};
    return list.filter(function (e) {
      if (!e || !e.title || !e.start || e.online || /online|virtual|zoom/i.test(e.venue || '') || !e.venue) return false;
      var t = Date.parse(e.start); if (isNaN(t) || t < now + 45 * 6e4 || t > soon) return false;
      var k = e.title + e.start; if (seen[k]) return false; seen[k] = 1; return true;
    }).map(function (e) {
      var types = [].concat(e.event_types || [], e.tags || []).join(' '), h = new Date(e.start).getHours(), v = venueFor(e);
      var score = (e.free ? 2 : 0) + (SOCIAL.test(types + ' ' + e.title) ? 3 : 0) + (h >= 11 && h <= 20 ? 1 : 0) + (v ? 1 : 0) - (Date.parse(e.start) - now) / 864e5 * 0.3;
      return { e: e, v: v, score: score };
    }).sort(function (a, b) { return b.score - a.score; }).slice(0, 6);
  }

  // ---------- times ----------
  function slots() {
    var out = [], d = new Date(), at = function (days, h, m) { var x = new Date(); x.setDate(x.getDate() + days); x.setHours(h, m || 0, 0, 0); return x; };
    if (d.getHours() < 14) out.push({ label: 'Today, 4 PM', at: at(0, 16) });
    out.push({ label: 'Tomorrow, 12:30 PM', at: at(1, 12, 30) });
    var later = at(2, 17); out.push({ label: later.toLocaleDateString([], { weekday: 'short' }) + ', 5 PM', at: later });
    out.push({ label: 'Decide in chat', at: null });
    return out;
  }
  function whenText(iso) { if (!iso) return 'Time to decide in chat'; var d = new Date(iso); return d.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }

  // ---------- plan <-> message / calendar ----------
  function cut(v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }
  function body(plan) {
    var p = { v: 1, kind: plan.kind === 'event' ? 'event' : plan.kind === 'custom' ? 'custom' : 'spot', place: cut(plan.place, 120), area: cut(plan.area || '', 80), when: plan.when || null, end: plan.end || null,
      title: cut(plan.title || '', 160), url: /^https:\/\//i.test(plan.url || '') ? cut(plan.url, 400) : '', note: cut(plan.note || '', 200) };
    return TAG + JSON.stringify(p);
  }
  function parse(b) { if (typeof b !== 'string' || b.indexOf(TAG) !== 0) return null; try { var o = JSON.parse(b.slice(TAG.length)); return o && o.place ? o : null; } catch (e) { return null; } }
  function ics(plan, withName) {
    var s = plan.when ? new Date(plan.when) : null; if (!s) return '';
    var e = plan.end ? new Date(plan.end) : new Date(s.getTime() + 45 * 6e4);
    var f = function (d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); };
    var esc = function (t) { return String(t || '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n'); };
    var title = plan.kind === 'event' ? plan.title : 'Meet ' + (withName || 'a Caravan friend');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Caravan//Meetup//EN', 'BEGIN:VEVENT', 'UID:' + hash(title + s.toISOString()) + '@caravan', 'DTSTAMP:' + f(new Date()), 'DTSTART:' + f(s), 'DTEND:' + f(e),
      'SUMMARY:' + esc(title), 'LOCATION:' + esc(plan.place + (plan.area ? ', ' + plan.area : '')), 'DESCRIPTION:' + esc('Planned on Caravan' + (plan.url ? '. ' + plan.url : '')), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  }
  function download(plan, withName) {
    var text = ics(plan, withName); if (!text) return;
    var a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/calendar' })), download: 'caravan-meetup.ics' });
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ---------- once per pair ----------
  function seen(k, v) { var o = {}; try { o = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {}; } catch (e) {} if (v === undefined) return o[k]; o[k] = v; try { localStorage.setItem(SEEN_KEY, JSON.stringify(o)); } catch (e) {} }
  function sb() { return window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); }
  function claim(person) {   // true the first time only. Website + meetups.sql: decided by the server (any device).
    var k = 'pair:' + person.id;
    if (seen(k)) return Promise.resolve(false);
    seen(k, { at: Date.now() });
    if (!person.real || !sb()) return Promise.resolve(true);
    return sb().rpc('meetup_prompt_claim', { p_with: person.id }).then(function (r) { return r.error ? true : r.data !== false; }, function () { return true; });
  }

  // ---------- the card ----------
  var D = null;
  function open(person, opts) {
    opts = opts || {};
    if (!person || person.id == null) return;
    person = Object.assign({ name: 'your new connection', school: '', orgs: [] }, person, { id: String(person.id) });
    var go = function () { if (!D) render(person); };
    if (opts.force) return go();
    claim(person).then(function (ok) { if (ok) afterCelebration(go); });
  }
  function afterCelebration(fn) {   // let the school celebration finish first
    var t0 = Date.now();
    (function wait() { if (document.getElementById('cvs-cel') && Date.now() - t0 < 8000) return setTimeout(wait, 250); setTimeout(fn, 450); })();
  }

  function render(person) {
    css();
    var a = me(), br = bridge(a, person), iceIdx = 0;
    var S = { mode: 'suggest', loc: null, locState: 'idle', basis: 'campus', pick: null, slot: 0, sending: false, sent: null, custom: '', evs: [], err: '' };
    var schools = [a.school, person.school].filter(function (x, i, arr) { return x && arr.indexOf(x) === i; });
    var spots = VENUES.filter(function (v) { return schools.indexOf(v.school) >= 0; });
    var them = theirLocation(person);

    var back = document.activeElement;
    var scrim = el('div', { id: 'cvmt-scrim', 'data-nx-skip': '', onclick: function () { close('later'); } });
    var dlg = el('div', { id: 'cvmt', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cvmt-h', 'aria-describedby': 'cvmt-d', 'data-nx-skip': '' });
    document.body.appendChild(scrim); document.body.appendChild(dlg);
    D = { dlg: dlg, scrim: scrim, back: back };

    function center() {   // the point we rank from, and how we describe it
      var mine = S.loc, camp = CAMPUS[person.school] || CAMPUS[a.school];
      if (mine && camp && dist(mine, camp) > 15000) { S.basis = 'away'; return camp; }   // not on campus yet
      if (mine && them) { S.basis = 'mid'; return midpoint(mine, them); }
      if (mine) { S.basis = 'you'; return mine; }
      S.basis = 'campus'; return camp || (them || null);
    }
    function ranked() {
      if (S.server && !(S.loc && S.basis === 'away')) {   // website: Supabase ranked from the halfway point / you / campus
        center(); S.basis = S.server.basis === 'midpoint' ? 'mid' : S.server.basis === 'you' ? 'you' : S.basis === 'away' ? 'away' : 'campus';
        return S.server.rows.map(function (x) {
          var v = spots.filter(function (y) { return y.id === x.venue_id; })[0];
          return { v: v, d: x.metres_fair != null ? x.metres_fair : x.metres_from_you != null ? x.metres_from_you : 0, mine: x.metres_from_you, fair: x.metres_fair };
        }).filter(function (r) { return r.v; });
      }
      var c = center();
      return spots.map(function (v) {
        var dm = c ? dist(c, v) : 0, mine = S.loc && S.basis !== 'away' ? dist(S.loc, v) : null, theirs = them && S.basis === 'mid' ? dist(them, v) : null;
        return { v: v, d: dm, mine: mine, fair: mine != null && theirs != null ? Math.max(mine, theirs) : null };
      }).sort(function (x, y) { return (x.fair != null ? x.fair : x.d) - (y.fair != null ? y.fair : y.d); });
    }
    function best() {
      if (S.pick) return S.pick;
      var r = ranked()[0];
      if (r) return { kind: 'spot', v: r.v, r: r };
      if (S.evs[0]) return { kind: 'event', ev: S.evs[0] };
      return { kind: 'custom' };
    }
    function planOf(p) {
      if (p.kind === 'event') return { kind: 'event', place: p.ev.e.venue, title: p.ev.e.title, when: p.ev.e.start, end: p.ev.e.end || null, url: p.ev.e.url || '', area: short((p.ev.v && p.ev.v.school) || person.school) };
      if (p.kind === 'spot') { var sl = slots()[S.slot] || {}; return { kind: 'spot', place: p.v.name, area: short(p.v.school), when: sl.at ? sl.at.toISOString() : null }; }
      var sl2 = slots()[S.slot] || {}; return { kind: 'custom', place: S.custom.trim(), when: sl2.at ? sl2.at.toISOString() : null };
    }

    function paint() {
      var ae = document.activeElement, keep = ae && dlg.contains(ae) && ae.id ? ae.id : '';
      dlg.textContent = '';
      var fn = first(person.name);
      // header: two avatars joined by a dotted path to a pin
      var head = el('div', { class: 'hd' }, [
        el('div', { class: 'pair', 'aria-hidden': 'true' }, [el('span', { class: 'av', style: '--h:' + (hash('me') % 360), text: initials(a.first) }), el('span', { class: 'path' }), svg(IC.pin, 20), el('span', { class: 'path' }), el('span', { class: 'av', style: '--h:' + (hash(person.id) % 360), text: initials(person.name) })]),
        el('h2', { id: 'cvmt-h', text: S.sent ? 'Sent to ' + fn : 'Meet ' + fn + ' in person?' }),
        el('p', { id: 'cvmt-d', class: 'sub', text: S.sent ? 'It’s in your chat with ' + fn + '. They can say yes or suggest another time there.' : 'You just connected. A 20-minute coffee is the easiest way to turn a connection into a friend. No pressure: you can always skip.' })]);
      dlg.appendChild(head);
      if (S.sent) return paintSent();

      dlg.appendChild(el('ul', { class: 'chips', 'aria-label': 'What you bring each other' }, br.chips.map(function (c) { return el('li', { text: c }); })));
      dlg.appendChild(el('div', { class: 'ice' }, [svg(IC.spark, 16), el('span', { class: 'ice-t', 'aria-live': 'polite', text: br.ice[iceIdx % br.ice.length] }),
        br.ice.length > 1 ? el('button', { type: 'button', class: 'mini', id: 'cvmt-ice', 'aria-label': 'Another icebreaker', title: 'Another icebreaker', onclick: function () { iceIdx++; paint(); } }, [svg(IC.shuffle, 15)]) : null]));

      if (S.mode === 'change') return paintPicker();

      var p = best(), card;
      if (p.kind === 'spot') {
        var r = p.r || ranked().filter(function (x) { return x.v.id === p.v.id; })[0] || { d: 0 };
        var why = S.basis === 'mid' ? 'Halfway between you · ' + walk(r.fair || r.d) + ' each' : S.basis === 'you' ? walk(r.mine != null ? r.mine : r.d) + ' from you' : S.basis === 'away' ? 'For when you’re both on campus' : 'Central on campus';
        card = el('div', { class: 'pick' }, [el('span', { class: 'kind' }, [svg(IC[p.v.kind] || IC.pin, 20)]),
          el('span', { class: 'pk' }, [el('b', { text: p.v.name }), el('span', { class: 'meta', text: (KIND[p.v.kind] || 'Spot') + ' · ' + short(p.v.school) }), el('span', { class: 'why', text: why }), p.v.note ? el('span', { class: 'note', text: p.v.note }) : null])]);
      } else if (p.kind === 'event') {
        card = el('div', { class: 'pick' }, [el('span', { class: 'kind ev' }, [svg(IC.event, 20)]),
          el('span', { class: 'pk' }, [el('span', { class: 'tagline', text: 'Happening soon · go together' }), el('b', { text: p.ev.e.title }), el('span', { class: 'meta', text: whenText(p.ev.e.start) + ' · ' + p.ev.e.venue }), p.ev.e.free ? el('span', { class: 'why', text: 'Free' }) : null])]);
      } else {
        card = el('label', { class: 'pick custom' }, [el('span', { class: 'kind' }, [svg(IC.pin, 20)]), el('span', { class: 'pk' }, [el('b', { text: 'Somewhere you have in mind' }),
          el('input', { id: 'cvmt-custom', type: 'text', maxlength: '120', placeholder: 'e.g. the cafe by the library', value: S.custom, 'aria-label': 'Where to meet', oninput: function (e) { S.custom = e.target.value; var b = dlg.querySelector('#cvmt-go'); if (b) b.disabled = !S.custom.trim(); } })])]);
      }
      dlg.appendChild(el('div', { class: 'sec' }, [el('div', { class: 'lab' }, [el('span', { text: p.kind === 'event' ? 'Suggested event' : 'Suggested spot' }),
        el('button', { type: 'button', class: 'link', id: 'cvmt-change', text: 'Change', onclick: function () { S.mode = 'change'; paint(); focus('#cvmt-search'); } })]), card]));

      // location
      var locLine = S.locState === 'asking' ? 'Finding your location…' : S.locState === 'denied' ? 'Location is off, so we’re using the middle of campus. You can still pick any spot.'
        : S.basis === 'mid' ? (person.real ? 'Halfway point from your location and ' + fn + '’s approximate area.' : 'Halfway point from your location and ' + fn + '’s simulated location (sample student).')
        : S.basis === 'you' ? 'Ranked by distance from you. ' + fn + ' hasn’t shared a location.' : S.basis === 'away' ? 'Looks like you’re not on campus yet, so these are for when you arrive.' : '';
      dlg.appendChild(el('div', { class: 'loc' }, [
        !S.loc && S.locState !== 'denied' ? el('button', { type: 'button', class: 'ghost', id: 'cvmt-loc', disabled: S.locState === 'asking' ? true : null, onclick: locate }, [svg(IC.locate, 16), S.locState === 'asking' ? 'Locating…' : 'Use my location for a closer spot']) : null,
        locLine ? el('span', { class: 'locnote', role: 'status', text: locLine }) : null,
        el('span', { class: 'privacy', text: fn + ' never sees your exact location.' })]));

      // time
      if (p.kind !== 'event') {
        dlg.appendChild(el('div', { class: 'sec' }, [el('div', { class: 'lab' }, [el('span', { text: 'When' })]),
          el('div', { class: 'slots', role: 'radiogroup', 'aria-label': 'When' }, slots().map(function (s, i) {
            return el('button', { type: 'button', role: 'radio', 'aria-checked': String(S.slot === i), id: 'cvmt-slot-' + i, class: 'slot', text: s.label, onclick: function () { S.slot = i; paint(); },
              onkeydown: function (e) { var n = slots().length; if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); S.slot = (i + 1) % n; paint(); focus('#cvmt-slot-' + S.slot); } if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); S.slot = (i + n - 1) % n; paint(); focus('#cvmt-slot-' + S.slot); } } });
          }))]));
      }
      if (S.err) dlg.appendChild(el('p', { class: 'err', role: 'alert', text: S.err }));
      dlg.appendChild(el('div', { class: 'acts' }, [
        el('button', { type: 'button', class: 'ghost', id: 'cvmt-later', text: 'Not now', onclick: function () { close('later'); } }),
        el('button', { type: 'button', class: 'go', id: 'cvmt-go', disabled: S.sending || (p.kind === 'custom' && !S.custom.trim()) ? true : null, onclick: function () { propose(planOf(best())); } }, [S.sending ? 'Sending…' : 'Propose meetup'])]));
      if (keep) focus('#' + keep);
    }

    function paintPicker() {
      var q = (S.q || '').toLowerCase();
      var box = el('div', { class: 'picker' });
      box.appendChild(el('label', { class: 'search' }, [svg(IC.pin, 16), el('input', { id: 'cvmt-search', type: 'search', value: S.q || '', placeholder: 'Search spots and events, or type your own place', 'aria-label': 'Search spots and events',
        oninput: function (e) { S.q = e.target.value; paint(); } })]));
      var list = el('div', { class: 'opts', role: 'listbox', 'aria-label': 'Places and events' });
      var choose = function (p) { S.pick = p; S.mode = 'suggest'; paint(); focus('#cvmt-go'); };
      var rs = ranked().filter(function (r) { return !q || (r.v.name + ' ' + r.v.kind + ' ' + r.v.school).toLowerCase().indexOf(q) >= 0; });
      if (rs.length) list.appendChild(el('div', { class: 'grp', text: 'Campus spots' }));
      rs.forEach(function (r) {
        list.appendChild(el('button', { type: 'button', role: 'option', class: 'opt', 'aria-selected': String(!!(S.pick && S.pick.v && S.pick.v.id === r.v.id)), onclick: function () { choose({ kind: 'spot', v: r.v, r: r }); } },
          [svg(IC[r.v.kind] || IC.pin, 18), el('span', {}, [el('b', { text: r.v.name }), el('small', { text: (KIND[r.v.kind] || '') + ' · ' + short(r.v.school) + (S.loc && S.basis !== 'away' ? ' · ' + walk(r.mine != null ? r.mine : r.d) : '') })])]));
      });
      var es = S.evs.filter(function (x) { return !q || (x.e.title + ' ' + x.e.venue).toLowerCase().indexOf(q) >= 0; });
      if (es.length) list.appendChild(el('div', { class: 'grp', text: 'Events this week' }));
      es.forEach(function (x) {
        list.appendChild(el('button', { type: 'button', role: 'option', class: 'opt', onclick: function () { choose({ kind: 'event', ev: x }); } },
          [svg(IC.event, 18), el('span', {}, [el('b', { text: x.e.title }), el('small', { text: whenText(x.e.start) + ' · ' + x.e.venue })])]));
      });
      if (!rs.length && !es.length && !q) list.appendChild(el('p', { class: 'none', text: 'Caravan doesn’t have spots for ' + short(person.school || a.school || 'this campus') + ' yet. Type a place above.' }));
      list.appendChild(el('button', { type: 'button', role: 'option', class: 'opt own', onclick: function () { S.custom = S.q || ''; choose({ kind: 'custom' }); focus('#cvmt-custom'); } },
        [svg(IC.pin, 18), el('span', {}, [el('b', { text: q ? 'Meet at “' + S.q + '”' : 'Somewhere else…' }), el('small', { text: 'Type any place you both know' })])]));
      box.appendChild(list);
      box.appendChild(el('button', { type: 'button', class: 'link back', text: '← Back to the suggestion', onclick: function () { S.mode = 'suggest'; paint(); focus('#cvmt-change'); } }));
      dlg.appendChild(box);
      var ae = document.activeElement; if (!ae || !dlg.contains(ae)) focus('#cvmt-search');
    }

    function paintSent() {
      var plan = S.sent;
      dlg.appendChild(el('div', { class: 'done' }, [el('span', { class: 'ok', 'aria-hidden': 'true' }, [svg(IC.check, 26)]),
        el('div', { class: 'sum' }, [el('b', { text: plan.kind === 'event' ? plan.title : plan.place }), el('span', { text: (plan.kind === 'event' ? plan.place + ' · ' : '') + whenText(plan.when) })])]));
      dlg.appendChild(el('div', { class: 'acts' }, [
        plan.when ? el('button', { type: 'button', class: 'ghost', id: 'cvmt-cal', onclick: function () { download(plan, person.name); } }, [svg(IC.event, 16), 'Add to calendar']) : null,
        el('button', { type: 'button', class: 'go', id: 'cvmt-chat', text: 'Open chat', onclick: function () { close('sent'); openChat(person); } })]));
      focus('#cvmt-chat');
    }

    function locate() {
      if (!navigator.geolocation) { S.locState = 'denied'; paint(); return; }
      S.locState = 'asking'; paint();
      navigator.geolocation.getCurrentPosition(function (pos) {
        S.loc = round3({ lat: pos.coords.latitude, lng: pos.coords.longitude }); S.locState = 'ok'; S.pick = S.pick && S.pick.kind !== 'spot' ? S.pick : null;
        if (person.real && sb()) sb().rpc('meetup_share_location', { p_lat: S.loc.lat, p_lng: S.loc.lng }).then(function () { return S.fetchServer && S.fetchServer(); }, function () {});   // meetups.sql: stored rounded for 2 hours; then re-rank (halfway if your friend shared too)
        paint(); focus('#cvmt-go');
      }, function () { S.locState = 'denied'; paint(); focus('#cvmt-go'); }, { enableHighAccuracy: false, timeout: 9000, maximumAge: 600000 });
    }

    function propose(plan) {
      if (S.sending) return;
      if (plan.kind === 'custom' && !plan.place) { S.err = 'Type where you’d like to meet.'; paint(); return; }
      S.sending = true; S.err = ''; paint();
      var msg = body(plan);
      var done = function () { S.sending = false; S.sent = plan; seen('pair:' + person.id, { at: Date.now(), status: 'proposed' }); paint(); announce('Meetup sent to ' + first(person.name)); };
      if (!person.real) { if (window.CaravanDM && window.CaravanDM.post) window.CaravanDM.post({ id: person.id, name: person.name, school: person.school }, msg, { quiet: true }); done(); return; }
      var M = window.CaravanMessages;
      if (!M || !M.sendTo) { S.sending = false; S.err = 'Messages aren’t available right now. Try again in a moment.'; paint(); return; }
      M.sendTo({ id: person.id, name: person.name, school: person.school }, msg).then(function () {
        if (sb()) sb().rpc('meetup_propose', { p_with: person.id, p_plan: JSON.parse(msg.slice(TAG.length)) }).then(function () {}, function () {});   // saved when meetups.sql is applied
        done();
      }, function (e) { S.sending = false; S.err = (e && e.message) || 'That didn’t send. Try again.'; paint(); });
    }

    function fetchServer() {   // meetups.sql: ranking + friend's shareable profile fields (quietly skipped if unavailable)
      var c = person.real && sb(); if (!c) return Promise.resolve();
      return c.rpc('meetup_suggest', { p_with: person.id, p_limit: 12 }).then(function (r) {
        if (r.error || !r.data || !r.data.length) return;
        r.data.forEach(function (x) { if (!spots.some(function (y) { return y.id === x.venue_id; })) spots.push({ id: x.venue_id, school: x.school, name: x.name, kind: x.kind, lat: x.lat, lng: x.lng, note: x.note || '' }); });
        S.server = { basis: r.data[0].basis, rows: r.data };
        if (D && D.dlg === dlg) paint();
      }, function () {});
    }
    S.fetchServer = fetchServer;
    if (person.real && sb()) {
      sb().rpc('meetup_bridge', { p_with: person.id }).then(function (r) {
        var x = r && !r.error && r.data && r.data[0]; if (!x) return;
        person = Object.assign({}, person, { major: x.major || person.major, type: x.segment || person.type, degree: x.degree || person.degree, gradYear: x.grad_year || person.gradYear,
          country: x.country || person.country, school: x.school || person.school, orgs: x.orgs || person.orgs || [] });
        br = bridge(a, person); if (D && D.dlg === dlg) paint();
      }, function () {});
      fetchServer();
    }
    // events load in the background; the card updates when they arrive
    Promise.all(schools.map(eventsFor)).then(function (lists) {
      S.evs = pickEvents([].concat.apply([], lists), schools);
      if (!spots.length && !S.pick && S.evs[0]) S.pick = { kind: 'event', ev: S.evs[0] };
      if (D && D.dlg === dlg) paint();
    });
    D.paint = paint;
    paint();
    focus('#cvmt-go');
  }
  function theirLocation(person) {   // preview: a sample student's simulated spot near their campus; website: the server does this
    if (person.real) return null;
    var c = CAMPUS[person.school]; if (!c) return null;
    var h = hash(person.id), ang = (h % 360) * rad, r = 120 + (h >> 9) % 380;
    return { lat: c.lat + (r * Math.cos(ang)) / 111320, lng: c.lng + (r * Math.sin(ang)) / (111320 * Math.cos(c.lat * rad)) };
  }
  function initials(n) { return String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join('') || '?'; }
  function focus(sel) { setTimeout(function () { var n = D && D.dlg.querySelector(sel); if (n) n.focus(); }, 30); }
  var live = null;
  function announce(t) { if (!live) { live = el('div', { 'aria-live': 'polite', style: 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)' }); document.body.appendChild(live); } live.textContent = ''; setTimeout(function () { live.textContent = t; }, 30); }
  function openChat(person) { if (person.real) { if (window.CaravanMessages) window.CaravanMessages.open({ id: person.id, name: person.name, school: person.school }); } else if (window.CaravanDM) window.CaravanDM.open({ id: person.id, name: person.name, school: person.school }); }
  function close(why) {
    if (!D) return; var d = D; D = null;
    var done = function () { d.dlg.remove(); d.scrim.remove(); };
    if (RM.matches) done(); else { d.dlg.classList.add('out'); d.scrim.classList.add('out'); setTimeout(done, 180); }
    if (d.back && document.contains(d.back) && d.back.focus) { try { d.back.focus({ preventScroll: true }); } catch (e) {} }
  }
  document.addEventListener('keydown', function (e) {
    if (!D) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close('later'); return; }
    if (e.key !== 'Tab') return;
    var fs = [].slice.call(D.dlg.querySelectorAll('button:not([disabled]),input,a[href]')).filter(function (n) { return n.offsetParent !== null; });
    if (!fs.length) return;
    if (!D.dlg.contains(document.activeElement)) { e.preventDefault(); fs[0].focus(); return; }
    if (e.shiftKey && document.activeElement === fs[0]) { e.preventDefault(); fs[fs.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === fs[fs.length - 1]) { e.preventDefault(); fs[0].focus(); }
  }, true);

  var CSS = '' +
    '#cvmt :is(h2,p,span,b,small,label,li,div,em){color:inherit!important;-webkit-text-fill-color:currentColor}' +
    '#cvmt-scrim{position:fixed;inset:0;z-index:2147481000;background:rgba(7,9,14,.5);backdrop-filter:blur(3px);animation:cvmt-fade .2s ease-out both}' +
    '#cvmt{position:fixed;z-index:2147481100;left:50%;top:50%;width:min(480px,calc(100% - 32px));max-height:calc(100vh - 48px);overflow-y:auto;box-sizing:border-box;padding:22px 22px 18px;border-radius:22px;transform:translate(-50%,-50%);' +
      'background:var(--fx-card,#fff);color:var(--n-800,#1E293B)!important;border:1px solid var(--n-200,#EAE6DF);box-shadow:0 30px 80px -20px rgba(0,0,0,.55);font-family:var(--fx-body,Figtree,system-ui,sans-serif);animation:cvmt-in .32s cubic-bezier(.2,1.1,.4,1) both}' +
    'html[data-tone=dusk] #cvmt{background:#111827;border-color:#374151;color:#E5E7EB!important}' +
    '#cvmt.out{animation:cvmt-out .18s ease-in both}#cvmt-scrim.out{animation:cvmt-fade .18s ease-in reverse both}' +
    '@keyframes cvmt-in{from{opacity:0;transform:translate(-50%,-46%) scale(.97)}}@keyframes cvmt-out{to{opacity:0;transform:translate(-50%,-48%) scale(.98)}}@keyframes cvmt-fade{from{opacity:0}}' +
    '#cvmt .hd{text-align:center}#cvmt .pair{display:flex;align-items:center;justify-content:center;gap:6px;margin-bottom:12px;color:var(--accent,#C2410C)!important}' +
    '#cvmt .av{display:grid;place-items:center;width:46px;height:46px;border-radius:50%;background:hsl(var(--h) 45% 32%);color:#fff!important;font:700 15px inherit;box-shadow:0 0 0 3px var(--fx-card,#fff)}html[data-tone=dusk] #cvmt .av{box-shadow:0 0 0 3px #111827}' +
    '#cvmt .path{width:26px;height:0;border-top:2px dotted currentColor;opacity:.7}' +
    '#cvmt h2{margin:0;font:600 22px/1.2 var(--fx-display,"Bricolage Grotesque",Georgia,serif);color:inherit!important}html[data-tone=dusk] #cvmt h2{color:#fff!important}' +
    '#cvmt .sub{margin:6px auto 0;max-width:38ch;font-size:14px;line-height:1.5;color:var(--n-600,#57534E)!important}html[data-tone=dusk] #cvmt .sub{color:#9CA3AF!important}' +
    '#cvmt .chips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:14px 0 0;padding:0;list-style:none}#cvmt .chips li{padding:4px 10px;border-radius:999px;font-size:12.5px;font-weight:600;background:rgba(99,102,241,.12);color:#4338CA!important;border:1px solid rgba(99,102,241,.3)}html[data-tone=dusk] #cvmt .chips li{color:#C7D2FE!important;background:rgba(99,102,241,.16);border-color:rgba(129,140,248,.35)}' +
    '#cvmt .ice{display:flex;align-items:flex-start;gap:8px;margin-top:12px;padding:10px 12px;border-radius:12px;background:rgba(251,191,36,.1);border:1px solid rgba(251,191,36,.3);font-size:13.5px;line-height:1.45}#cvmt .ice .ic{color:#D97706!important;margin-top:1px}#cvmt .ice-t{flex:1}' +
    '#cvmt .mini{flex:0 0 auto;display:grid;place-items:center;width:30px;height:30px;margin:-4px -4px -4px 0;border:0;border-radius:8px;background:transparent;color:inherit!important;cursor:pointer}#cvmt .mini:hover{background:rgba(251,191,36,.18)}' +
    '#cvmt .sec{margin-top:16px}#cvmt .lab{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;font-size:12px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--n-500,#78716C)!important}' +
    '#cvmt .link{border:0;background:none;padding:4px 2px;color:var(--accent,#C2410C)!important;font:600 13.5px inherit;text-transform:none;letter-spacing:0;cursor:pointer;text-decoration:underline;text-underline-offset:3px}html[data-tone=dusk] #cvmt .link{color:var(--hc-coral,#F97316)!important}' +
    '#cvmt .pick{display:flex;gap:12px;align-items:flex-start;padding:12px;border-radius:14px;border:1.5px solid var(--accent,#C2410C);background:rgba(194,65,12,.05);animation:cvmt-pop .35s cubic-bezier(.2,1.2,.4,1) both}html[data-tone=dusk] #cvmt .pick{background:rgba(249,115,22,.08);border-color:rgba(249,115,22,.6)}' +
    '@keyframes cvmt-pop{from{opacity:0;transform:translateY(6px)}}' +
    '#cvmt .kind{flex:0 0 40px;height:40px;display:grid;place-items:center;border-radius:12px;background:var(--accent,#C2410C);color:#fff!important}#cvmt .kind.ev{background:#4F46E5}' +
    '#cvmt .pk{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}#cvmt .pk b{font-size:15.5px}#cvmt .meta{font-size:13px;color:var(--n-600,#57534E)!important}html[data-tone=dusk] #cvmt .meta{color:#9CA3AF!important}' +
    '#cvmt .why{align-self:flex-start;margin-top:4px;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:700;background:rgba(5,150,105,.12);color:#047857!important}html[data-tone=dusk] #cvmt .why{background:rgba(52,211,153,.14);color:#6EE7B7!important}' +
    '#cvmt .note{font-size:12.5px;color:var(--n-500,#78716C)!important}#cvmt .tagline{font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#4F46E5!important}html[data-tone=dusk] #cvmt .tagline{color:#A5B4FC!important}' +
    '#cvmt .pick.custom input,#cvmt .search input{width:100%;box-sizing:border-box;margin-top:6px;min-height:40px;padding:0 12px;border-radius:10px;border:1px solid var(--n-300,#D6CCBD);background:var(--fx-canvas,#FAF8F5);color:inherit!important;font:400 14.5px inherit}' +
    'html[data-tone=dusk] #cvmt .pick.custom input,html[data-tone=dusk] #cvmt .search input{background:#07090E;border-color:#374151;-webkit-text-fill-color:currentColor}' +
    '#cvmt .loc{display:flex;flex-direction:column;gap:6px;margin-top:12px}#cvmt .locnote{font-size:12.5px;color:var(--n-600,#57534E)!important}html[data-tone=dusk] #cvmt .locnote{color:#9CA3AF!important}#cvmt .privacy{font-size:12px;color:var(--n-500,#78716C)!important}#cvmt .privacy::before{content:"🔒 "}' +
    '#cvmt .ghost{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:40px;padding:0 14px;border-radius:12px;border:1px solid var(--n-300,#D6CCBD);background:transparent;color:inherit!important;font:600 14px inherit;cursor:pointer;transition:background-color .15s,transform .15s}#cvmt .ghost:hover{background:var(--n-100,#F4EFE6)}html[data-tone=dusk] #cvmt .ghost{border-color:#374151}html[data-tone=dusk] #cvmt .ghost:hover{background:#1F2937}' +
    '#cvmt .loc .ghost{align-self:flex-start}' +
    '#cvmt .slots{display:flex;flex-wrap:wrap;gap:6px}#cvmt .slot{min-height:36px;padding:0 12px;border-radius:999px;border:1px solid var(--n-300,#D6CCBD);background:transparent;color:inherit!important;font:600 13px inherit;cursor:pointer;transition:background-color .15s,border-color .15s}' +
    '#cvmt .slot[aria-checked=true]{background:var(--accent,#C2410C);border-color:var(--accent,#C2410C);color:#fff!important}html[data-tone=dusk] #cvmt .slot{border-color:#374151}html[data-tone=dusk] #cvmt .slot[aria-checked=true]{background:var(--hc-coral,#F97316);border-color:var(--hc-coral,#F97316);color:var(--hc-on-coral,#07090E)!important}' +
    '#cvmt .acts{display:flex;gap:10px;margin-top:18px}#cvmt .acts>*{flex:1}' +
    '#cvmt .go{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;border:0;border-radius:12px;background:var(--accent,#C2410C);color:#fff!important;font:700 15px inherit;cursor:pointer;transition:transform .15s,box-shadow .2s}#cvmt .go:hover{box-shadow:0 10px 24px -12px rgba(194,65,12,.8)}#cvmt .go:active{transform:scale(.97)}#cvmt .go:disabled{opacity:.5;cursor:not-allowed}' +
    'html[data-tone=dusk] #cvmt .go{background:var(--hc-coral,#F97316);color:var(--hc-on-coral,#07090E)!important}' +
    '#cvmt .err{margin:12px 0 0;padding:8px 12px;border-radius:10px;background:rgba(248,113,113,.14);font-size:13px}' +
    '#cvmt .picker{margin-top:14px}#cvmt .search{display:block}#cvmt .search .ic{display:none}#cvmt .opts{display:flex;flex-direction:column;gap:2px;margin-top:8px;max-height:300px;overflow-y:auto}' +
    '#cvmt .grp{margin:8px 4px 2px;font-size:11.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--n-500,#78716C)!important}' +
    '#cvmt .opt{display:flex;align-items:flex-start;gap:10px;width:100%;padding:9px 8px;border:0;border-radius:10px;background:transparent;color:inherit!important;text-align:left;font:inherit;cursor:pointer}#cvmt .opt:hover,#cvmt .opt[aria-selected=true]{background:var(--n-100,#F4EFE6)}html[data-tone=dusk] #cvmt .opt:hover,html[data-tone=dusk] #cvmt .opt[aria-selected=true]{background:#1F2937}' +
    '#cvmt .opt span{display:flex;flex-direction:column;gap:1px;min-width:0}#cvmt .opt b{font-size:14px}#cvmt .opt small{font-size:12.5px;color:var(--n-600,#57534E)!important}html[data-tone=dusk] #cvmt .opt small{color:#9CA3AF!important}#cvmt .opt .ic{margin-top:2px;color:var(--accent,#C2410C)!important}' +
    '#cvmt .none{margin:8px 4px;font-size:13px}#cvmt .back{margin-top:10px}' +
    '#cvmt .done{display:flex;gap:12px;align-items:center;margin-top:16px;padding:14px;border-radius:14px;background:rgba(5,150,105,.08);border:1px solid rgba(5,150,105,.3)}#cvmt .ok{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:#059669;color:#fff!important;animation:cvmt-pop .4s cubic-bezier(.2,1.4,.4,1) both}' +
    '#cvmt .sum{display:flex;flex-direction:column;gap:2px}#cvmt .sum span{font-size:13px;color:var(--n-600,#57534E)!important}html[data-tone=dusk] #cvmt .sum span{color:#9CA3AF!important}' +
    '#cvmt :focus-visible{outline:2px solid var(--accent,#C2410C);outline-offset:2px}' +
    '@media (max-width:560px){#cvmt{top:auto;bottom:0;left:0;width:100%;max-height:92vh;transform:none;border-radius:22px 22px 0 0;padding-bottom:calc(18px + env(safe-area-inset-bottom));animation-name:cvmt-up}@keyframes cvmt-up{from{transform:translateY(100%)}}#cvmt.out{animation:cvmt-down .2s ease-in both}@keyframes cvmt-down{to{transform:translateY(100%)}}}' +
    '@media (prefers-reduced-motion:reduce){#cvmt,#cvmt-scrim,#cvmt .pick,#cvmt .ok{animation:none!important}}';
  function css() { if (!document.getElementById('cvmt-css')) document.head.appendChild(el('style', { id: 'cvmt-css', text: CSS })); }

  // Connect popup (caravan-connect-dialog.js): with "Allow future in-person meetup requests" off, no meetup card for this pair.
  window.addEventListener('caravan-connected', function (e) {
    var d = e.detail || {}, P = window.CaravanConnectPrefs; if (d.id == null) return;
    if (d.allowMeetups === false || (d.allowMeetups == null && P && P.blocked(d.id))) return;
    open(d);
  });
  window.CaravanMeetup = { open: open, parse: parse, body: body, ics: ics, download: download, midpoint: midpoint, distance: dist, bridge: bridge, close: function () { close('api'); },
    venues: VENUES };   // venues: the campus meeting spots, also shown on the Map page (caravan-map.js)
})();
