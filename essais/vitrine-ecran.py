#!/usr/bin/env python3
"""Parcours du site public (phase 3) dans Chrome, à 390, 768 et 1440 points.

    BASE=http://localhost:8788 ETAT=/chemin/etat WRANGLER=/chemin/wrangler python3 essais/vitrine-ecran.py [dossier des captures]

Le parcours d'un prospect : il arrive à l'accueil, écrit le nom de son commerce, regarde les forfaits et calcule son prix,
demande son aperçu en quatre étapes, et sa demande se retrouve dans la base avec ses détails. On vérifie aussi, sur chaque
page et à chaque largeur : aucun défilement horizontal, aucune erreur de script, des zones tactiles d'au moins 44 points,
le menu du cellulaire, le clavier et les contrastes de la palette.
"""
import json, os, subprocess, sys, time
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://localhost:8787")
ETAT = os.environ.get("ETAT", "/tmp/atlas-essais")
W = os.environ.get("WRANGLER", "npx wrangler").split()
SORTIE = sys.argv[1] if len(sys.argv) > 1 else None
RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGES = ["/", "/notre-service", "/forfaits", "/demande-apercu", "/engagements", "/a-propos", "/contact", "/partenaires", "/cybersecurite", "/conditions", "/confidentialite",
         "/site-web-restaurant-rimouski", "/site-web-boutique-rimouski", "/site-web-clinique-rimouski", "/creation-site-web-matane", "/systeme-gestion-sur-mesure", "/page-introuvable"]
LARGEURS = [(390, 844, True), (768, 1024, True), (1440, 900, False)]
ok, rates = 0, []


def verifier(cond, quoi):
    global ok
    if cond: ok += 1
    else: rates.append(quoi); print("ÉCHEC", quoi)


def lum(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in c]
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]


def contraste(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + .05) / (lb + .05)


def photo(p, nom):
    if SORTIE:
        os.makedirs(SORTIE, exist_ok=True); p.screenshot(path=os.path.join(SORTIE, nom + ".png"))


# La palette : texte courant, texte secondaire et blanc sur les aplats. 4,5 au moins (AA, texte normal).
for a, b, quoi in [("#0C1F3F", "#ffffff", "texte sur blanc"), ("#0C1F3F", "#EDF3F8", "texte sur brume"), ("#4C5D75", "#ffffff", "texte secondaire sur blanc"), ("#4C5D75", "#EDF3F8", "texte secondaire sur brume"),
                   ("#ffffff", "#D53A0C", "blanc sur orange"), ("#AC2C06", "#EDF3F8", "orange foncé sur brume"), ("#ffffff", "#0F3B82", "blanc sur fleuve"), ("#DCE8F6", "#0F3B82", "texte secondaire sur fleuve"),
                   ("#ffffff", "#07173A", "blanc sur nuit"), ("#A9C6E6", "#07173A", "clair sur nuit"), ("#5C6D85", "#ffffff", "exemple dans un champ")]:
    verifier(contraste(a, b) >= 4.5, "contraste %s : %.2f" % (quoi, contraste(a, b)))
# Les grands chiffres orange des étapes : 3 au moins (AA, grand texte).
verifier(contraste("#D53A0C", "#EDF3F8") >= 3, "contraste des grands chiffres sur brume")

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome")
    for larg, haut, mobile in LARGEURS:
        c = br.new_context(viewport={"width": larg, "height": haut}, is_mobile=mobile, has_touch=mobile, locale="fr-CA", timezone_id="America/Toronto")
        p = c.new_page(); erreurs = []
        p.on("console", lambda m: erreurs.append(m.text) if m.type == "error" else None); p.on("pageerror", lambda e: erreurs.append(str(e)))
        # Chaque page : pas de défilement horizontal, pas d'erreur, des zones tactiles assez grandes.
        for chemin in PAGES:
            erreurs.clear(); p.goto(BASE + chemin, wait_until="load"); p.wait_for_timeout(250)
            verifier(p.evaluate("document.documentElement.scrollWidth") <= larg, f"{larg} {chemin} : défilement horizontal")
            verifier(not [x for x in erreurs if "404" not in x], f"{larg} {chemin} : erreurs {erreurs[:2]}")
            petits = p.evaluate("""() => [...document.querySelectorAll('.btn, .menu-b, .faq summary, .choix, .formulaire input:not([type=hidden]), .formulaire select, .depart input')]
              .filter(e => e.offsetParent && !e.closest('.piege') && e.getBoundingClientRect().height < 44).map(e => e.className + ' ' + (e.textContent || e.name).trim().slice(0, 30))""")
            verifier(not petits, f"{larg} {chemin} : zones tactiles sous 44 points {petits[:3]}")
            verifier(p.evaluate("(f) => document.fonts.check(f)", '700 20px "Radio Canada Big"'), f"{larg} {chemin} : la police des titres est chargée") if chemin == "/" else None

        # 1. L'accueil : l'offre et le bouton d'aperçu sont dans le premier écran.
        p.goto(BASE + "/", wait_until="load"); p.wait_for_timeout(300); photo(p, f"{larg}-1-accueil")
        dans = lambda sel: p.evaluate("(s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.width > 0 }", sel)
        verifier(dans("h1") and dans(".scene-mots p"), f"{larg} : le titre et le prix sont dans le premier écran")
        verifier(dans(".tete-btn"), f"{larg} : le bouton d'aperçu est dans le premier écran")
        verifier(dans(".scene .depart .btn"), f"{larg} : le début de la demande est dans le premier écran")
        # La maquette : l'enseigne suit ce que le visiteur écrit, et un bâtiment touché devient le sien.
        p.wait_for_selector(".scene-toits path.ici", state="attached"); verifier(p.inner_text(".enseigne b") == "Votre commerce", f"{larg} : l'enseigne de départ")
        p.fill("#commerce-haut", "Chez Élise & Fils"); verifier(p.inner_text(".enseigne") == "Chez Élise & Fils\nchezelisefils.ca", f"{larg} : l'enseigne suit le nom : {p.inner_text('.enseigne')!r}")
        boite = lambda: p.evaluate("() => { const r = document.querySelector('.enseigne').getBoundingClientRect(); return [r.left, r.right, r.top] }")
        g, d_, _ = boite(); verifier(g >= 0 and d_ <= larg, f"{larg} : l'enseigne reste dans l'écran {boite()}")
        avant = p.evaluate("document.querySelector('.scene-toits .ici').dataset.i"); xy = p.evaluate("""() => { for (const e of document.querySelectorAll('.scene-toits path:not(.ici)')) { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
          if (x > 0 && x < innerWidth && y > 0 && y < innerHeight && document.elementFromPoint(x, y) === e) return [x, y] } }""")
        p.mouse.click(*xy); verifier(p.evaluate("document.querySelector('.scene-toits .ici').dataset.i") != avant, f"{larg} : un bâtiment se touche")
        etait = p.evaluate("document.querySelector('.scene').classList.contains('nuit')"); p.click(".scene-bas button"); p.wait_for_function("e => document.querySelector('.scene').classList.contains('nuit') !== e", arg=etait); ok += 1
        # L'inventaire : le rush du midi fait passer un ingrédient sous le seuil, et la liste d'achats le dit.
        p.click("[data-vente=rush]"); p.click("[data-vente=rush]"); verifier("À commander" in p.inner_text(".stock-a") and p.locator(".stock .bas").count() > 0, f"{larg} : l'inventaire avertit : {p.inner_text('.stock-a')}")
        p.click("[data-vente=zero]"); verifier(p.locator(".stock .bas").count() == 0, f"{larg} : l'inventaire se remet à zéro"); p.evaluate("scrollTo(0,0)"); p.wait_for_timeout(200)
        if larg < 1020:
            p.click(".menu-b"); verifier(p.is_visible("#menu a[href='/client']") and p.get_attribute(".menu-b", "aria-expanded") == "true", f"{larg} : le menu s'ouvre"); photo(p, f"{larg}-1b-menu")
            p.keyboard.press("Escape"); verifier(not p.is_visible("#menu a[href='/client']"), f"{larg} : Échap ferme le menu")
        else:
            verifier(p.is_visible("#menu a[href='/client']") and not p.is_visible(".menu-b"), f"{larg} : le menu complet est affiché")
        # Le visiteur écrit le nom de son commerce : il le retrouve dans le formulaire.
        p.fill("#commerce-haut", "Atelier Essai Écran"); p.press("#commerce-haut", "Enter"); p.wait_for_url("**/demande-apercu?commerce=*")
        verifier(p.input_value("[name=commerce]") == "Atelier Essai Écran", f"{larg} : le nom du commerce suit le visiteur")

        # 2. Les forfaits et le calculateur.
        p.goto(BASE + "/forfaits", wait_until="load"); p.wait_for_timeout(300); photo(p, f"{larg}-2-forfaits")
        lire = lambda: (p.inner_text("#t-depart"), p.inner_text("#t-mois"), p.inner_text("#t-an"))
        propre = lambda t: tuple(x.replace("\u00a0", " ") for x in t)
        verifier(propre(lire()) == ("99 $", "30 $", "459 $"), f"{larg} : calcul de départ {lire()}")
        p.check("[name=forfait][value=professionnel]"); p.check("[name=o-domaine]")
        verifier(propre(lire()) == ("149 $", "53 $", "785 $"), f"{larg} : Professionnel avec domaine {lire()}")
        verifier(not p.is_visible("#l-apercu"), f"{larg} : l'aperçu gardé n'est offert qu'avec l'Essentiel")
        p.check("[name=forfait][value=signature]"); p.uncheck("[name=o-domaine]"); p.check("[name=o-mention]"); p.check("[name=paiement][value=annuel]")
        verifier(propre(lire()) == ("790 $", "5 $", "850 $"), f"{larg} : Signature à l'année sans la mention {lire()}")
        p.check("[name=forfait][value=essentiel]"); p.uncheck("[name=o-mention]"); p.check("[name=paiement][value=mensuel]"); p.check("[name=apercu]")
        verifier(propre(lire()) == ("0 $", "30 $", "360 $"), f"{larg} : Essentiel, aperçu gardé {lire()}")
        p.uncheck("[name=apercu]"); p.check("[name=forfait][value=professionnel]"); p.locator("#total").scroll_into_view_if_needed(); photo(p, f"{larg}-2b-calcul")
        p.click("#t-go"); p.wait_for_url("**/demande-apercu?forfait=professionnel")
        verifier(p.input_value("[name=forfait]") == "professionnel", f"{larg} : le forfait choisi suit le visiteur")

        # 3. La demande d'aperçu, en quatre étapes.
        nom = f"Essai écran {larg} {int(time.time())}"
        verifier(p.inner_text(".etape-compte") == "Étape 1 de 4" and p.locator(".etape:visible").count() == 1, f"{larg} : une étape à la fois")
        p.click("[data-pas='1']"); verifier(p.inner_text(".etape-compte") == "Étape 1 de 4", f"{larg} : on n'avance pas sans le nom du commerce")
        p.fill("[name=commerce]", "Atelier Essai Écran"); p.select_option("[name=secteur]", "Boutique ou artisan"); photo(p, f"{larg}-3-etape1")
        p.press("[name=commerce]", "Enter"); verifier(p.inner_text(".etape-compte") == "Étape 2 de 4", f"{larg} : Entrée avance d'une étape")
        p.fill("[name=site_actuel]", "exemple.test"); p.fill("[name=reseaux]", "facebook.com/atelier-essai"); p.click("[data-pas='1']")
        p.fill("[name=besoins]", "Mes heures, mes prix et une galerie."); p.fill("[name=infos]", "Ouvert le samedi."); p.click("[data-pas='1']")
        verifier(p.inner_text(".etape-compte") == "Étape 4 de 4" and not p.is_visible("[data-pas='1']") and p.is_visible("[data-pas='-1']"), f"{larg} : dernière étape")
        p.click("[data-pas='-1']"); verifier(p.input_value("[name=besoins]") == "Mes heures, mes prix et une galerie.", f"{larg} : Retour garde ce qui est écrit"); p.click("[data-pas='1']")
        p.fill("[name=nom]", nom); p.click("button[type=submit]")
        verifier(p.evaluate("document.querySelector('[name=telephone]').validationMessage").startswith("Donnez un téléphone ou un courriel"), f"{larg} : il faut un téléphone ou un courriel")
        photo(p, f"{larg}-3b-erreur")
        # Un formulaire rempli en moins de 3 secondes est classé comme un robot : une vraie personne prend plus de temps.
        p.wait_for_timeout(3100); p.fill("[name=telephone]", "418 555-0100"); p.click("button[type=submit]"); p.wait_for_selector(".retour:not([hidden])")
        t = p.inner_text(".retour")
        verifier("jour ouvrable" in t and "à la main" in t and "aucun courriel n'est parti" in t, f"{larg} : confirmation honnête : {t[:80]}")
        verifier(p.locator(".etape:visible").count() == 0, f"{larg} : le formulaire est rangé après l'envoi"); photo(p, f"{larg}-3c-recue")
        r = subprocess.run(W + ["d1", "execute", "atlas-preprod", "--env", "preprod", "--local", "--persist-to", ETAT, "--json", "--command",
                                f"SELECT entreprise, telephone, message, details, spam FROM messages WHERE nom = '{nom}'"], capture_output=True, text=True, cwd=RACINE)
        try: ligne = json.loads(r.stdout)[0]["results"][0]; d = json.loads(ligne["details"])
        except Exception as x: ligne, d = {}, {}; print("lecture de la base :", x, r.stdout[:200], r.stderr[:200])
        verifier(ligne.get("spam") == 0 and ligne.get("entreprise") == "Atelier Essai Écran" and ligne.get("telephone") == "418 555-0100" and ligne.get("message") == "[Aperçu gratuit : Boutique ou artisan] Mes heures, mes prix et une galerie.", f"{larg} : la demande est dans la base")
        verifier(d == {"type": "apercu", "secteur": "Boutique ou artisan", "site": "exemple.test", "reseaux": "facebook.com/atelier-essai", "infos": "Ouvert le samedi.", "forfait": "professionnel"}, f"{larg} : les détails sont gardés : {d}")

        # 4. Le clavier : le lien d'évitement, puis le logo, puis le menu.
        p.goto(BASE + "/notre-service", wait_until="load"); p.keyboard.press("Tab")
        verifier(p.evaluate("document.activeElement.className") == "saut" and p.evaluate("getComputedStyle(document.activeElement).top") == "8px", f"{larg} : le premier Tab montre « Aller au contenu »")
        p.keyboard.press("Tab"); verifier(p.evaluate("getComputedStyle(document.activeElement).outlineStyle") == "solid", f"{larg} : le focus du clavier est visible")
        photo(p, f"{larg}-4-service")
        c.close()
    # Sans JavaScript : toutes les étapes sont visibles et le formulaire s'envoie quand même.
    c = br.new_context(viewport={"width": 390, "height": 844}, java_script_enabled=False); p = c.new_page()
    p.goto(BASE + "/demande-apercu", wait_until="load")
    verifier(p.locator(".etape:visible").count() == 4 and not p.is_visible(".etapes-nav"), "sans JavaScript : les quatre étapes sont visibles")
    p.goto(BASE + "/", wait_until="load"); p.fill("#commerce-haut", "Sans script"); p.press("#commerce-haut", "Enter")
    verifier("/demande-apercu?commerce=Sans+script" in p.url, "sans JavaScript : le premier écran mène à la demande")
    br.close()

print(f"\n{len(rates)} vérification(s) ratée(s) sur {ok + len(rates)}" if rates else f"\nSite public à l'écran : {ok} vérifications réussies")
sys.exit(1 if rates else 0)
