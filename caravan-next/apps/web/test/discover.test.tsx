// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rankAmbassadors, rankEvents, rankGroups, signalsFrom, stageEvents } from '@/lib/discover/personalize';
import { SAMPLE_GROUPS, sampleEvents } from '@/lib/discover/seed';
import { SEED_PROFILES } from '@/lib/profile/seed';
import type { StudentProfile } from '@/lib/profile/types';
import { SAMPLE_STUDENTS } from '@/lib/samples/social';

vi.mock('next/link', () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));

let store: Record<string, string> = {};
beforeEach(() => {
  store = {};
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = String(v); },
    removeItem: (k: string) => { delete store[k]; }, clear: () => { store = {}; },
  } });
});
afterEach(cleanup);

const rohan = SEED_PROFILES[0]!;
const bare = { ...rohan, arrival: undefined, interests: [], roots: { ...rohan.roots, home_country: '' }, university: { ...rohan.university, campus_city: '' } } as StudentProfile;

describe('Discover personalization', () => {
  it('reads signals and lists what is missing', () => {
    const s = signalsFrom(rohan);
    expect(s).toMatchObject({ stage: 'pre-arrival', country: 'India', metro: 'new york', homeCity: 'Mumbai', missing: [] });
    expect(signalsFrom(bare).missing).toEqual(['arrival stage', 'home country', 'campus city', 'interests']);
    expect(signalsFrom(null).missing).toHaveLength(4);
  });
  it('full profile: stage events first, other cities dropped, each pick says why', () => {
    const s = signalsFrom(rohan), ranked = rankEvents(sampleEvents(), s);
    expect(ranked[0]!.reason).toBe('Pre-arrival');
    expect(ranked.some(r => r.item.city === 'atlanta' || r.item.city === 'austin')).toBe(false);
    expect(ranked.find(r => r.item.id === 'ev5')!.reason).toBe('From India');
    expect(stageEvents(sampleEvents(), s).every(r => r.item.stages.includes('pre-arrival'))).toBe(true);
    expect(rankGroups(SAMPLE_GROUPS, s)[0]!.item.id).toBe('g1');
  });
  it('ambassadors: only students who already made the move, same country first', () => {
    const r = rankAmbassadors(SAMPLE_STUDENTS, signalsFrom(rohan));
    expect(r.every(x => x.item.cohort === 'current' || x.item.cohort === 'alumni')).toBe(true);
    expect(r[0]!.score).toBeGreaterThan(0);
  });
  it('empty profile: general fallback, soonest events, biggest groups, no reasons invented', () => {
    const s = signalsFrom(bare), ev = rankEvents(sampleEvents(), s);
    expect(ev.map(e => +new Date(e.item.when))).toEqual([...ev.map(e => +new Date(e.item.when))].sort((a, b) => a - b));
    expect(ev.every(e => e.reason === null)).toBe(true);
    expect(rankGroups(SAMPLE_GROUPS, s)[0]!.item.members).toBe(Math.max(...SAMPLE_GROUPS.map(g => g.members)));
    expect(stageEvents(sampleEvents(), s)).toEqual([]);
  });
});

async function mount() {
  cleanup(); vi.resetModules();
  const { DiscoverHub } = await import('@/components/discover/DiscoverHub');
  const { ToastProvider } = await import('@/components/shell/Toast');
  const openYours = vi.fn();
  render(<ToastProvider><DiscoverHub swipe={<ul aria-label="Discover"><li>SWIPE</li></ul>} openYours={openYours} /></ToastProvider>);
  await act(async () => {});
  return openYours;
}

describe('Discover page', () => {
  it('full profile: stage, events, groups, ambassadors with reasons; the swipe stays', async () => {
    const openYours = await mount();
    expect(screen.getByText(/For you · Pre-arrival · 🇮🇳 India → Brooklyn, NY/)).toBeTruthy();
    for (const t of ['For your stage', 'Events for you', 'Groups for you', 'Walked a similar path', 'From the community']) expect(screen.getByRole('region', { name: t })).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'For your stage' })).getAllByText('Pre-arrival').length).toBeGreaterThan(0);
    expect(screen.getByText('SWIPE')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Complete profile' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Your profile' }));
    expect(openYours).toHaveBeenCalledOnce();
  });
  it('Go, Join and Say hi toggle and persist on the device', async () => {
    await mount();
    const stage = screen.getByRole('region', { name: 'For your stage' });
    fireEvent.click(within(stage).getAllByRole('button', { name: 'Go' })[0]!);
    expect(within(stage).getAllByRole('button', { name: 'Going' })).toHaveLength(1);
    fireEvent.click(within(screen.getByRole('region', { name: 'Groups for you' })).getAllByRole('button', { name: 'Join' })[0]!);
    fireEvent.click(within(screen.getByRole('region', { name: 'Walked a similar path' })).getAllByRole('button', { name: /^Say hi to/ })[0]!);
    expect(screen.getByText('Sample profile: messages aren’t sent')).toBeTruthy();
    const saved = JSON.parse(store.caravan_discover_v1!);
    expect([saved.going.length, saved.joined.length, saved.waved.length]).toEqual([1, 1, 1]);
  });
  it('partial profile: asks for the missing fields and still shows general picks; arrival can be added there', async () => {
    store.caravan_profile_v1 = JSON.stringify({ ...rohan, arrival: undefined, interests: [] });
    await mount();
    expect(screen.getByText('Add your arrival stage, interests for better picks.')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'For your stage' })).toBeNull();
    expect(within(screen.getByRole('region', { name: 'Events for you' })).getAllByRole('listitem').length).toBeGreaterThan(0);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Complete profile' })); });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Just arrived' }));
    await act(async () => { fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Done' })); });
    expect(JSON.parse(store.caravan_profile_v1).arrival.stage).toBe('just-arrived');
    expect(screen.getByRole('region', { name: 'For your stage' })).toBeTruthy();
  });
});

describe('Discover: account signals and the Supabase catalog', () => {
  it('account answers win, the device fills gaps, and arrival_status maps to a stage', async () => {
    const { mergeSignals, stageOf } = await import('@/lib/discover/remote');
    const { signalsFrom } = await import('@/lib/discover/personalize');
    expect(stageOf('incoming')).toBe('pre-arrival'); expect(stageOf(null, 'alumni')).toBe('settled'); expect(stageOf('???')).toBeNull();
    const local = signalsFrom(null);
    expect(local.missing).toContain('home country');
    const s = mergeSignals(local, { country: 'Nigeria', current_city: 'Brooklyn, NY', arrival_status: 'incoming', interests: ['Afrobeats'], budget_range: '1000-1500' });
    expect(s).toMatchObject({ country: 'Nigeria', metro: 'new york', stage: 'pre-arrival', interests: ['Afrobeats'], budgetMax: 1500, missing: [] });
    const keep = mergeSignals({ ...local, country: 'India', interests: ['Cricket'] }, { country: '  ', interests: [] });
    expect(keep.country).toBe('India'); expect(keep.interests).toEqual(['Cricket']);
    expect(mergeSignals(local, null)).toBe(local);
  });

  it('catalog rows become events and groups; empty or missing falls back to Sample', async () => {
    const { fromCatalog, loadDiscover } = await import('@/lib/discover/remote');
    expect(fromCatalog({ events: [], groups: [] })).toBeNull();
    const d = fromCatalog({ events: [{ id: 'x', title: 'Real meetup', kind: 'social', metro: 'atlanta', place: 'Midtown', starts_at: '2030-01-01T18:00:00Z', going: 3, stages: [], countries: [], interests: [], sample: false }], groups: [] })!;
    expect(d.live).toBe(true); expect(d.events[0]).toMatchObject({ city: 'atlanta', where: 'Midtown', when: '2030-01-01T18:00:00Z', sample: false });
    const { SbError } = await import('@/lib/sb');
    const fb = await loadDiscover(async () => { throw new SbError(404, 'PGRST202'); });
    expect(fb.live).toBe(false); expect(fb.events.length).toBe(12);
  });
});
