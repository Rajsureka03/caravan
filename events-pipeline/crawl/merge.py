"""Crawled events -> the pipeline's event shape, merged with the other sources (Dec 17, 2026).

Both collect.py (daily, every other source) and scrape_events.py (every 12 h, Crawl4AI) call merged(), so whichever
runs last writes an events.json holding both. A crawled event that a calendar already lists (same title, same day,
same city) is kept once (normalize.dedupe); its price, address and topics fill in the gaps.
"""
import os
from datetime import timedelta

import normalize as N
from crawl import canonical as C
from crawl.store import Store

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CRAWL_WINDOW_DAYS = 90   # Dec 17, 2026: crawled events are kept up to 90 days ahead (calendars: N.WINDOW_DAYS)
DB = os.path.join(HERE, 'out', 'crawl-events.db')
LABEL = {'luma': 'Luma', 'meetup': 'Meetup', 'eventbrite': 'Eventbrite', 'ics': 'iCal', 'web': 'Web'}


def to_pipeline(r):
    sd = C.parse_time(r['start_time'])
    ed = C.parse_time(r['end_time']) if r['end_time'] else None
    if sd is None or sd > N.now_utc() + timedelta(days=CRAWL_WINDOW_DAYS):
        return None
    desc = r['description'] or ''
    regions, tags, cgroup = N.culture(r['title'], '', desc, [])
    src = (r.get('sources') or [{}])[0]
    venue = r['venue_name'] or ('Online' if r['location_type'] == 'virtual' else '')
    return {
        'id': 'cx-' + r['canonical_id'][:16],
        'title': r['title'], 'start': r['start_time'], 'end': r['end_time'] if ed else None, 'all_day': False,
        'city': r['metro'], 'venue': venue, 'host': '', 'url': r['registration_url'],
        'source': LABEL.get(r['source_platform'], 'Web'), 'source_name': src.get('source_label') or LABEL.get(r['source_platform'], 'Web'),
        'description': desc[:400],
        'free': True if r['price_type'] == 'free' else False if r['price_type'] == 'paid' else None,
        'online': r['location_type'] == 'virtual', 'tags': tags, 'regions': regions, 'cultural_group': cgroup, 'school': '',
        # Canonical fields the app shows (slim() passes them through when present).
        'cid': r['canonical_id'], 'topics': r['tags'], 'price': r['price_amount'], 'loc': r['location_type'],
        'addr': r['address'] or '', 'via': sorted({LABEL.get(s['platform'], 'Web') for s in r.get('sources') or []}),
    }


def crawled(path=DB):
    if not os.path.exists(path):
        return []
    s = Store(path)
    try:
        return [e for e in (to_pipeline(r) for r in s.active()) if e]
    finally:
        s.close()


def merged(base, path=DB):
    """base (pipeline events without crawled ones) + crawled -> one deduped list. Gaps filled both ways."""
    extra = crawled(path)
    if not extra:
        return base
    by_key = {}
    for e in extra:
        by_key[(N.norm_title(e['title']), e['start'][:10], e['city'])] = e
    for b in base:                                  # a calendar already lists it: lend it the canonical fields
        x = by_key.get((N.norm_title(b['title']), b['start'][:10], b['city']))
        if x:
            for k in ('cid', 'topics', 'price', 'loc', 'addr', 'via'):
                b.setdefault(k, x[k])
            if b.get('free') is None and x['free'] is not None:
                b['free'] = x['free']
    return N.dedupe([b for b in base if not str(b.get('id', '')).startswith('cx-')] + extra)
