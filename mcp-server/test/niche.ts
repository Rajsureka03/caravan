// Niche agent tests (Pass 282): normalizer, privacy, scoring, angles, drafts, critique, MCP tools. Run: npm test
import { SAMPLE } from './niche-fixtures.js';
import { normalize, buildProfile, profileFrom, suggestAngles, draft, critique, redact, surveillanceIssues, DEFAULT_NICHE_SETTINGS } from '../src/niche/index.js';

let ok = 0, bad = 0; const A = (c: unknown, m: string) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };
const S = { ...DEFAULT_NICHE_SETTINGS };

// privacy
const r = redact('Call 404-555-0100 or sam@example.com, @sam.lee, see https://x.co/a?b=1 at 123 Peachtree St NE');
A(!/404|@example|@sam|https|123 Peachtree/.test(r.text), 'redact: ' + r.text); A(['email', 'url', 'phone', 'handle', 'address'].every(k => r.removed.includes(k)), 'redact kinds ' + r.removed);
A(surveillanceIssues('I saw you went to Biryani House at 7:15 pm').length >= 2, 'surveillance phrasing caught');
A(surveillanceIssues('Biryani in Midtown has become my thing.').length === 0, 'clean text passes');

// normalize
const N = normalize(SAMPLE, S);
A(!N.visits.some(v => /urgent care|home/i.test(String(v.place_label) + v.tags.join())), 'sensitive places dropped');
A(N.dropped.sensitive >= 2, 'sensitive count ' + N.dropped.sensitive);
A(N.dropped.noise >= 1, 'passive view dropped as noise');
const bh = N.visits.find(v => v.tags.includes('south-asian-food') && v.visits >= 2); A(bh, 'recurring place grouped (visits>=2)');
A(N.visits.every(v => v.place_label === null), 'no place names at neighborhood granularity');
A(N.visits.every(v => !v.coarse || (Math.abs(v.coarse.lat * 100 - Math.round(v.coarse.lat * 100)) < 1e-6)), 'coords coarsened to 0.01');
A(N.threads.every(t => !/@|example\.com|404-555/.test(t.summary)), 'thread text redacted');
A(N.threads.filter(t => !t.authored).every(t => t.summary === ''), 'saved threads keep no text');
A(N.events.find(e => e.id === 'e:ev-crossfade')?.role === 'contributor', 'event post = contributor');

// scoring
const P = buildProfile(N, S, Date.now(), ['Atlanta']);
const top = P.themes[0]; console.log('  themes:', P.themes.map(t => `${t.label} ${t.score} [${t.sources.join('+')}]`).join(' | '));
A(top.sources.length === 3, 'top theme = 3-source intersection'); A(P.themes.some(t => t.key === 'south-asian-food'), 'south asian food found');
A(!P.themes.some(t => /^tag:(food|music|language)$/.test(t.key)), 'generic category tags are not themes');
const sa = top, single = P.themes.find(t => t.sources.length === 1);
A(!single || sa.score > single.score * 1.5, 'cross-source outweighs single-source');
A(!P.themes.some(t => t.key === 'visa-work-auth'), 'sensitive topic excluded by default');
A(P.themes.every(t => t.evidence.every(e => !/\d{1,2}:\d{2}|Peachtree|Biryani House/.test(e))), 'evidence generalized');
A(P.themes.some(t => t.key === 'language-exchange' && t.sources.length >= 2), 'language exchange intersects');
const off = profileFrom(SAMPLE, { ...S, sources: { places: false, events: true, threads: true } });
A(off.counts.place === 0 && !off.themes.some(t => t.sources.includes('place')), 'source toggle off = no place evidence');
const hid = profileFrom(SAMPLE, { ...S, hidden: ['south-asian-food'], pinned: ['live-music'], renamed: { 'language-exchange': 'Korean practice' } });
A(!hid.themes.some(t => t.key === 'south-asian-food'), 'hidden theme removed');
A(hid.themes.some(t => t.label === 'Korean practice'), 'rename override');
A(profileFrom(SAMPLE, { ...S, paused: true }).themes.length === 0, 'paused = nothing learned');

// angles + drafts
const angles = suggestAngles(P); console.log('  angles:', angles.map(a => `[${a.format}] ${a.hook}`).join(' | '));
A(angles.length === 3 && new Set(angles.map(a => a.format)).size === 3, '3 angles, 3 formats');
A(angles.every(a => a.why.length > 20 && !/\d{1,2}:\d{2}/.test(a.why)), 'why lines present and generalized');
A(angles.some(a => a.theme2), 'one angle uses a theme pair');
for (const a of angles) { const d = await draft(a, P); A(d.checks.ok, `template ${a.format} clean: ${d.checks.issues}`); A(surveillanceIssues(d.body).length === 0, 'no surveillance ' + a.format); }
// model path: first draft is creepy -> revised
const L0 = P.themes.find(t => t.key === angles[0].theme)!.label;
let calls = 0; const fake = async (_s: string, u: string) => { calls++; A(!/Peachtree|404-555|@sam|7:15|Biryani House/.test(u), 'prompt carries no raw details'); return calls === 1 ? 'Notes\nI saw you went to Biryani House at 7:15 pm on 123 Peachtree St NE.' : `${L0} in my corner of Atlanta\n${L0} has become my anchor here. A couple of places I keep going back to, a few events that never disappoint, and a crowd that always has a recommendation. If you are new and curious, come along next time.`; };
const dm = await draft(angles[0].format === 'post' ? angles[0] : { ...angles[0], format: 'post' }, P, fake);
A(calls === 2 && dm.generator === 'model' && dm.checks.ok, 'model draft revised after critique: ' + dm.checks.issues);
A(!/7:15|Peachtree/.test(dm.body), 'revised draft has no time/address');
const bad1 = critique({ title: 'x', body: 'game-changer #food' }, angles[0], P); A(!bad1.ok && bad1.issues.length >= 3, 'critique flags hype, hashtags, short');
const crit = await draft(angles[0], P, async () => { throw new Error('down'); }); A(crit.generator === 'template' && crit.checks.ok, 'model failure falls back to template');

console.log(`niche: ${ok} passed, ${bad} failed`); if (bad) process.exit(1);
