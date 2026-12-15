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
<link rel="manifest" href="/manifest.webmanifest">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Caravan">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<script>if ('serviceWorker' in navigator) addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });</script>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js"></script>
<script>
(function () {
  window.CARAVAN_RECOVERY = /type=recovery/.test(location.hash + location.search);   // back from a reset-password email (read before supabase-js clears the link)
  var sb = null;
  try { sb = window.supabase.createClient('https://javznbuiujiywzavssiw.supabase.co', 'sb_publishable_DSOfwJHKa3wuzWqID9OA8g_7U5fsH1l', { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });   /* Pass 211: returning members stay signed in (explicit; these are supabase-js's defaults) */ } catch (e) {}
  if (sb) sb.auth.onAuthStateChange(function (ev) { if (ev === 'PASSWORD_RECOVERY') window.CARAVAN_RECOVERY = true; });   // either link format
  /* Pass 217 (Dec 8, 2026, Raj): keep an HttpOnly copy of the refresh token (/api/session-keep), so a member whose browser
     clears site storage (Safari, low-storage phones) is signed straight back in. Updated after every sign-in and refresh. */
  window.CARAVAN_KEEP = { last: '', f: window.fetch && window.fetch.bind(window),
    save: function (s) { var k = window.CARAVAN_KEEP; if (!k.f || !s || !s.refresh_token || s.refresh_token === k.last) return; k.last = s.refresh_token;
      k.f('/api/session-keep', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'content-type': 'application/json', 'x-caravan-keep': '1' }, body: JSON.stringify({ refresh_token: s.refresh_token }) }).catch(function () { k.last = ''; }); },
    restore: function () { var k = window.CARAVAN_KEEP; if (!k.f) return Promise.resolve(null);
      return k.f('/api/session-keep', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-caravan-keep': '1' }, body: '{"restore":true}' })
        .then(function (r) { return r.status === 200 ? r.json() : null; }).catch(function () { return null; }); },
    forget: function () { var k = window.CARAVAN_KEEP; k.last = ''; if (!k.f) return Promise.resolve(); return k.f('/api/session-keep', { method: 'DELETE', credentials: 'same-origin', headers: { 'x-caravan-keep': '1' } }).catch(function () {}); } };
  if (sb) sb.auth.onAuthStateChange(function (ev, s) { if (s && (ev === 'SIGNED_IN' || ev === 'TOKEN_REFRESHED' || ev === 'INITIAL_SESSION')) window.CARAVAN_KEEP.save(s); });
  window.CARAVAN_SITE = { sb: sb };
  window.CARAVAN_CAMERA = location.origin + '/camera.html';
  window.CARAVAN_RELAY = location.origin + '/share.html';
  window.CARAVAN_COPILOT = { runtime: '/api/copilotkit', script: '/vendor/copilotkit-core-1.84.1.js' };
  window.CARAVAN_AGENT = { api: '/api/caravan-agent' };   // Caravan agent, web + mobile (Nov 29, 2026): SSE + Supabase threads
  window.CARAVAN_SHARE = { api: '/api/share', instagram: '/api/social/instagram', whatsapp: '/api/social/whatsapp',
    token: function () { return sb ? sb.auth.getSession().then(function (r) { return r.data && r.data.session ? r.data.session.access_token : null; }) : Promise.resolve(null); } };
  // Dec 2, 2026 (Pass 55): Caravan's own /api/ calls carry the member's token (the AI routes need a signed-in member)
  (function () { var f0 = window.fetch; if (!f0) return;
    window.fetch = function (input, init) {
      try {
        var u = new URL(typeof input === 'string' ? input : (input && input.url) || String(input), location.href);
        var h0 = (init && init.headers) || (input && input.headers);
        var has = h0 && (typeof h0.get === 'function' ? h0.get('authorization') : (h0.authorization || h0.Authorization));
        if (u.origin === location.origin && u.pathname.indexOf('/api/') === 0 && !has) {
          return window.CARAVAN_SHARE.token().then(function (t) {
            if (!t) return f0.call(window, input, init);
            var h = new Headers(h0 || undefined); h.set('authorization', 'Bearer ' + t);
            return f0.call(window, input, Object.assign({}, init || {}, { headers: h }));
          }, function () { return f0.call(window, input, init); });
        }
      } catch (e) {}
      return f0.call(window, input, init);
    };
  })();
})();
</script>'''
import time, json, os
build = time.strftime('%Y%m%d%H%M%S')   # Dec 2, 2026: open tabs compare this with /version.json and refresh themselves
inject = inject.replace(tag + '\n', tag + '\n<script>window.CARAVAN_BUILD = "' + build + '";</script>\n', 1)
open(sys.argv[2], 'w', encoding='utf-8').write(src.replace(tag, inject, 1))
json.dump({'build': build}, open(os.path.join(os.path.dirname(sys.argv[2]), 'version.json'), 'w'))
PY
python3 split_assets.py site   # Pass 294: photos, 3D bundle and places become separate cached files
cp ../preview-site/site/v2/camera.html ../preview-site/site/v2/share.html site/
mkdir -p site/vendor && cp ../prototype-v2/vendor/copilotkit-core-1.84.1.js site/vendor/   # CopilotKit client (MIT), loaded by Ask Caravan
rm -rf site/vendor/tesseract-7 && cp -R ../prototype-v2/vendor/tesseract-7 site/vendor/   # Pass 175: on-device Student ID reader (tesseract.js, Apache-2.0)
cp ../prototype-v2/vendor/qrcode-generator-1.4.4.js site/vendor/   # Pass 224: QR codes on restaurant cards + deals (qrcode-generator, MIT), same-origin
rm -rf site/vendor/food && cp -R ../prototype-v2/vendor/food site/vendor/
rm -rf site/food-idx && [ -d ../prototype-v2/food-idx ] && cp -R ../prototype-v2/food-idx site/ || true   # Pass 405: nationwide restaurant index (OpenStreetMap, ODbL), queried in the browser   # Pass 226: representative food photos (Wikimedia Commons, free licences, credited in the app)
python3 ../prototype-v2/tools/ats_live.py || echo "ats-live: kept previous file"   # Pass 417: free live Greenhouse + Workday boards
python3 ../prototype-v2/tools/mcp_data.py site/mcp-data || echo "mcp-data skipped"   # Pass 416: normalized jobs/events/feed for the MCP curation tools (search_*)
[ -f ../preview-site/site/apple-touch-icon.png ] && cp ../preview-site/site/apple-touch-icon.png site/ || true
cp legal/privacy.html legal/data-deletion.html site/   # Pass 275: /privacy and /data-deletion (Meta app publishing needs both)
cp pwa/_headers pwa/manifest.webmanifest pwa/icon-192.png pwa/icon-512.png pwa/icon-512-maskable.png pwa/sw.js site/   # installable app (Add to Home Screen)
# Dec 13, 2026 (Raj): the React redesign (caravan-next, sample-data preview) at /next/. Built separately into next-preview/
# with:  cd ../caravan-next/apps/web && NEXT_BASE_PATH=/next bash scripts-build-preview.sh && rm -rf ../../../caravan-site/next-preview && mv out-preview ../../../caravan-site/next-preview
rm -rf site/next && { [ -d next-preview ] && cp -R next-preview site/next || true; }
# Dec 15, 2026 (Raj): map discovery app (Google Maps JS, sample Atlanta events) at /map/. Key goes in map-discovery/js/config.js.
rm -rf site/map && mkdir -p site/map && cp -R ../map-discovery/index.html ../map-discovery/styles.css ../map-discovery/js site/map/
echo "build: site/ ready (index.html, camera.html, share.html)"
