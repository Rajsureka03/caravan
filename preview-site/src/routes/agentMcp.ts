/* Caravan Agent MCP endpoint (Pass 274, Dec 10, 2026). POST /api/agent-mcp — MCP Streamable HTTP, stateless, JSON responses.
 * Members only (index.ts checks the Supabase token first). Each request builds the server from mcp-server/ around a
 * SupabaseStore that uses the caller's OWN token, so row-level security limits every read and write to that member.
 * No service key. Nothing here sends anything to LinkedIn (see mcp-server/README.md). */
import { handleMcpHttp } from '../../../mcp-server/src/http';
import { SupabaseStore } from '../../../mcp-server/src/store';

export type AgentMcpEnv = { SUPABASE_URL: string; SUPABASE_ANON_KEY: string };

export async function handleAgentMcp(req: Request, env: AgentMcpEnv): Promise<Response> {
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'method_not_allowed' }), { status: 405, headers: { 'content-type': 'application/json', allow: 'POST' } });
  const m = /^Bearer (.{20,4000})$/.exec(req.headers.get('authorization') || '');
  if (!m) return new Response(JSON.stringify({ error: 'sign_in' }), { status: 401, headers: { 'content-type': 'application/json' } });
  if (Number(req.headers.get('content-length') || 0) > 512 * 1024) return new Response(JSON.stringify({ error: 'too_large' }), { status: 413, headers: { 'content-type': 'application/json' } });
  const store = new SupabaseStore(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, m[1]);
  const r = await handleMcpHttp(req, { store, needSponsor: req.headers.get('x-caravan-needs-sponsor') === '1', memberName: (req.headers.get('x-caravan-first-name') || '').slice(0, 40) || undefined });
  const h = new Headers(r.headers); h.set('cache-control', 'no-store');
  return new Response(r.body, { status: r.status, headers: h });
}
