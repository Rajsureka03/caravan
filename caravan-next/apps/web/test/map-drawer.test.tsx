// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, render, screen, fireEvent, cleanup } from '@testing-library/react';
import { intentFor } from '@/components/chat/intents';
import { closeMapDrawer, handleNewPrompt, handleResults, inView, reopenMapDrawer, setMapCollapsed, shouldShowMap } from '@/lib/maps/drawer';
import { mapStore, type Pin } from '@/lib/maps/store';
import { MapLayout } from '@/components/map/MapLayout';
import type { SearchResponse } from '@/lib/search';

const ask = (q: string) => handleNewPrompt(q, { intent: intentFor(q) });
const pin: Pin = { id: 'p1', kind: 'place', label: 'Ponce City Market', lat: 33.7726, lng: -84.3655 };
const evRes = (online = 'In person') => ({ query: 'events', events: { exact: [{ id: 'e1', online }], related: [], web: [], total: 1, checkedAt: '', place: null } } as unknown as SearchResponse);

beforeEach(() => {
  cleanup(); mapStore.reset();
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  globalThis.ResizeObserver ??= class { observe() {} disconnect() {} unobserve() {} } as never;
});

describe('shouldShowMap', () => {
  it.each([
    'restaurants near me', 'walk to Ponce City Market', 'bus to Decatur', 'where is Five Points station', 'map',
    'how do I get to the airport', 'study spots near campus', 'events this weekend', 'where is the USCIS office',
    'people near me who want to meet up',
  ])('shows for "%s"', q => expect(shouldShowMap(q, { intent: intentFor(q) })).toBe(true));
  it.each([
    'how do I renew my I-20', 'what is OPT', 'can I work on F-1 status', 'help me with my resume', 'I want to sell my desk',
    'find people from India', 'what are people up to', 'online events this week',
  ])('hides for "%s"', q => expect(shouldShowMap(q, { intent: intentFor(q) })).toBe(false));
  it('opens when search results bring in-person events, not online-only ones', () => {
    expect(shouldShowMap('career fair', { search: evRes() })).toBe(true);
    expect(shouldShowMap('career fair', { search: evRes('Online') })).toBe(false);
  });
});

describe('drawer across prompts (checklist a–d)', () => {
  it('(a) starts hidden and stays hidden for a paperwork question', () => {
    expect(mapStore.get().drawer.open).toBe(false);
    ask('how do I renew my I-20');
    expect(mapStore.get().drawer.open).toBe(false);
  });
  it('(b) opens for a location question', () => {
    ask('restaurants near me');
    expect(mapStore.get().drawer).toMatchObject({ open: true, title: 'Restaurants near you' });
  });
  it('(c) hides again on the next non-location question and clears pins and route', () => {
    ask('walk to Ponce City Market');
    mapStore.setPins('focus', [pin]); mapStore.select('p1');
    ask('what is OPT');
    const s = mapStore.get();
    expect(s.drawer.open).toBe(false);
    expect(mapStore.allPins()).toHaveLength(0);
    expect(s.selected).toBeNull(); expect(s.trip).toBeNull();
  });
  it('(d) manual close, then back via the pill, a card, or a new location question', () => {
    ask('restaurants near me'); mapStore.setPins('food', [pin]);
    closeMapDrawer();
    expect(mapStore.get().drawer).toMatchObject({ open: false, manuallyClosed: true });
    expect(mapStore.allPins()).toHaveLength(1);                         // kept for Show map
    reopenMapDrawer();                                                   // Show map pill
    expect(mapStore.get().drawer.open).toBe(true);
    closeMapDrawer(); mapStore.clearAll();
    reopenMapDrawer(pin);                                                // card's Show on map, pin had been cleared
    expect(mapStore.get().drawer.open).toBe(true);
    expect(mapStore.get().selected).toBe('p1'); expect(mapStore.allPins().map(p => p.id)).toEqual(['p1']);
    closeMapDrawer();
    ask('bus to Decatur');                                               // a new location question resets manuallyClosed
    expect(mapStore.get().drawer).toMatchObject({ open: true, manuallyClosed: false });
  });
  it('results arriving after a manual close do not reopen it', () => {
    handleNewPrompt('career fair', {});
    closeMapDrawer();
    expect(handleResults('career fair', { search: evRes() })).toBe(false);
    expect(mapStore.get().drawer.open).toBe(false);
  });
  it('results with events open it when the question alone did not', () => {
    handleNewPrompt('career fair', {});
    expect(mapStore.get().drawer.open).toBe(false);
    expect(handleResults('career fair', { search: evRes() })).toBe(true);
  });
});

describe('inView', () => {
  it('keeps only pins inside the visible area', () => {
    const b = { north: 33.8, south: 33.7, east: -84.3, west: -84.4 };
    expect(inView([pin, { ...pin, id: 'far', lat: 34.5 }], b).map(p => p.id)).toEqual(['p1']);
    expect(inView([pin], null)).toHaveLength(1);
  });
});

describe('MapLayout', () => {
  it('renders no map until a location question, then Close map and Show map work', () => {
    render(<MapLayout><p>chat</p></MapLayout>);
    expect(screen.queryByLabelText('Map')).toBeNull();
    expect(screen.queryByText('Show map')).toBeNull();
    act(() => { ask('restaurants near me'); });
    expect(screen.getAllByLabelText('Map').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByLabelText('Close map'));
    expect(mapStore.get().drawer.open).toBe(false);
    fireEvent.click(screen.getByText('Show map'));
    expect(mapStore.get().drawer.open).toBe(true);
  });
  it('collapses to its header bar, keeps pins, and a new place question expands it', () => {
    render(<MapLayout><p>chat</p></MapLayout>);
    act(() => { ask('restaurants near me'); mapStore.setPins('food', [pin]); });
    fireEvent.click(screen.getByText('Collapse'));
    expect(mapStore.get().drawer).toMatchObject({ open: true, collapsed: true });
    expect(screen.getByText('Expand')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Expand/ }).getAttribute('aria-expanded')).toBe('false');
    expect(mapStore.get().pins.food).toHaveLength(1);
    fireEvent.click(screen.getByText('Expand'));
    expect(mapStore.get().drawer.collapsed).toBe(false);
    act(() => { setMapCollapsed(true); ask('walk to Ponce City Market'); });
    expect(mapStore.get().drawer.collapsed).toBe(false);
    act(() => { setMapCollapsed(true); reopenMapDrawer(pin); });
    expect(mapStore.get().drawer.collapsed).toBe(false);
    act(() => { ask('what is OPT'); });
    expect(mapStore.get().drawer).toMatchObject({ open: false, collapsed: false });
    expect(Object.values(mapStore.get().pins).flat()).toHaveLength(0);
  });
});
