/* GET /api/places — live Google Places results for Food & nightlife ("Near you"), nearest first.
 *
 * NOT DEPLOYED (Nov 17, 2026). Wired in src/index.ts; it answers 503 until a key is set:
 *   1. Google Cloud: enable "Places API (New)", create an API key restricted to that API (server key; NOT the browser
 *      GOOGLE_MAPS_KEY), with a daily quota cap.
 *   2. npx wrangler secret put GOOGLE_PLACES_KEY   (from preview-site/)
 *   3. Cloudflare dashboard: add a rate-limiting rule for /api/places (e.g. 30 requests / minute / IP).
 *
 * Query: lat, lng (required), q (what to look for, e.g. "indian restaurant", "bar", "live music venue"; default
 * "restaurant"), radius (metres, 200-16000, default 5000).
 * Answer: { places: [{ id, name, address, lat, lng, type, mapsUri, rating, ratings }], source: "google" }
 *
 * Google Maps Platform terms: results are fetched live for each request and NOT stored by Caravan (no KV/D1/cache);
 * only place IDs may be kept long-term (e.g. for hearts and comments). Show the results with Google attribution and
 * link to Google Maps (mapsUri). Deals are never taken from Google, Instagram or other sites.
 */
export type PlacesEnv = { GOOGLE_PLACES_KEY?: string };

const FIELDS = [
  'places.id', 'places.displayName', 'places.formattedAddress', 'places.location', 'places.primaryTypeDisplayName',
  'places.googleMapsUri', 'places.rating', 'places.userRatingCount',
].join(',');

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export async function handlePlaces(req: Request, env: PlacesEnv, url: URL): Promise<Response> {
  if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
  if (!env.GOOGLE_PLACES_KEY) return json({ error: 'not_configured' }, 503);
  // Same-site calls only (the page itself); a light guard against others spending the key. Pair with a rate-limit rule.
  const from = req.headers.get('origin') || req.headers.get('referer') || '';
  if (from && new URL(from).host !== url.host) return json({ error: 'forbidden' }, 403);

  const lat = Number(url.searchParams.get('lat')), lng = Number(url.searchParams.get('lng'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return json({ error: 'bad_location' }, 400);
  const q = (url.searchParams.get('q') || 'restaurant').replace(/[^\p{L}\p{N} &'-]/gu, ' ').trim().slice(0, 60) || 'restaurant';
  const radius = Math.min(16000, Math.max(200, Number(url.searchParams.get('radius')) || 5000));

  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': env.GOOGLE_PLACES_KEY, 'X-Goog-FieldMask': FIELDS },
    body: JSON.stringify({
      textQuery: q,
      maxResultCount: 20,
      rankPreference: 'DISTANCE',
      // round to ~100 m: enough for "near you" without sending an exact position to Google
      locationBias: { circle: { center: { latitude: Math.round(lat * 1000) / 1000, longitude: Math.round(lng * 1000) / 1000 }, radius } },
    }),
  });
  if (!r.ok) return json({ error: 'upstream', status: r.status }, 502);
  const data = (await r.json()) as { places?: Array<Record<string, any>> };
  const places = (data.places || []).map(p => ({
    id: p.id, name: p.displayName?.text || '', address: p.formattedAddress || '',
    lat: p.location?.latitude, lng: p.location?.longitude, type: p.primaryTypeDisplayName?.text || '',
    mapsUri: p.googleMapsUri || '', rating: p.rating ?? null, ratings: p.userRatingCount ?? 0,
  }));
  return json({ places, source: 'google' });
}
