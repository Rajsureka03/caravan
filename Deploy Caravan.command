#!/bin/bash
# Double-click to publish Caravan to caravan-preview.rajsureka03.workers.dev
cd "$(dirname "$0")/preview-site" || exit 1
bash build-site.sh || { echo "Build failed"; read -n1; exit 1; }
npx --yes wrangler whoami 2>&1 | grep -q "not authenticated" && npx --yes wrangler login
npx --yes wrangler deploy && open "https://caravan-preview.rajsureka03.workers.dev/v2/"
echo; echo "Done. Press any key to close."; read -n1
