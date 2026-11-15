"""Find public Greenhouse / Lever / Ashby job boards for the employers that sponsor the most entry-level H-1B workers.
Uses only each provider's public job-board API (the same endpoints employers publish for their career pages), through
events_collect.fetch (robots.txt checked, polite per-host delay). Output: extra_boards.json {greenhouse:[], lever:[], ashby:[]}.
"""
import json, os, re, sys, collections, concurrent.futures as cf
sys.path.insert(0, '/home/claude/jobs')
import events_collect as C
from sponsor_match import Matcher, norm

HERE = os.path.dirname(os.path.abspath(__file__))
SKIP = re.compile(r'universit|college|school|hospital|health system|medical center|institute of technology|board of|county|city of|'
                  r'state of|clinic|physicians|dental|nursing|research foundation|staffing|consult(ing|ants)? (services|group)', re.I)
N = int(sys.argv[1]) if len(sys.argv) > 1 else 700

M = Matcher(os.path.join(HERE, 'sponsors.json'))
jobs = json.load(open('/home/claude/jobs/jobs.json'))
have = {norm(j['company']) for j in jobs}
brands = collections.Counter(); names = {}
for k, e in M.E.items():
    if not e.get('entry_filings') or SKIP.search(e.get('name') or k): continue
    b = ' '.join(k.split()[:2]) if len(k.split()) > 2 else k
    brands[b] += e['entry_filings']; names.setdefault(b, e.get('name'))
cands = [b for b, n in brands.most_common(N * 2) if b not in have and n >= 15][:N]
print(len(cands), 'brands to probe', flush=True)


def slugs(b):
    t = b.split(); s = {''.join(t), '-'.join(t)}
    return [x for x in s if len(x) >= 3]


def probe(host):
    found = []
    for b in cands:
        for s in slugs(b):
            url = {'greenhouse': f'https://boards-api.greenhouse.io/v1/boards/{s}/jobs',
                   'lever': f'https://api.lever.co/v0/postings/{s}?mode=json&limit=1',
                   'ashby': f'https://api.ashbyhq.com/posting-api/job-board/{s}'}[host]
            body, why = C.fetch(url)
            if not body: continue
            try: d = json.loads(body)
            except ValueError: continue
            n = len(d.get('jobs') or []) if isinstance(d, dict) else len(d)
            if n:
                found.append({'slug': s, 'brand': b, 'employer': names.get(b), 'jobs': n}); break
    return host, found


HOSTS = [h for h in (os.environ.get('HOSTS') or 'greenhouse,lever,ashby').split(',') if h]
OUT = os.path.join(HERE, 'extra_boards.json')
out = json.load(open(OUT)) if os.path.exists(OUT) else {}
with cf.ThreadPoolExecutor(len(HOSTS)) as ex:
    for host, f in ex.map(probe, HOSTS):
        out[host] = f; print(host, len(f), [x['slug'] for x in f][:60], flush=True)
        json.dump(out, open(OUT, 'w'), indent=1)          # saved after each host
