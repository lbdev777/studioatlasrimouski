# Assemble les vues du plan (OpenStreetMap) et en tire les bâtiments, l'eau, les rues et les parcs en mètres.
import cv2, numpy as np, json, math
K=0.816667; S=1.7143*K                      # pixels d'image par mètre
U0,V0,U1,V1=-2100,-900,2300,1245
W,H=round((U1-U0)*S),round((V1-V0)*S)
M=np.full((H,W,3),255,np.uint8)
for j in range(4):
    for i in range(4):
        im=cv2.imread(f"tuiles/{i}-{j}.jpg")
        if im is None:
            if (i,j) in((0,3),(1,3)): im=np.full((772,1568,3),(255,200,140),np.uint8)
            else: continue
        im[:14,1500:]=im[20,1500] if False else im[:14,1500:]
        u0,v0=-2100+i*1100,-900+j*535
        # coin haut-gauche utile de l'image
        x=round((u0-U0)*S-8*K); y=round(H-((v0-V0)*S+945*K)-8*K)
        px0,py0=8,8; sub=im[py0:771,px0:1567]
        X,Y=x+px0,y+py0
        a0,b0=max(0,X),max(0,Y); a1,b1=min(W,X+sub.shape[1]),min(H,Y+sub.shape[0])
        if a1>a0 and b1>b0:
            M[b0:b1,a0:a1]=sub[b0-Y:b1-Y,a0-X:a1-X]
cv2.imwrite("mosaique.png",M)
print(W,H)
