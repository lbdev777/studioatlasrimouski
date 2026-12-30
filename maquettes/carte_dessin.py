# La carte du design 2 : vrai tracé de la côte (OpenStreetMap, ODbL, via @geo-maps/earth-coastlines-100m), projection locale en km.
import json, math
from shapely.geometry import Polygon, LineString, box
from shapely.ops import unary_union
K = math.cos(math.radians(48.45)) * 111.32; E = 17.0            # 17 points par kilomètre
LON0, LAT0 = -69.42, 48.86
XY = lambda lon, lat: ((lon - LON0) * K * E, (LAT0 - lat) * 111.32 * E)
W, H = XY(-67.72, 48.22)
D = json.load(open(__import__("os").path.join(__import__("os").path.dirname(__import__("os").path.abspath(__file__)), "cotes.json")))
VILLES = [("Rimouski", 48.4488, -68.5240, 2), ("Le Bic", 48.3745, -68.6990, 1), ("Pointe-au-Père", 48.5175, -68.4690, 1), ("Sainte-Luce", 48.5480, -68.3870, 1), ("Saint-Anaclet", 48.4760, -68.4270, 0),
          ("Sainte-Blandine", 48.3640, -68.4520, 0), ("Saint-Fabien", 48.2950, -68.8660, 0), ("Saint-Valérien", 48.3080, -68.5910, 0), ("Mont-Joli", 48.5840, -68.1920, 1), ("Sainte-Flavie", 48.6110, -68.2300, 0), ("Saint-Donat", 48.5060, -68.2600, 0)]
def km(a, b): return math.hypot((a[2] - b[2]) * K, (a[1] - b[1]) * 111.32)

def chemin(g, dec=1, ferme=True):
    out = ""
    for p in ([g] if g.geom_type in ("Polygon", "LineString") else g.geoms):
        for r in ([p.exterior, *p.interiors] if p.geom_type == "Polygon" else [p]):
            c = [(round(x, dec), round(y, dec)) for x, y in r.coords]
            out += "M" + "L".join(f"{x:g} {y:g}" for x, y in (c[:-1] if p.geom_type == "Polygon" else c)) + ("Z" if p.geom_type == "Polygon" else "")
    return out
def lisse(g, r): return g.buffer(r, join_style=1).buffer(-2 * r, join_style=1).buffer(r, join_style=1)

cadre = box(-60, -60, W + 60, H + 60)
cote = [XY(*c) for c in D["cotes"][3]]
terre = Polygon(cote + [(W + 4000, cote[-1][1]), (W + 4000, H + 4000), (cote[0][0], H + 4000)]).buffer(0).intersection(cadre)
iles = [Polygon([XY(*c) for c in i]).buffer(1.2, join_style=1) for i in D["iles"]]
terre = unary_union([lisse(terre, 1.6), *iles]).intersection(cadre)
def anneau(k): return lisse(terre.buffer(k * E, join_style=1), 3).intersection(cadre).simplify(.7)
haut, moyen = anneau(1.5), anneau(3.6)
lignes = [(chemin(anneau(k).boundary.intersection(box(-50, -50, W + 50, H + 50)).simplify(.8), 0), o) for k, o in ((.16, .75), (.36, .55), (.62, .42), (.94, .3), (1.5, .2))]
terre = terre.simplify(.35)

def rose(x, y, r):
    s = f'<g transform="translate({x} {y})" stroke="#1B1D1E" fill="none"><circle r="{r}" stroke-width="1.2"/><circle r="{r*.86:.0f}" stroke-width=".8"/><circle r="{r*.36:.0f}" stroke-width=".8"/>'
    s += '<path d="' + "".join(f"M{r*math.sin(a):.1f} {-r*math.cos(a):.1f}L{r*(.93 if i%2 else .86)*math.sin(a):.1f} {-r*(.93 if i%2 else .86)*math.cos(a):.1f}" for i in range(72) for a in [math.radians(i * 5)]) + '" stroke-width="1"/>'
    for i in range(8):
        a = math.radians(i * 45); R = r * (1.0 if i % 2 == 0 else .62); q = r * .15; b = math.radians(i * 45 + 45 / 1); g, h = math.radians(i * 45 - 24), math.radians(i * 45 + 24)
        s += f'<path d="M0 0L{q*math.sin(g):.1f} {-q*math.cos(g):.1f}L{R*math.sin(a):.1f} {-R*math.cos(a):.1f}Z" fill="#fff" stroke-width=".9"/><path d="M0 0L{q*math.sin(h):.1f} {-q*math.cos(h):.1f}L{R*math.sin(a):.1f} {-R*math.cos(a):.1f}Z" fill="{"#C8321F" if i==0 else "#1B1D1E"}" stroke-width=".9"/>'
    return s + f'<text y="{-r-9}" text-anchor="middle" font-size="{r*.3:.0f}" fill="#1B1D1E" stroke="none" class="rom">N</text></g>'

def feu(x, y): return f'<g transform="translate({x:.0f} {y:.0f})"><path d="M0 0C10 -5 26 -20 34 -34C20 -26 6 -11 0 0Z" fill="#C8321F"/><path d="M0 -8l2 5.4 5.8 .1 -4.6 3.4 1.7 5.6 -4.9 -3.3 -4.9 3.3 1.7 -5.6 -4.6 -3.4 5.8 -.1z" fill="#1B1D1E"/></g>'

def fond(): return f'<path d="{chemin(moyen,0)}" fill="#DCECF1"/><path d="{chemin(haut,0)}" fill="#B9D9E5"/>' + "".join(f'<path d="{d}" fill="none" stroke="#2E6F8C" stroke-width="1" opacity="{o}"/>' for d, o in lignes) + f'<path d="{chemin(terre)}" fill="#EFD99B" stroke="#1B1D1E" stroke-width="1.5" stroke-linejoin="round"/>'

def carte():
    s = f'<symbol id="fond" viewBox="0 0 {W:.0f} {H:.0f}" overflow="visible">{fond()}</symbol>'
    g = '<path d="' + "".join(f"M{XY(-69.5+i/6,48)[0]:.0f} -50V{H+50:.0f}" for i in range(0, 13)) + "".join(f"M-50 {XY(-69,48+i/6)[1]:.0f}H{W+50:.0f}" for i in range(0, 6)) + '" stroke="#1B1D1E" stroke-width=".7" opacity=".28" fill="none"/>'
    n = ""
    dec = {"Rimouski": (0, 34, "middle"), "Le Bic": (6, 27, "middle"), "Pointe-au-Père": (15, 13, "start"), "Sainte-Luce": (6, 25, "start"), "Mont-Joli": (13, 6, "start"), "Sainte-Flavie": (12, 17, "start")}
    for v, la, lo, i in VILLES:
        x, y = XY(lo, la); a, b, an = dec.get(v, (11, 5, "start"))
        if i == 2: n += "".join(f'<rect x="{x-15+(k%5)*7:.0f}" y="{y-3+(k//5)*7:.0f}" width="5.4" height="5.4" fill="#1B1D1E" opacity="{.9 if k not in (0,4,14) else 0}"/>' for k in range(15)); b += 18
        else: n += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{4.6 if i else 3.6}" fill="#fff" stroke="#1B1D1E" stroke-width="1.7"/>'
        n += f'<text x="{x+a:.0f}" y="{y+b:.0f}" text-anchor="{an}" class="{"v2" if i==2 else "v1" if i else "v0"}">{v}</text>'
    x, y = XY(-68.4705, 48.5195); n += feu(x, y)
    bx, by = 1106, 684; n += f'<text x="{bx:.0f}" y="{by:.0f}" text-anchor="end" class="eau e1">Île Saint-Barnabé</text>'
    cx, cy = XY(-68.905, 48.404); n += f'<text x="{cx:.0f}" y="{cy:.0f}" text-anchor="end" class="eau e1">Île du Bic</text>'
    x1, y1, x2, y2 = 988, 588, 1432, 312
    n += f'<path id="fleuve" d="M{x1:.0f} {y1:.0f}Q{(x1+x2)/2-26:.0f} {(y1+y2)/2-34:.0f} {x2:.0f} {y2:.0f}" fill="none"/><text class="eau e2"><textPath href="#fleuve" textLength="{math.hypot(x2-x1,y2-y1)*.98:.0f}">Fleuve Saint-Laurent</textPath></text>'
    rx, ry = 1590, 885
    n += rose(round(rx), round(ry), 74)
    ex, ey = XY(-68.30, 48.285)
    n += f'<g transform="translate({ex:.0f} {ey:.0f})">' + "".join(f'<rect x="{i*5*E:.0f}" width="{5*E:.0f}" height="8" fill="{"#1B1D1E" if i%2==0 else "#fff"}" stroke="#1B1D1E" stroke-width="1.2"/>' for i in range(4)) + "".join(f'<text x="{i*5*E:.0f}" y="-6" text-anchor="middle" class="v0">{i*5}{" km" if i==4 else ""}</text>' for i in range(5)) + "</g>"
    return s, g, n
if __name__ == "__main__":
    s, g, n = carte(); print(W, H, len(s), len(g), len(n)); print({v[0]: (round(XY(v[2], v[1])[0]), round(XY(v[2], v[1])[1]), round(km(v, VILLES[0]))) for v in VILLES})
