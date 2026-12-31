# Du plan assemblé aux polygones (en mètres, repère u le long de la côte, v vers le fleuve).
import cv2, numpy as np, json, math
from shapely.geometry import Polygon, MultiPolygon, box, Point
from shapely.ops import unary_union
S=1.4; U0,V0=-2100,-900; S=1.7143*0.816667
M=cv2.imread("mosaique.png").astype(int); H,W=M.shape[:2]
B,G,R=M[...,0],M[...,1],M[...,2]
F=3                                              # suréchantillonnage : bords plus justes
def polys(mask, eps, amin, trous=True):
    m=cv2.resize((mask*255).astype(np.uint8),None,fx=F,fy=F,interpolation=cv2.INTER_CUBIC)
    m=(cv2.GaussianBlur(m,(0,0),1.2)>127).astype(np.uint8)
    cs,h=cv2.findContours(m,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE); out=[]
    if h is None: return out
    conv=lambda c:[(U0+(x+.5)/F/S, V0+(H-(y+.5)/F)/S) for x,y in cv2.approxPolyDP(c,eps*S*F,True)[:,0]]
    for i,c in enumerate(cs):
        if h[0][i][3]!=-1: continue
        p=conv(c)
        if len(p)<3: continue
        ts=[];k=h[0][i][2]
        while k!=-1:
            q=conv(cs[k])
            if len(q)>=3 and abs(cv2.contourArea(cs[k]))/(F*S)**2>12: ts.append(q)
            k=h[0][k][0]
        P=Polygon(p,ts if trous else []).buffer(0)
        for g in (P.geoms if isinstance(P,MultiPolygon) else [P]):
            if g.area>=amin: out.append(g)
    return out
noir=(R<95)&(G<95)&(B<95)
bat=polys(noir,.75,18)
bleu=(B>225)&(R<185)&(R>90)&(G<225)&(G>170)
rouge=(R>190)&(G<150)&(B<150)
# L'eau : le bleu, plus le blanc coincé entre le bleu et la ligne de côte, plus l'embouchure de la rivière.
eau=bleu.astype(np.uint8)
gris=(abs(R-192)<14)&(abs(G-192)<14)&(abs(B-192)<14)
vert=(G>225)&(R<215)&(B<215)&(R>150)
px=lambda u,v:(int((u-U0)*S),int(H-(v-V0)*S))
# Du large vers la côte : tout ce qui est au-dessus du premier pixel de la ligne de côte est de l'eau.
xa,xb=px(-1656,0)[0],px(1618,0)[0]
ligne=cv2.dilate(rouge.astype(np.uint8),np.ones((3,3),np.uint8))
prem=np.where(ligne.any(0),ligne.argmax(0),0)
prem=[int(np.median(prem[max(0,x-2):x+3])) for x in range(W)]
plein=eau.copy(); plein[:, :xa]=eau[:, :xa]
for x in range(xa,xb): plein[:prem[x]+1,x]=1
plein[:px(0,620)[1], :xa]=0
x1=px(-1480,0)[0]; yb=px(0,250)[1]; plein[:yb,xa:x1]=cv2.morphologyEx(plein[:yb,xa:x1],cv2.MORPH_CLOSE,np.ones((23,23),np.uint8))
plein=cv2.morphologyEx(plein,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8))
cv2.imwrite("eau.png",cv2.resize(plein*255,None,fx=.25,fy=.25))
eaup=polys(plein>0,1.0,150)
gr=cv2.morphologyEx(gris.astype(np.uint8),cv2.MORPH_OPEN,np.ones((2,2),np.uint8))
rues=polys(gr>0,.7,120)
stat=polys(((abs(R-230)<9)&(abs(G-230)<9)&(abs(B-230)<9)),1.2,200)
parcs=polys(vert,1.5,150)
j=lambda ps:[[[ [round(x,1),round(y,1)] for x,y in r.coords[:-1]] for r in [p.exterior,*p.interiors]] for p in ps]
json.dump({"bat":j(bat),"eau":j(eaup),"rues":j(rues),"stat":j(stat),"parcs":j(parcs)},open("ville.json","w"))
print({k:len(v) for k,v in dict(bat=bat,eau=eaup,rues=rues,stat=stat,parcs=parcs).items()}, sum(len(p.exterior.coords) for p in bat)/len(bat))
