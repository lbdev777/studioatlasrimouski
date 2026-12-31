#!/usr/bin/env python3
"""Film de démonstration de la phase 2 : le parcours d'un prospect, puis d'un partenaire, dans Chrome, contre le moteur local.

    SORTIE=/un/dossier python3 essais/vitrine-film.py      → SORTIE/phase-2-demonstration.mp4

Méthode (la même qu'en phase 1) : pendant chaque scène, l'écran est photographié une douzaine de fois par seconde avec l'heure de
chaque image ; chaque scène devient une séquence où chaque image tient le temps réel qui la sépare de la suivante, avec sa légende
dans une bande sous l'écran ; puis tout est mis bout à bout. Rien n'est accéléré ni retouché.
Préparation : GARDER=1 essais/lancer.sh, la banque de photos et `node essais/vitrines-essai.mjs` passés à la base locale.
"""
import asyncio, os, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.async_api import async_playwright
from equipe_lib import proprio

BASE = "http://localhost:8787"
D = os.path.join(os.environ.get("SORTIE", "/tmp"), "film2"); os.makedirs(D, exist_ok=True)
POLICE = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
scenes, images, actif = [], [], {"page": None, "i": -1, "stop": False}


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
    async def __aenter__(self): scenes.append({"legende": self.legende, "debut": time.time()}); actif["page"] = self.page; actif["i"] = len(scenes) - 1; await asyncio.sleep(0.25)
    async def __aexit__(self, *a): await asyncio.sleep(0.9); scenes[-1]["fin"] = time.time(); actif["i"] = -1; await asyncio.sleep(0.15)


async def clic(p, cible, attente=700):
    """Montre où l'on clique (un anneau pendant une demi-seconde), puis clique."""
    loc = p.locator(cible).first if isinstance(cible, str) else cible
    await loc.scroll_into_view_if_needed(); await p.wait_for_timeout(250)
    await loc.evaluate("e => { e.dataset.anneau = e.style.boxShadow; e.style.boxShadow = '0 0 0 4px #FFDD4A, 0 0 0 7px #0B1B33'; }"); await p.wait_for_timeout(480)
    await loc.evaluate("e => { e.style.boxShadow = e.dataset.anneau || ''; }"); await loc.click(); await p.wait_for_timeout(attente)


async def descendre(p, jusque=None, pas=420, pause=520):
    haut = await p.evaluate("document.documentElement.scrollHeight - innerHeight"); y = await p.evaluate("scrollY"); fin = min(haut, jusque if jusque is not None else haut)
    while y < fin:
        y = min(fin, y + pas); await p.evaluate(f"scrollTo({{top:{y},behavior:'smooth'}})"); await p.wait_for_timeout(pause)


async def voir(p, sel, attente=900):
    await p.evaluate("s => document.querySelector(s).scrollIntoView({block:'center',behavior:'smooth'})", sel); await p.wait_for_timeout(attente)


async def ecrire(p, sel, texte): await p.locator(sel).first.scroll_into_view_if_needed(); await p.type(sel, texte, delay=28); await p.wait_for_timeout(200)


async def main():
    async with async_playwright() as pw:
        br = await pw.chromium.launch(executable_path="/usr/bin/google-chrome")
        c = await br.new_context(viewport={"width": 1280, "height": 800}, locale="fr-CA", timezone_id="America/Toronto")
        p = await c.new_page(); tache = asyncio.create_task(photographe())
        await p.goto(BASE + "/", wait_until="load"); await p.wait_for_selector(".essai-cadre iframe"); cadre = p.frame_locator(".essai-cadre iframe"); await cadre.locator("h1").wait_for()

        async with scene(p, "1. Accueil : ce que fait Studio Atlas, pour qui, combien, et comment obtenir un aperçu avant de payer"):
            await p.wait_for_timeout(4200)
        async with scene(p, "2. La démonstration : on touche un texto, et le vrai site d'exemple change (le prix est surligné)"):
            await clic(p, ".essai-textos button >> nth=0", 2600); await clic(p, ".essai-textos button >> nth=2", 2800)
        async with scene(p, "3. Même démonstration avec un salon, puis avec un garage : trois sites qui ne se ressemblent pas"):
            await clic(p, '.essai-metiers button[data-metier="salon"]', 1800); await clic(p, ".essai-textos button >> nth=0", 2600)
            await clic(p, '.essai-metiers button[data-metier="garage"]', 1800); await clic(p, ".essai-textos button >> nth=0", 2600)
        async with scene(p, "4. La suite de l'accueil : la facture du mois, les étapes, les exemples, le portail, les forfaits, les engagements"):
            await descendre(p, pas=430, pause=560)
        await p.goto(BASE + "/forfaits", wait_until="load")
        async with scene(p, "5. Forfaits : cinq forfaits côte à côte, avec les prix approuvés (30 $ à 89 $ par mois)"):
            await p.wait_for_timeout(1500); await descendre(p, jusque=760, pas=380, pause=900); await p.wait_for_timeout(1200)
        async with scene(p, "6. Calculateur : Professionnel et trois options = 248 $ au départ, 77 $ par mois, 1 172 $ la première année"):
            await voir(p, "#calcul"); await clic(p, 'label:has(input[name=forfait][value="professionnel"])', 900)
            for o in ("domaine", "banniere", "reservations"): await clic(p, f'label:has(input[name="o-{o}"])', 900)
            await p.wait_for_timeout(2200)
        async with scene(p, "7. Payé à l'année : 10 mois de forfait pour 12, création offerte, options au mois = 853 $"):
            await clic(p, 'label:has(input[name=paiement][value=annuel])', 2600); await clic(p, 'label:has(input[name=paiement][value=mensuel])', 1200)
        async with scene(p, "8. Le bouton de sélection mène à une vraie demande : le forfait et le calcul suivent"):
            await clic(p, "#t-go", 1500); await p.wait_for_url("**/contact*"); await p.wait_for_timeout(3200)
        await p.goto(BASE + "/exemples/", wait_until="load")
        async with scene(p, "9. Galerie : trois commerces inventés, annoncés comme tels ; aucun faux client"):
            await p.wait_for_timeout(1800); await descendre(p, pas=430, pause=620)
        await p.goto(BASE + "/exemples/salon-maree", wait_until="load")
        async with scene(p, "10. Salon Marée : on touche un style, le site donne le service, le prix et la durée"):
            await p.wait_for_timeout(2400); await voir(p, ".rang", 1200); await clic(p, ".style >> nth=2", 1800)
        async with scene(p, "11. Salon Marée : demande de rendez-vous d'essai, de l'erreur à la confirmation (rien n'est envoyé)"):
            await clic(p, "#choix a", 1400); await clic(p, "#rdv button[type=submit]", 1500)
            await clic(p, p.locator("#jours label", has_text="Jeudi"), 350); await clic(p, p.locator(".puces label", has_text="L'après-midi"), 350)
            await ecrire(p, "#rdv input[name=nom]", "Julie Essai"); await ecrire(p, "#rdv input[name=tel]", "418 555-0100"); await clic(p, "#rdv button[type=submit]", 3200)
        await p.goto(BASE + "/exemples/bistro-du-havre", wait_until="load")
        async with scene(p, "12. Bistro du Havre : la carte est la page ; on cherche « moules » et on voit le prix"):
            await p.wait_for_timeout(2200); await ecrire(p, "#q", "moules"); await p.wait_for_timeout(2400); await p.fill("#q", ""); await p.wait_for_timeout(600)
            await clic(p, ".plat-v >> nth=0", 2000)
        async with scene(p, "13. Bistro du Havre : l'horaire du jour, puis une réservation d'essai pour quatre personnes"):
            await voir(p, "#horaire", 1800); await voir(p, "#resa", 900); await p.fill("#resa input[name=date]", "2027-03-05"); await p.wait_for_timeout(500); await p.select_option("#resa select[name=heure]", "19 h")
            await clic(p, '.nb button[data-pas="1"]', 300); await clic(p, '.nb button[data-pas="1"]', 300)
            await ecrire(p, "#resa input[name=nom]", "Marc Essai"); await ecrire(p, "#resa input[name=tel]", "418 555-0101"); await clic(p, "#resa button[type=submit]", 3200)
        await p.goto(BASE + "/exemples/garage-boreal", wait_until="load")
        async with scene(p, "14. Garage Boréal : on part du problème du conducteur, le site répond par un service, un prix et une durée"):
            await p.wait_for_timeout(2200); await clic(p, p.locator(".panne", has_text="Ça grince quand je freine"), 2600)
        async with scene(p, "15. Garage Boréal : la demande en quatre questions, avec le véhicule et le problème (rien n'est envoyé)"):
            await clic(p, "#r-go", 1300); await ecrire(p, "#bon input[name=marque]", "Toyota"); await ecrire(p, "#bon input[name=modele]", "RAV4"); await ecrire(p, "#bon input[name=annee]", "2018")
            await ecrire(p, "#bon textarea[name=probleme]", "Un grincement à l'avant quand je freine."); await clic(p, p.locator(".radio label", has_text="Oui"), 300)
            await ecrire(p, "#bon input[name=nom]", "Luc Essai"); await ecrire(p, "#bon input[name=tel]", "418 555-0102"); await clic(p, "#bon button[type=submit]", 3400)
        async with scene(p, "16. Retour facile vers Studio Atlas, puis les engagements écrits : entretien, garantie, propriété, limites, départ"):
            await p.evaluate("scrollTo({top:0,behavior:'smooth'})"); await p.wait_for_timeout(900); await clic(p, p.locator(".sa-demo a", has_text="Retour aux exemples"), 1600)
            await clic(p, p.locator("#menu a", has_text="Engagements"), 1800); await descendre(p, pas=440, pause=600)
        await p.goto(BASE + "/apres-la-mise-en-ligne", wait_until="load")
        async with scene(p, "17. Après la mise en ligne : la première année, moment par moment"):
            await p.wait_for_timeout(1600); await descendre(p, pas=420, pause=640)
        await p.goto(BASE + "/contact", wait_until="load")
        async with scene(p, "18. Demande d'aperçu, en environnement d'essai : gardée dans la console, aucun courriel ne part"):
            await p.wait_for_timeout(1200); await ecrire(p, "input[name=nom]", "Prospect d'essai"); await ecrire(p, "input[name=entreprise]", "Casse-croûte d'essai"); await ecrire(p, "input[name=courriel]", "prospect@exemple.test")
            await ecrire(p, "textarea[name=message]", "Un casse-croûte à Rimouski, ouvert l'été."); await p.wait_for_timeout(1800); await clic(p, "form[data-envoi] button[type=submit]", 3600)
        await p.goto(BASE + "/partenaires", wait_until="load")
        async with scene(p, "19. Parcours du partenaire : un cadre honnête (aucune commission promise) et une demande distincte"):
            await p.wait_for_timeout(1800); await descendre(p, jusque=900, pas=450, pause=700); await clic(p, p.locator("a.btn", has_text="Proposer une collaboration"), 1200)
            await ecrire(p, "input[name=nom]", "Camille Essai"); await ecrire(p, "input[name=entreprise]", "Studio photo d'essai"); await p.select_option("select[name=genre]", "Photographe ou vidéaste")
            await ecrire(p, "input[name=courriel]", "camille@exemple.test"); await ecrire(p, "textarea[name=message]", "Je photographie des restaurants du Bas-Saint-Laurent."); await p.wait_for_timeout(1400)
            await clic(p, "form[data-envoi] button[type=submit]", 3600)
        # Phase 1 préservée : le bureau des employés, avec les trois sites d'exemple comme n'importe quel site
        b = await proprio(c); await b.wait_for_selector(".case"); await b.wait_for_timeout(1500)
        async with scene(b, "20. Phase 1 préservée : le bureau des employés montre les trois sites d'exemple, modifiables comme de vrais sites"):
            await b.wait_for_timeout(1500); await b.type("#q", "démonstration", delay=40); await b.wait_for_timeout(4200)
        actif["stop"] = True; await tache; await br.close()

    liste = []
    for i, s in enumerate(scenes):
        im = [x for x in images if x[2] == i]
        if not im: continue
        with open(f"{D}/c{i}.txt", "w") as f:
            f.write("ffconcat version 1.0\n")
            for k, (n, t, _) in enumerate(im): f.write(f"file 'i{n:05d}.jpg'\nduration {max(0.04, (im[k + 1][1] if k + 1 < len(im) else s['fin']) - t):.3f}\n")
            f.write(f"file 'i{im[-1][0]:05d}.jpg'\n")
        open(f"{D}/l{i}.txt", "w").write(s["legende"])
        sortie, tmp = f"{D}/s{i:02d}.mp4", f"{D}/s{i:02d}.tmp.mp4"
        filtre = f"fps=30,scale=1280:800:flags=lanczos,pad=1280:856:0:0:color=0x0B1B33,drawtext=fontfile={POLICE}:textfile={D}/l{i}.txt:fontcolor=0xF3F9FB:fontsize=18:x=20:y=820,format=yuv420p"
        if subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", f"{D}/c{i}.txt", "-vf", filtre, "-c:v", "libx264", "-crf", "21", "-preset", "veryfast", "-an", tmp]).returncode: sys.exit(f"scène {i} : ffmpeg a échoué")
        os.replace(tmp, sortie); liste.append(sortie); print(f"scène {i + 1:2d} : {s['fin'] - s['debut']:5.1f} s, {len(im):3d} images")
    open(f"{D}/liste.txt", "w").write("".join(f"file '{os.path.basename(x)}'\n" for x in liste))
    final = os.path.join(os.path.dirname(D), "phase-2-demonstration.mp4"); tmp = final.replace(".mp4", ".tmp.mp4")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", f"{D}/liste.txt", "-c", "copy", "-movflags", "+faststart", tmp], check=True); os.replace(tmp, final)
    print(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration,size", "-of", "csv=p=0", final], capture_output=True, text=True).stdout.strip())

asyncio.run(main())
