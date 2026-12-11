// End-to-end check of the MCP server over the SDK's in-memory transport, with the in-memory store and Caravan's real
// job and event files. Run: npm test
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from '../src/server.js';
import { MemoryStore } from '../src/store.js';
import { draftNote } from '../src/engine.js';

let ok = 0, bad = 0; const A = (c: unknown, m: string) => { if (c) ok++; else { bad++; console.log('FAIL', m); } };
const store = new MemoryStore();
const server = buildServer({ store, catalogDir: process.env.CARAVAN_DATA_DIR || '../prototype-v2', city: 'Atlanta, GA', memberName: 'Sam', needSponsor: true });
const [ct, st] = InMemoryTransport.createLinkedPair();
const client = new Client({ name: 'smoke', version: '1' }); await Promise.all([server.connect(st), client.connect(ct)]);
const call = async (name: string, args: Record<string, unknown> = {}) => { const r: any = await client.callTool({ name, arguments: args }); if (r.isError) return { __error: r.content?.[0]?.text }; return r.structuredContent; };

const tools = (await client.listTools()).tools.map(t => t.name);
for (const t of ['prepare_outreach', 'log_outreach_status', 'create_reminder', 'list_due_reminders', 'snooze_or_complete_reminder', 'record_user_signal', 'get_interest_profile', 'update_interest_controls', 'generate_proactive_recommendations']) A(tools.includes(t), 'tool ' + t);

let p: any = await call('get_interest_profile'); A(p.signals_90d === 0 && Object.keys(p.learned).length === 0, 'empty profile');
await call('update_interest_controls', { explicit_tags: [{ tag: 'research & science', primary: true }, { tag: 'internship' }], quiet_start: 0, quiet_end: 0 });
let r: any = await call('generate_proactive_recommendations', { types: ['job', 'event'] });
A(r.items.length > 0 && r.cold_start === true, 'cold-start recommendations ' + r.items?.length);
A(r.items.every((i: any) => i.why && i.why.length > 5), 'every item has a reason');
const perCo: Record<string, number> = {}; for (const i of r.items) { const co = i.subtitle.split(' · ')[0]; perCo[co] = (perCo[co] || 0) + 1; }
A(Object.values(perCo).every(n => n <= 2), 'diversity: max 2 per company');
console.log('  sample:', r.items[0]?.title, '—', r.items[0]?.why);
const first = r.items[0];
await call('record_user_signal', { kind: 'dismiss', entity_type: first.type, entity_id: first.id, features: { tags: ['research & science'] }, recommendation_id: first.recommendation_id });
const r2: any = await call('generate_proactive_recommendations', { types: ['job', 'event'] });
A(!r2.items.some((i: any) => i.id === first.id), 'dismissed item not repeated');
A(!r2.items.some((i: any) => r.items.some((j: any) => j.id === i.id)), 'nothing re-surfaced within 14 days');
for (let i = 0; i < 4; i++) await call('record_user_signal', { kind: 'save', entity_type: 'job', entity_id: 'j' + i, features: { tags: ['data science'], company: 'Stripe' } });
p = await call('get_interest_profile'); A(p.learned['tag:data science'] > 7 && p.learned['company:stripe'] > 7, 'learned weights from saves');
A(p.learned['tag:research & science'] < 0, 'dismiss pushes weight down');

const o1: any = await call('prepare_outreach', { entity_type: 'job', entity_id: 'job-123', target_name: 'Priya Raman', target_position: 'Data Scientist', company: 'Stripe', role_title: 'Data Science Intern', shared: 'Georgia Tech alumni', target_url: 'https://www.linkedin.com/in/example' });
A(o1.outreach.draft.length <= 200 && o1.outreach.draft.startsWith('Hi Priya,'), 'draft <= 200 chars: ' + o1.outreach.draft);
A(o1.ui.action === 'open_outreach_drawer' && o1.ui.prefill.note === o1.outreach.draft, 'drawer prefill');
A(o1.outreach.status === 'draft_ready', 'status draft_ready');
const o1b: any = await call('prepare_outreach', { entity_type: 'job', entity_id: 'job-123', target_name: 'Priya Raman', company: 'Stripe', role_title: 'Data Science Intern' });
A(o1b.outreach.id === o1.outreach.id, 'same target → same outreach item (no duplicates)');
const tooLong: any = await call('prepare_outreach', { entity_type: 'person', entity_id: 'p9', target_name: 'Leo', draft: 'x'.repeat(260) });
A(tooLong.__error && /200/.test(tooLong.__error), 'over-long LinkedIn note refused');
const s1: any = await call('log_outreach_status', { outreach_id: o1.outreach.id, action: 'confirmed_sent' });
A(s1.ok && s1.outreach.status === 'sent' && s1.daily.used === 1, 'confirmed_sent recorded');
const due: any = await call('list_due_reminders', { within_hours: 24 * 6 });
A(due.reminders.some((x: any) => x.kind === 'outreach' && x.ref_id === o1.outreach.id), 'follow-up reminder scheduled');
await call('update_interest_controls', { linkedin_daily_cap: 1 });
const o2: any = await call('prepare_outreach', { entity_type: 'person', entity_id: 'p2', target_name: 'Leo Martins', company: 'Ramp' });
const s2: any = await call('log_outreach_status', { outreach_id: o2.outreach.id, action: 'confirmed_sent' });
A(s2.ok === false && s2.reason === 'daily_cap', 'daily LinkedIn cap enforced');

const rem: any = await call('create_reminder', { kind: 'event', ref_id: 'ev-1', title: 'Career fair', due_at: new Date(Date.now() + 36e5).toISOString() });
const rem2: any = await call('create_reminder', { kind: 'event', ref_id: 'ev-1', title: 'Career fair', due_at: rem.reminder.due_at });
A(rem2.reminder.id === rem.reminder.id, 'reminders idempotent');
A((await call('create_reminder', { kind: 'job', ref_id: 'x', title: 'old', due_at: '2020-01-01T00:00:00Z' }) as any).__error, 'past reminder refused');
const sn: any = await call('snooze_or_complete_reminder', { reminder_id: rem.reminder.id, action: 'snooze', snooze_hours: 48 });
A(sn.reminder.status === 'snoozed' && Date.parse(sn.reminder.due_at) > Date.now() + 47 * 36e5, 'snoozed 48h');
const dn: any = await call('snooze_or_complete_reminder', { reminder_id: rem.reminder.id, action: 'done' }); A(dn.reminder.status === 'done', 'completed');

await call('update_interest_controls', { nudges_muted: true });
const m: any = await call('generate_proactive_recommendations', {}); A(m.items.length === 0 && m.skipped === 'muted', 'muted → no unprompted nudges');
const asked: any = await call('generate_proactive_recommendations', { unprompted: false }); A(asked.items.length > 0, 'asked directly → still answers when muted');
await call('update_interest_controls', { learning_paused: true });
const n0 = (await call('get_interest_profile') as any).signals_90d; await call('record_user_signal', { kind: 'save', entity_type: 'job', entity_id: 'zz', features: {} });
A((await call('get_interest_profile') as any).signals_90d === n0, 'paused learning records nothing');
const rs: any = await call('update_interest_controls', { reset: 'all', learning_paused: false });
A(rs.reset.signals_deleted > 0 && rs.profile.signals_90d === 0, 'reset wipes learned signals');

const res = (await client.listResources()).resources.map(x => x.uri);
A(res.includes('caravan://me/interest-profile') && res.includes('caravan://me/reminders/due'), 'resources listed');
const rr: any = await client.readResource({ uri: 'caravan://me/outreach/' + o1.outreach.id }); A(JSON.parse(rr.contents[0].text).id === o1.outreach.id, 'outreach resource template');
A(draftNote({ first_name: 'A', your_name: 'B', event: 'x'.repeat(300) }).length <= 200, 'template trims to limit');

// ---- Pass 282: niche tools over MCP ----
{
  const { SAMPLE } = await import('./niche-fixtures.js');
  const st2 = new MemoryStore(); st2.raw = SAMPLE;
  const srv2 = buildServer({ store: st2, catalogDir: process.env.CARAVAN_DATA_DIR || '../prototype-v2', city: 'Atlanta, GA' });
  const [c2, s2] = InMemoryTransport.createLinkedPair(); const cl2 = new Client({ name: 'smoke2', version: '1' }); await Promise.all([srv2.connect(s2), cl2.connect(c2)]);
  const call2 = async (name: string, args: Record<string, unknown> = {}) => { const r: any = await cl2.callTool({ name, arguments: args }); return r.isError ? { __error: r.content?.[0]?.text } : r.structuredContent; };
  const names = (await cl2.listTools()).tools.map(t => t.name);
  A(['get_niche_profile', 'update_niche_controls', 'suggest_niche_angles', 'draft_niche_content'].every(n => names.includes(n)), 'niche tools listed');
  const np: any = await call2('get_niche_profile'); A(np.themes?.length >= 3 && np.themes[0].sources.length === 3, 'niche profile over MCP');
  A(!JSON.stringify(np).match(/Peachtree|404-555|example\.com|Urgent Care/), 'no raw details in profile output');
  await call2('update_niche_controls', { hide: [np.themes[0].key], sources: { places: false } });
  const np2: any = await call2('get_niche_profile'); A(!np2.themes.some((t: any) => t.key === np.themes[0].key) && np2.used.place === 0, 'hide + source off applied');
  const ang: any = await call2('suggest_niche_angles', {}); A(ang.angles.length >= 2, 'angles over MCP');
  const dr: any = await call2('draft_niche_content', { angle_id: ang.angles[0].id }); A(dr.checks?.ok && dr.generator === 'template' && dr.why, 'draft over MCP');
  await call2('update_niche_controls', { reset: true }); const np3: any = await call2('get_niche_profile'); A(np3.themes[0].key === np.themes[0].key, 'reset restores');
  await call2('update_niche_controls', { paused: true }); const ang2: any = await call2('suggest_niche_angles', {}); A(ang2.angles.length === 0 && /paused/i.test(ang2.note), 'paused = no angles');
}
console.log(`${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
