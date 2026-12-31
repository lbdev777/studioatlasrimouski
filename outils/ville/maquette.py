# La maquette blanche de Rimouski : vrais bâtiments, vraies rues (OpenStreetMap), hauteurs estimées. Rendu Cycles.
#   python3 maquette.py <vue> <sortie.png> <largeur> <hauteur> <échantillons> [ident]
import bpy, json, math, random, sys, os, numpy as np
import mapbox_earcut as earcut
from shapely.geometry import Polygon, Point, LineString, box, MultiPolygon
from shapely.ops import unary_union
from shapely.prepared import prep
V=json.load(open("ville.json"))
vue,sortie,LX,LY,ECH=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5])
IDENT=len(sys.argv)>6
from vues import VUES
C=VUES[vue]
random.seed(1696)
P=lambda rs:[Polygon(r[0],r[1:]).buffer(0) for r in rs]
morceaux=lambda g:[x for x in getattr(g,"geoms",[g]) if x.geom_type=="Polygon" and x.area>1]
bat=P(V["bat"]); rues=unary_union(P(V["rues"])); eau=unary_union(P(V["eau"])); stat=unary_union(P(V["stat"])).simplify(.8); parcs=unary_union(P(V["parcs"])).simplify(1)
CADRE=box(-1656,-880,1900,1240)

class Maille:
    def __init__(s): s.v=[]; s.f=[]; s.m=[]
    def poly(s,anneaux,z,mat=0,sens=1):
        pts=np.array([p for a in anneaux for p in a],dtype=np.float64); fins=np.cumsum([len(a) for a in anneaux]).astype(np.uint32)
        t=earcut.triangulate_float64(pts,fins).reshape(-1,3); n=len(s.v)
        s.v+= [(x,y,z) for x,y in pts]
        for a,b,c in t:
            A,B,D=pts[a],pts[b],pts[c]; o=(B[0]-A[0])*(D[1]-A[1])-(B[1]-A[1])*(D[0]-A[0])
            s.f.append((n+a,n+b,n+c) if o*sens>0 else (n+a,n+c,n+b)); s.m.append(mat)
    def mur(s,anneau,z0,z1,mat=0):
        n=len(s.v); k=len(anneau); s.v+=[(x,y,z0) for x,y in anneau]+[(x,y,z1) for x,y in anneau]
        for i in range(k): j=(i+1)%k; s.f.append((n+i,n+j,n+k+j,n+k+i)); s.m.append(mat)
    def prisme(s,P,z0,z1,mat=0,toit=None):
        from shapely.geometry.polygon import orient
        P=orient(P); an=[list(P.exterior.coords)[:-1],*[list(r.coords)[:-1] for r in P.interiors]]
        for a in an: s.mur(a,z0,z1,mat)
        s.poly(an,z1,mat if toit is None else toit)
    def objet(s,nom,mats,lisse=False):
        me=bpy.data.meshes.new(nom); me.from_pydata([tuple(map(float,v)) for v in s.v],[],[tuple(map(int,f)) for f in s.f]); 
        for m in mats: me.materials.append(m)
        me.polygons.foreach_set("material_index",s.m); me.update(); o=bpy.data.objects.new(nom,me); bpy.context.collection.objects.link(o); return o

bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
def mat(nom,rgb,rug=.9,**k):
    m=bpy.data.materials.new(nom); m.use_nodes=True; b=m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value=(*[((c/255+.055)/1.055)**2.4 for c in rgb],1); b.inputs["Roughness"].default_value=rug
    for q,v in k.items(): b.inputs[q].default_value=v
    return m
BLANC=mat("blanc",(236,238,240)); TOIT=mat("toit",(244,245,246)); SOL=mat("sol",(226,230,233)); RUE=mat("rue",(170,181,192)); STAT=mat("stat",(205,212,218))
PARC=mat("parc",(206,219,208)); ARBRE=mat("arbre",(176,198,184)); 
EAU=mat("eau",C.get("eau",(24,72,132)),.22)
if 1:   # petites vagues : assez pour casser le reflet, pas assez pour faire décor
    nt=EAU.node_tree; b=nt.nodes["Principled BSDF"]; n=nt.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value=.05; n.inputs["Detail"].default_value=8
    co=nt.nodes.new("ShaderNodeTexCoord"); bu=nt.nodes.new("ShaderNodeBump"); bu.inputs["Strength"].default_value=.35; bu.inputs["Distance"].default_value=2.2
    nt.links.new(co.outputs["Object"],n.inputs["Vector"]); nt.links.new(n.outputs["Fac"],bu.inputs["Height"]); nt.links.new(bu.outputs["Normal"],b.inputs["Normal"])

# ── Hauteurs : les bâtiments connus, puis une estimation selon l'emprise ──
CONNUS=[((-484,293),"cathedrale"),((-592,355),"musee"),((-156,392),30),((-459,-461),21),((-355,-361),17),((-205,327),18),((-220,335),18),((-124,383),24),((404,523),17),((-664,321),15),((-479,70),13),((-499,151),15),((-506,211),17),((-381,125),18),((-559,292),13),((-919,205),30),((-846,-800),15),((153,419),14),((250,450),16),((276,417),12),((-635,-243),16)]
def hauteur(i,p):
    a=p.area; r=random.Random(i*7+3).random()
    if a<60: return 3
    if a<240: return 5.4+1.2*(r>.6)
    if a<420: return 6.4+2.6*(r>.45)
    if a<1100: return 7+3*(r>.4)+3*(r>.85)
    if a<4000: return 8+3.5*(r>.5)
    return 8.5+2*r
maisons=Maille(); 
champs=[]                                                     # un objet par bâtiment pour l'image d'identification
centre=[p.representative_point() for p in bat]
connu={}
for (x,y),h in CONNUS:
    i=min(range(len(bat)),key=lambda k:(0 if bat[k].contains(Point(x,y)) else 60+bat[k].distance(Point(x,y)))-min(bat[k].area,3000)/200); connu[i]=h
def toit_pignon(m,p,z,mat_t,pente=.42):
    r=p.minimum_rotated_rectangle; c=list(r.exterior.coords)[:4]
    d=lambda a,b:math.dist(a,b)
    if d(c[0],c[1])<d(c[1],c[2]): c=c[1:]+c[:1]
    ux,uy=(c[1][0]-c[0][0]),(c[1][1]-c[0][1]); w=d(c[1],c[2]); L=d(c[0],c[1]); av=.35
    cx,cy=sum(q[0] for q in c)/4,sum(q[1] for q in c)/4; e=1+2*av/max(L,1); f=1+2*av/max(w,1)
    X=(ux/L,uy/L); Y=(-X[1],X[0]); pt=lambda a,b,h:(cx+X[0]*a*L/2+Y[0]*b*w/2,cy+X[1]*a*L/2+Y[1]*b*w/2,h)
    zz=z-.12; H=zz+w/2*pente; n=len(m.v); rec=.0
    m.v+=[pt(-e,-f,zz),pt(e,-f,zz),pt(e,f,zz),pt(-e,f,zz),pt(-e+rec,0,H),pt(e-rec,0,H)]
    m.f+=[(n,n+1,n+5,n+4),(n+2,n+3,n+4,n+5),(n+1,n+2,n+5),(n+3,n,n+4),(n,n+3,n+2,n+1)]; m.m+=[mat_t,mat_t,0,0,0]
def batir(m,i,p):
    q=p.simplify(.35)
    if q.geom_type!="Polygon" or q.area<8: return 0
    h=connu.get(i) or hauteur(i,p); z=.0
    rect=p.area/max(p.minimum_rotated_rectangle.area,1)
    if h=="cathedrale":
        m.prisme(q,z,13,0,1); r=list(p.minimum_rotated_rectangle.exterior.coords)[:4]
        if math.dist(r[0],r[1])<math.dist(r[1],r[2]): r=r[1:]+r[:1]
        a=((r[0][0]+r[3][0])/2,(r[0][1]+r[3][1])/2); b=((r[1][0]+r[2][0])/2,(r[1][1]+r[2][1])/2)
        if a[1]<b[1]: a,b=b,a                                  # a : la façade, côté fleuve
        L=math.dist(a,b); d=((b[0]-a[0])/L,(b[1]-a[1])/L)
        nef=LineString([(a[0]+d[0]*6,a[1]+d[1]*6),(b[0],b[1])]).buffer(9.5,cap_style=2); toit_pignon(m,nef,13.2,1,1.15)
        t=(a[0]+d[0]*5,a[1]+d[1]*5); car=lambda c,s:LineString([(c[0]-d[0]*s,c[1]-d[1]*s),(c[0]+d[0]*s,c[1]+d[1]*s)]).buffer(s,cap_style=2)
        m.prisme(car(t,4.2),13,34,0,1); m.prisme(car(t,3.2),34,42,0,1); n=len(m.v); c=list(car(t,3.0).exterior.coords)[:4]
        m.v+=[(x,y,42) for x,y in c]+[(t[0],t[1],74)]; m.f+=[(n+k,n+(k+1)%4,n+4) for k in range(4)]; m.m+=[1]*4; return 74
    if h=="musee": m.prisme(q,z,11,0,1); toit_pignon(m,p,11,1,.8); return 16
    if p.area<330 and rect>.72 and h<9.5 and i not in connu:
        m.prisme(q,z,h-1.2,0,1); toit_pignon(m,p,h-1.2,1,.36+.18*random.Random(i).random()); return h
    m.prisme(q,z,h,0,1)
    if p.area>420:                                             # parapet et appentis de toit : ce qu'on voit d'un vrai toit plat
        dedans=q.buffer(-.7,join_style=2)
        for g in morceaux(dedans):
            from shapely.geometry.polygon import orient
            an=orient(q.difference(g)) if q.difference(g).geom_type=="Polygon" else None
            if an is not None: m.prisme(an,h,h+.7,0,1)
        rr=random.Random(i)
        for _ in range(min(6,1+int(p.area/900))):
            x0,y0,x1,y1=q.bounds; c=Point(rr.uniform(x0,x1),rr.uniform(y0,y1)); s=rr.uniform(1.2,3.4); k=math.radians(45*0+rr.choice([0,0,2]))
            b=box(c.x-s,c.y-s*.7,c.x+s,c.y+s*.7)
            if q.buffer(-2).contains(b): m.prisme(b,h,h+rr.uniform(1,2.6),0,1)
    return h

cam=C["cam"]; vis=C.get("zone"); 
garde=[i for i,p in enumerate(bat) if CADRE.contains(centre[i])]
if IDENT:
    for i in garde:
        m=Maille(); batir(m,i,bat[i])
        if m.f: o=m.objet("b%d"%i,[BLANC,TOIT]); o.pass_index=i+1
else:
    acc={min(garde,key=lambda k:bat[k].distance(Point(*a))) for a in C.get("accent",[])}
    for i in garde:
        if i not in acc: batir(maisons,i,bat[i])
    maisons.objet("maisons",[BLANC,TOIT])
    if acc:
        ac=Maille(); [batir(ac,i,bat[i]) for i in acc]; SIG=mat("signal",C.get("signal",(255,92,28)),.7); ac.objet("accent",[SIG,SIG])

# ── La nuit : des fenêtres allumées et des lampadaires, à la place du soleil ──
if C.get("nuit") and not IDENT:
    fen=Maille(); rf=random.Random(5)
    from shapely.geometry.polygon import orient
    for i in garde:
        q=bat[i].simplify(.6)
        if q.geom_type!="Polygon" or q.area<60: continue
        h=connu.get(i) or hauteur(i,bat[i]); h=13 if h=="cathedrale" else 9 if h=="musee" else h
        an=list(orient(q).exterior.coords); gros=q.area>420; actif=rf.random()
        for (x0,y0),(x1,y1) in zip(an,an[1:]):
            L=math.dist((x0,y0),(x1,y1))
            if L<3: continue
            tx,ty=(x1-x0)/L,(y1-y0)/L; nx,ny=ty*.06,-tx*.06; pas=3.4 if gros else 3.2
            for et in range(max(1,int((h-(0 if gros else 1.6))/3.1))):
                for k in range(int(L/pas)):
                    if rf.random()>(.42 if gros else .3)*(1.35 if actif>.5 else .55): continue
                    s=(k+.5)*pas+(L-int(L/pas)*pas)/2; w=.75 if gros else .55; z=1.1+et*3.1; n=len(fen.v)
                    fen.v+=[(x0+tx*(s-w)+nx,y0+ty*(s-w)+ny,z),(x0+tx*(s+w)+nx,y0+ty*(s+w)+ny,z),(x0+tx*(s+w)+nx,y0+ty*(s+w)+ny,z+1.35),(x0+tx*(s-w)+nx,y0+ty*(s-w)+ny,z+1.35)]
                    fen.f.append((n,n+1,n+2,n+3)); fen.m.append(rf.choice([0,0,0,1]))
    def lueur(nom,rgb,f):
        m=mat(nom,(0,0,0)); b=m.node_tree.nodes["Principled BSDF"]; b.inputs["Emission Color"].default_value=(*rgb,1); b.inputs["Emission Strength"].default_value=f; return m
    fen.objet("fenetres",[lueur("chaud",(1,.62,.26),7),lueur("clair",(1,.84,.62),7)])
    lam=Maille(); bord=rues.buffer(-1.2)
    for g in morceaux(bord):
        for r in [g.exterior,*g.interiors]:
            s=0
            while s<r.length:
                p=r.interpolate(s); n=len(lam.v); a=.42
                lam.v+=[(p.x-a,p.y-a,6.5),(p.x+a,p.y-a,6.5),(p.x+a,p.y+a,6.5),(p.x-a,p.y+a,6.5)]; lam.f.append((n+3,n+2,n+1,n)); lam.m.append(0); s+=30
    lam.objet("lampes",[lueur("sodium",(1,.55,.2),C.get("lampes",95))])

# ── Les prix en tours : même base, hauteur proportionnelle au coût de la première année ──
for k,(u,v,cote,z0,z1,quoi) in enumerate(C.get("tours",[])):
    m=Maille(); m.prisme(box(u-cote/2,v-cote/2,u+cote/2,v+cote/2),z0,z1,0,0)
    if quoi=="verre":
        w=bpy.data.materials.new("verre"); w.use_nodes=True; b=w.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value=(.72,.83,.94,1); b.inputs["Alpha"].default_value=.42; b.inputs["Roughness"].default_value=.6
        for e in range(int(z0)+5,int(z1)+1,5): m.prisme(box(u-cote/2-.15,v-cote/2-.15,u+cote/2+.15,v+cote/2+.15),e-.35,e,1,1)
        m.objet("tour%d"%k,[w,mat("dalle",(238,244,250))])
    else: m.objet("tour%d"%k,[mat("tour%d"%k,{"nous":(255,92,28),"autre":(92,116,146)}[quoi],.75)])

# ── Le sol : une base (les rues), des îlots posés dessus ──
sol=Maille(); terre=CADRE.difference(eau).buffer(0)
for g in morceaux(terre): sol.prisme(g,-3.2,-.35,0)
sol.objet("rues",[RUE])
il=Maille(); ilots=terre.difference(rues.buffer(.05)).buffer(-.4).buffer(.4)
for g in morceaux(ilots): il.prisme(g.simplify(.3),-.4,-.05,0)
il.objet("ilots",[SOL])
def couche(geo,z,m,nom):
    a=Maille()
    for g in morceaux(geo): 
        if g.area>25: a.poly([list(g.exterior.coords)[:-1],*[list(r.coords)[:-1] for r in g.interiors]],z)
    if a.f: a.objet(nom,[m])
couche(stat.intersection(ilots).difference(rues),-.02,STAT,"stationnements"); couche(parcs.intersection(ilots).difference(stat),-.01,PARC,"parcs")
ea=Maille(); ea.v=[(-90000,-900,-1.6),(90000,-900,-1.6),(90000,120000,-1.6),(-90000,120000,-1.6)]; ea.f=[(0,1,2,3)]; ea.m=[0]; ea.objet("fleuve",[EAU])

# ── Les arbres : dans les parcs, et derrière les maisons ──
def boule(nom,f):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3,radius=1); o=bpy.context.object; o.name=nom; rr=random.Random(f)
    for v in o.data.vertices: v.co*=1+rr.uniform(-.05,.05)
    o.data.materials.append(ARBRE)
    for q in o.data.polygons: q.use_smooth=True
    me=o.data; bpy.data.objects.remove(o); return me
mes=[boule("a%d"%k,k) for k in range(4)]
obst=prep(unary_union([p.buffer(1.8) for p in bat]+[rues.buffer(1.5),stat,eau.buffer(5)])); rr=random.Random(12); n=0
pp=prep(parcs)
zx=C.get("arbres",(-1500,-700,1400,1000))
while n<C.get("nb",5200):
    x,y=rr.uniform(zx[0],zx[2]),rr.uniform(zx[1],zx[3]); q=Point(x,y)
    if obst.contains(q): continue
    if not pp.contains(q) and rr.random()<.62: continue
    r=rr.uniform(1.5,3.4); o=bpy.data.objects.new("ar",mes[n%4]); o.scale=(r,r,r*rr.uniform(1,1.45)); o.location=(x,y,r*.9); o.rotation_euler=(0,0,rr.uniform(0,6)); bpy.context.collection.objects.link(o); n+=1

# L'île Saint-Barnabé, au large (tracé à 100 m près)
if os.path.exists("ile.json"):
    I=Maille(); 
    for r in json.load(open("ile.json")):
        g=Polygon(r).buffer(0)
        for q in morceaux(g): I.prisme(q,-2,3,0); 
        for q in morceaux(g.buffer(-25)): I.prisme(q,3,11,0)
    I.objet("ile",[mat("ile",(176,198,184))])

# ── Lumière et caméra ──
so=bpy.data.lights.new("soleil","SUN"); so.energy=C.get("soleil",4.2); so.angle=math.radians(C.get("flou",1.2)); so.color=C.get("teinte",(1,.965,.91)); os_=bpy.data.objects.new("soleil",so); bpy.context.collection.objects.link(os_)
az,el=map(math.radians,C.get("azel",(118,34))); import mathutils
d=mathutils.Vector((-math.cos(az)*math.cos(el),-math.sin(az)*math.cos(el),-math.sin(el))); os_.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
mo=bpy.data.worlds.new("ciel"); sc.world=mo; mo.use_nodes=True; bg=mo.node_tree.nodes["Background"]; bg.inputs[0].default_value=(*C.get("ciel",(.80,.89,1.0)),1); bg.inputs[1].default_value=C.get("cielf",.75)
cd=bpy.data.cameras.new("cam"); cd.lens=C.get("lens",60); cd.sensor_width=36; cd.sensor_fit='HORIZONTAL'; cd.clip_end=200000; co=bpy.data.objects.new("cam",cd); bpy.context.collection.objects.link(co); sc.camera=co
co.location=cam; cib=mathutils.Vector(C["cible"]); co.rotation_euler=(cib-co.location).to_track_quat('-Z','Y').to_euler(); cd.shift_y=C.get("dy",0); cd.shift_x=C.get("dx",0)
r=sc.render; r.engine='CYCLES'; r.resolution_x,r.resolution_y=LX,LY; r.film_transparent=bool(C.get('vide')); sc.cycles.samples=ECH; sc.cycles.use_denoising=True; sc.cycles.max_bounces=4; sc.cycles.diffuse_bounces=3; sc.cycles.use_adaptive_sampling=True
sc.view_settings.view_transform='Standard' if C.get("std") else 'AgX'; sc.view_settings.look='None'; sc.view_settings.exposure=C.get("expo",0)
r.threads_mode='AUTO'; r.image_settings.file_format='PNG'; r.image_settings.color_mode='RGBA' if C.get('vide') else 'RGB'; r.filepath=os.path.abspath(sortie)
json.dump(dict(cam=[list(x) for x in co.matrix_world.inverted()] if 0 else None),open("/dev/null","w"))
from bpy_extras.object_utils import world_to_camera_view as W2C
bpy.context.view_layer.update()
proj=lambda u,v,z=0:[round(k,4) for k in W2C(sc,co,mathutils.Vector((u,v,z)))]
json.dump({"bat":{i:proj(centre[i].x,centre[i].y,0) for i in garde},"haut":{i:proj(centre[i].x,centre[i].y,8) for i in garde},"rep":{k:proj(*v) for k,v in C.get("rep",{}).items()}},open(sortie.replace(".png",".json"),"w"))
if IDENT:                                                       # une couleur par bâtiment, sans lumière : la silhouette visible de chacun
    sc.cycles.samples=1; sc.cycles.use_denoising=False; sc.cycles.use_adaptive_sampling=False; sc.view_settings.view_transform='Raw'; r.filter_size=.01
    sc.world.node_tree.nodes["Background"].inputs[1].default_value=0; so.energy=0
    for o in bpy.data.objects:
        if o.type!="MESH": continue
        k=o.pass_index; 
        mm=bpy.data.materials.new("id"); mm.use_nodes=True; nt=mm.node_tree; nt.nodes.clear(); e=nt.nodes.new("ShaderNodeEmission"); ou=nt.nodes.new("ShaderNodeOutputMaterial"); nt.links.new(e.outputs[0],ou.inputs[0])
        e.inputs[0].default_value=((k&255)/255,((k>>8)&255)/255,0,1)
        if o.name.startswith("ar"): 
            continue
        o.data.materials.clear(); o.data.materials.append(mm)
        for q in o.data.polygons: q.material_index=0
    for m in mes: 
        m.materials.clear(); 
        mm=bpy.data.materials.get("noir") or bpy.data.materials.new("noir"); mm.use_nodes=True; mm.node_tree.nodes.clear(); e=mm.node_tree.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value=(0,0,0,1); ou=mm.node_tree.nodes.new("ShaderNodeOutputMaterial"); mm.node_tree.links.new(e.outputs[0],ou.inputs[0]); m.materials.append(mm)
    r.image_settings.color_depth='8'; r.dither_intensity=0; sc.view_settings.exposure=0
bpy.ops.render.render(write_still=True)
