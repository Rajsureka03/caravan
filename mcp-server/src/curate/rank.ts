/* Recency + keyword ranking (Pass 416). No location and no distance anywhere.
 *   recencyScore  past-dated items: exp decay with a per-domain half-life (feed 3 d, jobs 14 d, food 30 d);
 *                 upcoming events: 1.0 inside 24 h, easing to 0.3 at 30 days, 0 once over; unknown date: 0.35.
 *   keywordScore  query + keywords, stop words removed: whole-word hit 1.0, prefix/stem hit 0.6, weighted by field
 *                 (title 3, tags 2, body 1), averaged over terms; +0.15 per active work-auth filter the item satisfies.
 *   relevance     0.35 × recency + 0.65 × keyword (sortBy 'recent' / 'keyword' sort on one component instead). */
import type { Scores, SortBy, WorkAuth, WorkAuthFilters } from './types.js';
const STOP = new Set('a an the and or of for to in on at by with about from is are be how what why when where who me my i you your near find show any some best top new latest jobs job events event food feed posts post videos video'.split(' '));
export const HALF_LIFE_H = { feed: 72, jobs: 336, food: 720, events: 0 } as const;
export function terms(query: string, keywords: string[] = []): string[] {
  return [...new Set((query + ' ' + keywords.join(' ')).toLowerCase().replace(/[^\p{L}\p{N}\s+#-]/gu, ' ').split(/\s+/).filter(w => w.length > 1 && !STOP.has(w)))].slice(0, 12);
}
const stem = (w: string) => w.length > 4 ? w.replace(/(ings?|ies|es|s|ed)$/, '') : w;
const NOT_STEM = new Set(['internal', 'internally', 'international', 'internationally', 'internet', 'interned']);
function stemHit(txt: string, s: string): boolean {   // word starts with the stem and adds at most 4 letters (intern → interns, internship; not internal)
  const re = new RegExp('(^|[^\\p{L}\\p{N}])(' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\p{L}{0,4})(?![\\p{L}])', 'gu'); let m;
  while ((m = re.exec(txt))) if (!NOT_STEM.has(m[2])) return true; return false;
}
export function keywordScore(t: string[], f: { title?: string; tags?: string[]; body?: string }): { score: number; matched: string[] } {
  if (!t.length) return { score: 0, matched: [] };
  const fields: [string, number][] = [[(f.title || '').toLowerCase(), 3], [(f.tags || []).join(' ').toLowerCase(), 2], [(f.body || '').toLowerCase(), 1]];
  let sum = 0; const matched: string[] = [];
  for (const w of t) {
    let best = 0; const s = stem(w), wr = new RegExp('(^|[^\\p{L}\\p{N}])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^\\p{L}\\p{N}]|$)', 'u');
    for (const [txt, wt] of fields) { if (!txt) continue; const v = wr.test(txt) ? 1 : (s.length > 3 && stemHit(txt, s) ? .6 : 0); best = Math.max(best, v * wt / 3); }
    if (best > 0) matched.push(w); sum += best;
  }
  return { score: Math.min(1, sum / t.length), matched };
}
export function recencyScore(iso: string | null | undefined, kind: keyof typeof HALF_LIFE_H, now = Date.now()): { score: number; ageHours: number | null } {
  const t = iso ? Date.parse(iso) : NaN; if (isNaN(t)) return { score: .35, ageHours: null };
  const h = (now - t) / 3600e3;
  if (kind === 'events') { if (h > 3) return { score: 0, ageHours: h }; const until = -h; return { score: until <= 24 ? 1 : Math.max(.3, 1 - .7 * (until - 24) / (30 * 24 - 24)), ageHours: h }; }
  return { score: Math.pow(.5, Math.max(0, h) / HALF_LIFE_H[kind]), ageHours: h };
}
export function workAuthPass(w: WorkAuth | undefined, f: WorkAuthFilters = {}): boolean {
  if (!w) return !(f.opt || f.cpt || f.sponsorship);
  if (f.hideNoSponsorship && w.status === 'no_sponsorship') return false;
  if (f.opt && !w.supportsOpt) return false; if (f.cpt && !w.supportsCpt) return false; if (f.sponsorship && !w.mentionsVisaSponsorship) return false;
  return true;
}
const waBoost = (w: WorkAuth | undefined, f: WorkAuthFilters = {}) => !w ? 0 : .15 * ([f.opt && w.supportsOpt, f.cpt && w.supportsCpt, f.sponsorship && w.mentionsVisaSponsorship].filter(Boolean).length);
export function score(item: { title?: string; tags?: string[]; body?: string; date?: string | null; workAuth?: WorkAuth }, kind: keyof typeof HALF_LIFE_H, t: string[], f: WorkAuthFilters = {}, now = Date.now()): Scores {
  const k = keywordScore(t, item), r = recencyScore(item.date, kind, now), kw = Math.min(1, k.score + waBoost(item.workAuth, f));
  return { recencyScore: +r.score.toFixed(3), keywordScore: +kw.toFixed(3), relevanceScore: +(.35 * r.score + .65 * kw).toFixed(3), matchedKeywords: k.matched, ageHours: r.ageHours == null ? null : Math.round(r.ageHours) };
}
export function sortScored<T extends { scores?: Scores }>(L: T[], by: SortBy = 'relevance'): T[] {
  const key = (x: T) => by === 'recent' ? x.scores!.recencyScore : by === 'keyword' ? x.scores!.keywordScore : x.scores!.relevanceScore;
  return L.slice().sort((a, b) => key(b) - key(a) || b.scores!.relevanceScore - a.scores!.relevanceScore);
}
export const ago = (h: number | null) => h == null ? '' : h < 0 ? (-h < 24 ? 'in ' + Math.round(-h) + 'h' : 'in ' + Math.round(-h / 24) + 'd') : h < 1 ? 'just now' : h < 24 ? Math.round(h) + 'h ago' : h < 24 * 60 ? Math.round(h / 24) + 'd ago' : Math.round(h / 720) + 'mo ago';
