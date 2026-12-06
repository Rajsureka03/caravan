"""Eventbrite - official API v3 only (Eventbrite's Terms forbid scraping eventbrite.com pages).

Needs a private token: EVENTBRITE_TOKEN, or the token pasted into events-pipeline/eventbrite_token.txt (kept out of
the site and of git). Eventbrite retired its public event *search* endpoint in 2020, so the API can only list events of
known organizers, organizations or venues: config.EVENTBRITE_ORGANIZERS (organizer IDs from eventbrite.com/o/<name>-<id>
pages), plus EVENTBRITE_ORGANIZER_IDS / EVENTBRITE_ORG_IDS / EVENTBRITE_VENUE_IDS (comma-separated) if set.
Without a token this adapter logs "skipped: no token" and returns nothing.
"""
import os
import re

import http_client as H
import normalize as N

SOURCE = 'Eventbrite'
API = 'https://www.eventbriteapi.com/v3'


def _ll(venue):
    try:
        v = venue or {}
        a = v.get('address') or {}
        lat, lon = float(v.get('latitude') or a.get('latitude')), float(v.get('longitude') or a.get('longitude'))
        return [round(lat, 5), round(lon, 5)] if lat or lon else None
    except (TypeError, ValueError):
        return None


def _miles(a, b):
    import math
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 3958.8 * 2 * math.asin(math.sqrt(h))


def _city_key(venue, cities):
    addr = (venue or {}).get('address') or {}
    city, st = addr.get('city') or '', addr.get('region') or ''
    key = '%s, %s' % (city, st)
    if city and key in cities:
        return key
    # Nov 24, 2026: a venue in a suburb (Decatur, Cambridge, Brooklyn...) belongs to the nearest city Caravan covers,
    # if it's within 30 miles of it. The app then keeps only events within 10 miles of each member.
    ll = _ll(venue)
    if not ll:
        return None
    best = min(((_miles(ll, c[0]), k) for k, c in cities.items()), default=None)
    return best[1] if best and best[0] <= 30 else None


TOKEN_FILE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'eventbrite_token.txt')


def _token():
    t = os.environ.get('EVENTBRITE_TOKEN', '').strip()
    if not t and os.path.exists(TOKEN_FILE):
        with open(TOKEN_FILE, encoding='utf-8') as f:
            t = f.read().strip()
    return t


def collect(cities, log, max_pages=5, organizers=(), series=()):
    token = _token()
    if not token:
        log('Eventbrite: skipped: no token')
        return []
    hdr = {'Authorization': 'Bearer ' + token}
    ids = [('organizers', str(o[0]).strip()) for o in organizers if str(o[0]).strip()]
    ids += [('organizers', x.strip()) for x in os.environ.get('EVENTBRITE_ORGANIZER_IDS', '').split(',') if x.strip()]
    ids += [('organizations', x.strip()) for x in os.environ.get('EVENTBRITE_ORG_IDS', '').split(',') if x.strip()]
    ids += [('venues', x.strip()) for x in os.environ.get('EVENTBRITE_VENUE_IDS', '').split(',') if x.strip()]
    ids += [('series', str(x[0]).strip()) for x in series if str(x[0]).strip()]   # Nov 24: weekly/recurring events
    if not ids:
        log('Eventbrite: token set but no organizers in config.EVENTBRITE_ORGANIZERS (or EVENTBRITE_*_IDS); nothing to list')
        return []
    out = []
    for kind, i in ids:
        cont = None
        for _ in range(max_pages):
            if kind == 'organizers':   # GET /organizers/{id}/events/ takes order_by / only_public, not time_filter
                url = '%s/organizers/%s/events/?status=live&order_by=start_asc&only_public=true&expand=venue,organizer' % (API, i)
            elif kind == 'series':   # GET /series/{id}/events/ lists every date; past and unpublished ones are dropped below
                url = '%s/series/%s/events/?expand=venue,organizer' % (API, i)
            else:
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
                    ll = _ll(v)
                    if ll:
                        ev['ll'] = ll   # venue position: the app measures each member's distance to it
                    out.append(ev)
            pg = d.get('pagination') or {}
            cont = pg.get('continuation')
            if not pg.get('has_more_items') or not cont:
                break
    return out
