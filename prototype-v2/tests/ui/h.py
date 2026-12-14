# shared harness: seeded signed-in member, open a route, return page
import json
import os
BASE=os.environ.get('BASE','file://'+os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..','index.html')))
SEED={'account':{'name':'Raj Test','email':'raj@test.dev','created':1733000000000,'pledged':True,'tourSeen':True,'setupLater':False},
 'loggedIn':True,'origin':'356','city':'atlanta-ga','theme':'dark','tourDone':True,'alAsked':'2026-12-01T00:00:00Z','appNudge':{'never':True},'themeV':2}   # themeV: skip the Dec 14 one-time switch to Light so the seeded theme holds
INIT="(()=>{try{const s=%s;for(const k in s)localStorage.setItem('caravan2.'+k,JSON.stringify(s[k]));localStorage.setItem('caravan2.tg.done','1');}catch(e){}})()"%json.dumps(SEED)
async def ctx(p,w,h):
    b=await p.chromium.launch(**({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}))
    mob=w<700
    c=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=1,is_mobile=mob,has_touch=mob)
    await c.add_init_script(INIT)
    return b,c
async def open_(c,route,wait=3500):
    pg=await c.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
    pg.on('console',lambda m:errs.append('console:'+m.text[:200]) if m.type=='error' else None)
    await pg.goto(BASE+route,wait_until='load',timeout=120000); await pg.wait_for_timeout(wait)
    return pg,errs
