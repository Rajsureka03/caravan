/**
 * Pass 364 (Dec 12, 2026, Raj): Sign In with LinkedIn (OpenID Connect) for the job-board outreach feature.
 * Scopes: openid profile email. LinkedIn has no open API to message, connect or search people, so this only
 * confirms who the member is on LinkedIn (name, photo). The LinkedIn access token is used once for userinfo and
 * never stored. Secrets: LINKEDIN_CLIENT_ID, LINKEDIN_CLIENT_SECRET (Raj sets them with "Set LinkedIn Keys.command").
 *
 *   POST /api/linkedin/start   (signed in)  -> { url }   LinkedIn's consent page, with a one-time state
 *   GET  /api/linkedin/callback?code&state  -> 302 /?li=<state>#profile   result kept 10 minutes
 *   POST /api/linkedin/claim   (signed in, { state }) -> { ok, name, picture }  saved on the member's own profile row
 *   GET  /api/linkedin/status               -> { enabled }
 */
type R2 = { get(k: string): Promise<{ text(): Promise<string> } | null>; put(k: string, v: string): Promise<unknown>; delete(k: string): Promise<unknown> };
export type LinkedInEnv = { LINKEDIN_CLIENT_ID?: string; LINKEDIN_CLIENT_SECRET?: string; SHARE_BUCKET?: R2; SUPABASE_URL: string; SUPABASE_ANON_KEY: string };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const TTL = 10 * 60_000;
const rand = () => [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');

async function memberId(req: Request, env: LinkedInEnv): Promise<{ id: string; token: string } | null> {
  const m = /^Bearer (.{20,4000})$/.exec(req.headers.get('authorization') || ''); if (!m) return null;
  const r = await fetch(env.SUPABASE_URL + '/auth/v1/user', { headers: { apikey: env.SUPABASE_ANON_KEY, authorization: 'Bearer ' + m[1] } });
  if (!r.ok) return null; const u: any = await r.json().catch(() => null); return u && u.id ? { id: String(u.id), token: m[1] } : null;
}
const redirectUri = (url: URL) => url.origin + '/api/linkedin/callback';

export async function handleLinkedIn(req: Request, env: LinkedInEnv, url: URL): Promise<Response> {
  const sub = url.pathname.replace(/^\/api\/linkedin\/?/, '');
  const on = !!(env.LINKEDIN_CLIENT_ID && env.LINKEDIN_CLIENT_SECRET && env.SHARE_BUCKET);
  if (sub === 'status' && req.method === 'GET') return json({ enabled: on });
  if (!on) return json({ error: 'not_configured' }, 503);
  const B = env.SHARE_BUCKET!;

  if (sub === 'start' && req.method === 'POST') {
    const me = await memberId(req, env); if (!me) return json({ error: 'sign_in' }, 401);
    const state = rand(); await B.put('li/state/' + state, JSON.stringify({ uid: me.id, at: Date.now() }));
    const q = new URLSearchParams({ response_type: 'code', client_id: env.LINKEDIN_CLIENT_ID!, redirect_uri: redirectUri(url), state, scope: 'openid profile email' });
    return json({ url: 'https://www.linkedin.com/oauth/v2/authorization?' + q.toString() });
  }

  if (sub === 'callback' && req.method === 'GET') {
    const state = url.searchParams.get('state') || '', code = url.searchParams.get('code') || '', back = (r: string) => Response.redirect(url.origin + '/?li=' + r + '#profile', 302);
    if (!/^[a-f0-9]{48}$/.test(state)) return back('error');
    const o = await B.get('li/state/' + state); if (!o) return back('expired'); await B.delete('li/state/' + state);
    const st = JSON.parse(await o.text()); if (Date.now() - st.at > TTL) return back('expired');
    if (!code) return back(url.searchParams.get('error') === 'user_cancelled_authorize' || url.searchParams.get('error') === 'user_cancelled_login' ? 'cancelled' : 'error');
    const tr = await fetch('https://www.linkedin.com/oauth/v2/accessToken', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(url), client_id: env.LINKEDIN_CLIENT_ID!, client_secret: env.LINKEDIN_CLIENT_SECRET! }) });
    if (tr.status === 429) return back('busy'); if (!tr.ok) { console.error('linkedin: token exchange', tr.status); return back('error'); }
    const tok: any = await tr.json().catch(() => null); if (!tok || !tok.access_token) return back('error');
    const ui = await fetch('https://api.linkedin.com/v2/userinfo', { headers: { authorization: 'Bearer ' + tok.access_token } });   // the token is used here once and dropped
    if (!ui.ok) { console.error('linkedin: userinfo', ui.status); return back(ui.status === 429 ? 'busy' : 'error'); }
    const p: any = await ui.json().catch(() => null); if (!p || !p.sub) return back('error');
    await B.put('li/result/' + state, JSON.stringify({ uid: st.uid, at: Date.now(), sub: String(p.sub).slice(0, 200), name: String(p.name || [p.given_name, p.family_name].filter(Boolean).join(' ')).slice(0, 120),
      picture: /^https:\/\//.test(p.picture || '') ? String(p.picture).slice(0, 1000) : null }));
    return back(state);
  }

  if (sub === 'claim' && req.method === 'POST') {
    const me = await memberId(req, env); if (!me) return json({ error: 'sign_in' }, 401);
    let body: any = {}; try { body = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
    const state = String(body.state || ''); if (!/^[a-f0-9]{48}$/.test(state)) return json({ error: 'bad_state' }, 400);
    const o = await B.get('li/result/' + state); if (!o) return json({ error: 'expired' }, 410); const r = JSON.parse(await o.text());
    if (r.uid !== me.id) return json({ error: 'forbidden' }, 403); await B.delete('li/result/' + state);
    if (Date.now() - r.at > TTL) return json({ error: 'expired' }, 410);
    const up = await fetch(env.SUPABASE_URL + '/rest/v1/profiles?id=eq.' + encodeURIComponent(me.id), { method: 'PATCH',   // the member's own token: RLS applies
      headers: { apikey: env.SUPABASE_ANON_KEY, authorization: 'Bearer ' + me.token, 'content-type': 'application/json', prefer: 'return=minimal' },
      body: JSON.stringify({ linkedin_sub: r.sub, linkedin_name: r.name, linkedin_picture: r.picture, linkedin_linked_at: new Date().toISOString() }) });
    if (!up.ok) { const t = await up.text().catch(() => ''); return json({ error: /linkedin_/.test(t) ? 'needs_sql' : 'save_failed' }, 500); }
    return json({ ok: true, name: r.name, picture: r.picture });
  }
  return json({ error: 'not_found' }, 404);
}
