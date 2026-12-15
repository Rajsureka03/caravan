#!/usr/bin/env bash
# Universal search preview (Dec 14, 2026): builds the web app into out-search/ and adds the data files the
# caravan-search-preview Worker reads (pipeline events, IPEDS schools, events removed by the link check).
# Deploy (preview only): cd ../search && npx --yes wrangler@4 deploy
set -euo pipefail
cd "$(dirname "$0")"
OUT=out-search bash scripts-build-preview.sh
mkdir -p out-search/_data
P=../../../prototype-v2
cp "$P/events.json" "$P/schools.json" out-search/_data/
cp "$P/events-removed.json" out-search/_data/ 2>/dev/null || echo '[]' > out-search/_data/events-removed.json
echo "built apps/web/out-search with data"
