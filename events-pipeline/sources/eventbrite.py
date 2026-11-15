"""Eventbrite - official API v3 only (Eventbrite's Terms forbid scraping eventbrite.com pages).

Needs EVENTBRITE_TOKEN (a private OAuth token). Eventbrite retired its public event *search*
endpoint in 2020, so the API can only list events of known organizers or venues: put their IDs in
EVENTBRITE_ORG_IDS (comma-separated organization IDs) and/or EVENTBRITE_VENUE_IDS.
Without a token this adapter logs "skipped: no token" and returns nothing.
"""
import os
import re

import http_client as H
import normalize as N

SOURCE = 'Eventbrite'
API = 'https://www.eventbriteapi.com/v3'


def _city_key(venue, cities):
    addr = (venue or {}).get('address') or {}
    city, st = addr.get('city') or '', addr.get('region') or ''
    if not city:
        return None
    key = '%s, %s' % (city, st)
    return key  # cities outside config.CITIES keep their own name


def collect(cities, log, max_pages=5):
    token = os.environ.get('EVENTBRITE_TOKEN', '').strip()
    if not token:
        log('Eventbrite: skipped: no token')
        return []
    hdr = {'Authorization': 'Bearer ' + token}
    ids = [('organizations', x.strip()) for x in os.environ.get('EVENTBRITE_ORG_IDS', '').split(',') if x.strip()]
    ids += [('venues', x.strip()) for x in os.environ.get('EVENTBRITE_VENUE_IDS', '').split(',') if x.strip()]
    if not ids:
        log('Eventbrite: token set but no EVENTBRITE_ORG_IDS / EVENTBRITE_VENUE_IDS; nothing to list')
        return []
    out = []
    for kind, i in ids:
        cont = None
        for _ in range(max_pages):
            url = '%s/%s/%s/events/?status=live&time_filter=current_future&expand=venue,organizer&page_size=50' % (API, kind, i)
            if cont:
                url += '&continuation=' + cont
            try:
                d = H.api_request(url, headers=hdr)
            except H.FetchError as e:
                log('Eventbrite %s %s: %s' % (kind, i, e))
                break
            for e in d.get('events', []):
                if e.get('listed') is False or e.get('status') not in (None, 'live', 'started'):
                    continue
                city = _city_key(e.get('venue'), cities)
                online = bool(e.get('online_event'))
                if not city:
                    continue
                tz = (e.get('start') or {}).get('timezone') or 'UTC'
                v = e.get('venue') or {}
                ev = N.build(SOURCE, 'Eventbrite', city, (e.get('name') or {}).get('text'),
                             (e.get('start') or {}).get('utc'), (e.get('end') or {}).get('utc'),
                             venue=v.get('name', ''), host=(e.get('organizer') or {}).get('name', ''),
                             url=e.get('url', ''), description=(e.get('summary') or ''),
                             free=e.get('is_free') if isinstance(e.get('is_free'), bool) else None,
                             online=online, uid=e.get('id'), tz=tz)
                if ev:
                    out.append(ev)
            pg = d.get('pagination') or {}
            cont = pg.get('continuation')
            if not pg.get('has_more_items') or not cont:
                break
    return out
