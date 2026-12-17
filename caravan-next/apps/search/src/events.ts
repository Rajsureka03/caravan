/**
 * Events for universal search (Dec 14, 2026). Source: Caravan's events pipeline (events-pipeline/collect.py → events.json:
 * university calendars, Campus Engage, Localist, Eventbrite, Meetup, Luma, iCal), shipped with this Worker as a data file.
 *
 * Rules: details come only from the source record. A missing venue, end time or cost is "Not specified", never guessed.
 * Past events are left out; cancelled ones are marked and never count as exact matches. The same event listed twice
 * (same title, same start) is merged with both sources kept. Hard filters (date, free, online, school, city) are never
 * relaxed for exact matches; the related list may relax only the place and the topic, and says so on each card.
 */
import type { Criteria } from './criteria';

/** One record from events.json `cities[city].ev[region][]`. */
export interface RawEvent {
  id: string; title: string; start: string; end?: string | null; venue?: string | null; host?: string | null; school?: string | null;
  url?: string | null; free?: boolean | null; online?: boolean | null; tags?: string[]; source?: string | null; desc?: string | null;
  /** Venue [lat, lon], when the source gives it (live providers). */
  ll?: [number, number] | null;
  /** Canonical fields from the Crawl4AI worker (Dec 17, 2026; events-pipeline/crawl): canonical id, topic tags, price in
   *  USD (0 = free), in_person | virtual | hybrid, street address, and every platform that lists the event. */
  cid?: string; topics?: string[]; price?: number | null; loc?: 'in_person' | 'virtual' | 'hybrid' | null; addr?: string; via?: string[];
}
export interface EventsFile { generated: string; cities: Record<string, { ll: [number, number]; ev: Record<string, RawEvent[]> }> }

export const NS = 'Not specified';

export interface EventHit {
  id: string; title: string; start: string; end: string; venue: string; cost: string; online: string; host: string;
  school: string | null; city: string; url: string | null; summary: string | null; tags: string[];
  sources: { name: string; url: string | null }[]; checkedAt: string; cancelled: boolean; why?: string;
  /** Venue [lat, lon] when the source gave one (Eventbrite, some Meetup); the map looks the rest up by venue name. */
  ll?: [number, number] | null;
  /** How exact `ll` is (Dec 16, 2026): 'venue' from the source, 'campus' = the hosting school, 'city' = the city centre. */
  llp?: LocPrecision;
}
export type LocPrecision = 'venue' | 'campus' | 'city';
export interface EventsResult { exact: EventHit[]; related: EventHit[]; total: number; checkedAt: string; note?: string }

export interface FlatEvent extends RawEvent { city: string; llp?: LocPrecision }

/** Every event once (records repeat across region buckets), minus ids the link check removed. */
export function flatten(f: EventsFile, removed: Set<string> = new Set()): FlatEvent[] {
  const byId = new Map<string, FlatEvent>();
  for (const [city, c] of Object.entries(f.cities))
    for (const list of Object.values(c.ev)) for (const e of list)
      if (e && e.id && !removed.has(e.id) && !byId.has(e.id)) byId.set(e.id, { ...e, city });
  return [...byId.values()];
}

/**
 * Gives every in-person event a place to measure distance from (Dec 16, 2026). Most pipeline events carry no venue
 * coordinates, so: the source's venue point when there is one; else the hosting school's campus (IPEDS lat/lon, matched
 * by name or alias); else the city centre. Online events get none. The precision travels with the point, so the app
 * says "About 2 mi" for campus and city points and never presents them as the venue.
 */
export function locate(list: FlatEvent[], schools: [number, string, string, string, string, number, number, ...unknown[]][], cityLL: Record<string, [number, number]>): FlatEvent[] {
  const campus = new Map<string, [number, number]>();
  for (const r of schools) {
    const lat = Number(r[5]), lon = Number(r[6]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || (!lat && !lon)) continue;
    for (const n of [r[1], ...String(r[2] || '').split(/\s{2,}|,|\|/)]) { const k = norm(n || ''); if (k.length >= 4 && !campus.has(k)) campus.set(k, [lat, lon]); }
  }
  // "University of Pittsburgh" → "University of Pittsburgh-Pittsburgh Campus": the shortest school name that starts with it.
  const keys = [...campus.keys()], memo = new Map<string, [number, number] | undefined>();
  const campusOf = (name: string) => {
    const k = norm(name);
    if (memo.has(k)) return memo.get(k);
    const v = campus.get(k) ?? campus.get(keys.filter(x => x.startsWith(k + ' ')).sort((a, b) => a.length - b.length)[0] ?? '');
    memo.set(k, v); return v;
  };
  return list.map(e => {
    if (e.ll && e.ll.length === 2) return { ...e, llp: 'venue' as const };
    if (e.online === true) return e;
    const s = e.school ? campusOf(e.school) : undefined;
    if (s) return { ...e, ll: s, llp: 'campus' as const };
    const c = cityLL[e.city];
    return c ? { ...e, ll: c, llp: 'city' as const } : e;
  });
}

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const CANCELLED = /\b(cancel+ed|postponed)\b/i;

/** Light stemming so "workshops" finds "workshop" and "celebrating" finds "celebration". */
const stem = (t: string) => t.replace(/(ings?|ations?|ers?|es|s)$/, '');

/** Small synonym sets for topic words people type. */
const SYN: Record<string, string[]> = {
  diwali: ['diwali', 'deepavali', 'festival of lights'], holi: ['holi'], garba: ['garba', 'navratri', 'dandiya'],
  'lunar': ['lunar new year', 'chinese new year', 'spring festival'], eid: ['eid', 'iftar'], cultural: ['cultural', 'culture', 'heritage', 'international'],
  music: ['music', 'concert', 'band', 'dj', 'jazz', 'orchestra'], career: ['career', 'job', 'internship', 'recruit', 'networking'],
  networking: ['networking', 'mixer', 'career'], food: ['food', 'dinner', 'lunch', 'potluck', 'tasting', 'cook'], sports: ['sports', 'soccer', 'cricket', 'basketball', 'run', 'yoga', 'fitness'],
  faith: ['faith', 'church', 'mosque', 'temple', 'prayer', 'bible', 'worship'], language: ['language', 'conversation', 'exchange'],
  hackathon: ['hackathon', 'hack'], dance: ['dance', 'salsa', 'bachata', 'bollywood', 'kpop'], art: ['art', 'arts', 'gallery', 'museum', 'exhibit'],
  party: ['party', 'social', 'night out'], social: ['social', 'mixer', 'meetup', 'hangout'], workshop: ['workshop', 'seminar', 'session', 'class', 'training'],
};
function termMatches(term: string, hay: string): boolean {
  const alts = SYN[term] ?? Object.entries(SYN).find(([k]) => stem(k) === stem(term))?.[1] ?? [term];
  return alts.some(a => {
    const s = stem(norm(a));
    return s.length >= 3 ? new RegExp(`(^| )${s.replace(/ /g, ' ')}`).test(hay) : hay.split(' ').includes(norm(a));
  });
}

function cost(e: RawEvent): string {
  if (e.free === true || e.price === 0) return 'Free';
  if (typeof e.price === 'number' && e.price > 0) return `$${Number.isInteger(e.price) ? e.price : e.price.toFixed(2)}`;
  const m = (e.desc || '').match(/\$\s?\d+(?:\.\d{2})?(?:\s?[-–]\s?\$?\d+(?:\.\d{2})?)?/);
  if (m) return m[0].replace(/\s+/g, '');
  if (e.free === false) return 'Paid (price not listed)';
  return NS;
}

/** Venue, then the street address when the source gave one ("Cultural Arts Center · 10 College St, Norcross, GA"). */
function where(e: RawEvent): string {
  const v = (e.venue || '').trim(), a = (e.addr || '').trim();
  const both = v && a && !a.toLowerCase().includes(v.toLowerCase()) ? `${v} · ${a}` : v || a;
  return both || (e.online || e.loc === 'virtual' ? 'Online' : NS);
}

function toHit(e: FlatEvent, checkedAt: string, why?: string): EventHit {
  return {
    id: e.id, title: e.title.trim(), start: e.start, end: e.end || NS, venue: where(e),
    cost: cost(e), online: e.loc === 'hybrid' ? 'Hybrid' : e.online === true || e.loc === 'virtual' ? 'Online' : e.online === false ? 'In person' : NS,
    host: (e.host || '').trim() || NS, school: e.school || null, city: e.city, url: e.url || null,
    summary: e.desc ? e.desc.replace(/\s+/g, ' ').trim().slice(0, 240) : null, tags: [...new Set([...(e.tags || []), ...(e.topics || [])])].slice(0, 4),
    sources: e.via?.length ? e.via.map(name => ({ name, url: e.url || null })) : [{ name: e.source || 'Caravan events pipeline', url: e.url || null }], checkedAt, cancelled: CANCELLED.test(e.title + ' ' + (e.desc || '')), ...(why ? { why } : {}), ...(e.ll ? { ll: e.ll, llp: e.llp ?? 'venue' } : {}),
  };
}

/** Merges the same event listed by two sources (same normalized title, same start minute). */
export function dedupe(list: FlatEvent[]): FlatEvent[][] {
  const groups = new Map<string, FlatEvent[]>();
  for (const e of list) {
    const k = norm(e.title).slice(0, 80) + '|' + new Date(e.start).toISOString().slice(0, 16);
    const g = groups.get(k); if (g) g.push(e); else groups.set(k, [e]);
  }
  return [...groups.values()];
}

/** Search the pipeline events with the member's criteria. `now` is when the search runs. */
export function searchEvents(all: FlatEvent[], c: Criteria, now: Date, checkedAt: string, limits = { exact: 12, related: 6 }): EventsResult {
  const h = c.hard, t0 = now.getTime();
  const from = h.from ? Date.parse(h.from) : t0, to = h.to ? Date.parse(h.to) : Infinity;
  const inTime = (e: RawEvent) => { const s = Date.parse(e.start); return Number.isFinite(s) && s >= Math.max(from, t0 - 3_600_000) && s <= to; };
  const strict = (e: FlatEvent) => inTime(e) && (!h.free || e.free === true) && (h.online === undefined || e.online === h.online);
  const schoolOk = (e: FlatEvent) => !h.school || norm(e.school || '') === norm(h.school.name);
  const cityOk = (e: FlatEvent) => {
    if (h.school) return norm(e.city.split(',')[0]!) === norm(h.school.city) && e.city.endsWith(', ' + h.school.state);
    return !h.city || e.city === h.city;
  };
  const hay = (e: RawEvent) => norm([e.title, e.desc, e.host, e.venue, (e.tags || []).join(' ')].join(' '));
  const terms = c.terms;
  const score = (e: RawEvent) => { const s = hay(e); return terms.filter(t => termMatches(t, s)).length; };

  const exact: { e: FlatEvent; group: FlatEvent[] }[] = [], related: { e: FlatEvent; group: FlatEvent[]; why: string; rank: number }[] = [];
  let total = 0;
  for (const group of dedupe(all.filter(strict))) {
    const e = group[0]!, hits = terms.length ? score(e) : 0, cancelled = CANCELLED.test(e.title + ' ' + (e.desc || ''));
    const place = schoolOk(e) && (h.school || cityOk(e));
    const topicAll = !terms.length || hits === terms.length;
    if (place && topicAll && !cancelled) { exact.push({ e, group }); total++; continue; }
    // Related: same hard filters on time/cost/format, but either nearby instead of the named place, or a partial topic match.
    if (cancelled && place && topicAll) { related.push({ e, group, why: 'Cancelled by the host', rank: 0 }); continue; }
    if (!topicAll && hits > 0 && (place || cityOk(e))) related.push({ e, group, why: `Matches ${hits} of ${terms.length} search words`, rank: hits });
    else if (topicAll && !place && h.school && cityOk(e)) related.push({ e, group, why: `In ${h.school.city}, not listed by ${h.school.short}`, rank: 0.5 });
  }
  const byStart = (a: { e: RawEvent }, b: { e: RawEvent }) => Date.parse(a.e.start) - Date.parse(b.e.start);
  exact.sort(byStart);
  related.sort((a, b) => b.rank - a.rank || byStart(a, b));
  const withSources = (x: { e: FlatEvent; group: FlatEvent[] }, why?: string) => {
    const hit = toHit(x.e, checkedAt, why);
    for (const o of x.group.slice(1)) if (!hit.sources.some(s => s.url === o.url)) hit.sources.push({ name: o.source || 'Caravan events pipeline', url: o.url || null });
    return hit;
  };
  return {
    exact: exact.slice(0, limits.exact).map(x => withSources(x)),
    related: related.slice(0, limits.related).map(x => withSources(x, x.why)),
    total, checkedAt,
  };
}
