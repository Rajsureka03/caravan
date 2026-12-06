/* Registration inside Caravan (Nov 27, 2026, Raj): can this page be shown inside Caravan?
 *
 *  GET /api/frame-check?url=https://…  ->  { ok: boolean }
 *
 *  A page can be shown in Caravan's sign-up viewer only if its site allows it: no X-Frame-Options header and no
 *  Content-Security-Policy frame-ancestors rule that leaves Caravan out. Most school and Meetup pages forbid it; then the
 *  app keeps its current behaviour (same tab on phones, a window on computers). Answers are cached per site for 7 days.
 */
type R2 = { get(k: string): Promise<{ text(): Promise<string> } | null>; put(k: string, v: string): Promise<unknown> };
export type FrameCheckEnv = { SHARE_BUCKET?: R2 };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' } });
const TTL = 7 * 864e5;

function allows(h: Headers, self: string): boolean {
  const xfo = (h.get('x-frame-options') || '').trim().toLowerCase();
  if (xfo && xfo !== 'allowall') return false;
  const csp = h.get('content-security-policy') || '', m = csp.match(/frame-ancestors([^;]*)/i);
  if (!m) return true;
  const src = m[1].trim().split(/\s+/).filter(Boolean);
  return src.some(x => x === '*' || x === 'https:' || x.replace(/^https?:\/\//, '').replace(/\/$/, '') === self || (x.startsWith('*.') && self.endsWith(x.slice(1))));
}

export async function handleFrameCheck(req: Request, env: FrameCheckEnv, url: URL): Promise<Response> {
  let target: URL; try { target = new URL(url.searchParams.get('url') || ''); } catch { return json({ ok: false, error: 'bad_url' }, 400); }
  if (target.protocol !== 'https:' || /^(\d+\.){3}\d+$|^\[|localhost$|\.local$|\.internal$/i.test(target.hostname)) return json({ ok: false, error: 'bad_url' }, 400);
  const site = target.hostname.toLowerCase(), key = 'frame/v1/' + site;
  if (env.SHARE_BUCKET) { const o = await env.SHARE_BUCKET.get(key); if (o) { try { const c = JSON.parse(await o.text()); if (Date.now() - c.at < TTL) return json({ ok: !!c.ok }); } catch { /* check again */ } } }
  let ok = false;
  try {
    const r = await fetch(target.toString(), { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', accept: 'text/html' } });
    ok = r.status < 400 && allows(r.headers, url.host);
    try { await r.body?.cancel(); } catch { /* ignore */ }
  } catch { ok = false; }
  if (env.SHARE_BUCKET) await env.SHARE_BUCKET.put(key, JSON.stringify({ at: Date.now(), ok }));
  return json({ ok });
}
