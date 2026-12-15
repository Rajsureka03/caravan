/**
 * Matching for the search intent engine (Dec 14, 2026): turns a classified `Intent` into ranked results per category.
 * Pure functions over the sample data, so they are deterministic and unit-tested. A real backend replaces the data
 * source (Supabase RPCs or the Worker API), not these signatures: each ranker takes the intent and returns items with a
 * short, honest reason ("Same home country", "Speaks Spanish") that the card shows.
 */
import type { Intent } from './intent';
import { normalize } from './intent';
import { PEERS, type Peer } from './samples/peers';
import { CIRCLES, hubById, type Circle } from './samples/hubs';
import { LISTINGS, LISTING_CATEGORY_LABEL, type Listing } from './samples/listings';

/** Flags by country, to match groups whose members come from a country. */
const FLAG: Record<string, string> = Object.fromEntries([
  ...PEERS.map(p => [p.home, p.flag]),
  ['Nepal', '🇳🇵'], ['Sri Lanka', '🇱🇰'], ['Vietnam', '🇻🇳'], ['Taiwan', '🇹🇼'], ['United Kingdom', '🇬🇧'],
]);

export interface Hit<T> { item: T; score: number; reasons: string[] }

const STOP = new Set(['the', 'a', 'an', 'in', 'on', 'at', 'for', 'to', 'of', 'and', 'or', 'with', 'me', 'my', 'i', 'is', 'are', 'any',
  'find', 'show', 'looking', 'want', 'need', 'who', 'what', 'where', 'near', 'some', 'students', 'student', 'people', 'from', 'this', 'that']);
/** Content words of the query, for overlap scoring. */
export const queryWords = (q: string) => normalize(q).trim().split(' ').filter(w => w.length > 2 && !STOP.has(w));
const overlap = (words: string[], text: string) => { const t = normalize(text); return words.filter(w => t.includes(` ${w}`)).length; };

/** Peers for "people" and international queries. Hard filters only when the query is explicit; otherwise soft boosts. */
export function rankPeers(intent: Intent, list: Peer[] = PEERS): Hit<Peer>[] {
  const e = intent.extracted_entities, loc = intent.location_scope, words = queryWords(intent.query);
  const wantAbroad = loc.region === 'abroad' || e.study_status === 'Study abroad' || e.study_status === 'Exchange';
  const hits = list.map(p => {
    let score = 0; const reasons: string[] = [];
    if (e.home_country && p.home === e.home_country) { score += 4; reasons.push(`From ${p.home}`); }
    if (e.language && p.languages.includes(e.language)) { score += 4; reasons.push(`Speaks ${e.language}`); }
    if (e.university && p.university === e.university) { score += 3; reasons.push(p.university); }
    if (e.major && p.major === e.major) { score += 2; reasons.push(p.major); }
    if (e.study_status && p.status === e.study_status) { score += 2; reasons.push(p.status); }
    if (loc.source === 'explicit' && (p.city === loc.place || p.country === loc.place || p.country === e.host_country)) { score += 3; reasons.push(`In ${p.city}`); }
    else if (loc.source !== 'explicit' && p.city === loc.place.replace(/ \(.*\)$/, '')) { score += 2; reasons.push('Near you'); }
    if (wantAbroad === (p.region === 'abroad')) score += 1.5;
    const o = overlap(words, `${p.interests.join(' ')} ${p.helps} ${p.major}`);
    if (o) { score += o * 1.5; const i = p.interests.find(x => words.some(w => normalize(x).includes(` ${w}`))); if (i) reasons.push(`Into ${i}`); }
    return { item: p, score, reasons };
  });
  // An explicit place or home country that some peers match: keep only those, so "students from Nigeria" never shows Brazil.
  const strict = (h: Hit<Peer>) => (!e.home_country || h.item.home === e.home_country)
    && (loc.source !== 'explicit' || h.item.city === loc.place || h.item.country === loc.place || h.item.country === e.host_country);
  const pool = hits.some(strict) && (e.home_country || loc.source === 'explicit') ? hits.filter(strict) : hits;
  return pool.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
}

/** Groups (circles, clubs, study groups, cultural associations). */
export function rankGroups(intent: Intent, list: Circle[] = CIRCLES): Hit<Circle>[] {
  const e = intent.extracted_entities, loc = intent.location_scope, words = queryWords(intent.query);
  return list.map(c => {
    const hub = hubById(c.hub); let score = 0; const reasons: string[] = [];
    if (hub && loc.source === 'explicit' && (hub.city === loc.place || hub.country === loc.place)) { score += 3; reasons.push(`In ${hub.city}`); }
    if (hub && loc.region === 'abroad' && hub.country !== 'United States') score += 1.5;
    if (hub && loc.region === 'us' && hub.country === 'United States') score += 1;
    if (e.home_country && c.flags.includes(FLAG[e.home_country] ?? '-')) { score += 3; reasons.push(`Members from ${e.home_country}`); }
    if (e.study_status === 'Incoming' && c.topic === 'arrival') { score += 2; reasons.push('For new arrivals'); }
    if (['F-1', 'OPT', 'CPT'].includes(e.study_status ?? '') && c.topic === 'visa') { score += 2; reasons.push('Visa questions'); }
    if (e.item === 'sublet' || e.item === 'room') { if (c.topic === 'housing') score += 2; }
    const o = overlap(words, `${c.name} ${c.topic} ${c.place}`); if (o) { score += o * 2; reasons.push('Matches your search'); }
    return { item: c, score, reasons };
  }).sort((a, b) => b.score - a.score || b.item.members - a.item.members);
}

/** Marketplace listings: item words, price ceiling, sold items last. */
export function rankListings(intent: Intent, list: Listing[] = LISTINGS): Hit<Listing>[] {
  const e = intent.extracted_entities, words = queryWords(intent.query);
  const hits = list.filter(l => l.status !== 'sold' && (e.price_max === undefined || l.price <= e.price_max)).map(l => {
    let score = overlap(words, `${l.title} ${l.description} ${LISTING_CATEGORY_LABEL[l.category]} ${l.area}`) * 2; const reasons: string[] = [];
    if (e.item && normalize(`${l.title} ${l.category}`).includes(` ${e.item.split(' ')[0]}`)) { score += 3; reasons.push(`Matches “${e.item}”`); }
    if (e.price_max !== undefined) reasons.push(e.price_max === 0 ? 'Free' : `Under $${e.price_max}`);
    if (l.verified) score += 0.5;
    return { item: l, score: score - l.postedDaysAgo * 0.05, reasons };
  });
  return hits.sort((a, b) => b.score - a.score);
}

/** Generic text re-rank for events and posts that come from the API. Stable: ties keep the API's own order. */
export function rankByText<T>(q: string, items: T[], text: (t: T) => string): T[] {
  const words = queryWords(q);
  if (!words.length) return items;
  return items.map((t, i) => ({ t, i, s: overlap(words, text(t)) })).sort((a, b) => b.s - a.s || a.i - b.i).map(x => x.t);
}
