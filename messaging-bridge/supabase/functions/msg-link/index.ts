// msg-link — the signed-in member links / unlinks their WhatsApp number (Apple Messages for Business once approved).
// Called from Caravan › Settings › Messaging integrations with the member's Supabase session (JWT verified here).
//   { action: 'status' }
//   { action: 'start',   channel: 'whatsapp', phone: '+1 404 555 1234', consent: true }  → 6-digit code sent by WhatsApp
//   { action: 'confirm', channel: 'whatsapp', code: '123456' }                          → connected
//   { action: 'start',   channel: 'imessage', consent: true }                           → { open_url } (member sends the code to us)
//   { action: 'pause' | 'resume' | 'unlink', channel }
//   { action: 'mode', channel, mode: 'away' | 'always' }   forward only while away from Caravan (default) or every message
import { admin, cors, json, normalizePhone, safeEqual, sha256, sixDigitCode, Provider } from '../_shared/bridge.ts';
import { whatsapp } from '../_shared/whatsapp.ts';
import { apple } from '../_shared/apple.ts';

const PROVIDERS: Record<string, Provider> = { whatsapp, imessage: apple };
const CODE_TTL_MS = 10 * 60_000, MAX_CODES_PER_HOUR = 3, MAX_TRIES = 5, RESEND_COOLDOWN_S = 45;

function sessionIdOf(jwt: string): string | null {   // Pass 194: the sign-in session this request belongs to
  try { const part = jwt.split('.')[1]; const p = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=')));
    return typeof p.session_id === 'string' ? p.session_id : null; } catch { return null; }
}

Deno.serve(async (req) => {
  const h = cors(req);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  if (req.method !== 'POST') return json({ error: 'method' }, 405, h);

  const db = admin();
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: u } = await db.auth.getUser(jwt);
  const uid = u?.user?.id;
  if (!uid) return json({ error: 'signed_out' }, 401, h);

  // Pass 194: WhatsApp two-step sign-in. If it's on, this session must have passed it; changing the number needs a
  // fresh code (step-up); disconnecting is refused until 2FA is turned off (it would leave no way to get codes).
  const sid = sessionIdOf(jwt);
  const [{ data: tfa }, { data: ms }] = await Promise.all([
    db.from('account_2fa').select('enabled').eq('user_id', uid).maybeSingle(),
    sid ? db.from('mfa_sessions').select('stepup_until').eq('session_id', sid).eq('user_id', uid).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const tfaOn = !!tfa?.enabled;
  if (tfaOn && !ms) return json({ error: 'mfa_required' }, 403, h);
  const stepup = !!(ms?.stepup_until && Date.parse(ms.stepup_until) > Date.now());

  let b: any = {}; try { b = await req.json(); } catch { /* empty */ }
  const action = String(b.action || 'status'), channel = String(b.channel || 'whatsapp');
  const p = PROVIDERS[channel];
  const now = new Date(), iso = now.toISOString();

  const status = async () => {
    const { data } = await db.from('msg_links').select('channel,status,handle_last4,paused_reason,forward_mode,last_inbound_at,last_error,updated_at').eq('user_id', uid).neq('status', 'revoked');
    return json({
      links: (data || []).map(l => ({ ...l, window_open: !!l.last_inbound_at && now.getTime() - Date.parse(l.last_inbound_at) < 24 * 3600_000, last_inbound_at: undefined })),
      available: { whatsapp: whatsapp.configured(), imessage: apple.configured() },
      twofa: { enabled: tfaOn, stepup },
    }, 200, h);
  };
  if (action === 'status') return status();
  if (!p) return json({ error: 'unknown_channel' }, 400, h);

  const { data: link } = await db.from('msg_links').select('*').eq('user_id', uid).eq('channel', channel).maybeSingle();

  if (action === 'start') {
    if (!p.configured()) return json({ error: 'not_available' }, 409, h);
    if (b.consent !== true) return json({ error: 'consent_required' }, 400, h);
    // rate limit: 3 codes an hour per member and channel
    if (tfaOn && channel === 'whatsapp' && !stepup) return json({ error: 'stepup_required' }, 403, h);
    if (link?.status === 'pending' && link.updated_at) {   // Pass 194: 45 s between codes
      const wait = RESEND_COOLDOWN_S - Math.floor((now.getTime() - Date.parse(link.updated_at)) / 1000);
      if (wait > 0) return json({ error: 'cooldown', cooldown_s: wait }, 429, h);
    }
    const sentRecently = link?.verify_sent_at && now.getTime() - Date.parse(link.verify_sent_at) < 3600_000 ? link.verify_sent : 0;
    if (sentRecently >= MAX_CODES_PER_HOUR) return json({ error: 'too_many_codes', retry_after_min: 60 }, 429, h);

    let handle: string | null = null;
    if (channel === 'whatsapp') {
      handle = normalizePhone(String(b.phone || ''));
      if (!handle) return json({ error: 'bad_phone' }, 400, h);
      const { data: taken } = await db.from('msg_links').select('user_id').eq('channel', channel).eq('handle', handle)
        .in('status', ['pending', 'connected', 'paused']).neq('user_id', uid).maybeSingle();
      if (taken) return json({ error: 'number_in_use' }, 409, h);
    }
    const base = { user_id: uid, channel, status: 'pending', paused_reason: null, last_error: null, verify_tries: 0,
      verify_sent: sentRecently + 1, verify_sent_at: sentRecently ? link!.verify_sent_at : iso,
      verify_expires_at: new Date(now.getTime() + CODE_TTL_MS).toISOString(), updated_at: iso,
      ...(handle ? { handle, handle_last4: handle.slice(-4) } : {}) };
    const { data: row, error } = await db.from('msg_links').upsert(base, { onConflict: 'user_id,channel' }).select('id').single();
    if (error || !row) return json({ error: 'save_failed' }, 500, h);

    const code = sixDigitCode();
    await db.from('msg_links').update({ verify_hash: await sha256(row.id + ':' + code) }).eq('id', row.id);

    if (channel === 'imessage') return json({ ok: true, open_url: apple.startLink(code), expires_in_min: 10 }, 200, h);
    const r = await p.sendCode(handle!, code);
    if (!r.ok) {
      await db.from('msg_links').update({ last_error: `${r.code}` }).eq('id', row.id);
      return json({ error: r.undeliverable ? 'not_on_whatsapp' : 'send_failed' }, 502, h);
    }
    return json({ ok: true, sent_to_last4: handle!.slice(-4), expires_in_min: 10 }, 200, h);
  }

  if (!link) return json({ error: 'not_linked' }, 404, h);

  if (action === 'confirm') {
    if (link.status !== 'pending' || !link.verify_hash) return json({ error: 'no_code_pending' }, 409, h);
    if (!link.verify_expires_at || Date.parse(link.verify_expires_at) < now.getTime()) return json({ error: 'code_expired' }, 410, h);
    if (link.verify_tries >= MAX_TRIES) return json({ error: 'too_many_tries' }, 429, h);
    const good = safeEqual(await sha256(link.id + ':' + String(b.code || '').replace(/\D/g, '')), link.verify_hash);
    if (!good) {
      await db.from('msg_links').update({ verify_tries: link.verify_tries + 1 }).eq('id', link.id);
      return json({ error: 'wrong_code', tries_left: MAX_TRIES - link.verify_tries - 1 }, 400, h);
    }
    await db.from('msg_links').update({ status: 'connected', verify_hash: null, verify_expires_at: null, verify_tries: 0, opted_in_at: iso, updated_at: iso }).eq('id', link.id);
    return status();
  }
  if (action === 'pause') { await db.from('msg_links').update({ status: 'paused', paused_reason: 'user', updated_at: iso }).eq('id', link.id); return status(); }
  if (action === 'resume') {
    if (link.status === 'pending') return json({ error: 'not_verified' }, 409, h);
    await db.from('msg_links').update({ status: 'connected', paused_reason: null, last_error: null, updated_at: iso }).eq('id', link.id); return status();
  }
  if (action === 'mode') {
    const mode = b.mode === 'always' ? 'always' : 'away';
    await db.from('msg_links').update({ forward_mode: mode, updated_at: iso }).eq('id', link.id); return status();
  }
  if (action === 'unlink' && tfaOn && channel === 'whatsapp') return json({ error: 'twofa_on' }, 409, h);
  if (action === 'unlink') { await db.from('msg_links').delete().eq('id', link.id); return status(); }   // cascades the queue
  return json({ error: 'unknown_action' }, 400, h);
});

