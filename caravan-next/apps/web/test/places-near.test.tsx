// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { intentFor } from '@/components/chat/intents';
import { miles } from '@/lib/places';

const rpc = vi.fn();
vi.mock('@/lib/sb', async (orig) => ({ ...(await orig<object>()), rpc: (...a: unknown[]) => rpc(...a) }));
const google = vi.fn();
vi.mock('@/lib/maps/find', async (orig) => ({ ...(await orig<object>()), findGoogle: (...a: unknown[]) => google(...a) }));
let placesLib: unknown = null;
vi.mock('@/lib/maps/loader', () => ({ lib: async () => { if (!placesLib) throw new Error('no key'); return placesLib; }, MAPS_KEY: '', MAP_ID: 'x' }));

const { MapAnswer } = await import('@/components/map/MapAnswer');
const { mapStore } = await import('@/lib/maps/store');

const AREA = { id: 'gatech', label: 'Georgia Tech', anchor_lat: 33.77242, anchor_lng: -84.39483, radius_m: 4023.36, anchor_updated_at: '2026-12-16T00:00:00Z', place_count: 214 };
const rows = (from: number, n: number) => Array.from({ length: n }, (_, i) => ({ place_id: `p${from + i}`, lat: 33.77 + i / 1000, lng: -84.39, distance_m: 100 * (from + i + 1), total: 214 }));
class FakePlace {
  id: string; displayName?: string; formattedAddress?: string; primaryTypeDisplayName?: string; googleMapsURI?: string;
  constructor({ id }: { id: string }) { this.id = id; }
  async fetchFields() { this.displayName = `Place ${this.id}`; this.formattedAddress = '1 Tech Sq'; this.primaryTypeDisplayName = 'Restaurant'; this.googleMapsURI = `https://maps.google.com/?cid=${this.id}`; }
}

beforeEach(() => {
  rpc.mockReset(); google.mockReset(); mapStore.reset(); placesLib = { Place: FakePlace };
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
});

describe('restaurants near a place', () => {
  it('reads the place out of the question', () => {
    expect(intentFor('find me restaurants near Georgia Tech')).toEqual({ kind: 'map', show: 'food', near: 'georgia tech', placeKind: 'restaurant' });
    expect(intentFor('where to eat near Tech Square')).toMatchObject({ near: 'tech square' });
    expect(intentFor('bakeries near gatech')).toMatchObject({ near: 'gatech', placeKind: 'bakery' });
    expect(intentFor('restaurants near me')).toEqual({ kind: 'map', show: 'food' });
    expect(intentFor('lunch near campus')).toEqual({ kind: 'map', show: 'food', placeKind: 'restaurant' });
    expect(intentFor('I need a bar stool')).toBeNull();
  });

  it('lists every collected restaurant, nearest first, with live names and a full count', async () => {
    rpc.mockImplementation(async (name: string, args: Record<string, unknown>) =>
      name === 'search_area_find' ? [AREA] : rows(args.p_offset as number, 10));
    render(<MapAnswer intent={{ kind: 'map', show: 'food', near: 'georgia tech', placeKind: 'restaurant' }} />);
    expect(await screen.findByRole('heading', { name: '214 restaurants within 2.5 mi of Georgia Tech' })).toBeTruthy();
    const list = screen.getByRole('list', { name: 'restaurants near Georgia Tech' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(10);
    expect(list.textContent).toContain('Place p0');
    expect(rpc).toHaveBeenCalledWith('places_near', { p_area: 'gatech', p_kind: 'restaurant', p_limit: 10, p_offset: 0 }, false);
    expect(google).not.toHaveBeenCalled();                       // the sample guide and Google's own search are never used
    expect(screen.queryByText(/Ponce City Market/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show 10 more' }));
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(20));
    expect(rpc).toHaveBeenLastCalledWith('places_near', expect.objectContaining({ p_offset: 10 }), false);
    expect(mapStore.get().pins.food).toHaveLength(20);
    expect(screen.getByText('Place details from Google Maps.')).toBeTruthy();
  });

  it('an area not collected yet gets Google’s nearest, labelled, never the sample list', async () => {
    rpc.mockImplementation(async (name: string) => name === 'search_area_find' ? [{ ...AREA, place_count: 0 }] : []);
    google.mockResolvedValue([{ id: 'g-1', kind: 'food', label: 'Live One', lat: 33.776, lng: -84.39 }]);
    render(<MapAnswer intent={{ kind: 'map', show: 'food', near: 'georgia tech', placeKind: 'restaurant' }} />);
    expect(await screen.findByText(/hasn’t collected every restaurant around Georgia Tech yet/)).toBeTruthy();
    expect(google).toHaveBeenCalledWith('restaurants', { lat: AREA.anchor_lat, lng: AREA.anchor_lng }, { type: 'restaurant', max: 20, radius: 4023.36 });
    expect(screen.getByText('Live One')).toBeTruthy();
  });

  it('says so when the place can’t be found', async () => {
    rpc.mockResolvedValue([]); google.mockResolvedValue([]);
    render(<MapAnswer intent={{ kind: 'map', show: 'food', near: 'zzqx land', placeKind: 'restaurant' }} />);
    expect(await screen.findByText(/couldn’t find “zzqx land”/)).toBeTruthy();
  });

  it('formats distances in miles', () => {
    expect(miles(4023.36)).toBe('2.5 mi');
    expect(miles(80)).toBe('250 ft');
  });
});
