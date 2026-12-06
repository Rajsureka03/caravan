/* Sending journal photos/videos straight to WhatsApp and Instagram, using the share links in routes/share.ts as the
 * public media URL both platforms fetch from.
 *
 * NOT DEPLOYED (Nov 18, 2026). Wired in src/index.ts. Each part answers 503 until its secrets are set:
 *
 * WhatsApp (WhatsApp Business Platform, Cloud API): Caravan's WhatsApp number sends the photo/video to a number the
 * member types (family abroad, a friend). Business-initiated messages must use a template Meta approved.
 *   POST /api/social/whatsapp   { share: "<share id>", to: "+14045551234" }   ->  { ok, id }
 *   secrets: WHATSAPP_TOKEN (system-user permanent token), WHATSAPP_PHONE_ID (the number's Phone Number ID)
 *   vars:    WHATSAPP_TEMPLATE (default "journal_share"), WHATSAPP_LANG (default "en_US")
 *   template: category Utility or Marketing, header = IMAGE (or a second template "<name>_video" with header VIDEO),
 *            body e.g. "{{1}} shared a moment from Caravan with you: {{2}}" (1 = member's first name, 2 = event/title)
 *   limits: 20 sends per member per day; numbers in E.164 form only.
 *
 * Instagram (Instagram API with Instagram Login): members connect their own Instagram Business or Creator account,
 * then Caravan publishes to it (feed post, Reel or Story). Personal accounts can't be published to by any app.
 *   POST /api/social/instagram/connect     -> { url }   (open it; Instagram asks the member to allow Caravan)
 *   GET  /api/social/instagram/callback    Instagram sends the member back here; the token is held as pending (encrypted)
 *   POST /api/social/instagram/claim       { code }  the identity that started /connect claims the pending token
 *   GET  /api/social/instagram/status      -> { connected, username }
 *   POST /api/social/instagram/publish     { share, caption, as: "post" | "reel" | "story" }  -> { ok, id }
 *   POST /api/social/instagram/disconnect
 *   secrets: INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET
 *   Meta app settings: Instagram > API setup with Instagram login > Business login settings > OAuth redirect URI =
 *   https://caravan-preview.rajsureka03.workers.dev/api/social/instagram/callback
 *   permissions: instagram_business_basic, instagram_business_content_publish (App Review before members other than
 *   the app's own testers can use it).
 *
 * Text messages (Twilio, Nov 18, 2026: BUILT BUT SWITCHED OFF): Caravan's own number texts the photo/video to a phone
 * number the member types, as MMS in the US and Canada (elsewhere the text carries the Caravan link, whose preview is the photo).
 *   GET  /api/social/sms/status   -> { enabled }
 *   POST /api/social/sms          { share: "<share id>", to: "+14045551234", text? }  ->  { ok, id }
 *   secrets to switch it on: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM (a Twilio number in +E.164 form)
 *            or TWILIO_MESSAGING_SERVICE_SID. US numbers need A2P 10DLC registration (or a verified toll-free number).
 *   limits: 20 texts per member per day; recipients who reply STOP are blocked by Twilio itself.
 *
 * Tokens are stored in the R2 bucket (social/ig/<member id>.json), encrypted with AES-GCM using a key derived from
 * INSTAGRAM_APP_SECRET; they're never sent to the browser.
 */
import { ID, whoIs, type Meta, type ShareEnv } from './share';

export type SocialEnv = ShareEnv & {
  WHATSAPP_TOKEN?: string; WHATSAPP_PHONE_ID?: string; WHATSAPP_TEMPLATE?: string; WHATSAPP_LANG?: string;
  INSTAGRAM_APP_ID?: string; INSTAGRAM_APP_SECRET?: string;
  TWILIO_ACCOUNT_SID?: string; TWILIO_AUTH_TOKEN?: string; TWILIO_FROM?: string; TWILIO_MESSAGING_SERVICE_SID?: string;
};

const GRAPH = 'https://graph.facebook.com/v21.0', IG_GRAPH = 'https://graph.instagram.com/v21.0';
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const E164 = /^\+[1-9]\d{7,14}$/;

async function ownShare(env: SocialEnv, userId: string, id: unknown): Promise<Meta | null> {
  if (typeof id !== 'string' || !ID.test(id) || !env.SHARE_BUCKET) return null;
  const o = await env.SHARE_BUCKET.get(`s/${id}/meta.json`); if (!o) return null;
  const m = (await o.json()) as Meta;
  return m.owner === userId && new Date(m.expires) > new Date() ? m : null;
}
async function body(req: Request): Promise<Record<string, unknown>> { try { const v = await req.json(); return v && typeof v === 'object' ? v as Record<string, unknown> : {}; } catch { return {}; } }
function sameSite(req: Request, url: URL) { const f = req.headers.get('origin'); if (!f) return true; try { return new URL(f).host === url.host; } catch { return false; } }

// ---------- WhatsApp ----------
async function whatsapp(req: Request, env: SocialEnv, url: URL): Promise<Response> {
  if (!env.WHATSAPP_TOKEN || !env.WHATSAPP_PHONE_ID || !env.SHARE_BUCKET) return json({ error: 'not_configured' }, 503);
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const user = await whoIs(req, env); if (!user) return json({ error: 'not_signed_in' }, 401);
  const b = await body(req), to = String(b.to || '').replace(/[\s().-]/g, '');
  if (!E164.test(to)) return json({ error: 'bad_number', hint: 'Use the full number with country code, like +91 98765 43210.' }, 400);
  // Nov 29, 2026: an invite to Caravan from the profile (text only, the member's own invite link; same daily limit)
  if (b.invite === true) {
    const link = String(b.link || ''); let okLink = false; try { okLink = new URL(link).host === url.host; } catch { okLink = false; }
    if (!okLink) return json({ error: 'bad_link' }, 400);
    const day0 = new Date().toISOString().slice(0, 10), ck0 = `social/sms-count/${user.id}/${day0}`;
    const c0 = await env.SHARE_BUCKET!.get(ck0), n0 = c0 ? Number(await c0.text()) || 0 : 0;
    if (n0 >= 20) return json({ error: 'daily_limit' }, 429);
    const f0 = new URLSearchParams({ To: to, Body: 'Your friend invited you to Caravan, the community for international students: ' + link.slice(0, 300) + '\nReply STOP to opt out.' });
    if (env.TWILIO_MESSAGING_SERVICE_SID) f0.set('MessagingServiceSid', env.TWILIO_MESSAGING_SERVICE_SID); else f0.set('From', env.TWILIO_FROM!);
    const r0 = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, { method: 'POST', body: f0, headers: { authorization: 'Basic ' + btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`), 'content-type': 'application/x-www-form-urlencoded' } });
    const j0 = (await r0.json().catch(() => ({}))) as { sid?: string; message?: string };
    if (!r0.ok || !j0.sid) return json({ error: 'sms_failed', detail: j0.message || r0.status }, 502);
    await env.SHARE_BUCKET!.put(ck0, String(n0 + 1));
    return json({ ok: true, id: j0.sid });
  }
  const meta = await ownShare(env, user.id, b.share); if (!meta) return json({ error: 'bad_share' }, 404);

  // daily limit per member
  const day = new Date().toISOString().slice(0, 10), ck = `social/wa-count/${user.id}/${day}`;
  const c = await env.SHARE_BUCKET.get(ck), n = c ? Number(await c.text()) || 0 : 0;
  if (n >= 20) return json({ error: 'daily_limit' }, 429);

  const vid = meta.files[0]?.type.startsWith('video/'), link = `${url.origin}/s/${b.share}/0`;
  const tpl = (env.WHATSAPP_TEMPLATE || 'journal_share') + (vid ? '_video' : '');
  const payload = {
    messaging_product: 'whatsapp', to: to.slice(1), type: 'template',
    template: { name: tpl, language: { code: env.WHATSAPP_LANG || 'en_US' }, components: [
      { type: 'header', parameters: [vid ? { type: 'video', video: { link } } : { type: 'image', image: { link } }] },
      { type: 'body', parameters: [{ type: 'text', text: (user.name || 'A friend').slice(0, 40) }, { type: 'text', text: meta.title.slice(0, 120) }] },
    ] },
  };
  const r = await fetch(`${GRAPH}/${env.WHATSAPP_PHONE_ID}/messages`, { method: 'POST', headers: { authorization: `Bearer ${env.WHATSAPP_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  const j = (await r.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string; code?: number } };
  if (!r.ok || !j.messages?.length) return json({ error: 'whatsapp_failed', detail: j.error?.message || r.status }, 502);
  await env.SHARE_BUCKET.put(ck, String(n + 1));
  return json({ ok: true, id: j.messages[0].id });
}

// ---------- Text messages (Twilio; off until its secrets are set) ----------
const smsOn = (env: SocialEnv) => !!(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && (env.TWILIO_FROM || env.TWILIO_MESSAGING_SERVICE_SID) && env.SHARE_BUCKET);
async function sms(req: Request, env: SocialEnv, url: URL): Promise<Response> {
  if (url.pathname === '/api/social/sms/status') return json({ enabled: smsOn(env) });
  if (!smsOn(env)) return json({ error: 'not_configured' }, 503);
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const user = await whoIs(req, env); if (!user) return json({ error: 'not_signed_in' }, 401);
  const b = await body(req), to = String(b.to || '').replace(/[\s().-]/g, '');
  if (!E164.test(to)) return json({ error: 'bad_number', hint: 'Use the full number with country code, like +1 404 555 1234.' }, 400);
  // Nov 29, 2026: an invite to Caravan from the profile (text only, the member's own invite link; same daily limit)
  if (b.invite === true) {
    const link = String(b.link || ''); let okLink = false; try { okLink = new URL(link).host === url.host; } catch { okLink = false; }
    if (!okLink) return json({ error: 'bad_link' }, 400);
    const day0 = new Date().toISOString().slice(0, 10), ck0 = `social/sms-count/${user.id}/${day0}`;
    const c0 = await env.SHARE_BUCKET!.get(ck0), n0 = c0 ? Number(await c0.text()) || 0 : 0;
    if (n0 >= 20) return json({ error: 'daily_limit' }, 429);
    const f0 = new URLSearchParams({ To: to, Body: 'Your friend invited you to Caravan, the community for international students: ' + link.slice(0, 300) + '\nReply STOP to opt out.' });
    if (env.TWILIO_MESSAGING_SERVICE_SID) f0.set('MessagingServiceSid', env.TWILIO_MESSAGING_SERVICE_SID); else f0.set('From', env.TWILIO_FROM!);
    const r0 = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, { method: 'POST', body: f0, headers: { authorization: 'Basic ' + btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`), 'content-type': 'application/x-www-form-urlencoded' } });
    const j0 = (await r0.json().catch(() => ({}))) as { sid?: string; message?: string };
    if (!r0.ok || !j0.sid) return json({ error: 'sms_failed', detail: j0.message || r0.status }, 502);
    await env.SHARE_BUCKET!.put(ck0, String(n0 + 1));
    return json({ ok: true, id: j0.sid });
  }
  const meta = await ownShare(env, user.id, b.share); if (!meta) return json({ error: 'bad_share' }, 404);
  const day = new Date().toISOString().slice(0, 10), ck = `social/sms-count/${user.id}/${day}`;
  const c = await env.SHARE_BUCKET!.get(ck), n = c ? Number(await c.text()) || 0 : 0;
  if (n >= 20) return json({ error: 'daily_limit' }, 429);
  const page = `${url.origin}/s/${b.share}`, mms = /^\+1/.test(to);   // MMS only reaches US/Canada numbers
  const f = new URLSearchParams({ To: to, Body: (String(b.text || meta.title || 'A moment from Caravan').slice(0, 300) + '\n\n' + page + '\nReply STOP to opt out.') });
  if (env.TWILIO_MESSAGING_SERVICE_SID) f.set('MessagingServiceSid', env.TWILIO_MESSAGING_SERVICE_SID); else f.set('From', env.TWILIO_FROM!);
  if (mms) meta.files.slice(0, 10).forEach(x => f.append('MediaUrl', `${page}/${x.n}`));
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
    method: 'POST', body: f, headers: { authorization: 'Basic ' + btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`), 'content-type': 'application/x-www-form-urlencoded' } });
  const j = (await r.json().catch(() => ({}))) as { sid?: string; message?: string; code?: number };
  if (!r.ok || !j.sid) return json({ error: 'sms_failed', detail: j.message || r.status }, 502);
  await env.SHARE_BUCKET!.put(ck, String(n + 1));
  return json({ ok: true, id: j.sid });
}

// ---------- Instagram ----------
const enc = new TextEncoder(), dec = new TextDecoder();
const b64u = (a: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function hmac(secret: string, msg: string) { const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(msg))); }
async function aesKey(secret: string) { const d = await crypto.subtle.digest('SHA-256', enc.encode('caravan-ig-tokens:' + secret)); return crypto.subtle.importKey('raw', d, 'AES-GCM', false, ['encrypt', 'decrypt']); }
type IgTok = { igId: string; username: string; token: string; expires: number };
async function igSave(env: SocialEnv, uid: string, t: IgTok) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(env.INSTAGRAM_APP_SECRET!), enc.encode(JSON.stringify(t)));
  await env.SHARE_BUCKET!.put(`social/ig/${uid}.json`, JSON.stringify({ iv: b64u(iv), ct: b64u(ct) }));
}
async function igLoad(env: SocialEnv, uid: string): Promise<IgTok | null> {
  const o = await env.SHARE_BUCKET!.get(`social/ig/${uid}.json`); if (!o) return null;
  try { const { iv, ct } = (await o.json()) as { iv: string; ct: string }; return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(iv) }, await aesKey(env.INSTAGRAM_APP_SECRET!), unb64u(ct)))); } catch { return null; }
}
// Nov 30, 2026 (security): Instagram's answer is held as "pending" under a one-time code until the same Caravan identity
// that started the connection claims it (POST /claim). Without this, someone could send another person their own connect
// link and that person's Instagram would be linked to the sender's Caravan identity.
type IgPending = { uid: string; tok: IgTok; exp: number };
const igPendingKey = (code: string) => `social/ig-pending/${code}.json`;
async function igPendingSave(env: SocialEnv, code: string, p: IgPending) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(env.INSTAGRAM_APP_SECRET!), enc.encode(JSON.stringify(p)));
  await env.SHARE_BUCKET!.put(igPendingKey(code), JSON.stringify({ iv: b64u(iv), ct: b64u(ct) }));
}
async function igPendingLoad(env: SocialEnv, code: string): Promise<IgPending | null> {
  const o = await env.SHARE_BUCKET!.get(igPendingKey(code)); if (!o) return null;
  try { const { iv, ct } = (await o.json()) as { iv: string; ct: string }; const p = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(iv) }, await aesKey(env.INSTAGRAM_APP_SECRET!), unb64u(ct)))) as IgPending; return p.exp > Date.now() ? p : null; } catch { return null; }
}
// The page Instagram sends the member back to: it claims the pending connection with this site's saved sign-in / device key
// (the same identity the app used to start it). If that isn't the right identity (e.g. the share window was opened from the
// claude.ai app, whose device key only that window holds), it hands the code to the window that opened it to claim.
const igClaimPage = (code: string, username: string) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Instagram</title><body style="font:17px system-ui;padding:24px"><p id="m">Connecting your Instagram…</p><p><a href="/feed">Back to Caravan</a></p><script>
(async function () {
  var code = ${JSON.stringify(code)}, user = ${JSON.stringify(username).replace(/</g, '\\u003c')}, m = document.getElementById('m');
  var tok = null, devs = [];
  try { var s = JSON.parse(localStorage.getItem('sb-javznbuiujiywzavssiw-auth-token') || 'null'); tok = s && (s.access_token || (s.currentSession && s.currentSession.access_token)) || null; } catch (e) {}
  ['caravan2.device', 'caravan-device'].forEach(function (k) { try { var v = localStorage.getItem(k); if (!v) return; try { v = JSON.parse(v); } catch (e) {} if (typeof v === 'string' && /^[A-Za-z0-9_-]{22,64}$/.test(v) && devs.indexOf(v) < 0) devs.push(v); } catch (e) {} });
  if (!devs.length) devs.push(null);
  for (var i = 0; i < devs.length; i++) {
    var h = { 'content-type': 'application/json' }; if (tok) h.authorization = 'Bearer ' + tok; if (devs[i]) h['x-caravan-device'] = devs[i];
    if (!tok && !devs[i]) break;
    try { var r = await fetch('/api/social/instagram/claim', { method: 'POST', headers: h, body: JSON.stringify({ code: code }) }); if (r.ok) {
      m.textContent = 'Connected @' + (user || 'your account') + '. You can close this window.';
      try { opener && opener.postMessage({ caravanInstagram: true }, location.origin); } catch (e) {}
      setTimeout(function () { close(); }, 1200); return; } } catch (e) {}
  }
  if (opener) { try { opener.postMessage({ caravanInstagram: false, caravanIgClaim: code }, location.origin); m.textContent = 'Finishing in Caravan… you can close this window.'; setTimeout(function () { close(); }, 1200); return; } catch (e) {} }
  m.textContent = 'Instagram wasn’t connected. Go back to Caravan and tap Connect Instagram again.';
})();
</script>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
const igRedirect = (url: URL) => `${url.origin}/api/social/instagram/callback`;

async function instagram(req: Request, env: SocialEnv, url: URL): Promise<Response> {
  if (!env.INSTAGRAM_APP_ID || !env.INSTAGRAM_APP_SECRET || !env.SHARE_BUCKET) return json({ error: 'not_configured' }, 503);
  const step = url.pathname.split('/')[4] || '';

  if (step === 'callback') {   // Instagram redirects the member's browser here
    const page = (msg: string, ok: boolean) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Instagram</title><body style="font:17px system-ui;padding:24px"><p>${msg}</p><p><a href="/feed">Back to Caravan</a></p><script>try{opener&&opener.postMessage({caravanInstagram:${ok}},location.origin);setTimeout(()=>close(),1200)}catch(e){}</script>`, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    const code = url.searchParams.get('code'), state = url.searchParams.get('state') || '';
    if (!code) return page('Instagram wasn’t connected.', false);
    const [uid, ts, sig] = state.split('.');
    if (!uid || !ts || !sig || Date.now() - Number(ts) > 15 * 60e3 || sig !== await hmac(env.INSTAGRAM_APP_SECRET, `${uid}.${ts}`)) return page('That link expired. Try connecting again.', false);
    const f = new FormData(); f.append('client_id', env.INSTAGRAM_APP_ID); f.append('client_secret', env.INSTAGRAM_APP_SECRET); f.append('grant_type', 'authorization_code'); f.append('redirect_uri', igRedirect(url)); f.append('code', code.replace(/#_$/, ''));
    const s1 = (await (await fetch('https://api.instagram.com/oauth/access_token', { method: 'POST', body: f })).json().catch(() => ({}))) as { access_token?: string; user_id?: string | number };
    if (!s1.access_token) return page('Instagram didn’t accept the connection. Try again.', false);
    const s2 = (await (await fetch(`https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${encodeURIComponent(env.INSTAGRAM_APP_SECRET)}&access_token=${encodeURIComponent(s1.access_token)}`)).json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
    const token = s2.access_token || s1.access_token;
    const me = (await (await fetch(`${IG_GRAPH}/me?fields=user_id,username,account_type&access_token=${encodeURIComponent(token)}`)).json().catch(() => ({}))) as { user_id?: string; username?: string; account_type?: string };
    if (!me.user_id) return page('Couldn’t read your Instagram account. Try again.', false);
    const claim = b64u(crypto.getRandomValues(new Uint8Array(24)));
    await igPendingSave(env, claim, { uid, exp: Date.now() + 10 * 60e3, tok: { igId: String(me.user_id), username: me.username || '', token, expires: Date.now() + (s2.expires_in || 3600) * 1000 } });
    return igClaimPage(claim, me.username || '');
  }

  if (!sameSite(req, url)) return json({ error: 'forbidden' }, 403);
  const user = await whoIs(req, env); if (!user) return json({ error: 'not_signed_in' }, 401);

  if (step === 'connect' && req.method === 'POST') {
    const ts = String(Date.now()), state = `${user.id}.${ts}.${await hmac(env.INSTAGRAM_APP_SECRET, `${user.id}.${ts}`)}`;
    const q = new URLSearchParams({ client_id: env.INSTAGRAM_APP_ID, redirect_uri: igRedirect(url), response_type: 'code', scope: 'instagram_business_basic,instagram_business_content_publish', state });
    return json({ url: `https://www.instagram.com/oauth/authorize?${q}` });
  }
  if (step === 'claim' && req.method === 'POST') {   // only the identity that started the connection can finish it
    const code = String((await body(req)).code || '');
    if (!/^[A-Za-z0-9_-]{32}$/.test(code)) return json({ error: 'bad_code' }, 400);
    const p = await igPendingLoad(env, code);
    if (!p || p.uid !== user.id) return json({ error: 'not_yours' }, 403);
    await igSave(env, user.id, p.tok); await env.SHARE_BUCKET.delete(igPendingKey(code));
    return json({ ok: true, connected: true, username: p.tok.username });
  }
  if (step === 'status') { const t = await igLoad(env, user.id); return json({ connected: !!t && t.expires > Date.now(), username: t?.username || '' }); }
  if (step === 'disconnect' && req.method === 'POST') { await env.SHARE_BUCKET.delete(`social/ig/${user.id}.json`); return json({ ok: true }); }

  if (step === 'publish' && req.method === 'POST') {
    const t = await igLoad(env, user.id); if (!t || t.expires < Date.now()) return json({ error: 'not_connected' }, 409);
    const b = await body(req), meta = await ownShare(env, user.id, b.share); if (!meta) return json({ error: 'bad_share' }, 404);
    const as = b.as === 'story' ? 'story' : b.as === 'reel' ? 'reel' : 'post', caption = String(b.caption || '').slice(0, 2200);
    const media = meta.files.map(f => ({ url: `${url.origin}/s/${b.share}/${f.n}`, vid: f.type.startsWith('video/') }));
    if (media.some(m => !m.vid) && meta.files.some(f => !/image\/jpeg/.test(f.type))) return json({ error: 'jpeg_only', hint: 'Instagram publishing takes JPEG photos.' }, 415);
    const post = async (params: Record<string, string>) => { const r = await fetch(`${IG_GRAPH}/${t.igId}/media`, { method: 'POST', body: new URLSearchParams({ ...params, access_token: t.token }) }); return (await r.json().catch(() => ({}))) as { id?: string; error?: { message?: string } }; };
    const ready = async (id: string) => { for (let i = 0; i < 20; i++) { const s = (await (await fetch(`${IG_GRAPH}/${id}?fields=status_code&access_token=${encodeURIComponent(t.token)}`)).json().catch(() => ({}))) as { status_code?: string }; if (s.status_code === 'FINISHED') return true; if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') return false; await new Promise(r => setTimeout(r, 1500)); } return false; };
    let container: { id?: string; error?: { message?: string } };
    if (as === 'story') container = await post(media[0].vid ? { media_type: 'STORIES', video_url: media[0].url } : { media_type: 'STORIES', image_url: media[0].url });
    else if (media[0].vid || as === 'reel') { if (!media[0].vid) return json({ error: 'reel_needs_video' }, 400); container = await post({ media_type: 'REELS', video_url: media[0].url, caption }); }
    else if (media.length > 1) {
      const kids: string[] = [];
      for (const m of media.slice(0, 10)) { const k = await post({ image_url: m.url, is_carousel_item: 'true' }); if (!k.id) return json({ error: 'instagram_failed', detail: k.error?.message }, 502); kids.push(k.id); }
      container = await post({ media_type: 'CAROUSEL', children: kids.join(','), caption });
    } else container = await post({ image_url: media[0].url, caption });
    if (!container.id) return json({ error: 'instagram_failed', detail: container.error?.message }, 502);
    if (!(await ready(container.id))) return json({ error: 'instagram_processing', hint: 'Instagram is still processing the video. Try publishing again in a minute.' }, 504);
    const pub = (await (await fetch(`${IG_GRAPH}/${t.igId}/media_publish`, { method: 'POST', body: new URLSearchParams({ creation_id: container.id, access_token: t.token }) })).json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
    if (!pub.id) return json({ error: 'instagram_failed', detail: pub.error?.message }, 502);
    return json({ ok: true, id: pub.id, as });
  }
  return json({ error: 'not_found' }, 404);
}

export async function handleSocial(req: Request, env: SocialEnv, url: URL): Promise<Response> {
  const p = url.pathname;
  if (p === '/api/social/whatsapp') { if (!sameSite(req, url)) return json({ error: 'forbidden' }, 403); return whatsapp(req, env, url); }
  if (p.startsWith('/api/social/instagram/')) return instagram(req, env, url);
  if (p === '/api/social/sms' || p === '/api/social/sms/status') { if (!sameSite(req, url)) return json({ error: 'forbidden' }, 403); return sms(req, env, url); }
  return json({ error: 'not_found' }, 404);
}
