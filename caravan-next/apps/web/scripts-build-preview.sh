#!/usr/bin/env bash
# Static, self-contained preview build (no server): the Worker + seed data run in the browser.
# Output: apps/web/out-preview/
# NEXT_BASE_PATH=/next builds it to live under a sub-path (the main site serves it at /next/, Dec 13, 2026).
set -euo pipefail
cd "$(dirname "$0")"
rm -rf /tmp/cv-preview && mkdir -p /tmp/cv-preview && cp -r . /tmp/cv-preview/web
rm -rf /tmp/cv-preview/web/app/api /tmp/cv-preview/web/.next /tmp/cv-preview/web/out-preview
BP="${NEXT_BASE_PATH:-}"
cat > /tmp/cv-preview/web/next.config.mjs <<CFG
export default { reactStrictMode: true, output: 'export', trailingSlash: true, basePath: '${BP}', images: { unoptimized: true }, transpilePackages: ['@caravan/shared', '@caravan/worker'] };
CFG
# build inside the workspace so @caravan/* resolve
rm -rf ../web-preview-build && mv /tmp/cv-preview/web ../web-preview-build
(cd ../web-preview-build && sed -i.bak "s/@caravan\/web\"/@caravan\/web-preview\"/" package.json && rm -f package.json.bak && NEXT_PUBLIC_API_URL=inline ../../node_modules/.bin/next build)
rm -rf out-preview && mv ../web-preview-build/out out-preview && rm -rf ../web-preview-build
# Cloudflare static assets redirect "%28main%29" to "(main)" while browsers request the encoded form: an endless redirect.
# Move route-group chunk folders like app/(main) to app/main-group and rewrite the paths that point at them.
python3 - out-preview <<'PY'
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
echo "built apps/web/out-preview"
