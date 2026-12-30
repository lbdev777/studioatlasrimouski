#!/usr/bin/env python3
"""Démonstration complète de la phase 3, dans Chrome, contre le moteur local : vérifications, captures et film.

    PROTO=https NODE_TLS_REJECT_UNAUTHORIZED=0 SORTIE=/un/dossier python3 essais/phase3-film.py
        → SORTIE/phase-3-demonstration.mp4, SORTIE/p3/*.png, et une ligne « ok » par vérification

Le scénario de la directive, de bout en bout, avec quatre personnes et leurs propres écrans : un prospect (cellulaire),
le propriétaire du studio (console), une commerçante (portail sur cellulaire, à l'adresse de son site) et une employée
(bureau). Puis : une demande expirée et son remboursement, le quota et le hors forfait, l'isolation entre deux commerces,
une page sur mesure modifiée par son commerçant.

Méthode du film (la même qu'aux phases 1 et 2) : pendant chaque scène, l'écran de la personne est photographié une
douzaine de fois par seconde avec l'heure de chaque image ; chaque image tient le temps réel qui la sépare de la suivante,
avec la légende de la scène sous l'écran. Rien n'est accéléré ni retouché. Tous les commerces et toutes les personnes
sont inventés. Préparation : base locale neuve, moteur en HTTPS (voir phase3_lib.py).
"""
import asyncio, os, re, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.async_api import async_playwright
from phase3_lib import *
from equipe_lib import totp

# Le congé de l'essai tombe toujours dans l'avenir : une date fixe (le 25 décembre 2026) faisait échouer la démonstration dès le lendemain.
import datetime
CONGE = datetime.date.today() + datetime.timedelta(days=9); CONGE += datetime.timedelta(days=CONGE.day == 1)
JOUR = f"{CONGE.day} " + "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split()[CONGE.month - 1]
S = os.environ.get("SORTIE", "/tmp"); D = os.path.join(S, "film3"); P = os.path.join(S, "p3"); os.makedirs(D, exist_ok=True); os.makedirs(P, exist_ok=True)
POLICE = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
scenes, images, actif = [], [], {"page": None, "i": -1, "stop": False}
ok, rates = 0, []


def vrai(cond, quoi):
    global ok
    if cond: ok += 1; print("ok :", quoi, flush=True)
    else: rates.append(quoi); print("ÉCHEC :", quoi, flush=True)


async def photographe():
    n = 0
    while not actif["stop"]:
        p = actif["page"]
        if p is not None and actif["i"] >= 0:
            try:
                t = time.time(); await p.screenshot(path=f"{D}/i{n:05d}.jpg", type="jpeg", quality=88, timeout=1500); images.append((n, t, actif["i"])); n += 1
            except Exception: pass
        await asyncio.sleep(0.06)


class scene:
    def __init__(self, page, legende): self.page, self.legende = page, legende
    async def __aenter__(self): scenes.append({"legende": self.legende, "debut": time.time()}); actif["page"] = self.page; actif["i"] = len(scenes) - 1; await asyncio.sleep(0.3)
    async def __aexit__(self, *a): await asyncio.sleep(1.5); scenes[-1]["fin"] = time.time(); actif["i"] = -1; await asyncio.sleep(0.15)


async def clic(p, cible, attente=800):
    """Montre où l'on clique (un anneau pendant une demi-seconde), puis clique."""
    loc = p.locator(cible).first if isinstance(cible, str) else cible
    await loc.scroll_into_view_if_needed(); await p.wait_for_timeout(250)
    await loc.evaluate("e => { e.dataset.anneau = e.style.boxShadow; e.style.boxShadow = '0 0 0 4px #FFDD4A, 0 0 0 7px #111'; }"); await p.wait_for_timeout(480)
    await loc.evaluate("e => { e.style.boxShadow = e.dataset.anneau || ''; }"); await loc.click(); await p.wait_for_timeout(attente)
async def descendre(p, jusque=None, pas=420, pause=560):
    haut = await p.evaluate("document.documentElement.scrollHeight - innerHeight"); y = await p.evaluate("scrollY"); fin = min(haut, jusque if jusque is not None else haut)
    while y < fin:
        y = min(fin, y + pas); await p.evaluate(f"scrollTo({{top:{y},behavior:'smooth'}})"); await p.wait_for_timeout(pause)
async def voir(p, sel, attente=900):
    loc = p.locator(sel).first if isinstance(sel, str) else sel
    await loc.evaluate("e => e.scrollIntoView({block:'center',behavior:'smooth'})"); await p.wait_for_timeout(attente)
async def ecrire(p, sel, texte, delai=22):
    loc = p.locator(sel).first if isinstance(sel, str) else sel
    await loc.scroll_into_view_if_needed(); await loc.click(); await loc.type(texte, delay=delai); await p.wait_for_timeout(250)
async def photo(p, nom, plein=False): await p.screenshot(path=f"{P}/{nom}.png", full_page=plein)
async def texte(p, sel="body"): return (await p.inner_text(sel)).replace("\u00a0", " ").replace("\u202f", " ")


async def main():
    async with async_playwright() as pw:
        br = await chrome(pw); tache = asyncio.create_task(photographe())
        # ---------- mise en place (hors film) : deux commerces en ligne, une page sur mesure, une employée ----------
        ca, adm = await console(br, (1280, 800))
        s1 = await site(ca, "Votre commerce", H1); s2 = await site(ca, "Autre commerce (essai)", H2, metier="Fleuriste", accroche="Des fleurs fraîches, coupées le matin.", services="Bouquet de saison | | 35 $\nCouronne | Sur commande | 60 $")
        for s in (s1, s2): await post(ca, f"/admin/commerces/{s}/forfait", {"forfait": "essentiel", "quota": ""})
        liste = await (await ca.request.get(BASE + "/admin/sites")).text(); sm = re.search(r'/admin/sites/(\d+)">Ouvrir</a>\s*<a[^>]*href="/apercu/ebenisterie-estran"', liste).group(1)
        ch1, code1 = await acces(ca, s1, "Camille", "418 555-0101"); ch2, code2 = await acces(ca, s2, "Bob", "418 555-0102"); chm, codem = await acces(ca, sm, "Maude", "418 555-0103")
        cc, cam = await cellulaire(br, B1, ch1, code1, 1); cb, bob = await cellulaire(br, B2, ch2, code2, 1); cm, mau = await cellulaire(br, BASE, chm, codem, 1)
        r = await post(ca, "/admin/equipe/nouveau", {"nom": "Nora", "identifiant": "nora.essai"}); t = await r.text(); code_n = re.search(r"(\d{4}) (\d{4})", t).group(0).replace(" ", ""); id_n = re.search(r"/admin/equipe/(\d+)\"", t).group(1)
        await post(ca, f"/admin/equipe/{id_n}", {"nom": "Nora", "d_brouillon": "on", "d_modifier": "on", "d_publier": "on", f"s_{s1}": "on"})
        cn = await br.new_context(viewport={"width": 1280, "height": 800}, **ORDI); nor = await cn.new_page(); await nor.goto(BASE + "/employee")
        await nor.click("text=activer mon compte"); await nor.fill("input[name=identifiant]", "nora.essai"); await nor.fill("input[name=activation]", code_n); await nor.fill("input[name=mdp]", "Estran-2026-fleuve-gris"); await nor.click("button[type=submit]")
        await nor.wait_for_selector(".cle"); cle_n = (await nor.inner_text(".cle")).replace(" ", ""); await nor.fill("input[name=code]", totp(cle_n)); await nor.click("button[type=submit]"); await nor.wait_for_url("**/employee")
        cp = await br.new_context(**CELL, device_scale_factor=1); pro = await cp.new_page()
        public = lambda: ca.request.get(B1 + "/")
        erreurs = []
        for nom, pg in (("prospect", pro), ("console", adm), ("commerçante", cam), ("employée", nor)): pg.on("pageerror", lambda e, nom=nom: erreurs.append(f"{nom} : {e}"))

        # ---------- 1. le prospect ----------
        await pro.goto(BASE + "/", wait_until="load")
        async with scene(pro, "1. Un prospect ouvre le site sur son cellulaire : l'offre, le prix de départ, et la demande d'aperçu dès le premier écran"):
            await pro.wait_for_timeout(2600); t = await texte(pro, "main")
            vrai("fait et entretenu" in t and "30 $" in t and await pro.locator("#commerce-haut").count() == 1, "prospect : le premier écran dit quoi, combien, et comment demander son aperçu")
            vrai(not re.search(r"Bistro du Havre|Salon Marée|Garage Boréal", await pro.content()), "prospect : aucun commerce fictif sur la page d'accueil")
            await photo(pro, "01-accueil-cellulaire"); await descendre(pro, jusque=2400, pas=400, pause=620)
        await pro.goto(BASE + "/forfaits", wait_until="load")
        async with scene(pro, "2. Il regarde les forfaits : trois prix écrits, ce que chacun comprend, et ce qui se fait seulement sur soumission"):
            await pro.wait_for_timeout(1500); t = await texte(pro, "main")
            vrai(all(x in t for x in ("Essentiel", "30 $", "Professionnel", "49 $", "Signature", "79 $", "Sur mesure")) and "soumission" in t, "prospect : les trois forfaits, leurs prix et le sur mesure sont lisibles")
            await photo(pro, "02-forfaits-cellulaire"); await descendre(pro, jusque=2600, pas=420, pause=600)
        await pro.goto(BASE + "/demande-apercu", wait_until="load")
        async with scene(pro, "3. Il demande son aperçu : quatre courtes étapes, aucun délai promis, aucun aperçu « automatique »"):
            await pro.wait_for_timeout(1200); f = "form[data-envoi=apercu] "
            await ecrire(pro, f + "input[name=commerce]", "Commerce d'essai du prospect"); await pro.select_option(f + "select[name=secteur]", index=4); await clic(pro, f + '[data-pas="1"]', 900)
            await ecrire(pro, f + "input[name=reseaux]", "facebook.com/commerce-essai"); await clic(pro, f + '[data-pas="1"]', 900)
            await ecrire(pro, f + "textarea[name=besoins]", "Montrer mes produits, mes prix et mes heures."); await pro.select_option(f + "select[name=forfait]", index=1); await clic(pro, f + '[data-pas="1"]', 900)
            await ecrire(pro, f + "input[name=nom]", "Prospect d'essai"); await ecrire(pro, f + "input[name=telephone]", "418 555-0142"); await photo(pro, "03-demande-apercu")
            await clic(pro, f + "button[type=submit]", 2600); t = await texte(pro, f + ".retour")
            vrai(len(t) > 20 and not re.search(r"automatique|instantan|en \d+ (minutes|heures)", t), f"prospect : la demande est confirmée, sans promesse de délai (« {t[:70]}… »)")
            await photo(pro, "04-demande-envoyee")

        # ---------- 2. le propriétaire la retrouve ----------
        await adm.goto(BASE + "/admin/prospects")
        async with scene(adm, "4. Console du propriétaire, « Prospects » : la demande est là, avec ce que le commerce a écrit. L'aperçu se prépare à la main"):
            await adm.wait_for_timeout(1800); t = await texte(adm, "main")
            vrai("Commerce d'essai du prospect" in t and "Montrer mes produits" in t and "facebook.com/commerce-essai" in t and "418 555-0142" in t, "console : la demande d'aperçu est dans Prospects, avec ses détails")
            await photo(adm, "05-console-prospects"); await clic(adm, "a:has-text('Préparer son aperçu')", 1800)
            vrai(await adm.input_value("input[name=nom]") == "Commerce d'essai du prospect", "console : « Préparer son aperçu » ouvre la fiche déjà remplie")
            await photo(adm, "06-console-fiche-preremplie")

        # ---------- 3. la commerçante entre et change son horaire ----------
        await cam.goto(B1 + ch1 + "/compte"); await cam.click("text=Me déconnecter"); await cam.wait_for_timeout(900)
        async with scene(cam, "5. Environnement d'essai séparé. Camille ouvre votrecommerce.ca/admin sur son cellulaire : son site d'abord, son état, son forfait"):
            await cam.wait_for_timeout(1200); await photo(cam, "07-portail-entree")
            await ecrire(cam, "form[data-mdp=entrer] input[name=tel]", "418 555-0101"); await ecrire(cam, "form[data-mdp=entrer] input[name=mdp]", "pain de ménage 2026"); await clic(cam, "form[data-mdp=entrer] button[type=submit]", 400)
            await cam.wait_for_selector(".onglets-bas"); await cam.wait_for_timeout(2200); t = await texte(cam, "main")
            vrai(await cam.locator("iframe").count() == 1 and "En ligne" in t and H1 in t and "Essentiel" in t and "2 sur 2" in t, "portail : l'accueil montre le vrai site, son état, le forfait et les modifications restantes")
            vrai("/client/s/" not in await cam.content() and "workers.dev" not in await cam.content(), "portail : aucune adresse technique, tout vit sous l'adresse du site")
            await photo(cam, "08-portail-accueil"); await descendre(cam, pas=380, pause=650); await photo(cam, "09-portail-accueil-bas")
        avant = await (await public()).text()
        async with scene(cam, "6. Elle change son horaire elle-même : le samedi, et un jour de congé. Elle voit l'aperçu avant que rien ne soit en ligne"):
            await clic(cam, ".onglets-bas a:has-text('Modifier')", 1100); await clic(cam, "a[href$='/horaire']", 1300); await photo(cam, "10-portail-horaire")
            await voir(cam, "input[name=f_sam]", 700); await cam.fill("input[name=f_sam]", "15:00"); await cam.wait_for_timeout(500)
            await voir(cam, "input[name=sp_du] >> nth=0", 800); await cam.fill("input[name=sp_du] >> nth=0", CONGE.isoformat()); await ecrire(cam, "input[name=sp_note] >> nth=0", "Joyeux Noël!"); await cam.wait_for_timeout(600)
            await clic(cam, "button:has-text(\"Voir l'aperçu\")", 600); await cam.wait_for_url("**/confirmer"); await cam.wait_for_timeout(1800); t = await texte(cam, "main")
            vrai("Samedi : 8 h à 15 h" in t and f"le {JOUR}, fermé (Joyeux Noël!)" in t and "Rien n'est encore en ligne" in t, "portail : le changement préparé est résumé en mots simples, avec l'aperçu du site")
            vrai(await (await public()).text() == avant, "portail : tant que ce n'est pas confirmé, le site public n'a pas bougé")
            await photo(cam, "11-portail-confirmer"); await descendre(cam, pas=360, pause=600)
        async with scene(cam, "7. Elle confirme : c'est en ligne. Son site public montre le nouvel horaire, et ce changement ne compte pas dans son forfait"):
            await clic(cam, "button[value=confirmer]", 600); await cam.wait_for_url("**/admin?ok=publie"); await cam.wait_for_timeout(1600); t = await texte(cam, "main")
            vrai("C'est en ligne" in t and "2 sur 2" in t, "portail : la réussite est annoncée après la publication, et le quota reste entier")
            await photo(cam, "12-portail-publie"); await cam.goto(B1 + "/"); await cam.wait_for_timeout(1200); await voir(cam, "#horaire", 1600); apres = await texte(cam, "body")
            vrai(f"Le {JOUR}" in apres and "Joyeux Noël!" in apres and "8 h à 15 h" in apres, "site public : l'horaire a réellement changé")
            await photo(cam, "13-site-public-horaire"); await cam.wait_for_timeout(1200)

        # ---------- 4. une demande au studio, avec une photo ----------
        chemin_photo = os.path.join(D, "comptoir.jpg"); open(chemin_photo, "wb").write(image((186, 140, 84), (2400, 1800)))
        await cam.goto(B1 + ch1)
        async with scene(cam, "8. Pour le reste, elle demande à Studio Atlas : un texte, une photo prise avec son cellulaire (réduite avant l'envoi)"):
            await clic(cam, ".onglets-bas a:has-text('Studio Atlas')", 1300); await ecrire(cam, "form.nouvelle textarea[name=texte]", "Mettre cette photo du comptoir en haut de ma page. Merci!")
            await cam.set_input_files("form.nouvelle input[name=photos]", chemin_photo); await cam.wait_for_selector("form.nouvelle .photos-liste li"); await cam.wait_for_timeout(1300); await photo(cam, "14-portail-nouvelle-demande")
            vrai("1 modification comprise" in await texte(cam, "main") or "2 modifications comprises" in await texte(cam, "main"), "portail : le formulaire dit combien de modifications comprises il reste")
            await clic(cam, "form.nouvelle button[type=submit]", 500); await cam.wait_for_url(re.compile(r"/aide/\d+")); await cam.wait_for_timeout(1800); t = await texte(cam, "main")
            d1 = re.search(r"/aide/(\d+)", cam.url).group(1)
            vrai("C'est reçu" in t and "Temps restant" in t and "Envoyé, pas encore lu" in t and await cam.locator(".msg-photos img").count() == 1, "dossier : la demande a son dossier, son compte à rebours de 48 heures et sa photo ; rien ne dit encore « lu »")
            larg = await cam.evaluate("(async () => { const i = new Image(); i.src = document.querySelector('.msg-photos img').src; await i.decode(); return i.naturalWidth })()")
            vrai(larg == 1600, f"dossier : la photo de 2400 points de large a été réduite à {larg} points avant l'envoi, et se relit avec la session de la commerçante")
            await photo(cam, "15-portail-dossier-recu"); await descendre(cam, pas=360, pause=600)
        piece = await cam.evaluate("document.querySelector('.msg-photos img').src")
        r1 = await ca.request.get(piece.replace(B1, B1), headers={"cookie": ""}); r2 = await cb.request.get(piece.replace(B1 + "/admin", B2 + "/admin"))
        vrai(r1.status != 200 or "image" not in r1.headers.get("content-type", ""), "pièce jointe : refusée sans la session de la commerçante")
        vrai(r2.status == 404, "pièce jointe : introuvable pour un autre commerce")

        # ---------- 5. l'employée la consulte ----------
        await nor.goto(BASE + "/employee"); await nor.wait_for_selector(".case"); await nor.wait_for_timeout(1200)
        async with scene(nor, "9. Au bureau, Nora (employée, avec sa double vérification) voit la demande de son commerce assigné, classée par urgence"):
            await nor.wait_for_timeout(1000); await clic(nor, "a.vers-demandes", 1600); t = await texte(nor, "main")
            vrai("Mettre cette photo du comptoir" in t and "Votre commerce" in t and "Autre commerce" not in t, "bureau : l'employée voit la demande de son commerce, et rien des commerces qui ne lui sont pas assignés")
            await photo(nor, "16-bureau-demandes"); await clic(nor, f"a[href='/employee/demandes/{d1}']", 1800); t = await texte(nor, "main")
            vrai("Camille" in t and await nor.locator(".ds-piece img").count() == 1 and "Temps restant" in t, "bureau : le dossier montre la conversation, la photo et l'échéance")
            await photo(nor, "17-bureau-dossier"); await nor.wait_for_timeout(1200)
        await cam.reload()
        async with scene(cam, "10. Camille voit l'accusé de lecture, qui correspond à un vrai événement : « Consultée par Studio Atlas », « Lu le… »"):
            await cam.wait_for_timeout(1500); t = await texte(cam, "main")
            vrai("Lu le" in t and await cam.locator(".etapes li.fait:has-text('Consultée par Studio Atlas')").count() == 1, "dossier : l'accusé de lecture apparaît après l'ouverture par le studio, pas avant")
            await photo(cam, "18-portail-accuse-lecture"); await descendre(cam, pas=340, pause=600)

        # ---------- 6. une précision, une réponse ----------
        async with scene(nor, "11. Nora demande une précision. Mettre en attente exige une question écrite : impossible de suspendre un dossier sans raison"):
            await clic(nor, "button[value=attendre]", 1400); t = await texte(nor, "main")
            vrai("ce qu’il vous manque" in t, "bureau : pas d'attente sans question écrite")
            await ecrire(nor, "textarea[name=texte] >> nth=0", "Bonjour Camille! On remplace la grande photo du haut, ou on l'ajoute à la galerie?"); await clic(nor, "button[value=attendre]", 1800); t = await texte(nor, "main")
            vrai("En attente du commerçant" in t and "48 h à sa réponse" in t, "bureau : le dossier attend la commerçante ; les 48 heures repartiront à sa réponse")
            await photo(nor, "19-bureau-attente")
        await cam.goto(B1 + ch1)
        async with scene(cam, "12. Camille est prévenue dès l'accueil de son portail. Elle répond dans la conversation"):
            await cam.wait_for_timeout(1500); t = await texte(cam, "main")
            vrai("attend votre réponse" in t, "portail : l'accueil signale l'action attendue")
            await photo(cam, "20-portail-a-faire"); await clic(cam, "a:has-text('attend votre réponse')", 1500); t = await texte(cam, "main")
            vrai("En attente de votre réponse" in t and "On remplace la grande photo" in t, "dossier : la question du studio est dans la conversation")
            await ecrire(cam, "form.repondre textarea[name=texte]", "Remplacez la grande photo du haut, s'il vous plaît."); await photo(cam, "21-portail-reponse"); await clic(cam, "form.repondre button[type=submit]", 1800); t = await texte(cam, "main")
            vrai("Temps restant" in t and ("48 h 00" in t or "47 h 59" in t), "dossier : sa réponse relance le compte à rebours à 48 heures (première attente, posée tôt)")

        # ---------- 7. préparer, publier, fermer ----------
        await nor.reload()
        async with scene(nor, "13. Nora prend le dossier en charge et envoie la photo de Camille dans le brouillon du site : rien n'est encore en ligne"):
            await nor.wait_for_timeout(1400); t = await texte(nor, "main")
            vrai("Remplacez la grande photo du haut" in t and "Lu le" in t, "bureau : la réponse est arrivée, et l'employée voit que son message a été lu")
            await clic(nor, "button[value=prendre]", 1500); await clic(nor, ".ds-piece button[value=photo]", 1900); t = await texte(nor, "main")
            vrai("Photo ajoutée au brouillon du site" in t, "bureau : la photo jointe entre dans le brouillon du site")
            vrai("sites/" not in re.sub(r"\s", "", await (await public()).text()).split("<main")[1], "site public : la photo n'est pas en ligne avant la publication")
            await photo(nor, "22-bureau-photo-au-brouillon")
        await nor.goto(BASE + "/employee"); await nor.wait_for_selector(f'.case[data-id="{s1}"] .fenetre.pret', timeout=25000)
        async with scene(nor, "14. Dans le bureau, elle ouvre le site, vérifie le brouillon et publie"):
            await nor.wait_for_timeout(1000); await clic(nor, f'.case[data-id="{s1}"] .ouvrir', 1800); await clic(nor, '[data-panneau="edition"]', 1500); await nor.wait_for_selector(".brouillon"); t = await texte(nor, "#p-brouillon")
            vrai("1 changement" in t, "bureau : le brouillon montre le changement par rapport à la version en ligne")
            await clic(nor, ".b-diffs summary", 900); await photo(nor, "23-bureau-brouillon"); await clic(nor, '[data-p="publier"]', 600)
            await nor.wait_for_function("() => /Publié/.test((document.querySelector('.p-msg') || {}).textContent || '')", timeout=15000); await nor.wait_for_timeout(1800)
            vrai(True, "bureau : publication faite par une employée qui en a le droit")
            await photo(nor, "24-bureau-publie")
        await nor.goto(BASE + f"/employee/demandes/{d1}")
        async with scene(nor, "15. Elle ferme le dossier. Un dossier ne se ferme pas sans dire à la commerçante ce qui a été fait"):
            await nor.wait_for_timeout(1200); await voir(nor, "button[value=faite]", 700); await clic(nor, "button[value=faite]", 900)
            vide = await nor.evaluate("document.querySelector('button[value=faite]').form.querySelector('textarea').validity.valueMissing")
            vrai(vide and "/demandes/" in nor.url and await nor.locator("button[value=faite]").count() == 1, "bureau : sans résultat écrit, le dossier reste ouvert")
            await ecrire(nor, nor.locator("button[value=faite]").locator("xpath=ancestor::form").locator("textarea"), "C'est fait : votre photo du comptoir est maintenant la grande photo du haut de votre page.")
            await nor.fill("input[name=minutes]", "9"); await photo(nor, "25-bureau-fermeture"); await clic(nor, "button[value=faite]", 1900); t = await texte(nor, "main")
            vrai("Terminée" in t and "9 min de travail" in t and "avant l’échéance" in t, "bureau : dossier fermé, avec le temps passé et l'avance sur l'échéance")
            await photo(nor, "26-bureau-dossier-ferme")
        await cam.goto(B1 + ch1 + f"/aide/{d1}")
        async with scene(cam, "16. Camille voit le résultat dans son dossier, puis sur son site : la photo qu'elle a envoyée est en ligne"):
            await cam.wait_for_timeout(1600); t = await texte(cam, "main")
            vrai("Terminée" in t and "Ce qui a été fait" in t and "grande photo du haut" in t and "Prise en charge par Nora" in t, "dossier : la commerçante lit ce qui a été fait, et par qui")
            await photo(cam, "27-portail-dossier-termine"); await descendre(cam, pas=340, pause=600)
            await cam.goto(B1 + "/"); await cam.wait_for_timeout(1600)
            vue = await cam.evaluate("(() => { const i = [...document.images].find((x) => /\\/img\\/sites\\//.test(x.src)); return i ? [i.complete && i.naturalWidth > 0, i.getBoundingClientRect().top < innerHeight] : null })()")
            vrai(bool(vue) and vue[0], "site public : la photo de la commerçante est en ligne et s'affiche")
            await photo(cam, "28-site-public-photo"); await cam.wait_for_timeout(1500)
        await cam.goto(B1 + ch1)
        vrai("1 sur 2" in await texte(cam, "main"), "quota : la modification faite par le studio est comptée (il en reste 1 sur 2)")

        # ---------- 8. une demande expirée, un remboursement possible ----------
        await adm.goto(BASE + "/admin/demandes")
        async with scene(adm, "17. Le propriétaire inscrit une demande reçue par texto il y a 50 heures. L'heure de réception fait foi : elle est déjà en retard"):
            await adm.wait_for_timeout(1000); await voir(adm, "form.fgrid select[name=site]", 800); await adm.select_option("form.fgrid select[name=site]", str(s2)); await adm.fill("form.fgrid input[name=recu]", local(time.time() * 1000 - 50 * 3600e3))
            await ecrire(adm, "form.fgrid textarea[name=texte]", "Corriger le prix du bouquet de saison : 38 $ au lieu de 35 $"); await photo(adm, "29-console-saisie-texto"); await clic(adm, "form.fgrid button[type=submit]", 1900); t = await texte(adm, "main")
            e1 = re.search(r"/demandes/(\d+)", adm.url).group(1)
            vrai("Échéance dépassée" in t and "Remboursement applicable" in t and "Texto, inscrite par Propriétaire" in t, "console : la demande inscrite à la main part de son heure de réception ; expirée, elle l'est en rouge, avec « Remboursement applicable »")
            await photo(adm, "30-console-dossier-expire")
            await ecrire(adm, "textarea[name=texte] >> nth=0", "Pouvez-vous confirmer le prix exact?"); await clic(adm, "button[value=attendre]", 1600)
            vrai("ne peut plus être mis en attente" in await texte(adm, "main"), "garantie : une demande expirée ne peut pas être mise en attente pour éviter le remboursement")
            await photo(adm, "31-console-attente-refusee")
        await adm.goto(BASE + "/admin/demandes")
        async with scene(adm, "18. Le centre de demandes : compteurs, expirée en rouge et en tête. Puis le registre des remboursements, sans aucune transaction"):
            await adm.wait_for_timeout(1800); t = await texte(adm, "main")
            vrai(await adm.locator(".ds-compteurs li.rouge").count() == 1 and t.index("Corriger le prix du bouquet") < t.index("Inscrire une demande"), "console : le compteur des expirées est rouge, et l'expirée est en tête de liste")
            await photo(adm, "32-console-centre-demandes"); await clic(adm, "nav.side a[href='/admin/remboursements']", 1700); t = await texte(adm, "main")
            vrai("Autre commerce (essai)" in t and "30 $" in t and "décembre 2026" in t and await adm.input_value("select[name=statut]") == "a_verifier", "remboursement : le mois (30 $) est inscrit « à vérifier », une seule fois")
            await adm.select_option("select[name=statut]", "credite"); await ecrire(adm, "input[name=note]", "Crédit sur janvier, convenu par texto"); await photo(adm, "33-console-remboursement"); await clic(adm, "form[action^='/admin/remboursements/'] button", 1500)
            vrai(await adm.input_value("select[name=statut]") == "credite", "remboursement : l'état est tenu à la main (crédité), rien n'est payé d'ici")
        await bob.goto(B2 + ch2 + f"/aide/{e1}")
        vrai("Votre mois est remboursable" in await texte(bob, "main"), "portail : le commerçant concerné voit lui aussi que son mois est remboursable")
        await photo(bob, "34-portail-remboursable")

        # ---------- 9. quota et hors forfait ----------
        d2 = await demande(cc, B1, ch1, "Changer le prix du croissant au beurre : 2,50 $")
        await cam.goto(B1 + ch1 + "/aide")
        async with scene(cam, "19. Le quota : ses deux modifications comprises du mois sont utilisées. Le portail le dit avant l'envoi, et proposera un prix"):
            await cam.wait_for_timeout(1500); t = await texte(cam, "main")
            vrai("sont utilisées" in t and "on vous proposera un prix" in t, "quota : à zéro, le portail prévient avant l'envoi")
            await photo(cam, "35-portail-quota-atteint"); await ecrire(cam, "form.nouvelle textarea[name=texte]", "Ajouter une page pour les commandes de gâteaux."); await clic(cam, "form.nouvelle button[type=submit]", 500)
            await cam.wait_for_url(re.compile(r"/aide/\d+")); await cam.wait_for_timeout(1600); d3 = re.search(r"/aide/(\d+)", cam.url).group(1); t = await texte(cam, "main")
            vrai("Hors forfait" in t and "sans votre accord" in t, "hors forfait : la demande est acceptée, classée hors forfait, et rien ne commencera sans accord")
            await photo(cam, "36-portail-hors-forfait")
        await adm.goto(BASE + f"/admin/demandes/{d3}")
        async with scene(adm, "20. Le studio propose un prix écrit. Tant que la commerçante n'a pas accepté, le travail ne peut pas être fermé comme fait"):
            await adm.wait_for_timeout(1200); f = adm.locator("button[value=classer]").locator("xpath=ancestor::form")
            await voir(adm, "button[value=classer]", 700); await f.locator("select[name=genre]").select_option("hors"); await f.locator("input[name=prix]").fill("45"); await ecrire(adm, f.locator("textarea[name=texte]"), "Une page de commande avec son formulaire : environ 90 minutes de travail.")
            await photo(adm, "37-console-prix-propose"); await clic(adm, "button[value=classer]", 1700)
            ff = adm.locator("button[value=faite]").locator("xpath=ancestor::form"); await ff.locator("textarea").fill("C'est fait, la page est en ligne."); await clic(adm, "button[value=faite]", 1500)
            vrai("n’a pas encore accepté le prix" in await texte(adm, "main"), "hors forfait : impossible de fermer « fait » avant l'accord du commerçant")
            await photo(adm, "38-console-accord-requis")
        await cam.reload()
        async with scene(cam, "21. Camille lit le prix proposé et l'accepte. Aucune facturation automatique : l'accord est inscrit au dossier"):
            await cam.wait_for_timeout(1500); t = await texte(cam, "main")
            vrai("Prix proposé : 45 $" in t and "rien n'est facturé, sans votre accord" in t, "hors forfait : le prix et sa condition sont écrits dans le dossier")
            await voir(cam, "form.prix", 900); await photo(cam, "39-portail-prix"); await clic(cam, "form.prix button[value=oui]", 1700)
            vrai("C'est noté" in await texte(cam, "main"), "hors forfait : l'accord de la commerçante est enregistré")
        await adm.reload(); vrai("45 $ (accepté)" in await texte(adm, "main") and "accepté par Camille" in await texte(adm, "main"), "console : l'accord et son auteure sont dans l'historique du dossier")
        await adm.goto(BASE + "/admin/clients")
        async with scene(adm, "22. Le registre des quotas, dans « Clients » : forfait, modifications du mois, demandes ouvertes, temps moyen face à l'objectif"):
            await adm.wait_for_timeout(2000); t = await texte(adm, "main")
            vrai("Votre commerce" in t and "2 sur 2" in t and "9 min" in t and "objectif 10" in t, "console : le registre montre le quota utilisé et le temps moyen par modification")
            await photo(adm, "40-console-registre-quotas"); await clic(adm, "details.apps summary", 1500); await photo(adm, "41-console-applications"); await adm.wait_for_timeout(900)

        # ---------- 10. isolation entre deux commerces ----------
        await bob.goto(B2 + ch2 + "/aide")
        async with scene(bob, "23. Isolation : Bob, d'un autre commerce, ne voit que ses demandes. Le dossier de Camille n'existe pas pour lui"):
            await bob.wait_for_timeout(1500); t = await texte(bob, "main")
            vrai("bouquet de saison" in t and "comptoir" not in t and "croissant" not in t, "isolation : la liste de Bob ne contient aucune demande de Camille")
            await photo(bob, "42-isolation-liste"); rep = await bob.goto(B2 + ch2 + f"/aide/{d1}"); await bob.wait_for_timeout(1500)
            vrai(rep.status == 404 and "comptoir" not in await texte(bob, "body"), "isolation : le dossier de Camille répond « introuvable » à Bob")
            await photo(bob, "43-isolation-introuvable")
        for chemin in ("", "/aide", f"/aide/{d1}", "/photos", "/equipe", "/historique"):
            r = await ca.request.get(B1 + ch1 + chemin, headers={"cookie": "; ".join(f"{k['name']}={k['value']}" for k in await cb.cookies())}, max_redirects=0)
            vrai(r.status == 404, f"isolation : la session de Bob n'ouvre pas « {chemin or '/'} » chez Camille ({r.status})")

        # ---------- 11. une page sur mesure, modifiée par son commerçant ----------
        await mau.goto(BASE + chm + "/modifier")
        async with scene(mau, "24. Page sur mesure (commerce d'essai) : Maude modifie sa liste de prix depuis son portail, comme sur un site ordinaire"):
            await mau.wait_for_timeout(1400); await photo(mau, "44-mesure-modifier"); await clic(mau, "a[href$='/prix']", 1300)
            await ecrire(mau, "input[name=l_meubles_0] >> nth=2", "Banc d'entrée"); await ecrire(mau, "input[name=l_meubles_1] >> nth=2", "Frêne"); await ecrire(mau, "input[name=l_meubles_2] >> nth=2", "420 $"); await photo(mau, "45-mesure-liste")
            await clic(mau, "button:has-text(\"Voir l'aperçu\")", 600); await mau.wait_for_url("**/confirmer"); await mau.wait_for_timeout(1700); await photo(mau, "46-mesure-confirmer")
            avant_m = await (await ca.request.get(BASE + "/apercu/ebenisterie-estran")).text(); await clic(mau, "button[value=confirmer]", 1600)
            apres_m = await (await ca.request.get(BASE + "/apercu/ebenisterie-estran")).text()
            vrai("Banc d&#39;entrée" not in avant_m and "<li><b>Banc d&#39;entrée</b>, Frêne : 420 $</li>" in apres_m, "page sur mesure : la ligne ajoutée par le commerçant est sur sa page, après confirmation seulement")
            await mau.goto(BASE + "/apercu/ebenisterie-estran"); await mau.wait_for_timeout(800); await voir(mau, "#meubles", 1500); await photo(mau, "47-mesure-resultat")
        r = await ca.request.get(BASE + chm + "/prix", headers={"cookie": "; ".join(f"{k['name']}={k['value']}" for k in await cb.cookies())}, max_redirects=0)
        vrai(r.status in (302, 303, 404), "page sur mesure : un autre commerçant n'y a pas accès")
        vrai(not erreurs, f"aucune erreur de script pendant toute la démonstration {erreurs[:2]}")
        actif["stop"] = True; await tache; await br.close()

    print(f"\n{ok} vérifications réussies, {len(rates)} ratées" + ("" if not rates else "\n - " + "\n - ".join(rates)), flush=True)
    # ---------- montage : une séquence par scène, toutes du même format, puis mises bout à bout sans réencodage ----------
    liste = []
    for i, s in enumerate(scenes):
        im = [x for x in images if x[2] == i]
        if not im: continue
        with open(f"{D}/c{i}.txt", "w") as f:
            f.write("ffconcat version 1.0\n")
            for k, (n, t, _) in enumerate(im): f.write(f"file 'i{n:05d}.jpg'\nduration {max(0.04, (im[k + 1][1] if k + 1 < len(im) else s['fin']) - t):.3f}\n")
            f.write(f"file 'i{im[-1][0]:05d}.jpg'\n")
        # La légende, sur deux lignes au plus, dans une bande sous l'écran.
        mots, lignes = s["legende"].split(" "), [""]
        for m in mots:
            if len(lignes[-1]) + len(m) > 108: lignes.append("")
            lignes[-1] = (lignes[-1] + " " + m).strip()
        open(f"{D}/l{i}.txt", "w").write("\n".join(lignes[:2]))
        sortie, tmp = f"{D}/s{i:02d}.mp4", f"{D}/s{i:02d}.tmp.mp4"
        filtre = (f"fps=30,scale=1280:800:force_original_aspect_ratio=decrease:flags=lanczos,pad=1280:800:(ow-iw)/2:0:color=0x1B1B1B,pad=1280:872:0:0:color=0x111111,"
                  f"drawtext=fontfile={POLICE}:textfile={D}/l{i}.txt:fontcolor=0xFFFFFF:fontsize=18:line_spacing=7:x=22:y=814,format=yuv420p")
        if subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", f"{D}/c{i}.txt", "-vf", filtre, "-c:v", "libx264", "-crf", "22", "-preset", "veryfast", "-an", tmp]).returncode: sys.exit(f"scène {i} : ffmpeg a échoué")
        os.replace(tmp, sortie); liste.append(sortie); print(f"scène {i + 1:2d} : {s['fin'] - s['debut']:5.1f} s, {len(im):3d} images")
    open(f"{D}/liste.txt", "w").write("".join(f"file '{os.path.basename(x)}'\n" for x in liste))
    final = os.path.join(S, "phase-3-demonstration.mp4"); tmp = final.replace(".mp4", ".tmp.mp4")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", f"{D}/liste.txt", "-c", "copy", "-movflags", "+faststart", tmp], check=True); os.replace(tmp, final)
    print(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration,size", "-of", "csv=p=0", final], capture_output=True, text=True).stdout.strip())
    sys.exit(1 if rates else 0)

asyncio.run(main())
