"""Caravan job board collector — internships, co-ops and new-grad roles for international students.

Where jobs come from (all public, robots.txt respected through events_collect.fetch):
  * Employers' own public job-board APIs: Greenhouse (boards-api.greenhouse.io), Lever (api.lever.co),
    Ashby (api.ashbyhq.com posting API) and Workday (the career site's public /wday/cxs/ JSON).
    Every job links to the employer's own posting.
  * Which employers to check is discovered from the public SimplifyJobs GitHub lists
    (Summer internships + New-Grad positions). Only the employer/board and posting URL are used from there;
    titles, text and sponsorship wording always come from the employer's posting.
  * Y Combinator's public jobs pages (ycombinator.com/jobs/role/...) — the employer's own structured
    "visa" and "minimum experience" fields.
  * Hacker News "Who is hiring?" (official HN Algolia API) — the employer's own comment text.
LinkedIn, Indeed, Handshake and Interstride are NOT collected (robots/terms/login); the page links out to them.

Sponsorship is taken only from the posting's own words, with the exact sentence kept as a quote.
Output: jobs.json, jobs_report.json.
"""
import json, os, re, sys, html, time, hashlib, datetime as dt, urllib.parse, collections, concurrent.futures as cf

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'events'))
import events_collect as C  # fetch(), robots, cache (same file as engineering/events_collect.py)

NOW = dt.datetime.now(dt.timezone.utc)
MAX_AGE_DAYS = 120          # drop postings older than this (when the source gives a date)
REPORT = collections.defaultdict(collections.Counter)
ERRORS = []

SIMPLIFY = ['https://raw.githubusercontent.com/SimplifyJobs/Summer2026-Internships/dev/.github/scripts/listings.json',
            'https://raw.githubusercontent.com/SimplifyJobs/New-Grad-Positions/dev/.github/scripts/listings.json']

# ------------------------------------------------------------------------------------------------
# text helpers
def strip_html(h):
    if not h: return ''
    h = html.unescape(h) if '&lt;' in h else h
    h = re.sub(r'(?i)<\s*(br|/p|/li|/h\d|/div|li)\b[^>]*>', '\n', h)
    h = re.sub(r'<[^>]+>', ' ', h)
    h = html.unescape(html.unescape(h))
    h = h.replace('\xa0', ' ')
    return re.sub(r'[ \t]+', ' ', re.sub(r'\n\s*\n+', '\n', h)).strip()


def sentences(text):
    parts = re.split(r'(?<=[.!?])\s+(?=[A-Z(•\-])|\n+', text)
    parts = [p.strip(' •-*\t') for p in parts if p and p.strip(' •-*\t')]
    out = []
    for p in parts:   # join a question with its answer ("Is sponsorship available?" + "No.")
        if out and out[-1].endswith(('?', ':')) and len(p) < 160:
            out[-1] = out[-1] + ' ' + p
        else:
            out.append(p)
    return [p for p in out if len(p) > 3]

# ------------------------------------------------------------------------------------------------
# sponsorship (posting's own words only)
SPON_ANY = re.compile(r'sponsor|visa\b|h-?1b|\bopt\b|\bcpt\b|stem opt|work authori[sz]|authori[sz]ed to work|'
                      r'right to work|citizen|green card|permanent resident|security clearance|\bclearance\b|'
                      r'\bitar\b|export control|u\.s\. person|us person', re.I)
SPON_NO = re.compile(
    r"(not|unable to|cannot|can't|won't|will not|do not|does not|doesn't|don't|no|without)\s+(be\s+)?(able to\s+)?"
    r"(provide|offer|support|consider|accept|sponsor|pursue|need|require|requiring)?\s*(any\s+|future\s+|employment\s+|work\s+|immigration\s+|visa\s+|h-?1b\s+)*"
    r"(visa\s+)?sponsor|"
    r"sponsorship\s+(is\s+|will\s+)?(not|unavailable)|not\s+(eligible|available)\s+for\s+(visa\s+)?sponsorship|"
    r"no\s+(visa\s+)?sponsorship|"
    r"(must|need to|required to)\s+(be\s+)?(currently\s+)?(legally\s+)?authori[sz]ed\s+to\s+work[^.]{0,80}without[^.]{0,40}sponsor|"
    r"without\s+(the\s+)?(need\s+for\s+|requiring\s+)?(current\s+or\s+future\s+)?(visa\s+|employer\s+)?sponsorship|"
    r"\b(cpt|opt)\b[^.]{0,40}\b(not|ineligible)\b", re.I)
CITIZEN = re.compile(
    r"(must|required to|need to)\s+(be\s+)?(a\s+)?(u\.?s\.?|united states)\s+citizen|"
    r"(u\.?s\.?|united states)\s+citizenship\s+(is\s+)?(required|needed)|requires?\s+(u\.?s\.?|united states)\s+citizenship|"
    r"(citizens?|citizenship)\s+(only|is a requirement)|only\s+(u\.?s\.?\s+)?citizens|"
    r"(active|current|ability to obtain|obtain and maintain|eligib\w+ (for|to obtain))[^.]{0,40}(security\s+)?clearance|"
    r"\bitar\b|u\.s\. person|export control[^.]{0,80}(citizen|permanent resident|u\.s\. person)", re.I)
SPON_YES = re.compile(
    r"(will|can|could|may|able to|happy to|willing to|do|does|we)\s+(be\s+)?(provide|offer|support|consider|sponsor)\w*\s+"
    r"(\w+\s+){0,3}(visa|h-?1b|immigration|work authori[sz]ation)?\s*(sponsorship|sponsor)|"
    r"(visa|h-?1b|immigration)\s+sponsorship\s+(is\s+)?(available|provided|offered|possible|supported)|"
    r"sponsorship\s+(is\s+)?(available|provided|offered|possible)|"
    r"supportive of[^.]{0,40}sponsorship|open to (sponsoring|sponsorship|candidates (who|that) (require|need) sponsorship)|"
    r"\bf-?1\b[^.]{0,80}(eligible|welcome|encouraged|authori[sz]ed|accepted|can apply)|"
    r"\b(cpt|opt|stem opt)\b[^.]{0,60}(welcome|eligible|accepted|encouraged|supported|candidates are)|"
    r"international students[^.]{0,40}(welcome|encouraged|eligible|are invited)|"
    r"open to [^.]{0,25}\b(f-?1|j-?1|h-?1b|visa)\b|visa (sponsorship )?(is )?possible|we sponsor\b", re.I)


NEG_WORD = re.compile(r"\b(not|no|unable|cannot|can't|won't|without|never|neither|nor)\b|n't\b", re.I)


def sponsorship(text):
    hits = [s for s in sentences(text) if SPON_ANY.search(s)]
    hits = [s for s in hits if not re.search(r'equal (employment )?opportunity|without regard to|regardless of|'
                                              r'race, colou?r|national origin|protected (veteran|class|status)', s, re.I)
            or re.search(r'sponsor|clearance|citizenship (is )?required', s, re.I)]
    if not hits:
        return {'status': 'unspecified', 'quote': None}
    no = [s for s in hits if SPON_NO.search(s) or (re.search(r'sponsor', s, re.I) and NEG_WORD.search(s))]
    cit = [s for s in hits if CITIZEN.search(s)]
    yes = [s for s in hits if SPON_YES.search(s) and s not in no and not s.endswith(('?', ':'))
           and not re.search(r'sponsorship[^?:.]{0,40}[?:]', s, re.I)]
    for s in hits:   # "Is sponsorship available? Yes"
        m = re.search(r'sponsorship[^?:.]{0,40}[?:]\s*(yes|no)\b', s, re.I)
        if m:
            (yes if m.group(1).lower() == 'yes' else no).append(s)
    q = lambda L: ' '.join(list(dict.fromkeys(L))[:2])[:420]
    if cit:
        return {'status': 'citizens', 'quote': q(cit)}
    if no and yes:
        if any(re.search(r'this (role|position|opportunity|job)', s, re.I) for s in no):
            return {'status': 'no', 'quote': q(no)}
        return {'status': 'unclear', 'quote': q(yes + no)}
    if no:
        return {'status': 'no', 'quote': q(no)}
    if yes:
        return {'status': 'yes', 'quote': q(yes)}
    # mentions authorization/visa without a clear yes/no (e.g. "the application asks about sponsorship")
    return {'status': 'unspecified', 'quote': q(hits)}

# ------------------------------------------------------------------------------------------------
# degree, experience, skills, category, role type
DEGREES = [('PhD', r"\bph\.?\s?d\b|doctoral|doctorate"), ('MS', r"\bmaster'?s\b|\bm\.?s\.?\b(?!\s*(office|excel|word|teams))|\bmba\b|\bm\.?eng\b"),
           ('BS', r"\bbachelor'?s?\b|\bb\.?s\.?\b|\bb\.?a\.?\b(?=\s|,|/)|\bundergraduate\b|\bbs/ms\b"),
           ('Associate', r"\bassociate'?s degree\b")]


def degrees(text):
    t = text[:12000]
    return [d for d, rx in DEGREES if re.search(rx, t, re.I)]


YEARS = re.compile(r"(\d{1,2})\s*(?:\+|plus)?\s*(?:-|–|to)?\s*(\d{1,2})?\s*\+?\s*(?:years?|yrs?)\b[^.\n]{0,40}?(?:experience|exp\b|professional|industry|work)", re.I)


def min_years(text):
    vals = []
    for m in YEARS.finditer(text[:15000]):
        a = int(m.group(1))
        if a <= 15:
            vals.append(a)
    return min(vals) if vals else None


def _vocab():
    p = os.path.join(HERE, 'skills_vocab.json')
    V = json.load(open(p)) if os.path.exists(p) else {}
    out = []
    for name, v in V.items():
        if name.startswith('_') or not isinstance(v, list) or v[0] == 'language': continue
        rx = v[1]
        out.append((name, re.compile(rx[5:]) if rx.startswith('(?-i)') else re.compile(rx, re.I)))
    return out


SKILLS = _vocab()


def skills(text, title=''):
    t = (title or '') + '\n' + text[:15000]
    return [n for n, rx in SKILLS if rx.search(t)][:25]


CATS = [('People & recruiting', r'recruit|talent acquisition|human resources|\bhr\b|people (ops|operations|partner)|sourcer'),
        ('Software engineering', r'software|developer|full[- ]?stack|front[- ]?end|back[- ]?end|\bswe\b|mobile|\bios\b|android|devops|site reliability|\bsre\b|platform eng|infrastructure|security|cyber|cloud|web|it\b|systems? admin|qa\b|test automation'),
        ('Data & AI', r'data|machine learning|\bml\b|\bai\b|analytics|scientist|quant|research engineer|statistic|bioinformatic'),
        ('Hardware & engineering', r'hardware|electrical|mechanical|embedded|firmware|asic|fpga|\brf\b|silicon|semiconductor|manufactur|aerospace|robotic|controls|civil|structural|chemical|process eng|industrial|materials|engineer'),
        ('Product & design', r'product manag|\bpm\b|product owner|design|\bux\b|\bui\b|user research'),
        ('Finance & consulting', r'financ|account|audit|tax\b|consult|invest|banking|trading|trader|risk|actuar|credit|treasury|valuation|equity|wealth'),
        ('Marketing & sales', r'marketing|sales|growth|brand|communications|content|social media|business development|account (executive|manager)|customer success|gtm'),
        ('Operations & supply chain', r'operations|supply chain|logistics|procurement|project manag|program manag|strategy|business analyst|hr\b|human resources|recruit|people'),
        ('Research & science', r'research|scientist|biolog|chemi|physic|\blab\b|clinical|health|medical|pharma|nurs|public policy|policy')]


def category(title, dept=''):
    s = f'{title} {dept}'
    for n, rx in CATS:
        if re.search(rx, s, re.I):
            return n
    return 'Other'


INTERN = re.compile(r'\bintern(ship)?s?\b|\bco-?op\b|\bapprentice', re.I)
NEWGRAD_TEXT = re.compile(r'new[\s-]?grad|recent (college |university )?graduates?|university graduates?|early[\s-]?career (program|talent|role|hire)|'
                          r'entry[\s-]?level (role|position|opportunity)|class of 202[6-8]|(20(26|27))\s+graduates?|campus hire', re.I)
NEWGRAD = re.compile(r'new[\s-]?grad|recent (college |university )?grad|university grad|college grad|early[\s-]?career|entry[\s-]?level|'
                     r'graduate (program|engineer|analyst|software|rotational)|rotational program|class of 202[6-8]|'
                     r'\b(20(26|27))\s+(start|graduates?)|campus hire|associate (software|engineer|data|product)|'
                     r'engineer i\b|analyst i\b|developer i\b|junior', re.I)
SENIOR = re.compile(r'\b(senior|sr\.?|staff|principal|lead|manager|director|head of|vp|architect|ii\b|iii\b|iv\b|distinguished)\b', re.I)


def role_type(title, text, simplify_kind=None):
    if INTERN.search(title):
        return 'Internship'
    if SENIOR.search(title):
        return None
    if re.search(r'participant|volunteer|ambassador', title, re.I):
        return None
    my = min_years(text)
    if NEWGRAD.search(title) and not re.search(r'\bjunior\b', title, re.I):
        return 'New grad'
    if re.search(r'\bjunior\b', title, re.I) or simplify_kind == 'newgrad':
        return 'New grad' if (my is None or my <= 2) else None
    if NEWGRAD_TEXT.search(text[:5000]) and (my is None or my <= 1):
        return 'New grad'
    return None


TERM = re.compile(r'\b(summer|fall|winter|spring)\s*(\'?\d{2}|20\d{2})\b', re.I)


def term_of(title, text):
    m = TERM.search(title) or TERM.search(text[:1500])
    if not m: return None
    y = m.group(2).strip("'")
    y = y if len(y) == 4 else '20' + y
    return f'{m.group(1).title()} {y}'


US_STATES = ('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA '
             'RI SC SD TN TX UT VT VA WA WV WI WY').split()
STATE_NAMES = ['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'Florida', 'Georgia',
               'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts',
               'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey',
               'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island',
               'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington', 'West Virginia',
               'Wisconsin', 'Wyoming', 'District of Columbia']
US_CITIES = re.compile(r'\b(new york|nyc|san francisco|sf bay|bay area|seattle|boston|austin|chicago|los angeles|atlanta|denver|'
                       r'mountain view|palo alto|menlo park|sunnyvale|san jose|redmond|cambridge|washington,? d\.?c|pittsburgh|'
                       r'philadelphia|dallas|houston|miami|san diego|raleigh|durham|salt lake|portland|minneapolis|detroit|phoenix)\b', re.I)
NON_US = re.compile(r'\b(canada|toronto|vancouver|montreal|ontario|united kingdom|\buk\b|london|ireland|dublin|germany|berlin|munich|'
                    r'france|paris|netherlands|amsterdam|india|bangalore|bengaluru|hyderabad|pune|mumbai|singapore|japan|tokyo|'
                    r'china|shanghai|beijing|hong kong|taiwan|korea|seoul|australia|sydney|melbourne|mexico|brazil|poland|spain|'
                    r'italy|israel|tel aviv|switzerland|zurich|sweden|denmark|czech|romania|philippines|vietnam|emea|apac|latam|montr[eé]al|qu[eé]bec|'
                    r'bangladesh|dhaka|pakistan|karachi|lahore|nigeria|lagos|kenya|nairobi|egypt|cairo|uae|dubai|abu dhabi|saudi|riyadh|qatar|doha|'
                    r'malaysia|kuala lumpur|indonesia|jakarta|thailand|bangkok|manila|argentina|buenos aires|colombia|bogot[aá]|chile|santiago|peru|lima|'
                    r'new zealand|auckland|south africa|cape town|johannesburg|portugal|lisbon|belgium|brussels|austria|vienna|norway|oslo|finland|helsinki|'
                    r'hungary|budapest|greece|athens, greece|turkey|istanbul|ukraine|kyiv|estonia|lithuania|latvia|serbia|croatia|bulgaria|costa rica)\b', re.I)


def us_location(locs):
    """True if any location is in the US (or US-remote); False if all are clearly abroad; None if unknown."""
    if not locs: return None
    us = False; abroad = False
    for l in locs:
        s = l or ''
        if re.search(r'united states|\busa?\b|u\.s\.|\bus[- ]remote|remote[^a-z]{0,4}(us|usa|united states)', s, re.I) or US_CITIES.search(s) \
                or any(re.search(r'(^|,\s*|\s)%s(\s|,|$|\))' % st, s) for st in US_STATES) or any(n in s for n in STATE_NAMES):
            us = True
        elif NON_US.search(s):
            abroad = True
        elif re.fullmatch(r'\s*remote\s*', s, re.I):
            us = True
    if us: return True
    if abroad: return False
    return None


CITY_STATE = {'new york': 'NY', 'nyc': 'NY', 'brooklyn': 'NY', 'san francisco': 'CA', 'sf bay': 'CA', 'bay area': 'CA', 'los angeles': 'CA',
              'mountain view': 'CA', 'palo alto': 'CA', 'menlo park': 'CA', 'sunnyvale': 'CA', 'san jose': 'CA', 'san diego': 'CA',
              'seattle': 'WA', 'redmond': 'WA', 'bellevue': 'WA', 'boston': 'MA', 'cambridge, ma': 'MA', 'austin': 'TX', 'dallas': 'TX',
              'houston': 'TX', 'chicago': 'IL', 'atlanta': 'GA', 'denver': 'CO', 'pittsburgh': 'PA', 'philadelphia': 'PA',
              'washington, d': 'DC', 'washington d': 'DC', 'miami': 'FL', 'raleigh': 'NC', 'durham': 'NC', 'salt lake': 'UT',
              'portland': 'OR', 'minneapolis': 'MN', 'detroit': 'MI', 'phoenix': 'AZ'}


def state_codes(locs):
    names = {n.lower(): c for n, c in zip([n for n in STATE_NAMES if n != 'District of Columbia'],
                                         [c for c in US_STATES if c != 'DC'])}
    names['district of columbia'] = 'DC'
    out = []
    for l in locs or []:
        s = l or ''
        found = re.findall(r'(?:^|,|\s|-)\s*(%s)(?=\s*(?:,|$|\)|\s+\d{5}|\s*-|\s+united|\s+usa))' % '|'.join(US_STATES), s)
        found += [c for n, c in names.items() if re.search(r'\b%s\b' % n, s, re.I) and not (n == 'washington' and re.search(r'washington,? d\.?c|district of columbia', s, re.I))]
        found += [c for k, c in CITY_STATE.items() if k in s.lower()]
        if re.search(r'\bremote\b', s, re.I): found.append('Remote')
        for c in found:
            if c not in out: out.append(c)
    return out


def norm_company(n):
    n = (n or '').lower()
    n = re.sub(r'&', ' and ', n)
    n = re.sub(r'[^a-z0-9 ]+', ' ', n)
    n = re.sub(r'\b(inc|incorporated|llc|l l c|ltd|limited|corp|corporation|co|company|plc|lp|llp|pllc|pc|na|the|holdings?|group|usa|us|america)\b', ' ', n)
    return re.sub(r'\s+', ' ', n).strip()


def jid(url):
    return hashlib.sha1(url.encode()).hexdigest()[:14]


SPOKEN = [('Mandarin', r'mandarin|chinese(?!\s+(food|restaurant|new year|market))|putonghua'), ('Cantonese', r'cantonese'),
          ('Spanish', r'spanish'), ('French', r'french'), ('German', r'german(?!town)'), ('Japanese', r'japanese'), ('Korean', r'korean'),
          ('Hindi', r'hindi'), ('Portuguese', r'portuguese'), ('Arabic', r'arabic'), ('Vietnamese', r'vietnamese'), ('Russian', r'russian'),
          ('Italian', r'italian'), ('Tagalog', r'tagalog|filipino'), ('Bengali', r'bengali|bangla'), ('Urdu', r'urdu'), ('Turkish', r'turkish'),
          ('Hebrew', r'hebrew'), ('Polish', r'\bPolish\b'), ('Thai', r'\bthai\b'), ('Indonesian', r'bahasa|indonesian'), ('Persian', r'farsi|persian'),
          ('Swahili', r'swahili'), ('Dutch', r'dutch'), ('Tamil', r'tamil'), ('Telugu', r'telugu'), ('Gujarati', r'gujarati'), ('Punjabi', r'punjabi'),
          ('Haitian Creole', r'haitian creole'), ('ASL', r'american sign language|\bASL\b')]
LANG_CTX = re.compile(r'bilingual|multilingual|fluen|proficien|speak|spoken|native|language skill|written and (verbal|oral)|verbal and written|'
                      r'conversational|read(ing)?, writ|business[- ]level', re.I)


def spoken_languages(title, text):
    """Spoken languages the posting asks for (besides English)."""
    found = []
    for name, rx in SPOKEN:
        r = re.compile(rx) if name in ('Polish', 'Turkish', 'Thai', 'Dutch') else re.compile(rx, re.I)
        if r.search(title) and (re.search(r'bilingual|speak|fluent|' + rx, title, re.I)):
            if re.search(r'bilingual|speaking|fluent|\(|,|-|–', title, re.I): found.append(name); continue
        for sent in sentences(text[:12000]):
            if r.search(sent) and LANG_CTX.search(sent) and not re.search(r'equal opportunity|regardless|national origin', sent, re.I):
                found.append(name); break
    return found


def workplace(locs, text=''):
    """Remote / Hybrid / On-site from the posting's own location fields, then its text."""
    L = ' | '.join(l or '' for l in locs)
    if re.search(r'\bhybrid\b', L, re.I): return 'Hybrid'
    if re.search(r'\bremote\b', L, re.I) and not re.search(r'[A-Z][a-z]+,\s*[A-Z]{2}', L): return 'Remote'
    t = (text or '')[:6000]
    if re.search(r'\bhybrid\b', t, re.I): return 'Hybrid'
    if re.search(r'\bremote\b', L, re.I): return 'Remote'
    if re.search(r'\b(fully|100%) remote\b|remote[- ]first|work from anywhere', t, re.I): return 'Remote'
    return 'On-site'


def make_job(company, title, url, source, locs, text, posted=None, pay=None, dept='', simplify_kind=None, extra=None, apply_url=None):
    title = re.sub(r'\s+', ' ', (title or '')).strip()
    if not title or not url:
        return None
    rt = role_type(title, text, simplify_kind)
    if not rt:
        REPORT[source]['skipped: not intern/new-grad'] += 1
        return None
    us = us_location(locs)
    if us is not True and NON_US.search(title) and not re.search(r'\b(US|USA|U\.S\.|United States)\b', title):
        us = False
    if us is False:
        REPORT[source]['skipped: outside the US'] += 1
        return None
    if posted and (NOW - posted).days > MAX_AGE_DAYS:
        REPORT[source]['skipped: older than %d days' % MAX_AGE_DAYS] += 1
        return None
    sp = sponsorship(text)
    remote = any(re.search(r'remote', l or '', re.I) for l in locs)
    snippet = ''
    for s in sentences(text):
        if 40 < len(s) < 400 and not SPON_ANY.search(s) and not re.search(r'equal opportunity|about us|who we are', s, re.I):
            snippet = s[:220]; break
    j = {
        'id': jid(url), 'company': (company or '').strip(), 'title': title, 'url': url, 'apply_url': apply_url,
        'source': source, 'type': rt, 'term': term_of(title, text) if rt == 'Internship' else None,
        'locations': [l for l in locs if l][:6], 'states': state_codes(locs), 'remote': remote, 'workplace': workplace(locs, text), 'langs': spoken_languages(title, text), 'category': category(title, dept),
        'posted': posted.date().isoformat() if posted else None, 'pay': pay,
        'sponsorship': sp['status'], 'sponsorship_quote': sp['quote'],
        'degrees': degrees(text), 'min_years': min_years(text), 'skills': skills(text, title),
        'snippet': snippet, 'checked': NOW.date().isoformat(), 'h1b': None,
    }
    if extra: j.update(extra)
    REPORT[source]['kept'] += 1
    return j

# ------------------------------------------------------------------------------------------------
# discovery from the SimplifyJobs public lists (employer boards + posting URLs only)
def discover():
    boards = {'greenhouse': set(), 'lever': set(), 'ashby': set()}
    workday = []          # (url, company, kind)
    for src in SIMPLIFY:
        kind = 'newgrad' if 'New-Grad' in src else 'intern'
        body, why = C.fetch(src)
        if body is None:
            ERRORS.append({'source': src, 'error': why}); continue
        for x in json.loads(body):
            if not x.get('active') or not x.get('is_visible', True): continue
            if NOW.timestamp() - (x.get('date_posted') or 0) > MAX_AGE_DAYS * 86400: continue
            u = x.get('url') or ''
            p = urllib.parse.urlsplit(u)
            path = [s for s in p.path.split('/') if s]
            h = p.netloc.lower()
            if 'greenhouse.io' in h and path:
                tok = path[0] if path[0] not in ('embed', 'jobs') else urllib.parse.parse_qs(p.query).get('for', [None])[0]
                if tok: boards['greenhouse'].add(tok)
            elif 'gh_jid' in p.query:
                pass  # employer-hosted Greenhouse page; board token unknown
            elif h == 'jobs.lever.co' and path:
                boards['lever'].add(path[0])
            elif h == 'jobs.ashbyhq.com' and path:
                boards['ashby'].add(urllib.parse.unquote(path[0]))
            elif h.endswith('myworkdayjobs.com'):
                workday.append((u, x.get('company_name'), kind))
            elif h.endswith('oraclecloud.com') and '/job/' in p.path:
                workday.append((u, x.get('company_name'), kind))
            elif h.endswith('.eightfold.ai') and '/job/' in p.path:
                workday.append((u, x.get('company_name'), kind))
    REPORT['discovery'].update({k: len(v) for k, v in boards.items()}); REPORT['discovery']['workday postings'] = len(workday)
    return boards, workday


def greenhouse(token):
    url = f'https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true'
    body, why = C.fetch(url)
    if body is None:
        ERRORS.append({'source': 'greenhouse:' + token, 'error': why}); return []
    out = []
    try:
        d = json.loads(body)
    except ValueError:
        return []
    for j in d.get('jobs') or []:
        locs = [(j.get('location') or {}).get('name')] + [o.get('location') for o in (j.get('offices') or []) if isinstance(o, dict)]
        text = strip_html(j.get('content') or '')
        posted = C.parse_iso(j.get('first_published') or j.get('updated_at'))
        dept = ' '.join(x.get('name', '') for x in (j.get('departments') or []))
        company = j.get('company_name') or token
        r = make_job(company, j.get('title'), j.get('absolute_url'), 'Greenhouse', [l for l in locs if l], text, posted, dept=dept)
        if r: out.append(r)
    return out


def lever(slug):
    url = f'https://api.lever.co/v0/postings/{slug}?mode=json'
    body, why = C.fetch(url)
    if body is None:
        ERRORS.append({'source': 'lever:' + slug, 'error': why}); return []
    out = []
    try:
        L = json.loads(body)
    except ValueError:
        return []
    for j in L if isinstance(L, list) else []:
        cats = j.get('categories') or {}
        locs = cats.get('allLocations') or [cats.get('location')]
        text = '\n'.join([j.get('descriptionPlain') or ''] + [f"{l.get('text','')}\n{strip_html(l.get('content',''))}" for l in (j.get('lists') or [])]
                         + [j.get('additionalPlain') or ''])
        posted = dt.datetime.fromtimestamp(j['createdAt'] / 1000, dt.timezone.utc) if j.get('createdAt') else None
        pay = None
        sr = j.get('salaryRange') or {}
        if sr.get('min'):
            pay = f"{sr.get('currency','')} {sr['min']:,}–{sr.get('max', sr['min']):,} / {sr.get('interval','').replace('-',' ')}".strip()
        company = slug.replace('-', ' ').title()
        r = make_job(company, j.get('text'), j.get('hostedUrl'), 'Lever', [l for l in locs if l], text, posted, pay,
                     dept=f"{cats.get('team','')} {cats.get('department','')}", apply_url=j.get('applyUrl'))
        if r: out.append(r)
    return out


def ashby(name):
    url = f'https://api.ashbyhq.com/posting-api/job-board/{urllib.parse.quote(name)}?includeCompensation=true'
    body, why = C.fetch(url)
    if body is None:
        ERRORS.append({'source': 'ashby:' + name, 'error': why}); return []
    out = []
    try:
        d = json.loads(body)
    except ValueError:
        return []
    for j in d.get('jobs') or []:
        if j.get('isListed') is False: continue
        locs = [j.get('location')] + [x.get('location') for x in (j.get('secondaryLocations') or []) if isinstance(x, dict)]
        addr = ((j.get('address') or {}).get('postalAddress') or {})
        if addr.get('addressCountry'): locs.append(addr.get('addressCountry'))
        text = j.get('descriptionPlain') or strip_html(j.get('descriptionHtml') or '')
        comp = (j.get('compensation') or {}).get('compensationTierSummary')
        cname = name.replace('-', ' ').replace('_', ' ')
        cname = cname.title() if cname.islower() else cname
        r = make_job(cname, j.get('title'), j.get('jobUrl'), 'Ashby', [l for l in locs if l], text, C.parse_iso(j.get('publishedAt')),
                     comp, dept=f"{j.get('department','')} {j.get('team','')}", apply_url=j.get('applyUrl'))
        if r: out.append(r)
    return out


def oracle_job(u, company, kind):
    """Oracle Recruiting Cloud: the career site's public REST endpoint for one requisition."""
    p = urllib.parse.urlsplit(u)
    m = re.search(r'/sites/([^/]+)/job/(\d+)', p.path)
    if not m: return None
    api = (f'https://{p.netloc}/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?expand=all&onlyData=true'
           f'&finder=ById;Id=%22{m.group(2)}%22,siteNumber={m.group(1)}')
    body, why = C.fetch(api)
    if body is None:
        REPORT['Oracle']['unavailable: ' + (why or '')[:40]] += 1; return None
    try:
        it = (json.loads(body).get('items') or [None])[0]
    except ValueError:
        return None
    if not it: return None
    locs = [it.get('PrimaryLocation')] + [x.get('Name') for x in (it.get('secondaryLocations') or []) if isinstance(x, dict)]
    text = strip_html(' '.join(str(it.get(k) or '') for k in ('ExternalDescriptionStr', 'ExternalQualificationsStr', 'ExternalResponsibilitiesStr', 'CorporateDescriptionStr')))
    posted = C.parse_iso((it.get('ExternalPostedStartDate') or '')[:10] + 'T00:00:00+00:00') if it.get('ExternalPostedStartDate') else None
    r = make_job(company, it.get('Title'), u, 'Oracle', [l for l in locs if l], text, posted, dept=str(it.get('JobFunction') or ''), simplify_kind=kind)
    if r and it.get('WorkplaceType'):
        r['workplace'] = {'On-site': 'On-site', 'Hybrid': 'Hybrid', 'Remote': 'Remote'}.get(it['WorkplaceType'], r['workplace'])
    return r


def eightfold_job(u, company, kind):
    """Eightfold career sites: the public apply API for one position."""
    p = urllib.parse.urlsplit(u)
    m = re.search(r'/job/(\d+)', p.path)
    if not m: return None
    body, why = C.fetch(f'https://{p.netloc}/api/apply/v2/jobs/{m.group(1)}')
    if body is None:
        REPORT['Eightfold']['unavailable: ' + (why or '')[:40]] += 1; return None
    try:
        d = json.loads(body)
    except ValueError:
        return None
    locs = d.get('locations') or [d.get('location')]
    posted = dt.datetime.fromtimestamp(int(d['t_create']), dt.timezone.utc) if str(d.get('t_create') or '').isdigit() else None
    return make_job(company, d.get('posting_name') or d.get('name'), d.get('canonicalPositionUrl') or u, 'Eightfold', [l for l in locs if l],
                    strip_html(d.get('job_description') or ''), posted, dept=str(d.get('department') or ''), simplify_kind=kind)


def workday_job(u, company, kind):
    p = urllib.parse.urlsplit(u)
    if p.netloc.endswith('oraclecloud.com'): return oracle_job(u, company, kind)
    if p.netloc.endswith('.eightfold.ai'): return eightfold_job(u, company, kind)
    tenant = p.netloc.split('.')[0]
    parts = [x for x in p.path.split('/') if x]
    if parts and re.fullmatch(r'[a-z]{2}-[A-Z]{2}', parts[0]): parts = parts[1:]
    if len(parts) < 3 or 'job' not in parts: return None
    site = parts[0]
    api = f'https://{p.netloc}/wday/cxs/{tenant}/{site}/' + '/'.join(parts[1:])
    body, why = C.fetch(api)
    if body is None:
        REPORT['Workday']['unavailable: ' + (why or '')[:40]] += 1; return None
    try:
        info = json.loads(body).get('jobPostingInfo') or {}
    except ValueError:
        return None
    if info.get('canApply') is False:
        REPORT['Workday']['skipped: closed'] += 1; return None
    locs = [info.get('location')] + list(info.get('additionalLocations') or []) + [((info.get('country') or {}).get('descriptor'))]
    text = strip_html(info.get('jobDescription') or '')
    posted = C.parse_iso((info.get('startDate') or '')[:10] + 'T00:00:00+00:00') if info.get('startDate') else None
    return make_job(company, info.get('title'), info.get('externalUrl') or u, 'Workday', [l for l in locs if l], text, posted,
                    simplify_kind=kind)

# ------------------------------------------------------------------------------------------------
YC_ROLES = ['software-engineer', 'designer', 'product-manager', 'recruiting-hr', 'sales-manager', 'marketing', 'support', 'operations', 'science']
YC_CITIES = ['', '/san-francisco', '/new-york', '/los-angeles', '/seattle', '/boston', '/austin', '/remote']


def yc_posted(ago):
    """YC shows posting age like '5 days', 'about 1 month', '3 hours'."""
    m = re.search(r'(\d+|an?|about an?)\s*(minute|hour|day|week|month|year)', ago or '', re.I)
    if not m: return None
    n = 1 if not m.group(1)[0].isdigit() else int(m.group(1))
    days = {'minute': 0, 'hour': 0, 'day': 1, 'week': 7, 'month': 30, 'year': 365}[m.group(2).lower()] * n
    return (NOW - dt.timedelta(days=days)).date().isoformat()


def yc():
    out, seen = [], set()
    for role in YC_ROLES:
        for city in YC_CITIES:
            url = f'https://www.ycombinator.com/jobs/role/{role}{city}'
            body, why = C.fetch(url)
            if body is None:
                ERRORS.append({'source': url, 'error': why}); continue
            m = re.search(r'data-page="([^"]+)"', body)
            if not m: continue
            try:
                props = json.loads(html.unescape(m.group(1)))['props']
            except Exception:
                continue
            for j in props.get('jobPostings') or []:
                if j['id'] in seen: continue
                seen.add(j['id'])
                REPORT['YC']['raw'] += 1
                newgrad_ok = 'new grad' in (j.get('minExperience') or '').lower()
                is_intern = (j.get('type') or '').lower().startswith('intern') or INTERN.search(j.get('title') or '')
                if not (newgrad_ok or is_intern):
                    REPORT['YC']['skipped: experience required'] += 1; continue
                visa = j.get('visa') or ''
                status = {'Will sponsor': 'yes', 'US citizenship/visa not required': 'unspecified',
                          'US citizen/visa only': 'no'}.get(visa, 'unspecified')
                link = 'https://www.ycombinator.com' + j['url']
                locs = [x.strip() for x in re.split(r'/|;', j.get('location') or '') if x.strip()]
                if us_location(locs) is False:
                    REPORT['YC']['skipped: outside the US'] += 1; continue
                pay = ' · '.join(x for x in [j.get('salaryRange'), j.get('equityRange')] if x) or None
                r = {'id': jid(link), 'company': j.get('companyName'), 'title': j.get('title'), 'url': link, 'apply_url': None,
                     'source': 'YC', 'type': 'Internship' if is_intern else 'New grad', 'term': None, 'locations': locs[:6], 'states': state_codes(locs + (['Remote'] if 'remote' in (j.get('location') or '').lower() else [])),
                     'remote': 'remote' in (j.get('location') or '').lower(), 'workplace': workplace([j.get('location') or '']), 'startup': True, 'category': category(j.get('title'), j.get('prettyRole') or ''),
                     'posted': yc_posted(j.get('createdAt')), 'pay': pay, 'sponsorship': status, 'sponsorship_quote': f'Visa: {visa}' if visa else None,
                     'degrees': [], 'min_years': 0 if newgrad_ok else None, 'skills': [s for s in (j.get('skills') or []) if isinstance(s, str)][:8],
                     'snippet': (f"{j.get('companyBatchName','')} · {j.get('companyOneLiner','')}").strip(' ·')[:220],
                     'checked': NOW.date().isoformat(), 'h1b': None}
                REPORT['YC']['kept'] += 1
                out.append(r)
    return out


def hn_hiring():
    """Current month's 'Ask HN: Who is hiring?' — top-level comments that mention interns or new grads."""
    body, why = C.fetch('https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=10')
    if body is None:
        ERRORS.append({'source': 'hn', 'error': why}); return []
    stories = [h for h in json.loads(body).get('hits', []) if 'who is hiring' in (h.get('title') or '').lower()]
    if not stories: return []
    sid = stories[0]['objectID']
    body, why = C.fetch(f'https://hn.algolia.com/api/v1/items/{sid}')
    if body is None:
        ERRORS.append({'source': 'hn item', 'error': why}); return []
    out = []
    for c in json.loads(body).get('children') or []:
        t = strip_html(c.get('text') or '')
        if not t: continue
        REPORT['Hacker News']['raw'] += 1
        if not re.search(r'\bintern(s|ship)?\b|new[\s-]?grad|entry[\s-]?level|junior|recent grad', t, re.I):
            continue
        head = t.split('\n')[0]
        fields = [x.strip() for x in head.split('|')]
        company = fields[0][:80] if fields else 'Company'
        title = next((f for f in fields[1:] if re.search(r'engineer|developer|intern|scientist|designer|analyst|manager|grad|roles?', f, re.I)), None) \
            or ('Internship' if re.search(r'\bintern', t, re.I) else 'New grad roles')
        if NON_US.search(head) and not re.search(r'\bUS\b|USA|United States|remote \(us|NYC|SF\b|New York|San Francisco|Boston|Seattle|Austin', head):
            continue
        locs = [f for f in fields[1:] if re.search(r'remote|onsite|on-site|hybrid|[A-Z][a-z]+,\s*[A-Z]{2}|NYC|SF\b|New York|San Francisco|Boston|Seattle|Austin', f)][:3]
        if us_location(locs) is False:
            continue
        link = f"https://news.ycombinator.com/item?id={c['id']}"
        typ = 'Internship' if re.search(r'\bintern', t, re.I) else 'New grad'
        sp = sponsorship(t)
        if sp['status'] == 'unspecified' and re.search(r'\bvisa\b', head, re.I):
            sp = {'status': 'yes', 'quote': head[:300]} if not re.search(r'no visa|visa:?\s*no', head, re.I) else {'status': 'no', 'quote': head[:300]}
        out.append({'id': jid(link), 'company': company, 'title': title[:120], 'url': link, 'apply_url': None, 'source': 'Hacker News',
                    'type': typ, 'term': None, 'locations': locs, 'states': state_codes(locs + ([head] if re.search(r'remote', head, re.I) else [])), 'remote': bool(re.search(r'remote', head, re.I)), 'workplace': workplace([head], t), 'startup': True,
                    'category': category(title + ' ' + head), 'posted': (c.get('created_at') or '')[:10] or None, 'pay': None,
                    'sponsorship': sp['status'], 'sponsorship_quote': sp['quote'], 'degrees': degrees(t), 'min_years': min_years(t),
                    'skills': skills(t), 'snippet': ' '.join(sentences(t)[1:3])[:220], 'checked': NOW.date().isoformat(), 'h1b': None})
        REPORT['Hacker News']['kept'] += 1
    return out

# ------------------------------------------------------------------------------------------------
# H-1B employer history (USCIS H-1B Employer Data Hub export, if provided at h1b_employers.csv)
def load_h1b():
    path = os.path.join(HERE, 'h1b_employers.csv')
    if not os.path.exists(path):
        return None
    import csv
    agg = collections.defaultdict(lambda: {'approvals': 0, 'years': set(), 'name': None})
    with open(path, newline='', encoding='utf-8-sig', errors='replace') as f:
        rd = csv.DictReader(f, delimiter='\t' if '\t' in f.readline() else ',')
        f.seek(0); rd = csv.DictReader(f, delimiter=rd.reader.dialect.delimiter if hasattr(rd, 'reader') else ',')
        for row in rd:
            row = {k.strip().lower(): v for k, v in row.items() if k}
            name = row.get('employer (petitioner) name') or row.get('employer') or row.get('employer name')
            if not name: continue
            year = row.get('fiscal year') or row.get('fiscal year   ') or ''
            n = 0
            for k, v in row.items():
                if 'approval' in k:
                    try: n += int(str(v).replace(',', '') or 0)
                    except ValueError: pass
            a = agg[norm_company(name)]
            a['approvals'] += n; a['years'].add(str(year).strip()); a['name'] = a['name'] or name
    return agg


SOC_GROUP = {'Software engineering': '15', 'Data & AI': '15', 'Hardware & engineering': '17', 'Product & design': '15',
             'Finance & consulting': '13', 'Marketing & sales': '13', 'Operations & supply chain': '13',
             'Research & science': '19', 'People & recruiting': '13', 'Other': ''}


def attach_sponsor_history(final):
    """Employer H-1B / PERM history from the U.S. Department of Labor's public disclosure data (sponsors.json, built by
    build_sponsors.py). Facts only: certified filings in the data window, how many were entry-level wage levels (I-II),
    median entry-level pay, green-card (PERM) filings and the latest filing date."""
    p = os.path.join(HERE, 'sponsors.json')
    if not os.path.exists(p):
        REPORT['sponsor history']['missing sponsors.json'] += 1; return
    from sponsor_match import Matcher
    M = Matcher(p)
    by_cat = collections.defaultdict(list)
    for j in final:
        r = M.lookup(j['company'])
        g = SOC_GROUP.get(j.get('category'), '')
        if r and (r['filings'] or r['perm']):
            j['h1b'] = {'e': r['employer'], 'm': r['match'], 'f': r['filings'], 'nh': r['new_hires'], 'ef': r['entry_filings'],
                        'w': r['entry_wage'], 'p': r['perm'], 'last': r['last'], 'g': r['entry_groups'][:4],
                        'fit': bool(g and g in r['entry_groups'][:3])}
            if r['entry_wage'] and r['match'] != 'partial': by_cat[j.get('category')].append(r['entry_wage'])
            REPORT['sponsor history'][r['match']] += 1
        else:
            j['h1b'] = {'f': 0, 'm': 'none'}
            REPORT['sponsor history']['no record'] += 1
    import bisect
    for k in by_cat: by_cat[k].sort()
    for j in final:                     # where this employer's entry pay sits among sponsoring employers hiring for the same kind of role
        w = (j.get('h1b') or {}).get('w'); L = by_cat.get(j.get('category'))
        if w and L and len(L) >= 20: j['h1b']['wp'] = int(100 * bisect.bisect_left(L, w) / len(L))
    REPORT['sponsor history']['data window'] = 0
    REPORT['sponsor history'].update({'from ' + M.meta['range'][0] + ' to ' + M.meta['range'][1]: 1})


def main():
    os.makedirs(C.CACHE, exist_ok=True)
    t0 = time.time()
    boards, wd = discover()
    xb = os.path.join(HERE, 'extra_boards.json')     # sponsoring employers' public boards found by probe_boards.py
    if os.path.exists(xb):
        for host, L in json.load(open(xb)).items():
            for b in L:
                boards.setdefault(host, set()).add(b['slug'] if isinstance(b, dict) else b)
        REPORT['discovery'].update({'extra ' + k: len(v) for k, v in json.load(open(xb)).items()})
    jobs = []
    tasks = [('Greenhouse', greenhouse, t) for t in sorted(boards['greenhouse'])] + \
            [('Lever', lever, t) for t in sorted(boards['lever'])] + \
            [('Ashby', ashby, t) for t in sorted(boards['ashby'])]
    # one worker per API host keeps requests to each host sequential (fetch() also waits between requests)
    by_host = collections.defaultdict(list)
    for src, fn, arg in tasks:
        by_host[src].append((fn, arg))
    for u, comp, kind in wd:
        by_host[urllib.parse.urlsplit(u).netloc].append((lambda a: workday_job(*a), (u, comp, kind)))

    def run_host(items):
        res = []
        for fn, arg in items:
            try:
                r = fn(arg)
            except Exception as e:
                ERRORS.append({'source': str(arg)[:120], 'error': f'{type(e).__name__}: {e}'}); continue
            if isinstance(r, list): res += r
            elif r: res.append(r)
        return res
    with cf.ThreadPoolExecutor(24) as ex:
        for res in ex.map(run_host, by_host.values()):
            jobs += res
    for fn in (yc, hn_hiring):
        try:
            jobs += fn()
        except Exception as e:
            ERRORS.append({'source': fn.__name__, 'error': f'{type(e).__name__}: {e}'})
    # dedupe by URL, then by company+title+first location
    seen, seen2, final = set(), set(), []
    for j in jobs:
        k2 = (norm_company(j['company']), j['title'].lower(), (j['locations'] or [''])[0].lower())
        if j['url'] in seen or k2 in seen2: continue
        seen.add(j['url']); seen2.add(k2); final.append(j)
    attach_sponsor_history(final)
    h1b = load_h1b()
    if h1b:
        for j in final:
            a = h1b.get(norm_company(j['company']))
            if a and a['approvals'] > 0:
                yrs = sorted(y for y in a['years'] if y)
                j['h1b'] = {'approvals': a['approvals'], 'years': f"FY{yrs[0]}–FY{yrs[-1]}" if len(yrs) > 1 else (f'FY{yrs[0]}' if yrs else ''),
                            'employer': a['name']}
    final.sort(key=lambda j: (j['posted'] or '0000', j['company']), reverse=True)
    json.dump(final, open(os.path.join(HERE, 'jobs.json'), 'w'), ensure_ascii=False)
    rep = {'built': NOW.isoformat(timespec='seconds'), 'seconds': round(time.time() - t0), 'count': len(final),
           'by_source': collections.Counter(j['source'] for j in final), 'by_type': collections.Counter(j['type'] for j in final),
           'by_sponsorship': collections.Counter(j['sponsorship'] for j in final), 'h1b_data': bool(h1b),
           'counters': {k: dict(v) for k, v in REPORT.items()}, 'errors': ERRORS[:300], 'error_count': len(ERRORS)}
    json.dump(rep, open(os.path.join(HERE, 'jobs_report.json'), 'w'), indent=1, default=list)
    print(json.dumps({k: rep[k] for k in ('count', 'by_source', 'by_type', 'by_sponsorship', 'seconds', 'error_count')}, default=dict))


if __name__ == '__main__':
    main()
