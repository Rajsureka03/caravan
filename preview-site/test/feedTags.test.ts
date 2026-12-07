// Feed tags (Pass 186): AI category pills + public place for a new Feed post. Run: npm test (in preview-site/)
import { describe, it, expect } from 'vitest';
import { cleanFeedTags, handleFeedTags, FEED_TAGS } from '../src/routes/feedTags';

const URL0 = 'https://caravan.test/api/feed-tags';
const IMG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';
let ip = 0;
const post = (b: unknown, h: Record<string, string> = {}) => new Request(URL0, { method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b), headers: { 'cf-connecting-ip': '10.1.0.' + (++ip), ...h } });
const ENV = { ANTHROPIC_API_KEY: 'k' };

describe('cleanFeedTags', () => {
  it('keeps known tags only, max 3, no repeats', () => {
    expect(cleanFeedTags({ tags: ['food', 'FOOD', 'politics', 'city', 'nightlife', 'campus'] }).tags).toEqual(['food', 'city', 'nightlife']);
    expect(cleanFeedTags({}).tags).toEqual([]);
    expect(Object.keys(FEED_TAGS)).toContain('travel');
  });
  it('keeps a place only when confident, public-looking and short', () => {
    expect(cleanFeedTags({ tags: [], place: { name: 'Ponce City Market', confidence: 'high' } }).place).toEqual({ name: 'Ponce City Market', confidence: 'high' });
    expect(cleanFeedTags({ place: { name: 'Ponce City Market', confidence: 'low' } }).place).toBeNull();
    expect(cleanFeedTags({ place: { name: '123 Peachtree Street', confidence: 'high' } }).place).toBeNull();
    expect(cleanFeedTags({ place: { name: 'x', confidence: 'high' } }).place).toBeNull();
    expect(cleanFeedTags({ place: null }).place).toBeNull();
  });
});

describe('POST /api/feed-tags', () => {
  it('returns tags and place from the model, sending the picture first and the caption as data', async () => {
    let seen: any; const r = await handleFeedTags(post({ caption: 'Best momos at Ponce City Market!', image: IMG, kind: 'photo', city: 'Atlanta, GA' }), ENV, new URL(URL0),
      async a => { seen = a; return 'Sure: {"tags":["food","city"],"place":{"name":"Ponce City Market","confidence":"high"}}'; });
    expect(r.status).toBe(200); expect(await r.json()).toEqual({ tags: ['food', 'city'], place: { name: 'Ponce City Market', confidence: 'high' } });
    expect(seen.image.type).toBe('image/jpeg'); expect(seen.text).toContain('<post>'); expect(seen.text).toContain('Atlanta, GA');
  });
  it('unreadable model output gives no tags and no place (the app falls back)', async () => {
    const r = await handleFeedTags(post({ caption: 'hi', image: IMG }), ENV, new URL(URL0), async () => 'no json here');
    expect(await r.json()).toEqual({ tags: [], place: null });
  });
  it('rejects a missing image, other sites, and runs without a key as not configured', async () => {
    expect((await handleFeedTags(post({ caption: 'x' }), ENV, new URL(URL0), async () => '{}')).status).toBe(400);
    expect((await handleFeedTags(post({ caption: 'x', image: IMG }, { origin: 'https://evil.test' }), ENV, new URL(URL0), async () => '{}')).status).toBe(403);
    expect((await handleFeedTags(post({ caption: 'x', image: IMG }), {}, new URL(URL0))).status).toBe(503);
    expect((await handleFeedTags(post('{'), ENV, new URL(URL0), async () => '{}')).status).toBe(400);
  });
  it('a model error never leaks details', async () => {
    const r = await handleFeedTags(post({ caption: 'x', image: IMG }), ENV, new URL(URL0), async () => { throw new Error('boom'); });
    expect(r.status).toBe(500); expect(await r.json()).toEqual({ error: 'server_error' });
  });
});
