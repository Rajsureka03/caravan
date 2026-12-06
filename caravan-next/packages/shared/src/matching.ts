import type { Interest, MatchCandidate, MatchResult, Pod, ViewerContext } from './types';

/**
 * Interest-first matching. Culture is never required to match: lenses only count when BOTH people opted in to
 * use_for_matching (the SQL function only returns candidate lenses they opted in to share), and they're capped so
 * shared hobbies, habits and languages carry most of the weight.
 */
export const MATCH_WEIGHTS = { interests: 0.38, habits: 0.14, languages: 0.12, lenses: 0.08, proximity: 0.12, stage: 0.06, events: 0.06, trust: 0.04 };

const HABIT = new Set(['study_habit', 'work_habit']);

export function scoreMatch(v: ViewerContext, c: MatchCandidate, catalog: Interest[]): MatchResult {
  const cat = new Map(catalog.map(i => [i.id, i]));
  const mine = new Map(v.interests.map(i => [i.interestId, i.level]));
  const theirs = new Map(c.interests.map(i => [i.id, i.level]));
  const shared = [...mine.keys()].filter(id => theirs.has(id));

  // weighted overlap: core (3) interests on both sides count most; normalized by the smaller profile
  const w = (id: string) => Math.min(mine.get(id) ?? 0, theirs.get(id) ?? 0) / 3;
  const hobbyShared = shared.filter(id => !HABIT.has(cat.get(id)?.category ?? ''));
  const habitShared = shared.filter(id => HABIT.has(cat.get(id)?.category ?? ''));
  const denom = Math.max(1, Math.min(mine.size, theirs.size));
  const interests = Math.min(1, hobbyShared.reduce((s, id) => s + 0.4 + 0.6 * w(id), 0) / Math.min(3, denom));
  const habits = Math.min(1, habitShared.reduce((s, id) => s + 0.5 + 0.5 * w(id), 0) / 1.5);

  // languages: English is assumed; other shared languages are a real signal
  const langs = v.languages.filter(l => l !== 'en' && c.languages.includes(l));
  const languages = Math.min(1, langs.length * 0.7);

  const myMatchLenses = new Set(v.lenses.filter(l => l.useForMatching).map(l => l.lensId));
  const lensShared = c.lenses.filter(l => myMatchLenses.has(l));
  const lenses = Math.min(1, lensShared.length * 0.5);

  const proximity = c.sameCampus ? 1 : c.distanceKm == null ? 0.4 : Math.exp(-c.distanceKm / 12);
  // peer mentorship: someone a stage ahead is valuable (pre-arrival <-> current, current <-> early career)
  const order = { pre_arrival: 0, current_student: 1, early_career: 2 } as const;
  const gap = Math.abs(order[v.lifeStage] - order[c.lifeStage]);
  const stage = gap === 0 ? 0.8 : gap === 1 ? 1 : 0.3;
  const events = Math.min(1, c.mutualEvents * 0.5);

  const W = MATCH_WEIGHTS;
  const score = W.interests * interests + W.habits * habits + W.languages * languages + W.lenses * lenses
    + W.proximity * proximity + W.stage * stage + W.events * events + W.trust * c.trust;

  const label = (id: string) => cat.get(id)?.label ?? id;
  const reasons: string[] = [];
  if (hobbyShared.length) reasons.push('Both into ' + hobbyShared.slice(0, 2).map(label).join(' & '));
  if (habitShared.length) reasons.push(habitShared.map(label).join(', ') + ' too');
  if (c.mutualEvents) reasons.push(c.mutualEvents === 1 ? 'Going to the same event' : `${c.mutualEvents} events in common`);
  if (gap === 1) reasons.push(order[c.lifeStage] > order[v.lifeStage] ? 'A step ahead of you: good for advice' : 'Just starting out: you could help');
  if (c.sameCampus) reasons.push('Same campus');
  if (langs.length) reasons.push('Shared language');

  const suggestedIntro: MatchResult['suggestedIntro'] =
    c.mutualEvents > 0 && v.prefs.introStyle !== 'one_to_one' ? 'event'
    : v.prefs.introStyle === 'pod' || (v.prefs.introStyle === 'event_anchored' && hobbyShared.length > 0) ? 'pod'
    : 'one_to_one';

  return { candidate: c, score: Math.round(score * 1000) / 1000, shared: { interests: shared, languages: langs, lenses: lensShared }, reasons, suggestedIntro };
}

export function rankMatches(v: ViewerContext, cands: MatchCandidate[], catalog: Interest[], limit = 20): MatchResult[] {
  return cands.map(c => scoreMatch(v, c, catalog)).filter(m => m.score >= 0.25).sort((a, b) => b.score - a.score).slice(0, limit);
}

/**
 * Low-pressure pods: suggest existing open pods first (by anchor interest the viewer holds), then propose new ones
 * from clusters of matched people who share an interest. Never more than prefs.podSizePref.
 */
export function suggestPods(v: ViewerContext, matches: MatchResult[], openPods: Pod[], catalog: Interest[]):
  { existing: Pod[]; proposed: { interestId: string; label: string; memberIds: string[] }[] } {
  const mine = new Set(v.interests.map(i => i.interestId));
  const existing = openPods
    .filter(p => p.open && p.memberCount < p.maxSize && (p.anchorInterest ? mine.has(p.anchorInterest) : true))
    .sort((a, b) => Number(b.campusId === v.campusId) - Number(a.campusId === v.campusId) || a.memberCount - b.memberCount)
    .slice(0, 6);
  const by = new Map<string, string[]>();
  for (const m of matches) for (const id of m.shared.interests) by.set(id, [...(by.get(id) ?? []), m.candidate.userId]);
  const size = Math.max(2, v.prefs.podSizePref) - 1;
  const proposed = [...by.entries()]
    .filter(([id, ids]) => ids.length >= 2 && !existing.some(p => p.anchorInterest === id))
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 3)
    .map(([id, ids]) => ({ interestId: id, label: catalog.find(i => i.id === id)?.label ?? id, memberIds: ids.slice(0, size) }));
  return { existing, proposed };
}
