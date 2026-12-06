#!/usr/bin/env bash
# Static, self-contained preview build (no server): the Worker + seed data run in the browser.
# Output: apps/web/out-preview/
set -euo pipefail
cd "$(dirname "$0")"
rm -rf /tmp/cv-preview && mkdir -p /tmp/cv-preview && cp -r . /tmp/cv-preview/web
rm -rf /tmp/cv-preview/web/app/api /tmp/cv-preview/web/.next /tmp/cv-preview/web/out-preview
cat > /tmp/cv-preview/web/next.config.mjs <<'CFG'
export default { reactStrictMode: true, output: 'export', trailingSlash: true, images: { unoptimized: true }, transpilePackages: ['@caravan/shared', '@caravan/worker'] };
CFG
# build inside the workspace so @caravan/* resolve
rm -rf ../web-preview-build && mv /tmp/cv-preview/web ../web-preview-build
(cd ../web-preview-build && sed -i "s/@caravan\/web\"/@caravan\/web-preview\"/" package.json && NEXT_PUBLIC_API_URL=inline ../../node_modules/.bin/next build)
rm -rf out-preview && mv ../web-preview-build/out out-preview && rm -rf ../web-preview-build
echo "built apps/web/out-preview"
