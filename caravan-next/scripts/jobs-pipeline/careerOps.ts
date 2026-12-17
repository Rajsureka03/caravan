/**
 * Bridge to a local career-ops checkout (https://github.com/santifer/career-ops, MIT). Uses three of its zero-token parts:
 *   - browser-extract.mjs fetchJdViaKnownApi: full posting text from the ATS's public JSON API (Greenhouse, Lever, Ashby, Workday, …)
 *   - prescore.mjs prescore: heuristic 0–5 fit of a posting against a profile + CV (no model call)
 *   - data/scan-history.tsv: what `node scan.mjs` found on the boards in portals.yml
 * career-ops is plain JavaScript, so every value that crosses this file is checked at runtime.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { FitScore } from './types.ts';

/** Raw row of career-ops data/scan-history.tsv (column order from lib/scan-history-columns.mjs). */
export interface CareerOpsScanRow {
  url: string; first_seen: string; portal: string; title: string; company: string; status: string; location: string;
  posted_at: string; employment_type: string; work_mode: string;
}

const SCAN_COLUMNS = ['url', 'first_seen', 'portal', 'title', 'company', 'status', 'location', 'fingerprint', 'posted_at',
  'trust_score', 'trust_flags', 'normalized_company', 'requisition_id', 'language', 'listing_key', 'closes_at',
  'employment_type', 'normalized_location', 'work_mode', 'metro'];

export interface FetchedPosting { title: string; text: string; ats: string; closed: boolean }

interface PrescoreSignal { score: number; unknown: boolean; evidence: string }
interface PrescoreResult { score: number; signals: Record<'title' | 'requirements' | 'domain' | 'comp', PrescoreSignal> }

type FetchFn = (url: string, cap: number, timeoutMs: number) => Promise<unknown>;
type PrescoreFn = (input: { jdText: string; cvText: string; profile: unknown; title: string | null; company: string | null }) => unknown;
type LoadYamlFn = (text: string) => unknown;

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const str = (x: unknown): string => (typeof x === 'string' ? x : '');

function fnOf<T>(mod: unknown, name: string): T {
  if (!isRecord(mod) || typeof mod[name] !== 'function') throw new Error(`career-ops: ${name} not found`);
  return mod[name] as T;
}

function toSignal(x: unknown): PrescoreSignal {
  if (!isRecord(x) || typeof x.score !== 'number') return { score: 4, unknown: true, evidence: '' };
  return { score: x.score, unknown: x.unknown === true, evidence: str(x.evidence) };
}

function toPrescore(x: unknown): PrescoreResult | null {
  if (!isRecord(x) || typeof x.score !== 'number' || !isRecord(x.signals)) return null;
  const s = x.signals;
  return { score: x.score, signals: { title: toSignal(s.title), requirements: toSignal(s.requirements), domain: toSignal(s.domain), comp: toSignal(s.comp) } };
}

export interface CareerOps {
  fetchPosting(url: string): Promise<FetchedPosting | null>;
  fit(text: string, title: string, company: string): FitScore | null;
  scanRows(): CareerOpsScanRow[];
}

/** career-ops's notes, reworded for members (no file names or internal terms). */
function plainRole(e: string): string | null {
  const m = /matches target role "([^"]+)"/i.exec(e);
  if (m) return `Role matches “${m[1]}”`;
  if (/no overlap/i.test(e)) return 'Role is outside the usual new-grad STEM titles';
  return null;
}
function plainSkills(e: string): string | null {
  const m = /covers (\d+) of (\d+) must-have requirements/i.exec(e);
  return m ? `Typical STEM coursework covers ${m[1]} of ${m[2]} must-have requirements` : null;
}

export const FIT_PROFILE = 'New-grad and intern international students in STEM';

export async function loadCareerOps(dir: string, profileDir: string): Promise<CareerOps> {
  const imp = (f: string): Promise<unknown> => import(pathToFileURL(join(dir, f)).href);
  const fetchJd = fnOf<FetchFn>(await imp('browser-extract.mjs'), 'fetchJdViaKnownApi');
  const prescore = fnOf<PrescoreFn>(await imp('prescore.mjs'), 'prescore');
  const loadYaml = fnOf<LoadYamlFn>(await imp('lib/yaml-document.mjs'), 'loadYaml');
  const profile = loadYaml(readFileSync(join(profileDir, 'profile.yml'), 'utf8'));
  const cvText = readFileSync(join(profileDir, 'cv.md'), 'utf8');

  return {
    async fetchPosting(url) {
      const r = await fetchJd(url, 20_000, 15_000).catch((): null => null);
      if (!isRecord(r)) return null;
      return { title: str(r.title), text: str(r.text), ats: str(r.ats), closed: r.closed === true };
    },

    /** A fit score only when career-ops could read both the title and the requirements; otherwise null (no guess). */
    fit(text, title, company) {
      const r = toPrescore(prescore({ jdText: text, cvText, profile, title, company }));
      if (!r || r.signals.title.unknown || r.signals.requirements.unknown) return null;
      const highlights = [plainRole(r.signals.title.evidence), plainSkills(r.signals.requirements.evidence)].filter((h): h is string => !!h);
      return { score: Math.max(1, Math.round(r.score * 10) / 10), by: 'career-ops', profile: FIT_PROFILE, highlights };
    },

    scanRows() {
      const file = join(dir, 'data', 'scan-history.tsv');
      if (!existsSync(file)) return [];
      const all = readFileSync(file, 'utf8').split('\n');
      const first = (all[0] ?? '').split('\t');
      // The file has a header row except in old installs; then the columns are in SCAN_HISTORY_COLUMNS order.
      const cols = first[0] === 'url' ? first : SCAN_COLUMNS;
      const lines = first[0] === 'url' ? all.slice(1) : all;
      const at = (row: string[], name: string): string => { const i = cols.indexOf(name); return i < 0 ? '' : row[i] ?? ''; };
      return lines.filter(l => l.trim()).map(l => l.split('\t')).map(row => ({
        url: at(row, 'url'), first_seen: at(row, 'first_seen'), portal: at(row, 'portal'), title: at(row, 'title'),
        company: at(row, 'company'), status: at(row, 'status'), location: at(row, 'location'), posted_at: at(row, 'posted_at'),
        employment_type: at(row, 'employment_type'), work_mode: at(row, 'work_mode'),
      }));
    },
  };
}
