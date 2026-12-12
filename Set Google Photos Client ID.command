#!/bin/bash
# Double-click after you create the Google OAuth client for Caravan (Google Cloud Console > APIs & Services).
# Paste the Client ID when asked (it isn't shown or saved on this Mac). It is stored on the live site as GOOGLE_PHOTOS_CLIENT_ID.
# The Google Cloud project needs: the "Google Photos Picker API" enabled, an OAuth consent screen with the scope
#   https://www.googleapis.com/auth/photospicker.mediaitems.readonly
# and a "Web application" OAuth client whose Authorized JavaScript origin is:
#   https://caravan.rajsureka03.workers.dev
# No client secret is needed (the page asks Google for a short-lived token; Caravan never stores it).
cd "$(dirname "$0")/caravan-site" || exit 1
npx --yes wrangler whoami 2>&1 | grep -q "not authenticated" && npx --yes wrangler login
echo; echo "Paste the Google OAuth Client ID (ends in .apps.googleusercontent.com), then press Return:"
npx --yes wrangler secret put GOOGLE_PHOTOS_CLIENT_ID
echo; echo "Done. 'Google Photos' in the Sell form now works on the live site. Press any key to close."; read -n1
