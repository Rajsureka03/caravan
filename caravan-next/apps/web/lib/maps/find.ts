/**
 * Turning words into map pins (Dec 15, 2026). Caravan's own places first (campuses, MARTA, neighborhoods, study spots),
 * then Google Places (New) text search near the member when the key allows it. Nothing is invented: no match, no pin.
 */
import { CAMPUSES, PLACES, PLACE_KIND_ONE } from '@/lib/samples/places';
import { lib } from './loader';
import { meters, type LL } from './geo';
import type { Pin } from './store';

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const FILLER = /\b(the|a|an|station|stop|campus|university|please)\b/g;

/** Caravan's own places that match the words (name first, then area). */
export function findLocal(q: string): Pin[] {
  const t = norm(q), core = t.replace(FILLER, '').trim();
  if (!core) return [];
  const pins: (Pin & { score: number })[] = [];
  for (const c of CAMPUSES) {
    const nm = norm(c.name);
    if (nm.includes(core) || core.includes(nm) || (c.id === 'gt' && /\b(gt|gatech|georgia tech)\b/.test(t)))
      pins.push({ id: `campus-${c.id}`, kind: 'place', label: c.name, sub: 'Campus', lat: c.lat, lng: c.lon, score: 3 });
  }
  for (const p of PLACES) {
    const nm = norm(p.name).replace(FILLER, '').trim();
    const score = nm === core ? 4 : nm.includes(core) || core.includes(nm) ? 2 : norm(p.area).includes(core) ? 1 : 0;
    if (score) pins.push({ id: p.id, kind: 'place', label: p.name, sub: `${PLACE_KIND_ONE[p.kind]} · ${p.area}`, lat: p.lat, lng: p.lon, sample: p.sample, score });
  }
  return pins.sort((a, b) => b.score - a.score).map(({ score: _s, ...p }) => p);
}

type AnyObj = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Google Places (New) text search, biased to the member's location. `type` narrows it (e.g. 'restaurant').
 * Returns [] when Places isn't available; the caller says so instead of showing nothing silently.
 */
export async function findGoogle(q: string, near: LL, opts: { type?: string; max?: number; radius?: number } = {}): Promise<Pin[] | null> {
  try {
    const { Place } = await lib<AnyObj>('places');
    if (!Place?.searchByText) return null;
    const { places } = await Place.searchByText({
      textQuery: q, fields: ['id', 'displayName', 'location', 'formattedAddress', 'primaryTypeDisplayName'],
      locationBias: { center: near, radius: opts.radius ?? 5000 }, maxResultCount: opts.max ?? 6,
      ...(opts.type ? { includedType: opts.type } : {}),
    });
    return (places ?? []).filter((p: AnyObj) => p.location).map((p: AnyObj): Pin => {
      const at = { lat: p.location.lat(), lng: p.location.lng() };
      return { id: `g-${p.id}`, kind: opts.type === 'restaurant' ? 'food' : 'result', label: p.displayName ?? q,
        sub: [p.primaryTypeDisplayName, p.formattedAddress].filter(Boolean).join(' · '), ...at };
    }).sort((a: Pin, b: Pin) => meters(near, a) - meters(near, b));
  } catch { return null; }
}

/** Remembers geocoded event venues for the visit, so the same venue is looked up once. */
const venueCache = new Map<string, LL | null>();
export async function findVenue(venue: string, city: string, near: LL): Promise<LL | null> {
  const key = `${venue}|${city}`;
  if (venueCache.has(key)) return venueCache.get(key)!;
  const r = await findGoogle(`${venue}, ${city}`, near, { max: 1, radius: 30000 });
  const at = r?.[0] ? { lat: r[0].lat, lng: r[0].lng } : null;
  venueCache.set(key, at);
  return at;
}
