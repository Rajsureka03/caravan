(() => {
  const W = innerWidth, H = innerHeight, phone = W <= 900;
  const SCALE = [11,12,13,14,15,16,17,18,20,22,24,28,34];
  const vis = e => { const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return null; const c = getComputedStyle(e); if (c.visibility === 'hidden' || +c.opacity === 0) return null; if (r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) return null; return r; };
  const rgb = s => { const m = /rgba?\(([^)]+)\)/.exec(s); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
  const bgOf = e => { let n = e; const stack = []; while (n && n.nodeType === 1) { const c = getComputedStyle(n); const b = rgb(c.backgroundColor); if (c.backgroundImage !== 'none' && /url\(/.test(c.backgroundImage)) return null; if (b && b.a > 0) { stack.push(b); if (b.a >= .95) break; } n = n.parentElement; } let out = { r: 8, g: 14, b: 30 }; for (let i = stack.length - 1; i >= 0; i--) { const b = stack[i]; out = { r: b.r * b.a + out.r * (1 - b.a), g: b.g * b.a + out.g * (1 - b.a), b: b.b * b.a + out.b * (1 - b.a) }; } return out; };
  const desc = e => (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '')).slice(0, 70) + ' "' + (e.textContent || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 28) + '"';
  const F = { hscroll: [], contrast: [], light: [], target: [], fsize: [], clip: [], overlap: [], pinned: [], square: [] };
  const bar = ['#ak-form', '#ak-gbar'].map(s => document.querySelector(s)).find(e => e && getComputedStyle(e).display !== 'none' && ['fixed', 'sticky'].includes(getComputedStyle(e).position));  // Dec 14 merge: sticky #ak-form on Ask sections
  const br = bar && bar.getBoundingClientRect();
  const overlay = document.querySelector('.fs-hint, .evd.open, [aria-modal="true"]:not([hidden])');
  // pinned bar: present, inside the viewport, at the bottom edge
  const thread = document.querySelector('.sp-inbox.in-thread, .sp-main.dock-open');
  if (!bar && !thread && !overlay) F.pinned.push('no pinned Ask bar on this surface');
  if (bar) { if (br.bottom > H + 0.5 || br.top < H * .45) F.pinned.push('bar not at the bottom: ' + Math.round(br.top) + '-' + Math.round(br.bottom)); if (br.left < -0.5 || br.right > W + .5) F.pinned.push('bar off screen sideways'); }
  if (document.scrollingElement.scrollWidth > W + 1) F.hscroll.push('document ' + document.scrollingElement.scrollWidth);
  const all = [...document.querySelectorAll('body *')];
  for (const e of all) {
    const r = vis(e); if (!r) continue; if (e.closest('.sr, .sr-only, .visually-hidden')) continue; { const cc = getComputedStyle(e); if (cc.clip === 'rect(0px, 0px, 0px, 0px)' || (r.width <= 1 && r.height <= 1)) continue; }
    if (e.closest('svg') && e.tagName !== 'svg') continue;
    const c = getComputedStyle(e);
    if (r.right > W + 1 && !e.closest('[style*="overflow"], .ak-quick, .sp-chips, .cb-pills') && c.position !== 'fixed') { let p = e.parentElement, cut = false; while (p) { const pc = getComputedStyle(p); if (/(hidden|auto|scroll|clip)/.test(pc.overflowX)) { cut = true; break; } p = p.parentElement; } if (!cut) F.hscroll.push(desc(e) + ' right=' + Math.round(r.right)); }
    const hasText = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (hasText) {
      const fs = parseFloat(c.fontSize);
      if (!SCALE.includes(Math.round(fs)) && !e.closest('.sp-word, svg, canvas, kbd')) F.fsize.push(desc(e) + ' ' + fs + 'px');
      const fg = rgb(c.color), bg = bgOf(e);
      if (fg && bg && fg.a > .3) { const f2 = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) }; const L1 = lum(f2), L2 = lum(bg); const cr = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05); const big = fs >= 24 || (fs >= 18.66 && +c.fontWeight >= 700); if (cr < (big ? 3 : 4.5) && !e.closest('[aria-disabled="true"], :disabled')) F.contrast.push(desc(e) + ' ' + cr.toFixed(2)); }
      if ((c.overflow === 'hidden' || c.overflowX === 'hidden') && e.scrollWidth > e.clientWidth + 2 && c.textOverflow !== 'ellipsis' && !c.webkitLineClamp?.match(/\d/)) F.clip.push(desc(e));
      if (/(hidden|clip)/.test(c.overflowY) && !c.webkitLineClamp?.match(/\d/) && parseFloat(c.lineHeight) && parseFloat(c.lineHeight) < fs * 1.15 && r.height < fs * 1.3) F.clip.push('descenders cut: ' + desc(e));
      // text under the pinned bar
      if (br && !bar.contains(e) && !e.closest('#sp-ans, .fs-hint, [role="dialog"], .evd, #mdock') && r.bottom > br.top + 2 && r.top < br.bottom - 2 && r.right > br.left && r.left < br.right) { const top = document.elementFromPoint(Math.min(Math.max(r.left + 4, br.left + 4), br.right - 4), Math.min(r.top + r.height / 2, br.bottom - 4)); if (top && bar.contains(top)) F.overlap.push('under bar: ' + desc(e)); }
    }
    const b = rgb(c.backgroundColor);
    if (b && b.a > .5 && lum(b) > .45 && r.width * r.height > 600 && !/^(IMG|VIDEO|CANVAS|IFRAME)$/.test(e.tagName) && !e.closest('.fqr, .qr, .dfd-media, .fc-media, img, .gsi')) F.light.push(desc(e));
    const inter = e.matches('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=switch]');
    if (inter && !e.closest('.sr, [hidden]') && c.position !== 'absolute' || inter && e.matches('button,[role=button]')) { const min = phone ? 44 : 24; if ((r.width < min || r.height < min) && !(e.tagName === 'A' && c.display === 'inline')) F.target.push(desc(e) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); }
    const isBox = (b && b.a > .5 && lum(b) > .0001 && bgOf(e.parentElement || e) && Math.abs(lum(b) - lum(bgOf(e.parentElement) || b)) > .002) || (parseFloat(c.borderTopWidth) > 0 && parseFloat(c.borderLeftWidth) > 0 && parseFloat(c.borderRightWidth) > 0);
    if (isBox && r.width > 120 && r.height > 40 && parseFloat(c.borderTopLeftRadius) < 6 && !/^(IMG|VIDEO|CANVAS|IFRAME|INPUT|SELECT|TEXTAREA|HR|TABLE|TD|TR)$/.test(e.tagName) && c.position !== 'fixed' && !e.closest('.sp-top, aside, .ak-side')) F.square.push(desc(e) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
  }
  const out = {}; for (const k in F) out[k] = [...new Set(F[k])];
  out.bar = br ? [Math.round(br.left), Math.round(br.top), Math.round(br.width), Math.round(br.height)] : null;
  return out;
})()
