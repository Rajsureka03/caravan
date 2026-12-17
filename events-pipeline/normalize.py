"""Normalization, culture tagging and dedupe for the Caravan events pipeline.

Culture words come from culture_words.json, which is extracted verbatim from the app's
caravan-events.js (REGIONS, COMMUNITY, NOT_COMMUNITY, RELIGIOUS) so the pipeline and the
app agree on what "Indian", "Nigerian", "Diwali" ... mean. Matching is whole-word,
case-insensitive. Religion words are never used to assign a culture region.
"""
import hashlib
import html
import json
import os
import re
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
WINDOW_DAYS = 42

with open(os.path.join(HERE, 'culture_words.json'), encoding='utf-8') as f:
    _CW = json.load(f)

TARGET_REGIONS = ['south-asia', 'latin-america', 'middle-east', 'east-asia', 'southeast-asia',
                  'africa', 'caribbean', 'europe']

# Country -> region (from the app's REGIONS table)
_COUNTRY_REGION = {}
for _r, _countries in _CW['REGIONS'].items():
    for _c in _countries:
        _COUNTRY_REGION[_c.lower()] = _r

# Words that would mis-tag: language-only adjectives (a Spanish class is not a European event,
# "French" is spoken across Africa and the Caribbean), and a few ambiguous country words.
_SKIP_WORDS = {'spanish', 'español', 'french', 'francophone', 'portuguese', 'english', 'british',
               'georgian', 'uk', 'jordanian', 'anime', 'kiwi', 'lao'}

# word -> set(regions)
_WORD_REGIONS = {}
for _country, _words in _CW['COMMUNITY'].items():
    _reg = _COUNTRY_REGION.get(_country.lower())
    if not _words or _reg not in TARGET_REGIONS:
        continue
    for _w in _words:
        _w = _w.lower()
        if _w in _SKIP_WORDS:
            continue
        _WORD_REGIONS.setdefault(_w, set()).add(_reg)

# Region-level words (pan-ethnic / multi-country), not in the app's per-country lists
_REGION_WORDS = {
    'south-asia': ['south asian', 'desi', 'subcontinent'],
    'east-asia': ['east asian'],
    'southeast-asia': ['southeast asian', 'south east asian', 'asean'],
    'middle-east': ['middle eastern', 'middle east', 'arab', 'arabic', 'mena', 'swana', 'kurdish', 'persian', 'levantine'],
    'africa': ['african', 'pan-african', 'pan african', 'afrobeats', 'afrobeat', 'swahili', 'yoruba', 'igbo', 'amharic'],
    'latin-america': ['latino', 'latina', 'latinx', 'latine', 'latinas', 'latinos', 'hispanic', 'latin american',
                      'latin america', 'latin dance', 'latin night', 'latin music', 'salsa night', 'bachata',
                      'quinceañera', 'día de muertos', 'dia de muertos', 'hispanic heritage', 'latam'],
    'caribbean': ['caribbean', 'west indian', 'antillean', 'soca', 'reggae', 'dancehall'],
    'europe': ['european', 'balkan', 'nordic', 'scandinavian', 'slavic', 'oktoberfest', 'christkindlmarkt',
               'baltic'],
}
for _reg, _words in _REGION_WORDS.items():
    for _w in _words:
        _WORD_REGIONS.setdefault(_w, set()).add(_reg)

# Phrases that contain a culture word but mean something else (the app's NOT_COMMUNITY, plus a few
# US-specific ones). They are blanked out before matching, so the rest of the text still counts.
_NOT = re.compile(_CW['NOT_COMMUNITY'] + r'|african[- ]american|black history|indian (river|creek|hill|springs?)'
                  r'|turkey (dinner|bowl)|thai (tea|food)|chinese (food|takeout)|spanish (club|class|table|conversation)'
                  r'|mexican (food|restaurant)|french (toast|horn)|pan-?hellenic|dominican (university|college|sisters|priory)|panama city|guinea pig|turkey (sandwich|day)|german shepherd|swiss cheese|danish pastr|china (doll|plate)', re.I)
RELIGIOUS = re.compile(_CW['RELIGIOUS'], re.I)

_esc = sorted((re.escape(w) for w in _WORD_REGIONS), key=len, reverse=True)
_WORD_RE = re.compile(r'(?<![a-zà-ɏ])(' + '|'.join(_esc) + r')(?![a-zà-ɏ])', re.I)

INTL_RE = re.compile(
    r'\binternational (students?|scholars?|student|center|centre|office|programs?|community|coffee|hour|night|'
    r'festival|fest|week|education|lounge|tea|cafe|café|dinner|potluck|friends|club|society|association|ambassadors?)\b'
    r'|\b(ISSS|OISS|ISSO|ISS|OIE|ISO|OIA|OISA)\b|\bnewcomers?\b|\bimmigra(nt|nts|tion)\b|\brefugees?\b|\bvisa\b|'
    r'\bF-1\b|\bJ-1\b|\bOPT\b|\bCPT\b|\bH-1B\b|\bglobal (cafe|café|lounge|community|friends|ambassadors?)\b|'
    r'\b(world|cultural) (festival|fest|night|showcase|fair|cafe|café)\b|\bcross[- ]cultural\b|\bmulticultural\b|'
    r'\blanguage exchange\b|\bconversation partners?\b|\bEnglish conversation\b|\bESL\b|\bgreen card\b|\bcitizenship\b|'
    r'\bdiaspora\b|\bfirst[- ]generation immigrants?\b', re.I)

TAG_RULES = [
    ('international', INTL_RE),
    ('cultural', re.compile(r'\bcultur(e|al|es)\b|\bheritage\b|\bdiaspora\b|\bmulticultural\b|\bfolk(lore|lórico|lorico)?\b|'
                            r'\btraditional\b|\bcelebrat(e|ion)\b|\bnew year\b|\bfestival\b', re.I)),
    ('language-exchange', re.compile(r'language exchange|conversation (table|hour|partners?|club|circle|group)|'
                                     r'\btandem\b|\bESL\b|English conversation|language (cafe|café|table|meetup)', re.I)),
    ('social', re.compile(r'\bsocial\b|\bmixer\b|game night|hang ?out|\bmeet[- ]?up\b|\bparty\b|\bpotluck\b|'
                          r'\bkaraoke\b|\btrivia\b|\bgala\b|\bformal\b|\bbingo\b|movie night|\bfriendsgiving\b', re.I)),
    ('career', re.compile(r'\bcareers?\b|\bresumes?\b|\brésumés?\b|\binterview(s|ing)?\b|\bjobs?\b|\binternships?\b|'
                          r'\brecruit(ing|ment|er)?\b|\bemployers?\b|\blinkedin\b|professional development|\bhiring\b', re.I)),
    ('networking', re.compile(r'\bnetwork(ing)?\b|\bmixer\b|meet the|\bcoffee chat\b|\bfounders?\b|\bstartups?\b', re.I)),
    ('food', re.compile(r'\bfood\b|\bdinner\b|\blunch\b|\bbreakfast\b|\bbrunch\b|\bpotluck\b|\bpizza\b|\bsnacks?\b|'
                        r'\bcook(ing)?\b|\btasting\b|\bfeast\b|\bboba\b|\bdumplings?\b|\bbbq\b|\brefreshments\b|'
                        r'\bthanksgiving\b|\bfriendsgiving\b|\bbake\b', re.I)),
    ('arts', re.compile(r'\barts?\b|\bexhibit(ion)?\b|\bgallery\b|\bfilms?\b|\bmovie\b|\bscreening\b|\btheat(er|re)\b|'
                        r'\bdance\b|\bdancing\b|\bpoetry\b|\bcrafts?\b|\bpainting\b|\bmuseum\b|\bcomedy\b|\bshowcase\b|'
                        r'\bcalligraphy\b|\bphotography\b', re.I)),
    ('music', re.compile(r'\bmusic(al)?\b|\bconcert\b|\bband\b|\bchoir\b|\borchestra\b|\bjazz\b|\brecital\b|\bDJ\b|'
                         r'\bensemble\b|\bsinging\b|\bsymphony\b|\bopera\b|\bacapella\b|\ba cappella\b', re.I)),
    ('sports', re.compile(r'\bsoccer\b|\bcricket\b|\bbasketball\b|\bfootball\b|\bvolleyball\b|\btennis\b|\bbadminton\b|'
                          r'\b5k\b|\btournament\b|\bhik(e|ing)\b|\bclimbing\b|\bsports?\b|\bathletics?\b|\btable tennis\b|'
                          r'\bping pong\b|\bswim\b|\brun club\b|\bmarathon\b', re.I)),
    ('wellness', re.compile(r'\bwellness\b|\byoga\b|\bmeditation\b|\bmindful(ness)?\b|mental health|\bself[- ]care\b|'
                            r'\bfitness\b|\bwell-being\b|\bwellbeing\b|\bstress\b', re.I)),
    ('academic', re.compile(r'\blectures?\b|\bseminar\b|\bcolloquium\b|\bsymposium\b|\bworkshop\b|\bconference\b|'
                            r'\bdefen[cs]e\b|\bpanel\b|\bstudy\b|\bresearch\b|\bbook talk\b|\bkeynote\b|\bwebinar\b|'
                            r'\btalk\b|\bdissertation\b|\bthesis\b', re.I)),
    ('volunteering', re.compile(r'\bvolunteer(s|ing)?\b|community service|\bdonat(e|ion|ions)\b|\bfood drive\b|'
                                r'\bclean[- ]?up\b|\bfundraiser\b|\bcharity\b', re.I)),
    ('faith', re.compile(_CW['RELIGIOUS'] + r'|\bfaith\b|\bprayer\b|\bworship\b|\bmass\b|\binterfaith\b|\bjummah\b|\bpuja\b', re.I)),
    ('orientation', re.compile(r'\borientation\b|welcome week|\bnew students?\b|\bcheck-in\b|\barrival\b', re.I)),
]

class _Stripper(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []

    def handle_data(self, d):
        self.parts.append(d)

    def handle_starttag(self, tag, attrs):
        if tag in ('p', 'br', 'div', 'li'):
            self.parts.append(' ')


def plain(s, limit=None):
    if not s:
        return ''
    if '<' in s:
        p = _Stripper()
        try:
            p.feed(s)
            s = ''.join(p.parts)
        except Exception:
            s = re.sub(r'<[^>]+>', ' ', s)
    s = html.unescape(s)
    s = re.sub(r'\s+', ' ', s).strip()
    if limit and len(s) > limit:
        s = s[:limit - 1].rsplit(' ', 1)[0] + '…'
    return s


def regions_in(text):
    if not text:
        return set()
    text = _NOT.sub(' ', text)
    out = set()
    for m in _WORD_RE.finditer(text):
        out |= _WORD_REGIONS.get(m.group(1).lower(), set())
    return out


def culture(title, host, description, base_tags):
    """Return (regions, tags, cultural_group) the way the app's homeHit() reads events:
    host and title always count; the description counts only for cultural/international events."""
    host_regions = set() if RELIGIOUS.search(host or '') else regions_in(host)
    title_regions = regions_in(title)
    blob = ' '.join([title or '', host or '', description or ''])
    tags = set(base_tags or [])
    for name, rx in TAG_RULES:
        if rx.search(blob if name not in ('faith',) else (title or '') + ' ' + (host or '')):
            tags.add(name)
    cultural_group = bool(host_regions) or bool(host and re.search(r'cultur|heritage|diaspora|international|'
                                                                   r'multicultural', host, re.I))
    regions = host_regions | title_regions
    religious = bool(RELIGIOUS.search((host or '') + ' ' + (title or '')))
    if (cultural_group or 'cultural' in tags or 'international' in tags) and not religious:
        regions |= regions_in((description or '')[:400])
    if regions:
        tags.add('cultural')
    if host and INTL_RE.search(host):
        tags.add('international')
    return sorted(regions), sorted(tags), cultural_group


def now_utc():
    return datetime.now(timezone.utc)


def parse_iso(s):
    if not s:
        return None
    s = s.strip().replace('Z', '+00:00')
    s = re.sub(r'(\.\d{6})\d+', r'\1', s)  # .NET 7-digit fractions
    try:
        d = datetime.fromisoformat(s)
    except ValueError:
        return None
    return d


def iso(d, tz=None):
    if d is None:
        return None
    if d.tzinfo is None and tz:
        d = d.replace(tzinfo=ZoneInfo(tz))
    elif tz:
        d = d.astimezone(ZoneInfo(tz))
    return d.replace(microsecond=0).isoformat()


def make_id(*parts):
    return hashlib.sha1('|'.join(str(p) for p in parts).encode('utf-8')).hexdigest()[:16]


CANCEL_RE = re.compile(r'\b(cancel+ed|postponed)\b', re.I)


def build(source, source_name, city, title, start, end=None, all_day=False, venue='', host='', url='',
          description='', free=None, online=False, base_tags=None, school='', uid=None, tz=None,
          status=None, private=False):
    """Make one normalized event dict, or None if it must be dropped."""
    title = plain(title)
    if not title or not start or private:
        return None
    if status and re.search(r'cancel|deleted|draft|private', str(status), re.I):
        return None
    if CANCEL_RE.search(title):
        return None
    if online and not city:
        return None
    sd = start if isinstance(start, datetime) else parse_iso(start)
    ed = end if isinstance(end, datetime) or end is None else parse_iso(end)
    if sd is None:
        return None
    if sd.tzinfo is None:
        sd = sd.replace(tzinfo=ZoneInfo(tz or 'UTC'))
    if ed is not None and ed.tzinfo is None:
        ed = ed.replace(tzinfo=ZoneInfo(tz or 'UTC'))
    now = now_utc()
    last = ed or (sd + timedelta(days=1) if all_day else sd)
    if last < now or sd > now + timedelta(days=WINDOW_DAYS):
        return None
    desc = plain(description, 400)
    host = plain(host)
    regions, tags, cgroup = culture(title, host, desc, base_tags)
    return {
        'id': make_id(source, uid or url or title, sd.isoformat()),
        'title': title,
        'start': iso(sd, tz),
        'end': iso(ed, tz) if ed else None,
        'all_day': bool(all_day),
        'city': city,
        'venue': plain(venue),
        'host': host,
        'url': url or '',
        'source': source,
        'source_name': source_name,
        'description': desc,
        'free': free if free in (True, False) else None,
        'online': bool(online),
        'tags': tags,
        'regions': regions,
        'cultural_group': cgroup,
        'school': school or '',
    }


SOURCE_PRIORITY = ['Campus Engage', 'Localist', 'iCal', 'Luma', 'Eventbrite', 'Meetup', 'Web']   # Web = Crawl4AI local boards (Dec 17, 2026)


def norm_title(t):
    return re.sub(r'[^a-z0-9]+', '', (t or '').lower())


def dedupe(events):
    seen = {}
    for e in sorted(events, key=lambda e: SOURCE_PRIORITY.index(e['source']) if e['source'] in SOURCE_PRIORITY else len(SOURCE_PRIORITY)):
        key = (norm_title(e['title']), e['start'][:10], e['city'])
        if key in seen:
            k = seen[key]
            # fill gaps from the duplicate
            for f in ('venue', 'host', 'description'):
                if not k[f] and e[f]:
                    k[f] = e[f]
            if k['free'] is None and e['free'] is not None:
                k['free'] = e['free']
            for f in ('cid', 'topics', 'price', 'loc', 'addr', 'via'):   # canonical fields from a crawled copy
                if f in e and f not in k:
                    k[f] = e[f]
            continue
        seen[key] = e
    return sorted(seen.values(), key=lambda e: (e['start'], e['title']))
