"""Crawl4AI events runner (Dec 17, 2026).

    python scrape_events.py                 # every active source in sources.json, then update events.json
    python scrape_events.py --only luma-atlanta,norcross-city
    python scrape_events.py --no-llm        # never use the local model
    python scrape_events.py --list          # show the sources
    python scrape_events.py --no-export     # store only, leave events.json alone

Run with the Crawl4AI venv (see README): ~/caravan-job-tools/crawl-venv/bin/python scrape_events.py
Steps: 1. fetch every active URL  2. extract + normalize to the canonical schema  3. upsert into out/crawl-events.db by
canonical_id  4. archive past events  5. merge with the other sources' events into ../prototype-v2/events.json.
Writes out/crawl-report.json.
"""
import asyncio
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from crawl import canonical as C  # noqa: E402
from crawl.store import Store  # noqa: E402
from crawl.merge import DB  # noqa: E402
from collect import SPAM as PROMO  # noqa: E402

OUT = os.path.join(HERE, 'out')


def load_sources(path=os.path.join(HERE, 'sources.json')):
    with open(path, encoding='utf-8') as f:
        d = json.load(f)
    dflt = d.get('defaults', {})
    return [dict(dflt, **s) for s in d['sources']]


def source_key(ev, src):
    u = C.canonical_url(ev['registration_url'])
    if u and u != C.canonical_url(src['url']):
        return ev['source_platform'] + ':' + u
    # rows without their own link (calendars, boards): the source + title + start identify them
    return '%s:%s:%s' % (src['id'], C.norm_key(ev['title']), C.utc_minute(C.parse_time(ev['start_time'])))


def export(log):
    """Merge the store with the last collect.py run and rewrite events.json (collect.write_prototype)."""
    import collect
    from crawl.merge import merged
    base_path = os.path.join(OUT, 'events-all.json')
    rep_path = os.path.join(OUT, 'report.json')
    if not os.path.exists(base_path):
        log('no out/events-all.json yet: run collect.py once first; events stay in the store')
        return None
    with open(base_path, encoding='utf-8') as f:
        base = json.load(f)
    with open(rep_path, encoding='utf-8') as f:
        report = json.load(f)
    events = merged(base)
    from collections import Counter
    report['per_source'] = dict(Counter(e['source'] for e in events).most_common())
    report['generated'] = time.strftime('%Y-%m-%dT%H:%M:%S%z')
    report['generated'] = report['generated'][:-2] + ':' + report['generated'][-2:]
    collect.write_prototype(events, report)
    return sum(1 for e in events if str(e.get('id', '')).startswith('cx-'))


def main(argv):
    t0 = time.time()
    sources = load_sources()
    if '--list' in argv:
        for s in sources:
            print('%s %-22s %-8s %s' % ('on ' if s.get('active', True) else 'off', s['id'], s.get('kind', 'listing'), s['url']))
        return 0
    only = None
    if '--only' in argv:
        only = set(argv[argv.index('--only') + 1].split(','))
    from crawl import worker
    results, stats = asyncio.run(worker.run(sources, log=print, llm='--no-llm' not in argv, only=only))
    store = Store(DB)
    tally, per_source = {'new': 0, 'updated': 0, 'unchanged': 0, 'merged': 0}, {}
    for src, evs, note in results:
        for e in evs:
            if PROMO.search(e.get('title') or ''):        # adult / promo nights never enter the store (same list as collect.py)
                tally['skipped_promo'] = tally.get('skipped_promo', 0) + 1
                continue
            tally[store.upsert(e, source_key(e, src), src['metro'], src['name'])] += 1
        per_source[src['id']] = {'events': len(evs), 'how': note}
    archived = store.archive()
    promo = store.drop_matching(PROMO)                    # rows stored before Dec 17, 2026 filter
    if promo:
        tally['removed_promo'] = promo
    counts = store.counts()
    store.close()
    exported = None if '--no-export' in argv else export(print)
    rep = {'finished': time.strftime('%Y-%m-%dT%H:%M:%S'), 'seconds': round(time.time() - t0), 'upserts': tally, 'archived': archived,
           'store': counts, 'exported_to_events_json': exported, 'per_source': per_source, 'crawl': stats}
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, 'crawl-report.json'), 'w', encoding='utf-8') as f:
        json.dump(rep, f, indent=1)
    print('upserts %s · archived %d · store %s · in events.json %s · %ds' % (tally, archived, counts, exported, rep['seconds']))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
