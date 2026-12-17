/**
 * Reads an ApplyPilot conveyor database (https://github.com/Pickle-Pixel/ApplyPilot, AGPL-3.0; the tool is run as a separate
 * program, none of its code is copied here). Only the discover / enrich / score columns are read. The apply columns are
 * ignored and Caravan never runs `applypilot apply`: members apply themselves on the employer's own site.
 */
import { DatabaseSync } from 'node:sqlite';
import type { Candidate } from './types.ts';

/** Raw row of ApplyPilot's `jobs` table (src/applypilot/database.py), discover + enrich + score stages. */
export interface ApplyPilotRow {
  url: string;
  title: string | null;
  salary: string | null;
  description: string | null;
  location: string | null;
  site: string | null;
  discovered_at: string | null;
  full_description: string | null;
  application_url: string | null;
  fit_score: number | null;
  score_reasoning: string | null;
}

/** Job boards Caravan does not take from (their terms forbid scraping); only employer sites are read. */
const BOARD_SITES = /linkedin|indeed|glassdoor|ziprecruiter|google|monster|simplyhired|dice/i;

const s = (x: unknown): string | null => (typeof x === 'string' && x.trim() ? x : null);
const n = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'bigint' ? Number(x) : null);

function toRow(r: Record<string, unknown>): ApplyPilotRow | null {
  const url = s(r.url);
  if (!url) return null;
  return {
    url, title: s(r.title), salary: s(r.salary), description: s(r.description), location: s(r.location), site: s(r.site),
    discovered_at: s(r.discovered_at), full_description: s(r.full_description), application_url: s(r.application_url),
    fit_score: n(r.fit_score), score_reasoning: s(r.score_reasoning),
  };
}

/** Company from ApplyPilot's site column or the posting host (ApplyPilot keeps no separate company field). */
function companyOf(row: ApplyPilotRow): string {
  if (row.site && !BOARD_SITES.test(row.site)) return row.site;
  try { return new URL(row.url).hostname.replace(/^(www|jobs|careers|boards)\./, '').split('.')[0] ?? ''; } catch { return ''; }
}

export function readApplyPilot(dbPath: string): Candidate[] {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const rows = db.prepare(
      // Only postings ApplyPilot already read in full (Dec 17, 2026): re-fetching the rest from Workday would trip its
      // rate limit, and a posting with no text can't pass the sponsorship check anyway.
      'SELECT url, title, salary, description, location, site, discovered_at, full_description, application_url, fit_score, score_reasoning FROM jobs WHERE length(full_description) >= 200',
    ).all();
    const out: Candidate[] = [];
    for (const raw of rows) {
      const row = toRow(raw as Record<string, unknown>);
      if (!row || !row.title) continue;
      if (row.site && BOARD_SITES.test(row.site)) continue;
      if (BOARD_SITES.test(new URL(row.url).hostname)) continue;
      out.push({
        url: row.url, applyUrl: row.application_url ?? row.url, company: companyOf(row), title: row.title,
        location: row.location ?? '', workplace: '', postedAt: null,   // discovered_at is when ApplyPilot found it, not when it was posted
        ats: row.site ?? '', source: 'applypilot', text: row.full_description, legalName: null, knownDol: null,
        type: null, category: null, salary: row.salary,
        applyPilotFit: row.fit_score === null ? null : { score: row.fit_score, reasoning: row.score_reasoning ?? '' },
      });
    }
    return out;
  } finally {
    db.close();
  }
}
