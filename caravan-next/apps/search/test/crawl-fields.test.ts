import { describe, expect, it } from 'vitest';
import { searchEvents, type FlatEvent } from '../src/events';

/** Crawl4AI events (Dec 17, 2026) carry canonical fields: price, address, hybrid format, topics, every platform. */
const base: FlatEvent = { id: 'cx-1', title: 'Atlanta AI Builders Night', start: '2026-12-20T18:00:00-05:00', end: '2026-12-20T20:00:00-05:00',
  venue: 'Atlanta Tech Village', city: 'Atlanta, GA', url: 'https://lu.ma/abc12345', source: 'Luma', free: null, online: false, tags: [] };
const run = (e: Partial<FlatEvent>) => searchEvents([{ ...base, ...e } as FlatEvent], { terms: ['ai'], hard: {} } as never,
  new Date('2026-12-17T12:00:00Z'), 'now', { exact: 5, related: 0 }).exact[0]!;

describe('canonical fields from the Crawl4AI worker', () => {
  it('price, address, hybrid, topics and sources', () => {
    const h = run({ price: 15, addr: '3423 Piedmont Rd NE, Atlanta, GA 30305', loc: 'hybrid', topics: ['AI', 'Startup'], via: ['Eventbrite', 'Luma'] });
    expect(h.cost).toBe('$15');
    expect(h.venue).toBe('Atlanta Tech Village · 3423 Piedmont Rd NE, Atlanta, GA 30305');
    expect(h.online).toBe('Hybrid');
    expect(h.tags).toEqual(['AI', 'Startup']);
    expect(h.sources.map(s => s.name)).toEqual(['Eventbrite', 'Luma']);
  });
  it('price 0 is Free; no price stays "Not specified"', () => {
    expect(run({ price: 0 }).cost).toBe('Free');
    expect(run({}).cost).toBe('Not specified');
  });
});
