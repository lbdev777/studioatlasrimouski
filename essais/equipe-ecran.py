# Scénario intégré de la phase 1 (M02 à M08), dans Chrome, contre le moteur local : les 16 étapes de la directive,
# avec deux employés, la double vérification, Atlas Monitor, l'éditeur, les versions et la relève.
#   1. essais/lancer.sh avec GARDER=1, puis node essais/commerces-essai.mjs passé à la base locale (voir bureau-ecran.py)
#   2. SORTIE=/un/dossier python3 essais/equipe-ecran.py        → vérifications + captures dans SORTIE/p1/
#      ajouter « film » pour photographier aussi l'écran pendant les scènes (SORTIE/p1/film/), à monter avec essais/equipe-film.py
import asyncio, sys, os, re, time
from playwright.async_api import async_playwright
import os; os.chdir(os.environ.get("SORTIE", "/tmp")); os.makedirs("p1/film", exist_ok=True)
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from equipe_lib import *
FILM = "film" in sys.argv; LENT = 900 if FILM else 0
ok = 0; rates = []
# Pour le film : qui est à l'écran, de quand à quand, et la légende de la scène. Pendant une scène, l'écran de cette personne
# est photographié une dizaine de fois par seconde, avec l'heure de chaque image ; le montage se fait après (equipe_film.py).
scenes = []; pages = {}; images = []; T0 = {}
async def scene(acteur, legende=""):
    if FILM and scenes and scenes[-1][2] is None: await asyncio.sleep(2.4)   # la dernière image de la scène reste à l'écran, le temps de la lire
    t = time.time()
    if scenes and scenes[-1][2] is None: scenes[-1][2] = t
    if acteur: scenes.append([acteur, t, None, legende])
async def filmer():
    while True:
        s = scenes[-1] if scenes else None; pg = pages.get(s[0]) if s and s[2] is None else None
        if pg:
            n = len(images); t = time.time()
            try: await pg.screenshot(path=f"p1/film/i{n:05d}.jpg", type="jpeg", quality=90, timeout=1500); images.append([n, t, len(scenes) - 1])
            except Exception: pass
        await asyncio.sleep(0.07)
def vrai(cond, quoi):
    global ok
    if cond: ok += 1; print("ok :", quoi)
    else: rates.append(quoi); print("ÉCHEC :", quoi)
async def pause(pg, ms=0): await pg.wait_for_timeout(ms + LENT)
async def photo(pg, nom): await pg.screenshot(path=f"p1/{nom}.png")
async def texte(pg, sel): return (await pg.inner_text(sel)).replace("\u00a0", " ").replace("\u202f", " ")
async def attendre_texte(pg, sel, motif, t=8000):
    await pg.wait_for_function("([s, m]) => { const e = document.querySelector(s); return !!e && new RegExp(m).test(e.textContent.replace(/[\\u00a0\\u202f]/g, ' ')); }", arg=[sel, motif], timeout=t)
async def rafraichir(pg): await pg.evaluate("() => window.dispatchEvent(new Event('focus'))"); await pg.wait_for_timeout(900)

async def creer_employe(adm, nom, identifiant, droits, sites, service=False):
    await adm.goto(BASE + "/admin/equipe"); await adm.fill('input[name=nom]', nom); await adm.fill('input[name=identifiant]', identifiant); await pause(adm, 200)
    await adm.click('form[action="/admin/equipe/nouveau"] button'); await adm.wait_for_selector("text=Code d’activation de")
    code = re.sub(r"\D", "", await adm.inner_text("section.card p strong, section.card .code, section.card"))[:8] if False else re.search(r"(\d{4}) (\d{4})", await adm.inner_text("main")).group(0).replace(" ", "")
    if nom == "Nadia": await photo(adm, "02-code-activation")
    await adm.click("text=Continuer"); await adm.wait_for_selector("text=Sites assignés")
    for d in droits: await adm.check(f'input[name="d_{d}"]')
    for s in sites: await adm.check(f'input[name="s_{s}"]')
    if service:
        for j in ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"]: await adm.fill(f'input[name="o_{j}"]', "00:00"); await adm.fill(f'input[name="f_{j}"]', "23:59")
    if nom == "Nadia": await pause(adm, 300); await adm.screenshot(path="p1/03-droits-et-sites.png", full_page=True)
    await adm.click('form[action^="/admin/equipe/"] button:has-text("Enregistrer")'); await adm.wait_for_load_state()
    return code
async def activer(ctx, nom, identifiant, code, mdp):
    pg = await ctx.new_page(); pages[nom.lower()] = pg; await pg.goto(BASE + "/employee")
    vrai(pg.url.endswith("/employee/connexion"), f"{nom} : sans session, le bureau renvoie à la connexion")
    await pg.click("text=activer mon compte"); await pg.fill("input[name=identifiant]", identifiant); await pg.fill("input[name=activation]", code); await pg.fill("input[name=mdp]", mdp); await pause(pg, 200)
    if nom == "Nadia": await photo(pg, "04-activation")
    await pg.click("button[type=submit]"); await pg.wait_for_selector(".cle")
    cle = (await pg.inner_text(".cle")).replace(" ", "")
    if nom == "Nadia": await photo(pg, "05-double-verification")
    await pg.fill("input[name=code]", totp(cle)); await pause(pg, 200); await pg.click("button[type=submit]"); await pg.wait_for_url("**/employee")
    return pg, cle

async def main():
    os.makedirs("p1/film", exist_ok=True)
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        taille = {"width": 1440, "height": 900}
        film = {}
        cp = await br.new_context(viewport=taille, locale="fr-CA", **film); adm = await proprio(cp); pages["adm"] = adm
        camera = asyncio.create_task(filmer()) if FILM else None
        erreurs = []
        def ecouter(pg, qui):
            pg.on("console", lambda m: erreurs.append(f"{qui} console: {m.text[:200]}") if m.type == "error" and "401" not in m.text and "403" not in m.text and "409" not in m.text and "404" not in m.text else None)
            pg.on("pageerror", lambda e: erreurs.append(f"{qui} page: {str(e)[:300]}"))
        ecouter(adm, "proprio")
        await pret(adm, 6)
        bistro, cafe, salon, garage, ebeniste = [await site_id(adm, n) for n in ["Bistro du Havre", "Café Banquise", "Salon Marée", "Garage Boréal", "Ébénisterie de l'Estran"]]
        vrai(all([bistro, cafe, salon, garage, ebeniste]), "le propriétaire voit tous les commerces d'essai")
        vrai("Jamais vérifié" in await texte(adm, f'.case[data-id="{bistro}"] .veille'), "M03 · un site jamais contrôlé le dit, il n'est pas présenté comme étant en bon état")
        await photo(adm, "01-bureau-proprietaire-avant-controle")

        # ---- 1 et 2 : le propriétaire crée deux comptes, avec des commerces et des droits différents ----
        await scene("adm", "1. Le propriétaire crée les comptes : droits et commerces assignés à chacun")
        N = str(int(time.time()) % 100000)
        code_n = await creer_employe(adm, "Nadia", "nadia." + N, ["brouillon", "modifier", "publier", "restaurer"], [bistro, cafe, ebeniste])
        code_m = await creer_employe(adm, "Marc", "marc." + N, ["brouillon", "modifier", "publier"], [bistro, salon], service=True)
        code_l = await creer_employe(adm, "Lise", "lise." + N, [], [bistro, garage])
        vrai(len(code_n) == 8 and len(code_m) == 8 and code_n != code_m, "M02 · chaque compte reçoit son propre code d'activation à 8 chiffres")

        # ---- 3 et 4 : chaque employé active son compte, se connecte avec son second facteur et arrive au bureau ----
        cn = await br.new_context(viewport=taille, locale="fr-CA", **film); cm = await br.new_context(viewport=taille, locale="fr-CA", **film); cl = await br.new_context(viewport=taille, locale="fr-CA")
        await scene("nadia", "2. Nadia active son compte : son mot de passe, puis sa double vérification")
        nadia, cle_n = await activer(cn, "Nadia", "nadia." + N, code_n, "Estran-fleuve-bleu"); ecouter(nadia, "nadia"); await pret(nadia, 2); await pause(nadia, 600)
        await scene(None)
        marc, cle_m = await activer(cm, "Marc", "marc." + N, code_m, "Bic-rocher-gris"); ecouter(marc, "marc")
        lise, cle_l = await activer(cl, "Lise", "lise." + N, code_l, "Metis-jardin-vert"); ecouter(lise, "lise")
        await pret(nadia, 2); await pret(marc, 2); await pret(lise, 2)
        noms = lambda pg: pg.evaluate("() => [...document.querySelectorAll('.case h3')].map((h) => h.textContent).sort()")
        vn, vm, vl = await noms(nadia), await noms(marc), await noms(lise)
        vrai(vn == sorted(["Bistro du Havre", "Café Banquise", "Ébénisterie de l'Estran"]) and vm == sorted(["Bistro du Havre", "Salon Marée"]), f"M02 · deux employés voient des sites différents ({len(vn)} et {len(vm)})")
        vrai("Nadia" in await texte(nadia, "#moi") and "en service" in await texte(marc, "#moi") and "en service" not in await texte(nadia, "#moi"), "M08 · « en service » suit l'horaire inscrit par le propriétaire")
        await photo(nadia, "06-bureau-de-nadia")
        # Déconnexion, puis reconnexion avec mot de passe + code : le code de l'activation ne ressert pas.
        await scene("nadia", "3. Connexion avec le second facteur. Elle ne voit que ses trois commerces")
        await nadia.click("text=Fermer ma session"); await nadia.wait_for_url("**/employee/connexion")
        await nadia.fill("input[name=identifiant]", "nadia." + N); await nadia.fill("input[name=mdp]", "Estran-fleuve-bleu"); await nadia.fill("input[name=code]", "000000"); await nadia.click("button[type=submit]")
        vrai(await nadia.locator(".erreur").count() == 1, "M02 · bon mot de passe mais mauvais code à 6 chiffres : refusé")
        await nadia.fill("input[name=identifiant]", "nadia." + N); await nadia.fill("input[name=mdp]", "Estran-fleuve-bleu"); await nadia.fill("input[name=code]", totp(cle_n, 1)); await pause(nadia, 200)
        await photo(nadia, "07-connexion-second-facteur")
        await nadia.click("button[type=submit]"); await nadia.wait_for_url("**/employee"); await pret(nadia, 2)
        vrai(True, "M02 · connexion avec mot de passe et double vérification")
        await pause(nadia, 900); await scene(None)
        # Atlas Console et sites non assignés : refusés.
        r = await nadia.request.get(BASE + "/admin/equipe"); vrai('name="password"' in await r.text(), "M02 · un employé n'entre pas dans Atlas Console : elle demande le mot de passe du propriétaire")
        r = await nadia.request.get(BASE + f"/employee/sites/{salon}/edition"); r2 = await nadia.request.get(BASE + f"/employee/apercu/{salon}")
        vrai(r.status == 404 and r2.status == 401, "M02 · accès direct à un site non assigné : refusé (données et aperçu)")
        r = await lise.request.post(BASE + f"/employee/sites/{bistro}/brouillon", data={"rev": 0, "c": {"annonce": "x"}}, headers={"origin": BASE}); r2 = await lise.request.post(BASE + f"/employee/sites/{bistro}/publier", data={"rev": 0}, headers={"origin": BASE})
        vrai(r.status == 403 and r2.status == 403, "M02 · un compte en lecture seule ne peut ni modifier ni publier, même en appelant le serveur directement")
        await lise.click(f'.case[data-id="{bistro}"] .ouvrir'); await pause(lise, 1200)
        vrai(await lise.locator('[data-panneau="edition"]').is_hidden(), "M02 · le compte en lecture seule n'a pas le bouton Modifier")
        await lise.keyboard.press("Escape")
        # Le propriétaire filtre par employé.
        await scene("adm", "4. Le propriétaire voit tout, et filtre le bureau par employé")
        await adm.goto(BASE + "/employee"); await pret(adm, 4)
        await adm.select_option("#employe", label=await adm.evaluate("() => [...document.querySelectorAll('#employe option')].find((o) => o.textContent.startsWith('Marc')).textContent")); await pause(adm, 500)
        vrai(await adm.evaluate("() => [...document.querySelectorAll('.case:not([hidden]) h3')].map((h) => h.textContent).sort().join('|')") == "Bistro du Havre|Salon Marée", "M02 · le propriétaire filtre le bureau par employé")
        await photo(adm, "08-proprietaire-filtre-par-employe")
        await adm.select_option("#employe", "")

        # ---- 5 : Atlas Monitor détecte seul un problème ----
        await pause(adm, 700); await scene(None)
        await cron(adm, 20); await rafraichir(nadia)
        vrai("Vérifié" in await texte(nadia, f'.case[data-id="{bistro}"] .veille') and await nadia.locator(f'.case[data-id="{bistro}"] .bande.signal').count() == 0, "M03 · après la ronde automatique, le site est vérifié et sans alerte")
        # Cause réelle : le propriétaire retire le formulaire de rendez-vous dans la console. La section « rdv » disparaît ; le bouton « Réserver » y mène toujours.
        await scene("adm", "5. Cause réelle : le formulaire de rendez-vous est retiré du site. Le bouton Réserver y mène encore")
        await adm.goto(BASE + f"/admin/sites/{bistro}"); await adm.uncheck('input[name="form_rdv"]'); await pause(adm, 300)
        await adm.click('button:has-text("Enregistrer")'); await adm.wait_for_load_state()
        await scene("nadia", "6. Atlas Monitor détecte seul le lien brisé. L'alerte ouvre la page sur le bouton fautif")
        await rafraichir(nadia)
        vrai("à revérifier" in await texte(nadia, f'.case[data-id="{bistro}"] .veille'), "M03 · site modifié depuis son contrôle : il n'est plus présenté comme vérifié")
        await cron(adm); await rafraichir(nadia)
        await nadia.wait_for_selector(f'.case[data-id="{bistro}"] .bande.signal')
        vrai("Réserver" in await texte(nadia, f'.case[data-id="{bistro}"] .bande.signal'), "M03 · la ronde automatique d'Atlas Monitor a détecté le bouton « Réserver » brisé (aucune alerte créée à la main)")
        await nadia.locator(f'.case[data-id="{bistro}"]').scroll_into_view_if_needed(); await pause(nadia, 600); await photo(nadia, "09-alerte-sur-le-bureau")
        await nadia.click("#f-dossiers"); await pause(nadia, 400)
        vrai(await nadia.evaluate("() => [...document.querySelectorAll('.case:not([hidden]) h3')].map((h) => h.textContent).join('|')") == "Bistro du Havre", "M03 · le filtre « Dossiers ouverts » ne garde que le commerce touché")
        await nadia.click("#f-dossiers")

        # ---- 6 et 7 : l'employée ouvre l'alerte et arrive sur l'élément fautif, mis en évidence ----
        await nadia.click(f'.case[data-id="{bistro}"] .bande.signal'); await nadia.wait_for_selector(".dossier.alerte-ouverte")
        cadre = nadia.frame_locator(f'.case[data-id="{bistro}"] iframe')
        await cadre.locator("a.atlas-fautif").wait_for(timeout=8000)
        vrai((await cadre.locator("a.atlas-fautif").inner_text()).strip() == "Réserver" and await cadre.locator("a.atlas-fautif").get_attribute("href") == "#rdv", "M03 · cliquer l'alerte ouvre la page et met en évidence le bouton fautif")
        d = await texte(nadia, ".dossier.alerte-ouverte")
        vrai(all(x in d for x in ["Accueil", "« Réserver » mène à #rdv", "Détecté", "Ouvert, personne ne s’en occupe", "Atlas Monitor"]), "M03 · l'alerte donne la page, l'élément, le diagnostic, l'heure de détection et l'état de l'intervention")
        await pause(nadia, 500); await photo(nadia, "10-alerte-ouverte-element-fautif")

        # ---- M04 : prise en charge, mauvaise correction (l'incident reste ouvert) ----
        await scene("nadia", "7. Prise en charge, puis une mauvaise correction : le contrôle échoue, l'incident reste ouvert")
        await nadia.click('[data-p="prendre"]'); await attendre_texte(nadia, ".dossier.alerte-ouverte", "Pris en charge par Nadia")
        await nadia.click('[data-p="corriger"]'); await attendre_texte(nadia, ".p-msg.ko", "Choisissez d’abord")
        vrai(await nadia.locator(".brouillon").count() == 0, "M04 · sans destination choisie, aucune correction n'est préparée")
        await nadia.select_option('[data-c="lien"]', "autre"); await nadia.fill('[data-c="autre"]', "#reservations"); await pause(nadia, 300)
        await nadia.click('[data-p="corriger"]'); await nadia.wait_for_selector(".brouillon")
        vrai("#reservations, une section qui n’existe pas" in await texte(nadia, "#p-brouillon"), "M04 · l'aperçu du brouillon prévient que la mauvaise correction laisse le lien brisé")
        await pause(nadia, 400); await photo(nadia, "11-mauvaise-correction-brouillon")
        await nadia.click('[data-p="publier"]'); await attendre_texte(nadia, ".p-msg", "Publié")
        vrai("1 problème détecté" in await texte(nadia, "#p-brouillon") and await nadia.locator(".dossier.alerte-ouverte").count() == 1, "M04 · mauvaise correction publiée : le contrôle échoue, l'incident reste ouvert")
        vrai("Contrôle échoué" in await texte(nadia, ".dossier.alerte-ouverte"), "M04 · le contrôle échoué est inscrit à l'historique")
        await pause(nadia, 400); await photo(nadia, "12-incident-toujours-ouvert")

        # ---- 8 à 11 : correction dans l'éditeur, aperçu, publication en préproduction, fermeture par Atlas Monitor ----
        await scene("nadia", "8. Bonne correction : aperçu du brouillon, publication, et Atlas Monitor ferme l'incident")
        await nadia.select_option('[data-c="lien"]', "#joindre"); await pause(nadia, 300); await nadia.click('[data-p="corriger"]'); await attendre_texte(nadia, "#p-brouillon", "Correction préparée")
        vrai("qui n’existe pas" not in await texte(nadia, ".brouillon"), "M04 · bonne correction : le brouillon ne signale plus de lien brisé")
        await cadre.locator('a[href="#joindre"]:has-text("Réserver")').wait_for(timeout=8000)
        vrai(True, "M04 · l'aperçu du brouillon montre le bouton corrigé avant la publication")
        await nadia.click('.b-diffs summary'); await pause(nadia, 400); await photo(nadia, "13-bonne-correction-apercu")
        await nadia.click('[data-p="publier"]'); await attendre_texte(nadia, ".p-msg", "aucun problème")
        await nadia.wait_for_selector(".dossier.alerte-ouverte", state="detached")
        await nadia.click(".fermes summary"); f = await texte(nadia, ".fermes")
        vrai("Fermé par Atlas Monitor" in f and "Contrôle réussi" in f and "Nadia" in f, "M04 · après la bonne correction, Atlas Monitor ferme l'incident lui-même ; l'historique garde qui a fait quoi")
        await pause(nadia, 500); await photo(nadia, "14-incident-ferme-par-atlas-monitor")
        await rafraichir(nadia)

        # ---- M05 : éditeur visuel (image, prix, trois formats, brouillon intact, version en ligne inchangée) ----
        await scene("nadia", "9. Éditeur visuel : un prix, une photo, trois formats d'écran. Rien n'est en ligne avant la publication")
        await nadia.click('[data-panneau="edition"]'); await nadia.wait_for_selector(".sections")
        await cadre.locator('[data-bloc="services"]').first.click(position={"x": 320, "y": 70}); await nadia.wait_for_selector(".svc")
        vrai(await cadre.locator('[data-bloc="services"].atlas-choisi').count() == 1, "M05 · cliquer une section dans le site ouvre ses champs ; la section reste encadrée")
        await nadia.fill('.svc:nth-child(2) [data-f="p"]', "16,50 $"); await attendre_texte(nadia, "#p-sauve", "Enregistré"); await cadre.locator("text=16,50 $").first.wait_for(timeout=8000)
        await pause(nadia, 300); await photo(nadia, "15-editeur-prix-modifie")
        await nadia.click('[data-p="bloc"][data-bloc=""]'); await nadia.click('[data-p="bloc"][data-bloc="galerie"]'); await nadia.wait_for_selector(".photos")
        await nadia.click('[data-p="photo-changer"][data-i="1"]'); await nadia.wait_for_selector(".mosaique"); await pause(nadia, 700); await photo(nadia, "16-editeur-banque-de-photos")
        await nadia.click('[data-p="photo-prendre"][data-photo="bistro/d-moules.jpg"]'); await attendre_texte(nadia, ".b-diffs summary", "2 changements")
        await cadre.locator('img[src*="d-moules"]').first.wait_for(state="attached", timeout=8000)
        await pause(nadia, 500); await photo(nadia, "17-editeur-image-remplacee")
        for app in ["tablette", "cellulaire", "ordinateur"]:
            await nadia.click(f'[data-appareil="{app}"]'); await pause(nadia, 700)
            vrai(await cadre.locator("text=16,50 $").count() >= 1 and await cadre.locator('img[src*="d-moules"]').count() >= 1 and "2 changements" in await texte(nadia, ".b-diffs summary"), f"M05 · format {app} : le brouillon est intact")
            if app != "ordinateur": await photo(nadia, f"18-editeur-{app}")
        pub = await (await nadia.request.get(BASE + "/apercu/bistro-du-havre")).text()
        vrai("16,50" not in pub and "14,99" in pub and "d-moules" not in pub, "M05 · la version publiée n'a pas changé avant la confirmation")
        await nadia.click('[data-p="vue"][data-vue="ligne"]'); await cadre.locator("text=14,99 $").first.wait_for(timeout=8000)
        vrai(True, "M05 · bascule « En ligne / Brouillon » : la différence se voit dans le site lui-même")
        await nadia.click('[data-p="vue"][data-vue="brouillon"]'); await cadre.locator("text=16,50 $").first.wait_for(timeout=8000)

        # ---- M07 : conflit entre deux employés, publication refusée sans droit, publication, comparaison ----
        await scene("marc", "10. Marc ouvre le même brouillon et y écrit")
        await marc.click(f'.case[data-id="{bistro}"] .ouvrir'); await pause(marc, 900); await marc.click('[data-panneau="edition"]'); await marc.wait_for_selector(".brouillon")
        vrai("Nadia" in await texte(marc, ".b-qui"), "M07 · le deuxième employé voit le brouillon en cours et son auteure")
        await marc.click('[data-p="bloc"][data-bloc="annonce"]'); await marc.fill('[data-k="annonce"]', "Fermé le 25 décembre"); await attendre_texte(marc, "#p-sauve", "Enregistré")
        await pause(marc, 600); await scene("nadia", "11. Nadia écrit au même moment : le conflit est signalé, personne n'écrase l'autre")
        await nadia.click('[data-p="bloc"][data-bloc=""]'); await nadia.click('[data-p="bloc"][data-bloc="annonce"]'); await nadia.fill('[data-k="annonce"]', "Ouvert tous les soirs"); await attendre_texte(nadia, ".p-msg.ko", "Marc a modifié ce brouillon")
        vrai("Fermé le 25 décembre" in await (await nadia.request.get(BASE + f"/employee/apercu/{bistro}?b=1")).text(), "M07 · modification simultanée : la deuxième écriture est refusée, personne n'écrase l'autre en silence")
        await pause(nadia, 400); await photo(nadia, "19-conflit-entre-deux-employes")
        await nadia.click('[data-p="recharger"]'); await attendre_texte(nadia, ".b-diffs summary", "3 changements")
        r = await lise.request.post(BASE + f"/employee/sites/{bistro}/publier", data={"rev": 99}, headers={"origin": BASE}); vrai(r.status == 403, "M07 · publication par un compte non autorisé : refusée")
        await scene("nadia", "12. Publication en préproduction, puis versions : auteure, date, avant et après")
        await nadia.click('[data-p="publier"]'); await attendre_texte(nadia, ".p-msg", "Publié")
        pub = await (await nadia.request.get(BASE + "/apercu/bistro-du-havre")).text()
        vrai("16,50" in pub and "d-moules" in pub and "Fermé le 25 décembre" in pub, "M07 · publication en préproduction : le site public porte le prix, l'image et l'annonce")
        await nadia.click('[data-panneau="versions"]'); await nadia.wait_for_selector(".versions")
        v = await texte(nadia, ".versions li:first-child")
        vrai("Nadia" in v and "Publication" in v and "Prix et services" in v, "M07 · la version garde l'auteure, la date et ce qui a changé")
        await nadia.click(".versions li:first-child > button"); await nadia.wait_for_selector(".detail .diff")
        dd = await texte(nadia, ".detail")
        vrai("14,99 $" in dd and "16,50 $" in dd, "M07 · comparaison avant / après, champ par champ")
        await pause(nadia, 400); await photo(nadia, "20-versions-comparaison")

        # ---- 12 et 13 : restauration d'une version défectueuse, le problème est détecté de nouveau ----
        await scene("nadia", "13. Restauration d'une ancienne version : le contrôle se relance et retrouve le problème")
        lignes = nadia.locator(".versions li > button")
        n = await lignes.count(); cible = -1
        for i in range(n):
            if "Sections libres et liens" in await lignes.nth(i).inner_text(): cible = i   # la plus ancienne publication de lien : l'état d'avant, c'est #rdv brisé... on prend la dernière trouvée
        vrai(cible >= 0, "M07 · l'historique des publications liste les corrections de lien")
        await lignes.nth(cible).click(); await nadia.wait_for_selector(".detail"); await nadia.click('[data-p="voir-version"]'); await cadre.locator('a[href="#rdv"]:has-text("Réserver")').wait_for(timeout=8000)
        vrai(True, "M07 · « Voir le site d'avant ce changement » affiche la version passée dans la fenêtre")
        await nadia.click('[data-p="restaurer"]'); await pause(nadia, 300); await photo(nadia, "21-restauration-confirmation"); await nadia.click('[data-p="restaurer"]'); await attendre_texte(nadia, ".p-msg", "État restauré")
        vrai("1 problème détecté" in await texte(nadia, ".p-msg"), "M04/M07 · la restauration relance le contrôle, qui retrouve le problème")
        await nadia.click('[data-panneau="dossiers"]'); await nadia.wait_for_selector(".dossier.alerte-ouverte")
        vrai("Le problème est revenu" in await texte(nadia, ".dossier.alerte-ouverte"), "M04 · restaurer l'ancienne version défectueuse rouvre l'incident")
        await pause(nadia, 400); await photo(nadia, "22-incident-rouvert-apres-restauration")
        r = await marc.request.post(BASE + f"/employee/sites/{bistro}/restaurer", data={"version": 1}, headers={"origin": BASE}); vrai(r.status == 403, "M07 · restauration par un compte sans ce droit : refusée")

        # ---- 14 à 16 : relève. Nadia note, le propriétaire confie à Marc, Marc termine, le propriétaire relit ----
        await scene("nadia", "14. Relève : note, priorité et échéance")
        await nadia.fill('[data-c="note"]', "Le client veut garder le bouton Réserver. Le renvoyer vers Nous joindre, pas vers le menu. Formulaire de rendez-vous retiré à sa demande.")
        await nadia.select_option('[data-c="priorite"]', "haute"); await nadia.fill('[data-c="echeance"]', time.strftime("%Y-%m-%dT%H:%M", time.localtime(time.time() + 4 * 3600))); await pause(nadia, 300)
        await nadia.click('[data-p="noter"]'); await attendre_texte(nadia, ".p-msg", "Relève enregistrée")
        await pause(nadia, 400); await photo(nadia, "23-note-de-releve")
        r = await nadia.request.post(BASE + f"/employee/dossiers/alerte/{await nadia.get_attribute('.dossier.alerte-ouverte', 'data-id')}", data={"action": "confier", "employe": 2}, headers={"origin": BASE}); vrai(r.status == 400, "M08 · un employé ne réaffecte pas un dossier lui-même")
        await pause(nadia, 600); await scene("adm", "15. Le propriétaire confie le dossier à Marc depuis la console")
        await adm.goto(BASE + "/admin/equipe"); await adm.wait_for_selector("#dossiers")
        vrai("Bistro du Havre" in await texte(adm, "#dossiers"), "M08 · Atlas Console liste le dossier ouvert")
        ligne = adm.locator('#dossiers tr:has-text("Bistro du Havre")')
        await ligne.locator("select[name=employe]").select_option(label="Marc"); await pause(adm, 300); await adm.screenshot(path="p1/24-console-reaffectation.png", full_page=True)
        await ligne.locator("button").click(); await adm.wait_for_load_state()
        await pause(adm, 600); await scene("marc", "16. Marc reprend le dossier avec la note et l'historique, corrige, publie : incident fermé")
        await marc.keyboard.press("Escape"); await marc.keyboard.press("Escape"); await rafraichir(marc)
        await marc.wait_for_selector(f'.case[data-id="{bistro}"] .bande.signal')
        vrai("confié à Marc" in await texte(marc, f'.case[data-id="{bistro}"] .bande.signal'), "M08 · le dossier réaffecté apparaît sur le bureau du deuxième employé")
        await marc.click(f'.case[data-id="{bistro}"] .bande.signal'); await marc.wait_for_selector(".dossier.alerte-ouverte")
        d = await texte(marc, ".dossier.alerte-ouverte")
        vrai("Le renvoyer vers Nous joindre" in await marc.input_value('[data-c="note"]') and "Haute" in d and "Dossier confié à Marc" in d and "Nadia" in d, "M08 · Marc trouve la note de relève, la priorité, l'échéance et tout l'historique")
        await pause(marc, 500); await photo(marc, "25-marc-reprend-le-dossier")
        await marc.select_option('[data-c="lien"]', "#joindre"); await marc.click('[data-p="corriger"]'); await marc.wait_for_selector(".brouillon"); await marc.click('[data-p="publier"]'); await attendre_texte(marc, ".p-msg", "aucun problème")
        await marc.wait_for_selector(".dossier.alerte-ouverte", state="detached"); await marc.click(".fermes summary")
        f = await texte(marc, ".fermes")
        vrai("Fermé par Atlas Monitor" in f and "Marc" in f and "Nadia" in f and "Propriétaire" in f, "M08 · Marc termine l'intervention ; notes, échéance, changements et historique sont conservés")
        await pause(marc, 500); await photo(marc, "26-marc-termine-incident-ferme")
        await pause(marc, 900); await scene("adm", "17. Le propriétaire relit tout l'historique")
        await adm.goto(BASE + "/admin/equipe"); h = await texte(adm, "main")
        vrai(all(x in h for x in ["Dossier confié à Marc", "Publication : Sections libres et liens", "Restauration", "Connexion avec double vérification"]), "M08 · le propriétaire relit l'historique complet dans Atlas Console")
        await adm.evaluate("() => document.querySelector('section.card:last-of-type').scrollIntoView()"); await pause(adm, 300); await photo(adm, "27-console-historique")

        # ---- M06 : page sur mesure ----
        await pause(adm, 1200); await scene("nadia", "18. Page sur mesure : un champ relié à un élément réel de la page")
        await nadia.keyboard.press("Escape"); await nadia.keyboard.press("Escape"); await rafraichir(nadia)
        await nadia.click(f'.case[data-id="{ebeniste}"] .ouvrir'); await pause(nadia, 1000); await nadia.click('[data-panneau="edition"]'); await nadia.wait_for_selector('[data-cle="delai"]')
        ce = nadia.frame_locator(f'.case[data-id="{ebeniste}"] iframe')
        await ce.locator('[data-champ="delai"]').click(); await pause(nadia, 300)
        vrai(await nadia.evaluate("() => document.activeElement.dataset.cle") == "delai", "M06 · cliquer un élément de la page sur mesure mène à son champ")
        delai = f"{int(N) % 9 + 3} à 14 semaines"
        await nadia.fill('[data-cle="delai"]', delai); await attendre_texte(nadia, "#p-sauve", "Enregistré"); await ce.locator(f"text={delai}").first.wait_for(timeout=8000)
        await pause(nadia, 400); await photo(nadia, "28-page-sur-mesure-champ")
        await nadia.click('[data-p="publier"]'); await attendre_texte(nadia, ".p-msg", "Publié")
        pub = await (await nadia.request.get(BASE + "/apercu/ebenisterie-estran")).text()
        vrai(delai in pub, "M06 · page sur mesure : après rechargement, la page publique porte le changement")
        vrai("demande une intervention technique" in await texte(nadia, "#p-corps"), "M06 · ce qui ne se modifie pas d'ici est dit clairement")

        await pause(nadia, 900); await scene(None)
        # ---- M02 : révocation effective ----
        await adm.goto(BASE + "/admin/equipe"); await adm.click("a:has-text('Lise')"); await adm.click('button:has-text("Fermer ses sessions")'); await adm.wait_for_load_state()
        r = await lise.request.get(BASE + "/employee/etat"); vrai(r.status == 401, "M02 · le propriétaire ferme les sessions d'un compte : l'accès tombe tout de suite")
        await rafraichir(lise); await lise.wait_for_url("**/employee/connexion", timeout=8000)
        vrai(True, "M02 · le bureau de la personne révoquée retourne à la connexion")
        await adm.goto(BASE + "/admin/equipe"); await adm.screenshot(path="p1/29-console-equipe.png", full_page=True)

        vrai(not erreurs, "aucune erreur JavaScript pendant tout le scénario" + ("" if not erreurs else " : " + " | ".join(erreurs[:4])))
        if camera: camera.cancel()
        for c in (cp, cn, cm, cl): await c.close()
        if FILM:
            import json
            json.dump({"scenes": [{"debut": d, "fin": f, "legende": l} for a, d, f, l in scenes], "images": images}, open("p1/film/scenes.json", "w"), ensure_ascii=False)
        await br.close()
    print(f"\n{ok} vérifications réussies, {len(rates)} ratées" + (" : " + " | ".join(rates) if rates else ""))
    sys.exit(1 if rates else 0)
asyncio.run(main())
