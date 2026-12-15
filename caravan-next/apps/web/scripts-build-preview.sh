#!/usr/bin/env bash
# Static preview build (no server). Real data only since Dec 14, 2026: universal search at /api/search (the
# caravan-search-preview Worker) and Caravan sign-in through Supabase; the in-browser sample API is gone.
# Output: apps/web/${OUT:-out-preview}/
# NEXT_BASE_PATH=/next builds it to live under a sub-path (the main site serves it at /next/, Dec 13, 2026).
set -euo pipefail
cd "$(dirname "$0")"
rm -rf /tmp/cv-preview && mkdir -p /tmp/cv-preview && cp -r . /tmp/cv-preview/web
OUT="${OUT:-out-preview}"
rm -rf /tmp/cv-preview/web/.next /tmp/cv-preview/web/out-preview /tmp/cv-preview/web/out-search
BP="${NEXT_BASE_PATH:-}"
cat > /tmp/cv-preview/web/next.config.mjs <<CFG
export default { reactStrictMode: true, output: 'export', trailingSlash: true, basePath: '${BP}', images: { unoptimized: true }, transpilePackages: ['@caravan/shared'] };
CFG
# build inside the workspace so @caravan/* resolve
rm -rf ../web-preview-build && mv /tmp/cv-preview/web ../web-preview-build
(cd ../web-preview-build && sed -i.bak "s/@caravan\/web\"/@caravan\/web-preview\"/" package.json && rm -f package.json.bak && NEXT_PUBLIC_SUPABASE_URL=https://javznbuiujiywzavssiw.supabase.co NEXT_PUBLIC_SUPABASE_ANON=sb_publishable_DSOfwJHKa3wuzWqID9OA8g_7U5fsH1l NEXT_PUBLIC_SEARCH_URL="${NEXT_PUBLIC_SEARCH_URL:-}" ../../node_modules/.bin/next build)
rm -rf "$OUT" && mv ../web-preview-build/out "$OUT" && rm -rf ../web-preview-build
# Cloudflare static assets redirect "%28main%29" to "(main)" while browsers request the encoded form: an endless redirect.
# Move route-group chunk folders like app/(main) to app/main-group and rewrite the paths that point at them.
python3 - "$OUT" <<'PY'
import os, re, sys
root = sys.argv[1]; ch = os.path.join(root, '_next', 'static', 'chunks', 'app')
ren = {}
if os.path.isdir(ch):
    for d in os.listdir(ch):
        m = re.fullmatch(r'\((.+)\)', d)
        if m: ren[d] = m.group(1) + '-group'; os.rename(os.path.join(ch, d), os.path.join(ch, ren[d]))
for dp, _, fs in os.walk(root):
    for f in fs:
        if not f.endswith(('.html', '.txt', '.js')): continue
        p = os.path.join(dp, f); s = open(p, encoding='utf-8').read(); t = s
        for a, b in ren.items(): t = t.replace('static/chunks/app/' + a + '/', 'static/chunks/app/' + b + '/')
        if t != s: open(p, 'w', encoding='utf-8').write(t)
PY
echo "built apps/web/$OUT"
