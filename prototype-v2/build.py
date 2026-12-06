import json,sys,os
d=os.path.dirname(os.path.abspath(__file__))
s=open(os.path.join(d,'src.html'),encoding='utf-8').read()
data=open(os.path.join(d,'data.json'),encoding='utf-8').read()
# merge the multi-source collector output (events-pipeline -> events.json) when present; drop events that already started
ev_path=os.path.join(d,'events.json')
if os.path.exists(ev_path):
    import datetime
    D=json.loads(data); E=json.load(open(ev_path,encoding='utf-8'))
    cut=datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(hours=6)
    def fresh(e):
        try: return datetime.datetime.fromisoformat(e['start'])>=cut
        except Exception: return False
    rm_path=os.path.join(d,'events-removed.json')   # Dec 1, 2026: cancelled / dead-link events found by the link check
    RM=set(json.load(open(rm_path))) if os.path.exists(rm_path) else set()
    for k,c in E['cities'].items():
        c['ev']={r:[e for e in L if fresh(e) and e.get('id') not in RM] for r,L in c['ev'].items()}
        c['ev']={r:L for r,L in c['ev'].items() if L}
    D['cities']={k:c for k,c in E['cities'].items() if c['ev']}
    D['eventSources']=E.get('sources',{})
    data=json.dumps(D,separators=(',',':'))
    print('merged events.json:',len(D['cities']),'cities')
topo=open(sys.argv[1],encoding='utf-8').read()
geo=open(os.path.join(d,'geo.json'),encoding='utf-8').read()   # make_geo.py output
schools=open(os.path.join(d,'schools.json'),encoding='utf-8').read()   # make_schools.py output
flags=open(os.path.join(d,'flags.json'),encoding='utf-8').read()   # make_flags.cjs output
places=open(os.path.join(d,'places.json'),encoding='utf-8').read() if os.path.exists(os.path.join(d,'places.json')) else 'null'   # make_places.py output (OpenStreetMap)
safe=lambda x: x.replace('</','<\\/')
# Par Avion redesign (Nov 22, 2026): every redesign/*.css file is inlined, in name order, at /*__REDESIGN__*/ in src.html
rd_dir=os.path.join(d,'redesign')
rd_css=''.join('/* '+f+' */\n'+open(os.path.join(rd_dir,f),encoding='utf-8').read()+'\n' for f in sorted(os.listdir(rd_dir)) if f.endswith('.css')) if os.path.isdir(rd_dir) else ''
s=s.replace('/*__REDESIGN__*/',rd_css.replace('</','<\\/'))
# Culture tab (Nov 23, 2026): the 3D landmarks bundle (culture/culture3d.js) is inlined at /*__CULTURE__*/
cu=os.path.join(d,'culture','culture3d.js')
s=s.replace('/*__CULTURE__*/',open(cu,encoding='utf-8').read().replace('</','<\\/') if os.path.exists(cu) else '')
# Caravan agent client (Nov 29, 2026): shared by web and mobile, inlined at /*__AGENT_CLIENT__*/
ag=os.path.join(d,'agent','agent-client.js')
s=s.replace('/*__AGENT_CLIENT__*/',open(ag,encoding='utf-8').read().replace('</','<\\/') if os.path.exists(ag) else '')
s=s.replace('/*__DATA__*/null',safe(data)).replace('/*__TOPO__*/null',safe(topo)).replace('/*__GEO__*/null',safe(geo)).replace('/*__SCHOOLS__*/null',safe(schools)).replace('/*__FLAGS__*/null',safe(flags)).replace('/*__PLACES__*/null',safe(places))
open(os.path.join(d,'index.html'),'w',encoding='utf-8').write(s)
print('built', len(s))
# claude.ai artifact variant: the publish step adds the document skeleton itself
import re
a=s
a=re.sub(r'^<!doctype html>\s*<html[^>]*>\s*<head>\s*','',a,flags=re.I)
a=re.sub(r'<meta charset="utf-8">\s*<meta name="viewport"[^>]*>\s*','',a)
a=a.replace('</head>\n<body>\n','',1)
a=re.sub(r'</body>\s*</html>\s*$','',a)
# claude.ai blocks the camera and the face-model CDNs, so the 18+ check runs in its demo mode there (Nov 27, 2026)
k=a.rfind('<script id="fc-js">')   # the real script tag is the last one (a CSS comment also mentions it)
if k>=0: a=a[:k]+'<script>window.CARAVAN_FC_DEMO = 1;</script>\n'+a[k:]
open(os.path.join(d,'artifact.html'),'w',encoding='utf-8').write(a)
print('artifact', len(a), a[:60].replace('\n',' '))
