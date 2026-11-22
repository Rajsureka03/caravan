#!/bin/sh
# Caravan website: rebuild site/ from the app (prototype-v2/index.html) before every deploy.
# Adds the website settings at the top of the page: Supabase (accounts), the share server, and this site's own
# camera and share windows. Without them the page behaves like the claude.ai version.
set -e
cd "$(dirname "$0")"
mkdir -p site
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
  window.CARAVAN_COPILOT = { runtime: '/api/copilotkit', script: '/vendor/copilotkit-core-1.84.1.js' };   // Ask Caravan on CopilotKit (Nov 22, 2026)
  window.CARAVAN_SHARE = { api: '/api/share', instagram: '/api/social/instagram', whatsapp: '/api/social/whatsapp',
    token: function () { return sb ? sb.auth.getSession().then(function (r) { return r.data && r.data.session ? r.data.session.access_token : null; }) : Promise.resolve(null); } };
})();
</script>'''
open(sys.argv[2], 'w', encoding='utf-8').write(src.replace(tag, inject, 1))
PY
cp ../preview-site/site/v2/camera.html ../preview-site/site/v2/share.html site/
mkdir -p site/vendor && cp ../prototype-v2/vendor/copilotkit-core-1.84.1.js site/vendor/   # CopilotKit client (MIT), loaded by Ask Caravan
[ -f ../preview-site/site/apple-touch-icon.png ] && cp ../preview-site/site/apple-touch-icon.png site/ || true
echo "build: site/ ready (index.html, camera.html, share.html)"
