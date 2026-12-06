import json, re
exec(open('mo_ab.py').read())
NL = {'Live Music':'Check the calendar and grab tickets early for big shows.','Brewery':'Easy, low-key pick for an afternoon with friends.','Dive Bar':'No-frills crowd and cheap drinks.','Cocktail Bar':'Go for a slower, dressed-up night out.','Dance Club':'Comes alive late; expect a line and a cover on big nights.','Pub':'Easy, low-key pick for a night with friends.','Sports Bar':'Best on game nights with a group.','Cinema':'Check showtimes and student prices online.'}
data, cities, cur = {}, [], None
for f in 'abcdef':
    for l in open(f + '.txt'):
        l = l.rstrip('\n')
        if l.startswith('## '): cur = l[3:]; data[cur] = []; continue
        if not l.strip(): continue
        p = l.split('|'); assert len(p) in (8, 9), (cur, l)
        if len(p) == 8: p.append(MO.get(p[1], '') if p[0] == 'F' else '')
        s, n, area, cat, pr, best, tags, desc, mo = p
        assert s in 'FN' and pr in ('$', '$$', '$$$'), l
        tl = [t for t in tags.split(',') if t]
        extra = {'Sit-Down':'Group Spot','Casual Eats':'Student-Friendly','Coffee & Bakery':'Quiet Study','Late-Night Bites':'Late Night','Live Music':'Live Music','Brewery':'Group Spot','Dive Bar':'Cheap Drinks','Cocktail Bar':'Date Night','Dance Club':'Dance Floor','Pub':'Group Spot','Sports Bar':'Group Spot','Cinema':'Student-Friendly'}
        for add in ([extra.get(cat, 'Student-Friendly')] if len(tl) < 2 else []) + (['Student-Friendly'] if len(tl) < 1 else []):
            if add not in tl: tl.append(add)
        if len(tl) < 2: tl.append('Student-Friendly' if 'Student-Friendly' not in tl else 'Local Favorite')
        tags = ','.join(tl[:3])
        if s == 'F': assert mo, (cur, n)
        if len(desc) < 60:
            if s == 'F' and mo and mo.lower() not in desc.lower(): desc += ' Order: ' + mo[0].lower() + mo[1:] + '.' if False else ''
            if s == 'N': desc = (desc + ' ' + NL.get(cat, '')).strip()
        data[cur].append([s, n, area, cat, pr, best, tags, desc, mo])
for c, L in data.items():
    nf = sum(1 for x in L if x[0] == 'F'); nn = len(L) - nf
    assert nf >= 5 and nn >= 5 and len(L) >= 12, (c, nf, nn)
    names = [x[1] for x in L]; assert len(set(names)) == len(names), c
T = {}
for l in open('transit.txt'):
    c, t, lib = l.rstrip('\n').split('|'); T[c] = [t, lib]
assert set(T) == set(data), set(data) ^ set(T)
out = 'const SPC_RAW = ' + json.dumps({c: '\n'.join('|'.join(x) for x in L) for c, L in data.items()}, ensure_ascii=False, separators=(',', ':')) + ';\nconst SPC_TRANSIT = ' + json.dumps(T, ensure_ascii=False, separators=(',', ':')) + ';\n'
open('spc-data.js', 'w').write(out)
print(len(data), 'cities', sum(len(L) for L in data.values()), 'spots', len(out), 'bytes')
