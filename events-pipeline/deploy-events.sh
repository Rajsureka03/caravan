#!/bin/bash
# Deploys the events API (Worker caravan-search-preview, which /next/events reads) from this checkout's HEAD (Dec 17, 2026).
# Used by mac-refresh.sh (every 12 hours on the Mac) and the GitHub workflow (only if CLOUDFLARE_API_TOKEN is set).
#
# Safety: a Worker deploy replaces code and data together, so this never overwrites a live version that holds code not
# in this checkout. Every deploy is tagged git-<commit>; the live version is replaced only when its tag names a commit
# this checkout already contains. A deploy without such a tag (someone deployed by hand without --tag) is left alone and
# the run says so. Manual deploys: add  --tag "git-$(git rev-parse --short=12 HEAD)"  to the wrangler deploy command.
# FORCE=1 skips the check (used once to tag the first version).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SHA=$(git -C "$ROOT" rev-parse --short=12 HEAD)
cd "$ROOT/caravan-next"
[ -d node_modules ] && [ node_modules -nt package-lock.json ] || npm ci --no-audit --no-fund --loglevel=error
cd apps/search
W="npx --yes wrangler@4"
LIVE=$($W deployments list --json --config "$PWD/wrangler.toml" 2>/dev/null | python3 -c '
import json, sys
d = json.load(sys.stdin); d = d if isinstance(d, list) else [d]
v = max(d[-1]["versions"], key=lambda x: x.get("percentage", 0))
print(v["version_id"])')
TAG=$($W versions view "$LIVE" --json --config "$PWD/wrangler.toml" 2>/dev/null | python3 -c '
import json, sys
d = json.load(sys.stdin); print((d.get("annotations") or {}).get("workers/tag") or "")' || true)
if [ "${FORCE:-0}" != 1 ]; then
  case "$TAG" in
    git-*) if ! git -C "$ROOT" merge-base --is-ancestor "${TAG#git-}" HEAD 2>/dev/null; then
             echo "deploy skipped: the live events API ($LIVE, $TAG) has code this checkout doesn't have"; exit 0; fi ;;
    *) echo "deploy skipped: the live events API ($LIVE) was deployed without a git tag; deploy once by hand with --tag, or FORCE=1"; exit 0 ;;
  esac
fi
if [ -z "${NEXT_PUBLIC_GOOGLE_MAPS_KEY:-}" ]; then
  NEXT_PUBLIC_GOOGLE_MAPS_KEY=$(python3 -c "import re;print(re.search(r\"['\\\"](AIza[^'\\\"]+)\",open('$ROOT/map-discovery/js/config.js').read()).group(1))")
  export NEXT_PUBLIC_GOOGLE_MAPS_KEY
fi
# The build downloads Google Fonts and sometimes fails on a network hiccup: up to 3 tries, log kept for a real error.
BLOG="${TMPDIR:-/tmp}/caravan-events-build.log"
built=0
for i in 1 2 3; do
  if bash ../web/scripts-build-search.sh >"$BLOG" 2>&1; then built=1; break; fi
  echo "build try $i failed ($(grep -m1 -iE 'error|failed' "$BLOG" | cut -c1-160))"; sleep $((i * 45))
done
[ $built = 1 ] || { echo "build failed 3 times, nothing deployed; log: $BLOG"; exit 1; }
$W deploy --config "$PWD/wrangler.toml" --tag "git-$SHA" --message "events refresh $SHA" 2>&1 | grep -E "Current Version ID|rror" || true
echo "deployed events API from $SHA"
