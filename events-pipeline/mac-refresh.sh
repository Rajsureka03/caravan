#!/bin/bash
# Every 12 hours on this Mac (launchd com.caravan.events-crawl, installed by install-mac-schedule.sh), Dec 17, 2026:
# full Crawl4AI run WITH the local model (Eventbrite, Explore Gwinnett, Atlanta Tech Village included), check it,
# save it to main, then deploy the events API (deploy-events.sh).
# It runs in its own clone outside Downloads (~/caravan-events): macOS blocks background jobs from reading Downloads.
# Log: ~/Library/Logs/caravan-events.log
set -uo pipefail
export PATH="/usr/local/bin:/opt/homebrew/bin:$HOME/bin:/usr/bin:/bin:/usr/sbin:/sbin" CRAWL4AI_NO_CLOUD_NOTICE=1
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 1
echo "=== $(date '+%Y-%m-%d %H:%M:%S')"
git fetch -q origin main && git reset -q --hard origin/main || { echo "could not update from GitHub"; exit 1; }
pgrep -x ollama >/dev/null || { (ollama serve >/dev/null 2>&1 &); sleep 5; }
PY="${CRAWL_PYTHON:-$HOME/caravan-job-tools/crawl-venv/bin/python}"
cd events-pipeline || exit 1
"$PY" scrape_events.py 2>&1 | grep -vE '^\[|Provider List|^\s*$' || true
if ! "$PY" verify_scrape.py --no-api; then
  echo "check failed: nothing saved or deployed"; git -C "$ROOT" reset -q --hard; exit 1
fi
cd "$ROOT"
git add events-pipeline/out/crawl-events.db events-pipeline/out/crawl-report.json prototype-v2/events.json
if ! git diff --cached --quiet; then
  git commit -q -m "events: Crawl4AI refresh (Mac, with local model)"
  pushed=0
  for i in 1 2 3; do
    if git push -q origin HEAD:main; then pushed=1; break; fi
    git pull -q --rebase origin main || { git rebase --abort 2>/dev/null; git fetch -q origin main; }
  done
  [ $pushed = 1 ] || { echo "could not push to main: nothing deployed"; exit 1; }
fi
bash events-pipeline/deploy-events.sh
