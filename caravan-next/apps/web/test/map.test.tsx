// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { meters, transitEstimate, walkEstimate, directionsLink, DEFAULT_LOC } from '@/lib/maps/geo';
import { circlePins, sharesLocation, type CircleRow } from '@/lib/maps/circle';
import { route, resetRoutes } from '@/lib/maps/routes';
import { mapStore } from '@/lib/maps/store';
import { findLocal } from '@/lib/maps/find';
import { LiveMap } from '@/components/map/LiveMap';

const gt = { lat: 33.7756, lng: -84.3963 }, ponce = { lat: 33.7726, lng: -84.3655 }, decatur = { lat: 33.7748, lng: -84.2963 };

describe('map maths', () => {
  it('walk estimate: straight line x1.3 at 80 m/min', () => {
    const w = walkEstimate(gt, ponce);
    expect(w.meters).toBeGreaterThan(meters(gt, ponce));
    expect(w.minutes).toBe(Math.round(w.meters / 80));
  });
  it('transit estimate rides MARTA between the nearest stations, or says nothing', () => {
    const t = transitEstimate({ lat: 33.7716, lng: -84.3873 }, decatur)!;
    expect(t).toMatchObject({ board: 'North Avenue station', alight: 'Decatur station', change: true });
    expect(transitEstimate(gt, { lat: 33.7740, lng: -84.3950 })).toBeNull();   // next door: walking wins
  });
  it('Google Maps link carries origin, destination and mode', () => {
    expect(directionsLink(gt, ponce, 'transit')).toContain('travelmode=transit');
  });
});

describe('circle privacy', () => {
  const base = { id: 'a', first_name: 'Sam', last_name: null, state: 'connected' } as unknown as CircleRow;
  it('only connected members who opted in, with coordinates', () => {
    expect(sharesLocation({ ...base })).toBe(false);
    expect(sharesLocation({ ...base, share_location: true })).toBe(false);
    expect(sharesLocation({ ...base, share_location: false, share_lat: 1, share_lng: 2 })).toBe(false);
    expect(sharesLocation({ ...base, state: 'none', share_location: true, share_lat: 1, share_lng: 2 } as CircleRow)).toBe(false);
    expect(circlePins([{ ...base, share_location: true, share_lat: 33.7, share_lng: -84.4 }])).toHaveLength(1);
  });
});

describe('routes without Google', () => {
  beforeEach(() => { resetRoutes(); mapStore.reset(); });
  it('fall back to a labelled estimate with a Google Maps link', async () => {
    const r = await route('walk', gt, ponce);
    expect(r).toMatchObject({ source: 'estimate', mode: 'walk' });
    expect(r.link).toContain('google.com/maps/dir');
  });
  it('finds Caravan places by name', () => {
    expect(findLocal('five points station')[0]?.label).toBe('Five Points station');
    expect(findLocal('georgia tech')[0]?.label).toBe('Georgia Tech');
  });
});

describe('LiveMap', () => {
  beforeEach(() => {
    mapStore.reset();
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
    globalThis.ResizeObserver ??= class { observe() {} disconnect() {} unobserve() {} } as never;
  });
  it('without a key says so and shows the approximate map, never a grey box', async () => {
    render(<LiveMap className="h-80" />);
    await waitFor(() => expect(screen.getByText(/Google Maps isn’t set up for this page/)).toBeTruthy());
    expect(screen.getAllByText(/Georgia Tech \(default\)/).length).toBeGreaterThan(0);
    expect(mapStore.get().user).toEqual(DEFAULT_LOC);
  });
});
