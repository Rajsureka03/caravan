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
# Dec 10, 2026: the message says what changed. It lists the "## Pass …" headings added to prototype-v2/CLAUDE.md since the
# last push; with none, it names the files that changed.
PASSES=$(git diff --cached -U0 -- prototype-v2/CLAUDE.md | sed -n 's/^+## \(Pass [0-9][0-9]*\) — \(.*\)$/\1: \2/p')
if [ -n "$PASSES" ]; then
  N=$(printf '%s\n' "$PASSES" | sed -n 's/^Pass \([0-9]*\):.*/\1/p' | sort -n | sed -n '1p;$p' | paste -sd- -)
  case "$N" in *-*) A=${N%-*}; B=${N#*-}; [ "$A" = "$B" ] && N=$A ;; esac
  TITLE="Caravan Pass $N: $(printf '%s\n' "$PASSES" | sed 's/^Pass [0-9]*: //' | awk 'NR>1{printf "; "}{printf "%s",$0}')"
  BODY=$(printf '%s\n' "$PASSES" | sed 's/^/- /')
else
  FILES=$(git diff --cached --name-only | sed 's#^prototype-v2/##' | head -8 | paste -sd',' - | sed 's/,/, /g')
  TITLE="Caravan update: $FILES"
  BODY=$(git diff --cached --stat | tail -1)
fi
TITLE=$(printf '%s' "$TITLE" | cut -c1-120)
printf '%s\n\n%s\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_01E1B4C94dzAd36xuz4gxzpt\n' "$TITLE" "$BODY" | git commit -q -F - || { echo "Commit failed (see above)."; echo "Press any key to close."; read -n1; exit 1; }
echo "Committed: $TITLE"
fi
# Dec 13, 2026: GitHub may have newer commits on this branch (pushed from another copy of the project). Fetch them and
# merge them in first. If both sides changed the same lines, stop without changing anything and list the files.
echo "Getting newer commits from GitHub…"
if git fetch origin "$BR" 2>/dev/null && ! git merge-base --is-ancestor "origin/$BR" HEAD; then
  if git merge --no-edit "origin/$BR"; then echo "Merged GitHub's newer commits."
  else
    echo; echo "These files were changed both here and on GitHub:"; git diff --name-only --diff-filter=U
    git merge --abort; echo; echo "Nothing was pushed. Your files are as they were."; echo "Press any key to close."; read -n1; exit 1
  fi
fi
echo "Pushing to origin/$BR…"
if git push -u origin "$BR"; then echo; echo "Done: pushed $BR to GitHub."; else echo; echo "Push failed (see above)."; fi
echo "Press any key to close."; read -n1
