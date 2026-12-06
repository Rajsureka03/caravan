/* Jobs: H-1B sponsorship leads from public LinkedIn posts (Nov 28, 2026, Raj).
 *
 *  POST /api/h1b-posts { role, location?, level?, days? }
 *    role      any job title or keywords the member types ("UX researcher", "data analyst / BI")
 *    location  "Anywhere in the US" (default), a city/state, or "Remote US"
 *    level     "entry" | "mid" | "senior" | "any"   (default "entry")
 *    days      14 | 30                               (default 30)
 *  -> { leads: Lead[], checkedAt, cached }
 *
 *  How a lead is found and checked (no LinkedIn account is used):
 *   1. Claude searches the public web (site:linkedin.com/posts, site:linkedin.com/pulse) for posts by recruiters, hiring
 *      managers or employees sharing an open role for this search, with visa-sponsorship wording.
 *   2. For companies whose post doesn't plainly say they sponsor, Claude looks up the employer's H-1B filing history
 *      (Department of Labor LCA disclosure data, USCIS H-1B Employer Data Hub, or sites built on them).
 *   3. The Worker then keeps a lead only if:
 *        - its URL came back in Claude's actual search results (no invented links),
 *        - the post's own date (decoded from the LinkedIn activity id) is inside the window,
 *        - LinkedIn's public embed of the post loads and mentions sponsorship / a visa (when the embed can be read).
 *      Filing-history claims keep their source link only if that link also came back in the search results.
 *  The app adds Caravan's own DOL-based filing counts for employers it already knows (jobs pipeline).
 *  Cached 12 h per search in R2 (SHARE_BUCKET); a cron on the caravan worker re-runs every search members asked for in the last
 *  14 days (up to 25) every 12 hours, so results stay fresh without each visit costing a search. 8 live searches per hour per
 *  connection, 300 a day overall.
 *  Needs ANTHROPIC_API_KEY.
 */
import Anthropic from '@anthropic-ai/sdk';

type R2 = { get(k: string): Promise<{ text(): Promise<string> } | null>; put(k: string, v: string): Promise<unknown> };
export type H1bPostsEnv = { ANTHROPIC_API_KEY?: string; SHARE_BUCKET?: R2; H1B_POSTS_MODEL?: string };

export type Lead = {
  company: string; role: string; location: string; workMode: string;
  poster: string; posterRole: string;            // "Recruiter" | "Hiring manager" | "Employee" | ...
  signal: string;                                // exact quote or close summary from the post
  signalKind: 'explicit' | 'opt' | 'transfer' | 'case_by_case' | 'none';
  history: { status: 'verified' | 'not_found' | 'unknown'; summary: string; sourceUrl?: string };
  url: string; date: string | null;              // ISO date of the post (from the activity id) or null
  embedChecked: boolean;
};

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const clip = (s: unknown, n: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const hits = new Map<string, number[]>();
const TTL = 12 * 3600e3, PER_DAY = 300, PER_HOUR = 8;   // Nov 28, 2026 (Raj): results refresh every 12 hours
const SIGNAL = /h-?1-?b|visa|sponsor|opt\b|stem opt|f-?1|cpt\b/i;
const LEVEL: Record<string, string> = {
  entry: 'new grad / entry-level / early-career (0-2 years)', mid: 'mid-level (3-5 years)', senior: 'senior (5+ years)', any: 'any level',
};

/** LinkedIn activity ids carry their creation time: the top 41 bits are milliseconds since the epoch. */
export function activityDate(url: string): { id: string; date: Date } | null {
  const m = String(url).match(/(?:activity|ugcPost|share)[-:](\d{18,20})/);
  if (!m) return null;
  try { const ms = Number(BigInt(m[1]!) >> 22n); const d = new Date(ms); return ms > 1.2e12 && ms < Date.now() + 864e5 ? { id: m[1]!, date: d } : null; }
  catch { return null; }
}

async function embedText(id: string): Promise<string | null> {
  try {
    const r = await fetch('https://www.linkedin.com/embed/feed/update/urn:li:activity:' + id, {
      redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36' } });
    if (r.status !== 200) return null;
    const t = await r.text();
    if (/This post is unavailable|authwall/i.test(t) || !/main-feed-activity-card/.test(t)) return '';
    return t.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ');
  } catch { return null; }
}

const normUrl = (u: string) => String(u || '').toLowerCase().replace(/^https?:\/\/(www\.|[a-z]{2}\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');

export const LAST: { stats: Record<string, number | string> } = { stats: {} };
async function search(env: H1bPostsEnv, role: string, location: string, level: string, days: number): Promise<{ leads: Lead[]; older: Lead[] }> {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY! });
  const today = new Date().toISOString().slice(0, 10);
  const r = await client.messages.create({
    model: env.H1B_POSTS_MODEL || 'claude-opus-5-5', max_tokens: 6000,
    tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 12 }] as unknown as Anthropic.Messages.Tool[],
    system: `You are a job search research assistant for international students and early-career workers who need H-1B visa sponsorship.
Today is ${today}. Search window: posts from the past ${days} days only.
Target role / keywords: ${role}
Location: ${location}
Experience level: ${LEVEL[level] ?? LEVEL.entry}

Step 1. Find public LinkedIn FEED POSTS (not job-board listings) by recruiters, hiring managers or employees sharing an open role that fits the
search and signals visa sponsorship. Run several web searches combining the role and location with sponsorship phrases, for example:
  site:linkedin.com/posts "${role}" ("H-1B sponsorship" OR "visa sponsorship available" OR "we sponsor H-1B" OR "open to visa sponsorship")
  site:linkedin.com/posts "${role}" ("F-1 OPT" OR "STEM OPT" OR "H-1B transfer" OR "visa transfer") hiring
  site:linkedin.com/pulse "${role}" "H-1B" hiring
Also run versions that add the current month and year ("${new Date().toLocaleString('en-US', { month: 'long' })} ${new Date().getFullYear()}") or "hiring now" so recent posts
surface, and prefer results whose page age is within the window.
Only use URLs that actually appear in your search results. Include every matching post you find even if you can't see its date: the
server reads each post's real date from its URL and drops old ones, so never return an empty list just because dates are unclear. Skip posts that say "no sponsorship", "unable to sponsor", "US citizens only",
"must be authorized without sponsorship" or that require a security clearance.

Step 2. For each company whose post does not plainly say it sponsors (or says case-by-case), search for the employer's H-1B filing history
(Department of Labor LCA disclosure data, USCIS H-1B Employer Data Hub, or sites built on them such as h1bdata.info or myvisajobs.com) for
similar roles. Report what you found with a source URL from your results, or say it wasn't found.

Finish with ONLY a JSON array (no prose) of up to 10 objects:
[{"company":"…","role":"…","location":"city, ST or Remote US","workMode":"On-site|Hybrid|Remote|Unknown",
  "poster":"name","posterRole":"Recruiter|Hiring manager|Employee|Founder|Unknown",
  "signal":"exact short quote from the post about sponsorship/visas (max 200 chars)",
  "signalKind":"explicit|opt|transfer|case_by_case",
  "history":{"status":"verified|not_found|unknown","summary":"e.g. ~1,200 H-1B LCAs for software roles in FY2025 (DOL)","sourceUrl":"…"},
  "url":"the linkedin.com/posts/… or /pulse/… or /feed/update/… URL"}]`,
    messages: [{ role: 'user', content: `Find LinkedIn post leads for: ${role} · ${location} · ${LEVEL[level] ?? LEVEL.entry} · past ${days} days.` }],
  });

  // every URL Claude really saw in search results
  const seen = new Set<string>();
  for (const b of r.content as any[]) {
    if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const x of b.content) if (x && x.url) seen.add(normUrl(x.url));
  }
  const text = r.content.filter(b => b.type === 'text').map(b => (b as { text: string }).text).join('\n');
  const m = text.match(/\[[\s\S]*\]/);
  let arr: any[] = []; try { arr = m ? JSON.parse(m[0]) : []; } catch { arr = []; }

  const st: Record<string, number | string> = { proposed: arr.length, searchResults: seen.size, badUrl: 0, notInResults: 0, old: 0, dupe: 0, removed: 0, noSignal: 0, stop: String(r.stop_reason), textLen: text.length, tail: text.slice(-400) };
  LAST.stats = st;
  const cutoff = Date.now() - days * 864e5, out: Lead[] = [], older: Lead[] = [], dupe = new Set<string>();
  for (const a of arr.slice(0, 12)) {
    const url = clip(a.url, 500);
    if (!/^https:\/\/([a-z]{2,3}\.)?(www\.)?linkedin\.com\/(posts|pulse|feed\/update)\//i.test(url)) { st.badUrl = +st.badUrl + 1; continue; }
    if (!seen.has(normUrl(url))) { st.notInResults = +st.notInResults + 1; continue; }   // must be a real search result
    const ad = activityDate(url);
    const isOld = !!ad && ad.date.getTime() < cutoff; if (isOld) st.old = +st.old + 1;   // outside the window: listed separately
    if (isOld && ad!.date.getTime() < Date.now() - 365 * 864e5) continue;                // more than a year old: drop
    const key = ad ? ad.id : normUrl(url); if (dupe.has(key)) { st.dupe = +st.dupe + 1; continue; } dupe.add(key);
    let embedChecked = false;
    if (ad) {
      const t = await embedText(ad.id);
      if (t === '') { st.removed = +st.removed + 1; continue; }            // post removed / unavailable
      if (t) { if (!SIGNAL.test(t)) { st.noSignal = +st.noSignal + 1; continue; } embedChecked = true; }   // readable but says nothing about visas
    }
    const kind = ['explicit', 'opt', 'transfer', 'case_by_case'].includes(a.signalKind) ? a.signalKind : 'none';
    const h = a.history || {}, src = clip(h.sourceUrl, 500);
    (isOld ? older : out).push({
      company: clip(a.company, 80) || 'Unknown company', role: clip(a.role, 120) || role, location: clip(a.location, 80) || 'Unknown',
      workMode: clip(a.workMode, 20) || 'Unknown', poster: clip(a.poster, 80), posterRole: clip(a.posterRole, 40) || 'Unknown',
      signal: clip(a.signal, 220), signalKind: kind,
      history: {
        status: ['verified', 'not_found', 'unknown'].includes(h.status) ? h.status : 'unknown',
        summary: clip(h.summary, 200),
        ...(src && /^https:\/\//.test(src) && seen.has(normUrl(src)) ? { sourceUrl: src } : {}),
      },
      url, date: ad ? ad.date.toISOString() : null, embedChecked,
    });
  }
  // a "verified" history without a source we saw is downgraded
  for (const l of [...out, ...older]) if (l.history.status === 'verified' && !l.history.sourceUrl && l.signalKind !== 'explicit') l.history.status = 'unknown';
  older.sort((a, b) => Date.parse(b.date || '') - Date.parse(a.date || ''));
  return { leads: out, older: older.slice(0, 6) };
}

const TRACK = 'h1bposts/tracked.json', MAX_TRACKED = 25, KEEP_DAYS = 14;
type Tracked = Record<string, { role: string; location: string; level: string; days: number; asked: number }>;
const cacheKey = (role: string, location: string, level: string, days: number) => 'h1bposts/v3/' + [role, location, level, days].join('|').toLowerCase().replace(/[^a-z0-9|]+/g, '-');
async function readTracked(env: H1bPostsEnv): Promise<Tracked> { try { const o = env.SHARE_BUCKET ? await env.SHARE_BUCKET.get(TRACK) : null; return o ? JSON.parse(await o.text()) : {}; } catch { return {}; } }
/** Remember a search members ran, so the 12-hour job keeps it fresh (kept for 14 days after it was last asked for). */
async function track(env: H1bPostsEnv, role: string, location: string, level: string, days: number) {
  if (!env.SHARE_BUCKET) return;
  const t = await readTracked(env), k = cacheKey(role, location, level, days), now = Date.now();
  if (t[k] && now - t[k].asked < 864e5) return;                          // touched today already
  t[k] = { role, location, level, days, asked: now };
  const keys = Object.keys(t).filter(x => now - t[x]!.asked < KEEP_DAYS * 864e5).sort((a, b) => t[b]!.asked - t[a]!.asked).slice(0, MAX_TRACKED);
  try { await env.SHARE_BUCKET.put(TRACK, JSON.stringify(Object.fromEntries(keys.map(x => [x, t[x]])))); } catch { /* optional */ }
}
/** Cron (every 12 hours): re-run every tracked search and refresh its cached results. */
export async function refreshH1bPosts(env: H1bPostsEnv): Promise<{ refreshed: number }> {
  if (!env.ANTHROPIC_API_KEY || !env.SHARE_BUCKET) return { refreshed: 0 };
  const t = await readTracked(env); let n = 0;
  for (const x of Object.values(t).sort((a, b) => b.asked - a.asked).slice(0, MAX_TRACKED)) {
    try {
      const { leads, older } = await search(env, x.role, x.location, x.level, x.days);
      await env.SHARE_BUCKET.put(cacheKey(x.role, x.location, x.level, x.days), JSON.stringify({ at: Date.now(), leads, older })); n++;
    } catch (e) { console.error('h1b-posts refresh', x.role, e); }
  }
  console.log('h1b-posts refresh: ' + n + ' searches');
  return { refreshed: n };
}

export async function handleH1bPosts(req: Request, env: H1bPostsEnv, url: URL): Promise<Response> {
  try {
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    if (!env.ANTHROPIC_API_KEY) return json({ error: 'not_configured' }, 503);
    const from = req.headers.get('origin'); if (from) { let ok = false; try { ok = new URL(from).host === url.host; } catch { ok = false; } if (!ok) return json({ error: 'forbidden' }, 403); }
    let b: any; try { b = JSON.parse(await req.text()); } catch { return json({ error: 'bad_json' }, 400); }
    const role = clip(b.role, 80).replace(/[^\p{L}\p{N} +&/,.#()'-]/gu, ''), location = clip(b.location, 60).replace(/[^\p{L}\p{N} ,.'-]/gu, '') || 'Anywhere in the US';
    const level = ['entry', 'mid', 'senior', 'any'].includes(b.level) ? b.level : 'entry', days = Number(b.days) === 14 ? 14 : 30;
    if (role.length < 2) return json({ error: 'role' }, 400);

    const key = cacheKey(role, location, level, days);
    await track(env, role, location, level, days);
    if (env.SHARE_BUCKET) { try { const o = await env.SHARE_BUCKET.get(key); if (o) { const c = JSON.parse(await o.text()); if (Date.now() - c.at < TTL) return json({ leads: c.leads, older: c.older || [], checkedAt: new Date(c.at).toISOString(), cached: true }); } } catch { /* refresh */ } }

    const ip = req.headers.get('cf-connecting-ip') || 'x', now = Date.now(), recent = (hits.get(ip) || []).filter(t => now - t < 3600e3);
    if (recent.length >= PER_HOUR) return json({ error: 'busy' }, 429); recent.push(now); hits.set(ip, recent);
    if (env.SHARE_BUCKET) {
      const dk = 'h1bposts/day/' + new Date().toISOString().slice(0, 10); let n = 0;
      try { const o = await env.SHARE_BUCKET.get(dk); n = o ? Number(await o.text()) || 0 : 0; } catch { n = 0; }
      if (n >= PER_DAY) return json({ error: 'daily_limit' }, 429);
      await env.SHARE_BUCKET.put(dk, String(n + 1));
    }
    const { leads, older } = await search(env, role, location, level, days);
    if (env.SHARE_BUCKET) { try { await env.SHARE_BUCKET.put(key, JSON.stringify({ at: Date.now(), leads, older })); } catch { /* optional */ } }
    return json({ leads, older, checkedAt: new Date().toISOString(), cached: false, stats: LAST.stats });
  } catch (e) {
    if (e instanceof Anthropic.APIError) { console.error('h1b-posts: API error', e.status, e.message); return json({ error: 'upstream_error' }, 502); }
    console.error('h1b-posts', e); return json({ error: 'server_error' }, 500);
  }
}
