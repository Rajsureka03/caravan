'use client';
/**
 * Real F-1/H-1B jobs for /next/jobs (Dec 16, 2026): the same list as prototype-v2 (jobs-pipeline, link-checked), copied to
 * public/data/jobs-f1.json by scripts-jobs-data.py. A job is listed only if the posting says it sponsors / accepts OPT-CPT,
 * or the employer's exact legal name has 10+ entry-level DOL H-1B filings in the last 2 years and the posting doesn't rule
 * sponsorship out. Filing counts are DOL LCA certifications, not approval rates (Caravan has no approval-rate data).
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
}
export interface JobsFile { updated: string | null; rule: string | null; jobs: Job[] }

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
  return (cache ??= fetch(new URL('../data/jobs-f1.json', window.location.href).toString())
    .then(r => { if (!r.ok) throw new Error('jobs_missing'); return r.json() as Promise<JobsFile>; })
    .catch(e => { cache = null; throw e; }));
}

export const fmtWage = (w: number | null) => w ? `$${Math.round(w / 1000)}k median H-1B wage` : null;
