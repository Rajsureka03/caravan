"""Localist university/city calendars: public JSON API at https://<host>/api/2/events."""
import re

import http_client as H
import normalize as N

SOURCE = 'Localist'
PP = 100


def api_url(host, page):
    return 'https://%s/api/2/events?days=%d&pp=%d&page=%d' % (host, N.WINDOW_DAYS, PP, page)


def probe(host):
    try:
        d = H.fetch_json(api_url(host, 1), quiet_404=True)
    except (H.Blocked, H.FetchError):
        return None
    if isinstance(d, dict) and isinstance(d.get('events'), list) and 'page' in d:
        return host
    return None


def collect(feed, tz, max_pages):
    host = feed['host']
    out = []
    for page in range(1, max_pages + 1):
        d = H.fetch_json(api_url(host, page))
        for wrap in d.get('events', []):
            e = wrap.get('event', {})
            if e.get('private') or e.get('status') not in (None, 'live') or e.get('rejected'):
                continue
            exp = (e.get('experience') or '').lower()
            online = exp == 'virtual'
            venue = ', '.join(x for x in [e.get('location_name') or '', e.get('room_number') or ''] if x)
            if online:
                venue = ''
            types = []
            for k, vals in (e.get('filters') or {}).items():
                if k in ('event_types', 'event_topic', 'event_topics', 'event_interests'):
                    types += [v.get('name', '') for v in vals or []]
            base = ['cultural'] if any(re.search(r'cultur|diversity|international|global', t, re.I) for t in types) else []
            depts = [x.get('name', '') for x in (e.get('departments') or [])]
            grp = e.get('group_name') or ''
            hostname = grp or (depts[0] if depts else '')
            url = e.get('localist_url') or e.get('url') or ''
            desc = e.get('description_text') or e.get('description') or ''
            for inst in e.get('event_instances', []):
                i = inst.get('event_instance', {})
                ev = N.build(
                    SOURCE, feed['school'] + ' calendar', feed['city'], e.get('title'), i.get('start'), i.get('end'),
                    all_day=i.get('all_day'), venue=venue, host=hostname, url=url,
                    description=desc + ' ' + ' '.join(types), free=e.get('free') if e.get('free') is True else None,
                    online=online, base_tags=base, school=feed['school'], uid='%s-%s' % (e.get('id'), i.get('id')),
                    tz=tz)
                if ev:
                    ev['description'] = N.plain(desc, 400)
                    out.append(ev)
        pg = d.get('page') or {}
        if not pg.get('next_page') or page >= (pg.get('total') or 0):   # 'total' = number of pages
            break
    return out
