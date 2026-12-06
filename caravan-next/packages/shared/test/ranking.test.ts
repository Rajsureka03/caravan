import { describe, expect, it } from 'vitest';
import { MOCK, mockCandidates, mockViewer } from '../src/mock';
import { buildLadder, diversify, emptyFacets, expandTopics, parseFacets, rankMatches, runLadder, scoreEvent, scoreFeedItem, serializeFacets, suggestPods } from '../src';

const ANANYA = 'aaaaaaaa-0000-4000-8000-000000000001';
const LUCIA = 'aaaaaaaa-0000-4000-8000-000000000003';
const now = new Date('2026-11-05T15:00:00Z');   // inside Diwali season

describe('facets', () => {
  it('round-trips through the URL and drops junk', () => {
    const f = parseFacets(new URLSearchParams('topics=h1b,immigration,<script>&sort=nearby&radius=3&stages=early_career,bogus&free=1'));
    expect(f.topics).toEqual(['h1b', 'immigration']);
    expect(f.stages).toEqual(['early_career']);
    expect(parseFacets(serializeFacets(f))).toEqual(f);
  });
  it('expands a parent topic to its children', () => {
    expect(expandTopics(['immigration'], MOCK.topics).sort()).toEqual(['cpt', 'f1', 'h1b', 'immigration', 'opt', 'stem_opt']);
  });
});

describe('ranking', () => {
  it('ranks a Diwali event higher for someone with the Diwali lens than for someone without it', () => {
    const ev = MOCK.events(now.getTime()).find(e => e.lensIds.includes('holiday:diwali'))!;
    const withLens = scoreEvent(ev, mockViewer(ANANYA), { now, lensCatalog: MOCK.lenses });
    const without = scoreEvent(ev, { ...mockViewer(ANANYA), lenses: [] }, { now, lensCatalog: MOCK.lenses });
    expect(withLens.score).toBeGreaterThan(without.score);
  });
  it('a pre-arrival student sees the arrival checklist above a STEM OPT thread', () => {
    const v = mockViewer(LUCIA), feed = MOCK.feed(now.getTime());
    const arrival = scoreFeedItem(feed.find(f => f.title.startsWith('Arrival week'))!, v, { now });
    const stem = scoreFeedItem(feed.find(f => f.title.startsWith('STEM OPT I-983'))!, v, { now });
    expect(arrival.score).toBeGreaterThan(stem.score);
  });
  it('nearby sort puts the closer item first', () => {
    const v = mockViewer(ANANYA), evs = MOCK.events(now.getTime()).filter(e => e.metroId === 'atlanta-ga');
    const ranked = evs.map(e => scoreEvent(e, v, { now, sort: 'nearby' })).sort((a, b) => b.score - a.score);
    const first = ranked.find(r => r.distanceKm != null)!, far = ranked.filter(r => r.distanceKm != null).at(-1)!;
    expect(first.distanceKm!).toBeLessThan(far.distanceKm!);
  });
  it('diversify spreads out a single source', () => {
    const item = (i: number, src: string) => ({ item: { kind: 'curated', sourceId: src, authorId: null }, score: 1 - i * 0.001 });
    const out = diversify([item(0, 'a'), item(1, 'a'), item(2, 'a'), item(3, 'b'), item(4, 'c')]);
    expect(out.slice(0, 3).map(o => o.item.sourceId)).not.toEqual(['a', 'a', 'a']);
  });
});

describe('cold-start ladder', () => {
  it('widens radius, then metro, then softens lenses, then broadens topics, and reports each step', async () => {
    const v = mockViewer(ANANYA);
    const f = { ...emptyFacets(), topics: ['h1b'], lenses: ['holiday:diwali'], radiusKm: 2 };
    const steps = buildLadder(v, f, MOCK.topics, { view: 'events', minResults: 5 });
    expect(steps.map(s => s.relaxation?.kind ?? 'strict')).toEqual(['strict', 'radius', 'metro', 'lenses_soft', 'topics_broadened', 'time_extended']);
    // fake store: only broad immigration items exist
    const pool = [{ id: '1', topics: ['cpt'] }, { id: '2', topics: ['opt'] }, { id: '3', topics: ['f1'] }, { id: '4', topics: ['cpt'] }, { id: '5', topics: ['opt'] }];
    const res = await runLadder(steps, 5, async s => pool.filter(p => !s.topics || p.topics.some(t => s.topics!.includes(t))).filter(() => s.lenses == null));
    expect(res.items).toHaveLength(5);
    expect(res.relaxations.map(r => r.kind)).toEqual(['topics_broadened']);
  });
});

describe('matching', () => {
  it('matches on shared interests without requiring culture, and respects private lenses', () => {
    const v = mockViewer(ANANYA);
    const ms = rankMatches(v, mockCandidates(v), MOCK.interests);
    expect(ms.length).toBeGreaterThan(0);
    const kwame = ms.find(m => m.candidate.displayName === 'Kwame')!;   // different region, shared late-night study + cooking
    expect(kwame.shared.interests).toContain('late_night_study');
    expect(ms.every(m => !m.candidate.lenses.includes('housing:no_guarantor'))).toBe(true);
    const pods = suggestPods(v, ms, MOCK.pods, MOCK.interests);
    expect(pods.existing.some(p => p.anchorInterest === 'cricket' || p.anchorInterest === 'late_night_study')).toBe(true);
  });
});
