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
    workAuth: parseWorkAuth(j.title, j.quote, j.ev === 'says' ? 'visa sponsorship' : '', j.f1 ? 'OPT CPT' : '') }));
  // Greenhouse public boards (keyless JSON): GREENHOUSE_BOARDS="airbnb,stripe" — read live and added to the pool
  for (const b of String(c.env.GREENHOUSE_BOARDS || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 8)) {
    try { const r = await c.fetch(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(b)}/jobs?content=true`, { signal: AbortSignal.timeout(6000) }); if (!r.ok) continue;
      for (const j of ((await r.json()) as any).jobs || []) { const body = clip(String(j.content || '').replace(/&lt;[^&]*&gt;|<[^>]+>/g, ' '), 3000);
        out.push({ id: 'gh:' + b + ':' + j.id, source: 'greenhouse', roleTitle: clip(j.title, 160), companyName: b, location: clip(j.location && j.location.name, 80), workMode: MODE(String(j.location && j.location.name || '')),
          postedAt: j.updated_at || null, applyUrl: j.absolute_url, summary: clip(body, 400), tags: (j.departments || []).map((d: any) => d.name).slice(0, 3), liveStatus: 'open', workAuth: parseWorkAuth(j.title, body) }); } } catch { /* this board stays out */ }
  }
  // Workday public search (keyless CXS): WORKDAY_SITES="nvidia.wd5.myworkdayjobs.com|nvidia|NVIDIAExternalCareerSite"
  for (const s of String(c.env.WORKDAY_SITES || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 6)) {
    const [host, tenant, site] = s.split('|'); if (!host || !tenant || !site) continue;
    try { const r = await c.fetch(`https://${host}/wday/cxs/${tenant}/${site}/jobs`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 0, searchText: query.slice(0, 80) }), signal: AbortSignal.timeout(6000) });
      if (!r.ok) continue; for (const j of ((await r.json()) as any).jobPostings || []) out.push({ id: 'wd:' + host + j.externalPath, source: 'workday', roleTitle: clip(j.title, 160), companyName: tenant, location: clip(j.locationsText, 80),
        workMode: MODE(String(j.remoteType || j.locationsText || '')), postedAt: null, applyUrl: `https://${host}/${site}${j.externalPath}`, summary: clip((j.bulletFields || []).join(' · '), 300), tags: [], liveStatus: 'open', workAuth: parseWorkAuth(j.title) }); } catch { /* skip */ }
  }
  return out;
}

// ---------------- Events: Eventbrite + Meetup + Campus Labs (+ campus calendars Caravan reads) ----------------
const EV_SRC: Record<string, EventItem['source']> = { Eventbrite: 'eventbrite', Meetup: 'meetup', 'Campus Engage': 'campus_labs', 'Campus Labs': 'campus_labs', Localist: 'localist', Luma: 'luma', iCal: 'ical' };
export async function eventsAdapter(c: CurateContext): Promise<EventItem[]> {
  if (mockOk(c)) return FIXTURES.events;
  const raw: any[] = (await c.loadJson('/mcp-data/events.json')) || [];
  // TODO(api-key): with EVENTBRITE_TOKEN, also read organisers' live events from the Eventbrite API (v3 /organizations/{id}/events);
  // Caravan's events pipeline already collects Eventbrite, Meetup and Campus Labs (Campus Engage) public listings daily.
  return raw.filter(e => e.start && e.url).map(e => ({ id: 'ev:' + e.id, source: EV_SRC[e.source] || 'ical', title: clip(e.title, 200), description: clip(e.desc, 700), startTime: e.start, endTime: e.end || undefined,
    locationName: clip(e.venue || e.school, 120), addressOrVirtual: e.online ? 'Online' : clip(e.addr || e.venue || e.city, 160), organizerName: clip(e.host || e.school, 120), categoryTags: e.tags || [],
    isFree: e.free === true ? true : e.free === false ? false : undefined, rsvpUrl: e.url, city: e.city, workAuth: parseWorkAuth(e.title, e.desc) }));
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
  // TODO(api-key): Instagram hashtag search needs IG_GRAPH_TOKEN + IG_GRAPH_BUSINESS_ID and Meta's Instagram Public Content Access (see /api/feed-topic).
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
