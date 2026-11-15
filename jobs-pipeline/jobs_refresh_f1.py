"""Refresh the Caravan job board, F-1 / H-1B only (2026-11-14).

    python3 jobs_refresh_f1.py           # collect (no disk cache), then filter
    python3 jobs_refresh_f1.py --filter  # re-filter the last jobs.json only

Collection is jobs_collect.py unchanged (employers' public Greenhouse / Lever / Ashby / Workday / Oracle / Eightfold
boards found via the public SimplifyJobs lists, YC's public jobs pages with their "visa" field, and HN "Who is hiring?"),
with two local changes:
  * no HTTP cache on disk (this machine is nearly out of space); robots.txt and per-host delays still apply;
  * employer H-1B history comes from jobs/sponsors.json (DOL LCA data, built one file at a time by
    jobs/build_sponsors_lowdisk.py); if that file is missing, it's reused from the last published board.
  * extra_boards.json (probe_sponsor_boards.py) adds the public boards of employers with 10+ entry-level H-1B filings.

Rule (stricter than the 2026-10-29 rule): a job is listed only if an F-1 (CPT/OPT) or H-1B candidate can apply:
  1. the posting itself says it sponsors visas / accepts OPT or CPT (quote kept), or YC lists it as "Will sponsor"; or
  2. the posting doesn't rule it out AND the employer's exact legal name (not a look-alike brand match) has
     10+ entry-level H-1B filings certified by the Department of Labor in the last 2 years.
Never listed: "no sponsorship", citizens-only, security clearance, ITAR / export-control postings, YC "US citizen/visa only".
Outputs: jobs_f1.json (all eligible, full records), jobdocs/ for the live board, ../../../Caravan Prototype/prototype-v2/data.json jobs.
"""
import collections, datetime as dt, glob, json, os, re, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
CARAVAN = os.path.dirname(HERE)   # repo root (this file lives in jobs-pipeline/)
LIVE = os.path.join(CARAVAN, 'preview-site', 'site', 'data')
PROTO = os.path.join(CARAVAN, 'prototype-v2', 'data.json')
MIN_ENTRY_FILINGS = 10


def previous_history():
    meta = json.load(open(os.path.join(LIVE, 'settings', 'jobs_meta.json')))
    hist = {}
    for i in range(1, meta['parts'] + 1):
        for j in json.load(open(os.path.join(LIVE, 'jobsets', 'p%d.json' % i)))['jobs']:
            h = j.get('h1b') or {}
            if h.get('f'):
                hist.setdefault(j['company'].strip().lower(), h)
    return hist


def collect():
    import events_collect as C
    import jobs_collect as J

    def fetch(url):   # events_collect.fetch without the disk cache
        host = C.urllib.parse.urlsplit(url).netloc
        ok, rule = C.robots_for(host).allowed(url)
        if not ok:
            return None, f'robots.txt Disallow: {rule}'
        err = None
        for attempt in range(2):
            C._polite_wait(host)
            try:
                st, final, body = C._raw_get(url)
            except Exception as e:
                err = f'{type(e).__name__}: {e}'; continue
            if final != url and not C.robots_for(C.urllib.parse.urlsplit(final).netloc).allowed(final)[0]:
                return None, 'redirect target disallowed by robots'
            if st >= 500 and attempt == 0:
                err = f'HTTP {st}'; continue
            return (body, dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')) if st == 200 else (None, f'HTTP {st}')
        return None, err
    C.fetch = fetch

    sp = os.path.join(HERE, 'jobs', 'sponsors.json')
    if os.path.exists(sp):   # fresh DOL data (jobs/build_sponsors_lowdisk.py): use jobs_collect's own matcher
        sys.path.insert(0, os.path.join(HERE, 'jobs'))
        link = os.path.join(HERE, 'sponsors.json')
        if not os.path.exists(link):
            os.symlink(sp, link)
        J.main()
        return
    hist = previous_history()

    def attach(final):
        n = collections.Counter()
        for j in final:
            h = hist.get(j['company'].strip().lower())
            j['h1b'] = h or {'f': 0, 'm': 'none'}
            n['history' if h else 'no history'] += 1
        J.REPORT['sponsor history'].update(n)
    J.attach_sponsor_history = attach
    J.main()


def evidence(j):
    s, h = j.get('sponsorship') or 'unspecified', j.get('h1b') or {}
    if s in ('no', 'citizens'):
        return None
    if s == 'yes':
        return 'says'
    if h.get('m') == 'exact' and (h.get('ef') or 0) >= MIN_ENTRY_FILINGS:
        return 'record'
    return None


def clean_company(n):
    # Workday career-site names like "Astera Labs Early Career - North America 2027" -> "Astera Labs"
    n = re.sub(r'\s+(early careers?|university (recruiting|programs?)|campus|careers?|jobs)\b.*$', '', n or '', flags=re.I).strip(' -|')
    return n or 'Company'


OPT = re.compile(r'\b(opt|cpt|stem opt|f-?1)\b', re.I)


def build():
    ALL = json.load(open(os.path.join(HERE, 'jobs.json')))
    cutoff = (dt.date.today() - dt.timedelta(days=120)).isoformat()
    J, why = [], collections.Counter()
    for j in ALL:
        if j.get('source') == 'Hacker News':   # free-text comments parse unreliably (closed roles, URLs as titles)
            why['Hacker News comment (unreliable parse)'] += 1; continue
        j['company'] = clean_company(j['company'])
        e = evidence(j)
        if not e:
            why[{'no': 'posting: no sponsorship', 'citizens': 'posting: citizens / clearance only'}.get(j.get('sponsorship'))
                or ('employer: brand-name match only' if (j.get('h1b') or {}).get('m') == 'brand' else
                    'employer: under %d entry-level H-1B filings' % MIN_ENTRY_FILINGS if (j.get('h1b') or {}).get('f') else 'employer: no H-1B record')] += 1
            continue
        if j.get('posted') and j['posted'] < cutoff:
            why['posted over 120 days ago'] += 1; continue
        j['evidence'] = e
        q = j.get('sponsorship_quote') or ''
        j['f1'] = bool(OPT.search(q))   # the posting names OPT / CPT / F-1 itself
        J.append(j)
    json.dump(J, open(os.path.join(HERE, 'jobs_f1.json'), 'w'), ensure_ascii=False)
    print('eligible', len(J), 'of', len(ALL), '| left out:', dict(why.most_common()))
    print('by evidence', collections.Counter(j['evidence'] for j in J), '| by source', collections.Counter(j['source'] for j in J))
    write_live(J, len(ALL))
    write_proto(J)


def write_live(J, total):
    KEEP = ['id', 'company', 'title', 'url', 'apply_url', 'source', 'type', 'term', 'locations', 'states', 'remote', 'workplace', 'startup', 'langs',
            'category', 'posted', 'pay', 'sponsorship', 'sponsorship_quote', 'degrees', 'min_years', 'skills', 'snippet', 'checked', 'h1b', 'evidence', 'f1']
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
    json.dump({'updated': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'count': len(J), 'parts': len(parts), 'excluded': total - len(J),
               'rule': 'F-1/H-1B only: the posting says it sponsors or accepts OPT/CPT, or the employer (exact legal name) has 10+ entry-level DOL-certified H-1B filings in 2 years'},
              open(os.path.join(out, '_meta.json'), 'w'))
    print('live jobdocs:', len(parts), 'parts in', out)


ST = set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split())


NAMES = {'Alabama': 'AL', 'Alaska': 'AK', 'Arizona': 'AZ', 'Arkansas': 'AR', 'California': 'CA', 'Colorado': 'CO', 'Connecticut': 'CT', 'Delaware': 'DE',
         'Florida': 'FL', 'Georgia': 'GA', 'Hawaii': 'HI', 'Idaho': 'ID', 'Illinois': 'IL', 'Indiana': 'IN', 'Iowa': 'IA', 'Kansas': 'KS', 'Kentucky': 'KY',
         'Louisiana': 'LA', 'Maine': 'ME', 'Maryland': 'MD', 'Massachusetts': 'MA', 'Michigan': 'MI', 'Minnesota': 'MN', 'Mississippi': 'MS', 'Missouri': 'MO',
         'Montana': 'MT', 'Nebraska': 'NE', 'Nevada': 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY',
         'North Carolina': 'NC', 'North Dakota': 'ND', 'Ohio': 'OH', 'Oklahoma': 'OK', 'Oregon': 'OR', 'Pennsylvania': 'PA', 'Rhode Island': 'RI',
         'South Carolina': 'SC', 'South Dakota': 'SD', 'Tennessee': 'TN', 'Texas': 'TX', 'Utah': 'UT', 'Vermont': 'VT', 'Virginia': 'VA', 'Washington': 'WA',
         'West Virginia': 'WV', 'Wisconsin': 'WI', 'Wyoming': 'WY'}


def pretty_loc(l):
    l = re.sub(r'[\u200b\u00a0]', ' ', l or '').strip()
    l = re.sub(r'^(USA|US)\s+(?=[A-Z][a-z])', '', l)
    m = re.match(r'^([A-Za-z .\']+?),\s*(' + '|'.join(NAMES) + r')\b', l)
    if m:
        return m.group(1).strip() + ', ' + NAMES[m.group(2)]
    m = re.match(r'^(?:US|USA|United States)[-, ]+([A-Z]{2})[-, ]+([A-Za-z .\']+?)(?:\s*[-~,(]|$)', l)       # US-IA-CEDAR RAPIDS-105 ~ ...
    if m and m.group(1) in ST:
        return m.group(2).strip().title() + ', ' + m.group(1)
    m = re.match(r'^([A-Za-z .\']+?)\s*[-,]\s*([A-Z]{2})(?:\s*[-,]\s*(?:US|USA|United States))?\b', l)     # Princeton - NJ - US / Austin, TX, US
    if m and m.group(2) in ST:
        return m.group(1).strip() + ', ' + m.group(2)
    return re.sub(r',?\s*(US|USA|United States( of America)?)$', '', l).strip() or l


def write_proto(J):
    D = json.load(open(PROTO))
    rows = []
    for j in J:
        h = j.get('h1b') or {}
        locs = [l for l in (j.get('locations') or []) if l and l.lower() not in ('united states', 'usa', 'us')]
        rows.append({'company': j['company'], 'title': j['title'], 'cat': j.get('category') or 'Other',
                     'type': 'Internship' if j.get('type') == 'Internship' else 'Full-time',
                     'loc': pretty_loc((locs or j.get('locations') or ['United States'])[0]), 'workplace': j.get('workplace') or '',
                     'filings': h.get('f') or 0, 'ef': h.get('ef') or 0, 'wage': h.get('w') or None,
                     'apply_url': j.get('apply_url') or j.get('url'), 'states': j.get('states') or [],
                     'ev': j['evidence'], 'quote': re.sub(r'[\u200b\u00a0]+', ' ', j.get('sponsorship_quote') or '').strip()[:200] if j['evidence'] == 'says' else '',
                     'f1': j.get('f1', False), 'source': j.get('source'), 'posted': j.get('posted')})
    # explicit statements first, then by posting date
    rows.sort(key=lambda r: (r['ev'] != 'says', -(int((r['posted'] or '0000-00-00').replace('-', '')))))
    D['jobs'], D['jobsTotal'] = rows, len(rows)
    D['jobsRule'] = 'F-1/H-1B only'
    D['jobsUpdated'] = dt.date.today().isoformat()
    json.dump(D, open(PROTO, 'w'), ensure_ascii=False, separators=(',', ':'))
    print('prototype data.json jobs:', len(rows))


if __name__ == '__main__':
    t0 = time.time()
    if '--filter' not in sys.argv:
        collect()
    build()
    print('done in %ds' % (time.time() - t0))
