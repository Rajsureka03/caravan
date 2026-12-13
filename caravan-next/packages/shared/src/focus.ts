/**
 * Single-focus search (Pass 426/427): rank one typed entry against Caravan's categories.
 * Pure and synchronous so it runs on every debounced keystroke and is unit-tested.
 *  - Category words ("food", "jobs") pick a category (+4) but are not searched for inside items.
 *  - Content words match whole words or a common ending ("intern" → internship; "indian" never matches "Indiana").
 *  - Score = named bonus + log2(1 + full matches + 0.3 × partial matches).
 *  - Result: 1 primary + 2–3 others: full matches first, then partial (≥2 hits), then the primary's neighbours.
 */
export const FOCUS_CATEGORIES = ['feed', 'events', 'jobs', 'restaurants', 'market', 'people'] as const;
export type FocusCategory = (typeof FOCUS_CATEGORIES)[number];

export const FOCUS_LABEL: Record<FocusCategory, string> = {
  feed: 'Feed', events: 'Events', jobs: 'Jobs', restaurants: 'Restaurants', market: 'Market', people: 'People',
};

const NAMED: Record<FocusCategory, RegExp> = {
  feed: /\b(feed|posts?|updates?|stories|what'?s new)\b/,
  events: /\b(events?|hangouts?|meetups?|tonight|this weekend|party|parties|festival|mixer)\b/,
  jobs: /\b(jobs?|internships?|intern|roles?|opt|cpt|h-?1b|sponsor(?:ship)?|careers?|hiring)\b/,
  restaurants: /\b(food|restaurants?|eat|eats|dinner|lunch|brunch|cafe|coffee|groceries?|halal|vegan|vegetarian)\b/,
  market: /\b(market|buy|sell|selling|listings?|furniture|desk|bike|textbooks?|used)\b/,
  people: /\b(people|students?|friends?|roommates?|connect|members?|from my country)\b/,
};

const NEIGHBOURS: Record<FocusCategory, FocusCategory[]> = {
  restaurants: ['events', 'people', 'feed'], events: ['restaurants', 'people', 'feed'], jobs: ['events', 'people', 'feed'],
  market: ['people', 'feed', 'events'], people: ['events', 'feed', 'restaurants'], feed: ['events', 'people', 'restaurants'],
};

const STOP = new Set('a an the and or of for to in on at by with near me my i is are be find show any some best top new latest what where how can do does get looking want need please this that'.split(' '));

export function tokenize(q: string): string[] {
  return [...new Set(q.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 1 && !STOP.has(w)))].slice(0, 6);
}

/** Words that only name a category are dropped from item matching (unless nothing else is left). */
export function contentTokens(q: string): string[] {
  const all = tokenize(q), ct = all.filter(w => !FOCUS_CATEGORIES.some(c => NAMED[c].test(` ${w} `)));
  return ct.length ? ct : all;
}

export interface FocusItem { id: string; title: string; meta?: string; text: string; at?: string }
export type FocusSources = Partial<Record<FocusCategory, FocusItem[]>>;
export interface RankedCategory { category: FocusCategory; score: number; count: number; strong: boolean; nearby: boolean; top: FocusItem[] }

const norm = (s: string) => ' ' + s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
const SUFFIX = ['', 's', 'es', 'ing', 'ship', 'ships', 'ed', 'er', 'ers'];
/** whole word or a common ending: "intern" matches internship, "indian" never matches Indiana */
export const hasWord = (s: string, w: string) => SUFFIX.some(x => s.includes(' ' + w + x + ' '));
const cache = new WeakMap<FocusItem, string>();
const textOf = (x: FocusItem) => { let s = cache.get(x); if (s === undefined) { s = norm(`${x.title} ${x.meta ?? ''} ${x.text}`); cache.set(x, s); } return s; };

export function rankCategories(query: string, sources: FocusSources, opts: { only?: FocusCategory; top?: number; scanCap?: number } = {}): RankedCategory[] {
  const q = query.trim(); if (q.length < 2) return [];
  const toks = contentTokens(q), t = ` ${q.toLowerCase()} `, topN = opts.top ?? 4, cap = opts.scanCap ?? 2000;
  const cats = opts.only ? [opts.only] : FOCUS_CATEGORIES.filter(c => sources[c]);
  const out: RankedCategory[] = [];
  for (const c of cats) {
    const L = sources[c] ?? [], hits: [number, FocusItem][] = [];
    for (let i = 0; i < L.length && i < cap; i++) {
      const x = L[i]!, s = textOf(x); let n = 0;
      for (const w of toks) if (hasWord(s, w)) n++;
      if (n) hits.push([n, x]);
    }
    const full = hits.filter(h => h[0] === toks.length).length, part = hits.length - full, named = NAMED[c].test(t) ? 4 : 0;
    const score = named + Math.log2(1 + full + part * 0.3);
    if (score > 0) out.push({ category: c, score, count: hits.length, strong: full > 0 || named > 0, nearby: false,
      top: hits.sort((a, b) => b[0] - a[0] || (b[1].at ?? '').localeCompare(a[1].at ?? '')).slice(0, topN).map(h => h[1]) });
  }
  out.sort((a, b) => b.score - a.score);
  const first = out[0]; if (!first) return [];
  const pick: RankedCategory[] = [first, ...out.slice(1).filter(c => c.strong), ...out.slice(1).filter(c => !c.strong && c.count >= 2)];
  if (!opts.only) for (const c of NEIGHBOURS[first.category]) {
    if (pick.length >= 3) break;
    const L = sources[c]; if (L?.length && !pick.some(p => p.category === c)) pick.push({ category: c, score: 0, count: L.length, strong: false, nearby: true, top: L.slice(0, topN) });
  }
  return [...new Map(pick.map(p => [p.category, p])).values()].slice(0, 4);
}
