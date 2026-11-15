/* Caravan DM calls: Daily.co rooms for instant and scheduled audio/video calls between friends (Nov 9, 2026).
 *
 *   POST /api/dm/calls/schedule  { participantId, scheduledAt, type }   -> { call }
 *   POST /api/dm/calls/instant   { participantId, type }                -> { call }
 *   POST /api/dm/calls/join      { callId }                             -> { url, token, call }
 *
 * Every request carries the caller's Supabase access token (Authorization: Bearer ...). The Worker:
 *   - gets the caller's id from Supabase Auth (a hostId / dmChannelId in the body is only checked, never trusted),
 *   - creates a PRIVATE Daily room (nobody gets in without a meeting token),
 *   - records the call with the caller's own token through create_dm_call(), so the database rules
 *     (friends only, rate limit, notification for the other person) apply exactly as for the app,
 *   - hands out meeting tokens only to the two people on the call, only while the call is joinable.
 * The Daily API key is a Worker secret (DAILY_API_KEY); it never reaches the browser.
 */

export interface Env {
  ASSETS: Fetcher;
  DAILY_API_KEY?: string;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
}

type CallType = 'audio' | 'video';
interface DmCall {
  id: string; dm_channel_id: string; host_id: string; participant_id: string;
  call_mode: 'instant' | 'scheduled'; scheduled_at: string | null; type: CallType;
  status: 'pending' | 'scheduled' | 'active' | 'completed' | 'declined' | 'cancelled' | 'missed';
  room_name: string; room_url: string; created_at: string; started_at: string | null; ended_at: string | null;
}

const DAILY = 'https://api.daily.co/v1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EARLY_JOIN_MS = 5 * 60 * 1000;          // scheduled calls open 5 minutes early
const SCHEDULED_ROOM_LIFE_MS = 3 * 3600 * 1000; // ...and stay open 3 hours after the start time
const INSTANT_ROOM_LIFE_MS = 2 * 3600 * 1000;

class HttpError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
}

async function readBody(req: Request): Promise<Record<string, unknown>> {
  if (!(req.headers.get('content-type') || '').includes('application/json')) throw new HttpError(415, 'json_required');
  const text = await req.text();
  if (text.length > 4096) throw new HttpError(413, 'too_large');
  try {
    const v = JSON.parse(text);
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error();
    return v as Record<string, unknown>;
  } catch { throw new HttpError(400, 'bad_json'); }
}

// ---------- Supabase (always as the caller, so RLS and the SQL functions' checks apply) ----------
async function currentUser(req: Request, env: Env): Promise<{ id: string; token: string }> {
  const m = /^Bearer\s+([A-Za-z0-9._-]{20,4096})$/.exec(req.headers.get('authorization') || '');
  if (!m) throw new HttpError(401, 'not_signed_in');
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${m[1]}` } });
  if (!r.ok) throw new HttpError(401, 'not_signed_in');
  const u = (await r.json()) as { id?: string };
  if (!u.id || !UUID.test(u.id)) throw new HttpError(401, 'not_signed_in');
  return { id: u.id, token: m[1] };
}

async function rest<T>(env: Env, token: string, path: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json', ...(init.headers || {}) },
  });
  const text = await r.text();
  const data = text ? JSON.parse(text) : null;
  if (!r.ok) {
    // RAISE EXCEPTION 'not_friends' etc. arrives as { message: 'not_friends' }
    const msg = data && typeof data.message === 'string' && /^[a-z_]{3,40}$/.test(data.message) ? data.message : 'database_error';
    throw new HttpError(msg === 'database_error' ? 502 : 400, msg);
  }
  return data as T;
}

const rpc = <T>(env: Env, token: string, fn: string, args: Record<string, unknown>) =>
  rest<T>(env, token, `rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) });

// ---------- Daily.co ----------
async function daily<T>(env: Env, path: string, init: RequestInit = {}): Promise<T> {
  if (!env.DAILY_API_KEY) throw new HttpError(503, 'calls_not_configured');
  const r = await fetch(`${DAILY}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${env.DAILY_API_KEY}`, 'content-type': 'application/json', ...(init.headers || {}) },
  });
  if (r.status === 404) throw new HttpError(404, 'room_missing');
  if (!r.ok) throw new HttpError(502, 'video_service_error');
  return (await r.json()) as T;
}

function roomName(): string {
  return 'cv-' + crypto.randomUUID().replace(/-/g, '').slice(0, 24);
}

async function createRoom(env: Env, type: CallType, opensAt: number | null, expiresAt: number): Promise<{ name: string; url: string }> {
  const properties: Record<string, unknown> = {
    exp: Math.floor(expiresAt / 1000),
    eject_at_room_exp: true,
    max_participants: 2,
    enable_prejoin_ui: false,
    enable_knocking: false,
    enable_chat: false,              // the DM thread is the chat
    enable_screenshare: type === 'video',
    start_video_off: type === 'audio',
    start_audio_off: false,
  };
  if (opensAt) properties.nbf = Math.floor(opensAt / 1000);
  return daily<{ name: string; url: string }>(env, '/rooms', { method: 'POST', body: JSON.stringify({ name: roomName(), privacy: 'private', properties }) });
}

async function deleteRoom(env: Env, name: string): Promise<void> {
  // best effort (the room expires on its own), but never silently
  try { await daily(env, `/rooms/${encodeURIComponent(name)}`, { method: 'DELETE' }); } catch (e) { console.error('Daily room delete failed:', name, e); }
}

// ---------- Input checks ----------
function participantOf(body: Record<string, unknown>, me: string): string {
  const p = body.participantId;
  if (typeof p !== 'string' || !UUID.test(p)) throw new HttpError(400, 'bad_recipient');
  if (p.toLowerCase() === me.toLowerCase()) throw new HttpError(400, 'bad_recipient');
  if (body.hostId != null && String(body.hostId).toLowerCase() !== me.toLowerCase()) throw new HttpError(403, 'host_mismatch');
  const channel = [me.toLowerCase(), p.toLowerCase()].sort().join(':');
  if (body.dmChannelId != null && String(body.dmChannelId).toLowerCase() !== channel) throw new HttpError(400, 'channel_mismatch');
  return p.toLowerCase();
}
function typeOf(body: Record<string, unknown>): CallType {
  if (body.type !== 'audio' && body.type !== 'video') throw new HttpError(400, 'bad_type');
  return body.type;
}

// ---------- Handlers ----------
async function createCall(req: Request, env: Env, mode: 'instant' | 'scheduled'): Promise<Response> {
  const me = await currentUser(req, env);
  const body = await readBody(req);
  const participantId = participantOf(body, me.id);
  const type = typeOf(body);
  const now = Date.now();
  let when: number | null = null;
  if (mode === 'scheduled') {
    when = typeof body.scheduledAt === 'string' ? Date.parse(body.scheduledAt) : NaN;
    if (!Number.isFinite(when) || when < now + 2 * 60 * 1000 || when > now + 90 * 86400 * 1000) throw new HttpError(400, 'bad_time');
  }
  const room = mode === 'instant'
    ? await createRoom(env, type, null, now + INSTANT_ROOM_LIFE_MS)
    : await createRoom(env, type, (when as number) - EARLY_JOIN_MS, (when as number) + SCHEDULED_ROOM_LIFE_MS);
  try {
    const call = await rpc<DmCall>(env, me.token, 'create_dm_call', {
      p_with: participantId, p_mode: mode, p_type: type,
      p_scheduled_at: when ? new Date(when).toISOString() : null,
      p_room_name: room.name, p_room_url: room.url,
    });
    return json({ call }, 201);
  } catch (e) {
    await deleteRoom(env, room.name);   // not allowed (e.g. not friends): don't leave an empty room behind
    throw e;
  }
}

async function joinCall(req: Request, env: Env): Promise<Response> {
  const me = await currentUser(req, env);
  const body = await readBody(req);
  const callId = body.callId;
  if (typeof callId !== 'string' || !UUID.test(callId)) throw new HttpError(400, 'bad_call');
  // RLS: returns the row only if the caller is on this call
  const rows = await rest<DmCall[]>(env, me.token, `dm_calls?id=eq.${callId}&select=*`);
  const call = rows[0];
  if (!call) throw new HttpError(404, 'not_found');
  const now = Date.now();
  if (call.status === 'pending' || call.status === 'active') {
    if (call.status === 'pending' && now - Date.parse(call.created_at) > 10 * 60 * 1000) throw new HttpError(409, 'call_over');
  } else if (call.status === 'scheduled') {
    const at = Date.parse(call.scheduled_at || '');
    if (now < at - EARLY_JOIN_MS) throw new HttpError(409, 'too_early');
    if (now > at + SCHEDULED_ROOM_LIFE_MS) throw new HttpError(409, 'call_over');
  } else throw new HttpError(409, 'call_over');

  const room = await daily<{ name: string; url: string; config?: { exp?: number } }>(env, `/rooms/${encodeURIComponent(call.room_name)}`);
  const profile = await rest<{ first_name?: string; last_name?: string }[]>(env, me.token, `profiles?id=eq.${me.id}&select=first_name,last_name`)
    .catch((e) => { console.error('Supabase profile lookup failed (joining without a display name):', e); return []; });
  const name = profile[0] ? `${profile[0].first_name || ''} ${profile[0].last_name || ''}`.trim() : '';
  const roomExp = room.config && room.config.exp ? room.config.exp : Math.floor(now / 1000) + 7200;
  const { token } = await daily<{ token: string }>(env, '/meeting-tokens', {
    method: 'POST',
    body: JSON.stringify({ properties: {
      room_name: call.room_name,
      user_id: me.id,
      user_name: (name || 'Caravan student').slice(0, 60),
      is_owner: false,
      exp: Math.min(roomExp, Math.floor(now / 1000) + 3 * 3600),
      eject_at_token_exp: true,
      start_video_off: call.type === 'audio',
      start_audio_off: false,
    } }),
  });
  return json({ url: room.url, token, call });
}

export async function handleDmCalls(req: Request, env: Env, url: URL): Promise<Response> {
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
    const origin = req.headers.get('origin');
    if (origin && origin !== url.origin) throw new HttpError(403, 'bad_origin');
    switch (url.pathname) {
      case '/api/dm/calls/schedule': return await createCall(req, env, 'scheduled');
      case '/api/dm/calls/instant': return await createCall(req, env, 'instant');
      case '/api/dm/calls/join': return await joinCall(req, env);
      default: throw new HttpError(404, 'not_found');
    }
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.code }, e.status);
    console.error('DM calls error:', e);
    return json({ error: 'server_error', detail: e instanceof Error ? e.message : String(e) }, 500);
  }
}
