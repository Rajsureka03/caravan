/**
 * Types for the sponsored-jobs pipeline (career-ops + ApplyPilot -> /next/jobs).
 * One record shape, SponsoredJob, is written to apps/web/public/data/jobs-sponsored.json and read by apps/web/lib/jobs.ts
 * (which keeps its own copy of these field names: the web app does not import from scripts/).
 */

export const VISA_TYPES = ['H-1B', 'OPT', 'STEM OPT', 'CPT', 'O-1', 'TN', 'E-3', 'Green card'] as const;
export type VisaType = (typeof VISA_TYPES)[number];

export type WorkMode = 'remote' | 'hybrid' | 'onsite' | 'not-listed';
export type JobSource = 'career-ops' | 'applypilot' | 'caravan';

/** Why a job is listed. Every listed job carries at least one. */
export interface SponsorshipEvidence {
  /** 'jd-phrase' = the posting's own words; 'dol-record' = the employer's exact legal name in DOL H-1B filings. */
  kind: 'jd-phrase' | 'dol-record';
  visas: VisaType[];
  /** The sentence from the posting, or the DOL line ("DOL record: N certified H-1B filings, M entry-level"). */
  snippet: string;
  /** The phrase that matched, or the employer's legal name for a DOL record. */
  matched: string;
}

export interface FitScore {
  /** 1–5, one decimal. */
  score: number;
  by: 'career-ops' | 'applypilot';
  /** Who the score is for: the scores use one reference profile, never a member's resume. */
  profile: string;
  highlights: string[];
}

export interface SponsoredJob {
  id: string;
  canonicalUrl: string;
  applyUrl: string;
  company: string;
  title: string;
  location: string;
  workMode: WorkMode;
  type: 'Internship' | 'Full-time';
  category: string;
  ats: string;
  postedAt: string | null;
  sources: JobSource[];
  evidence: SponsorshipEvidence[];
  visas: VisaType[];
  fit: FitScore | null;
  dol: { employer: string; filings: number; entryLevel: number; medianWage: number | null } | null;
  /** Only when the posting itself states pay; never estimated. */
  salary: string | null;
  checkedAt: string;
}

export interface SponsoredJobsFile {
  updated: string;
  rule: string;
  fitProfile: string;
  counts: { considered: number; listed: number; excluded: Record<string, number> };
  jobs: SponsoredJob[];
}

/** A posting before the sponsorship gate: where it came from and whatever the source already knew. */
export interface Candidate {
  url: string;
  applyUrl: string;
  company: string;
  title: string;
  location: string;
  workplace: string;
  postedAt: string | null;
  ats: string;
  source: JobSource;
  /** Full posting text when the source already had it (ApplyPilot's full_description). */
  text: string | null;
  /** The employer's legal name, when the source tied this board to one (extra_boards.json). */
  legalName: string | null;
  /** DOL counts the earlier Caravan pipeline matched on the exact legal name. */
  knownDol: { filings: number; entryLevel: number; medianWage: number | null } | null;
  type: 'Internship' | 'Full-time' | null;
  category: string | null;
  salary: string | null;
  applyPilotFit: { score: number; reasoning: string } | null;
}

/** One row of jobs-f1.json, the list /next/jobs showed before this pipeline. */
export interface LegacyJob {
  company: string; title: string; cat: string; type: 'Internship' | 'Full-time'; loc: string; workplace: string;
  filings: number; ef: number; wage: number | null; apply_url: string; states: string[];
  ev: 'says' | 'record'; quote: string; f1: boolean; source: string; posted: string | null;
}

/** One sponsor in jobs-pipeline/jobs/sponsors.json (DOL LCA FY2025+FY2026). */
export interface DolSponsor {
  name: string; filings: number; entry_filings: number; median_wage: number | null; transfers: number;
}
