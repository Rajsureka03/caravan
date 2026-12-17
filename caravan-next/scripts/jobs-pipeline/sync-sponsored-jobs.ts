/**
 * Builds apps/web/public/data/jobs-sponsored.json for /next/jobs from:
 *   - career-ops: its board scan (data/scan-history.tsv) and its ATS-API posting reader + zero-token fit score
 *   - ApplyPilot: its SQLite conveyor DB (discover / enrich / score only; never apply)
 *   - caravan: the list /next/jobs showed before (jobs-f1.json), re-checked under the same rules
 * Every posting's full text is read before it can be listed; see sponsorship.ts for the gate.
 *
 *   node scripts/jobs-pipeline/sync-sponsored-jobs.ts --career-ops ~/caravan-job-tools/career-ops \
 *     [--applypilot-db ~/.applypilot/applypilot.db] [--limit 50] [--concurrency 6]
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { readApplyPilot } from './applyPilot.ts';
import { FIT_PROFILE, loadCareerOps, type CareerOps, type FetchedPosting } from './careerOps.ts';
import { boardOf, canonicalUrl, categoryOf, companyKey, inUS, jobType, orderJobs, roleKey, workModeOf } from './normalize.ts';
import { RULE, dolEvidence, findExclusion, findOffers, isDolSponsor, legalKey } from './sponsorship.ts';
import type { Candidate, DolSponsor, LegacyJob, SponsoredJob, SponsoredJobsFile, SponsorshipEvidence, VisaType } from './types.ts';
import { VISA_TYPES } from './types.ts';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..', '..', '..'); // "Caravan Prototype"
const expand = (p: string): string => p.replace(/^~(?=\/)/, homedir());

const { values: args } = parseArgs({
  options: {
    'career-ops': { type: 'string', default: '~/caravan-job-tools/career-ops' },
    'applypilot-db': { type: 'string' },
    legacy: { type: 'string', default: join(repo, 'caravan-next/apps/web/public/data/jobs-f1.json') },
    sponsors: { type: 'string', default: join(repo, 'jobs-pipeline/jobs/sponsors.json') },
    boards: { type: 'string', default: join(repo, 'jobs-pipeline/extra_boards.json') },
    out: { type: 'string', default: join(repo, 'caravan-next/apps/web/public/data/jobs-sponsored.json') },
    cache: { type: 'string', default: '~/caravan-job-tools/cache/jd' },
    'max-age-days': { type: 'string', default: '45' },
    limit: { type: 'string' },
    concurrency: { type: 'string', default: '6' },
  },
});

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const readJson = (p: string): unknown => JSON.parse(readFileSync(p, 'utf8'));

// ---------- DOL sponsors (exact legal names) and the sponsor boards that name their employer ----------

function loadSponsors(p: string): Map<string, DolSponsor> {
  const raw = readJson(p);
  const out = new Map<string, DolSponsor>();
  if (!isRecord(raw) || !isRecord(raw.employers)) return out;
  for (const v of Object.values(raw.employers)) {
    if (!isDolSponsor(v)) continue;
    // Entities that normalize to the same name are one employer (as in sponsor_match.py): their counts add up.
    const k = legalKey(v.name), prev = out.get(k);
    if (!k) continue;
    out.set(k, prev ? { ...(prev.filings >= v.filings ? prev : v), filings: prev.filings + v.filings, entry_filings: prev.entry_filings + v.entry_filings } : v);
  }
  return out;
}

function loadBoards(p: string): Map<string, string> {
  const out = new Map<string, string>();
  const raw = existsSync(p) ? readJson(p) : null;
  if (!isRecord(raw)) return out;
  for (const [ats, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue;
    for (const b of list) if (isRecord(b) && typeof b.slug === 'string' && typeof b.employer === 'string') out.set(`${ats}:${b.slug.toLowerCase()}`, b.employer);
  }
  return out;
}

// ---------- sources ----------

function isLegacy(x: unknown): x is LegacyJob {
  return isRecord(x) && typeof x.apply_url === 'string' && typeof x.title === 'string' && typeof x.company === 'string' && typeof x.filings === 'number';
}

function legacyCandidates(p: string): Candidate[] {
  const raw = existsSync(p) ? readJson(p) : null;
  const jobs = isRecord(raw) && Array.isArray(raw.jobs) ? raw.jobs.filter(isLegacy) : [];
  return jobs.map(j => ({
    url: j.apply_url, applyUrl: j.apply_url, company: j.company, title: j.title, location: j.loc, workplace: j.workplace,
    postedAt: j.posted, ats: j.source, source: 'caravan', text: null, legalName: null,
    knownDol: j.filings > 0 ? { filings: j.filings, entryLevel: j.ef, medianWage: j.wage } : null,
    type: j.type, category: j.cat, salary: null, applyPilotFit: null,
  }));
}

function scanCandidates(co: CareerOps, boards: Map<string, string>, maxAgeDays: number): Candidate[] {
  const since = Date.now() - maxAgeDays * 86_400_000;
  return co.scanRows()
    .filter(r => r.url.startsWith('http') && r.title && (r.status === '' || r.status === 'added' || r.status === 'new'))
    .filter(r => { const t = Date.parse(r.posted_at || r.first_seen); return Number.isNaN(t) || t >= since; })
    .map(r => ({
      url: r.url, applyUrl: r.url, company: r.company, title: r.title, location: r.location, workplace: r.work_mode,
      postedAt: (r.posted_at || '').slice(0, 10) || null, ats: r.portal, source: 'career-ops' as const, text: null,
      legalName: boards.get(boardOf(r.url)) ?? null, knownDol: null, type: null, category: null, salary: null, applyPilotFit: null,
    }));
}

// ---------- posting text, cached ----------

interface CachedPosting extends FetchedPosting { at: string }

function isCached(x: unknown): x is CachedPosting {
  return isRecord(x) && typeof x.text === 'string' && typeof x.at === 'string' && typeof x.closed === 'boolean';
}

function makeReader(co: CareerOps, cacheDir: string) {
  mkdirSync(cacheDir, { recursive: true });
  const lastHit = new Map<string, number>();
  return async (url: string): Promise<FetchedPosting | null> => {
    const file = join(cacheDir, `${createHash('sha1').update(url).digest('hex')}.json`);
    if (existsSync(file)) {
      const c: unknown = readJson(file);
      if (isCached(c) && Date.now() - Date.parse(c.at) < 3 * 86_400_000) return c;
    }
    // Space requests to one host at least 400 ms apart.
    const host = new URL(url).hostname, wait = (lastHit.get(host) ?? 0) + 400 - Date.now();
    lastHit.set(host, Math.max(Date.now(), (lastHit.get(host) ?? 0) + 400));
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    const got = await co.fetchPosting(url);
    if (got) writeFileSync(file, JSON.stringify({ ...got, at: new Date().toISOString() }));
    return got;
  };
}

async function pool<T, R>(items: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array<R>(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i] as T, i); }
  }));
  return out;
}

// ---------- the gate ----------

type Verdict = { ok: true; job: SponsoredJob } | { ok: false; reason: string; detail: string };

const uniqVisas = (ev: SponsorshipEvidence[]): VisaType[] => VISA_TYPES.filter(v => ev.some(e => e.visas.includes(v)));

function judge(c: Candidate, posting: FetchedPosting | null, sponsors: Map<string, DolSponsor>, co: CareerOps, now: string): Verdict {
  const text = c.text ?? posting?.text ?? '';
  if (posting?.closed) return { ok: false, reason: 'posting closed', detail: c.url };
  if (text.trim().length < 200) return { ok: false, reason: 'no posting text', detail: c.url };
  const ex = findExclusion(text);
  if (ex) return { ok: false, reason: ex.id, detail: `${ex.matched} | ${ex.snippet}` };

  const evidence: SponsorshipEvidence[] = findOffers(text);
  let dol: SponsoredJob['dol'] = null;
  // The board's legal name when known, else the posting's company name; either must equal a DOL employer name exactly.
  const legal = (c.legalName ? sponsors.get(legalKey(c.legalName)) : undefined) ?? (c.knownDol ? undefined : sponsors.get(legalKey(c.company)));
  if (legal) dol = { employer: legal.name, filings: legal.filings, entryLevel: legal.entry_filings, medianWage: legal.median_wage };
  else if (c.knownDol) dol = { employer: c.company, ...c.knownDol };
  const rec = dol ? dolEvidence(dol.employer, dol.filings, dol.entryLevel) : null;
  if (rec) evidence.push(rec);
  if (!evidence.length) return { ok: false, reason: 'no sponsorship evidence', detail: c.url };

  const title = c.title || posting?.title || '';
  const fit = co.fit(text, title, c.company)
    ?? (c.applyPilotFit ? { score: Math.max(1, Math.round(c.applyPilotFit.score * 5) / 10), by: 'applypilot' as const, profile: FIT_PROFILE, highlights: c.applyPilotFit.reasoning ? [c.applyPilotFit.reasoning.slice(0, 160)] : [] } : null);
  const canonical = canonicalUrl(c.url);
  return {
    ok: true,
    job: {
      id: createHash('sha1').update(canonical).digest('hex').slice(0, 12), canonicalUrl: canonical, applyUrl: c.applyUrl,
      company: c.company, title, location: c.location, workMode: workModeOf(c.workplace, c.location, title),
      type: c.type ?? jobType(title), category: c.category ?? categoryOf(title), ats: c.ats || posting?.ats || '',
      postedAt: c.postedAt, sources: [c.source], evidence, visas: uniqVisas(evidence), fit,
      dol: rec ? dol : null, salary: c.salary, checkedAt: now,
    },
  };
}

function merge(a: SponsoredJob, b: SponsoredJob): SponsoredJob {
  const evidence = [...a.evidence];
  for (const e of b.evidence) if (!evidence.some(x => x.snippet === e.snippet)) evidence.push(e);
  return {
    ...a, sources: [...new Set([...a.sources, ...b.sources])], evidence, visas: uniqVisas(evidence),
    fit: a.fit ?? b.fit, dol: a.dol ?? b.dol, salary: a.salary ?? b.salary, postedAt: a.postedAt ?? b.postedAt,
  };
}

// ---------- main ----------

async function main(): Promise<void> {
  const now = new Date().toISOString();
  const co = await loadCareerOps(expand(args['career-ops'] ?? ''), join(here, 'reference-profile'));
  const sponsors = loadSponsors(args.sponsors ?? '');
  const boards = loadBoards(args.boards ?? '');
  let cands: Candidate[] = [
    ...legacyCandidates(args.legacy ?? ''),
    ...scanCandidates(co, boards, Number(args['max-age-days'])),
    ...(args['applypilot-db'] && existsSync(expand(args['applypilot-db'])) ? readApplyPilot(expand(args['applypilot-db'])) : []),
  ];
  // ApplyPilot rows are named after the employers Caravan passed in (applypilot-discover.py); reuse their DOL match.
  const dolByCompany = new Map<string, Candidate['knownDol']>();
  for (const c of cands) if (c.source === 'caravan' && c.knownDol) dolByCompany.set(companyKey(c.company), c.knownDol);
  for (const c of cands) if (c.source === 'applypilot' && !c.knownDol) c.knownDol = dolByCompany.get(companyKey(c.company)) ?? null;
  // One fetch per link even if two sources listed it.
  const seen = new Set<string>();
  cands = cands.filter(c => { const k = canonicalUrl(c.url); if (seen.has(k)) return false; seen.add(k); return true; });
  if (args.limit) cands = cands.slice(0, Number(args.limit));
  console.log(`considering ${cands.length} postings (sponsors: ${sponsors.size.toLocaleString()} employers, boards with a legal name: ${boards.size})`);

  const read = makeReader(co, expand(args.cache ?? ''));
  let done = 0;
  const verdicts = await pool(cands, Number(args.concurrency), async (c): Promise<Verdict> => {
    if (!inUS(c.location)) return { ok: false, reason: 'outside the US', detail: c.location };
    const posting = c.text ? null : await read(c.url);
    if (++done % 50 === 0) console.log(`  read ${done}/${cands.length}`);
    return judge(c, posting, sponsors, co, now);
  });

  // Postings that couldn't be read are often rate limits (Workday answers 429): wait, then try them once more, two at a time.
  const retry = verdicts.map((v, i) => (!v.ok && v.reason === 'no posting text' && !cands[i]?.text ? i : -1)).filter(i => i >= 0);
  if (retry.length) {
    console.log(`retrying ${retry.length} unread postings in 30 s`);
    await new Promise(r => setTimeout(r, 30_000));
    await pool(retry, 2, async i => {
      const c = cands[i];
      if (c) verdicts[i] = judge(c, await read(c.url), sponsors, co, now);
    });
  }

  const excluded: Record<string, number> = {};
  const examples: Record<string, string[]> = {};
  const byUrl = new Map<string, SponsoredJob>(), byRole = new Map<string, string>();
  for (const v of verdicts) {
    if (!v.ok) {
      excluded[v.reason] = (excluded[v.reason] ?? 0) + 1;
      (examples[v.reason] ??= []).length < 8 && examples[v.reason]?.push(v.detail);
      continue;
    }
    const rk = roleKey(v.job.company, v.job.title, v.job.location);
    const key = byUrl.has(v.job.canonicalUrl) ? v.job.canonicalUrl : byRole.get(rk) ?? v.job.canonicalUrl;
    const prev = byUrl.get(key);
    byUrl.set(key, prev ? merge(prev, v.job) : v.job);
    byRole.set(rk, key);
  }
  const jobs = orderJobs([...byUrl.values()]);
  const file: SponsoredJobsFile = { updated: now, rule: RULE, fitProfile: FIT_PROFILE, counts: { considered: cands.length, listed: jobs.length, excluded }, jobs };
  writeFileSync(args.out ?? '', JSON.stringify(file));
  writeFileSync(join(expand(args.cache ?? ''), '..', 'last-run-report.json'), JSON.stringify({ ...file.counts, examples }, null, 2));
  console.log(`listed ${jobs.length} of ${cands.length}; excluded ${JSON.stringify(excluded)}`);
}

main().catch((e: unknown) => { console.error(e); process.exitCode = 1; });
