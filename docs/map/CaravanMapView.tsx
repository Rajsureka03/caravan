'use client';
/**
 * CaravanMapView: Google Map + side panel of places around a campus (Food deals, Meeting places, Events). Nov 11, 2026.
 * Next.js (App Router) client component · React 18 · TypeScript · Tailwind CSS 3 · @vis.gl/react-google-maps 1.10.
 *
 *   <CaravanMapView />                                        Georgia Tech, keys from NEXT_PUBLIC_GOOGLE_MAPS_API_KEY / _MAP_ID
 *   <CaravanMapView campus={MY_CAMPUS} endpoint="/api/places" />
 *
 * SPATIAL SCOPE
 *   The map opens on the campus core and fits a circle that covers at least `baseRadiusMiles` (1.5) AND every residence hall
 *   in `campus.housing`, plus a small margin, so official housing is always in the starting view even when it sits off-centre.
 *   Students can pan and zoom anywhere; "Back to campus" (and every reload) returns to that view. The default distance
 *   filter is the smallest preset that covers all housing.
 *
 * FILTERS (they stack; FilterState is the single source of truth)
 *   searchQuery       live keyword search, applied on top of everything else (typing is debounced 250 ms)
 *   categories        multi-select: food_deals, meeting_places, events
 *   dateRange         today | week | 2w | month | 60d   (applies to time-bound items: events by start time; deals by expiry)
 *   maxDistanceMiles  0.5 | 1 | 1.5 | 2 | Infinity ("Any"), measured from the campus core
 *
 * REQUESTS
 *   GET {endpoint}?q=tacos&categories=events,food_deals&range=week&lat=33.7756&lng=-84.3963&radius=1
 *   With "Any" distance there is no radius; the visible map area is sent instead (&nelat=&nelng=&swlat=&swlng=, debounced
 *   300 ms while the map moves). Parameters are sorted and rounded so the same filters always give the same URL. Each new
 *   URL cancels the request still in flight (AbortController). Response: { places: Place[] } (see parsePlacesResponse).
 *
 * EMPTY STATE
 *   Zero results shows a card with ways to widen the search, in this order:
 *     1. a longer time range (when events are selected) and the categories that are switched off
 *     2. a wider distance
 *     3. clearing the keyword
 *   A suggestion is one click: it updates FilterState and the fetch runs again.
 *
 * Map look: Advanced Markers need a Map ID; without one, Google's DEMO_MAP_ID is used. Use your own Map ID in production
 * and hide Google's business icons in its Cloud style.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import {
  APIProvider, AdvancedMarker, Circle, ColorScheme, InfoWindow, Map, useAdvancedMarkerRef, useMap,
  type MapCameraChangedEvent,
} from '@vis.gl/react-google-maps';
import { GEORGIA_TECH, type CampusAnchor, type LatLng } from './campuses';

/* ===================== types, categories, presets ===================== */
export type Category = 'food_deals' | 'meeting_places' | 'events';
export const CATEGORIES: readonly Category[] = ['food_deals', 'meeting_places', 'events'] as const;
export type DateRange = 'today' | 'week' | '2w' | 'month' | '60d';
export const DATE_RANGES: readonly { id: DateRange; label: string; days: number }[] = [
  { id: 'today', label: 'Today', days: 0 }, { id: 'week', label: 'This week', days: 7 }, { id: '2w', label: 'Next 2 weeks', days: 14 },
  { id: 'month', label: 'This month', days: 31 }, { id: '60d', label: 'Next 60 days', days: 60 }];
export const DISTANCES: readonly number[] = [0.5, 1, 1.5, 2, Infinity];

export interface FilterState {
  searchQuery: string;
  categories: Category[];
  dateRange: DateRange;
  maxDistanceMiles: number;   // Infinity = any distance
}
export interface Bounds { north: number; south: number; east: number; west: number }
export interface PlaceItem { id: string; title: string; subtitle?: string; startsAt?: string; validUntil?: string; url?: string }
export interface Place {
  id: string; category: Category; name: string; lat: number; lng: number; address?: string;
  approximate?: boolean;      // e.g. an event whose venue isn't known, placed on its campus
  items: PlaceItem[];
}

const CAT: Record<Category, { label: string; one: string; add: string; color: string; glyph: string }> = {
  food_deals: { label: 'Food deals', one: 'Food deal', add: 'Add food deals', color: '#F2B45A', glyph: 'M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7' },
  meeting_places: { label: 'Meeting places', one: 'Meeting place', add: 'Add meeting places', color: '#93B4F8', glyph: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' },
  events: { label: 'Events', one: 'Event', add: 'Add events', color: '#A7C8BC', glyph: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z' },
};
const distLabel = (mi: number) => (Number.isFinite(mi) ? `${mi} mi` : 'Any distance');

/* ===================== geometry ===================== */
const EARTH_MI = 3958.8;
export function milesBetween(a: LatLng, b: LatLng): number {
  const r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2;
  return 2 * EARTH_MI * Math.asin(Math.sqrt(h));
}
/** Radius of the starting view: at least the base radius, and far enough to include every residence hall (+0.15 mi). */
export function coverageMiles(c: CampusAnchor): number {
  const far = c.housing.reduce((m, h) => Math.max(m, milesBetween(c.center, h)), 0);
  return Math.max(c.baseRadiusMiles ?? 1.5, far + 0.15);
}
export function circleBounds(center: LatLng, miles: number): Bounds {
  const dLat = (miles / EARTH_MI) * (180 / Math.PI), dLng = dLat / Math.cos((center.lat * Math.PI) / 180);
  return { north: center.lat + dLat, south: center.lat - dLat, east: center.lng + dLng, west: center.lng - dLng };
}

/* ===================== API serialization ===================== */
const r5 = (n: number) => Number(n.toFixed(5));
/** One stable URL per filter state (+ the map view when the distance is "Any"). */
export function buildPlacesUrl(endpoint: string, f: FilterState, campus: CampusAnchor, view: Bounds | null): string | null {
  if (!f.categories.length) return null;
  const p: [string, string][] = [['categories', [...f.categories].sort().join(',')], ['range', f.dateRange], ['lat', String(r5(campus.center.lat))], ['lng', String(r5(campus.center.lng))]];
  const q = f.searchQuery.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (q) p.push(['q', q]);
  if (Number.isFinite(f.maxDistanceMiles)) p.push(['radius', String(f.maxDistanceMiles)]);
  else if (view) p.push(['nelat', String(r5(view.north))], ['nelng', String(r5(view.east))], ['swlat', String(r5(view.south))], ['swlng', String(r5(view.west))]);
  else return null;   // "Any" distance: wait for the map to report its view
  p.sort((a, b) => a[0].localeCompare(b[0]));
  return `${endpoint}${endpoint.includes('?') ? '&' : '?'}${new URLSearchParams(p).toString()}`;
}

const isCat = (v: unknown): v is Category => typeof v === 'string' && (CATEGORIES as readonly string[]).includes(v);
const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.slice(0, max) : undefined);
const https = (v: unknown) => (typeof v === 'string' && /^https:\/\//.test(v) ? v.slice(0, 500) : undefined);
/** Validates the response at runtime: anything malformed is dropped, never rendered. */
export function parsePlacesResponse(json: unknown): Place[] {
  const list = (json as { places?: unknown })?.places;
  if (!Array.isArray(list)) throw new Error('Unexpected response from the places service.');
  const out: Place[] = [];
  for (const p of list as Record<string, unknown>[]) {
    if (!p || typeof p !== 'object' || !isCat(p.category) || typeof p.id !== 'string' || typeof p.name !== 'string') continue;
    const lat = Number(p.lat), lng = Number(p.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const items = (Array.isArray(p.items) ? p.items : []).flatMap((it: Record<string, unknown>) =>
      it && typeof it.id === 'string' && typeof it.title === 'string'
        ? [{ id: it.id, title: it.title.slice(0, 200), subtitle: str(it.subtitle), startsAt: str(it.startsAt, 40), validUntil: str(it.validUntil, 20), url: https(it.url) }] : []);
    if (items.length) out.push({ id: p.id, category: p.category, name: p.name.slice(0, 160), lat, lng, address: str(p.address, 200), approximate: p.approximate === true, items });
  }
  return out;
}

/* ===================== filter state ===================== */
type Action =
  | { type: 'query'; value: string } | { type: 'toggleCategory'; value: Category } | { type: 'allCategories' }
  | { type: 'dateRange'; value: DateRange } | { type: 'distance'; value: number } | { type: 'patch'; value: Partial<FilterState> };
function filtersReducer(s: FilterState, a: Action): FilterState {
  switch (a.type) {
    case 'query': return { ...s, searchQuery: a.value };
    case 'toggleCategory': return { ...s, categories: s.categories.includes(a.value) ? s.categories.filter((c) => c !== a.value) : CATEGORIES.filter((c) => c === a.value || s.categories.includes(c)) };
    case 'allCategories': return { ...s, categories: [...CATEGORIES] };
    case 'dateRange': return { ...s, dateRange: a.value };
    case 'distance': return { ...s, maxDistanceMiles: a.value };
    case 'patch': return { ...s, ...a.value };
  }
}

export interface Suggestion { key: string; label: string; group: 'time' | 'type' | 'area' | 'search'; patch: Partial<FilterState> }
/** Ways to widen an empty search, in priority order: time / type first, then area, then the keyword. */
export function suggestRelaxations(f: FilterState): Suggestion[] {
  const out: Suggestion[] = [];
  if (f.categories.includes('events')) {
    const i = DATE_RANGES.findIndex((d) => d.id === f.dateRange);
    DATE_RANGES.slice(i + 1, i + 3).forEach((d) => out.push({ key: 'date-' + d.id, group: 'time', label: d.id === 'week' ? 'Show this week' : `Show ${d.label.toLowerCase()}`, patch: { dateRange: d.id } }));
  }
  CATEGORIES.filter((c) => !f.categories.includes(c)).forEach((c) => out.push({ key: 'cat-' + c, group: 'type', label: CAT[c].add, patch: { categories: CATEGORIES.filter((x) => x === c || f.categories.includes(x)) } }));
  const j = DISTANCES.indexOf(f.maxDistanceMiles);
  DISTANCES.slice(j + 1, j + 3).forEach((d) => out.push({ key: 'dist-' + d, group: 'area', label: Number.isFinite(d) ? `Expand to ${d} ${d === 1 ? 'mile' : 'miles'}` : 'Any distance', patch: { maxDistanceMiles: d } }));
  if (f.searchQuery.trim()) out.push({ key: 'q', group: 'search', label: `Clear “${f.searchQuery.trim().slice(0, 24)}”`, patch: { searchQuery: '' } });
  return out;
}

/* ===================== hooks ===================== */
export function useDebouncedValue<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}
type Status = 'idle' | 'loading' | 'ready' | 'error';
/** Fetches a URL; a new URL cancels the request in flight, and the last results stay on screen while the next load. */
export function usePlaces(url: string | null) {
  const [places, setPlaces] = useState<Place[]>([]);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!url) { setStatus((s) => (s === 'loading' ? 'idle' : s)); return; }
    const ctrl = new AbortController();
    setStatus('loading'); setError('');
    fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json' } })
      .then(async (res) => {
        if (!res.ok) throw new Error(res.status === 429 ? 'Too many requests. Wait a moment, then try again.' : `The places service answered ${res.status}.`);
        return parsePlacesResponse(await res.json());
      })
      .then((list) => { setPlaces(list); setStatus('ready'); })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted || (e instanceof DOMException && e.name === 'AbortError')) return;
        setError(e instanceof Error ? e.message : 'Places couldn’t be loaded.'); setStatus('error');
      });
    return () => ctrl.abort();
  }, [url, attempt]);
  return { places, status, error, retry: useCallback(() => setAttempt((n) => n + 1), []) };
}

/* ===================== small UI pieces ===================== */
function Glyph({ category, className = 'h-4 w-4' }: { category: Category; className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}><path d={CAT[category].glyph} /></svg>;
}
function Badge({ category }: { category: Category }) {
  return <span aria-hidden="true" style={{ background: CAT[category].color }} className="grid h-10 w-10 flex-none place-items-center rounded-full text-[#0e131f]"><Glyph category={category} className="h-[18px] w-[18px]" /></span>;
}
const fmtWhen = (iso?: string) => { if (!iso) return ''; const d = new Date(iso); return Number.isNaN(+d) ? '' : d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
const fmtDay = (iso?: string) => { if (!iso) return ''; const d = new Date(iso + 'T12:00:00'); return Number.isNaN(+d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
const directionsUrl = (p: Place) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
const itemLine = (p: Place, it: PlaceItem) => [it.subtitle, p.category === 'events' ? fmtWhen(it.startsAt) : '', it.validUntil ? `Valid until ${fmtDay(it.validUntil)}` : ''].filter(Boolean).join(' · ');

const pillBase = 'inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
function Segment<T extends string | number>({ label, options, value, onChange }: { label: string; options: readonly { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="mr-1 w-[72px] flex-none text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</span>
      {options.map((o) => {
        const on = o.id === value;
        return <button key={String(o.id)} type="button" aria-pressed={on} onClick={() => onChange(o.id)}
          className={`${pillBase} ${on ? 'border-[#F2B45A] bg-[#F2B45A]/10 text-white' : 'border-white/10 text-slate-400 hover:border-white/30 hover:text-slate-200'}`}>{o.label}</button>;
      })}
    </div>
  );
}

/* ===================== filter bar ===================== */
function FilterBar({ filters, dispatch, counts }: { filters: FilterState; dispatch: (a: Action) => void; counts: Partial<Record<Category, number>> }) {
  const [text, setText] = useState(filters.searchQuery);
  const debounced = useDebouncedValue(text, 250);
  useEffect(() => { if (debounced !== filters.searchQuery) dispatch({ type: 'query', value: debounced }); }, [debounced]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (filters.searchQuery === '') setText(''); }, [filters.searchQuery]);   // cleared from outside (an empty-state suggestion)
  const all = CATEGORIES.every((c) => filters.categories.includes(c));
  return (
    <div className="flex flex-col gap-3">
      <label className="relative block">
        <span className="sr-only">Search deals, events and places</span>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><path d="M21 21l-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14z" /></svg>
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search deals, events and places"
          className="h-11 w-full appearance-none rounded-xl border border-white/10 bg-[#111827] pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden text-[15px] text-slate-100 placeholder:text-slate-500 focus:border-[#F2B45A] focus:outline-none focus:ring-2 focus:ring-[#F2B45A]/30" />
        {text && <button type="button" aria-label="Clear search" onClick={() => { setText(''); dispatch({ type: 'query', value: '' }); }}
          className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white">×</button>}
      </label>
      <div role="group" aria-label="Type" className="flex flex-wrap items-center gap-2">
        <span className="mr-1 w-[72px] flex-none text-xs font-semibold uppercase tracking-wider text-slate-500">Type</span>
        <button type="button" aria-pressed={all} onClick={() => dispatch({ type: 'allCategories' })}
          className={`${pillBase} ${all ? 'border-white/60 bg-white/10 text-white' : 'border-white/10 text-slate-300 hover:border-white/30'}`}>All</button>
        {CATEGORIES.map((c) => {
          const on = filters.categories.includes(c);
          return (
            <button key={c} type="button" aria-pressed={on} onClick={() => dispatch({ type: 'toggleCategory', value: c })}
              className={`${pillBase} ${on ? 'bg-white/[0.06] text-white' : 'border-white/10 text-slate-400 hover:border-white/30 hover:text-slate-200'}`}
              style={on ? { borderColor: CAT[c].color, boxShadow: `inset 0 0 0 1px ${CAT[c].color}55` } : undefined}>
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: on ? CAT[c].color : 'transparent', boxShadow: `inset 0 0 0 2px ${CAT[c].color}` }} />
              {CAT[c].label}{counts[c] != null && on && <span className="text-xs font-semibold tabular-nums text-slate-400">{counts[c]}</span>}
            </button>
          );
        })}
      </div>
      <Segment label="When" options={DATE_RANGES} value={filters.dateRange} onChange={(v) => dispatch({ type: 'dateRange', value: v })} />
      <Segment label="Distance" options={DISTANCES.map((d) => ({ id: d, label: Number.isFinite(d) ? `${d} mi` : 'Any' }))} value={filters.maxDistanceMiles} onChange={(v) => dispatch({ type: 'distance', value: v })} />
    </div>
  );
}

/* ===================== map pieces ===================== */
function PlaceMarker({ place, selected, onSelect, onClose }: { place: Place; selected: boolean; onSelect: (p: Place) => void; onClose: () => void }) {
  const [ref, marker] = useAdvancedMarkerRef();
  const n = place.items.length, color = CAT[place.category].color;
  return (
    <>
      <AdvancedMarker ref={ref} position={{ lat: place.lat, lng: place.lng }} title={`${CAT[place.category].one}: ${place.name}`} onClick={() => onSelect(place)} zIndex={selected ? 1000 : undefined}>
        <span className={`relative grid place-items-center rounded-full border-[3px] border-[#0e131f] shadow-lg transition-transform duration-150 motion-reduce:transition-none ${selected ? 'h-11 w-11 scale-110' : 'h-9 w-9 hover:scale-110'}`}
          style={{ background: place.approximate ? '#0e131f' : color, color: place.approximate ? color : '#0e131f', boxShadow: place.approximate ? `inset 0 0 0 3px ${color}` : undefined }}>
          <Glyph category={place.category} className="h-4 w-4" />
          {n > 1 && <span className="absolute -right-2 -top-2 min-w-[20px] rounded-full border-2 border-[#0e131f] bg-white px-1 text-center text-[11px] font-bold leading-4 text-[#0e131f]">{n}</span>}
          {selected && <span aria-hidden="true" className="absolute inset-[-8px] rounded-full motion-safe:animate-ping" style={{ boxShadow: `0 0 0 3px ${color}66` }} />}
        </span>
      </AdvancedMarker>
      {selected && marker && (
        <InfoWindow anchor={marker} onCloseClick={onClose} maxWidth={300} headerContent={<b className="text-[15px] text-slate-900">{place.name}</b>}>
          <div className="max-w-[270px] text-[13.5px] leading-snug text-slate-700">
            <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#7a5513]">{CAT[place.category].one}{n > 1 ? ` · ${n}` : ''}</p>
            {place.address && <p className="m-0 mt-1">{place.address}</p>}
            <ul className="m-0 mt-1.5 list-none space-y-1 p-0">
              {place.items.slice(0, 3).map((it) => (
                <li key={it.id}>{it.title !== place.name && <span className="font-semibold text-slate-900">{it.title}</span>}
                  {itemLine(place, it) && <span className={it.title !== place.name ? 'block text-slate-600' : 'block font-semibold text-slate-900'}>{itemLine(place, it)}</span>}</li>
              ))}
            </ul>
            {n > 3 && <p className="m-0 mt-1 text-slate-600">and {n - 3} more in the list</p>}
            <div className="mt-2 flex gap-3">
              {!place.approximate && <a href={directionsUrl(place)} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#1d4ed8] underline underline-offset-2">Directions ↗</a>}
              {n === 1 && place.items[0].url && <a href={place.items[0].url} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#1d4ed8] underline underline-offset-2">Details ↗</a>}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

/** Inside <APIProvider>: fits the campus view on load and on "Back to campus", and flies to a chosen place. */
function MapController({ mapId, campusBounds, home, fly }: { mapId: string; campusBounds: Bounds; home: number; fly: { place: Place; nonce: number } | null }) {
  const map = useMap(mapId);
  useEffect(() => { if (map) map.fitBounds(campusBounds, 24); }, [map, home, campusBounds]);
  useEffect(() => {
    if (!map || !fly) return;
    map.panTo({ lat: fly.place.lat, lng: fly.place.lng });
    if ((map.getZoom() ?? 0) < 16) map.setZoom(16);
  }, [map, fly]);
  return null;
}

/* ===================== side panel ===================== */
function EmptyState({ filters, onApply }: { filters: FilterState; onApply: (s: Suggestion) => void }) {
  const tips = suggestRelaxations(filters);
  const first = tips.filter((t) => t.group === 'time' || t.group === 'type'), area = tips.filter((t) => t.group === 'area'), search = tips.filter((t) => t.group === 'search');
  const row = (title: string, list: Suggestion[]) => list.length > 0 && (
    <div className="flex flex-col gap-2">
      <p className="m-0 text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</p>
      <div className="flex flex-wrap gap-2">{list.map((t) => (
        <button key={t.key} type="button" onClick={() => onApply(t)}
          className="min-h-9 rounded-full border border-[#F2B45A]/50 bg-[#F2B45A]/10 px-3.5 text-sm font-semibold text-[#F7CB86] hover:bg-[#F2B45A]/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2B45A]">{t.label}</button>))}
      </div>
    </div>);
  const what = [filters.categories.map((c) => CAT[c].label.toLowerCase()).join(' and '), filters.categories.includes('events') ? (DATE_RANGES.find((d) => d.id === filters.dateRange)?.label ?? '').toLowerCase() : '',
    Number.isFinite(filters.maxDistanceMiles) ? `within ${filters.maxDistanceMiles} mi` : '', filters.searchQuery.trim() ? `matching “${filters.searchQuery.trim()}”` : ''].filter(Boolean).join(', ');
  return (
    <div className="m-4 flex flex-col gap-4 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-5" role="status">
      <div><p className="m-0 text-base font-semibold text-slate-100">Nothing matches yet</p>
        <p className="m-0 mt-1 text-sm text-slate-400">No {what}. Widen the search:</p></div>
      {row('Try first', first)}
      {row('Then a wider area', area)}
      {row('Or', search)}
      {!tips.length && <p className="m-0 text-sm text-slate-400">Everything is already as wide as it goes here. Move the map to another part of the city, or try again later.</p>}
    </div>
  );
}

function PlaceCard({ place, campus, selected, onShow }: { place: Place; campus: CampusAnchor; selected: boolean; onShow: (p: Place) => void }) {
  const first = place.items[0], n = place.items.length, mi = milesBetween(campus.center, place);
  return (
    <li className={`flex gap-3 border-b border-white/[0.06] px-4 py-3.5 transition-colors ${selected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'}`}>
      <Badge category={place.category} />
      <div className="min-w-0 flex-1">
        <h3 className="m-0 truncate text-[15px] font-semibold text-slate-100">{n > 1 ? place.name : first.title}</h3>
        <p className="m-0 mt-0.5 text-[13.5px] leading-snug text-slate-400">
          {n > 1 ? `${n} ${place.category === 'events' ? 'events' : 'items'}${place.approximate ? ' · exact place not listed' : ''}` : [place.category === 'events' ? place.name : '', itemLine(place, first)].filter(Boolean).join(' · ')}
        </p>
        <p className="m-0 text-[13px] text-slate-500">{mi < 0.1 ? `On ${campus.short} campus` : `${mi.toFixed(1)} mi from ${campus.short}`}{place.address && n === 1 ? ` · ${place.address}` : ''}</p>
        <button type="button" onClick={() => onShow(place)} aria-label={`Show ${n > 1 ? place.name : first.title} on the map`}
          className="mt-1 text-[13.5px] font-semibold text-[#F2B45A] underline underline-offset-[3px] hover:text-[#f7c97f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2B45A]">Show on map</button>
      </div>
    </li>
  );
}

function SidePanel({ places, status, error, retry, selectedId, filters, campus, onShow, onApply }: {
  places: Place[]; status: Status; error: string; retry: () => void; selectedId: string | null; filters: FilterState; campus: CampusAnchor;
  onShow: (p: Place) => void; onApply: (s: Suggestion) => void;
}) {
  const itemCount = places.reduce((a, p) => a + p.items.length, 0);
  let body: ReactNode;
  if (!filters.categories.length) body = <p className="px-4 py-10 text-center text-sm text-slate-400">Pick at least one type to see places.</p>;
  else if (status === 'error' && !places.length) body = (
    <div className="px-4 py-10 text-center text-sm text-slate-300"><p className="m-0">{error}</p>
      <button type="button" onClick={retry} className="mt-3 min-h-10 rounded-full border border-white/20 px-5 font-semibold text-white hover:bg-white/10">Try again</button></div>);
  else if ((status === 'loading' || status === 'idle') && !places.length) body = (
    <ul className="m-0 list-none p-0" aria-hidden="true">{[0, 1, 2, 3].map((i) => (
      <li key={i} className="flex gap-3 border-b border-white/[0.06] px-4 py-3.5"><span className="h-10 w-10 animate-pulse rounded-full bg-white/10" /><span className="flex-1 space-y-2"><span className="block h-4 w-2/3 animate-pulse rounded bg-white/10" /><span className="block h-3 w-1/2 animate-pulse rounded bg-white/5" /></span></li>))}</ul>);
  else if (!places.length) body = <EmptyState filters={filters} onApply={onApply} />;
  else body = (
    <ul className="m-0 list-none p-0">
      {CATEGORIES.filter((c) => filters.categories.includes(c)).flatMap((c) => {
        const group = places.filter((p) => p.category === c).sort((a, b) => milesBetween(campus.center, a) - milesBetween(campus.center, b));
        if (!group.length) return [];
        return [
          <li key={`h-${c}`} className="sticky top-0 z-[1] flex items-center gap-2 border-b border-white/[0.06] bg-[#121a2a] px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-400">
            <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: CAT[c].color }} />{CAT[c].label} · {group.length}</li>,
          ...group.map((p) => <PlaceCard key={p.id} place={p} campus={campus} selected={p.id === selectedId} onShow={onShow} />),
        ];
      })}
    </ul>);
  return (
    <section aria-label="Places matching your filters" className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#111827]">
      <header className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-sm text-slate-400" role="status" aria-live="polite">
        <span><b className="tabular-nums text-slate-100">{itemCount}</b> {itemCount === 1 ? 'item' : 'items'} at <b className="tabular-nums text-slate-100">{places.length}</b> {places.length === 1 ? 'place' : 'places'}</span>
        {status === 'loading' && places.length > 0 && <span className="text-xs text-slate-500">Updating…</span>}
        {status === 'error' && places.length > 0 && <button type="button" onClick={retry} className="text-xs font-semibold text-[#F2B45A] underline">Couldn’t update. Retry</button>}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">{body}</div>
    </section>
  );
}

/* ===================== the view ===================== */
export interface CaravanMapViewProps {
  apiKey?: string;
  mapId?: string;
  endpoint?: string;
  campus?: CampusAnchor;
  initialFilters?: Partial<FilterState>;
}

export default function CaravanMapView({
  apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? '',
  mapId = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID',
  endpoint = '/api/places',
  campus = GEORGIA_TECH,
  initialFilters,
}: CaravanMapViewProps) {
  const cover = useMemo(() => coverageMiles(campus), [campus]);
  const defaultDistance = DISTANCES.find((d) => d >= cover) ?? Infinity;
  const [filters, dispatch] = useReducer(filtersReducer, { searchQuery: '', categories: [...CATEGORIES], dateRange: '2w', maxDistanceMiles: defaultDistance, ...initialFilters });
  // the home view: campus + all housing, or the distance circle when that is wider; refits when the distance changes
  const homeMiles = Number.isFinite(filters.maxDistanceMiles) ? Math.max(cover, filters.maxDistanceMiles) : cover;
  const campusBounds = useMemo(() => circleBounds(campus.center, homeMiles), [campus, homeMiles]);

  const [rawView, setRawView] = useState<Bounds | null>(null);
  const view = useDebouncedValue(rawView, 300);
  const url = buildPlacesUrl(endpoint, filters, campus, Number.isFinite(filters.maxDistanceMiles) ? null : view);
  const { places, status, error, retry } = usePlaces(url);

  const [selected, setSelected] = useState<Place | null>(null);
  const [fly, setFly] = useState<{ place: Place; nonce: number } | null>(null);
  const [home, setHome] = useState(0);
  const nonce = useRef(0);

  const onBoundsChanged = useCallback((e: MapCameraChangedEvent) => {
    const b = e.detail.bounds;
    setRawView((p) => (p && p.north === b.north && p.south === b.south && p.east === b.east && p.west === b.west ? p : { ...b }));
  }, []);
  const showOnMap = useCallback((p: Place) => { setSelected(p); setFly({ place: p, nonce: ++nonce.current }); }, []);
  const applySuggestion = useCallback((s: Suggestion) => dispatch({ type: 'patch', value: s.patch }), []);

  useEffect(() => {   // keep the open place in sync with fresh results; close it if its type is switched off
    setSelected((cur) => (!cur ? cur : !filters.categories.includes(cur.category) ? null : places.find((p) => p.id === cur.id) ?? cur));
  }, [places, filters.categories]);

  const counts = useMemo(() => { const c: Partial<Record<Category, number>> = {}; for (const p of places) c[p.category] = (c[p.category] ?? 0) + p.items.length; return c; }, [places]);
  const markers = selected && !places.some((p) => p.id === selected.id) ? [...places, selected] : places;

  if (!apiKey) {
    return <div className="rounded-2xl border border-white/10 bg-[#0e131f] p-6 text-slate-300">Google Maps isn’t set up: add <code className="text-[#F2B45A]">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> (a browser key restricted to this site and the Maps JavaScript API).</div>;
  }

  return (
    <APIProvider apiKey={apiKey} onError={(e) => console.error('Google Maps failed to load', e)}>
      <div className="flex flex-col gap-4 bg-[#0e131f] p-4 text-slate-100 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="m-0 text-2xl font-bold tracking-tight">Map</h1>
            <p className="m-0 mt-1 text-sm text-slate-400">Around {campus.short}: the starting view covers campus and all {campus.housing.length} campus housing locations.</p></div>
        </div>
        <FilterBar filters={filters} dispatch={dispatch} counts={counts} />
        <div className="grid gap-4 lg:h-[min(74vh,760px)] lg:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)]">
          <div className="relative h-[60vh] min-h-[360px] overflow-hidden rounded-2xl border border-white/10 lg:h-auto">
            <Map id="caravan-map" mapId={mapId} defaultCenter={campus.center} defaultZoom={15} colorScheme={ColorScheme.DARK}
              gestureHandling="cooperative" disableDefaultUI clickableIcons={false} onBoundsChanged={onBoundsChanged} className="h-full w-full">
              {Number.isFinite(filters.maxDistanceMiles) && (
                <Circle center={campus.center} radius={filters.maxDistanceMiles * 1609.344} clickable={false}
                  strokeColor="#F2B45A" strokeOpacity={0.55} strokeWeight={1.5} fillColor="#F2B45A" fillOpacity={0.04} />
              )}
              {markers.map((p) => <PlaceMarker key={p.id} place={p} selected={selected?.id === p.id} onSelect={setSelected} onClose={() => setSelected(null)} />)}
            </Map>
            <MapController mapId="caravan-map" campusBounds={campusBounds} home={home} fly={fly} />
            <button type="button" onClick={() => { setSelected(null); setHome((h) => h + 1); }}
              className="absolute right-3 top-3 min-h-9 rounded-full border border-white/15 bg-[#0e131f]/90 px-3.5 text-sm font-semibold text-slate-100 shadow-lg hover:bg-[#162033] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              Back to {campus.short}
            </button>
            {status === 'loading' && <span className="pointer-events-none absolute left-3 top-3 rounded-full border border-white/10 bg-[#0e131f]/90 px-3 py-1 text-xs text-slate-300">Loading places…</span>}
            <span className="pointer-events-none absolute bottom-8 left-3 rounded-full bg-[#0e131f]/85 px-2.5 py-1 text-xs text-slate-300">{distLabel(filters.maxDistanceMiles)} from {campus.short}</span>
          </div>
          <SidePanel places={places} status={status} error={error} retry={retry} selectedId={selected?.id ?? null} filters={filters} campus={campus} onShow={showOnMap} onApply={applySuggestion} />
        </div>
      </div>
    </APIProvider>
  );
}
