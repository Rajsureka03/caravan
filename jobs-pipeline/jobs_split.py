"""Split jobs.json into database documents for the Caravan preview's Job board.
Writes jobdocs/p1.json … pN.json (each ≤ ~230 KB; the database limit is 256 KiB) and jobdocs/_meta.json
({updated, count, parts, excluded, rule}). The page reads settings/jobs_meta, then jobsets/p1 … p<parts>.
When a later run needs fewer parts, write {"jobs": []} to the leftover documents (the refresh task does this).

Sponsored jobs only (Raj, 2026-10-29): the board lists a job only if it is open to international students —
  * the posting says it sponsors / accepts OPT-CPT (sponsorship == 'yes'), or
  * the posting doesn't rule it out and the employer had H-1B filings certified by the U.S. Department of Labor
    (h1b.f > 0, matched by exact or brand name — 'partial' name matches don't count).
"No sponsorship" and citizens / clearance / export-control postings are never uploaded.
If sponsors.json was missing (build_sponsors.py failed), only 'yes' postings pass and the refresh's
"fewer than 1,000 jobs" check stops the upload, so the board keeps yesterday's data."""
import json, os, glob
HERE = os.path.dirname(os.path.abspath(__file__))
ALL = json.load(open(os.path.join(HERE, 'jobs.json')))


def eligible(j):
    s, h = j.get('sponsorship') or 'unspecified', j.get('h1b') or {}
    if s in ('no', 'citizens'):
        return False
    if s == 'yes':
        return True
    return (h.get('f') or 0) > 0 and h.get('m') in ('exact', 'brand')


J = [j for j in ALL if eligible(j)]
KEEP = ['id', 'company', 'title', 'url', 'apply_url', 'source', 'type', 'term', 'locations', 'states', 'remote', 'workplace', 'startup', 'langs', 'category', 'posted', 'pay',
        'sponsorship', 'sponsorship_quote', 'degrees', 'min_years', 'skills', 'snippet', 'checked', 'h1b']
out = os.path.join(HERE, 'jobdocs'); os.makedirs(out, exist_ok=True)
for f in glob.glob(os.path.join(out, '*.json')): os.remove(f)
parts, cur, size = [], [], 2
for j in J:
    x = {k: j.get(k) for k in KEEP if j.get(k) not in (None, [], '')}
    n = len(json.dumps(x, ensure_ascii=False).encode()) + 1
    if size + n > 230000:
        parts.append(cur); cur, size = [], 2
    cur.append(x); size += n
if cur: parts.append(cur)
for i, p in enumerate(parts, 1):
    json.dump({'jobs': p}, open(os.path.join(out, f'p{i}.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
import datetime as dt
json.dump({'updated': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'count': len(J), 'parts': len(parts),
           'excluded': len(ALL) - len(J), 'rule': 'sponsored-only: says it sponsors, or DOL-certified H-1B history (exact/brand match)'},
          open(os.path.join(out, '_meta.json'), 'w'))
print('jobs', len(J), 'of', len(ALL), '(excluded', len(ALL) - len(J), ') parts', len(parts))
