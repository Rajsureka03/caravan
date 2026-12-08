/* Feed media (Pass 206, Dec 7, 2026, Raj): a live picture for a Feed card from the place the item links to.
 *
 *  GET /api/feed-media?u=<https url>   -> the image bytes (jpeg / png / webp / gif), or 404 { error }
 *
 * Sources, in order:
 *   YouTube   youtube.com/watch?v=, youtu.be/, /shorts/, /embed/ -> the video's own thumbnail from i.ytimg.com
 *             (maxresdefault when it exists, else hqdefault). Derived from the live video id; no API key needed.
 *   Instagram instagram.com/p|reel|tv/<code> -> the public post's og:image. Meta removed thumbnail_url from the
 *             instagram_oembed response on Nov 3, 2025 and points developers to the post's HTML metadata instead, so
 *             that is what is read here. The retired Basic Display API is not used. Private / removed posts simply miss.
 *   Websites  any other https page (Meetup, Eventbrite, Luma, a restaurant's site) -> og:image, then twitter:image,
 *             then <link rel="image_src">.
 * The image is fetched by Caravan's server and served from Caravan, so the member's browser never contacts the site,
 * hotlink / cross-origin blocks and expiring CDN links don't matter, and every card loads from one cached place.
 *
 * Safety: https only; no IP-literal, localhost, .local / .internal / .arpa hosts; ≤ 3 redirects, each re-checked; 6 s
 * timeouts; page ≤ 600 KB (only the <head> is read); image ≤ 3 MB and must be an image type (SVG refused). Only an
 * image ever comes back, never page content.
 * Caching: Cloudflare edge cache, hits 24 h, misses 6 h (so a site that fails is not asked again on every load), and the
 * browser keeps a hit 24 h. No keys or env vars are needed for this route.
 */
type FetchFn = (u: string, init?: RequestInit) => Promise<Response>;
const json = (b: unknown, status: number, maxAge: number) => new Response(JSON.stringify(b), { status, headers: {
  'content-type': 'application/json', 'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store' } });
const UA = 'Mozilla/5.0 (compatible; CaravanFeedMedia/1.0; +https://caravan.rajsureka03.workers.dev)';
const IMG = /^image\/(jpeg|png|webp|gif|avif)\b/i;
const HIT_S = 86400, MISS_S = 6 * 3600;

/** Plain public https URL, or '' */
export function safeUrl(raw: string): string {
  let u: URL; try { u = new URL(String(raw || '').trim()); } catch { return ''; }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return '';
  const h = u.hostname.toLowerCase();
  if (!h.includes('.') || /^[\d.]+$/.test(h) || h.includes(':') || h.startsWith('[')) return '';
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|arpa|test|invalid|example)$/.test(h)) return '';
  u.hash = ''; return u.toString().slice(0, 2000);
}
/** YouTube video id from any common URL shape, or '' */
export function ytId(raw: string): string {
  try { const u = new URL(raw), h = u.hostname.replace(/^(www|m|music)\./, '');
    let id = '';
    if (h === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (h === 'youtube.com' || h === 'youtube-nocookie.com') id = u.searchParams.get('v') || (/^\/(?:shorts|embed|live|v)\/([\w-]{11})/.exec(u.pathname) || [])[1] || '';
    return /^[\w-]{11}$/.test(id) ? id : '';
  } catch { return ''; }
}
export const isInstagram = (raw: string) => { try { const u = new URL(raw); return /(^|\.)instagram\.com$/.test(u.hostname) && /^\/(p|reel|reels|tv)\/[\w-]+/.test(u.pathname); } catch { return false; } };
/** og:image → twitter:image → image_src from a page's <head> */
export function pickImage(html: string, base: string): string {
  const head = html.slice(0, 300_000).split(/<\/head>/i)[0];
  const meta = (k: string) => { for (const m of head.matchAll(/<meta\b[^>]*>/gi)) { const t = m[0];
      const key = (/\b(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(t) || [])[1] || ''; if (key.toLowerCase() !== k) continue;
      const v = (/\bcontent\s*=\s*["']([^"']+)["']/i.exec(t) || [])[1]; if (v) return v; } return ''; };
  const link = (/<link\b[^>]*rel\s*=\s*["']image_src["'][^>]*>/i.exec(head) || [''])[0], lh = (/\bhref\s*=\s*["']([^"']+)["']/i.exec(link) || [])[1] || '';
  const raw = meta('og:image:secure_url') || meta('og:image') || meta('og:image:url') || meta('twitter:image') || meta('twitter:image:src') || lh;
  if (!raw) return '';
  try { return new URL(raw.replace(/&amp;/g, '&'), base).toString(); } catch { return ''; }
}
async function getLimited(f: FetchFn, url: string, max: number, accept: string): Promise<Response | null> {
  let u = safeUrl(url);
  for (let hop = 0; hop < 4 && u; hop++) {
    const r = await f(u, { headers: { 'user-agent': UA, accept, 'accept-language': 'en-US,en;q=0.8' }, redirect: 'manual', signal: AbortSignal.timeout(6000) });
    if (r.status >= 300 && r.status < 400) { const loc = r.headers.get('location'); if (!loc) return null; u = safeUrl(new URL(loc, u).toString()); continue; }
    if (!r.ok) return null;
    const len = Number(r.headers.get('content-length') || 0); if (len > max) return null;
    const reader = r.body ? r.body.getReader() : null; if (!reader) return null;
    const parts: Uint8Array[] = []; let n = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.byteLength; if (n > max) { try { await reader.cancel(); } catch { /* */ } if (accept.startsWith('image')) return null; break; } parts.push(value); }
    const buf = new Uint8Array(Math.min(n, max)); let o = 0; for (const p of parts) { if (o + p.byteLength > buf.length) break; buf.set(p, o); o += p.byteLength; }
    return new Response(buf.slice(0, o), { status: 200, headers: { 'content-type': r.headers.get('content-type') || '', 'x-final-url': u } });
  }
  return null;
}
async function fetchImage(f: FetchFn, url: string): Promise<Response | null> {
  const r = await getLimited(f, url, 3_000_000, 'image/avif,image/webp,image/jpeg,image/png,image/*;q=0.8').catch(() => null);
  const type = r ? (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase() : '';
  if (!r || !IMG.test(type)) return null;
  const body = await r.arrayBuffer(); if (body.byteLength < 200) return null;   // tracking pixels / empty files
  return new Response(body, { status: 200, headers: { 'content-type': type, 'cache-control': `public, max-age=${HIT_S}`, 'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; sandbox", 'cross-origin-resource-policy': 'same-origin' } });
}

export async function resolveFeedImage(target: string, f: FetchFn): Promise<Response | null> {
  const id = ytId(target);
  if (id) {
    const max = await fetchImage(f, `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`);
    return max || await fetchImage(f, `https://i.ytimg.com/vi/${id}/hqdefault.jpg`);
  }
  const page = await getLimited(f, target, 600_000, 'text/html,application/xhtml+xml').catch(() => null);
  if (!page || !/html|xml/i.test(page.headers.get('content-type') || '')) return null;
  const img = pickImage(await page.text(), page.headers.get('x-final-url') || target);
  if (!img) return null;
  const yt = ytId(img); if (yt) return resolveFeedImage(img, f);
  return fetchImage(f, img);
}

export async function handleFeedMedia(req: Request, _env: unknown, url: URL, fetchFn?: FetchFn, ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'HEAD') return json({ error: 'method' }, 405, 0);
  const target = safeUrl(url.searchParams.get('u') || ''); if (!target) return json({ error: 'bad_url' }, 400, 0);
  const f: FetchFn = fetchFn || ((u, i) => fetch(u, i));
  const cache = (globalThis as any).caches ? (caches as any).default as Cache : null, key = new Request('https://cache.caravan/feed-media/v1?u=' + encodeURIComponent(target));
  if (cache) { const c = await cache.match(key).catch(() => null); if (c) return c; }
  let res: Response | null = null;
  try { res = await resolveFeedImage(target, f); } catch { res = null; }
  if (!res) res = json({ error: 'no_image', source: ytId(target) ? 'youtube' : isInstagram(target) ? 'instagram' : 'website' }, 404, MISS_S);
  if (cache) { const put = cache.put(key, res.clone()).catch(() => {}); if (ctx) ctx.waitUntil(put); else await put; }
  return res;
}
