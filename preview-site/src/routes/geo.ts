/* Pass 111 (Dec 4, 2026, Raj): address search and "what's here" for the Food & Nightlife location tool.
 * GET /api/geo?q=midtown+atlanta[&lat=33.77&lon=-84.38]  → { results: [{ label, sub, lat, lon }] }   (search, biased near lat/lon)
 * GET /api/geo?lat=33.77&lon=-84.38                       → { result: { label, sub, lat, lon } | null } (reverse)
 * Uses Photon (https://photon.komoot.io, OpenStreetMap data, free, no key). Answers are cached at the edge for a day,
 * so repeated searches never reach Photon twice. Nothing about the member is sent: only the text or the coordinates. */

type Hit = { label: string; sub: string; city: string; lat: number; lon: number };
const out = (body: unknown, status = 200, cache = true) => new Response(JSON.stringify(body), { status, headers: {
  'content-type': 'application/json', 'cache-control': cache ? 'public, max-age=86400' : 'no-store' } });
const num = (s: string | null, max: number) => { const n = s == null || s === '' ? NaN : Number(s); return isFinite(n) && Math.abs(n) <= max ? n : null; };

function hit(f: any): Hit | null {
  const g = f && f.geometry && f.geometry.coordinates, p = (f && f.properties) || {};
  if (!g || !isFinite(g[0]) || !isFinite(g[1])) return null;
  const street = p.street ? (p.housenumber ? p.housenumber + ' ' : '') + p.street : '';
  const label = p.name || street || p.district || p.locality || p.city || p.county || '';
  if (!label) return null;
  const sub = [p.name && street && street !== p.name ? street : '', p.district && p.district !== label ? p.district : '', p.city && p.city !== label ? p.city : '', p.state || '', p.countrycode && p.countrycode !== 'US' ? p.country || '' : '']
    .filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(', ');
  const city = String(p.city || p.locality || p.county || '').slice(0, 60);
  return { label: String(label).slice(0, 80), sub: sub.slice(0, 120), city: city === label ? '' : city, lat: +(+g[1]).toFixed(5), lon: +(+g[0]).toFixed(5) };
}

export async function handleGeo(req: Request, _env: unknown, url: URL): Promise<Response> {
  if (req.method !== 'GET') return out({ error: 'method' }, 405, false);
  const q = (url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const lat = num(url.searchParams.get('lat'), 90), lon = num(url.searchParams.get('lon'), 180);
  let api: string;
  if (q) {
    if (q.length < 2) return out({ results: [] });
    api = 'https://photon.komoot.io/api/?limit=6&lang=en&q=' + encodeURIComponent(q) + (lat != null && lon != null ? '&lat=' + lat.toFixed(3) + '&lon=' + lon.toFixed(3) : '');
  } else if (lat != null && lon != null) {
    api = 'https://photon.komoot.io/reverse?limit=1&lang=en&lat=' + lat.toFixed(5) + '&lon=' + lon.toFixed(5);
  } else return out({ error: 'q_or_latlon' }, 400, false);

  const cache = (globalThis as any).caches ? (caches as any).default as Cache : null, key = new Request(api);
  if (cache) { const c = await cache.match(key).catch(() => null); if (c) return reply(await c.json(), !!q); }
  let j: any = null;
  try {
    const r = await fetch(api, { headers: { 'user-agent': 'Caravan/1.0 (caravan.rajsureka03.workers.dev; student city guide)', accept: 'application/json' } });
    if (!r.ok) return out({ error: 'upstream', status: r.status }, 502, false);
    j = await r.json();
  } catch { return out({ error: 'upstream' }, 502, false); }
  if (cache) cache.put(key, new Response(JSON.stringify(j), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=86400' } })).catch(() => {});
  return reply(j, !!q);
}

function reply(j: any, search: boolean): Response {
  const L = ((j && j.features) || []).map(hit).filter(Boolean) as Hit[];
  const seen = new Set<string>(), uniq = L.filter(h => { const k = h.label + '|' + h.sub; if (seen.has(k)) return false; seen.add(k); return true; });
  return search ? out({ results: uniq.slice(0, 6) }) : out({ result: uniq[0] || null });
}
