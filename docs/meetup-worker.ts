/**
 * Caravan Meetup Concierge: Cloudflare Worker endpoint (reference, Nov 10, 2026). Not deployed.
 *
 *   POST /api/meetup/suggest   { with: "<friend uuid>", lat?: number, lng?: number }
 *   Authorization: Bearer <the signed-in student's Supabase access token>
 *   -> { basis: "midpoint" | "you" | "campus", venues: Venue[], events: EventPick[] }
 *
 * Why it can stay thin: the private part (both students' locations and the halfway point) happens inside Supabase
 * (supabase/meetups.sql: meetup_share_location + meetup_suggest, called with the student's own token, so RLS and the
 * friends check apply). The Worker adds what lives in static files: this week's in-person Caravan events.
 * The browser app (caravan-meetup.js) can do the same work itself; use this when you want one server-side answer.
 *
 * wrangler.jsonc for caravan-student (today it serves only static assets):
 *   "main": "worker/meetup.ts",
 *   "assets": { "directory": "./site", "binding": "ASSETS", "run_worker_first": ["/api/*"] },
 *   "vars": { "SUPABASE_URL": "https://javznbuiujiywzavssiw.supabase.co", "SUPABASE_KEY": "<publishable key>" }
 */

export interface Env {
  ASSETS: { fetch(req: Request | string): Promise<Response> };
  SUPABASE_URL: string;
  SUPABASE_KEY: string;   // the publishable (anon) key; every call also carries the student's own token
}
export interface LatLng { lat: number; lng: number }
interface Venue { venue_id: string; school: string; name: string; kind: string; note: string | null; lat: number; lng: number; basis: string; metres_from_you: number | null; metres_fair: number | null }
interface CaravanEvent { id?: string; title: string; start: string; end?: string; venue?: string; online?: boolean; free?: boolean; url?: string; event_types?: string[]; tags?: string[] }
interface EventPick { event: CaravanEvent; score: number; venue_id: string | null }

// ---------- geo (pure, unit-testable) ----------
const R = 6371000, rad = Math.PI / 180;
export function haversine(a: LatLng, b: LatLng): number {
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** Geographic midpoint: average of the two points as unit vectors (exact at any distance, unlike averaging degrees). */
export function midpoint(a: LatLng, b: LatLng): LatLng {
  const v = [a, b].map(({ lat, lng }) => [Math.cos(lat * rad) * Math.cos(lng * rad), Math.cos(lat * rad) * Math.sin(lng * rad), Math.sin(lat * rad)]);
  const [x, y, z] = [0, 1, 2].map((i) => (v[0][i] + v[1][i]) / 2);
  return { lat: Math.atan2(z, Math.hypot(x, y)) / rad, lng: Math.atan2(y, x) / rad };
}
/** Round to 3 decimals (~100 m) before a location leaves the device or the Worker. */
export const coarse = (p: LatLng): LatLng => ({ lat: Math.round(p.lat * 1000) / 1000, lng: Math.round(p.lng * 1000) / 1000 });

// ---------- events ----------
const slug = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const SOCIAL = /social|cultur|food|festival|arts?\b|music|sport|game|party|mixer|meet|community|wellness|club/i;
async function eventsFor(env: Env, school: string): Promise<CaravanEvent[]> {
  const ids = [slug(school), ...[2, 3, 4, 5, 6, 7, 8].map((n) => `${slug(school)}--${n}`)];
  const parts = await Promise.all(ids.map(async (id) => {
    const r = await env.ASSETS.fetch(`https://assets.local/data/eventsets/${id}.json`);
    if (!r.ok) return [];
    const d = (await r.json()) as { events?: CaravanEvent[] };
    return Array.isArray(d.events) ? d.events : [];
  }));
  return parts.flat();
}
export function pickEvents(list: CaravanEvent[], venues: Venue[], now = Date.now()): EventPick[] {
  const seen = new Set<string>();
  return list
    .filter((e) => {
      if (!e?.title || !e.start || e.online || !e.venue || /online|virtual|zoom/i.test(e.venue)) return false;
      const t = Date.parse(e.start);
      if (Number.isNaN(t) || t < now + 45 * 60e3 || t > now + 7 * 864e5) return false;
      const k = e.title + e.start; if (seen.has(k)) return false; seen.add(k); return true;
    })
    .map((e) => {
      const v = venues.find((x) => e.venue!.toLowerCase().includes(x.name.toLowerCase().replace(/ \(.*\)| cafes$/g, ''))) ?? null;
      const h = new Date(e.start).getHours(), text = [...(e.event_types ?? []), ...(e.tags ?? []), e.title].join(' ');
      const score = (e.free ? 2 : 0) + (SOCIAL.test(text) ? 3 : 0) + (h >= 11 && h <= 20 ? 1 : 0) + (v ? 1 : 0) - ((Date.parse(e.start) - now) / 864e5) * 0.3;
      return { event: e, score, venue_id: v?.venue_id ?? null };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
}

// ---------- Supabase RPC with the student's own token ----------
async function rpc<T>(env: Env, token: string, fn: string, args: Record<string, unknown>): Promise<T> {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new HttpError(r.status === 401 ? 401 : 502, `${fn} failed`);
  return (await r.json()) as T;
}
class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname !== '/api/meetup/suggest') return env.ASSETS.fetch(req);   // everything else: the static site
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'sign_in_required' }, 401);
    let body: { with?: string; lat?: number; lng?: number };
    try { body = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
    if (!body.with || !UUID.test(body.with)) return json({ error: 'bad_friend' }, 400);
    try {
      if (typeof body.lat === 'number' && typeof body.lng === 'number' && Math.abs(body.lat) <= 90 && Math.abs(body.lng) <= 180) {
        const p = coarse({ lat: body.lat, lng: body.lng });
        await rpc(env, token, 'meetup_share_location', { p_lat: p.lat, p_lng: p.lng });   // kept 2 hours, never returned to anyone
      }
      const venues = await rpc<Venue[]>(env, token, 'meetup_suggest', { p_with: body.with, p_limit: 8 });   // empty if not friends
      const schools = [...new Set(venues.map((v) => v.school))];
      const events = pickEvents((await Promise.all(schools.map((s) => eventsFor(env, s)))).flat(), venues);
      // venue lat/lng are public campus coordinates; no student coordinates leave this function
      return json({ basis: venues[0]?.basis ?? 'campus', venues, events });
    } catch (e) {
      return json({ error: e instanceof HttpError && e.status === 401 ? 'sign_in_required' : 'unavailable' }, e instanceof HttpError ? e.status : 500);
    }
  },
};
