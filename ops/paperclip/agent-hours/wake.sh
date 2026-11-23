#!/bin/zsh
# Caravan agent hours: wakes the CEO, Community & Growth, Product Engineer, Product, Design and Sales agents in Paperclip
# (run every 30 minutes, around the clock, by launchd com.caravan.agent-hours; founder's request Nov 23, 2026).
# Only wakes an agent that has open tasks and isn't already working.
# At the 8 AM run it also files a "Morning review" task for the CEO listing work finished in the last 24 hours (Nov 23, 2026).
API=http://127.0.0.1:3100/api
CO=15bdcf4a-08f3-497f-8b1c-01059c7f6ad8
AGENTS=(8d8e4e7d-3daf-4bd8-8411-a21a2b2c812a 7655d800-0231-4496-be48-fd78ee691b3e bdab7188-6d99-4257-84f7-b628f9a98bf8 50f07511-7eb9-47ba-a209-03f03ecf2f10 a0672bdf-ba1d-4b20-90f0-4575e475dc36 8740a29a-f9a6-4e1c-bb11-c994bd396e60)
CEO=8d8e4e7d-3daf-4bd8-8411-a21a2b2c812a
export PATH=$HOME/.local/nodejs/node-v26.13.0-darwin-arm64/bin:/usr/bin:/bin:/usr/sbin:/sbin:$HOME/.local/bin
log() { print -r -- "$(date '+%Y-%m-%d %H:%M') $*" >> $HOME/caravan-agent-hours/wake.log; }
H=$(date +%H); M=$(date +%M)   # 24/7 since Nov 23, 2026 (was 8-12 only)
if ! curl -s -m 5 $API/health | grep -q '"status":"ok"'; then
  log "Paperclip not running; starting it"
  (cd $HOME && PAPERCLIP_NO_BROWSER=1 nohup npx --yes paperclipai@2026.1117.0 run >> $HOME/caravan-agent-hours/paperclip.log 2>&1 &)
  for i in {1..60}; do sleep 3; curl -s -m 3 $API/health | grep -q '"status":"ok"' && break; done
  curl -s -m 5 $API/health | grep -q '"status":"ok"' || { log "Paperclip did not start"; exit 1; }
fi
ISSUES=$(curl -s -m 20 "$API/companies/$CO/issues")
if (( 10#$H == 8 && 10#$M < 30 )); then   # morning review for the CEO: finished team work from the last 24 hours (not member questions)
  BODY=$(print -r -- "$ISSUES" | /usr/bin/python3 -c "
import sys,json,datetime
d=json.load(sys.stdin); d=d.get('items',d) if isinstance(d,dict) else d
now=datetime.datetime.now(datetime.timezone.utc); team={$(printf "'%s'," $AGENTS)}
if any(i.get('title','').startswith('Morning review') and i.get('status') in ('todo','in_progress') for i in d): sys.exit(0)
done=[i for i in d if i.get('status')=='done' and i.get('assigneeAgentId') in team and i.get('assigneeAgentId')!='$CEO' and 'Caravan question id' not in (i.get('description') or '') and i.get('updatedAt') and (now-datetime.datetime.fromisoformat(i['updatedAt'].replace('Z','+00:00'))).total_seconds()<86400]
if not done: sys.exit(0)
print(json.dumps({'title':'Morning review: '+str(len(done))+' finished task(s)','status':'todo','priority':'medium','assigneeAgentId':'$CEO',
 'description':'Review each task below against its brief and DESIGN.md (Phase 1 standards). Post Ready / Needs changes / Rejected for each, then decisions for the founder.\n\n'+'\n'.join('- '+(i.get('identifier') or i['id'])+': '+i.get('title','') for i in done)}))" 2>/dev/null)
  if [[ -n "$BODY" ]]; then curl -s -m 20 -X POST "$API/companies/$CO/issues" -H 'content-type: application/json' -d "$BODY" >/dev/null && log "morning review filed for CEO"; ISSUES=$(curl -s -m 20 "$API/companies/$CO/issues"); fi
fi
for A in $AGENTS; do
  n=$(print -r -- "$ISSUES" | /usr/bin/python3 -c "import sys,json;d=json.load(sys.stdin);d=d.get('items',d) if isinstance(d,dict) else d;print(sum(1 for i in d if i.get('assigneeAgentId')=='$A' and i.get('status') in ('todo','in_progress') and 'Caravan question id' not in (i.get('description') or '')))" 2>/dev/null)
  st=$(curl -s -m 10 "$API/agents/$A" | /usr/bin/python3 -c "import sys,json;print(json.load(sys.stdin).get('status',''))" 2>/dev/null)
  if [[ "$st" == running ]]; then log "${A:0:8}: already working, left alone"; continue; fi   # waking a running agent cancels its run
  if [[ "${n:-0}" -gt 0 ]]; then
    r=$(curl -s -m 20 -X POST $API/agents/$A/heartbeat/invoke -H 'content-type: application/json' -d '{}')
    log "${A:0:8}: $n open task(s), wake -> $(print -r -- $r | /usr/bin/python3 -c 'import sys,json;print(json.load(sys.stdin).get("status","?"))' 2>/dev/null)"
  else log "${A:0:8}: no open tasks"; fi
done
