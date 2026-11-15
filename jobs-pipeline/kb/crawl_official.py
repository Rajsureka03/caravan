"""Collect official pages for Ask Caravan (one school at a time) and turn them into knowledge chunks.

- Only the listed official hosts/paths are fetched; robots.txt is checked for every URL.
- One request per host roughly every 0.7 s, identified as CaravanBot.
- Text is the page's own wording (extracted with trafilatura), split into ~900-character chunks.
  Nothing is rewritten or summarised, so every fact keeps its official source URL.
Usage: python3 crawl_official.py gatech [max_pages]
Output: out/<school>.jsonl  ({school, topic, title, text, url, degree, tags, fetched})
"""
import json, re, sys, time, os, hashlib, datetime as dt
from collections import deque
from urllib.parse import urljoin, urlparse, urldefrag
import urllib.robotparser as rp
import requests, trafilatura
from bs4 import BeautifulSoup

UA = 'CaravanBot/1.0 (+https://creative-fox-07a68f.netlify.app; international student information)'
CA = '/root/.ccr/ca-bundle.crt'
S = requests.Session(); S.headers['User-Agent'] = UA
S.verify = CA if os.path.exists(CA) else True

SCHOOLS = {
  'gatech': {'seeds': ['https://isss.oie.gatech.edu/', 'https://admission.gatech.edu/international/first-year', 'https://admission.gatech.edu/first-year',
                       'https://grad.gatech.edu/admissions', 'https://finaid.gatech.edu/costs', 'https://housing.gatech.edu/', 'https://dining.gatech.edu/',
                       'https://health.gatech.edu/', 'https://counseling.gatech.edu/', 'https://career.gatech.edu/', 'https://pts.gatech.edu/', 'https://oie.gatech.edu/'],
             'allow': ['isss.oie.gatech.edu', 'admission.gatech.edu', 'grad.gatech.edu/admissions', 'grad.gatech.edu/english', 'grad.gatech.edu/international', 'finaid.gatech.edu',
                       'housing.gatech.edu', 'dining.gatech.edu', 'health.gatech.edu', 'counseling.gatech.edu', 'career.gatech.edu', 'pts.gatech.edu', 'oie.gatech.edu']},
  'upenn': {'seeds': ['https://admissions.upenn.edu/how-to-apply/international-applicants', 'https://admissions.upenn.edu/', 'https://wellness.upenn.edu/',
                      'https://careerservices.upenn.edu/', 'https://www.upenn.edu/life-at-penn'],
            'allow': ['admissions.upenn.edu', 'wellness.upenn.edu', 'careerservices.upenn.edu', 'www.upenn.edu/life-at-penn']},
  'mit': {'seeds': ['https://iso.mit.edu/', 'https://mitadmissions.org/apply/process/international/', 'https://mitadmissions.org/apply/', 'https://sfs.mit.edu/',
                    'https://oge.mit.edu/', 'https://capd.mit.edu/', 'https://studentlife.mit.edu/', 'https://medical.mit.edu/', 'https://dining.mit.edu/'],
          'allow': ['iso.mit.edu', 'mitadmissions.org/apply', 'mitadmissions.org/afford', 'sfs.mit.edu', 'oge.mit.edu', 'capd.mit.edu', 'studentlife.mit.edu', 'medical.mit.edu', 'dining.mit.edu']},
  'uiuc': {'seeds': ['https://isss.illinois.edu/', 'https://www.admissions.illinois.edu/', 'https://grad.illinois.edu/admissions', 'https://housing.illinois.edu/',
                     'https://www.mckinley.illinois.edu/', 'https://osfa.illinois.edu/', 'https://careercenter.illinois.edu/', 'https://counselingcenter.illinois.edu/'],
           'allow': ['isss.illinois.edu', 'www.admissions.illinois.edu', 'grad.illinois.edu/admissions', 'housing.illinois.edu', 'www.mckinley.illinois.edu', 'osfa.illinois.edu',
                     'secure.osfa.illinois.edu', 'careercenter.illinois.edu', 'counselingcenter.illinois.edu']},
  'uiuc2': {'seeds': ['https://www.mckinley.illinois.edu/', 'https://counselingcenter.illinois.edu/', 'https://careercenter.illinois.edu/', 'https://secure.osfa.illinois.edu/',
                      'https://housing.illinois.edu/dine', 'https://www.admissions.illinois.edu/invest/tuition', 'https://grad.illinois.edu/admissions'],
            'allow': ['www.mckinley.illinois.edu', 'counselingcenter.illinois.edu', 'careercenter.illinois.edu', 'secure.osfa.illinois.edu', 'osfa.illinois.edu', 'housing.illinois.edu/dine',
                      'www.admissions.illinois.edu/invest', 'grad.illinois.edu/admissions']},
  'cmu': {'seeds': ['https://www.cmu.edu/oie/', 'https://www.cmu.edu/admission/', 'https://www.cmu.edu/sfs/', 'https://www.cmu.edu/housing/', 'https://www.cmu.edu/health-services/',
                    'https://www.cmu.edu/counseling/', 'https://www.cmu.edu/career/', 'https://www.cmu.edu/dining/', 'https://www.cmu.edu/graduate/'],
          'allow': ['www.cmu.edu/oie', 'www.cmu.edu/admission', 'www.cmu.edu/sfs', 'www.cmu.edu/housing', 'www.cmu.edu/health-services', 'www.cmu.edu/counseling',
                    'www.cmu.edu/career', 'www.cmu.edu/dining', 'www.cmu.edu/graduate']},
}
for _f in ('schools_auto.json', 'schools_auto2.json'):
  if os.path.exists(_f):   # other schools: built from the official pages Caravan already cites (make_auto.js)
    for k, v in json.load(open(_f)).items(): SCHOOLS.setdefault(k, v)
SKIP = re.compile(r'/(news|events?|calendar|people|directory|staff|blog|tag|category|search|login|user|node/\d+/edit|feed|media|photos?|videos?|podcast|stories|archive)(/|$)|[?&]|'
                  r'\.(pdf|jpe?g|png|gif|svg|docx?|xlsx?|pptx?|zip|mp4|mp3|ics|xml|css|js)$', re.I)
GOOD = re.compile(r'international|visa|i-?20|ds-?2019|sevis|opt|cpt|employ|work|tax|ssn|social-security|english|toefl|ielts|duolingo|apply|application|deadline|requirement|'
                  r'cost|tuition|aid|scholarship|fund|financ|insurance|health|immuniz|vaccin|orientation|arriv|check-?in|housing|residen|dorm|dining|meal|transport|shuttle|bus|'
                  r'counsel|mental|career|intern|club|organization|faq|travel|status|enroll|course-load|rcl|grad|undergrad|first-year|transfer|family|dependent|bank|phone', re.I)

TOPICS = [
  ('visa', r'visa|i-?20|ds-?2019|sevis|travel signature|immigration|f-1|j-1|status|reduced course|rcl|transfer.*sevis|grace period'),
  ('work', r'\bopt\b|\bcpt\b|employ|on-campus job|work authoriz|stem opt|\bssn\b|social security|tax|8843'),
  ('admissions_grad', r'graduate admission|grad.*admission|apply.*graduate|graduate application|ph\.?d|master'),
  ('admissions_ug', r'first-year|freshman|undergraduate admission|transfer applicant|mitadmissions|admissions?'),
  ('cost', r'tuition|cost of attendance|fees?|financial aid|scholarship|bursar|billing|payment|budget|afford'),
  ('housing', r'housing|residence|dorm|roommate|apartment|lease|off-campus living'),
  ('dining', r'dining|meal plan|food'),
  ('health', r'health|insurance|immuniz|vaccin|medical|counsel|mental|wellness|caps|mckinley'),
  ('orientation_events', r'orientation|arriv|check-?in|welcome|pre-arrival|new student'),
  ('careers', r'career|internship|job search|resume|recruit|handshake'),
  ('transport', r'transport|shuttle|parking|bus|transit|airport'),
  ('clubs', r'club|organization|student activit|involve'),
  ('academics', r'academic|course|registrar|degree|program'),
  ('campus_life', r'campus life|student life|community|life at'),
]

def allowed(school, url):
    u = urlparse(url); hp = u.netloc + u.path
    return any(hp.startswith(a) for a in SCHOOLS[school]['allow']) and not SKIP.search(u.path + ('?' + u.query if u.query else ''))

robots = {}
def robots_ok(url):
    u = urlparse(url); base = u.scheme + '://' + u.netloc
    if base not in robots:
        r = rp.RobotFileParser()
        try:
            resp = S.get(base + '/robots.txt', timeout=15)
            if resp.status_code >= 400: r.parse([])         # no robots file: allowed
            else: r.parse(resp.text.splitlines())
        except Exception: r.parse([])
        robots[base] = r
    return robots[base].can_fetch(UA, url)

last = {}
def fetch(url):
    host = urlparse(url).netloc
    wait = 0.7 - (time.time() - last.get(host, 0))
    if wait > 0: time.sleep(wait)
    last[host] = time.time()
    r = S.get(url, timeout=20, allow_redirects=True)
    if r.status_code != 200 or 'html' not in r.headers.get('content-type', ''): return None, r.url
    return r.text, r.url

def topic_of(url, title, text):
    hay = (url + ' ' + title).lower()
    for t, pat in TOPICS:
        if re.search(pat, hay): return t
    head = text[:400].lower()
    for t, pat in TOPICS:
        if re.search(pat, head): return t
    return 'campus_life'

def degree_of(url, title):
    h = (url + ' ' + title).lower()
    if re.search(r'grad(uate)?[-/ ]|/grad|oge\.mit|ph\.?d|master', h) and not re.search(r'undergrad', h): return 'grad'
    if re.search(r'undergrad|first-year|freshman|mitadmissions', h): return 'undergrad'
    return 'all'

def chunks_from(text, size=900):
    paras = [p.strip() for p in text.split('\n') if p.strip()]
    out, cur = [], ''
    for p in paras:
        if len(cur) + len(p) + 1 > size and len(cur) >= 250:
            out.append(cur); cur = ''
        cur = (cur + '\n' + p).strip() if cur else p
        while len(cur) > size * 1.6:
            cut = cur.rfind('. ', 0, size)
            cut = cut + 1 if cut > 200 else size
            out.append(cur[:cut].strip()); cur = cur[cut:].strip()
    if len(cur) >= 120: out.append(cur)
    return out

def crawl(school, max_pages=170, per_prefix=45):
    cfg = SCHOOLS[school]
    per = {}
    def prefix(u):
        hp = urlparse(u).netloc + urlparse(u).path
        return next((a for a in cfg['allow'] if hp.startswith(a)), '')
    q = deque((s, 0) for s in cfg['seeds']); seen = set(); pages = 0; out = []; seen_chunks = set(); skipped = {'robots': 0, 'error': 0}
    while q and pages < max_pages:
        url, depth = q.popleft()
        url = urldefrag(url)[0].rstrip('/') or url
        if url in seen or not allowed(school, url): continue
        if per.get(prefix(url), 0) >= per_prefix: continue
        seen.add(url)
        if not robots_ok(url): skipped['robots'] += 1; continue
        try: html, final = fetch(url)
        except Exception: skipped['error'] += 1; continue
        if not html: continue
        final = urldefrag(final)[0]
        if not allowed(school, final): continue
        pages += 1; per[prefix(final)] = per.get(prefix(final), 0) + 1
        soup = BeautifulSoup(html, 'html.parser')
        title = (soup.title.string if soup.title and soup.title.string else '').strip()
        title = re.sub(r'\s*[|\-–—]\s*[^|\-–—]{0,80}$', '', title).strip() or title
        text = trafilatura.extract(html, include_comments=False, include_tables=True, favor_precision=True) or ''
        for ch in chunks_from(text):
            h = hashlib.md5(ch.encode()).hexdigest()
            if h in seen_chunks: continue
            seen_chunks.add(h)
            out.append({'school': 'uiuc' if school == 'uiuc2' else school, 'topic': topic_of(final, title, ch), 'title': title[:160], 'text': ch, 'url': final, 'degree': degree_of(final, title),
                        'tags': [], 'fetched': dt.date.today().isoformat()})
        if depth < 3:
            links = []
            for a in soup.find_all('a', href=True):
                nu = urldefrag(urljoin(final, a['href']))[0].rstrip('/')
                if nu.startswith('http') and nu not in seen and allowed(school, nu): links.append(nu)
            links.sort(key=lambda x: 0 if GOOD.search(x) else 1)   # international/visa/cost pages first
            for nu in links[:60]: q.append((nu, depth + 1))
        print(school, pages, len(out), final, flush=True)
    os.makedirs('out', exist_ok=True)
    with open(f'out/{school}.jsonl', 'w') as f:
        for c in out: f.write(json.dumps(c, ensure_ascii=False) + '\n')
    print('DONE', school, 'pages', pages, 'chunks', len(out), 'skipped', skipped, flush=True)

if __name__ == '__main__':
    crawl(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 170, int(sys.argv[3]) if len(sys.argv) > 3 else 45)
