import os
import sys, asyncio, json, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from h import *
from playwright.async_api import async_playwright
AJS = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'audit.js')).read()
SURF = os.environ.get('SURF', 'ask,feed,events,jobs,market,food,people,connection,everything,settings/profile-appearance,settings/passport,settings/contacts,settings/security,settings/university,messages,thread').split(',')
SCROLL_JS = """(()=>{let n=0;for(const e of document.querySelectorAll('*')){const c=getComputedStyle(e);if(/(auto|scroll)/.test(c.overflowY)&&e.scrollHeight>e.clientHeight+2){e.scrollTop=e.scrollHeight;n++}}scrollTo(0,document.body.scrollHeight);return n})()"""
# after scrolling to the end: the last piece of content must end above the bar
LAST_JS = """(()=>{const b=['#ak-form','#ak-gbar'].map(s=>document.querySelector(s)).find(e=>e&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).position==='fixed');if(!b)return null;const bt=b.getBoundingClientRect().top;let worst=null;
for(const sc of document.querySelectorAll('.sp-scroll, .ak-sc, #sp-view, .mpanel, .sp-inbox')){const c=getComputedStyle(sc);if(!/(auto|scroll)/.test(c.overflowY)&&sc!==document.scrollingElement)continue;
 const bR=b.getBoundingClientRect();const kids=[...sc.querySelectorAll('button,a,p,h2,h3,li,article,.fc,.ak-card,img,dd,dt')].filter(e=>{const r=e.getBoundingClientRect();return r.height>0&&r.width>0&&r.right>bR.left&&r.left<bR.right&&!b.contains(e)&&!e.closest('aside,.sr')&&getComputedStyle(e).visibility!=='hidden'});
 if(!kids.length)continue;const last=kids.reduce((a,e)=>e.getBoundingClientRect().bottom>a.getBoundingClientRect().bottom?e:a);const lb=last.getBoundingClientRect().bottom;if(lb>bt+1&&(!worst||lb>worst[1]))worst=[(last.tagName+'.'+(last.className+'').split(' ')[0]).slice(0,50),Math.round(lb),Math.round(bt)]}
return worst})()"""
async def drive(pg, s):
    if s == 'thread':
        await pg.goto(BASE + '#messages'); await pg.wait_for_timeout(2500)
        el = await pg.query_selector('.mpanel li button, [data-thread], .mrow, .mdw-pick li')
        if el: await el.click(); await pg.wait_for_timeout(1500)
        return
    await pg.goto(BASE + '#' + s); await pg.wait_for_timeout(3000)
    for _ in range(3):
        b = await pg.query_selector('.ak-opts button')
        if not b: break
        try: await b.click(timeout=2000)
        except Exception: break
        await pg.wait_for_timeout(1200)
async def main():
    w, hh = map(int, sys.argv[1].split('x')); tag = sys.argv[2]
    tot = {}; report = {}
    async with async_playwright() as p:
        b, c = await ctx(p, w, hh)
        pg, errs = await open_(c, '#ask')
        for s in SURF:
            errs.clear(); await drive(pg, s)
            r1 = await pg.evaluate(AJS)
            await pg.evaluate(SCROLL_JS); await pg.wait_for_timeout(600)
            r2 = await pg.evaluate(AJS); last = await pg.evaluate(LAST_JS)
            await pg.screenshot(path=f'/tmp/a_{tag}_{s.replace("/","_")}.png')
            merged = {k: sorted((set(r1[k]) if k != 'overlap' else set()) | set(r2[k])) for k in r1 if k != 'bar'}
            if last: merged['occluded'] = [str(last)]
            e2 = [e for e in errs if 'file:///api' not in e and 'net::ERR' not in e and 'Failed to load resource' not in e and 'CORS' not in e]
            if e2: merged['errors'] = e2[:5]
            report[s] = {k: v for k, v in merged.items() if v}; report[s]['bar'] = r1['bar']
            for k, v in merged.items(): tot[k] = tot.get(k, 0) + len(v)
        await b.close()
    json.dump(report, open(f'/tmp/audit_{tag}.json', 'w'), indent=1)
    print(tag, json.dumps(tot))
asyncio.run(main())
