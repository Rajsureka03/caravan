/* Caravan calls: ICE servers for WebRTC (Nov 10, 2026).
   GET /api/rtc/ice  (Authorization: Bearer <Supabase access token>)  → { iceServers: RTCIceServer[] }
   Always includes public STUN. When the secrets TURN_KEY_ID and TURN_KEY_API_TOKEN are set (Cloudflare Realtime TURN,
   dash.cloudflare.com → Calls → TURN keys), it adds short-lived TURN credentials so calls also connect on networks that
   block peer-to-peer traffic (some campus Wi-Fi, mobile carriers). Only signed-in students get TURN credentials. */

export interface RtcEnv { SUPABASE_URL: string; SUPABASE_ANON_KEY: string; TURN_KEY_ID?: string; TURN_KEY_API_TOKEN?: string }

const STUN = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export async function handleRtcIce(req: Request, env: RtcEnv): Promise<Response> {
  if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return json({ iceServers: STUN, turn: false });
  const m = /^Bearer (.+)$/.exec(req.headers.get('authorization') || '');
  if (!m) return json({ iceServers: STUN, turn: false });
  const who = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${m[1]}` } });
  if (!who.ok) return json({ iceServers: STUN, turn: false });
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ ttl: 4 * 3600 }),
    });
    if (!r.ok) throw new Error(`TURN ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const j = (await r.json()) as { iceServers?: unknown };
    const turn = Array.isArray(j.iceServers) ? j.iceServers : j.iceServers ? [j.iceServers] : [];
    return json({ iceServers: [...STUN, ...turn], turn: turn.length > 0 });
  } catch (e) {
    console.error('TURN credentials error:', e);
    return json({ iceServers: STUN, turn: false, error: 'turn_unavailable' });
  }
}
