import { describe, expect, it } from 'vitest';
import { FULL, MILES_2_5, MIN_CELL_M, meters, planCells, rectangle, shouldSplit, split, toCell } from '../../../../supabase/functions/places-ingest/grid';

const GT = { lat: 33.77242, lng: -84.39483 };   // deal_campuses 'gatech'

describe('places grid (2.5 miles around an area anchor)', () => {
  const cells = planCells(GT);
  it('covers every point of the circle', () => {
    for (let i = 0; i < 4000; i++) {
      const r = MILES_2_5 * Math.sqrt(((i * 7919) % 4000) / 4000), a = (i * 2.399963) % (2 * Math.PI);
      const p = { lat: GT.lat + (r * Math.cos(a)) / 111320, lng: GT.lng + (r * Math.sin(a)) / (111320 * Math.cos(GT.lat * Math.PI / 180)) };
      expect(cells.some(c => toCell(p, c) === 0)).toBe(true);
    }
  });
  it('leaves out cells that miss the circle and starts nearest the anchor', () => {
    expect(cells.every(c => toCell(GT, c) <= MILES_2_5)).toBe(true);
    expect(toCell(GT, cells[0]!)).toBe(0);
    expect(cells.length).toBeLessThan(50);
    const c0 = cells[0]!; expect(Math.abs((c0.s + c0.n) / 2 - GT.lat)).toBeLessThan(1e-9);
  });
  it('splits full cells into quarters until they are small', () => {
    const q = split(cells[0]!);
    expect(q).toHaveLength(4);
    expect(q.every(c => c.size === cells[0]!.size / 2)).toBe(true);
    expect(shouldSplit(cells[0]!, FULL)).toBe(true);
    expect(shouldSplit(cells[0]!, FULL - 1)).toBe(false);
    expect(shouldSplit({ ...cells[0]!, size: MIN_CELL_M }, FULL)).toBe(false);
  });
  it('gives Google a valid rectangle', () => {
    const r = rectangle(cells[0]!).rectangle;
    expect(r.low.latitude).toBeLessThan(r.high.latitude);
    expect(r.low.longitude).toBeLessThan(r.high.longitude);
  });
  it('measures distance like the database does', () => {
    expect(Math.round(meters(GT, { lat: 33.7756, lng: -84.3963 }))).toBeGreaterThan(350);
    expect(Math.round(meters(GT, { lat: 33.7756, lng: -84.3963 }))).toBeLessThan(400);
  });
});
