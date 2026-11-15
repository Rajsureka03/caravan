/* Caravan: Connect popup + per-connection meetup preference (Nov 10, 2026).
   Every "Connect" button opens this popup before the request goes out. It holds one choice:
     "Allow future in-person meetup requests" (checkbox, OFF by default).
   The choice is saved per connection as { allowMeetups: boolean } (false unless the student turns it on) and travels
   on the window 'caravan-connected' event. caravan-meetup.js and caravan-chat.js read it: with meetups off, the
   meetup card after connecting doesn't open and meetup plans from that person aren't shown as invitations.
   Nothing about the choice is shown on the student card: it reads "Connected" either way.
   Stored on this device (localStorage 'caravan.connprefs.v1'); the other student is never told.
   API: window.CaravanConnectDialog.open(person, onConfirm(allowMeetups))  person = { id, name, school, incoming }
        window.CaravanConnectPrefs = { get(id) -> { allowMeetups }, set(id, prefs), allowMeetups(id), has(id), blocked(id) } */
(function () {
  'use strict';
  var KEY = 'caravan.connprefs.v1';
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  var PREFS = load();
  var Prefs = {
    get: function (id) { var p = PREFS[String(id)]; return { allowMeetups: !!(p && p.allowMeetups === true) }; },
    set: function (id, p) {
      PREFS[String(id)] = { allowMeetups: !!(p && p.allowMeetups === true), at: new Date().toISOString() };
      try { localStorage.setItem(KEY, JSON.stringify(PREFS)); } catch (e) {}
    },
    allowMeetups: function (id) { return Prefs.get(id).allowMeetups; },
    // true when the student made this choice in the popup (connections from before Nov 10, 2026 or the bell were never asked)
    has: function (id) { return Object.prototype.hasOwnProperty.call(PREFS, String(id)); },
    // meetups blocked: only when the student chose "off" for this connection
    blocked: function (id) { return Prefs.has(id) && !Prefs.allowMeetups(id); }
  };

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
  function first(n) { return String(n || 'this student').split(' ')[0]; }

  // Colours: light card text #1E293B on #FFF (14.6:1), muted #57534E (7.6:1); dusk #E5E7EB / #9CA3AF on #111827 (14.3:1 / 7.0:1).
  // Primary button: white on #C2410C (5.2:1); dusk: the theme's school accent, measured 7.9:1 (Georgia Tech gold).
  var CSS = '' +
    '#cvcd :is(h2,p,span,b,label,div){color:inherit!important;-webkit-text-fill-color:currentColor}' +
    '#cvcd-scrim{position:fixed;inset:0;z-index:2147481000;background:rgba(7,9,14,.5);backdrop-filter:blur(3px);animation:cvcd-fade .18s ease-out both}' +
    '#cvcd{position:fixed;z-index:2147481100;left:50%;top:50%;width:min(420px,calc(100% - 32px));box-sizing:border-box;padding:22px;border-radius:20px;transform:translate(-50%,-50%);' +
      'background:var(--fx-card,#fff);color:#1E293B!important;border:1px solid var(--n-200,#EAE6DF);box-shadow:0 30px 80px -20px rgba(0,0,0,.55);font-family:var(--fx-body,Figtree,system-ui,sans-serif);animation:cvcd-in .28s cubic-bezier(.2,1.1,.4,1) both}' +
    'html[data-tone=dusk] #cvcd{background:#111827;border-color:#374151;color:#E5E7EB!important}' +
    '@keyframes cvcd-in{from{opacity:0;transform:translate(-50%,-46%) scale(.97)}}@keyframes cvcd-fade{from{opacity:0}}' +
    '#cvcd h2{margin:0;font:600 21px/1.25 var(--fx-display,Newsreader,Georgia,serif)}html[data-tone=dusk] #cvcd h2{color:#fff!important}' +
    '#cvcd .sub{margin:6px 0 0;font-size:14px;line-height:1.5;color:#57534E!important}html[data-tone=dusk] #cvcd .sub{color:#9CA3AF!important}' +
    '#cvcd .opt+.opt{margin-top:8px}' +
    '#cvcd .opt{display:flex;gap:12px;align-items:flex-start;margin-top:16px;padding:12px 14px;border-radius:14px;border:1px solid var(--n-300,#D6CCBD);cursor:pointer}html[data-tone=dusk] #cvcd .opt{border-color:#374151}' +
    '#cvcd .opt input{flex:0 0 auto;width:20px;height:20px;margin:1px 0 0;accent-color:var(--accent,#C2410C);cursor:pointer}html[data-tone=dusk] #cvcd .opt input{accent-color:#F97316}' +
    '#cvcd .opt b{display:block;font-size:14.5px;font-weight:600}#cvcd .opt span.h{display:block;margin-top:2px;font-size:13px;line-height:1.45;color:#57534E!important}html[data-tone=dusk] #cvcd .opt span.h{color:#9CA3AF!important}' +
    '#cvcd .acts{display:flex;gap:10px;margin-top:18px}#cvcd .acts>*{flex:1;min-height:46px;border-radius:12px;font:600 15px inherit;cursor:pointer}' +
    '#cvcd .no{border:1px solid var(--n-300,#D6CCBD);background:transparent;color:inherit!important}html[data-tone=dusk] #cvcd .no{border-color:#4B5563}' +
    '#cvcd .go{border:0;background:var(--accent,#C2410C);color:#fff!important}html[data-tone=dusk] #cvcd .go{background:#F97316;color:#07090E!important}' +
    '#cvcd :focus-visible{outline:2px solid var(--accent,#C2410C);outline-offset:2px}html[data-tone=dusk] #cvcd :focus-visible{outline-color:#F97316}' +
    '@media (max-width:560px){#cvcd{top:auto;bottom:0;left:0;width:100%;transform:none;border-radius:20px 20px 0 0;padding-bottom:calc(22px + env(safe-area-inset-bottom));animation-name:cvcd-up}@keyframes cvcd-up{from{transform:translateY(100%)}}}' +
    '@media (prefers-reduced-motion:reduce){#cvcd,#cvcd-scrim{animation:none!important}}';
  function css() { if (!document.getElementById('cvcd-css')) document.head.appendChild(el('style', { id: 'cvcd-css', text: CSS })); }

  var D = null;
  function close(ok) {
    if (!D) return;
    var d = D; D = null;
    document.removeEventListener('keydown', d.key, true);
    d.scrim.remove(); d.box.remove();
    if (d.back && document.contains(d.back)) try { d.back.focus(); } catch (e) {}
    if (ok) d.done(d.cb.checked);
  }
  function open(person, done) {
    person = person || {}; if (D) close(false); css();
    var nm = first(person.name), incoming = !!person.incoming;
    var cb = el('input', { type: 'checkbox', id: 'cvcd-meet', 'aria-describedby': 'cvcd-meet-h' });
    cb.checked = false;   // off unless the student turns it on
    // second choice (Nov 10, 2026): the split-screen mascot celebration, an account-wide setting (also on My profile)
    var CS = window.CaravanSchool, anim = el('input', { type: 'checkbox', id: 'cvcd-anim', 'aria-describedby': 'cvcd-anim-h' });
    anim.checked = CS && CS.animationsOn ? CS.animationsOn() !== false : true;
    var go = el('button', { type: 'button', class: 'go', text: incoming ? 'Accept' : 'Connect', onclick: function () { close(true); } });
    var box = el('div', { id: 'cvcd', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cvcd-t', 'aria-describedby': 'cvcd-s' }, [
      el('h2', { id: 'cvcd-t', text: incoming ? 'Accept ' + nm + '’s request?' : 'Connect with ' + (person.name || 'this student') + '?' }),
      el('p', { id: 'cvcd-s', class: 'sub', text: (incoming ? 'You’ll be connected' : nm + ' will see your request') + ' and you can message each other' + (person.school ? ' at ' + person.school : '') + '.' }),
      el('label', { class: 'opt', for: 'cvcd-meet' }, [cb, el('span', null, [
        el('b', { text: 'Allow future in-person meetup requests' }),
        el('span', { class: 'h', id: 'cvcd-meet-h', text: 'Leave this off and ' + nm + ' can still message you, but meetup invitations from ' + nm + ' won’t come through. ' + nm + ' isn’t told.' })])]),
      CS && CS.setAnimations ? el('label', { class: 'opt', for: 'cvcd-anim' }, [anim, el('span', null, [
        el('b', { text: 'Show Split-Screen Mascot Animations' }),
        el('span', { class: 'h', id: 'cvcd-anim-h', text: 'A 4-second celebration with both schools’ mascots. Off: a short message instead. Applies to every connection; change it any time on My profile.' })])]) : null,
      el('div', { class: 'acts' }, [el('button', { type: 'button', class: 'no', text: 'Cancel', onclick: function () { close(false); } }), go])]);
    var scrim = el('div', { id: 'cvcd-scrim', 'aria-hidden': 'true', onclick: function () { close(false); } });
    var key = function (e) {
      if (!D) return;
      if (e.key === 'Escape') { e.preventDefault(); close(false); return; }
      if (e.key !== 'Tab') return;
      var fs = [].slice.call(box.querySelectorAll('input,button'));   // both switches, Cancel, Connect
      if (!box.contains(document.activeElement)) { e.preventDefault(); fs[0].focus(); return; }
      if (e.shiftKey && document.activeElement === fs[0]) { e.preventDefault(); fs[fs.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === fs[fs.length - 1]) { e.preventDefault(); fs[0].focus(); }
    };
    D = { box: box, scrim: scrim, cb: cb, key: key, back: document.activeElement, done: function (allow) {
      if (person.id != null) Prefs.set(person.id, { allowMeetups: allow });
      if (CS && CS.setAnimations && CS.animationsOn && anim.checked !== (CS.animationsOn() !== false)) CS.setAnimations(anim.checked);   // before the connect runs, so it applies to this one
      if (typeof done === 'function') done(allow);
    } };
    document.addEventListener('keydown', key, true);
    document.body.appendChild(scrim); document.body.appendChild(box);
    go.focus();
  }

  window.CaravanConnectPrefs = Prefs;
  window.CaravanConnectDialog = { open: open, close: function () { close(false); }, isOpen: function () { return !!D; } };
})();
