#!/bin/bash
# Double-click: refresh the Caravan job board (about an hour), then rebuild the app. Deploy afterwards with
# "Deploy Caravan Main Site.command". (Nov 29, 2026)
cd "$(dirname "$0")/jobs-pipeline" || exit 1
mkdir -p cache
echo "Collecting jobs (Greenhouse, Lever, Ashby, Workday, Oracle, Eightfold, YC, HN)... this takes about an hour."
python3 jobs_refresh_f1.py 2>&1 | tee ../jobs-refresh.log
cd ../prototype-v2 && python3 build.py countries-110m.json && echo "Rebuilt the app."
echo; echo "Done. Press any key to close."; read -n1
