/* Curated Feed: real YouTube + Instagram videos for a member's city and topics (Nov 27, 2026).
 *
 *   GET /api/curated-feed?city=New%20York%2C%20NY&topics=food,housing&platform=all&limit=40[&cursor=...][&refresh=1]
 *     -> { items: FeedItem[], next: cursor | null (pass it back for the next page), total, mode: 'live' | 'partial' | 'fallback', sources: {...}, notes: string[], generatedAt }
 *
 * Everything is fetched HERE, on the server, so the page never scrapes YouTube/Instagram and never hits CORS walls.
 * Sources, each optional (whatever is missing falls back, so the Feed is never empty):
 *   YouTube  1. YOUTUBE_API_KEY      -> Data API v3: search.list (embeddable videos, per topic + city) + videos.list
 *                                       (duration, embeddable flag, view counts). ~100 quota units per topic searched.
 *            2. channel RSS feeds    -> always on, no key, no quota: Caravan's channel list (curatedSeed.ts SEED_CHANNELS)
 *                                       + CURATED_YT_CHANNELS (comma-separated UC... ids). With a key, pages keep coming.
 *            3. fallback             -> Caravan's own curated list (curatedSeed.ts, every id checked embeddable).
 *   Instagram  IG_GRAPH_TOKEN       -> Instagram's official Graph API (Dec 11, 2026; replaced the Apify scraper):
 *                                       Caravan's own professional account's posts, and, with IG_GRAPH_BUSINESS_ID
 *                                       (Facebook-login token), Business Discovery for public business/creator
 *                                       accounts in CURATED_IG_HANDLES. Optional INSTAGRAM_SEED_POSTS = post/reel URLs
 *                                       the team picked. Caravan's own hand-picked public posts (SEED_IG) always show.
 * Results are cached in R2 (SHARE_BUCKET, key cfeed/v4/...) for 6 hours per city + topics, so quotas last.
 * Every item is normalized to one schema and ranked by curateFeedItems() before it leaves the server.
 */
import { SEED_YT, SEED_YT_ALL, SEED_CHANNELS, SEED_IG, METRO_LL } from './curatedSeed';

import { feedBadIds, feedKey } from './feedBad';
type R2 = { get(k: string): Promise<{ text(): Promise<string> } | null>; put(k: string, v: string): Promise<unknown> };
export type CuratedFeedEnv = {
  YOUTUBE_API_KEY?: string; CURATED_YT_CHANNELS?: string;
  IG_GRAPH_TOKEN?: string; IG_GRAPH_BUSINESS_ID?: string; CURATED_IG_HANDLES?: string; INSTAGRAM_SEED_POSTS?: string;
  SHARE_BUCKET?: R2; CFEED_FETCH?: typeof fetch;   // tests only
};

/** One video or post, whatever platform it came from. */
export interface FeedItem {
  id: string;                         // "youtube:<videoId>" | "instagram:<shortcode>"
  platform: 'youtube' | 'instagram';
  title: string;
  creator: string;
  thumbnailUrl: string;
  embedUrl: string;                   // lite embed: the page mounts it only when the member taps play
  originalUrl: string;                // "Open in YouTube / Instagram" fallback
  publishedAt: string | null;
  relevanceScore: number;             // 0..1, from curateFeedItems
  tags: string[];                     // topic keys matched (student, nightlife, housing, ...)
  durationSec?: number | null;
  isShort?: boolean;
  views?: number | null;
  city?: string;
  source?: 'youtube-api' | 'youtube-rss' | 'ig-graph' | 'seed' | 'team-pick';
}
export type UserPreferences = { topics: string[]; city?: string; metro?: string | null; creators?: string[]; seen?: string[] };

// ---------- topics ----------
export const TOPICS: Record<string, { label: string; query: string; words: RegExp; hashtags: string[] }> = {
  student:     { label: 'Student life', query: 'international student life', words: /\b(student|college|campus|university|dorm|freshman|grad school|semester|orientation|day in (the|my) life|uni)\b/i, hashtags: ['internationalstudents', 'studentlife'] },
  nightlife:   { label: 'Nightlife & parties', query: 'nightlife salsa night party', words: /\b(night ?life|party|parties|club|bar|bars|salsa|bachata|dance night|dj|karaoke|night market|after dark)\b/i, hashtags: ['nightlife'] },
  housing:     { label: 'Housing', query: 'apartment hunting tips for students renting', words: /\b(housing|apartment|rent|renting|lease|roommate|sublet|dorm tour|landlord|neighbou?rhoods? to live|where to live|moving to)\b/i, hashtags: ['apartmenthunting'] },
  immigration: { label: 'Immigration & H-1B', query: 'F-1 OPT H-1B visa guide international students', words: /\b(visa|f-?1|opt|stem opt|cpt|h-?1b|green card|immigration|uscis|i-?20|sevis|work permit|consulate)\b/i, hashtags: ['f1visa', 'h1b', 'optstudents'] },
  food:        { label: 'Food', query: 'food tour international food', words: /\b(food|eat|eats|eating|restaurant|restaurants|cuisine|dish|tacos?|ramen|dim sum|biryani|bbq|bakery|market|street food|chinatown|koreatown|menu|jollof|pho|halal)\b/i, hashtags: ['foodie'] },
  academics:   { label: 'Academics & courses', query: 'university study tips courses', words: /\b(academic|academics|course|courses|class|classes|study|studying|exam|professor|lecture|gpa|library|major|degree|masters?|phd)\b/i, hashtags: ['studytips'] },
  community:   { label: 'International community', query: 'cultural festival community', words: /\b(festival|parade|carnival|diwali|lunar new year|eid|holi|independence day|cultural|culture|community|diaspora|heritage|celebrat\w*)\b/i, hashtags: ['internationalcommunity'] },
};
const TOPIC_KEYS = Object.keys(TOPICS);
const CAT_TOPICS: Record<string, string[]> = { food: ['food'], night: ['nightlife'], festival: ['community'], event: ['community'], meetup: ['student', 'community'] };

// ---------- quality rules ----------
const INTL = /\b(international|f-?1|j-?1|opt|cpt|h-?1b|visa|i-?20|abroad|immigrant|immigration|expat|newcomer|first (week|month|year|day) in|moving to (the )?(us|usa|u\.s\.|america)|life in (the )?(us|usa|america)|in america|indian|chinese|korean|nigerian|desi|latino|african|asian|cultur\w*|diaspora|study in (the )?(us|usa)|student|college|campus|university|grad school)\b/i;
const CLICKBAIT = /(you won'?t believe|gone wrong|shocking|must watch|insane|prank|exposed|\bscam\b|giveaway|\bfree money\b|reaction|clickbait|!!!|\?\?\?|😱|🤯)/i;
const EDUCATIONAL = /\b(guide|tips|how to|explained|step[- ]by[- ]step|what to know|checklist|faq|everything you need|beginner|first[- ]timers?|tutorial|walk(ing)? tour)\b/i;
const capsRatio = (t: string) => { const L = t.replace(/[^A-Za-z]/g, ''); return L.length < 12 ? 0 : (L.replace(/[^A-Z]/g, '').length / L.length); };
const norm = (t: string) => t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g, ' ').replace(/\b(the|a|an|in|at|of|and|to|for|with|on|nyc|vlog|4k|hd|202\d)\b/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48);
const miles = (a: [number, number], b: [number, number]) => { const R = Math.PI / 180, dLa = (b[0] - a[0]) * R, dLo = (b[1] - a[1]) * R; const q = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * R) * Math.cos(b[0] * R) * Math.sin(dLo / 2) ** 2; return 7918 * Math.asin(Math.sqrt(q)); };

/** Metro for a city: the Caravan metro it is in or within 45 miles of (null if none). */
export function metroFor(city: string | undefined, ll?: [number, number] | null): string | null {
  if (city && METRO_LL[city]) return city;
  if (!ll) return null;
  let best: string | null = null, bm = 46;
  for (const [m, p] of Object.entries(METRO_LL)) { const d = miles(ll, p); if (d < bm) { bm = d; best = m; } }
  return best;
}

/**
 * Score, filter and rank items for one member. Pure function (also used by the tests).
 *   topic match 40% · local (city) 20% · trusted creator 10% · recency 15% · engagement 10% · educational 5%
 *   minus 0.35 for clickbait; drops duplicates (same id, or same creator + near-identical title), seen items,
 *   and anything under 30 s unless it is a Short/Reel that clearly matches a topic.
 */
export function curateFeedItems(items: FeedItem[], prefs: UserPreferences): FeedItem[] {
  const want = (prefs.topics || []).filter(t => TOPICS[t]);
  const topics = want.length ? want : TOPIC_KEYS;
  const creators = new Set((prefs.creators || []).map(c => c.toLowerCase().replace(/^@/, '')));
  const seen = new Set(prefs.seen || []), ids = new Set<string>(), titles = new Set<string>();
  const now = Date.now(), out: FeedItem[] = [];
  // Dec 2, 2026 (Raj): the Feed turns over every day. A small per-day shuffle (same all day, different tomorrow) plus a lift
  // for videos posted in the last 2 / 7 days, so the top of the Feed changes daily without losing relevance.
  const day = new Date(now).toISOString().slice(0, 10);
  const dayMix = (id: string) => { let h = 2166136261; for (const ch of day + '|' + id) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };
  for (const it of items) {
    if (!it || !it.id || ids.has(it.id) || seen.has(it.id)) continue;
    const text = `${it.title} ${(it.tags || []).join(' ')}`;
    const matched = topics.filter(k => TOPICS[k].words.test(text) || (it.tags || []).includes(k));
    const allMatched = TOPIC_KEYS.filter(k => TOPICS[k].words.test(text) || (it.tags || []).includes(k));
    const topicScore = matched.length ? Math.min(1, 0.6 + 0.2 * matched.length) : 0;
    if (want.length && !matched.length) continue;                                         // member picked topics: stay on them
    const d = it.durationSec;
    const highValue = topicScore >= 0.6 && ((it.views || 0) >= 1000 || EDUCATIONAL.test(it.title) || creators.has((it.creator || '').toLowerCase().replace(/^@/, '')));
    if (d != null && d > 0 && d < 30 && !((it.isShort || it.platform === 'instagram') && highValue)) continue;   // under 30 s: only high-value Shorts/Reels
    if (d != null && d > 3 * 3600) continue;                                              // multi-hour livestream recordings
    const tkey = norm(it.creator || '') + '|' + norm(it.title);
    if (titles.has(tkey) || titles.has('|' + norm(it.title))) continue;
    const bait = CLICKBAIT.test(it.title) || capsRatio(it.title) > 0.6;
    // Dec 11, 2026 (Raj): vetted channels first; open YouTube search results must earn their place: no clickbait, a real
    // thumbnail, an on-topic title, and either an international/newcomer angle or the member's own city.
    if (it.source === 'youtube-api') {
      if (bait || !/^https:\/\//.test(it.thumbnailUrl || '')) continue;
      const cityHit = !!prefs.metro && norm(text).includes(norm(cityName(prefs.metro)));
      if (!allMatched.length || !(INTL.test(text) || cityHit)) continue;
    }
    const local = !prefs.metro ? 0.5 : it.city && (it.city === prefs.metro || metroFor(it.city) === prefs.metro) ? 1 : 0;
    const ageDays = it.publishedAt ? (now - Date.parse(it.publishedAt)) / 864e5 : 365;
    const recency = isNaN(ageDays) ? 0.3 : Math.max(0, 1 - Math.min(ageDays, 1460) / 1460);
    const engage = it.views ? Math.min(1, Math.log10(1 + it.views) / 6) : 0.4;
    const trusted = creators.has((it.creator || '').toLowerCase().replace(/^@/, '')) ? 1 : 0;
    const edu = EDUCATIONAL.test(it.title) ? 1 : 0;
    let s = 0.40 * topicScore + 0.20 * local + 0.10 * trusted + 0.15 * recency + 0.10 * engage + 0.05 * edu - (bait ? 0.35 : 0);
    if (it.source === 'youtube-rss' || it.source === 'team-pick' || it.source === 'ig-graph') s += 0.15;   // vetted channels / Caravan's own picks first
    s += 0.12 * dayMix(it.id) + (ageDays <= 2 ? 0.15 : ageDays <= 7 ? 0.06 : 0);
    s = Math.max(0, Math.min(1, Math.round(s * 1000) / 1000));
    ids.add(it.id); titles.add(tkey); titles.add('|' + norm(it.title));
    out.push({ ...it, tags: allMatched.length ? allMatched : (it.tags || []), relevanceScore: s });
  }
  out.sort((a, b) => b.relevanceScore - a.relevanceScore);
  // light platform mix: never more than 3 of one platform in a row while the other still has items
  const yt = out.filter(i => i.platform === 'youtube'), ig = out.filter(i => i.platform === 'instagram'), mixed: FeedItem[] = [];
  let run = 0, last = '';
  while (yt.length || ig.length) {
    let next = (yt[0]?.relevanceScore ?? -1) >= (ig[0]?.relevanceScore ?? -1) ? yt : ig;
    if (run >= 3 && next.length && (next === yt ? ig : yt).length && next[0].platform === last) next = next === yt ? ig : yt;
    const it = next.shift()!; run = it.platform === last ? run + 1 : 1; last = it.platform; mixed.push(it);
  }
  return mixed;
}

// ---------- normalizers ----------
const ytItem = (id: string, o: Partial<FeedItem>): FeedItem => ({
  id: 'youtube:' + id, platform: 'youtube', title: o.title || '', creator: o.creator || '', thumbnailUrl: o.thumbnailUrl || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  embedUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0&modestbranding=1`, originalUrl: `https://www.youtube.com/watch?v=${id}`,
  publishedAt: o.publishedAt ?? null, relevanceScore: 0, tags: o.tags || [], durationSec: o.durationSec ?? null, isShort: o.isShort, views: o.views ?? null, city: o.city, source: o.source,
});
const igItem = (code: string, o: Partial<FeedItem> & { reel?: boolean }): FeedItem => ({
  id: 'instagram:' + code, platform: 'instagram', title: o.title || '', creator: o.creator || '', thumbnailUrl: o.thumbnailUrl || '',
  embedUrl: `https://www.instagram.com/p/${code}/embed/captioned/`, originalUrl: `https://www.instagram.com/${o.reel ? 'reel' : 'p'}/${code}/`,
  publishedAt: o.publishedAt ?? null, relevanceScore: 0, tags: o.tags || [], durationSec: o.durationSec ?? null, isShort: !!o.reel, views: o.views ?? null, city: o.city, source: o.source,
});
const isoDur = (s: string) => { const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(s || ''); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : null; };
const xmlText = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim();
const list = (s?: string | null) => String(s || '').split(/[,\s]+/).map(x => x.trim()).filter(Boolean);
const cityName = (c: string) => c.split(',')[0].trim();

// ---------- sources ----------
async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> { let t: any; try { return await Promise.race([p, new Promise<T>((_, j) => { t = setTimeout(() => j(new Error('timeout')), ms); })]); } finally { clearTimeout(t); } }

async function youtubeApi(env: CuratedFeedEnv, F: typeof fetch, city: string | null, topics: string[], tokens?: Record<string, string>): Promise<{ items: FeedItem[]; tokens: Record<string, string> }> {
  // tokens: YouTube's nextPageToken per topic, so the Feed can keep paging ("load more") through each topic's results
  const key = env.YOUTUBE_API_KEY!, ids: string[] = [], seenIds = new Set<string>(), after = new Date(Date.now() - 2 * 365 * 864e5).toISOString(), next: Record<string, string> = {};
  const todo = tokens ? topics.filter(t => tokens[t]).slice(0, 2) : topics.slice(0, 4);   // quota: search.list = 100 units each
  for (const t of todo) {
    const q = `${TOPICS[t].query}${city ? ' ' + cityName(city) : ''}`;
    const u = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&safeSearch=strict&relevanceLanguage=en&maxResults=${tokens ? 25 : 12}&order=relevance&publishedAfter=${encodeURIComponent(after)}&q=${encodeURIComponent(q)}${tokens ? '&pageToken=' + encodeURIComponent(tokens[t]) : ''}&key=${encodeURIComponent(key)}`;
    const r = await F(u); if (!r.ok) throw new Error('youtube search ' + r.status + await apiWhy(r));
    const j = await r.json() as { items?: { id?: { videoId?: string } }[]; nextPageToken?: string };
    if (j.nextPageToken) next[t] = j.nextPageToken;
    for (const x of j.items || []) { const id = x.id?.videoId; if (id && !seenIds.has(id)) { seenIds.add(id); ids.push(id); } }
  }
  if (tokens) for (const t of Object.keys(tokens)) if (todo.indexOf(t) < 0) next[t] = tokens[t];   // topics not read this time keep their place
  if (!ids.length) return { items: [], tokens: next };
  const out: FeedItem[] = [];
  for (let i = 0; i < ids.length; i += 50) {   // videos.list = 1 unit
    const r = await F(`https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics,status&id=${ids.slice(i, i + 50).join(',')}&key=${encodeURIComponent(key)}`);
    if (!r.ok) throw new Error('youtube videos ' + r.status);
    const j = await r.json() as { items?: any[] };
    for (const v of j.items || []) {
      if (v.status && v.status.embeddable === false) continue;
      if (v.snippet?.liveBroadcastContent && v.snippet.liveBroadcastContent !== 'none') continue;
      const sn = v.snippet || {}, d = isoDur(v.contentDetails?.duration);
      out.push(ytItem(v.id, { title: sn.title, creator: sn.channelTitle, thumbnailUrl: sn.thumbnails?.high?.url || sn.thumbnails?.medium?.url, publishedAt: sn.publishedAt, durationSec: d, isShort: d != null && d <= 60, views: +v.statistics?.viewCount || null, tags: (sn.tags || []).slice(0, 8).map((x: string) => x.toLowerCase()), city: city || undefined, source: 'youtube-api' }));
    }
  }
  return { items: out, tokens: next };
}

// ---------- YouTube channel RSS (free, no key): Caravan's channel list + CURATED_YT_CHANNELS ----------
type RssChannel = { id: string; name: string; tags: string[]; metro: string };
type RssCache = Record<string, { at: number; items: FeedItem[] }>;
const DEDICATED = ['food', 'nightlife', 'immigration'];   // single-subject channels whose every video is on topic
const RSS_KEY = 'cfeed/rss/v1.json', RSS_TTL = 12 * 3600e3, RSS_PER_REQUEST = 16;

async function rssChannel(F: typeof fetch, ch: RssChannel): Promise<FeedItem[]> {
  const r = await withTimeout(F(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(ch.id)}`), 8000); if (!r.ok) throw new Error('rss ' + r.status);
  const x = await r.text(), out: FeedItem[] = [];
  for (const e of x.split('<entry>').slice(1, 16)) {
    const id = /<yt:videoId>([\w-]{11})<\/yt:videoId>/.exec(e)?.[1]; if (!id) continue;
    const link = /<link rel="alternate" href="([^"]+)"/.exec(e)?.[1] || '';
    const title = xmlText(/<title>([\s\S]*?)<\/title>/.exec(e)?.[1] || ''), desc = xmlText(/<media:description>([\s\S]*?)<\/media:description>/.exec(e)?.[1] || '').slice(0, 400);
    // topics: what the title/description says, kept to the channel's subjects; single-subject channels tag everything
    const said = TOPIC_KEYS.filter(k => TOPICS[k].words.test(title + ' ' + desc)), onSubject = said.filter(k => ch.tags.indexOf(k) >= 0);
    const tags = onSubject.length ? onSubject : ch.tags.length === 1 && DEDICATED.indexOf(ch.tags[0]) >= 0 ? ch.tags.slice() : said.slice(0, 1);
    out.push(ytItem(id, { title, creator: xmlText(/<author>\s*<name>([\s\S]*?)<\/name>/.exec(e)?.[1] || '') || ch.name,
      thumbnailUrl: /<media:thumbnail url="([^"]+)"/.exec(e)?.[1], publishedAt: /<published>([^<]+)<\/published>/.exec(e)?.[1] || null,
      views: +(/<media:statistics views="(\d+)"/.exec(e)?.[1] || 0) || null, isShort: /\/shorts\//.test(link), tags, city: ch.metro || undefined, source: 'youtube-rss' }));
  }
  return out;
}
/** Videos from every channel that fits the member's place + topics. Each channel's feed is kept 12 h in ONE R2 object,
 *  and at most RSS_PER_REQUEST stale channels are re-read per request (Workers sub-request limits). */
async function youtubeRssPool(env: CuratedFeedEnv, F: typeof fetch, metro: string | null, topics: string[], canFetch = true): Promise<{ items: FeedItem[]; fresh: number }> {
  const extra: RssChannel[] = list(env.CURATED_YT_CHANNELS).filter(id => /^UC[\w-]{22}$/.test(id)).map(id => ({ id, name: '', tags: [], metro: '' }));
  const all = (SEED_CHANNELS as RssChannel[]).concat(extra.filter(e => !SEED_CHANNELS.some(s => s.id === e.id)));
  const chans = all.filter(c => (!c.metro || c.metro === metro) && (!topics.length || !c.tags.length || c.tags.some(t => topics.indexOf(t) >= 0)));
  let cache: RssCache = {};
  if (env.SHARE_BUCKET) { try { const o = await env.SHARE_BUCKET.get(RSS_KEY); if (o) cache = JSON.parse(await o.text()) as RssCache; } catch { cache = {}; } }
  const now = Date.now(), stale = chans.filter(c => !cache[c.id] || now - cache[c.id].at > RSS_TTL).sort((a, b) => (cache[a.id]?.at || 0) - (cache[b.id]?.at || 0)).slice(0, canFetch ? RSS_PER_REQUEST : 0);   // later pages: cache only, so the list doesn't shift while paging
  let fresh = 0;
  await Promise.all(stale.map(async c => { try { cache[c.id] = { at: now, items: await rssChannel(F, c) }; fresh++; } catch { /* one bad channel never breaks the feed */ } }));
  if (fresh && env.SHARE_BUCKET) { try { await env.SHARE_BUCKET.put(RSS_KEY, JSON.stringify(cache)); } catch { /* optional */ } }
  return { items: chans.flatMap(c => cache[c.id]?.items || []), fresh };
}

function seedYoutube(metro: string | null): FeedItem[] {
  const local = SEED_YT.filter(s => !metro || s.metro === metro).map(s => ytItem(s.id, { title: s.title, creator: '', city: s.metro, tags: CAT_TOPICS[s.cat] || [], source: 'seed' }));
  const all = SEED_YT_ALL.filter(s => !s.metro || !metro || s.metro === metro).map(s => ytItem(s.id, { title: s.title, creator: s.creator, city: s.metro || undefined, tags: s.tags, durationSec: s.sec, source: 'seed' }));
  return local.concat(all);
}

// Instagram lets some videos (mostly ones with licensed music) play only on Instagram: their embed page carries a
// "WatchOnInstagram" panel instead of a player. Those never reach the Feed. One R2 object remembers each answer.
const IGOK_KEY = 'cfeed/igok/v1.json', IG_CHECKS_PER_REQUEST = 15;
async function igPlayableFilter(env: CuratedFeedEnv, F: typeof fetch, items: FeedItem[]): Promise<FeedItem[]> {
  let known: Record<string, boolean> = {};
  if (env.SHARE_BUCKET) { try { const o = await env.SHARE_BUCKET.get(IGOK_KEY); if (o) known = JSON.parse(await o.text()); } catch { known = {}; } }
  const code = (i: FeedItem) => i.id.slice('instagram:'.length);
  const todo = items.filter(i => i.platform === 'instagram' && i.isShort && !(code(i) in known)).slice(0, IG_CHECKS_PER_REQUEST);
  let changed = false;
  await Promise.all(todo.map(async i => { try {
    const r = await withTimeout(F(`https://www.instagram.com/p/${encodeURIComponent(code(i))}/embed/captioned/`, { headers: { 'user-agent': 'CaravanBot/1.0 (+https://caravan.rajsureka03.workers.dev)' } }), 6000);
    if (!r.ok) return; const h = await r.text(); if (h.length < 50000) return;   // login wall / error page: ask again next time
    known[code(i)] = h.indexOf('WatchOnInstagram') < 0; changed = true;
  } catch { /* unknown: asked again next time */ } }));
  if (changed && env.SHARE_BUCKET) { try { await env.SHARE_BUCKET.put(IGOK_KEY, JSON.stringify(known)); } catch { /* optional */ } }
  return items.filter(i => i.platform !== 'instagram' || !i.isShort || known[code(i)] !== false);   // unchecked (network trouble) stays
}

function seedInstagram(metro: string | null): FeedItem[] {   // Caravan's hand-picked public posts
  return SEED_IG.filter(s => !s.metro || !metro || s.metro === metro).map(s => igItem(s.code, { title: s.title, creator: s.creator, reel: s.reel, city: s.metro || undefined, tags: s.tags, source: 'seed' }));
}

// Instagram Graph API (official). Instagram-login token -> graph.instagram.com/me/media (Caravan's own account).
// Facebook-login token + IG_GRAPH_BUSINESS_ID -> graph.facebook.com: own media + Business Discovery for CURATED_IG_HANDLES.
const IG_V = 'v21.0';
const IG_FIELDS = 'caption,media_type,media_product_type,thumbnail_url,media_url,permalink,timestamp,username,like_count';
export function igFromGraph(m: any, city: string | null): FeedItem | null {
  const hit = /instagram\.com\/(p|reel|reels|tv)\/([\w-]{5,40})/.exec(String(m && m.permalink || '')); if (!hit) return null;
  const video = m.media_type === 'VIDEO' || m.media_product_type === 'REELS';
  const cap = String(m.caption || '').replace(/\s+/g, ' ').trim();
  return igItem(hit[2], { title: cap.slice(0, 140) || 'Instagram post', creator: m.username ? '@' + m.username : '',
    thumbnailUrl: (video ? m.thumbnail_url : m.media_url || m.thumbnail_url) || '', publishedAt: m.timestamp || null, reel: video && hit[1] !== 'p',
    views: m.like_count != null ? +m.like_count * 20 : null, tags: (cap.match(/#[\p{L}\p{N}_]+/gu) || []).slice(0, 10).map(t => t.slice(1).toLowerCase()), city: city || undefined, source: 'ig-graph' });
}
// the provider's own error reason (never the key/token): e.g. "API_KEY_HTTP_REFERRER_BLOCKED", "OAuthException 190"
async function apiWhy(r: Response): Promise<string> { try { const j: any = await r.json(); const e = j && j.error || {};
  const why = [e.status, (e.details || []).map((d: any) => d.reason).filter(Boolean)[0] || (e.errors || []).map((d: any) => d.reason).filter(Boolean)[0], e.type, e.code, e.error_subcode].filter(x => x != null && x !== '').join(' ');
  const msg = String(e.message || '').replace(/[A-Za-z0-9_-]{24,}/g, '…').replace(/[^\w .,:'()/-]/g, '').slice(0, 160);   // long key/token-like strings removed
  return (why ? ' ' + String(why).replace(/[^\w .:-]/g, '').slice(0, 80) : '') + (msg ? ' — ' + msg : ''); } catch { return ''; } }
async function igGet(F: typeof fetch, u: string): Promise<any> { const r = await F(u); if (!r.ok) throw new Error('instagram ' + r.status + await apiWhy(r)); return r.json(); }
export async function instagramGraph(env: CuratedFeedEnv, F: typeof fetch, city: string | null): Promise<FeedItem[]> {
  const tok = encodeURIComponent(env.IG_GRAPH_TOKEN!), bid = (env.IG_GRAPH_BUSINESS_ID || '').replace(/\D/g, '');
  const jobs: Promise<any[]>[] = [];
  if (bid) {
    jobs.push(igGet(F, `https://graph.facebook.com/${IG_V}/${bid}/media?fields=${IG_FIELDS}&limit=25&access_token=${tok}`).then(j => j.data || []));
    for (const h of list(env.CURATED_IG_HANDLES).map(x => x.replace(/^@/, '').replace(/[^\w.]/g, '')).filter(Boolean).slice(0, 10))
      jobs.push(igGet(F, `https://graph.facebook.com/${IG_V}/${bid}?fields=business_discovery.username(${h}){username,media.limit(12){${IG_FIELDS}}}&access_token=${tok}`)
        .then(j => ((j.business_discovery && j.business_discovery.media && j.business_discovery.media.data) || []).map((m: any) => Object.assign({ username: j.business_discovery.username }, m))));
  } else jobs.push(igGet(F, `https://graph.instagram.com/${IG_V}/me/media?fields=${IG_FIELDS}&limit=25&access_token=${tok}`).then(j => j.data || []));
  const res = await Promise.allSettled(jobs.map(p => withTimeout(p, 12000)));
  const out: FeedItem[] = []; let ok = false;
  for (const r of res) if (r.status === 'fulfilled') { ok = true; for (const m of r.value) { const it = igFromGraph(m, city); if (it) out.push(it); } }
  if (!ok) throw new Error(res.map(r => r.status === 'rejected' ? String((r.reason && r.reason.message) || r.reason) : '').filter(Boolean)[0] || 'graph unavailable');
  return out;
}
function instagramSeed(env: CuratedFeedEnv, metro: string | null): FeedItem[] {
  // team-picked posts, separated by ";" (fields by "|"): INSTAGRAM_SEED_POSTS="https://www.instagram.com/reel/ABC/|New York, NY|food; https://www.instagram.com/p/XYZ/"
  return String(env.INSTAGRAM_SEED_POSTS || '').split(/[;\n]+/).map(x => x.trim()).filter(Boolean).map(s => {
    const [u, c, t] = s.split('|'), m = /instagram\.com\/(p|reel|reels)\/([\w-]{5,40})/.exec(u || ''); if (!m) return null;
    if (metro && c && c !== metro) return null;
    return igItem(m[2], { title: 'From Instagram', creator: '', reel: m[1] !== 'p', city: c || undefined, tags: t ? [t] : [], source: 'team-pick' });
  }).filter(Boolean) as FeedItem[];
}

// ---------- handler ----------
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra } });
const hits = new Map<string, number[]>();
function limited(req: Request, n: number) { const ip = req.headers.get('cf-connecting-ip') || 'x', now = Date.now(), L = (hits.get(ip) || []).filter(t => now - t < 60_000); if (L.length >= n) return true; L.push(now); hits.set(ip, L); return false; }
// paging cursor: o = position in the ranked list, k = extra YouTube API pages already read past it
type Cursor = { o: number; k: number };
const encCursor = (c: Cursor) => btoa(JSON.stringify(c)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function decCursor(s: string | null): Cursor { try { if (!s) return { o: 0, k: 0 }; const c = JSON.parse(atob(s.replace(/-/g, '+').replace(/_/g, '/'))); return { o: Math.max(0, Math.min(5000, c.o | 0)), k: Math.max(0, Math.min(200, c.k | 0)) }; } catch { return { o: 0, k: 0 }; } }

export async function handleCuratedFeed(req: Request, env: CuratedFeedEnv, url: URL): Promise<Response> {
  if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
  if (limited(req, 60)) return json({ error: 'busy' }, 429);
  const F = env.CFEED_FETCH || fetch;
  const city = (url.searchParams.get('city') || '').slice(0, 80).replace(/[^\p{L}\p{N} ,.'-]/gu, '') || null;
  const lat = parseFloat(url.searchParams.get('lat') || ''), lon = parseFloat(url.searchParams.get('lon') || '');
  const ll: [number, number] | null = isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
  const metro = metroFor(city || undefined, ll);
  const topics = list(url.searchParams.get('topics')).filter(t => TOPICS[t]).slice(0, 7);
  const platform = (url.searchParams.get('platform') || 'all') as 'all' | 'youtube' | 'instagram';
  const limit = Math.max(1, Math.min(60, parseInt(url.searchParams.get('limit') || '40', 10) || 40));
  const cur = decCursor(url.searchParams.get('cursor'));
  const refresh = url.searchParams.get('refresh') === '1' && cur.o === 0 && cur.k === 0;
  if (refresh && limited(new Request(req.url, { headers: { 'cf-connecting-ip': 'refresh:' + (req.headers.get('cf-connecting-ip') || 'x') } }), 4)) return json({ error: 'busy' }, 429);
  const searchTopics = topics.length ? topics : ['student', 'food', 'community', 'immigration'];

  // cache: city + topics (+ which sources are switched on, so adding a key takes effect at once)
  const on = { yt: !!env.YOUTUBE_API_KEY, ig: !!env.IG_GRAPH_TOKEN };
  const ckey = `cfeed/v4/${(metro || city || 'any').toLowerCase().replace(/[^a-z0-9]+/g, '-')}/${searchTopics.slice().sort().join('.')}/${+on.yt}${+on.ig}`;
  type Cached = { at: number; items: FeedItem[]; sources: Record<string, string>; notes: string[]; tokens?: Record<string, string> };
  const getC = async (k: string, ttl: number): Promise<Cached | null> => { if (!env.SHARE_BUCKET) return null; try { const o = await env.SHARE_BUCKET.get(k); if (o) { const c = JSON.parse(await o.text()) as Cached; if (Date.now() - c.at < ttl) return c; } } catch { /* cache is optional */ } return null; };
  const putC = async (k: string, c: Cached) => { if (env.SHARE_BUCKET) { try { await env.SHARE_BUCKET.put(k, JSON.stringify(c)); } catch { /* optional */ } } };
  let cached: Cached | null = !refresh && (on.yt || on.ig) ? await getC(ckey, 6 * 3600e3) : null;

  let pool: FeedItem[] = [], notes: string[] = [], tokens: Record<string, string> = {};
  const sources: Record<string, string> = { youtube: 'fallback', instagram: 'off' };
  if (cached) { pool = cached.items; Object.assign(sources, cached.sources); notes = cached.notes.concat('cached'); tokens = cached.tokens || {}; }
  else {
    const jobs: Promise<void>[] = [];
    if (on.yt) jobs.push(withTimeout(youtubeApi(env, F, metro || city, searchTopics), 20000).then(r => { pool.push(...r.items); tokens = r.tokens; sources.youtube = 'api'; }).catch(e => { notes.push('YouTube API unavailable (' + String(e.message || e).slice(0, 260) + '); using channel feeds'); }));
    if (on.ig) jobs.push(instagramGraph(env, F, metro || city).then(L => igPlayableFilter(env, F, L)).then(L => { pool.push(...L); sources.instagram = 'graph'; }).catch(e => { notes.push('Instagram Graph API unavailable (' + String(e.message || e).slice(0, 260) + ')'); }));
    await Promise.all(jobs);
    if (!on.yt) notes.push('YouTube search is off: add YOUTUBE_API_KEY for unlimited topic + city search (channel feeds are on)');
    if (!on.ig) notes.push('Instagram shows Caravan’s hand-picked posts: add IG_GRAPH_TOKEN (Instagram Graph API) for Caravan’s own and partner accounts’ posts');
    if (sources.youtube === 'api' || sources.instagram === 'graph') await putC(ckey, { at: Date.now(), items: pool, sources, notes, tokens });
  }
  // free sources always back the live ones: channel RSS feeds, team picks, Caravan's checked videos and hand-picked posts
  try { const r = await withTimeout(youtubeRssPool(env, F, metro, topics, cur.o === 0 && cur.k === 0), 12000); if (r.items.length) { pool = pool.concat(r.items); if (sources.youtube !== 'api') sources.youtube = 'rss'; } } catch { notes.push('YouTube channel feeds unavailable'); }
  const team = instagramSeed(env, metro), picks = seedInstagram(metro);
  pool = pool.concat(team, picks, seedYoutube(metro));
  if (sources.instagram !== 'graph') sources.instagram = team.length ? 'team-picks' : picks.length ? 'caravan-picks' : 'off';

  const prefs = { topics, city: city || undefined, metro, creators: list(env.CURATED_IG_HANDLES) };
  let items = curateFeedItems(pool, prefs);
  if (topics.length && !items.length) items = curateFeedItems(seedYoutube(metro), { topics: [], metro });   // nothing on those topics nearby: show the city's videos
  if (platform !== 'all') items = items.filter(i => i.platform === platform);
  try { const bad = await feedBadIds(env as any); if (bad.size) items = items.filter(i => !bad.has(feedKey(i.id))); } catch { /* optional */ }   // Nov 27, 2026: posts members found unavailable

  // page through the ranked list; past its end, keep reading YouTube search pages (API key) for as long as YouTube has them
  let page: FeedItem[] = [], next: Cursor | null = null;
  const apiMore = on.yt && platform !== 'instagram' && Object.keys(tokens).length > 0;
  if (cur.o < items.length) {
    page = items.slice(cur.o, cur.o + limit);
    next = cur.o + limit < items.length ? { o: cur.o + limit, k: 0 } : apiMore ? { o: items.length, k: 0 } : null;
  } else if (apiMore) {
    let tk: Record<string, string> = tokens;
    if (cur.k > 0) { const prev = await getC(`${ckey}/p${cur.k}`, 6 * 3600e3); tk = prev?.tokens || {}; }
    if (Object.keys(tk).length) {
      const pk = `${ckey}/p${cur.k + 1}`; let got = await getC(pk, 6 * 3600e3);
      if (!got) { try { const r = await withTimeout(youtubeApi(env, F, metro || city, searchTopics, tk), 20000); got = { at: Date.now(), items: r.items, sources: {}, notes: [], tokens: r.tokens }; await putC(pk, got); } catch (e) { notes.push('YouTube API unavailable (' + String((e as Error).message || e).slice(0, 60) + ')'); } }
      if (got) {
        const have = new Set(items.map(i => i.id));
        page = curateFeedItems(got.items.filter(i => !have.has(i.id)), prefs).slice(0, limit);
        next = Object.keys(got.tokens || {}).length ? { o: cur.o, k: cur.k + 1 } : null;
      }
    }
  }
  const live = sources.youtube === 'api' || sources.youtube === 'rss' || sources.instagram === 'graph';
  return json({ items: page, next: next ? encCursor(next) : null, total: items.length, mode: live ? (sources.youtube !== 'api' || (on.ig && sources.instagram !== 'graph') ? 'partial' : 'live') : 'fallback',
    sources, notes: [...new Set(notes)], city: metro || city, topics: topics.length ? topics : [], generatedAt: new Date().toISOString() },
    200, { 'cache-control': 'public, max-age=300' });
}
