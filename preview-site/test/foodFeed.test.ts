import { describe, it, expect } from 'vitest';
import { verifyTags, classify, handleFoodFeed, abroad } from '../src/routes/foodFeed';
const keys = (t: { key: string }[]) => t.map(x => x.key).sort();

describe('food feed tags are confirmation-only', () => {
  it('never infers diet from a dish name', () => {
    expect(keys(verifyTags('Trying the best butter chicken in Atlanta', 'So creamy!'))).toEqual([]);
    expect(keys(verifyTags('Paneer tikka at a new spot', ''))).toEqual([]);
  });
  it('accepts outright creator statements with evidence', () => {
    const t = verifyTags('100% HALAL smash burgers in Queens', 'Fully zabiha, family-run.');
    expect(keys(t)).toEqual(['halal']); expect(t[0].by).toBe('creator'); expect(t[0].evidence.toLowerCase()).toContain('halal');
    expect(keys(verifyTags('Vegan Ethiopian platter', ''))).toEqual(['cuisine:african', 'vegetarian']);
  });
  it('rejects negations and "options"', () => {
    expect(keys(verifyTags('Is this cart halal? We asked', ''))).toEqual([]);
    expect(keys(verifyTags('Steakhouse with vegetarian options', ''))).toEqual([]);
    expect(keys(verifyTags('Not halal but worth it', ''))).toEqual([]);
  });
  it('price tags need a stated amount', () => {
    expect(keys(verifyTags('Cheap eats near campus', 'super affordable'))).toEqual([]);
    expect(keys(verifyTags('$7 lunch combo near GSU', ''))).toEqual(['under-10', 'under-15']);
    expect(keys(verifyTags('Best eats', 'Everything here is under $15 per plate'))).toEqual(['under-15']);
    expect(keys(verifyTags('$12 and $25 plates', ''))).toEqual([]);
  });
  it('rejects the live false positives', () => {
    expect(keys(verifyTags('The NYC Taco Truck Making $10.5 Million A Year', ''))).toEqual([]);
    expect(keys(verifyTags('Crispy Porchetta and Caviar-Topped Pasta', '02:30 Porchetta Prep 05:13 Vegan Goddess Ragu Preparation'))).toEqual([]);
    expect(keys(verifyTags('The Brutal Business Of Texas BBQ', 'WATCH MORE SMALL BUSINESS VIDEOS: Why Halal BBQ Is Taking Over Texas https://youtu.be/x'))).toEqual([]);
    expect(keys(verifyTags('Street food in Lucknow', "Abhishek's vegetarian kebabs at Chaap Wale"))).toEqual(['cuisine:south-asian'].filter(() => false));
    expect(keys(verifyTags('Lunch in Queens', 'This is a fully vegetarian restaurant run by a Gujarati family.'))).toEqual(['cuisine:south-asian', 'vegetarian']);
  });
  it('team tags carry their source', () => {
    const t = verifyTags('Kebab spot', '', ['halal', 'bogus']); expect(keys(t)).toEqual(['halal']); expect(t[0].by).toBe('team');
  });
  it('classifies streams from the creator words', () => {
    expect(classify('Taco Bell’s NEW limited-time menu tested', '')).toBe('lto_drop');
    expect(classify('$5 meal prep for a broke student week', '')).toBe('budget_deal');
    expect(classify('Best Korean grocery store tour in Duluth', '')).toBe('cultural_spot');
  });
});

describe('handler', () => {
  it('serves vetted RSS items with tags and never stock images', async () => {
    const xml = `<feed><entry><yt:videoId>abcdefghijk</yt:videoId><title>Halal food tour of Atlanta</title><link rel="alternate" href="https://www.youtube.com/watch?v=abcdefghijk"/><author><name>Eater</name></author><published>${new Date().toISOString()}</published><media:group><media:thumbnail url="https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg"/><media:description>Every stop is 100% halal.</media:description></media:group></entry></feed>`;
    const F = (async (u: any) => String(u).includes('feeds/videos.xml') ? new Response(xml) : new Response('{}', { status: 404 })) as typeof fetch;
    const r = await handleFoodFeed(new Request('https://x/api/food-feed?city=Atlanta%2C%20GA&tags=halal'), { FFEED_FETCH: F } as any, new URL('https://x/api/food-feed?city=Atlanta%2C%20GA&tags=halal'));
    const j: any = await r.json();
    expect(j.items.length).toBeGreaterThan(0); expect(j.items[0].confirmedTags.some((t: any) => t.key === 'halal')).toBe(true);
    expect(j.items.every((i: any) => !/pexels|unsplash/.test(i.thumbnail.url))).toBe(true);
  });
});

describe('US-first', () => {
  it('drops videos set abroad unless a US place is named', () => {
    expect(abroad("I Found Caribbean Food Paradise in St. Lucia!! 🇱🇨")).toBe(true);
    expect(abroad("$5 DUMPLING BUFFET! I Traveled 2 HOURS for Taiwan's ONLY All You Can Eat")).toBe(true);
    expect(abroad('Must Try Food In Georgia As Vegetarian 🌱🇬🇪')).toBe(true);
    expect(abroad('Best Taiwanese food in Queens')).toBe(false);
    expect(abroad('Indian food tour of Atlanta')).toBe(false);
    expect(abroad('Top 10 must-try restaurants on Buford Highway')).toBe(false);
    expect(abroad('Halal food cart in NYC 🇺🇸')).toBe(false);
  });
});
