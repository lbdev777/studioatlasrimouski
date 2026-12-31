# Le plan du centre-ville, en SVG : la vraie ligne de côte et les vrais bâtiments, pour l'en-tête des pages.
import json, sys
from shapely.geometry import Polygon, box
from shapely.ops import unary_union
V=json.load(open("ville.json")); P=lambda k:[Polygon(r[0],r[1:]).buffer(0) for r in V[k]]
u0,u1,v0,v1=-1420,1010,80,684; K=2400/(u1-u0); cadre=box(u0,v0,u1,v1)
def d(g,eps):
    o=""
    for p in getattr(g,"geoms",[g]):
        if p.geom_type!="Polygon" or p.area<25: continue
        for r in [p.exterior,*p.interiors]:
            q=list(r.simplify(eps).coords)[:-1]
            if len(q)<3: continue
            o+="M"+" ".join(f"{round((x-u0)*K)} {round((v1-y)*K)}" for x,y in q)+"Z"
    return o
eau=unary_union(P("eau")); terre=cadre.difference(eau).buffer(1.5).buffer(-1.5)
rues=unary_union(P("rues")).intersection(terre); bat=[p.intersection(cadre) for p in P("bat") if p.intersects(cadre)]
W,H=2400,round((v1-v0)*K)
s=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}"><!-- Rimouski : données © les contributeurs d’OpenStreetMap (ODbL) --><path fill="#fff" d="{d(terre,1.2)}"/><path fill="#E4ECF3" fill-rule="evenodd" d="{d(rues,1.2)}"/><path fill="#B9CADB" d="{"".join(d(b,.9) for b in bat)}"/></svg>'
open("rendus/plan.svg","w").write(s); print(len(s),W,H,len(bat))
