import { describe, expect, it } from 'vitest';
import { handle } from '../src/index';

const env = { MOCK: '1', ALLOWED_ORIGINS: 'http://localhost:3000' };
const get = async (path: string, member?: string) => {
  const r = await handle(new Request('http://api' + path, { headers: member ? { 'x-mock-member': member } : {} }), env);
  return { status: r.status, body: await r.json() as any };
};
const LUCIA = 'aaaaaaaa-0000-4000-8000-000000000003', PRIYA = 'aaaaaaaa-0000-4000-8000-000000000006';

describe('worker routes (mock store)', () => {
  it('events: ranks, explains, and paginates', async () => {
    const { status, body } = await get('/v1/events');
    expect(status).toBe(200);
    expect(body.items.length).toBeGreaterThan(3);
    expect(body.items[0].reasons.length).toBeGreaterThan(0);
    for (let i = 1; i < body.items.length; i++) expect(body.items[i - 1].score).toBeGreaterThanOrEqual(body.items[i].score);
  });
  it('events: a hyper-specific filter relaxes instead of returning nothing', async () => {
    const { body } = await get('/v1/events?topics=h1b&lenses=holiday:diwali&radius=1');
    expect(body.items.length).toBeGreaterThan(0);
    expect(body.relaxations.length).toBeGreaterThan(0);
  });
  it('events: campus-only events need a verified member of that campus', async () => {
    const guest = await get('/v1/events?guest=1&campus=gatech&topics=cpt');
    expect(guest.body.items.some((r: any) => r.item.audience === 'campus')).toBe(false);
    const priya = await get('/v1/events?topics=cpt', PRIYA);
    expect(priya.body.items.some((r: any) => r.item.audience === 'campus')).toBe(true);
  });
  it('feed: composable topics (h1b -> also its parent when thin) and author names', async () => {
    const { body } = await get('/v1/feed?topics=immigration&sort=trusted', LUCIA);
    expect(body.items.every((r: any) => r.item.topics.some((t: string) => ['immigration', 'f1', 'cpt', 'opt', 'stem_opt', 'h1b'].includes(t)) || r.item.evergreen)).toBe(true);
    const all = await get('/v1/feed', PRIYA);
    expect(all.body.items.some((r: any) => r.item.authorName === 'Ananya')).toBe(true);
  });
  it('feed: a pre-arrival student sees arrival content near the top', async () => {
    const { body } = await get('/v1/feed', LUCIA);
    const idx = body.items.findIndex((r: any) => r.item.topics.includes('arrival'));
    expect(idx).toBeGreaterThanOrEqual(0); expect(idx).toBeLessThan(5);
  });
  it('matches: needs sign-in; returns people and pods', async () => {
    expect((await get('/v1/matches?guest=1')).status).toBe(401);
    const { body } = await get('/v1/matches');
    expect(body.matches.length).toBeGreaterThan(0);
    expect(body.pods.existing.length + body.pods.proposed.length).toBeGreaterThan(0);
  });
  it('onboarding validates input', async () => {
    const post = (b: unknown) => handle(new Request('http://api/v1/onboarding', { method: 'POST', body: JSON.stringify(b) }), env);
    expect((await post({ lifeStage: 'pre_arrival', metroId: 'atlanta-ga', interests: ['cricket'] })).status).toBe(400);
    expect((await post({ lifeStage: 'pre_arrival', metroId: 'atlanta-ga', campusId: 'nyu', interests: ['cricket', 'hiking', 'anime'] })).status).toBe(400);
    expect((await post({ lifeStage: 'pre_arrival', metroId: 'atlanta-ga', campusId: 'emory', interests: ['cricket', 'hiking', 'anime'] })).status).toBe(200);
  });
  it('privacy rejects unknown fields and visibilities', async () => {
    const patch = (b: unknown) => handle(new Request('http://api/v1/me/privacy', { method: 'PATCH', body: JSON.stringify(b) }), env);
    expect((await patch({ fieldVisibility: { home_point: 'public' } })).status).toBe(400);
    expect((await patch({ fieldVisibility: { home_region: 'everyone' } })).status).toBe(400);
    expect((await patch({ fieldVisibility: { home_region: 'private' } })).status).toBe(200);
  });
  it('CORS only for allowed origins', async () => {
    const r = await handle(new Request('http://api/v1/catalog', { headers: { origin: 'https://evil.example' } }), env);
    expect(r.headers.get('access-control-allow-origin')).toBeNull();
  });
});
