/**
 * Caravan API (Cloudflare Worker).
 *
 *   GET   /v1/catalog                 topics, lenses, interests, metros, campuses, sources (cached 5 min)
 *   GET   /v1/events?topics=&lenses=&stages=&kinds=&sort=&radius=&near=&transit=&free=&from=&to=&cursor=
 *   GET   /v1/feed?topics=&lenses=&stages=&kinds=&sort=&cursor=
 *   GET   /v1/matches                 people + pods (signed in)
 *   POST  /v1/onboarding              { lifeStage, metroId, campusId?, interests[3+], lenses? }
 *   GET   /v1/me/privacy  PATCH /v1/me/privacy
 *   GET   /v1/sources     POST /v1/sources/:id { enabled }
 *   POST  /v1/interactions            { itemType: feed|event, itemId, kind: save|hide|rsvp|click|view|report }
 *
 * Signed-out requests rank for a guest (?metro=&campus=&stage=) and are edge-cached for 60 s.
 * Signed-in requests forward the member's Supabase JWT, so RLS applies to every read and write.
 */
import { cors, fail, json, limited, type Env } from './http';
import { MockStore } from './mockStore';
import * as R from './routes';
import { HttpError, type Store } from './store';
import { SupabaseStore } from './supabaseStore';

export function makeStore(req: Request, env: Env): Store {
  const auth = req.headers.get('authorization'), jwt = auth?.startsWith('Bearer ') ? auth.slice(7) : null;
  if (env.MOCK === '1') {
    // local dev: signed in as a sample member unless ?guest=1; pick one with x-mock-member
    const guest = new URL(req.url).searchParams.get('guest') === '1';
    return new MockStore(guest ? null : req.headers.get('x-mock-member') ?? '');
  }
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) throw new HttpError(503, 'not_configured');
  return new SupabaseStore({ SUPABASE_URL: env.SUPABASE_URL, SUPABASE_ANON_KEY: env.SUPABASE_ANON_KEY }, jwt);
}

/** Structural type so the handler also runs inside Next (mock mode) without Workers globals. */
type Ctx = { waitUntil(p: Promise<unknown>): void };

export async function handle(req: Request, env: Env, ctx?: Ctx, storeOverride?: Store): Promise<Response> {
  const url = new URL(req.url), c = cors(req, env), m = req.method, p = url.pathname;
  if (m === 'OPTIONS') return new Response(null, { status: 204, headers: c });
  if (limited(req, 120)) return json({ error: 'busy' }, 429, c);

  const cacheable = m === 'GET' && !req.headers.has('authorization') && env.MOCK !== '1' && /^\/v1\/(events|feed|catalog)$/.test(p);
  const cache = typeof caches !== 'undefined' ? (caches as unknown as { default: Cache }).default : null;
  if (cacheable && cache) { const hit = await cache.match(req); if (hit) return withHeaders(hit, c); }

  try {
    const store = storeOverride ?? makeStore(req, env);
    let out: unknown;
    if (m === 'GET' && p === '/v1/catalog') out = await store.catalog();
    else if (m === 'GET' && p === '/v1/events') out = await R.listEvents(store, url);
    else if (m === 'GET' && p === '/v1/feed') out = await R.listFeed(store, url);
    else if (m === 'GET' && p === '/v1/matches') out = await R.listMatches(store);
    else if (m === 'POST' && p === '/v1/onboarding') out = await R.onboard(store, req);
    else if (m === 'GET' && p === '/v1/me/privacy') out = await R.getPrivacy(store);
    else if (m === 'PATCH' && p === '/v1/me/privacy') out = await R.patchPrivacy(store, req);
    else if (m === 'GET' && p === '/v1/sources') out = await R.listSources(store, url);
    else if (m === 'POST' && p.startsWith('/v1/sources/')) out = await R.setSource(store, decodeURIComponent(p.slice(12)), req);
    else if (m === 'POST' && p === '/v1/interactions') out = await R.interact(store, req);
    else throw new HttpError(404, 'not_found');

    const res = json(out, 200, cacheable ? { 'cache-control': 'public, max-age=60' } : {});
    if (cacheable && cache && ctx) ctx.waitUntil(cache.put(req, res.clone()));
    return withHeaders(res, c);
  } catch (e) { return withHeaders(fail(e), c); }
}

function withHeaders(r: Response, h: Record<string, string>) { const n = new Response(r.body, r); for (const [k, v] of Object.entries(h)) n.headers.set(k, v); return n; }

export default { fetch: (req: Request, env: Env, ctx: Ctx) => handle(req, env, ctx) };
