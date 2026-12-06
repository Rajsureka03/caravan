import type { CaravanEvent, Facets, FeedItem, FeedSort, LatLng, Lens, Ranked, ViewerContext } from './types';
import { haversineKm } from './filters';

/** Signals are each 0..1. Sort modes re-weight them; they never hard-filter (filters do that). */
export interface Signals { topic: number; lens: number; proximity: number; stage: number; trust: number; freshness: number; social: number }
type Weights = Record<keyof Signals, number>;

export const WEIGHTS: Record<FeedSort, Weights> = {
  relevance: { topic: 0.26, lens: 0.14, proximity: 0.16, stage: 0.12, trust: 0.12, freshness: 0.13, social: 0.07 },
  nearby:    { topic: 0.14, lens: 0.08, proximity: 0.45, stage: 0.08, trust: 0.08, freshness: 0.12, social: 0.05 },
  recent:    { topic: 0.14, lens: 0.06, proximity: 0.08, stage: 0.08, trust: 0.08, freshness: 0.50, social: 0.06 },
  trusted:   { topic: 0.18, lens: 0.06, proximity: 0.08, stage: 0.10, trust: 0.45, freshness: 0.08, social: 0.05 },
};

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const HOUR = 3_600_000;

interface Scorable {
  topics: string[]; lensIds: string[]; stages: string[]; point?: LatLng | null;
  metroId?: string | null; campusId?: string | null;
}

export interface RankOptions {
  now?: Date;
  sort?: FeedSort;
  /** topics the user asked for explicitly (already expanded to descendants) */
  wantTopics?: string[];
  /** lenses from the filter bar; when a cold-start step makes them "soft" they still boost */
  wantLenses?: string[];
  lensCatalog?: Lens[];
  radiusKm?: number;
  sourceTrust?: Record<string, number>;
  sourceNames?: Record<string, string>;
  topicLabels?: Record<string, string>;
  lensLabels?: Record<string, string>;
}

function topicSignal(x: Scorable, v: ViewerContext, o: RankOptions, reasons: string[]): number {
  const want = o.wantTopics?.length ? o.wantTopics : v.prefs.topics;
  if (!x.topics.length) return want.length ? 0.15 : 0.4;
  const hits = x.topics.filter(t => want.includes(t));
  const aff = Math.max(0, ...x.topics.map(t => v.savedTopicAffinity?.[t] ?? 0));
  if (hits.length) reasons.push('About ' + hits.slice(0, 2).map(t => o.topicLabels?.[t] ?? t).join(' & '));
  return clamp((hits.length ? 0.65 + 0.35 * Math.min(1, hits.length / 2) : 0.1) * 0.85 + aff * 0.15);
}

function lensSignal(x: Scorable, v: ViewerContext, o: RankOptions, now: Date, reasons: string[]): number {
  const month = now.getUTCMonth() + 1;
  const mine = new Map(v.lenses.filter(l => l.useForFeed).map(l => [l.lensId, l.weight]));
  for (const id of o.wantLenses ?? []) if (!mine.has(id)) mine.set(id, 1);
  if (!mine.size) return 0.5;   // neutral: people who don't use lenses aren't penalized
  let sum = 0; const hit: string[] = [];
  for (const id of x.lensIds) {
    const w = mine.get(id); if (w == null) continue;
    const lens = o.lensCatalog?.find(l => l.id === id);
    const inSeason = lens && lens.activeMonths.length ? lens.activeMonths.includes(month) : true;
    sum += w * (inSeason ? 1 : 0.5); hit.push(id);
  }
  // a holiday lens in season also lifts items on its related topics ("Diwali season" -> festival, food)
  for (const lens of o.lensCatalog ?? []) {
    if (!mine.has(lens.id) || !lens.activeMonths.includes(month) || x.lensIds.includes(lens.id)) continue;
    if (lens.relatedTopics.some(t => x.topics.includes(t))) sum += 0.3 * (mine.get(lens.id) ?? 1);
  }
  if (hit.length) reasons.push(hit.slice(0, 2).map(id => o.lensLabels?.[id] ?? id).join(' · '));
  return clamp(0.35 + sum / 2);
}

function proximitySignal(x: Scorable, v: ViewerContext, o: RankOptions, reasons: string[]): { s: number; km: number | null } {
  if (x.point && v.point) {
    const km = haversineKm(v.point, x.point), r = Math.max(1, o.radiusKm ?? v.prefs.radiusKm);
    if (km < 1) reasons.push('Under 1 km away'); else if (km <= r) reasons.push(`${km.toFixed(km < 10 ? 1 : 0)} km away`);
    return { s: clamp(Math.exp(-km / (r * 1.2))), km };
  }
  if (x.campusId && x.campusId === v.campusId) { reasons.push('On your campus'); return { s: 0.9, km: null }; }
  if (x.metroId && x.metroId === v.metroId) return { s: 0.55, km: null };
  if (!x.metroId) return { s: 0.45, km: null };          // place-independent (e.g. an OPT explainer)
  return { s: 0.05, km: null };
}

const stageSignal = (x: Scorable, v: ViewerContext) => (x.stages.includes(v.lifeStage) ? 1 : 0.2);

export function scoreFeedItem(item: FeedItem, v: ViewerContext, o: RankOptions = {}): Ranked<FeedItem> & { signals: Signals } {
  const now = o.now ?? new Date(), reasons: string[] = [];
  const prox = proximitySignal(item, v, o, reasons);
  const ageH = Math.max(0, (now.getTime() - Date.parse(item.publishedAt)) / HOUR);
  const srcTrust = item.sourceId ? o.sourceTrust?.[item.sourceId] : undefined;
  const signals: Signals = {
    topic: topicSignal(item, v, o, reasons),
    lens: lensSignal(item, v, o, now, reasons),
    proximity: prox.s,
    stage: stageSignal(item, v),
    trust: clamp(srcTrust != null ? 0.6 * srcTrust + 0.4 * item.trust : item.trust),
    freshness: item.evergreen ? 0.55 : clamp(Math.exp(-ageH / 48)),
    social: clamp(Math.log1p(item.saves + item.replies * 1.5) / Math.log(250)),
  };
  if (srcTrust != null && srcTrust >= 0.9) reasons.push(`From ${o.sourceNames?.[item.sourceId!] ?? 'a verified source'}`);
  if (!item.evergreen && ageH < 12) reasons.push('New today');
  return { item, signals, reasons, distanceKm: prox.km, score: combine(signals, WEIGHTS[o.sort ?? 'relevance'] ?? WEIGHTS.relevance) };
}

export function scoreEvent(ev: CaravanEvent, v: ViewerContext, o: RankOptions = {}): Ranked<CaravanEvent> & { signals: Signals } {
  const now = o.now ?? new Date(), reasons: string[] = [];
  const prox = proximitySignal(ev, v, o, reasons);
  const daysOut = (Date.parse(ev.startsAt) - now.getTime()) / (24 * HOUR);
  // soon-but-not-too-soon: today/tomorrow is great, 3 weeks out is still fine, a month out fades
  const freshness = daysOut < -0.1 ? 0 : clamp(daysOut <= 2 ? 1 : 1 - (daysOut - 2) / 40);
  const srcTrust = ev.sourceId ? o.sourceTrust?.[ev.sourceId] : undefined;
  const signals: Signals = {
    topic: topicSignal(ev, v, o, reasons),
    lens: lensSignal(ev, v, o, now, reasons),
    proximity: prox.s,
    stage: stageSignal(ev, v),
    trust: clamp(srcTrust ?? (ev.hostId ? 0.55 : 0.5)),
    freshness,
    social: clamp(Math.log1p(ev.rsvpCount) / Math.log(120)),
  };
  if (ev.costUsd === 0) reasons.push('Free');
  if (ev.transitMinutesFromCampus != null && ev.transitMinutesFromCampus <= 20 && ev.campusId !== v.campusId) reasons.push(`${ev.transitMinutesFromCampus} min by transit`);
  return { item: ev, signals, reasons, distanceKm: prox.km, score: combine(signals, WEIGHTS[o.sort ?? 'relevance'] ?? WEIGHTS.relevance) };
}

function combine(s: Signals, w: Weights): number {
  let t = 0; for (const k of Object.keys(w) as (keyof Signals)[]) t += s[k] * w[k];
  return Math.round(t * 10_000) / 10_000;
}

/**
 * Light diversity pass (greedy MMR-style): repeated authors/sources and long runs of the same kind are damped,
 * so one prolific poster or one RSS source can't take over the top of the feed.
 */
export function diversify<T extends { item: { kind?: string; authorId?: string | null; sourceId?: string | null } ; score: number }>(ranked: T[], window = 6): T[] {
  const pool = [...ranked].sort((a, b) => b.score - a.score), out: T[] = [];
  while (pool.length) {
    let best = 0, bestScore = -Infinity;
    const recent = out.slice(-window);
    for (let i = 0; i < Math.min(pool.length, 25); i++) {
      const c = pool[i]!; let s = c.score;
      const who = c.item.authorId ?? c.item.sourceId;
      if (who) s *= 0.8 ** recent.filter(r => (r.item.authorId ?? r.item.sourceId) === who).length;
      if (c.item.kind) s *= 0.92 ** recent.filter(r => r.item.kind === c.item.kind).length;
      if (s > bestScore) { bestScore = s; best = i; }
    }
    out.push(pool.splice(best, 1)[0]!);
  }
  return out;
}

/** Hard filters applied after retrieval (things SQL can't cheaply express, plus defensive re-checks). */
export function passesFilters(x: Scorable & { id: string; kind?: string; costUsd?: number; transitMinutesFromCampus?: number | null; topics: string[] },
  v: ViewerContext, f: Facets, opts: { requireTopics?: string[]; requireLenses?: string[] } = {}): boolean {
  if (v.hiddenItemIds.includes(x.id)) return false;
  if (x.topics.length && x.topics.every(t => v.prefs.mutedTopics.includes(t))) return false;
  if (opts.requireTopics?.length && !x.topics.some(t => opts.requireTopics!.includes(t))) return false;
  if (opts.requireLenses?.length && !x.lensIds.some(l => opts.requireLenses!.includes(l))) return false;
  if (f.stages.length && !x.stages.some(s => (f.stages as string[]).includes(s))) return false;
  if (f.kinds.length && x.kind && !f.kinds.includes(x.kind)) return false;
  if (f.freeOnly && (x.costUsd ?? 0) > 0) return false;
  if (f.maxTransitMin && x.transitMinutesFromCampus != null && x.transitMinutesFromCampus > f.maxTransitMin) return false;
  return true;
}
