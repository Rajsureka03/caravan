/* Venue cards (Pass 284, Dec 10, 2026, Raj): Google Places (New) + Tripadvisor Content API for Food & Nightlife cards.
 *
 *  POST /api/venue-cards   { items: [{ id, n, lat, lng, k: 'food' | 'night' }] }  (at most 8; same-site only)
 *    -> { cards: { [id]: VenueCardData | null }, sources: { google: boolean, tripadvisor: boolean } }
 *  GET  /api/venue-photo?p=places/<id>/photos/<ref>&w=480  -> 302 to Google's short-lived photo URL (no-store, same-site)
 *
 * OFF until keys exist (answers 503 not_configured): Raj sets them himself, never in chat or code:
 *   npx wrangler secret put GOOGLE_PLACES_KEY   (Places API (New), server key, quota-capped)
 *   npx wrangler secret put TRIPADVISOR_KEY     (Tripadvisor Content API key, domain-restricted to this site)
 * Either one alone works; the card shows what it has.
 *
 * Terms: Google content and Tripadvisor content are fetched live per request and not stored. Only IDs are cached (Cache
 * API, 30 days): the Google place ID, the Tripadvisor location ID, and which photo positions show food (numbers only).
 * Google: reviews shown with the author's name/link, "Google" label and Maps link; photos with the author attribution.
 * Tripadvisor: its rating bubble image, review count, "Tripadvisor" label and links to the location and each review.
 * Costs: Google bills Text Search with reviews/photos at a higher tier, plus each photo load; cards are fetched only
 * when they scroll into view, in batches of 8, and a Cloudflare rate-limit rule on /api/venue-* is recommended.
 */
import { normalizeVenueSources, tagFromLabels, tagFromCaption, type GPlace, type TaDetails, type TaReview, type TaPhoto, type DishPick, type VenueCardData } from './venueModel';
import { titleMatches } from './placeMedia';

export type VenuesEnv = { GOOGLE_PLACES_KEY?: string; TRIPADVISOR_KEY?: string; AI?: { run(model: string, input: Record<string, unknown>): Promise<any> } };
type FetchFn = (u: string, init?: RequestInit) => Promise<Response>;
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const SITE = 'https://caravan.rajsureka03.workers.dev';
const FIELDS = ['places.id', 'places.displayName', 'places.formattedAddress', 'places.location', 'places.primaryTypeDisplayName', 'places.googleMapsUri', 'places.rating',
  'places.userRatingCount', 'places.priceLevel', 'places.addressComponents', 'places.reviews', 'places.photos', 'places.servesVegetarianFood', 'places.servesCocktails',
  'places.servesBeer', 'places.servesWine', 'places.servesDessert', 'places.servesCoffee',
  'places.businessStatus', 'places.currentOpeningHours.openNow', 'places.currentOpeningHours.nextOpenTime', 'places.currentOpeningHours.nextCloseTime'].join(',');   // Pass 308: live open/closed
const km = (a: number, b: number, c: number, d: number) => { const R = 6371, r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const sameSite = (req: Request, url: URL) => { const from = req.headers.get('origin') || req.headers.get('referer') || ''; try { return !from || new URL(from).host === url.host; } catch { return false; } };

// ---- tiny ID cache (Cache API): place IDs, Tripadvisor location IDs and food-photo positions only ----
const ck = (k: string) => new Request('https://caravan-cache.local/venue/' + encodeURIComponent(k));
async function cget(c: Cache | null, k: string): Promise<any> { if (!c) return null; try { const r = await c.match(ck(k)); return r ? r.json() : null; } catch { return null; } }
function cput(c: Cache | null, k: string, v: unknown, ctx?: { waitUntil(p: Promise<unknown>): void }) { if (!c) return; const p = c.put(ck(k), new Response(JSON.stringify(v), { headers: { 'cache-control': 'max-age=2592000', 'content-type': 'application/json' } })).catch(() => {}); ctx ? ctx.waitUntil(p) : void p; }

async function google(f: FetchFn, key: string, n: string, lat: number, lng: number): Promise<GPlace | null> {
  const r = await f('https://places.googleapis.com/v1/places:searchText', { method: 'POST', signal: AbortSignal.timeout(6000),
    headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS },
    body: JSON.stringify({ textQuery: n, maxResultCount: 3, locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: 400 } } }) });
  if (!r.ok) return null; const d: any = await r.json().catch(() => null);
  return (d?.places || []).find((p: GPlace) => titleMatches(n, p.displayName?.text || '') && p.location?.latitude != null && km(lat, lng, p.location.latitude!, p.location.longitude!) <= 0.5) || null;
}
const ta = (key: string, path: string, q: Record<string, string> = {}) => `https://api.content.tripadvisor.com/api/v1/${path}?${new URLSearchParams({ key, language: 'en', ...q })}`;
async function taGet(f: FetchFn, u: string) { const r = await f(u, { headers: { accept: 'application/json', referer: SITE + '/' }, signal: AbortSignal.timeout(6000) }); return r.ok ? r.json().catch(() => null) : null; }
async function tripadvisor(f: FetchFn, key: string, n: string, lat: number, lng: number, kind: string, cache: Cache | null, ctx?: { waitUntil(p: Promise<unknown>): void }) {
  const idKey = `ta:${n.toLowerCase()}|${lat.toFixed(3)},${lng.toFixed(3)}`; let id: string | null = (await cget(cache, idKey))?.id ?? null;
  if (id === null) {
    const s: any = await taGet(f, ta(key, 'location/search', { searchQuery: n, latLong: `${lat},${lng}`, category: kind === 'night' ? 'restaurants' : 'restaurants', radius: '0.5', radiusUnit: 'km' }));
    const hit = (s?.data || []).find((x: any) => titleMatches(n, x.name || '')); id = hit ? String(hit.location_id) : '';
    cput(cache, idKey, { id }, ctx);
  }
  if (!id) return null;
  const [details, rv, ph] = await Promise.all([taGet(f, ta(key, `location/${id}/details`, { currency: 'USD' })), taGet(f, ta(key, `location/${id}/reviews`)), taGet(f, ta(key, `location/${id}/photos`))]);
  return { details: details as TaDetails | null, reviews: ((rv as any)?.data || []) as TaReview[], photos: ((ph as any)?.data || []) as TaPhoto[] };
}
async function photoUri(f: FetchFn, key: string, name: string, w: number) {
  const m = await f(`https://places.googleapis.com/v1/${name}/media?maxWidthPx=${w}&skipHttpRedirect=true`, { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(6000) });
  if (!m.ok) return ''; const d: any = await m.json().catch(() => null); return String(d?.photoUri || '');
}
async function classify(f: FetchFn, env: VenuesEnv, src: string, kind: 'food' | 'night') {
  if (!env.AI || !src) return null;
  try { const r = await f(src, { signal: AbortSignal.timeout(6000) }); if (!r.ok) return null; const body = await r.arrayBuffer();
    const out: any = await env.AI.run('@cf/microsoft/resnet-50', { image: [...new Uint8Array(body)] }); return tagFromLabels(Array.isArray(out) ? out : out?.result || [], kind);
  } catch { return null; }
}
/** Which photos show food or drink: up to 8 Google photos (small size) and Tripadvisor photos, classified; positions cached. */
async function dishPicks(f: FetchFn, env: VenuesEnv, g: GPlace | null, t: { photos: TaPhoto[] } | null, kind: 'food' | 'night', cache: Cache | null, ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<DishPick[]> {
  const cacheKey = `dish:${g?.id || ''}:${(t as any)?.details?.location_id || ''}`;
  const hit = await cget(cache, cacheKey); if (hit?.picks) return hit.picks as DishPick[];
  const jobs: Promise<DishPick | null>[] = [];
  (g?.photos || []).slice(0, 8).forEach((p, i) => jobs.push((async () => { if (!p.name || !env.GOOGLE_PLACES_KEY) return null; const u = await photoUri(f, env.GOOGLE_PLACES_KEY, p.name, 320); const tag = await classify(f, env, u, kind); return tag ? { source: 'google', index: i, tag } : null; })()));
  (t?.photos || []).slice(0, 5).forEach((p, i) => jobs.push((async () => { const u = p.images?.medium?.url || ''; const tag = (await classify(f, env, u, kind)) ?? (env.AI ? null : tagFromCaption(p.caption || '')); return tag ? { source: 'tripadvisor', index: i, tag } : null; })()));
  const picks = (await Promise.all(jobs)).filter(Boolean) as DishPick[];
  cput(cache, cacheKey, { picks }, ctx); return picks;
}

export async function handleVenueCards(req: Request, env: VenuesEnv, url: URL, fetchFn?: FetchFn, ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!env.GOOGLE_PLACES_KEY && !env.TRIPADVISOR_KEY) return json({ error: 'not_configured' }, 503);
  if (!sameSite(req, url)) return json({ error: 'forbidden' }, 403);
  const f: FetchFn = fetchFn || ((u, i) => fetch(u, i));
  let body: any; try { body = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
  const items = (Array.isArray(body?.items) ? body.items : []).slice(0, 8).filter((x: any) => x && typeof x.n === 'string' && Number.isFinite(+x.lat) && Number.isFinite(+x.lng));
  let cache: Cache | null = null; try { cache = (globalThis as any).caches?.default ?? null; } catch {}
  const cards: Record<string, VenueCardData | null> = {};
  await Promise.all(items.map(async (it: any) => {
    const n = String(it.n).replace(/[^\p{L}\p{N} &'.-]/gu, ' ').trim().slice(0, 80), lat = Math.round(+it.lat * 1e4) / 1e4, lng = Math.round(+it.lng * 1e4) / 1e4, kind = it.k === 'night' ? 'night' : 'food';
    if (n.length < 2) { cards[it.id] = null; return; }
    try {
      const [g, t] = await Promise.all([env.GOOGLE_PLACES_KEY ? google(f, env.GOOGLE_PLACES_KEY, n, lat, lng).catch(() => null) : null,
        env.TRIPADVISOR_KEY ? tripadvisor(f, env.TRIPADVISOR_KEY, n, lat, lng, kind, cache, ctx).catch(() => null) : null]);
      if (!g && !t) { cards[it.id] = null; return; }
      const picks = await dishPicks(f, env, g, t, kind, cache, ctx);
      cards[it.id] = normalizeVenueSources(String(it.id), g, t, { picks, photoUrl: (name, w) => `/api/venue-photo?p=${encodeURIComponent(name)}&w=${w}` });
    } catch { cards[it.id] = null; }
  }));
  return json({ cards, sources: { google: !!env.GOOGLE_PLACES_KEY, tripadvisor: !!env.TRIPADVISOR_KEY } });
}

export async function handleVenuePhoto(req: Request, env: VenuesEnv, url: URL, fetchFn?: FetchFn): Promise<Response> {
  if (!env.GOOGLE_PLACES_KEY) return json({ error: 'not_configured' }, 503);
  if (!sameSite(req, url)) return json({ error: 'forbidden' }, 403);
  const p = url.searchParams.get('p') || '', w = Math.min(1200, Math.max(120, Number(url.searchParams.get('w')) || 480));
  if (!/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(p)) return json({ error: 'bad_photo' }, 400);
  const u = await photoUri(fetchFn || ((a, i) => fetch(a, i)), env.GOOGLE_PLACES_KEY, p, w).catch(() => '');
  return u ? new Response(null, { status: 302, headers: { location: u, 'cache-control': 'no-store' } }) : json({ error: 'not_found' }, 404);
}
