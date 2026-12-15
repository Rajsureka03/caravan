/**
 * Map maths with no network and no Google (Dec 15, 2026). Used for the estimates the map shows when Google's route service
 * isn't switched on, and always labelled "Estimate" in the UI so a guess never passes for a real route.
 */
import { CAMPUSES, PLACES, TRANSIT_LINES, type Place } from '@/lib/samples/places';

export interface LL { lat: number; lng: number }

/** Where a member's location came from. `default` = no permission yet (or denied): the map says so and lets them move it. */
export type LocSource = 'gps' | 'default' | 'adjusted';
export interface UserLoc extends LL { source: LocSource; accuracy?: number; label?: string }

/** Default origin until the member shares or sets a location: Georgia Tech, the preview's home campus. */
export const DEFAULT_LOC: UserLoc = { lat: CAMPUSES[0].lat, lng: CAMPUSES[0].lon, source: 'default', label: CAMPUSES[0].name };

export function meters(a: LL, b: LL) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 6371e3 * 2 * Math.asin(Math.sqrt(h));
}

/** Streets wind: real walks run about 1.3x the straight line. 80 m a minute is an easy walking pace. */
const DETOUR = 1.3, WALK_M_PER_MIN = 80;
export const walkEstimate = (a: LL, b: LL) => {
  const m = meters(a, b) * DETOUR;
  return { meters: Math.round(m), minutes: Math.max(1, Math.round(m / WALK_M_PER_MIN)) };
};

export function fmtDistance(m: number) {
  const mi = m / 1609.34;
  return mi < 0.1 ? `${Math.round(m * 3.281 / 10) * 10} ft` : `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} mi`;
}
export function fmtMinutes(min: number) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

const STATIONS = PLACES.filter(p => p.kind === 'transit');
const asLL = (p: Place): LL => ({ lat: p.lat, lng: p.lon });
export function nearestStation(pt: LL) {
  let best: Place | null = null, d = Infinity;
  for (const s of STATIONS) { const x = meters(pt, asLL(s)); if (x < d) { d = x; best = s; } }
  return best ? { station: best, meters: d } : null;
}

/** Stops between two MARTA stations along Caravan's simplified lines (via Five Points when they're on different lines). */
function stopsBetween(a: string, b: string) {
  if (a === b) return 0;
  const line = TRANSIT_LINES.find(l => l.stops.includes(a) && l.stops.includes(b));
  if (line) return Math.abs(line.stops.indexOf(a) - line.stops.indexOf(b));
  const hub = 't-fivepoints', la = TRANSIT_LINES.find(l => l.stops.includes(a)), lb = TRANSIT_LINES.find(l => l.stops.includes(b));
  if (!la || !lb) return null;
  return Math.abs(la.stops.indexOf(a) - la.stops.indexOf(hub)) + Math.abs(lb.stops.indexOf(hub) - lb.stops.indexOf(b));
}

export interface TransitEstimate {
  board: string; alight: string; line: string; walkToMin: number; rideMin: number; walkFromMin: number; totalMin: number; change: boolean;
}
/**
 * A rough rail trip on MARTA: walk to the nearest station, ride, walk from the station nearest the destination.
 * Only offered when both ends are within a 25-minute walk of a station and riding beats walking; otherwise null
 * (the answer then points to Google Maps for buses).
 */
export function transitEstimate(from: LL, to: LL): TransitEstimate | null {
  const a = nearestStation(from), b = nearestStation(to);
  if (!a || !b || a.station.id === b.station.id) return null;
  const walkTo = walkEstimate(from, asLL(a.station)), walkFrom = walkEstimate(asLL(b.station), to);
  if (walkTo.minutes > 25 || walkFrom.minutes > 25) return null;
  const stops = stopsBetween(a.station.id, b.station.id); if (stops == null) return null;
  const sameLine = TRANSIT_LINES.some(l => l.stops.includes(a.station.id) && l.stops.includes(b.station.id));
  // About 3 minutes a stop, plus an average 6-minute wait (and 6 more for a change at Five Points).
  const rideMin = stops * 3 + 6 + (sameLine ? 0 : 6);
  const totalMin = walkTo.minutes + rideMin + walkFrom.minutes;
  if (totalMin >= walkEstimate(from, to).minutes) return null;
  const line = sameLine ? TRANSIT_LINES.find(l => l.stops.includes(a.station.id) && l.stops.includes(b.station.id))!.label : 'MARTA rail, change at Five Points';
  return { board: a.station.name, alight: b.station.name, line, walkToMin: walkTo.minutes, rideMin, walkFromMin: walkFrom.minutes, totalMin, change: !sameLine };
}

/** Google Maps directions in a new tab: always accurate, even when Caravan can only estimate. */
export function directionsLink(from: LL, to: LL, mode: 'walking' | 'transit') {
  const p = new URLSearchParams({ api: '1', origin: `${from.lat},${from.lng}`, destination: `${to.lat},${to.lng}`, travelmode: mode });
  return `https://www.google.com/maps/dir/?${p.toString()}`;
}
