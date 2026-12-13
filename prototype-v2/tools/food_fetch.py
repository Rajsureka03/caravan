# Nationwide US food places from OpenStreetMap (ODbL) via Overpass. Time-boxed: run repeatedly until ALLDONE.
import json, os, sys, time, urllib.parse, urllib.request, threading
OUT=os.path.expanduser('~/t/food'); T0=time.time(); BUDGET=float(sys.argv[1]) if len(sys.argv)>1 else 150
ST='AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split()
BIG={'CA':(32.5,-124.5,42.0,-114.1),'TX':(25.8,-106.7,36.5,-93.5),'FL':(24.4,-87.7,31.0,-80.0),'NY':(40.5,-79.8,45.0,-71.8),'PA':(39.7,-80.6,42.3,-74.7),'IL':(36.9,-91.6,42.5,-87.0),'OH':(38.4,-84.9,42.0,-80.5),'NJ':(38.9,-75.6,41.4,-73.9),'MI':(41.7,-90.5,48.3,-82.1),'NC':(33.8,-84.4,36.6,-75.4),'WA':(45.5,-124.8,49.0,-116.9),'MA':(41.2,-73.6,42.9,-69.9),'VA':(36.5,-83.7,39.5,-75.2)}
EP=['https://overpass-api.de/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter']
UA='caravan-food-index/1.0 (OpenStreetMap data build)'
SEL='nwr["amenity"~"^(restaurant|fast_food|cafe|food_court|ice_cream)$"]["name"](area.a)%s'
def jobs():
    J=[]
    for s in ST:
        if s in BIG:
            a,b,c,d=BIG[s]; n=3
            for i in range(n):
                for j in range(n):
                    bb='(%.3f,%.3f,%.3f,%.3f)'%(a+(c-a)*i/n,b+(d-b)*j/n,a+(c-a)*(i+1)/n,b+(d-b)*(j+1)/n)
                    J.append(('%s_%d%d'%(s,i,j),s,bb))
        else: J.append((s,s,''))
    return [j for j in J if not os.path.exists(os.path.join(OUT,j[0]+'.json')) and not (j[1]=='GA' and os.path.exists(os.path.join(OUT,'GA.json')))]
lock=threading.Lock(); Q=jobs(); print('todo',len(Q),flush=True)
def worker(ep):
    while True:
        rem=BUDGET-(time.time()-T0)
        if rem<40: return
        with lock:
            if not Q: return
            name,s,bb=Q.pop(0)
        q='[out:json][timeout:%d];area["ISO3166-2"="US-%s"][admin_level=4]->.a;(%s;);out center tags;'%(int(rem-10),s,SEL%bb)
        try:
            r=urllib.request.Request(ep,data=urllib.parse.urlencode({'data':q}).encode(),headers={'User-Agent':UA})
            with urllib.request.urlopen(r,timeout=rem-5) as x: raw=x.read()
            try: d=json.loads(raw)
            except Exception: raise Exception('notjson '+raw[:120].decode('utf-8','ignore').replace(chr(10),' '))
            if d.get('remark') and 'timed out' in d['remark']: raise Exception('remark timeout')
            json.dump(d['elements'],open(os.path.join(OUT,name+'.json'),'w')); print(name,len(d['elements']),ep[8:20],flush=True)
        except Exception as e:
            print('fail',name,type(e).__name__,str(e)[:60],flush=True)
            with lock: Q.append((name,s,bb))
            time.sleep(15)
ts=[threading.Thread(target=worker,args=(e,)) for e in EP]
[t.start() for t in ts]; [t.join() for t in ts]
print('left',len(jobs()),flush=True)
