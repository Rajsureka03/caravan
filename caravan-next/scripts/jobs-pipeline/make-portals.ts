/**
 * Writes career-ops's portals.yml and modes/_custom.md so its scanner reads the employer job boards Caravan already
 * tied to DOL sponsor records (jobs-pipeline/extra_boards.json: Greenhouse / Lever / Ashby boards of employers with
 * 10+ entry-level H-1B filings). Employer sites only: no job boards (LinkedIn, Indeed, Glassdoor).
 *
 *   node scripts/jobs-pipeline/make-portals.ts [--career-ops ~/caravan-job-tools/career-ops]
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..', '..', '..');
const { values: args } = parseArgs({ options: { 'career-ops': { type: 'string', default: '~/caravan-job-tools/career-ops' } } });
const dir = (args['career-ops'] ?? '').replace(/^~(?=\/)/, homedir());

const BOARD_URL: Record<string, (slug: string) => string> = {
  greenhouse: s => `https://job-boards.greenhouse.io/${s}`,
  lever: s => `https://jobs.lever.co/${s}`,
  ashby: s => `https://jobs.ashbyhq.com/${s}`,
};

const raw: unknown = JSON.parse(readFileSync(join(repo, 'jobs-pipeline/extra_boards.json'), 'utf8'));
const entries: string[] = [];
if (typeof raw === 'object' && raw !== null) {
  for (const [ats, list] of Object.entries(raw as Record<string, unknown>)) {
    const url = BOARD_URL[ats];
    if (!url || !Array.isArray(list)) continue;
    for (const b of list) {
      if (typeof b !== 'object' || b === null) continue;
      const { slug, employer } = b as { slug?: unknown; employer?: unknown };
      if (typeof slug !== 'string') continue;
      const name = typeof employer === 'string' ? employer : slug;
      entries.push(`  - name: ${JSON.stringify(name)}\n    careers_url: ${url(slug)}\n    enabled: true`);
    }
  }
}

const yml = `# Written by caravan-next/scripts/jobs-pipeline/make-portals.ts. Employer boards with a DOL H-1B sponsor record.
# Edit extra_boards.json (jobs-pipeline/probe_sponsor_boards.py) and re-run instead of editing this file.

# Drop postings that refuse sponsorship as early as the scan can see them. The full gate runs in Caravan's sync script.
visa_filter:
  enabled: true

tracked_companies:
${entries.join('\n\n')}
`;
writeFileSync(join(dir, 'portals.yml'), yml);

const custom = `# Caravan house rules (written by make-portals.ts)

- Every company in portals.yml has a U.S. Department of Labor H-1B filing record under its exact legal name
  (10+ entry-level certified filings, FY2025–FY2026). Treat them as the priority list.
- A posting is only useful to Caravan if it offers visa sponsorship or does not rule it out. Postings that refuse
  sponsorship, require U.S. citizenship or a security clearance, or require work authorization without sponsorship
  are discarded.
- Never apply, submit, or fill application forms. Caravan's members apply themselves on the employer's site.
`;
mkdirSync(join(dir, 'modes'), { recursive: true });
writeFileSync(join(dir, 'modes', '_custom.md'), custom);
console.log(`portals.yml: ${entries.length} employer boards; modes/_custom.md written`);
