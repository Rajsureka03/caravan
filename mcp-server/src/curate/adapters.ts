/* Keyless-first adapters (Pass 416). Each one has three modes:
 *   'public' (default) — Caravan's own collected public data + keyless public endpoints. No API keys.
 *   'api'              — adds official APIs when their env var is set (see README "Adding API keys"); falls back to 'public'.
 *   'mock'             — fixtures for tests only, labelled "[Example]"; refused unless CURATE_ALLOW_MOCK=1 so example rows
 *                        can never be shown to members as real listings.
 * Nothing here takes or uses a location for ranking; food takes a city only to choose which restaurants to read. */
import type { CurateContext, EventItem, FeedItem, FoodItem, JobItem } from './types.js';
import { parseWorkAuth } from './workauth.js';
import { FIXTURES } from './fixtures.js';

const mockOk = (c: CurateContext) => { if (c.mode !== 'mock') return false; if (c.env.CURATE_ALLOW_MOCK !== '1') throw new Error('mock mode is for tests: set CURATE_ALLOW_MOCK=1'); return true; };
const clip = (s: unknown, n: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const xml = (s: string) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

// ---------------- Jobs: Workday + Greenhouse (+ the other ATS boards Caravan already reads) ----------------
const JOB_SRC: Record<string, JobItem['source']> = { Workday: 'workday', Greenhouse: 'greenhouse', Ashby: 'ashby', Lever: 'lever', Oracle: 'oracle', Eightfold: 'eightfold', YC: 'yc' };
const MODE = (w: string): JobItem['workMode'] => /remote/i.test(w) ? 'remote' : /hybrid/i.test(w) ? 'hybrid' : 'onsite';
export async function jobsAdapter(c: CurateContext, query: string): Promise<JobItem[]> {
  if (mockOk(c)) return FIXTURES.jobs.map(j => ({ ...j, workAuth: parseWorkAuth(j.roleTitle, j.summary) }));
  const raw: any[] = (await c.loadJson('/mcp-data/jobs.json')) || [];
  const out: JobItem[] = raw.map((j, i) => ({ id: 'job:' + i + ':' + String(j.apply_url || '').slice(-24), source: JOB_SRC[j.source] || 'greenhouse', roleTitle: clip(j.title, 160), companyName: clip(j.company, 80),
    location: clip(j.loc, 80), workMode: MODE(j.workplace || ''), postedAt: j.posted || null, applyUrl: j.apply_url, summary: clip(j.quote, 400),
    tags: [j.cat, j.type].filter(Boolean), liveStatus: j.live === 'open' ? 'open' : 'unverified',
    workAuth: parseWorkAuth(j.title, j.quote, j.wa_text, j.ev === 'says' ? 'visa sponsorship' : '', j.f1 ? 'OPT CPT' : '') }));
  // Live company boards (Greenhouse + Workday public APIs, no keys) are pulled at deploy time by prototype-v2/tools/ats_live.py
  // and arrive in jobs.json with wa_text: the posting's own sentences about visas / OPT / CPT / work authorization.
  return out;
}

// ---------------- Events: Eventbrite + Meetup + Campus Labs (+ campus calendars Caravan reads) ----------------
const EV_SRC: Record<string, EventItem['source']> = { Eventbrite: 'eventbrite', Meetup: 'meetup', 'Campus Engage': 'campus_labs', 'Campus Labs': 'campus_labs', Localist: 'localist', Luma: 'luma', iCal: 'ical' };
export async function eventsAdapter(c: CurateContext): Promise<EventItem[]> {
  if (mockOk(c)) return FIXTURES.events;
  const raw: any[] = (await c.loadJson('/mcp-data/events.json')) || [];
  // Caravan's events pipeline already collects Eventbrite, Meetup and Campus Labs (Campus Engage) public listings daily.
  const live: EventItem[] = [];
  // api: Eventbrite organisers Raj follows. EVENTBRITE_TOKEN (secret) + EVENTBRITE_ORG_IDS="123,456" (var). Free API.
  if (c.env.EVENTBRITE_TOKEN && c.env.EVENTBRITE_ORG_IDS) {
    const ids = String(c.env.EVENTBRITE_ORG_IDS).split(',').map(s => s.replace(/\D/g, '')).filter(Boolean).slice(0, 10);
    (await Promise.allSettled(ids.map(id => c.fetch(`https://www.eventbriteapi.com/v3/organizations/${id}/events/?status=live&order_by=start_asc&expand=venue,organizer&page_size=50`,
      { headers: { authorization: 'Bearer ' + c.env.EVENTBRITE_TOKEN }, signal: AbortSignal.timeout(7000) }).then(r => r.ok ? r.json() : null)))).forEach(r => {
      if (r.status !== 'fulfilled' || !r.value) return;
      for (const e of (r.value as any).events || []) { const v = e.venue || {}, ad = v.address || {}, desc = clip(e.description && e.description.text, 700);
        live.push({ id: 'eb:' + e.id, source: 'eventbrite', title: clip(e.name && e.name.text, 200), description: desc, startTime: e.start && e.start.utc, endTime: e.end && e.end.utc, locationName: clip(v.name, 120),
          addressOrVirtual: e.online_event ? 'Online' : clip(ad.localized_address_display, 160), organizerName: clip(e.organizer && e.organizer.name, 120), categoryTags: [], isFree: !!e.is_free, rsvpUrl: e.url,
          city: String(ad.city || '').toLowerCase(), workAuth: parseWorkAuth(e.name && e.name.text, desc) }); } });
  }
  return live.concat(raw.filter(e => e.start && e.url).map(e => ({ id: 'ev:' + e.id, source: EV_SRC[e.source] || 'ical', title: clip(e.title, 200), description: clip(e.desc, 700), startTime: e.start, endTime: e.end || undefined,
    locationName: clip(e.venue || e.school, 120), addressOrVirtual: e.online ? 'Online' : clip(e.addr || e.venue || e.city, 160), organizerName: clip(e.host || e.school, 120), categoryTags: e.tags || [],
    isFree: e.free === true ? true : e.free === false ? false : undefined, rsvpUrl: e.url, city: e.city, workAuth: parseWorkAuth(e.title, e.desc) }))).filter((x, i, A) => A.findIndex(y => y.rsvpUrl === x.rsvpUrl) === i);
}

// ---------------- Feed: YouTube + Instagram ----------------
async function ytRss(c: CurateContext, ch: { id: string; name: string; tags: string[] }): Promise<FeedItem[]> {
  const r = await c.fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(ch.id)}`, { signal: AbortSignal.timeout(6000) }); if (!r.ok) return [];
  const x = await r.text(), out: FeedItem[] = [];
  for (const e of x.split('<entry>').slice(1, 11)) { const id = /<yt:videoId>([\w-]{11})<\/yt:videoId>/.exec(e)?.[1]; if (!id) continue;
    const title = xml(/<title>([\s\S]*?)<\/title>/.exec(e)?.[1] || ''), desc = xml(/<media:description>([\s\S]*?)<\/media:description>/.exec(e)?.[1] || '');
    out.push({ id: 'yt:' + id, source: 'youtube', creatorName: ch.name, creatorHandle: ch.id, titleOrCaption: clip(title + (desc ? ' — ' + desc : ''), 500), mediaUrl: `https://www.youtube-nocookie.com/embed/${id}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, externalUrl: `https://www.youtube.com/watch?v=${id}`, publishedAt: /<published>([^<]+)<\/published>/.exec(e)?.[1] || null, topicTags: ch.tags, workAuth: parseWorkAuth(title, desc) }); }
  return out;
}
const IG_TAGS: [RegExp, string][] = [[/\b(opt|cpt|h1b|visa|sponsor|f1|immigration)/, 'f1visa'], [/\b(intern|job|career|resume|interview)/, 'internship'], [/\b(food|eat|restaurant|recipe|cook)/, 'foodie'],
  [/\b(grad|masters|phd|research)/, 'gradschool'], [/\b(abroad|international|culture)/, 'internationalstudents'], [/\b(campus|college|dorm|class|study)/, 'collegelife']];
const IG_IDS = new Map<string, string>();
async function igHashtag(c: CurateContext, terms: string[]): Promise<FeedItem[]> {
  const tag = (IG_TAGS.find(([r]) => terms.some(t => r.test(t))) || [])[1]; if (!tag) return [];
  const bid = String(c.env.IG_GRAPH_BUSINESS_ID).replace(/\D/g, ''), tok = encodeURIComponent(String(c.env.IG_GRAPH_TOKEN)), G = 'https://graph.facebook.com/v21.0/';
  let id = IG_IDS.get(tag); if (!id) { const r = await c.fetch(`${G}ig_hashtag_search?user_id=${bid}&q=${tag}&access_token=${tok}`, { signal: AbortSignal.timeout(7000) }); if (!r.ok) return [];
    id = (((await r.json()) as any).data || [])[0]?.id; if (!id) return []; IG_IDS.set(tag, id); }
  const m = await c.fetch(`${G}${id}/top_media?user_id=${bid}&fields=id,caption,media_type,permalink,timestamp&limit=25&access_token=${tok}`, { signal: AbortSignal.timeout(7000) }); if (!m.ok) return [];
  return ((((await m.json()) as any).data || []) as any[]).filter(p => p.permalink).map(p => { const code = /\/(?:p|reel)\/([\w-]+)/.exec(p.permalink)?.[1] || p.id;
    return { id: 'ig:' + code, source: 'instagram' as const, creatorName: '', creatorHandle: '', titleOrCaption: clip(p.caption, 500), mediaUrl: p.permalink.replace(/\/?$/, '/') + 'embed/captioned/', thumbnailUrl: '',
      externalUrl: p.permalink, publishedAt: p.timestamp || null, topicTags: ['#' + tag], workAuth: parseWorkAuth(p.caption) }; });
}
export async function feedAdapter(c: CurateContext, query: string, terms: string[]): Promise<FeedItem[]> {
  if (mockOk(c)) return FIXTURES.feed;
  const seed = (await c.loadJson('/mcp-data/feed.json')) || { youtube: [], channels: [], instagram: [] };
  const out: FeedItem[] = (seed.youtube || []).map((v: any) => ({ id: 'yt:' + v.id, source: 'youtube', creatorName: v.creator, creatorHandle: '', titleOrCaption: v.title, mediaUrl: `https://www.youtube-nocookie.com/embed/${v.id}`,
    thumbnailUrl: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, externalUrl: `https://www.youtube.com/watch?v=${v.id}`, publishedAt: null, topicTags: v.tags || [], workAuth: parseWorkAuth(v.title) }));
  (seed.instagram || []).forEach((p: any) => out.push({ id: 'ig:' + p.code, source: 'instagram', creatorName: p.creator, creatorHandle: p.creator, titleOrCaption: p.title, mediaUrl: `https://www.instagram.com/${p.reel ? 'reel' : 'p'}/${p.code}/embed/captioned/`,
    thumbnailUrl: '', externalUrl: `https://www.instagram.com/${p.reel ? 'reel' : 'p'}/${p.code}/`, publishedAt: null, topicTags: p.tags || [], workAuth: parseWorkAuth(p.title) }));
  // keyless: the latest uploads of Caravan's vetted channels whose subjects match the query (YouTube channel RSS, no quota)
  const chans = (seed.channels || []).map((ch: any) => ({ ch, hit: terms.filter(t => (ch.name + ' ' + ch.tags.join(' ')).toLowerCase().includes(t)).length })).sort((a: any, b: any) => b.hit - a.hit).slice(0, 6).map((x: any) => x.ch);
  (await Promise.allSettled(chans.map((ch: any) => ytRss(c, ch)))).forEach(r => { if (r.status === 'fulfilled') out.push(...r.value); });
  if (c.mode === 'api' && c.env.YOUTUBE_API_KEY) {   // official search (100 units)
    try { const r = await c.fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&safeSearch=strict&maxResults=15&q=${encodeURIComponent(query)}&key=${encodeURIComponent(c.env.YOUTUBE_API_KEY)}`, { signal: AbortSignal.timeout(7000) });
      if (r.ok) for (const x of ((await r.json()) as any).items || []) { const id = x.id && x.id.videoId, sn = x.snippet || {}; if (!id) continue;
        out.push({ id: 'yt:' + id, source: 'youtube', creatorName: sn.channelTitle || '', creatorHandle: sn.channelId || '', titleOrCaption: clip((sn.title || '') + ' — ' + (sn.description || ''), 500), mediaUrl: `https://www.youtube-nocookie.com/embed/${id}`,
          thumbnailUrl: (sn.thumbnails && sn.thumbnails.high && sn.thumbnails.high.url) || '', externalUrl: `https://www.youtube.com/watch?v=${id}`, publishedAt: sn.publishedAt || null, topicTags: [], workAuth: parseWorkAuth(sn.title, sn.description) }); } } catch { /* public results stand */ }
  }
  // api: Instagram hashtag search (free Graph API; needs IG_GRAPH_TOKEN + IG_GRAPH_BUSINESS_ID and Meta's Instagram Public Content Access).
  // Instagram allows 30 unique hashtags per 7 days, so only this fixed list of student topics is ever searched.
  if (c.env.IG_GRAPH_TOKEN && c.env.IG_GRAPH_BUSINESS_ID) { try { out.push(...await igHashtag(c, terms)); } catch { /* seeds stand */ } }
  const seen = new Set<string>(); return out.filter(x => !seen.has(x.id) && (seen.add(x.id), true));
}

// ---------------- Food: OpenStreetMap places + Google Maps + YouTube / Instagram mentions ----------------
const B32 = '0123456789bcdefghjkmnpqrstuvwxyz';
function gh(lat: number, lng: number, p: number) { let a = [-90, 90], o = [-180, 180], s = '', ev = true, bit = 0, ch = 0;
  while (s.length < p) { const r = ev ? o : a, v = ev ? lng : lat, m = (r[0] + r[1]) / 2; if (v >= m) { ch = ch * 2 + 1; r[0] = m; } else { ch *= 2; r[1] = m; } ev = !ev; if (++bit === 5) { s += B32[ch]; bit = 0; ch = 0; } } return s; }
export async function foodAdapter(c: CurateContext, city: string, feed: FeedItem[]): Promise<FoodItem[]> {
  if (mockOk(c)) return FIXTURES.food;
  const C = await c.loadJson('/food-idx/cities.json'), I = await c.loadJson('/food-idx/index.json'); if (!C || !I) return [];
  const key = city.toLowerCase().replace(/\s*,\s*/, ', '); let k = C[key] ? key : Object.keys(C).filter(x => x.split(', ')[0] === key.split(', ')[0] || x.split(', ')[0] === key.split(', ')[0] + ' city').sort((a, b) => C[b][2] - C[a][2])[0];
  if (!k) return []; const [lat, lng] = C[k], name = k.split(', ')[0];
  // the city's own cells (not a distance ranking: membership is by the address city on each record)
  const want = new Set<string>(); for (let a = lat - .2; a <= lat + .2; a += .08) for (let b = lng - .25; b <= lng + .25; b += .08) { const c4 = gh(a, b, 4); if (c4 in I.cells) want.add(I.cells[c4] === 0 ? gh(a, b, 5) : c4); }
  const rows: any[] = []; for (const cell of want) { const L = await c.loadJson('/food-idx/c/' + cell + '.json'); if (L) rows.push(...L); }
  const out: FoodItem[] = rows.filter(r => String(r[6]).toLowerCase() === name).map(r => {
    const cu = String(r[3] || '').split(';').filter(Boolean), diet = [r[4] & 1 && 'vegetarian', r[4] & 2 && 'vegan', r[4] & 4 && 'halal', r[4] & 8 && 'kosher'].filter(Boolean) as string[];
    const nm = String(r[0]).toLowerCase(), posts = feed.filter(f => nm.length > 4 && f.titleOrCaption.toLowerCase().includes(nm)).map(f => ({ source: f.source, title: clip(f.titleOrCaption, 140), url: f.externalUrl, publishedAt: f.publishedAt }));
    const last = posts.map(p => p.publishedAt).filter(Boolean).sort().pop() || null;
    return { id: 'osm:' + r[14], placeName: r[0], sources: ['openstreetmap', 'google_maps', ...(posts.some(p => p.source === 'youtube') ? ['youtube' as const] : []), ...(posts.some(p => p.source === 'instagram') ? ['instagram' as const] : [])],
      cuisineTags: [...cu, ...diet], address: [r[5], r[6], r[7]].filter(Boolean).join(', '), hoursSummary: r[9] || undefined,
      mapsUrl: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([r[0], r[5], r[6], r[7]].filter(Boolean).join(', ')), socialPosts: posts, lastUpdatedAt: last } as FoodItem; });
  // TODO(api-key): with GOOGLE_PLACES_KEY, /api/food-live adds rating, price level and open-now for the top results (live, never stored).
  return out;
}
