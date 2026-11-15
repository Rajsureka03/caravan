/* Caravan: "Your Caravan badge" on My profile, for verified students.
   Mounts into #caravan-badge-root (data-verified="1", data-name, data-school).
   - Shows the Verified student badge (school email confirmed at the school's official domain).
   - "Add to LinkedIn profile" opens LinkedIn's Add-to-profile form pre-filled as a Licenses & Certifications entry
     issued by Caravan, linking to a public verification page (verify.html?b=CODE) that confirms it.
   - The student can copy the verification link or switch the public page off.
   Needs badges.sql in Supabase; in the claude.ai preview (no Supabase) it explains that the LinkedIn badge is made on
   Caravan's website. All text is set with textContent. */
(function () {
  'use strict';
  var LINKEDIN_ORG_ID = '';   // set to Caravan's LinkedIn Company Page id once it exists, so LinkedIn shows the logo
  var S = { root: null, host: null, badge: null, err: '', msg: '', busy: false, sbIn: false, loaded: false, key: '' };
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
  function auth() { return window.CaravanAuth && window.CaravanAuth.client && window.CaravanAuth.client(); }
  function attr(k) { return S.root ? (S.root.getAttribute('data-' + k) || '').trim() : ''; }
  function site() { return window.CARAVAN_SITE_URL ? String(window.CARAVAN_SITE_URL).replace(/\/$/, '') : ''; }
  function verifyUrl() { return S.badge && S.badge.code && site() ? site() + '/verify.html?b=' + S.badge.code : ''; }
  function linkedInUrl() {
    var b = S.badge, d = b && b.verified_at ? new Date(b.verified_at) : new Date();
    var q = { startTask: 'CERTIFICATION_NAME', name: 'Verified Student' + (b && b.school ? ' · ' + b.school : ''), issueYear: d.getFullYear(), issueMonth: d.getMonth() + 1,
      certUrl: verifyUrl(), certId: b ? b.code : '' };
    if (LINKEDIN_ORG_ID) q.organizationId = LINKEDIN_ORG_ID; else q.organizationName = 'Caravan';
    return 'https://www.linkedin.com/profile/add?' + Object.keys(q).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&');
  }
  function shield(size) {
    var NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
    s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    var a = document.createElementNS(NS, 'path'); a.setAttribute('d', 'M12 2.5l8 3.2v5.6c0 5-3.4 9.1-8 10.7-4.6-1.6-8-5.7-8-10.7V5.7z'); a.setAttribute('fill', '#047857'); s.appendChild(a);
    var b = document.createElementNS(NS, 'path'); b.setAttribute('d', 'M8.5 12.2l2.4 2.4 4.8-4.9'); b.setAttribute('fill', 'none'); b.setAttribute('stroke', '#fff'); b.setAttribute('stroke-width', '2.4'); b.setAttribute('stroke-linecap', 'round'); b.setAttribute('stroke-linejoin', 'round'); s.appendChild(b);
    return s;
  }
  var CSS = '' +
    '.cvbg{background:#fff;border:1px solid #EDE4D6;border-radius:18px;box-shadow:0 1px 2px rgba(120,72,28,.05),0 6px 20px rgba(120,72,28,.07);padding:20px;display:flex;flex-direction:column;gap:14px;font-family:Figtree,system-ui,sans-serif;color:#1E293B}' +
    '.cvbg h2{margin:0;font-family:Newsreader,Georgia,serif;font-weight:600;font-size:20px}.cvbg p{margin:0;font-size:14.5px;line-height:1.55;color:#57534E}' +
    '.cvbg .badge{display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:16px;background:linear-gradient(135deg,#ECFDF5,#FFFFFF 70%);border:1px solid #A7F3D0;max-width:460px}' +
    '.cvbg .badge b{display:block;font-size:16px;color:#065F46}.cvbg .badge span{font-size:13.5px;color:#44403C}' +
    '.cvbg .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}' +
    '.cvbg .li{display:inline-flex;align-items:center;gap:8px;min-height:42px;padding:0 16px;border-radius:999px;background:#0A66C2;color:#fff;font-weight:700;font-size:14px;text-decoration:none}' +
    '.cvbg .ghost{min-height:42px;padding:0 14px;border-radius:999px;border:1px solid #D6CCBD;background:#fff;color:#44403C;font:inherit;font-size:14px;font-weight:600;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}' +
    '.cvbg .note{font-size:13px;color:#78716C}.cvbg .ok{padding:8px 12px;border-radius:10px;background:#ECFDF5;color:#065F46;font-size:13.5px}.cvbg .bad{padding:8px 12px;border-radius:10px;background:#FEF2F2;color:#991B1B;font-size:13.5px}' +
    '.cvbg a:focus-visible,.cvbg button:focus-visible{outline:3px solid #D97706;outline-offset:2px}';
  function load() {
    var sb = auth(); S.loaded = false;
    if (!sb) { S.loaded = true; render(); return; }
    sb.auth.getSession().then(function (r) {
      S.sbIn = !!(r && r.data && r.data.session);
      if (!S.sbIn) { S.loaded = true; render(); return; }
      return sb.rpc('my_badge').then(function (q) {
        S.loaded = true;
        if (q.error) S.err = /schema cache|my_badge/.test(q.error.message || '') ? 'setup' : /not_verified/.test(q.error.message || '') ? 'not_verified' : 'error';
        else { S.badge = q.data; S.err = ''; }
        render();
      });
    }).catch(function () { S.loaded = true; render(); });
  }
  function setPublic(on) {
    S.busy = true; render();
    auth().rpc('set_badge_public', { p_on: on }).then(function (r) {
      S.busy = false;
      if (r.error) { S.msg = 'Couldn’t change that. Try again.'; render(); return; }
      S.badge.public = on; S.msg = on ? 'Your verification page is public again.' : 'Your verification page is off. The LinkedIn link will show “not verified” until you turn it back on.'; render();
    });
  }
  function render() {
    if (!S.host) return;
    S.host.textContent = '';
    if (attr('verified') !== '1') return;   // the "Get your Verified student badge" card covers unverified students
    if (!document.getElementById('cvbg-css')) document.head.appendChild(el('style', { id: 'cvbg-css', text: CSS }));
    var school = attr('school');
    var c = el('section', { class: 'cvbg', 'aria-labelledby': 'cvbg-h' });
    c.appendChild(el('h2', { id: 'cvbg-h', text: 'Your Caravan badge' }));
    c.appendChild(el('div', { class: 'badge' }, [shield(44), el('div', null, [el('b', { text: 'Verified student' }), el('span', { text: (school ? school + ' · ' : '') + 'confirmed school email · Caravan' })])]));
    c.appendChild(el('p', { text: 'Other students see this check next to your name in Community. You can also add it to your LinkedIn profile, where it links to a page that confirms it’s real.' }));
    if (!S.loaded) { c.appendChild(el('p', { class: 'note', role: 'status', text: 'Loading your badge…' })); S.host.appendChild(c); return; }
    if (!S.sbIn || !site()) c.appendChild(el('p', { class: 'note', text: 'Your LinkedIn badge is created on Caravan’s website. Log in there and open My profile to add it to LinkedIn.' }));
    else if (S.err === 'setup') c.appendChild(el('p', { class: 'note', text: 'LinkedIn badges aren’t switched on yet (the Caravan team needs to run badges.sql in Supabase).' }));
    else if (S.err === 'not_verified') c.appendChild(el('p', { class: 'note', text: 'Your badge is waiting for your school email confirmation to finish. Try again in a moment.' }));
    else if (S.err) c.appendChild(el('p', { class: 'bad', role: 'alert', text: 'Couldn’t load your badge. Refresh to try again.' }));
    else if (S.badge) {
      var vurl = verifyUrl();
      c.appendChild(el('div', { class: 'row' }, [
        el('a', { class: 'li', href: linkedInUrl(), target: '_blank', rel: 'noopener', text: 'Add to LinkedIn profile' }),
        el('button', { type: 'button', class: 'ghost', text: 'Copy verification link', onclick: function () {
          (navigator.clipboard ? navigator.clipboard.writeText(vurl) : Promise.reject()).then(function () { S.msg = 'Verification link copied.'; render(); }, function () { S.msg = vurl; render(); });
        } }),
        el('a', { class: 'ghost', href: vurl, target: '_blank', rel: 'noopener', text: 'See your public page' }),
        el('button', { type: 'button', class: 'ghost', disabled: S.busy || false, text: S.badge.public ? 'Turn off public page' : 'Turn public page back on', onclick: function () { setPublic(!S.badge.public); } })]));
      c.appendChild(el('p', { class: 'note', text: 'On LinkedIn it appears under Licenses & certifications, issued by Caravan. The public page shows only your first name, last initial, school and when you were verified. It stops confirming if you change school or turn it off.' }));
    }
    if (S.msg) c.appendChild(el('div', { class: 'ok', role: 'status', text: S.msg }));
    S.host.appendChild(c);
  }
  function attach() {
    var root = document.getElementById('caravan-badge-root');
    if (!root) { S.root = null; return; }
    if (!S.host) S.host = document.createElement('div');
    var key = root.getAttribute('data-verified') + '|' + root.getAttribute('data-school');
    if (root !== S.root || key !== S.key) { S.root = root; S.key = key; if (attr('verified') === '1') load(); else render(); }
    if (S.host.parentNode !== root) root.appendChild(S.host);
  }
  function boot() { attach(); new MutationObserver(attach).observe(document.body, { childList: true, subtree: true }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
