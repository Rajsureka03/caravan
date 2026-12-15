/**
 * Live event providers for universal search (Dec 15, 2026).
 *
 * Events come from two places, merged before every search:
 *   1. Caravan's events pipeline file (events.json, shipped with this Worker): campus calendars, Eventbrite, Meetup, Luma.
 *   2. Live providers below, each switched on by its own secret. Today: Eventbrite.
 *
 * Eventbrite: its public keyword search across all of Eventbrite was retired, so a token can only list events from
 * organizers it is pointed at. We read the live events of the organizers in EVENTBRITE_ORG_IDS (the same list the main
 * site follows) and let Caravan's own search do the keyword, date, free and place filtering. Nothing is invented: every
 * field comes from Eventbrite's record, and missing ones become "Not specified" in toHit().
 *
 * Luma and Meetup: slots with the same shape, off until their keys exist. They report their state in /api/health and never
 * break a search. To add one, fill in `fetch` and return FlatEvent records with `source` set to the provider's name.
 */
import type { FlatEvent } from './events';

export interface ProviderEnv { EVENTBRITE_TOKEN?: string; EVENTBRITE_ORG_IDS?: string; LUMA_API_KEY?: string; MEETUP_TOKEN?: string }
export type ProviderState = 'on' | 'off' | 'error' | 'not_built';
export interface ProviderStatus { name: string; state: ProviderState; events: number; detail?: string }
type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export interface EventProvider {
  name: 'Eventbrite' | 'Luma' | 'Meetup';
  /** Has what it needs (a key). */
  configured(env: ProviderEnv): boolean;
  /** Present when the adapter is written; a configured provider without one reports `not_built`. */
  fetch?(env: ProviderEnv, f: Fetch): Promise<FlatEvent[]>;
}

/* ------------------------------------------------------------------ Eventbrite */

interface EbEvent {
  id: string; name?: { text?: string }; summary?: string | null; description?: { text?: string | null } | null; url?: string;
  start?: { utc?: string }; end?: { utc?: string }; online_event?: boolean; is_free?: boolean; status?: string;
  venue?: { name?: string | null; latitude?: string | null; longitude?: string | null; address?: { city?: string | null; region?: string | null; localized_address_display?: string | null; latitude?: string | null; longitude?: string | null } | null } | null;
  organizer?: { name?: string | null } | null;
}
const orgIds = (env: ProviderEnv) => String(env.EVENTBRITE_ORG_IDS || '').split(',').map(s => s.replace(/\D/g, '')).filter(Boolean).slice(0, 20);

export function fromEventbrite(e: EbEvent): FlatEvent | null {
  const title = e.name?.text?.trim(), start = e.start?.utc;
  if (!e.id || !title || !start) return null;
  const a = e.venue?.address, city = a?.city ? (a.region ? `${a.city}, ${a.region}` : a.city) : '';
  const venue = [e.venue?.name, a?.localized_address_display].filter(Boolean).join(', ');
  const lat = Number(e.venue?.latitude ?? e.venue?.address?.latitude), lon = Number(e.venue?.longitude ?? e.venue?.address?.longitude);
  return {
    id: 'eb-live:' + e.id, title, start, end: e.end?.utc ?? null, venue: venue || null, host: e.organizer?.name ?? null, school: null,
    url: e.url ?? null, free: typeof e.is_free === 'boolean' ? e.is_free : null, online: typeof e.online_event === 'boolean' ? e.online_event : null,
    ll: Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon) ? [lat, lon] : null,
    tags: [], source: 'Eventbrite', desc: (e.summary || e.description?.text || null)?.slice(0, 420) ?? null, city,
  };
}

const eventbrite: EventProvider = {
  name: 'Eventbrite',
  configured: env => !!env.EVENTBRITE_TOKEN && orgIds(env).length > 0,
  async fetch(env, f) {
    const auth = { authorization: 'Bearer ' + env.EVENTBRITE_TOKEN }, fails: number[] = [];
    const lists = await Promise.all(orgIds(env).map(async id => {
      const r = await f(`https://www.eventbriteapi.com/v3/organizers/${id}/events/?status=live&expand=venue,organizer`,
        { headers: auth, signal: AbortSignal.timeout(7000) });
      if (r.status === 401 || r.status === 403) throw new Error('eventbrite_auth_' + r.status);
      if (!r.ok) { fails.push(r.status); return []; }   // one organizer failing never hides the others
      const j = await r.json().catch(() => ({})) as { events?: EbEvent[] };
      return (j.events ?? []).filter(e => !e.status || e.status === 'live').map(fromEventbrite).filter((e): e is FlatEvent => !!e);
    }));
    if (fails.length === lists.length) throw new Error('eventbrite_http_' + [...new Set(fails)].join('_'));
    return lists.flat();
  },
};

/* ------------------------------------------------------------------ slots for later */

/** Luma: needs LUMA_API_KEY (a Luma Plus calendar key). Adapter not written yet; the pipeline file already carries Luma events. */
const luma: EventProvider = { name: 'Luma', configured: env => !!env.LUMA_API_KEY };
/** Meetup: needs MEETUP_TOKEN (Meetup Pro GraphQL access). Adapter not written yet; the pipeline file already carries Meetup events. */
const meetup: EventProvider = { name: 'Meetup', configured: env => !!env.MEETUP_TOKEN };

export const PROVIDERS: EventProvider[] = [eventbrite, luma, meetup];

/* ------------------------------------------------------------------ cached pull */

const TTL = 15 * 60_000;
let live: { at: number; p: Promise<{ events: FlatEvent[]; status: ProviderStatus[] }> } | null = null;

/** Every configured provider's events, cached 15 minutes per isolate. Never throws: a failing provider reports `error`. */
export function liveEvents(env: ProviderEnv, f: Fetch = (i, n) => fetch(i, n), now = Date.now()) {
  if (live && now - live.at < TTL) return live.p;
  const p = Promise.all(PROVIDERS.map(async (pr): Promise<{ events: FlatEvent[]; status: ProviderStatus }> => {
    if (!pr.configured(env)) return { events: [], status: { name: pr.name, state: 'off', events: 0 } };
    if (!pr.fetch) return { events: [], status: { name: pr.name, state: 'not_built', events: 0 } };
    try {
      const ev = await pr.fetch(env, f), n = Date.now();
      const cities = Object.entries(ev.reduce<Record<string, number>>((m, e) => (m[e.city || 'no city'] = (m[e.city || 'no city'] || 0) + 1, m), {})).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, k]) => `${c} ${k}`);
      const upcoming = ev.filter(e => Date.parse(e.start) >= n).length;
      return { events: ev, status: { name: pr.name, state: 'on', events: ev.length, detail: `${upcoming} upcoming, ${ev.filter(e => e.ll).length} with a map point; ${cities.join(', ')}` } };
    }
    catch (e) { return { events: [], status: { name: pr.name, state: 'error', events: 0, detail: e instanceof Error ? e.message.slice(0, 80) : 'error' } }; }
  })).then(rs => ({ events: rs.flatMap(r => r.events), status: rs.map(r => r.status) }));
  live = { at: now, p };
  // An error is retried after a minute, not 15.
  p.then(r => { if (r.status.some(s => s.state === 'error') && live?.p === p) live = { at: now - TTL + 60_000, p }; });
  return p;
}
/** Puts each live event under the nearest Caravan city within 30 miles (Newton, MA → Boston, MA), as the pipeline does. */
export function toCaravanCities(events: FlatEvent[], cities: Record<string, [number, number]>): FlatEvent[] {
  const keys = Object.keys(cities);
  const mi = (a: [number, number], b: [number, number]) => {
    const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2;
    return 3958.8 * 2 * Math.asin(Math.sqrt(h));
  };
  return events.map(e => {
    if (!e.ll || cities[e.city]) return e;
    let best: string | null = null, d = 30;
    for (const k of keys) { const x = mi(e.ll, cities[k]!); if (x <= d) { d = x; best = k; } }
    return best ? { ...e, city: best } : e;
  });
}

/** Tests only. */
export function resetLive() { live = null; }
