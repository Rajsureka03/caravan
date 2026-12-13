/* Pass 416: search_feed, search_events, search_jobs, search_food, curate_platform_content.
 * Args: { query, keywords?, maxAgeHours?, sortBy?, workAuthFilters?, source?, limit } (+ city for food: which restaurants to read).
 * No lat / lng / radius anywhere: ranking is recency + keywords (+ work-authorization filters). */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { CurateContext, EventItem, FeedItem, FoodItem, JobItem, SearchArgs } from './types.js';
import { terms, score, sortScored, workAuthPass, ago } from './rank.js';
import { eventsAdapter, feedAdapter, foodAdapter, jobsAdapter } from './adapters.js';

const json = (v: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(v, null, 2) }], structuredContent: v as Record<string, unknown> });
const fail = (msg: string) => ({ content: [{ type: 'text' as const, text: msg }], isError: true });
export const searchArgs = {
  query: z.string().min(1).max(200).describe('What the member is looking for, in their words'),
  keywords: z.array(z.string().max(40)).max(12).optional().describe('Extra keywords to match'),
  maxAgeHours: z.number().int().min(1).max(24 * 365).optional().describe('Drop items older than this (events: starting within this many hours)'),
  sortBy: z.enum(['relevance', 'recent', 'keyword']).optional().describe('relevance = combined (default)'),
  workAuthFilters: z.object({ opt: z.boolean().optional(), cpt: z.boolean().optional(), sponsorship: z.boolean().optional(), hideNoSponsorship: z.boolean().optional() }).optional(),
  source: z.string().max(30).optional().describe('Only this source, e.g. youtube, instagram, eventbrite, meetup, campus_labs, workday, greenhouse, google_maps'),
  limit: z.number().int().min(1).max(50).default(12),
};
const pills = (s: { ageHours: number | null; matchedKeywords: string[] }, wa: any, src: string) => [ago(s.ageHours), wa?.supportsOpt && 'OPT', wa?.supportsCpt && 'CPT', wa?.mentionsVisaSponsorship && 'Sponsorship', wa?.status === 'no_sponsorship' && 'No sponsorship', src, ...s.matchedKeywords.slice(0, 3)].filter(Boolean) as string[];
function finish<T extends { scores?: any; workAuth?: any }>(L: T[], a: SearchArgs, kind: 'feed' | 'events' | 'jobs' | 'food', src: (x: T) => string) {
  let out = L.filter(x => workAuthPass(x.workAuth, a.workAuthFilters || {}));
  if (a.maxAgeHours) out = out.filter(x => { const h = x.scores.ageHours; return h == null ? kind === 'food' : kind === 'events' ? -h <= a.maxAgeHours! : h <= a.maxAgeHours!; });
  if (kind === 'events') out = out.filter(x => x.scores.recencyScore > 0);   // not already over
  const t = terms(a.query, a.keywords); if (t.length) out = out.filter(x => x.scores.keywordScore > 0);
  return sortScored(out, a.sortBy).slice(0, a.limit || 12).map(x => ({ ...x, pills: pills(x.scores, x.workAuth, src(x)) }));
}
const S = (s?: string) => (s || '').toLowerCase().replace(/[^a-z_]/g, '');
const mapsSrc = (s: string) => s === 'google' ? 'google_maps' : s;

export async function searchFeed(c: CurateContext, a: SearchArgs) {
  const t = terms(a.query, a.keywords), now = c.now ?? Date.now();
  const L = (await feedAdapter(c, a.query, t)).filter(x => !a.source || x.source === S(a.source));
  L.forEach(x => x.scores = score({ title: x.titleOrCaption, tags: x.topicTags, body: x.creatorName, date: x.publishedAt, workAuth: x.workAuth }, 'feed', t, a.workAuthFilters, now));
  return finish<FeedItem>(L, a, 'feed', x => x.source === 'youtube' ? 'YouTube' : 'Instagram');
}
export async function searchEvents(c: CurateContext, a: SearchArgs) {
  const t = terms(a.query, a.keywords), now = c.now ?? Date.now(), city = (a.city || '').toLowerCase();
  const L = (await eventsAdapter(c)).filter(x => (!a.source || x.source === S(a.source)) && (!city || x.city.toLowerCase().startsWith(city.split(',')[0])));
  L.forEach(x => x.scores = score({ title: x.title, tags: x.categoryTags, body: x.description + ' ' + x.organizerName, date: x.startTime, workAuth: x.workAuth }, 'events', t, a.workAuthFilters, now));
  return finish<EventItem>(L, a, 'events', x => x.source.replace('_', ' '));
}
export async function searchJobs(c: CurateContext, a: SearchArgs) {
  const t = terms(a.query, a.keywords), now = c.now ?? Date.now();
  const L = (await jobsAdapter(c, a.query)).filter(x => !a.source || x.source === S(a.source));
  L.forEach(x => x.scores = score({ title: x.roleTitle + ' ' + x.companyName, tags: x.tags, body: x.summary + ' ' + x.location, date: x.postedAt, workAuth: x.workAuth }, 'jobs', t, a.workAuthFilters, now));
  return finish<JobItem>(L, a, 'jobs', x => x.source);
}
/* Google rating / price for the top results (Places API New, Text Search). Pass 420. In-memory 6 h cache per isolate so repeat
 * searches don't spend the monthly free requests; nothing is written anywhere. */
const PLACES = new Map<string, { at: number; v: { rating?: number; priceLevel?: string; mapsUrl?: string; reviews?: number } | null }>();
const PRICE: Record<string, string> = { PRICE_LEVEL_FREE: 'Free', PRICE_LEVEL_INEXPENSIVE: '$', PRICE_LEVEL_MODERATE: '$$', PRICE_LEVEL_EXPENSIVE: '$$$', PRICE_LEVEL_VERY_EXPENSIVE: '$$$$' };
async function placesEnrich(c: CurateContext, L: FoodItem[]) {
  await Promise.all(L.map(async x => {
    const k = x.placeName + '|' + x.address; let hit = PLACES.get(k);
    if (!hit || Date.now() - hit.at > 6 * 3600e3) {
      try { const r = await c.fetch('https://places.googleapis.com/v1/places:searchText', { method: 'POST', signal: AbortSignal.timeout(6000),
          headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': String(c.env.GOOGLE_PLACES_KEY), 'X-Goog-FieldMask': 'places.rating,places.priceLevel,places.googleMapsUri,places.userRatingCount' },
          body: JSON.stringify({ textQuery: x.placeName + ', ' + x.address, maxResultCount: 1 }) });
        const p = r.ok ? (((await r.json()) as any).places || [])[0] : null;
        hit = { at: Date.now(), v: p ? { rating: p.rating, priceLevel: PRICE[p.priceLevel], mapsUrl: p.googleMapsUri, reviews: p.userRatingCount } : null }; PLACES.set(k, hit);
        if (PLACES.size > 500) PLACES.delete(PLACES.keys().next().value as string);
      } catch { return; }
    }
    if (hit.v) { if (hit.v.rating != null) x.rating = hit.v.rating; if (hit.v.priceLevel) x.priceLevel = hit.v.priceLevel; if (hit.v.mapsUrl) x.mapsUrl = hit.v.mapsUrl;
      if (!x.sources.includes('google')) x.sources.push('google'); const pl = (x as any).pills as string[] | undefined;
      if (pl) { if (x.rating != null) pl.splice(1, 0, '★ ' + x.rating.toFixed(1)); if (x.priceLevel) pl.splice(2, 0, x.priceLevel); } }
  }));
}
export async function searchFood(c: CurateContext, a: SearchArgs) {
  const city = (a.city || /\bin ([a-z .'-]+?)(,\s*[a-z]{2})?$/i.exec(a.query)?.[1] || '').trim();
  if (!city) return { needCity: true, note: 'Tell me the city (for example "ramen in Austin") and I will read that city\'s restaurants.', results: [] };
  const q = a.query.replace(new RegExp('\\bin ' + city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '.*$', 'i'), '').trim() || 'food';
  const t = terms(q, a.keywords), now = c.now ?? Date.now(), feed = await feedAdapter(c, q, t).catch(() => [] as FeedItem[]);
  const L = (await foodAdapter(c, city, feed)).filter(x => !a.source || x.sources.includes(mapsSrc(S(a.source)) as any));
  L.forEach(x => x.scores = score({ title: x.placeName, tags: x.cuisineTags, body: x.address + ' ' + x.socialPosts.map(p => p.title).join(' '), date: x.lastUpdatedAt }, 'food', t, undefined, now));
  const results = finish<FoodItem>(L, { ...a, workAuthFilters: undefined }, 'food', x => x.socialPosts.length ? x.socialPosts[0].source : 'Google Maps');
  if (c.mode === 'api' && c.env.GOOGLE_PLACES_KEY) await placesEnrich(c, results.slice(0, 3));   // live, never stored; 3 lookups per search
  return { city, results };
}

export function registerCurateTools(server: McpServer, c: CurateContext) {
  const wrap = (f: (a: SearchArgs) => Promise<unknown>) => async (a: any) => { try { return json({ mode: c.mode, results: await f(a) }); } catch (e) { return fail('Search failed: ' + (e as Error).message); } };
  const note = ' Ranked by recency + keyword match only (no location or distance). Each result carries scores {recencyScore, keywordScore, relevanceScore, matchedKeywords, ageHours}, workAuth when relevant, and display pills.';
  server.registerTool('search_feed', { title: 'Search the Caravan feed', description: 'YouTube videos and Instagram posts from Caravan\'s vetted creators plus their latest uploads.' + note, inputSchema: searchArgs }, wrap(a => searchFeed(c, a)));
  server.registerTool('search_events', { title: 'Search events', description: 'Upcoming events from Eventbrite, Meetup and Campus Labs (plus campus calendars). Optional city narrows which listings are read; it is not a distance ranking.' + note, inputSchema: { ...searchArgs, city: z.string().max(80).optional() } }, wrap(a => searchEvents(c, a)));
  server.registerTool('search_jobs', { title: 'Search jobs', description: 'Jobs from Workday and Greenhouse (and other company boards Caravan audits) with an OPT / CPT / sponsorship parse of the posting\'s own words. Never infers sponsorship that the posting does not state.' + note, inputSchema: searchArgs }, wrap(a => searchJobs(c, a)));
  server.registerTool('search_food', { title: 'Search food', description: 'Restaurants in a city (OpenStreetMap places with Google Maps links) merged with YouTube / Instagram mentions. Give the city in `city` or the query ("ramen in Austin").' + note, inputSchema: { ...searchArgs, city: z.string().max(80).optional() } }, async (a: any) => { try { return json({ mode: c.mode, ...(await searchFood(c, a)) }); } catch (e) { return fail('Search failed: ' + (e as Error).message); } });
  server.registerTool('curate_platform_content', { title: 'Curate across Caravan', description: 'Runs feed, events, jobs (and food when a city is given) for one query and returns the top items per section.' + note,
    inputSchema: { ...searchArgs, city: z.string().max(80).optional(), sections: z.array(z.enum(['feed', 'events', 'jobs', 'food'])).optional() } }, async (a: any) => {
    const want = new Set(a.sections || ['feed', 'events', 'jobs', 'food']), per = Math.max(3, Math.min(10, a.limit || 6)), b = { ...a, limit: per };
    const [feed, events, jobs, food] = await Promise.allSettled([want.has('feed') ? searchFeed(c, b) : [], want.has('events') ? searchEvents(c, b) : [], want.has('jobs') ? searchJobs(c, b) : [], want.has('food') ? searchFood(c, b) : { results: [] }]);
    const v = (r: PromiseSettledResult<any>) => r.status === 'fulfilled' ? r.value : { error: (r.reason as Error).message };
    return json({ mode: c.mode, query: a.query, feed: v(feed), events: v(events), jobs: v(jobs), food: v(food) });
  });
}
