# Outils communs des parcours de la phase 3 dans Chrome (captures du portail, film de démonstration).
# Moteur local, base neuve, données inventées et nommées comme telles. Deux façons de le lancer :
#   - en HTTP (essais/lancer.sh avec GARDER=1) : les commerces en ligne répondent sur *.localhost ;
#   - en HTTPS (wrangler dev … --local-protocol https, puis PROTO=https NODE_TLS_REJECT_UNAUTHORIZED=0 devant chaque script) :
#     ils répondent sur votrecommerce.ca et autrecommerce.ca, comme chez un vrai commerçant. Il faut alors ces deux noms
#     dans /etc/hosts (127.0.0.1), pour les appels faits hors du navigateur.
import datetime, io, os, re, time, zoneinfo
from PIL import Image, ImageDraw
PROTO = os.environ.get("PROTO", "http"); BASE = PROTO + "://localhost:8787"
MDP = re.search(r"^ADMIN_PASSWORD=(.+)$", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".dev.vars")).read(), re.M).group(1)
H1, H2 = ("votrecommerce.ca", "autrecommerce.ca") if PROTO == "https" else ("votre-commerce.localhost", "autre-commerce.localhost")
B1, B2 = f"{PROTO}://{H1}:8787", f"{PROTO}://{H2}:8787"
CELL = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-CA", timezone_id="America/Toronto", ignore_https_errors=True)
ORDI = dict(locale="fr-CA", timezone_id="America/Toronto", ignore_https_errors=True)

def args(*_):
    return ["--no-proxy-server", "--lang=fr-CA"] + (["--host-resolver-rules=MAP votrecommerce.ca 127.0.0.1, MAP autrecommerce.ca 127.0.0.1", "--ignore-certificate-errors"] if PROTO == "https" else [])
# Chrome en français : les champs d'heure et de date s'affichent comme sur un appareil d'ici (17:30, pas 05:30 PM).
async def chrome(pw): return await pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=args(), env={**os.environ, "LANGUAGE": "fr_CA:fr"})
async def console(br, taille=(1440, 900)):
    c = await br.new_context(viewport={"width": taille[0], "height": taille[1]}, **ORDI); p = await c.new_page()
    await p.goto(BASE + "/admin"); await p.fill("input[name=password]", MDP); await p.click("button[type=submit]"); await p.wait_for_load_state()
    return c, p
async def post(ctx, chemin, form=None, multipart=None, base=BASE):
    return await ctx.request.post(base + chemin, form=form, multipart=multipart, max_redirects=0, headers={"origin": base})
# Une image d'essai dessinée ici (aucune photographie, aucune image générée) : des formes simples, pour voir une vraie image circuler.
def image(teinte=(196, 150, 90), taille=(1200, 900)):
    im = Image.new("RGB", taille, teinte); d = ImageDraw.Draw(im); w, h = taille
    for i in range(6):
        x = 80 + i * (w - 160) // 6; d.rounded_rectangle((x, h // 2 - 40 - (i % 3) * 50, x + (w - 260) // 6, h - 160), 28, fill=tuple(min(255, c + 30 + i * 6) for c in teinte))
    d.rectangle((0, h - 160, w, h), fill=tuple(max(0, c - 70) for c in teinte))
    b = io.BytesIO(); im.save(b, "JPEG", quality=82); return b.getvalue()
def fichier(nom, octets): return {"name": nom, "mimeType": "image/jpeg", "buffer": octets}

SITE = {"metier": "Boulangerie", "ville": "Rimouski", "telephone": "418 555-0100", "adresse": "100, rue de l'Exemple", "codepostal": "G5L 0A0", "mention": "on", "form_contact": "on", "etape": "signe",
        "accroche": "Du pain frais chaque matin.", "services": "Pain de ménage | Blanc ou blé entier | 4,50 $\nBaguette | | 3,25 $\nCroissant au beurre | | 2,25 $\nTarte au sucre | Pour six personnes | 14 $",
        "o_mar": "07:00", "f_mar": "17:30", "o_mer": "07:00", "f_mer": "17:30", "o_jeu": "07:00", "f_jeu": "17:30", "o_ven": "07:00", "f_ven": "18:00", "o_sam": "08:00", "f_sam": "16:00"}
def local(ms): return datetime.datetime.fromtimestamp(ms / 1000, zoneinfo.ZoneInfo("America/Toronto")).strftime("%Y-%m-%dT%H:%M")
async def site(c, nom, hote=None, **plus):
    f = {**SITE, "nom": nom, **plus}; r = await post(c, "/admin/sites/nouveau", f); sid = re.search(r"/admin/sites/(\d+)", r.headers["location"]).group(1)
    if hote:
        r = await post(c, f"/admin/sites/{sid}", {**f, "statut": "enligne", "domaine": hote})
        if r.status != 303: raise SystemExit("mise en ligne refusée : " + re.sub(r"<[^>]+>", " ", await r.text())[-600:])
    return sid
async def acces(c, sid, nom, tel, role="proprietaire"):
    t = await (await post(c, "/admin/portail/acces", {"site_id": sid, "nom": nom, "telephone": tel, "role": role})).text()
    m = re.search(r"https?://([a-z0-9.:-]+?)((?:/apercu/[a-z0-9-]+)?/admin)#(\d{8})", t); return m.group(2), m.group(3)
# Ouvre le portail sur un « cellulaire » : le code d'accès, puis un mot de passe.
async def cellulaire(br, base, chemin, code, echelle=2, mdp="pain de ménage 2026"):
    ctx = await br.new_context(**CELL, device_scale_factor=echelle)
    p = await ctx.new_page(); await p.goto(f"{base}{chemin}#{code}"); await p.wait_for_selector("form[data-mdp=neuf] input[name=mdp]")
    await p.fill("form[data-mdp=neuf] input[name=mdp]", mdp); await p.click("form[data-mdp=neuf] button[type=submit]"); await p.wait_for_selector(".onglets, .tuiles"); return ctx, p
async def demande(ctx, base, chemin, texte, photo=None):
    r = await ctx.request.post(f"{base}{chemin}/aide", multipart={"texte": texte, **({"photos": fichier("photo.jpg", photo)} if photo else {})}, max_redirects=0, headers={"origin": base})
    return re.search(r"/aide/(\d+)", r.headers["location"]).group(1)
async def studio(c, did, **form): return await post(c, f"/admin/demandes/{did}", form)
async def saisie(c, sid, texte, il_y_a_h, canal="texto"):
    r = await post(c, "/admin/demandes", multipart={"action": "saisir", "site": str(sid), "canal": canal, "recu": local(time.time() * 1000 - il_y_a_h * 3600e3), "texte": texte})
    return re.search(r"/demandes/(\d+)", r.headers["location"]).group(1)
