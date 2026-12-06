"""Meetup public "find events" pages (Nov 29, 2026, Raj: page collection instead of the Meetup Pro API).

Reads https://www.meetup.com/find/?location=us--<st>--<City>&source=EVENTS&keywords=<kw> for each city and keyword through
the polite client (robots.txt honoured, 1 request/second, 12 h cache, honest User-Agent). The page embeds Next.js
__NEXT_DATA__ with an Apollo cache: Event:<id> {title, dateTime, description, eventUrl, eventType, venue{name,address,
city,state}, group{__ref}} and Group:<id> {name, urlname, timezone}. Online-only events are dropped.
Meetup group iCal feeds in feeds.json (source "Meetup") are read by the iCal adapter as before.
"""
import json
import re
import urllib.parse

import http_client as H
import normalize as N

SOURCE = 'Meetup'
KEYWORDS = ['international', 'cultural', 'language exchange']


def _page(url):
    text = H.fetch(url, quiet_404=True)
    m = re.search(r'<script id="__NEXT_DATA__" type="application/json"[^>]*>(.*?)</script>', text, re.S)
    if not m:
        raise H.FetchError('no __NEXT_DATA__ on ' + url)
    return (json.loads(m.group(1)).get('props') or {}).get('pageProps', {}).get('__APOLLO_STATE__') or {}


def collect(cities, log):
    out, seen = [], set()
    for city in cities:
        name, st = [x.strip() for x in city.split(',')]
        for kw in KEYWORDS:
            url = 'https://www.meetup.com/find/?' + urllib.parse.urlencode({'location': 'us--%s--%s' % (st.lower(), name), 'source': 'EVENTS', 'keywords': kw})
            try:
                ap = _page(url)
            except (H.Blocked, H.FetchError, ValueError) as e:
                log('Meetup %s %s: %s' % (city, kw, e))
                continue
            for k, e in ap.items():
                if not k.startswith('Event:') or e.get('id') in seen:
                    continue
                if e.get('eventType') == 'ONLINE' or not e.get('venue'):
                    continue
                seen.add(e.get('id'))
                g = ap.get(((e.get('group') or {}).get('__ref')) or '', {}) or {}
                v = e.get('venue') or {}
                venue = ', '.join(p.strip(', ') for p in (v.get('name'), v.get('address'), v.get('city')) if p)
                fee = e.get('feeSettings')
                ev = N.build(SOURCE, 'Meetup', city, e.get('title'), e.get('dateTime'), e.get('endTime'), venue=venue,
                             host=g.get('name', ''), url=e.get('eventUrl', ''), description=e.get('description') or '',
                             free=(fee is None), online=False, uid=e.get('id'), tz=g.get('timezone'))
                if ev:
                    out.append(ev)
    return out
