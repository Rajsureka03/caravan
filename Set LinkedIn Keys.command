#!/bin/bash
# Double-click after you create your LinkedIn developer app. Paste each value when asked (it isn't shown or saved on this Mac).
# They are stored as secrets on the live Caravan site: LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET.
# The app needs the product "Sign In with LinkedIn using OpenID Connect" and this redirect URL:
#   https://caravan.rajsureka03.workers.dev/api/linkedin/callback
cd "$(dirname "$0")/caravan-site" || exit 1
npx --yes wrangler whoami 2>&1 | grep -q "not authenticated" && npx --yes wrangler login
echo; echo "1 of 2 - Paste the LinkedIn Client ID, then press Return:"
npx --yes wrangler secret put LINKEDIN_CLIENT_ID
echo; echo "2 of 2 - Paste the LinkedIn Primary Client Secret, then press Return:"
npx --yes wrangler secret put LINKEDIN_CLIENT_SECRET
echo; echo "Done. 'Connect LinkedIn' now works on the live site. Press any key to close."; read -n1
