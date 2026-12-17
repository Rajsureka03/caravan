"""Turning a fetched page into canonical events (Dec 17, 2026). Pure functions: no network, so they are unit-tested.

Order (cheapest first, the model never reads raw HTML):
  1. JSON-LD `Event` data on the page (Eventbrite, Meetup and Luma event pages, most calendars).
  2. iCal text (`.ics` feeds).
  3. Rows from a Crawl4AI JsonCssExtractionStrategy schema (custom boards without structured data).
  4. Rows from the local model (LLMExtractionStrategy). Each row is checked against the page text before it is kept:
     its title must be on the page, its date must be on the page, a price only when the page shows it, the link only
     when the page links it. Anything that fails is dropped (no invented events).
"""
import html as _html
import json
import re
from datetime import datetime

from . import canonical as C

_LD = re.compile(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', re.S | re.I)


def _loads(s):
    s = _html.unescape(s.strip())
    try:
        return json.loads(s)
    except ValueError:
        try:
            return json.loads(re.sub(r',\s*([}\]])', r'\1', s.replace('\n', ' ')))
        except ValueError:
            return None


def _is_event(t):
    ts = t if isinstance(t, list) else [t]
    return any(isinstance(x, str) and (x == 'Event' or x.endswith('Event')) for x in ts)


def json_ld_nodes(page_html):
    """(events, urls): Event objects found anywhere in the page's JSON-LD, and item URLs from ItemLists without data."""
    events, urls = [], []

    def walk(n):
        if isinstance(n, list):
            for x in n:
                walk(x)
        elif isinstance(n, dict):
            if _is_event(n.get('@type')):
                events.append(n)
                return
            if n.get('@type') == 'ListItem' and isinstance(n.get('url'), str) and not isinstance(n.get('item'), dict):
                urls.append(n['url'])
            if n.get('@type') == 'ListItem' and isinstance(n.get('item'), str):
                urls.append(n['item'])
            for k in ('@graph', 'itemListElement', 'item', 'mainEntity', 'subEvent', 'event', 'events'):
                if k in n:
                    walk(n[k])
    for m in _LD.finditer(page_html or ''):
        walk(_loads(m.group(1)))
    return events, urls


def _first(v):
    return v[0] if isinstance(v, list) and v else v


def _place(loc):
    """(venue_name, address, city, state) from a JSON-LD location (Place, PostalAddress, text or a list)."""
    locs = loc if isinstance(loc, list) else [loc]
    for l in locs:
        if isinstance(l, str) and l.strip():
            a, c, s = C.split_address(l)
            return None, a, c, s
        if not isinstance(l, dict) or l.get('@type') == 'VirtualLocation':
            continue
        name = l.get('name')
        ad = l.get('address')
        if isinstance(ad, dict):
            street = ad.get('streetAddress') or ''
            city = ad.get('addressLocality') or None
            state = ad.get('addressRegion') or None
            if state and len(state) > 2:
                state = C.STATE_ABBR.get(state.lower(), state)
            tail = [p for p in (city, ' '.join(x for x in (state or '', ad.get('postalCode') or '') if x)) if p]
            if city and street and city.lower() in street.lower():
                tail = []                                  # Eventbrite's streetAddress is already the full address
            parts = [p for p in [street, *tail] if p]
            return (name or None), (', '.join(parts) or None), city, state
        if isinstance(ad, str):
            a, c, s = C.split_address(ad)
            return (name or None), a, c, s
        if name:
            return name, None, None, None
    return None, None, None, None


def date_only(node):
    """Listing pages (Eventbrite city pages) often give a date with no time: the event page has the time."""
    return bool(re.fullmatch(r'\d{4}-\d{2}-\d{2}', str(node.get('startDate') or '').strip()))


def from_json_ld(node, page_url, platform, tz=C.DEFAULT_TZ):
    if str(node.get('eventStatus', '')).endswith(('EventCancelled', 'EventPostponed')):
        return None
    if date_only(node):
        return None                                  # never placed at midnight; the worker opens the event page instead
    venue, addr, city, state = _place(node.get('location'))
    desc = node.get('description') or ''
    offers = node.get('offers')
    offers = offers if isinstance(offers, list) else [offers] if isinstance(offers, dict) else []
    ptype, pamt = C.price_from(offers, node.get('isAccessibleForFree') in (True, 'true', 'True'), C.plain(desc))
    url = node.get('url') or (offers[0].get('url') if offers else None) or page_url
    if isinstance(url, list):
        url = url[0] if url else page_url
    ltype = C.location_type_from(node.get('eventAttendanceMode'), node.get('location'), venue, addr, C.plain(desc))
    return C.build(title=node.get('name'), start=node.get('startDate'), end=node.get('endDate'), description=desc, details_md=desc,
                   location_type=ltype, venue_name=venue, address=addr, city=city, state=state, price_type=ptype, price_amount=pamt,
                   source_platform=C.platform_of(url) if platform == 'web' else platform, registration_url=url, tz=tz)


def from_ical(rows, feed_url, tz=C.DEFAULT_TZ):
    """Rows from sources.ical.parse (VEVENT dicts) -> canonical events."""
    out = []
    for r in rows:
        if re.search(r'cancel', str(r.get('STATUS', '')), re.I):
            continue
        desc = C.plain(_html.unescape(r.get('DESCRIPTION', '')))
        loc = re.sub(r'\s+-\s+', ', ', C.plain(_html.unescape(r.get('LOCATION', '')))).strip(' ,-')
        start, end = r.get('DTSTART'), r.get('DTEND')
        if isinstance(start, tuple):                 # sources.ical.parse gives (datetime, all_day)
            if start[1]:
                continue                            # all-day items (exhibits, closures) have no time to show
            start = start[0]
        if isinstance(end, tuple):
            end = end[0]
        url = r.get('URL') or ''
        if url and not url.startswith('http'):
            url = ''
        if not url:
            m = re.search(r'https?://\S+', desc)
            url = m.group(0).rstrip(').,') if m else feed_url
        venue, addr = (loc.split(',', 1)[0].strip() or None, loc or None) if loc else (None, None)
        _, city, state = C.split_address(loc)
        ltype = C.location_type_from(None, None, venue, addr, '%s %s' % (loc, desc))
        ptype, pamt = C.price_from(None, None, desc)
        e = C.build(title=r.get('SUMMARY'), start=start, end=end, description=desc, details_md=desc,
                    location_type=ltype, venue_name=venue, address=addr, city=city, state=state, price_type=ptype, price_amount=pamt,
                    source_platform='ics', registration_url=url, tz=tz)
        if e:
            out.append(e)
    return out


# ------------------------------------------------------------------ CSS and model rows
_MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']


def date_on_page(start, page_text):
    """True when the page shows this date in some common form (Dec 18 / December 18 / 12/18 / 2026-12-18)."""
    d = C.parse_time(start)
    if not d:
        return False
    t = ' '.join((page_text or '').lower().split())
    mon = _MONTHS[d.month - 1]
    pats = [r'\b%s\.?\s+0?%d\b' % (mon[:3], d.day), r'\b%s\s+0?%d\b' % (mon, d.day), r'\b0?%d\s+%s' % (d.day, mon[:3]),
            r'\b0?%d/0?%d\b' % (d.month, d.day), d.strftime('%Y-%m-%d')]
    return any(re.search(p, t) for p in pats)


def title_on_page(title, page_text):
    k = C.norm_key(title)
    return len(k) >= 3 and k in C.norm_key(page_text)


def from_row(row, page_url, page_text, page_links, platform, tz=C.DEFAULT_TZ, strict=True):
    """A CSS or model row {title, start_time, end_time, venue_name, address, price, url, description, online} -> event.

    strict=True (the model's rows): every field must be backed by the page, or the row (or that field) is dropped."""
    if not isinstance(row, dict):
        return None
    title, start = row.get('title'), row.get('start_time') or row.get('start') or row.get('date')
    if not title or not start:
        return None
    if strict and not (title_on_page(title, page_text) and date_on_page(start, page_text)):
        return None
    end = row.get('end_time') or row.get('end')
    if strict and re.fullmatch(r'\s*\d{4}-\d{2}-\d{2}(?:[T ]00:00(?::00)?)?\s*', str(start)):
        return None                                        # model gave a date with no time: never placed at midnight
    if C.parse_time(start, tz) is None:                    # board text like "Thu, Dec 18 · 6:00 PM - 8:00 PM"
        start, end2 = C.parse_human(start, tz)
        if start is None:
            return None
        end = end or end2
    url = (row.get('url') or row.get('registration_url') or '').strip()
    if url and url.startswith('/'):
        from urllib.parse import urljoin
        url = urljoin(page_url, url)
    if strict and url and C.canonical_url(url) not in {C.canonical_url(l) for l in page_links}:
        url = ''
    url = url or page_url
    desc = row.get('description') or ''
    price_text = str(row.get('price') or '')
    if strict and price_text and price_text.lower() != 'free' and price_text not in (page_text or ''):
        price_text = ''
    ptype, pamt = C.price_from(None, True if price_text.lower().strip() == 'free' else None, price_text or (desc if not strict else ''))
    venue, addr = row.get('venue_name') or row.get('venue'), row.get('address')
    if strict:
        venue = venue if venue and C.norm_key(venue) in C.norm_key(page_text) else None
        addr = addr if addr and C.norm_key(addr) in C.norm_key(page_text) else None
    online = row.get('online')
    ltype = 'virtual' if online is True and not venue else C.location_type_from(None, None, venue, addr, desc)
    return C.build(title=title, start=start, end=end, description=desc, details_md=desc,
                   location_type=ltype, venue_name=venue, address=addr, price_type=ptype, price_amount=pamt,
                   source_platform=platform, registration_url=url, tz=tz)


def upcoming(events, now=None):
    now = now or datetime.now().astimezone()
    out = []
    for e in events:
        if not e:
            continue
        last = C.parse_time(e['end_time'] or e['start_time'])
        if last and last >= now:
            out.append(e)
    return out


def luma_links(html, base='https://luma.com/'):
    """Luma pages (a city, a calendar) list events only in the page's __NEXT_DATA__ app state; each event page has JSON-LD.
    -> (event page URLs in Georgia, calendar page URLs). Events whose place is outside Georgia are skipped, so a
    calendar that also hosts events in other cities doesn't add them to Atlanta."""
    m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', html or '', re.S)
    if not m:
        return [], []
    try:
        data = json.loads(m.group(1))
    except ValueError:
        return [], []
    events, cals = [], []

    def walk(o):
        if isinstance(o, dict):
            ev = o.get('event') if isinstance(o.get('event'), dict) else None
            if ev and str(ev.get('api_id', '')).startswith('evt-') and ev.get('url'):
                geo = ev.get('geo_address_info') or {}
                where = ' '.join(str(geo.get(k) or '') for k in ('region', 'full_address', 'city_state'))
                if re.search(r'\bGeorgia\b|, GA\b', where) and not re.search(r'\b(Tbilisi|Batumi)\b', where):
                    events.append(base + str(ev['url']).strip('/'))
            cal = o.get('calendar') if isinstance(o.get('calendar'), dict) else None
            if cal and cal.get('slug'):
                cals.append(base + str(cal['slug']).strip('/'))
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(data)
    uniq = lambda L: list(dict.fromkeys(L))
    return uniq(events), uniq(cals)
