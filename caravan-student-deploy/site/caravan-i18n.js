/* Caravan in the student's language.
   The language comes from My profile (data-caravan-lang on the page). Caravan's own text (buttons, labels, headings,
   notes, placeholders, aria-labels) is translated with Claude and shown in place; English is kept to switch back.
   - Live site: through the ask-claude server function, with a shared cache (each phrase translated once per language).
   - claude.ai preview: through the preview's Claude, cached in this browser.
   Not translated: people's names (Claude keeps them), chat messages, students' posts, event and job listings,
   video titles and headlines (they stay as their authors wrote them), and anything marked translate="no". */
(function () {
  'use strict';
  var CODES = { 'English': 'en', 'Chinese (Simplified)': 'zh-Hans', 'Chinese (Traditional)': 'zh-Hant', 'Hindi': 'hi', 'Spanish': 'es', 'Korean': 'ko',
    'Vietnamese': 'vi', 'Arabic': 'ar', 'Portuguese': 'pt', 'Japanese': 'ja', 'French': 'fr', 'Bengali': 'bn', 'Urdu': 'ur', 'Nepali': 'ne', 'Turkish': 'tr',
    'Persian': 'fa', 'Indonesian': 'id', 'Thai': 'th', 'German': 'de', 'Russian': 'ru', 'Telugu': 'te', 'Tamil': 'ta', 'Swahili': 'sw' };
  // other people's words and outside listings stay as written
  var SKIP = '[translate="no"],.notranslate,script,style,noscript,textarea,code,pre,#cvm,.cvv .info b,.cvf .stitle,.cvf .ntitle,.cvf .cap,' +
    '.cvf .phead b,#cv-ev-list h4,#cv-ev-list .desc,.cvx .quote,.cvx .ttl,.cvb .tx b,.cvi li strong,[data-user-text],.cvi-toast';
  var ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  var S = { lang: 'English', mem: {}, queue: {}, timer: 0, busy: false, failed: false, nodes: new WeakMap(), attrs: new WeakMap(), toast: null, ob: null };

  function cacheKey(l) { return 'caravan.i18n.v1.' + l; }
  function cache(l) {
    if (!S.mem[l]) { S.mem[l] = {}; try { S.mem[l] = JSON.parse(localStorage.getItem(cacheKey(l)) || '{}') || {}; } catch (e) {} }
    return S.mem[l];
  }
  function persist(l) {
    try { var c = cache(l), k = Object.keys(c); if (k.length > 4000) { var o = {}; k.slice(-3000).forEach(function (x) { o[x] = c[x]; }); S.mem[l] = c = o; } localStorage.setItem(cacheKey(l), JSON.stringify(c)); } catch (e) {}
  }
  function worth(t) {
    var x = t.trim();
    if (x.length < 2 || x.length > 1500) return false;
    if (!/[A-Za-z]{2}/.test(x)) return false;                       // numbers, symbols, already non-Latin
    if (/^(https?:\/\/|www\.)\S+$/.test(x) || /^\S+@\S+\.\S+$/.test(x)) return false;
    return true;
  }
  function skipped(el) { return !el || (el.closest && el.closest(SKIP)); }

  // ---------- applying ----------
  function applyText(node) {
    var cur = node.nodeValue, rec = S.nodes.get(node);
    if (!rec || (cur !== rec.applied && cur !== rec.orig)) { rec = { orig: cur, applied: null }; S.nodes.set(node, rec); }
    if (S.lang === 'English') { if (rec.applied != null && cur === rec.applied) node.nodeValue = rec.orig; rec.applied = null; return; }
    var src = rec.orig, key = src.trim();
    if (!worth(key)) return;
    var tr = cache(S.lang)[key];
    if (tr == null) { S.queue[key] = 1; return; }
    var out = src.replace(key, tr);
    if (cur !== out) { rec.applied = out; node.nodeValue = out; } else rec.applied = out;
  }
  function applyAttrs(el) {
    var recs = S.attrs.get(el) || {};
    ATTRS.forEach(function (a) {
      if (!el.hasAttribute(a)) return;
      var cur = el.getAttribute(a), rec = recs[a];
      if (!rec || (cur !== rec.applied && cur !== rec.orig)) rec = recs[a] = { orig: cur, applied: null };
      if (S.lang === 'English') { if (rec.applied != null && cur === rec.applied) el.setAttribute(a, rec.orig); rec.applied = null; return; }
      var key = rec.orig.trim();
      if (!worth(key)) return;
      var tr = cache(S.lang)[key];
      if (tr == null) { S.queue[key] = 1; return; }
      rec.applied = tr; if (cur !== tr) el.setAttribute(a, tr);
    });
    S.attrs.set(el, recs);
  }
  function scan(root) {
    if (!root) return;
    if (root.nodeType === 3) { if (!skipped(root.parentElement)) applyText(root); return; }
    if (root.nodeType !== 1 || skipped(root)) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: function (n) {
        if (n.nodeType === 1) return n.matches && n.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
        return NodeFilter.FILTER_ACCEPT;
      } });
    var n = root;
    do {
      if (n.nodeType === 3) applyText(n);
      else if (n.nodeType === 1 && (n.hasAttribute('placeholder') || n.hasAttribute('aria-label') || n.hasAttribute('title') || n.hasAttribute('alt'))) applyAttrs(n);
    } while ((n = w.nextNode()));
    schedule();
  }

  // ---------- translating ----------
  function schedule() {
    if (S.lang === 'English' || S.timer || !Object.keys(S.queue).length) return;
    var wait = Math.max(120, (S.retryAt || 0) - Date.now());   // after a failure, wait a minute before trying again
    S.timer = setTimeout(flush, wait);
  }
  function backend(lang, texts) {
    var A = window.CaravanAuth;
    var viaServer = A && A.translate && A.client && A.client() ? A.client().auth.getSession().then(function (r) { return !!(r && r.data && r.data.session); }).catch(function () { return false; }) : Promise.resolve(false);
    return viaServer.then(function (yes) {
      if (yes) return A.translate(lang, texts).then(function (r) { return r && r.translations; });
      var c = window.claude;
      if (!c || !c.use) throw new Error('none');
      return Promise.resolve(c.use('sample')).then(function (sample) {
        if (!sample || !sample.json) throw new Error('none');
        return sample.json('Translate the interface text of Caravan, a website for international students in the U.S., from English into ' + lang + '. ' +
          'Return ONLY a JSON array of strings, the same length and order as the input. Keep unchanged: people’s names, university, office and organization names, ' +
          'place names, Caravan, Ask Caravan, YouTube, Instagram, U.S. documents and terms (I-20, DS-2019, F-1, J-1, OPT, CPT, STEM OPT, SEVIS, I-94, SSN), emails, links, ' +
          'numbers and symbols. If a string is not English or should not change, return it as it is.\n\n' + JSON.stringify(texts), { modelTier: 'quick' });
      });
    });
  }
  function flush() {
    S.timer = 0;
    if (S.busy || S.lang === 'English') return;
    var lang = S.lang, keys = Object.keys(S.queue).filter(function (k) { return cache(lang)[k] == null; });
    S.queue = {};
    if (!keys.length) { toast(''); return; }
    var batch = [], size = 0;
    while (keys.length && batch.length < 80 && size < 6000) { var k = keys.shift(); batch.push(k); size += k.length; }
    keys.forEach(function (k) { S.queue[k] = 1; });   // the rest goes next
    S.busy = true; toast('Translating Caravan into ' + lang + '…');
    backend(lang, batch).then(function (out) {
      if (!Array.isArray(out) || out.length !== batch.length) throw new Error('bad');
      var c = cache(lang);
      batch.forEach(function (k, i) { c[k] = typeof out[i] === 'string' && out[i].trim() ? out[i] : k; });
      persist(lang); S.failed = false; S.retryAt = 0;
    }).catch(function (e) {
      S.failed = true; S.retryAt = Date.now() + 60000;
      toast(e && e.code === 'not_signed_in' || (e && e.message === 'none') ? 'Log in to see Caravan in ' + lang + '.' : 'Some text couldn’t be translated right now.', true);
      S.queue = {};
    }).then(function () {
      S.busy = false;
      if (lang !== S.lang) return;
      pause(); scan(document.body); resume();
      if (!S.failed && !Object.keys(S.queue).length) toast('');
    });
  }

  // ---------- small status note ----------
  function toast(msg, sticky) {
    if (!S.toast) {
      S.toast = document.createElement('div'); S.toast.className = 'cvi-toast'; S.toast.setAttribute('role', 'status'); S.toast.setAttribute('translate', 'no');
      S.toast.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:6000;max-width:min(360px,calc(100vw - 32px));padding:10px 14px;border-radius:12px;background:#12352C;color:#fff;font:600 14px Figtree,system-ui,sans-serif;box-shadow:0 6px 18px rgba(18,53,44,.3);display:none';
      document.body.appendChild(S.toast);
    }
    clearTimeout(S.toastT);
    if (!msg) { S.toast.style.display = 'none'; return; }
    S.toast.textContent = msg; S.toast.style.display = 'block';
    if (sticky) S.toastT = setTimeout(function () { S.toast.style.display = 'none'; }, 6000);
  }

  // ---------- watching the page ----------
  function pause() { if (S.ob) S.ob.disconnect(); }
  function resume() { if (S.ob) S.ob.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat(['data-caravan-lang']) }); }
  function setLang(lang) {
    lang = CODES[lang] ? lang : 'English';
    if (lang === S.lang) return;
    S.lang = lang; S.queue = {}; S.failed = false;
    document.documentElement.setAttribute('lang', CODES[lang]);
    pause(); scan(document.body); resume();
    if (lang === 'English') toast('');
  }
  function readLang() { var m = document.querySelector('[data-caravan-lang]'); return m ? m.getAttribute('data-caravan-lang') || 'English' : S.lang; }
  function boot() {
    S.ob = new MutationObserver(function (list) {
      var want = readLang();
      if (want !== S.lang) { setLang(want); return; }
      if (S.lang === 'English') return;
      pause();
      list.forEach(function (m) {
        if (m.type === 'childList') m.addedNodes.forEach(function (n) { scan(n); });
        else if (m.type === 'characterData') { if (!skipped(m.target.parentElement)) applyText(m.target); }
        else if (m.type === 'attributes' && ATTRS.indexOf(m.attributeName) >= 0 && !skipped(m.target)) applyAttrs(m.target);
      });
      resume(); schedule();
    });
    resume();
    setLang(readLang());
  }
  window.CaravanI18n = { set: setLang, get: function () { return S.lang; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
