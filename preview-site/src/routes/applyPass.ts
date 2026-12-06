/* Pass 115 (Dec 4, 2026, Raj): Jobs board · external apply pass-through.
 *
 * POST /api/apply/start  { job_key, title, company, url, ats }   (member's Supabase token in Authorization)
 *   → mints a single-use token in Postgres (rpc apply_session_start; the table keeps only its SHA-256 hash),
 *     marks it REDIRECTED, and answers { url, token, callback, expires_at }:
 *       url      = the employer's posting + utm tags + state=<token> + return_url=<encoded callback>
 *       callback = https://<site>/apply/callback?state=<token>
 *     Sites that honour return_url send the member straight back; the rest (Workday, Oracle, most custom forms) ignore
 *     unknown parameters, and the app's two-tab check-in window covers them.
 * GET /apply/callback?state=…  → the app itself (the page reads the token, strips it from the address bar and confirms it).
 *
 * No user or job IDs ever appear in a URL: only the random token, which is useless without the member's own session. */

export interface ApplyEnv { SUPABASE_URL: string; SUPABASE_ANON_KEY: string; ASSETS: { fetch(r: Request): Promise<Response> } }

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const clean = (s: unknown, n: number) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

function destUrl(raw: string, token: string, callback: string): string | null {
  let u: URL; try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' || !u.hostname.includes('.')) return null;          // https postings only
  u.searchParams.set('utm_source', 'caravan'); u.searchParams.set('utm_medium', 'job_board');
  u.searchParams.set('state', token); u.searchParams.set('return_url', callback); // URLSearchParams percent-encodes the callback
  return u.toString();
}

async function rpc(env: ApplyEnv, auth: string, fn: string, args: Record<string, unknown>) {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST',
    headers: { apikey: env.SUPABASE_ANON_KEY, authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify(args) });
  const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch { /* not json */ }
  return { ok: r.ok, status: r.status, j, t };
}

export async function handleApplyStart(req: Request, env: ApplyEnv, url: URL): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const auth = req.headers.get('authorization') || '';
  if (!/^Bearer\s+\S+/.test(auth)) return json({ error: 'sign_in', message: 'Sign in to track this application.' }, 401);
  let b: any; try { b = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
  const job_key = clean(b.job_key, 300), title = clean(b.title, 200), company = clean(b.company, 200), ats = clean(b.ats, 40), raw = clean(b.url, 2000);
  if (!job_key || !/^https:\/\//.test(raw)) return json({ error: 'bad_request' }, 400);

  const s = await rpc(env, auth, 'apply_session_start', { p_job_key: job_key, p_title: title, p_company: company, p_dest: raw, p_ats: ats });
  if (!s.ok) return json({ error: s.status === 404 ? 'not_set_up' : 'start_failed' }, s.status === 401 ? 401 : 502);   // 404 = SQL not run yet
  if (!s.j || s.j.error) return json({ error: (s.j && s.j.error) || 'start_failed' }, s.j && s.j.error === 'sign_in' ? 401 : 400);

  const token: string = s.j.token, callback = `${url.origin}/apply/callback?state=${encodeURIComponent(token)}`;
  const out = destUrl(raw, token, callback); if (!out) return json({ error: 'bad_url' }, 400);
  await rpc(env, auth, 'apply_session_mark', { p_token: token, p_event: 'redirected' });   // best effort
  return json({ url: out, token, callback, expires_at: s.j.expires_at });
}

// /apply/callback: serve the app; never cache, never leak the token in a Referer
export async function handleApplyCallback(req: Request, env: ApplyEnv, url: URL): Promise<Response> {
  const r = await env.ASSETS.fetch(new Request(new URL('/', url).toString(), { headers: req.headers }));
  const h = new Headers(r.headers); h.set('cache-control', 'no-store'); h.set('referrer-policy', 'no-referrer'); h.set('x-robots-tag', 'noindex');
  return new Response(r.body, { status: r.status, headers: h });
}
