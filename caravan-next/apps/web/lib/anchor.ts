'use client';
/**
 * Where "closest" is measured from (Dec 16, 2026). Order: the browser's location (only when the member asks for
 * something nearby, 8 s timeout), then the campus the member saved here, then Georgia Tech / Midtown Atlanta.
 * The position is used on this device only and never sent anywhere.
 */
import { CAMPUS_LIST, type Campus } from './campuses';

export type AnchorSource = 'geolocation' | 'campus' | 'default';
export interface Anchor { lat: number; lon: number; label: string; source: AnchorSource }

export const DEFAULT_ANCHOR: Anchor = { lat: 33.7756, lon: -84.3963, label: 'Georgia Tech · Midtown Atlanta', source: 'default' };
const KEY = 'caravan_anchor_v1';

export interface SavedCampus { id: string; label: string; lat: number; lon: number }

export function savedCampus(): SavedCampus | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as SavedCampus | null;
    return v && typeof v.lat === 'number' && typeof v.lon === 'number' && typeof v.label === 'string' ? v : null;
  } catch { return null; }
}
export function saveCampus(c: Campus) {
  const v: SavedCampus = { id: c.id, label: `${c.name} · ${c.city}`, lat: c.lat, lon: c.lng };
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode */ }
  return v;
}
export function clearSavedCampus() { try { localStorage.removeItem(KEY); } catch { /* private mode */ } }
export const campusOptions = (): Campus[] => [...CAMPUS_LIST].sort((a, b) => a.name.localeCompare(b.name));

export function fallbackAnchor(): Anchor {
  const s = savedCampus();
  return s ? { lat: s.lat, lon: s.lon, label: s.label, source: 'campus' } : DEFAULT_ANCHOR;
}

let last: Anchor | null = null;
/** Asks the browser once per page load (only after the member asked for something nearby); falls back quietly. */
export function getAnchor(timeoutMs = 8000): Promise<Anchor> {
  if (last) return Promise.resolve(last);
  const fb = fallbackAnchor();
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(fb);
  return new Promise(resolve => {
    let done = false;
    const finish = (a: Anchor, keep: boolean) => { if (done) return; done = true; if (keep) last = a; resolve(a); };
    const t = setTimeout(() => finish(fb, false), timeoutMs + 500);
    navigator.geolocation.getCurrentPosition(
      p => { clearTimeout(t); finish({ lat: p.coords.latitude, lon: p.coords.longitude, label: 'your location', source: 'geolocation' }, true); },
      () => { clearTimeout(t); finish(fb, false); },
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 300000 },
    );
  });
}
/** Forget the browser position (the member switched to a campus). */
export function resetAnchor() { last = null; }

export function milesBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = (d: number) => d * Math.PI / 180, R = 3958.8;
  const dLat = r(b.lat - a.lat), dLon = r(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const fmtMiles = (mi: number) => mi < 0.1 ? 'under 0.1 mi' : mi < 10 ? `${mi.toFixed(1)} mi` : `${Math.round(mi)} mi`;
/** Distance with its precision (Dec 16, 2026): campus and city-centre points read "About 2.1 mi", never as the venue. */
export const fmtDistance = (mi: number, llp?: 'venue' | 'campus' | 'city' | null) => llp && llp !== 'venue' ? `About ${fmtMiles(mi)}` : fmtMiles(mi);
export const PRECISION_NOTE = 'Most events list a campus or city rather than an exact address, so “About” distances are measured to the campus or city centre.';

/** Distance from the anchor, or null when the item has no coordinates (most listings don't). */
export function distanceOf(anchor: Anchor, ll: [number, number] | null | undefined) {
  return ll && Number.isFinite(ll[0]) && Number.isFinite(ll[1]) ? milesBetween(anchor, { lat: ll[0], lon: ll[1] }) : null;
}
