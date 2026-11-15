#!/bin/sh
# Caravan preview: builds site/index.html for the website (Nov 10, 2026). Runs automatically before every `npx wrangler deploy`
# (wrangler.jsonc "build"), and can be run by hand.
#
# The website's index.html is the claude.ai prototype's index.html with ONE extra line at the very top:
#   <!doctype html><html><head><script src="./caravan-static-db.js"></script>
# That script stands in for the claude.ai page database: Events and the Job Board read their data through it
# (site/data/*.json), and it sets window.CARAVAN_WEBSITE, which turns on website behaviour (Supabase sign-in, the Zapier
# Ask chat). Copying the prototype's index.html straight into site/ drops that line, and Events + Jobs stop loading.
set -e
cd "$(dirname "$0")"
SRC=../index.html
OUT=site/index.html
if [ -f "$SRC" ]; then
  python3 - "$SRC" "$OUT" <<'EOF'
import sys
src = open(sys.argv[1], encoding='utf-8').read()
j = src.find('<meta charset=utf8>')
if j < 0: sys.exit('build-site: ' + sys.argv[1] + ' has no <meta charset=utf8>; not touching ' + sys.argv[2])
open(sys.argv[2], 'w', encoding='utf-8').write('<!doctype html><html><head><script src="./caravan-static-db.js"></script>' + src[j:])
EOF
  echo "build-site: $OUT rebuilt from $SRC"
fi
# Check: the static database must be the first script, and the files it reads must be there.
python3 - "$OUT" <<'EOF'
import re, sys, os
html = open(sys.argv[1], encoding='utf-8').read()
scripts = re.findall(r'<script[^>]*src="([^"]+)"', html)
if not scripts or scripts[0] != './caravan-static-db.js':
    sys.exit('build-site: FAIL ' + sys.argv[1] + ' must load ./caravan-static-db.js first (found ' + (scripts[0] if scripts else 'no scripts') + ')')
for f in ['site/caravan-static-db.js', 'site/data/settings/jobs_meta.json', 'site/data/eventsets/index.json']:
    if not os.path.exists(f): sys.exit('build-site: FAIL missing ' + f)
print('build-site: OK (caravan-static-db.js loads first; event and job data present)')
EOF
