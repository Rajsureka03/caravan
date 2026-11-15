/* Caravan visual theme switch (Nov 2026). 'forest' (Nov 7) is the default look: warm alabaster canvas, deep forest
   header and primary actions, amber highlights, sand hairlines; the profile and messages open as slide-over drawers.
   Older notes below still describe classic / dusk / neon, which stay available through the switch at the page foot.
   (Original header:) Caravan visual theme switch (design spike, Nov 2026).
   ONE flag decides the look. Classic (today's design) is the default and loads nothing extra.
     - window.CARAVAN_THEME = 'classic' | 'dusk' | 'neon'   (set in index.html: the site-wide default)
     - ?theme=dusk / ?theme=neon / ?theme=classic          (per browser, remembered; for testing)
   'dusk' = the toned-down blue + rose look (neon layout + caravan-theme-dusk.css); 'neon' = the loud original spike.
   Neon mode:
     - sets <html data-theme="neon"> and loads caravan-theme-neon.css + its fonts;
     - tags elements with data-nx-* attributes describing their ORIGINAL colors (light surface, dark text,
       brand orange, coloured tag…), which the neon stylesheet restyles. It never edits inline styles, text,
       data, logins or app state, so removing the flag (or this file) gives back the exact classic design;
     - adds a story-bubble row under the top menu and a floating dock (both just shortcuts to existing tabs).
   Rollback: set window.CARAVAN_THEME = 'classic' (the default), or open any page with ?theme=classic,
   or delete the two <script>/<file> lines. Nothing to migrate. */
(function () {
  'use strict';
  var KEY = 'caravan.theme.v2', TESTER = 'caravan.theme.tester';
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k) || ''; if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return ''; }
  var q = (location.search.match(/[?&]theme=(neon|dusk|classic|forest)\b/) || [])[1] || '';
  if (q) { store(TESTER, '1'); store(KEY, q); }
  var theme = q || store(KEY) || window.CARAVAN_THEME || 'classic';
  if (theme !== 'neon' && theme !== 'dusk' && theme !== 'forest') theme = 'classic';
  var tester = store(TESTER) === '1' || /(^|\.)(claudeusercontent\.com|claude\.ai|claude\.site)$/.test(location.hostname);   // the switch always shows in the team-only claude.ai prototype
  // Forest tone (Nov 8): 'dusk' (default: navy, blue -> rose, glass cards, story bubbles) or 'light' (the original Forest).
  // Nov 11, 2026: the dark look is no longer the default. Light is now a neutral look (off-white, charcoal text, 1px grey
  // borders, one muted green accent, no gradients or glows: caravan-theme-neutral.css on top of Forest). The new key
  // resets everyone to it once; Dark stays one click away in the account menu.
  var TONE_KEY = 'caravan.tone.v2';
  var tq = (location.search.match(/[?&]tone=(dusk|light)\b/) || [])[1] || '';
  if (tq) store(TONE_KEY, tq);
  var tone = (tq || store(TONE_KEY) || 'light') === 'dusk' ? 'dusk' : 'light';
  function reload() { var u = new URL(location.href); u.searchParams.delete('theme'); u.searchParams.delete('tone'); location.replace(u.toString()); }
  function setTheme(t) { store(TESTER, '1'); store(KEY, t); reload(); }
  function setTone(t) { store(KEY, 'forest'); store(TONE_KEY, t === 'light' ? 'light' : 'dusk'); reload(); }
  window.CaravanTheme = { current: theme, tone: theme === 'forest' ? tone : '', set: setTheme, setTone: setTone };
  // header navigation (Nov 10, 2026): every look, classic included, uses caravan-nav.css (icon badges, bottom bar under 1024px)
  if (theme === 'classic') { var nl = document.createElement('link'); nl.rel = 'stylesheet'; nl.href = ((document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/[^/]*$/, '') : './') + 'caravan-nav.css'; document.head.appendChild(nl); var al = nl.cloneNode(); al.href = nl.href.replace('caravan-nav.css', 'caravan-ask.css'); document.head.appendChild(al); }
  if (theme === 'classic') { if (tester) whenReady(function () { toggleCss(); toggleChip(); }); return; }

  var root = document.documentElement;
  var LINKS = [];
  function addLink(href) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); LINKS.push(l); }
  var base = (document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/[^/]*$/, '') : './';
  var FOREST = theme === 'forest';
  if (FOREST) {
    // ---------- forest: stylesheet + fonts; drawers instead of page swaps and side rails ----------
    root.setAttribute('data-theme', 'forest');
    window.CARAVAN_DRAWER = true;   // read by index.html (profile drawer, shorter copy), caravan-messages.js and caravan-events.js
    addLink('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700;12..96,800&family=Figtree:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap');
    addLink(base + 'src/styles/theme.css');   // design tokens (source of truth), then the app mapping layer
    addLink(base + 'caravan-theme-forest.css');
    if (tone === 'dusk') { root.setAttribute('data-tone', 'dusk'); addLink(base + 'caravan-theme-forest-dusk.css'); }
    else { root.setAttribute('data-tone', 'neutral'); addLink(base + 'caravan-theme-neutral.css'); }
  } else {
    // ---------- neon: stylesheet + fonts ----------
    root.setAttribute('data-theme', 'neon');
    addLink('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Sora:wght@500;600;700;800&display=swap');
    addLink(base + 'caravan-theme-neon.css');
    if (theme === 'dusk') { root.setAttribute('data-tone', 'dusk'); addLink(base + 'caravan-theme-dusk.css'); }
  }
  addLink(base + 'caravan-nav.css');
  addLink(base + 'caravan-ask.css');
  if (FOREST) addLink(base + 'caravan-calm.css');   // calm layer (Nov 12, 2026): elevation, timing tokens, still loading states. Last, so it wins.   // Ask Caravan compact chrome (Nov 10, 2026)   // header navigation (Nov 10, 2026): icon badges in one header, bottom bar under 1024px. Last, so it wins.
  var meta = document.createElement('meta'); meta.name = 'theme-color'; meta.content = FOREST ? (tone === 'dusk' ? '#07090E' : '#FFFFFF') : theme === 'dusk' ? '#0B0F1E' : '#070B1A'; document.head.appendChild(meta);

  // Sign up / Log in always use the Classic look (cream page, brown panel, Caravan orange buttons): while that screen
  // is showing, the theme's stylesheets and <html> attributes are switched off, then switched back on after sign-in.
  var themeAttrs = { theme: root.getAttribute('data-theme'), tone: root.getAttribute('data-tone') }, authOn = false;
  function authCheck() {
    var on = !!document.querySelector('[data-cv-auth]');
    if (on === authOn) return; authOn = on;
    LINKS.forEach(function (l) { if (!/fonts\.googleapis/.test(l.href)) l.disabled = on; });
    if (on) { root.removeAttribute('data-theme'); root.removeAttribute('data-tone'); root.setAttribute('data-auth-classic', ''); meta.content = '#FDFBF7'; }
    else { root.setAttribute('data-theme', themeAttrs.theme); if (themeAttrs.tone) root.setAttribute('data-tone', themeAttrs.tone); root.removeAttribute('data-auth-classic'); meta.content = FOREST ? (tone === 'dusk' ? '#07090E' : '#FFFFFF') : theme === 'dusk' ? '#0B0F1E' : '#070B1A'; }
  }
  var authPend = false;
  whenReady(function () { authCheck(); new MutationObserver(function () { if (!authPend) { authPend = true; requestAnimationFrame(function () { authPend = false; authCheck(); }); } }).observe(document.body, { childList: true, subtree: true }); });

  // ---------- colour classifier ----------
  function rgb(c) { var m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return null; var p = m[1].split(/[ ,/]+/).filter(Boolean).map(parseFloat); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
  function hsl(c) {
    var r = c.r / 255, g = c.g / 255, b = c.b / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, h = 0, s = 0;
    if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; }
    return { h: h, s: s, l: l, y: (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255 };
  }
  function hueName(h) { return h < 12 || h >= 340 ? 'red' : h < 38 ? 'orange' : h < 62 ? 'amber' : h < 165 ? 'green' : h < 200 ? 'teal' : h < 255 ? 'blue' : h < 290 ? 'purple' : 'pink'; }
  function isBrand(x) { return x.s > 0.55 && x.h >= 12 && x.h <= 34 && x.l > 0.22 && x.l < 0.6; }   // Caravan orange family (#C2410C, #9A3412, #D97706, #E2622B)
  var SKIP = /^(SCRIPT|STYLE|LINK|META|TITLE|HEAD|SVG|PATH|IMG|VIDEO|CANVAS|IFRAME|PICTURE|SOURCE|BR|HR|OPTION|NOSCRIPT|TEMPLATE)$/;
  var ATTRS = ['data-nx-bg', 'data-nx-fg', 'data-nx-bd', 'data-nx-img'];
  function read(el) {
    var cs = getComputedStyle(el), o = {}, bg = rgb(cs.backgroundColor), img = cs.backgroundImage;
    if (img && img !== 'none' && img.indexOf('gradient') >= 0) {
      var cols = (img.match(/rgba?\([^)]+\)/g) || []).map(rgb).filter(Boolean);
      if (cols.length) {
        var avg = cols.reduce(function (a, c) { return a + hsl(c).y; }, 0) / cols.length, first = hsl(cols[0]);
        if (avg > 0.7) { o.img = 'off'; o.bg = 'glass'; } else if (isBrand(first)) { o.img = 'off'; o.bg = 'accent'; }
      }
    }
    if (!o.bg && bg && bg.a > 0.15) {
      var x = hsl(bg);
      if (x.y > 0.88) o.bg = x.s > 0.35 && x.y < 0.97 ? 'tint-' + hueName(x.h) : 'glass';
      else if (x.y > 0.62) o.bg = x.s > 0.2 ? 'tint-' + hueName(x.h) : 'glass2';
      else if (isBrand(x)) o.bg = 'accent';
      else if (x.y < 0.22) o.bg = 'deep';
      else if (x.s > 0.35) o.bg = 'pop-' + hueName(x.h);
      else o.bg = 'glass2';
    }
    var fg = rgb(cs.color);
    if (fg && fg.a > 0.3) {
      var t = hsl(fg);
      if (isBrand(t)) o.fg = 'link';
      else if (t.s > 0.35 && t.y < 0.6) o.fg = 'c-' + hueName(t.h);
      else if (t.y < 0.3) o.fg = 'ink';
      else if (t.y < 0.68) o.fg = 'muted';
    }
    if (parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderBottomWidth) > 0 || parseFloat(cs.borderLeftWidth) > 0) {
      var bc = rgb(cs.borderTopColor) || rgb(cs.borderBottomColor);
      if (bc && bc.a > 0.1) { var bx = hsl(bc); o.bd = isBrand(bx) ? 'brand' : bx.s > 0.4 && bx.y < 0.85 ? 'c-' + hueName(bx.h) : 'soft'; }
    }
    return o;
  }
  var seen = new WeakMap();   // element -> the style/class it had when classified
  function sig(el) { return (el.getAttribute('style') || '') + '|' + (el.getAttribute('class') || '') + '|' + (el.getAttribute('aria-pressed') || '') + (el.getAttribute('aria-current') || ''); }
  function write(el, o) {
    seen.set(el, sig(el));
    ATTRS.forEach(function (a) { var k = a.slice(8), v = o[k]; if (v) { if (el.getAttribute(a) !== v) el.setAttribute(a, v); } else if (el.hasAttribute(a)) el.removeAttribute(a); });
  }
  // BODY is never classified: its background comes from the theme itself, and depending on which stylesheet finished
  // loading first it could read as a dark "deep" block, which pushed dark text onto the whole page (Nov 12, 2026).
  function eligible(el) { return el.nodeType === 1 && el.isConnected && el.tagName !== 'BODY' && !SKIP.test(el.tagName.toUpperCase()) && !(el.closest && el.closest('[data-nx-skip],svg')); }
  function scan(nodes) {   // read every element first, then write (no layout thrash; inherited colours still read as the original)
    var list = [];
    nodes.forEach(function (n) { if (!n || n.nodeType !== 1) return; if (eligible(n)) list.push(n); n.querySelectorAll && n.querySelectorAll('*').forEach(function (c) { if (eligible(c)) list.push(c); }); });
    reading(function () { var vals = list.map(read); list.forEach(function (el, i) { write(el, vals[i]); }); });
  }
  function reading(fn) { root.setAttribute('data-nx-reading', ''); try { fn(); } finally { root.removeAttribute('data-nx-reading'); } }   // no fades while measuring original colours
  function rescan(el) { ATTRS.forEach(function (a) { el.removeAttribute(a); }); write(el, read(el)); }

  var added = new Set(), changed = new Set(), queued = false;
  function flush() {
    queued = false;
    var a = Array.from(added), c = Array.from(changed).filter(function (el) { return !added.has(el) && document.contains(el) && eligible(el); });
    added.clear(); changed.clear();
    if (a.length) scan(a);
    if (c.length) reading(function () { c.forEach(rescan); });
    CHROME();
    clearTimeout(sweepT); sweepT = setTimeout(sweep, 350);
  }
  var sweepT = 0;
  function sweep() {   // after the page settles: (re)classify anything drawn in several steps or missed while detached
    var miss = [];
    document.body.querySelectorAll('*').forEach(function (e) {
      if (!eligible(e)) return;
      if (seen.get(e) !== sig(e)) { miss.push(e); return; }
      var cs = getComputedStyle(e), b = rgb(cs.backgroundColor), c = rgb(cs.color);   // still showing a classic colour?
      if (b && b.a > 0.15 && !e.hasAttribute('data-nx-bg')) { var x = hsl(b); if (x.y > 0.62 || isBrand(x)) { miss.push(e); return; } }
      if (c && c.a > 0.3 && !e.hasAttribute('data-nx-fg') && !e.closest('[data-nx-bg^="pop-"],[data-nx-bg="accent"]')) { var t = hsl(c); if (t.y < 0.5 || isBrand(t)) miss.push(e); }
    });
    if (!miss.length) return;
    reading(function () { miss.forEach(function (e) { ATTRS.forEach(function (a) { e.removeAttribute(a); }); }); var vals = miss.map(read); miss.forEach(function (e, i) { write(e, vals[i]); }); });
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(flush); } }
  function observe() {
    scan([document.body]); CHROME(); setTimeout(sweep, 600); setInterval(sweep, 3000);
    new MutationObserver(function (ms) {
      ms.forEach(function (m) {
        if (m.type === 'childList') m.addedNodes.forEach(function (n) { if (n.nodeType === 1 && !(n.closest && n.closest('[data-nx-skip]'))) added.add(n); });
        else if (m.target.nodeType === 1 && !m.target.closest('[data-nx-skip]')) changed.add(m.target);
      });
      if (added.size || changed.size) queue();
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'aria-pressed', 'aria-current', 'aria-selected', 'disabled'] });
  }

  // ---------- engagement chrome: story bubbles + floating dock (shortcuts to existing tabs only) ----------
  var ICONS = { 'Community': '👥', 'Find colleges': '🎓', 'Ask Caravan': '💬', 'Events': '🎉', 'Feed': '🎬', 'Job board': '💼', 'Academics': '📚', 'My profile': '🙂', 'Deals': '🏷️', 'Marketplace': '🛍️', 'Subleases': '🏠', 'My dashboard': '🧭' };
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { var v = attrs[k]; if (k === 'text') e.textContent = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function navButtons() {
    var all = [].slice.call(document.querySelectorAll('nav button[data-nav]')).filter(function (b) { return !b.closest('[data-nx-skip]') && !b.closest('[hidden]'); });   // the menu may be hidden on phones in neon mode
    var seen = {}, out = [];
    all.forEach(function (b) { var t = b.textContent.replace('▾', '').trim(); if (t && !seen[t]) { seen[t] = 1; out.push({ label: t, btn: b, on: b.getAttribute('aria-current') === 'page', menu: b.getAttribute('data-nav') === 'amenities' }); } });
    return out;
  }
  function goLabel(label) {
    var map = { 'Deals': 'deals', 'Marketplace': 'market', 'Subleases': 'sublease' };
    if (map[label]) { window.dispatchEvent(new CustomEvent('caravan-go', { detail: map[label] })); return; }
    var hit = navButtons().filter(function (n) { return n.label === label; })[0]; if (hit) hit.btn.click();
  }
  function progress() { try { var p = window.CaravanChecklist && window.CaravanChecklist.progress && window.CaravanChecklist.progress(); return p && p.total ? p.done / p.total : null; } catch (e) { return null; } }
  var lastKey = '';
  function chrome() {
    // Nov 10, 2026: the header holds all navigation (caravan-nav.css), so no story row or floating dock in any theme.
    ['nx-stories', 'nx-dock'].forEach(function (id) { var x = document.getElementById(id); if (x) x.remove(); });
    document.body.classList.remove('nx-has-dock'); toggleChip(); return;
    var nav = navButtons(), header = document.querySelector('header');
    var stories = document.getElementById('nx-stories'), dock = document.getElementById('nx-dock');
    if (!nav.length || !header) { if (stories) stories.remove(); if (dock) dock.remove(); document.body.classList.remove('nx-has-dock'); toggleChip(); return; }
    var items = [];
    nav.forEach(function (n) { if (n.menu) ['Deals', 'Marketplace', 'Subleases'].forEach(function (x) { items.push({ label: x, on: false }); }); else items.push(n); });
    var cur = (document.querySelector('#caravan-amenities-strip') || {}).getAttribute ? document.querySelector('#caravan-amenities-strip').getAttribute('data-tab') : '';
    items.forEach(function (i) { if (cur && ({ Deals: 'deals', Marketplace: 'market', Subleases: 'sublease' })[i.label] === cur) i.on = true; });
    var pr = progress(), key = items.map(function (i) { return i.label + (i.on ? '*' : ''); }).join('|') + '|' + (pr == null ? '' : Math.round(pr * 100));
    if (!stories || stories.previousElementSibling !== header || key !== lastKey) {
      lastKey = key;
      if (stories) stories.remove();
      stories = el('div', { id: 'nx-stories', 'data-nx-skip': '', role: 'navigation', 'aria-label': 'Quick links' }, items.map(function (i) {
        var me = i.label === 'My profile' || i.label === 'My dashboard', ring = me && pr != null ? Math.round(pr * 100) : null;
        return el('button', { type: 'button', class: 'nx-story' + (i.on ? ' on' : '') + (me ? ' me' : ''), 'aria-current': i.on ? 'page' : null, onclick: function () { goLabel(i.label); } }, [
          el('span', { class: 'nx-ring', style: ring != null ? '--p:' + ring : null }, [el('span', { class: 'nx-bub', 'aria-hidden': 'true', text: ICONS[i.label] || '✨' })]),
          el('span', { class: 'nx-lbl', text: me ? (ring != null ? ring + '% set up' : 'You') : i.label })]);
      }));
      header.insertAdjacentElement('afterend', stories);
    }
    var dockItems = items.filter(function (i) { return ['Community', 'Find colleges', 'My dashboard', 'Events', 'Feed', 'Job board', 'Academics', 'My profile'].indexOf(i.label) >= 0; }).slice(0, 6);
    var dkey = dockItems.map(function (i) { return i.label + (i.on ? '*' : ''); }).join('|');
    if (!dock || dock.getAttribute('data-k') !== dkey) {
      if (dock) dock.remove();
      dock = el('nav', { id: 'nx-dock', 'data-nx-skip': '', 'data-k': dkey, 'aria-label': 'Quick navigation' }, dockItems.map(function (i) {
        return el('button', { type: 'button', class: i.on ? 'on' : null, 'aria-current': i.on ? 'page' : null, 'aria-label': i.label, onclick: function () { goLabel(i.label); } },
          [el('span', { 'aria-hidden': 'true', text: ICONS[i.label] || '✨' }), el('b', { text: i.label === 'Find colleges' ? 'Colleges' : i.label === 'My profile' ? 'You' : i.label === 'Job board' ? 'Jobs' : i.label })]);
      }));
      document.body.appendChild(dock);
    }
    document.body.classList.add('nx-has-dock');
    toggleChip();
  }
  function toggleChip() {
    if (!tester || document.getElementById('nx-toggle')) return;
    var on = theme !== 'classic';
    document.body.appendChild(el('button', { id: 'nx-toggle', type: 'button', 'data-nx-skip': '', title: 'Only people testing the new look see this switch',
      onclick: function () { setTheme(on ? 'forest' : 'forest'); } }, [on ? '🌿 Forest look' : '🌿 Forest look']));
  }
  // ---------- forest dusk: story bubbles (round shortcuts to the existing tabs, line icons, no emoji) ----------
  var SVG = {
    'Community': '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.8 14.2c2.3.2 4 1.8 4.6 4.8"/>',
    'Find colleges': '<path d="M3 9l9-5 9 5-9 5z"/><path d="M7 11.5V16c0 1.4 2.2 3 5 3s5-1.6 5-3v-4.5"/>',
    'Events': '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    'Ask Caravan': '<path d="M5 5h14v10H10l-4 4v-4H5z"/><path d="M9.5 9.2a2.5 2.5 0 0 1 4.8.8c0 1.5-2.3 1.8-2.3 3"/>',
    'Job board': '<rect x="3.5" y="7" width="17" height="12" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3.5 12.5h17"/>',
    'Marketplace': '<path d="M5 8h14l-1.2 11.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
    'Academics': '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5z"/>',
    'Feed': '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 9h16M9 4v5"/>',
    'My dashboard': '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    'Students': '<circle cx="12" cy="8" r="3.4"/><path d="M5 20c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6"/>',
    'Messages': '<path d="M5 5h14v10H10l-4 4v-4H5z"/>'
  };
  var lastStoryKey = '';
  function duskStories() {
    var header = document.querySelector('header.cv-top'), box = document.getElementById('dk-stories');
    var nav = header ? navButtons().filter(function (n) { return header.contains(n.btn); }) : [];
    if (!nav.length) { if (box) box.remove(); lastStoryKey = ''; return; }
    var pr = progress(), meName = ((header.querySelector('button[aria-haspopup="menu"]') || {}).textContent || '').trim().slice(0, 2);
    var key = nav.map(function (n) { return n.label + (n.on ? '*' : ''); }).join('|') + '|' + (pr == null ? '' : Math.round(pr * 100)) + '|' + meName;
    if (box && box.previousElementSibling === header && key === lastStoryKey) return;
    lastStoryKey = key;
    if (box) box.remove();
    var items = nav.map(function (n) {
      return el('button', { type: 'button', class: 'dk-story' + (n.on ? ' on' : ''), 'aria-current': n.on ? 'page' : null, onclick: function () { n.btn.click(); } }, [
        el('span', { class: 'dk-ring' }, [svgBub(SVG[n.label] || SVG.Feed)]), el('span', { class: 'dk-lbl', text: n.label === 'Ask Caravan' ? 'Ask' : n.label === 'Find colleges' ? 'Colleges' : n.label === 'Job board' ? 'Jobs' : n.label })]);
    });
    if (meName) {
      var ring = pr == null ? 0 : Math.round(pr * 100);
      items.unshift(el('button', { type: 'button', class: 'dk-story me', 'aria-label': 'My profile' + (pr == null ? '' : ', checklist ' + ring + '% done'), onclick: function () { window.dispatchEvent(new CustomEvent('caravan-go', { detail: 'profile' })); } }, [
        el('span', { class: 'dk-ring', style: '--p:' + ring }, [el('span', { class: 'dk-bub', 'aria-hidden': 'true', text: meName })]),
        el('span', { class: 'dk-lbl', 'aria-hidden': 'true', text: pr == null ? 'You' : ring + '% ready' })]));
    }
    box = el('nav', { id: 'dk-stories', 'data-nx-skip': '', 'aria-label': 'Quick links' }, items);
    header.insertAdjacentElement('afterend', box);
  }
  function svgBub(paths) {
    var b = el('span', { class: 'dk-bub', 'aria-hidden': 'true' });
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg>';
    return b;
  }
  // ---------- forest chrome: no floating widgets. Messages opens from a header button; cards open the profile drawer ----------
  var CHROME = FOREST ? forestChrome : chrome, forestWired = false;
  var drawerOpener = null, drawerWasOpen = false;
  function forestChrome() {
    if (!forestWired) {
      forestWired = true;
      document.addEventListener('click', function (e) {   // click anywhere on a student card (not on its buttons) = View profile
        var card = e.target.closest && e.target.closest('[data-cv-card]');
        if (!card || e.target.closest('button,a,input,select,textarea,label,[role="button"]')) return;
        var v = card.querySelector('[data-cv-view]'); if (v) v.click();
      });
      // Profile drawer focus: remember what opened it, keep Tab inside it, hand focus back when it closes.
      document.addEventListener('click', function (e) {
        var t = e.target.closest && e.target.closest('[data-cv-card] button, [data-cv-card]');
        if (t) drawerOpener = t.closest('[data-cv-card]') ? { el: t, name: (t.closest('[data-cv-card]').querySelector('.cv-name') || {}).textContent || '' } : null;
      }, true);
      document.addEventListener('keydown', function (e) {
        if (e.key !== 'Tab') return;
        var v = document.querySelector('.cv-view'); if (!v) return;
        var f = [].slice.call(v.querySelectorAll('button,a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')).filter(function (x) { return !x.disabled && x.offsetParent; });
        if (!f.length) return;
        if (!v.contains(document.activeElement)) { e.preventDefault(); f[0].focus(); return; }
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      });
      document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        var x = document.querySelector('.cv-view-close'); if (x) { x.click(); return; }
        if (window.CaravanMessages && window.CaravanMessages.isOpen && window.CaravanMessages.isOpen()) window.CaravanMessages.close();
      });
    }
    // Profile drawer opened / closed since the last pass: move focus in, lock page scroll, restore focus on close
    var dv = document.querySelector('.cv-view');
    if (dv && !drawerWasOpen) {
      drawerWasOpen = true; root.classList.add('fx-drawer-open');
      setTimeout(function () { var x = dv.querySelector('.cv-view-close'); if (x && document.contains(x)) x.focus(); }, 30);
    } else if (!dv && drawerWasOpen) {
      drawerWasOpen = false; root.classList.remove('fx-drawer-open');
      var o = drawerOpener; drawerOpener = null;
      setTimeout(function () {
        var tgt = o && o.el && document.contains(o.el) ? o.el : null;
        if (!tgt && o && o.name) tgt = [].slice.call(document.querySelectorAll('[data-cv-card] .cv-name')).filter(function (b) { return b.textContent === o.name; })[0] || null;
        if (tgt) tgt.focus();
      }, 30);
    }
    // Nov 10, 2026: navigation lives in the header only (caravan-nav.css); the "Quick links" bubble row is retired.
    var oldRow = document.getElementById('dk-stories'); if (oldRow) oldRow.remove();
    // Header "Messages" button (replaces the floating rail)
    var hdr = document.querySelector('header.cv-top'), ck = hdr && hdr.querySelector('.caravan-ck-root'), box = ck && ck.parentElement;
    var cvm = document.getElementById('cvm'), live = cvm && cvm.style.display !== 'none';
    var btn = document.getElementById('fx-msg');
    if (box && live) {
      if (!btn || btn.parentElement !== box) {
        if (btn) btn.remove();
        btn = el('button', { id: 'fx-msg', type: 'button', 'data-nx-skip': '', 'aria-label': 'Messages', onclick: function () {
          var M = window.CaravanMessages; if (!M) return;
          if (M.isOpen && M.isOpen()) M.close(); else M.show('list');
        } });
        btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 5h14v10H10l-4 4v-4H5z"/></svg><span class="lbl">Messages</span><b class="n"></b>';
        box.insertBefore(btn, box.firstChild);
      }
      var n = cvm.querySelector('.logo .n'), t = n ? n.textContent.trim() : '', b = btn.querySelector('.n');
      if (b.textContent !== t) b.textContent = t;
    } else if (btn) btn.remove();
    var open = !!(cvm && live && cvm.classList.contains('opened'));
    root.classList.toggle('fx-msg-open', open);
    if (btn) btn.setAttribute('aria-expanded', String(open));
    var scrim = document.getElementById('fx-scrim');
    if (open && !scrim) document.body.appendChild(el('div', { id: 'fx-scrim', 'data-nx-skip': '', 'aria-hidden': 'true', onclick: function () { if (window.CaravanMessages) window.CaravanMessages.close(); } }));
    else if (!open && scrim) scrim.remove();
    // Look switch: a plain line at the foot of the page (team-only prototype), never a floating chip
    var shell = document.querySelector('.cv-shell');
    var sw = document.getElementById('fx-switch');
    if (tester && shell && (!sw || sw.parentElement !== shell)) {
      if (sw) sw.remove();
      sw = el('div', { id: 'fx-switch', 'data-nx-skip': '' }, ['Look: ', el('b', { text: tone === 'dusk' ? 'Dark' : 'Light' }), ' · ',
        el('button', { type: 'button', text: tone === 'dusk' ? 'Light' : 'Dark', onclick: function () { setTone(tone === 'dusk' ? 'light' : 'dusk'); } }), ' · ',
        el('button', { type: 'button', text: 'Classic', onclick: function () { setTheme('classic'); } })]);
      shell.appendChild(sw);
    }
  }
  function whenReady(fn) { if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }
  function toggleCss() { if (document.getElementById('nx-toggle-css')) return; var s = document.createElement('style'); s.id = 'nx-toggle-css'; s.textContent = '#nx-toggle{position:fixed;left:16px;bottom:16px;z-index:2147483000;min-height:40px;padding:0 16px;border-radius:999px;border:1px solid rgba(255,255,255,.25);background:#111735;color:#fff;font:600 13px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.3)}#nx-toggle:focus-visible{outline:3px solid #2EF2E0;outline-offset:2px}@media (max-width:820px){#nx-toggle{bottom:86px;left:12px;min-height:34px;padding:0 12px;font-size:12px}}'; document.head.appendChild(s); }
  whenReady(function () { if (!FOREST) toggleCss(); observe(); });
})();
