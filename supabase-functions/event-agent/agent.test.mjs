// Tests for the EventRegistrationAgent (agent.ts). Run:  node agent.test.mjs   (transpiles agent.ts with esbuild)
// Every outside call is mocked: the database, Eventbrite's orders API and Campus Labs Engage's RSVP endpoint.
import { transformSync } from 'esbuild';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(mkdtempSync(join(tmpdir(), 'agent-')), 'agent.mjs');
writeFileSync(out, transformSync(readFileSync(join(here, 'agent.ts'), 'utf8'), { loader: 'ts', format: 'esm' }).code);
const { runAgent, detect, evKeys } = await import(pathToFileURL(out).href);

const EB = { id: 'e1', url: 'https://www.eventbrite.com/e/diwali-night-tickets-123456789012', title: 'Diwali night', start: '2026-12-20T23:00:00Z' };
const CL = { id: 'e2', url: 'https://gatech.campuslabs.com/engage/event/987654', title: 'Intl coffee hour', start: '2026-12-10T15:00:00Z', source: 'Campus Engage' };
const MU = { id: 'e3', url: 'https://www.meetup.com/abc/events/316895918/', title: 'Language exchange', start: '2026-12-11T00:00:00Z' };
const res = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
function deps(over = {}) {
  const saved = [], calls = [];
  const d = { saved, calls,
    findRows: async () => [], saveRow: async r => { saved.push(r); },
    profile: async () => ({ first_name: 'Ana', last_name: 'Diaz', email: 'ana@gatech.edu', school: 'Georgia Tech', school_unitid: 139755, major: 'CS', grad_year: '2027' }),
    eventbriteToken: async () => null, eventbriteConfigured: false, engageTenant: async () => null,
    fetch: async (u, init) => { calls.push({ u, init }); throw new Error('unexpected fetch ' + u); }, ...over };
  return d;
}
let n = 0; const test = async (name, fn) => { await fn(); n++; console.log('ok', name); };

await test('detects platforms and ids', () => {
  assert.deepEqual(detect(EB), { platform: 'EVENTBRITE', external_event_id: '123456789012', label: 'Eventbrite' });
  assert.equal(detect(CL).platform, 'CAMPUS_LABS'); assert.equal(detect(CL).external_event_id, '987654');
  assert.equal(detect(MU).external_event_id, '316895918');
  assert.equal(detect({ url: 'https://lionhub.columbia.edu/AG003538/rsvp?id=377771', source: 'Campus Engage' }).external_event_id, '377771');
  assert.equal(evKeys(EB.url, EB.title, EB.start)[0], 'eb:123456789012');
});
await test('already confirmed -> REGISTERED without any outside call', async () => {
  const d = deps({ findRows: async () => [{ event_key: 'eb:123456789012', external_registration_status: 'confirmed', external_confirmation_id: '555' }] });
  const r = await runAgent(EB, d); assert.equal(r.state, 'REGISTERED'); assert.equal(r.confirmation_code, '555'); assert.equal(d.calls.length, 0);
});
await test('Eventbrite: linked account with a matching order -> REGISTERED + order id saved', async () => {
  const d = deps({ eventbriteToken: async () => 'tok', fetch: async (u, i) => { d.calls.push(u); assert.equal(i.headers.Authorization, 'Bearer tok'); return res(200, { orders: [{ id: 'O-9', event_id: '123456789012', status: 'placed' }] }); } });
  const r = await runAgent(EB, d); assert.equal(r.state, 'REGISTERED'); assert.equal(r.confirmation_code, 'O-9');
  assert.equal(d.saved[0].external_registration_status, 'confirmed'); assert.equal(d.saved[0].external_confirmation_id, 'O-9'); assert.equal(d.saved[0].platform, 'EVENTBRITE');
});
await test('Eventbrite: refunded order does not count; no order -> ACTION_REQUIRED packet', async () => {
  const d = deps({ eventbriteToken: async () => 'tok', fetch: async () => res(200, { orders: [{ id: 'O-1', event_id: '123456789012', status: 'refunded' }] }) });
  const r = await runAgent(EB, d); assert.equal(r.state, 'ACTION_REQUIRED'); assert.equal(r.action_type, 'COMPLETE_ON_PLATFORM'); assert.equal(r.handoff_url, EB.url);
  assert.equal(r.packet.full_name, 'Ana Diaz'); assert.equal(r.packet.email, 'ana@gatech.edu'); assert.equal(d.saved[0].external_registration_status, 'pending_external');
});
await test('Eventbrite: expired token -> step failed, still a packet (never a dead end)', async () => {
  const d = deps({ eventbriteToken: async () => 'tok', fetch: async () => res(401, {}) });
  const r = await runAgent(EB, d); assert.equal(r.state, 'ACTION_REQUIRED'); assert.equal(r.steps.find(s => s.key === 'eventbrite').status, 'failed');
});
await test('Eventbrite: not linked + app configured -> CONNECT_EVENTBRITE suggested', async () => {
  const r = await runAgent(EB, deps({ eventbriteConfigured: true })); assert.equal(r.action_type, 'CONNECT_EVENTBRITE'); assert.equal(r.connect_eventbrite, true);
});
await test('Campus Labs: school with an Engage key -> POST RSVP with X-Engage-Api-Key -> REGISTERED', async () => {
  const d = deps({ engageTenant: async u => (assert.equal(u, 139755), { base_url: 'https://engage-api.campuslabs.com', rsvp_path: '/api/v3.0/events/event/{eventId}/rsvp', api_key: 'esk_test' }),
    fetch: async (u, i) => { d.calls.push(u); assert.equal(u, 'https://engage-api.campuslabs.com/api/v3.0/events/event/987654/rsvp'); assert.equal(i.method, 'POST');
      assert.equal(i.headers['X-Engage-Api-Key'], 'esk_test'); assert.deepEqual(JSON.parse(i.body), { eventId: '987654', email: 'ana@gatech.edu', attending: true }); return res(201, { id: 4242 }); } });
  const r = await runAgent(CL, d); assert.equal(r.state, 'REGISTERED'); assert.equal(r.confirmation_code, '4242'); assert.equal(d.saved[0].external_confirmation_id, '4242');
});
await test('Campus Labs: Engage refuses (403) -> packet, step failed', async () => {
  const d = deps({ engageTenant: async () => ({ base_url: 'https://x.campuslabs.com', rsvp_path: '/rsvp/{eventId}', api_key: 'k' }), fetch: async () => res(403, {}) });
  const r = await runAgent(CL, d); assert.equal(r.state, 'ACTION_REQUIRED'); assert.equal(r.steps.find(s => s.key === 'campus').status, 'failed');
});
await test('Campus Labs: school not signed on -> no outside call, packet', async () => {
  const d = deps(); const r = await runAgent(CL, d); assert.equal(r.state, 'ACTION_REQUIRED'); assert.equal(d.calls.length, 0); assert.equal(r.steps.find(s => s.key === 'campus').status, 'skipped');
});
await test('Meetup: always the packet (no API without Meetup Pro)', async () => {
  const r = await runAgent(MU, deps()); assert.equal(r.state, 'ACTION_REQUIRED'); assert.equal(r.platform, 'MEETUP'); assert.equal(r.source_label, 'Meetup');
});
await test('no link -> FAILED no_link', async () => { const r = await runAgent({ id: 'x', url: 'javascript:alert(1)' }, deps()); assert.equal(r.state, 'FAILED'); });
await test('database down -> still answers', async () => {
  const r = await runAgent(MU, deps({ findRows: async () => { throw new Error('db'); }, saveRow: async () => { throw new Error('db'); } })); assert.equal(r.state, 'ACTION_REQUIRED');
});
console.log(`\n${n} tests passed`);
