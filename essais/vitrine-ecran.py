#!/usr/bin/env python3
"""Parcours à l'écran du site public (phase 2), dans Chrome, contre le moteur local (essais/lancer.sh avec GARDER=1).

    python3 essais/vitrine-ecran.py [dossier des captures]

Ce n'est pas un vrai téléphone : c'est Chrome qui se fait passer pour un cellulaire de 390 points de large (écran tactile simulé).
Ce qui est vérifié : le parcours complet d'un prospect (accueil, démonstration, forfaits, calcul, trois sites d'exemple et leurs
demandes d'essai, retour, engagements, demande d'aperçu), le parcours d'un partenaire, puis, page par page et à trois largeurs
(390, 768, 1440) : aucun défilement horizontal, aucune erreur de script, contrastes lisibles, zones tactiles assez grandes, clavier.
"""
import asyncio, re, sys, os
from playwright.async_api import async_playwright

BASE = "http://localhost:8787"
SORTIE = sys.argv[1] if len(sys.argv) > 1 else None
PAGES = ["/", "/forfaits", "/exemples/", "/engagements", "/apres-la-mise-en-ligne", "/partenaires", "/contact", "/demo", "/a-propos", "/cybersecurite", "/conditions", "/confidentialite",
         "/site-web-restaurant-rimouski", "/site-web-garage-rimouski", "/exemples/bistro-du-havre", "/exemples/salon-maree", "/exemples/garage-boreal"]
reussis, rates = 0, []


def ok(condition, nom):
    global reussis
    if condition: reussis += 1
    else: rates.append(nom); print("ÉCHEC", nom)


def net(t):
    return re.sub(r"\s+", " ", (t or "").replace("\u00a0", " ").replace("\u202f", " ")).strip()


# Contraste (WCAG) de chaque texte visible, calculé sur la couleur réelle du fond le plus proche.
CONTRASTE = r"""() => { const lum = (c) => { const v = c.map((x) => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const rgb = (s) => { const m = s.match(/[\d.]+/g).map(Number); return m.length > 3 && m[3] === 0 ? null : m.slice(0, 3); }, mauvais = [];
  for (const e of document.querySelectorAll('body *')) { if (e.closest('iframe,svg,.sa-change,[hidden],.piege,.saut,.sr') || !e.offsetParent) continue;
    const direct = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1); if (!direct) continue;
    const st = getComputedStyle(e); if (st.visibility === 'hidden' || +st.opacity < .5) continue; const fg = rgb(st.color); let bg = null, p = e;
    while (p && !bg) { const s = getComputedStyle(p); if (s.backgroundImage !== 'none') { bg = 'image'; break; } bg = rgb(s.backgroundColor); p = p.parentElement; }
    if (bg === 'image') continue; bg = bg || [255, 255, 255]; const a = lum(fg), b = lum(bg), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05), px = parseFloat(st.fontSize), gras = +st.fontWeight >= 700;
    if (r < ((px >= 24 || (px >= 18.66 && gras)) ? 3 : 4.5)) mauvais.push(e.tagName + '.' + e.className + ' « ' + e.textContent.trim().slice(0, 30) + ' » ' + r.toFixed(2)); }
  return mauvais.slice(0, 6); }"""
# Zones tactiles : boutons, champs et liens-boutons d'au moins 40 points de haut (les liens dans une phrase ne comptent pas).
TACTILE = r"""() => [...document.querySelectorAll('a.btn,button,input:not([type=hidden]):not([type=checkbox]):not([type=radio]),select,textarea,summary,.menu a')].filter((e) => e.offsetParent && !e.closest('.piege') && e.getBoundingClientRect().height < 40).map((e) => e.tagName + '.' + e.className + ' « ' + (e.textContent || e.name || '').trim().slice(0, 24) + ' » ' + Math.round(e.getBoundingClientRect().height)).slice(0, 6)"""


async def main():
    async with async_playwright() as pw:
        br = await pw.chromium.launch(executable_path="/usr/bin/google-chrome")
        c = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-CA", timezone_id="America/Toronto")
        p = await c.new_page(); erreurs, envois = [], []
        p.on("console", lambda m: erreurs.append(m.text) if m.type == "error" else None); p.on("pageerror", lambda e: erreurs.append(str(e)))
        p.on("request", lambda r: envois.append((r.method, r.url.replace(BASE, ""), r.post_data or "")) if r.method == "POST" and "/api/v" not in r.url else None)
        n = [0]

        async def photo(nom):
            if SORTIE: n[0] += 1; os.makedirs(SORTIE, exist_ok=True); await p.screenshot(path=f"{SORTIE}/{n[0]:02d}-{nom}.png")
        texte = lambda sel: p.locator(sel).first.inner_text()

        # ── 1 et 2. Le prospect découvre Studio Atlas et comprend l'offre, dès le premier écran
        await p.goto(BASE + "/", wait_until="load")
        une = net(await texte(".une"))
        ok("site web de votre commerce" in net(await texte("h1")), "1 · le titre dit ce que fait Studio Atlas")
        ok("restaurants" in une and "garages" in une and "Rimouski" in une, "2 · pour qui")
        ok("À partir de 30 $" in une and "99 $ de création, ou 0 $" in une, "2 · combien, selon les prix approuvés")
        ok("48 heures" in une and "remboursé" in une, "2 · pourquoi : les changements faits en 48 heures ou le mois remboursé")
        b = await p.locator(".une a.btn-oui").bounding_box()
        ok(b and b["y"] + b["height"] <= 844, "2 · le bouton « Demander mon aperçu gratuit » est dans le premier écran du cellulaire")
        await photo("accueil-premier-ecran")

        # ── 3. Il essaie la démonstration : un texto change un vrai site
        await p.locator(".essai").scroll_into_view_if_needed(); await p.wait_for_selector(".essai-cadre iframe")
        cadre = p.frame_locator(".essai-cadre iframe")
        await cadre.locator("h1").wait_for()
        ok("Bistro du Havre" in await cadre.locator("h1").inner_text(), "3 · la démonstration montre un vrai site d'exemple")
        ok(net(await cadre.locator('[data-demo="prix-entrees-1"]').inner_text()) == "9,50 $", "3 · avant le texto : la chaudrée est à 9,50 $")
        await p.locator(".essai-textos button").first.click()
        await cadre.locator('[data-demo="prix-entrees-1"].sa-change').wait_for(timeout=5000)
        ok(net(await cadre.locator('[data-demo="prix-entrees-1"]').inner_text()) == "10,50 $", "3 · après le texto : le prix a changé dans le site")
        ok("C'est fait" in await texte(".bulle-atlas"), "3 · la réponse de Studio Atlas s'affiche")
        ok(await p.locator(".essai-textos button").first.is_disabled(), "3 · un texto envoyé ne se renvoie pas")
        await photo("demonstration-texto")
        await p.locator('.essai-metiers button[data-metier="salon"]').click(); await cadre.locator("h1.marque").wait_for()
        await p.locator(".essai-textos button").first.click(); await cadre.locator('[data-demo="prix-services-2"].sa-change').wait_for(timeout=5000)
        ok(net(await cadre.locator('[data-demo="prix-services-2"]').inner_text()) == "30 $", "3 · même chose avec le salon : la coupe homme passe à 30 $")
        ok("Salon Marée" in await texte(".essai-pied a"), "3 · le lien sous la démonstration suit le commerce choisi")

        # ── 4. Il consulte les forfaits et les compare sur son cellulaire
        await p.locator(".une a", has_text="Voir les cinq forfaits").click(); await p.wait_for_url("**/forfaits")
        ok("Cinq forfaits" in await texte("h1"), "4 · la page des forfaits s'ouvre")
        vus = await p.eval_on_selector_all(".compare thead th:not(:first-child)", "l => l.filter(e => e.offsetParent).map(e => e.textContent.trim()).filter(Boolean)")
        ok(vus == ["Essentiel", "Rendez-vous"], "4 · sur un cellulaire, deux forfaits côte à côte : " + str(vus))
        await p.select_option("#compare-a", "3"); await p.select_option("#compare-b", "5")
        vus = await p.eval_on_selector_all(".compare thead th:not(:first-child)", "l => l.filter(e => e.offsetParent).map(e => e.textContent.trim()).filter(Boolean)")
        ok(vus == ["Professionnel", "Boutique"], "4 · le visiteur choisit les deux forfaits à comparer")
        await photo("forfaits-comparateur")

        # ── 5. Il compare les coûts : deux calculs vérifiables à la main, puis un troisième
        async def calcul(forfait, options, annuel=False, apercu=False):
            await p.goto(BASE + "/forfaits#calculer", wait_until="load")
            await p.evaluate("(f => { f.reset(); f.dispatchEvent(new Event('change')); })(document.querySelector('#calcul'))")
            await p.check(f'input[name=forfait][value="{forfait}"]')
            for o in options: await p.check(f'input[name="o-{o}"]')
            if apercu: await p.check("input[name=apercu]")
            if annuel: await p.check('input[name=paiement][value=annuel]')
            return [net(await texte(s)) for s in ("#t-depart", "#t-mois", "#t-an", "#t-preuve")]
        r = await calcul("rendez-vous", ["domaine"])
        ok(r[:3] == ["149 $", "49 $", "737 $"] and "149 $ au départ + 12 × 49 $ = 737 $" in r[3], "5 · coiffeuse : 149 $, puis 49 $ par mois, 737 $ la première année " + str(r[:3]))
        r = await calcul("professionnel", ["domaine", "banniere", "reservations"])
        ok(r[:3] == ["248 $", "77 $", "1 172 $"] and "248 $ au départ + 12 × 77 $ = 1 172 $" in r[3], "5 · restaurant : 248 $, puis 77 $ par mois, 1 172 $ la première année " + str(r[:3]))
        mini = net(await texte(".total-mini"))
        ok("248 $" in mini and "77 $" in mini and "1 172 $" in mini, "5 · le résumé qui suit l'écran du cellulaire dit la même chose")
        await photo("forfaits-calcul-restaurant")
        lien = await p.get_attribute("#t-go", "href")
        r = await calcul("professionnel", ["domaine", "banniere", "reservations"], annuel=True)
        ok(r[2] == "853 $" and "10 × 60 $" in r[3], "5 · payé à l'année : 10 mois de forfait, options au mois, installation due : 853 $ " + str(r[:3]))
        r = await calcul("essentiel", ["mention"], apercu=True)
        ok(r[:3] == ["0 $", "35 $", "420 $"], "5 · garage qui garde son aperçu : rien au départ, 35 $ par mois, 420 $ " + str(r[:3]))
        r = await calcul("essentiel", ["courriel"])
        ok(await p.is_checked('input[name="o-domaine"]') and r[1] == "37 $", "5 · le courriel à votre nom ajoute le domaine clé en main (30 + 3 + 4 = 37 $)")
        r = await calcul("entreprise", [])
        ok(await p.is_disabled('input[name="o-anglais"]') and "Compris" in await texte('[data-etat="anglais"]'), "5 · la version anglaise est déjà comprise dans le forfait Entreprise")
        r = await calcul("rendez-vous", ["anglais"])
        ok(r[:3] == ["223,50 $", "67,50 $", "1 033,50 $"], "5 · version anglaise : 50 % de plus sur la création et sur le forfait " + str(r[:3]))
        # Le bouton de sélection mène à une vraie demande, avec le calcul rappelé
        await p.goto(BASE + lien, wait_until="load")
        rappel = net(await texte("#rappel"))
        ok("forfait Professionnel" in rappel and "248 $ à la signature" in rappel and "77 $ par mois" in rappel and "1 172 $" in rappel, "5 · la sélection suit jusqu'à la demande : " + rappel[:80])
        ok("Professionnel" in await p.input_value("textarea[name=message]") and await p.input_value("input[name=sujet]") == "forfait", "5 · le message est préparé avec le forfait choisi")
        await photo("demande-avec-forfait")

        # ── 6. Salon Marée : d'un style à la demande de rendez-vous d'essai
        await p.goto(BASE + "/exemples/", wait_until="load")
        ok("inventés" in await texte(".chapo") and await p.locator(".vitrine").count() == 3, "6 · la galerie annonce trois commerces inventés")
        await photo("galerie")
        avant = len(envois)
        await p.locator("a.btn", has_text="Ouvrir le site du Salon Marée").click(); await p.wait_for_url("**/exemples/salon-maree")
        ok("Démonstration" in await texte(".sa-demo") and "Commerce inventé" in await texte(".sa-demo"), "6 · le site s'annonce comme une démonstration")
        await photo("salon-accueil")
        await p.locator(".style").nth(2).click()
        ok(net(await texte("#choix")).startswith("Ondulations blondes") and "110 $" in await texte("#choix") and "2 h" in await texte("#choix"), "6 · un style choisi montre son service, son prix et sa durée")
        await photo("salon-style-choisi")
        await p.locator("#choix a").click(); await p.wait_for_timeout(600)
        ok(await p.input_value("select[name=service]") == "Mèches et balayage", "6 · le service est déjà choisi dans la demande")
        await p.locator("#rdv button[type=submit]").click()
        ok("au moins un jour" in await texte("#erreur"), "6 · état d'erreur : il manque les jours")
        await p.locator("#jours label", has_text="Jeudi").click(); await p.locator("#jours label", has_text="Samedi").click(); await p.locator(".puces label", has_text="L'après-midi").click()
        await p.fill("#rdv input[name=nom]", "Julie Essai"); await p.fill("#rdv input[name=tel]", "418 555"); await p.locator("#rdv button[type=submit]").click()
        ok("10 chiffres" in await texte("#erreur"), "6 · état d'erreur : numéro de téléphone incomplet")
        await p.fill("#rdv input[name=tel]", "418 555-0100"); await p.locator("#rdv button[type=submit]").click()
        merci = net(await texte("#merci"))
        ok("Demande d'essai notée" in merci and "Mèches et balayage (110 $, 2 h)" in merci and "jeudi, samedi, l'après-midi" in merci and "Rien n'a été envoyé" in merci, "6 · confirmation de la demande d'essai du salon")
        await photo("salon-confirmation")

        # ── 7. Bistro du Havre : chercher un plat, voir son prix, vérifier l'horaire, réserver
        await p.goto(BASE + "/exemples/bistro-du-havre", wait_until="load")
        await photo("bistro-accueil")
        await p.fill("#q", "moules")
        ok(net(await texte("#compte")) == "1 plat trouvé" and await p.locator(".plat:visible").count() == 1 and "22 $" in await texte(".plat:visible"), "7 · chercher « moules » : un plat, à 22 $")
        await photo("bistro-recherche")
        await p.fill("#q", "zzz"); ok("Aucun plat ne correspond" in await texte("#rien"), "7 · état vide : aucun plat trouvé")
        await p.fill("#q", ""); ok(await p.locator(".plat:visible").count() >= 15, "7 · la carte complète revient")
        await p.locator(".plat-v").first.click(); await p.wait_for_timeout(400)
        ok(await p.locator(".plat-g:visible img").count() == 1, "7 · toucher un plat montre sa photo")
        ok(await p.locator("#horaire tr.auj").count() == 1 and re.search(r"Ouvert|Fermé", await texte("#etat")) is not None, "7 · l'horaire marque aujourd'hui et dit si c'est ouvert")
        await p.fill("#resa input[name=date]", "2027-03-01")  # un lundi : le bistro est fermé
        await p.locator("#resa button[type=submit]").click()
        ok("fermé le lundi" in await texte("#erreur"), "7 · état d'erreur : réserver un jour de fermeture")
        await p.fill("#resa input[name=date]", "2027-03-05"); await p.select_option("#resa select[name=heure]", "19 h")
        await p.locator('.nb button[data-pas="1"]').click(); await p.locator('.nb button[data-pas="1"]').click()
        await p.fill("#resa input[name=nom]", "Marc Essai"); await p.fill("#resa input[name=tel]", "418 555-0101"); await p.locator("#resa button[type=submit]").click()
        billet = net(await texte("#billet"))
        ok("vendredi 5 mars, 19 h" in billet and "4 personnes" in billet and "Rien n'a été envoyé" in billet, "7 · réservation d'essai : " + billet[:70])
        await photo("bistro-reservation")

        # ── 8. Garage Boréal : du problème à la demande
        await p.goto(BASE + "/exemples/garage-boreal", wait_until="load")
        await photo("garage-accueil")
        await p.locator(".panne", has_text="Ça grince quand je freine").click()
        rep = net(await texte("#reponse"))
        ok("FREINS" in rep.upper() and "dès 189 $" in rep and "1 h 30" in rep, "8 · un problème mène au service, à son prix et à sa durée")
        await photo("garage-probleme")
        await p.locator("#r-go").click(); await p.wait_for_timeout(600)
        ok(await p.input_value("#bon select[name=service]") == "Freins", "8 · le service est choisi dans la demande")
        await p.locator("#bon button[type=submit]").click(); ok("marque et le modèle" in await texte("#erreur"), "8 · état d'erreur : véhicule manquant")
        await p.fill("#bon input[name=marque]", "Toyota"); await p.fill("#bon input[name=modele]", "RAV4"); await p.fill("#bon input[name=annee]", "2018"); await p.fill("#bon input[name=km]", "140 000")
        await p.fill("#bon textarea[name=probleme]", "Un grincement à l'avant quand je freine, depuis une semaine."); await p.locator(".radio label", has_text="Oui").click()
        await p.fill("#bon input[name=nom]", "Luc Essai"); await p.fill("#bon input[name=tel]", "418 555-0102"); await p.locator("#bon button[type=submit]").click()
        fiche = net(await texte("#fiche"))
        ok("Toyota RAV4 2018, 140 000 km" in fiche and "Freins (dès 189 $, 1 h 30)" in fiche and "grincement" in fiche and "Rien n'a été envoyé" in fiche, "8 · demande d'essai du garage, avec le véhicule et le problème")
        await photo("garage-demande")
        ok(len(envois) == avant, "6 à 8 · les trois demandes d'essai n'ont rien envoyé au serveur (%d envoi)" % (len(envois) - avant))

        # ── 9. Il revient facilement vers Studio Atlas
        await p.locator(".sa-demo a", has_text="Retour aux exemples").click(); await p.wait_for_url("**/exemples/")
        ok("Trois sites à essayer" in await texte("h1"), "9 · le bandeau ramène à la galerie de Studio Atlas")

        # ── 10 et 11. Engagements, puis la vie après la mise en ligne (par le menu du cellulaire)
        await p.locator(".menu-b").click(); ok(await p.locator("#menu.ouvert").count() == 1, "10 · le menu du cellulaire s'ouvre")
        await p.locator("#menu a", has_text="Engagements").click(); await p.wait_for_url("**/engagements")
        eng = net(await texte("main"))
        ok(all(x in eng for x in ["48 heures", "Sauvegardes", "Ce qui est à vous", "Les limites du service", "Si vous partez", "30 jours d'avis", "racheter pour 50 $"]), "10 · la page d'engagements couvre l'entretien, la garantie, la propriété, les limites et le départ")
        await photo("engagements")
        await p.locator("main a", has_text="après la mise en ligne").first.click(); await p.wait_for_url("**/apres-la-mise-en-ligne")
        ok("Le jour de la mise en ligne" in await texte("main") and "Face ID" in await texte("main"), "11 · le fonctionnement après la mise en ligne, avec des exemples concrets")
        await photo("apres-la-mise-en-ligne")

        # ── 12. Il demande un aperçu (environnement d'essai : enregistré dans la console, aucun courriel)
        await p.locator("main a.btn-oui").first.click(); await p.wait_for_url("**/contact*")
        await p.locator("form[data-envoi] button[type=submit]").click()
        ok(await p.evaluate("document.querySelector('form[data-envoi]').checkValidity()") is False and len([e for e in envois if "/api/contact" in e[1]]) == 0, "12 · un formulaire vide ne part pas")
        await p.fill("input[name=nom]", "Prospect d'essai"); await p.fill("input[name=entreprise]", "Casse-croûte d'essai"); await p.fill("input[name=courriel]", "prospect@exemple.test")
        await p.fill("textarea[name=message]", "Parcours d'essai de la phase 2 : un casse-croûte à Rimouski, ouvert l'été."); await p.wait_for_timeout(3200)
        async with p.expect_response("**/api/contact") as rep: await p.locator("form[data-envoi] button[type=submit]").click()
        j = await (await rep.value).json(); retour = net(await texte(".retour"))
        ok(j == {"ok": True, "essai": True} and "Demande d'essai reçue" in retour and "aucun courriel" in retour, "12 · la demande d'aperçu est reçue en essai : " + retour[:60])
        ok("sujet=apercu" in [e for e in envois if "/api/contact" in e[1]][-1][2], "12 · la demande porte son sujet")
        await photo("demande-envoyee")

        # ── Parcours du partenaire
        await p.goto(BASE + "/partenaires", wait_until="load")
        ok("Parlons-en" in await texte("h1") and "aucune commission n'est promise" in net(await texte("main")), "Partenaire · la page explique le cadre, sans commission promise")
        await p.locator("a.btn", has_text="Proposer une collaboration").click()
        await p.fill("input[name=nom]", "Camille Essai"); await p.fill("input[name=entreprise]", "Studio photo d'essai"); await p.select_option("select[name=genre]", "Photographe ou vidéaste")
        await p.fill("input[name=courriel]", "camille@exemple.test"); await p.fill("textarea[name=message]", "Parcours d'essai : je photographie des restaurants du Bas-Saint-Laurent."); await p.wait_for_timeout(3200)
        await photo("partenaire-formulaire")
        async with p.expect_response("**/api/contact") as rep: await p.locator("form[data-envoi] button[type=submit]").click()
        j = await (await rep.value).json(); corps = [e for e in envois if "/api/contact" in e[1]][-1][2]
        ok(j == {"ok": True, "essai": True} and "sujet=partenariat" in corps and "genre=Photographe" in corps and "demande de partenariat" in await texte(".retour"), "Partenaire · la demande de partenariat est reçue en essai, distincte d'une demande de commerçant")
        await photo("partenaire-envoye")
        ok(not erreurs, "aucune erreur de script pendant les deux parcours : " + str(erreurs[:2]))
        await c.close()

        # ── Clavier (ordinateur) : lien d'évitement, focus visible, menu, Échap
        c = await br.new_context(viewport={"width": 1440, "height": 900}, locale="fr-CA"); p = await c.new_page()
        await p.goto(BASE + "/", wait_until="load"); await p.keyboard.press("Tab")
        ok(await p.evaluate("document.activeElement.className") == "saut" and await p.evaluate("document.activeElement.getBoundingClientRect().left") >= 0, "Clavier · le premier arrêt est « Aller au contenu », visible")
        for _ in range(3): await p.keyboard.press("Tab")
        ok(await p.evaluate("getComputedStyle(document.activeElement).outlineStyle") == "solid", "Clavier · le focus se voit")
        await p.goto(BASE + "/forfaits#calculer", wait_until="load"); await p.focus('input[name=forfait][value="essentiel"]'); await p.keyboard.press("ArrowDown")
        ok(net(await p.locator("#t-mois").inner_text()) == "45 $", "Clavier · le calculateur se pilote aux flèches")
        await c.close()

        # ── Chaque page, à trois largeurs : défilement horizontal, erreurs, contrastes, zones tactiles
        for larg, haut in ((390, 844), (768, 1024), (1440, 900)):
            c = await br.new_context(viewport={"width": larg, "height": haut}, is_mobile=larg < 700, has_touch=larg < 1000, locale="fr-CA", timezone_id="America/Toronto"); p = await c.new_page(); errs = []
            p.on("console", lambda m: errs.append(m.text) if m.type == "error" else None); p.on("pageerror", lambda e: errs.append(str(e)))
            deb, con, tac = [], [], []
            for u in PAGES:
                await p.goto(BASE + u, wait_until="load"); await p.wait_for_timeout(250)
                w = await p.evaluate("document.documentElement.scrollWidth")
                if w > larg: deb.append("%s (%d)" % (u, w))
                for m in await p.evaluate(CONTRASTE): con.append(u + " " + m)
                if larg == 390:
                    for m in await p.evaluate(TACTILE): tac.append(u + " " + m)
            ok(not deb, "%d points · aucun défilement horizontal sur %d pages %s" % (larg, len(PAGES), deb[:3]))
            ok(not errs, "%d points · aucune erreur de script %s" % (larg, errs[:2]))
            ok(not con, "%d points · contrastes lisibles (4,5 pour 1, ou 3 pour 1 en gros caractères) %s" % (larg, con[:4]))
            if larg == 390: ok(not tac, "390 points · zones tactiles d'au moins 40 points %s" % tac[:4])
            await c.close()
        await br.close()
    print("%d vérifications à l'écran réussies, %d ratées%s" % (reussis, len(rates), " : " + " ; ".join(rates) if rates else ""))
    sys.exit(1 if rates else 0)

asyncio.run(main())
