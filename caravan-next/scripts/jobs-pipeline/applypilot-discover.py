#!/usr/bin/env python3
"""Runs ApplyPilot's Workday discovery (and nothing else) for Caravan.

Why not `applypilot run discover`: that command always starts with JobSpy, which crawls LinkedIn / Indeed / Glassdoor.
Caravan reads employer sites only, so this calls ApplyPilot's Workday scanner directly with the Workday employers that
already have a DOL H-1B record in Caravan's list. Workday discovery stores each posting's full description in
ApplyPilot's SQLite DB; sync-sponsored-jobs.ts reads that DB (--applypilot-db). No LLM key is needed for this step.
Never runs `applypilot apply`, `tailor` or `cover`: Caravan doesn't submit or write applications.

  ~/caravan-job-tools/applypilot-venv/bin/python scripts/jobs-pipeline/applypilot-discover.py [--workers 4]
"""
import argparse, json, os, re, sys
from pathlib import Path
from urllib.parse import urlparse

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
DATA = Path(os.path.expanduser('~/caravan-job-tools/applypilot-data'))

ap = argparse.ArgumentParser()
ap.add_argument('--workers', type=int, default=4)
ap.add_argument('--legacy', default=str(REPO / 'caravan-next/apps/web/public/data/jobs-f1.json'))
args = ap.parse_args()

# ApplyPilot reads its config from APPLYPILOT_DIR at import time.
DATA.mkdir(parents=True, exist_ok=True)
os.environ['APPLYPILOT_DIR'] = str(DATA)
(DATA / 'searches.yaml').write_text("""# Written by Caravan's applypilot-discover.py
queries:
  - {query: "intern", tier: 1}
  - {query: "new grad", tier: 1}
  - {query: "software engineer", tier: 1}
  - {query: "data scientist", tier: 1}
  - {query: "data analyst", tier: 1}
  - {query: "engineer", tier: 2}
locations:
  - {location: "United States", remote: false}
# Caravan checks locations itself (sync-sponsored-jobs.ts inUS); ApplyPilot's substring filter would match "us" in "Australia".
workday_location_filter: false
workday_max_tier: 2
""")

# Workday employers with a DOL record in Caravan's current list: base_url + tenant + site from their posting links.
legacy = json.load(open(args.legacy, encoding='utf-8'))['jobs']
employers: dict = {}
for j in legacy:
    if j.get('filings', 0) <= 0 or j.get('ef', 0) < 10:
        continue
    u = urlparse(j['apply_url'])
    m = re.match(r'^([a-z0-9-]+)\.(wd\d+)\.myworkdayjobs\.com$', u.netloc)
    if not m:
        continue
    seg = [s for s in u.path.split('/') if s]
    if seg and re.match(r'^[a-z]{2}-[A-Z]{2}$', seg[0]):
        seg = seg[1:]
    if not seg:
        continue
    key = f'{m.group(1)}-{seg[0]}'.lower()
    employers.setdefault(key, {'name': j['company'], 'tenant': m.group(1), 'site_id': seg[0], 'base_url': f'https://{u.netloc}'})

print(f'ApplyPilot Workday discovery: {len(employers)} sponsor employers, data in {DATA}')
from applypilot.database import init_db  # noqa: E402
from applypilot.discovery.workday import run_workday_discovery  # noqa: E402
init_db()
stats = run_workday_discovery(employers=employers, workers=args.workers)
print(json.dumps(stats))
print(f'DB: {DATA / "applypilot.db"}')
