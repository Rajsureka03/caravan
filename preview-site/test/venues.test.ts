import { describe, it, expect } from 'vitest';
import { normalizeVenueSources, snippet, tagFromLabels, tagFromCaption, venueHours } from '../src/routes/venueModel';
import { handleVenueCards, handleVenuePhoto } from '../src/routes/venues';

const G = { id: 'gid1', displayName: { text: 'Biryani House' }, formattedAddress: '1 Main St, Atlanta, GA', location: { latitude: 33.7812, longitude: -84.3841 },
  primaryTypeDisplayName: { text: 'Indian Restaurant' }, googleMapsUri: 'https://maps.google.com/?cid=1', rating: 4.6, userRatingCount: 1240, priceLevel: 'PRICE_LEVEL_MODERATE',
  addressComponents: [{ longText: 'Midtown', types: ['neighborhood', 'political'] }],
  reviews: [{ rating: 5, text: { text: 'Short.' }, authorAttribution: { displayName: 'A' } },
    { rating: 5, text: { text: 'The Hyderabadi biryani is the real thing, layered and fragrant. Call 404-555-0100 for pickup. Portions are huge and the raita is great too, honestly.' }, relativePublishTimeDescription: 'a week ago', authorAttribution: { displayName: 'Priya S.', uri: 'https://maps.google.com/u/1' } }],
  photos: [{ name: 'places/gid1/photos/p0', authorAttributions: [{ displayName: 'Ana', uri: 'https://maps.google.com/u/a' }] }, { name: 'places/gid1/photos/p1' }, { name: 'places/gid1/photos/p2' }, { name: 'places/gid1/photos/p3' }],
  servesVegetarianFood: true, servesBeer: true };
const TA = { details: { location_id: '987', name: 'Biryani House', rating: '4.5', num_reviews: '321', rating_image_url: 'https://static.tacdn.com/img/4.5.svg', web_url: 'https://www.tripadvisor.com/r987', price_level: '$$ - $$$', cuisine: [{ localized_name: 'Indian' }] },
  reviews: [{ text: 'Great biryani and very friendly staff, we came back the next week with friends from class.', rating: 5, user: { username: 'foodie22' }, published_date: '2026-11-02T00:00:00Z', url: 'https://www.tripadvisor.com/rv1' }],
  photos: [{ caption: 'Mango lassi', images: { medium: { url: 'https://media.tacdn.com/1.jpg' } }, user: { username: 'foodie22' } }] };
const photoUrl = (n: string, w: number) => `/api/venue-photo?p=${encodeURIComponent(n)}&w=${w}`;

describe('venue model', () => {
  it('merges Google + Tripadvisor with attribution and clean snippets', () => {
    const v = normalizeVenueSources('k', G as any, TA as any, { photoUrl, picks: [{ source: 'google', index: 1, tag: 'Mains' }, { source: 'google', index: 2, tag: 'Mains' }, { source: 'tripadvisor', index: 0, tag: 'Drinks' }, { source: 'google', index: 3, tag: 'Desserts' }] });
    expect(v.name).toBe('Biryani House'); expect(v.price).toBe('$$'); expect(v.area).toBe('Midtown'); expect(v.vibe).toBe('Indian Restaurant');
    expect(v.serves).toEqual(['Vegetarian', 'Beer']);
    const g = v.reviews.find(r => r.source === 'google')!, t = v.reviews.find(r => r.source === 'tripadvisor')!;
    expect(g.rating).toBe(4.6); expect(g.count).toBe(1240); expect(g.snippets).toHaveLength(1); expect(g.snippets[0].author).toBe('Priya S.');
    expect(g.snippets[0].text).not.toMatch(/404-555/); expect(g.snippets[0].text.length).toBeLessThanOrEqual(161);
    expect(t.rating).toBe(4.5); expect(t.count).toBe(321); expect(t.ratingImage).toMatch(/tacdn/); expect(t.url).toMatch(/tripadvisor/);
    // variety first: Mains, Drinks, Desserts before a second Mains
    expect(v.dishes.map(d => d.tag)).toEqual(['Mains', 'Drinks', 'Desserts']);
    expect(v.dishes[0].src).toBe('/api/venue-photo?p=places%2Fgid1%2Fphotos%2Fp1&w=480');
    expect(v.dishes[1].source).toBe('tripadvisor');
  });
  it('works with one source and with no photos', () => {
    const v = normalizeVenueSources('k', null, TA as any, { photoUrl });
    expect(v.reviews.map(r => r.source)).toEqual(['tripadvisor']); expect(v.dishes).toEqual([]); expect(v.price).toBe('$$-$$$'); expect(v.vibe).toBe('Indian');
    const w = normalizeVenueSources('k', { ...G, reviews: [], rating: undefined } as any, null, { photoUrl });
    expect(w.reviews).toEqual([]); expect(w.name).toBe('Biryani House');
  });
  it('snippets and tags', () => {
    expect(snippet('a'.repeat(400)).length).toBeLessThanOrEqual(161);
    expect(tagFromLabels([{ label: 'red wine', score: 0.4 }], 'night')).toBe('Drinks');
    expect(tagFromLabels([{ label: 'espresso', score: 0.4 }], 'food')).toBe('Coffee');
    expect(tagFromLabels([{ label: 'trifle', score: 0.3 }])).toBe('Desserts');
    expect(tagFromLabels([{ label: 'restaurant, eating house', score: 0.9 }])).toBeNull();
    expect(tagFromLabels([{ label: 'pizza', score: 0.02 }])).toBeNull();
    expect(tagFromCaption('Spicy margarita')).toBe('Drinks'); expect(tagFromCaption('The dining room')).toBeNull();
  });
});

describe('venue route', () => {
  const req = (items: unknown[], origin = 'https://caravan.rajsureka03.workers.dev') => new Request('https://caravan.rajsureka03.workers.dev/api/venue-cards', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ items }) });
  const url = new URL('https://caravan.rajsureka03.workers.dev/api/venue-cards');
  const fake = async (u: string) => {
    if (u.includes('places:searchText')) return new Response(JSON.stringify({ places: [G] }));
    if (u.includes('/media?')) return new Response(JSON.stringify({ photoUri: 'https://lh3.googleusercontent.com/x' + u.match(/photos\/(p\d)/)?.[1] }));
    if (u.includes('location/search')) return new Response(JSON.stringify({ data: [{ location_id: 987, name: 'Biryani House' }] }));
    if (u.includes('/details')) return new Response(JSON.stringify(TA.details));
    if (u.includes('/reviews')) return new Response(JSON.stringify({ data: TA.reviews }));
    if (u.includes('/photos')) return new Response(JSON.stringify({ data: TA.photos }));
    return new Response(new Uint8Array([1, 2, 3]));   // image bytes
  };
  const AI = { run: async (_m: string, i: any) => [{ label: i.image.length === 3 ? 'plate' : 'x', score: 0.5 }] };
  it('503 with no keys, 403 cross-site', async () => {
    expect((await handleVenueCards(req([]), {}, url, fake as any)).status).toBe(503);
    expect((await handleVenueCards(req([], 'https://evil.example'), { GOOGLE_PLACES_KEY: 'k' }, url, fake as any)).status).toBe(403);
  });
  it('builds cards from both sources', async () => {
    const r = await handleVenueCards(req([{ id: 'p1', n: 'Biryani House', lat: 33.7812, lng: -84.3841, k: 'food' }]), { GOOGLE_PLACES_KEY: 'k', TRIPADVISOR_KEY: 't', AI }, url, fake as any);
    expect(r.status).toBe(200); const d: any = await r.json();
    expect(d.sources).toEqual({ google: true, tripadvisor: true });
    const c = d.cards.p1; expect(c.reviews.map((x: any) => x.source)).toEqual(['google', 'tripadvisor']); expect(c.dishes.length).toBe(3); expect(c.dishes.every((x: any) => x.tag === 'Mains')).toBe(true);
    expect(r.headers.get('cache-control')).toBe('no-store');
  });
  it('rejects a place that is far away or a different name', async () => {
    const far = async (u: string) => u.includes('searchText') ? new Response(JSON.stringify({ places: [{ ...G, location: { latitude: 34.5, longitude: -84.3 } }] })) : fake(u);
    const r: any = await (await handleVenueCards(req([{ id: 'p1', n: 'Biryani House', lat: 33.7812, lng: -84.3841 }]), { GOOGLE_PLACES_KEY: 'k' }, url, far as any)).json();
    expect(r.cards.p1).toBeNull();
  });
  it('photo proxy validates and redirects without caching', async () => {
    const u = new URL('https://caravan.rajsureka03.workers.dev/api/venue-photo?p=places/gid1/photos/p0&w=480');
    const r = await handleVenuePhoto(new Request(u), { GOOGLE_PLACES_KEY: 'k' }, u, fake as any);
    expect(r.status).toBe(302); expect(r.headers.get('location')).toMatch(/googleusercontent/); expect(r.headers.get('cache-control')).toBe('no-store');
    const bad = new URL('https://caravan.rajsureka03.workers.dev/api/venue-photo?p=../../etc');
    expect((await handleVenuePhoto(new Request(bad), { GOOGLE_PLACES_KEY: 'k' }, bad, fake as any)).status).toBe(400);
  });
});

describe('opening hours (Pass 308)', () => {
  it('reads open / closed / temporarily closed from Google, and nothing when Google has no hours', () => {
    expect(venueHours({ currentOpeningHours: { openNow: true, nextCloseTime: '2026-12-12T04:00:00Z' } } as any)).toEqual({ status: 'open', nextChange: '2026-12-12T04:00:00.000Z' });
    expect(venueHours({ currentOpeningHours: { openNow: false, nextOpenTime: '2026-12-12T16:00:00Z' } } as any)).toEqual({ status: 'closed', nextChange: '2026-12-12T16:00:00.000Z' });
    expect(venueHours({ businessStatus: 'CLOSED_TEMPORARILY', currentOpeningHours: { openNow: true } } as any)).toEqual({ status: 'temp_closed', nextChange: null });
    expect(venueHours({ businessStatus: 'CLOSED_PERMANENTLY' } as any)!.status).toBe('perm_closed');
    expect(venueHours({ displayName: { text: 'x' } } as any)).toBeNull();
    expect(venueHours(null)).toBeNull();
    expect(normalizeVenueSources('k', { ...G, currentOpeningHours: { openNow: true } } as any, null, { photoUrl, picks: [] }).hours).toEqual({ status: 'open', nextChange: null });
  });
});
