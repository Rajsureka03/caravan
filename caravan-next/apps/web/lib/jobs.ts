'use client';
/**
 * Sponsored jobs for /next/jobs (Dec 17, 2026): public/data/jobs-sponsored.json, built by
 * caravan-next/scripts/jobs-pipeline/sync-sponsored-jobs.ts from career-ops (employer boards, posting text, fit score),
 * ApplyPilot (discover / enrich / score only) and Caravan's earlier list. A job is listed only if its full posting was read,
 * says nothing disqualifying, and either offers sponsorship in its own words or the employer's exact legal name has 10+
 * entry-level DOL H-1B filings in 2 years. Every job carries the evidence. Filing counts are DOL LCA certifications, not
 * approval rates. There is no fallback file: if the list can't load, the page says so instead of showing unchecked jobs.
 */
export interface Job {
  company: string; title: string; cat: string; type: 'Internship' | 'Full-time'; loc: string; workplace: string;
  /** DOL H-1B LCA filings (all, entry-level) and median wage for the employer, last 2 fiscal years. */
  filings: number; ef: number; wage: number | null;
  apply_url: string; states: string[];
  /** 'says' = the posting says it sponsors / accepts OPT-CPT (quote kept); 'record' = the employer's filing record. */
  ev: 'says' | 'record'; quote: string; f1: boolean; source: string; posted: string | null;
  /** Link check: 'open' = the posting page answered, 'unverified' = couldn't check it. */
  live?: 'open' | 'unverified';
  /** The posting's own sentence offering O-1 sponsorship, H-1B transfers, or green card sponsorship (negations excluded). */
  o1?: string; transfer?: string; gc?: string;
  /** From the sponsored-jobs pipeline. */
  id?: string; visas?: VisaType[]; workMode?: WorkMode; fit?: FitScore | null; evidence?: SponsorshipEvidence[];
}
export interface JobsFile { updated: string | null; rule: string | null; fitProfile?: string | null; jobs: Job[] }

/* Same field names as scripts/jobs-pipeline/types.ts (the web app doesn't import from scripts/). */
export type VisaType = 'H-1B' | 'OPT' | 'STEM OPT' | 'CPT' | 'O-1' | 'TN' | 'E-3' | 'Green card';
export type WorkMode = 'remote' | 'hybrid' | 'onsite' | 'not-listed';
export interface SponsorshipEvidence { kind: 'jd-phrase' | 'dol-record'; visas: VisaType[]; snippet: string; matched: string }
export interface FitScore { score: number; by: 'career-ops' | 'applypilot'; profile: string; highlights: string[] }
export interface SponsoredJob {
  id: string; canonicalUrl: string; applyUrl: string; company: string; title: string; location: string; workMode: WorkMode;
  type: 'Internship' | 'Full-time'; category: string; ats: string; postedAt: string | null;
  sources: ('career-ops' | 'applypilot' | 'caravan')[]; evidence: SponsorshipEvidence[]; visas: VisaType[]; fit: FitScore | null;
  dol: { employer: string; filings: number; entryLevel: number; medianWage: number | null } | null; salary: string | null; checkedAt: string;
}
export interface SponsoredJobsFile { updated: string; rule: string; fitProfile: string; jobs: SponsoredJob[] }

export const WORK_MODE_LABEL: Record<WorkMode, string> = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site', 'not-listed': '' };
const ATS_LABEL: Record<string, string> = { greenhouse: 'Greenhouse', lever: 'Lever', ashby: 'Ashby', workday: 'Workday', oracle: 'Oracle', eightfold: 'Eightfold' };

/** Maps a pipeline record onto the board's Job shape; quotes for O-1 / transfers / green cards come only from the posting's own sentences. */
export function fromSponsored(s: SponsoredJob): Job {
  const said = s.evidence.filter(e => e.kind === 'jd-phrase');
  const quoteFor = (ok: (e: SponsorshipEvidence) => boolean) => said.find(ok)?.snippet;
  const visasSaid = new Set(said.flatMap(e => e.visas));
  return {
    company: s.company, title: s.title, cat: s.category, type: s.type, loc: s.location, workplace: WORK_MODE_LABEL[s.workMode],
    filings: s.dol?.filings ?? 0, ef: s.dol?.entryLevel ?? 0, wage: s.dol?.medianWage ?? null, apply_url: s.applyUrl, states: [],
    ev: said.length ? 'says' : 'record', quote: said[0]?.snippet ?? '', f1: ['OPT', 'STEM OPT', 'CPT'].some(v => visasSaid.has(v as VisaType)),
    source: ATS_LABEL[s.ats.toLowerCase()] ?? (s.ats || 'the employer’s site'), posted: s.postedAt, live: 'open',
    o1: quoteFor(e => e.visas.includes('O-1')), transfer: quoteFor(e => /\btransfers?\b/i.test(e.snippet)), gc: quoteFor(e => e.visas.includes('Green card')),
    id: s.id, visas: s.visas, workMode: s.workMode, fit: s.fit, evidence: s.evidence,
  };
}

/** Filter pills from the brief: visa type (single), work mode (any of), minimum fit score. */
export type VisaPick = 'all' | 'h1b' | 'opt' | 'o1tn';
export const VISA_PICKS: { k: VisaPick; label: string; visas: VisaType[] }[] = [
  { k: 'all', label: 'All Sponsored', visas: [] },
  { k: 'h1b', label: 'H-1B', visas: ['H-1B'] },
  { k: 'opt', label: 'OPT / STEM OPT', visas: ['OPT', 'STEM OPT', 'CPT'] },
  { k: 'o1tn', label: 'O-1 / TN', visas: ['O-1', 'TN'] },
];
export const WORK_PICKS: { k: Exclude<WorkMode, 'not-listed'>; label: string }[] = [
  { k: 'remote', label: 'Remote' }, { k: 'hybrid', label: 'Hybrid' }, { k: 'onsite', label: 'On-site' },
];
export const FIT_PICKS = [0, 3, 4] as const;
export type FitPick = (typeof FIT_PICKS)[number];

export function matchPicks(j: Job, visa: VisaPick, work: WorkMode[], minFit: FitPick): boolean {
  const want = VISA_PICKS.find(v => v.k === visa)?.visas ?? [];
  if (want.length && !want.some(v => j.visas?.includes(v))) return false;
  if (work.length && !(j.workMode && work.includes(j.workMode))) return false;
  if (minFit && !(j.fit && j.fit.score >= minFit)) return false;
  return true;
}

export type JobFilter = 'h1b' | 'remote' | 'sponsor-record' | 'says-sponsors' | 'opt-cpt' | 'o1' | 'h1b-transfer' | 'green-card' | 'internship' | 'full-time' | 'university';
export const JOB_FILTERS: { k: JobFilter; label: string; title: string }[] = [
  { k: 'h1b', label: 'H-1B Sponsor', title: 'The employer has certified H-1B filings with the Department of Labor in the last 2 years, or the posting says it sponsors' },
  { k: 'remote', label: 'Remote', title: 'The posting lists the job as remote' },
  { k: 'sponsor-record', label: 'H-1B filing record', title: 'The employer has certified H-1B filings with the Department of Labor in the last 2 years' },
  { k: 'says-sponsors', label: 'Posting says it sponsors', title: 'The job posting itself says it sponsors visas or accepts OPT/CPT' },
  { k: 'opt-cpt', label: 'F-1 OPT / STEM OPT', title: 'The posting mentions F-1 students, OPT or CPT' },
  { k: 'o1', label: 'O-1 Visa Friendly', title: 'The posting says it sponsors O-1 visas' },
  { k: 'h1b-transfer', label: 'H-1B transfer', title: 'The posting says it handles H-1B transfers' },
  { k: 'green-card', label: 'Green card sponsor', title: 'The posting says it sponsors green cards / permanent residence' },
  { k: 'internship', label: 'CPT Internships', title: 'Internships; CPT approval comes from your school' },
  { k: 'full-time', label: 'Full-time (OPT)', title: 'Full-time and new-grad roles' },
  { k: 'university', label: 'Cap-Exempt', title: 'Universities and colleges are usually exempt from the H-1B lottery cap' },
];

/** The multi-select visa pills on the Jobs board, in the order shown; Remote is its own switch. */
export const VISA_PILLS: JobFilter[] = ['h1b', 'o1', 'opt-cpt', 'internship', 'university'];

export const isUniversity = (company: string) => /\b(university|college|institute of technology|school of medicine)\b/i.test(company);

export function matchJob(j: Job, on: JobFilter[], q: string): boolean {
  if (q) { const t = `${j.title} ${j.company} ${j.loc} ${j.cat}`.toLowerCase(); if (!q.toLowerCase().split(/\s+/).filter(Boolean).every(w => t.includes(w))) return false; }
  return on.every(f =>
    f === 'h1b' ? j.filings > 0 || j.ev === 'says' :
    f === 'remote' ? /remote/i.test(j.workplace ?? '') :
    f === 'sponsor-record' ? j.filings > 0 :
    f === 'says-sponsors' ? j.ev === 'says' :
    f === 'opt-cpt' ? j.f1 :
    f === 'o1' ? !!j.o1 :
    f === 'h1b-transfer' ? !!j.transfer :
    f === 'green-card' ? !!j.gc :
    f === 'internship' ? j.type === 'Internship' :
    f === 'full-time' ? j.type === 'Full-time' :
    isUniversity(j.company));
}

/**
 * Who the list is for. Students see every job. People already on an H-1B see employers that file H-1Bs or say they
 * sponsor / transfer (a new employer must file a new petition; a past cap count usually carries over). O-1 shows only
 * postings that name O-1 themselves: few postings do, so the list is short on purpose.
 */
export type Audience = 'students' | 'h1b' | 'o1';
export const AUDIENCES: { k: Audience; label: string; intro: string }[] = [
  { k: 'students', label: 'F-1 students', intro: 'Internships and full-time roles open to F-1 students on CPT or OPT, each with its employer’s H-1B record or the posting’s own sponsorship words.' },
  { k: 'h1b', label: 'On an H-1B', intro: 'Employers that file H-1Bs or say they sponsor, for moving your H-1B to a new job. The new employer files a new petition; if you were counted against the cap before, you usually aren’t again.' },
  { k: 'o1', label: 'O-1', intro: 'Postings that say in their own words that they sponsor O-1 visas, for people with extraordinary ability in their field. Few postings say this, so the list is short.' },
];
export function forAudience(j: Job, a: Audience): boolean {
  return a === 'students' ? true : a === 'o1' ? !!j.o1 : j.type === 'Full-time' && (j.filings > 0 || j.ev === 'says' || !!j.transfer);
}
/** Order within a view: the strongest evidence first. Stable for equal scores, so the file's freshest-first order holds. */
export function audienceScore(j: Job, a: Audience): number {
  if (a === 'h1b') return (j.transfer ? 1000 : 0) + (j.gc ? 500 : 0) + (j.ev === 'says' ? 200 : 0) + Math.min(j.filings, 199);
  if (a === 'o1') return (j.gc ? 1 : 0);
  return 0;
}

let cache: Promise<JobsFile> | null = null;
/** Loads the job file once per visit. The address is relative to the page, so it works under /next and in development. */
export function loadJobs(): Promise<JobsFile> {
  return (cache ??= fetch(new URL('../data/jobs-sponsored.json', window.location.href).toString())
    .then(r => { if (!r.ok) throw new Error('jobs_missing'); return r.json() as Promise<SponsoredJobsFile>; })
    .then((f): JobsFile => ({ updated: f.updated ? f.updated.slice(0, 10) : null, rule: f.rule, fitProfile: f.fitProfile, jobs: f.jobs.map(fromSponsored) }))
    .catch(e => { cache = null; throw e; }));
}

export const fmtWage = (w: number | null) => w ? `$${Math.round(w / 1000)}k median H-1B wage` : null;
