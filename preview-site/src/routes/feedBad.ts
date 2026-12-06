/* Feed: posts that turned out to be unavailable (Nov 27, 2026, Raj).
 *
 *  GET  /api/feed-bad            -> { ids: ["yt:abc", "ig:xyz", "li:123", ...] }
 *  POST /api/feed-bad { id }     -> { ok: true }
 *
 *  When a member's browser finds a Feed post that can't be shown (YouTube says "Video unavailable", or the thumbnail is
 *  YouTube's grey placeholder for a removed video), the app hides it and reports it here. The list is kept in R2
 *  (SHARE_BUCKET, fbad/v1.json) and /api/curated-feed + /api/linkedin-feed leave those posts out for everyone.
 *  Limits: 40 reports a day per connection; ids must look like real YouTube / Instagram / LinkedIn ids; 3,000 kept.
 */
type R2 = { get(k: string): Promise<{ text(): Promise<string> } | null>; put(k: string, v: string): Promise<unknown> };
export type FeedBadEnv = { SHARE_BUCKET?: R2 };
const KEY = 'fbad/v1.json';
const json = (b: unknown, s = 200, h: Record<string, string> = {}) => new Response(JSON.stringify(b), { status: s, headers: Object.assign({ 'content-type': 'application/json', 'cache-control': 'no-store' }, h) });
const hits = new Map<string, number[]>();
let MEM: { at: number; ids: Record<string, number> } | null = null;
const OK = /^(yt:[A-Za-z0-9_-]{11}|ig:[A-Za-z0-9_-]{5,40}|li:\d{15,22})$/;

export async function feedBadIds(env: FeedBadEnv): Promise<Set<string>> {
  if (MEM && Date.now() - MEM.at < 60_000) return new Set(Object.keys(MEM.ids));
  let ids: Record<string, number> = {};
  try { const o = env.SHARE_BUCKET ? await env.SHARE_BUCKET.get(KEY) : null; if (o) ids = JSON.parse(await o.text()).ids || {}; } catch { ids = {}; }
  MEM = { at: Date.now(), ids }; return new Set(Object.keys(ids));
}
/** server item ids ("youtube:abc") -> app keys ("yt:abc") */
export const feedKey = (id: string) => String(id).replace(/^youtube:/, 'yt:').replace(/^instagram:/, 'ig:').replace(/^linkedin:/, 'li:');

export async function handleFeedBad(req: Request, env: FeedBadEnv, url: URL): Promise<Response> {
  try {
    if (req.method === 'GET') return json({ ids: [...await feedBadIds(env)] }, 200, { 'cache-control': 'public, max-age=120' });
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    const from = req.headers.get('origin'); if (from) { let ok = false; try { ok = new URL(from).host === url.host; } catch { ok = false; } if (!ok) return json({ error: 'forbidden' }, 403); }
    const ip = req.headers.get('cf-connecting-ip') || 'x', now = Date.now(), recent = (hits.get(ip) || []).filter(t => now - t < 86_400_000);
    if (recent.length >= 40) return json({ error: 'busy' }, 429); recent.push(now); hits.set(ip, recent);
    let body: { id?: unknown }; try { body = JSON.parse(await req.text()); } catch { return json({ error: 'bad_json' }, 400); }
    const id = String(body.id || '').trim(); if (!OK.test(id)) return json({ error: 'bad_id' }, 400);
    if (!env.SHARE_BUCKET) return json({ ok: true, stored: false });
    await feedBadIds(env); const ids = Object.assign({}, MEM ? MEM.ids : {});
    if (!ids[id]) {
      ids[id] = now;
      const keys = Object.keys(ids); if (keys.length > 3000) keys.sort((a, b) => ids[a] - ids[b]).slice(0, keys.length - 3000).forEach(k => delete ids[k]);
      await env.SHARE_BUCKET.put(KEY, JSON.stringify({ ids })); MEM = { at: now, ids };
    }
    return json({ ok: true });
  } catch { return json({ error: 'server' }, 500); }
}
