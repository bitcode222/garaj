"""The town map on the storefront's home (docs/STOREFRONT.md, "The map"), drawn from OpenStreetMap data (ODbL).

To move the pin: put the shop's place in LAT, LON, save the answer of https://overpass-api.de/api/interpreter to the query
below (with a box around that place) as a file, then: python3 scripts/storefront-map.py that-file.json
The place names it prints (px from the pin) go in PLACES, public/service/home.js.

[out:json][timeout:90][bbox:45.7855,24.1230,45.8125,24.1810];
(way[highway];way[railway=rail];way[waterway~"river|stream"];way[natural=water];relation[natural=water];way[leisure~"park|garden|pitch|stadium"];relation[leisure=park];way[landuse~"grass|forest|cemetery"];way[building];node[place~"square|neighbourhood|suburb|quarter"];way[place=square];node[railway=station];);
out geom;
"""
import json,math,re,sys
d=json.load(open(sys.argv[1]))['elements']
LAT,LON=45.7990,24.1572   # where the pin stands
K=0.82; W0,W1,H0,H1=1720,980,800,430   # the sheet (.plan in home.css): px left/right of, above/below the pin
# Only what a screen can show is drawn, the rest of the sheet stays plain land: a whole drawing was the heaviest file on the
# phone's first screen. The page shows at most 402 px to the sides, 94 under the pin, and above it as much as the shop's card
# is tall (300-480, more with large text). When home.css shows more of the map, draw more here.
SEEN=(420,420,600,110)
MX=math.cos(math.radians(LAT))*111320*K; MY=111200*K
P=lambda g:((g['lon']-LON)*MX+W0,(LAT-g['lat'])*MY+H0)
W,H=W0+W1,H0+H1
BOX=[v*2 for v in(W0-SEEN[0],W0+SEEN[1],H0-SEEN[2],H0+SEEN[3])]
past=lambda p:{i for i,out in enumerate((p[0]<BOX[0],p[0]>BOX[1],p[1]<BOX[2],p[1]>BOX[3])) if out}   # the sides of the drawn part it is past
def seen(pts,close):
    """Without the points that only shape what is past one side of the drawn part, so what is inside stays exactly the same."""
    if set.intersection(*map(past,pts)): return []
    out=[]
    for i,p in enumerate(pts):
        before=out[-1:] or (pts[-1:] if close else [])
        after=pts[i+1:i+2] or (out[:1] if close else [])
        if not set.intersection(past(p),*map(past,before+after)): out.append(p)
    return out
def path(geo,close=False,whole=False):
    q=[(round(x*2),round(y*2)) for x,y in(P(g) for g in geo if g)]
    if close: q=q[:-1]
    inside=seen(q,close) if q else []
    if not inside: return ''
    if not whole: q=inside
    out=f'M{q[0][0]} {q[0][1]}l'; a=q[0]; seg=[]
    for b in q[1:]:
        if b==a: continue
        seg.append(f'{b[0]-a[0]} {b[1]-a[1]}'); a=b
    if not seg: return ''
    return out+' '.join(seg).replace(' -','-')+('z' if close else '')
def area(geo):
    p=[P(g) for g in geo]; return abs(sum(p[i][0]*p[i-1][1]-p[i-1][0]*p[i][1] for i in range(len(p))))/2
L={k:[] for k in 'green water build big mid small foot rail river stream square'.split()}
for e in d:
    t=e.get('tags',{}); h=t.get('highway'); geos=[e['geometry']] if 'geometry' in e else [m['geometry'] for m in e.get('members',[]) if m.get('role')=='outer' and 'geometry' in m]
    if t.get('tunnel') in('yes','culvert'): continue
    for g in geos:
        closed=g[0]==g[-1]
        if 'building' in t:
            if area(g)>22: L['build'].append(path(g,True))
        elif t.get('natural')=='water': L['water'].append(path(g,True))
        elif t.get('leisure') in('park','garden','pitch','stadium') or t.get('landuse') in('grass','forest','cemetery'): L['green'].append(path(g,True))
        elif h:
            if h in('pedestrian',) and closed: L['square'].append(path(g,True))
            k='big' if re.match('primary|secondary|trunk|motorway$',h) else 'mid' if h.startswith('tertiary') else 'small' if h in('residential','unclassified','living_street','pedestrian') else 'foot' if h in('service',) else None
            if k: L[k].append(path(g))
        elif t.get('railway')=='rail': L['rail'].append(path(g,whole=True))   # cut, its dashes would start elsewhere
        elif t.get('waterway')=='river': L['river'].append(path(g))
        elif t.get('waterway')=='stream': L['stream'].append(path(g))
j=lambda k:''.join(L[k])
st=lambda k,c,w,x='':f'<path fill="none" stroke="{c}" stroke-width="{w}"{x} d="{j(k)}"/>'
s=f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W*2} {H*2}"><rect width="100%" height="100%" fill="#f3efe7"/><path fill="#e2e6d6" d="{j('green')}"/><path fill="#c6d4da" d="{j('water')}"/><g stroke-linecap="round" stroke-linejoin="round">{st('stream','#c6d4da',7)}{st('river','#c6d4da',30)}<path fill="#fff" d="{j('square')}"/>{st('foot','#fff',5)}{st('small','#fff',13)}{st('mid','#fff',20)}{st('big','#e3ddd1',34)}{st('big','#fff',27)}</g><path fill="#e4ddd0" d="{j('build')}"/>{st('rail','#b9b3a8',5)}{st('rail','#f3efe7',2.4,' stroke-dasharray="14 14"')}</svg>'''
open('public/service/images/harta-sibiu.svg','w').write(s); print(len(s)//1024,'KB',W,H)
for n,la,lo in [('Piața Mare',45.79655,24.15215),('Piața Mică',45.79792,24.1512),('Gara Sibiu',45.80005,24.1617),('Orașul de Jos',45.8003,24.1475),('Orașul de Sus',45.7951,24.1500),('Cibin',45.8035,24.1500)]:
    x,y=P({'lat':la,'lon':lo});print(n,round(x-W0),round(y-H0))
# nearest named street to the pin
best=[]
for e in d:
    t=e.get('tags',{})
    if t.get('highway') and t.get('name'):
        for g in e['geometry']:
            x,y=P(g);best.append((math.hypot(x-W0,y-H0)/K,t['name']))
print(sorted(best)[:6])
rv=[P(g) for e in d if e.get('tags',{}).get('waterway')=='river' for g in e['geometry']]
print([ (round(x-W0),round(y-H0)) for x,y in rv if abs(x-W0)<1300][::12])
