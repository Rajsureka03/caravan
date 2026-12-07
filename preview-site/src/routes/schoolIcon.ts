/* School icon (Pass 197, Dec 7, 2026, Raj): the small site icon of a member's saved college, for the University tab.
 *
 *  GET /api/school-icon?d=asu.edu   -> the image (png / x-icon / svg / jpeg / webp / gif), or 404 { error }
 *
 * Caravan's server fetches the college's own .edu homepage, reads the icon it declares (apple-touch-icon first, then
 * rel=icon, preferring larger sizes, then /favicon.ico), and serves that image. The member's browser never contacts the
 * school or any third party. Only .edu hosts; https only; 5 s timeouts; page ≤ 400 KB, icon ≤ 200 KB. Cached 30 days
 * (misses 1 day). SVGs are served with a locked-down CSP (they are only ever used in <img>, where scripts don't run).
 */
type FetchFn = (u: string, init?: RequestInit) => Promise<Response>;
const json = (b: unknown, status: number, maxAge: number) => new Response(JSON.stringify(b), { status, headers: {
  'content-type': 'application/json', 'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store' } });
const UA = 'Mozilla/5.0 (compatible; CaravanSchoolIcon/1.0; +https://caravan.rajsureka03.workers.dev)';
const IMG_TYPES = /^image\/(png|x-icon|vnd\.microsoft\.icon|svg\+xml|jpeg|webp|gif)\b/i;

/** "www.ASU.edu/" → "asu.edu"; anything that isn't a plain .edu host → '' */
export function eduDomain(raw: string): string {
  const s = String(raw || '').trim().toLowerCase().replace(/^https?:\/\//, '').split(/[/?#:]/)[0].replace(/^www\./, '');
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.){1,4}edu$/.test(s) ? s : '';
}

/** Picks the best icon URL from a homepage's <head>. */
export function pickIcon(html: string, base: string): string {
  const head = html.slice(0, 200_000), out: { href: string; score: number }[] = [];
  for (const m of head.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0], rel = (/\brel\s*=\s*["']?([^"'>]+)/i.exec(tag) || [])[1] || '', href = (/\bhref\s*=\s*["']([^"']+)["']/i.exec(tag) || /\bhref\s*=\s*([^\s>]+)/i.exec(tag) || [])[1];
    if (!href || !/\bicon\b/i.test(rel) || /mask-icon/i.test(rel)) continue;
    const sz = Number(((/\bsizes\s*=\s*["']?(\d+)x\d+/i.exec(tag) || [])[1]) || 0);
    let score = /apple-touch-icon/i.test(rel) ? 300 : 100;
    score += sz ? Math.min(sz, 256) : (/\.svg(\?|$)/i.test(href) ? 200 : 16);
    if (/\.svg(\?|$)/i.test(href)) score += 20;
    out.push({ href, score });
  }
  out.sort((a, b) => b.score - a.score);
  try { return new URL(out.length ? out[0].href.replace(/&amp;/g, '&') : '/favicon.ico', base).toString(); } catch { return ''; }
}

async function getLimited(f: FetchFn, url: string, max: number, accept: string): Promise<Response | null> {
  let u = url;
  for (let hop = 0; hop < 4; hop++) {
    if (!/^https:\/\//i.test(u)) return null;
    const r = await f(u, { headers: { 'user-agent': UA, accept }, redirect: 'manual', signal: AbortSignal.timeout(5000) });
    if (r.status >= 300 && r.status < 400) { const loc = r.headers.get('location'); if (!loc) return null; u = new URL(loc, u).toString(); continue; }
    if (!r.ok) return null;
    const len = Number(r.headers.get('content-length') || 0); if (len > max) return null;
    const buf = await r.arrayBuffer(); if (buf.byteLength > max || !buf.byteLength) return null;
    return new Response(buf, { status: 200, headers: { 'content-type': r.headers.get('content-type') || '', 'x-final-url': u } });
  }
  return null;
}

export async function handleSchoolIcon(req: Request, _env: unknown, url: URL, fetchFn?: FetchFn): Promise<Response> {
  if (req.method !== 'GET') return json({ error: 'method' }, 405, 0);
  const d = eduDomain(url.searchParams.get('d') || ''); if (!d) return json({ error: 'bad_domain' }, 400, 0);
  const f: FetchFn = fetchFn || ((u, i) => fetch(u, i));
  const cache = (globalThis as any).caches ? (caches as any).default as Cache : null, key = new Request('https://cache.caravan/school-icon/v1?d=' + d);
  if (cache) { const c = await cache.match(key).catch(() => null); if (c) return c; }
  let res: Response = json({ error: 'not_found' }, 404, 86400);
  try {
    let iconUrl = '';
    for (const host of ['https://www.' + d + '/', 'https://' + d + '/']) {
      const page = await getLimited(f, host, 400_000, 'text/html').catch(() => null);
      if (page) { iconUrl = pickIcon(await page.text(), page.headers.get('x-final-url') || host); break; }
    }
    if (!iconUrl) iconUrl = 'https://www.' + d + '/favicon.ico';
    let img = await getLimited(f, iconUrl, 200_000, 'image/*').catch(() => null);
    if ((!img || !IMG_TYPES.test(img.headers.get('content-type') || '')) && !/\/favicon\.ico$/.test(iconUrl)) img = await getLimited(f, new URL('/favicon.ico', iconUrl).toString(), 200_000, 'image/*').catch(() => null);
    const type = img ? (img.headers.get('content-type') || '').split(';')[0].trim().toLowerCase() : '';
    if (img && IMG_TYPES.test(type)) res = new Response(await img.arrayBuffer(), { status: 200, headers: {
      'content-type': type, 'cache-control': 'public, max-age=2592000', 'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } });
  } catch { /* miss */ }
  if (cache) await cache.put(key, res.clone()).catch(() => {});
  return res;
}
