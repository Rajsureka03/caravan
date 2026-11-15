"""Find public Greenhouse / Lever / Ashby job boards for employers with 10+ entry-level H-1B filings (2026-11-14).

Same method as jobs/probe_boards.py, adapted to this machine: candidates come from jobs/sponsors.json (DOL LCA data,
built by jobs/build_sponsors_lowdisk.py); employers already on the board are skipped; each provider's public job-board
API is probed with robots.txt checks and a polite per-host delay, without writing an HTTP cache to disk.
Output: extra_boards.json here (read by jobs_collect.main), merged with the boards found before.

    python3 probe_sponsor_boards.py [max_brands]
"""
import collections, json, os, re, sys, concurrent.futures as cf

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, 'jobs'))
import events_collect as C
from sponsor_match import Matcher, norm

MIN_ENTRY = 10
N = int(sys.argv[1]) if len(sys.argv) > 1 else 1500
SKIP = re.compile(r'universit|college|school|hospital|health system|medical center|institute of technology|board of|county|city of|'
                  r'state of|clinic|physicians|dental|nursing|research foundation|staffing|consult(ing|ants)? (services|group)|'
                  r'\b(infotech|infosystems|it solutions|it services|technologies pvt)\b', re.I)


def fetch(url):   # robots-checked, polite, no disk cache
    host = C.urllib.parse.urlsplit(url).netloc
    if not C.robots_for(host).allowed(url)[0]:
        return None, 'robots'
    C._polite_wait(host)
    try:
        st, final, body = C._raw_get(url)
    except Exception as e:
        return None, str(e)
    return (body, None) if st == 200 else (None, f'HTTP {st}')


M = Matcher(os.path.join(HERE, 'jobs', 'sponsors.json'))
have = set()
if os.path.exists(os.path.join(HERE, 'jobs.json')):
    have = {norm(j['company']) for j in json.load(open(os.path.join(HERE, 'jobs.json')))}
brands, names = collections.Counter(), {}
for k, e in M.E.items():
    if (e.get('entry_filings') or 0) < MIN_ENTRY or SKIP.search(e.get('name') or k):
        continue
    b = ' '.join(k.split()[:2]) if len(k.split()) > 2 else k
    brands[b] += e['entry_filings']; names.setdefault(b, e.get('name'))
cands = [b for b, n in brands.most_common() if b not in have and n >= MIN_ENTRY][:N]
print(len(cands), 'sponsoring employers to probe (of', len(brands), 'with', MIN_ENTRY, '+ entry-level filings)', flush=True)


def slugs(b):
    t = b.split()
    s = [''.join(t), '-'.join(t)]   # full brand only: a first-word slug could be a different company's board
    out = []
    for x in s:
        if len(x) >= 3 and x not in out:
            out.append(x)
    return out


def probe(host):
    found = []
    for i, b in enumerate(cands):
        for s in slugs(b):
            url = {'greenhouse': f'https://boards-api.greenhouse.io/v1/boards/{s}/jobs',
                   'lever': f'https://api.lever.co/v0/postings/{s}?mode=json&limit=1',
                   'ashby': f'https://api.ashbyhq.com/posting-api/job-board/{s}'}[host]
            body, why = fetch(url)
            if not body: continue
            try: d = json.loads(body)
            except ValueError: continue
            n = len(d.get('jobs') or []) if isinstance(d, dict) else len(d)
            if n:
                found.append({'slug': s, 'brand': b, 'employer': names.get(b), 'jobs': n}); break
        if i % 200 == 199:
            print(host, i + 1, 'probed,', len(found), 'boards', flush=True)
    return host, found


OUT = os.path.join(HERE, 'extra_boards.json')
out = json.load(open(OUT)) if os.path.exists(OUT) else json.load(open(os.path.join(HERE, 'jobs', 'extra_boards.json')))
with cf.ThreadPoolExecutor(3) as ex:
    for host, f in ex.map(probe, ['greenhouse', 'lever', 'ashby']):
        old = {(x['slug'] if isinstance(x, dict) else x) for x in out.get(host, [])}
        out[host] = out.get(host, []) + [x for x in f if x['slug'] not in old]
        print(host, 'new boards:', len(f), [x['slug'] for x in f][:80], flush=True)
        json.dump(out, open(OUT, 'w'), indent=1)
