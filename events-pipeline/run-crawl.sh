#!/bin/bash
# Crawl4AI events on this Mac (local model on): crawl, store, merge into events.json. No deploy.
# Log: events-pipeline/out/crawl.log. For every 12 hours, see README ("Crawl4AI worker" > Schedule).
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH" CRAWL4AI_NO_CLOUD_NOTICE=1
cd "$(dirname "$0")" || exit 1
PY="${CRAWL_PYTHON:-$HOME/caravan-job-tools/crawl-venv/bin/python}"
pgrep -x ollama >/dev/null || (ollama serve >/dev/null 2>&1 &)
{ echo "=== $(date) ==="; "$PY" scrape_events.py "$@" && "$PY" verify_scrape.py --no-api; } >> out/crawl.log 2>&1
status=$?; tail -n 3 out/crawl.log; exit $status
