/* Nationwide /food: live details and public menus (Pass 405, Dec 13, 2026, Raj).
 *
 *  GET /api/food-live?q=[[id, name, lat, lng], ...]   (up to 8 places from the static index)
 *    -> { places: { [id]: { rating, n, price, open, status, uri } }, source: 'google' | 'off' }
 *    Google Places API (New) Text Search, one request per place, biased to its coordinates, only when the
 *    GOOGLE_PLACES_KEY secret is set (otherwise { places: {}, source: 'off' }). Google Maps Platform terms: nothing is
 *    stored or cached by Caravan; results are fetched for this request only and shown with a Google Maps link.
 *    Places Google reports CLOSED_PERMANENTLY come back with status 'closed' so the app hides them.
 *
 *  GET /api/food-menu?u=<restaurant website or menu URL>
 *    -> { items: [{ n, p, d }], source } | { items: [], reason: 'robots' | 'none' | 'fetch' }
 *    Reads the restaurant's own public page: schema.org Menu / MenuItem JSON-LD (hasMenu, hasMenuSection,
 *    hasMenuItem, offers.price). Follows one same-site link whose text or path says "menu". Honours robots.txt for
 *    the Caravan user agent. Never invents dishes or prices. Cached 7 days in R2 (menu-ld/<hash>.json).
 *  Limits: 40 live and 30 menu requests a minute per connection; page size capped at 1.5 MB.
 */
type R2 = { get(k: string): Promise<{ text(): Promise<string> } | null>; put(k: string, v: string): Promise<unknown> };
export type FoodLiveEnv = { GOOGLE_PLACES_KEY?: string; SHARE_BUCKET?: R2 };
const json = (b: unknown, s = 200, cache = 'no-store') => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json', 'cache-control': cache } });
const hits = new Map<string, number[]>();
const limited = (req: Request, tag: string, n: number) => { const k = tag + (req.headers.get('cf-connecting-ip') || 'x'), now = Date.now(), L = (hits.get(k) || []).filter(t => now - t < 60_000); if (L.length >= n) return true; L.push(now); hits.set(k, L); return false; };
const UA = 'CaravanMenuReader/1.0 (+https://caravan.rajsureka03.workers.dev)';
const PRICE: Record<string, string> = { PRICE_LEVEL_FREE: 'Free', PRICE_LEVEL_INEXPENSIVE: '$', PRICE_LEVEL_MODERATE: '$$', PRICE_LEVEL_EXPENSIVE: '$$$', PRICE_LEVEL_VERY_EXPENSIVE: '$$$$' };

export async function handleFoodLive(req: Request, env: FoodLiveEnv, url: URL): Promise<Response> {
  if (url.pathname === '/api/food-menu') return foodMenu(req, env, url);
  if (!env.GOOGLE_PLACES_KEY) return json({ places: {}, source: 'off' });
  if (limited(req, 'live', 40)) return json({ error: 'busy' }, 429);
  let q: unknown; try { q = JSON.parse(url.searchParams.get('q') || '[]'); } catch { return json({ error: 'bad_q' }, 400); }
  if (!Array.isArray(q)) return json({ error: 'bad_q' }, 400);
  const L = q.slice(0, 8).filter(x => Array.isArray(x) && typeof x[1] === 'string' && Number.isFinite(x[2]) && Number.isFinite(x[3]));
  const out: Record<string, unknown> = {};
  await Promise.all(L.map(async ([id, name, lat, lng]) => {
    try {
      const r = await fetch('https://places.googleapis.com/v1/places:searchText', { method: 'POST', signal: AbortSignal.timeout(5000),
        headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': env.GOOGLE_PLACES_KEY!, 'X-Goog-FieldMask': 'places.displayName,places.rating,places.userRatingCount,places.priceLevel,places.currentOpeningHours.openNow,places.businessStatus,places.googleMapsUri,places.location' },
        body: JSON.stringify({ textQuery: String(name).slice(0, 80), maxResultCount: 1, locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: 150 } } }) });
      if (!r.ok) return; const j: any = await r.json(), p = j && j.places && j.places[0]; if (!p || !p.location) return;
      const dk = Math.hypot((p.location.latitude - lat) * 111, (p.location.longitude - lng) * 111 * Math.cos(lat * Math.PI / 180)); if (dk > 0.25) return;   // a different place: show nothing rather than the wrong one
      out[String(id)] = { rating: p.rating || null, n: p.userRatingCount || 0, price: PRICE[p.priceLevel] || '', open: p.currentOpeningHours ? !!p.currentOpeningHours.openNow : null,
        status: p.businessStatus === 'CLOSED_PERMANENTLY' ? 'closed' : p.businessStatus === 'CLOSED_TEMPORARILY' ? 'paused' : 'open', uri: p.googleMapsUri || '' };
    } catch { /* this one stays without live details */ }
  }));
  return json({ places: out, source: 'google' });
}

async function allowed(u: URL): Promise<boolean> {   // robots.txt: Disallow rules for * or our agent
  try {
    const r = await fetch(u.origin + '/robots.txt', { signal: AbortSignal.timeout(4000), headers: { 'user-agent': UA } }); if (!r.ok) return true;
    let on = false; const dis: string[] = [];
    for (const line of (await r.text()).slice(0, 100000).split(/\r?\n/)) { const m = /^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i.exec(line.replace(/#.*/, '')); if (!m) continue; const k = m[1].toLowerCase();
      if (k === 'user-agent') on = m[2] === '*' || /caravan/i.test(m[2]); else if (on && k === 'disallow' && m[2]) dis.push(m[2]); }
    return !dis.some(d => u.pathname.startsWith(d.replace(/\*.*$/, '')));
  } catch { return true; }
}
const clip = (s: unknown, n: number) => String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
function menuItems(html: string) {
  const items: { n: string; p: string; d: string }[] = [], seen = new Set<string>();
  const walk = (o: any, depth: number): void => { if (!o || depth > 12 || items.length >= 300) return; if (Array.isArray(o)) { o.forEach(x => walk(x, depth + 1)); return; } if (typeof o !== 'object') return;
    const t = ([] as string[]).concat(o['@type'] || []).join(' ');
    if (/MenuItem/.test(t) && o.name) { const n = clip(o.name, 80), off = Array.isArray(o.offers) ? o.offers[0] : o.offers, pr = off && (off.price != null ? off.price : off.lowPrice);
      const p = pr != null && pr !== '' ? (/^[\d.]+$/.test(String(pr)) ? '$' + Number(pr).toFixed(2).replace(/\.00$/, '') : clip(pr, 16)) : '';
      if (n && !seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); items.push({ n, p, d: clip(o.description, 140) }); } }
    for (const k of ['hasMenu', 'hasMenuSection', 'hasMenuItem', '@graph', 'mainEntity', 'menu', 'itemListElement']) if (o[k]) walk(o[k], depth + 1); };
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { walk(JSON.parse(m[1].trim()), 0); } catch { /* skip a broken block */ } }
  return items;
}
async function foodMenu(req: Request, env: FoodLiveEnv, url: URL): Promise<Response> {
  if (limited(req, 'menu', 30)) return json({ error: 'busy' }, 429);
  let u: URL; try { u = new URL(url.searchParams.get('u') || ''); } catch { return json({ error: 'bad_url' }, 400); }
  if (!/^https?:$/.test(u.protocol) || /^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(u.hostname)) return json({ error: 'bad_url' }, 400);
  const key = 'menu-ld/' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(u.href)))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('') + '.json';
  if (env.SHARE_BUCKET) { try { const o = await env.SHARE_BUCKET.get(key); if (o) { const c = JSON.parse(await o.text()); if (Date.now() - c.at < 7 * 864e5) return json(c.r, 200, 'public, max-age=3600'); } } catch { /* refresh */ } }
  const get = async (x: URL) => { if (!(await allowed(x))) return { robots: true, html: '' }; const r = await fetch(x.href, { redirect: 'follow', signal: AbortSignal.timeout(7000), headers: { 'user-agent': UA, accept: 'text/html' } });
    if (!r.ok || !/html/.test(r.headers.get('content-type') || '')) return { robots: false, html: '' }; return { robots: false, html: (await r.text()).slice(0, 1_500_000) }; };
  let res: unknown;
  try {
    const a = await get(u); let items = menuItems(a.html), src = u.href;
    if (!items.length && a.html) { const m = [...a.html.matchAll(/<a[^>]+href="([^"#]+)"[^>]*>([\s\S]{0,80}?)<\/a>/gi)].find(x => /menu/i.test(x[1] + ' ' + x[2]));
      if (m) { try { const v = new URL(m[1], u); if (v.hostname === u.hostname && v.href !== u.href) { const b = await get(v); items = menuItems(b.html); if (items.length) src = v.href; } } catch { /* ignore */ } } }
    res = items.length ? { items, source: src } : { items: [], reason: a.robots ? 'robots' : 'none' };
  } catch { res = { items: [], reason: 'fetch' }; }
  if (env.SHARE_BUCKET) { try { await env.SHARE_BUCKET.put(key, JSON.stringify({ at: Date.now(), r: res })); } catch { /* optional */ } }
  return json(res, 200, 'public, max-age=3600');
}
