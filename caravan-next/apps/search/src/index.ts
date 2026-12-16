/**
 * caravan-search-preview (Dec 14, 2026): one universal search for Caravan.
 *
 *   POST /api/search  { q, context?, history?, schoolId?, tzOffset? }  (Authorization: Bearer <Supabase token> when signed in)
 *     -> { query, criteria, followUp, filters, categories, people?, events?, immigration?, general? }
 *   GET  /api/events?q=&free=1          pipeline events for the Events screen (same filters as search)
 *   GET  /api/health                    which parts are switched on
 *
 * Everything else is the /next web app (static assets). Same-site only; size caps; 30 searches a minute per IP; answers that
 * use Claude are limited to 40 a day per IP and cached for 24 hours per school and question.
 */
import { eduDomain, GOV_DOMAINS, immigrationDomains } from './allowlist';
import { anyRetrieval } from './retrieve';
import { topicCheck } from './topic';
import { describe, isPublicRoleQuery, mergeFollowUp, parse, toSchool, type Category, type Criteria, type School, type SchoolRow } from './criteria';
import { liveEvents, toCaravanCities, type ProviderEnv } from './providers';
import { flatten, locate, searchEvents, type EventsFile, type EventHit, type FlatEvent } from './events';
import { loadDirectory, searchPeople, type PeopleResult } from './people';
import { generalAnswer, immigrationAnswer, publicProfiles, webEvents, type GeneralAnswer, type ImmigrationAnswer, type OnText } from './ai';

export interface Env {
  ASSETS: { fetch(req: Request | string): Promise<Response> };
  SUPABASE_URL: string; SUPABASE_ANON: string;
  ANTHROPIC_API_KEY?: string; SEARCH_MODEL?: string;
  /** Written answers per connection per day (default 40). */ AI_DAILY_MAX?: string;
  /** Retrieval tiers for answers (retrieve.ts), each optional. */ TAVILY_API_KEY?: string; FIRECRAWL_API_KEY?: string; EXA_API_KEY?: string;
  /** Other sites allowed to call the API from a browser (comma-separated origins), e.g. the main site serving /next. */
  ALLOWED_ORIGINS?: string;
}
type WorkerEnv = Env & ProviderEnv;
/** Live events per Caravan city after the 30-mile mapping (what search sees). */
async function liveCityCounts(env: WorkerEnv) {
  const d = await loadData(env), live = await liveEvents(env);
  return toCaravanCities(live.events, d.cityLL).reduce<Record<string, number>>((m, e) => (m[e.city || 'no city'] = (m[e.city || 'no city'] || 0) + 1, m), {});
}
/** Pipeline events plus live provider events (Eventbrite now). Live records come first so a duplicate shows Eventbrite's own fresh copy. */
async function allEvents(env: WorkerEnv, d: { events: FlatEvent[]; cityLL: Record<string, [number, number]> }) {
  const live = await liveEvents(env);
  return live.events.length ? [...toCaravanCities(live.events, d.cityLL), ...d.events] : d.events;
}

export interface SearchResponse {
  query: string; criteria: Criteria; followUp: boolean; filters: string[]; categories: Category[];
  people?: PeopleResult; events?: { exact: EventHit[]; related: EventHit[]; web: EventHit[]; total: number; checkedAt: string; place: string | null;
    /** Whether a web search for more events can run (the "Look on the web for more" button). */
    webOn?: boolean;
    /** This answer already looked on the web (the member asked for more). */
    webTried?: boolean };
  immigration?: ImmigrationAnswer; general?: GeneralAnswer;
}

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra } });
class HttpError extends Error { constructor(public status: number, public code: string) { super(code); } }

/* ------------------------------------------------------------------ data (per isolate) */

let data: Promise<{ events: FlatEvent[]; checkedAt: string; schools: SchoolRow[]; cityKeys: string[]; cityLL: Record<string, [number, number]> }> | null = null;
function loadData(env: Env) {
  return (data ??= (async () => {
    const get = async (p: string) => { const r = await env.ASSETS.fetch(new Request('https://assets.local' + p)); if (!r.ok) throw new Error('data_missing ' + p); return r.json(); };
    const [ev, sc, rm] = await Promise.all([get('/_data/events.json') as Promise<EventsFile>, get('/_data/schools.json') as Promise<{ s: SchoolRow[] }>, get('/_data/events-removed.json').catch(() => []) as Promise<unknown>]);
    const removed = new Set<string>(Array.isArray(rm) ? rm.map(String) : Array.isArray((rm as { ids?: unknown }).ids) ? (rm as { ids: unknown[] }).ids.map(String) : []);
    const cityLL = Object.fromEntries(Object.entries(ev.cities).map(([k, c]) => [k, c.ll])) as Record<string, [number, number]>;
    return { events: locate(flatten(ev, removed), sc.s as never, cityLL), checkedAt: ev.generated, schools: sc.s, cityKeys: Object.keys(ev.cities), cityLL: Object.fromEntries(Object.entries(ev.cities).map(([k, c]) => [k, c.ll])) };
  })().catch(e => { data = null; throw e; }));
}

/* ------------------------------------------------------------------ limits and cache */

const hits = new Map<string, number[]>();
function perMinute(ip: string, max: number) {
  const now = Date.now(), recent = (hits.get(ip) || []).filter(t => now - t < 60_000);
  if (recent.length >= max) throw new HttpError(429, 'busy');
  recent.push(now); hits.set(ip, recent);
}
async function sha(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
}
const cache = () => (globalThis as unknown as { caches?: { default: Cache } }).caches?.default;
/** Best-effort daily counter in the edge cache (per data centre). Returns false once the IP is over the limit. */
async function aiAllowed(ip: string, max = 40, kind = 'ai'): Promise<boolean> {
  const c = cache(); if (!c) return true;
  const key = `https://search-limit.local/${new Date().toISOString().slice(0, 10)}/${await sha(kind + ':' + ip)}`;
  const r = await c.match(key), n = r ? Number(await r.text()) || 0 : 0;
  if (n >= max) return false;
  await c.put(key, new Response(String(n + 1), { headers: { 'cache-control': 'max-age=86400' } }));
  return true;
}
async function cached<T>(key: string, make: () => Promise<T>, keep: (v: T) => boolean): Promise<T> {
  const c = cache(); const url = `https://search-cache.local/v1/${await sha(key)}`;
  if (c) { const r = await c.match(url); if (r) return r.json() as Promise<T>; }
  const v = await make();
  if (c && keep(v)) await c.put(url, new Response(JSON.stringify(v), { headers: { 'content-type': 'application/json', 'cache-control': 'max-age=86400' } }));
  return v;
}

/* ------------------------------------------------------------------ request parsing */

const allowed = (env: Env) => (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
/** Same site, or one of ALLOWED_ORIGINS (exact match). Anything else is refused before any work is done. */
function sameSite(req: Request, env: Env) {
  const o = req.headers.get('origin');
  if (o && o !== new URL(req.url).origin && !allowed(env).includes(o)) throw new HttpError(403, 'cross_site');
}
function cors(req: Request, env: Env): Record<string, string> {
  const o = req.headers.get('origin');
  return o && allowed(env).includes(o)
    ? { 'access-control-allow-origin': o, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400', vary: 'Origin' }
    : {};
}
const bearer = (req: Request) => { const a = req.headers.get('authorization') || ''; return /^Bearer [\w.-]{20,4096}$/.test(a) ? a.slice(7) : null; };

/** Previous criteria sent back by the page. Only known keys with the right types survive; the school is re-looked-up here. */
function cleanContext(raw: unknown, schools: SchoolRow[]): Criteria | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, any>, h = (r.hard && typeof r.hard === 'object' ? r.hard : {}) as Record<string, any>;
  const cats = Array.isArray(r.categories) ? r.categories.filter((c: unknown) => ['people', 'events', 'immigration', 'general'].includes(String(c))) : [];
  if (!cats.length) return null;
  const s = (v: unknown, n = 80) => (typeof v === 'string' && v.length <= n ? v : undefined);
  const iso = (v: unknown) => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : undefined);
  const row = typeof h.school?.unitid === 'number' ? schools.find(x => x[0] === h.school.unitid) : undefined;
  const hard: Criteria['hard'] = {
    ...(h.free === true ? { free: true as const } : {}), ...(typeof h.online === 'boolean' ? { online: h.online } : {}),
    ...(iso(h.from) && iso(h.to) ? { from: iso(h.from), to: iso(h.to), when: s(h.when, 30) } : {}),
    ...(row ? { school: toSchool(row, eduDomain) } : {}), ...(s(h.city) ? { city: s(h.city) } : {}),
    ...(s(h.country) ? { country: s(h.country) } : {}), ...(s(h.language) ? { language: s(h.language) } : {}), ...(s(h.major) ? { major: s(h.major) } : {}),
  };
  const terms = Array.isArray(r.terms) ? r.terms.filter((t: unknown) => typeof t === 'string' && t.length <= 40).slice(0, 8) : [];
  return { text: s(r.text, 300) || '', categories: cats, terms, hard };
}

/* ------------------------------------------------------------------ search */

export async function search(req: Request, env: Env, fetcher: typeof fetch = fetch, onText?: OnText): Promise<SearchResponse> {
  const text = await req.text();
  if (text.length > 8_000) throw new HttpError(413, 'too_large');
  let body: Record<string, unknown>;
  try { body = JSON.parse(text); } catch { throw new HttpError(400, 'bad_json'); }
  const q = String(body.q || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!q) throw new HttpError(400, 'empty');
  const d = await loadData(env), now = new Date();
  const tz = Number(body.tzOffset), tzOffset = Number.isFinite(tz) && Math.abs(tz) <= 840 ? tz : -300;
  const parsed = parse(q, { now, tzOffset, schools: d.schools, cityKeys: d.cityKeys, eduDomain });
  const { criteria, followUp } = mergeFollowUp(cleanContext(body.context, d.schools), parsed, q);
  // `more`: the member asked to look on the web because few events came back (Dec 15, 2026).
  const more = body.more === true;
  const history = (Array.isArray(body.history) ? body.history : []).map(String).filter(Boolean).slice(-3).map(s => s.slice(0, 300));

  // The member's own school (from their profile) sets the official domain for answers and a default place for events.
  const homeRow = typeof body.schoolId === 'number' ? d.schools.find(x => x[0] === body.schoolId) : undefined;
  const home: School | null = homeRow ? toSchool(homeRow, eduDomain) : null;
  const named = criteria.hard.school ?? home;
  const schoolSite = named?.domain ? { name: named.short, domain: named.domain } : null;
  const ip = req.headers.get('cf-connecting-ip') || 'local', token = bearer(req);
  const out: SearchResponse = { query: q, criteria, followUp, filters: describe(criteria.hard), categories: criteria.categories };
  let aiOk: boolean | null = null;
  const ai = async () => (aiOk ??= !!env.ANTHROPIC_API_KEY && await aiAllowed(ip, Number(env.AI_DAILY_MAX) || 40));
  // Answers: 'off' only when no answer service is configured at all; over the daily limit is 'limited', said plainly.
  let ansOk: 'ok' | 'off' | 'limited' | null = null;
  const answers = async () => (ansOk ??= !(env.ANTHROPIC_API_KEY || anyRetrieval(env)) ? 'off' : (aiOk ??= await aiAllowed(ip, Number(env.AI_DAILY_MAX) || 40)) ? 'ok' : 'limited');

  await Promise.all(criteria.categories.map(async cat => {
    if (cat === 'events') {
      // No place named: events near the member's school when we know it, otherwise everywhere Caravan collects.
      const c2: Criteria = structuredClone(criteria);
      let place: string | null = c2.hard.school?.short ?? c2.hard.city ?? null;
      if (!c2.hard.school && !c2.hard.city && home) {
        const key = d.cityKeys.find(k => k === `${home.city}, ${home.state}`);
        if (key) { c2.hard.city = key; place = `${key} (near ${home.short})`; out.filters.push(`Near ${home.short}`); }
      }
      const res = searchEvents(await allEvents(env, d), c2, now, d.checkedAt);
      let web: EventHit[] = [];
      if ((res.exact.length < 3 && c2.terms.length || more && res.exact.length < 8) && await ai()) {
        const where = c2.hard.school ? `${c2.hard.school.name}, ${c2.hard.school.city}` : c2.hard.city ?? null;
        web = await cached(`webev|${where}|${c2.hard.from?.slice(0, 13)}|${c2.hard.to?.slice(0, 13)}|${c2.hard.free}|${c2.hard.online}|${c2.terms.join(' ')}`,
          () => webEvents(env, c2, where, now).catch(() => []), v => v.length > 0);
        web = web.filter(w => Date.parse(w.start) >= now.getTime() && !res.exact.some(e => e.url && e.url === w.url));
      }
      out.events = { ...res, web, place, webOn: !!env.ANTHROPIC_API_KEY, ...(more ? { webTried: true } : {}) };
    }
    if (cat === 'people') {
      const rows = await loadDirectory(env, token, fetcher).catch(() => null);
      const found = rows ? searchPeople(rows, criteria) : { exact: [], related: [] };
      let pub: PeopleResult['publicProfiles'] = [];
      if (isPublicRoleQuery(q) && schoolSite && await ai())
        pub = await cached(`pub|${schoolSite.domain}|${q.toLowerCase()}`, () => publicProfiles(env, q, schoolSite).catch(() => []), v => v.length > 0);
      out.people = { signedIn: rows !== null, ...found, publicProfiles: pub };
    }
    if (cat === 'immigration') {
      const domains = immigrationDomains(schoolSite?.domain ?? null);
      const st = await answers();
      if (st !== 'ok') { out.immigration = { status: st, question: q, shortAnswer: '', eligibility: [], considerations: [], university: [], sources: [], lastVerified: new Date().toISOString(), school: schoolSite }; return; }
      const make = () => immigrationAnswer(env, q, schoolSite, domains, history, fetcher);
      try { out.immigration = history.length ? await make() : await cached(`imm2|${schoolSite?.domain}|${q.toLowerCase()}`, make, v => v.status === 'answered'); }
      catch (e) { console.error('immigration_failed', String(e).slice(0, 200)); out.immigration = { status: 'off', question: q, shortAnswer: '', eligibility: [], considerations: [], university: [], sources: [], lastVerified: new Date().toISOString(), school: schoolSite }; }
    }
    if (cat === 'general') {
      const st = await answers();
      if (st !== 'ok') { out.general = { status: st, answer: '', sources: [], checkedAt: new Date().toISOString() }; return; }
      const official = [...GOV_DOMAINS, ...(schoolSite ? [schoolSite.domain] : [])];
      const make = () => generalAnswer(env, q, schoolSite, official, history, fetcher, onText);
      try { out.general = history.length ? await make() : await cached(`gen2|${schoolSite?.domain}|${q.toLowerCase()}`, make, v => v.status === 'answered'); }
      catch (e) { console.error('general_failed', String(e).slice(0, 200)); out.general = { status: 'off', answer: '', sources: [], checkedAt: new Date().toISOString() }; }
    }
  }));
  return out;
}

async function eventsList(url: URL, env: Env) {
  const d = await loadData(env), now = new Date();
  const q = (url.searchParams.get('q') || '').slice(0, 200);
  const schoolId = Number(url.searchParams.get('school'));
  const c = parse(q || 'events', { now, tzOffset: Number(url.searchParams.get('tz')) || -300, schools: d.schools, cityKeys: d.cityKeys, eduDomain });
  if (url.searchParams.get('free') === '1') c.hard.free = true;
  const home = Number.isFinite(schoolId) ? d.schools.find(x => x[0] === schoolId) : undefined;
  if (!c.hard.school && !c.hard.city && home) { const k = d.cityKeys.find(k => k === `${home[3]}, ${home[4]}`); if (k) c.hard.city = k; }
  const res = searchEvents(await allEvents(env, d), c, now, d.checkedAt, { exact: 30, related: 0 });
  return { ...res, filters: describe(c.hard) };
}

/** POST /api/topic {prev: string[], q}: follow-up or new topic (topic.ts). 503 when Claude can't decide; the app then uses its own rules. */
async function topic(req: Request, env: Env, h: Record<string, string>): Promise<Response> {
  const b = await req.json().catch(() => null) as { prev?: unknown; q?: unknown } | null;
  const q = typeof b?.q === 'string' ? b.q.trim().slice(0, 400) : '';
  const prev = Array.isArray(b?.prev) ? b!.prev.filter((x): x is string => typeof x === 'string').map(x => x.slice(0, 400)).slice(-4) : [];
  if (!q || !prev.length) return json({ error: 'bad_request' }, 400, h);
  if (!env.ANTHROPIC_API_KEY) return json({ error: 'not_configured' }, 503, h);
  if (!(await aiAllowed(req.headers.get('cf-connecting-ip') || 'local', 300, 'topic'))) return json({ error: 'limited' }, 429, h);
  const v = await topicCheck(env, prev, q);
  return v ? json(v, 200, h) : json({ error: 'unavailable' }, 503, h);
}

/**
 * POST /api/search/stream (Dec 16, 2026): the same search as /api/search, sent as server-sent events.
 * `text` events carry the general answer so far (whole text each time, so a dropped event loses nothing);
 * `done` carries the exact SearchResponse /api/search returns; `error` carries { error, status }.
 */
function streamSearch(req: Request, env: Env, h: Record<string, string>): Response {
  const ts = new TransformStream<Uint8Array, Uint8Array>(), w = ts.writable.getWriter(), enc = new TextEncoder();
  let open = true;
  const send = (event: string, data: unknown) => open ? w.write(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)).catch(() => { open = false; }) : Promise.resolve();
  let pending = '', timer: ReturnType<typeof setTimeout> | null = null;
  // At most ~12 updates a second, so a fast answer doesn't turn into hundreds of tiny writes.
  const onText: OnText = t => { pending = t; timer ??= setTimeout(() => { timer = null; void send('text', { t: pending }); }, 80); };
  (async () => {
    try {
      const out = await search(req, env, fetch, onText);
      if (timer) { clearTimeout(timer); timer = null; }
      await send('done', out);
    } catch (e) {
      if (timer) { clearTimeout(timer); timer = null; }
      const he = e instanceof HttpError ? e : null;
      if (!he) console.error('search_error', e instanceof Error ? e.message : String(e));
      await send('error', { error: he?.code ?? 'server_error', status: he?.status ?? 500 });
    } finally { open = false; await w.close().catch(() => {}); }
  })();
  return new Response(ts.readable, { status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...h } });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    const h = cors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: Object.keys(h).length ? 204 : 403, headers: h });
    try {
      if (url.pathname === '/api/health' && req.method === 'GET')
        return json({ ok: true, ai: !!env.ANTHROPIC_API_KEY, retrieval: { tavily: !!env.TAVILY_API_KEY, firecrawl: !!env.FIRECRAWL_API_KEY, exa: !!env.EXA_API_KEY }, people: !!env.SUPABASE_URL, events: (await liveEvents(env as WorkerEnv)).status, liveCities: await liveCityCounts(env as WorkerEnv) }, 200, h);
      perMinute(req.headers.get('cf-connecting-ip') || 'local', 30);
      if (url.pathname === '/api/search' && req.method === 'POST') { sameSite(req, env); return json(await search(req, env), 200, h); }
      if (url.pathname === '/api/search/stream' && req.method === 'POST') { sameSite(req, env); return streamSearch(req, env, h); }
      if (url.pathname === '/api/topic' && req.method === 'POST') { sameSite(req, env); return await topic(req, env, h); }
      if (url.pathname === '/api/events' && req.method === 'GET') { sameSite(req, env); return json(await eventsList(url, env), 200, h); }
      return json({ error: 'not_found' }, 404, h);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.code }, e.status, h);
      console.error('search_error', e instanceof Error ? e.message : String(e));
      return json({ error: 'server_error' }, 500, h);
    }
  },
};
