/* Events: search the whole web for events the member asks for (Nov 28, 2026, Raj).
 *
 *  GET /api/event-search?q=<anything>&city=<City, ST>&days=60
 *    -> { items: [{ id, title, start, end, venue, address, city, url, source, free, price, desc }], checkedAt, cached }
 *
 *  Caravan's own list only has what its feeds collect. This lets a member search for anything ("Diwali garba",
 *  "Bad Bunny concert", "Python meetup", "free museum days") and get real upcoming events from across the web.
 *  Claude runs web searches; the Worker keeps an event only if its link came back in those search results (no invented
 *  links), it has a real date in the future (within `days`), and the link is a normal https page.
 *  Cached 6 h per query + city in R2 (SHARE_BUCKET); 12 live searches per hour per connection, 400 a day overall.
 *  Needs ANTHROPIC_API_KEY.
 */
import Anthropic from '@anthropic-ai/sdk';

type R2 = { get(k: string): Promise<{ text(): Promise<string> } | null>; put(k: string, v: string): Promise<unknown> };
export type EventSearchEnv = { ANTHROPIC_API_KEY?: string; SHARE_BUCKET?: R2; EVENT_SEARCH_MODEL?: string };
export type WebEvent = { id: string; title: string; start: string; end: string | null; venue: string; address: string; city: string; url: string; source: string; free: boolean | null; price: string; desc: string };

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const clip = (s: unknown, n: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const normUrl = (u: string) => String(u || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
const hits = new Map<string, number[]>();
const TTL = 6 * 3600e3, PER_HOUR = 12, PER_DAY = 400;

async function idOf(s: string) { const d = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)); return 'ws-' + [...new Uint8Array(d)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join(''); }

export async function searchEvents(env: EventSearchEnv, q: string, city: string, days: number): Promise<WebEvent[]> {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY! });
  const now = new Date(), today = now.toISOString().slice(0, 10), until = new Date(now.getTime() + days * 864e5).toISOString().slice(0, 10);
  const r = await client.messages.create({
    model: env.EVENT_SEARCH_MODEL || 'claude-opus-5-5', max_tokens: 5000,
    tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 6 }] as unknown as Anthropic.Messages.Tool[],
    system: `You find real upcoming events for a member of Caravan, an app for international students in the US.
Today is ${today}. Only events happening between ${today} and ${until}.
Where: ${city ? city + ' and nearby (within about an hour), or online if the search is clearly about online events' : 'anywhere in the US'}.
Search the web (event pages on Eventbrite, Luma, Meetup, Ticketmaster, venues, universities, city calendars, community groups)
for what the member asked. Prefer each event's own page. Only use URLs that actually appear in your search results, and only
events whose date you saw. Skip past events, private events and anything adult-only.
Finish with ONLY a JSON array (no prose) of up to 12 objects:
[{"title":"…","start":"YYYY-MM-DDTHH:MM (local time, or YYYY-MM-DD if no time)","end":"… or null","venue":"…","address":"street, city, ST",
  "url":"https://…","source":"Eventbrite|Luma|Meetup|Ticketmaster|venue|university|city|other","free":true|false|null,"price":"e.g. $15 or Free or ''",
  "desc":"one plain sentence about it"}]`,
    messages: [{ role: 'user', content: `Find upcoming events for: ${q}` }],
  });
  const seen = new Set<string>();
  for (const b of r.content as any[]) if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const x of b.content) if (x && x.url) seen.add(normUrl(x.url));
  const text = r.content.filter(b => b.type === 'text').map(b => (b as { text: string }).text).join('\n');
  const m = text.match(/\[[\s\S]*\]/); let arr: any[] = []; try { arr = m ? JSON.parse(m[0]) : []; } catch { arr = []; }
  const lo = now.getTime() - 864e5, hi = now.getTime() + (days + 1) * 864e5, out: WebEvent[] = [], dup = new Set<string>();
  for (const a of arr.slice(0, 16)) {
    const url = clip(a.url, 500); if (!/^https:\/\//i.test(url) || !seen.has(normUrl(url))) continue;
    const startRaw = clip(a.start, 25), t = Date.parse(startRaw.length === 10 ? startRaw + 'T12:00' : startRaw); if (isNaN(t) || t < lo || t > hi) continue;
    const title = clip(a.title, 140); if (title.length < 3) continue;
    const key = title.toLowerCase().replace(/[^a-z0-9]+/g, ' ') + '|' + startRaw.slice(0, 10); if (dup.has(key)) continue; dup.add(key);
    out.push({ id: await idOf(normUrl(url) + '|' + startRaw), title, start: new Date(t).toISOString(), end: a.end && !isNaN(Date.parse(a.end)) ? new Date(Date.parse(a.end)).toISOString() : null,
      venue: clip(a.venue, 100), address: clip(a.address, 140), city, url, source: clip(a.source, 30) || 'web', free: typeof a.free === 'boolean' ? a.free : null, price: clip(a.price, 30), desc: clip(a.desc, 240) });
  }
  return out.sort((x, y) => Date.parse(x.start) - Date.parse(y.start));
}

export async function handleEventSearch(req: Request, env: EventSearchEnv, url: URL): Promise<Response> {
  try {
    if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
    if (!env.ANTHROPIC_API_KEY) return json({ error: 'not_configured' }, 503);
    const q = clip(url.searchParams.get('q'), 80).replace(/[^\p{L}\p{N} +&/,.#()'!?:-]/gu, ''), city = clip(url.searchParams.get('city'), 60).replace(/[^\p{L}\p{N} ,.'-]/gu, '');
    const days = Math.max(7, Math.min(120, parseInt(url.searchParams.get('days') || '60', 10) || 60));
    if (q.length < 2) return json({ error: 'query' }, 400);
    const key = 'evsearch/v1/' + [q, city, days].join('|').toLowerCase().replace(/[^a-z0-9|]+/g, '-');
    if (env.SHARE_BUCKET) { try { const o = await env.SHARE_BUCKET.get(key); if (o) { const c = JSON.parse(await o.text()); if (Date.now() - c.at < TTL) return json({ items: c.items, checkedAt: new Date(c.at).toISOString(), cached: true }); } } catch { /* refresh */ } }
    const ip = req.headers.get('cf-connecting-ip') || 'x', now = Date.now(), recent = (hits.get(ip) || []).filter(t => now - t < 3600e3);
    if (recent.length >= PER_HOUR) return json({ error: 'busy' }, 429); recent.push(now); hits.set(ip, recent);
    if (env.SHARE_BUCKET) {
      const dk = 'evsearch/day/' + new Date().toISOString().slice(0, 10); let n = 0;
      try { const o = await env.SHARE_BUCKET.get(dk); n = o ? Number(await o.text()) || 0 : 0; } catch { n = 0; }
      if (n >= PER_DAY) return json({ error: 'daily_limit' }, 429); await env.SHARE_BUCKET.put(dk, String(n + 1));
    }
    const items = await searchEvents(env, q, city, days);
    if (env.SHARE_BUCKET) { try { await env.SHARE_BUCKET.put(key, JSON.stringify({ at: Date.now(), items })); } catch { /* optional */ } }
    return json({ items, checkedAt: new Date().toISOString(), cached: false });
  } catch (e) {
    if (e instanceof Anthropic.APIError) { console.error('event-search: API error', e.status, e.message); return json({ error: 'upstream_error' }, 502); }
    console.error('event-search', e); return json({ error: 'server_error' }, 500);
  }
}
