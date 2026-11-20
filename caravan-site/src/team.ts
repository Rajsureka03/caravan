/* "Ask the Caravan team" (Nov 19, 2026): member questions that Ask Caravan hands to the team, answered by the Paperclip
 * "Member Help" agent on the founder's Mac (ops/paperclip/member-help/agent.mjs).
 *
 *  GET  /api/team/status          -> { enabled }                      (is TEAM_BRIDGE_KEY set?)
 *  POST /api/team/ask   {question} -> { id }                           member (Supabase sign-in or device key)
 *  GET  /api/team/mine            -> { questions: [{id, question, status, answer?, answeredAt?}] }   member
 *  GET  /api/team/queue           -> { questions: [{id, question, created}] }   bridge (x-team-key), marks them "sent"
 *  POST /api/team/answer/<id> {answer} -> { ok }                       bridge (x-team-key)
 *
 * Storage: R2 SHARE_BUCKET under team/q/<id>.json (the question, owner id, status, answer) and team/o/<owner>/<id>
 * (an index per member). Questions are private: only their owner and the bridge can read them.
 * Limits: 1,000 characters, 5 questions per member and 30 per connection per day.
 * Needs the secret TEAM_BRIDGE_KEY (same value in ~/caravan-member-help/.env on the Mac).
 */
import { whoIs, type ShareEnv } from '../../preview-site/src/routes/share';

export type TeamEnv = ShareEnv & { TEAM_BRIDGE_KEY?: string };
type Q = { id: string; owner: string; question: string; status: 'open' | 'sent' | 'answered'; created: string; answer?: string; answeredAt?: string };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const sha = async (t: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
const newId = () => { const b = crypto.getRandomValues(new Uint8Array(12)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const ID = /^[A-Za-z0-9_-]{16}$/;

async function bump(env: TeamEnv, key: string, max: number): Promise<boolean> {
  const k = `rl/team/${new Date().toISOString().slice(0, 10)}/${(await sha(key)).slice(0, 32)}`, o = await env.SHARE_BUCKET!.get(k), n = o ? Number(await o.text()) || 0 : 0;
  if (n >= max) return false; await env.SHARE_BUCKET!.put(k, String(n + 1)); return true;
}
async function readQ(env: TeamEnv, id: string): Promise<Q | null> { const o = await env.SHARE_BUCKET!.get(`team/q/${id}.json`); return o ? JSON.parse(await o.text()) as Q : null; }
const writeQ = (env: TeamEnv, q: Q) => env.SHARE_BUCKET!.put(`team/q/${q.id}.json`, JSON.stringify(q));
function bridgeOK(req: Request, env: TeamEnv): boolean {   // constant-time compare of the bridge key
  const a = req.headers.get('x-team-key') || '', b = env.TEAM_BRIDGE_KEY || '';
  if (!b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0;
}

export async function handleTeam(req: Request, env: TeamEnv, url: URL): Promise<Response> {
  const p = url.pathname.replace(/\/+$/, '');
  if (p === '/api/team/status') return json({ enabled: !!(env.TEAM_BRIDGE_KEY && env.SHARE_BUCKET) });
  if (!env.TEAM_BRIDGE_KEY || !env.SHARE_BUCKET) return json({ error: 'not_configured' }, 503);
  const from = req.headers.get('origin'); if (from) { try { if (new URL(from).host !== url.host) return json({ error: 'forbidden' }, 403); } catch { return json({ error: 'forbidden' }, 403); } }

  if (p === '/api/team/ask' && req.method === 'POST') {
    const who = await whoIs(req, env); if (!who) return json({ error: 'sign_in' }, 401);
    let body: { question?: unknown }; try { body = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
    const question = String(body.question || '').trim().slice(0, 1000); if (question.length < 3) return json({ error: 'empty' }, 400);
    { const w = question.toLowerCase().match(/[\p{L}\p{N}']+/gu) || []; if (!w.length || (w.length >= 4 && new Set(w).size / w.length < 0.45)) return json({ error: 'unclear' }, 400); }   // garbled voice text
    if (!(await bump(env, 'who:' + who.id, 5)) || !(await bump(env, 'ip:' + (req.headers.get('cf-connecting-ip') || 'x'), 30))) return json({ error: 'daily_limit' }, 429);
    const owner = (await sha('team-owner:' + who.id)).slice(0, 32), q: Q = { id: newId(), owner, question, status: 'open', created: new Date().toISOString() };
    await writeQ(env, q); await env.SHARE_BUCKET.put(`team/o/${owner}/${q.id}`, '');
    return json({ id: q.id });
  }
  if (p === '/api/team/mine' && req.method === 'GET') {
    const who = await whoIs(req, env); if (!who) return json({ error: 'sign_in' }, 401);
    const owner = (await sha('team-owner:' + who.id)).slice(0, 32), L = await env.SHARE_BUCKET.list({ prefix: `team/o/${owner}/`, limit: 50 });
    const qs = (await Promise.all(L.objects.map(o => readQ(env, o.key.split('/').pop()!)))).filter((q): q is Q => !!q && q.owner === owner);
    return json({ questions: qs.map(q => ({ id: q.id, question: q.question, status: q.status, answer: q.answer, answeredAt: q.answeredAt })) });
  }
  if (p === '/api/team/queue' && req.method === 'GET') {
    if (!bridgeOK(req, env)) return json({ error: 'forbidden' }, 403);
    const L = await env.SHARE_BUCKET.list({ prefix: 'team/q/', limit: 200 }), out: { id: string; question: string; created: string }[] = [];
    for (const o of L.objects) { if (out.length >= 10) break; const q = await readQ(env, o.key.slice(7, -5)); if (q && q.status === 'open') { q.status = 'sent'; await writeQ(env, q); out.push({ id: q.id, question: q.question, created: q.created }); } }
    return json({ questions: out });
  }
  const m = p.match(/^\/api\/team\/answer\/([A-Za-z0-9_-]+)$/);
  if (m && req.method === 'POST') {
    if (!bridgeOK(req, env)) return json({ error: 'forbidden' }, 403);
    if (!ID.test(m[1])) return json({ error: 'bad_id' }, 400);
    const q = await readQ(env, m[1]); if (!q) return json({ error: 'not_found' }, 404);
    let body: { answer?: unknown }; try { body = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
    const answer = String(body.answer || '').trim().slice(0, 4000); if (!answer) return json({ error: 'empty' }, 400);
    q.status = 'answered'; q.answer = answer; q.answeredAt = new Date().toISOString(); await writeQ(env, q);
    return json({ ok: true });
  }
  return json({ error: 'not_found' }, 404);
}
