/**
 * One map for the whole visit (Dec 15, 2026). Ask Caravan's answers put pins on it, focus it and draw routes; the
 * always-visible <LiveMap> draws whatever is here. Plain store + useSyncExternalStore, like the chat's own turns.
 */
import { useSyncExternalStore } from 'react';
import { DEFAULT_LOC, type LL, type UserLoc } from './geo';
import type { RouteResult } from './routes';

export type PinKind = 'place' | 'event' | 'food' | 'circle' | 'result';
export interface Pin extends LL {
  id: string; kind: PinKind; label: string; sub?: string;
  /** Sample places are labelled as such on the pin too. */
  sample?: boolean;
}
/** A trip from the member's location to a pin: loading, then the route (Google's, or Caravan's marked estimate). */
export interface Trip { to: Pin; mode: 'walk' | 'transit'; result: RouteResult | null; from: UserLoc }

export interface MapState {
  user: UserLoc;
  /** Pins by group, so one answer replacing its pins never clears another's. */
  pins: Record<string, Pin[]>;
  selected: string | null;
  /** Bumped on every focus request so asking for the same spot twice still pans. */
  focus: { at: LL; zoom: number; n: number } | null;
  trip: Trip | null;
  /** Circle pins are drawn only while this is on (and only for members who share their location). */
  circle: boolean;
  /** One line about circle pins (signed out, nobody sharing, how many shown). */
  circleNote: string | null;
  status: 'loading' | 'ready' | 'offline';
  offline: 'no_key' | 'load_failed' | 'auth' | null;
  /** Phones: the map strip is taller while the member is looking at it. */
  tall: boolean;
}

let state: MapState = { user: DEFAULT_LOC, pins: {}, selected: null, focus: null, trip: null, circle: false, circleNote: null, status: 'loading', offline: null, tall: false };
const subs = new Set<() => void>();
const set = (p: Partial<MapState>) => { state = { ...state, ...p }; subs.forEach(s => s()); };
let n = 0;

export const mapStore = {
  get: () => state,
  sub: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
  setPins: (group: string, pins: Pin[]) => set({ pins: { ...state.pins, [group]: pins } }),
  clearPins: (group: string) => { if (!state.pins[group]) return; const { [group]: _, ...rest } = state.pins; set({ pins: rest }); },
  /** Pans/zooms to a point (or a pin) and selects it. */
  focus: (at: LL, zoom = 15, select: string | null = null) => set({ focus: { at, zoom, n: ++n }, selected: select }),
  select: (id: string | null) => set({ selected: id }),
  setUser: (user: UserLoc) => set({ user }),
  setTrip: (trip: Trip | null) => set({ trip }),
  setCircle: (circle: boolean, circleNote: string | null = state.circleNote) => set({ circle, circleNote }),
  setStatus: (status: MapState['status'], offline: MapState['offline'] = null) => set({ status, offline }),
  setTall: (tall: boolean) => set({ tall }),
  allPins: () => Object.values(state.pins).flat(),
  /** Tests only. */
  reset: () => { state = { user: DEFAULT_LOC, pins: {}, selected: null, focus: null, trip: null, circle: false, circleNote: null, status: 'loading', offline: null, tall: false }; subs.forEach(s => s()); },
};

export const useMap = () => useSyncExternalStore(mapStore.sub, mapStore.get, mapStore.get);

/** Live location, asked for only when the member acts (a map question or the locate button), never on page load. */
export function locate(): Promise<UserLoc> {
  return new Promise(resolve => {
    if (!('geolocation' in navigator)) { resolve(state.user); return; }
    navigator.geolocation.getCurrentPosition(
      p => { const u: UserLoc = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy), source: 'gps' }; mapStore.setUser(u); resolve(u); },
      () => resolve(state.user),   // denied or unavailable: keep the default (or the spot the member set); the map says which
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 },
    );
  });
}
/** Uses the live location straight away when the browser already has permission (no prompt). */
export async function locateIfAllowed() {
  try {
    const p = await navigator.permissions?.query({ name: 'geolocation' as PermissionName });
    if (p?.state === 'granted') return locate();
  } catch { /* Safari without the Permissions API: wait for the member to ask */ }
  return state.user;
}

/** Plans a walk or transit trip from wherever the member is now to a pin, and shows it on the map. */
export async function planTrip(to: Pin, mode: 'walk' | 'transit') {
  const { route } = await import('./routes');
  const from = state.user;
  set({ trip: { to, mode, result: null, from }, selected: to.id });
  const result = await route(mode, from, to);
  if (state.trip?.to.id === to.id && state.trip.mode === mode) set({ trip: { to, mode, result, from } });
  return result;
}
