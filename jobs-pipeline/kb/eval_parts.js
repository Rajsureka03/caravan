// Build grading packets for the per-school setup: context Ask Caravan would give the AI BEFORE (built-in guide only)
// and AFTER (with that school's kb/<school>.js loaded).
// Usage: node eval_parts.js <app_folder> <questions.json> <out.json>
const fs = require('fs'), path = require('path');
const [dir, qFile, outFile] = process.argv.slice(2);
function loadEngine(withParts) {
  const w = {}; global.window = w; w.document = {};
  eval(fs.readFileSync(path.join(dir, 'caravan-data.js'), 'utf8'));
  if (withParts) eval(fs.readFileSync(path.join(dir, 'caravan-kb-extra.js'), 'utf8'));
  eval(fs.readFileSync(path.join(dir, 'caravan-engine.js'), 'utf8'));
  if (withParts) (w.CARAVAN_KB_EXTRA.PARTS || []).forEach(k => eval(fs.readFileSync(path.join(dir, 'kb', k + '.js'), 'utf8')));
  if (!withParts) { /* before = what the live app had: no page sets for these schools */ }
  return w.CaravanEngine;
}
const before = loadEngine(false), after = loadEngine(true);
const HTML = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const OLDKB = JSON.parse(HTML.match(/this\.kb = (\{.*?\});\n/s)[1]);   // short fact lists used for schools without a page set
function ctx(E, q) {
  const key = E._debug.keyOf(q.full);
  if (!key) { const k = OLDKB[q.full]; if (!k) return '(no information)';
    return ['Official page: ' + k.url].concat(k.facts || [], ...(k.more || []).map(m => ['Official page: ' + m.url].concat(m.facts || []))).join('\n').slice(0, 5000); }
  const r = E._debug.retrieveFor(q.q, '', { key, stage: q.stage, level: 'any', major: '', field: '', country: '', hobbies: [], orgs: [] });
  return r.chunks.slice(0, 6).map((c, i) => '[' + (i + 1) + '] ' + c.title + ' (' + c.url + ')\n' + String(c.text).slice(0, 800)).join('\n\n');
}
const out = [];
JSON.parse(fs.readFileSync(qFile, 'utf8')).forEach((q, i) => {
  out.push({ id: 'q' + i + 'b', school: q.school, stage: q.stage, q: q.q, which: 'before', context: ctx(before, q) });
  out.push({ id: 'q' + i + 'a', school: q.school, stage: q.stage, q: q.q, which: 'after', context: ctx(after, q) });
});
fs.writeFileSync(outFile, JSON.stringify(out, null, 1)); console.log('items', out.length);
