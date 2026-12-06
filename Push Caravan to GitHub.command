#!/bin/sh
# Dec 6, 2026 (Raj): commit everything that isn't git-ignored and push the current branch to GitHub.
# Runs on this Mac with your own GitHub sign-in. Scratch, backups, .claude worktrees and secrets are in .gitignore.
cd "$(dirname "$0")" || exit 1
rm -f .git/stale-index-lock-* .git/objects/*/tmp_obj_* 2>/dev/null
BR=$(git branch --show-current)

# Repair: an old pack file (Nov 14) is missing, so git can't read part of the history and commits fail.
# Copy the history back from GitHub (it has all of it), then rebuild the index from HEAD. Your files are not touched.
NEED=0; for i in .git/objects/pack/*.idx; do [ -f "$i" ] && [ ! -f "${i%.idx}.pack" ] && NEED=1; done
git cat-file -e HEAD^{tree} 2>/dev/null || NEED=1
if [ $NEED = 1 ]; then
  echo "Repairing missing git history from GitHub…"
  TMP=$(mktemp -d) || exit 1
  if git clone -q --bare "$(git remote get-url origin)" "$TMP/r.git"; then
    for i in .git/objects/pack/*.idx; do [ -f "${i%.idx}.pack" ] || rm -f "$i" "${i%.idx}.rev"; done
    rm -f .git/objects/pack/multi-pack-index
    cp "$TMP"/r.git/objects/pack/* .git/objects/pack/
    rm -rf "$TMP"
    rm -f .git/index && git reset -q
    echo "Repaired."
  else
    echo "Couldn't download the history from GitHub (sign-in?)."; rm -rf "$TMP"; echo "Press any key to close."; read -n1; exit 1
  fi
fi

echo "Committing on branch $BR…"
git add -A || { echo "git add failed"; read -n1; exit 1; }
if git diff --cached --quiet; then echo "(nothing new to commit)"; else
git commit -q -F - <<'MSG' || { echo "Commit failed (see above)."; echo "Press any key to close."; read -n1; exit 1; }
Caravan passes 158-180: feed cards, Student ID pass + on-device ID scan, messaging bridge, profile tabs, compose

- Feed-style cards with stock images, full-screen detail views, Connect grid; + Post in Feed
- Light profile tabs (Profile / Passport / Phone & invites / Settings), one section per tab
- WhatsApp + iMessage messaging bridge (Supabase functions + SQL), on for members
- Your listings on Profile; events linked to employers; employer card on top of Jobs
- Unified pills, search bars, Eventbrite-synced greens, AA contrast fixes
- Food > Deals & Perks: light Student ID wallet pass for all 80 schools, Student ID deals card
- Scan your Student ID: tesseract.js read on the device (vendor/tesseract-7), school matching
- Messages: Ask Caravan in every conversation; Connect: New message + invite sheet
- .gitignore: scratch, backups, worktrees and logs stay local

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01E1B4C94dzAd36xuz4gxzpt
MSG
fi
echo "Pushing to origin/$BR…"
if git push -u origin "$BR"; then echo; echo "Done: pushed $BR to GitHub."; else echo; echo "Push failed (see above)."; fi
echo "Press any key to close."; read -n1
