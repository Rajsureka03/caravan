import { describe, expect, it } from 'vitest';
import { flatten, locate, searchEvents } from '../src/events';

describe('locate', () => {
  const file = { generated: '2026-12-16', cities: {
    'Pittsburgh, PA': { ll: [40.44, -80.0] as [number, number], ev: { x: [
      { id: 'a', title: 'Diwali night', start: '2027-01-02T00:00:00Z', school: 'University of Pittsburgh' },
      { id: 'b', title: 'Board games', start: '2027-01-02T00:00:00Z' },
      { id: 'c', title: 'Webinar', start: '2027-01-02T00:00:00Z', online: true },
      { id: 'd', title: 'Hack night', start: '2027-01-02T00:00:00Z', ll: [40.45, -79.95] as [number, number] },
    ] } } } };
  const schools = [[215293, 'University of Pittsburgh-Pittsburgh Campus', 'Pitt', 'Pittsburgh', 'PA', 40.4443, -79.9608, 1, 1, 'pitt.edu']] as never;
  it('venue first, then the school campus, then the city centre; online events get none', () => {
    const ev = Object.fromEntries(locate(flatten(file), schools, { 'Pittsburgh, PA': [40.44, -80.0] }).map(e => [e.id, [e.ll, e.llp]]));
    expect(ev.d).toEqual([[40.45, -79.95], 'venue']);
    expect(ev.a).toEqual([[40.4443, -79.9608], 'campus']);
    expect(ev.b).toEqual([[40.44, -80.0], 'city']);
    expect(ev.c).toEqual([undefined, undefined]);
  });
  it('hits carry the precision', () => {
    const all = locate(flatten(file), schools, { 'Pittsburgh, PA': [40.44, -80.0] });
    const r = searchEvents(all, { terms: ['diwali'], hard: {} } as never, new Date('2026-12-16'), '2026-12-16', { exact: 10, related: 0 });
    expect(r.exact.find(h => h.id === 'a')?.llp).toBe('campus');
  });
});
