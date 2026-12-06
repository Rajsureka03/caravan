/* Caravan (Pass 99, Dec 3, 2026, Raj): "Apply inside Caravan" for Workday, iCIMS and Oracle portals.
 * Pass 100 (Dec 3, 2026, Raj): works on Browserbase's FREE plan. Free sessions have no keep-alive (a session ends when
 * its connection closes) and last at most 15 minutes, so the member's own page holds the one DevTools connection for the
 * whole session (the session-scoped connectUrl from Create Session; never the API key) and does the page filling itself.
 * Closing the drawer closes that connection, which ends the browser at once. The Worker creates sessions, checks the
 * account's monthly browser minutes (BROWSERBASE_MONTHLY_MINUTES, default 55 = the free plan's 1 hour minus a margin),
 * uploads the resume through the Session Uploads API, and ends sessions. On a paid plan nothing needs to change except
 * raising BROWSERBASE_MONTHLY_MINUTES (and BROWSERBASE_SESSION_MINUTES, default 14).
 * A private cloud browser (Browserbase) runs the employer's real application site; the member sees and uses it in a
 * Live View inside Caravan. Rules:
 *   - Members only (the Worker checks the Supabase sign-in first); each browser is tagged with the member's id and only
 *     that member can fill, upload to, or end it.
 *   - Only employer application hosts (Workday, iCIMS, Oracle / Taleo) can be opened, so this is never a general proxy.
 *   - The member signs in or creates the employer account themselves. Caravan never types passwords, stops at CAPTCHAs,
 *     fills only the page the member is on when they tap "Fill this page", and never presses Next or Submit.
 *   - Voluntary disclosure questions (gender, race, veteran, disability) are skipped.
 *   - Browsers end when the member closes the drawer, and after BROWSERBASE_SESSION_MINUTES (14) at most.
 * Secrets (Cloudflare dashboard > Workers & Pages > caravan > Settings > Variables and Secrets): BROWSERBASE_API_KEY,
 * optional BROWSERBASE_PROJECT_ID. Without the key, GET returns { enabled: false } and the app shows its guided steps.
 *
 *   GET  /api/browser/session                              -> { enabled, minutes }
 *   POST /api/browser/session { action: 'start', url }       -> { id, connect, live, minutes }
 *   POST /api/browser/session { action: 'live', id }         -> { live }
 *   POST /api/browser/session { action: 'resume', id, name, b64 } -> { path }   (the page then sets it on the file input)
 *   POST /api/browser/session { action: 'end', id }          -> { ok }
 */
export interface BrowserSessionEnv { BROWSERBASE_API_KEY?: string; BROWSERBASE_PROJECT_ID?: string; BROWSERBASE_MONTHLY_MINUTES?: string; BROWSERBASE_SESSION_MINUTES?: string; SUPABASE_URL: string; SUPABASE_ANON_KEY: string }
const BB = 'https://api.browserbase.com/v1';
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const ALLOWED = /(^|\.)(myworkdayjobs\.com|myworkdaysite\.com|icims\.com|oraclecloud\.com|taleo\.net)$/i;

async function memberId(req: Request, env: BrowserSessionEnv): Promise<string> {
  const m = /^Bearer (.{20,4000})$/.exec(req.headers.get('authorization') || ''); if (!m) return '';
  const r = await fetch(env.SUPABASE_URL + '/auth/v1/user', { headers: { apikey: env.SUPABASE_ANON_KEY, authorization: 'Bearer ' + m[1] } });
  if (!r.ok) return ''; const u = await r.json().catch(() => ({})) as { id?: string }; return u.id || '';
}
function bb(env: BrowserSessionEnv, path: string, init: RequestInit = {}) {
  const h = new Headers(init.headers || {}); h.set('X-BB-API-Key', env.BROWSERBASE_API_KEY || ''); if (!(init.body instanceof FormData)) h.set('content-type', 'application/json');
  return fetch(BB + path, Object.assign({}, init, { headers: h }));
}
async function owned(env: BrowserSessionEnv, id: string, uid: string): Promise<boolean> {
  if (!/^[\w-]{8,80}$/.test(id)) return false;
  const r = await bb(env, '/sessions/' + id); if (!r.ok) return false;
  const s = await r.json().catch(() => ({})) as { userMetadata?: { caravan?: string }; status?: string };
  return !!s.userMetadata && s.userMetadata.caravan === uid && (s.status === 'RUNNING' || s.status === 'PENDING');
}
let PROJECT = '';
async function projectId(env: BrowserSessionEnv): Promise<string> {
  if (env.BROWSERBASE_PROJECT_ID) return env.BROWSERBASE_PROJECT_ID; if (PROJECT) return PROJECT;
  const r = await bb(env, '/projects'); if (!r.ok) return ''; const L = await r.json().catch(() => []) as Array<{ id: string }>;
  PROJECT = (Array.isArray(L) && L[0] && L[0].id) || ''; return PROJECT;
}
async function minutesLeft(env: BrowserSessionEnv): Promise<number | null> {   // this billing period's browser minutes left under Caravan's cap
  const cap = Math.max(0, parseInt(env.BROWSERBASE_MONTHLY_MINUTES || '55', 10) || 55);
  try { const pid = await projectId(env); if (!pid) return null; const r = await bb(env, '/projects/' + pid + '/usage'); if (!r.ok) return null;
    const u = await r.json() as { browserMinutes?: number }; return Math.max(0, cap - (u.browserMinutes || 0)); } catch { return null; }
}
async function bbWhy(r: Response): Promise<string> {   // Browserbase's own error text, for the member-facing log (never includes the key)
  const t = await r.text().catch(() => ''); return (r.status + ' ' + t.replace(/\s+/g, ' ')).slice(0, 240);
}
async function liveUrl(env: BrowserSessionEnv, id: string): Promise<string> {
  const r = await bb(env, '/sessions/' + id + '/debug'); if (!r.ok) return '';
  const d = await r.json().catch(() => ({})) as { debuggerFullscreenUrl?: string }; const u = d.debuggerFullscreenUrl || '';
  return u ? u + (u.indexOf('?') >= 0 ? '&' : '?') + 'navbar=false' : '';
}

export async function handleBrowserSession(req: Request, env: BrowserSessionEnv): Promise<Response> {
  const enabled = !!env.BROWSERBASE_API_KEY;
  if (req.method === 'GET') {
    if (enabled && new URL(req.url).searchParams.get('check') === '1') { const r = await bb(env, '/projects'); return json({ enabled, projects: r.ok ? 'ok' : await bbWhy(r) }); }
    return json({ enabled, minutes: enabled ? await minutesLeft(env) : 0 });
  }
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (!enabled) return json({ error: 'not_configured', message: 'The live browser isn’t switched on yet.' }, 503);
  const uid = await memberId(req, env); if (!uid) return json({ error: 'sign_in', message: 'Sign in to Caravan to use this.' }, 401);
  const b = await req.json().catch(() => ({})) as { action?: string; id?: string; url?: string; name?: string; b64?: string };
  try {
    if (b.action === 'start') {
      let u: URL; try { u = new URL(String(b.url || '')); } catch { return json({ error: 'url', message: 'That application link isn’t supported.' }, 400); }
      if (u.protocol !== 'https:' || !ALLOWED.test(u.hostname)) return json({ error: 'url', message: 'Only Workday, iCIMS and Oracle application sites open in the live browser.' }, 400);
      const left = await minutesLeft(env);
      if (left !== null && left < 5) return json({ error: 'quota', message: 'Caravan’s live-browser time for this month is used up. Use the step-by-step answers and open their site instead.' }, 429);
      const mins = Math.min(Math.max(parseInt(env.BROWSERBASE_SESSION_MINUTES || '14', 10) || 14, 2), left !== null ? Math.max(2, left) : 360);
      const body: Record<string, unknown> = { timeout: mins * 60, userMetadata: { caravan: uid }, browserSettings: { viewport: { width: 1280, height: 900 }, blockAds: true } };
      if (env.BROWSERBASE_PROJECT_ID) body.projectId = env.BROWSERBASE_PROJECT_ID;
      let r = await bb(env, '/sessions', { method: 'POST', body: JSON.stringify(body) });
      if (!r.ok && r.status !== 429 && r.status !== 401 && r.status !== 403) {   // some browser settings are paid-plan only: retry with the defaults
        delete body.browserSettings; r = await bb(env, '/sessions', { method: 'POST', body: JSON.stringify(body) }); }
      if (!r.ok) return json({ error: 'start', detail: await bbWhy(r), message: r.status === 429 ? 'The live browser is busy (too many people using it right now). Try again in a few minutes, or open their site.' : 'Couldn’t start the live browser. Open their site instead.' }, 502);
      const s = await r.json() as { id: string; connectUrl: string };
      return json({ id: s.id, connect: s.connectUrl, live: await liveUrl(env, s.id), url: u.toString(), minutes: mins });
    }
    const id = String(b.id || '');
    if (b.action === 'end') { if (await owned(env, id, uid)) await bb(env, '/sessions/' + id, { method: 'POST', body: JSON.stringify(Object.assign({ status: 'REQUEST_RELEASE' }, env.BROWSERBASE_PROJECT_ID ? { projectId: env.BROWSERBASE_PROJECT_ID } : {})) }); return json({ ok: true }); }
    if (!(await owned(env, id, uid))) return json({ error: 'gone', message: 'This browser session ended. Start a new one.' }, 404);
    if (b.action === 'live') return json({ live: await liveUrl(env, id) });
    if (b.action === 'resume') {
      const name = String(b.name || 'resume.pdf').replace(/[^\w.-]+/g, '_').slice(-80) || 'resume.pdf', raw = String(b.b64 || '');
      if (!raw || raw.length > 11_500_000) return json({ error: 'big', message: 'That resume is over 8 MB.' }, 400);
      const bytes = Uint8Array.from(atob(raw), ch => ch.charCodeAt(0)), fd = new FormData();
      fd.append('file', new Blob([bytes], { type: /\.pdf$/i.test(name) ? 'application/pdf' : 'application/octet-stream' }), name);
      const up = await bb(env, '/sessions/' + id + '/uploads', { method: 'POST', body: fd }); if (!up.ok) return json({ error: 'upload', message: 'Couldn’t upload it. Use their upload button instead.' }, 502);
      return json({ path: '/tmp/.uploads/' + name });
    }
    return json({ error: 'action' }, 400);
  } catch { return json({ error: 'failed', message: 'The live browser didn’t respond. Try again, or open their site.' }, 502); }
}
