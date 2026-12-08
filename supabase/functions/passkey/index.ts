// passkey — sign in to Caravan with a passkey (Face ID / Touch ID / device PIN). Pass 218, Dec 8, 2026 (Raj).
// Standard WebAuthn via @simplewebauthn/server. Every challenge is made here, stored once, expires in 5 minutes and is
// consumed on first use. The browser's answer is verified here (origin, RP ID, challenge, user verification, signature,
// counter) and only then does Caravan issue a normal Supabase session. No biometric data ever reaches Caravan: the face /
// fingerprint check happens on the member's device, which then signs the challenge with a key that never leaves it.
//
//   { action: 'register_options' }              signed-in member  → PublicKeyCredentialCreationOptionsJSON
//   { action: 'register_verify', response, label? }  signed-in    → { ok, id, label }
//   { action: 'login_options' }                  anyone            → PublicKeyCredentialRequestOptionsJSON (discoverable: no email)
//   { action: 'login_verify', response }         anyone            → { ok, access_token, refresh_token }
//
// Tables: public.passkeys, public.passkey_challenges (sql/218_passkeys.sql). A passkey sign-in also counts as two-step
// sign-in for that session (mfa_sessions.method = 'passkey'); adding a passkey needs two-step to be passed when it is on.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } from 'npm:@simplewebauthn/server@13.1.1';
import { isoBase64URL } from 'npm:@simplewebauthn/server@13.1.1/helpers';

const SB_URL = Deno.env.get('SUPABASE_URL')!, SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const ORIGINS = (Deno.env.get('PASSKEY_ORIGINS') || 'https://caravan.rajsureka03.workers.dev').split(',').map(s => s.trim()).filter(Boolean);
const RP_ID = Deno.env.get('PASSKEY_RP_ID') || new URL(ORIGINS[0]).hostname;
const RP_NAME = 'Caravan', TTL_MS = 5 * 60_000, PER_IP_10MIN = 30;
const db = createClient(SB_URL, SRK, { auth: { persistSession: false, autoRefreshToken: false } });

const cors = (req: Request) => { const o = req.headers.get('origin') || ''; return { 'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0], 'Vary': 'Origin',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }; };
const json = (b: unknown, s: number, h: Record<string, string>) => new Response(JSON.stringify(b), { status: s, headers: { ...h, 'content-type': 'application/json', 'cache-control': 'no-store' } });
async function sha256(s: string) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, '0')).join(''); }
function jwtClaims(jwt: string): Record<string, unknown> { try { const p = jwt.split('.')[1]; return JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(p.length / 4) * 4, '='))); } catch { return {}; } }
function deviceLabel(ua: string) {
  const d = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : /CrOS/.test(ua) ? 'Chromebook' : 'Device';
  const b = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
  return b ? d + ' · ' + b : d;
}
const log = (uid: string | null, kind: string, detail: Record<string, unknown> = {}) => db.from('security_events').insert({ user_id: uid, kind, detail }).then(() => {}, () => {});

async function newChallenge(kind: 'register' | 'login', challenge: string, uid: string | null, ipHash: string) {
  const { error } = await db.from('passkey_challenges').insert({ challenge, kind, user_id: uid, ip_hash: ipHash, expires_at: new Date(Date.now() + TTL_MS).toISOString() });
  if (error) throw new Error('challenge_store');
}
async function takeChallenge(kind: 'register' | 'login', response: { response?: { clientDataJSON?: string } }, uid: string | null) {
  let ch = ''; try { ch = JSON.parse(new TextDecoder().decode(isoBase64URL.toBuffer(String(response?.response?.clientDataJSON || '')))).challenge || ''; } catch { /* bad */ }
  if (!ch) return null;
  let q = db.from('passkey_challenges').update({ used_at: new Date().toISOString() }).eq('challenge', ch).eq('kind', kind).is('used_at', null).gt('expires_at', new Date().toISOString());
  if (uid) q = q.eq('user_id', uid);
  const { data } = await q.select('challenge').maybeSingle();   // atomic: only the first caller gets it
  return data ? data.challenge as string : null;
}

Deno.serve(async (req: Request) => {
  const h = cors(req);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  if (req.method !== 'POST') return json({ error: 'method' }, 405, h);
  let b: Record<string, any> = {}; try { b = await req.json(); } catch { /* empty */ }
  const action = String(b.action || '');
  const ip = (req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  const ipHash = await sha256('caravan-passkey:' + SRK.slice(-12) + ':' + ip);
  const ua = req.headers.get('user-agent') || '';

  // rate limit on challenge creation (per IP, 10 minutes)
  if (action === 'register_options' || action === 'login_options') {
    const { count } = await db.from('passkey_challenges').select('id', { count: 'exact', head: true }).eq('ip_hash', ipHash).gt('created_at', new Date(Date.now() - 10 * 60_000).toISOString());
    if ((count || 0) >= PER_IP_10MIN) return json({ error: 'rate_limited' }, 429, h);
  }

  // ---------- sign in (no session needed) ----------
  if (action === 'login_options') {
    const opts = await generateAuthenticationOptions({ rpID: RP_ID, userVerification: 'required', allowCredentials: [], timeout: TTL_MS });
    await newChallenge('login', opts.challenge, null, ipHash);
    return json(opts, 200, h);
  }
  if (action === 'login_verify') {
    const resp = b.response; if (!resp || !resp.id) return json({ error: 'bad_request' }, 400, h);
    const expected = await takeChallenge('login', resp, null); if (!expected) return json({ error: 'challenge' }, 400, h);
    const { data: pk } = await db.from('passkeys').select('*').eq('credential_id', String(resp.id)).maybeSingle();
    if (!pk) { await log(null, 'passkey_unknown', { ip_hash: ipHash }); return json({ error: 'unknown_passkey' }, 404, h); }
    let v; try {
      v = await verifyAuthenticationResponse({ response: resp, expectedChallenge: expected, expectedOrigin: ORIGINS, expectedRPID: RP_ID, requireUserVerification: true,
        credential: { id: pk.credential_id, publicKey: isoBase64URL.toBuffer(pk.public_key), counter: Number(pk.sign_count) || 0, transports: pk.transports || [] } });
    } catch (e) { await log(pk.user_id, 'passkey_failed', { reason: String((e as Error).message || e).slice(0, 120) }); return json({ error: 'not_verified' }, 401, h); }
    if (!v.verified) { await log(pk.user_id, 'passkey_failed', {}); return json({ error: 'not_verified' }, 401, h); }
    const nc = v.authenticationInfo.newCounter;
    if (nc !== 0 && Number(pk.sign_count) !== 0 && nc <= Number(pk.sign_count)) { await log(pk.user_id, 'passkey_cloned', { id: pk.id }); return json({ error: 'not_verified' }, 401, h); }
    await db.from('passkeys').update({ sign_count: nc, last_used_at: new Date().toISOString() }).eq('id', pk.id);
    // issue a normal Supabase session for this member (server side only)
    const { data: u } = await db.auth.admin.getUserById(pk.user_id);
    const email = u?.user?.email; if (!email || u?.user?.banned_until && Date.parse(u.user.banned_until) > Date.now()) return json({ error: 'account' }, 403, h);
    const { data: link, error: le } = await db.auth.admin.generateLink({ type: 'magiclink', email });
    const th = link?.properties?.hashed_token; if (le || !th) return json({ error: 'session' }, 500, h);
    const pub = createClient(SB_URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: s, error: se } = await pub.auth.verifyOtp({ token_hash: th, type: 'magiclink' });
    if (se || !s?.session) return json({ error: 'session' }, 500, h);
    const sid = jwtClaims(s.session.access_token).session_id;
    if (typeof sid === 'string') await db.from('mfa_sessions').upsert({ session_id: sid, user_id: pk.user_id, method: 'passkey', passed_at: new Date().toISOString() }, { onConflict: 'session_id' });
    await log(pk.user_id, 'passkey_signin', { label: pk.label });
    return json({ ok: true, access_token: s.session.access_token, refresh_token: s.session.refresh_token }, 200, h);
  }

  // ---------- add a passkey (signed-in member) ----------
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: me } = await db.auth.getUser(jwt);
  const uid = me?.user?.id, sid = jwtClaims(jwt).session_id;
  if (!uid) return json({ error: 'signed_out' }, 401, h);
  const [{ data: tfa }, { data: ms }] = await Promise.all([
    db.from('account_2fa').select('enabled').eq('user_id', uid).maybeSingle().then(r => r, () => ({ data: null })),
    typeof sid === 'string' ? db.from('mfa_sessions').select('session_id').eq('session_id', sid).maybeSingle().then(r => r, () => ({ data: null })) : Promise.resolve({ data: null }),
  ]);
  if (tfa?.enabled && !ms) return json({ error: 'mfa_required' }, 403, h);

  if (action === 'register_options') {
    const { data: mine } = await db.from('passkeys').select('credential_id,transports').eq('user_id', uid);
    if ((mine || []).length >= 10) return json({ error: 'too_many' }, 400, h);
    const opts = await generateRegistrationOptions({ rpName: RP_NAME, rpID: RP_ID, userID: new TextEncoder().encode(uid), userName: me.user!.email || uid,
      userDisplayName: (me.user!.user_metadata && (me.user!.user_metadata.full_name || me.user!.user_metadata.name)) || me.user!.email || 'Caravan member',
      attestationType: 'none', timeout: TTL_MS, excludeCredentials: (mine || []).map(c => ({ id: c.credential_id, transports: c.transports || [] })),
      authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' } });
    await newChallenge('register', opts.challenge, uid, ipHash);
    return json(opts, 200, h);
  }
  if (action === 'register_verify') {
    const resp = b.response; if (!resp) return json({ error: 'bad_request' }, 400, h);
    const expected = await takeChallenge('register', resp, uid); if (!expected) return json({ error: 'challenge' }, 400, h);
    let v; try { v = await verifyRegistrationResponse({ response: resp, expectedChallenge: expected, expectedOrigin: ORIGINS, expectedRPID: RP_ID, requireUserVerification: true }); }
    catch (e) { return json({ error: 'not_verified', detail: String((e as Error).message || e).slice(0, 120) }, 400, h); }
    if (!v.verified || !v.registrationInfo) return json({ error: 'not_verified' }, 400, h);
    const c = v.registrationInfo.credential, label = String(b.label || deviceLabel(ua)).slice(0, 60);
    const { data: row, error } = await db.from('passkeys').insert({ user_id: uid, credential_id: c.id, public_key: isoBase64URL.fromBuffer(c.publicKey), sign_count: c.counter || 0,
      transports: c.transports || resp.response?.transports || [], device_type: v.registrationInfo.credentialDeviceType, backed_up: !!v.registrationInfo.credentialBackedUp, label }).select('id,label').single();
    if (error) return json({ error: /duplicate/i.test(error.message) ? 'already_added' : 'store' }, 400, h);
    await log(uid, 'passkey_added', { label });
    return json({ ok: true, id: row.id, label: row.label }, 200, h);
  }
  return json({ error: 'unknown_action' }, 400, h);
});
