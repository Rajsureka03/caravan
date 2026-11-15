/* Caravan: invite friends from the Community page.
   Mounts into #caravan-invite-root (data-name, data-fullname, data-school, data-major, data-country, data-segment).
   How it works (Raj, 2026-10-26): Caravan writes a detailed, personalised invite email, but the student sends it
   from their OWN email account (their email app, Gmail or Outlook), so it comes from someone the friend knows.
   - University email addresses only (.edu or a school's official domain in Caravan's directory).
   - Caravan creates an invite code (Supabase: create_invite) and keeps only a masked copy of the address.
   - A friend who signs up through the link becomes the student's friend (accept_invite).
   - "Your friends" (my_friends) and "Invites you sent" show the results.
   Without Supabase (the claude.ai preview) the invite is still written and opened in the email app, the list is
   kept on this device, and friends can't be linked. All text is set with textContent. */
(function () {
  'use strict';
  var S = { root: null, host: null, open: false, contact: '', note: '', busy: false, err: '', msg: '', draft: null,
    invites: [], friends: [], loaded: false, sbIn: false, copied: false };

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
  function store(v) { try { if (v === undefined) return JSON.parse(localStorage.getItem('caravan.invites') || '[]'); localStorage.setItem('caravan.invites', JSON.stringify(v)); } catch (e) { return []; } }

  var CSS = '' +
    '.cvi{background:#fff;border:1px solid #DCE4DF;border-radius:14px;padding:20px;display:flex;flex-direction:column;gap:14px;font-family:Figtree,system-ui,sans-serif;color:#13261F}' +
    '.cvi h2{margin:0;font-family:"Bricolage Grotesque",sans-serif;font-size:20px;font-weight:700}' +
    '.cvi p{margin:0;font-size:15px;line-height:1.5;color:#4A5F57}' +
    '.cvi .top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}' +
    '.cvi .field{display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:600}' +
    '.cvi input,.cvi textarea{padding:12px 14px;border:1px solid #B9C7C0;border-radius:10px;font:inherit;font-size:15px;font-weight:400;color:#13261F;width:100%;box-sizing:border-box;background:#fff}' +
    '.cvi input{height:48px;padding:0 14px}' +
    '.cvi textarea{min-height:84px;resize:vertical;line-height:1.5}' +
    '.cvi textarea.body{min-height:300px}' +
    '.cvi .row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}' +
    '.cvi .btn{min-height:48px;padding:0 18px;border:0;border-radius:12px;background:#0E5A4A;color:#fff;font:inherit;font-size:15px;font-weight:600;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}' +
    '.cvi .ghost{min-height:44px;padding:0 14px;border:1px solid #B9C7C0;border-radius:10px;background:#fff;color:#13261F;font:inherit;font-size:14px;font-weight:600;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}' +
    '.cvi .ok{padding:10px 12px;border-radius:10px;background:#E4F0EA;color:#0E4A3D;font-size:14px;line-height:1.45}' +
    '.cvi .bad{padding:10px 12px;border-radius:10px;background:#FBE9E3;color:#7A2A12;font-size:14px;line-height:1.45}' +
    '.cvi .note{font-size:13px;color:#4A5F57;line-height:1.45}' +
    '.cvi .draft{border:1px solid #DCE4DF;border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:12px;background:#F7F9F7}' +
    '.cvi .draft>button.ghost{align-self:flex-start}' +
    '.cvi h3{margin:6px 0 0;font-size:15px;font-weight:700}' +
    '.cvi ul{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:8px}' +
    '.cvi li{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border:1px solid #DCE4DF;border-radius:10px;font-size:14px}' +
    '.cvi .pill{padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:#ECEFED;color:#3E4F48}' +
    '.cvi .pill.on{background:#E4F0EA;color:#0E4A3D;border:1px solid #0E5A4A}' +
    '.cvi .sub{color:#4A5F57;font-size:13px}';

  // ---------- helpers ----------
  function auth() { return window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); }
  function attr(k) { return S.root ? (S.root.getAttribute('data-' + k) || '').trim() : ''; }
  function siteUrl() {
    if (window.CARAVAN_SITE_URL) return String(window.CARAVAN_SITE_URL).replace(/\/$/, '') + '/';
    if (/claudeusercontent\.com$|claude\.ai$/.test(location.hostname)) return '';
    return location.origin + location.pathname;
  }
  function inviteLink(code) { var u = siteUrl(); return u ? u + '?invite=' + encodeURIComponent(code) : ''; }
  function signedIn() {
    var sb = auth(); if (!sb) return Promise.resolve(false);
    return sb.auth.getSession().then(function (r) { return !!(r && r.data && r.data.session); }).catch(function () { return false; });
  }
  function mask(raw) { var v = raw.trim().toLowerCase(); return v.slice(0, 1) + '•••@' + (v.split('@')[1] || ''); }

  // University addresses only: .edu, or a school's official domain (or a subdomain of it) from Caravan's directory.
  var byDomain = null;
  function domains() {
    if (!byDomain) {
      byDomain = {};
      ((window.CARAVAN_DIR && window.CARAVAN_DIR.schools) || []).forEach(function (r) {
        var d = String(r[4] || '').toLowerCase();
        if (d && !byDomain[d]) byDomain[d] = String(r[0]).replace(/ \([^)]*\)$/, '');
      });
    }
    return byDomain;
  }
  function schoolForEmail(raw) {
    var dom = (String(raw || '').trim().toLowerCase().split('@')[1] || ''), map = domains();
    for (var d = dom; d && d.indexOf('.') > 0; d = d.slice(d.indexOf('.') + 1)) if (map[d]) return map[d];
    return '';
  }
  function isEmail(raw) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(raw || '').trim()); }
  function isUniversityEmail(raw) {
    if (!isEmail(raw)) return false;
    var dom = raw.trim().toLowerCase().split('@')[1];
    return /\.edu$/.test(dom) || !!schoolForEmail(raw);
  }

  // ---------- the invite email Caravan writes ----------
  function compose(friendEmail, link) {
    var first = attr('name') || 'A friend';
    var full = attr('fullname'); if (!full || full === 'Your name') full = first;
    var school = attr('school'), major = attr('major'), country = attr('country'), seg = attr('segment').toLowerCase();
    var friendSchool = schoolForEmail(friendEmail);
    var same = !!(school && friendSchool && school.toLowerCase() === friendSchool.toLowerCase());
    var note = S.note.trim();

    var about = 'I’ve been using Caravan, a community built for international students';
    var who = [];
    if (seg && school) who.push('I’m ' + (/^[aeiou]/.test(seg) ? 'an ' : 'a ') + seg + ' at ' + school + (major ? ', studying ' + major : ''));
    else if (school) who.push('I’m at ' + school + (major ? ', studying ' + major : ''));
    if (country) who.push('originally from ' + country);
    var whyYou = same ? 'Since you’re at ' + friendSchool + ' too, I thought it would be great to have you on there.'
      : friendSchool ? 'I thought you’d find it useful at ' + friendSchool + '.'
      : 'I thought you’d find it useful.';

    var lines = note ? [note, ''] : ['Hi,', ''];
    lines.push(
      about + '. ' + (who.length ? who.join(', ') + '. ' : '') + whyYou,
      '',
      'On Caravan you can:',
      '• Meet international students at your school, and others from your home country, before and after you arrive',
      '• Discover campus and community events, from cultural celebrations to career fairs',
      '• Browse internships and new-grad jobs, with a clear flag on the ones whose postings say they sponsor visas',
      '• Get answers about campus life, housing and student services, drawn from official school sources',
      '',
      link ? 'Sign up through my link and we’ll be connected as friends:' : 'Look for Caravan and add me as a friend when you join.',
    );
    if (link) lines.push(link);
    lines.push('', 'Hope to see you there,', full);
    var subject = same ? first + ' invited you to Caravan, for international students at ' + friendSchool
      : first + ' invited you to Caravan, a community for international students';
    return { to: friendEmail.trim().toLowerCase(), subject: subject, body: lines.join('\n') };
  }

  // Don't redraw while the student is typing in the card (a redraw would move their cursor).
  function safeRender() {
    var a = document.activeElement;
    if (a && /^cvi-(contact|note|subject|body)$/.test(a.id || '')) return;
    render();
  }

  // ---------- data ----------
  function refresh() {
    signedIn().then(function (yes) {
      S.sbIn = yes;
      if (!yes) { S.invites = store(); S.friends = []; S.loaded = true; safeRender(); return; }
      var sb = auth();
      Promise.all([
        sb.from('invites').select('code, channel, contact_masked, created_at, accepted_at').order('created_at', { ascending: false }).limit(50),
        sb.rpc('my_friends')
      ]).then(function (r) {
        if (!r[0].error) S.invites = (r[0].data || []).map(function (x) { return { code: x.code, contact: x.contact_masked, at: x.created_at, joined: !!x.accepted_at }; });
        if (!r[1].error) S.friends = r[1].data || [];
        S.loaded = true; safeRender();
      }).catch(function () { S.loaded = true; safeRender(); });
    });
  }

  function createCode(raw) {
    if (!S.sbIn) {
      var code = 'p' + Math.random().toString(36).slice(2, 12);
      var list = store(); list.unshift({ code: code, contact: mask(raw), at: new Date().toISOString(), joined: false });
      store(list.slice(0, 50));
      return Promise.resolve(code);
    }
    return auth().rpc('create_invite', { p_channel: 'email', p_contact: raw }).then(function (r) {
      if (r.error) {
        var m = r.error.message || '';
        throw new Error(/too_many/.test(m) ? 'You’ve written a lot of invites today. Try again tomorrow.'
          : /not_university/.test(m) ? 'Caravan invites go to university email addresses only.'
          : /bad_email/.test(m) ? 'That email doesn’t look right.'
          : /schema cache|create_invite/.test(m) ? 'Invites aren’t set up in Caravan’s database yet (run invites_setup.sql in Supabase).'
          : 'Couldn’t create the invite. Try again.');
      }
      return r.data;
    });
  }

  function write(e) {
    if (e) e.preventDefault();
    var raw = (S.contact || '').trim();
    S.msg = ''; S.copied = false;
    if (!isEmail(raw)) { S.err = 'Enter your friend’s university email, like name@gatech.edu'; render(); return; }
    if (!isUniversityEmail(raw)) { S.err = 'Use your friend’s university email (like name@gatech.edu). To protect privacy, Caravan invites go to university addresses only, not personal ones like Gmail or Outlook.'; render(); return; }
    if (S.busy) return;
    S.busy = true; S.err = ''; render();
    createCode(raw).then(function (code) {
      S.busy = false;
      S.draft = compose(raw, inviteLink(code)); S.draft.code = code; S.draft.note = S.note.trim();
      render(); refresh();
      var t = document.getElementById('cvi-subject'); if (t) t.focus();
    }).catch(function (err) { S.busy = false; S.err = err.message; render(); });
  }

  function links(d) {
    var su = encodeURIComponent(d.subject), bo = encodeURIComponent(d.body), to = d.to.replace(/[^a-z0-9@._+-]/g, '');
    return {
      app: 'mailto:' + to + '?subject=' + su + '&body=' + bo,
      gmail: 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(to) + '&su=' + su + '&body=' + bo,
      outlook: 'https://outlook.office.com/mail/deeplink/compose?to=' + encodeURIComponent(to) + '&subject=' + su + '&body=' + bo
    };
  }
  function sent() { S.msg = 'Your invite is open in your email. Press send there, and you’ll see “Joined” below when they sign up. Nothing opened? Use “Copy message” and paste it into your email.'; render(); }

  // Caravan sends the invite itself (send-invite function + Resend). Falls back to the student's own email if it isn't set up.
  function sendWithCaravan() {
    var d = S.draft, sb = auth();
    if (!d || !sb || S.sending) return;
    S.sending = true; S.err = ''; S.msg = ''; render();
    sb.functions.invoke('send-invite', { body: { contact: d.to, code: d.code, note: d.note || '' } }).then(function (r) {
      if (!r.error && r.data && r.data.sent) return { ok: true };
      if (!r.error && r.data) return r.data;
      var ctx = r.error && r.error.context;
      if (ctx && ctx.status !== 404 && typeof ctx.json === 'function') return ctx.json().catch(function () { return {}; });
      return { code: 'not_configured' };
    }).catch(function () { return { code: 'not_configured' }; }).then(function (res) {
      S.sending = false;
      if (res.ok) { S.msg = 'Invite sent to ' + mask(d.to) + '. You’ll see “Joined” below when they sign up.'; S.draft = null; S.contact = ''; S.note = ''; render(); refresh(); return; }
      if (res.code === 'not_configured') { S.caravanSend = 'off'; S.err = 'Caravan can’t send emails yet (its email service isn’t connected). You can send this invite from your own email below.'; render(); return; }
      S.err = res.message || 'Caravan couldn’t send the email. You can send it from your own email below.'; render();
    });
  }

  // A friend arriving through ?invite=CODE: remember the code, accept it once they're signed in.
  function rememberInvite() {
    var m = /[?&]invite=([A-Za-z0-9_-]{6,40})/.exec(location.search || '');
    if (m) { try { localStorage.setItem('caravan.invite', m[1]); } catch (e) {} }
  }
  function tryAccept() {
    var code = null; try { code = localStorage.getItem('caravan.invite'); } catch (e) {}
    if (!code || !auth()) return;
    signedIn().then(function (yes) {
      if (!yes) return;
      auth().rpc('accept_invite', { p_code: code }).then(function (r) {
        try { localStorage.removeItem('caravan.invite'); } catch (e) {}
        if (r && r.data) { S.msg = 'You’re now friends with the person who invited you.'; refresh(); }
      });
    });
  }

  // ---------- view ----------
  function render() {
    if (!S.host) return;
    var h = S.host; h.textContent = '';
    h.appendChild(el('style', { text: CSS }));
    var c = el('section', { class: 'cvi', 'aria-labelledby': 'cvi-title' }); h.appendChild(c);
    c.appendChild(el('div', { class: 'top' }, [
      el('div', null, [el('h2', { id: 'cvi-title', text: 'Invite friends to Caravan' }),
        el('p', { text: 'Caravan writes a personal invite and can email it for you, or you can send it from your own email. When your friend joins through it, you’re connected as friends.' })]),
      el('button', { type: 'button', class: 'ghost', 'aria-expanded': String(S.open), text: S.open ? 'Hide' : 'Invite a friend', onclick: function () { S.open = !S.open; render(); } })
    ]));
    if (!S.open) {
      if (S.friends.length) c.appendChild(el('p', { class: 'note', text: S.friends.length + (S.friends.length === 1 ? ' friend' : ' friends') + ' on Caravan.' }));
      if (S.msg) c.appendChild(el('div', { class: 'ok', role: 'status', text: S.msg }));
      return;
    }

    if (!S.draft) {
      var email = el('input', { id: 'cvi-contact', type: 'email', autocomplete: 'off', placeholder: 'friend@university.edu', value: S.contact, 'aria-describedby': 'cvi-rule' });
      email.addEventListener('input', function (e) { S.contact = e.target.value; S.err = ''; });
      var note = el('textarea', { id: 'cvi-note', maxlength: '400', placeholder: 'e.g. Hey Mei! Remember the orientation Zoom? This is the site I mentioned.', value: S.note });
      note.addEventListener('input', function (e) { S.note = e.target.value; });
      c.appendChild(el('form', { onsubmit: write, style: 'display:flex;flex-direction:column;gap:12px' }, [
        el('label', { class: 'field', for: 'cvi-contact' }, ['Friend’s university email', email]),
        el('p', { id: 'cvi-rule', class: 'note', text: 'University emails only (like name@gatech.edu). Personal addresses such as Gmail or Outlook aren’t accepted, to protect students’ privacy.' }),
        el('label', { class: 'field', for: 'cvi-note' }, ['A personal note (optional)', note]),
        el('div', { class: 'row' }, [el('button', { type: 'submit', class: 'btn', text: S.busy ? 'Writing…' : 'Write my invite' })])
      ]));
    } else {
      var d = S.draft, L = links(d);
      var subj = el('input', { id: 'cvi-subject', type: 'text', value: d.subject });
      subj.addEventListener('input', function (e) { d.subject = e.target.value; refreshLinks(); });
      var body = el('textarea', { id: 'cvi-body', class: 'body', value: d.body });
      body.addEventListener('input', function (e) { d.body = e.target.value; refreshLinks(); });
      var aApp = el('a', { class: S.sbIn && S.caravanSend !== 'off' ? 'ghost' : 'btn', href: L.app, target: '_top', text: 'Open in my email app', onclick: function () { setTimeout(sent, 300); } });
      var aG = el('a', { class: 'ghost', href: L.gmail, target: '_blank', rel: 'noopener', text: 'Gmail', onclick: function () { setTimeout(sent, 300); } });
      var aO = el('a', { class: 'ghost', href: L.outlook, target: '_blank', rel: 'noopener', text: 'Outlook', onclick: function () { setTimeout(sent, 300); } });
      var copy = el('button', { type: 'button', class: 'ghost', text: S.copied ? 'Copied' : 'Copy message', onclick: function () {
        var txt = 'To: ' + d.to + '\nSubject: ' + d.subject + '\n\n' + d.body;
        (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { S.copied = true; render(); }, function () { body.focus(); body.select(); });
      } });
      function refreshLinks() { var n = links(d); aApp.href = n.app; aG.href = n.gmail; aO.href = n.outlook; }
      if (S.sbIn && S.caravanSend !== 'off') {
        c.appendChild(el('div', { class: 'draft' }, [
          el('p', { text: 'Caravan can email this invite to ' + d.to + ' for you, with your personal note' + (d.note ? '' : ' (none added)') + '.' }),
          el('div', { class: 'row' }, [el('button', { type: 'button', class: 'btn', text: S.sending ? 'Sending…' : 'Send with Caravan', onclick: sendWithCaravan })]),
          el('p', { class: 'note', text: 'It comes from Caravan and says it’s from you. To send your own edited version from your email account instead, use the options below.' })
        ]));
      }
      c.appendChild(el('div', { class: 'draft' }, [
        el('p', { class: 'note', text: (S.sbIn && S.caravanSend !== 'off' ? 'Or send it yourself · ' : '') + 'To: ' + d.to }),
        el('label', { class: 'field', for: 'cvi-subject' }, ['Subject', subj]),
        el('label', { class: 'field', for: 'cvi-body' }, ['Message (edit anything you like)', body]),
        el('div', { class: 'row' }, [aApp, aG, aO, copy]),
        el('p', { class: 'note', text: 'Send it from your university email so it lands in your friend’s school inbox. Nothing is sent until you press send in your email.' }),
        el('button', { type: 'button', class: 'ghost', text: 'Invite someone else', onclick: function () { S.draft = null; S.contact = ''; S.note = ''; S.msg = ''; render(); } })
      ]));
    }
    if (S.err) c.appendChild(el('div', { class: 'bad', role: 'alert', text: S.err }));
    if (S.msg) c.appendChild(el('div', { class: 'ok', role: 'status', text: S.msg }));
    c.appendChild(el('p', { class: 'note', text: 'Caravan only keeps a masked copy of the address (like “m•••@emory.edu”) so you can see who joined.' +
      (S.sbIn ? '' : ' Log in on Caravan’s website to connect with friends who join.') }));

    c.appendChild(el('h3', { text: 'Your friends' }));
    if (!S.sbIn) c.appendChild(el('p', { class: 'note', text: 'Friends appear here once you’re logged in on Caravan’s website.' }));
    else if (!S.friends.length) c.appendChild(el('p', { class: 'note', text: 'No friends yet. They’ll appear here when someone joins through your invite.' }));
    else c.appendChild(el('ul', null, S.friends.map(function (f) {
      var nm = ((f.first_name || '') + ' ' + (f.last_name || '')).trim() || 'Caravan student';
      return el('li', null, [el('div', null, [el('strong', { text: nm }), el('div', { class: 'sub', text: [f.school, f.country ? 'From ' + f.country : ''].filter(Boolean).join(' · ') })]),
        el('button', { type: 'button', class: 'ghost', text: 'Message', onclick: function () { if (window.CaravanDM) window.CaravanDM.open({ id: 'f-' + f.id, name: nm, school: f.school || '' }); } })]);
    })));

    if (S.invites.length) {
      c.appendChild(el('h3', { text: 'Invites you wrote' }));
      c.appendChild(el('ul', null, S.invites.slice(0, 10).map(function (i) {
        return el('li', null, [
          el('div', null, [el('span', { text: i.contact || '' }), el('div', { class: 'sub', text: i.at ? new Date(i.at).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '' })]),
          el('span', { class: 'pill' + (i.joined ? ' on' : ''), text: i.joined ? 'Joined' : 'Invited' })
        ]);
      })));
    }
  }

  function attach() {
    var root = document.getElementById('caravan-invite-root');
    if (!root) { S.root = null; return; }
    if (!S.host) S.host = document.createElement('div');
    if (root !== S.root) { S.root = root; render(); if (!S.loaded) refresh(); }
    if (S.host.parentNode !== root) root.appendChild(S.host);
  }
  function boot() {
    rememberInvite();
    attach();
    new MutationObserver(attach).observe(document.body, { childList: true, subtree: true });
    var tries = 0, t = setInterval(function () { tries++; refresh(); tryAccept(); if (tries >= 4) clearInterval(t); }, 2500);
    window.addEventListener('focus', function () { tryAccept(); refresh(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
