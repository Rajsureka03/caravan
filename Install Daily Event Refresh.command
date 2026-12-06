#!/bin/bash
# Double-click once: Caravan's events refresh and publish every morning at 6:47 (or when the Mac next wakes).
# To stop it later:  launchctl bootout gui/$(id -u)/com.caravan.events-refresh ; rm ~/Library/LaunchAgents/com.caravan.events-refresh.plist
cd "$(dirname "$0")" || exit 1
mkdir -p ~/Library/LaunchAgents
cp events-pipeline/com.caravan.events-refresh.plist ~/Library/LaunchAgents/ || { echo "Couldn't install."; read -n1; exit 1; }
launchctl bootout gui/$(id -u)/com.caravan.events-refresh 2>/dev/null
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.caravan.events-refresh.plist && echo "Installed: Caravan's events will refresh every morning at 6:47." || echo "Couldn't start the daily job."
launchctl print gui/$(id -u)/com.caravan.events-refresh 2>/dev/null | grep -E "state|path" | head -3
echo; echo "Press any key to close."; read -n1
