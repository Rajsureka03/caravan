/* Phone texts for members (Nov 25, 2026): event reminders 2 hours before events a member is going to, and new-message
 * alerts, by text message (shows up in iMessage / Android Messages) or WhatsApp. The page side is #nt-js in index.html.
 *
 * BUILT BUT SWITCHED OFF. Every route answers 503 { error: "not_configured" } until its secrets are set, and the page then
 * tells members nothing is sent yet. To switch on:
 *   always:   npx wrangler secret put NOTIFY_SECRET            (any long random string; signs the tokens below)
 *             the R2 bucket SHARE_BUCKET (already bound) holds the reminder queue under notify/q/ and daily counters
 *   texts:    TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_MESSAGING_SERVICE_SID (or TWILIO_FROM, a +E.164 number)
 *             US numbers need A2P 10DLC registration (or a verified toll-free number) before carriers deliver them.
 *             STOP / HELP replies are handled by Twilio's Advanced Opt-Out on the Messaging Service.
 *   WhatsApp: WHATSAPP_TOKEN, WHATSAPP_PHONE_ID (same as routes/social.ts). Business-initiated messages must use templates
 *             Meta approved, each with one body variable {{1}}:
 *               NOTIFY_WA_CODE      (default "caravan_code", category Authentication)  "Your Caravan code is {{1}}."
 *               NOTIFY_WA_REMINDER  (default "event_reminder", Utility)               "{{1}}"
 *               NOTIFY_WA_MESSAGE   (default "message_alert", Utility)                "{{1}}"
 *             NOTIFY_WA_LANG (default "en_US").
 *   cron:     wrangler.jsonc "triggers": { "crons": ["*\/5 * * * *"] } runs sendDue() every 5 minutes.
 *
 * Routes
 *   GET  /api/notify/status                                   -> { sms, wa }
 *   POST /api/notify/verify/start  { to, ch }                 -> { token }   texts a 6-digit code (proves the number is theirs)
 *   POST /api/notify/verify/check  { to, ch, code, token }    -> { sub }     sub = signed (number, channel), valid 365 days
 *   POST /api/notify/send          { sub, kind, text }        -> { ok }      new-message alert, sent now
 *   POST /api/notify/schedule      { sub, kind, text, sendAt, ref } -> { id }  event reminder, queued in R2
 *   POST /api/notify/cancel        { sub, id }                -> { ok }      "not going any more"
 *   POST /api/notify/forget        { sub }                    -> { ok }      member removed their number
 * Phone numbers are only kept inside queued reminders (deleted once sent or cancelled) and signed tokens in the member's
 * own browser. Limits: 5 codes per number per day, 30 texts per number per day.
 */
import type { ShareEnv } from './share';

export type NotifyEnv = ShareEnv & {
  NOTIFY_SECRET?: string;
  TWILIO_ACCOUNT_SID?: string; TWILIO_AUTH_TOKEN?: string; TWILIO_FROM?: string; TWILIO_MESSAGING_SERVICE_SID?: string;
  WHATSAPP_TOKEN?: string; WHATSAPP_PHONE_ID?: string;
  NOTIFY_WA_CODE?: string; NOTIFY_WA_REMINDER?: string; NOTIFY_WA_MESSAGE?: string; NOTIFY_WA_LANG?: string;
};
type Ch = 'sms' | 'wa';
type Job = { to: string; ch: Ch; kind: string; text: string; at: string };

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const E164 = /^\+[1-9]\d{7,14}$/;
const enc = new TextEncoder();
const b64u = (a: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const u2s = (s: string) => atob(s.replace(/-/g, '+').replace(/_/g, '/'));
async function hmac(secret: string, msg: string) { const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(msg))); }
async function sha(s: string) { return b64u(await crypto.subtle.digest('SHA-256', enc.encode(s))); }

const smsOn = (e: NotifyEnv) => !!(e.NOTIFY_SECRET && e.SHARE_BUCKET && e.TWILIO_ACCOUNT_SID && e.TWILIO_AUTH_TOKEN && (e.TWILIO_MESSAGING_SERVICE_SID || e.TWILIO_FROM));
const waOn = (e: NotifyEnv) => !!(e.NOTIFY_SECRET && e.SHARE_BUCKET && e.WHATSAPP_TOKEN && e.WHATSAPP_PHONE_ID);
const chOn = (e: NotifyEnv, ch: Ch) => ch === 'wa' ? waOn(e) : smsOn(e);

async function sign(e: NotifyEnv, o: object, extra = '') { const p = b64u(enc.encode(JSON.stringify(o))); return p + '.' + await hmac(e.NOTIFY_SECRET!, p + extra); }
async function open<T>(e: NotifyEnv, tok: unknown, extra = ''): Promise<T | null> {
  if (typeof tok !== 'string' || tok.length > 600) return null; const [p, s] = tok.split('.'); if (!p || !s) return null;
  if (await hmac(e.NOTIFY_SECRET!, p + extra) !== s) return null;
  try { const o = JSON.parse(u2s(p)) as T & { exp: number }; return o.exp > Date.now() ? o : null; } catch { return null; }
}
async function body(req: Request): Promise<Record<string, unknown>> { try { const v = await req.json(); return v && typeof v === 'object' ? v as Record<string, unknown> : {}; } catch { return {}; } }
async function bump(e: NotifyEnv, what: string, to: string, max: number) {
  const k = `notify/n/${new Date().toISOString().slice(0, 10)}/${what}/${(await sha('caravan:' + to)).slice(0, 32)}`;
  const o = await e.SHARE_BUCKET!.get(k), n = o ? Number(await o.text()) || 0 : 0;
  if (n >= max) return false; await e.SHARE_BUCKET!.put(k, String(n + 1)); return true;
}

async function deliver(e: NotifyEnv, to: string, ch: Ch, kind: string, text: string): Promise<boolean> {
  if (ch === 'sms') {
    const f = new URLSearchParams({ To: to, Body: text.slice(0, 1200) });
    if (e.TWILIO_MESSAGING_SERVICE_SID) f.set('MessagingServiceSid', e.TWILIO_MESSAGING_SERVICE_SID); else f.set('From', e.TWILIO_FROM!);
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${e.TWILIO_ACCOUNT_SID}/Messages.json`, { method: 'POST', body: f,
      headers: { authorization: 'Basic ' + btoa(`${e.TWILIO_ACCOUNT_SID}:${e.TWILIO_AUTH_TOKEN}`), 'content-type': 'application/x-www-form-urlencoded' } });
    return r.ok;
  }
  const name = kind === 'code' ? (e.NOTIFY_WA_CODE || 'caravan_code') : kind === 'reminder' ? (e.NOTIFY_WA_REMINDER || 'event_reminder') : (e.NOTIFY_WA_MESSAGE || 'message_alert');
  const param = { type: 'text', text: text.replace(/\s*\n\s*/g, ' · ').slice(0, 1000) };
  const components: object[] = [{ type: 'body', parameters: [param] }];
  if (kind === 'code') components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [param] });   // Authentication templates carry the code on their copy button too
  const r = await fetch(`https://graph.facebook.com/v21.0/${e.WHATSAPP_PHONE_ID}/messages`, { method: 'POST',
    headers: { authorization: `Bearer ${e.WHATSAPP_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: to.replace(/^\+/, ''), type: 'template', template: { name, language: { code: e.NOTIFY_WA_LANG || 'en_US' }, components } }) });
  return r.ok;
}

export async function handleNotify(req: Request, env: NotifyEnv, url: URL): Promise<Response> {
  const path = url.pathname.replace(/^\/api\/notify\/?/, '');
  if (path === 'status') return json({ sms: smsOn(env), wa: waOn(env) });
  if (!smsOn(env) && !waOn(env)) return json({ error: 'not_configured' }, 503);
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const origin = req.headers.get('origin'); if (origin && new URL(origin).host !== url.host) return json({ error: 'forbidden' }, 403);
  const b = await body(req);

  if (path === 'verify/start') {
    const to = String(b.to || ''), ch: Ch = b.ch === 'wa' ? 'wa' : 'sms';
    if (!E164.test(to)) return json({ error: 'bad_number' }, 400);
    if (!chOn(env, ch)) return json({ error: 'not_configured' }, 503);
    if (!await bump(env, 'code', to, 5)) return json({ error: 'daily_limit' }, 429);
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    const ok = await deliver(env, to, ch, 'code', ch === 'wa' ? code : `Your Caravan code is ${code}. It expires in 15 minutes. Reply STOP to opt out.`);
    if (!ok) return json({ error: 'send_failed' }, 502);
    return json({ token: await sign(env, { to, ch, exp: Date.now() + 15 * 60e3 }, '|' + code) });
  }
  if (path === 'verify/check') {
    const v = await open<{ to: string; ch: Ch }>(env, b.token, '|' + String(b.code || '').trim());
    if (!v || v.to !== b.to) return json({ error: 'bad_code' }, 400);
    return json({ sub: await sign(env, { to: v.to, ch: v.ch, exp: Date.now() + 365 * 864e5 }) });
  }
  const sub = await open<{ to: string; ch: Ch }>(env, b.sub);
  if (!sub) return json({ error: 'not_subscribed' }, 401);
  if (!chOn(env, sub.ch)) return json({ error: 'not_configured' }, 503);
  const kind = b.kind === 'reminder' ? 'reminder' : 'message', text = String(b.text || '').trim().slice(0, 1200);

  if (path === 'send') {
    if (!text) return json({ error: 'empty' }, 400);
    if (!await bump(env, 'text', sub.to, 30)) return json({ error: 'daily_limit' }, 429);
    return (await deliver(env, sub.to, sub.ch, kind, text)) ? json({ ok: true }) : json({ error: 'send_failed' }, 502);
  }
  if (path === 'schedule') {
    const at = Date.parse(String(b.sendAt || '')); if (!text || !(at > Date.now()) || at > Date.now() + 120 * 864e5) return json({ error: 'bad_time' }, 400);
    const slot = new Date(Math.ceil(at / 300e3) * 300e3).toISOString().slice(0, 16).replace(/[-:T]/g, '');   // 5-minute slots, matches the cron
    const id = slot + '_' + b64u(crypto.getRandomValues(new Uint8Array(9)));
    const job: Job = { to: sub.to, ch: sub.ch, kind, text, at: new Date(at).toISOString() };
    await env.SHARE_BUCKET!.put(`notify/q/${id}.json`, JSON.stringify(job));
    return json({ id });
  }
  if (path === 'cancel') {
    const id = String(b.id || ''); if (!/^\d{12}_[A-Za-z0-9_-]{12}$/.test(id)) return json({ error: 'bad_id' }, 400);
    const o = await env.SHARE_BUCKET!.get(`notify/q/${id}.json`); if (!o) return json({ ok: true });
    const j = await o.json() as Job; if (j.to !== sub.to) return json({ error: 'forbidden' }, 403);
    await env.SHARE_BUCKET!.delete(`notify/q/${id}.json`); return json({ ok: true });
  }
  if (path === 'forget') return json({ ok: true });   // nothing is stored per member; the page cancels its queued reminders (cancel) before calling this
  return json({ error: 'not_found' }, 404);
}

/** Cron (every 5 minutes): send every queued reminder whose slot has come. */
export async function sendDue(env: NotifyEnv): Promise<void> {
  if (!env.SHARE_BUCKET || !env.NOTIFY_SECRET) return;
  const now = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  let cursor: string | undefined;
  do {
    const L = await env.SHARE_BUCKET.list({ prefix: 'notify/q/', cursor, limit: 500 });
    for (const o of L.objects) {
      const slot = o.key.slice(9, 21); if (slot > now) continue;
      const g = await env.SHARE_BUCKET.get(o.key); if (!g) continue;
      const j = await g.json() as Job;
      if (chOn(env, j.ch) && Date.parse(j.at) > Date.now() - 3 * 3600e3 && await bump(env, 'text', j.to, 30)) await deliver(env, j.to, j.ch, j.kind, j.text).catch(() => false);
      await env.SHARE_BUCKET.delete(o.key);
    }
    cursor = L.truncated ? L.cursor : undefined;
  } while (cursor);
}
