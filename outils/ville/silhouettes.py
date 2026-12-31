# De l'image d'identification aux silhouettes : le contour visible de chaque bâtiment, pour pouvoir le toucher.
import cv2, numpy as np, json, sys
from shapely.geometry import Polygon, Point
V=json.load(open("ville.json")); bat=[Polygon(r[0],r[1:]).buffer(0) for r in V["bat"]]
LIEUX=[((-484,293),"La cathédrale Saint-Germain"),((-592,355),"Le Musée régional"),((-479,70),"L’hôtel de ville"),((-499,151),"Le palais de justice"),((-559,292),"La salle de spectacle"),((-214,-70),"La gare de Rimouski"),((-919,205),"L’hôpital"),((-829,-461),"Le cégep"),((-664,321),"L’Institut maritime"),((404,523),"L’Hôtel Rimouski")]
noms={}
for (x,y),n in LIEUX:
    d=[(p.distance(Point(x,y)),k) for k,p in enumerate(bat)]; q=min(d)
    if q[0]<40: noms[q[1]]=n
for c,amin,eps,but,taille in (("l",150,1.1,(.665,.70),(3200,12000)),("m",70,.8,(.70,.655),(2600,9000))):
    im=cv2.imread(f"rendus/id-{c}.png")[...,::-1].astype(int); K=im[...,0]+256*im[...,1]; H,W=K.shape
    out=[]; aires={}
    ks,n=np.unique(K,return_counts=True)
    for k,a in zip(ks,n):
        if k==0 or a<amin: continue
        ys,xs=np.where(K==k); x0,y0,x1,y1=xs.min(),ys.min(),xs.max()+1,ys.max()+1
        m=(K[y0:y1,x0:x1]==k).astype(np.uint8); m=cv2.morphologyEx(np.pad(m,3),cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
        cs,_=cv2.findContours(cv2.resize(m,None,fx=2,fy=2,interpolation=cv2.INTER_NEAREST),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
        pts=[]
        for q in sorted(cs,key=cv2.contourArea,reverse=True)[:3]:
            if cv2.contourArea(q)/4<amin*.4: continue
            p=cv2.approxPolyDP(q,eps*2,True)[:,0]
            if len(p)>2: pts.append([[round((x/2-3+x0)),round((y/2-3+y0))] for x,y in p])
        if not pts: continue
        haut=int(y0); sur=int(np.median(xs[ys<=y0+max(2,(y1-y0)*.12)]))
        d="".join("M"+" ".join(f"{x} {y}" for x,y in p)+"Z" for p in pts)
        out.append([d,sur,haut,noms.get(int(k)-1,"")]); aires[d]=a
    out.sort(key=lambda o:0 if not o[3] else 1)
    dep=min((i for i,o in enumerate(out) if not o[3] and taille[0]<aires[o[0]]<taille[1]),key=lambda i:np.hypot(out[i][1]/W-but[0],out[i][2]/H-but[1]))
    json.dump({"w":W,"h":H,"i":dep,"b":out},open(f"rendus/ville-{c}.json","w"),ensure_ascii=False,separators=(",",":")); print(c,len(out),[o[3] for o in out if o[3]])
