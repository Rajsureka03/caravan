#!/bin/sh
# caravan-student: serve the redesigned app (Prototype v2) at "/" (Nov 21, 2026).
# Rebuilds site/index.html from prototype-v2/index.html before every deploy, with the same website settings the
# standalone site adds (caravan-site/build.sh): Supabase accounts, the share server, this site's own camera and share
# windows. The old app stays in site/classic.html (all its caravan-*.js files are untouched).
set -e
cd "$(dirname "$0")"
python3 - ../prototype-v2/index.html site/index.html <<'PY'
import sys
src = open(sys.argv[1], encoding='utf-8').read()
tag = '<meta charset="utf-8">'
if tag not in src: sys.exit('build: app index.html has no ' + tag)
inject = tag + '''
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js"></script>
<script>
(function () {
  window.CARAVAN_RECOVERY = /type=recovery/.test(location.hash + location.search);   // back from a reset-password email (read before supabase-js clears the link)
  var sb = null;
  try { sb = window.supabase.createClient('https://javznbuiujiywzavssiw.supabase.co', 'sb_publishable_DSOfwJHKa3wuzWqID9OA8g_7U5fsH1l'); } catch (e) {}
  if (sb) sb.auth.onAuthStateChange(function (ev) { if (ev === 'PASSWORD_RECOVERY') window.CARAVAN_RECOVERY = true; });   // either link format
  window.CARAVAN_SITE = { sb: sb };
  window.CARAVAN_CAMERA = location.origin + '/camera.html';
  window.CARAVAN_RELAY = location.origin + '/share.html';
  window.CARAVAN_SHARE = { api: '/api/share', instagram: '/api/social/instagram', whatsapp: '/api/social/whatsapp',
    token: function () { return sb ? sb.auth.getSession().then(function (r) { return r.data && r.data.session ? r.data.session.access_token : null; }) : Promise.resolve(null); } };
})();
</script>'''
open(sys.argv[2], 'w', encoding='utf-8').write(src.replace(tag, inject, 1))
PY
cp ../preview-site/site/v2/camera.html ../preview-site/site/v2/share.html site/
echo "build: site/index.html is Prototype v2 (old app at /classic.html)"
