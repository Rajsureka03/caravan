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
}
export interface JobsFile { updated: string | null; rule: string | null; jobs: Job[] }

export type JobFilter = 'sponsor-record' | 'says-sponsors' | 'opt-cpt' | 'internship' | 'full-time' | 'university';
export const JOB_FILTERS: { k: JobFilter; label: string; title: string }[] = [
  { k: 'sponsor-record', label: 'H-1B filing record', title: 'The employer has certified H-1B filings with the Department of Labor in the last 2 years' },
  { k: 'says-sponsors', label: 'Posting says it sponsors', title: 'The job posting itself says it sponsors visas or accepts OPT/CPT' },
  { k: 'opt-cpt', label: 'Mentions F-1 / OPT / CPT', title: 'The posting mentions F-1 students, OPT or CPT' },
  { k: 'internship', label: 'Internships (CPT)', title: 'Internships; CPT approval comes from your school' },
  { k: 'full-time', label: 'Full-time (OPT)', title: 'Full-time and new-grad roles' },
  { k: 'university', label: 'Universities (often cap-exempt)', title: 'Universities and colleges are usually exempt from the H-1B lottery cap' },
];

export const isUniversity = (company: string) => /\b(university|college|institute of technology|school of medicine)\b/i.test(company);

export function matchJob(j: Job, on: JobFilter[], q: string): boolean {
  if (q) { const t = `${j.title} ${j.company} ${j.loc} ${j.cat}`.toLowerCase(); if (!q.toLowerCase().split(/\s+/).filter(Boolean).every(w => t.includes(w))) return false; }
  return on.every(f =>
    f === 'sponsor-record' ? j.filings > 0 :
    f === 'says-sponsors' ? j.ev === 'says' :
    f === 'opt-cpt' ? j.f1 :
    f === 'internship' ? j.type === 'Internship' :
    f === 'full-time' ? j.type === 'Full-time' :
    isUniversity(j.company));
}

let cache: Promise<JobsFile> | null = null;
/** Loads the job file once per visit. The address is relative to the page, so it works under /next and in development. */
export function loadJobs(): Promise<JobsFile> {
  return (cache ??= fetch(new URL('../data/jobs-f1.json', window.location.href).toString())
    .then(r => { if (!r.ok) throw new Error('jobs_missing'); return r.json() as Promise<JobsFile>; })
    .catch(e => { cache = null; throw e; }));
}

export const fmtWage = (w: number | null) => w ? `$${Math.round(w / 1000)}k median H-1B wage` : null;
