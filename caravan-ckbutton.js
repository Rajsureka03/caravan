/* Caravan: "☑ Checklist 3/12" button in the top-right of the header (incoming students), opening the arrival checklist
   in a panel that slides in from the right, on any page.
   The header holds <span class="caravan-ck-root" data-show="1" data-help-name data-help-url>; the panel holds the
   #caravan-checklist-root that caravan-checklist.js fills (status only: no documents or ID numbers are ever stored).
   All text is set with textContent. */
(function () {
  'use strict';
  var S = { open: false, panel: null, btns: [], last: null };
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  var CSS = '' +
    '.cvk-btn{min-height:44px;padding:0 14px;border:1px solid #D6CCBD;border-radius:10px;background:#fff;color:#44403C;font:inherit;font-weight:600;font-size:14px;cursor:pointer;display:inline-flex;align-items:center;gap:8px;white-space:nowrap}' +
    '.cvk-btn:hover{background:#FFF7ED}.cvk-btn[aria-expanded=true]{background:#FFEDD5;border-color:#FDBA74;color:#9A3412}' +
    '.cvk-btn .bar{width:34px;height:6px;border-radius:99px;background:#EDE4D6;overflow:hidden}.cvk-btn .bar i{display:block;height:100%;background:#C2410C;border-radius:99px}' +
    '.cvk-btn:focus-visible,.cvk-x:focus-visible{outline:3px solid #D97706;outline-offset:2px}' +
    // Messages rail (caravan-chat.js, 72px, always on top): open the checklist beside it on desktop, above its floating button on small screens
    '@media (min-width:901px){html.cvc-has-rail .cvk-pan{right:72px;width:min(440px,calc(100vw - 72px))}html.cvc-has-rail .cvk-pan:not(.on){transform:translateX(calc(100% + 96px))}html.cvc-has-rail .cvk-ov{right:72px}}' +
    '@media (max-width:900px){html.cvc-has-rail .cvk-pan{z-index:2147480100}html.cvc-has-rail .cvk-ov{z-index:2147480050}}' +
    '.cvk-ov{position:fixed;inset:0;z-index:1200;background:rgba(30,41,59,.35);opacity:0;transition:opacity .2s}.cvk-ov.on{opacity:1}' +
    '.cvk-pan{position:fixed;top:0;right:0;bottom:0;z-index:1201;width:min(440px,100vw);background:#FDFBF7;box-shadow:-12px 0 40px rgba(30,41,59,.18);display:flex;flex-direction:column;transform:translateX(100%);transition:transform .25s ease;font-family:Figtree,system-ui,sans-serif;color:#1E293B}' +
    '.cvk-pan.on{transform:none}.cvk-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:16px 18px;border-bottom:1px solid #EDE4D6}' +
    '.cvk-head h2{margin:0;font-family:Newsreader,Georgia,serif;font-weight:600;font-size:22px}.cvk-x{width:40px;height:40px;border-radius:50%;border:1px solid #D6CCBD;background:#fff;cursor:pointer;font-size:17px}' +
    '.cvk-body{flex:1;overflow-y:auto;padding:14px 16px 28px}' +
    '.cvk-x .t{display:none}' +
    '@media (prefers-reduced-motion:reduce){.cvk-pan,.cvk-ov{transition:none}}@media (max-width:700px){.cvk-btn .lbl{display:none}}' +
    /* Forest: translucent outline button on the dark header; n-50 drawer with the s3 shadow; outline "Close" button */
    'html[data-theme="forest"] .cvk-btn{height:36px;min-height:36px;padding:0 14px;gap:8px;border:1px solid rgba(255,255,255,.14);border-radius:8px;background:rgba(255,255,255,.06);color:#F7F2E8;font:600 14px var(--font-body,Figtree,system-ui,sans-serif);transition:background-color .16s ease-out,transform .16s ease-out}' +
    'html[data-theme="forest"] .cvk-btn:hover{background:rgba(255,255,255,.12)}html[data-theme="forest"] .cvk-btn:active{transform:translateY(1px)}' +
    'html[data-theme="forest"] .cvk-btn[aria-expanded=true]{background:rgba(255,255,255,.11);border-color:rgba(255,255,255,.14);color:#F7F2E8}' +
    'html[data-theme="forest"] .cvk-btn .n{display:inline-block;font-variant-numeric:tabular-nums}' +
    'html[data-theme="forest"] .cvk-btn .n.bump{animation:cvk-bump .32s ease-out}@keyframes cvk-bump{40%{transform:scale(1.18)}}' +
    'html[data-theme="forest"] .cvk-btn .bar{background:rgba(255,255,255,.14)}html[data-theme="forest"] .cvk-btn .bar i{background:var(--accent-on-dark,#F59E0B);transition:width .55s cubic-bezier(.2,.9,.3,1)}' +
    'html[data-theme="forest"] .cvk-ov{background:rgba(15,30,24,.36);transition:opacity .25s ease-out}' +
    'html[data-theme="forest"] .cvk-pan{width:min(480px,100vw);background:var(--n-50,#FAF8F5);color:var(--n-800,#1E2A24);font-family:var(--font-body,Figtree,system-ui,sans-serif);box-shadow:0 1px 3px rgba(15,46,35,.06),0 28px 64px -18px rgba(15,46,35,.30);transition:transform .34s cubic-bezier(.2,.9,.3,1)}' +
    'html[data-theme="forest"] .cvk-head{padding:14px 18px;border-bottom:1px solid var(--n-200,#EAE6DF)}' +
    'html[data-theme="forest"] .cvk-head h2{font:600 18px/1.3 var(--font-display,"Bricolage Grotesque",Figtree,system-ui,sans-serif);letter-spacing:-.022em;color:var(--n-900,#0F2E23)}' +
    'html[data-theme="forest"] .cvk-x{width:auto;height:36px;padding:0 14px;border-radius:8px;border:1px solid var(--n-200,#EAE6DF);background:var(--surface,#FFFDF9);color:var(--n-900,#0F2E23);font:600 14px var(--font-body,Figtree,system-ui,sans-serif);transition:background-color .16s ease-out,border-color .16s ease-out,transform .16s ease-out}' +
    'html[data-theme="forest"] .cvk-x:hover{background:var(--n-100,#F4EFE6);border-color:var(--n-300,#DDD6CA)}html[data-theme="forest"] .cvk-x:active{transform:translateY(1px)}' +
    'html[data-theme="forest"] .cvk-x .x{display:none}html[data-theme="forest"] .cvk-x .t{display:inline}' +
    'html[data-theme="forest"] .cvk-btn:focus-visible{outline:2px solid var(--accent-on-dark,#F59E0B);outline-offset:2px}html[data-theme="forest"] .cvk-x:focus-visible{outline:2px solid var(--accent,#D97706);outline-offset:2px}' +
    'html[data-theme="forest"] .cvk-body{padding:16px 18px 28px}' +
    '@media (prefers-reduced-motion:reduce){html[data-theme="forest"] :is(.cvk-pan,.cvk-ov,.cvk-btn .bar i){transition:none}html[data-theme="forest"] .cvk-btn .n.bump{animation:none}html[data-theme="forest"] :is(.cvk-btn,.cvk-x):active{transform:none}}';
  function css() { if (!document.getElementById('cvk-css')) document.head.appendChild(el('style', { id: 'cvk-css', text: CSS })); }
  function prog() { var api = window.CaravanChecklist; return api && api.progress ? api.progress() : { done: 0, total: 0 }; }
  function drawBtn(span) {
    var show = span.getAttribute('data-show') === '1';
    var b = span.querySelector('.cvk-btn');
    if (!show) { if (b) b.remove(); return; }
    var p = prog(), label = p.done + '/' + p.total;
    if (!b) {
      b = el('button', { type: 'button', class: 'cvk-btn', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', onclick: function (e) { S.last = e.currentTarget; toggle(true); } },
        [el('span', { 'aria-hidden': 'true', text: '☑' }), el('span', { class: 'lbl', text: 'Checklist' }), el('span', { class: 'n' }), el('span', { class: 'bar', 'aria-hidden': 'true' }, [el('i')])]);
      span.appendChild(b);
    }
    var n = b.querySelector('.n');
    if (n.textContent !== label) {
      var had = n.textContent; n.textContent = label;
      if (had) { n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); }   // counter bump when a step is ticked
    }
    b.querySelector('.bar i').style.width = Math.round(100 * p.done / Math.max(p.total, 1)) + '%';
    var al = 'My arrival checklist, ' + p.done + ' of ' + p.total + ' done';
    if (b.getAttribute('aria-label') !== al) b.setAttribute('aria-label', al);
    b.setAttribute('aria-expanded', String(S.open));
  }
  function visibleSpan() {
    var all = [].slice.call(document.querySelectorAll('.caravan-ck-root[data-show="1"]'));
    return all.filter(function (x) { return x.offsetParent; })[0] || all[0] || null;
  }
  function toggle(on) {
    css();
    if (on && !S.panel) {
      var span = visibleSpan();
      var ov = el('div', { class: 'cvk-ov', 'data-nx-skip': '', 'aria-hidden': 'true', onclick: function () { toggle(false); } });
      var pan = el('aside', { class: 'cvk-pan', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cvk-h' }, [
        el('div', { class: 'cvk-head' }, [el('h2', { id: 'cvk-h', text: 'My arrival checklist' }), el('button', { type: 'button', class: 'cvk-x', 'aria-label': 'Close checklist', onclick: function () { toggle(false); } }, [el('span', { class: 'x', 'aria-hidden': 'true', text: '✕' }), el('span', { class: 't', text: 'Close' })])]),
        el('div', { class: 'cvk-body' }, [el('div', { id: 'caravan-checklist-root', 'data-expanded': '1', 'data-drawer': '1', 'data-help-name': span ? span.getAttribute('data-help-name') || '' : '', 'data-help-url': span ? span.getAttribute('data-help-url') || '' : '' })])]);
      pan.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.preventDefault(); toggle(false); return; }
        if (e.key !== 'Tab') return;
        var f = [].slice.call(pan.querySelectorAll('button,a[href],input,select,textarea')).filter(function (x) { return !x.disabled && x.offsetParent; });
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      });
      pan.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a,[data-ask]'); if (a && (a.hasAttribute('data-ask') || a.getAttribute('href') === '#')) setTimeout(function () { toggle(false); }, 50); });   // "Ask Caravan" links and "Ask how" go to the Ask page
      document.body.appendChild(ov); document.body.appendChild(pan);
      S.panel = { ov: ov, pan: pan }; S.open = true;
      requestAnimationFrame(function () { ov.classList.add('on'); pan.classList.add('on'); pan.querySelector('.cvk-x').focus(); });
    } else if (!on && S.panel) {
      var p = S.panel; S.panel = null; S.open = false;
      p.ov.classList.remove('on'); p.pan.classList.remove('on');
      setTimeout(function () { p.ov.remove(); p.pan.remove(); }, 360);   // after the 340ms slide-out
      if (S.last && document.body.contains(S.last)) S.last.focus();
    }
    sync();
  }
  function sync() {
    var spans = document.querySelectorAll('.caravan-ck-root');
    if (spans.length) css();
    spans.forEach(drawBtn);
    if (S.open && !visibleSpan()) toggle(false);   // left the pages where the checklist applies
  }
  function boot() {
    sync();
    new MutationObserver(function (ms) {
      if (ms.some(function (m) { return !(S.panel && S.panel.pan.contains(m.target)) && !(m.target.closest && m.target.closest('.caravan-ck-root')); })) sync();
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-show'] });
    var tries = 0, t = setInterval(function () { if (window.CaravanChecklist && window.CaravanChecklist.onChange) { clearInterval(t); window.CaravanChecklist.onChange(sync); sync(); } else if (++tries > 40) clearInterval(t); }, 250);
  }
  window.CaravanChecklistButton = { open: function () { toggle(true); }, close: function () { toggle(false); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
