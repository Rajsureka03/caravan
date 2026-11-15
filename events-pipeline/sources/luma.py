"""Luma public city discover pages (https://luma.com/<city-slug>, formerly lu.ma).

The page embeds its data as Next.js __NEXT_DATA__ JSON: props.pageProps.initialData.data.events[]
with event{name,start_at,end_at,timezone,location_type,geo_address_info,url}, calendar{name},
hosts[], ticket_info{is_free}. One page per city; no pagination calls are made.
"""
import json
import re

import http_client as H
import normalize as N

SOURCE = 'Luma'
BASE = 'https://luma.com/'


def _data(slug):
    text = H.fetch(BASE + slug, quiet_404=True)
    m = re.search(r'<script id="__NEXT_DATA__" type="application/json"[^>]*>(.*?)</script>', text, re.S)
    if not m:
        raise H.FetchError('no __NEXT_DATA__ on ' + BASE + slug)
    d = json.loads(m.group(1))
    return d.get('props', {}).get('pageProps', {}).get('initialData', {}).get('data', {})


def probe(slug):
    try:
        d = _data(slug)
    except (H.Blocked, H.FetchError, ValueError):
        return None
    return slug if isinstance(d.get('events'), list) and d.get('place') else None


def collect(feed, tz):
    d = _data(feed['slug'])
    place = (d.get('place') or {}).get('name', feed['slug'])
    out = []
    for item in d.get('events', []):
        e = item.get('event') or {}
        if e.get('visibility') not in (None, 'public'):
            continue
        geo = e.get('geo_address_info') or {}
        online = e.get('location_type') == 'online' or not geo
        if online:          # online-only Luma events have no city: drop
            continue
        cal = item.get('calendar') or {}
        if cal.get('is_personal'):
            hosts = item.get('hosts') or []
            host = ', '.join(h.get('name', '') for h in hosts[:2] if h.get('name'))
        else:
            host = cal.get('name', '')
        ti = item.get('ticket_info') or {}
        free = ti.get('is_free') if isinstance(ti.get('is_free'), bool) else None
        venue = geo.get('address') or geo.get('short_address') or ''
        if geo.get('city') and geo.get('city') not in venue:
            venue = (venue + ', ' + geo['city']).strip(', ')
        ev = N.build(
            SOURCE, 'Luma ' + place, feed['city'], e.get('name'), e.get('start_at'), e.get('end_at'),
            venue=venue, host=host, url=BASE + e.get('url', ''), description=cal.get('description_short') or '',
            free=free, online=False, school='', uid=e.get('api_id'), tz=e.get('timezone') or tz)
        if ev:
            out.append(ev)
    return out
