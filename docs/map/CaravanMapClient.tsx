'use client';
/**
 * CaravanMapClient: the Caravan Map, filtered entirely in the browser (Nov 11, 2026).
 * Next.js (App Router) client component · React 18 · TypeScript · Tailwind CSS 3 · @vis.gl/react-google-maps 1.10.
 * Self-contained: no /api/places. Pass your loaded items in, or it shows SAMPLE_ITEMS.
 *
 *   <CaravanMapClient />                                      Georgia Tech + sample data
 *   <CaravanMapClient items={myItems} campusId="emory" />     your data, another campus
 *
 * 1. SPATIAL SCOPE
 *    The map opens on the campus core (zoom ~15) and fits a circle that covers the campus focus zone:
 *      - Georgia Tech: at least 1.5 mi AND every residence hall / campus housing location in CAMPUSES (+0.15 mi margin)
 *      - other campuses: 1.5 mi around the campus anchor until their housing is mapped
 *    Students can pan and zoom across the metro area; "Back to campus" and every page load return to that view.
 * 2. FILTERS (stacked, pure client-side; filterItems() is a pure function)
 *    search   case-insensitive substring of title, description, tags, locationName
 *    types    multi-select: food deals, meeting places, events
 *    when     today | this week | next 2 weeks | this month | next 60 days   (events by date; deals by validity; places always)
 *    distance 0.5 | 1 | 1.5 | 2 mi | any, haversine from the campus anchor
 * 3. EMPTY STATE: suggestRelaxations() offers, in order, a longer time range (when events are on) or more types, then a
 *    wider distance, then clearing the search. One click applies it; the list and markers re-filter immediately.
 * 4. SYNC: the header reads "733 items within 1.5 mi". Hovering a card highlights its pin (pass panOnHover to also pan);
 *    "Show on map" pans/zooms to it and opens its InfoWindow. Items at the same spot share one pin with a count.
 *
 * Map ID: Advanced Markers need one; without NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID Google's DEMO_MAP_ID is used.
 */
import { useCallback, useDeferredValue, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import {
  APIProvider, AdvancedMarker, Circle, ColorScheme, InfoWindow, Map, useAdvancedMarkerRef, useMap,
} from '@vis.gl/react-google-maps';

/* =========================================================================================================
   1. Data shapes, campuses and sample data
   ========================================================================================================= */
export type Category = 'food_deals' | 'meeting_places' | 'events';
export const CATEGORIES: readonly Category[] = ['food_deals', 'meeting_places', 'events'] as const;

export interface LatLng { lat: number; lng: number }
export interface MapItem extends LatLng {
  id: string;
  category: Category;
  title: string;
  description?: string;
  tags?: string[];
  locationName: string;
  address?: string;
  startsAt?: string;     // ISO: events (required for them), timed deals
  endsAt?: string;       // ISO
  validUntil?: string;   // YYYY-MM-DD: deals
  url?: string;          // https only
}
export interface Campus { id: string; name: string; short: string; center: LatLng; housing: (LatLng & { name: string })[] }

/** Georgia Tech housing: OpenStreetMap (dormitory buildings + apartment-style halls), Nov 11, 2026. © OpenStreetMap contributors, ODbL. */
export const CAMPUSES: readonly Campus[] = [
  { id: 'gatech', name: 'Georgia Institute of Technology', short: 'Georgia Tech', center: { lat: 33.7756, lng: -84.3963 }, housing: [
    { name: "Armstrong Residence Hall", lat: 33.77916, lng: -84.40359 },
    { name: "Arthur Hanson Residence Hall", lat: 33.77420, lng: -84.39093 },
    { name: "Caldwell Residence Hall", lat: 33.77891, lng: -84.40442 },
    { name: "Center Street Apartments", lat: 33.78006, lng: -84.40206 },
    { name: "Clark Howell Residence Hall", lat: 33.77212, lng: -84.39098 },
    { name: "Donigan Dean Towers Residence Hall", lat: 33.77343, lng: -84.39099 },
    { name: "Eighth Street Apartments East", lat: 33.78016, lng: -84.40460 },
    { name: "Eighth Street Apartments South", lat: 33.77993, lng: -84.40513 },
    { name: "Eighth Street Apartments West", lat: 33.78016, lng: -84.40555 },
    { name: "Floyd Field Residence Hall", lat: 33.77421, lng: -84.39165 },
    { name: "Folk Residence Hall", lat: 33.77891, lng: -84.40485 },
    { name: "Fulmer Residence Hall", lat: 33.77863, lng: -84.40388 },
    { name: "George W. and Irene K. Woodruff Residence Hall North", lat: 33.77937, lng: -84.40656 },
    { name: "George W. and Irene K. Woodruff Residence Hall South", lat: 33.77885, lng: -84.40654 },
    { name: "Graduate Living Center", lat: 33.78201, lng: -84.39667 },
    { name: "Harold E. Montag Residence Hall", lat: 33.77786, lng: -84.40391 },
    { name: "Harris Residence Hall", lat: 33.77208, lng: -84.39165 },
    { name: "Harrison Residence Hall", lat: 33.77276, lng: -84.39101 },
    { name: "Hayes and Gray Houses", lat: 33.77485, lng: -84.39159 },
    { name: "Hefner Residence Hall", lat: 33.77915, lng: -84.40394 },
    { name: "Isaac Stiles Hopkins Residence Hall", lat: 33.77407, lng: -84.39129 },
    { name: "Jack C. Stein and Goldin Houses", lat: 33.77531, lng: -84.39159 },
    { name: "John M. Smith Residence Hall", lat: 33.77169, lng: -84.39126 },
    { name: "John Patrick Crecine Apartments", lat: 33.78011, lng: -84.40356 },
    { name: "Josiah Cloudman Residence Hall", lat: 33.77283, lng: -84.39161 },
    { name: "Julis L. Brown Residence Hall", lat: 33.77168, lng: -84.39182 },
    { name: "Kenneth Gordon Matheson Residence Hall", lat: 33.77452, lng: -84.39155 },
    { name: "Louise M. Fitten Hall", lat: 33.77823, lng: -84.40372 },
    { name: "Nelson-Shell Residence Hall", lat: 33.77814, lng: -84.40542 },
    { name: "North Avenue Apartments East", lat: 33.76948, lng: -84.39094 },
    { name: "North Avenue Apartments North", lat: 33.77063, lng: -84.39121 },
    { name: "North Avenue Apartments South", lat: 33.76944, lng: -84.39155 },
    { name: "North Avenue Apartments West", lat: 33.77058, lng: -84.39184 },
    { name: "Perry Residence Hall", lat: 33.77449, lng: -84.39105 },
    { name: "Tenth and Home", lat: 33.78244, lng: -84.39591 },
    { name: "William H. Glenn Residence Hall", lat: 33.77342, lng: -84.39161 },
    { name: "William R. and Jeanette S. Maulding Residence Hall", lat: 33.77698, lng: -84.40554 },
    { name: "Y. Frank Freeman Residence Hall", lat: 33.77756, lng: -84.40393 },
    { name: "Zbar Residence Hall", lat: 33.77751, lng: -84.40480 },
  ] },
  { id: 'emory', name: 'Emory University', short: 'Emory', center: { lat: 33.79067, lng: -84.32443 }, housing: [] },
  { id: 'gsu', name: 'Georgia State University', short: 'Georgia State', center: { lat: 33.75359, lng: -84.38542 }, housing: [] },
];

const day = 864e5;
const at = (days: number, hour: number, min = 0) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, min, 0, 0); return d.toISOString(); };
const ymd = (days: number) => { const d = new Date(Date.now() + days * day); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/**
 * SAMPLE_ITEMS: placeholder data in the real shape, around Georgia Tech. Deals and places use real Midtown / campus
 * locations; event dates are relative to today so every time filter has something to show. Replace with your feed.
 */
export const SAMPLE_ITEMS: MapItem[] = [
  { id: 'd1', category: 'food_deals', title: 'Save 15%', description: 'Show the app offer at checkout.', tags: ['burritos', 'mexican'], locationName: 'Bro-Ritos', address: '756 West Peachtree St NW', lat: 33.7755, lng: -84.38768 },
  { id: 'd2', category: 'food_deals', title: '10% off teas, dim sum and more', tags: ['boba', 'dim sum', 'tea'], locationName: 'Queen Tea', address: '770 Juniper St NE', lat: 33.7757, lng: -84.38309 },
  { id: 'd3', category: 'food_deals', title: '15% off your meal', tags: ['american', 'dinner'], locationName: 'The Ponce Room Bar & Kitchen', address: '640 Peachtree St NE', lat: 33.77192, lng: -84.38539, validUntil: ymd(20) },
  { id: 'd4', category: 'food_deals', title: '10% off beverages', tags: ['coffee'], locationName: 'Land of a Thousand Hills Coffee & Social', address: '1140 Spring St NW', lat: 33.78569, lng: -84.39013 },
  { id: 'd5', category: 'food_deals', title: 'Save 15%', description: 'Tacos and margaritas in Midtown.', tags: ['tacos', 'mexican'], locationName: "Emilio's Tacos + Tequila", address: '1105 West Peachtree St', lat: 33.78494, lng: -84.3876 },
  { id: 'd6', category: 'food_deals', title: '10% off steak and sushi', tags: ['sushi', 'steak'], locationName: 'Ashland', address: '1065 Peachtree St NE', lat: 33.7833, lng: -84.38334, validUntil: ymd(5) },
  { id: 'd7', category: 'food_deals', title: '10% off smoothies or food', tags: ['smoothies'], locationName: 'Boozie Smoothies', address: '27 12th St NW', lat: 33.78458, lng: -84.38837 },
  { id: 'p1', category: 'meeting_places', title: 'Tech Green', description: 'The big lawn in the middle of campus.', tags: ['outdoors'], locationName: 'Tech Green', lat: 33.7748, lng: -84.3972 },
  { id: 'p2', category: 'meeting_places', title: 'Clough Commons (CULC)', description: 'Open study tables, easy to find.', tags: ['study'], locationName: 'Clough Commons', lat: 33.7746, lng: -84.3964 },
  { id: 'p3', category: 'meeting_places', title: 'John Lewis Student Center', description: 'Lounges and a food court.', tags: ['student centre'], locationName: 'John Lewis Student Center', lat: 33.7739, lng: -84.3988 },
  { id: 'p4', category: 'meeting_places', title: 'Price Gilbert Library', description: 'Quiet floors and group rooms.', tags: ['study', 'library'], locationName: 'Price Gilbert Library', lat: 33.7743, lng: -84.3955 },
  { id: 'p5', category: 'meeting_places', title: 'Tech Square cafes', description: 'Coffee and food on 5th Street.', tags: ['cafe'], locationName: 'Tech Square', lat: 33.7768, lng: -84.3893 },
  { id: 'e1', category: 'events', title: 'International Coffee Hour', tags: ['social', 'international'], locationName: 'John Lewis Student Center', lat: 33.7739, lng: -84.3988, startsAt: new Date(Date.now() - 30 * 6e4).toISOString(), endsAt: new Date(Date.now() + 3 * 36e5).toISOString() },   // always "on now"
  { id: 'e2', category: 'events', title: 'Resume Review Drop-ins', tags: ['careers'], locationName: 'Bill Moore Student Success Center', lat: 33.7727, lng: -84.393, startsAt: at(2, 13) },
  { id: 'e3', category: 'events', title: 'Diwali Night Market', tags: ['culture', 'food'], locationName: 'Tech Green', lat: 33.7748, lng: -84.3972, startsAt: at(5, 18) },
  { id: 'e4', category: 'events', title: 'OPT and CPT Q&A with ISSS', tags: ['visa', 'opt', 'cpt'], locationName: 'Clough Commons', lat: 33.7746, lng: -84.3964, startsAt: at(9, 12) },
  { id: 'e5', category: 'events', title: 'Hackathon kickoff', tags: ['tech', 'coding'], locationName: 'Klaus Advanced Computing Building', lat: 33.77713, lng: -84.39622, startsAt: at(12, 18) },
  { id: 'e6', category: 'events', title: 'Thanksgiving potluck for students staying on campus', tags: ['food', 'holiday'], locationName: 'Price Gilbert Library', lat: 33.7743, lng: -84.3955, startsAt: at(16, 17) },
  { id: 'e7', category: 'events', title: 'Piedmont Park winter run', tags: ['sports', 'outdoors'], locationName: 'Piedmont Park', lat: 33.78523, lng: -84.37325, startsAt: at(24, 8) },
  { id: 'e8', category: 'events', title: 'Spring housing info session', tags: ['housing'], locationName: 'North Avenue Apartments', lat: 33.7703, lng: -84.39138, startsAt: at(40, 18) },
];

/* =========================================================================================================
   2. Geometry
   ========================================================================================================= */
const EARTH_MI = 3958.8;
export function haversineMiles(a: LatLng, b: LatLng): number {
  const r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2;
  return 2 * EARTH_MI * Math.asin(Math.sqrt(h));
}
export const DEFAULT_RADIUS_MI = 1.5;
/** The campus focus zone: 1.5 mi, widened so every listed housing location is inside (+0.15 mi). */
export function focusRadiusMiles(c: Campus): number {
  const far = c.housing.reduce((m, h) => Math.max(m, haversineMiles(c.center, h)), 0);
  return c.housing.length ? Math.max(DEFAULT_RADIUS_MI, far + 0.15) : DEFAULT_RADIUS_MI;
}
export function circleBounds(c: LatLng, miles: number) {
  const dLat = (miles / EARTH_MI) * (180 / Math.PI), dLng = dLat / Math.cos((c.lat * Math.PI) / 180);
  return { north: c.lat + dLat, south: c.lat - dLat, east: c.lng + dLng, west: c.lng - dLng };
}

/* =========================================================================================================
   3. Filters (pure) and state hooks
   ========================================================================================================= */
export type DateRange = 'today' | 'week' | '2w' | 'month' | '60d';
export const DATE_RANGES: readonly { id: DateRange; label: string; days: number }[] = [
  { id: 'today', label: 'Today', days: 0 }, { id: 'week', label: 'This Week', days: 7 }, { id: '2w', label: 'Next 2 Weeks', days: 14 },
  { id: 'month', label: 'This Month', days: 31 }, { id: '60d', label: 'Next 60 Days', days: 60 }];
export const DISTANCES: readonly number[] = [0.5, 1, 1.5, 2, Infinity];
export interface FilterState { searchQuery: string; categories: Category[]; dateRange: DateRange; maxDistanceMiles: number }

export function rangeEnd(r: DateRange, now = new Date()): number {
  if (r === 'today') { const d = new Date(now); d.setHours(23, 59, 59, 999); return +d; }
  return +now + (DATE_RANGES.find((x) => x.id === r)?.days ?? 14) * day;
}
/** Events: happening inside the window (ongoing ones count). Deals: still valid when the window starts. Places: always. */
function inWindow(it: MapItem, now: number, end: number): boolean {
  if (it.category === 'events') {
    const s = Date.parse(it.startsAt ?? ''), e = it.endsAt ? Date.parse(it.endsAt) : s + 2 * 36e5;
    return Number.isFinite(s) && e >= now && s <= end;
  }
  if (it.category === 'food_deals') {
    if (it.validUntil && Date.parse(it.validUntil + 'T23:59:59') < now) return false;
    if (it.startsAt && Date.parse(it.startsAt) > end) return false;
  }
  return true;
}
const haystack = (it: MapItem) => [it.title, it.description, it.locationName, ...(it.tags ?? [])].filter(Boolean).join(' ').toLowerCase();

export interface Filtered { item: MapItem; miles: number }
/** The whole pipeline in one pure function: search ∩ type ∩ time ∩ distance. */
export function filterItems(items: readonly MapItem[], f: FilterState, campus: Campus, now = Date.now()): Filtered[] {
  const q = f.searchQuery.trim().toLowerCase(), end = rangeEnd(f.dateRange, new Date(now));
  const out: Filtered[] = [];
  for (const item of items) {
    if (!f.categories.includes(item.category)) continue;
    if (!inWindow(item, now, end)) continue;
    const miles = haversineMiles(campus.center, item);
    if (miles > f.maxDistanceMiles) continue;
    if (q && !haystack(item).includes(q)) continue;
    out.push({ item, miles });
  }
  return out.sort((a, b) => CATEGORIES.indexOf(a.item.category) - CATEGORIES.indexOf(b.item.category)
    || (a.item.startsAt && b.item.startsAt ? Date.parse(a.item.startsAt) - Date.parse(b.item.startsAt) : a.miles - b.miles));
}

export interface Suggestion { key: string; label: string; priority: 1 | 2 | 3; patch: Partial<FilterState> }
const TYPE: Record<Category, { label: string; one: string; color: string; glyph: string }> = {
  food_deals: { label: 'Food Deals', one: 'Food deal', color: '#F2B45A', glyph: 'M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7' },
  meeting_places: { label: 'Meeting Places', one: 'Meeting place', color: '#93B4F8', glyph: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' },
  events: { label: 'Events', one: 'Event', color: '#A7C8BC', glyph: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z' },
};
/** Strict order: 1) longer time (if events are on) or more types, 2) wider distance, 3) clear the search. */
export function suggestRelaxations(f: FilterState): Suggestion[] {
  const out: Suggestion[] = [];
  if (f.categories.includes('events')) {
    const i = DATE_RANGES.findIndex((d) => d.id === f.dateRange);
    DATE_RANGES.slice(i + 1, i + 3).forEach((d) => out.push({ key: `t-${d.id}`, priority: 1, label: `Show ${d.label}`, patch: { dateRange: d.id } }));
  }
  CATEGORIES.filter((c) => !f.categories.includes(c)).forEach((c) => out.push({ key: `c-${c}`, priority: 1, label: `Add ${TYPE[c].label}`, patch: { categories: CATEGORIES.filter((x) => x === c || f.categories.includes(x)) } }));
  const j = DISTANCES.indexOf(f.maxDistanceMiles);
  DISTANCES.slice(j + 1, j + 3).forEach((d) => out.push({ key: `d-${d}`, priority: 2, label: Number.isFinite(d) ? `Expand search to ${d} ${d === 1 ? 'mile' : 'miles'}` : 'Search any distance', patch: { maxDistanceMiles: d } }));
  if (f.searchQuery.trim()) out.push({ key: 'q', priority: 3, label: `Clear “${f.searchQuery.trim().slice(0, 24)}”`, patch: { searchQuery: '' } });
  return out;
}

type Action = { type: 'set'; patch: Partial<FilterState> } | { type: 'toggle'; category: Category } | { type: 'all' };
function reducer(s: FilterState, a: Action): FilterState {
  if (a.type === 'all') return { ...s, categories: [...CATEGORIES] };
  if (a.type === 'toggle') return { ...s, categories: s.categories.includes(a.category) ? s.categories.filter((c) => c !== a.category) : CATEGORIES.filter((c) => c === a.category || s.categories.includes(c)) };
  return { ...s, ...a.patch };
}
/** All filter state and its actions. The default distance is the smallest preset that covers the campus focus zone. */
export function useMapFilters(campus: Campus, initial?: Partial<FilterState>) {
  const focus = focusRadiusMiles(campus);
  const [filters, dispatch] = useReducer(reducer, { searchQuery: '', categories: [...CATEGORIES], dateRange: '2w', maxDistanceMiles: DISTANCES.find((d) => d >= focus) ?? Infinity, ...initial });
  return {
    filters, focus,
    setSearch: useCallback((searchQuery: string) => dispatch({ type: 'set', patch: { searchQuery } }), []),
    toggleCategory: useCallback((category: Category) => dispatch({ type: 'toggle', category }), []),
    selectAll: useCallback(() => dispatch({ type: 'all' }), []),
    setDateRange: useCallback((dateRange: DateRange) => dispatch({ type: 'set', patch: { dateRange } }), []),
    setDistance: useCallback((maxDistanceMiles: number) => dispatch({ type: 'set', patch: { maxDistanceMiles } }), []),
    apply: useCallback((patch: Partial<FilterState>) => dispatch({ type: 'set', patch }), []),
  };
}
/** Filtered results. The search text is deferred so typing stays smooth on large datasets. */
export function useFilteredItems(items: readonly MapItem[], filters: FilterState, campus: Campus) {
  const q = useDeferredValue(filters.searchQuery);
  return useMemo(() => filterItems(items, { ...filters, searchQuery: q }, campus), [items, filters, q, campus]);
}

/* =========================================================================================================
   4. UI
   ========================================================================================================= */
interface Pin { key: string; category: Category; lat: number; lng: number; locationName: string; address?: string; items: MapItem[] }
/** Items at the same spot (same type, ~1 m) share one pin with a count. */
function toPins(rows: Filtered[]): Pin[] {
  const by = new globalThis.Map<string, Pin>();
  for (const { item } of rows) {
    const key = `${item.category}:${item.lat.toFixed(5)},${item.lng.toFixed(5)}`;
    const p = by.get(key) ?? { key, category: item.category, lat: item.lat, lng: item.lng, locationName: item.locationName, address: item.address, items: [] };
    p.items.push(item); by.set(key, p);
  }
  return [...by.values()];
}
const pinKeyOf = (it: MapItem) => `${it.category}:${it.lat.toFixed(5)},${it.lng.toFixed(5)}`;
const fmtWhen = (it: MapItem) => {
  if (it.category === 'events' && it.startsAt) {
    const s = new Date(it.startsAt);
    return s.getTime() < Date.now() && it.endsAt ? `On now, until ${new Date(it.endsAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
      : s.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  if (it.validUntil) return `Valid until ${new Date(it.validUntil + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  return '';
};
const directionsUrl = (p: LatLng) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
const safeUrl = (u?: string) => (u && /^https:\/\//.test(u) ? u : undefined);

function Glyph({ category, className = 'h-4 w-4' }: { category: Category; className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}><path d={TYPE[category].glyph} /></svg>;
}
const pillBase = 'inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
const onPill = 'border-[#F2B45A] bg-[#F2B45A]/10 text-white', offPill = 'border-white/10 text-slate-400 hover:border-white/30 hover:text-slate-200';
function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2"><span className="w-full flex-none text-xs font-semibold uppercase tracking-wider text-slate-500 sm:w-[76px]">{label}</span>{children}</div>;
}

function PinMarker({ pin, active, open, onOpen, onClose }: { pin: Pin; active: boolean; open: boolean; onOpen: () => void; onClose: () => void }) {
  const [ref, marker] = useAdvancedMarkerRef();
  const t = TYPE[pin.category], n = pin.items.length;
  return (
    <>
      <AdvancedMarker ref={ref} position={pin} title={`${t.one}: ${pin.locationName}`} onClick={onOpen} zIndex={active ? 1000 : undefined}>
        <span className={`relative grid place-items-center rounded-full border-[3px] border-[#0e131f] text-[#0e131f] shadow-lg transition-transform duration-150 motion-reduce:transition-none ${active ? 'h-11 w-11 scale-110' : 'h-9 w-9 hover:scale-110'}`} style={{ background: t.color }}>
          <Glyph category={pin.category} />
          {n > 1 && <span className="absolute -right-2 -top-2 min-w-[20px] rounded-full border-2 border-[#0e131f] bg-white px-1 text-center text-[11px] font-bold leading-4">{n}</span>}
          {active && <span aria-hidden="true" className="absolute inset-[-8px] rounded-full motion-safe:animate-ping" style={{ boxShadow: `0 0 0 3px ${t.color}66` }} />}
        </span>
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={onClose} maxWidth={300} headerContent={<b className="text-[15px] text-slate-900">{pin.locationName}</b>}>
          <div className="max-w-[270px] text-[13.5px] leading-snug text-slate-700">
            <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#7a5513]">{t.one}{n > 1 ? ` · ${n}` : ''}</p>
            {pin.address && <p className="m-0 mt-1">{pin.address}</p>}
            <ul className="m-0 mt-1.5 list-none space-y-1 p-0">
              {pin.items.slice(0, 3).map((it) => <li key={it.id}><span className="font-semibold text-slate-900">{it.title}</span>{fmtWhen(it) && <span className="block text-slate-600">{fmtWhen(it)}</span>}</li>)}
            </ul>
            {n > 3 && <p className="m-0 mt-1 text-slate-600">and {n - 3} more in the list</p>}
            <div className="mt-2 flex gap-3">
              <a href={directionsUrl(pin)} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#1d4ed8] underline underline-offset-2">Directions ↗</a>
              {n === 1 && safeUrl(pin.items[0].url) && <a href={safeUrl(pin.items[0].url)} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#1d4ed8] underline underline-offset-2">Details ↗</a>}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

/** Inside <APIProvider>: campus view on load / reset / distance change, and pans to a chosen pin. */
function Camera({ id, home, homeKey, target }: { id: string; home: ReturnType<typeof circleBounds>; homeKey: string; target: { pin: Pin; zoom: boolean; n: number } | null }) {
  const map = useMap(id);
  useEffect(() => { if (map) map.fitBounds(home, 24); }, [map, homeKey]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!map || !target) return;
    map.panTo(target.pin);
    if (target.zoom && (map.getZoom() ?? 0) < 16) map.setZoom(16);
  }, [map, target]);
  return null;
}

function EmptyState({ filters, onApply }: { filters: FilterState; onApply: (p: Partial<FilterState>) => void }) {
  const tips = suggestRelaxations(filters);
  const what = [filters.categories.map((c) => TYPE[c].label.toLowerCase()).join(' or '), filters.categories.includes('events') ? DATE_RANGES.find((d) => d.id === filters.dateRange)?.label.toLowerCase() : '',
    Number.isFinite(filters.maxDistanceMiles) ? `within ${filters.maxDistanceMiles} mi` : '', filters.searchQuery.trim() ? `matching “${filters.searchQuery.trim()}”` : ''].filter(Boolean).join(', ');
  const group = (p: 1 | 2 | 3, title: string) => {
    const list = tips.filter((t) => t.priority === p);
    return list.length > 0 && (
      <div className="flex flex-col gap-2"><p className="m-0 text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</p>
        <div className="flex flex-wrap gap-2">{list.map((t) => (
          <button key={t.key} type="button" onClick={() => onApply(t.patch)}
            className="min-h-9 rounded-full border border-[#F2B45A]/50 bg-[#F2B45A]/10 px-3.5 text-sm font-semibold text-[#F7CB86] hover:bg-[#F2B45A]/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2B45A]">{t.label}</button>))}</div></div>);
  };
  return (
    <div role="status" className="m-4 flex flex-col gap-4 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-5">
      <div><p className="m-0 text-base font-semibold text-slate-100">Nothing matches yet</p><p className="m-0 mt-1 text-sm text-slate-400">No {what}.{tips.length ? ' Widen the search:' : ''}</p></div>
      {group(1, 'Try first')}{group(2, 'Then a wider area')}{group(3, 'Or')}
      {!tips.length && <p className="m-0 text-sm text-slate-400">Everything is already as wide as it goes. Try another campus.</p>}
    </div>
  );
}

/* =========================================================================================================
   5. The component
   ========================================================================================================= */
export interface CaravanMapClientProps {
  items?: readonly MapItem[];
  campusId?: string;
  campuses?: readonly Campus[];
  apiKey?: string;
  mapId?: string;
  panOnHover?: boolean;
}

export default function CaravanMapClient({
  items = SAMPLE_ITEMS, campusId = 'gatech', campuses = CAMPUSES,
  apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? '', mapId = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID', panOnHover = false,
}: CaravanMapClientProps) {
  const [cid, setCid] = useState(campusId);
  const campus = campuses.find((c) => c.id === cid) ?? campuses[0];
  return <MapView key={campus.id} items={items} sample={items === SAMPLE_ITEMS} campus={campus} campuses={campuses} onCampus={setCid} apiKey={apiKey} mapId={mapId} panOnHover={panOnHover} />;
}

function MapView({ items, sample, campus, campuses, onCampus, apiKey, mapId, panOnHover }: { items: readonly MapItem[]; sample: boolean; campus: Campus; campuses: readonly Campus[]; onCampus: (id: string) => void; apiKey: string; mapId: string; panOnHover: boolean }) {
  const { filters, focus, setSearch, toggleCategory, selectAll, setDateRange, setDistance, apply } = useMapFilters(campus);
  const rows = useFilteredItems(items, filters, campus);
  const pins = useMemo(() => toPins(rows), [rows]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const [target, setTarget] = useState<{ pin: Pin; zoom: boolean; n: number } | null>(null);
  const [resetN, setResetN] = useState(0);
  const n = useRef(0);

  const homeMiles = Number.isFinite(filters.maxDistanceMiles) ? Math.max(focus, filters.maxDistanceMiles) : focus;
  const home = useMemo(() => circleBounds(campus.center, homeMiles), [campus, homeMiles]);
  useEffect(() => { if (openKey && !pins.some((p) => p.key === openKey)) setOpenKey(null); }, [pins, openKey]);

  const showOnMap = (it: MapItem) => { const pin = pins.find((p) => p.key === pinKeyOf(it)); if (!pin) return; setOpenKey(pin.key); setTarget({ pin, zoom: true, n: ++n.current }); };
  const hover = (it: MapItem | null) => {
    const key = it ? pinKeyOf(it) : null; setHoverKey(key);
    if (panOnHover && key) { const pin = pins.find((p) => p.key === key); if (pin) setTarget({ pin, zoom: false, n: ++n.current }); }
  };
  const counts = useMemo(() => { const c: Partial<Record<Category, number>> = {}; rows.forEach(({ item }) => { c[item.category] = (c[item.category] ?? 0) + 1; }); return c; }, [rows]);
  const all = CATEGORIES.every((c) => filters.categories.includes(c));
  const within = Number.isFinite(filters.maxDistanceMiles) ? `within ${filters.maxDistanceMiles} mi` : 'at any distance';

  if (!apiKey) return <div className="rounded-2xl border border-white/10 bg-[#0e131f] p-6 text-slate-300">Google Maps isn’t set up: add <code className="text-[#F2B45A]">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> (a browser key restricted to this site and the Maps JavaScript API).</div>;

  return (
    <APIProvider apiKey={apiKey} onError={(e) => console.error('Google Maps failed to load', e)}>
      <div className="flex flex-col gap-4 bg-[#0e131f] p-4 text-slate-100 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="m-0 text-2xl font-bold tracking-tight">Map</h1>
            <p className="m-0 mt-1 text-sm text-slate-400">
              {campus.housing.length ? `Around ${campus.short}: the starting view covers campus and all ${campus.housing.length} campus housing locations.` : `Around ${campus.short}: the starting view covers ${DEFAULT_RADIUS_MI} mi around campus.`}
            </p>
          </div>
          {campuses.length > 1 && (
            <label className="flex items-center gap-2 text-sm text-slate-400">Campus
              <select value={campus.id} onChange={(e) => onCampus(e.target.value)} className="h-10 rounded-xl border border-white/10 bg-[#111827] px-3 text-slate-100 focus:border-[#F2B45A] focus:outline-none">
                {campuses.map((c) => <option key={c.id} value={c.id}>{c.short}</option>)}
              </select>
            </label>
          )}
        </div>

        <label className="relative block">
          <span className="sr-only">Search deals, events and places</span>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><path d="M21 21l-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14z" /></svg>
          <input type="search" value={filters.searchQuery} onChange={(e) => setSearch(e.target.value)} placeholder="Search deals, events and places"
            className="h-11 w-full appearance-none rounded-xl border border-white/10 bg-[#111827] pl-10 pr-10 text-[15px] text-slate-100 placeholder:text-slate-500 focus:border-[#F2B45A] focus:outline-none focus:ring-2 focus:ring-[#F2B45A]/30 [&::-webkit-search-cancel-button]:hidden" />
          {filters.searchQuery && <button type="button" aria-label="Clear search" onClick={() => setSearch('')} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white">×</button>}
        </label>

        <div className="flex flex-col gap-3">
          <Row label="Type">
            <button type="button" aria-pressed={all} onClick={selectAll} className={`${pillBase} ${all ? 'border-white/60 bg-white/10 text-white' : offPill}`}>All</button>
            {CATEGORIES.map((c) => {
              const on = filters.categories.includes(c);
              return (
                <button key={c} type="button" aria-pressed={on} onClick={() => toggleCategory(c)} className={`${pillBase} ${on ? 'bg-white/[0.06] text-white' : offPill}`}
                  style={on ? { borderColor: TYPE[c].color, boxShadow: `inset 0 0 0 1px ${TYPE[c].color}55` } : undefined}>
                  <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: on ? TYPE[c].color : 'transparent', boxShadow: `inset 0 0 0 2px ${TYPE[c].color}` }} />
                  {TYPE[c].label}{on && <span className="text-xs font-semibold tabular-nums text-slate-400">{counts[c] ?? 0}</span>}
                </button>
              );
            })}
          </Row>
          <Row label="When">{DATE_RANGES.map((d) => <button key={d.id} type="button" aria-pressed={filters.dateRange === d.id} onClick={() => setDateRange(d.id)} className={`${pillBase} ${filters.dateRange === d.id ? onPill : offPill}`}>{d.label}</button>)}</Row>
          <Row label="Distance">{DISTANCES.map((d) => <button key={d} type="button" aria-pressed={filters.maxDistanceMiles === d} onClick={() => setDistance(d)} className={`${pillBase} ${filters.maxDistanceMiles === d ? onPill : offPill}`}>{Number.isFinite(d) ? `${d} mi` : 'Any'}</button>)}</Row>
        </div>

        <div className="grid gap-4 lg:h-[min(74vh,760px)] lg:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)]">
          <div className="relative h-[60vh] min-h-[360px] overflow-hidden rounded-2xl border border-white/10 lg:h-auto">
            <Map id="caravan-map" mapId={mapId} defaultCenter={campus.center} defaultZoom={15} colorScheme={ColorScheme.DARK}
              gestureHandling="cooperative" disableDefaultUI clickableIcons={false} className="h-full w-full">
              {Number.isFinite(filters.maxDistanceMiles) && (
                <Circle center={campus.center} radius={filters.maxDistanceMiles * 1609.344} clickable={false} strokeColor="#F2B45A" strokeOpacity={0.55} strokeWeight={1.5} fillColor="#F2B45A" fillOpacity={0.04} />
              )}
              {pins.map((p) => <PinMarker key={p.key} pin={p} active={p.key === openKey || p.key === hoverKey} open={p.key === openKey}
                onOpen={() => { setOpenKey(p.key); setTarget({ pin: p, zoom: false, n: ++n.current }); }} onClose={() => setOpenKey(null)} />)}
            </Map>
            <Camera id="caravan-map" home={home} homeKey={`${campus.id}:${homeMiles}:${resetN}`} target={target} />
            <button type="button" onClick={() => { setOpenKey(null); setResetN((x) => x + 1); }}
              className="absolute right-3 top-3 min-h-9 rounded-full border border-white/15 bg-[#0e131f]/90 px-3.5 text-sm font-semibold text-slate-100 shadow-lg hover:bg-[#162033] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Back to {campus.short}</button>
          </div>

          <section aria-label="Results" className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#111827]">
            <header role="status" aria-live="polite" className="border-b border-white/10 px-4 py-3 text-sm text-slate-400">
              <b className="tabular-nums text-slate-100">{rows.length}</b> {rows.length === 1 ? 'item' : 'items'} {within}
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {!filters.categories.length ? <p className="px-4 py-10 text-center text-sm text-slate-400">Pick at least one type to see places.</p>
                : !rows.length ? <EmptyState filters={filters} onApply={apply} />
                : (
                  <ul className="m-0 list-none p-0">
                    {rows.map(({ item, miles }, i) => {
                      const head = i === 0 || rows[i - 1].item.category !== item.category, t = TYPE[item.category], k = pinKeyOf(item);
                      return [
                        head && <li key={`h-${item.category}`} className="sticky top-0 z-[1] flex items-center gap-2 border-b border-white/[0.06] bg-[#121a2a] px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                          <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: t.color }} />{t.label} · {counts[item.category]}</li>,
                        <li key={item.id} onMouseEnter={() => hover(item)} onMouseLeave={() => hover(null)}
                          className={`flex gap-3 border-b border-white/[0.06] px-4 py-3.5 transition-colors ${k === openKey || k === hoverKey ? 'bg-white/[0.06]' : ''}`}>
                          <span aria-hidden="true" className="grid h-10 w-10 flex-none place-items-center rounded-full text-[#0e131f]" style={{ background: t.color }}><Glyph category={item.category} className="h-[18px] w-[18px]" /></span>
                          <div className="min-w-0 flex-1">
                            <h3 className="m-0 truncate text-[15px] font-semibold text-slate-100">{item.category === 'food_deals' ? item.locationName : item.title}</h3>
                            <p className="m-0 mt-0.5 text-[13.5px] leading-snug text-slate-400">{[item.category === 'food_deals' ? item.title : item.category === 'events' ? item.locationName : item.description, fmtWhen(item)].filter(Boolean).join(' · ')}</p>
                            <p className="m-0 text-[13px] text-slate-500">{miles < 0.1 ? `On ${campus.short} campus` : `${miles.toFixed(1)} mi from ${campus.short}`}</p>
                            <button type="button" onClick={() => showOnMap(item)} onFocus={() => hover(item)} onBlur={() => hover(null)} aria-label={`Show ${item.title} on the map`}
                              className="mt-1 text-[13.5px] font-semibold text-[#F2B45A] underline underline-offset-[3px] hover:text-[#f7c97f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2B45A]">Show on map</button>
                          </div>
                        </li>,
                      ];
                    })}
                  </ul>
                )}
            </div>
          </section>
        </div>
        <p className="m-0 text-xs text-slate-500">{sample ? 'Sample data until your feed is connected. ' : ''}Distances are straight-line from the centre of {campus.short}.</p>
      </div>
    </APIProvider>
  );
}
