import { describe, it, expect } from 'vitest';
import { igFromGraph, instagramGraph, handleCuratedFeed } from '../src/routes/curatedFeed';

const REEL = { id: '1', caption: 'Diwali night on campus #internationalstudents #Atlanta', media_type: 'VIDEO', media_product_type: 'REELS', thumbnail_url: 'https://cdn.example/t.jpg', permalink: 'https://www.instagram.com/reel/Cabc12345/', timestamp: '2026-12-01T10:00:00+0000', username: 'caravan', like_count: 40 };
const PHOTO = { id: '2', caption: 'Welcome week', media_type: 'IMAGE', media_url: 'https://cdn.example/p.jpg', permalink: 'https://www.instagram.com/p/Dxyz67890/', timestamp: '2026-12-02T10:00:00+0000' };
const mockFetch = (routes: Record<string, any>, calls: string[]) => (async (u: any) => { const s = String(u); calls.push(s);
  for (const k of Object.keys(routes)) if (s.includes(k)) return new Response(JSON.stringify(routes[k]), { status: 200 });
  return new Response('<html></html>', { status: 404 }); }) as typeof fetch;

describe('Instagram Graph API source', () => {
  it('maps media to feed items with embeds and hashtags', () => {
    const a = igFromGraph(REEL, 'Atlanta, GA')!;
    expect(a.id).toBe('instagram:Cabc12345'); expect(a.isShort).toBe(true); expect(a.thumbnailUrl).toBe('https://cdn.example/t.jpg');
    expect(a.embedUrl).toBe('https://www.instagram.com/p/Cabc12345/embed/captioned/'); expect(a.creator).toBe('@caravan'); expect(a.tags).toContain('internationalstudents'); expect(a.source).toBe('ig-graph');
    const b = igFromGraph(PHOTO, null)!; expect(b.isShort).toBe(false); expect(b.thumbnailUrl).toBe('https://cdn.example/p.jpg');
    expect(igFromGraph({ permalink: 'https://example.com/x' }, null)).toBeNull();
  });
  it('Instagram-login token reads the account’s own media only', async () => {
    const calls: string[] = [];
    const L = await instagramGraph({ IG_GRAPH_TOKEN: 't0k' }, mockFetch({ 'graph.instagram.com/v21.0/me/media': { data: [REEL, PHOTO] } }, calls), null);
    expect(L.map(i => i.id)).toEqual(['instagram:Cabc12345', 'instagram:Dxyz67890']); expect(calls.length).toBe(1); expect(calls[0]).not.toContain('business_discovery');
  });
  it('business id adds Business Discovery for curated handles', async () => {
    const calls: string[] = [];
    const L = await instagramGraph({ IG_GRAPH_TOKEN: 't0k', IG_GRAPH_BUSINESS_ID: '1789', CURATED_IG_HANDLES: '@eater, atlantafoodie' },
      mockFetch({ 'business_discovery.username(eater)': { business_discovery: { username: 'eater', media: { data: [PHOTO] } } }, 'business_discovery.username(atlantafoodie)': { business_discovery: { username: 'atlantafoodie', media: { data: [] } } }, '/1789/media': { data: [REEL] } }, calls), null);
    expect(calls.length).toBe(3); expect(L.find(i => i.id === 'instagram:Dxyz67890')!.creator).toBe('@eater');
    expect(calls.every(c => c.startsWith('https://graph.facebook.com/'))).toBe(true);
  });
  it('feed reports graph as the Instagram source and never calls a scraper', async () => {
    const calls: string[] = [];
    const env = { IG_GRAPH_TOKEN: 't0k', CFEED_FETCH: mockFetch({ 'graph.instagram.com': { data: [REEL] } }, calls) };
    const r = await handleCuratedFeed(new Request('https://x/api/curated-feed?city=Atlanta%2C%20GA'), env as any, new URL('https://x/api/curated-feed?city=Atlanta%2C%20GA'));
    const j: any = await r.json(); expect(j.sources.instagram).toBe('graph'); expect(j.items.some((i: any) => i.id === 'instagram:Cabc12345')).toBe(true);
    expect(calls.some(c => /apify|scrap/i.test(c))).toBe(false);
  });
});
