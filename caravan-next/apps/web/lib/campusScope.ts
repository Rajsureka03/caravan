'use client';
/**
 * Campus scope (Dec 15, 2026), shared by the Feed and the Marketplace.
 *  1. By default: the university saved on the member's profile (user_metadata.university), or every campus when none is saved
 *     or it isn't one of the listed campuses.
 *  2. "Use my location" (a tap, never on page load): the nearest listed campus within 25 km of the browser's position.
 *     Denied, timed out or no campus nearby: a short notice and the profile campus again.
 *  3. Saving a new university in Settings › Profile changes the scope straight away whenever location isn't overriding it,
 *     because the profile campus is worked out from the session on every render.
 * The location result lives in sessionStorage, so moving between Feed and Marketplace doesn't ask again; only the campus
 * id is stored, never the coordinates.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { getUserMeta, useSession, type Session } from './auth';
import { CAMPUSES, distanceKm, findNearestCampus, resolveCampusByName, type Campus } from './campuses';

export type ScopeSource = 'geolocation' | 'profile' | 'all';
interface State { geoId: string | null; all: boolean; busy: boolean; notice: string }

const KEY = 'caravan-next.campus-scope';
let st: State = { geoId: null, all: false, busy: false, notice: '' }, loaded = false;
const subs = new Set<() => void>();
function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try { const j = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (j) st = { ...st, geoId: CAMPUSES[j.geoId] ? j.geoId : null, all: !!j.all }; } catch { /* private mode */ }
}
function set(p: Partial<State>) {
  st = { ...st, ...p };
  try { sessionStorage.setItem(KEY, JSON.stringify({ geoId: st.geoId, all: st.all })); } catch { /* private mode */ }
  subs.forEach(f => f());
}
const snap = () => { load(); return st; };
const SERVER: State = { geoId: null, all: false, busy: false, notice: '' };

/** The university on the member's profile: user_metadata.university, then the sign-up `school`, then the profiles row. */
export function profileUniversity(s: Session | null): string | null {
  const m = s?.meta;
  const v = (typeof m?.university === 'string' && m.university) || (typeof m?.school === 'string' && m.school) || s?.profile?.school || '';
  return v.trim() || null;
}

let noticeTimer = 0;
function say(notice: string) {
  set({ notice });
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => set({ notice: '' }), 6000);
}

/** Call only from a tap handler: asks the browser for the position once and picks the nearest listed campus. */
export function locateCampus(fallbackName: string) {
  if (typeof navigator === 'undefined' || !navigator.geolocation) { say(`Location unavailable — showing ${fallbackName}.`); return; }
  set({ busy: true });
  navigator.geolocation.getCurrentPosition(
    p => {
      const hit = findNearestCampus(p.coords.latitude, p.coords.longitude);
      if (hit) { set({ geoId: hit.campus.id, all: false, busy: false, notice: '' }); return; }
      set({ busy: false, geoId: null });
      say(`No listed campus near you — showing ${fallbackName}.`);
    },
    () => { set({ busy: false, geoId: null }); say(`Location unavailable — showing ${fallbackName}.`); },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
  );
}
/** Back to the campus on the profile (drops the location override and "all campuses"). */
export const resetToProfile = () => set({ geoId: null, all: false, notice: '' });
/** Every campus, until the member picks a scope again. */
export const showAllCampuses = () => set({ all: true, notice: '' });

export interface CampusScope {
  campus: Campus | null; source: ScopeSource; busy: boolean; notice: string;
  /** The profile's campus (null when no university is saved or it isn't a listed campus) and its raw name. */
  profileCampus: Campus | null; profileName: string | null;
}

export function useCampusScope(): CampusScope {
  const s = useSession();
  const v = useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, snap, () => SERVER);
  // The university lives in auth user_metadata; read it once per session if this page loaded without it.
  useEffect(() => { if (s && s.meta === undefined) void getUserMeta().catch(() => {}); }, [s?.user.id, s?.meta === undefined]); // eslint-disable-line react-hooks/exhaustive-deps
  const profileName = profileUniversity(s), profileCampus = resolveCampusByName(profileName);
  const geo = v.geoId ? CAMPUSES[v.geoId] ?? null : null;
  if (geo) return { campus: geo, source: 'geolocation', busy: v.busy, notice: v.notice, profileCampus, profileName };
  if (v.all || !profileCampus) return { campus: null, source: 'all', busy: v.busy, notice: v.notice, profileCampus, profileName };
  return { campus: profileCampus, source: 'profile', busy: v.busy, notice: v.notice, profileCampus, profileName };
}

/** Is a feed post or listing at this campus? By the school on it, else by its (rounded) position inside the campus radius. */
export function atCampus(c: Campus, item: { school?: string | null; lat?: number | null; lng?: number | null }) {
  if (item.school && resolveCampusByName(item.school)?.id === c.id) return true;
  if (item.lat != null && item.lng != null) return distanceKm(item.lat, item.lng, c.lat, c.lng) <= c.radiusKm;
  return false;
}
