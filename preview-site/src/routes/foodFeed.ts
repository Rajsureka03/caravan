/* Food Feed (Dec 11, 2026, Raj): Food & Nightlife › Videos. Live YouTube + Instagram food media for international students
 * and international communities in the US, in three streams, with STRICT confirmation-only tags.
 *
 *   GET /api/food-feed?city=Atlanta%2C%20GA[&stream=lto_drop|budget_deal|cultural_spot][&tags=halal,under-10][&refresh=1]
 *     -> { items: FoodItem[], counts: { streams, tags }, mode: 'live'|'partial'|'fallback', notes, quota, city, generatedAt }
 *
 * Sources (server side only; no scraping):
 *   1. Vetted food channels (curatedSeed SEED_CHANNELS tagged food, + FOOD_YT_CHANNELS) through YouTube's public channel RSS:
 *      free, no quota, includes each video's own description. Kept 12 h per channel in R2.
 *   2. YouTube Data API v3 (YOUTUBE_API_KEY): one search.list per stream for the member's city (100 units each) +
 *      videos.list for full descriptions/durations (1 unit per 50). Daily budget FOOD_QUOTA_UNITS (default 2400) tracked
 *      in R2; over budget -> cached/vetted/fallback, never an error.
 *   3. Instagram: team-picked public posts (INSTAGRAM_SEED_POSTS entries whose topic is food or a stream key), shown with
 *      Instagram's official embed. Caravan's connected account posts are in /api/curated-feed.
 *   4. Fallback: Caravan's checked food videos (curatedSeed SEED_YT cat food), labelled "Saved pick".
 * Tags (confirmation-only): halal / vegetarian / under-10 / under-15 / cuisine:<region> are attached ONLY when the creator's
 * own title/description states them outright (exact phrases; negations and "options" rejected), or the team tagged the
 * channel/account (R2 ffeed/team-tags.json: { "yt:UC…": ["halal"], "ig:handle": ["cuisine:south-asian"] }). Every tag
 * carries its evidence. Nothing is inferred from a dish name. No stock images: a missing thumbnail is status 'missing'.
 */
import { SEED_YT, SEED_CHANNELS, METRO_LL } from './curatedSeed';

type R2 = { get(k: string): Promise<{ text(): Promise<string> } | null>; put(k: string, v: string): Promise<unknown> };
export type FoodFeedEnv = { YOUTUBE_API_KEY?: string; FOOD_YT_CHANNELS?: string; FOOD_QUOTA_UNITS?: string; INSTAGRAM_SEED_POSTS?: string; SHARE_BUCKET?: R2; FFEED_FETCH?: typeof fetch };
export type FoodStream = 'lto_drop' | 'budget_deal' | 'cultural_spot';
export type TagKey = 'halal' | 'vegetarian' | 'under-10' | 'under-15' | `cuisine:${string}`;
export interface ConfirmedTag { key: TagKey; by: 'creator' | 'team'; evidence: string }
export interface FoodItem {
  id: string; platform: 'youtube' | 'instagram'; stream: FoodStream; title: string; creator: string; creatorId: string;
  url: string; embedUrl: string; isShort: boolean; publishedAt: string | null; durationSec: number | null;
  thumbnail: { url: string; status: 'ok' | 'missing' };
  description: string;                 // the creator's own words (trimmed), never rewritten
  confirmedTags: ConfirmedTag[];
  unverifiedNote: string;              // shown when diet/price are not confirmed
  source: 'youtube-rss' | 'youtube-api' | 'team-pick' | 'seed'; city?: string;
}

const STREAMS: FoodStream[] = ['lto_drop', 'budget_deal', 'cultural_spot'];
const QUERY: Record<FoodStream, string> = {
  lto_drop: 'new menu limited time food review', budget_deal: 'cheap eats student budget food under $10', cultural_spot: 'best international food authentic hidden gem',
};
const MAX_AGE_DAYS: Record<FoodStream, number> = { lto_drop: 60, budget_deal: 365, cultural_spot: 3 * 365 };
const RX = {
  lto: /\b(limited[- ]time|new (menu|item|items|flavou?r|drop|drink)|just dropped|is back|are back|returns?|returning|seasonal|launch(es|ed)?|lto\b|first look|tried (the|every) new|holiday menu|secret menu|new at)\b/i,
  budget: /(\bdeals?\b|\bcheap\b|\bbudget\b|under \$ ?\d+|\$\d+(\.\d\d)? (meal|menu|lunch|dinner|combo)|student discount|meal prep|grocery haul|\bbroke\b|save money|dollar menu|value menu|\bbogo\b|happy hour food|all you can eat for)/i,
  cultural: /(\bauthentic\b|home[- ]?style|hometown|comfort food|grocery|supermarket|\bmarket\b|bakery|food tour|hidden gem|street food|mom'?s|family[- ]run|best .{2,30} (food|restaurants?) in)/i,
  food: /\b(food|eat|eats|eating|restaurant|restaurants|menu|meal|meals|dish|dishes|taste|tasting|cuisine|cook|cooking|recipe|snack|dessert|bakery|grocery|brunch|lunch|dinner|breakfast|bbq|burger|pizza|taco|ramen|sushi|biryani|curry|noodles?|dumplings?|halal|vegan|vegetarian)\b/i,
  bait: /(you won'?t believe|gone wrong|shocking|insane|prank|exposed|clickbait|!!!|\?\?\?|😱|🤯)/i,
};
// cuisine regions: only cuisine/nationality words, never dish names
const CUISINE: [string, string, RegExp][] = [
  ['south-asian', 'South Asian', /\b(indian|pakistani|bangladeshi|nepali|nepalese|sri lankan|desi|south indian|north indian|punjabi|gujarati|hyderabadi)\b/i],
  ['east-asian', 'East & Southeast Asian', /\b(chinese|japanese|korean|taiwanese|cantonese|sichuan|szechuan|vietnamese|thai|filipino|malaysian|indonesian|singaporean|burmese|cambodian|lao|laotian)\b/i],
  ['latin-american', 'Latin American', /\b(mexican|salvadoran|guatemalan|colombian|venezuelan|peruvian|brazilian|argentinian|argentine|cuban|dominican|puerto rican|honduran|ecuadorian|latin american|latino)\b/i],
  ['middle-eastern', 'Middle Eastern', /\b(middle eastern|lebanese|turkish|persian|iranian|syrian|palestinian|israeli|iraqi|yemeni|egyptian|arab|arabic|afghan|moroccan)\b/i],
  ['african', 'African', /\b(african|nigerian|ghanaian|ethiopian|eritrean|kenyan|senegalese|somali|south african|cameroonian)\b/i],
  ['european', 'European', /\b(italian|french|greek|spanish|german|polish|portuguese|british|irish|ukrainian|russian|georgian)\b/i],
  ['caribbean', 'Caribbean', /\b(caribbean|jamaican|trinidadian|haitian|bahamian)\b/i],
  ['american-fusion', 'American & Fusion', /\b(american food|southern food|soul food|fusion)\b/i],
];
export const CUISINE_LABEL: Record<string, string> = Object.fromEntries(CUISINE.map(c => [c[0], c[1]]));

const clean = (s: unknown, n: number) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const xmlText = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim();
const isoDur = (s: string) => { const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(s || ''); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : null; };
// Dec 11, 2026 (Raj): Food › Videos is about eating in the US. A video set abroad (named country/city or a non-US flag) is
// dropped unless it also names a US place (e.g. "Taiwanese food in Queens"). Cuisine words (Indian, Thai) are not places.
const ABROAD = /\b(india|pakistan|bangladesh|nepal|sri lanka|taiwan|japan|south korea|korea|china|thailand|vietnam|philippines|indonesia|malaysia|singapore|hong kong|mexico city|oaxaca|cdmx|jamaica|st\.? lucia|saint lucia|trinidad|barbados|bahamas|cuba|puerto vallarta|cancun|colombia|peru|brazil|argentina|italy|france|spain|portugal|greece|turkey|t\u00fcrkiye|england|london|paris|rome|istanbul|tokyo|osaka|seoul|busan|bangkok|taipei|hanoi|saigon|ho chi minh|manila|bali|delhi|mumbai|lucknow|kolkata|chennai|hyderabad, india|lahore|karachi|dhaka|dubai|abu dhabi|cairo|lagos|accra|nairobi|addis ababa|morocco|marrakech|lebanon|beirut|israel|jerusalem|kingston|london|toronto|vancouver|montreal|sydney|melbourne|uk\b|u\.k\.)\b/i;
const US_PLACE = /\b(usa|u\.s\.a?|united states|america|american|new york|nyc|brooklyn|queens|bronx|manhattan|new jersey|los angeles|la\b|san francisco|bay area|oakland|san jose|seattle|portland|chicago|boston|cambridge|philadelphia|philly|washington,? dc|d\.c\.|atlanta|duluth|doraville|houston|dallas|austin|san antonio|miami|orlando|tampa|denver|phoenix|las vegas|detroit|minneapolis|nashville|charlotte|raleigh|pittsburgh|baltimore|columbus|cleveland|st\.? louis|kansas city|salt lake|san diego|sacramento|new orleans|madison|ann arbor|providence|buford highway|texas|california|florida|georgia, usa|illinois|michigan|ohio|virginia|carolina|massachusetts|arizona|colorado|washington state|jersey|hawaii|honolulu)\b/i;
const FLAG_ABROAD = /(?!\u{1F1FA}\u{1F1F8})[\u{1F1E6}-\u{1F1FF}]{2}/u;
export function abroad(text: string): boolean { return (ABROAD.test(text) || FLAG_ABROAD.test(text)) && !US_PLACE.test(text.replace(/[\u{1F1E6}-\u{1F1FF}]/gu, ' ')); }
const capsRatio = (t: string) => { const L = t.replace(/[^A-Za-z]/g, ''); return L.length < 8 ? 0 : L.replace(/[^A-Z]/g, '').length / L.length; };
const list = (s?: string | null) => String(s || '').split(/[,\s]+/).map(x => x.trim()).filter(Boolean);
async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> { let t: any; try { return await Promise.race([p, new Promise<T>((_, j) => { t = setTimeout(() => j(new Error('timeout')), ms); })]); } finally { clearTimeout(t); } }
const snippetAround = (text: string, idx: number, len: number) => { const a = Math.max(0, idx - 40), b = Math.min(text.length, idx + len + 40); return (a > 0 ? '…' : '') + text.slice(a, b).trim() + (b < text.length ? '…' : ''); };

/** Confirmation-only tags from the creator's own words (+ team tags). Exported for tests.
 *  Diet: the TITLE states it, or the description states it for the whole place ("100% halal", "vegetarian restaurant").
 *  A single dish ("vegan ragu", "vegetarian kebabs"), links to other videos, "options", questions and negations never count.
 *  Price: "under $X" (title or description body) or $ amounts in the title; "$10.5 million"-style figures never count.
 *  Cuisine: named in the title or the first lines of the description (not in link/promo lines). */
export function verifyTags(title: string, description: string, team: string[] = []): ConfirmedTag[] {
  const out: ConfirmedTag[] = [];
  const add = (key: TagKey, by: 'creator' | 'team', evidence: string) => { if (!out.some(t => t.key === key)) out.push({ key, by, evidence }); };
  // the creator's own prose only: drop link lines, timestamps/chapters, hashtag lines and "watch more / subscribe" promo blocks
  const body = String(description || '').split(/\n+/).filter(l => !/https?:\/\/|www\.|youtu\.be|^\s*\d{1,2}:\d{2}|^\s*#|subscribe|watch more|follow (us|me)|instagram|tiktok|patreon|merch|sponsor|use code|affiliate/i.test(l)).join('\n');
  const head = body.slice(0, 400);
  const neg = (w: string) => new RegExp(`(not|non|isn'?t|no)[- ]${w}|${w}[- ]?(options?|friendly|available on request|alternatives?)|${w}\\s*\\?|is (it|this) ${w}|${w} or not`, 'i');
  const venue = '(restaurant|spot|place|cafe|café|bakery|kitchen|food truck|truck|cart|menu|eatery|joint|buffet|food hall|market)';
  for (const [key, words] of [['halal', 'halal|zabiha'], ['vegetarian', 'vegetarian|vegan|pure veg']] as [TagKey, string][]) {
    const w = words.split('|')[0], tm = new RegExp(`\\b(${words})\\b`, 'i').exec(title);
    const dm = new RegExp(`\\b((100%|fully|all|entirely|completely|strictly|certified|zabiha)[- ](${words})|(${words}) ${venue})\\b`, 'i').exec(body);
    const src = tm ? title : body, m = tm || dm;
    if (m && !neg(w).test(src) && !(key === 'vegetarian' && /non[- ]?veg/i.test(src))) add(key, 'creator', tm ? title : snippetAround(body, m.index, m[0].length));
  }
  const money = /\$ ?(\d{1,3}(?:\.\d{1,2})?)(?!\d|[.,]\d)(?!\s*(million|billion|thousand|mil|bn|[mkb]\b))/gi;
  const um = /\bunder \$ ?(\d{1,3})(?!\d|[.,]\d)(?!\s*(million|billion|thousand|[mkb]\b))/i.exec(title) || /\bunder \$ ?(\d{1,3})(?!\d|[.,]\d)(?!\s*(million|billion|thousand|[mkb]\b))/i.exec(body);
  const tPrices = [...title.matchAll(money)].map(m => +m[1]);
  const cap = um ? +um[1] : tPrices.length ? Math.max(...tPrices) : null;
  if (cap != null && cap > 0) { const ev = um && um.input !== title ? snippetAround(body, um.index, um[0].length) : title; if (cap <= 10) add('under-10', 'creator', ev); if (cap <= 15) add('under-15', 'creator', ev); }
  for (const [key, , rx] of CUISINE) { const m = rx.exec(title) || rx.exec(head); if (m) add(`cuisine:${key}`, 'creator', rx.test(title) ? title : snippetAround(head, m.index, m[0].length)); }
  for (const t of team) if (/^(halal|vegetarian|under-10|under-15|cuisine:[a-z-]+)$/.test(t)) add(t as TagKey, 'team', 'Tagged by the Caravan team');
  return out;
}
/** stream from the creator's words; query origin breaks ties */
export function classify(title: string, desc: string, hint?: FoodStream): FoodStream | null {
  const t = `${title} ${desc.slice(0, 500)}`;
  const s = { lto_drop: RX.lto.test(title) ? 2 : RX.lto.test(t) ? 1 : 0, budget_deal: RX.budget.test(title) ? 2 : RX.budget.test(t) ? 1 : 0, cultural_spot: RX.cultural.test(title) || CUISINE.some(c => c[2].test(title)) ? 2 : RX.cultural.test(t) ? 1 : 0 };
  if (hint) s[hint] += 0.5;
  const best = (Object.keys(s) as FoodStream[]).sort((a, b) => s[b] - s[a])[0];
  return s[best] > 0 ? best : hint || null;
}

function metroOf(city: string | null): string | null {
  if (!city) return null; const c = city.toLowerCase();
  return Object.keys(METRO_LL).find(k => k.toLowerCase() === c || k.split(',')[0].toLowerCase() === c.split(',')[0].trim()) || null;
}
function ytItem(o: { id: string; title: string; creator: string; creatorId: string; desc: string; thumb?: string; publishedAt: string | null; dur: number | null; short: boolean; source: FoodItem['source']; hint?: FoodStream; team?: string[]; city?: string }): FoodItem | null {
  const title = clean(o.title, 200), desc = clean(o.desc, 1500);
  if (!title || RX.bait.test(title) || (o.source === 'youtube-api' && capsRatio(title) > 0.6)) return null;
  if (o.source !== 'seed' && !RX.food.test(`${title} ${desc.slice(0, 300)}`)) return null;
  if (o.source !== 'seed' && o.source !== 'team-pick' && abroad(`${title} ${desc.slice(0, 200)}`)) return null;   // US-first
  const stream = classify(title, desc, o.hint) || (o.source === 'youtube-rss' || o.source === 'seed' ? 'cultural_spot' : null); if (!stream) return null;   // vetted food channels: places & food culture by default
  const age = o.publishedAt ? (Date.now() - Date.parse(o.publishedAt)) / 864e5 : null;
  if (age != null && age > MAX_AGE_DAYS[stream] && o.source !== 'seed') return null;   // an expired limited-time drop isn't news
  if (o.dur != null && o.dur > 3 * 3600) return null;
  const tags = verifyTags(title, desc, o.team || []), diet = tags.some(t => t.key === 'halal' || t.key === 'vegetarian'), price = tags.some(t => t.key.startsWith('under-'));
  const thumb = /^https:\/\//.test(o.thumb || '') ? o.thumb! : `https://i.ytimg.com/vi/${o.id}/hqdefault.jpg`;
  return { id: 'youtube:' + o.id, platform: 'youtube', stream, title, creator: clean(o.creator, 80) || 'YouTube', creatorId: o.creatorId,
    url: `https://www.youtube.com/${o.short ? 'shorts/' : 'watch?v='}${o.id}`, embedUrl: `https://www.youtube-nocookie.com/embed/${o.id}?playsinline=1&rel=0&modestbranding=1`,
    isShort: o.short, publishedAt: o.publishedAt, durationSec: o.dur, thumbnail: { url: thumb, status: 'ok' }, description: desc, confirmedTags: tags,
    unverifiedNote: diet && price ? '' : `${diet ? '' : 'Diet (halal / vegetarian) isn’t confirmed by the creator. '}${price ? '' : 'Prices aren’t stated. '}Check with the restaurant.`.trim(),
    source: o.source, city: o.city };
}

type Cache = { get(k: string): Promise<any>; put(k: string, v: unknown): Promise<void> };
const r2 = (env: FoodFeedEnv): Cache => ({
  async get(k) { if (!env.SHARE_BUCKET) return null; try { const o = await env.SHARE_BUCKET.get(k); return o ? JSON.parse(await o.text()) : null; } catch { return null; } },
  async put(k, v) { if (env.SHARE_BUCKET) { try { await env.SHARE_BUCKET.put(k, JSON.stringify(v)); } catch { /* optional */ } } },
});

type RawEntry = { id: string; title: string; creator: string; desc: string; thumb?: string; publishedAt: string | null; short: boolean };
function parseRss(xml: string, fallbackName: string): RawEntry[] {
  const out: RawEntry[] = [];
  for (const e of xml.split('<entry>').slice(1)) {
    const id = /<yt:videoId>([\w-]{11})<\/yt:videoId>/.exec(e)?.[1]; if (!id) continue;
    const link = /<link rel="alternate" href="([^"]+)"/.exec(e)?.[1] || '';
    out.push({ id, title: xmlText(/<title>([\s\S]*?)<\/title>/.exec(e)?.[1] || ''), creator: xmlText(/<author>\s*<name>([\s\S]*?)<\/name>/.exec(e)?.[1] || '') || fallbackName,
      desc: clean(xmlText(/<media:description>([\s\S]*?)<\/media:description>/.exec(e)?.[1] || ''), 1500), thumb: /<media:thumbnail url="([^"]+)"/.exec(e)?.[1], publishedAt: /<published>([^<]+)<\/published>/.exec(e)?.[1] || null, short: /\/shorts\//.test(link) });
  }
  return out;
}
/** Vetted food channels' RSS. ONE R2 object keeps every channel's parsed entries (12 h); at most RSS_PER_REQUEST stale
 *  channels are re-read per request, 4 at a time (Workers allows 6 open connections), so a cold start fills over a few loads. */
const RSS_KEY = 'ffeed/rss/v2.json', RSS_TTL = 12 * 3600e3, RSS_PER_REQUEST = 12;
async function rssPool(F: typeof fetch, cache: Cache, chans: { id: string; name: string; metro: string }[], team: Record<string, string[]>, notes: string[], env: FoodFeedEnv): Promise<FoodItem[]> {
  const store: Record<string, { at: number; e: RawEntry[] }> = (await cache.get(RSS_KEY)) || {};
  const stale = chans.filter(c => !store[c.id] || Date.now() - store[c.id].at > RSS_TTL).slice(0, RSS_PER_REQUEST);
  let changed = false, failed = 0;
  for (let i = 0; i < stale.length; i += 4) await Promise.all(stale.slice(i, i + 4).map(async c => {
    try {
      if (env.YOUTUBE_API_KEY) {   // official uploads playlist: 1 quota unit, full descriptions, works from Cloudflare (RSS often doesn't)
        const t = await quotaTake(cache, env, 1); if (!t.ok) throw new Error('quota');
        const r = await withTimeout(F(`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=12&playlistId=UU${c.id.slice(2)}&key=${encodeURIComponent(env.YOUTUBE_API_KEY)}`), 8000);
        if (!r.ok) throw new Error('uploads ' + r.status); const j: any = await r.json();
        store[c.id] = { at: Date.now(), e: (j.items || []).map((x: any) => { const sn = x.snippet || {}, th = sn.thumbnails || {}, vid = sn.resourceId?.videoId; return vid && sn.title !== 'Private video' && sn.title !== 'Deleted video' ? { id: vid, title: clean(sn.title, 200), creator: sn.videoOwnerChannelTitle || sn.channelTitle || c.name, desc: clean(sn.description, 1500), thumb: (th.maxres || th.standard || th.high || th.medium || {}).url, publishedAt: sn.publishedAt || null, short: false } : null; }).filter(Boolean) };
      } else {
        const r = await withTimeout(F(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(c.id)}`), 8000); if (!r.ok) throw new Error('rss ' + r.status);
        store[c.id] = { at: Date.now(), e: parseRss(await r.text(), c.name) };
      }
      changed = true; } catch { failed++; }
  }));
  if (changed) await cache.put(RSS_KEY, store);
  if (failed) notes.push(`${failed} channel feed${failed > 1 ? 's' : ''} didn’t load this time`);
  const out: FoodItem[] = [];
  for (const c of chans) for (const x of (store[c.id]?.e || [])) {
    const it = ytItem({ id: x.id, title: x.title, creator: x.creator, creatorId: 'yt:' + c.id, desc: x.desc, thumb: x.thumb, publishedAt: x.publishedAt, dur: null, short: x.short, source: 'youtube-rss', team: team['yt:' + c.id] || [], city: c.metro || undefined });
    if (it) out.push(it);
  }
  return out;
}

async function quotaTake(cache: Cache, env: FoodFeedEnv, units: number): Promise<{ ok: boolean; used: number; cap: number }> {
  const cap = Math.max(0, +(env.FOOD_QUOTA_UNITS || 2400) || 2400), day = new Date().toISOString().slice(0, 10), k = `ffeed/quota/${day}`;
  const q = (await cache.get(k)) || { used: 0 }; if (q.used + units > cap) return { ok: false, used: q.used, cap };
  q.used += units; await cache.put(k, q); return { ok: true, used: q.used, cap };
}
async function youtubeSearch(env: FoodFeedEnv, F: typeof fetch, cache: Cache, city: string, team: Record<string, string[]>, notes: string[]): Promise<{ items: FoodItem[]; quota: { used: number; cap: number } }> {
  const key = env.YOUTUBE_API_KEY!, out: FoodItem[] = []; let quota = { used: 0, cap: 0 };
  const t = await quotaTake(cache, env, STREAMS.length * 100 + 2); quota = { used: t.used, cap: t.cap };
  if (!t.ok) { notes.push('YouTube daily budget reached; showing vetted channels and saved picks'); return { items: out, quota }; }
  const hits: { id: string; hint: FoodStream }[] = [];
  await Promise.all(STREAMS.map(async s => {
    const after = new Date(Date.now() - MAX_AGE_DAYS[s] * 864e5).toISOString();
    const u = `https://www.googleapis.com/youtube/v3/search?part=id&type=video&maxResults=15&regionCode=US&relevanceLanguage=en&safeSearch=strict&videoEmbeddable=true&order=relevance&publishedAfter=${encodeURIComponent(after)}&q=${encodeURIComponent(QUERY[s] + ' ' + city)}&key=${encodeURIComponent(key)}`;
    try { const r = await withTimeout(F(u), 8000); if (!r.ok) throw new Error('search ' + r.status); const j: any = await r.json(); for (const x of j.items || []) if (x.id?.videoId) hits.push({ id: x.id.videoId, hint: s }); }
    catch (e) { notes.push('YouTube search unavailable (' + String((e as Error).message).slice(0, 40) + ')'); }
  }));
  const ids = [...new Set(hits.map(h => h.id))].slice(0, 50); if (!ids.length) return { items: out, quota };
  try {
    const r = await withTimeout(F(`https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=${ids.join(',')}&key=${encodeURIComponent(key)}`), 8000);
    if (!r.ok) throw new Error('videos ' + r.status); const j: any = await r.json();
    for (const v of j.items || []) {
      const sn = v.snippet || {}, th = sn.thumbnails || {}, dur = isoDur(v.contentDetails?.duration || '');
      const it = ytItem({ id: v.id, title: sn.title, creator: sn.channelTitle, creatorId: 'yt:' + sn.channelId, desc: sn.description || '', thumb: (th.maxres || th.standard || th.high || th.medium || {}).url,
        publishedAt: sn.publishedAt || null, dur, short: dur != null && dur <= 60, source: 'youtube-api', hint: hits.find(h => h.id === v.id)?.hint, team: team['yt:' + sn.channelId] || [], city });
      if (it) out.push(it);
    }
  } catch (e) { notes.push('YouTube details unavailable (' + String((e as Error).message).slice(0, 40) + ')'); }
  return { items: out, quota };
}
function teamInstagram(env: FoodFeedEnv, metro: string | null, team: Record<string, string[]>): FoodItem[] {
  // INSTAGRAM_SEED_POSTS="url|City, ST|food; url|City, ST|budget_deal; …"  (topic food or a stream key)
  return String(env.INSTAGRAM_SEED_POSTS || '').split(/[;\n]+/).map(x => x.trim()).filter(Boolean).map(s => {
    const [u, c, t] = s.split('|').map(x => (x || '').trim()), m = /instagram\.com\/(p|reel|reels)\/([\w-]{5,40})/.exec(u || '');
    if (!m || !/^(food|lto_drop|budget_deal|cultural_spot)$/.test(t || '')) return null;
    if (metro && c && metroOf(c) !== metro) return null;
    const stream = (STREAMS as string[]).includes(t) ? t as FoodStream : 'cultural_spot';
    return { id: 'instagram:' + m[2], platform: 'instagram', stream, title: 'Instagram post', creator: 'Instagram', creatorId: 'ig:' + m[2], url: `https://www.instagram.com/${m[1] === 'p' ? 'p' : 'reel'}/${m[2]}/`,
      embedUrl: `https://www.instagram.com/p/${m[2]}/embed/captioned/`, isShort: m[1] !== 'p', publishedAt: null, durationSec: null, thumbnail: { url: '', status: 'missing' }, description: '',
      confirmedTags: verifyTags('', '', team['ig:' + m[2]] || []), unverifiedNote: 'Open the post for the creator’s own caption. Diet and prices aren’t confirmed here.', source: 'team-pick', city: c || undefined } as FoodItem;
  }).filter(Boolean) as FoodItem[];
}
function seedFood(metro: string | null): FoodItem[] {
  return SEED_YT.filter(s => s.cat === 'food' && (!metro || s.metro === metro)).map(s => ytItem({ id: s.id, title: s.title, creator: 'Saved pick', creatorId: 'seed', desc: '', publishedAt: null, dur: null, short: false, source: 'seed', city: s.metro })).filter(Boolean) as FoodItem[];
}

function rank(items: FoodItem[], metro: string | null): FoodItem[] {
  const seen = new Set<string>(), out: FoodItem[] = [];
  const score = (i: FoodItem) => (i.source === 'youtube-rss' || i.source === 'team-pick' ? 0.3 : i.source === 'youtube-api' ? 0.2 : 0) + (metro && i.city === metro ? 0.25 : 0)
    + (i.publishedAt ? Math.max(0, 1 - (Date.now() - Date.parse(i.publishedAt)) / (365 * 864e5)) * 0.35 : 0) + Math.min(0.1, i.confirmedTags.length * 0.03);
  for (const i of items.slice().sort((a, b) => score(b) - score(a))) { const k = i.id + '|' + i.title.toLowerCase().slice(0, 40); if (seen.has(i.id) || seen.has(k)) continue; seen.add(i.id); seen.add(k); out.push(i); }
  return out;
}

const json = (b: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra } });
const hitsByIp = new Map<string, number[]>();
function limited(req: Request, n: number) { const ip = req.headers.get('cf-connecting-ip') || 'x', now = Date.now(), L = (hitsByIp.get(ip) || []).filter(t => now - t < 60_000); if (L.length >= n) return true; L.push(now); hitsByIp.set(ip, L); return false; }

export async function handleFoodFeed(req: Request, env: FoodFeedEnv, url: URL): Promise<Response> {
  if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
  if (limited(req, 40)) return json({ error: 'busy' }, 429);
  const F = env.FFEED_FETCH || fetch, cache = r2(env);
  const city = clean(url.searchParams.get('city'), 80).replace(/[^\p{L}\p{N} ,.'-]/gu, '') || null, metro = metroOf(city);
  const want = list(url.searchParams.get('tags')).filter(t => /^(halal|vegetarian|under-10|under-15|cuisine:[a-z-]+)$/.test(t));
  const stream = (STREAMS as string[]).includes(url.searchParams.get('stream') || '') ? url.searchParams.get('stream') as FoodStream : null;
  const refresh = url.searchParams.get('refresh') === '1';
  const team: Record<string, string[]> = (await cache.get('ffeed/team-tags.json')) || {};
  const ck = `ffeed/v1/${(metro || city || 'any').toLowerCase().replace(/[^a-z0-9]+/g, '-')}/${+!!env.YOUTUBE_API_KEY}`;
  let base: { at: number; partialRss?: boolean; items: FoodItem[]; notes: string[]; mode: string; quota: any } | null = refresh ? null : await cache.get(ck);
  if (!base || Date.now() - base.at > (base.partialRss ? 10 * 60e3 : 6 * 3600e3)) {
    const notes: string[] = []; let pool: FoodItem[] = [], quota: any = null, live = false;
    const chans = (SEED_CHANNELS as { id: string; name: string; tags: string[]; metro: string }[]).filter(c => c.tags.includes('food') && (!c.metro || c.metro === metro))
      .concat(list(env.FOOD_YT_CHANNELS).filter(id => /^UC[\w-]{22}$/.test(id)).map(id => ({ id, name: '', tags: ['food'], metro: '' })));
    pool = pool.concat(await rssPool(F, cache, chans.slice(0, 30), team, notes, env)); if (pool.length) live = true;
    if (env.YOUTUBE_API_KEY && city) {
      const sk = `ffeed/search/v1/${(metro || city).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, sc = await cache.get(sk);
      let r: { items: FoodItem[]; quota: any };
      if (sc && Date.now() - sc.at < 12 * 3600e3) r = { items: sc.items, quota: sc.quota }; else { r = await youtubeSearch(env, F, cache, metro || city, team, notes); if (r.items.length) await cache.put(sk, { at: Date.now(), items: r.items, quota: r.quota }); }
      pool = pool.concat(r.items); quota = r.quota; if (r.items.length) live = true; }
    else if (!env.YOUTUBE_API_KEY) notes.push('YouTube search is off (no API key); vetted channels only');
    pool = pool.concat(teamInstagram(env, metro, team));
    const seeds = seedFood(metro); if (pool.length < 12) pool = pool.concat(seeds);
    const next = { at: Date.now(), partialRss: notes.some(n => /channel feed/.test(n)) || !pool.some(i => i.source === 'youtube-rss'), items: rank(pool, metro).slice(0, 150), notes, mode: live ? (env.YOUTUBE_API_KEY && quota ? 'live' : 'partial') : 'fallback', quota };
    if (next.items.length || !base) base = next;   // keep the last good set when everything failed (stale-if-error)
    await cache.put(ck, base);
  }
  let items = base.items;
  const counts = { streams: Object.fromEntries(STREAMS.map(s => [s, items.filter(i => i.stream === s).length])) as Record<string, number>, tags: {} as Record<string, number> };
  for (const i of items) for (const t of i.confirmedTags) counts.tags[t.key] = (counts.tags[t.key] || 0) + 1;
  if (stream) items = items.filter(i => i.stream === stream);
  if (want.length) items = items.filter(i => want.every(w => i.confirmedTags.some(t => t.key === w)));
  return json({ items: items.slice(0, 80), counts, mode: base.mode, notes: base.notes, quota: base.quota, city: metro || city, generatedAt: new Date(base.at).toISOString(), cuisineLabels: CUISINE_LABEL },
    200, { 'cache-control': 'public, max-age=300' });
}
