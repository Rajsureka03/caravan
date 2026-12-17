"""Checks a Crawl4AI run end to end (Dec 17, 2026). Exit 0 only when every step passes.

    python3 verify_scrape.py            # store + events.json + the Worker's /api/events (vitest, needs caravan-next deps)
    python3 verify_scrape.py --no-api   # store + events.json only (GitHub Actions)

1. Scraped: at least 5 upcoming Metro Atlanta events in out/crawl-events.db, each with a start time and an https link.
2. Deduplicated: no two live events share a canonical_id or the same title at the same minute.
3. Stored for the app: at least 5 of them in ../prototype-v2/events.json (ids "cx-…").
4. Returned by the API: caravan-next/apps/search/test/crawl-api.test.ts calls GET /api/events on that file.
"""
import json
import os
import sqlite3
import subprocess
import sys
from collections import Counter
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
METRO = 'Atlanta, GA'


def main(argv):
    ok = True
    now = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%MZ')
    db = sqlite3.connect(os.path.join(HERE, 'out', 'crawl-events.db'))
    rows = db.execute('select canonical_id, title, start_time, start_utc, title_start, registration_url, source_platform, venue_name from events '
                      'where archived=0 and metro=? and start_utc>=?', (METRO, now)).fetchall()
    real = [r for r in rows if (r[5] or '').startswith('https://')]
    print('1. scraped: %d upcoming %s events with an https link (%s)' % (len(real), METRO, dict(Counter(r[6] for r in real))))
    for r in real[:5]:
        print('     %s  %s' % (r[2], r[1]))
    ok &= len(real) >= 5
    dup_ids = len(rows) - len({r[0] for r in rows})
    # Same title at the same minute is a repeat only at the same place (or with no place): the library runs the same
    # session at several branches at once, and those are separate events.
    by_ts = {}
    for r in rows:
        by_ts.setdefault(r[4], []).append(' '.join((r[7] or '').lower().split()))
    dup_ts = 0
    for ts, venues in by_ts.items():
        if len(venues) > 1 and (len(set(venues)) < len(venues) or '' in venues):
            dup_ts += 1
            print('     repeated: %s at %s' % (ts, venues))
    print('2. deduplicated: %d repeated ids, %d repeated title+minute at the same place' % (dup_ids, dup_ts))
    ok &= dup_ids == 0 and dup_ts == 0
    with open(os.path.join(os.path.dirname(HERE), 'prototype-v2', 'events.json'), encoding='utf-8') as f:
        ev = json.load(f)
    shipped = {e['id'] for lst in ev['cities'].get(METRO, {}).get('ev', {}).values() for e in lst
               if (str(e.get('id', '')).startswith('cx-') or e.get('cid')) and e.get('start', '') >= datetime.now().astimezone().isoformat()[:16]}
    print('3. in events.json (%s): %d crawled upcoming events for %s' % (ev.get('generated'), len(shipped), METRO))
    ok &= len(shipped) >= 5
    if '--no-api' not in argv:
        app = os.path.join(os.path.dirname(HERE), 'caravan-next', 'apps', 'search')
        r = subprocess.run(['npx', 'vitest', 'run', 'test/crawl-api.test.ts'], cwd=app, capture_output=True, text=True)
        out = r.stdout + r.stderr
        lines = [l for l in out.splitlines() if 'crawled events returned' in l or l.startswith('  20') or 'Tests' in l]
        print('4. /api/events:\n' + '\n'.join('     ' + l.strip() for l in lines))
        ok &= r.returncode == 0 and 'skipped' not in ''.join(lines)
    print('PASS' if ok else 'FAIL')
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
