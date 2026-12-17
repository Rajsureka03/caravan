#!/bin/bash
# Sets up the Mac's 12-hour events refresh (Dec 17, 2026): a clone of the repo outside Downloads at ~/caravan-events and
# the launchd job com.caravan.events-crawl (7:47 and 19:47; a run missed while the Mac sleeps happens when it wakes).
# Run it again to update the job. Remove: launchctl bootout gui/$(id -u)/com.caravan.events-crawl
set -euo pipefail
DIR="$HOME/caravan-events"
[ -d "$DIR/.git" ] || git clone -q --filter=blob:none https://github.com/Rajsureka03/caravan.git "$DIR"
git -C "$DIR" fetch -q origin main && git -C "$DIR" checkout -q -B main origin/main
PL="$HOME/Library/LaunchAgents/com.caravan.events-crawl.plist"
sed -e "s#__DIR__#$DIR#g" -e "s#__HOME__#$HOME#g" "$DIR/events-pipeline/com.caravan.events-crawl.plist" > "$PL"
launchctl bootout "gui/$(id -u)/com.caravan.events-crawl" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PL"
echo "installed: $PL -> $DIR/events-pipeline/mac-refresh.sh"
