"""Pass 417 (Dec 13, 2026, Raj): free, keyless live jobs from company career boards, pulled at deploy time.

    python3 tools/ats_live.py [out.json]     # default prototype-v2/ats-live.json; caravan-site/build.sh runs it

Greenhouse public Job Board API (boards-api.greenhouse.io, no key) and Workday's public career-site search (no key).
Only US / remote roles are kept. Text is the company's own posting; the work-authorization words are kept verbatim so the
OPT / CPT / sponsorship parse reads exactly what the company wrote. If a board fails, its previous rows are kept."""
import html, json, os, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'ats-live.json')
GREENHOUSE = ['stripe', 'databricks', 'robinhood', 'coinbase', 'airbnb', 'figma', 'duolingo', 'pinterest', 'lyft', 'affirm', 'samsara', 'verkada',
              'cloudflare', 'datadog', 'scaleai', 'anthropic', 'brex']
WORKDAY = [('nvidia.wd5.myworkdayjobs.com', 'nvidia', 'NVIDIAExternalCareerSite', 'NVIDIA'), ('adobe.wd5.myworkdayjobs.com', 'adobe', 'external_experienced', 'Adobe'),
           ('intel.wd1.myworkdayjobs.com', 'intel', 'External', 'Intel'), ('salesforce.wd12.myworkdayjobs.com', 'salesforce', 'External_Career_Site', 'Salesforce'),
           ('capitalone.wd12.myworkdayjobs.com', 'capitalone', 'Capital_One', 'Capital One'),
           ('visa.wd5.myworkdayjobs.com', 'visa', 'Visa_Early_Careers', 'Visa'), ('workday.wd5.myworkdayjobs.com', 'workday', 'Workday', 'Workday'),
           ('boeing.wd1.myworkdayjobs.com', 'boeing', 'EXTERNAL_CAREERS', 'Boeing')]
EARLY = ['intern', 'new grad', 'university graduate', 'entry level', 'early career']
US = re.compile(r'United States|\bUSA?\b|Remote|, ?(A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\b|New York|San Francisco|Seattle|Austin|Boston|Chicago|Atlanta|Denver|Los Angeles|Santa Clara|San Jose|Bellevue|Mountain View', re.I)
NON_US = re.compile(r'\b(Canada|India|China|Ireland|UK|United Kingdom|Germany|Israel|Singapore|Japan|Brazil|Mexico|Poland|Taiwan|Korea|Australia|France|Netherlands|Spain|Switzerland|Romania|Vietnam|Costa Rica)\b', re.I)
WA = re.compile(r'[^.\n]{0,160}\b(sponsor\w*|h-?1b|visa|stem opt|optional practical training|\bopt\b|\bcpt\b|curricular practical training|work authori[sz]ation|authori[sz]ed to work|u\.?s\.? citizens?|security clearance)\b[^.\n]{0,160}', re.I)
UA = {'User-Agent': 'CaravanBot/1.0 (+https://caravan.rajsureka03.workers.dev)', 'Accept': 'application/json'}
def get(url, data=None, t=25):
    r = urllib.request.Request(url, data=json.dumps(data).encode() if data else None, headers={**UA, **({'Content-Type': 'application/json'} if data else {})})
    with urllib.request.urlopen(r, timeout=t) as f: return json.load(f)
def text(h): return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', html.unescape(html.unescape(h or '')))).strip()
def row(company, title, loc, url, body, posted, src):
    wa = ' … '.join(dict.fromkeys(m.group(0).strip() for m in WA.finditer(body)))[:900]
    return {'company': company, 'title': title, 'loc': loc, 'workplace': 'Remote' if re.search(r'remote', loc or '', re.I) else '', 'apply_url': url, 'quote': body[:360], 'wa_text': wa,
            'posted': posted, 'source': src, 'live': 'open', 'cat': '', 'type': 'Internship' if re.search(r'\bintern', title, re.I) else ''}
def gh(b):
    d = get(f'https://boards-api.greenhouse.io/v1/boards/{b}/jobs?content=true', t=40); name = (d.get('meta') or {}).get('name') or b.title(); out = []
    for j in d.get('jobs', []):
        loc = (j.get('location') or {}).get('name') or ''
        if not US.search(loc) or NON_US.search(loc): continue
        out.append(row(j.get('company_name') or name.title(), j['title'], loc, j['absolute_url'], text(j.get('content')), j.get('first_published') or j.get('updated_at'), 'Greenhouse'))
    return out
def wd(h, t, s, company):
    seen, rows = set(), []
    for q in EARLY:
        try: d = get(f'https://{h}/wday/cxs/{t}/{s}/jobs', {'appliedFacets': {}, 'limit': 20, 'offset': 0, 'searchText': q})
        except Exception: continue
        for p in d.get('jobPostings', []):
            if p['externalPath'] in seen or NON_US.search(p.get('locationsText') or '') or not US.search(p.get('locationsText') or '') and 'Locations' not in (p.get('locationsText') or ''): continue
            seen.add(p['externalPath'])
    def det(path):
        try:
            i = get(f'https://{h}/wday/cxs/{t}/{s}{path}').get('jobPostingInfo') or {}
            loc = i.get('location') or ''
            if NON_US.search(loc + ' ' + ' '.join(i.get('additionalLocations') or [])) and not US.search(loc): return None
            return row(company, i.get('title') or '', loc, i.get('externalUrl') or f'https://{h}/{s}{path}', text(i.get('jobDescription')), i.get('startDate'), 'Workday')
        except Exception: return None
    with ThreadPoolExecutor(8) as ex: rows = [r for r in ex.map(det, list(seen)[:30]) if r]
    return rows
prev = {}
try: prev = json.load(open(OUT, encoding='utf-8')).get('boards', {})
except Exception: pass
boards, t0 = {}, time.time(); DEADLINE = t0 + float(os.environ.get('ATS_BUDGET_S', '150'))   # keeps deploys bounded
ex = ThreadPoolExecutor(10)
F = {('greenhouse:' + b): ex.submit(gh, b) for b in GREENHOUSE}
F.update({('workday:' + t): ex.submit(wd, h, t, s, c) for h, t, s, c in WORKDAY})
for k, f in F.items():
    try: boards[k] = f.result(timeout=max(1, DEADLINE - time.time()))
    except Exception as e: boards[k] = prev.get(k, []); print('ats-live: kept previous', k, '-', (str(e) or type(e).__name__)[:80], file=sys.stderr)
ex.shutdown(wait=False, cancel_futures=True)
json.dump({'built': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'boards': boards}, open(OUT + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
os.replace(OUT + '.tmp', OUT)   # atomic: a killed run never leaves half a file
print('ats-live:', {k: len(v) for k, v in boards.items()}, f'{time.time() - t0:.0f}s', flush=True)
os._exit(0)   # do not wait on a slow board's thread
