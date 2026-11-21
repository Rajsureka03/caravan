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

# Nov 18, 2026: the redesigned prototype (prototype-v2) at /v2, wired to the share server: journal photos/videos go to
# Messages, WhatsApp and Snapchat as Caravan links (routes/share.ts) and straight to a connected Instagram
# (routes/social.ts), using the member's Caravan (Supabase) sign-in on this site. Nothing else on the site changes.
V2=../prototype-v2/index.html
if [ -f "$V2" ]; then
  mkdir -p site/v2
  python3 - "$V2" site/v2/index.html <<'PY'
import sys
src = open(sys.argv[1], encoding='utf-8').read()
tag = '<meta charset="utf-8">'
if tag not in src: sys.exit('build-site: v2 index.html has no ' + tag)
inject = tag + '''
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js"></script>
<script>
(function () {
  var sb = null;
  try { sb = window.supabase.createClient('https://javznbuiujiywzavssiw.supabase.co', 'sb_publishable_DSOfwJHKa3wuzWqID9OA8g_7U5fsH1l'); } catch (e) {}
  window.CARAVAN_SHARE = { api: '/api/share', instagram: '/api/social/instagram', whatsapp: '/api/social/whatsapp',
    token: function () { return sb ? sb.auth.getSession().then(function (r) { return r.data && r.data.session ? r.data.session.access_token : null; }) : Promise.resolve(null); } };
})();
</script>'''
open(sys.argv[2], 'w', encoding='utf-8').write(src.replace(tag, inject, 1))
PY
  echo "build-site: site/v2/index.html rebuilt from $V2 (share server on)"
fi
