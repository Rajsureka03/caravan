const L = document.getElementById('l');
function paint() { chrome.storage.local.get(null, all => { const H = Object.keys(all || {}).filter(k => k.startsWith('ho:')).map(k => all[k]).filter(h => h.expires > Date.now()).sort((a, b) => b.savedAt - a.savedAt);
  L.textContent = ''; if (!H.length) { const li = document.createElement('li'); li.textContent = 'Nothing waiting. In Caravan, open a job and tap “Fill it with Caravan Autofill”.'; L.appendChild(li); return; }
  H.forEach(h => { const li = document.createElement('li'), d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('small'), x = document.createElement('button');
    b.textContent = [h.title, h.company].filter(Boolean).join(' at ') || 'Application'; s.textContent = h.hosts[0] + ' · ' + Math.max(1, Math.round((Date.now() - h.savedAt) / 60000)) + ' min ago' + (h.resume ? ' · resume attached' : '');
    x.className = 'g'; x.textContent = 'Forget'; x.addEventListener('click', () => chrome.storage.local.remove('ho:' + h.idem, paint));
    d.append(b, s); li.append(d, x); L.appendChild(li); }); }); }
document.getElementById('all').addEventListener('click', () => chrome.storage.local.get(null, all => chrome.storage.local.remove(Object.keys(all || {}).filter(k => k.startsWith('ho:')), paint)));
paint();
