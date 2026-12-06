import type { Facets, Relaxation, Topic, ViewerContext } from './types';
import { broadenTopics, expandTopics } from './filters';

/**
 * Cold-start ladder. Hyper-specific filters ("h1b + Diwali lens + 3 km") often return almost nothing, especially in a
 * new metro. Instead of an empty screen we relax ONE constraint at a time, keep whatever each step found, and tell the
 * user what we relaxed. Order = least surprising first:
 *   radius x2.5  ->  whole metro  ->  lenses become a boost (not a requirement)  ->  topics move up one level
 *   ->  look further ahead in time (events) / pad with evergreen explainers (feed)
 */
export interface LadderStep {
  radiusKm: number | null;        // null = whole metro
  topics: string[] | null;        // required topics (expanded); null = no topic requirement
  lenses: string[] | null;        // required lenses; null = lenses only boost
  horizonDays: number;            // events only
  evergreenOnly?: boolean;        // feed only: last-resort padding
  relaxation?: Relaxation;        // what this step relaxed (undefined for the strict first step)
}

export interface LadderConfig { minResults: number; maxSteps?: number; view: 'events' | 'feed' }

export function buildLadder(v: ViewerContext, f: Facets, topics: Topic[], cfg: LadderConfig): LadderStep[] {
  const r0 = f.near === 'metro' ? null : (f.radiusKm ?? v.prefs.radiusKm);
  const t0 = f.topics.length ? expandTopics(f.topics, topics) : null;
  const l0 = f.lenses.length ? f.lenses : null;
  const days0 = f.to ? Math.max(1, Math.ceil((Date.parse(f.to) - Date.now()) / 86_400_000)) : 14;
  const steps: LadderStep[] = [{ radiusKm: r0, topics: t0, lenses: l0, horizonDays: days0 }];
  const last = () => steps[steps.length - 1]!;

  if (r0 != null) {
    const r1 = Math.min(25, Math.max(r0 * 2.5, r0 + 3));
    if (r1 > r0) steps.push({ ...last(), radiusKm: r1, relaxation: { kind: 'radius', fromKm: r0, toKm: r1 } });
    steps.push({ ...last(), radiusKm: null, relaxation: { kind: 'metro', metroId: v.metroId } });
  }
  if (l0) steps.push({ ...last(), lenses: null, relaxation: { kind: 'lenses_soft', lenses: l0 } });
  if (f.topics.length) {
    const up = broadenTopics(f.topics, topics);
    if (up.join() !== f.topics.join()) steps.push({ ...last(), topics: expandTopics(up, topics), relaxation: { kind: 'topics_broadened', from: f.topics, to: up } });
  }
  if (cfg.view === 'events' && !f.to && days0 < 45) steps.push({ ...last(), horizonDays: 45, relaxation: { kind: 'time_extended', toDays: 45 } });
  if (cfg.view === 'feed') steps.push({ ...last(), radiusKm: null, evergreenOnly: true, relaxation: { kind: 'evergreen' } });
  return steps.slice(0, cfg.maxSteps ?? 8);
}

/**
 * Run the ladder: fetch step by step, union results (first step wins on duplicates), stop once `minResults` is met.
 * `fetchStep` should be cheap and bounded (each step is one indexed query).
 */
export async function runLadder<T extends { id: string }>(
  steps: LadderStep[], minResults: number, fetchStep: (s: LadderStep) => Promise<T[]>,
): Promise<{ items: { item: T; step: number }[]; relaxations: Relaxation[] }> {
  const seen = new Map<string, { item: T; step: number }>(), relaxations: Relaxation[] = [];
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i]!;
    if (i > 0 && seen.size >= minResults) break;
    const got = await fetchStep(s);
    let added = 0;
    for (const it of got) if (!seen.has(it.id)) { seen.set(it.id, { item: it, step: i }); added++; }
    if (i > 0 && s.relaxation && added > 0) relaxations.push(s.relaxation);
  }
  return { items: [...seen.values()], relaxations };
}

/** Items found only after relaxing get a mild penalty so strict matches stay on top. */
export const stepPenalty = (step: number) => (step === 0 ? 1 : Math.max(0.6, 1 - 0.08 * step));

export function describeRelaxation(r: Relaxation, labels: { metro?: (id: string) => string; topic?: (id: string) => string; lens?: (id: string) => string } = {}): string {
  switch (r.kind) {
    case 'radius': return `Not much within ${r.fromKm} km, so we looked up to ${r.toKm} km.`;
    case 'metro': return `Showing all of ${labels.metro?.(r.metroId) ?? 'your city'}.`;
    case 'lenses_soft': return `Few exact matches for ${r.lenses.map(l => labels.lens?.(l) ?? l).join(', ')}; those now rank first instead of filtering.`;
    case 'topics_broadened': return `Also showing related posts: ${r.to.map(t => labels.topic?.(t) ?? t).join(', ')}.`;
    case 'time_extended': return `Looking ahead ${r.toDays} days.`;
    case 'evergreen': return 'Added popular guides that are always useful.';
  }
}
