#!/bin/zsh
# Caravan agent hours: wakes the CEO, Community & Growth and Product Engineer agents in Paperclip
# (run hourly 8-11 AM by launchd, com.caravan.agent-hours). Only wakes an agent that has open tasks.
API=http://127.0.0.1:3100/api
CO=15bdcf4a-08f3-497f-8b1c-01059c7f6ad8
AGENTS=(8d8e4e7d-3daf-4bd8-8411-a21a2b2c812a 7655d800-0231-4496-be48-fd78ee691b3e bdab7188-6d99-4257-84f7-b628f9a98bf8)
export PATH=$HOME/.local/nodejs/node-v26.13.0-darwin-arm64/bin:/usr/bin:/bin:/usr/sbin:/sbin:$HOME/.local/bin
log() { print -r -- "$(date '+%Y-%m-%d %H:%M') $*" >> $HOME/caravan-agent-hours/wake.log; }
H=$(date +%H); if (( 10#$H < 8 || 10#$H >= 12 )); then log "outside 8-12, skipped"; exit 0; fi
if ! curl -s -m 5 $API/health | grep -q '"status":"ok"'; then
  log "Paperclip not running; starting it"
  (cd $HOME && PAPERCLIP_NO_BROWSER=1 nohup npx --yes paperclipai@2026.1117.0 run >> $HOME/caravan-agent-hours/paperclip.log 2>&1 &)
  for i in {1..60}; do sleep 3; curl -s -m 3 $API/health | grep -q '"status":"ok"' && break; done
  curl -s -m 5 $API/health | grep -q '"status":"ok"' || { log "Paperclip did not start"; exit 1; }
fi
ISSUES=$(curl -s -m 20 "$API/companies/$CO/issues")
for A in $AGENTS; do
  n=$(print -r -- "$ISSUES" | /usr/bin/python3 -c "import sys,json;d=json.load(sys.stdin);d=d.get('items',d) if isinstance(d,dict) else d;print(sum(1 for i in d if i.get('assigneeAgentId')=='$A' and i.get('status') in ('todo','in_progress') and 'Caravan question id' not in (i.get('description') or '')))" 2>/dev/null)
  if [[ "${n:-0}" -gt 0 ]]; then
    r=$(curl -s -m 20 -X POST $API/agents/$A/heartbeat/invoke -H 'content-type: application/json' -d '{}')
    log "${A:0:8}: $n open task(s), wake -> $(print -r -- $r | /usr/bin/python3 -c 'import sys,json;print(json.load(sys.stdin).get("status","?"))' 2>/dev/null)"
  else log "${A:0:8}: no open tasks"; fi
done
