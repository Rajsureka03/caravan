"""Canonical event schema (Dec 17, 2026).

Every scraped event becomes one dict with exactly these keys before it is stored:

  canonical_id      sha256(normalized title | start_time in UTC to the minute | venue_or_url), first 24 hex chars
  title             clean name (spam prefixes and excess emoji removed)
  description       plain summary, at most 500 characters
  details_md        the full details as markdown (from the source; never written by us)
  start_time        ISO-8601 with offset (America/New_York when the source gives no zone)
  end_time          ISO-8601 with offset, or None
  location_type     "in_person" | "virtual" | "hybrid" | None (None = the source doesn't say)
  venue_name, address, city, state
  price_type        "free" | "paid" | None (None = the source doesn't say; never guessed)
  price_amount      number in USD, or None
  source_platform   luma | meetup | eventbrite | ics | web
  registration_url  the RSVP link as the source gives it
  tags              auto topics from the title and description (AI, Tech, Networking, ...)

Shape idea from crafter-station/event-aggregator's README (one canonical id, every source kept). That repository has no
licence, so none of its code is used here.
"""
import hashlib
import re
import unicodedata
from datetime import datetime, timezone
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode
from zoneinfo import ZoneInfo

DEFAULT_TZ = 'America/New_York'
PLATFORMS = ('luma', 'meetup', 'eventbrite', 'ics', 'web')

# ------------------------------------------------------------------ text
_EMOJI = re.compile('[\U0001F000-\U0001FAFF☀-➿⬀-⯿️‍]')
_SPAM_PREFIX = re.compile(r'^\s*(?:\[[^\]]{1,20}\]|\((?:new|free|updated|sold out)\)|(?:free|new|hot|limited|last chance|'
                          r'sold out|updated|just added|don\'t miss|must attend)\s*[!:|\-–—]+)\s*', re.I)


def clean_title(s):
    s = ' '.join(str(s or '').split())
    if len(_EMOJI.findall(s)) > 2:          # excessive emoji: drop them all
        s = _EMOJI.sub('', s)
    else:                                   # a few: drop only leading/trailing ones
        s = re.sub('^(?:%s|\\s)+|(?:%s|\\s)+$' % (_EMOJI.pattern, _EMOJI.pattern), '', s)
    for _ in range(3):
        s2 = _SPAM_PREFIX.sub('', s)
        if s2 == s:
            break
        s = s2
    # Dec 17, 2026: some JSON-LD names run the street address into the title ("Christkindl Market210 Luckie St
    # Lawrenceville, GA 30046 United States"): cut a trailing "<number> <street> ..., ST 12345" glued onto a name.
    m = re.match(r'^(.*?[a-z)\]])(\d{1,5}\s+[A-Za-z].*?,\s*[A-Z]{2}\s+\d{5}(?:-\d{4})?(?:,?\s+(?:United States|USA))?)$', s)
    if m and len(m.group(1)) >= 4:
        s = m.group(1)
    s = re.sub(r'\s{2,}', ' ', s).strip(' -–—|:')
    if s.isupper() and len(s) > 12:         # ALL CAPS shouting
        s = s.title()
    return s[:200]


def plain(s):
    s = re.sub(r'<[^>]+>', ' ', str(s or ''))
    s = re.sub(r'[*_`#>]+', ' ', s)          # markdown marks
    s = re.sub(r'\[([^\]]+)\]\([^)]*\)', r'\1', s)
    return ' '.join(s.split())


def summary(s, limit=500):
    s = plain(s)
    if len(s) <= limit:
        return s
    cut = s[:limit - 1].rsplit(' ', 1)[0]
    return cut + '…'


def norm_key(s):
    s = unicodedata.normalize('NFKD', str(s or '')).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


# ------------------------------------------------------------------ time
def parse_time(value, tz=DEFAULT_TZ):
    """ISO-ish string or datetime -> aware datetime (naive times are read in `tz`). None when unreadable."""
    if value is None or value == '':
        return None
    if isinstance(value, datetime):
        d = value
    else:
        s = str(value).strip().replace('Z', '+00:00')
        s = re.sub(r'(\.\d{6})\d+', r'\1', s)
        s = re.sub(r'([+-]\d{2})(\d{2})$', r'\1:\2', s)
        try:
            d = datetime.fromisoformat(s)
        except ValueError:
            return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=ZoneInfo(tz or DEFAULT_TZ))
    return d


def iso_local(d, tz=DEFAULT_TZ):
    return d.astimezone(ZoneInfo(tz or DEFAULT_TZ)).replace(microsecond=0).isoformat() if d else None


def utc_minute(d):
    return d.astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%MZ')


# ------------------------------------------------------------------ urls
_TRACK = re.compile(r'^(utm_|fbclid|gclid|mc_|ref$|ref_|aff|source$|_ga|igshid|si$|trk)', re.I)


def canonical_url(u):
    if not u:
        return ''
    try:
        p = urlsplit(str(u).strip())
    except ValueError:
        return ''
    if p.scheme not in ('http', 'https') or not p.netloc:
        return ''
    q = urlencode([(k, v) for k, v in parse_qsl(p.query) if not _TRACK.search(k)])
    host = p.netloc.lower().replace('www.', '', 1)
    if host == 'luma.com':
        host = 'lu.ma'
    return urlunsplit(('https', host, p.path.rstrip('/') or '/', q, ''))


# ------------------------------------------------------------------ identity
def venue_or_url(location_type, venue_name, registration_url):
    if location_type == 'virtual':
        return 'online'
    v = norm_key(venue_name)
    return v if v else canonical_url(registration_url)


def canonical_id(title, start, location_type, venue_name, registration_url):
    key = '|'.join([norm_key(title), utc_minute(start), venue_or_url(location_type, venue_name, registration_url)])
    return hashlib.sha256(key.encode('utf-8')).hexdigest()[:24]


def title_start_key(title, start):
    """Cross-posted copies often spell the venue differently; same title + same minute is the same event."""
    return norm_key(title) + '|' + utc_minute(start)


# ------------------------------------------------------------------ price, place, tags
_PRICE = re.compile(r'\$\s?(\d{1,4}(?:\.\d{2})?)')


def price_from(offers=None, free_flag=None, text=''):
    """(price_type, price_amount). Only from what the source states; (None, None) when it says nothing."""
    amounts = []
    for o in offers or []:
        if not isinstance(o, dict):
            continue
        for k in ('price', 'lowPrice'):
            v = o.get(k)
            try:
                if v is not None and str(v).strip() != '':
                    amounts.append(float(str(v).replace('$', '').replace(',', '')))
            except ValueError:
                pass
    if free_flag is True or (amounts and max(amounts) == 0):
        return 'free', 0.0
    if amounts:
        paid = [a for a in amounts if a > 0]
        return 'paid', round(min(paid), 2)
    t = text or ''
    if re.search(r'\b(free (?:event|admission|entry|to attend|and open)|admission is free|no cost|free of charge|'
                 r'free rsvp|this event is free)\b', t, re.I):
        return 'free', 0.0
    m = _PRICE.search(t)
    if m and re.search(r'\b(ticket|admission|cost|price|fee|entry)\b', t, re.I):
        return 'paid', float(m.group(1))
    return None, None


STATE_ABBR = {'georgia': 'GA'}


def split_address(addr):
    """'5 Jones St, Norcross, GA 30071' -> (street address, city, state). Parts it can't find are None."""
    a = ' '.join(str(addr or '').split())
    m = re.search(r'([A-Za-z .\'-]+),\s*([A-Z]{2})\b(?:\s+\d{5})?', a)
    if not m:
        return (a or None), None, None
    return a, m.group(1).strip().split(',')[-1].strip(), m.group(2)


TAG_RULES = [
    ('AI', r'\b(ai|a\.i\.|artificial intelligence|machine learning|ml|llms?|genai|generative|gpt|chatgpt|claude|agents?|deep learning|data science)\b'),
    ('Tech', r'\b(tech|software|developers?|devs?|coding|code|programming|hackathon|cloud|cyber ?security|python|javascript|react|web3|blockchain|data|engineering|product)\b'),
    ('Startup', r'\b(startups?|founders?|vc|venture|pitch|investors?|entrepreneurs?|accelerator|demo day)\b'),
    ('Networking', r'\b(network(?:ing)?|meet ?up|mixer|happy hour|social|connect|community night)\b'),
    ('Career', r'\b(career|jobs?|hiring|resume|interview|recruit\w*|internships?)\b'),
    ('Workshop', r'\b(workshop|bootcamp|training|class|tutorial|hands-on|masterclass|course)\b'),
    ('Community', r'\b(community|volunteer\w*|neighbou?rs?|meetup|library|civic|city of|town hall|families|festival)\b'),
    ('Music & Arts', r'\b(music|concert|art|arts|gallery|film|theat(?:er|re)|dance|poetry|comedy)\b'),
    ('Food', r'\b(food|dinner|lunch|brunch|tasting|cook\w*|coffee|potluck|market)\b'),
    ('Culture', r'\b(culture|cultural|heritage|international|diwali|lunar new year|hispanic|latinx?|african|asian|indian|korean|chinese)\b'),
    ('Sports & Wellness', r'\b(run|running|yoga|fitness|soccer|basketball|hike|hiking|wellness|sports?)\b'),
]


def auto_tags(title, description=''):
    t = '%s %s' % (title or '', description or '')
    out = [name for name, rx in TAG_RULES if re.search(rx, t, re.I)]
    return out[:5]


def location_type_from(attendance_mode=None, location=None, venue_name=None, address=None, text=''):
    m = str(attendance_mode or '')
    if 'Mixed' in m:
        return 'hybrid'
    if 'Online' in m:
        return 'virtual'
    if 'Offline' in m:
        return 'in_person'
    locs = location if isinstance(location, list) else [location]
    kinds = {str((l or {}).get('@type', '')) for l in locs if isinstance(l, dict)}
    if 'VirtualLocation' in kinds and ('Place' in kinds or venue_name):
        return 'hybrid'
    if 'VirtualLocation' in kinds:
        return 'virtual'
    if venue_name or address:
        return 'hybrid' if re.search(r'\b(hybrid|in person and online|also (?:on|via) zoom)\b', text or '', re.I) else 'in_person'
    if re.search(r'\b(zoom|google meet|online event|virtual event|webinar|livestream)\b', text or '', re.I):
        return 'virtual'
    return None


# ------------------------------------------------------------------ build
def build(*, title, start, end=None, description='', details_md='', location_type=None, venue_name=None, address=None,
          city=None, state=None, price_type=None, price_amount=None, source_platform='web', registration_url='', tz=DEFAULT_TZ,
          tags=None):
    """One canonical event, or None when it can't be one (no title, no readable start, end before start)."""
    t = clean_title(title)
    sd = parse_time(start, tz)
    ed = parse_time(end, tz) if end else None
    if len(t) < 3 or sd is None:
        return None
    if ed is not None and ed < sd:
        ed = None
    if source_platform not in PLATFORMS:
        source_platform = 'web'
    venue_name = re.sub(r'^(?:new (?:venue|date|time|location)|moved|updated)\s*:?\s*', '', ' '.join(str(venue_name or '').split()), flags=re.I) or None
    if venue_name and re.fullmatch(r'(?:virtual|online|zoom|google meets?|webinar)( event)?', venue_name, re.I):
        venue_name, location_type = None, ('hybrid' if location_type == 'hybrid' else 'virtual')
    address = ' '.join(str(address or '').split()) or None
    if address and not (city and state):
        _, c2, s2 = split_address(address)
        city, state = city or c2, state or s2
    reg = str(registration_url or '').strip()
    return {
        'canonical_id': canonical_id(t, sd, location_type, venue_name, reg),
        'title': t,
        'description': summary(description or details_md, 500),
        'details_md': str(details_md or description or '')[:8000].strip(),
        'start_time': iso_local(sd, tz),
        'end_time': iso_local(ed, tz) if ed else None,
        'location_type': location_type,
        'venue_name': venue_name,
        'address': address,
        'city': (city or None),
        'state': (state or None),
        'price_type': price_type,
        'price_amount': price_amount,
        'source_platform': source_platform,
        'registration_url': reg,
        'tags': tags if tags is not None else auto_tags(t, plain(description or details_md)),
    }


def platform_of(url):
    h = urlsplit(url or '').netloc.lower()
    if h.endswith('lu.ma') or h.endswith('luma.com'):
        return 'luma'
    if h.endswith('meetup.com'):
        return 'meetup'
    if 'eventbrite.' in h:
        return 'eventbrite'
    if str(url or '').lower().split('?')[0].endswith('.ics'):
        return 'ics'
    return 'web'


# ------------------------------------------------------------------ human dates (CSS rows from custom boards)
_MON = {m: i + 1 for i, m in enumerate(['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'])}


def parse_human(text, tz=DEFAULT_TZ, now=None):
    """'Thursday, December 18, 2026 6:00 PM - 8:00 PM' / 'Dec 18 · 6pm' / '12/18/2026 18:00' -> (start, end) aware
    datetimes, or (None, None). A date without a year is the next one on or after today. ISO strings pass through."""
    t = ' '.join(str(text or '').split())
    if not t:
        return None, None
    d = parse_time(t, tz)
    if d:
        return d, None
    now = (now or datetime.now(ZoneInfo(tz))).astimezone(ZoneInfo(tz))
    y = mo = dd = None
    m = re.search(r'\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?', t, re.I)
    if m:
        mo, dd, y = _MON[m.group(1)[:3].lower()], int(m.group(2)), int(m.group(3)) if m.group(3) else None
    else:
        m = re.search(r'\b(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?\b', t)
        if m:
            mo, dd = int(m.group(1)), int(m.group(2))
            y = int(m.group(3)) if m.group(3) else None
            if y and y < 100:
                y += 2000
    if not mo or not (1 <= mo <= 12 and 1 <= dd <= 31):
        return None, None
    if y is None:
        y = now.year if (mo, dd) >= (now.month, now.day) else now.year + 1
    times = re.findall(r'\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?\b', t[m.end():], re.I) or \
        [(h, mi, '') for h, mi in re.findall(r'\b([01]?\d|2[0-3]):([0-5]\d)\b', t[m.end():])]

    def at(h, mi, ap):
        h, mi = int(h), int(mi or 0)
        if ap:
            h = h % 12 + (12 if ap.lower() == 'p' else 0)
        try:
            return datetime(y, mo, dd, h, mi, tzinfo=ZoneInfo(tz))
        except ValueError:
            return None
    if not times:
        return None, None            # a date with no time can't be placed on a calendar honestly
    start = at(*times[0])
    end = at(*times[1]) if len(times) > 1 else None
    if start and end and end < start:
        end = None
    return start, end
