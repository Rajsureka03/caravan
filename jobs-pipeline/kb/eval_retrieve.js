// Build grading packets: for each test question, the context Ask Caravan would give the AI
// BEFORE (current knowledge) and AFTER (with the new official pages).
// Usage: node eval_retrieve.js <preview_dir> <extra_kb.js> <questions.json> <out.json> [perSchool]
const fs = require('fs'), path = require('path');
const [dir, extraFile, qFile, outFile, perSchoolArg] = process.argv.slice(2);
const perSchool = +perSchoolArg || 20;
function loadEngine(withExtra) {
  const w = {};
  global.window = w; w.document = {};
  eval(fs.readFileSync(path.join(dir, 'caravan-data.js'), 'utf8'));
  if (withExtra) eval(fs.readFileSync(extraFile, 'utf8'));
  eval(fs.readFileSync(path.join(dir, 'caravan-engine.js'), 'utf8'));
  return w.CaravanEngine;
}
// index.html's per-school fact lists (used today for schools without a full guide: MIT, Penn, CMU)
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const kbm = html.match(/this\.kb = (\{.*?\});\n/s); const OLDKB = JSON.parse(kbm[1]);
const FULL = { gatech: 'Georgia Institute of Technology', upenn: 'University of Pennsylvania', mit: 'Massachusetts Institute of Technology', uiuc: 'University of Illinois Urbana-Champaign', cmu: 'Carnegie Mellon University' };
const before = loadEngine(false), after = loadEngine(true);
const qs = JSON.parse(fs.readFileSync(qFile, 'utf8'));
// pick an even sample per school and stage
const bySchool = {}; qs.forEach(q => (bySchool[q.school] = bySchool[q.school] || []).push(q));
const picked = [];
Object.keys(bySchool).forEach(s => { const list = bySchool[s]; const step = list.length / perSchool; for (let i = 0; i < perSchool; i++) picked.push(list[Math.floor(i * step)]); });
function ctxFrom(engine, q) {
  const key = engine._debug.keyOf(FULL[q.school]);
  if (!key) {
    const k = OLDKB[FULL[q.school]];
    if (!k) return '(no information)';
    return ['Official page: ' + k.url].concat(k.facts || []).join('\n').slice(0, 5000);
  }
  const P = { key, stage: q.stage, level: 'any', major: '', field: '', country: '', hobbies: [], orgs: [] };
  const r = engine._debug.retrieveFor(q.q, '', P);
  return r.chunks.slice(0, 6).map((c, i) => '[' + (i + 1) + '] ' + c.title + ' (' + c.url + ')\n' + String(c.text).slice(0, 800)).join('\n\n');
}
const out = [];
picked.forEach((q, i) => {
  out.push({ id: 'q' + i + 'b', school: q.school, stage: q.stage, q: q.q, which: 'before', context: ctxFrom(before, q) });
  out.push({ id: 'q' + i + 'a', school: q.school, stage: q.stage, q: q.q, which: 'after', context: ctxFrom(after, q) });
});
fs.writeFileSync(outFile, JSON.stringify(out, null, 1));
console.log('items', out.length);
