#!/bin/bash
# Double-click, then paste your Google Places API key when asked (it isn't shown or saved anywhere on this Mac).
# It is stored as the GOOGLE_PLACES_KEY secret on the live Caravan site. Caravan stays inside Google's free monthly
# usage on its own (at most 30 photos + 150 searches a day; see preview-site/src/routes/placeMedia.ts, Pass 338).
cd "$(dirname "$0")/caravan-site" || exit 1
npx --yes wrangler whoami 2>&1 | grep -q "not authenticated" && npx --yes wrangler login
echo; echo "Paste your Google Places API key below, then press Return:"
npx --yes wrangler secret put GOOGLE_PLACES_KEY
echo; echo "Done. Restaurant cards can now use each restaurant's own food photos. Press any key to close."; read -n1
