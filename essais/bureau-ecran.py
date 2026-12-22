# Parcours complet du bureau (/employee) dans un vrai Chrome, contre le moteur local. Chaque ligne « ok » est une
# vérification réelle : accès, aperçus isolés, recherche, filtres, taille, clavier, agrandissement, historique du
# navigateur, actualisation après un changement, alerte technique, cellulaire.
#   1. essais/lancer.sh avec GARDER=1 (ou wrangler dev --env preprod --port 8787 sur une base locale neuve)
#   2. node essais/commerces-essai.mjs > semis.sql, puis wrangler d1 execute atlas-preprod --env preprod --local --file semis.sql
#   3. python3 essais/bureau-ecran.py     (demande : pip install playwright, et Google Chrome sur le poste)
# La banque de photos vit dans le stockage de Cloudflare, pas sur le poste : sans copie locale, les sites s'affichent
# sans leurs photos, ce qui ne change rien aux vérifications.
import asyncio, re, sys, json, random, os
JETON = f'Essai {random.randint(1000, 9999)}'
from playwright.async_api import async_playwright
BASE = "http://localhost:8787"
MDP = re.search(r"^ADMIN_PASSWORD=(.+)$", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".dev.vars")).read(), re.M).group(1)
ok = 0
def vrai(cond, quoi):
    global ok
    assert cond, "ÉCHEC : " + quoi
    ok += 1; print("ok :", quoi)
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(channel="chrome")
        c = await br.new_context(viewport={"width": 1440, "height": 900}); pg = await c.new_page()
        erreurs = []
        pg.on("console", lambda m: erreurs.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: erreurs.append(str(e)))
        # --- accès protégé ---
        r = await pg.goto(BASE + "/employee"); vrai(pg.url.endswith("/employee/connexion") and await pg.locator("input[name=code]").count() == 1, "sans session, /employee mène à la connexion de l'équipe (mot de passe et code)")
        await pg.click("text=Propriétaire du studio"); vrai(await pg.locator("input[name=password]").count() == 1, "le propriétaire passe par la connexion de la console")
        r = await c.request.get(BASE + "/employee/etat"); vrai(r.status == 401, "sans session, les données sont refusées (401)")
        r = await c.request.get(BASE + "/employee/apercu/1"); vrai(r.status == 401, "sans session, un aperçu est refusé (401)")
        await pg.fill("input[name=password]", MDP); await pg.click("button[type=submit]"); await pg.wait_for_url("**/employee")
        vrai(True, "après connexion, retour direct au bureau")
        await pg.wait_for_function("() => document.querySelectorAll('.fenetre.pret').length >= 6", timeout=20000)
        n = await pg.evaluate("document.querySelectorAll('.case').length"); vrai(n == 19, f"19 fenêtres pour 19 sites ({n})")
        # --- vrais aperçus, isolés ---
        info = await pg.evaluate("""() => { const f = document.querySelector('.fenetre.pret iframe'); let acces = 'refusé'; try { acces = f.contentDocument ? 'permis' : 'refusé' } catch (e) {}
          return { src: f.getAttribute('src'), bac: f.getAttribute('sandbox'), acces, inerte: f.inert } }""")
        vrai(info["src"].startswith("/employee/apercu/") and info["bac"] == "allow-scripts" and info["acces"] == "refusé" and info["inerte"], "chaque aperçu est le vrai site, dans un cadre isolé et inerte")
        fr = [f for f in pg.frames if "/employee/apercu/" in f.url][0]
        t = await fr.evaluate("({ titre: document.title, police: getComputedStyle(document.querySelector('h1')).fontFamily, img: [...document.images].filter(i => i.complete && i.naturalWidth > 0).length, origine: self.origin, temoin: (() => { try { return 'lu:' + document.cookie } catch (e) { return 'interdit' } })() })")
        vrai(t["temoin"] == "interdit" and t["origine"] == "null", f"dans le cadre : session et témoins hors de portée (origine {t['origine']}), {t['img']} photo(s) chargée(s)")
        polices = await fr.evaluate("document.fonts.ready.then(() => [...document.fonts].filter(f => f.status === 'loaded').length)")
        vrai(polices >= 1, f"les polices du site sont chargées dans le cadre ({polices})")
        vrai(await pg.locator(".fenetre[data-etat=actif]").count() == 5 and await pg.locator(".fenetre[data-etat=prospect]").count() == 12 and await pg.locator(".fenetre[data-etat=suspendu]").count() == 2, "trois groupes distincts : 5 clients actifs, 12 prospects, 2 suspendus")
        vrai(await pg.locator('.bande[data-ouvre="dossiers"]').count() == 2 and await pg.locator(".bande.retard").count() == 1, "demandes en attente affichées, celle en retard en rouge")
        vrai(await pg.locator(".veille").count() == 19 and "Jamais vérifié" in await pg.inner_text(".veille >> nth=0"), "chaque fenêtre dit où en est la veille d'Atlas Monitor ; jamais contrôlé = « Jamais vérifié »")
        # --- recherche et filtres ---
        await pg.keyboard.press("/"); vrai(await pg.evaluate("document.activeElement.id") == "q", "la touche / place le curseur dans la recherche")
        await pg.keyboard.type("café"); vis = await pg.locator(".case:not([hidden]) h3").all_inner_texts(); vrai(vis == ["Café Banquise"], f"recherche « café » : {vis}")
        await pg.fill("#q", "macare"); vis = await pg.locator(".case:not([hidden]) h3").all_inner_texts(); vrai(vis == ["Mécanique Macareux"], "recherche sans accents ni majuscules")
        await pg.fill("#q", "zzz"); vrai(await pg.locator("#rien").is_visible() and "zzz" in await pg.inner_text("#rien h3"), "aucun résultat : message et bouton pour tout afficher")
        await pg.click("#rien button"); vrai(await pg.locator(".case:not([hidden])").count() == 19, "« Tout afficher » remet les 19 sites")
        await pg.click('.etats [data-etat="prospect"]'); vrai(await pg.locator(".case:not([hidden])").count() == 12 and await pg.locator(".groupe:not([hidden])").count() == 1, "filtre par état : 12 prospects, un seul groupe")
        await pg.select_option("#type", "bistro"); vis = await pg.locator(".case:not([hidden]) h3").all_inner_texts(); vrai(sorted(vis) == ["Bistro du Havre", "Boulangerie Petit Phoque", "Traiteur Varech"], f"filtre par type de commerce : {vis}")
        cpt = await pg.locator(".etats b").all_inner_texts(); vrai(cpt == ["4", "1", "3", "0"], f"les compteurs suivent les filtres : {cpt}")
        await pg.click('.etats [data-etat=""]'); await pg.select_option("#type", "")
        # --- taille des fenêtres ---
        l1 = await pg.evaluate("document.querySelector('.case').offsetWidth")
        await pg.evaluate("const c = document.querySelector('#taille'); c.value = 240; c.dispatchEvent(new Event('input', { bubbles: true }))"); await pg.wait_for_timeout(300)
        l2 = await pg.evaluate("document.querySelector('.case').offsetWidth"); e2 = await pg.evaluate("new DOMMatrix(getComputedStyle(document.querySelector('.pret iframe')).transform).a")
        vrai(l2 < l1 and abs(e2 - l2 / 1280) < 0.01, f"taille réglable : {l1} px puis {l2} px, l'aperçu suit l'échelle")
        await pg.reload(); await pg.wait_for_function("() => document.querySelectorAll('.fenetre.pret').length >= 6", timeout=20000)
        vrai(await pg.evaluate("document.querySelector('#taille').value") == "240", "la taille choisie est gardée au rechargement")
        await pg.evaluate("const c = document.querySelector('#taille'); c.value = 400; c.dispatchEvent(new Event('input', { bubbles: true }))"); await pg.wait_for_timeout(300)
        # --- clavier ---
        await pg.keyboard.press("ArrowRight"); a = await pg.evaluate("document.activeElement.closest('.case')?.querySelector('h3').textContent")
        await pg.keyboard.press("ArrowRight"); b = await pg.evaluate("document.activeElement.closest('.case')?.querySelector('h3').textContent")
        await pg.keyboard.press("ArrowDown"); d = await pg.evaluate("document.activeElement.closest('.case')?.querySelector('h3').textContent")
        vrai(a == "Atelier Fjord" and b == "Café Banquise" and d == "Salon Marée", f"flèches : {a} → {b} ↓ {d}")
        await pg.keyboard.press("Enter"); await pg.wait_for_selector(".fenetre.ouverte"); await pg.wait_for_timeout(700)
        vrai(await pg.inner_text(".fenetre.ouverte h3") == "Salon Marée" and await pg.evaluate("document.activeElement.id") == "retour", "Entrée agrandit la fenêtre, le curseur va sur « Bureau »")
        g = await pg.evaluate("(() => { const f = document.querySelector('.ouverte iframe'), r = f.getBoundingClientRect(); return { l: Math.round(r.width), h: Math.round(r.height), inerte: f.inert, src: f.getAttribute('src') } })()")
        vrai(g["l"] == 1440 and g["h"] > 800 and not g["inerte"], f"agrandie : le site occupe tout l'écran ({g['l']} × {g['h']}) et répond à la souris")
        vrai("1 demande en attente" in await pg.inner_text(".ouverte .bande"), "la demande en attente reste visible dans la vue agrandie")
        oid = await pg.evaluate("+document.querySelector('.ouverte').closest('.case').dataset.id"); of = [f for f in pg.frames if f"/employee/apercu/{oid}?" in f.url][0]
        autre = [f for f in pg.frames if "/employee/apercu/" in f.url and f is not of][0]
        vrai(not await of.evaluate("document.documentElement.classList.contains('atlas-vignette')") and await autre.evaluate("document.documentElement.classList.contains('atlas-vignette')"), "barre de défilement du site : visible une fois agrandi, cachée dans les vignettes")
        # le site agrandi est le même cadre : pas de rechargement
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(700)
        vrai(await pg.locator(".fenetre.ouverte").count() == 0 and await pg.evaluate("document.activeElement.closest('.case')?.querySelector('h3').textContent") == "Salon Marée", "Échap revient à la grille, au même endroit")
        # --- souris : agrandir, largeurs d'écran, liens, précédent/suivant ---
        await pg.click(".case:has(h3:text-is('Café Banquise')) .ouvrir"); await pg.wait_for_selector(".fenetre.ouverte"); await pg.wait_for_timeout(600)
        cid = await pg.evaluate("+document.querySelector('.ouverte').closest('.case').dataset.id"); fr = [f for f in pg.frames if f"/employee/apercu/{cid}?" in f.url][0]
        await pg.click('[data-appareil="cellulaire"]'); await pg.wait_for_timeout(500)
        lw = await fr.evaluate("innerWidth"); vrai(lw == 390, f"largeur cellulaire : le site se met en page à {lw} px")
        await pg.click('[data-appareil="tablette"]'); await pg.wait_for_timeout(500); lw = await fr.evaluate("innerWidth"); vrai(lw == 820, f"largeur tablette : {lw} px")
        await pg.click('[data-appareil="ordinateur"]'); await pg.wait_for_timeout(500)
        await fr.click("nav a[href='#horaire']"); await pg.wait_for_timeout(600); y = await fr.evaluate("scrollY"); vrai(y > 200, f"dans la vue agrandie, le menu du site fonctionne (défilement à {y} px)")
        await fr.click("footer a[href^='tel:']"); await pg.wait_for_timeout(300)
        vrai(await pg.locator("#avis").is_visible() and "tel:" in await pg.inner_text("#avis"), "un lien qui sort du site n'est pas suivi : le bureau dit où il mène")
        vrai(await pg.get_attribute('[data-action="onglet"]', "href") == "https://cafe-banquise.example/" and await pg.locator('.ouverte [data-panneau="edition"]').is_visible(), "accès « Ouvrir dans un onglet » vers le bon site, et bouton « Modifier » dans la fenêtre")
        await pg.click('[data-action="suivant"]'); await pg.wait_for_timeout(700); vrai(await pg.inner_text(".fenetre.ouverte h3") == "Constructions Nordet" and await pg.inner_text("#rang") == "3 sur 19", "« Suivant » passe au site voisin (3 sur 19)")
        await pg.click("#retour"); await pg.wait_for_timeout(700)
        y0 = await pg.evaluate("(() => { for (const f of document.querySelectorAll('iframe')) f.contentWindow.postMessage({atlas:'x'}, '*'); return 1 })()")
        vrai(await pg.locator(".fenetre.ouverte").count() == 0 and await pg.locator("#outils").is_hidden(), "le bouton « Bureau » revient à la vue d'ensemble")
        y = await fr.evaluate("scrollY"); vrai(y == 0, "de retour dans la grille, l'aperçu est remonté en haut de page")
        # --- le bouton Précédent du navigateur, et l'adresse d'un site ---
        await pg.click(".case:has(h3:text-is('Atelier Fjord')) .ouvrir"); await pg.wait_for_selector(".fenetre.ouverte"); await pg.wait_for_timeout(500)
        fid = await pg.evaluate("+document.querySelector('.ouverte').closest('.case').dataset.id")
        vrai(pg.url.endswith(f"#site-{fid}") and await pg.title() == "Atelier Fjord · Bureau · Studio Atlas", "l'adresse et le titre de l'onglet suivent la fenêtre agrandie")
        await pg.go_back(); await pg.wait_for_timeout(600);
        vrai(await pg.locator(".fenetre.ouverte").count() == 0 and pg.url.endswith("/employee"), "le bouton Précédent du navigateur revient au bureau, sans quitter la page")
        await pg.go_forward(); await pg.wait_for_timeout(600); vrai(await pg.inner_text(".fenetre.ouverte h3") == "Atelier Fjord", "le bouton Suivant du navigateur rouvre la fenêtre")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(600); vrai(pg.url.endswith("/employee") and await pg.locator(".fenetre.ouverte").count() == 0, "Échap revient au bureau et nettoie l'adresse")
        await pg.goto(BASE + f"/employee#site-{fid}"); await pg.wait_for_selector(".fenetre.ouverte.pret", timeout=15000)
        vrai(await pg.inner_text(".fenetre.ouverte h3") == "Atelier Fjord", "une adresse « #site-… » ouvre directement la fenêtre de ce site")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(600)
        # --- un changement au site actualise son aperçu ---
        sid = await pg.evaluate("+[...document.querySelectorAll('.case')].find(c => c.querySelector('h3').textContent === 'Bistro du Havre').dataset.id")
        await pg.evaluate("document.querySelector('.case[data-id=\"%d\"]').scrollIntoView()" % sid); await pg.wait_for_selector('.case[data-id="%d"] .fenetre.pret' % sid)
        fr = [f for f in pg.frames if f"/employee/apercu/{sid}" in f.url][0]; avant = await fr.inner_text(".h-texte p.lead, .hero p.lead, main p") if False else await fr.evaluate("document.body.innerText.includes('%s')" % JETON)
        fiche = await c.request.get(BASE + f"/admin/sites/{sid}"); m = re.search(r'name="m" value="(\d+)"', await fiche.text()).group(1)
        r = await c.request.post(BASE + f"/admin/sites/{sid}", form={"m": m, "nom": "Bistro du Havre", "metier": "Restaurant", "ville": "Rimouski", "telephone": "418 555-0134", "accroche": f"Moules et frites à volonté le jeudi. {JETON}.", "services": "Chaudrée | | 9 $", "mention": "on", "form_rdv": "on", "statut": "apercu", "theme": "bistro"}, max_redirects=0)
        vrai(r.status == 303 and not avant, "modification du site d'essai enregistrée dans la console")
        await pg.evaluate("window.dispatchEvent(new Event('focus'))")
        for _ in range(40):
            await pg.wait_for_timeout(250)
            fr = [f for f in pg.frames if f"/employee/apercu/{sid}" in f.url]
            if fr and await fr[0].evaluate("document.body.innerText.includes('%s')" % JETON): break
        else: raise AssertionError("ÉCHEC : l'aperçu ne s'est pas actualisé")
        vrai(True, "l'aperçu du site modifié s'est rechargé tout seul, sans recharger la page")
        vrai(await pg.locator(".case:not([hidden])").count() == 19 and await pg.locator(".fenetre.pret").count() >= 3, "les autres fenêtres ont gardé leur aperçu")
        # --- alerte technique : un aperçu qui ne s'affiche pas ---
        await pg.route(f"**/employee/apercu/{sid}*", lambda route: route.fulfill(status=500, body="panne"))
        await pg.evaluate("document.querySelector('.case[data-id=\"%d\"] .ouvrir').click()" % sid); await pg.wait_for_selector(".fenetre.ouverte"); await pg.click('[data-action="actualiser"]')
        await pg.wait_for_selector(".fenetre.ouverte.panne", timeout=8000); vrai("Aperçu en panne" in await pg.inner_text(".ouverte .alerte"), "un aperçu qui échoue lève une alerte technique sur sa fenêtre")
        await pg.unroute(f"**/employee/apercu/{sid}*"); await pg.keyboard.press("r"); await pg.wait_for_selector(".fenetre.ouverte.pret:not(.panne)", timeout=8000); vrai(True, "l'alerte disparaît dès que le site s'affiche de nouveau")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(500)
        reste = [e for e in erreurs if "status of 500" not in e]   # les 500 sont la panne provoquée juste au-dessus
        vrai(not reste, f"aucune erreur dans la console du navigateur {reste[:3]}")
        # --- la visite d'un employé ne compte pas comme une ouverture par le prospect ---
        liste = await (await c.request.get(BASE + "/admin/sites")).text(); vrai("Aperçus ouverts cette semaine" not in liste, "regarder un aperçu depuis le bureau ne compte aucune ouverture par le commerce")
        # --- un navigateur qui n'envoie pas le témoin de session aux cadres isolés ---
        sans = await c.new_page(); vus = []
        async def oter(route):
            h = {k: v for k, v in route.request.headers.items() if k.lower() != "cookie"}; vus.append("cookie" in route.request.headers); await route.continue_(headers=h)
        await sans.route("**/employee/apercu/**", oter); await sans.goto(BASE + "/employee")
        await sans.wait_for_function("() => document.querySelectorAll('.fenetre.pret').length >= 6", timeout=20000)
        vrai(len(vus) >= 6 and await sans.locator(".fenetre.panne").count() == 0, "sans témoin envoyé aux cadres, les aperçus s'affichent quand même (jeton d'aperçu)"); await sans.close()
        # --- au cellulaire ---
        m = await br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True); await m.add_cookies(await c.cookies()); mp = await m.new_page()
        merr = []; mp.on("pageerror", lambda e: merr.append(str(e)))
        await mp.goto(BASE + "/employee"); await mp.wait_for_selector(".fenetre.pret", timeout=20000); await mp.wait_for_timeout(800)
        g = await mp.evaluate("({ large: document.documentElement.scrollWidth, ecran: innerWidth, colonnes: getComputedStyle(document.querySelector('.grille')).gridTemplateColumns.split(' ').length, cadres: document.querySelectorAll('iframe').length })")
        vrai(g["large"] == g["ecran"] == 390 and g["colonnes"] == 1 and g["cadres"] <= 6, f"cellulaire : aucune barre de défilement horizontale, une colonne, {g['cadres']} aperçus chargés seulement")
        await mp.tap('.etats [data-etat="prospect"]'); vrai(await mp.locator(".case:not([hidden])").count() == 12, "cellulaire : les filtres répondent au doigt")
        await mp.tap('.etats [data-etat=""]'); await mp.tap(".case:nth-child(2) .ouvrir"); await mp.wait_for_selector(".fenetre.ouverte.pret", timeout=15000); await mp.wait_for_timeout(700)
        mid = await mp.evaluate("+document.querySelector('.ouverte').closest('.case').dataset.id"); mf = [f for f in mp.frames if f"/employee/apercu/{mid}?" in f.url][0]
        o = await mp.evaluate("(() => { const b = document.querySelector('.outils').getBoundingClientRect(), r = [...document.querySelectorAll('.outils button, .outils a')].filter(e => e.offsetParent).every(e => { const x = e.getBoundingClientRect(); return x.left >= 0 && x.right <= innerWidth && x.width >= 30 }); return { bas: Math.round(b.bottom), haut: innerHeight, dedans: r } })()")
        vrai(await mf.evaluate("innerWidth") == 390 and o["dedans"] and o["bas"] <= o["haut"], "cellulaire : la fenêtre agrandie montre la vraie version mobile du site, tous les boutons tiennent à l'écran")
        await mp.go_back(); await mp.wait_for_timeout(700); vrai(await mp.locator(".fenetre.ouverte").count() == 0 and mp.url.endswith("/employee"), "cellulaire : le geste de retour revient au bureau")
        vrai(not merr, f"cellulaire : aucune erreur de script {merr[:2]}")
        print(f"\n{ok} vérifications réussies")
        await br.close()
asyncio.run(main())
