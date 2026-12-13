/* Jobs: search any job across the web, visa-friendly first (Nov 28, 2026, Raj).
 *
 *  GET /api/job-search?q=<any role>&loc=<City, ST | Remote | Anywhere in the US>&level=any|intern|entry|mid|senior|director&visa=1|0
 *    -> { items: [{ id, title, company, location, workplace, level, years, url, board, posted, visa, visaQuote, pay, desc, live }], checkedAt, cached }
 *
 *  Claude runs web searches across public job boards (Built In, Dice, Wellfound, HiringCafe, TrueUp, Northbridge, YC,
 *  employer career sites on Greenhouse / Lever / Ashby / Workday, public LinkedIn / Indeed / Glassdoor job pages,
 *  Impactpool, UN Careers, UN Job List, World Bank, Global Jobs). The Worker then:
 *    - keeps a job only if its link came back in those search results (no invented links),
 *    - opens each link itself and drops postings that are gone (404/410) or say they're closed,
 *    - with visa=1, drops postings whose own text rules sponsorship out ("no sponsorship", citizens only, clearance).
 *  Login-only boards (Interstride, GoinGlobal, Handshake) can't be searched; the page links to them instead.
 *  Cached 6 h per query in R2 (SHARE_BUCKET); 12 live searches per hour per connection, 400 a day overall.
 *  Needs ANTHROPIC_API_KEY.
 */
import Anthropic from '@anthropic-ai/sdk';

type R2 = { get(k: string): Promise<{ text(): Promise<string> } | null>; put(k: string, v: string): Promise<unknown> };
export type JobSearchEnv = { ANTHROPIC_API_KEY?: string; SHARE_BUCKET?: R2; JOB_SEARCH_MODEL?: string };
export type Removed = { title: string; company: string; board: string; url: string; reason: string };
export type WebJob = { id: string; title: string; company: string; location: string; workplace: string; level: string; years: number | null;
  url: string; board: string; posted: string | null; visa: 'sponsors' | 'opt' | 'transfer' | 'unknown'; visaQuote: string; pay: string; desc: string; live: 'open' | 'unchecked' };

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const clip = (s: unknown, n: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const normUrl = (u: string) => String(u || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
const hits = new Map<string, number[]>();
const TTL = 6 * 3600e3, PER_HOUR = 12, PER_DAY = 400, MAX_AGE_DAYS = 30;   // Pass 404: 30-day freshness
const LEVELS: Record<string, string> = {
  any: 'any experience level',
  intern: 'internships and co-ops only',
  entry: 'entry-level / new-grad roles (0–2 years of experience)',
  mid: 'mid-career roles (about 3–5 years of experience)',
  senior: 'senior, staff, lead or principal roles (about 6–10 years)',
  director: 'director, head-of, VP or executive roles (10+ years)',
};
const NO_SPONSOR = /\b(no|not|unable to|cannot|can ?not|will not|won'?t|does not|do not)\b[^.]{0,40}\bsponsor|without (the need for )?(visa )?sponsorship|must be (a )?u\.?s\.? citizen|citizens? only|security clearance|green card holders? only/i;
const CLOSED = /no longer accepting applications|(job|position|posting|role) (is )?no longer (available|open|active)|this job (has )?expired|position has been filled|job (was )?not found|this posting (has )?closed|job has been closed|page you(?:'|’)re looking for (doesn(?:'|’)t|does not) exist/i;
const UNCHECKABLE = /(^|\.)(linkedin|indeed|glassdoor|ziprecruiter|wellfound|joinhandshake)\.com$/i;

async function idOf(s: string) { const d = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)); return 'wj-' + [...new Uint8Array(d)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join(''); }

// Pass 404 (Dec 12, 2026, Raj): job audit. Each posting is checked at its own ATS where that ATS has a public read API
// (Greenhouse, Lever, Ashby, Workday), else by opening the page. Thrown out: 404/410, closed/filled/expired wording,
// Workday canApply=false, Greenhouse ?error=true, a redirect to a generic careers page (the job id is gone from the URL),
// talent-pool / evergreen placeholders, and postings older than 30 days. Login-walled aggregators (LinkedIn, Indeed,
// Glassdoor…) can't be checked, so they stay as "uncertain" with "Confirm it's open" on the card.
const EVERGREEN = /\b(talent (community|pool|network)|general (application|interest)|future (opportunit|opening|consideration)|expression of interest|evergreen|join our talent|open application|pipeline req|spontaneous application)/i;
const STALE_TXT = /posted\s+30\+\s+days\s+ago/i;
type Live = { s: 'open' | 'gone' | 'unchecked'; why?: string };
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; CaravanJobCheck/1.0; +https://caravan-student.com)', accept: 'text/html,application/json' };
const get = (u: string, init: RequestInit = {}) => fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(6000), ...init, headers: { ...UA, ...(init.headers || {}) } });
async function atsCheck(u: URL): Promise<Live | null> {   // null = no API for this host
  const h = u.hostname, seg = u.pathname.split('/').filter(Boolean);
  try {
    if (/(^|\.)greenhouse\.io$/.test(h)) {
      const id = u.searchParams.get('gh_jid') || seg[seg.indexOf('jobs') + 1]; const board = u.searchParams.get('for') || (h.startsWith('job-boards') || h.startsWith('boards') ? seg[0] : '');
      if (!board || !id || !/^\d+$/.test(id)) return null;
      const r = await get(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs/${id}`);
      return r.status === 404 ? { s: 'gone', why: 'Closed on Greenhouse (requisition no longer listed)' } : r.ok ? { s: 'open' } : { s: 'unchecked' };
    }
    if (h === 'jobs.lever.co' && seg.length >= 2) {
      const r = await get(`https://api.lever.co/v0/postings/${encodeURIComponent(seg[0])}/${encodeURIComponent(seg[1])}`);
      return r.status === 404 ? { s: 'gone', why: 'Closed on Lever (posting removed)' } : r.ok ? { s: 'open' } : { s: 'unchecked' };
    }
    if (h === 'jobs.ashbyhq.com' && seg.length >= 2) {
      const r = await get(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(seg[0])}`); if (!r.ok) return { s: 'unchecked' };
      const j: any = await r.json(); const L = Array.isArray(j && j.jobs) ? j.jobs : null; if (!L) return { s: 'unchecked' };
      return L.some((x: any) => String(x.id) === seg[1]) ? { s: 'open' } : { s: 'gone', why: 'Closed on Ashby (not on the live job board)' };
    }
    if (/\.myworkdayjobs\.com$/.test(h)) {   // https://{tenant}.wdN.myworkdayjobs.com/[lang/]{site}/job/{loc}/{slug}_{req}
      const ji = seg.indexOf('job'); if (ji < 1) return null; const site = seg[ji - 1], tenant = h.split('.')[0];
      const r = await get(`https://${h}/wday/cxs/${tenant}/${site}/${seg.slice(ji).join('/')}`, { headers: { accept: 'application/json' } });
      if (r.status === 404 || r.status === 410) return { s: 'gone', why: 'Workday requisition not found' };
      if (!r.ok) return { s: 'unchecked' };
      const j: any = await r.json(), info = j && j.jobPostingInfo; if (!info) return { s: 'gone', why: 'Workday requisition not found' };
      if (info.canApply === false) return { s: 'gone', why: 'Workday requisition closed (not accepting applications)' };
      if (STALE_TXT.test(String(info.postedOn || ''))) return { s: 'gone', why: 'Stale: Workday says posted 30+ days ago' };
      return { s: 'open' };
    }
  } catch { return { s: 'unchecked' }; }
  return null;
}
/** Opens the posting: 'gone' (drop it, with the reason), 'open', or 'unchecked' (board blocks robots / timed out). */
async function liveness(raw: string): Promise<Live> {
  let u: URL; try { u = new URL(raw); } catch { return { s: 'gone', why: 'Broken link' }; }
  if (UNCHECKABLE.test(u.hostname)) return { s: 'unchecked' };
  const api = await atsCheck(u); if (api && api.s !== 'unchecked') return api;
  try {
    const r = await get(raw);
    if (r.status === 404 || r.status === 410) return { s: 'gone', why: 'Job not found (' + r.status + ')' };
    if (!r.ok) return { s: 'unchecked' };
    if (/[?&]error=true/.test(r.url)) return { s: 'gone', why: 'Closed on Greenhouse (sent back to the job board)' };
    const a = u.pathname.replace(/\/+$/, ''), f = new URL(r.url).pathname.replace(/\/+$/, ''), last = a.split('/').pop() || '';
    if (a.length > 1 && last.length > 3 && f !== a && f.indexOf(last) < 0 && f.split('/').length < a.split('/').length) return { s: 'gone', why: 'Redirects to a general careers page' };
    const t = (await r.text()).slice(0, 300000);
    if (CLOSED.test(t)) return { s: 'gone', why: 'Says it is closed, filled or no longer accepting applications' };
    return { s: 'open' };
  } catch { return { s: 'unchecked' }; }
}

export const newStats = () => ({ returned: 0, nolink: 0, old: 0, nosponsor: 0, level: 0, closed: 0, evergreen: 0, searches: 0, removed: [] as Removed[] });
export async function searchJobs(env: JobSearchEnv, q: string, loc: string, level: string, visa: boolean, ST = newStats()): Promise<WebJob[]> {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY! });
  const today = new Date().toISOString().slice(0, 10);
  const where = /^[A-Z]{2}$/.test(loc) ? 'the US state ' + loc + ' (remote US roles are fine too)' : !loc || /^anywhere/i.test(loc) ? 'anywhere in the United States (remote US is fine)' : /^remote/i.test(loc) ? 'remote roles open to people in the US' : loc + ' and its metro area (remote US roles are fine too)';
  const msgs: any[] = [{ role: 'user', content: `Find open job postings for: ${q}` }], blocks: any[] = [];
  for (let turn = 0; turn < 4; turn++) {
  const r = await client.messages.create({
    model: env.JOB_SEARCH_MODEL || 'claude-opus-5-5', max_tokens: 10000,
    tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 14 }] as unknown as Anthropic.Messages.Tool[],
    system: `You find real, currently open job postings for an international student or graduate in the US (F-1, OPT, STEM OPT, or H-1B).
Today is ${today}. Only postings from roughly the last ${MAX_AGE_DAYS} days that still look open.
Where: ${where}. Level: ${LEVELS[level] || LEVELS.any}.
Search widely: Built In, Dice, Wellfound, HiringCafe, TrueUp, Northbridge, Y Combinator jobs, employers' own career sites
(boards.greenhouse.io, jobs.lever.co, jobs.ashbyhq.com, myworkdayjobs.com), public LinkedIn / Indeed / Glassdoor job pages, and
for international or policy roles Impactpool, UN Careers, UN Job List, World Bank and Global Jobs.
${visa ? 'Favor postings that say they sponsor visas, welcome OPT / STEM OPT, or accept H-1B transfers, and employers known to file H-1Bs (MyVisaJobs / H1BGrader). Skip any posting that says it will not sponsor, is for US citizens only, or needs a security clearance.' : 'Include any matching posting; say what it says about visas.'}
Run at least 8 different searches (vary the job title wording and the sites) and aim for 15–20 distinct postings from different employers.
Prefer each job's own posting page (one specific job, not a search page). Only use URLs that actually appear in your search results.
Never invent a company, title, date or quote.
Finish with ONLY a JSON array (no prose) of up to 20 objects:
[{"title":"…","company":"…","location":"City, ST or Remote","workplace":"On-site|Hybrid|Remote|","level":"intern|entry|mid|senior|director",
  "years":minimum years of experience as a number or null,"url":"https://…","board":"site name, e.g. Built In, Greenhouse, LinkedIn",
  "posted":"YYYY-MM-DD or null","visa":"sponsors|opt|transfer|unknown","visa_quote":"the posting's own words about visas, or ''",
  "pay":"e.g. $95k–$120k or ''","desc":"one plain sentence about the role"}]`,
    messages: msgs,
  });
  blocks.push(...(r.content as any[]));
  if (r.stop_reason !== 'pause_turn') break;
  msgs.push({ role: 'assistant', content: r.content });
  }
  const seen = new Set<string>();
  ST.searches = blocks.filter(b => b.type === 'server_tool_use').length;
  for (const b of blocks) if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const x of b.content) if (x && x.url) seen.add(normUrl(x.url));
  const text = blocks.filter(b => b.type === 'text').map(b => b.text).join('\n');
  const m = text.match(/\[\s*\{[\s\S]*\}\s*\]/); let arr: any[] = []; try { arr = m ? JSON.parse(m[0]) : []; } catch { arr = []; }
  ST.returned = arr.length;
  const oldest = Date.now() - (MAX_AGE_DAYS + 1) * 864e5, dup = new Set<string>(), cand: Omit<WebJob, 'id' | 'live'>[] = [];
  for (const a of arr.slice(0, 24)) {
    const url = clip(a.url, 600); if (!/^https:\/\//i.test(url) || !seen.has(normUrl(url))) { ST.nolink++; continue; }
    const title = clip(a.title, 120), company = clip(a.company, 80); if (title.length < 3 || company.length < 2) continue;
    if (EVERGREEN.test(title)) { ST.evergreen++; ST.removed.push({ title, company, board: clip(a.board, 30) || 'Web', url, reason: 'Talent pool / evergreen placeholder, not an open role' }); continue; }
    const posted = /^\d{4}-\d{2}-\d{2}$/.test(String(a.posted || '')) ? String(a.posted) : null; if (posted && Date.parse(posted) < oldest) { ST.old++; ST.removed.push({ title, company, board: clip(a.board, 30) || 'Web', url, reason: 'Stale: posted ' + posted + ' (over ' + MAX_AGE_DAYS + ' days)' }); continue; }
    const vq = clip(a.visa_quote, 240); if (visa && vq && NO_SPONSOR.test(vq)) { ST.nosponsor++; continue; }
    const key = (company + '|' + title).toLowerCase().replace(/[^a-z0-9|]+/g, ' '); if (dup.has(key)) continue; dup.add(key);
    const lv = ['intern', 'entry', 'mid', 'senior', 'director'].includes(a.level) ? a.level : 'entry';
    const LV = ['intern', 'entry', 'mid', 'senior', 'director'];
    if (level !== 'any' && Math.abs(LV.indexOf(lv) - LV.indexOf(level)) > (level === 'intern' ? 0 : 1)) { ST.level++; continue; }
    cand.push({ title, company, location: clip(a.location, 80), workplace: clip(a.workplace, 12), level: lv, years: Number.isFinite(a.years) ? Math.max(0, Math.min(30, Math.round(a.years))) : null,
      url, board: clip(a.board, 30) || 'Web', posted, visa: ['sponsors', 'opt', 'transfer'].includes(a.visa) ? a.visa : 'unknown', visaQuote: vq, pay: clip(a.pay, 40), desc: clip(a.desc, 220) });
  }
  const checks = await Promise.all(cand.map(c => liveness(c.url)));
  const out: WebJob[] = [];
  for (let i = 0; i < cand.length; i++) if (checks[i].s === 'gone') { ST.closed++; ST.removed.push({ title: cand[i].title, company: cand[i].company, board: cand[i].board, url: cand[i].url, reason: checks[i].why || 'Closed' }); }
  else out.push({ ...cand[i], id: await idOf(normUrl(cand[i].url)), live: checks[i].s as 'open' | 'unchecked' });
  const vr = { sponsors: 0, transfer: 1, opt: 2, unknown: 3 } as const;
  return out.sort((x, y) => (visa ? vr[x.visa] - vr[y.visa] : 0) || (Date.parse(y.posted || '1970-01-01') - Date.parse(x.posted || '1970-01-01')));
}

export async function handleJobSearch(req: Request, env: JobSearchEnv, url: URL): Promise<Response> {
  try {
    if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
    if (!env.ANTHROPIC_API_KEY) return json({ error: 'not_configured' }, 503);
    const q = clip(url.searchParams.get('q'), 80).replace(/[^\p{L}\p{N} +&/,.#()'!?:-]/gu, ''), loc = clip(url.searchParams.get('loc'), 60).replace(/[^\p{L}\p{N} ,.'-]/gu, '');
    const level = LEVELS[url.searchParams.get('level') || ''] ? String(url.searchParams.get('level')) : 'any', visa = url.searchParams.get('visa') !== '0';
    if (q.length < 2) return json({ error: 'query' }, 400);
    const key = 'jobsearch/v3/' + [q, loc, level, visa ? 1 : 0].join('|').toLowerCase().replace(/[^a-z0-9|]+/g, '-');
    if (env.SHARE_BUCKET) { try { const o = await env.SHARE_BUCKET.get(key); if (o) { const c = JSON.parse(await o.text()); if (Date.now() - c.at < TTL) return json({ items: c.items, removed: c.removed || [], checkedAt: new Date(c.at).toISOString(), cached: true }); } } catch { /* refresh */ } }
    const ip = req.headers.get('cf-connecting-ip') || 'x', now = Date.now(), recent = (hits.get(ip) || []).filter(t => now - t < 3600e3);
    if (recent.length >= PER_HOUR) return json({ error: 'busy' }, 429); recent.push(now); hits.set(ip, recent);
    if (env.SHARE_BUCKET) {
      const dk = 'jobsearch/day/' + new Date().toISOString().slice(0, 10); let n = 0;
      try { const o = await env.SHARE_BUCKET.get(dk); n = o ? Number(await o.text()) || 0 : 0; } catch { n = 0; }
      if (n >= PER_DAY) return json({ error: 'daily_limit' }, 429); await env.SHARE_BUCKET.put(dk, String(n + 1));
    }
    const st = newStats(), items = await searchJobs(env, q, loc, level, visa, st);
    console.log('job-search', q, level, JSON.stringify({ ...st, removed: st.removed.length }), items.length);
    if (env.SHARE_BUCKET) { try { await env.SHARE_BUCKET.put(key, JSON.stringify({ at: Date.now(), items, removed: st.removed })); } catch { /* optional */ } }
    return json({ items, removed: st.removed, checkedAt: new Date().toISOString(), cached: false, stats: { ...st, removed: st.removed.length } });
  } catch (e) {
    if (e instanceof Anthropic.APIError) { console.error('job-search: API error', e.status, e.message); return json({ error: 'upstream_error' }, 502); }
    console.error('job-search', e); return json({ error: 'server_error' }, 500);
  }
}
