/**
 * Pass 368 (Dec 12, 2026, Raj): Google Photos for Marketplace listings, through the Google Photos Picker API.
 * Members pick photos in Google Photos itself; Caravan only ever sees the items they picked (never their library).
 * The member's Google access token comes from Google Identity Services in the page, is sent per request in the
 * X-Goog-Token header, and is never stored. Every route also needs the member's Caravan (Supabase) sign-in.
 * Setup (Raj): GOOGLE_PHOTOS_CLIENT_ID (OAuth web client, origin https://caravan.rajsureka03.workers.dev), set with
 * "Set Google Photos Client ID.command". Until it is set, /config answers { enabled:false } and the page uses camera roll.
 *
 *   GET    /api/gphotos/config                 -> { enabled, clientId }
 *   POST   /api/gphotos/session  { max }       -> { id, pickerUri, poll, timeout }
 *   GET    /api/gphotos/session?id=            -> { set, poll, timeout }
 *   DELETE /api/gphotos/session?id=            -> { ok }
 *   GET    /api/gphotos/items?id=              -> { items: [{ id, url, mime, name, type, w, h, camera }] }
 *   POST   /api/gphotos/media  { url }         -> the picked photo's bytes, at most 2048 px (baseUrl + =w2048-h2048)
 */
export type GPhotosEnv = { GOOGLE_PHOTOS_CLIENT_ID?: string; SUPABASE_URL: string; SUPABASE_ANON_KEY: string };
const API = 'https://photospicker.googleapis.com/v1/';
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const dur = (s: unknown) => { const m = /^([\d.]+)s$/.exec(String(s || '')); return m ? Math.round(+m[1] * 1000) : 0; };
const okId = (s: string) => /^[A-Za-z0-9_-]{6,200}$/.test(s);

async function signedIn(req: Request, env: GPhotosEnv): Promise<boolean> {
  const m = /^Bearer (.{20,4000})$/.exec(req.headers.get('authorization') || ''); if (!m) return false;
  const r = await fetch(env.SUPABASE_URL + '/auth/v1/user', { headers: { apikey: env.SUPABASE_ANON_KEY, authorization: 'Bearer ' + m[1] } });
  return r.ok;
}

export async function handleGPhotos(req: Request, env: GPhotosEnv, url: URL): Promise<Response> {
  const sub = url.pathname.replace(/^\/api\/gphotos\/?/, ''), cid = (env.GOOGLE_PHOTOS_CLIENT_ID || '').trim();
  if (sub === 'config' && req.method === 'GET') return json({ enabled: !!cid, clientId: cid || null });
  if (!cid) return json({ error: 'not_configured' }, 503);
  if (!(await signedIn(req, env))) return json({ error: 'sign_in' }, 401);
  const tok = (req.headers.get('x-goog-token') || '').trim();
  if (!/^[\w.\-~+/=]{20,4096}$/.test(tok)) return json({ error: 'auth' }, 401);
  const G = (path: string, init: RequestInit = {}) => fetch(API + path, Object.assign({}, init, { headers: Object.assign({ authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, init.headers || {}) }));
  const fail = async (r: Response) => { const t = await r.text().catch(() => ''); return json({ error: r.status === 401 ? 'auth' : /FAILED_PRECONDITION/.test(t) ? 'no_photos_account' : 'google_' + r.status }, r.status === 401 ? 401 : 502); };

  if (sub === 'session' && req.method === 'POST') {
    const b: any = await req.json().catch(() => ({})), max = Math.max(1, Math.min(6, Math.floor(+b.max || 6)));
    let r = await G('sessions', { method: 'POST', body: JSON.stringify({ pickingConfig: { maxItemCount: String(max) } }) });
    if (r.status === 400) r = await G('sessions', { method: 'POST', body: '{}' });   // older API shape without pickingConfig
    if (!r.ok) return fail(r);
    const s: any = await r.json();
    if (!s.id || !/^https:\/\/[a-z0-9.-]*google\.com\//.test(String(s.pickerUri || ''))) return json({ error: 'google_bad' }, 502);
    return json({ id: s.id, pickerUri: s.pickerUri, poll: dur(s.pollingConfig && s.pollingConfig.pollInterval), timeout: dur(s.pollingConfig && s.pollingConfig.timeoutIn) });
  }
  const id = url.searchParams.get('id') || '';
  if (sub === 'session' && (req.method === 'GET' || req.method === 'DELETE')) {
    if (!okId(id)) return json({ error: 'bad_id' }, 400);
    const r = await G('sessions/' + encodeURIComponent(id), { method: req.method });
    if (!r.ok) return fail(r);
    if (req.method === 'DELETE') return json({ ok: true });
    const s: any = await r.json();
    return json({ set: !!s.mediaItemsSet, poll: dur(s.pollingConfig && s.pollingConfig.pollInterval), timeout: dur(s.pollingConfig && s.pollingConfig.timeoutIn) });
  }
  if (sub === 'items' && req.method === 'GET') {
    if (!okId(id)) return json({ error: 'bad_id' }, 400);
    const out: any[] = []; let page = '';
    for (let i = 0; i < 3 && out.length < 12; i++) {
      const r = await G('mediaItems?sessionId=' + encodeURIComponent(id) + '&pageSize=25' + (page ? '&pageToken=' + encodeURIComponent(page) : ''));
      if (!r.ok) return fail(r);
      const j: any = await r.json();
      (j.mediaItems || []).forEach((m: any) => { const f = m.mediaFile || {}, md = f.mediaFileMetadata || {};
        out.push({ id: m.id, url: f.baseUrl, mime: f.mimeType || '', name: f.filename || '', type: m.type || '', w: +md.width || 0, h: +md.height || 0, camera: !!(md.cameraMake || md.cameraModel) }); });
      page = j.nextPageToken || ''; if (!page) break;
    }
    return json({ items: out.slice(0, 12) });
  }
  if (sub === 'media' && req.method === 'POST') {
    const b: any = await req.json().catch(() => ({})); let u: URL;
    try { u = new URL(String(b.url || '')); } catch { return json({ error: 'bad_url' }, 400); }
    if (u.protocol !== 'https:' || !/(^|\.)googleusercontent\.com$/.test(u.hostname)) return json({ error: 'bad_url' }, 400);
    const r = await fetch(u.toString().replace(/=[^/]*$/, '') + '=w2048-h2048', { headers: { authorization: 'Bearer ' + tok } });
    if (!r.ok) return json({ error: 'google_' + r.status }, r.status === 401 ? 401 : 502);
    const ct = r.headers.get('content-type') || '';
    if (!/^image\//.test(ct)) return json({ error: 'not_image' }, 415);
    const buf = await r.arrayBuffer(); if (buf.byteLength > 20e6) return json({ error: 'too_big' }, 413);
    return new Response(buf, { headers: { 'content-type': ct, 'cache-control': 'no-store' } });
  }
  return json({ error: 'not_found' }, 404);
}
