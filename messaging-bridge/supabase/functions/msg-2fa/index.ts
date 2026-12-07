// msg-2fa — WhatsApp two-step sign-in for Caravan members (Pass 194, Dec 7, 2026).
// Called by the signed-in member's browser with their Supabase session (JWT verified here). The member must already
// have WhatsApp linked and verified (msg_links.status connected or paused). Codes go out through the approved
// AUTHENTICATION template (caravan_verify_code, with a Copy code button), the same one msg-link uses.
//
//   { action: 'status' }                                → { available, enabled, required, passed, stepup, last4, link, recovery_left, cooldown_s }
//   { action: 'send', purpose: 'enable'|'signin'|'stepup' }  → { ok, sent_to_last4, expires_in_min, cooldown_s }
//   { action: 'verify', purpose, code }                 → enable: { ok, recovery_codes[] }  signin/stepup: { ok }
//   { action: 'recovery', code }                        → finishes sign-in (or a step-up) with a recovery code
//   { action: 'disable' }            (needs step-up)    → 2FA off, recovery codes deleted
//   { action: 'recovery_new' }       (needs step-up)    → { recovery_codes[] }
//
// Security: codes are random 6 digits, stored as SHA-256(challenge id + code), 10-minute expiry, single use,
// 5 wrong tries kills the code. Sends: 45 s cooldown, 5 per hour per member, 8 per hour per number, 20 per hour per IP.
// Recovery codes: 10, stored hashed, each works once; 10 wrong recovery tries an hour locks recovery for the hour.
// Errors never say whether another account owns a number.
import { admin, cors, json, safeEqual, sha256, sixDigitCode, env } from '../_shared/bridge.ts';
import { whatsapp } from '../_shared/whatsapp.ts';

const CODE_TTL_MS = 10 * 60_000, COOLDOWN_S = 45, PER_USER_HR = 5, PER_HANDLE_HR = 8, PER_IP_HR = 20, MAX_TRIES = 5;
const STEPUP_MS = 10 * 60_000, RECOVERY_N = 10, RECOVERY_FAILS_HR = 10;
const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789';   // no 0/o, 1/l/i

function sessionIdOf(jwt: string): string | null {
  try {
    const part = jwt.split('.')[1];
    const p = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=')));
    return typeof p.session_id === 'string' && /^[0-9a-f-]{36}$/i.test(p.session_id) ? p.session_id : null;
  } catch { return null; }
}
function recoveryCode() {
  const b = crypto.getRandomValues(new Uint8Array(8));
  const s = [...b].map(x => ALPHA[x % ALPHA.length]).join('');
  return s.slice(0, 4) + '-' + s.slice(4);
}
const normRecovery = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const salt = () => env('MFA_SALT', env('WA_APP_SECRET', 'caravan'));

Deno.serve(async (req) => {
  const h = cors(req);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  if (req.method !== 'POST') return json({ error: 'method' }, 405, h);

  const db = admin();
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: u } = await db.auth.getUser(jwt);
  const uid = u?.user?.id, sid = sessionIdOf(jwt);
  if (!uid || !sid) return json({ error: 'signed_out' }, 401, h);

  let b: any = {}; try { b = await req.json(); } catch { /* empty */ }
  const action = String(b.action || 'status');
  const now = Date.now(), iso = new Date(now).toISOString(), hourAgo = new Date(now - 3600_000).toISOString();
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  const ipHash = await sha256(salt() + ':ip:' + ip);
  const log = (kind: string, detail: Record<string, unknown> = {}) => db.from('security_events').insert({ user_id: uid, kind, detail }).then(() => {}, () => {});

  const [{ data: acct, error: acctErr }, { data: sess }, { data: link }] = await Promise.all([
    db.from('account_2fa').select('*').eq('user_id', uid).maybeSingle(),
    db.from('mfa_sessions').select('*').eq('session_id', sid).eq('user_id', uid).maybeSingle(),
    db.from('msg_links').select('handle,handle_last4,status').eq('user_id', uid).eq('channel', 'whatsapp').maybeSingle(),
  ]);
  const enabled = !!acct?.enabled, passed = !!sess, required = enabled && !passed;
  const verifiedLink = link && (link.status === 'connected' || link.status === 'paused') ? link : null;
  const stepup = !!(sess?.stepup_until && Date.parse(sess.stepup_until) > now);

  const lastSend = async () => {
    const { data } = await db.from('mfa_challenges').select('created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(1).maybeSingle();
    return data ? Math.max(0, COOLDOWN_S - Math.floor((now - Date.parse(data.created_at)) / 1000)) : 0;
  };

  // sql/194 not run yet: say so, and refuse everything else (the page hides the 2FA section)
  if (acctErr) return action === 'status' ? json({ available: false, enabled: false, required: false }, 200, h) : json({ error: 'unavailable' }, 503, h);

  if (action === 'status') {
    return json({ available: true, enabled, required, passed, stepup, last4: verifiedLink?.handle_last4 || null, link: link?.status || null,
      recovery_left: enabled ? (acct?.recovery_hashes || []).length : 0, cooldown_s: await lastSend() }, 200, h);
  }

  // Everything except finishing sign-in needs a session that already passed (when 2FA is on).
  const signinOnly = ((action === 'send' || action === 'verify') && b.purpose === 'signin') || action === 'recovery';
  if (required && !signinOnly) return json({ error: 'mfa_required' }, 403, h);

  if (action === 'send') {
    const purpose = String(b.purpose || '');
    if (!['enable', 'signin', 'stepup'].includes(purpose)) return json({ error: 'bad_request' }, 400, h);
    if (purpose === 'enable' && enabled) return json({ error: 'already_on' }, 409, h);
    if (purpose !== 'enable' && !enabled) return json({ error: 'not_on' }, 409, h);
    if (purpose === 'signin' && passed) return json({ error: 'already_passed' }, 409, h);
    if (!verifiedLink) return json({ error: 'no_whatsapp' }, 409, h);
    if (!whatsapp.configured()) return json({ error: 'unavailable' }, 503, h);
    const handleHash = await sha256(salt() + ':wa:' + verifiedLink.handle);
    const cd = await lastSend(); if (cd) return json({ error: 'cooldown', cooldown_s: cd }, 429, h);
    const [byUser, byHandle, byIp] = await Promise.all([
      db.from('mfa_challenges').select('id', { count: 'exact', head: true }).eq('user_id', uid).gte('created_at', hourAgo),
      db.from('mfa_challenges').select('id', { count: 'exact', head: true }).eq('handle_hash', handleHash).gte('created_at', hourAgo),
      db.from('mfa_challenges').select('id', { count: 'exact', head: true }).eq('ip_hash', ipHash).gte('created_at', hourAgo),
    ]);
    if ((byUser.count || 0) >= PER_USER_HR || (byHandle.count || 0) >= PER_HANDLE_HR || (byIp.count || 0) >= PER_IP_HR) {
      log('mfa_send_limited', { purpose }); return json({ error: 'too_many_codes', retry_after_min: 60 }, 429, h);
    }
    // a new code replaces any open one for this member
    await db.from('mfa_challenges').update({ used_at: iso }).eq('user_id', uid).is('used_at', null);
    const id = crypto.randomUUID(), code = sixDigitCode();
    const { error } = await db.from('mfa_challenges').insert({ id, user_id: uid, session_id: sid, purpose, handle_hash: handleHash, ip_hash: ipHash,
      code_hash: await sha256(id + ':' + code), expires_at: new Date(now + CODE_TTL_MS).toISOString() });
    if (error) return json({ error: 'save_failed' }, 500, h);
    const r = await whatsapp.sendCode(verifiedLink.handle, code);
    if (!r.ok) {
      await db.from('mfa_challenges').update({ used_at: iso }).eq('id', id);
      log('mfa_send_failed', { purpose, code: r.code });
      return json({ error: r.retry ? 'send_failed' : 'whatsapp_failed' }, 502, h);
    }
    log('mfa_code_sent', { purpose });
    // tidy: forget challenges older than a day
    db.from('mfa_challenges').delete().lt('created_at', new Date(now - 86400_000).toISOString()).then(() => {}, () => {});
    return json({ ok: true, sent_to_last4: verifiedLink.handle_last4, expires_in_min: 10, cooldown_s: COOLDOWN_S }, 200, h);
  }

  const newRecovery = async () => {
    const codes = Array.from({ length: RECOVERY_N }, recoveryCode);
    const hashes = await Promise.all(codes.map(c => sha256(salt() + ':rc:' + uid + ':' + normRecovery(c))));
    return { codes, hashes };
  };
  const markPassed = (method: string, extra: Record<string, unknown> = {}) =>
    db.from('mfa_sessions').upsert({ session_id: sid, user_id: uid, method, passed_at: iso, ...extra }, { onConflict: 'session_id' });

  if (action === 'verify') {
    const purpose = String(b.purpose || ''), code = String(b.code || '').replace(/\D/g, '');
    if (!['enable', 'signin', 'stepup'].includes(purpose) || code.length !== 6) return json({ error: 'bad_code' }, 400, h);
    const { data: ch } = await db.from('mfa_challenges').select('*').eq('user_id', uid).eq('purpose', purpose).is('used_at', null)
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!ch) return json({ error: 'no_code_pending' }, 409, h);
    if (Date.parse(ch.expires_at) < now) { await db.from('mfa_challenges').update({ used_at: iso }).eq('id', ch.id); return json({ error: 'code_expired' }, 410, h); }
    if (!safeEqual(await sha256(ch.id + ':' + code), ch.code_hash)) {
      const tries = ch.tries + 1;
      await db.from('mfa_challenges').update({ tries, ...(tries >= MAX_TRIES ? { used_at: iso } : {}) }).eq('id', ch.id);
      log('mfa_wrong_code', { purpose, tries });
      return json(tries >= MAX_TRIES ? { error: 'too_many_tries' } : { error: 'wrong_code', tries_left: MAX_TRIES - tries }, tries >= MAX_TRIES ? 429 : 400, h);
    }
    await db.from('mfa_challenges').update({ used_at: iso }).eq('id', ch.id);
    if (purpose === 'enable') {
      if (enabled) return json({ error: 'already_on' }, 409, h);
      const { codes, hashes } = await newRecovery();
      const { error } = await db.from('account_2fa').upsert({ user_id: uid, enabled: true, enabled_at: iso, recovery_hashes: hashes, recovery_created_at: iso, updated_at: iso }, { onConflict: 'user_id' });
      if (error) return json({ error: 'save_failed' }, 500, h);
      await markPassed('enroll');   // this device stays signed in
      log('mfa_enabled');
      return json({ ok: true, recovery_codes: codes }, 200, h);
    }
    if (purpose === 'signin') { await markPassed('whatsapp'); log('mfa_signin_passed', { method: 'whatsapp' }); return json({ ok: true }, 200, h); }
    await markPassed(sess?.method || 'whatsapp', { stepup_until: new Date(now + STEPUP_MS).toISOString() });
    log('mfa_stepup_passed'); return json({ ok: true, stepup_min: 10 }, 200, h);
  }

  if (action === 'recovery') {
    if (!enabled) return json({ error: 'not_on' }, 409, h);
    const { count } = await db.from('security_events').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('kind', 'mfa_recovery_wrong').gte('at', hourAgo);
    if ((count || 0) >= RECOVERY_FAILS_HR) return json({ error: 'too_many_tries', retry_after_min: 60 }, 429, h);
    const hash = await sha256(salt() + ':rc:' + uid + ':' + normRecovery(b.code));
    const list: string[] = acct?.recovery_hashes || [];
    const i = list.findIndex(x => safeEqual(x, hash));
    if (i < 0) { log('mfa_recovery_wrong'); return json({ error: 'wrong_code' }, 400, h); }
    const left = list.filter((_, j) => j !== i);
    await db.from('account_2fa').update({ recovery_hashes: left, updated_at: iso }).eq('user_id', uid);
    await markPassed('recovery', { stepup_until: new Date(now + STEPUP_MS).toISOString() });
    log('mfa_recovery_used', { left: left.length });
    return json({ ok: true, recovery_left: left.length }, 200, h);
  }

  if (action === 'disable' || action === 'recovery_new') {
    if (!enabled) return json({ error: 'not_on' }, 409, h);
    if (!stepup) return json({ error: 'stepup_required' }, 403, h);
    if (action === 'disable') {
      await db.from('account_2fa').update({ enabled: false, recovery_hashes: [], updated_at: iso }).eq('user_id', uid);
      await db.from('mfa_sessions').update({ stepup_until: null }).eq('session_id', sid);
      log('mfa_disabled'); return json({ ok: true }, 200, h);
    }
    const { codes, hashes } = await newRecovery();
    await db.from('account_2fa').update({ recovery_hashes: hashes, recovery_created_at: iso, updated_at: iso }).eq('user_id', uid);
    log('mfa_recovery_regenerated'); return json({ ok: true, recovery_codes: codes }, 200, h);
  }
  return json({ error: 'unknown_action' }, 400, h);
});
