#!/bin/bash
# Double-click to publish Caravan to caravan.rajsureka03.workers.dev (the main site)
cd "$(dirname "$0")/caravan-site" || exit 1
sh build.sh || { echo "Build failed"; read -n1; exit 1; }
npx --yes wrangler whoami 2>&1 | grep -q "not authenticated" && npx --yes wrangler login
npx --yes wrangler deploy && open "https://caravan.rajsureka03.workers.dev/"
echo; echo "Done. Press any key to close."; read -n1
