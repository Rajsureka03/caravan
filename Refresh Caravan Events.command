#!/bin/bash
# Refresh Caravan's events from Meetup, Eventbrite, Campus Labs Engage, campus calendars and Luma, then publish.
# Runs every morning by itself once "Install Daily Event Refresh.command" has been opened. Double-click to run it now.
# Log: events-pipeline/out/daily-refresh.log. If the new list looks broken (far fewer events, or not dated today),
# the old list is put back and nothing is published.
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
cd "$(dirname "$0")" || exit 1
ROOT="$PWD"; mkdir -p events-pipeline/out; LOG="$ROOT/events-pipeline/out/daily-refresh.log"
run() {
  echo "=== $(date) ==="
  cp prototype-v2/events.json events-pipeline/out/events-before-refresh.json || return 1
  (cd events-pipeline && python3 collect.py) || { echo "Collect failed; keeping the old events."; cp events-pipeline/out/events-before-refresh.json prototype-v2/events.json; return 1; }
  python3 - <<'PY' || { echo "New events failed the check; old events restored, nothing published."; cp events-pipeline/out/events-before-refresh.json prototype-v2/events.json; return 1; }
import json, datetime as dt, sys
new = json.load(open('prototype-v2/events.json')); old = json.load(open('events-pipeline/out/events-before-refresh.json'))
n = lambda d: sum(len(c.get('ev', {}).get('all', [])) for c in d['cities'].values())
today = dt.date.today().isoformat()
ok = new.get('generated', '')[:10] >= today and n(new) >= max(100, 0.5 * n(old))
print('events: %d (was %d), generated %s -> %s' % (n(new), n(old), new.get('generated'), 'OK' if ok else 'REJECTED'))
sys.exit(0 if ok else 1)
PY
  (cd prototype-v2 && python3 build.py countries-110m.json) || return 1
  (cd caravan-site && sh build.sh && npx --yes wrangler deploy) || { echo "Publish failed (is wrangler still logged in? Double-click 'Deploy Caravan Main Site.command' once)."; return 1; }
  echo "Published."
}
run >> "$LOG" 2>&1; status=$?
tail -n 4 "$LOG"
if [ -t 1 ]; then echo; echo "Done (status $status). Press any key to close."; read -n1; fi
exit $status
