/* Caravan Agent MCP endpoint (Pass 274, Dec 10, 2026). POST /api/agent-mcp — MCP Streamable HTTP, stateless, JSON responses.
 * Members only (index.ts checks the Supabase token first). Each request builds the server from mcp-server/ around a
 * SupabaseStore that uses the caller's OWN token, so row-level security limits every read and write to that member.
 * No service key. Nothing here sends anything to LinkedIn (see mcp-server/README.md). */
import { handleMcpHttp } from '../../../mcp-server/src/http';
import { SupabaseStore } from '../../../mcp-server/src/store';

import type { AdapterMode, CurateContext } from '../../../mcp-server/src/curate/types';

/* Pass 416: curation tools read Caravan's own static data through the ASSETS binding (/mcp-data/*, /food-idx/*).
 * Keys are optional and only ever read from Worker secrets (wrangler secret put …); none are needed for 'public' mode. */
export type AgentMcpEnv = { SUPABASE_URL: string; SUPABASE_ANON_KEY: string; ASSETS?: { fetch(req: Request): Promise<Response> };
  CURATE_MODE?: string; YOUTUBE_API_KEY?: string; GOOGLE_PLACES_KEY?: string; IG_GRAPH_TOKEN?: string; IG_GRAPH_BUSINESS_ID?: string; EVENTBRITE_TOKEN?: string;
  EVENTBRITE_ORG_IDS?: string };

const JCACHE = new Map<string, Promise<any>>();
export function curateContext(env: AgentMcpEnv, origin: string): CurateContext | undefined {
  if (!env.ASSETS) return undefined;
  const mode = (['public', 'api'].includes(String(env.CURATE_MODE)) ? env.CURATE_MODE : (env.YOUTUBE_API_KEY || env.IG_GRAPH_TOKEN || env.EVENTBRITE_TOKEN ? 'api' : 'public')) as AdapterMode;
  const loadJson = (path: string) => { let p = JCACHE.get(path); if (!p) { p = env.ASSETS!.fetch(new Request(origin + path)).then(r => r.ok ? r.json() : null).catch(() => null); JCACHE.set(path, p); if (JCACHE.size > 400) JCACHE.delete(JCACHE.keys().next().value as string); } return p; };
  return { mode, loadJson, fetch: (i, n) => fetch(i, n), env: { YOUTUBE_API_KEY: env.YOUTUBE_API_KEY, GOOGLE_PLACES_KEY: env.GOOGLE_PLACES_KEY, IG_GRAPH_TOKEN: env.IG_GRAPH_TOKEN, IG_GRAPH_BUSINESS_ID: env.IG_GRAPH_BUSINESS_ID, EVENTBRITE_TOKEN: env.EVENTBRITE_TOKEN, EVENTBRITE_ORG_IDS: env.EVENTBRITE_ORG_IDS } };
}

export async function handleAgentMcp(req: Request, env: AgentMcpEnv): Promise<Response> {
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'method_not_allowed' }), { status: 405, headers: { 'content-type': 'application/json', allow: 'POST' } });
  const m = /^Bearer (.{20,4000})$/.exec(req.headers.get('authorization') || '');
  if (!m) return new Response(JSON.stringify({ error: 'sign_in' }), { status: 401, headers: { 'content-type': 'application/json' } });
  if (Number(req.headers.get('content-length') || 0) > 512 * 1024) return new Response(JSON.stringify({ error: 'too_large' }), { status: 413, headers: { 'content-type': 'application/json' } });
  const store = new SupabaseStore(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, m[1]);
  const r = await handleMcpHttp(req, { store, needSponsor: req.headers.get('x-caravan-needs-sponsor') === '1', memberName: (req.headers.get('x-caravan-first-name') || '').slice(0, 40) || undefined, curate: curateContext(env, new URL(req.url).origin) });
  const h = new Headers(r.headers); h.set('cache-control', 'no-store');
  return new Response(r.body, { status: r.status, headers: h });
}

/* Pass 418: GET /api/eventbrite-status — public health check. Says only whether the token works and how many live events the
 * followed organisers have; never returns the token or any account detail. Cached 10 minutes per isolate. */
let EB_STATUS: { at: number; body: string } | null = null;
export async function handleEventbriteStatus(env: AgentMcpEnv): Promise<Response> {
  const H = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  if (EB_STATUS && Date.now() - EB_STATUS.at < 60e3) return new Response(EB_STATUS.body, { headers: H });
  const ids = String(env.EVENTBRITE_ORG_IDS || '').split(',').map(s => s.replace(/\D/g, '')).filter(Boolean);
  const out: Record<string, unknown> = { token: !!env.EVENTBRITE_TOKEN, organisers: ids.length };
  if (env.EVENTBRITE_TOKEN) {
    const auth = { authorization: 'Bearer ' + env.EVENTBRITE_TOKEN };
    try { const me = await fetch('https://www.eventbriteapi.com/v3/users/me/', { headers: auth, signal: AbortSignal.timeout(7000) }); out.tokenValid = me.ok; if (!me.ok) out.status = me.status; } catch { out.tokenValid = null; }
    const per: Record<string, number | string> = {};
    await Promise.all(ids.slice(0, 10).map(async id => { try { const r = await fetch(`https://www.eventbriteapi.com/v3/organizers/${id}/events/?status=live`, { headers: auth, signal: AbortSignal.timeout(7000) });
      const j: any = await r.json().catch(() => ({})); per[id] = r.ok ? (j.events || []).length : 'http ' + r.status + ' ' + String(j.error || '') + ' ' + String(j.error_description || '').slice(0, 120); } catch { per[id] = 'timeout'; } }));
    out.liveEvents = per;
  }
  const body = JSON.stringify(out); EB_STATUS = { at: Date.now(), body }; return new Response(body, { headers: H });
}
