#!/bin/bash
# Checks each key with YouTube / Instagram FIRST, and only saves it to the live site if it works.
# Keys are typed hidden, never printed, never written to a file.
ROOT="$(cd "$(dirname "$0")" && pwd)"; cd "$ROOT/caravan-site" || exit 1
clean() { printf '%s' "$1" | tr -d '[:space:]"'"'"; }
why() { python3 -c 'import json,sys
try:
  e=json.load(sys.stdin).get("error",{}); print("   ->", e.get("status") or e.get("type") or "", "|", str(e.get("message",""))[:160])
except Exception: print("   -> (no details)")'; }

echo; echo "== YouTube =="
echo "Google Cloud > Credentials > 'API key 1' > Show key > copy. (Press Return to skip.)"
read -r -s -p "Paste the YouTube API key: " YT; echo; YT="$(clean "$YT")"
if [ -n "$YT" ]; then
  echo "   key length: ${#YT} (Google keys are 39 and start with AIza: $( [ "${YT:0:4}" = AIza ] && echo yes || echo NO ))"
  R=$(curl -s -o /tmp/cv_yt.json -w '%{http_code}' -G "https://www.googleapis.com/youtube/v3/search" --data-urlencode "part=id" --data-urlencode "q=international students" --data-urlencode "maxResults=1" --data-urlencode "key=$YT")
  if [ "$R" = 200 ]; then echo "   YouTube accepted the key. Saving..."; printf '%s' "$YT" | npx --yes wrangler secret put YOUTUBE_API_KEY >/dev/null 2>&1 && echo "   Saved YOUTUBE_API_KEY." || echo "   Save failed (wrangler)."
  else echo "   YouTube said $R - NOT saved."; why < /tmp/cv_yt.json; fi
  rm -f /tmp/cv_yt.json
fi

echo; echo "== Instagram =="
echo "Meta app > Instagram API > API setup with Instagram login > Generate token (yourcaravan01) > copy. (Return to skip.)"
read -r -s -p "Paste the Instagram token: " IG; echo; IG="$(clean "$IG")"
if [ -n "$IG" ]; then
  echo "   token length: ${#IG}, starts with: ${IG:0:4}"
  R=$(curl -s -o /tmp/cv_ig.json -w '%{http_code}' -G "https://graph.instagram.com/v21.0/me" --data-urlencode "fields=username,account_type,media_count" --data-urlencode "access_token=$IG")
  if [ "$R" = 200 ]; then python3 -c 'import json;d=json.load(open("/tmp/cv_ig.json"));print("   Instagram accepted it: @%s, %s, %s posts" % (d.get("username"),d.get("account_type"),d.get("media_count")))'
    echo "   Saving..."; printf '%s' "$IG" | npx --yes wrangler secret put IG_GRAPH_TOKEN >/dev/null 2>&1 && echo "   Saved IG_GRAPH_TOKEN." || echo "   Save failed (wrangler)."
  else echo "   Instagram said $R - NOT saved."; why < /tmp/cv_ig.json; fi
  rm -f /tmp/cv_ig.json
fi
unset YT IG
echo; echo "Done. Tell Claude 'try now'. Press any key to close."; read -n1
