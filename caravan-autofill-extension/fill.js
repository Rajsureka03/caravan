// Caravan Autofill — fills the employer's own application form with what the member prepared in Caravan.
// Runs on a page only when the member sent a job here from Caravan (Caravan → "Fill it with Caravan Autofill") and the
// page is that job's application site. It fills empty fields only, attaches the resume, and NEVER presses Submit/Next,
// never types passwords, never answers voluntary demographic or consent questions, and stops at sign-in pages and
// CAPTCHAs so the member does those themselves.
(() => {
  if (window.__caravanFill) return; window.__caravanFill = true;
  const host = location.hostname.toLowerCase();
  const txt = s => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const SKIP = /password|gender|race|ethnic|hispanic|latino|veteran|disabilit|sexual|orientation|pronoun|signature|consent|agree|acknowledg|certify|attest|terms|privacy|salary|compensation|date of birth|birth ?date|social security|ssn|criminal|convict/;
  let H = null, runs = 0, stopped = false, total = 0, banner = null, timer = 0;

  const labelOf = el => { let L = el.getAttribute('aria-label') || '', lb = el.getAttribute('aria-labelledby');
    if (lb) L += ' ' + lb.split(' ').map(i => (document.getElementById(i) || {}).innerText || '').join(' ');
    if (el.id) { try { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) L += ' ' + l.innerText; } catch (x) {} }
    const pl = el.closest('label'); if (pl) L += ' ' + pl.innerText;
    const fs = el.closest('fieldset'); if (fs && fs.querySelector('legend')) L += ' ' + fs.querySelector('legend').innerText;
    const w = el.closest('[data-automation-id^="formField"], .application-question, .field, .form-group, .ashby-application-form-field-entry, li, .question');
    if (w && txt(L).length < 3) { const l = w.querySelector('label, legend, .application-label, .text'); if (l) L += ' ' + l.innerText; }
    return txt(L + ' ' + (el.getAttribute('placeholder') || '') + ' ' + (el.getAttribute('data-automation-id') || '') + ' ' + (el.name || '') + ' ' + String(el.id || '').replace(/[_-]+/g, ' ')); };
  const yn = v => /^y/i.test(v || '') ? 'yes' : /^n/i.test(v || '') ? 'no' : '';
  function want(L, multiline) {
    const A = H.answers; if (SKIP.test(L)) return null;
    const q = H.qa.find(x => { const k = txt(x.q); return k.length > 6 && (L.includes(k) || k.includes(L.replace(/\*/g, '').trim()) && L.length > 8); }); if (q) return q.a;
    if (/cover ?letter|why .*(us|company|role|interested)|anything else/.test(L) && H.cover && multiline) return H.cover;
    if (/first ?name|given name|preferred name/.test(L)) return A.first; if (/last ?name|family name|surname/.test(L)) return A.last;
    if (/full ?name|^name\b|your name/.test(L)) return A.name || [A.first, A.last].filter(Boolean).join(' ');
    if (/e-?mail/.test(L)) return A.email; if (/phone|mobile/.test(L) && !/type|extension|country/.test(L)) return A.phone;
    if (/linkedin/.test(L)) return A.linkedin; if (/website|portfolio|github|personal (site|url)/.test(L)) return A.website;
    if (/\bcity\b|location|where .*(based|located|live)/.test(L)) return [A.city, A.state].filter(Boolean).join(', ') || null;
    if (/sponsor/.test(L)) return A.sponsorNow === 'yes' || (A.sponsorFuture === 'yes' && /future|now or|any time|at any point|will you/.test(L)) ? 'yes' : (A.sponsorNow === 'no' && A.sponsorFuture === 'no' ? 'no' : null);
    if (/authori[sz]ed|legally|eligible to work|right to work/.test(L)) return yn(A.authorized) || null;
    if (/relocat/.test(L)) return yn(A.relocate) || null;
    if (/school|university|college|institution/.test(L)) return A.school; if (/degree/.test(L)) return A.degree; if (/field of study|major|discipline/.test(L)) return A.field;
    if (/graduat/.test(L)) return A.gradEnd; if (/current (job )?title|job ?title/.test(L)) return A.title; if (/current (company|employer)|most recent (company|employer)/.test(L)) return A.company;
    if (/how did you hear|source/.test(L)) return 'Caravan';
    return null; }
  const setVal = (el, v) => { const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); ['input', 'change', 'blur'].forEach(t => el.dispatchEvent(new Event(t, { bubbles: true }))); };
  function attachResume() {
    if (!H.resume) return 0; let n = 0;
    const files = [...document.querySelectorAll('input[type=file]')].filter(el => !el.disabled && !(el.files && el.files.length));
    const pick = files.filter(el => /resume|cv\b|curriculum/.test(labelOf(el)) && !/cover/.test(labelOf(el)));
    const target = pick.length ? pick : (files.length === 1 && !/cover|transcript|photo|portfolio/.test(labelOf(files[0])) ? files : []);
    target.slice(0, 1).forEach(el => { try { const bin = atob(H.resume.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const dt = new DataTransfer(); dt.items.add(new File([u], H.resume.name, { type: H.resume.type })); el.files = dt.files;
      ['input', 'change'].forEach(t => el.dispatchEvent(new Event(t, { bubbles: true }))); n++; } catch (x) {} });
    return n; }
  function fillOnce() {
    if (stopped || !H) return; runs++;
    const captcha = !!document.querySelector('iframe[src*="captcha" i], iframe[title*="captcha" i], .g-recaptcha, .h-captcha, [data-sitekey]');
    const login = [...document.querySelectorAll('input[type=password]')].some(vis);
    let n = 0;
    if (!login) {
      for (const el of [...document.querySelectorAll('input, select, textarea')]) {
        if (!vis(el) || el.disabled || el.readOnly) continue; const ty = (el.type || '').toLowerCase();
        if (/^(password|hidden|file|submit|button|reset|search|image)$/.test(ty)) continue;
        const L = labelOf(el); if (!L) continue;
        if (ty === 'checkbox') continue;   // consents and multi-choice: the member decides
        let v = want(L, el.tagName === 'TEXTAREA'); if (v == null || v === '') continue; v = String(v);
        if (ty === 'radio') { if (document.querySelector('input[type=radio][name="' + CSS.escape(el.name) + '"]:checked')) continue;
          const lab = txt((el.id && document.querySelector('label[for="' + CSS.escape(el.id) + '"]') || el.closest('label') || {}).innerText || el.value);
          if (lab === txt(v) || lab.startsWith(txt(v) + ' ') || (txt(v) === 'yes' && /^yes\b/.test(lab)) || (txt(v) === 'no' && /^no\b/.test(lab))) { el.click(); n++; } continue; }
        if (el.value) continue;
        if (el.tagName === 'SELECT') { const t = txt(v), o = [...el.options].find(o => o.value && (txt(o.text) === t || txt(o.text).startsWith(t + ' ') || (t.length > 3 && txt(o.text).includes(t)))); if (o) { setVal(el, o.value); n++; } continue; }
        setVal(el, v); n++;
      }
      n += attachResume();
    }
    total += n; paint(captcha, login);
  }
  function paint(captcha, login) {
    if (banner && !banner.host.isConnected) document.documentElement.appendChild(banner.host);   // the page re-rendered
    if (!banner) { const d = document.createElement('div'); d.setAttribute('data-caravan-autofill', ''); d.style.cssText = 'all:initial;position:fixed;z-index:2147483647;left:12px;right:12px;bottom:12px;display:flex;justify-content:center;pointer-events:none';
      banner = d.attachShadow({ mode: 'closed' }); document.documentElement.appendChild(d);
      banner.innerHTML = `<style>.b{pointer-events:auto;max-width:560px;width:100%;box-sizing:border-box;font:14px/1.4 -apple-system,Segoe UI,Roboto,sans-serif;background:#0B0B0D;color:#FFFFFF;border-radius:14px;padding:12px 14px;box-shadow:0 12px 32px rgba(0,0,0,.35);display:flex;gap:10px;align-items:flex-start}
        .b b{color:#FFFFFF}.t{flex:1}.t p{margin:2px 0 0;color:#E5E7EB}button{font:600 13px/1 inherit;font-family:inherit;border:1px solid #FFFFFF;background:#0B0B0D;color:#FFFFFF;border-radius:999px;padding:8px 12px;cursor:pointer;min-height:34px}button:focus-visible{outline:2px solid #FFFFFF;outline-offset:2px}
        .x{background:#FFFFFF;color:#0B0B0D}</style><div class="b" role="status" aria-live="polite"><div class="t"></div><button type="button" class="r">Fill again</button><button type="button" class="x">Stop</button></div>`;
      banner.querySelector('.r').addEventListener('click', () => { stopped = false; fillOnce(); });
      banner.querySelector('.x').addEventListener('click', () => { stopped = true; chrome.storage.local.remove('ho:' + H.idem); banner.host.remove(); }); }
    const job = [H.title, H.company].filter(Boolean).join(' at ');
    banner.querySelector('.t').innerHTML = `<b>Caravan filled ${total} ${total === 1 ? 'field' : 'fields'}</b>${job ? ' for ' + job.replace(/[<>&]/g, '') : ''}<p>${login ? 'Sign in yourself first; Caravan continues on the next page.' : captcha ? 'Finish the security check yourself.' : 'Check every answer, fill anything left, then press their Submit button. Caravan never submits for you.'}</p>`;
  }
  function start(h) { H = h; total = 0; runs = 0; stopped = false; fillOnce();
    new MutationObserver(() => { if (stopped || runs > 40) return; clearTimeout(timer); timer = setTimeout(fillOnce, 900); }).observe(document.documentElement, { childList: true, subtree: true }); }
  function find(all) { const now = Date.now(); return Object.keys(all || {}).filter(k => k.startsWith('ho:')).map(k => all[k])
      .filter(h => h && h.expires > now && (h.hosts || []).some(x => host === x || host.endsWith('.' + x))).sort((a, b) => b.savedAt - a.savedAt)[0] || null; }
  chrome.storage.local.get(null, all => { const h = find(all); if (h) start(h); });
  chrome.storage.onChanged.addListener((ch, area) => { if (area !== 'local' || H) return; chrome.storage.local.get(null, all => { const h = find(all); if (h) start(h); }); });
})();
