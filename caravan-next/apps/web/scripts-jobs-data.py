#!/usr/bin/env python3
"""Copies the real F-1/H-1B job list from prototype-v2/data.json into public/data/jobs-f1.json for /next/jobs.
Run after jobs-pipeline refreshes data.json:  python3 scripts-jobs-data.py   (add --no-check to skip the link check)

Dec 16, 2026: also reads the pipeline's full records (jobs-pipeline/jobs.json) to mark what each posting itself says:
  o1        a sentence offers O-1 sponsorship
  transfer  a sentence offers H-1B transfers
  gc        a sentence offers green card / permanent residence sponsorship
Only sentences without a negation count ("will not sponsor ... O-1" is a refusal, not an offer). Postings that explicitly
offer H-1B or O-1 sponsorship but were missed by the pipeline (the statement sat in the description) are added when their
link still opens and doesn't say the job is closed. Nothing is invented: every flag comes with the posting's own sentence."""
import json, os, re, sys, urllib.request

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, '..', '..', '..')
D = json.load(open(os.path.join(root, 'prototype-v2', 'data.json'), encoding='utf-8'))
full = json.load(open(os.path.join(root, 'jobs-pipeline', 'jobs.json'), encoding='utf-8'))
full = full['jobs'] if isinstance(full, dict) else full

NEG = re.compile(r"\b(not|no|unable|cannot|won't|will not|n't|without|neither|nor|ineligible)\b", re.I)
O1 = re.compile(r'\bO-?1[AB]?\b')
TRANSFER = re.compile(r'\bH-?1-?B\s+transfers?\b', re.I)
GC = re.compile(r'\b(green\s*card|permanent\s+residen\w*|PERM\b|I-140)', re.I)
SPONSOR = re.compile(r'\b(sponsor\w*|visa sponsorships?)\b', re.I)
CLOSED = re.compile(r'(no longer accepting|position (has been )?filled|job (is )?(closed|no longer available)|posting (has )?expired)', re.I)

def sentences(t):
    return [s.strip() for s in re.split(r'(?<=[.!?])\s+|\n+', t or '') if s.strip()]

def offers(rec, rx):
    """The posting's own sentence that offers this kind of sponsorship, or ''."""
    for s in sentences((rec.get('sponsorship_quote') or '') + '\n' + (rec.get('snippet') or '')):
        if rx.search(s) and not NEG.search(s):
            return s[:220]
    return ''

by_url = {}
for r in full:
    u = r.get('apply_url') or r.get('url')
    if u: by_url.setdefault(u, r)

keep = ['company', 'title', 'cat', 'type', 'loc', 'workplace', 'filings', 'ef', 'wage', 'apply_url', 'states', 'ev', 'quote', 'f1', 'source', 'posted', 'live']
jobs = []
for j in D['jobs']:
    if not j.get('apply_url'): continue
    row = {k: j.get(k) for k in keep}
    rec = by_url.get(j['apply_url']) or {}
    for k, rx in (('o1', O1), ('transfer', TRANSFER), ('gc', GC)):
        s = offers(rec, rx)
        if s: row[k] = s
    jobs.append(row)

# Postings that explicitly offer H-1B / O-1 sponsorship but aren't in the list (the pipeline missed their statement).
listed = {j['apply_url'] for j in jobs}
def opens(url):
    if '--no-check' in sys.argv: return 'unverified'
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'CaravanJobsCheck/1.0 (link check)'})
        with urllib.request.urlopen(req, timeout=15) as r:
            if r.status != 200: return None
            return None if CLOSED.search(r.read(400_000).decode('utf-8', 'ignore')) else 'open'
    except Exception:
        return None

added = []
for u, rec in by_url.items():
    if u in listed or rec.get('sponsorship') == 'no': continue
    o1 = offers(rec, O1)
    say = o1 or next((s for s in sentences((rec.get('sponsorship_quote') or '') + '\n' + (rec.get('snippet') or ''))
                      if SPONSOR.search(s) and re.search(r'\bH-?1-?B\b', s) and not NEG.search(s)), '')
    if not say: continue
    live = opens(u)
    if not live: print('skipped (link closed or unreachable):', rec['company'], '|', rec['title'][:60]); continue
    h = rec.get('h1b') or {}
    locs = [l for l in (rec.get('locations') or []) if l and l.lower() not in ('united states', 'usa', 'us', 'united states of america')]
    row = {'company': rec['company'], 'title': rec['title'], 'cat': rec.get('category') or 'Other',
           'type': 'Internship' if rec.get('type') == 'Internship' else 'Full-time', 'loc': (locs or rec.get('locations') or ['United States'])[0],
           'workplace': rec.get('workplace') or '', 'filings': h.get('f') or 0, 'ef': h.get('ef') or 0, 'wage': h.get('w') or None,
           'apply_url': u, 'states': rec.get('states') or [], 'ev': 'says', 'quote': say, 'f1': False, 'source': rec.get('source'),
           'posted': rec.get('posted'), 'live': live}
    for k, rx in (('o1', O1), ('transfer', TRANSFER), ('gc', GC)):
        s = offers(rec, rx)
        if s: row[k] = s
    added.append(row); listed.add(u)

jobs = added + jobs
out = {'updated': D.get('jobsUpdated'), 'rule': D.get('jobsRule'), 'jobs': jobs}
os.makedirs(os.path.join(here, 'public', 'data'), exist_ok=True)
p = os.path.join(here, 'public', 'data', 'jobs-f1.json')
json.dump(out, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(jobs), 'jobs (', len(added), 'added from posting statements ) ->', p, os.path.getsize(p), 'bytes')
print('flags: o1', sum('o1' in j for j in jobs), '| transfer', sum('transfer' in j for j in jobs), '| green card', sum('gc' in j for j in jobs))
