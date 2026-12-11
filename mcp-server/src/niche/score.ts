// Scoring (Pass 282): per-theme evidence by source, recency decay, cross-source intersection boost, noise floors.
import type { Normalized } from './normalize.js';
import type { NicheSettings, NicheTheme, Source, UserNicheProfile, ThemeStrength } from './schemas.js';
import { labelOf, kindOf } from './taxonomy.js';
import { areaLabel, SENSITIVE_TOPICS } from './privacy.js';

export const HALF_LIFE_DAYS = 45;
export const SOURCE_FLOOR = 0.8;        // evidence a source needs before it counts toward an intersection
export const CROSS_BOOST = 0.6;         // x1 / x1.6 / x2.2 for 1 / 2 / 3 sources
const decay = (at: string, now: number) => Math.pow(0.5, Math.max(0, (now - Date.parse(at)) / 864e5) / HALF_LIFE_DAYS);

export const PLACE_W = (v: { visits: number; dwell_min: number | null; source: string }) =>
  (v.source === 'review' ? 1.5 : v.source === 'saved_place' ? 0.8 : 1) * (1 + Math.log2(Math.max(1, v.visits))) + ((v.dwell_min || 0) >= 20 ? 0.5 : 0);
export const EVENT_W: Record<string, number> = { attended: 3, going: 2, registered: 2, interested: 1, skipped: -0.5 };
export const ROLE_X: Record<string, number> = { organizer: 1.4, contributor: 1.2, attendee: 1 };
export const THREAD_W = (t: { source: string; engagement: { votes: number }; authored: boolean }) =>
  t.source === 'thread' ? 2 : t.source === 'reply' ? 1.5 + (t.engagement.votes >= 2 ? 0.5 : 0) : t.source === 'feed_post' ? 1.5 : t.source === 'class_post' ? 1.2 : 0.7;

type Acc = { by: Record<Source, number>; n: Record<Source, number>; areas: Map<string, number>; last: string; co: Map<string, number> };

export function buildProfile(N: Normalized, st: NicheSettings, now = Date.now(), contexts: string[] = []): UserNicheProfile {
  const T = new Map<string, Acc>();
  const acc = (k: string) => { let a = T.get(k); if (!a) T.set(k, a = { by: { place: 0, event: 0, thread: 0 }, n: { place: 0, event: 0, thread: 0 }, areas: new Map(), last: '', co: new Map() }); return a; };
  const hit = (keys: string[], src: Source, w: number, at: string, area?: string) => {
    keys = keys.filter(k => st.allow_sensitive_topics || !SENSITIVE_TOPICS.has(k));
    for (const k of keys) { const a = acc(k); a.by[src] += w * decay(at, now); a.n[src]++; if (at > a.last) a.last = at; if (area) a.areas.set(area, (a.areas.get(area) || 0) + 1);
      for (const o of keys) if (o !== k) a.co.set(o, (a.co.get(o) || 0) + 1); }
  };
  for (const v of N.visits) hit(v.tags, 'place', PLACE_W(v), v.last_seen, areaLabel(v.area));
  for (const e of N.events) hit(e.tags, 'event', (EVENT_W[e.status] ?? 0) * (ROLE_X[e.role] ?? 1), e.starts_at, areaLabel(e.area));
  for (const t of N.threads) hit(t.topic_tags, 'thread', THREAD_W(t), t.created_at);

  const themes: NicheTheme[] = [];
  for (const [key, a] of T) {
    if (st.hidden.includes(key)) continue;
    const sources = (Object.keys(a.by) as Source[]).filter(s => a.by[s] >= SOURCE_FLOOR);
    const items = a.n.place + a.n.event + a.n.thread, k = sources.length;
    const base = Math.sqrt(Math.max(0, a.by.place)) + Math.sqrt(Math.max(0, a.by.event)) + Math.sqrt(Math.max(0, a.by.thread));   // diminishing returns per source
    let score = base * (1 + CROSS_BOOST * Math.max(0, k - 1));
    const pinned = st.pinned.includes(key);
    if (!pinned && (k === 0 || (k === 1 && items < 3) || (key.startsWith('tag:') && items < 2))) continue;   // isolated or one-off: noise
    if (pinned) score = Math.max(score, 99);
    const conf = Math.round((1 - Math.exp(-score / 4)) * 100) / 100;
    const strength: ThemeStrength = k >= 2 && conf >= 0.6 ? 'strong' : conf >= 0.45 ? 'likely' : 'emerging';
    const ev: string[] = [];
    const topArea = [...a.areas.entries()].sort((x, y) => y[1] - x[1])[0]?.[0];
    if (a.n.place) ev.push(`${a.n.place} ${a.n.place === 1 ? 'place' : 'places'} you go to${topArea ? ' around ' + topArea : ''}`);
    if (a.n.event) ev.push(`${a.n.event} ${a.n.event === 1 ? 'event' : 'events'}`);
    if (a.n.thread) ev.push(a.n.thread === 1 ? 'something you wrote or saved' : `${a.n.thread} things you wrote or saved`);
    themes.push({ key, label: st.renamed[key] || labelOf(key), kind: kindOf(key), by_source: { place: r2(a.by.place), event: r2(a.by.event), thread: r2(a.by.thread) }, sources,
      score: r2(score), confidence: conf, strength, evidence: ev, areas: [...a.areas.keys()].slice(0, 3), last_seen: a.last.slice(0, 10), ...(pinned ? { pinned } : {}) });
  }
  themes.sort((x, y) => Number(!!y.pinned) - Number(!!x.pinned) || y.score - x.score);
  const keep = new Set(themes.map(t => t.key)), pairs: UserNicheProfile['pairs'] = [];
  for (const t of themes) for (const [o, n] of T.get(t.key)!.co) if (keep.has(o) && t.key < o && n >= 2) pairs.push({ a: t.key, b: o, together: n });
  pairs.sort((x, y) => y.together - x.together);
  const areaCount = new Map<string, number>(); for (const t of themes) for (const ar of t.areas) areaCount.set(ar, (areaCount.get(ar) || 0) + 1);
  const ctx = [...new Set([...contexts, ...[...areaCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0])])].filter(Boolean);
  return { themes: themes.slice(0, 12), pairs: pairs.slice(0, 6), contexts: ctx, tone: { voice: 'warm', length: 'short' },
    counts: { place: N.visits.length, event: N.events.length, thread: N.threads.length }, dropped: N.dropped, settings: st, generated_at: new Date(now).toISOString() };
}
const r2 = (x: number) => Math.round(x * 100) / 100;
