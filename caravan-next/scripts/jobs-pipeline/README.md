# Sponsored jobs pipeline (career-ops + ApplyPilot → /next/jobs)

Builds `apps/web/public/data/jobs-sponsored.json`, the only file `/next/jobs` reads. Every listed job has evidence
members can check. There is no fallback list.

## The rule (sponsorship.ts)
1. **Read the full posting.** No text, no listing. Unreadable links get one slow retry. Closed postings are dropped.
2. **Hard exclude** (any capitalisation): refuses sponsorship ("unable to / will not / does not sponsor", "no sponsorship",
   "sponsorship is not available"), citizens only ("US citizenship required", "U.S. citizen only", "must be a US citizen",
   "Green Card or US Citizen only", "U.S. persons"), security clearance (required, TS/SCI, Secret, Top Secret),
   "authorized to work in the US without sponsorship" (present or future).
3. **Include only if** the posting offers sponsorship in its own words (H-1B, OPT/CPT, STEM OPT, O-1, TN, E-3,
   "visa sponsorship available", "will sponsor"; negated sentences never count), **or** the employer's exact legal name
   has 10+ entry-level DOL-certified H-1B filings in FY2025–FY2026 (`jobs-pipeline/jobs/sponsors.json`).
4. US locations only (postings listed only abroad are skipped before fetching).
5. Each job stores `evidence[]`: the matched sentence and its visa types, or the DOL line with the counts.

## Fit score
career-ops `prescore` (zero tokens) against **one reference profile** (`reference-profile/`: new-grad and intern
international students in STEM). Never a member's resume. A job gets a score only when career-ops could read both the
title and the requirements; otherwise `fit: null` (it never passes a "Fit 3+" filter). ApplyPilot scores (1–10, halved)
are used only when career-ops has none; they need an LLM key in ApplyPilot's own config.

## Running it
```sh
# once
git clone --depth 1 https://github.com/santifer/career-ops ~/caravan-job-tools/career-ops
(cd ~/caravan-job-tools/career-ops && PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install --omit=dev --ignore-scripts)
git clone --depth 1 https://github.com/Pickle-Pixel/ApplyPilot ~/caravan-job-tools/ApplyPilot
python3 -m venv ~/caravan-job-tools/applypilot-venv && ~/caravan-job-tools/applypilot-venv/bin/pip install -e ~/caravan-job-tools/ApplyPilot

# each refresh (from caravan-next/)
node scripts/jobs-pipeline/make-portals.ts                     # career-ops portals.yml + modes/_custom.md from extra_boards.json
(cd ~/caravan-job-tools/career-ops && node scan.mjs --since 45)  # zero-token scan of 74 sponsor boards
~/caravan-job-tools/applypilot-venv/bin/python -I scripts/jobs-pipeline/applypilot-discover.py   # Workday sponsors only
npm run jobs:sync -- --applypilot-db ~/caravan-job-tools/applypilot-data/applypilot.db
```
Run the career-ops sync and ApplyPilot one after the other, not together: Workday rate-limits (HTTP 429).
Posting text is cached for 3 days in `~/caravan-job-tools/cache/jd`; `~/caravan-job-tools/cache/last-run-report.json`
lists why postings were excluded, with examples.

## What is never run
- `applypilot run discover` (it always crawls LinkedIn / Indeed / Glassdoor through JobSpy), `applypilot apply`,
  `tailor`, `cover`. Caravan never submits applications. Members apply on the employer's site, and the board tracks
  their stage only when they mark it.
- career-ops evaluation modes that call a model.

## Licences
career-ops is MIT. ApplyPilot is AGPL-3.0: it runs as a separate program and none of its code is copied here.
`applyPilot.ts` only reads its database.

## Tests
`npm run jobs:test` (gate, evidence and normalising), `npm run jobs:typecheck` (strict, no `any`).
