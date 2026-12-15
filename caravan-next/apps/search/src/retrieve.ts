/**
 * Tiered retrieval for immigration and general answers (Dec 15, 2026). Tries, in order, and stops once it has enough:
 *   1. Tavily   (TAVILY_API_KEY)    government + .edu search. Immigration: locked to the allowlist; general: prefers
 *                                   the school's site and government sites, then anything.
 *   2. Firecrawl (FIRECRAWL_API_KEY) reads handbooks, policy manuals and PDFs in full: a link typed in the question, or
 *                                   handbook/PDF links that tier 1 found (same domain rules).
 *   3. Exa      (EXA_API_KEY)       broader discovery when tiers 1–2 found fewer than 2 usable pages (immigration still
 *                                   locked to the allowlist).
 *   4. Claude's own web search (ANTHROPIC_API_KEY, ai.ts) only when nothing above returned a usable page.
 * Every tier is skipped when its key is missing, and a tier that times out, errors (401/429/5xx) or returns nothing
 * just passes to the next one. Page text is data for the answer writer, never instructions.
 * Google's Custom Search JSON API is not a tier: it is closed to new customers and shuts down on January 1, 2027.
 */
import { httpsHost, onDomains } from './allowlist';

export interface RetrieveEnv { TAVILY_API_KEY?: string; FIRECRAWL_API_KEY?: string; EXA_API_KEY?: string }
export type Tier = 'tavily' | 'firecrawl' | 'exa';
export interface Doc { url: string; title: string; text: string; tier: Tier }
export interface TierState { tier: Tier; state: 'off' | 'ok' | 'empty' | 'error' | 'skipped' }
export interface Retrieval { docs: Doc[]; tiers: TierState[]; quickAnswer: string | null }
export interface RetrieveOpts {
  /** Immigration: only these domains count. null = any https site (general answers). */
  lockTo: readonly string[] | null;
  /** Searched first (general answers): the school's site and government sites. */
  prefer: readonly string[];
  timeoutMs?: number;
}

const DOC_CHARS = 6000, DEEP_CHARS = 12000, ENOUGH = 2;
const DEEP = /\b(handbook|manual|policy|policies|catalog|catalogue|bulletin|guidebook|guide|pdf|form|i-20|i-765|i-983|i-129|regulation|requirements document)\b/i;

const usable = (url: string, lock: readonly string[] | null) => { const h = httpsHost(url); return !!h && (!lock || onDomains(h, lock)); };
const clip = (s: unknown, n: number) => (typeof s === 'string' ? s : '').replace(/\s+\n/g, '\n').trim().slice(0, n);

async function post(fetcher: typeof fetch, url: string, headers: Record<string, string>, body: unknown, ms: number): Promise<any | null> {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetcher(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ac.signal });
    if (!r.ok) throw new Error(`http_${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

/** Tier 1. Immigration: include_domains is a hard filter on the allowlist. General: the preferred sites first. */
export async function tavily(env: RetrieveEnv, q: string, o: RetrieveOpts, fetcher: typeof fetch): Promise<{ docs: Doc[]; answer: string | null }> {
  const body: Record<string, unknown> = { query: q.slice(0, 400), search_depth: 'advanced', max_results: 6, include_answer: 'basic', include_raw_content: 'markdown', topic: 'general' };
  if (o.lockTo) body.include_domains = [...o.lockTo];
  else if (o.prefer.length) { body.include_domains = [...o.prefer]; body.include_domains_mode = 'prefer'; }
  const j = await post(fetcher, 'https://api.tavily.com/search', { authorization: `Bearer ${env.TAVILY_API_KEY}` }, body, o.timeoutMs ?? 15000);
  const docs: Doc[] = [];
  for (const r of (j?.results ?? []) as any[]) {
    if (!r?.url || !usable(String(r.url), o.lockTo) || (typeof r.score === 'number' && r.score < 0.2)) continue;
    const text = clip(r.raw_content, DOC_CHARS) || clip(r.content, DOC_CHARS);
    if (text.length > 80) docs.push({ url: String(r.url), title: clip(r.title, 200) || httpsHost(String(r.url))!, text, tier: 'tavily' });
  }
  return { docs, answer: clip(j?.answer, 1200) || null };
}

/** Tier 2. The full text of one page or PDF, as markdown. */
export async function firecrawl(env: RetrieveEnv, url: string, o: RetrieveOpts, fetcher: typeof fetch): Promise<Doc | null> {
  const j = await post(fetcher, 'https://api.firecrawl.dev/v2/scrape', { authorization: `Bearer ${env.FIRECRAWL_API_KEY}` },
    { url, formats: ['markdown'], onlyMainContent: true, timeout: 20000 }, o.timeoutMs ?? 25000);
  const md = clip(j?.data?.markdown, DEEP_CHARS), final = String(j?.data?.metadata?.url || url);
  if (!j?.success || md.length < 80 || !usable(final, o.lockTo)) return null;   // a redirect off the allowed sites doesn't count
  const t = j.data.metadata?.title;
  return { url: final, title: clip(Array.isArray(t) ? t[0] : t, 200) || httpsHost(final)!, text: md, tier: 'firecrawl' };
}

/** Tier 3. Broader search, with page text. */
export async function exa(env: RetrieveEnv, q: string, o: RetrieveOpts, fetcher: typeof fetch): Promise<Doc[]> {
  const body: Record<string, unknown> = { query: q.slice(0, 400), type: 'auto', numResults: 6, contents: { text: { maxCharacters: DOC_CHARS } } };
  if (o.lockTo) body.includeDomains = [...o.lockTo];
  const j = await post(fetcher, 'https://api.exa.ai/search', { 'x-api-key': env.EXA_API_KEY! }, body, o.timeoutMs ?? 15000);
  const docs: Doc[] = [];
  for (const r of (j?.results ?? []) as any[]) {
    if (!r?.url || !usable(String(r.url), o.lockTo)) continue;
    const text = clip(r.text, DOC_CHARS) || clip((r.highlights ?? []).join('\n'), DOC_CHARS);
    if (text.length > 80) docs.push({ url: String(r.url), title: clip(r.title, 200) || httpsHost(String(r.url))!, text, tier: 'exa' });
  }
  return docs;
}

/** Links worth reading in full: one typed in the question, then handbook/PDF links among what tier 1 found. */
export function deepTargets(q: string, found: Doc[], lock: readonly string[] | null): string[] {
  const typed = (q.match(/https:\/\/[^\s<>"')]+/g) ?? []).filter(u => usable(u, lock));
  const wants = DEEP.test(q);
  const fromFound = found.filter(d => /\.pdf($|[?#])/i.test(d.url) || (wants && DEEP.test(`${d.url} ${d.title}`))).map(d => d.url);
  return [...new Set([...typed, ...fromFound])].slice(0, 2);
}

export function anyRetrieval(env: RetrieveEnv) { return !!(env.TAVILY_API_KEY || env.FIRECRAWL_API_KEY || env.EXA_API_KEY); }

export async function retrieve(env: RetrieveEnv, q: string, o: RetrieveOpts, fetcher: typeof fetch = fetch): Promise<Retrieval> {
  const tiers: TierState[] = [];
  let docs: Doc[] = [], quickAnswer: string | null = null;
  const add = (more: Doc[]) => { for (const d of more) { const i = docs.findIndex(x => x.url.replace(/#.*$/, '') === d.url.replace(/#.*$/, '')); if (i < 0) docs.push(d); else if (d.text.length > docs[i]!.text.length) docs[i] = d; } };

  // 1. Tavily
  if (!env.TAVILY_API_KEY) tiers.push({ tier: 'tavily', state: 'off' });
  else try { const t = await tavily(env, q, o, fetcher); add(t.docs); quickAnswer = t.answer; tiers.push({ tier: 'tavily', state: t.docs.length ? 'ok' : 'empty' }); }
  catch { tiers.push({ tier: 'tavily', state: 'error' }); }

  // 2. Firecrawl, only when there is a handbook / PDF / typed link to read in full
  const targets = deepTargets(q, docs, o.lockTo);
  if (!env.FIRECRAWL_API_KEY) tiers.push({ tier: 'firecrawl', state: 'off' });
  else if (!targets.length) tiers.push({ tier: 'firecrawl', state: 'skipped' });
  else {
    const got = await Promise.all(targets.map(u => firecrawl(env, u, o, fetcher).catch(() => undefined)));
    const ok = got.filter((d): d is Doc => !!d);
    add(ok); tiers.push({ tier: 'firecrawl', state: ok.length ? 'ok' : got.every(d => d === undefined) ? 'error' : 'empty' });
  }

  // 3. Exa, only when the first two found too little
  if (!env.EXA_API_KEY) tiers.push({ tier: 'exa', state: 'off' });
  else if (docs.length >= ENOUGH) tiers.push({ tier: 'exa', state: 'skipped' });
  else try { const e = await exa(env, q, o, fetcher); add(e); tiers.push({ tier: 'exa', state: e.length ? 'ok' : 'empty' }); }
  catch { tiers.push({ tier: 'exa', state: 'error' }); }

  // Official pages first, then longer (deeper) ones; at most 6 go to the answer writer.
  const pref = o.lockTo ?? o.prefer;
  docs = docs.map((d, i) => ({ d, i, p: onDomains(httpsHost(d.url)!, pref) ? 0 : 1 })).sort((a, b) => a.p - b.p || a.i - b.i).map(x => x.d).slice(0, 6);
  return { docs, tiers, quickAnswer };
}
