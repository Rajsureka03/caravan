#!/bin/sh
# Dec 13, 2026 (Raj asked): fast-forward prototype-v2-social-mobile to ui-elevation and push it. No files in the folder change
# (no checkout). Also removes the stale duplicate ref "prototype-v2-social-mobile (1)" (an old commit, 63bd072, already in history).
cd "$(dirname "$0")" || exit 1
R=".git/refs/heads/prototype-v2-social-mobile (1)"
if [ -f "$R" ]; then echo "Old duplicate ref pointed at $(cat "$R") (kept in .git/stale-ref-backup.txt)"; cat "$R" >> .git/stale-ref-backup.txt; rm -f "$R"; fi
if git merge-base --is-ancestor prototype-v2-social-mobile ui-elevation; then
  git fetch -q . ui-elevation:prototype-v2-social-mobile && echo "prototype-v2-social-mobile now at $(git rev-parse --short prototype-v2-social-mobile)"
  if git push origin prototype-v2-social-mobile; then echo; echo "Done: merged and pushed."; else echo "Push failed (see above)."; fi
else echo "Not a fast-forward; nothing changed. Ask Claude to merge."; fi
echo "Press any key to close."; read -n1
