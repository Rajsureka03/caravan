/* Profile: verify a school email with a 6-digit code sent by email (Nov 28, 2026, Raj).
 *
 *  POST /api/school-verify { action: "send",  email }        -> { sent: true, to: "a•••@gatech.edu" }
 *  POST /api/school-verify { action: "check", email, code }  -> { ok: true, domain }
 *
 *  The code is emailed to the student's school address and never shown in the app. Only a salted hash of the code is
 *  kept (R2 SHARE_BUCKET, sv/<hash of email>), for 10 minutes; 5 wrong tries cancels it.
 *  Limits: 3 codes per address per hour, 10 per connection per hour.
 *
 *  Email sender (Cloudflare dashboard > Workers > this worker > Settings > Variables and Secrets), either:
 *    BREVO_API_KEY  + MAIL_FROM  (Brevo: MAIL_FROM can be a single verified sender address, e.g. your Gmail; free 300/day)
 *    RESEND_API_KEY + MAIL_FROM  (Resend: MAIL_FROM must be on a domain you verified with Resend)
 *  MAIL_FROM looks like:  Caravan <you@example.com>
 */
type R2 = { get(k: string): Promise<{ text(): Promise<string> } | null>; put(k: string, v: string): Promise<unknown>; delete?(k: string): Promise<unknown> };
export type SchoolVerifyEnv = { SHARE_BUCKET?: R2; BREVO_API_KEY?: string; RESEND_API_KEY?: string; MAIL_FROM?: string };

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const hits = new Map<string, number[]>();
const PERSONAL = /^(gmail|googlemail|yahoo|outlook|hotmail|icloud|aol|proton|protonmail|live|msn)\./;
const TTL = 10 * 60e3, MAX_TRIES = 5, PER_EMAIL_HOUR = 3, PER_IP_HOUR = 10;

async function sha(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const mask = (e: string) => e.replace(/^(.).*(@.*)$/, '$1•••$2');
const fromParts = (s: string) => { const m = String(s || '').match(/^\s*(.*?)\s*<([^>]+)>\s*$/); return m ? { name: m[1] || 'Caravan', email: m[2]! } : { name: 'Caravan', email: String(s || '').trim() }; };

async function sendMail(env: SchoolVerifyEnv, to: string, code: string): Promise<void> {
  const subject = `Your Caravan code: ${code}`;
  const text = `Your Caravan verification code is ${code}\n\nEnter it in Caravan (Profile > Verify with your school email) within 10 minutes.\nIf you didn't ask for this, you can ignore this email.`;
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;max-width:480px;margin:auto;padding:24px;color:#16181D">
    <p style="margin:0 0 8px;font-weight:700;color:#1F3D8C">Caravan</p><h1 style="margin:0 0 12px;font-size:20px">Verify your school email</h1>
    <p style="margin:0 0 16px">Enter this code in Caravan within 10 minutes:</p>
    <p style="margin:0 0 16px;font-size:32px;font-weight:800;letter-spacing:6px">${code}</p>
    <p style="margin:0;color:#4B5568;font-size:13px">If you didn't ask for this, you can ignore this email.</p></div>`;
  const from = fromParts(env.MAIL_FROM || '');
  let r: Response;
  if (env.BREVO_API_KEY) {
    r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: from.name, email: from.email }, to: [{ email: to }], subject, textContent: text, htmlContent: html }) });
  } else {
    r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ from: `${from.name} <${from.email}>`, to: [to], subject, text, html }) });
  }
  if (!r.ok) { console.error('school-verify: email failed', r.status, (await r.text().catch(() => '')).slice(0, 300)); throw new Error('email_failed'); }
}

export async function handleSchoolVerify(req: Request, env: SchoolVerifyEnv, url: URL): Promise<Response> {
  try {
    if (req.method === 'GET') return json({ enabled: !!((env.BREVO_API_KEY || env.RESEND_API_KEY) && env.MAIL_FROM && env.SHARE_BUCKET) });
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    const from = req.headers.get('origin'); if (from) { let ok = false; try { ok = new URL(from).host === url.host; } catch { ok = false; } if (!ok) return json({ error: 'forbidden' }, 403); }
    let b: any; try { b = JSON.parse(await req.text()); } catch { return json({ error: 'bad_json' }, 400); }
    const email = String(b.email || '').trim().toLowerCase().slice(0, 120), dom = email.split('@')[1] || '';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || PERSONAL.test(dom) || !/\.edu$/.test(dom)) return json({ error: 'not_school_email' }, 400);
    if (!env.SHARE_BUCKET) return json({ error: 'not_configured' }, 503);
    const key = 'sv/' + await sha('caravan-sv|' + email);

    if (b.action === 'send') {
      if (!(env.BREVO_API_KEY || env.RESEND_API_KEY) || !env.MAIL_FROM) return json({ error: 'email_not_configured' }, 503);
      const ip = req.headers.get('cf-connecting-ip') || 'x', now = Date.now(), recent = (hits.get(ip) || []).filter(t => now - t < 3600e3);
      if (recent.length >= PER_IP_HOUR) return json({ error: 'busy' }, 429); recent.push(now); hits.set(ip, recent);
      let prev: any = null; try { const o = await env.SHARE_BUCKET.get(key); prev = o ? JSON.parse(await o.text()) : null; } catch { prev = null; }
      const sends = ((prev && prev.sends) || []).filter((t: number) => now - t < 3600e3);
      if (sends.length >= PER_EMAIL_HOUR) return json({ error: 'too_many' }, 429);
      const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 900000)), salt = crypto.randomUUID();
      await sendMail(env, email, code);
      await env.SHARE_BUCKET.put(key, JSON.stringify({ h: await sha(salt + code), salt, exp: now + TTL, tries: 0, sends: sends.concat(now) }));
      return json({ sent: true, to: mask(email) });
    }

    if (b.action === 'check') {
      const code = String(b.code || '').replace(/\D/g, '');
      if (code.length !== 6) return json({ error: 'bad_code' }, 400);
      let rec: any = null; try { const o = await env.SHARE_BUCKET.get(key); rec = o ? JSON.parse(await o.text()) : null; } catch { rec = null; }
      if (!rec || !rec.h) return json({ error: 'no_code' }, 400);
      if (Date.now() > rec.exp) return json({ error: 'expired' }, 400);
      if (rec.tries >= MAX_TRIES) return json({ error: 'too_many_tries' }, 429);
      if (await sha(rec.salt + code) !== rec.h) { rec.tries++; await env.SHARE_BUCKET.put(key, JSON.stringify(rec)); return json({ error: rec.tries >= MAX_TRIES ? 'too_many_tries' : 'wrong_code', left: MAX_TRIES - rec.tries }, 400); }
      await env.SHARE_BUCKET.put(key, JSON.stringify({ sends: rec.sends || [] }));   // code used up
      return json({ ok: true, domain: dom.split('.').slice(-2).join('.') });
    }
    return json({ error: 'bad_action' }, 400);
  } catch (e) {
    if (e instanceof Error && e.message === 'email_failed') return json({ error: 'email_failed' }, 502);
    console.error('school-verify', e); return json({ error: 'server_error' }, 500);
  }
}
