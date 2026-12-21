# Carte en perspective de la région de Rimouski, dessinée en SVG à la construction du site.
# Le tracé des côtes vient d'OpenStreetMap (cotes.json). Les villes sont placées à leurs vraies coordonnées.
# Pour ajouter un commerce client sur la carte : l'ajouter à CLIENTS dans site.py, puis relancer site.py.
import json, math, os

ICI = os.path.dirname(os.path.abspath(__file__))
COTES = json.load(open(os.path.join(ICI, "cotes.json"), encoding="utf-8"))

K = 111.32                                   # km par degré de latitude
C = math.cos(math.radians(48.45))
L0, P0 = -68.53, 48.45                       # centre : Rimouski
ROT = math.radians(35)                       # la côte devient horizontale ; on regarde vers le large
SUR_EAU = {"Le Bic", "Pointe-au-Père", "Sainte-Luce", "Sainte-Flavie"}   # villages au bord : leur nom tombe sur l'eau
HAUT = 0.55                                  # épaisseur de la terre au-dessus de l'eau, en km (exagérée)

# nom, latitude, longitude, importance (2 = Rimouski, 1 = ville, 0 = village), décalage de l'étiquette (dx, dy, ancre)
VILLES = [
    ("Rimouski", 48.4510, -68.5265, 2, (0, 0, "middle")),
    ("Le Bic", 48.3745, -68.6990, 1, (0, 0, "middle")),
    ("Pointe-au-Père", 48.5175, -68.4690, 1, (0, 0, "middle")),
    ("Sainte-Luce", 48.5480, -68.3870, 1, (0, 0, "middle")),
    ("Saint-Anaclet", 48.4760, -68.4270, 1, (0, 0, "middle")),
    ("Sainte-Blandine", 48.3640, -68.4520, 0, (0, 0, "middle")),
    ("Saint-Narcisse", 48.2880, -68.4280, 0, (0, 0, "middle")),
    ("Saint-Fabien", 48.2950, -68.8660, 0, (0, 0, "middle")),
    ("Saint-Valérien", 48.3080, -68.5910, 0, (0, 0, "middle")),
    ("Mont-Joli", 48.5840, -68.1920, 1, (0, 0, "middle")),
    ("Sainte-Flavie", 48.6110, -68.2300, 0, (0, 0, "middle")),
    ("Saint-Donat", 48.5060, -68.2600, 0, (0, 0, "middle")),
    ("Saint-Gabriel", 48.4210, -68.1780, 0, (0, 0, "middle")),
]

def sol(lon, lat):
    """Coordonnées au sol en km : x le long de la côte (vers l'est), y vers le large."""
    x, y = (lon - L0) * K * C, (lat - P0) * K
    return (x * math.cos(ROT) + y * math.sin(ROT), -x * math.sin(ROT) + y * math.cos(ROT))


class Vue:
    """Caméra : elle regarde un point du sol (cible), d'une certaine distance, en plongée (pente)."""

    def __init__(self, w, h, cible, dist, pente, focale, cy):
        self.w, self.h, self.f, self.cy = w, h, focale, cy
        self.sin, self.cos = math.sin(math.radians(pente)), math.cos(math.radians(pente))
        self.cx, self.camy, self.camz = cible[0], cible[1] - dist * self.cos, dist * self.sin

    def p(self, x, y, z=0.0):
        rx, ry, rz = x - self.cx, y - self.camy, z - self.camz
        yc, zc = ry * self.sin + rz * self.cos, ry * self.cos - rz * self.sin
        return (self.w / 2 + self.f * rx / zc, self.cy - self.f * yc / zc)

    def au_sol(self, x, y, z, taille):
        """Matrice SVG pour coucher un texte sur le sol, à l'endroit donné. taille = km par unité de police."""
        e = 0.01
        X0, Y0 = self.p(x, y, z)
        ax, ay = self.p(x + e, y, z); bx, by = self.p(x, y - e, z)
        s = taille / e
        return "matrix(%.3f %.3f %.3f %.3f %.1f %.1f)" % ((ax - X0) * s, (ay - Y0) * s, (bx - X0) * s, (by - Y0) * s, X0, Y0)


def rogner(poly, x0, x1, y0, y1):
    """Garde la partie du polygone qui est dans le rectangle (Sutherland-Hodgman)."""
    def coupe(pts, dedans, croise):
        out = []
        for i, b in enumerate(pts):
            a = pts[i - 1]
            if dedans(b):
                if not dedans(a): out.append(croise(a, b))
                out.append(b)
            elif dedans(a): out.append(croise(a, b))
        return out
    def cx(v): return lambda a, b: (v, a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0]))
    def cy(v): return lambda a, b: (a[0] + (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1]), v)
    for dedans, croise in ((lambda p: p[0] >= x0, cx(x0)), (lambda p: p[0] <= x1, cx(x1)), (lambda p: p[1] >= y0, cy(y0)), (lambda p: p[1] <= y1, cy(y1))):
        if poly: poly = coupe(poly, dedans, croise)
    return poly


def chemin(pts, ferme=True):
    return "M" + "L".join("%.1f %.1f" % p for p in pts) + ("Z" if ferme else "")


def carte(nom, w, h, cible, dist, pente, focale, cy, villes, etiquettes, police=15, clients=(), nord_a=None):
    """Retourne le SVG de la carte. nom : préfixe des identifiants (deux cartes peuvent être dans la même page)."""
    v = Vue(w, h, cible, dist, pente, focale, cy)
    X0, X1, Y0, Y1 = -115, 115, -62, 120          # on ne dessine que ce que la caméra peut voir
    sud = [sol(*c) for c in COTES["sud"]]
    sud = rogner(sud + [(sud[-1][0], -400), (sud[0][0], -400)], X0, X1, Y0, Y1)
    nord = [sol(*c) for c in COTES["nord"][::2]]      # la Côte-Nord est loin, dans la brume : un point sur deux suffit
    nord = rogner(nord + [(nord[-1][0], 400), (nord[0][0], 400)], X0, X1, Y0, Y1)
    iles = [i for i in ([sol(*c) for c in ile] for ile in COTES["iles"]) if all(X0 < p[0] < X1 and Y0 < p[1] < Y1 for p in i)]
    haut = lambda poly: [v.p(x, y, HAUT) for x, y in poly]
    bas = lambda poly: [v.p(x, y, 0) for x, y in poly]

    o = []
    o.append('<svg class="carte carte-%s" viewBox="0 0 %d %d" preserveAspectRatio="xMidYMax slice" role="img" aria-labelledby="%s-t %s-d" xmlns="http://www.w3.org/2000/svg">' % (nom, w, h, nom, nom))
    o.append('<title id="%s-t">Carte de la région de Rimouski</title>' % nom)
    o.append('<desc id="%s-d">Vue en perspective de la côte du Bas-Saint-Laurent, du Bic à Sainte-Flavie, avec l\'île Saint-Barnabé devant Rimouski. Villes et villages desservis : %s.</desc>' % (nom, ", ".join(n for n, *_ in VILLES)))
    o.append('<defs>'
             '<linearGradient id="%s-eau" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B1B33"/><stop offset=".42" stop-color="#102F5A"/><stop offset="1" stop-color="#17467F"/></linearGradient>'
             '<linearGradient id="%s-terre" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D3EAF3"/><stop offset=".55" stop-color="#EAF6FA"/><stop offset="1" stop-color="#FFFFFF"/></linearGradient>'
             '<linearGradient id="%s-brume" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B1B33"/><stop offset="1" stop-color="#0B1B33" stop-opacity="0"/></linearGradient>'
             '<clipPath id="%s-rogne"><path d="%s"/></clipPath>'
             '</defs>' % (nom, nom, nom, nom, chemin(haut(sud))))
    o.append('<rect width="%d" height="%d" fill="url(#%s-eau)"/>' % (w, h, nom))
    # la batture : l'eau peu profonde, plus claire, le long de la côte
    for larg, op in ((34, .07), (16, .10)):
        o.append('<path d="%s" fill="none" stroke="#A9D9EC" stroke-opacity="%s" stroke-width="%d" stroke-linejoin="round"/>' % (chemin(bas(sud)), op, larg))
    # la Côte-Nord, au loin
    o.append('<path d="%s" fill="#1D3E6B"/>' % chemin(haut(nord)))
    # les îles puis la terre : la tranche d'abord, le dessus ensuite
    for ile in iles:
        o.append('<path d="%s" fill="#6FA9C6" stroke="#6FA9C6" stroke-width="1.5" stroke-linejoin="round"/><path d="%s" fill="#EAF6FA"/>' % (chemin(bas(ile)), chemin(haut(ile))))
    o.append('<path d="%s" fill="#6FA9C6"/>' % chemin(bas(sud)))
    o.append('<path d="%s" fill="url(#%s-terre)"/>' % (chemin(haut(sud)), nom))
    # les rangs : le quadrillage des terres, perpendiculaire au fleuve
    lignes = []
    for i in range(-150, 151, 3):
        lignes.append(chemin([v.p(i, 12, HAUT), v.p(i, Y0, HAUT)], False))
    for j in range(-60, 8, 4):
        lignes.append(chemin([v.p(X0, j, HAUT), v.p(X1, j, HAUT)], False))
    o.append('<path d="%s" fill="none" stroke="#123A6B" stroke-opacity=".07" stroke-width="1" clip-path="url(#%s-rogne)"/>' % ("".join(lignes), nom))
    o.append('<path d="%s" fill="none" stroke="#fff" stroke-width="1.5" stroke-linejoin="round" clip-path="url(#%s-rogne)"/>' % (chemin(haut(sud)), nom))
    # les noms couchés sur l'eau et sur la terre, en italique comme sur les cartes
    for texte, lat, lon, taille, couleur, op in etiquettes:
        x, y = sol(lon, lat)
        z = HAUT if couleur == "terre" else 0
        o.append('<text class="carte-eau" transform="%s" font-size="10" text-anchor="middle" fill="%s" fill-opacity="%s">%s</text>' % (v.au_sol(x, y, z, taille), "#123A6B" if couleur == "terre" else "#A9D9EC", op, texte))
    # le nord, posé sur l'eau
    if nord_a:
        nx, ny = nord_a
        a, b = v.p(nx, ny), v.p(nx + 2.6 * math.sin(ROT), ny + 2.6 * math.cos(ROT))
        o.append('<g class="carte-nord" stroke="#A9D9EC" stroke-opacity=".7" fill="none" stroke-width="1.5" stroke-linecap="round"><path d="M%.1f %.1fL%.1f %.1f"/><circle cx="%.1f" cy="%.1f" r="2.5" fill="#A9D9EC" stroke="none"/></g><text x="%.1f" y="%.1f" class="carte-nom carte-n" font-size="%d" font-weight="700" text-anchor="middle">N</text>' % (a[0], a[1], b[0], b[1], a[0], a[1], b[0] + 4, b[1] - 6, round(police * .8)))
    # la brume du large, en haut
    o.append('<rect width="%d" height="%d" fill="url(#%s-brume)"/>' % (w, round(h * .46), nom))
    # les villes
    rang = 0
    for n, lat, lon, imp, _ in sorted(VILLES, key=lambda t: -sol(t[2], t[1])[1]):
        if n not in villes: continue
        dx, dy, ancre, *tige = villes[n]
        x, y = v.p(*sol(lon, lat), HAUT)
        if not (-40 < x < w + 40 and 0 < y < h + 10): continue
        rang += 1
        if imp == 2:
            ht = round(police * 3.1)
            o.append('<g class="carte-pin carte-nous" style="--i:%d"><ellipse cx="%.1f" cy="%.1f" rx="11" ry="4.5" fill="#0B1B33" fill-opacity=".28"/>'
                     '<path d="M%.1f %.1fV%.1f" stroke="#C63D24" stroke-width="3" stroke-linecap="round"/>'
                     '<circle cx="%.1f" cy="%.1f" r="%d" fill="#C63D24"/><circle cx="%.1f" cy="%.1f" r="%d" fill="#fff"/>'
                     '<text x="%.1f" y="%.1f" text-anchor="%s" font-size="%d" font-weight="900" class="carte-nom">%s</text></g>'
                     % (rang, x, y, x, y, y - ht, x, y - ht, round(police * .62), x, y - ht, round(police * .24), x + dx, y - ht - police * .95 + dy, ancre, round(police * 1.35), n))
        else:
            ht = round(police * (1.25 if imp else .95)) + (tige[0] if tige else 0)
            o.append('<g class="carte-pin" style="--i:%d"><ellipse cx="%.1f" cy="%.1f" rx="5" ry="2.2" fill="#0B1B33" fill-opacity=".3"/>'
                     '<path d="M%.1f %.1fV%.1f" stroke="#0B1B33" stroke-width="1.5"/><circle cx="%.1f" cy="%.1f" r="%s" fill="#fff" stroke="#0B1B33" stroke-width="2"/>'
                     '<text x="%.1f" y="%.1f" text-anchor="%s" font-size="%d" font-weight="700" class="carte-nom%s">%s</text></g>'
                     % (rang, x, y, x, y, y - ht, x, y - ht, "4.5" if imp else "3.5", x + dx, y - ht - police * .62 + dy, ancre, police if imp else round(police * .87), " carte-nom-eau" if n in SUR_EAU else "", n))
    # les commerces clients (aucun pour l'instant) : un repère rouge chacun
    for c in clients:
        x, y = v.p(*sol(c["lon"], c["lat"]), HAUT)
        o.append('<g class="carte-pin carte-client"><path d="M%.1f %.1fV%.1f" stroke="#C63D24" stroke-width="2"/><circle cx="%.1f" cy="%.1f" r="5" fill="#C63D24" stroke="#fff" stroke-width="1.5"/><title>%s</title></g>' % (x, y, y - police, x, y - police, c["nom"]))
    o.append('</svg>')
    return "".join(o)


ETIQUETTES_LARGE = [
    ("Fleuve Saint-Laurent", 48.655, -68.400, 0.30, "eau", ".5"),
    ("Île Saint-Barnabé", 48.494, -68.612, 0.11, "eau", ".9"),
    ("Parc national du Bic", 48.318, -68.770, 0.12, "terre", ".6"),
]
ETIQUETTES_MOBILE = [
    ("Fleuve Saint-Laurent", 48.640, -68.640, 0.36, "eau", ".5"),
]


def carte_large(clients=()):
    villes = {n: d for n, _, _, _, d in VILLES if n not in ("Saint-Narcisse", "Saint-Gabriel")}
    villes.update({"Rimouski": (18, 20, "start"), "Saint-Anaclet": (10, 26, "start"), "Mont-Joli": (10, 26, "start")})
    return carte("cl", 1440, 820, cible=(-3, 0), dist=85, pente=50, focale=1650, cy=625, villes=villes, etiquettes=ETIQUETTES_LARGE, police=15, clients=clients, nord_a=(31, 9))


def carte_mobile(clients=()):
    villes = {"Rimouski": (-13, 21, "end"), "Le Bic": (0, 0, "middle"), "Pointe-au-Père": (-6, 0, "middle", 17), "Sainte-Luce": (10, 0, "middle"),
              "Saint-Anaclet": (8, 23, "start"), "Sainte-Blandine": (0, 0, "middle")}
    return carte("cm", 390, 330, cible=(0, 0), dist=85, pente=50, focale=780, cy=222, villes=villes, etiquettes=ETIQUETTES_MOBILE, police=13, clients=clients)


if __name__ == "__main__":
    # Vérification : chaque village de la côte tombe sur la terre, près du rivage.
    sud = [sol(*c) for c in COTES["sud"]]
    for n, lat, lon, *_ in VILLES:
        d = min(math.dist(sol(lon, lat), c) for c in sud)
        assert d < 22, (n, d)
    for n in ("Le Bic", "Pointe-au-Père", "Sainte-Luce", "Sainte-Flavie"):
        lat, lon = next((a, b) for m, a, b, *_ in VILLES if m == n)
        assert min(math.dist(sol(lon, lat), c) for c in sud) < 1.5, n
    assert len(carte_large()) > 5000 and len(carte_mobile()) > 3000
    print("carte ok", len(carte_large()), len(carte_mobile()))
