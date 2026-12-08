/* Place media (Pass 208, Dec 7, 2026, Raj): an authorized, publicly licensed photo of a restaurant or an event's venue,
 * for Feed cards that have no poster or image of their own.
 *
 *  GET /api/place-media?n=<name>&c=<City, ST>&lat=&lng=[&near=1]          -> the photo (302 or image bytes) or 404 JSON
 *  GET /api/place-media?...&meta=1                                         -> { ok, source, credit, license, link } or 404
 *
 *  lat/lng: the place itself when near=1 (OpenStreetMap places), otherwise the city centre (curated spots, venues).
 *
 * Tiers, in order — a tier is used only when it is allowed and actually returns an image:
 *   1. Google Places (New), ONLY when the GOOGLE_PLACES_KEY secret is set: Text Search biased to lat/lng, the place's
 *      first photo, shown with its author attribution. Google Maps Platform terms: photo content is not stored or
 *      cached by Caravan, so this tier answers a 302 to Google's short-lived photo URL with no-store, and is limited to
 *      same-site requests (the key is billed per photo). Off until the key exists.
 *   2. Wikimedia Commons (free, no key): the English Wikipedia article for this exact place (title search, then the
 *      article's coordinates must be within 600 m of an exact location or 40 km of the city), its lead image, only when
 *      that file is on Commons under a free licence (CC0, public domain, CC BY, CC BY-SA). Non-free / fair-use files
 *      are refused. Attribution (author + licence + link) comes back from meta=1 and is shown on the card.
 *      Image bytes are served from Caravan and edge-cached 7 days (misses 1 day): Wikimedia is asked once per place.
 * No scraping of stock sites, no watermarked images, no hotlinking: if nothing qualifies, 404 and the card keeps its
 * designed placeholder tile.
 */
type FetchFn = (u: string, init?: RequestInit) => Promise<Response>;
export type PlaceMediaEnv = { GOOGLE_PLACES_KEY?: string };
type Found = { kind: 'bytes'; body: ArrayBuffer; type: string; credit: string; license: string; link: string; source: string }
  | { kind: 'redirect'; url: string; credit: string; license: string; link: string; source: string };

const UA = 'CaravanPlaceMedia/1.0 (https://caravan.rajsureka03.workers.dev; caravan student app)';
const HIT_S = 7 * 86400, MISS_S = 86400;
const IMG = /^image\/(jpeg|png|webp|gif)\b/i;
const json = (b: unknown, status: number, maxAge: number) => new Response(JSON.stringify(b), { status, headers: {
  'content-type': 'application/json', 'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store' } });
const STOP = new Set('the a an and of at in on restaurant restaurants bar bars cafe café grill kitchen co company inc llc house the atl nyc'.split(' '));
export const toks = (s: string) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(t => t && !STOP.has(t));
/** Does a Wikipedia title name this place? Every significant word of the name is in the title, and the title adds at
 *  most 2 other words (so "Atlanta" or "Food in Atlanta" never match a restaurant). */
export function titleMatches(name: string, title: string): boolean {
  const n = toks(name), t = toks(title.replace(/\s*\([^)]*\)\s*$/, '')); if (!n.length || !t.length) return false;
  if (!n.every(w => t.includes(w))) return false;
  return t.filter(w => !n.includes(w)).length <= 2;
}
const km = (a: number, b: number, c: number, d: number) => { const R = 6371, r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const FREE = /^(cc0|cc[- ]by(-sa)?( \d(\.\d)?)?|cc[- ]by(-sa)? \d\.\d [a-z]+|public domain|pd|pdm|attribution|cc-by|cc-by-sa)/i;
const strip = (h: string) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();

async function getJson(f: FetchFn, u: string): Promise<any> {
  const r = await f(u, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
  if (r.status === 429) throw new Error('rate_limited');
  if (!r.ok) return null; return r.json().catch(() => null);
}

async function fromWikimedia(f: FetchFn, name: string, lat: number, lng: number, near: boolean): Promise<Found | null> {
  // Wikipedia's REST endpoints (CDN-cached, friendlier to rate limits than the action API) find the article and its lead image
  const s = await getJson(f, `https://en.wikipedia.org/w/rest.php/v1/search/title?limit=6&q=${encodeURIComponent(name)}`);
  const keys: string[] = ((s && s.pages) || []).filter((p: any) => titleMatches(name, p.title || '')).map((p: any) => p.key).slice(0, 3);
  let file = '';
  for (const k of keys) {
    const sm = await getJson(f, `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(k)}`);
    if (!sm || sm.type !== 'standard' || !sm.coordinates || !sm.originalimage) continue;
    if (km(lat, lng, sm.coordinates.lat, sm.coordinates.lon) > (near ? 0.6 : 40)) continue;   // the same place, not a namesake elsewhere
    const src = String(sm.originalimage.source || '').split(/[?#]/)[0];
    if (!/\/wikipedia\/commons\//.test(src) || /\.svg$/i.test(src)) continue;   // Commons only (free licences); no logos / maps
    file = decodeURIComponent(src.split('/').pop() || ''); if (file) break;
  }
  if (!file) return null;
  // Commons: confirm the licence and get the author for attribution, plus a 960 px rendition
  const C = 'https://commons.wikimedia.org/w/api.php?format=json&formatversion=2&';
  const ii = await getJson(f, C + `action=query&prop=imageinfo&iiprop=url|mime|extmetadata&iiurlwidth=960&titles=${encodeURIComponent('File:' + file)}`);
  const fp = ii && ii.query && ii.query.pages && ii.query.pages[0], info = fp && !fp.missing && fp.imageinfo && fp.imageinfo[0];
  if (!info || !IMG.test(info.mime || '')) return null;
  const md = info.extmetadata || {}, lic = strip((md.LicenseShortName || {}).value), nonfree = String((md.NonFree || {}).value || '').toLowerCase() === 'true';
  if (nonfree || !FREE.test(lic)) return null;   // no confirmed free licence -> not used
  const thumb = String(info.thumburl || info.url || ''); if (!/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(thumb)) return null;
  const r = await f(thumb, { headers: { 'user-agent': UA, accept: 'image/*' }, signal: AbortSignal.timeout(8000) });
  const type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!r.ok || !IMG.test(type)) return null;
  const body = await r.arrayBuffer(); if (body.byteLength < 500 || body.byteLength > 4_000_000) return null;
  const artist = strip((md.Artist || {}).value).slice(0, 80) || 'Wikimedia Commons contributor';
  return { kind: 'bytes', body, type, credit: `Photo: ${artist}`, license: lic, link: String(info.descriptionurl || ''), source: 'wikimedia' };
}

async function fromGoogle(f: FetchFn, key: string, name: string, city: string, lat: number, lng: number): Promise<Found | null> {
  const r = await f('https://places.googleapis.com/v1/places:searchText', { method: 'POST', signal: AbortSignal.timeout(6000),
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key, 'x-goog-fieldmask': 'places.id,places.displayName,places.photos,places.googleMapsUri' },
    body: JSON.stringify({ textQuery: name + (city ? ', ' + city : ''), maxResultCount: 1, locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: 20000 } } }) });
  if (r.status === 429) throw new Error('rate_limited'); if (!r.ok) return null;
  const d: any = await r.json().catch(() => null), p = d && d.places && d.places[0];
  if (!p || !p.photos || !p.photos.length || !titleMatches(name, (p.displayName && p.displayName.text) || '')) return null;
  const ph = p.photos[0];
  const m = await f(`https://places.googleapis.com/v1/${ph.name}/media?maxWidthPx=960&skipHttpRedirect=true`, { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(6000) });
  if (!m.ok) return null; const md: any = await m.json().catch(() => null);
  if (!md || !/^https:\/\//.test(md.photoUri || '')) return null;
  const by = ((ph.authorAttributions || [])[0] || {}).displayName || '';
  return { kind: 'redirect', url: md.photoUri, credit: by ? `Photo: ${by} · Google` : 'Photo: Google', license: 'Google Maps', link: p.googleMapsUri || '', source: 'google' };
}

export async function handlePlaceMedia(req: Request, env: PlaceMediaEnv, url: URL, fetchFn?: FetchFn, ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'HEAD') return json({ error: 'method' }, 405, 0);
  const q = url.searchParams, name = String(q.get('n') || '').trim().slice(0, 120), city = String(q.get('c') || '').trim().slice(0, 80);
  const lat = Number(q.get('lat')), lng = Number(q.get('lng')), near = q.get('near') === '1', meta = q.get('meta') === '1';
  if (toks(name).length === 0 || !isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return json({ error: 'bad_request' }, 400, 0);
  const f: FetchFn = fetchFn || ((u, i) => fetch(u, i));
  const id = [toks(name).join('-'), toks(city).join('-'), lat.toFixed(near ? 4 : 1), lng.toFixed(near ? 4 : 1), near ? 1 : 0].join('|');
  // Google tier (live, never cached; same-site only so others can't spend the key)
  if (env.GOOGLE_PLACES_KEY) {
    const site = req.headers.get('sec-fetch-site'), same = !site || site === 'same-origin' || site === 'same-site';
    if (same) { try { const g = await fromGoogle(f, env.GOOGLE_PLACES_KEY, name, city, lat, lng);
      if (g && g.kind === 'redirect') return meta ? json({ ok: true, source: g.source, credit: g.credit, license: g.license, link: g.link }, 200, 0)
        : new Response(null, { status: 302, headers: { location: g.url, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } }); } catch { /* fall through to Wikimedia */ } }
  }
  // Wikimedia tier (edge-cached)
  const cache = (globalThis as any).caches ? (caches as any).default as Cache : null;
  const kImg = new Request('https://cache.caravan/place-media/v1/img?' + encodeURIComponent(id)), kMeta = new Request('https://cache.caravan/place-media/v1/meta?' + encodeURIComponent(id));
  if (cache) { const c = await cache.match(meta ? kMeta : kImg).catch(() => null); if (c) return c; }
  let found: Found | null = null, limited = false;
  try { found = await fromWikimedia(f, name, lat, lng, near); } catch (e) { limited = /rate_limited/.test(String(e)); }
  let img: Response, mt: Response;
  if (found && found.kind === 'bytes') {
    img = new Response(found.body, { status: 200, headers: { 'content-type': found.type, 'cache-control': `public, max-age=${HIT_S}`, 'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox", 'cross-origin-resource-policy': 'same-origin' } });
    mt = json({ ok: true, source: found.source, credit: found.credit, license: found.license, link: found.link }, 200, HIT_S);
  } else {
    const miss = limited ? 600 : MISS_S;   // rate-limited: try again in 10 minutes, not tomorrow
    img = json({ error: 'no_image' }, 404, miss); mt = json({ ok: false }, 404, miss);
  }
  if (cache) { const put = Promise.all([cache.put(kImg, img.clone()), cache.put(kMeta, mt.clone())]).catch(() => {}); if (ctx) ctx.waitUntil(put); else await put; }
  return meta ? mt : img;
}
