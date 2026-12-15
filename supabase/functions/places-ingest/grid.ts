/**
 * The search grid for one area (Dec 16, 2026). Pure code, no network: the collector, the dry run and the tests share it.
 *
 * An area is a circle: its anchor point and a radius (2.5 miles = 4,023.36 m). Google's Text Search (New) takes a hard
 * rectangle limit (locationRestriction) and returns at most 60 places per query (3 pages of 20), so the circle is covered
 * with square cells, and a cell that comes back full is split into four smaller ones until it isn't (or gets tiny).
 */
export interface LL { lat: number; lng: number }
export interface Cell { s: number; w: number; n: number; e: number; size: number; depth: number }

export const MILES_2_5 = 4023.36;
export const START_CELL_M = 1600;   // first cells about 1 mile across
export const MIN_CELL_M = 200;      // a cell this small is never split again
export const PAGE = 20, MAX_PAGES = 3, FULL = PAGE * MAX_PAGES;

const R = 6371008.8, rad = (d: number) => d * Math.PI / 180;
const latM = 111320;                                   // metres per degree of latitude (close enough at city scale)
const lngM = (lat: number) => 111320 * Math.cos(rad(lat));

/** Great-circle distance in metres. */
export function meters(a: LL, b: LL): number {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Distance from a point to the nearest point of a cell (0 when inside). */
export function toCell(p: LL, c: Cell): number {
  return meters(p, { lat: Math.min(Math.max(p.lat, c.s), c.n), lng: Math.min(Math.max(p.lng, c.w), c.e) });
}

/** Square cells of `size` metres covering the circle; cells that don't touch the circle are left out. */
export function planCells(center: LL, radius = MILES_2_5, size = START_CELL_M): Cell[] {
  // An odd count puts the anchor in the middle of the first cell (the one the single test request searches).
  const n0 = Math.ceil((2 * radius) / size), n = n0 % 2 ? n0 : n0 + 1, half = (n * size) / 2;
  const dLat = size / latM, dLng = size / lngM(center.lat);
  const s0 = center.lat - half / latM, w0 = center.lng - half / lngM(center.lat);
  const out: Cell[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const c: Cell = { s: s0 + i * dLat, n: s0 + (i + 1) * dLat, w: w0 + j * dLng, e: w0 + (j + 1) * dLng, size, depth: 0 };
    if (toCell(center, c) <= radius) out.push(c);
  }
  // Nearest cells first, so a run that stops early has covered the middle.
  const mid = (c: Cell) => ({ lat: (c.s + c.n) / 2, lng: (c.w + c.e) / 2 });
  return out.sort((a, b) => meters(center, mid(a)) - meters(center, mid(b)));
}

/** Four quarters of a cell. */
export function split(c: Cell): Cell[] {
  const ml = (c.s + c.n) / 2, mg = (c.w + c.e) / 2, size = c.size / 2, depth = c.depth + 1;
  return [
    { s: c.s, n: ml, w: c.w, e: mg, size, depth }, { s: c.s, n: ml, w: mg, e: c.e, size, depth },
    { s: ml, n: c.n, w: c.w, e: mg, size, depth }, { s: ml, n: c.n, w: mg, e: c.e, size, depth },
  ];
}

/** A cell whose query came back full has more places than Google returned: look again in quarters. */
export const shouldSplit = (c: Cell, found: number) => found >= FULL && c.size / 2 >= MIN_CELL_M;

/** Google's rectangle for a cell. */
export const rectangle = (c: Cell) => ({ rectangle: { low: { latitude: c.s, longitude: c.w }, high: { latitude: c.n, longitude: c.e } } });

/** The Google place types collected for each kind Caravan shows. */
export const KIND_TYPE = { restaurant: 'restaurant', bakery: 'bakery', bar: 'bar' } as const;
export type Kind = keyof typeof KIND_TYPE;
