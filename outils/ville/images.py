# Des rendus (rendus/*.png) aux images du site (vues/*.webp), et la position des étiquettes de prix (tours.json).
import json, os
from PIL import Image
ICI = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(ICI, "rendus"); S = os.environ.get("VUES") or os.path.join(ICI, "..", "..", "vues"); os.makedirs(S, exist_ok=True)
im = lambda n: Image.open(os.path.join(R, n + ".png")).convert("RGB")
def ecrire(i, nom, q=74): i.save(os.path.join(S, nom + ".webp"), quality=q, method=6)
for a, b in (("jour-l", "rimouski-l"), ("jour-m", "rimouski-m"), ("nuit-l", "nuit-l"), ("nuit-m", "nuit-m"), ("f1", "essentiel"), ("f2", "professionnel"), ("f3", "signature"), ("f4", "sur-mesure"), ("prix-l", "prix-l"), ("prix-m", "prix-m")):
    if os.path.exists(os.path.join(R, a + ".png")): ecrire(im(a), b, 80 if a.startswith("nuit") else 74)
if os.path.exists(os.path.join(R, "nuit-l.png")): ecrire(im("nuit-l").crop((0, 620, 2560, 1217)).resize((2400, 560), Image.LANCZOS), "nuit-pied", 60)
if os.path.exists(os.path.join(R, "prix-m.json")):
    pos = lambda f: {k: [round(v[0] * 100, 2), round((1 - v[1]) * 100, 2)] for k, v in json.load(open(os.path.join(R, f + ".json")))["rep"].items()}
    json.dump({"prix": [459, 588, 1500, 5000], "l": pos("prix-l"), "m": pos("prix-m")}, open(os.environ.get("TOURS") or os.path.join(ICI, "tours.json"), "w"), indent=1)
