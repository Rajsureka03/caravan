/* Pass 217 (Dec 8, 2026, Raj): members stay signed in on the live site.
 * The browser keeps the Supabase session in localStorage, but Safari (and some phones under storage pressure) can clear
 * that storage, which signed members out. This keeps a copy of the member's refresh token in a first-party, HttpOnly,
 * Secure cookie scoped to this one path (never readable by page scripts, never sent with other requests), for 400 days.
 *   POST   /api/session-keep  {refresh_token}   save / update the copy (called after every sign-in and token refresh)
 *   POST   /api/session-keep  {restore:true}    no session on this device: trade the copy for a fresh session
 *   DELETE /api/session-keep                    Log out: forget the copy
 * Only same-origin requests carrying the X-Caravan-Keep header are accepted. No password is ever stored. */
type KeepEnv = { SUPABASE_URL: string; SUPABASE_ANON_KEY: string };
const NAME = 'cv_keep', PATH = '/api/session-keep', AGE = 400 * 86400;
const out = (body: unknown, status = 200, cookie?: string) => {
  const h = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store' }); if (cookie) h.append('set-cookie', cookie);
  return new Response(body == null ? null : JSON.stringify(body), { status, headers: h });
};
const setC = (v: string) => `${NAME}=${encodeURIComponent(v)}; Max-Age=${AGE}; Path=${PATH}; HttpOnly; Secure; SameSite=Strict`;
const clearC = () => `${NAME}=; Max-Age=0; Path=${PATH}; HttpOnly; Secure; SameSite=Strict`;
function readC(req: Request): string {
  const m = new RegExp('(?:^|;\\s*)' + NAME + '=([^;]*)').exec(req.headers.get('cookie') || '');
  try { return m ? decodeURIComponent(m[1]) : ''; } catch { return ''; }
}
export async function handleSessionKeep(req: Request, env: KeepEnv, url: URL): Promise<Response> {
  const origin = req.headers.get('origin');
  if (req.headers.get('x-caravan-keep') !== '1' || (origin && origin !== url.origin)) return out({ error: 'forbidden' }, 403);
  if (req.method === 'DELETE') return out(null, 204, clearC());
  if (req.method !== 'POST') return out({ error: 'method' }, 405);
  let b: { refresh_token?: string; restore?: boolean } = {}; try { b = await req.json(); } catch { /* empty */ }
  if (b.restore) {
    const rt = readC(req); if (!rt) return out(null, 204);
    const r = await fetch(env.SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: env.SUPABASE_ANON_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ refresh_token: rt }) });
    if (!r.ok) return out({ error: 'expired' }, 401, r.status >= 400 && r.status < 500 ? clearC() : undefined);   // a dead copy is dropped; a Supabase outage keeps it
    const s = await r.json() as { access_token?: string; refresh_token?: string };
    if (!s.access_token || !s.refresh_token) return out({ error: 'expired' }, 401);
    return out({ access_token: s.access_token, refresh_token: s.refresh_token }, 200, setC(s.refresh_token));
  }
  const rt = String(b.refresh_token || ''); if (!/^[A-Za-z0-9._-]{8,512}$/.test(rt)) return out({ error: 'bad_token' }, 400);
  return out(null, 204, setC(rt));
}
