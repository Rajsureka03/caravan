import os
# Pass 428 tests: the Ask bar is pinned to the bottom on every page, phone and desktop.
import sys, asyncio, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from h import *
from playwright.async_api import async_playwright
OK = []; BAD = []
def check(name, cond, info=''):
    (OK if cond else BAD).append(name + ('' if cond else '  <-- ' + str(info)))
# Dec 14 merge: on Ask/Events/Jobs/Food the composer is the local sticky #ak-form (Pass 429–433 layout), elsewhere the fixed bar.
BAR = "(()=>{const b=['#ak-form','#ak-gbar'].map(s=>document.querySelector(s)).find(e=>e&&getComputedStyle(e).display!=='none'&&['fixed','sticky'].includes(getComputedStyle(e).position));if(!b)return null;const r=b.getBoundingClientRect();return {id:b.id,x:r.left,y:r.top,w:r.width,h:r.height,bottom:r.bottom}})()"
SCROLL = "(()=>{for(const e of document.querySelectorAll('*')){const c=getComputedStyle(e);if(/(auto|scroll)/.test(c.overflowY)&&e.scrollHeight>e.clientHeight+2)e.scrollTop=e.scrollHeight}})()"
async def run(p, w, h, tag):
    b, c = await ctx(p, w, h)
    pg, errs = await open_(c, '#ask')
    # 1) pinned on every page, same place before and after scrolling, bottom edge within 8-24px of the screen bottom
    for route in ['ask', 'events', 'jobs', 'market', 'food', 'feed', 'settings/profile-appearance', 'settings/passport', 'settings/contacts', 'settings/security', 'settings/university', 'messages']:
        await pg.goto(BASE + '#' + route); await pg.wait_for_timeout(2200)
        a = await pg.evaluate(BAR); await pg.evaluate(SCROLL); await pg.wait_for_timeout(500); z = await pg.evaluate(BAR)
        check(f'{tag} {route}: bar shown', bool(a), a)
        if a and z:
            tb = await pg.evaluate("(()=>{const t=document.querySelector('.cv-tabs');return t&&getComputedStyle(t).display!=='none'?t.getBoundingClientRect().top:null})()")
            gap = (tb if tb is not None else h) - a['bottom']   # Dec 14: on phones the bar sits above the tab bar
            check(f'{tag} {route}: at the bottom ({gap:.0f}px)', 4 <= gap <= 52, gap)  # sticky composer keeps its 8/16px offset + margin
            check(f'{tag} {route}: stays put while scrolling', abs(a['y'] - z['y']) < 1 and abs(a['x'] - z['x']) < 1, (a, z))
            check(f'{tag} {route}: inside the screen', a['x'] >= 0 and a['x'] + a['w'] <= w + .5, a)
    # 2) typing: Shift+Enter adds a line and the bar grows upward; capped; scrolls past the cap
    await pg.goto(BASE + '#messages'); await pg.wait_for_timeout(2000)
    t = pg.locator('#ak-gin'); await t.click()
    before = await pg.evaluate(BAR)
    await t.type('first line'); await pg.keyboard.press('Shift+Enter'); await t.type('second line')
    await pg.wait_for_timeout(450); after = await pg.evaluate(BAR)
    v = await t.input_value()
    check(f'{tag} Shift+Enter keeps a new line in the box', v == 'first line\nsecond line', v)
    check(f'{tag} the bar grows upward (bottom fixed)', after['h'] > before['h'] and abs(after['bottom'] - before['bottom']) < 1, (before, after))
    dock = await pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--akdock')")
    check(f'{tag} --akdock follows the bar height', abs(float(dock.replace('px', '')) - after['h']) <= 1, (dock, after['h']))
    for i in range(12): await pg.keyboard.press('Shift+Enter'); await t.type(f'line {i}')
    await pg.wait_for_timeout(450)
    th = await pg.evaluate("(()=>{const t=document.getElementById('ak-gin');return [t.offsetHeight,getComputedStyle(t).overflowY,t.scrollHeight]})()")
    check(f'{tag} box height capped at 168 and scrolls', th[0] <= 168 and th[1] == 'auto' and th[2] > th[0], th)
    # 3) Enter sends: from another page the message lands in Ask
    await t.fill('free events this weekend'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(2500)
    url = pg.url.split('#')[-1]; turn = await pg.evaluate("(document.querySelector('.ak')||{}).textContent||''")
    check(f'{tag} Enter on another page opens Ask with the message', url.startswith('ask') and 'free events this weekend' in turn.lower(), url)
    sh = await pg.evaluate("(()=>{const t=document.getElementById('ak-in');return t?[t.value,t.offsetHeight]:null})()")
    check(f'{tag} Ask box is empty and one line after sending', sh and sh[0] == '' and sh[1] <= 48, sh)
    # 4) Enter with an empty box sends nothing and keeps focus
    n0 = await pg.evaluate("document.querySelectorAll('.ak-chat li, .ak-turn, .ak-u').length")
    await pg.locator('#ak-in').click(); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(500)
    n1 = await pg.evaluate("document.querySelectorAll('.ak-chat li, .ak-turn, .ak-u').length"); foc = await pg.evaluate("document.activeElement && document.activeElement.id")
    check(f'{tag} empty Enter sends nothing and keeps focus', n0 == n1 and foc == 'ak-in', (n0, n1, foc))
    # 5) slash menu still takes Enter (picks a section instead of sending)
    await pg.locator('#ak-in').type('/ev'); await pg.wait_for_timeout(300)
    has = await pg.evaluate("!!document.getElementById('ak-slash')")
    await pg.keyboard.press('Enter'); await pg.wait_for_timeout(800)
    sec = await pg.evaluate("(document.querySelector('.ak-secp')||{}).textContent||''"); val = await pg.locator('#ak-in').input_value()
    check(f'{tag} slash menu: Enter picks /events', has and '/events' in sec and val == '', (has, sec, val))
    # 6) the textarea is labelled and announces how Enter works
    lab = await pg.evaluate("(()=>{const t=document.getElementById('ak-in');return [t.tagName,t.labels&&t.labels.length,(document.getElementById(t.getAttribute('aria-describedby'))||{}).textContent]})()")
    check(f'{tag} box is a labelled textarea with key help', lab[0] == 'TEXTAREA' and lab[1] == 1 and 'Shift+Enter' in (lab[2] or ''), lab)
    # 7) phone keyboard: the bar rides on top of it (visualViewport stand-in)
    if w <= 900:
        await pg.evaluate("Object.defineProperty(window,'visualViewport',{configurable:true,value:{height:%d,offsetTop:0,addEventListener(){}}}); window.akPinTick()" % (h - 300))
        await pg.wait_for_timeout(300); k = await pg.evaluate(BAR)
        check(f'{tag} keyboard up: bar sits above it', k and 304 <= h - k['bottom'] <= 352, k)
        chips = await pg.evaluate("(()=>{const q=document.querySelector('#ak-form .ak-quick');return q?getComputedStyle(q).display:'none'})()")
        check(f'{tag} keyboard up: suggestion chips step aside', chips == 'none', chips)
        await pg.evaluate("Object.defineProperty(window,'visualViewport',{configurable:true,value:{height:%d,offsetTop:0,addEventListener(){}}}); window.akPinTick()" % h)
        await pg.wait_for_timeout(300); k2 = await pg.evaluate(BAR)
        tb2 = await pg.evaluate("(()=>{const t=document.querySelector('.cv-tabs');return t&&getComputedStyle(t).display!=='none'?t.getBoundingClientRect().top:null})()")
        check(f'{tag} keyboard down: bar back at the bottom', k2 and 4 <= (tb2 if tb2 is not None else h) - k2['bottom'] <= 52, (k2, tb2))
    # 8) one composer at a time: an open conversation hides the Ask bar; overlays sit above it
    await pg.goto(BASE + '#messages'); await pg.wait_for_timeout(2000)
    row = await pg.query_selector('.mpanel li button, [data-thread], .mrow, .mdw-pick li')
    if row:
        await row.click(); await pg.wait_for_timeout(1200)
        check(f'{tag} open conversation: Ask bar steps aside', await pg.evaluate(BAR) is None)
    # 9) desktop: the bar follows the side menu
    if w > 900:
        await pg.goto(BASE + '#ask'); await pg.wait_for_timeout(2000)
        a = await pg.evaluate(BAR)
        col = await pg.evaluate("(()=>{const r=document.querySelector('.ak-bar').getBoundingClientRect();return [r.left,r.width]})()")
        mid = a['x'] + a['w'] / 2; cmid = col[0] + col[1] / 2
        check(f'{tag} centred under the content column', abs(mid - cmid) < 2, (mid, cmid))
        tog = await pg.query_selector('#ak-side .ak-x, .ak-sidebtn')
        if tog:
            await tog.click(); await pg.wait_for_timeout(900)
            a2 = await pg.evaluate(BAR); col2 = await pg.evaluate("(()=>{const r=document.querySelector('.ak-bar').getBoundingClientRect();return [r.left,r.width]})()")
            check(f'{tag} re-centres when the side menu closes', abs((a2['x'] + a2['w'] / 2) - (col2[0] + col2[1] / 2)) < 2, (a2, col2))
    bad = [e for e in errs if 'file:///api' not in e and 'CORS' not in e and 'net::ERR' not in e and 'Failed to load resource' not in e]
    check(f'{tag} no page errors', not bad, bad[:3])
    await b.close()
async def main():
    async with async_playwright() as p:
        await run(p, 390, 844, 'phone')
        await run(p, 1440, 900, 'desk')
    print('\n'.join(BAD)); print(f'{len(OK)} passed, {len(BAD)} failed')
asyncio.run(main())
