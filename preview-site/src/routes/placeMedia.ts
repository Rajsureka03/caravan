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
 *
 * food=1 (Pass 209, food cards): the photo must SHOW FOOD OR DRINK. Each candidate is checked once with Workers AI image
 * classification (@cf/microsoft/resnet-50, binding "AI"): one of its top 3 labels must be a food / drink / dish label.
 * Google: up to the first 2 photos (Pass 338; was 6) of the place are checked in order and the first food photo is used; only the photo's
 * position (a number) is remembered, per Google place ID, for 30 days (place IDs may be stored; the photo itself never is).
 * Wikimedia: a lead image that is a building or a room is refused for food cards. No food photo -> 404 -> the card's
 * typographic fallback.
 *
 *  GET /api/place-media?dish=<dish or cuisine>[&meta=1]   (Pass 210) -> a REPRESENTATIVE food photo of that dish or cuisine
 * The English Wikipedia article for the dish ("Chili dog", "Espresso", "Mexican cuisine"), its lead image, only from
 * Commons under a free licence, and only if it shows food (same checks as above). Credited, and labelled
 * "Representative photo" on the card: it is a real photo of the dish, not of that restaurant's plate. Cached 7 days.
 */
type FetchFn = (u: string, init?: RequestInit) => Promise<Response>;
type Bucket = { get(k: string): Promise<{ text(): Promise<string> } | null>; put(k: string, v: string): Promise<unknown> };
export type PlaceMediaEnv = { GOOGLE_PLACES_KEY?: string; AI?: { run(model: string, input: Record<string, unknown>): Promise<any> }; SHARE_BUCKET?: Bucket };

/* Pass 338 (Dec 11, 2026, Raj): keep Google Places inside its FREE monthly usage. Google's free caps (Places API (New)):
 * Text Search Pro 5,000 / month (our search asks for photos, a Pro field) and Place Details Photos 1,000 / month.
 * Caravan counts every call it makes in R2 (quota/google/<day|month>/<kind>) and stops BEFORE the caps, with a margin:
 * at most 150 searches and 30 photos a day, and 4,500 searches / 900 photos a month. Over the limit (or no counter
 * storage) -> Google is skipped and the card falls back to Wikimedia / the labelled cuisine photo. */
export const GQ = { search: { day: 150, month: 4500 }, photo: { day: 30, month: 900 } } as const;
export async function gSpend(env: PlaceMediaEnv, kind: 'search' | 'photo', now = new Date()): Promise<boolean> {
  const b = env.SHARE_BUCKET; if (!b) return false;   // can't count -> don't spend
  const d = now.toISOString().slice(0, 10), m = d.slice(0, 7), kd = `quota/google/${d}/${kind}`, km = `quota/google/${m}/${kind}`;
  try {
    const [od, om] = await Promise.all([b.get(kd), b.get(km)]);
    const nd = od ? Number(await od.text()) || 0 : 0, nm = om ? Number(await om.text()) || 0 : 0;
    if (nd >= GQ[kind].day || nm >= GQ[kind].month) return false;
    await Promise.all([b.put(kd, String(nd + 1)), b.put(km, String(nm + 1))]);
    return true;
  } catch { return false; }
}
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

// ImageNet labels that mean "food or drink is the subject" (resnet-50's label set)
const FOOD_LABELS = new Set(['pizza', 'cheeseburger', 'hotdog', 'hot dog', 'burrito', 'bagel', 'pretzel', 'french loaf', 'ice cream', 'ice lolly', 'chocolate sauce', 'trifle', 'carbonara', 'meat loaf', 'potpie', 'guacamole', 'consomme', 'hot pot', 'mashed potato', 'plate', 'soup bowl', 'espresso', 'cup', 'coffee mug', 'eggnog', 'red wine', 'wine bottle', 'beer glass', 'beer bottle', 'cocktail shaker', 'goblet', 'dough', 'bakery', 'broccoli', 'cauliflower', 'head cabbage', 'zucchini', 'cucumber', 'bell pepper', 'mushroom', 'artichoke', 'corn', 'ear', 'lemon', 'orange', 'banana', 'pineapple', 'strawberry', 'pomegranate', 'fig', 'custard apple', 'jackfruit', 'granny smith', 'acorn squash', 'butternut squash', 'spaghetti squash', 'cardoon', 'wok', 'frying pan', 'caldron', 'dutch oven', 'tray', 'waffle iron', 'teapot', 'pop bottle', 'water bottle', 'confectionery', 'measuring cup', 'mixing bowl', 'ladle', 'spatula']);
const isFoodLabel = (l: string) => String(l || '').toLowerCase().split(/,\s*/).some(x => FOOD_LABELS.has(x.trim()));
/** true = food, false = not food, null = could not check (no AI binding / AI error) */
async function looksLikeFood(env: PlaceMediaEnv, body: ArrayBuffer): Promise<boolean | null> {
  if (!env.AI) return null;
  try { const out: any = await env.AI.run('@cf/microsoft/resnet-50', { image: [...new Uint8Array(body)] });
    const L: any[] = Array.isArray(out) ? out : (out && out.result) || []; if (!L.length) return null;
    return L.slice(0, 3).some(x => isFoodLabel(x.label) && Number(x.score || 0) >= 0.08);
  } catch { return null; }
}
async function getJson(f: FetchFn, u: string): Promise<any> {
  const r = await f(u, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
  if (r.status === 429) throw new Error('rate_limited');
  if (!r.ok) return null; return r.json().catch(() => null);
}

/** Commons file name from a Wikipedia image URL. Wikipedia now returns a thumbnail URL for "originalimage"
 *  (…/commons/thumb/9/91/Pizza.jpg/3840px-Pizza.jpg); the file is the segment before the size prefix. (Pass 332) */
export function commonsFile(src: string): string {
  const parts = String(src || '').split(/[?#]/)[0].split('/').filter(Boolean);
  const i = parts.indexOf('thumb');
  const raw = i >= 0 && parts.length > i + 3 ? parts[i + 3] : (parts.pop() || '');
  try { return decodeURIComponent(raw); } catch { return raw; }
}

async function fromWikimedia(f: FetchFn, name: string, lat: number, lng: number, near: boolean, env: PlaceMediaEnv = {}, food = false): Promise<Found | null> {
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
    file = commonsFile(src); if (/\.svg$/i.test(file)) { file = ''; continue; } if (file) break;
  }
  if (!file) return null;
  return commonsPhoto(f, env, file, food);
}

async function fromDish(f: FetchFn, env: PlaceMediaEnv, dish: string): Promise<Found | null> {
  const s = await getJson(f, `https://en.wikipedia.org/w/rest.php/v1/search/title?limit=5&q=${encodeURIComponent(dish)}`);
  const keys: string[] = ((s && s.pages) || []).filter((p: any) => titleMatches(dish, p.title || '')).map((p: any) => p.key).slice(0, 2);
  for (const k of keys) {
    const sm = await getJson(f, `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(k)}`);
    if (!sm || sm.type !== 'standard' || !sm.originalimage) continue;
    const src = String(sm.originalimage.source || '').split(/[?#]/)[0];
    if (!/\/wikipedia\/commons\//.test(src) || /\.svg$/i.test(src)) continue;
    const file = commonsFile(src); if (!file || /\.svg$/i.test(file)) continue;
    const found = await commonsPhoto(f, env, file, true);
    if (found) return Object.assign(found, { credit: 'Representative photo · ' + found.credit.replace(/^Photo: /, '') });
  }
  return null;
}
async function commonsPhoto(f: FetchFn, env: PlaceMediaEnv, file: string, food: boolean): Promise<Found | null> {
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
  if (food && (await looksLikeFood(env, body)) !== true) return null;   // food cards: a building / room / logo photo is not used
  const artist = strip((md.Artist || {}).value).slice(0, 80) || 'Wikimedia Commons contributor';
  return { kind: 'bytes', body, type, credit: `Photo: ${artist}`, license: lic, link: String(info.descriptionurl || ''), source: 'wikimedia' };
}

async function googlePhotoUri(f: FetchFn, key: string, photoName: string, env: PlaceMediaEnv = {}): Promise<string> {
  if (!(await gSpend(env, 'photo'))) throw new Error('quota');   // Pass 338: free-tier guard
  const m = await f(`https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=960&skipHttpRedirect=true`, { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(6000) });
  if (m.status === 429) throw new Error('rate_limited'); if (!m.ok) return '';
  const md: any = await m.json().catch(() => null); return md && /^https:\/\//.test(md.photoUri || '') ? md.photoUri : '';
}
async function fromGoogle(f: FetchFn, env: PlaceMediaEnv, name: string, city: string, lat: number, lng: number, food: boolean, cache: Cache | null, metaOnly = false): Promise<Found | null> {
  const key = env.GOOGLE_PLACES_KEY || '';
  if (!(await gSpend(env, 'search'))) return null;   // Pass 338: free-tier guard
  const r = await f('https://places.googleapis.com/v1/places:searchText', { method: 'POST', signal: AbortSignal.timeout(6000),
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key, 'x-goog-fieldmask': 'places.id,places.displayName,places.photos,places.googleMapsUri' },
    body: JSON.stringify({ textQuery: name + (city ? ', ' + city : ''), maxResultCount: 1, locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: 20000 } } }) });
  if (r.status === 429) throw new Error('rate_limited'); if (!r.ok) return null;
  const d: any = await r.json().catch(() => null), p = d && d.places && d.places[0];
  if (!p || !p.photos || !p.photos.length || !titleMatches(name, (p.displayName && p.displayName.text) || '')) return null;
  let pick = 0;
  if (food) {
    // which of this place's photos shows food: decided once, remembered by place ID (a number, not the photo) for 30 days
    const k = new Request('https://cache.caravan/place-media/v2/gfood?id=' + encodeURIComponent(p.id));
    const hit = cache ? await cache.match(k).catch(() => null) : null;
    if (hit) pick = Number(await hit.text());
    else {
      pick = -1; let unknown = false;
      for (let i = 0; i < Math.min(2, p.photos.length); i++) {   // Pass 338: 2, not 6 (each look is a billed photo)
        const uri = await googlePhotoUri(f, key, p.photos[i].name, env); if (!uri) continue;
        const b = await f(uri, { signal: AbortSignal.timeout(6000) }).then(x => x.ok ? x.arrayBuffer() : null).catch(() => null);   // looked at, not kept
        if (!b) continue;
        const ok = await looksLikeFood(env, b);
        if (ok === null) { unknown = true; break; }
        if (ok) { pick = i; break; }
      }
      if (unknown) pick = 0;   // no classifier available: first photo, not remembered
      else if (cache) await cache.put(k, new Response(String(pick), { headers: { 'cache-control': `public, max-age=${30 * 86400}` } })).catch(() => {});
    }
    if (pick < 0 || pick >= p.photos.length) return null;
  }
  const ph = p.photos[pick], by = ((ph.authorAttributions || [])[0] || {}).displayName || '';
  if (metaOnly) return { kind: 'redirect', url: '', credit: by ? `Photo: ${by} · Google` : 'Photo: Google', license: 'Google Maps', link: p.googleMapsUri || '', source: 'google' };   // credit only: no photo call
  const uri = await googlePhotoUri(f, key, ph.name, env); if (!uri) return null;
  return { kind: 'redirect', url: uri, credit: by ? `Photo: ${by} · Google` : 'Photo: Google', license: 'Google Maps', link: p.googleMapsUri || '', source: 'google' };
}

export async function handlePlaceMedia(req: Request, env: PlaceMediaEnv, url: URL, fetchFn?: FetchFn, ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'HEAD') return json({ error: 'method' }, 405, 0);
  const q = url.searchParams, name = String(q.get('n') || '').trim().slice(0, 120), city = String(q.get('c') || '').trim().slice(0, 80);
  const dish = String(q.get('dish') || '').trim().slice(0, 60);
  if (dish) return handleDish(req, env, dish, q.get('meta') === '1', fetchFn, ctx);
  if (q.get('gdiag') === '1') {   // Pass 357: is the Google key set and accepted? Reports Google's status code and reason only, never the key. One search from the daily allowance.
    const key = env.GOOGLE_PLACES_KEY || ''; if (!key) return json({ key: false }, 200, 0);
    if (!(await gSpend(env, 'search'))) return json({ key: true, quota: 'used_up_or_no_counter' }, 200, 0);
    try { const r = await (fetchFn || fetch)('https://places.googleapis.com/v1/places:searchText', { method: 'POST', signal: AbortSignal.timeout(6000),
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key, 'x-goog-fieldmask': 'places.id,places.displayName,places.photos,places.googleMapsUri' }, body: JSON.stringify({ textQuery: 'Mary Mac’s Tea Room, Atlanta', maxResultCount: 1, locationBias: { circle: { center: { latitude: 33.7737, longitude: -84.3796 }, radius: 20000 } } }) } as any);
      const d: any = await r.json().catch(() => null), pl = d && d.places && d.places[0], dn = pl && pl.displayName ? pl.displayName.text : '';
      let det: any = null; if (pl && q.get('det') === '1') { try { const m = await (fetchFn || fetch)(`https://places.googleapis.com/v1/places/${pl.id}`, { headers: { 'x-goog-api-key': key, 'x-goog-fieldmask': 'id,photos' } } as any); const dj: any = await m.json().catch(() => null); det = { http: m.status, photos: dj && dj.photos ? dj.photos.length : 0, err: dj && dj.error ? String(dj.error.status || '') + ' ' + String(dj.error.message || '').slice(0, 200) : '' }; } catch (e) { det = { error: String(e).slice(0, 80) }; } }
      const fields = pl ? Object.keys(pl).join(',') : '';
      let ph = 0; if (pl && pl.photos && pl.photos[0] && q.get('ph') === '1') { try { const m = await (fetchFn || fetch)(`https://places.googleapis.com/v1/${pl.photos[0].name}/media?maxWidthPx=400&skipHttpRedirect=true`, { headers: { 'x-goog-api-key': key } } as any); ph = m.status; } catch { ph = -1; } }
      return json({ key: true, http: r.status, reason: d && d.error ? String(d.error.status || '') + ' ' + String(d.error.message || '').slice(0, 200) : '', found: !!pl, name: dn, photos: pl && pl.photos ? pl.photos.length : 0, match: titleMatches('Mary Mac’s Tea Room', dn), photoHttp: ph, fields, det }, 200, 0);
    } catch (e) { return json({ key: true, error: String(e).slice(0, 120) }, 200, 0); }
  }
  const lat = Number(q.get('lat')), lng = Number(q.get('lng')), near = q.get('near') === '1', meta = q.get('meta') === '1', food = q.get('food') === '1';
  if (toks(name).length === 0 || !isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return json({ error: 'bad_request' }, 400, 0);
  const f: FetchFn = fetchFn || ((u, i) => fetch(u, i));
  const id = [toks(name).join('-'), toks(city).join('-'), lat.toFixed(near ? 4 : 1), lng.toFixed(near ? 4 : 1), near ? 1 : 0, food ? 'f' : ''].join('|');
  const cache = (globalThis as any).caches ? (caches as any).default as Cache : null;
  // Google tier (live, never cached; same-site only so others can't spend the key)
  if (env.GOOGLE_PLACES_KEY) {
    const site = req.headers.get('sec-fetch-site'), same = !site || site === 'same-origin' || site === 'same-site';
    if (same) { try { const g = await fromGoogle(f, env, name, city, lat, lng, food, cache, meta);
      if (g && g.kind === 'redirect') return meta ? json({ ok: true, source: g.source, credit: g.credit, license: g.license, link: g.link }, 200, 0)
        : new Response(null, { status: 302, headers: { location: g.url, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } }); } catch { /* fall through to Wikimedia */ } }
  }
  // Wikimedia tier (edge-cached)
  const kImg = new Request('https://cache.caravan/place-media/v2/img?' + encodeURIComponent(id)), kMeta = new Request('https://cache.caravan/place-media/v2/meta?' + encodeURIComponent(id));
  if (cache) { const c = await cache.match(meta ? kMeta : kImg).catch(() => null); if (c) return c; }
  let found: Found | null = null, limited = false;
  try { found = await fromWikimedia(f, name, lat, lng, near, env, food); } catch (e) { limited = /rate_limited/.test(String(e)); }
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

async function handleDish(_req: Request, env: PlaceMediaEnv, dish: string, meta: boolean, fetchFn?: FetchFn, ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
  if (toks(dish).length === 0) return json({ error: 'bad_request' }, 400, 0);
  const f: FetchFn = fetchFn || ((u, i) => fetch(u, i));
  const cache = (globalThis as any).caches ? (caches as any).default as Cache : null, id = toks(dish).join('-');
  const kImg = new Request('https://cache.caravan/place-media/v2/dish-img?' + encodeURIComponent(id)), kMeta = new Request('https://cache.caravan/place-media/v2/dish-meta?' + encodeURIComponent(id));
  if (cache) { const c = await cache.match(meta ? kMeta : kImg).catch(() => null); if (c) return c; }
  let found: Found | null = null, limited = false;
  try { found = await fromDish(f, env, dish); } catch (e) { limited = /rate_limited/.test(String(e)); }
  let img: Response, mt: Response;
  if (found && found.kind === 'bytes') {
    img = new Response(found.body, { status: 200, headers: { 'content-type': found.type, 'cache-control': `public, max-age=${HIT_S}`, 'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox", 'cross-origin-resource-policy': 'same-origin' } });
    mt = json({ ok: true, source: 'wikimedia', credit: found.credit, license: found.license, link: found.link, representative: true }, 200, HIT_S);
  } else { const miss = limited ? 600 : MISS_S; img = json({ error: 'no_image' }, 404, miss); mt = json({ ok: false }, 404, miss); }
  if (cache) { const put = Promise.all([cache.put(kImg, img.clone()), cache.put(kMeta, mt.clone())]).catch(() => {}); if (ctx) ctx.waitUntil(put); else await put; }
  return meta ? mt : img;
}
