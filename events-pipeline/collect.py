"""Caravan events collector - entry point.

    python3 collect.py              # discover feeds if feeds.json is missing, then collect
    python3 collect.py --discover   # re-probe candidate feeds first
    python3 collect.py --no-network # rebuild outputs from cache only (fails fetches that aren't cached)

Writes out/events-all.json, out/report.json and ../prototype-v2/events.json.
"""
import json
import os
import sys
import threading
import time
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import config  # noqa: E402
import discover  # noqa: E402
import http_client as H  # noqa: E402
import normalize as N  # noqa: E402
from sources import campusgroups, engage, eventbrite, ical, localist, luma, meetup  # noqa: E402

OUT = os.path.join(HERE, 'out')
PROTO = os.path.join(os.path.dirname(HERE), 'prototype-v2', 'events.json')
MAX_PAGES_PER_FEED = 5          # Localist pages (100 events each) per calendar host
MAX_PAGES_PER_SOURCE_CITY = 10  # shared budget when a city has several Localist hosts
LOG = []
_lock = threading.Lock()


def log(msg):
    line = time.strftime('%H:%M:%S ') + msg
    with _lock:
        LOG.append(line)
        print(line, flush=True)


def tz_of(city):
    return config.CITIES.get(city, (None, 'America/New_York'))[1]


def main(argv):
    t0 = time.time()
    if '--no-network' in argv:
        H.CACHE_TTL = 10 ** 9
    feeds = None
    if '--discover' not in argv and os.path.exists(discover.FEEDS):
        with open(discover.FEEDS, encoding='utf-8') as f:
            feeds = json.load(f)
    if feeds is None:
        feeds = discover.run(log)
    disc_errors = {h: len(v) for h, v in H.ERRORS.items()}   # probe misses: expected, reported apart
    H.ERRORS.clear()

    budget = defaultdict(lambda: MAX_PAGES_PER_SOURCE_CITY)
    jobs = []
    for f in feeds['engage']:
        jobs.append(('Campus Engage', f['url'], lambda f=f: engage.collect(f, tz_of(f['city']))))
    for f in feeds.get('campusgroups', []):
        jobs.append(('Campus Engage', f['url'], lambda f=f: campusgroups.collect(f, tz_of(f['city']))))
    localist_schools = set()
    for f in feeds['localist']:
        if f['school'] in localist_schools:   # calendar.x.edu and events.x.edu are often the same Localist site
            log('Localist %s: skipped, already have a Localist calendar for %s' % (f['host'], f['school']))
            continue
        localist_schools.add(f['school'])
        pages = min(MAX_PAGES_PER_FEED, budget[f['city']])
        budget[f['city']] -= pages
        if pages <= 0:
            log('Localist %s: skipped, page budget for %s used up' % (f['host'], f['city']))
            continue
        jobs.append(('Localist', f['host'], lambda f=f, p=pages: localist.collect(f, tz_of(f['city']), p)))
    for f in feeds['luma']:
        jobs.append(('Luma', 'luma.com/' + f['slug'], lambda f=f: luma.collect(f, tz_of(f['city']))))
    for f in feeds['ical']:
        jobs.append((f.get('source', 'iCal'), f['url'], lambda f=f: ical.collect(f, tz_of(f['city']))))
    jobs.append(('Eventbrite', 'pages', lambda: eventbrite.collect(config.CITIES, log, organizers=getattr(config, 'EVENTBRITE_ORGANIZERS', []), series=getattr(config, 'EVENTBRITE_SERIES', []))))
    jobs.append(('Meetup', 'pages', lambda: meetup.collect(config.CITIES, log)))   # Nov 29, 2026: public find pages

    # Nov 24, 2026: `--only Meetup,Eventbrite` refreshes just those sources and keeps every other source's events from
    # the last full run (out/events-all.json). A full run takes several minutes; this one takes seconds.
    only = None
    for k, x in enumerate(argv):
        if x == '--only' and k + 1 < len(argv):
            only = set(y.strip() for y in argv[k + 1].split(',') if y.strip())
    kept = []
    if only:
        jobs = [j for j in jobs if j[0] in only]
        prev = os.path.join(OUT, 'events-all.json')
        if os.path.exists(prev):
            with open(prev, encoding='utf-8') as f:
                kept = [e for e in json.load(f) if e.get('source') not in only]
        log('--only %s: %d feeds, keeping %d events from other sources' % (','.join(sorted(only)), len(jobs), len(kept)))
    raw, per_feed, failures = list(kept), {}, {}
    with ThreadPoolExecutor(16) as ex:
        futs = {ex.submit(fn): (src, name) for src, name, fn in jobs}
        for fut in as_completed(futs):
            src, name = futs[fut]
            try:
                evs = fut.result()
                per_feed['%s | %s' % (src, name)] = len(evs)
                raw.extend(evs)
                log('%-13s %-55s %4d events' % (src, name, len(evs)))
            except Exception as e:
                failures['%s | %s' % (src, name)] = '%s: %s' % (type(e).__name__, e)
                log('%-13s %-55s FAILED %s' % (src, name, e))

    events = N.dedupe(raw)
    for e in events:
        e.setdefault('school', '')
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, 'events-all.json'), 'w', encoding='utf-8') as f:
        json.dump(events, f, ensure_ascii=False, indent=1)

    by_src = Counter(e['source'] for e in events)
    by_city = Counter(e['city'] for e in events)
    by_region = Counter(r for e in events for r in e['regions'])
    report = {
        'generated': N.now_utc().astimezone().replace(microsecond=0).isoformat(),
        'runtime_seconds': round(time.time() - t0),
        'window_days': N.WINDOW_DAYS,
        'raw_events': len(raw),
        'events_after_dedupe': len(events),
        'per_source': dict(by_src.most_common()),
        'per_city': dict(by_city.most_common()),
        'per_region': dict(by_region.most_common()),
        'international_tagged': sum('international' in e['tags'] for e in events),
        'cultural_group_events': sum(e['cultural_group'] for e in events),
        'per_feed': dict(sorted(per_feed.items())),
        'feed_failures': failures,
        'errors_per_host': {h: {'count': len(v), 'sample': v[:5]} for h, v in sorted(H.ERRORS.items())},
        'http': H.STATS,
        'feeds_discovered': {k: len(feeds.get(k, [])) for k in ('engage', 'campusgroups', 'localist', 'luma', 'ical')},
        'candidates_rejected': feeds.get('rejected', []),
        'discovery_errors_per_host': disc_errors,
        'log': LOG,
    }
    with open(os.path.join(OUT, 'report.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=1)

    from crawl.merge import merged   # Crawl4AI events (scrape_events.py) stay in events.json after a daily collect
    events = merged(events)
    write_prototype(events, report)
    log('done: %d events (%d raw) in %d cities, %ds' % (len(events), len(raw), len(by_city), time.time() - t0))


def slim(e):
    x = {k: e.get(k) for k in ('id', 'title', 'start', 'end', 'venue', 'host', 'school', 'url', 'free', 'online', 'tags', 'source')}
    d = ' '.join(str(e.get('description') or '').split())   # shown in the app's event detail view
    x['desc'] = (d[:420].rsplit(' ', 1)[0] + '…') if len(d) > 420 else d
    for k in ('cid', 'topics', 'price', 'loc', 'addr', 'via'):   # canonical fields from the Crawl4AI worker (Dec 17, 2026)
        if e.get(k) not in (None, '', []):
            x[k] = e[k]
    if e.get('ll'):
        x['ll'] = e['ll']   # [lat, lon] of the venue, when the source gives one (Eventbrite)
        if e.get('ll_approx'):
            x['approx'] = True   # a Meetup group's usual meeting place, not this event's exact venue
    return x


def _utc(iso):
    """ISO start -> comparable UTC ISO string ('' when unparseable, so it sorts as past)."""
    from datetime import datetime, timezone
    try:
        d = datetime.fromisoformat(iso)
        if d.tzinfo is None:
            d = d.replace(tzinfo=timezone.utc)
        return d.astimezone(timezone.utc).isoformat()
    except Exception:
        return ''


# Calendar entries that aren't events people attend (fees, deadlines, attendance records)
import re as _re  # noqa: E402
ADMIN = _re.compile(r'\b(payments?|deposits?|deadlines?|attendance|sponsorship payments|registration fees?|tuition|invoices?|office closed|'
                    r'application (due|deadline)|add/drop|last day to)\b', _re.I)


def _dedupe_variants(evs):
    """'Trip payments - WB1', '- WB2', '- WB3' on the same day -> keep the first."""
    seen, out = set(), []
    for e in evs:
        k = (_re.sub(r'[\s\-–:|#(]*(wb\d+|session \d+|section \d+|part \d+|group [a-z0-9]+|\d+)\)?\s*$', '', (e['title'] or '').lower()).strip(), (e['start'] or '')[:10])
        if k in seen:
            continue
        seen.add(k); out.append(e)
    return out


# Nov 24, 2026: Meetup and Eventbrite events feed the app's Feed, so they get reserved slots in every bucket (campus
# calendars list hundreds of events and used to crowd them out), lose obvious promo spam, and a weekly series shows
# its next two dates instead of filling a bucket.
COMMUNITY = ('Meetup', 'Eventbrite')
SPAM = _re.compile(r"\b(vip|bottle service|threesome|club'?g|hookah|twerk|18\+ party|21\+ party|strip|lingerie|speed dating)\b", _re.I)


def _community_clean(evs):
    seen, out = Counter(), []
    for e in evs:
        if e['source'] in COMMUNITY or e.get('cid'):
            if SPAM.search(e.get('title') or ''):
                continue
            k = _re.sub(r'[^a-z0-9]+', ' ', (e.get('title') or '').lower()).strip()
            seen[k] += 1
            if seen[k] > 2:
                continue
        out.append(e)
    return out


CRAWL_RESERVE = 150  # Dec 17, 2026: events found by the Crawl4AI worker (they carry a 'cid') get their own places


def _pick(L, cap, reserve, per_day=None):
    # Dec 11, 2026 (Raj): spread the picks over the coming weeks instead of keeping only the first `cap` by start time
    # (a busy city filled 60 slots with one or two days, which then expired). Community events keep their reserve.
    # Dec 17, 2026: crawled local events are kept on top of the cap (up to CRAWL_RESERVE), so campus calendars with
    # hundreds of entries no longer crowd them out; cities without crawled events are unchanged.
    crawl = [e for e in L if e.get('cid')][:CRAWL_RESERVE]
    taken = {id(e) for e in crawl}
    com = [e for e in L if e['source'] in COMMUNITY and id(e) not in taken][:reserve]
    taken |= {id(e) for e in com}
    others = [e for e in L if id(e) not in taken and e['source'] not in COMMUNITY]
    com = crawl + com
    room = cap - (len(com) - len(crawl))
    if not per_day:
        rest = others[:room]
    else:
        by_day = defaultdict(list)
        for e in others:
            by_day[(e['start'] or '')[:10]].append(e)
        rest, left = [], []
        for day in sorted(by_day):
            rest += by_day[day][:per_day]
            left += by_day[day][per_day:]
        rest = sorted(rest, key=lambda e: _utc(e['start']))[:room]
        if len(rest) < room:
            rest += sorted(left, key=lambda e: _utc(e['start']))[:room - len(rest)]
    return sorted(com + rest, key=lambda e: _utc(e['start']))



def write_prototype(events, report):
    from datetime import datetime, timezone  # noqa: F811 (local import keeps the module header untouched)
    cities = {}
    grouped = defaultdict(list)
    for e in events:
        grouped[e['city']].append(e)
    for city in sorted(grouped, key=lambda c: -len(grouped[c])):
        # only events that haven't started yet (ongoing multi-week items would otherwise fill the first slots)
        now_iso = datetime.now(timezone.utc).isoformat()
        evs = sorted((e for e in grouped[city] if _utc(e['start']) >= now_iso and not ADMIN.search(e['title'] or '')), key=lambda e: e['start'])
        evs = _dedupe_variants(evs)
        evs = _community_clean(evs)
        ll = config.CITIES.get(city, (None, None))[0]
        if ll is None or not evs:
            continue
        # "all" = events not tied to one culture ("Open to all" in the app)
        open_all = [e for e in evs if not e['regions']]
        n = {'all': len(open_all)}
        ev = {'all': [slim(e) for e in _pick(open_all, 90, 12, per_day=5)]}
        for r in N.TARGET_REGIONS:
            rs = [e for e in evs if r in e['regions']]
            if rs:
                n[r] = len(rs)
                ev[r] = [slim(e) for e in _pick(rs, 30, 8, per_day=3)]
        cities[city] = {'ll': ll, 'n': n, 'ev': ev}
    out = {
        'generated': report['generated'],
        'sources': report['per_source'],
        'cities': cities,
    }
    with open(PROTO, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    log('wrote %s (%d cities)' % (PROTO, len(cities)))


if __name__ == '__main__':
    main(sys.argv[1:])
