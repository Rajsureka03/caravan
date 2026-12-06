"""Eventbrite public city listing pages (Nov 29, 2026, Raj: page collection instead of the token-only API).

Reads https://www.eventbrite.com/d/<st>--<city-slug>/<keyword>-events/ for each city and keyword, through the polite client
(robots.txt honoured, 1 request/second per site, 12 h cache, honest User-Agent). Each page embeds its search results as
window.__SERVER_DATA__ (search_data.events.results: name, start/end date+time, timezone, primary_venue with lat/lon,
summary, url, id); the ItemList JSON-LD block is used as a fallback (date only). If EVENTBRITE_TOKEN is set, the official
API adapter (eventbrite_api.py) runs too, for the organizers listed in config.
"""
import json
import re
import urllib.parse

import http_client as H
import normalize as N
from sources import eventbrite_api

SOURCE = 'Eventbrite'
KEYWORDS = ['international', 'cultural', 'language-exchange']


def _slug(city):
    name, st = [x.strip() for x in city.split(',')]
    return '%s--%s' % (st.lower(), re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-'))


def _server_data(text):
    i = text.find('window.__SERVER_DATA__')
    if i < 0:
        return None
    s = text.find('{', i)
    try:
        d, _ = json.JSONDecoder().raw_decode(text[s:])
        return d
    except ValueError:
        return None


def _ld_items(text):
    out = []
    for b in re.findall(r'<script type="application/ld\+json">(.*?)</script>', text, re.S):
        try:
            d = json.loads(b)
        except ValueError:
            continue
        if isinstance(d, dict) and d.get('@type') == 'ItemList':
            out += [x.get('item') or {} for x in d.get('itemListElement', [])]
    return out


def _ll(v):
    try:
        a = (v or {}).get('address') or {}
        lat, lon = float(a.get('latitude')), float(a.get('longitude'))
        return [round(lat, 5), round(lon, 5)]
    except (TypeError, ValueError):
        return None


def collect(cities, log, max_pages=1, organizers=(), series=()):
    out = []
    for city in cities:
        for kw in KEYWORDS:
            url = 'https://www.eventbrite.com/d/%s/%s-events/' % (_slug(city), kw)
            try:
                text = H.fetch(url, quiet_404=True)
            except (H.Blocked, H.FetchError) as e:
                log('Eventbrite %s %s: %s' % (city, kw, e))
                continue
            d = _server_data(text) or {}
            res = (((d.get('search_data') or {}).get('events') or {}).get('results')) or []
            if res:
                for x in res:
                    if x.get('is_online_event'):
                        continue
                    tz = x.get('timezone') or None
                    st = '%sT%s:00' % (x.get('start_date'), x.get('start_time') or '00:00') if x.get('start_date') else None
                    en = '%sT%s:00' % (x.get('end_date'), x.get('end_time') or '00:00') if x.get('end_date') else None
                    v = x.get('primary_venue') or {}
                    a = v.get('address') or {}
                    venue = ', '.join(p for p in (v.get('name'), a.get('address_1'), a.get('city')) if p)
                    org = (x.get('primary_organizer') or {}).get('name', '')
                    ta = x.get('ticket_availability') or {}
                    free = ta.get('is_free') if isinstance(ta.get('is_free'), bool) else None
                    ev = N.build(SOURCE, 'Eventbrite', city, x.get('name'), st, en, venue=venue, host=org, url=x.get('url', ''),
                                 description=x.get('summary') or '', free=free, online=False, uid=x.get('id'), tz=tz)
                    if ev:
                        ll = _ll(v)
                        if ll:
                            ev['ll'] = ll
                        out.append(ev)
            else:   # fallback: the ItemList JSON-LD (dates only)
                for it in _ld_items(text):
                    loc = it.get('location') or {}
                    a = loc.get('address') or {}
                    ev = N.build(SOURCE, 'Eventbrite', city, it.get('name'), it.get('startDate'), it.get('endDate'), all_day=True,
                                 venue=', '.join(p for p in (loc.get('name'), a.get('streetAddress'), a.get('addressLocality')) if p),
                                 url=it.get('url', ''), description=it.get('description') or '', uid=it.get('url'))
                    if ev:
                        out.append(ev)
    if eventbrite_api._token():   # official API too, when a token exists
        out += eventbrite_api.collect(cities, log, organizers=organizers, series=series)
    return out
