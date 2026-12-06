import type { CaravanEvent, FeedItem, ListResponse, OnboardingInput, Visibility } from '@caravan/shared';
import {
  LIFE_STAGES, VISIBILITIES, buildLadder, diversify, expandTopics, parseFacets, passesFilters, rankMatches, runLadder,
  scoreEvent, scoreFeedItem, stepPenalty, suggestPods,
} from '@caravan/shared';
import { labels, requireViewer, viewerOrGuest } from './context';
import { body, decCursor, encCursor } from './http';
import { HttpError, type PrivacySettings, type Store } from './store';

const PAGE = 20;
const DAY = 86_400_000;

// ------------------------------------------------------------------------------------------------ events
export async function listEvents(store: Store, url: URL, now = new Date()): Promise<ListResponse<CaravanEvent>> {
  const cat = await store.catalog(), v = await viewerOrGuest(store, url, cat), f = parseFacets(url.searchParams);
  const campus = cat.campuses.find(c => c.id === v.campusId);
  const center = (f.near === 'campus' && campus?.center) || v.point;
  if (!center) throw new HttpError(409, 'needs_location');
  const from = f.from ? new Date(f.from) : now;
  const steps = buildLadder(v, f, cat.topics, { view: 'events', minResults: 8 });
  const { items, relaxations } = await runLadder(steps, 8, s => store.events({
    center, radiusKm: s.radiusKm, metroId: v.metroId, from, to: new Date(from.getTime() + s.horizonDays * DAY),
    topics: s.topics, lenses: s.lenses, limit: 150,
  }));
  const opts = { now, sort: f.sort, wantTopics: f.topics.length ? expandTopics(f.topics, cat.topics) : undefined, wantLenses: f.lenses,
    lensCatalog: cat.lenses, radiusKm: f.radiusKm ?? v.prefs.radiusKm, ...labels(cat) };
  const ranked = items
    .filter(({ item }) => passesFilters(item, v, f))
    .map(({ item, step }) => { const r = scoreEvent(item, v, opts); return { ...r, score: r.score * stepPenalty(step) }; })
    .sort((a, b) => b.score - a.score);
  return page(ranked, url, relaxations, f);
}

// ------------------------------------------------------------------------------------------------ feed
export async function listFeed(store: Store, url: URL, now = new Date()): Promise<ListResponse<FeedItem>> {
  const cat = await store.catalog(), v = await viewerOrGuest(store, url, cat), f = parseFacets(url.searchParams);
  const steps = buildLadder(v, f, cat.topics, { view: 'feed', minResults: 12 });
  const { items, relaxations } = await runLadder(steps, 12, s => store.feed({
    metroId: v.metroId, topics: s.topics, lenses: s.lenses, sourceIds: v.sourceIds, sinceDays: 60, evergreenOnly: !!s.evergreenOnly, limit: 200,
  }));
  const opts = { now, sort: f.sort, wantTopics: f.topics.length ? expandTopics(f.topics, cat.topics) : undefined, wantLenses: f.lenses,
    lensCatalog: cat.lenses, radiusKm: f.radiusKm ?? v.prefs.radiusKm, ...labels(cat) };
  let ranked = items
    .filter(({ item }) => passesFilters(item, v, f))
    .map(({ item, step }) => { const r = scoreFeedItem(item, v, opts); return { ...r, score: r.score * stepPenalty(step) }; });
  ranked = f.sort === 'recent' ? ranked.sort((a, b) => Date.parse(b.item.publishedAt) - Date.parse(a.item.publishedAt)) : diversify(ranked);
  const names = await store.displayNames([...new Set(ranked.map(r => r.item.authorId).filter((x): x is string => !!x))]);
  const src = Object.fromEntries(cat.sources.map(s => [s.id, s.name]));
  for (const r of ranked) {
    r.item = { ...r.item, authorName: r.item.authorId ? names[r.item.authorId] ?? 'Caravan member' : null, sourceName: r.item.sourceId ? src[r.item.sourceId] ?? null : null };
  }
  return page(ranked, url, relaxations, f);
}

function page<T>(ranked: { item: T; score: number; reasons: string[]; distanceKm?: number | null }[], url: URL, relaxations: ListResponse<T>['relaxations'], f: ReturnType<typeof parseFacets>): ListResponse<T> {
  const off = decCursor(url.searchParams.get('cursor'));
  return {
    items: ranked.slice(off, off + PAGE).map(r => ({ item: r.item, score: Math.round(r.score * 1000) / 1000, reasons: r.reasons.slice(0, 3), distanceKm: r.distanceKm == null ? null : Math.round(r.distanceKm * 10) / 10 })),
    relaxations, nextCursor: off + PAGE < ranked.length ? encCursor(off + PAGE) : null, facetsApplied: f,
  };
}

// ------------------------------------------------------------------------------------------------ connections
export async function listMatches(store: Store) {
  const v = await requireViewer(store), cat = await store.catalog();
  const [cands, pods] = await Promise.all([store.matchCandidates(200), store.openPods(v.metroId)]);
  const matches = rankMatches(v, cands, cat.interests, 20);
  return { matches, pods: suggestPods(v, matches, pods, cat.interests) };
}

// ------------------------------------------------------------------------------------------------ onboarding
export async function onboard(store: Store, req: Request) {
  await requireViewer(store).catch(e => { if (!(e instanceof HttpError && e.code === 'needs_onboarding')) throw e; });
  const b = await body<Partial<OnboardingInput> & { displayName?: string }>(req);
  const cat = await store.catalog();
  if (!b.lifeStage || !(LIFE_STAGES as readonly string[]).includes(b.lifeStage)) throw new HttpError(400, 'life_stage');
  const metro = cat.metros.find(m => m.id === b.metroId); if (!metro) throw new HttpError(400, 'metro');
  if (b.campusId && !cat.campuses.some(c => c.id === b.campusId && c.metroId === metro.id)) throw new HttpError(400, 'campus');
  const interests = [...new Set(b.interests ?? [])].filter(i => cat.interests.some(x => x.id === i)).slice(0, 12);
  if (interests.length < 3) throw new HttpError(400, 'pick_three_interests');
  const lenses = [...new Set(b.lenses ?? [])].filter(l => cat.lenses.some(x => x.id === l)).slice(0, 8);
  await store.onboard({ lifeStage: b.lifeStage, metroId: metro.id, campusId: b.campusId ?? null, interests, lenses, arrivalTerm: b.arrivalTerm ?? null });
  return { ok: true };
}

// ------------------------------------------------------------------------------------------------ privacy
const isVis = (x: unknown): x is Visibility => typeof x === 'string' && (VISIBILITIES as readonly string[]).includes(x);
const FIELDS = ['pronouns', 'home_country', 'home_region', 'program', 'arrival_term', 'languages', 'bio', 'campus_id'];

export async function getPrivacy(store: Store) { await requireViewer(store); return store.getPrivacy(); }

export async function patchPrivacy(store: Store, req: Request) {
  await requireViewer(store);
  const b = await body<Partial<PrivacySettings>>(req), out: Partial<PrivacySettings> = {};
  if (b.fieldVisibility) {
    out.fieldVisibility = {};
    for (const [k, val] of Object.entries(b.fieldVisibility)) { if (!FIELDS.includes(k) || !isVis(val)) throw new HttpError(400, 'field_visibility'); (out.fieldVisibility as Record<string, Visibility>)[k] = val; }
  }
  if (b.discoverable != null) out.discoverable = !!b.discoverable;
  if (b.homePrecision) { if (!['exact', 'neighborhood', 'campus', 'metro'].includes(b.homePrecision)) throw new HttpError(400, 'home_precision'); out.homePrecision = b.homePrecision; }
  if (b.lenses) out.lenses = b.lenses.map(l => { if (!isVis(l.visibility)) throw new HttpError(400, 'lens_visibility'); return { lensId: String(l.lensId), visibility: l.visibility, useForFeed: !!l.useForFeed, useForMatching: !!l.useForMatching }; });
  if (b.interests) out.interests = b.interests.map(i => { if (!isVis(i.visibility)) throw new HttpError(400, 'interest_visibility'); return { interestId: String(i.interestId), visibility: i.visibility }; });
  await store.setPrivacy(out);
  return store.getPrivacy();
}

// ------------------------------------------------------------------------------------------------ sources + interactions
export async function listSources(store: Store, url: URL) {
  const cat = await store.catalog(), v = await viewerOrGuest(store, url, cat);
  return { sources: cat.sources.filter(s => !s.metroId || s.metroId === v.metroId).map(s => ({ ...s, enabled: v.sourceIds.includes(s.id) })) };
}

export async function setSource(store: Store, id: string, req: Request) {
  await requireViewer(store);
  const cat = await store.catalog(); if (!cat.sources.some(s => s.id === id)) throw new HttpError(404, 'source');
  const b = await body<{ enabled?: boolean }>(req);
  await store.setSource(id, b.enabled !== false);
  return { ok: true };
}

export async function interact(store: Store, req: Request) {
  await requireViewer(store);
  const b = await body<{ itemType?: string; itemId?: string; kind?: string }>(req);
  if (b.itemType !== 'feed' && b.itemType !== 'event') throw new HttpError(400, 'item_type');
  if (!/^[0-9a-f-]{36}$/.test(b.itemId ?? '')) throw new HttpError(400, 'item_id');
  if (!['save', 'hide', 'rsvp', 'click', 'view', 'report'].includes(b.kind ?? '')) throw new HttpError(400, 'kind');
  await store.interact(b.itemType, b.itemId!, b.kind as 'save');
  return { ok: true };
}
