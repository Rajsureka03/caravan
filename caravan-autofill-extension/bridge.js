// Caravan Autofill — bridge (runs only on Caravan). Caravan's page hands over one job application at a time with
// window.postMessage; this keeps it in the extension's own storage on this computer for 24 hours, nowhere else.
(() => {
  const V = chrome.runtime.getManifest().version, O = location.origin, DAY = 864e5, MAX_FILE = 8 * 1024 * 1024;
  const say = (m) => window.postMessage(Object.assign({ caravanExt: 1, from: 'ext', version: V }, m), O);
  const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  function clean(p) {
    if (!p || typeof p !== 'object') return null;
    const idem = str(p.idem, 240); if (!/^job:/.test(idem)) return null;
    const hosts = (Array.isArray(p.hosts) ? p.hosts : []).map(h => str(h, 120).toLowerCase()).filter(h => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(h)).slice(0, 6);
    if (!hosts.length) return null;
    const A = {}, src = p.answers && typeof p.answers === 'object' ? p.answers : {};
    ['first', 'last', 'name', 'email', 'phone', 'city', 'state', 'linkedin', 'website', 'school', 'degree', 'field', 'gradEnd', 'title', 'company', 'authorized', 'sponsorNow', 'sponsorFuture', 'relocate', 'status']
      .forEach(k => { const v = str(src[k], 300); if (v) A[k] = v; });
    const qa = (Array.isArray(p.qa) ? p.qa : []).slice(0, 40).map(x => ({ q: str(x && x.q, 300), a: str(x && x.a, 4000) })).filter(x => x.q && x.a);
    let resume = null; const r = p.resume;
    if (r && typeof r.b64 === 'string' && r.b64.length * 0.75 <= MAX_FILE && /^(application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document)$/.test(r.type || ''))
      resume = { name: str(r.name, 120) || 'resume.pdf', type: r.type, b64: r.b64 };
    return { idem, title: str(p.title, 160), company: str(p.company, 120), url: str(p.url, 500), hosts, answers: A, qa, cover: str(p.cover, 4000), resume, savedAt: Date.now(), expires: Date.now() + DAY };
  }
  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== O) return; const d = e.data; if (!d || d.caravanExt !== 1 || d.from !== 'page') return;
    if (d.type === 'ping') { say({ type: 'pong' }); return; }
    if (d.type === 'handoff') { const h = clean(d.payload); if (!h) { say({ type: 'nack', reason: 'bad_payload' }); return; }
      chrome.storage.local.set({ ['ho:' + h.idem]: h }, () => say({ type: 'ack', idem: h.idem, hosts: h.hosts })); return; }
    if (d.type === 'forget') { const k = 'ho:' + str(d.idem, 240); chrome.storage.local.remove(k, () => say({ type: 'forgot', idem: d.idem })); }
  });
  // drop anything older than a day
  chrome.storage.local.get(null, (all) => { const old = Object.keys(all || {}).filter(k => k.startsWith('ho:') && !(all[k].expires > Date.now())); if (old.length) chrome.storage.local.remove(old); });
  say({ type: 'pong' });
})();
