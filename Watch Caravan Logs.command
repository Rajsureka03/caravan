#!/bin/bash
# Double-click to record the live Caravan server's errors for 10 minutes into ops/caravan-tail.log (read by Claude to debug).
cd "$(dirname "$0")/caravan-site" || exit 1
mkdir -p ../ops
LOG=../ops/caravan-tail.log
echo "=== tail started $(date)" >> "$LOG"
( npx --yes wrangler tail caravan --format json >> "$LOG" 2>&1 ) &
PID=$!
sleep 600
kill $PID 2>/dev/null
echo "=== tail stopped $(date)" >> "$LOG"
echo "Done recording. Press any key to close."; read -n1
