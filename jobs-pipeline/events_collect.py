#!/usr/bin/env python3
"""Caravan events collector.

Builds events.json (upcoming events, next 45 days, near 10 universities) and report.json
from PUBLIC pages only, honoring each host's robots.txt (wildcard-aware matcher below).

Sources, in priority order (earlier sources win on dedupe):
  1. Official university calendars (Localist JSON API, LiveWhale JSON API, Drupal/HTML pages)
  2. Eventbrite public city "browse" pages (JSON-LD ItemList + the page's own server data for times)
  3. Meetup public topic pages under /find/<city>/<topic>/ (__NEXT_DATA__ Apollo state)
  4. Partiful: only links that appear inside official calendar events (partiful.com itself is never fetched)

Run: python3 collect.py        (stdlib + bs4; raw responses cached 6 h under ./cache/)
"""
import datetime as dt
import hashlib
import html
import json
import os
import re
import ssl
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from zoneinfo import ZoneInfo

from bs4 import BeautifulSoup

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, 'cache')
CA = '/home/claude/kb/majors/schools/_h/ca.pem'
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36')
CACHE_TTL = 6 * 3600
MIN_DELAY = 1.5           # seconds between requests to one host (robots Crawl-delay wins if larger)
TIMEOUT = 30
WINDOW_DAYS = 45

NOW = dt.datetime.now(dt.timezone.utc)
HORIZON = NOW + dt.timedelta(days=WINDOW_DAYS)

GT, GSU, UGA = 'Georgia Institute of Technology', 'Georgia State University', 'University of Georgia'
PENN, CMU = 'University of Pennsylvania', 'Carnegie Mellon University'
NYU, COLUMBIA = 'New York University', 'Columbia University'
UIUC, UMICH, UT = ('University of Illinois Urbana-Champaign', 'University of Michigan - Ann Arbor',
                   'University of Texas - Austin')

# metro -> (city label, timezone, schools, eventbrite slug, meetup slug, meetup topic path)
def _m(label, tz, schools, eb=None, mu=None):
    city, st = label.rsplit(', ', 1)
    c = re.sub(r'[^a-z0-9]+', '-', city.lower().replace('st. ', 'st ')).strip('-')
    eb = eb or f'{st.lower()}--{c}'
    mu = mu or f'us--{st.lower()}--{c}'
    return (label, tz, schools, eb, mu, mu.replace('--', '/'))
ET, CT, PT = 'America/New_York', 'America/Chicago', 'America/Los_Angeles'
METROS = {
    'atlanta':      _m('Atlanta, GA', ET, [GT, GSU, 'Emory University']),
    'athens':       _m('Athens, GA', ET, [UGA]),
    'philadelphia': _m('Philadelphia, PA', ET, [PENN]),
    'pittsburgh':   _m('Pittsburgh, PA', ET, [CMU]),
    'new-york':     _m('New York, NY', ET, [NYU, COLUMBIA, 'Barnard College']),
    'champaign':    _m('Champaign/Urbana, IL', CT, [UIUC], 'il--champaign', 'us--il--champaign'),
    'ann-arbor':    _m('Ann Arbor, MI', 'America/Detroit', [UMICH]),
    'austin':       _m('Austin, TX', CT, [UT]),
    'nashville':    _m('Nashville, TN', CT, ['Vanderbilt University']),
    'chapel-hill':  _m('Chapel Hill, NC', ET, ['University of North Carolina at Chapel Hill']),
    'gainesville':  _m('Gainesville, FL', ET, ['University of Florida']),
    'houston':      _m('Houston, TX', CT, ['Rice University']),
    'chicago':      _m('Chicago, IL', CT, ['University of Chicago']),
    'claremont':    _m('Claremont, CA', PT, ['Pomona College', 'Claremont McKenna College', 'Harvey Mudd College']),
    'davidson':     _m('Davidson, NC', ET, ['Davidson College']),
    'amherst':      _m('Amherst, MA', ET, ['Amherst College']),
    'state-college':_m('State College, PA', ET, ['Penn State']),
    'boston':       _m('Boston, MA', ET, ['Boston University', 'Northeastern University']),
    'cambridge':    _m('Cambridge, MA', ET, ['Harvard University', 'Massachusetts Institute of Technology']),
    'medford':      _m('Medford, MA', ET, ['Tufts University']),
    'wellesley':    _m('Wellesley, MA', ET, ['Wellesley College']),
    'providence':   _m('Providence, RI', ET, ['Brown University']),
    'pasadena':     _m('Pasadena, CA', PT, ['California Institute of Technology']),
    'ithaca':       _m('Ithaca, NY', ET, ['Cornell University']),
    'hanover':      _m('Hanover, NH', ET, ['Dartmouth College']),
    'durham':       _m('Durham, NC', ET, ['Duke University']),
    'washington':   _m('Washington, DC', ET, ['Georgetown University'], 'dc--washington', 'us--dc--washington'),
    'baltimore':    _m('Baltimore, MD', ET, ['Johns Hopkins University']),
    'middlebury':   _m('Middlebury, VT', ET, ['Middlebury College']),
    'evanston':     _m('Evanston, IL', CT, ['Northwestern University']),
    'princeton':    _m('Princeton, NJ', ET, ['Princeton University']),
    'stanford':     _m('Stanford, CA', PT, ['Stanford University'], 'ca--palo-alto', 'us--ca--palo-alto'),
    'swarthmore':   _m('Swarthmore, PA', ET, ['Swarthmore College']),
    'columbus':     _m('Columbus, OH', ET, ['The Ohio State University']),
    'berkeley':     _m('Berkeley, CA', PT, ['University of California - Berkeley']),
    'davis':        _m('Davis, CA', PT, ['University of California - Davis']),
    'los-angeles':  _m('Los Angeles, CA', PT, ['University of California, Los Angeles', 'University of Southern California']),
    'san-diego':    _m('San Diego, CA', PT, ['University of California - San Diego']),
    'seattle':      _m('Seattle, WA', PT, ['University of Washington']),
    'madison':      _m('Madison, WI', CT, ['University of Wisconsin-Madison']),
    'blacksburg':   _m('Blacksburg, VA', ET, ['Virginia Tech']),
    'st-louis':     _m('St. Louis, MO', CT, ['Washington University in St. Louis'], 'mo--st-louis', 'us--mo--saint-louis'),
    'new-haven':    _m('New Haven, CT', ET, ['Yale University']),
}
SCHOOL_METRO = {s: k for k, v in METROS.items() for s in v[2]}
# Approximate campus/city-centre coordinates per metro, used to keep Eventbrite events within EVENT_RADIUS_MILES.
METRO_LATLON = {
    'atlanta': (33.776, -84.398), 'athens': (33.948, -83.377), 'philadelphia': (39.952, -75.193),
    'pittsburgh': (40.443, -79.943), 'new-york': (40.758, -73.985), 'champaign': (40.102, -88.227),
    'ann-arbor': (42.278, -83.738), 'austin': (30.285, -97.734), 'nashville': (36.145, -86.803),
    'chapel-hill': (35.905, -79.047), 'gainesville': (29.644, -82.355), 'houston': (29.717, -95.402),
    'chicago': (41.789, -87.600), 'claremont': (34.097, -117.712), 'davidson': (35.500, -80.846),
    'amherst': (42.371, -72.517), 'state-college': (40.798, -77.860), 'boston': (42.350, -71.105),
    'cambridge': (42.374, -71.110), 'medford': (42.407, -71.120), 'wellesley': (42.294, -71.306),
    'providence': (41.827, -71.403), 'pasadena': (34.138, -118.125), 'ithaca': (42.453, -76.474),
    'hanover': (43.703, -72.289), 'durham': (36.001, -78.939), 'washington': (38.908, -77.073),
    'baltimore': (39.330, -76.620), 'middlebury': (44.009, -73.177), 'evanston': (42.056, -87.675),
    'princeton': (40.343, -74.651), 'stanford': (37.427, -122.170), 'swarthmore': (39.905, -75.354),
    'columbus': (40.007, -83.031), 'berkeley': (37.872, -122.259), 'davis': (38.538, -121.762),
    'los-angeles': (34.050, -118.330), 'san-diego': (32.880, -117.234), 'seattle': (47.655, -122.308),
    'madison': (43.076, -89.412), 'blacksburg': (37.229, -80.424), 'st-louis': (38.648, -90.305),
    'new-haven': (41.316, -72.922),
}
EVENT_RADIUS_MILES = 75


def miles_between(a, b):
    import math
    (la1, lo1), (la2, lo2) = [(math.radians(x), math.radians(y)) for x, y in (a, b)]
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 3958.8 * 2 * math.asin(math.sqrt(h))

EVENTBRITE_TOPICS = ['international-students', 'cultural', 'international', 'language-exchange',
                     'students', 'networking']
# Meetup /find/?keywords=... is robots-disallowed (Disallow: /*?keywords=*, /*&source=*, /*&location=*),
# so we use the path-only topic pages, which server-render their events. Only these topic keys
# redirect to a server-rendered /find/<city>/<topic>/ page (others render client-side via /gql, which we never call).
MEETUP_TOPICS = ['international-friends', 'expat', 'newintown']

# ---------------------------------------------------------------------------------------------
# Tag / region keyword rules (case-insensitive regex on title + description)
# ---------------------------------------------------------------------------------------------
TAG_RULES = [
    ('international', r"\binternational\b|\bglobal\b|\bforeign\b|multicultural|intercultural|cross[- ]cultural|"
                      r"\bisss\b|\bisso\b|\boie\b|\bogs\b|study abroad|exchange students?|\bf-1\b|\bj-1\b|\bvisas?\b|"
                      r"\bopt\b|\bcpt\b|\bimmigration\b|\bexpats?\b|around the world|world cup|\bdiaspora\b"),
    ('cultural', r"\bcultur(e|al|es)\b|heritage|festival|\bdiwali\b|\bholi\b|navratri|\bgarba\b|lunar new year|"
                 r"mid-autumn|moon festival|nowruz|\beid\b|ramadan|d[ií]a de (los )?muertos|day of the dead|"
                 r"\btraditional\b|\bfolk\b|tea ceremony|hanukkah|kwanzaa|\bpowwow\b|native american heritage|"
                 r"hispanic heritage|\bcelebration of\b|\bcarnival\b"),
    ('language-exchange', r"language exchange|conversation (table|hour|club|partners?|cafe|caf[eé]|group)|"
                          r"language (caf[eé]|table|practice|partners?|meetup)|\btandem\b|\besl\b|"
                          r"english conversation|polyglot|\bint'?l caf[eé]|"
                          r"(practice|learn|speak(ing)?) (your )?(spanish|french|german|italian|japanese|korean|"
                          r"mandarin|chinese|portuguese|arabic|russian|english)"),
    ('career', r"\bcareers?\b|\bjobs?\b|\bintern(ship)?s?\b|recruit|\br[eé]sum[eé]s?\b|\binterview|\bemployer|"
               r"\bhiring\b|\bopt\b|\bcpt\b|professional development|linkedin|\bcareer fair\b|job fair|"
               r"\bh-1b\b|entrepreneur"),
    ('networking', r"\bnetwork(ing)?\b|\bmixer\b|meet (and|&) greet|meet-and-greet|connect with"),
    ('social', r"\bsocial\b(?! (work|justice|science|sciences|policy|media|determinants|change|impact|psycholog\w*|mobility|security|network analysis|entrepreneurship|innovation))|\bpart(y|ies)\b|\bmixer\b|hang ?out|game night|\btrivia\b|happy hour|\bfriends?\b|"
               r"friendsgiving|\bcoffee\b|\btea\b|\bpicnic\b|potluck|halloween|karaoke|bonfire|\bmeet ?up\b|"
               r"\bbrunch\b|\bboard games?\b|\bcrawl\b|\bgathering\b|\bget[- ]together\b|tailgate|homecoming"),
    ('arts', r"\barts?\b(?! (and|&) (sciences?|humanities))(?<!state of the art)(?<!liberal arts)|\bexhibit(ion|s)?\b|\bgallery\b|\bmuseum\b|\bfilm\b|\bmovie\b|\bscreening\b|\btheat(er|re)\b|"
             r"\bcinema\b|\bcrafts?\b|\bpaint(ing)?\b|photograph|\bpoetry\b|\bdance\b|\bdancing\b|\bperformance\b|"
             r"\bcomedy\b|\bimprov\b|\bsculpture|\bdrawing\b|\bcalligraphy\b"),
    ('music', r"\bmusic(al)?\b|\bconcert\b|\bband\b|\bchoir\b|\bchorus\b|orchestra|\bjazz\b|symphony|\brecital\b|"
              r"\bdj\b|ensemble|\bopera\b|\bsinging\b|\bsongs?\b|\bk-pop\b|\bafrobeats?\b"),
    ('food', r"\bfood\b|\bdinner\b|\blunch\b|\bbreakfast\b|\bcook(ing)?\b|cuisine|\btast(e|ing)\b|potluck|"
             r"\bsnacks?\b|\bbrunch\b|\bbbq\b|barbecue|\bmeals?\b|\bchef\b|thanksgiving|\bpizza\b|\bdessert"),
    ('sports', r"\bsports?\b|\bsoccer\b|\bfootball\b|\bbasketball\b|\bvolleyball\b|\bbaseball\b|\bsoftball\b|"
               r"\btennis\b|\bfun run\b|\brunning (club|group)\b|\b5k\b|\b10k\b|\btrot\b|\bhik(e|ing)\b|\bcricket\b|game day|\btailgate|"
               r"\bathletics?\b|\bswim|\bskat(e|ing)\b|\bhockey\b|\bwrestling\b|\bgolf\b|\bclimbing\b|\bcycling\b|"
               r"\bbadminton\b|\btable tennis\b|\bping pong\b|\bpickleball\b|\bmarathon\b|\bvs\.?\b"),
    ('faith', r"\bfaith\b|\bchurch\b|\bmosque\b|\btemple\b|\bprayer\b|\bworship\b|\bbible\b|ramadan|interfaith|"
              r"spiritual|religio|chaplain|shabbat|\bmass\b|\beid\b|hillel|\bjumu|\bchristian|\bmuslim|\bjewish\b|"
              r"\bhindu\b|\bbuddhis|\bsikh\b|\bministry\b"),
    ('academic', r"\blecture\b|\bseminar\b|colloquium|symposium|\btalk\b|\bworkshop\b|\bconference\b|\bresearch\b|"
                 r"\bpanel\b|\bclass(es)?\b|\bcourse\b|\btutor|\bbook club\b|\breading\b|\bwebinar\b|\bspeaker\b|"
                 r"\bdiscussion\b|\bforum\b|\blibrary\b|\bacademic\b|\badvising\b|\bstudy\b"),
    ('wellness', r"wellness|well-being|wellbeing|mental health|\byoga\b|meditat|mindful|\bfitness\b|\bhealth\b|"
                 r"counsel|\bstress\b|self-care|\bresilien|\bthrive\b|\bsleep\b|\bnutrition\b|\btherapy dogs?\b"),
    ('volunteering', r"volunteer|day of service|\bservice project\b|community service|food drive|\bdonat(e|ion)|"
                     r"charity|clean-?up|fundrais|\bgive back\b|meal packing"),
    ('orientation', r"\borientation\b|\bwelcome (week|reception|back|event|party|session|social|dinner|picnic|lunch|breakfast|day|night|mixer)\b|new students?|first-year|\bincoming\b|move-in|"
                    r"info(rmation(al)?)? sessions?|\badmitted\b|\bprospective\b|campus tours?|open house|"
                    r"\bnewcomers?\b|new in town"),
]
TAG_RULES = [(t, re.compile(p, re.I)) for t, p in TAG_RULES]

# Phrases removed before region matching so they don't trigger false regions.
REGION_STRIP = re.compile(r"african[- ]american|american indian|indiana\b|indianapolis|indian (river|creek|hill)|"
                          r"new mexico|turkey (trot|dinner|day)|spanish moss|french (fries|toast|horn|press)|"
                          r"german chocolate|\bchina (cabinet|plate)", re.I)
REGION_RULES = [
    ('south-asia', r"\bdiwali\b|deepavali|\bholi\b|navratri|\bgarba\b|\bindian?\b|\bindia's\b|pakistan(i)?|"
                   r"bangladesh(i)?|\bnepal(i|ese)?\b|sri lank(a|an)|bollywood|\bdesi\b|\btamil\b|\btelugu\b|"
                   r"punjabi|bengali|\bhindi\b|\burdu\b|south asian?|\bbhangra\b|\bkannada\b|\bmalayal|\bgujarat"),
    ('east-asia', r"\bchin(a|ese)\b|\bkorea(n)?\b|\bjapan(ese)?\b|taiwan(ese)?|lunar new year|mid-autumn|"
                  r"moon festival|mongolia(n)?|hong kong|\bk-pop\b|east asian?|cantonese|mandarin|\bmatcha\b|"
                  r"tea ceremony|\banime\b"),
    ('southeast-asia', r"vietnam(ese)?|\bthai(land)?\b|filipin[oax]|philippine|indonesia(n)?|malaysia(n)?|"
                       r"singapore(an)?|cambodia(n)?|\bkhmer\b|\blao(s|tian)\b|myanmar|\bburm(a|ese)\b|"
                       r"southeast asian?|\bhmong\b"),
    ('middle-east', r"nowruz|norooz|persian|\biran(ian)?\b|\barab(ic|ian|s)?\b|\bturk(ish|iye|ey's)\b|t[uü]rkiye|"
                    r"\beid\b|ramadan|\bisrael(i)?\b|leban(on|ese)|\bsyria(n)?\b|\begypt(ian)?\b|middle east(ern)?|"
                    r"palestin(e|ian)|\biraq(i)?\b|\bsaudi\b|emirat|\bkurd(ish|istan)?\b|\byemen(i)?\b|\bmena\b|"
                    r"\bswana\b|afghan(istan)?"),
    ('africa', r"\bafrica(n|ns)?\b|niger(ia|ian)|\bghana(ian)?\b|\bkenya(n)?\b|ethiopia(n)?|\bsomali(a)?\b|"
               r"senegal(ese)?|\brwanda(n)?\b|uganda(n)?|tanzania(n)?|cameroon(ian)?|afrobeat|zimbabw|"
               r"\bcongo(lese)?\b|morocc(o|an)|algeria(n)?|tunisia(n)?|\bsudan(ese)?\b|eritrea|\bafro"),
    ('latin-america', r"\blatin[oaxe]s?\b|latin america(n)?|hispanic|\bmexic(o|an)\b|d[ií]a de (los )?muertos|"
                      r"day of the dead|brazil(ian)?|argentin(a|ian|e)|colombia(n)?|\bperu(vian)?\b|"
                      r"\bchile(an)?\b|venezuela(n)?|\bsalsa\b|bachata|\btango\b|ecuador(ian)?|guatemala(n)?|"
                      r"hondura(s|n)|el salvador|salvadoran|nicaragua(n)?|costa ric(a|an)|bolivia(n)?|"
                      r"urugua(y|yan)|paragua(y|yan)|\bsamba\b|cumbia|\bmariachi\b|latinx"),
    ('caribbean', r"caribbean|jamaica(n)?|\bhaiti(an)?\b|trinidad|\bcuba(n)?\b|dominican republic|"
                  r"puerto ric(o|an)|barbad(os|ian)|bahamas|\bsoca\b|\breggae\b|west indian"),
    ('europe', r"\beurope(an)?\b|\bfrench\b|\bfrance\b|\bgerman(y)?\b|\bital(y|ian)\b|\bspain\b|\bpolish\b|"
               r"\bpoland\b|\bgreek\b|\bgreece\b|\birish\b|\bireland\b|ukrain(e|ian)|\bdutch\b|swedish|"
               r"norwegian|\bdanish\b|finnish|portug(al|uese)|\bbritish\b|\bscottish\b|oktoberfest|\bczech\b|"
               r"hungar(y|ian)|romania(n)?|\bbalkan|\bserbia(n)?\b|croatia(n)?|\balban(ia|ian)\b|"
               r"\bfrancophone\b|\bbavarian\b|\bnordic\b|\bscandinavia"),
    ('north-america', r"\bcanad(a|ian)\b|native american|american indian|first nations|indigenous peoples|"
                      r"\bindigenous\b|\bquebec"),
    ('oceania', r"australia(n)?|new zealand|\bm[aā]ori\b|pacific islander|polynes|\bhawai['ʻ]?i(an)?\b|\bfiji\b|"
                r"\bsamoa(n)?\b|\btonga(n)?\b|aboriginal|oceania"),
]
REGION_RULES = [(r, re.compile(p, re.I)) for r, p in REGION_RULES]

# Eventbrite/Meetup relevance gate (they are already topic-filtered by the page they come from).
CITY_KEEP = re.compile(
    r"international|\bcultur(e|al)|\blanguage|\bstudents?\b|\bnetwork(ing)?\b|\bcommunity\b|\bexpats?\b|"
    r"\bimmigra|\bforeign|multicultural|intercultural|\bglobal\b|\bdiaspora|\bheritage\b|newcomers?|new in town", re.I)

# Official-calendar items that are not student events (internal/admin/academic logistics/classes).
ADMIN_SKIP = re.compile(
    r"\bconstruction\b|\broad closures?\b|\bclosures?\b|\boutages?\b|\bmaintenance\b|\bfaculty (meeting|senate)\b|"
    r"\bsenate meeting\b|\bstaff (meeting|council|senate)\b|\bboard of (regents|trustees|visitors)\b|"
    r"\bcouncil meeting\b|\bdeadline\b|\bdue\b|\blast day (to|for)\b|\bregistration (opens|closes|begins|ends)\b|"
    r"\bdrop/add\b|\badd/drop\b|\bwithdraw(al)?\b|\bno classes\b|\bclasses (begin|end|resume)\b|"
    r"\b(fall|spring|thanksgiving|winter) (break|recess|holiday)\b|\buniversity (closed|holiday)\b|"
    r"\boffices? closed\b|\bpayroll\b|\bbenefits (enrollment|fair|open)|\bopen enrollment\b|\bgrades? due\b|\bfinal exams?\b|"
    r"\bexam(ination)? period\b|\breading days?\b|\b(dissertation|thesis|doctoral) (defense|proposal|exam)\b|"
    r"\bdefen[cs]e:|\bprelim(inary)? exam\b|\bqualifying exam\b|\bcommencement rehearsal\b|\bpre-registration\b|"
    r"\bpriority registration\b|\btime ?sheets?\b|\bstaff training\b|\bemployee\b|\bsupervisors?\b|"
    r"\bfaculty development\b|\bfaculty (and|&) staff only\b|\bclass meeting\b|\bsection \d+\b|"
    r"\bgrade mode\b|\bcourse evaluations?\b|\bapplications? (due|close|open)\b|\bapplications? deadline\b|"
    r"\bfall break begins\b|\b(institute|university|official|state) holiday\b|\bholiday observed\b|"
    r"\bdesignated holiday\b|\bpostponed\b|\bcancel(l)?ed\b", re.I)
SPORT_WORDS = re.compile(r"\b(volleyball|basketball|football|soccer|baseball|softball|swimming|diving|track|"
                         r"cross country|tennis|golf|hockey|wrestling|rowing|lacrosse|gymnastics|equestrian|rifle)\b", re.I)
STATE_NAMES = {'GA': 'Georgia', 'PA': 'Pennsylvania', 'NY': 'New York', 'IL': 'Illinois', 'MI': 'Michigan', 'TX': 'Texas',
               'TN': 'Tennessee', 'NC': 'North Carolina', 'FL': 'Florida', 'CA': 'California', 'MA': 'Massachusetts',
               'RI': 'Rhode Island', 'NH': 'New Hampshire', 'DC': 'District of Columbia', 'MD': 'Maryland', 'VT': 'Vermont',
               'NJ': 'New Jersey', 'OH': 'Ohio', 'WA': 'Washington', 'WI': 'Wisconsin', 'VA': 'Virginia', 'MO': 'Missouri',
               'CT': 'Connecticut'}
STATE_OF = {}
for _k, _v in METROS.items():
    for _s in _v[2]:
        _st = _v[0].rsplit(', ', 1)[1]
        STATE_OF[_s] = (_st, STATE_NAMES[_st])
STAFF_AUDIENCES = re.compile(r"faculty|staff|emerit|retiree|postdoc|alumni|employees?", re.I)
STUDENT_AUDIENCES = re.compile(r"student|public|community|everyone|general|famil|visitor|youth|prospective", re.I)

LOG = []          # (level, message)
FETCH_LOG = []    # every network/cache access
REPORT = {'calendars_used': {}, 'skipped': [], 'errors': [], 'robots_blocked': []}


def log(msg, level='info'):
    LOG.append((level, msg))
    print(f'[{level}] {msg}', file=sys.stderr, flush=True)


# ---------------------------------------------------------------------------------------------
# robots.txt (wildcard-aware: '*' and '$', longest match wins, Allow wins ties)
# ---------------------------------------------------------------------------------------------
class Robots:
    def __init__(self, text):
        self.rules = []          # (is_allow, pattern)
        self.delay = None
        groups = []              # [(agents, rules)]
        in_rules = True          # True -> next user-agent line starts a new group
        for raw in (text or '').splitlines():
            line = raw.split('#', 1)[0].strip()
            if ':' not in line:
                continue
            k, v = [x.strip() for x in line.split(':', 1)]
            k = k.lower()
            if k == 'user-agent':
                if in_rules:
                    groups.append(([], []))
                    in_rules = False
                groups[-1][0].append(v.lower())
            elif k in ('allow', 'disallow', 'crawl-delay'):
                in_rules = True
                if groups:
                    groups[-1][1].append((k, v))
        for agents, rules in groups:
            if '*' in agents:
                for k, v in rules:
                    if k == 'crawl-delay':
                        try:
                            self.delay = max(self.delay or 0, float(v))
                        except ValueError:
                            pass
                    elif v:
                        self.rules.append((k == 'allow', v))

    @staticmethod
    def _rx(pat):
        end = pat.endswith('$')
        if end:
            pat = pat[:-1]
        rx = ''.join('.*' if c == '*' else re.escape(c) for c in pat)
        return re.compile('^' + rx + ('$' if end else ''))

    def allowed(self, url):
        p = urllib.parse.urlsplit(url)
        path = (p.path or '/') + (('?' + p.query) if p.query else '')
        best = None
        for allow, pat in self.rules:
            # patterns not starting with '/' or '*' are matched as if prefixed by '*' (lenient superset)
            pp = pat if pat.startswith(('/', '*')) else '*' + pat
            if self._rx(pp).match(path):
                key = (len(pat), allow)
                if best is None or key > best[0]:
                    best = (key, allow, pat)
        return (True, None) if best is None or best[1] else (False, best[2])


_ROBOTS, _LAST = {}, {}
_SSL = ssl.create_default_context(cafile=CA) if os.path.exists(CA) else ssl.create_default_context()


def _cache_path(url):
    return os.path.join(CACHE, hashlib.sha1(url.encode()).hexdigest() + '.json')


def _raw_get(url):
    """Returns (status, final_url, text). urllib first; curl (with the CA bundle) if Python TLS fails."""
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9',
                                               'Accept': 'text/html,application/json,application/xhtml+xml,*/*'})
    try:
        with urllib.request.urlopen(req, context=_SSL, timeout=TIMEOUT) as r:
            raw = r.read()
            try:
                return r.status, r.geturl(), raw.decode(r.headers.get_content_charset() or 'utf-8', 'replace')
            except LookupError:
                return r.status, r.geturl(), raw.decode('utf-8', 'replace')
    except urllib.error.HTTPError as e:
        try:
            body = e.read().decode('utf-8', 'replace') if e.fp else ''
        except Exception:
            body = ''
        return e.code, url, body
    except (ssl.SSLError, urllib.error.URLError) as e:
        if isinstance(e, urllib.error.URLError) and not isinstance(getattr(e, 'reason', None), ssl.SSLError):
            raise
        out = subprocess.run(['curl', '-sS', '-L', '--max-time', str(TIMEOUT), '--cacert', CA, '-A', UA,
                              '-w', '\n__STATUS__%{http_code} %{url_effective}', url],
                             capture_output=True, text=True)
        if out.returncode:
            raise RuntimeError(out.stderr.strip())
        body, _, tail = out.stdout.rpartition('\n__STATUS__')
        code, _, eff = tail.partition(' ')
        return int(code), eff or url, body


def _polite_wait(host):
    rb = _ROBOTS.get(host)
    gap = max(MIN_DELAY, (rb.delay if rb and rb.delay else 0))
    last = _LAST.get(host)
    if last is not None:
        wait = gap - (time.time() - last)
        if wait > 0:
            time.sleep(wait)
    _LAST[host] = time.time()


def robots_for(host):
    if host in _ROBOTS:
        return _ROBOTS[host]
    url = f'https://{host}/robots.txt'
    cp = _cache_path(url)
    text = None
    if os.path.exists(cp) and time.time() - os.path.getmtime(cp) < CACHE_TTL:
        text = json.load(open(cp))['text']
    else:
        try:
            _LAST[host] = time.time()
            st, _, body = _raw_get(url)
            text = body if st == 200 else ''
            if st in (401, 403) and 'cf-' in body.lower():
                text = None
            json.dump({'url': url, 'status': st, 'text': text, 'fetched_at': NOW.isoformat()}, open(cp, 'w'))
        except Exception as e:
            log(f'robots.txt fetch failed for {host}: {e}', 'warn')
            text = ''
    _ROBOTS[host] = Robots(text or '')
    return _ROBOTS[host]


def fetch(url):
    """Cached, robots-checked, polite GET. Returns (text, fetched_at_iso) or (None, reason)."""
    host = urllib.parse.urlsplit(url).netloc
    cp = _cache_path(url)
    if os.path.exists(cp) and time.time() - os.path.getmtime(cp) < CACHE_TTL:
        c = json.load(open(cp))
        FETCH_LOG.append({'url': url, 'status': c['status'], 'cache': True})
        if c['status'] == 200:
            return c['text'], c['fetched_at']
        return None, f"HTTP {c['status']} (cached)"
    rb = robots_for(host)
    ok, rule = rb.allowed(url)
    if not ok:
        REPORT['robots_blocked'].append({'url': url, 'rule': rule})
        log(f'robots.txt disallows {url} ({rule}); not fetched', 'warn')
        return None, f'robots.txt Disallow: {rule}'
    last_err = None
    for attempt in range(2):
        _polite_wait(host)
        try:
            st, final, body = _raw_get(url)
        except Exception as e:
            last_err = f'{type(e).__name__}: {e}'
            continue
        if final != url:
            fh = urllib.parse.urlsplit(final).netloc
            ok2, rule2 = robots_for(fh).allowed(final)
            if not ok2:
                REPORT['robots_blocked'].append({'url': final, 'rule': rule2, 'redirected_from': url})
                return None, f'redirect target disallowed by robots: {rule2}'
        if st >= 500 and attempt == 0:
            last_err = f'HTTP {st}'
            continue
        cf = st in (403, 503) and ('challenges.cloudflare.com' in body or 'Just a moment' in body)
        fetched_at = dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
        json.dump({'url': url, 'final': final, 'status': st, 'text': body if st == 200 else '',
                   'fetched_at': fetched_at, 'cloudflare': cf}, open(cp, 'w'))
        FETCH_LOG.append({'url': url, 'status': st, 'cache': False})
        if st == 200:
            return body, fetched_at
        return None, ('Cloudflare challenge' if cf else f'HTTP {st}')
    FETCH_LOG.append({'url': url, 'status': None, 'error': last_err})
    return None, last_err


# ---------------------------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------------------------
def text_of(h):
    if h is None or h == '':
        return ''
    h = str(h)
    if '<' in h or '&' in h:
        s = BeautifulSoup(h, 'html.parser')
        for x in s.select('script,style'):
            x.decompose()
        h = s.get_text(' ')
    return re.sub(r'\s+', ' ', html.unescape(h)).strip()


def short(t, n=300):
    t = (t or '').strip()
    if len(t) <= n:
        return t or None
    cut = t[:n - 1]
    if ' ' in cut:
        cut = cut.rsplit(' ', 1)[0]
    return cut.rstrip(' ,;:.-–') + '…'


def links_in(h):
    if not h:
        return []
    return re.findall(r'https?://[^\s"\'<>)]+', html.unescape(h))


CLOCK = re.compile(r'(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\.?|\b(noon|midnight)\b', re.I)


def parse_clock(s, default_ampm=None):
    """'4:00 pm' / '10 a.m.' / 'noon' / '1:30' (with default_ampm) -> (h, m) or None."""
    s = (s or '').strip()
    m = CLOCK.search(s)
    if m:
        if m.group(4):
            return (12, 0) if m.group(4).lower() == 'noon' else (0, 0)
        h, mi, ap = int(m.group(1)), int(m.group(2) or 0), m.group(3).lower()
    else:
        m2 = re.match(r'^(\d{1,2})(?::(\d{2}))?$', s)
        if not m2 or not default_ampm:
            return None
        h, mi, ap = int(m2.group(1)), int(m2.group(2) or 0), default_ampm
    if h > 12 or mi > 59:
        return None
    if ap == 'p' and h != 12:
        h += 12
    if ap == 'a' and h == 12:
        h = 0
    return h, mi


def parse_range(s):
    """'1:30 - 3:30 pm', '9 a.m.-6:30 p.m.', 'noon-5 p.m.', '4:00 pm' -> ((h,m)|None, (h,m)|None, all_day)"""
    s = (s or '').replace('–', '-').replace('—', '-')
    if re.search(r'all[- ]day', s, re.I):
        return None, None, True
    m = re.search(r'((?:\d{1,2}(?::\d{2})?\s*(?:[ap]\.?\s*m\.?)?)|noon|midnight)\s*-\s*'
                  r'((?:\d{1,2}(?::\d{2})?\s*[ap]\.?\s*m\.?)|noon|midnight)', s, re.I)
    if m:
        end = parse_clock(m.group(2))
        st = parse_clock(m.group(1))
        if st is None and end is not None:
            ap = 'p' if end[0] >= 12 else 'a'
            st = parse_clock(m.group(1).strip(), ap)
            if st and end and st > end and ap == 'p':
                st = parse_clock(m.group(1).strip(), 'a')
        return st, end, False
    st = parse_clock(s)
    return st, None, False


def iso(d):
    return d.isoformat(timespec='seconds') if d else None


def local_dt(date, hm, tz):
    h, m = hm if hm else (0, 0)
    return dt.datetime(date.year, date.month, date.day, h, m, tzinfo=ZoneInfo(tz))


def parse_iso(s):
    if not s:
        return None
    try:
        d = dt.datetime.fromisoformat(s.replace('Z', '+00:00'))
    except ValueError:
        return None
    return d


def classify(text):
    tags = [t for t, rx in TAG_RULES if rx.search(text)]
    rt = REGION_STRIP.sub(' ', text)
    regions = [r for r, rx in REGION_RULES if rx.search(rt)]
    return tags, regions


def in_window(start, end):
    if not start:
        return False
    if start.tzinfo is None:
        return False
    last = end if end and end > start else start
    if start > HORIZON:
        return False
    # all-day / undated-end events that started earlier today are still "upcoming"
    if last < NOW and not (end is None and start.date() >= NOW.astimezone(start.tzinfo).date()):
        return False
    # long-running items that began well before today (e.g. semester-long exhibits) are not "upcoming events"
    if start < NOW - dt.timedelta(days=1):
        return False
    return True


def make(title, start, end, all_day, venue, city, schools, source, source_name, url, desc, online, free,
         fetched_at, extra_text=''):
    title = text_of(title)
    desc_t = text_of(desc)
    tags, regions = classify(f'{title} {desc_t} {extra_text}')
    return {
        'id': hashlib.sha1(url.encode()).hexdigest()[:16],
        'title': title,
        'start': iso(start),
        'end': iso(end) if end and end > start else None,
        'all_day': bool(all_day),
        'venue': (text_of(venue) or None) if venue else None,
        'city': city,
        'schools': schools,
        'source': source,
        'source_name': source_name,
        'url': url,
        'description': short(desc_t),
        'online': bool(online),
        'free': free,
        'tags': tags,
        'regions': regions,
        'fetched_at': fetched_at,
        '_start_dt': start,
        '_end_dt': end,
        '_raw_links': [],
    }


def official_skip(title, desc, audiences=(), athletics=False):
    """Reason string if an official-calendar event is internal/admin/class/away game, else None."""
    t = text_of(title)
    if ADMIN_SKIP.search(t):
        return 'admin/staff/deadline/class item'
    auds = [a for a in audiences if a]
    if auds and not any(STUDENT_AUDIENCES.search(a) for a in auds) and all(STAFF_AUDIENCES.search(a) for a in auds):
        return 'audience is faculty/staff/alumni only'
    athletics = athletics or bool(SPORT_WORDS.search(t))
    if athletics and re.search(r'\s(at|@)\s', t) and not re.search(r'\bvs\.?\s', t, re.I):
        return 'away athletics game'
    return None


STATS = {}


def bump(key, field, n=1):
    STATS.setdefault(key, {}).setdefault(field, 0)
    STATS[key][field] += n


# ---------------------------------------------------------------------------------------------
# 1b. Campus Labs Engage public event feeds (events.rss). robots.txt on these hosts disallows
#     /engage/api/ only; the RSS feed is the platform's own public export of public events.
# ---------------------------------------------------------------------------------------------
ENGAGE = [  # (school, Engage base URL, city, short label) — each school's public events.rss feed
    (GT, 'https://gatech.campuslabs.com/engage', 'Atlanta, GA', 'Georgia Tech'),
    (UGA, 'https://uga.campuslabs.com/engage', 'Athens, GA', 'UGA'),
    (GSU, 'https://gsu.campuslabs.com/engage', 'Atlanta, GA', 'Georgia State'),
    (UT, 'https://utexas.campuslabs.com/engage', 'Austin, TX', 'UT Austin'),
    (NYU, 'https://engage.nyu.edu', 'New York, NY', 'NYU'),
    (UMICH, 'https://maizepages.umich.edu', 'Ann Arbor, MI', 'Michigan'),
    ('Vanderbilt University', 'https://anchorlink.vanderbilt.edu', 'Nashville, TN', 'Vanderbilt'),
    ('University of North Carolina at Chapel Hill', 'https://heellife.unc.edu', 'Chapel Hill, NC', 'UNC'),
    ('University of Florida', 'https://ufl.campuslabs.com/engage', 'Gainesville, FL', 'UF'),
    ('Rice University', 'https://owlnest.rice.edu', 'Houston, TX', 'Rice'),
    ('University of Chicago', 'https://blueprint.uchicago.edu', 'Chicago, IL', 'UChicago'),
    ('Pomona College', 'https://pomona.campuslabs.com/engage', 'Claremont, CA', 'Claremont Colleges'),
    ('Davidson College', 'https://davidson.campuslabs.com/engage', 'Davidson, NC', 'Davidson'),
    ('Amherst College', 'https://amherst.campuslabs.com/engage', 'Amherst, MA', 'Amherst'),
    ('Barnard College', 'https://barnard.campuslabs.com/engage', 'New York, NY', 'Barnard'),
    ('Penn State', 'https://psu.campuslabs.com/engage', 'State College, PA', 'Penn State'),
]
# One Engage site can serve several colleges: the Claremont Colleges share engage.claremont.edu, so
# Pomona's feed (same site) is also listed for Claremont McKenna and Harvey Mudd.
ENGAGE_ALSO = {'Pomona College': ['Claremont McKenna College', 'Harvey Mudd College']}
ENGAGE_CAT_NAMES = {'ThoughtfulLearning': 'Thoughtful Learning', 'CommunityService': 'Community Service',
                    'GroupBusiness': 'Group Business', 'Spirituality': 'Spirituality'}
ENGAGE_CAT_TAGS = [(r'cultural|international', 'cultural'), (r'social|spirit', 'social'), (r'arts|entertainment', 'arts'),
                   (r'career', 'career'), (r'service|volunteer|philanthrop', 'volunteering'), (r'spiritual|interfaith', 'faith'),
                   (r'health|wellness', 'wellness'), (r'academic|lecture|learning', 'academic'), (r'athletic|sport|recreation', 'sports')]
CULTURE_HOST = re.compile(
    r"cultur|multicultur|international|african american|\bblack (student|graduate|professionals?)|heritage|diaspora|\bdesi\b|\bhindu\b|\bsikh\b|\bjain\b|\bmuslim\b|\bislamic\b|"
    r"\bjewish\b|\bhillel\b|chabad|\bbuddhis|\bisraeli\b|\bnative\b|indigenous|asian|\bafrican\b|black student|"
    r"caribbean|\blatin|hispanic|chican|\bmexican|\bpasa\b|\bvsa\b|\bksa\b|\bcsa\b|\bjsa\b|\btsa\b|\bisa\b|\bmsa\b|"
    r"bhangra|\braas\b|garba|\bk-?pop\b|lion dance|"
    r"\bindia|\bpakistan|bangladesh|nepal|sri lank|\btamil|telugu|bengal|punjab|gujarat|marath|kannada|malayal|"
    r"chinese|taiwan|korean|japan|vietnam|filipin|philippine|thai\b|indonesia|malaysia|singapore|hong kong|"
    r"persian|iranian|\barab|turkish|lebanese|egypt|nigeria|ghana|ethiopia|kenya|somali|eritrea|"
    r"brazil|colombia|venezuel|puerto ric|dominican|haiti|jamaica|trinidad|cuban|"
    r"\bgreek (orthodox|cultural)|hellenic|italian|german|french|russian|ukrain|polish|armenian|european", re.I)


# Words that look regional but describe a hobby or Greek-letter life, not a cultural identity.
HOST_NOT_REGION = re.compile(r"\banime\b|\bmatcha\b|\btango\b|\bsalsa\b|\bbachata\b|greek life|panhellenic|interfraternity|\bgreek council", re.I)
# Offices and academic units are not student cultural groups (their events still get the international tag).
NOT_CULTURAL_HOST = re.compile(r"^(office|school|department|college|center|division) of\b|\boffice of\b|\bschool of\b", re.I)


def _strip_tags(h):
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', html.unescape(h or ''))).strip()


def engage():
    out = []
    for school, base, city, label in ENGAGE:
        url = base + '/events.rss'
        body, why = fetch(url)
        if not body:
            REPORT['skipped'].append({'url': url, 'reason': f'Engage RSS feed not reachable ({why})'})
            continue
        REPORT['calendars_used'].setdefault(school, []).append(url)
        items = re.findall(r'<item>(.*?)</item>', body, re.S)
        bump(school, 'engage_items', len(items))
        for it in items:
            g = lambda tag: (re.search(r'<%s(?: [^>]*)?>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?</%s>' % (tag, tag), it, re.S) or [None, None])[1]
            title, link = html.unescape(g('title') or '').strip(), (g('link') or '').strip()
            if not title or not re.match(r'https://[^/]+/(engage/)?event/\d+', link):
                continue
            desc_html = g('description') or ''
            m1 = re.search(r'class="dt-start[^"]*" datetime="([^"]+)"', desc_html)
            m2 = re.search(r'class="dt-end[^"]*" datetime="([^"]+)"', desc_html)
            start = parse_iso(m1.group(1)) if m1 else None
            end = parse_iso(m2.group(1)) if m2 else None
            if not start or not in_window(start, end):
                bump(school, 'engage_out_of_window'); continue
            pdesc = re.search(r'class="p-description description">(.*?)</div>', desc_html, re.S)
            desc = _strip_tags(pdesc.group(1)) if pdesc else ''
            loc = html.unescape(g('location') or '').strip() or None
            host = html.unescape(g('host') or '').strip() or None
            cats_raw = [html.unescape(c).strip() for c in re.findall(r'<category>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?</category>', it)]
            cats = []
            for c in cats_raw:
                c = ENGAGE_CAT_NAMES.get(c, c)
                if c and c not in cats: cats.append(c)
            online = bool(loc and re.search(r'\b(zoom|teams|online|virtual|webex)\b', loc, re.I))
            r = make(title, start, end, False, loc, city, [school] + ENGAGE_ALSO.get(school, []), 'Student orgs (Engage)',
                     f'{label} student organizations', link, desc, online, None,
                     NOW.isoformat(timespec='seconds'), extra_text=' '.join(cats))
            for rx, tg in ENGAGE_CAT_TAGS:
                if any(re.search(rx, c, re.I) for c in cats) and tg not in r['tags']:
                    r['tags'].append(tg)
            hclean = HOST_NOT_REGION.sub(' ', REGION_STRIP.sub(' ', host or ''))
            hreg = [rg for rg, rx in REGION_RULES if rx.search(hclean)]
            is_group = bool(host and (CULTURE_HOST.search(host) or hreg) and not NOT_CULTURAL_HOST.search(host))
            cultural = is_group or ('Cultural' in cats)
            if cultural and 'cultural' not in r['tags']:
                r['tags'].append('cultural')
            for rg in hreg:
                if rg not in r['regions']: r['regions'].append(rg)
            r['host'] = host
            r['event_types'] = cats
            r['cultural_group'] = is_group
            r['group_regions'] = hreg
            out.append(r)
        bump(school, 'engage_kept', sum(1 for x in out if x['schools'][0] == school))
    return out

# ---------------------------------------------------------------------------------------------
# 1. Official university calendars
# ---------------------------------------------------------------------------------------------
def localist(school, base):
    """Localist API v2. Each result = one instance in the requested window."""
    metro = METROS[SCHOOL_METRO[school]]
    name = f'{school} calendar'
    out, page, pages = [], 1, 1
    used = f'{base}/api/2/events?days={WINDOW_DAYS}&pp=100&page=N'
    while page <= pages and page <= 40:
        url = f'{base}/api/2/events?days={WINDOW_DAYS}&pp=100&page={page}'
        body, fa = fetch(url)
        if body is None:
            REPORT['errors'].append({'source': name, 'url': url, 'error': fa})
            break
        d = json.loads(body)
        pages = d.get('page', {}).get('total', 1)
        for wrap in d.get('events', []):
            e = wrap['event']
            bump(name, 'raw')
            inst = (e.get('event_instances') or [{}])[0].get('event_instance', {})
            start, end = parse_iso(inst.get('start')), parse_iso(inst.get('end'))
            if not in_window(start, end):
                bump(name, 'out_of_window'); continue
            filters = e.get('filters') or {}
            auds = [x['name'] for k, v in filters.items() if 'audience' in k for x in v]
            types = [x['name'] for k, v in filters.items() if 'audience' not in k for x in v]
            athletics = any('athlet' in k for k in filters) or any('athlet' in t.lower() for t in types)
            why = official_skip(e['title'], e.get('description_text'), auds, athletics)
            if why:
                bump(name, 'skipped: ' + why); continue
            gstate = ((e.get('geo') or {}).get('state') or '').strip()
            if gstate and gstate.upper() not in STATE_OF[school] and gstate.title() not in STATE_OF[school]:
                bump(name, 'skipped: located outside the school\'s state'); continue
            if re.match(r"^[\w .'&-]{2,40} Chapter:", e['title']):
                bump(name, 'skipped: alumni chapter event'); continue
            if e.get('status') and e['status'] != 'live':
                bump(name, 'skipped: not live'); continue
            venue = ', '.join(x for x in [e.get('room_number'), e.get('location_name')] if x) or None
            exp = (e.get('experience') or '').lower()
            free = True if e.get('free') else (False if e.get('ticket_cost') and re.search(r'\$\s*[1-9]', e['ticket_cost']) else None)
            r = make(e['title'], start, end, inst.get('all_day'), venue, metro[0], [school], 'University calendar',
                     name, e['localist_url'], e.get('description_text') or e.get('description'),
                     exp in ('virtual', 'hybrid'), free, fa, extra_text=' '.join(types))
            r['_raw_links'] = links_in(e.get('description')) + [e.get('url') or '', e.get('ticket_url') or '']
            out.append(r)
        page += 1
    REPORT['calendars_used'].setdefault(school, []).append({'name': name, 'url': used, 'type': 'Localist JSON API'})
    return out


def livewhale(school, base, label, v2=False):
    """LiveWhale JSON API with a start/end window (v2: /live/json/v2/... paged with ?page=N)."""
    metro = METROS[SCHOOL_METRO[school]]
    name = f'{school} calendar'
    s = NOW.astimezone(ZoneInfo(metro[1])).date()
    e_ = (NOW + dt.timedelta(days=WINDOW_DAYS)).astimezone(ZoneInfo(metro[1])).date()
    first = (f'{base}/live/json/events/start_date/{s}/end_date/{e_}/response_fields/'
             f'location,summary,description,tags,group_title,event_types,registration/paginate/100')
    if v2:
        first = f'{base}/live/json/v2/events/start_date/{s}/end_date/{e_}/response_fields/location,summary,group_title,event_types'
    page_no = 1
    REPORT['calendars_used'].setdefault(school, []).append({'name': label, 'url': first, 'type': 'LiveWhale JSON API'})
    out, url, n = [], first, 0
    while url and n < 40:
        n += 1
        body, fa = fetch(url)
        if body is None:
            REPORT['errors'].append({'source': name, 'url': url, 'error': fa})
            break
        d = json.loads(body)
        for e in d.get('data', []):
            bump(name, 'raw')
            tz = e.get('timezone') or ''
            if not tz.startswith('America/'):
                bump(name, 'skipped: overseas campus event'); continue
            ev_url = html.unescape(e.get('url') or '')
            host = urllib.parse.urlsplit(ev_url).netloc
            if 'engage.' in host or 'campusgroups' in host or 'presence.io' in host:
                bump(name, 'skipped: Campus Labs Engage listing'); continue
            start, end = parse_iso(e.get('date_iso')), parse_iso(e.get('date2_iso'))
            if not in_window(start, end):
                bump(name, 'out_of_window'); continue
            if e.get('is_canceled'):
                bump(name, 'skipped: canceled'); continue
            auds = e.get('event_types_audience') or []
            types = [html.unescape(x) for x in (e.get('event_types') or [])]
            athletics = 'athlet' in (e.get('group_title') or '').lower() or any('athlet' in t.lower() for t in types)
            why = official_skip(e['title'], e.get('summary'), auds, athletics)
            if why:
                bump(name, 'skipped: ' + why); continue
            if not ev_url:
                bump(name, 'skipped: no url'); continue
            desc = e.get('summary') or e.get('description')
            cost = text_of(e.get('cost') or '')
            free = True if re.search(r'\bfree\b', cost, re.I) else (False if re.search(r'\$\s*[1-9]', cost) else None)
            venue = e.get('location') or e.get('location_title')
            online = bool(e.get('is_online')) or (venue or '').strip().lower() in ('online', 'virtual', 'zoom')
            r = make(e['title'], start, end, e.get('is_all_day'), venue, metro[0], [school], 'University calendar',
                     name, ev_url, desc, online, free, fa,
                     extra_text=' '.join(types) + ' ' + text_of(e.get('group_title') or ''))
            r['_raw_links'] = links_in(e.get('description')) + links_in(e.get('summary')) + [ev_url]
            out.append(r)
        url = (d.get('links') or {}).get('next')
        if v2 and not url:
            tp = (d.get('meta') or {}).get('total_pages') or 1
            page_no += 1
            url = f'{first}?page={page_no}' if page_no <= tp else None
    return out


def gatech():
    """calendar.gatech.edu month view: FullCalendar options embedded in drupal-settings JSON.
    (The site's /taxonomy/term/N/feed RSS feeds carry no event dates, and some return PHP errors.)"""
    school, metro = GT, METROS['atlanta']
    name = f'{school} calendar'
    out = []
    url = 'https://calendar.gatech.edu/events/month'
    REPORT['calendars_used'].setdefault(school, []).append(
        {'name': 'Georgia Tech Campus Calendar (month view, embedded FullCalendar JSON)', 'url': url, 'type': 'HTML + embedded JSON'})
    body, fa = fetch(url)
    if body is None:
        REPORT['errors'].append({'source': name, 'url': url, 'error': fa})
        return out
    s = BeautifulSoup(body, 'html.parser')
    tag = s.find('script', attrs={'data-drupal-selector': 'drupal-settings-json'})
    settings = json.loads(tag.string)
    opts = json.loads(settings['fullCalendarView'][0]['calendar_options'])
    tz = opts.get('timeZone') or 'America/New_York'
    for e in opts.get('events', []):
        bump(name, 'raw')
        card = BeautifulSoup(e.get('title') or '', 'html.parser')
        title = card.find('h3').get_text(' ', strip=True) if card.find('h3') else text_of(e.get('title'))
        summ = card.select_one('.border-bottom p')
        desc = summ.get_text(' ', strip=True) if summ else ''
        times = [t.get_text(' ', strip=True) for t in card.find_all('time')]
        loc_div = None
        for div in card.select('div.small'):
            if div.find('i', class_='fa-map-marker'):
                loc_div = div
        venue = loc_div.get_text(' ', strip=True) if loc_div else None
        cats = [c.get_text(' ', strip=True) for c in card.select('.event-categories')]
        st_raw = e.get('start')
        if not st_raw:
            continue
        sd = dt.datetime.fromisoformat(st_raw)
        all_day = bool(e.get('allDay')) or any(t.lower() == 'all day' for t in times)
        start = sd.replace(tzinfo=ZoneInfo(tz))
        end = None
        if e.get('end'):
            end = dt.datetime.fromisoformat(e['end']).replace(tzinfo=ZoneInfo(tz))
        else:
            rng = [t for t in times if '-' in t or '–' in t]
            if rng:
                _, eh, _ = parse_range(rng[-1])
                if eh:
                    end = local_dt(sd.date(), eh, tz)
        if not in_window(start, end):
            bump(name, 'out_of_window'); continue
        athletics = any('sport' in c.lower() for c in cats)
        why = official_skip(title, desc, (), athletics)
        if why:
            bump(name, 'skipped: ' + why); continue
        ev_url = urllib.parse.urljoin('https://calendar.gatech.edu/', e.get('url') or '')
        if not e.get('url'):
            bump(name, 'skipped: no url'); continue
        free = True if any(c.lower() == 'free' for c in cats) else None
        online = bool(venue and re.search(r'\b(online|virtual|zoom|teams|webinar)\b', venue, re.I))
        r = make(title, start, end, all_day, venue, metro[0], [school], 'University calendar', name, ev_url, desc,
                 online, free, fa, extra_text=' '.join(cats))
        r['_raw_links'] = links_in(e.get('des') or '')
        out.append(r)
    return out


def _illinois_list(cal_id, cal_label, with_details=False):
    school, metro = UIUC, METROS['champaign']
    name = f'{school} calendar'
    tz = metro[1]
    sdate = NOW.astimezone(ZoneInfo(tz)).date()
    edate = (NOW + dt.timedelta(days=WINDOW_DAYS)).astimezone(ZoneInfo(tz)).date()
    url = (f'https://calendars.illinois.edu/list/{cal_id}?startDate={sdate:%m/%d/%Y}&endDate={edate:%m/%d/%Y}')
    REPORT['calendars_used'].setdefault(school, []).append({'name': cal_label, 'url': url, 'type': 'server-rendered HTML list'})
    body, fa = fetch(url)
    out = []
    if body is None:
        REPORT['errors'].append({'source': name, 'url': url, 'error': fa})
        return out
    s = BeautifulSoup(body, 'html.parser')
    for li in s.select('ul.event-entries > li'):
        bump(name, 'raw')
        h2 = li.find_previous('h2')
        a = li.select_one('h3 a')
        if not (h2 and a):
            continue
        try:
            day = dt.datetime.strptime(h2.get_text(' ', strip=True).replace('\xa0', ' '), '%A, %B %d, %Y').date()
        except ValueError:
            continue
        title = a.get_text(' ', strip=True)
        tdd = li.select_one('.entry-time dd')
        ttxt = tdd.get_text(' ', strip=True) if tdd else ''
        sh, eh, all_day = parse_range(ttxt)
        start = local_dt(day, sh, tz)
        end = local_dt(day, eh, tz) if eh else None
        all_day = all_day or sh is None
        ldd = li.select_one('.entry-location dd')
        venue = ldd.get_text(' ', strip=True) if ldd else None
        summ = li.select_one('.summary')
        desc = summ.get_text(' ', strip=True) if summ else ''
        types = [x.get_text(' ', strip=True) for x in li.select('.event-meta li')]
        if not in_window(start, end):
            bump(name, 'out_of_window'); continue
        athletics = any('athlet' in t.lower() or 'sporting' in t.lower() for t in types)
        why = official_skip(title, desc, (), athletics)
        if why:
            bump(name, 'skipped: ' + why); continue
        ev_url = urllib.parse.urljoin('https://calendars.illinois.edu/', a['href'])
        free = None
        raw_links = []
        if with_details:
            dbody, _ = fetch(ev_url)
            if dbody:
                ds = BeautifulSoup(dbody, 'html.parser')
                dd = ds.select_one('dd.ws-description')
                if dd:
                    raw_links = [x.get('href') for x in dd.find_all('a', href=True)]
                    desc = dd.get_text(' ', strip=True) or desc
                for dt_ in ds.select('dl dt'):
                    if dt_.get_text(strip=True).lower() == 'cost':
                        cost = dt_.find_next_sibling('dd').get_text(' ', strip=True)
                        free = True if re.search(r'^\s*(free|none|\$?0(\.00)?)\b', cost, re.I) else (
                            False if re.search(r'\$\s*[1-9]', cost) else None)
        online = bool(venue and re.search(r'\b(online|virtual|zoom|webinar)\b', venue, re.I)) or 'Webinar' in types
        r = make(title, start, end, all_day, venue, metro[0], [school], 'University calendar', name, ev_url, desc,
                 online, free, fa, extra_text=' '.join(types) + (' international' if cal_id == 3715 else ''))
        r['_raw_links'] = raw_links
        out.append(r)
    return out


def illinois():
    # ISSS (international office) calendar first, with detail pages for descriptions/cost; then the master calendar.
    return (_illinois_list(3715, 'Illinois ISSS (International Student and Scholar Services) calendar', True)
            + _illinois_list(7, 'Illinois General Events (master) calendar'))


ALMANAC_SKIP_SECTIONS = re.compile(r"academic calendar|children|deadline|fitness.*learning|human resources", re.I)


def almanac():
    """Penn Almanac 'AT PENN' monthly calendar (official Penn calendar of record).
    Events have no per-event pages: url = the event's own register/info link, else the month page with a
    text fragment (#:~:text=<title>) that scrolls to the entry."""
    school, metro = PENN, METROS['philadelphia']
    name = f'{school} calendar'
    tz = metro[1]
    out = []
    today = NOW.astimezone(ZoneInfo(tz)).date()
    months, d = [], today.replace(day=1)
    while d <= (NOW + dt.timedelta(days=WINDOW_DAYS)).date():
        months.append(d)
        d = (d.replace(day=28) + dt.timedelta(days=4)).replace(day=1)
    for m in months:
        url = f'https://almanac.upenn.edu/at-penn-calendar/{m:%B}-at-penn-{m.year}'.lower()
        REPORT['calendars_used'].setdefault(school, []).append(
            {'name': f'Penn Almanac AT PENN calendar ({m:%B %Y})', 'url': url, 'type': 'server-rendered HTML'})
        body, fa = fetch(url)
        if body is None:
            REPORT['errors'].append({'source': name, 'url': url, 'error': fa})
            continue
        s = BeautifulSoup(body, 'html.parser')
        page_title = s.title.get_text(' ', strip=True) if s.title else ''
        if f'{m:%B} AT PENN {m.year}'.lower() not in page_title.lower():
            # unpublished months are served as a soft 404 with the current month's calendar
            REPORT['skipped'].append({'school': school, 'source': f'Penn Almanac AT PENN {m:%B %Y}', 'url': url,
                                      'reason': f'not yet published (site returns "{page_title}")'})
            REPORT['calendars_used'][school].pop()
            continue
        for pb in s.select('div.panel-body'):
            coll = pb.parent
            hid = coll.get('aria-labelledby')
            hd = s.find(id=hid) if hid else None
            section = hd.get_text(' ', strip=True) if hd else ''
            if ALMANAC_SKIP_SECTIONS.search(section):
                continue
            day = None
            for p in pb.find_all('p'):
                b = p.find('b')
                i = p.find('i')
                txt = re.sub(r'\s+', ' ', p.get_text(' ', strip=True))
                if b and re.fullmatch(r'\d{1,2}', b.get_text(strip=True) or ''):
                    day = int(b.get_text(strip=True))
                if not i or day is None:
                    continue
                title = re.sub(r'\s+', ' ', i.get_text(' ', strip=True)).strip(' .;')
                if not title or len(title) < 4:
                    continue
                bump(name, 'raw')
                rest = txt.split(i.get_text(' ', strip=True), 1)[-1]
                parts = [x.strip(' .') for x in rest.split(';') if x.strip(' .')]
                hm = eh = None
                venue = None
                tidx = None
                for k, part in enumerate(parts):
                    if re.search(r'(\d\s*[ap]\.\s?m\b|\bnoon\b|\ball day\b|\bmidnight\b)', part, re.I) and len(part) < 40:
                        sh, e2, ad = parse_range(part)
                        hm, eh, tidx = sh, e2, k
                        break
                if tidx is not None and tidx + 1 < len(parts):
                    cand = parts[tidx + 1]
                    if not re.match(r'(register|info|join|tickets|rsvp|free|\$)', cand, re.I):
                        venue = re.sub(r'\s*\(.*$', '', cand).strip() or None
                desc = '; '.join(x for k, x in enumerate(parts) if k != tidx and not re.match(r'(register|info|join)\b', x, re.I))
                try:
                    date = dt.date(m.year, m.month, day)
                except ValueError:
                    continue
                start = local_dt(date, hm, tz)
                end = local_dt(date, eh, tz) if eh else None
                if not in_window(start, end):
                    bump(name, 'out_of_window'); continue
                why = official_skip(title, desc)
                if why:
                    bump(name, 'skipped: ' + why); continue
                links = [a['href'] for a in p.find_all('a', href=True) if a['href'].startswith('http')]
                ev_url = links[0] if links else url + '#:~:text=' + urllib.parse.quote(title[:60])
                online = bool(re.search(r'\b(zoom|webinar|online|virtual)\b', rest, re.I))
                free = True if re.search(r'\bfree\b', rest, re.I) else None
                r = make(title, start, end, hm is None, venue, metro[0], [school], 'University calendar',
                         'University of Pennsylvania calendar (Almanac AT PENN)', ev_url, desc, online, free, fa,
                         extra_text=section)
                r['_raw_links'] = links
                r['_dedupe_title_only'] = not links
                out.append(r)
    return out


def columbia():
    """Columbia College & Columbia Engineering Undergraduate Student Life events (official, server-rendered;
    entries are drawn from events.columbia.edu, which itself is behind a Cloudflare challenge)."""
    school, metro = COLUMBIA, METROS['new-york']
    name = f'{school} calendar'
    tz = metro[1]
    out = []
    today = NOW.astimezone(ZoneInfo(tz)).date()
    months, d = [], today.replace(day=1)
    while d <= (NOW + dt.timedelta(days=WINDOW_DAYS)).date():
        months.append(d)
        d = (d.replace(day=28) + dt.timedelta(days=4)).replace(day=1)
    for m in months:
        url = f'https://www.cc-seas.columbia.edu/events?date={m:%Y-%m}'
        REPORT['calendars_used'].setdefault(school, []).append(
            {'name': f'Columbia CC/SEAS Student Life events ({m:%B %Y})', 'url': url, 'type': 'server-rendered HTML'})
        body, fa = fetch(url)
        if body is None:
            REPORT['errors'].append({'source': name, 'url': url, 'error': fa})
            continue
        s = BeautifulSoup(body, 'html.parser')
        for row in s.select('li.views-row'):
            a = row.select_one('.views-field-title a')
            dsp = row.select_one('.date-display-single')
            if not (a and dsp):
                continue
            bump(name, 'raw')
            title = a.get_text(' ', strip=True)
            dtxt = dsp.get_text(' ', strip=True)
            mdate = re.search(r'([A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}, \d{4})', dtxt)
            if not mdate:
                continue
            date = dt.datetime.strptime(mdate.group(1), '%A, %B %d, %Y').date()
            st_el, en_el = row.select_one('.date-display-start'), row.select_one('.date-display-end')
            if st_el:
                sh = parse_clock(st_el.get_text(strip=True))
                eh = parse_clock(en_el.get_text(strip=True)) if en_el else None
            else:
                sh, eh, _ = parse_range(dtxt.split(' - ', 1)[-1])
            loc = row.select_one('.views-field-field-calevent-loc-name')
            venue = re.sub(r'\s+', ' ', loc.get_text(' ', strip=True)) if loc else None
            start = local_dt(date, sh, tz)
            end = local_dt(date, eh, tz) if eh else None
            if not in_window(start, end):
                bump(name, 'out_of_window'); continue
            why = official_skip(title, '')
            if why:
                bump(name, 'skipped: ' + why); continue
            ev_url = urllib.parse.urljoin('https://www.cc-seas.columbia.edu/', a['href'])
            online = bool(venue and re.match(r'(online|zoom|virtual)', venue, re.I))
            out.append(make(title, start, end, sh is None, venue, metro[0], [school], 'University calendar',
                            'Columbia University calendar (CC/SEAS Student Life)', ev_url, '', online, None, fa))
    return out


# Calendars checked and not usable (recorded in report). Each is re-probed so the report reflects this run.
BLOCKED_PROBES = [
    (UMICH, 'https://events.umich.edu/', 'University of Michigan Happening @ Michigan (events.umich.edu)'),
    (UMICH, 'https://internationalcenter.umich.edu/', 'U-M International Center'),
    (COLUMBIA, 'https://events.columbia.edu/', 'Columbia University Events Calendar (events.columbia.edu)'),
    (COLUMBIA, 'https://isso.columbia.edu/', 'Columbia ISSO (international students office)'),
    (PENN, 'https://events.upenn.edu/', 'Penn events.upenn.edu'),
    (PENN, 'https://penntoday.upenn.edu/events', 'Penn Today events'),
    (PENN, 'https://global.upenn.edu/isss', 'Penn Global / ISSS'),
    (NYU, 'https://www.nyu.edu/students/communities-and-groups/international-students.html', 'NYU OGS pages on www.nyu.edu'),
]


def probe_blocked():
    for school, url, label in BLOCKED_PROBES:
        host = urllib.parse.urlsplit(url).netloc
        cp = _cache_path(url)
        st = None
        reason = None
        if os.path.exists(cp) and time.time() - os.path.getmtime(cp) < CACHE_TTL:
            c = json.load(open(cp))
            st, cf = c['status'], c.get('cloudflare')
            reason = 'Cloudflare challenge (not bypassed)' if cf else (None if st == 200 else f'HTTP {st}')
        else:
            rb = robots_for(host)
            _polite_wait(host)
            try:
                st, final, body = _raw_get(url)
                cf = st in (403, 503) and ('challenges.cloudflare.com' in body or 'Just a moment' in body)
                json.dump({'url': url, 'status': st, 'text': '', 'fetched_at': NOW.isoformat(), 'cloudflare': cf},
                          open(cp, 'w'))
                reason = 'Cloudflare challenge (not bypassed)' if cf else (None if st == 200 else f'HTTP {st}')
            except Exception as e:
                reason = f'unreachable from collector network ({str(e)[:120]})'
        if reason:
            REPORT['skipped'].append({'school': school, 'source': label, 'url': url, 'reason': reason})


# ---------------------------------------------------------------------------------------------
# 2. Eventbrite city browse pages
# ---------------------------------------------------------------------------------------------
def _eb_server_data(body):
    i = body.find('window.__SERVER_DATA__')
    if i < 0:
        return {}
    j = body.find('=', i) + 1
    try:
        d, _ = json.JSONDecoder().raw_decode(body[j:].lstrip())
    except ValueError:
        return {}
    res = {}
    sd = (d.get('search_data') or {}).get('events') or {}
    for e in (sd.get('results') or []) + (sd.get('promoted_results') or []):
        if e.get('url'):
            res[e['url'].split('?')[0]] = e
    return res


def eventbrite():
    out = []
    for key, (city, tz, schools, eb_slug, _, _) in METROS.items():
        for topic in EVENTBRITE_TOPICS:
            url = f'https://www.eventbrite.com/d/{eb_slug}/{topic}/'
            src = f'Eventbrite {city} / {topic}'
            body, fa = fetch(url)
            if body is None:
                REPORT['errors'].append({'source': src, 'url': url, 'error': fa})
                continue
            s = BeautifulSoup(body, 'html.parser')
            sdata = _eb_server_data(body)
            items = []
            for sc in s.find_all('script', type='application/ld+json'):
                try:
                    d = json.loads(sc.string or '')
                except ValueError:
                    continue
                for obj in (d if isinstance(d, list) else [d]):
                    if isinstance(obj, dict) and obj.get('@type') == 'ItemList':
                        items += [x.get('item') for x in obj.get('itemListElement', []) if x.get('item')]
            bump('Eventbrite', f'pages:{key}')
            for it in items:
                bump('Eventbrite', 'raw')
                ev_url = (it.get('url') or '').split('?')[0]
                sd = sdata.get(ev_url, {})
                ev_url = re.sub(r'^https?://(www\.)?eventbrite\.[a-z.]+/', 'https://www.eventbrite.com/', ev_url)
                if not ev_url:
                    bump('Eventbrite', 'skipped: no url'); continue
                etz = sd.get('timezone') or tz
                start = end = None
                all_day = False
                if sd.get('start_date') and sd.get('start_time') and not sd.get('hide_start_date'):
                    start = dt.datetime.fromisoformat(f"{sd['start_date']}T{sd['start_time']}").replace(tzinfo=ZoneInfo(etz))
                    if sd.get('end_date') and sd.get('end_time') and not sd.get('hide_end_date'):
                        end = dt.datetime.fromisoformat(f"{sd['end_date']}T{sd['end_time']}").replace(tzinfo=ZoneInfo(etz))
                else:
                    sraw = it.get('startDate') or ''
                    if 'T' in sraw:
                        start = parse_iso(sraw)
                        end = parse_iso(it.get('endDate'))
                    elif sraw:
                        start = dt.datetime.fromisoformat(sraw).replace(tzinfo=ZoneInfo(etz))
                        all_day = True   # date only, no time published
                if not in_window(start, end):
                    bump('Eventbrite', 'out_of_window'); continue
                title = it.get('name') or sd.get('name')
                desc = it.get('description') or sd.get('summary') or ''
                tagtxt = ' '.join(t.get('display_name', '') for t in (sd.get('tags') or []))
                if not CITY_KEEP.search(f'{title} {desc} {tagtxt}') and not any(rx.search(f'{title} {desc}') for _, rx in REGION_RULES):
                    bump('Eventbrite', 'skipped: not relevant'); continue
                loc = it.get('location') or {}
                online = bool(sd.get('is_online_event')) or loc.get('@type') == 'VirtualLocation' or \
                    'Online' in (it.get('eventAttendanceMode') or '')
                if not online:
                    geo = (loc.get('geo') or {}) if isinstance(loc, dict) else {}
                    addr = ((sd.get('primary_venue') or {}).get('address') or {})
                    try:
                        here = (float(geo.get('latitude') or addr.get('latitude')), float(geo.get('longitude') or addr.get('longitude')))
                    except (TypeError, ValueError):
                        bump('Eventbrite', 'skipped: no venue coordinates'); continue
                    if miles_between(here, METRO_LATLON[key]) > EVENT_RADIUS_MILES:
                        bump('Eventbrite', f'skipped: more than {EVENT_RADIUS_MILES} miles from campus'); continue
                venue = None
                if loc.get('@type') == 'Place':
                    addr = loc.get('address') or {}
                    venue = ', '.join(x for x in [loc.get('name'), addr.get('streetAddress'), addr.get('addressLocality')] if x)
                elif online:
                    venue = 'Online'
                ta = sd.get('ticket_availability') or {}
                free = ta.get('is_free') if isinstance(ta.get('is_free'), bool) else None
                org = (sd.get('primary_organizer') or {}).get('name')
                r = make(title, start, end, all_day, venue, city, list(schools), 'Eventbrite',
                         org or 'Eventbrite', ev_url, desc, online, free, fa, extra_text=tagtxt)
                out.append(r)
                bump('Eventbrite', f'kept:{key}')
    return out


# ---------------------------------------------------------------------------------------------
# 3. Meetup topic pages (path-only; /find/?keywords=… is disallowed by meetup.com/robots.txt)
# ---------------------------------------------------------------------------------------------
def _apollo_get(state, ref):
    if isinstance(ref, dict) and '__ref' in ref:
        return state.get(ref['__ref']) or {}
    return ref if isinstance(ref, dict) else {}


def meetup():
    out = []
    for key, (city, tz, schools, _, mu_slug, mu_topic_path) in METROS.items():
        for topic in MEETUP_TOPICS:
            url = f'https://www.meetup.com/find/{mu_slug}/{topic}/'
            src = f'Meetup {city} / {topic}'
            body, fa = fetch(url)
            if body is None:
                if fa and fa.startswith('HTTP 404'):
                    REPORT.setdefault('meetup_topic_pages_absent', []).append(url)
                else:
                    REPORT['errors'].append({'source': src, 'url': url, 'error': fa})
                continue
            m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', body, re.S)
            if not m:
                REPORT['errors'].append({'source': src, 'url': url, 'error': 'no __NEXT_DATA__'})
                continue
            nd = json.loads(m.group(1))
            state = (nd.get('props', {}).get('pageProps', {}) or {}).get('__APOLLO_STATE__') or {}
            bump('Meetup', f'pages:{key}')
            for k, e in state.items():
                if not k.startswith('Event:') or not e.get('title'):
                    continue
                bump('Meetup', 'raw')
                ev_url = (e.get('eventUrl') or '').split('?')[0]
                if not ev_url:
                    bump('Meetup', 'skipped: no url'); continue
                start = parse_iso(e.get('dateTime'))
                end = parse_iso(e.get('endTime'))
                if not in_window(start, end):
                    bump('Meetup', 'out_of_window'); continue
                grp = _apollo_get(state, e.get('group'))
                gname = grp.get('name') or grp.get('urlname') or 'Meetup'
                desc = e.get('description') or ''
                if not CITY_KEEP.search(f"{e['title']} {desc} {gname}") and \
                        not any(rx.search(f"{e['title']} {desc}") for _, rx in REGION_RULES):
                    bump('Meetup', 'skipped: not relevant'); continue
                ven = _apollo_get(state, e.get('venue'))
                etype = (e.get('eventType') or '').upper()
                online = etype in ('ONLINE', 'HYBRID')
                venue = None
                if ven:
                    venue = ', '.join(x for x in [ven.get('name'), ven.get('address'), ven.get('city')] if x) or None
                elif etype == 'ONLINE':
                    venue = 'Online'
                fee = _apollo_get(state, e.get('feeSettings')) if e.get('feeSettings') else None
                free = None
                if fee and isinstance(fee.get('amount'), (int, float)):
                    free = fee['amount'] == 0
                r = make(e['title'], start, end, False, venue, city, list(schools), 'Meetup', gname, ev_url, desc,
                         online, free, fa)
                out.append(r)
                bump('Meetup', f'kept:{key}')
    return out


# ---------------------------------------------------------------------------------------------
# 4. Partiful links found on official pages (partiful.com is never fetched)
# ---------------------------------------------------------------------------------------------
PARTIFUL = re.compile(r'https?://(?:www\.)?partiful\.com/e/[A-Za-z0-9_-]+')


def partiful_from(official):
    """An official event whose own page links a Partiful invite becomes a Partiful-sourced record pointing at
    that invite (all other fields come from the official listing)."""
    out = []
    for r in official:
        found = sorted({m.group(0) for l in r.get('_raw_links', []) for m in [PARTIFUL.match(l or '')] if m})
        if len(found) == 1:
            p = dict(r)
            p['url'] = found[0]
            p['id'] = hashlib.sha1(found[0].encode()).hexdigest()[:16]
            p['source'] = 'Partiful'
            p['source_name'] = f"Partiful (linked from {r['source_name']})"
            p['_replaces'] = r['url']
            out.append(p)
    return out


# ---------------------------------------------------------------------------------------------

# ---------------------------------------------------------------------------------------------
# Generic official-calendar adapters (ICS, Trumba JSON, RSS, JSON-LD) for the wider set of schools
# ---------------------------------------------------------------------------------------------
def _official_record(school, title, start, end, all_day, venue, url, desc, label, fa, types=''):
    metro = METROS[SCHOOL_METRO[school]]
    name = f'{school} calendar'
    bump(name, 'raw')
    if not title or not url:
        bump(name, 'skipped: no title/url'); return None
    if not in_window(start, end):
        bump(name, 'out_of_window'); return None
    why = official_skip(title, desc, (), False)
    if why:
        bump(name, 'skipped: ' + why); return None
    online = bool(venue and re.search(r'\b(zoom|online|virtual|webex|teams)\b', venue, re.I))
    free = True if re.search(r'\bfree\b', text_of(desc or '')[:600], re.I) else None
    r = make(title, start, end, all_day, venue, metro[0], [school], 'University calendar', label, url, desc,
             online, free, fa, extra_text=types)
    r['_raw_links'] = links_in(desc or '') + [url]
    return r


def _ics_unfold(body):
    return re.sub(r'\r?\n[ \t]', '', body)


def _ics_dt(prop, val, tz):
    params = dict(x.split('=', 1) for x in prop.split(';')[1:] if '=' in x)
    v = val.strip()
    if params.get('VALUE') == 'DATE' or re.fullmatch(r'\d{8}', v):
        d = dt.datetime.strptime(v[:8], '%Y%m%d').replace(tzinfo=ZoneInfo(tz))
        return d, True
    zone = params.get('TZID')
    try:
        z = ZoneInfo(zone) if zone and '/' in zone else ZoneInfo(tz)
    except Exception:
        z = ZoneInfo(tz)
    if v.endswith('Z'):
        return dt.datetime.strptime(v, '%Y%m%dT%H%M%SZ').replace(tzinfo=dt.timezone.utc), False
    fmt = '%Y%m%dT%H%M%S' if len(v) >= 15 else '%Y%m%dT%H%M'
    return dt.datetime.strptime(v[:15] if len(v) >= 15 else v, fmt).replace(tzinfo=z), False


def _ics_text(v):
    return re.sub(r'\\([\\,;nN])', lambda m: '\n' if m.group(1) in 'nN' else m.group(1), v)


def ics(school, url, label):
    metro = METROS[SCHOOL_METRO[school]]
    body, fa = fetch(url)
    REPORT['calendars_used'].setdefault(school, []).append({'name': label, 'url': url, 'type': 'iCalendar feed'})
    if body is None:
        REPORT['errors'].append({'source': label, 'url': url, 'error': fa}); return []
    out = []
    for blk in re.findall(r'BEGIN:VEVENT(.*?)END:VEVENT', _ics_unfold(body), re.S):
        props = {}
        for line in blk.strip().splitlines():
            if ':' not in line: continue
            k, v = line.split(':', 1)
            props.setdefault(k.split(';')[0].upper(), (k, v))
        try:
            if 'DTSTART' not in props: continue
            start, allday = _ics_dt(*props['DTSTART'], metro[1])
            end = _ics_dt(*props['DTEND'], metro[1])[0] if 'DTEND' in props else None
        except Exception:
            bump(f'{school} calendar', 'skipped: bad date'); continue
        if allday and end:
            end = end - dt.timedelta(seconds=1)
        if (props.get('STATUS', ('', ''))[1] or '').strip().upper() == 'CANCELLED':
            continue
        title = _ics_text(props.get('SUMMARY', ('', ''))[1]).strip()
        link = (props.get('URL', ('', ''))[1] or '').strip()
        desc = _ics_text(props.get('DESCRIPTION', ('', ''))[1])
        if not link:
            m = re.search(r'https?://\S+', desc)
            link = m.group(0).rstrip('.,)') if m else ''
        venue = _ics_text(props.get('LOCATION', ('', ''))[1]).strip() or None
        cats = _ics_text(props.get('CATEGORIES', ('', ''))[1])
        r = _official_record(school, title, start, end, allday, venue, link, desc, label, fa, cats)
        if r: out.append(r)
    return out


def trumba(school, webname, label, extra=''):
    """Trumba public calendar JSON export: https://www.trumba.com/calendars/<webname>.json"""
    url = webname if webname.startswith('http') else f'https://www.trumba.com/calendars/{webname}.json{extra}'
    REPORT['calendars_used'].setdefault(school, []).append({'name': label, 'url': url, 'type': 'Trumba JSON'})
    body, fa = fetch(url)
    if body is None:
        REPORT['errors'].append({'source': label, 'url': url, 'error': fa}); return []
    try:
        data = json.loads(body.lstrip('﻿'))
    except ValueError:
        REPORT['errors'].append({'source': label, 'url': url, 'error': 'not JSON'}); return []
    out = []
    def _t(v, off):
        d = parse_iso(v)
        if d and d.tzinfo is None:
            m = re.fullmatch(r'([+-])(\d\d):?(\d\d)', off or '')
            d = d.replace(tzinfo=dt.timezone(dt.timedelta(hours=int(m.group(2)), minutes=int(m.group(3))) * (1 if m.group(1) == '+' else -1))) if m \
                else d.replace(tzinfo=ZoneInfo(METROS[SCHOOL_METRO[school]][1]))
        return d
    for e in data if isinstance(data, list) else []:
        if e.get('canceled'): continue
        start = _t(e.get('startDateTime'), e.get('startTimeZoneOffset'))
        end = _t(e.get('endDateTime'), e.get('endTimeZoneOffset') or e.get('startTimeZoneOffset'))
        loc = e.get('location') or ''
        loc = text_of(loc) if '<' in loc else loc
        types = ' '.join(text_of(str(c.get('value', ''))) for c in (e.get('customFields') or []) if isinstance(c, dict))
        r = _official_record(school, e.get('title'), start, end, e.get('allDay'), loc or None,
                             e.get('permaLinkUrl') or e.get('eventActionUrl'), e.get('description'), label, fa, types)
        if r: out.append(r)
    return out


def jsonld_pages(school, urls, label):
    """HTML listing pages that embed schema.org Event objects as JSON-LD."""
    out = []
    REPORT['calendars_used'].setdefault(school, []).append({'name': label, 'url': urls[0], 'type': 'JSON-LD events on listing pages'})
    for url in urls:
        body, fa = fetch(url)
        if body is None:
            REPORT['errors'].append({'source': label, 'url': url, 'error': fa}); continue
        for raw in re.findall(r'<script[^>]+application/ld\+json[^>]*>(.*?)</script>', body, re.S):
            try:
                d = json.loads(raw)
            except ValueError:
                continue
            stack = d if isinstance(d, list) else [d]
            items = []
            while stack:
                x = stack.pop()
                if isinstance(x, dict):
                    t = x.get('@type'); t = t if isinstance(t, list) else [t]
                    if any(tt and 'Event' in tt for tt in t): items.append(x)
                    for k in ('@graph', 'itemListElement', 'item'):
                        if k in x: stack += x[k] if isinstance(x[k], list) else [x[k]]
                elif isinstance(x, list):
                    stack += x
            for e in items:
                loc = e.get('location') or {}
                if isinstance(loc, list): loc = loc[0] if loc else {}
                venue = loc.get('name') if isinstance(loc, dict) else str(loc)
                sraw = e.get('startDate') or ''
                start = parse_iso(sraw) if 'T' in sraw else (dt.datetime.fromisoformat(sraw[:10]).replace(tzinfo=ZoneInfo(METROS[SCHOOL_METRO[school]][1])) if sraw else None)
                r = _official_record(school, html.unescape(e.get('name') or ''), start, parse_iso(e.get('endDate')),
                                     'T' not in sraw, venue, e.get('url'), e.get('description'), label, fa)
                if r: out.append(r)
    return out


def rss_events(school, url, label, start_field='start', fields=None):
    """RSS where each item carries its own start date (field names configurable)."""
    body, fa = fetch(url)
    REPORT['calendars_used'].setdefault(school, []).append({'name': label, 'url': url, 'type': 'RSS'})
    if body is None:
        REPORT['errors'].append({'source': label, 'url': url, 'error': fa}); return []
    f = fields or {}
    out = []
    for it in re.findall(r'<item>(.*?)</item>', body, re.S):
        g = lambda tag: html.unescape((re.search(r'<%s(?: [^>]*)?>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?</%s>' % (re.escape(tag), re.escape(tag)), it, re.S) or [None, ''])[1] or '').strip()
        start = parse_iso(g(f.get('start', 'start'))) if f.get('start') else None
        end = parse_iso(g(f['end'])) if f.get('end') else None
        r = _official_record(school, g('title'), start, end, False, g(f['location']) if f.get('location') else None,
                             g('link'), g('description'), label, fa)
        if r: out.append(r)
    return out



def campusgroups(school, base, label):
    """CampusGroups public events RSS (<base>/rss_events). Only public events (privacyLevel 0).
    robots.txt on these hosts disallows /mobile_ws/, /upload/, /student_docs/ etc., not /rss_events."""
    metro = METROS[SCHOOL_METRO[school]]
    url = base + '/rss_events'
    body, fa = fetch(url)
    REPORT['calendars_used'].setdefault(school, []).append({'name': label, 'url': url, 'type': 'CampusGroups RSS'})
    if body is None:
        REPORT['errors'].append({'source': label, 'url': url, 'error': fa}); return []
    out = []
    for it in re.findall(r'<item>(.*?)</item>', body, re.S):
        def g(tag):
            m = re.search(r'<(?:\w+:)?%s(?: [^>]*)?>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?</(?:\w+:)?%s>' % (tag, tag), it, re.S)
            return html.unescape(m.group(1)).strip() if m else ''
        bump(school, 'campusgroups_items')
        if g('privacyLevel') not in ('', '0'):
            bump(school, 'campusgroups_private'); continue
        title, link = g('title'), g('link') or g('eventLink')
        start, end = parse_iso(g('eventStartDateTime')), parse_iso(g('eventEndDateTime'))
        if not title or not link or not start or not in_window(start, end):
            continue
        loc = g('eventLocation') or None
        if loc and re.search(r'sign in to display', loc, re.I):
            loc = None
        host = g('group') or None
        cats = [c.strip() for c in re.split(r'[,;|]', g('eventType') + ',' + g('eventTopics')) if c.strip()]
        desc = _strip_tags(g('description') or g('fullDescription'))
        online = bool(loc and re.search(r'\b(zoom|teams|online|virtual|webex)\b', loc, re.I)) or g('locationType').lower() == 'online'
        r = make(title, start, end, False, loc, metro[0], [school], 'Student orgs', f'{label}', link, desc, online, None,
                 fa, extra_text=' '.join(cats))
        hclean = HOST_NOT_REGION.sub(' ', REGION_STRIP.sub(' ', host or ''))
        hreg = [rg for rg, rx in REGION_RULES if rx.search(hclean)]
        is_group = bool(host and (CULTURE_HOST.search(host) or hreg) and not NOT_CULTURAL_HOST.search(host))
        if (is_group or any(re.search('cultur|international', c, re.I) for c in cats)) and 'cultural' not in r['tags']:
            r['tags'].append('cultural')
        for rg in hreg:
            if rg not in r['regions']: r['regions'].append(rg)
        r['host'], r['event_types'], r['cultural_group'], r['group_regions'] = host, cats[:6], is_group, hreg
        out.append(r)
    return out


def trumba_window(school, webname, label):
    s = NOW.astimezone(ZoneInfo(METROS[SCHOOL_METRO[school]][1])).strftime('%Y%m%d')
    return trumba(school, webname, label, f'?startdate={s}&days={WINDOW_DAYS}&events=2000')


def ucla_community():
    """community.ucla.edu weekly term pages (the site returns JSON for these URLs; robots.txt absent)."""
    school, label = 'University of California, Los Angeles', 'UCLA Community Calendar'
    idx, fa = fetch('https://community.ucla.edu/calendars')
    REPORT['calendars_used'].setdefault(school, []).append({'name': label, 'url': 'https://community.ucla.edu/term/<term>/week-N', 'type': 'JSON'})
    if idx is None:
        REPORT['errors'].append({'source': label, 'error': fa}); return []
    weeks = []
    for h in re.findall(r'(/term/[a-z]+-\d{4}/[a-z0-9-]+)', idx):
        if h not in weeks: weeks.append(h)
    out, seen = [], set()
    for h in weeks[:40]:
        body, fa = fetch('https://community.ucla.edu' + h)
        if body is None: continue
        try:
            d = json.loads(body)
        except ValueError:
            continue
        if (d.get('week') or {}).get('week', {}).get('isPassed'):
            continue
        for day in (d.get('week') or {}).get('events') or []:
            for e in day.get('events') or []:
                if e.get('id') in seen or e.get('isCancelled'): continue
                seen.add(e.get('id'))
                data, ts = e.get('data') or {}, e.get('timespan') or {}
                start = parse_iso((ts.get('start') or {}).get('moment'))
                end = parse_iso((ts.get('end') or {}).get('moment'))
                locs = [v.get('name') for v in (data.get('locations') or {}).values() if isinstance(v, dict) and v.get('name')]
                kw = ' '.join(k for k, v in (data.get('keywords') or {}).items() if v)
                r = _official_record(school, data.get('title'), start, end, bool(data.get('showWithoutTime')),
                                     ', '.join(locs) or None, f"https://community.ucla.edu/event/{e.get('id')}",
                                     data.get('description'), label, fa, kw + ' ' + (e.get('organizationName') or ''))
                if r:
                    r['host'] = e.get('organizationName')
                    out.append(r)
    return out


def wisc_today():
    school, label = 'University of Wisconsin-Madison', 'UW–Madison Today events'
    out = []
    REPORT['calendars_used'].setdefault(school, []).append({'name': label, 'url': 'https://today.wisc.edu/events.json?per_page=200&page=N', 'type': 'JSON'})
    for page in range(1, 16):
        body, fa = fetch(f'https://today.wisc.edu/events.json?per_page=200&page={page}')
        if body is None:
            REPORT['errors'].append({'source': label, 'error': fa}); break
        try:
            data = json.loads(body)
        except ValueError:
            break
        items = data if isinstance(data, list) else (data.get('events') or data.get('data') or [])
        if not items: break
        past_horizon = False
        for e in items:
            start, end = parse_iso(e.get('startDate8601')), parse_iso(e.get('endDate8601'))
            if start and start > HORIZON: past_horizon = True
            b = e.get('building') or {}
            venue = ', '.join(x for x in [e.get('location') if isinstance(e.get('location'), str) else None, b.get('name') if isinstance(b, dict) else None] if x) or None
            url = e.get('url') or f"https://today.wisc.edu/events/view/{e.get('id')}"
            title = e.get('title') + (': ' + e['subtitle'] if e.get('subtitle') else '') if e.get('title') else ''
            r = _official_record(school, title, start, end, e.get('allDayEvent'), venue, url, e.get('description'), label, fa,
                                 ' '.join(str(t) for t in (e.get('tags') or [])))
            if r: out.append(r)
        if past_horizon: break
    return out



def campusgroups_ics(school, url, label):
    """CampusGroups public all-events iCal (/ical/<school>/ical_<school>.ics, listed on each site's public ics_helper page).
    ORGANIZER gives the hosting group's name (group-level); CONTACT is not stored."""
    metro = METROS[SCHOOL_METRO[school]]
    body, fa = fetch(url)
    REPORT['calendars_used'].setdefault(school, []).append({'name': label, 'url': url, 'type': 'CampusGroups iCal'})
    if body is None:
        REPORT['errors'].append({'source': label, 'url': url, 'error': fa}); return []
    out = []
    for blk in re.findall(r'BEGIN:VEVENT(.*?)END:VEVENT', _ics_unfold(body), re.S):
        props = {}
        for line in blk.strip().splitlines():
            if ':' not in line: continue
            k, v = line.split(':', 1)
            props.setdefault(k.split(';')[0].upper(), (k, v))
        try:
            start, allday = _ics_dt(*props['DTSTART'], metro[1])
            end = _ics_dt(*props['DTEND'], metro[1])[0] if 'DTEND' in props else None
        except Exception:
            continue
        if not in_window(start, end):
            continue
        title = _ics_text(props.get('SUMMARY', ('', ''))[1]).strip()
        link = (props.get('URL', ('', ''))[1] or '').strip()
        if not title or not link.startswith('http'):
            continue
        org_k = props.get('ORGANIZER', ('', ''))[0]
        m = re.search(r'CN="?([^";:]+)', org_k)
        host = _ics_text(m.group(1)).strip() if m else None
        loc = _ics_text(props.get('LOCATION', ('', ''))[1]).strip() or None
        if loc and re.search(r'sign in to display|private location', loc, re.I):
            loc = None
        cats = [c.strip() for c in _ics_text(props.get('CATEGORIES', ('', ''))[1]).split(',') if c.strip()]
        desc = _ics_text(props.get('DESCRIPTION', ('', ''))[1])
        online = bool(loc and re.search(r'\b(zoom|teams|online|virtual|webex)\b', loc, re.I))
        r = make(title, start, end, allday, loc, metro[0], [school], 'Student orgs', label, link, desc, online, None, fa,
                 extra_text=' '.join(cats))
        hclean = HOST_NOT_REGION.sub(' ', REGION_STRIP.sub(' ', host or ''))
        hreg = [rg for rg, rx in REGION_RULES if rx.search(hclean)]
        is_group = bool(host and (CULTURE_HOST.search(host) or hreg) and not NOT_CULTURAL_HOST.search(host))
        if (is_group or any(re.search('cultur|international', c, re.I) for c in cats)) and 'cultural' not in r['tags']:
            r['tags'].append('cultural')
        for rg in hreg:
            if rg not in r['regions']: r['regions'].append(rg)
        r['host'], r['event_types'], r['cultural_group'], r['group_regions'] = host, cats[:6], is_group, hreg
        out.append(r)
    return out


def trumba_weekly(school, webname, label, weeks=7):
    """Trumba JSON caps each response, so walk 7-day windows and dedupe by eventID."""
    tz = ZoneInfo(METROS[SCHOOL_METRO[school]][1])
    out, seen = [], set()
    for w in range(weeks):
        d = (NOW.astimezone(tz) + dt.timedelta(days=7 * w)).strftime('%Y%m%d')
        for r in trumba(school, webname, label, f'?startdate={d}&days=7&events=1000'):
            if r['url'] in seen: continue
            seen.add(r['url']); out.append(r)
    return out


def duke_calendar():
    """calendar.duke.edu (Bedework) JSON. Personal contact/submitter fields are never read."""
    school, label = 'Duke University', 'Duke Calendar'
    url = f'https://calendar.duke.edu/events/index.json?future_days={WINDOW_DAYS}&feed_type=simple'
    REPORT['calendars_used'].setdefault(school, []).append({'name': label, 'url': url, 'type': 'JSON'})
    body, fa = fetch(url)
    if body is None:
        REPORT['errors'].append({'source': label, 'url': url, 'error': fa}); return []
    out = []
    for e in (json.loads(body).get('events') or []):
        if str(e.get('status') or '').upper() == 'CANCELLED': continue
        loc = e.get('location') or {}
        venue = loc.get('address') if isinstance(loc, dict) else str(loc)
        cats = ' '.join(str(c) for c in (e.get('categories') or []))
        r = _official_record(school, e.get('summary'), parse_iso(e.get('start_timestamp')), parse_iso(e.get('end_timestamp')),
                             e.get('allday'), venue, e.get('link') or e.get('event_url'), e.get('description'), label, fa, cats)
        if r: out.append(r)
    return out



def middlebury():
    """Middlebury events via the site's public Drupal JSON:API. Contact fields (name/email/phone) are never read."""
    school, label = 'Middlebury College', 'Middlebury Events'
    tz = ZoneInfo(METROS[SCHOOL_METRO[school]][1])
    s_, e_ = NOW.astimezone(tz).date(), HORIZON.astimezone(tz).date()
    q = urllib.parse.urlencode({
        'filter[start][condition][path]': 'field_date.value', 'filter[start][condition][operator]': '>=',
        'filter[start][condition][value]': str(s_), 'filter[end][condition][path]': 'field_date.value',
        'filter[end][condition][operator]': '<', 'filter[end][condition][value]': str(e_),
        'sort': 'field_date.value', 'page[limit]': '50', 'include': 'field_location'})
    url = 'https://www.middlebury.edu/events/jsonapi/node/event?' + q
    REPORT['calendars_used'].setdefault(school, []).append({'name': label, 'url': url, 'type': 'Drupal JSON:API'})
    out, n = [], 0
    while url and n < 40:
        n += 1
        body, fa = fetch(url)
        if body is None:
            REPORT['errors'].append({'source': label, 'url': url, 'error': fa}); break
        d = json.loads(body)
        locs = {x['id']: (x.get('attributes') or {}).get('name') for x in d.get('included') or []}
        for e in d.get('data') or []:
            a = e.get('attributes') or {}
            fd = a.get('field_date') or {}
            rel = ((e.get('relationships') or {}).get('field_location') or {}).get('data') or []
            rel = rel if isinstance(rel, list) else [rel]
            venue = ', '.join(locs.get(x.get('id')) for x in rel if locs.get(x.get('id'))) or None
            path = (a.get('path') or {}).get('alias') or ''
            desc = (a.get('field_blurb') or {}).get('value') or (a.get('field_body') or {}).get('value') or ''
            r = _official_record(school, a.get('title'), parse_iso(fd.get('value')), parse_iso(fd.get('end_value')), False,
                                 venue, 'https://www.middlebury.edu/events' + path if path else None, desc, label, fa)
            if r: out.append(r)
        url = ((d.get('links') or {}).get('next') or {}).get('href')
    return out


def planitpurple():
    """Northwestern PlanIt Purple public XML feed (all public calendars), 14-day windows. Contact fields not read."""
    school, label = 'Northwestern University', 'PlanIt Purple (Northwestern)'
    tz = ZoneInfo(METROS[SCHOOL_METRO[school]][1])
    out, seen = [], set()
    REPORT['calendars_used'].setdefault(school, []).append({'name': label, 'url': 'https://planitpurple.northwestern.edu/xmlfeed?cal=0&start=MM-DD-YYYY&days=14', 'type': 'XML feed'})
    for w in range(0, WINDOW_DAYS, 14):
        d0 = (NOW.astimezone(tz) + dt.timedelta(days=w)).strftime('%m-%d-%Y')
        url = f'https://planitpurple.northwestern.edu/xmlfeed?cal=0&start={d0}&days=14'
        body, fa = fetch(url)
        if body is None:
            REPORT['errors'].append({'source': label, 'url': url, 'error': fa}); continue
        soup = BeautifulSoup(body, 'html.parser')
        for e in soup.find_all('event'):
            g = lambda t: (e.find(t).get_text(' ', strip=True) if e.find(t) else '')
            link = g('ppurl') or g('externalurl')
            if not link or link in seen: continue
            seen.add(link)
            try:
                st = dt.datetime.fromtimestamp(int(g('start_datetime')), dt.timezone.utc)
                en = dt.datetime.fromtimestamp(int(g('end_datetime')), dt.timezone.utc) if g('end_datetime') else None
            except ValueError:
                continue
            venue = g('building_name') or g('location') or None
            grp = e.find('group'); host = grp.find('name').get_text(strip=True) if grp and grp.find('name') else None
            r = _official_record(school, g('title'), st, en, False, venue, link, g('description'), label, fa,
                                 g('category-name') + ' ' + g('audience'))
            if r:
                r['host'] = host; out.append(r)
    return out


def princeton_feed():
    """Princeton featured events RSS: pubDate is the event start; no end/location published."""
    school, label = 'Princeton University', 'Princeton University Events'
    url = 'https://www.princeton.edu/feed/events'
    body, fa = fetch(url)
    REPORT['calendars_used'].setdefault(school, []).append({'name': label, 'url': url, 'type': 'RSS (pubDate = start)'})
    if body is None:
        REPORT['errors'].append({'source': label, 'url': url, 'error': fa}); return []
    out = []
    from email.utils import parsedate_to_datetime
    for it in re.findall(r'<item>(.*?)</item>', body, re.S):
        g = lambda t: html.unescape((re.search(r'<%s>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?</%s>' % (t, t), it, re.S) or [None, ''])[1] or '').strip()
        try:
            st = parsedate_to_datetime(g('pubDate'))
        except Exception:
            continue
        r = _official_record(school, g('title'), st, None, False, None, g('link'), g('description'), label, fa)
        if r: out.append(r)
    return out


def osu_oia():
    """Ohio State Office of International Affairs event listing (title, start, link from listing pages only)."""
    school, label = 'The Ohio State University', 'Ohio State Office of International Affairs'
    out, seen = [], set()
    REPORT['calendars_used'].setdefault(school, []).append({'name': label, 'url': 'https://oia.osu.edu/events?page=N', 'type': 'HTML listing'})
    for page in range(0, 12):
        body, fa = fetch(f'https://oia.osu.edu/events?page={page}')
        if body is None: break
        soup = BeautifulSoup(body, 'html.parser')
        n = 0
        for t in soup.find_all('time', attrs={'datetime': True}):
            box = t
            a = None
            for _ in range(8):
                box = box.parent
                if box is None: break
                a = box.find('a', href=re.compile(r'^/events/[^?#]+'))
                if a: break
            if not a: continue
            link = 'https://oia.osu.edu' + a['href']
            if link in seen: continue
            seen.add(link); n += 1
            r = _official_record(school, a.get_text(' ', strip=True), parse_iso(t['datetime']), None, False, None, link, '', label, fa)
            if r:
                r['tags'] = sorted(set(r['tags']) | {'international'}); out.append(r)
        if n == 0: break
    return out


def wellesley_events():
    """Wellesley /events listing pages, then the JSON-LD Event on each detail page."""
    school, label = 'Wellesley College', 'Wellesley College Events'
    links = []
    for page in range(1, 12):
        body, fa = fetch(f'https://www.wellesley.edu/events?page={page}')
        if body is None: break
        new = [h for h in re.findall(r'class="event_list_item_title_link"[^>]*href="([^"]+)"|href="([^"]+)"[^>]*class="event_list_item_title_link"', body) for h in h if h]
        new = [urllib.parse.urljoin('https://www.wellesley.edu', h) for h in new]
        fresh = [h for h in new if h not in links]
        if not fresh: break
        links += fresh
    return jsonld_pages(school, links, label) if links else []


EXTRA_OFFICIAL = [
    ('cornell', lambda: localist('Cornell University', 'https://events.cornell.edu')),
    ('mit', lambda: localist('Massachusetts Institute of Technology', 'https://calendar.mit.edu')),
    ('northeastern', lambda: localist('Northeastern University', 'https://calendar.northeastern.edu')),
    ('stanford', lambda: localist('Stanford University', 'https://events.stanford.edu')),
    ('ucsd', lambda: localist('University of California - San Diego', 'https://calendar.ucsd.edu')),
    ('usc', lambda: localist('University of Southern California', 'https://calendar.usc.edu')),
    ('georgetown', lambda: livewhale('Georgetown University', 'https://events.georgetown.edu', 'Georgetown University Events (LiveWhale)')),
    ('berkeley', lambda: livewhale('University of California - Berkeley', 'https://events.berkeley.edu', 'UC Berkeley Events (LiveWhale)')),
    ('washu', lambda: localist('Washington University in St. Louis', 'https://happenings.washu.edu')),
    ('cmc', lambda: localist('Claremont McKenna College', 'https://campusevents.cmc.edu')),
    ('hmc', lambda: ics('Harvey Mudd College', 'https://www.hmc.edu/calendar/events/ical/', 'Harvey Mudd College calendar')),
    ('uw', lambda: trumba_window('University of Washington', 'sea_campus', 'UW Seattle calendar (Trumba)')),
    ('wisc', wisc_today),
    ('ucla', ucla_community),
    ('ucdavis-cg', lambda: campusgroups('University of California - Davis', 'https://aggielife.ucdavis.edu', 'AggieLife student organizations')),
    ('vt-cg', lambda: campusgroups('Virginia Tech', 'https://gobblerconnect.vt.edu', 'GobblerConnect student organizations')),
    ('brown', lambda: livewhale('Brown University', 'https://events.brown.edu', 'Brown Events (LiveWhale)', v2=True)),
    ('harvard-college', lambda: livewhale('Harvard University', 'https://events.college.harvard.edu', 'Harvard College Events (LiveWhale)', v2=True)),
    ('harvard-gazette', lambda: trumba_weekly('Harvard University', 'gazette', 'Harvard Gazette events')),
    ('harvard-cg', lambda: campusgroups_ics('Harvard University', 'https://soco.college.harvard.edu/ical/harvard/ical_harvard.ics', 'Harvard College student organizations')),
    ('caltech', lambda: ics('California Institute of Technology', 'https://www.caltech.edu/campus-life-events/calendar/ical', 'Caltech Events & Seminars')),
    ('dartmouth-cg', lambda: campusgroups_ics('Dartmouth College', 'https://dartmouthgroups.dartmouth.edu/ical/dartmouth/ical_dartmouth.ics', 'DartmouthGroups')),
    ('duke', duke_calendar),
    ('duke-cg', lambda: campusgroups_ics('Duke University', 'https://duke.campusgroups.com/ical/duke/ical_duke.ics', 'DukeGroups student organizations')),
    ('emory', lambda: trumba_weekly('Emory University', 'emory-events', 'Emory Events')),
    ('emory-cg', lambda: campusgroups_ics('Emory University', 'https://thehub.emory.edu/ical/emory/ical_emory.ics', 'The Hub @ Emory student organizations')),
    ('jhu-cg', lambda: campusgroups_ics('Johns Hopkins University', 'https://jhu.campusgroups.com/ical/jhu/ical_jhu.ics', 'JHU student organizations (CampusGroups)')),    ('cornell-cg', lambda: campusgroups_ics('Cornell University', 'https://cornell.campusgroups.com/ical/cornell/ical_cornell.ics', 'Cornell student organizations (CampusGroups)')),
    ('columbia-cg', lambda: campusgroups_ics('Columbia University', 'https://columbia.campusgroups.com/ical/columbia/ical_columbia.ics', 'Columbia LionHub student organizations')),
    ('mit-cg', lambda: campusgroups_ics('Massachusetts Institute of Technology', 'https://mit.campusgroups.com/ical/mit/ical_mit.ics', 'MIT Engage student organizations')),
    ('northeastern-cg', lambda: campusgroups_ics('Northeastern University', 'https://northeastern.campusgroups.com/ical/northeastern/ical_northeastern.ics', 'Northeastern Engage student organizations')),
    ('georgetown-cg', lambda: campusgroups_ics('Georgetown University', 'https://georgetown.campusgroups.com/ical/georgetown/ical_georgetown.ics', 'Georgetown student organizations (CampusGroups)')),
    ('princeton-cg', lambda: campusgroups_ics('Princeton University', 'https://princeton.campusgroups.com/ical/princeton/ical_princeton.ics', 'Princeton student organizations (CampusGroups)')),
    ('usc-cg', lambda: campusgroups_ics('University of Southern California', 'https://usc.campusgroups.com/ical/usc/ical_usc.ics', 'EngageSC student organizations')),
    ('northwestern-cg', lambda: campusgroups_ics('Northwestern University', 'https://northwestern.campusgroups.com/ical/northwestern/ical_northwestern.ics', 'Northwestern student organizations (CampusGroups)')),
    ('tufts-cg', lambda: campusgroups_ics('Tufts University', 'https://tufts.campusgroups.com/ical/tufts/ical_tufts.ics', 'Tufts student organizations (CampusGroups)')),
    ('wellesley-cg', lambda: campusgroups_ics('Wellesley College', 'https://wellesley.campusgroups.com/ical/wellesley/ical_wellesley.ics', 'WeEngage student organizations')),
    ('wisc-cg', lambda: campusgroups_ics('University of Wisconsin-Madison', 'https://wisc.campusgroups.com/ical/wisc/ical_wisc.ics', 'WIN student organizations (UW–Madison)')),
    ('yale-cg', lambda: campusgroups_ics('Yale University', 'https://yaleconnect.yale.edu/ical/yale/ical_yale.ics', 'YaleConnect student organizations')),
    ('middlebury', middlebury),
    ('northwestern', planitpurple),
    ('princeton', princeton_feed),
    ('swarthmore', lambda: trumba('Swarthmore College', 'https://25livepub.collegenet.com/calendars/swarthmore-college-events.json', 'Swarthmore College Events')),
    ('osu-oia', osu_oia),
    ('tufts', lambda: trumba_weekly('Tufts University', 'tufts', 'Tufts Events')),
    ('wellesley', wellesley_events),
]


def main():
    os.makedirs(CACHE, exist_ok=True)
    collected = {}
    plan = [
        ('gsu', lambda: localist(GSU, 'https://calendar.gsu.edu')),
        ('uga', lambda: localist(UGA, 'https://calendar.uga.edu')),
        ('ut', lambda: localist(UT, 'https://calendar.utexas.edu')),
        ('gt', gatech),
        ('cmu', lambda: livewhale(CMU, 'https://events.cmu.edu', 'Carnegie Mellon University Events Calendar (LiveWhale)')),
        ('nyu', lambda: livewhale(NYU, 'https://events.nyu.edu', 'NYU Events Calendar (LiveWhale)')),
        ('uiuc', illinois),
        ('penn', almanac),
        ('columbia', columbia),
        ('engage', engage),
    ] + [(k, fn) for k, fn in EXTRA_OFFICIAL]
    official = []
    for key, fn in plan:
        try:
            recs = fn()
        except Exception as e:
            import traceback
            REPORT['errors'].append({'source': key, 'error': f'{type(e).__name__}: {e}',
                                     'trace': traceback.format_exc()[-800:]})
            log(f'{key} failed: {e}', 'error')
            recs = []
        log(f'{key}: {len(recs)} candidate events')
        official += recs
    probe_blocked()
    for school in (UMICH,):
        REPORT['calendars_used'].setdefault(school, [])

    partiful = partiful_from(official)
    replaced = {p['_replaces'] for p in partiful}
    official = [r for r in official if r['url'] not in replaced]

    city = []
    for key, fn in (('eventbrite', eventbrite), ('meetup', meetup)):
        try:
            recs = fn()
        except Exception as e:
            import traceback
            REPORT['errors'].append({'source': key, 'error': f'{type(e).__name__}: {e}',
                                     'trace': traceback.format_exc()[-800:]})
            log(f'{key} failed: {e}', 'error')
            recs = []
        log(f'{key}: {len(recs)} candidate events')
        city += recs

    # ---- dedupe (priority: official > partiful > eventbrite > meetup; earliest instance first) ----
    order = {'University calendar': 0, 'Student orgs (Engage)': 0, 'Student orgs': 0, 'Partiful': 1, 'Eventbrite': 2, 'Meetup': 3}
    allr = sorted(official + partiful + city, key=lambda r: (order[r['source']], r['_start_dt']))
    seen_url, seen_ts, final, dups = set(), {}, [], 0
    for r in allr:
        if not r['url'] or not r['title']:
            continue
        u = r['url'].rstrip('/')
        tkey = (re.sub(r'[^a-z0-9]+', ' ', r['title'].lower()).strip(), r['start'])
        if u in seen_url:
            dups += 1; continue
        if tkey in seen_ts:
            prev = seen_ts[tkey]
            # same event listed for another school in the same metro: merge school lists
            for sname in r['schools']:
                if sname not in prev['schools'] and r['city'] == prev['city']:
                    prev['schools'].append(sname)
            dups += 1; continue
        seen_url.add(u)
        seen_ts[tkey] = r
        final.append(r)
    final.sort(key=lambda r: (r['_start_dt'], r['title']))
    # CampusGroups feeds include internal club logistics (e-board meetings, rehearsals, exam slots, room holds).
    # Drop those, and show at most 3 upcoming dates of the same recurring student-org event per school.
    INTERNAL = re.compile(r"\b(e-?board|exec(utive)? board|board meeting|officer meeting|cabinet meeting|practice|rehearsal|"
                          r"SI session|office hours|exam|hearings?|tryouts? closed|room (hold|reservation)|reserved|staff meeting|"
                          r"committee meeting|internal|members only|private)\b|^(cg space|fall \d{4}|spring \d{4}|test event)$", re.I)
    kept, rep = [], {}
    for r in final:
        if r['source'] == 'Student orgs':
            if INTERNAL.search(r['title']):
                bump('Student orgs', 'skipped: internal club logistics'); continue
            k = (r['schools'][0], r['title'].lower())
            rep[k] = rep.get(k, 0) + 1
            if rep[k] > 3:
                bump('Student orgs', 'skipped: 4th+ repeat of a recurring event'); continue
        kept.append(r)
    final = kept
    clean = [{k: v for k, v in r.items() if not k.startswith('_')} for r in final]
    with open(os.path.join(HERE, 'events.json'), 'w') as f:
        json.dump(clean, f, ensure_ascii=False, indent=1)

    # ---- report ----
    by_school, by_source, by_school_source = {}, {}, {}
    for r in clean:
        by_source[r['source']] = by_source.get(r['source'], 0) + 1
        for sname in r['schools']:
            by_school[sname] = by_school.get(sname, 0) + 1
            by_school_source.setdefault(sname, {}).setdefault(r['source'], 0)
            by_school_source[sname][r['source']] += 1
    tagc, regc = {}, {}
    for r in clean:
        for t in r['tags']:
            tagc[t] = tagc.get(t, 0) + 1
        for t in r['regions']:
            regc[t] = regc.get(t, 0) + 1
    REPORT.update({
        'generated_at': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'),
        'window': {'from': NOW.isoformat(timespec='seconds'), 'to': HORIZON.isoformat(timespec='seconds')},
        'total_events': len(clean),
        'duplicates_removed': dups,
        'counts_by_school': dict(sorted(by_school.items())),
        'counts_by_source': by_source,
        'counts_by_school_and_source': by_school_source,
        'counts_by_tag': dict(sorted(tagc.items(), key=lambda x: -x[1])),
        'counts_by_region': dict(sorted(regc.items(), key=lambda x: -x[1])),
        'collector_stats': STATS,
        'requests': {'network': sum(1 for x in FETCH_LOG if not x.get('cache')),
                     'cache_hits': sum(1 for x in FETCH_LOG if x.get('cache'))},
        'notes': [
            'Meetup /find/?keywords=…&location=…&source=EVENTS search pages are disallowed by meetup.com/robots.txt '
            '(Disallow: /*?keywords=*, /*&source=*, /*&location=*); the collector uses robots-allowed path-only '
            'topic pages https://www.meetup.com/find/<city>/<topic>/ for topics: ' + ', '.join(MEETUP_TOPICS) + '.',
            'Meetup topic pages for language-exchange / culture-exchange / international-students render client-side '
            'via /gql (never called), so they yield nothing server-side and are not requested.',
            'NYU calendar entries mirrored from Campus Labs Engage (engage.nyu.edu links, group "NYU Engage") are excluded per brief.',
            'Eventbrite times come from the same page\'s embedded search data (JSON-LD carries dates only); '
            'events whose time is hidden are marked all_day with the JSON-LD date.',
            'Penn Almanac entries have no per-event page: url is the entry\'s own register/info link, '
            'otherwise the month page with a #:~:text= fragment pointing at the entry.',
            'Partiful: no partiful.com/e/ links were found on official pages this run' if not partiful else
            f'Partiful: {len(partiful)} events whose official listing links a partiful.com invite.',
        ],
    })
    with open(os.path.join(HERE, 'report.json'), 'w') as f:
        json.dump(REPORT, f, ensure_ascii=False, indent=1)
    log(f'wrote {len(clean)} events; by school {by_school}; by source {by_source}')


if __name__ == '__main__':
    main()
