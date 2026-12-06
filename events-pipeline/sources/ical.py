"""Public iCalendar (.ics) feeds, e.g. international-student offices and multicultural centers.

Minimal RFC 5545 reader: unfolds lines, reads VEVENT SUMMARY/DTSTART/DTEND/LOCATION/DESCRIPTION/
URL/UID/STATUS/CLASS/ORGANIZER. Recurring rules (RRULE) are not expanded; only the listed instance.
"""
import re
from datetime import datetime, date
from zoneinfo import ZoneInfo

import http_client as H
import normalize as N

SOURCE = 'iCal'


def _unescape(v):
    return v.replace('\\n', '\n').replace('\\N', '\n').replace('\\,', ',').replace('\\;', ';').replace('\\\\', '\\')


def _dt(value, params, tz):
    """Return (datetime, all_day)."""
    v = value.strip()
    if 'VALUE=DATE' in params or re.fullmatch(r'\d{8}', v):
        d = datetime.strptime(v[:8], '%Y%m%d').replace(tzinfo=ZoneInfo(tz))
        return d, True
    zone = None
    m = re.search(r'TZID=("?)([^;:"]+)\1', params)
    if m:
        try:
            zone = ZoneInfo(m.group(2))
        except Exception:
            zone = ZoneInfo(tz)
    if v.endswith('Z'):
        d = datetime.strptime(v[:15], '%Y%m%dT%H%M%S').replace(tzinfo=ZoneInfo('UTC'))
    else:
        d = datetime.strptime(v[:15], '%Y%m%dT%H%M%S').replace(tzinfo=zone or ZoneInfo(tz))
    return d, False


def parse(text, tz):
    text = re.sub(r'\r?\n[ \t]', '', text)  # unfold
    events, cur = [], None
    for line in text.splitlines():
        if line == 'BEGIN:VEVENT':
            cur = {}
        elif line == 'END:VEVENT':
            if cur is not None:
                events.append(cur)
            cur = None
        elif cur is not None and ':' in line:
            head, val = line.split(':', 1)
            name, _, params = head.partition(';')
            name = name.upper()
            if name in ('DTSTART', 'DTEND'):
                try:
                    cur[name] = _dt(val, params, tz)
                except ValueError:
                    pass
            elif name == 'CATEGORIES':
                cur.setdefault('CATEGORIES', []).extend(c.strip() for c in val.split(','))
            elif name == 'ORGANIZER':
                m = re.search(r'CN=("?)([^;:"]+)\1', params)
                cur['ORGANIZER'] = m.group(2) if m else ''
            else:
                cur[name] = _unescape(val)
    return events


def probe(url):
    try:
        text = H.fetch(url, quiet_404=True)
    except (H.Blocked, H.FetchError):
        return None
    return url if 'BEGIN:VCALENDAR' in text[:2000] else None


def collect(feed, tz):
    text = H.fetch(feed['url'])
    out = []
    for v in parse(text, tz):
        if 'DTSTART' not in v:
            continue
        if v.get('CLASS', 'PUBLIC').upper() in ('PRIVATE', 'CONFIDENTIAL'):
            continue
        start, all_day = v['DTSTART']
        end = v.get('DTEND', (None, False))[0]
        loc = v.get('LOCATION', '')
        online = bool(re.search(r'\b(online|virtual|zoom|teams|webex)\b', loc, re.I)) or loc.startswith('http')
        online = online or bool(re.match(r'[\w.-]+\.(com|edu|org|net|us)\b', loc)) or (
            not loc and bool(re.search(r'\b(virtual|online|webinar|zoom)\b', v.get('SUMMARY', ''), re.I)))
        cats = v.get('CATEGORIES', [])
        ev = N.build(
            feed.get('source', SOURCE), feed['name'], feed['city'], v.get('SUMMARY'), start, end, all_day=all_day,
            venue='' if online else loc, host=v.get('ORGANIZER') or feed.get('host', ''),
            url=v.get('URL', '') or feed.get('page', ''), description=v.get('DESCRIPTION', ''), online=online,
            base_tags=['cultural'] if any(re.search(r'cultur', c, re.I) for c in cats) else [],
            school=feed.get('school', ''), uid=v.get('UID'), tz=tz, status=v.get('STATUS'))
        if ev:
            if feed.get('source') == 'Meetup' and not online:
                pl = _meetup_place(feed, (v.get('SUMMARY') or '') + ' ' + (v.get('DESCRIPTION') or '')[:600])
                if pl:
                    ev['ll'], ev['ll_approx'] = [pl[0], pl[1]], True
                    if not ev.get('venue'):
                        ev['venue'] = pl[2]
            out.append(ev)
    return out


def _meetup_place(feed, text):
    """Nov 24, 2026: usual meeting place of a Meetup group (config.MEETUP_PLACE_RULES / MEETUP_PLACES), or None."""
    import config
    for rx, pl in getattr(config, 'MEETUP_PLACE_RULES', []):
        if re.search(rx, text, re.I):
            return pl
    m = re.search(r'meetup\.com/([^/]+)/', feed.get('url', ''))
    return getattr(config, 'MEETUP_PLACES', {}).get(m.group(1).lower()) if m else None
