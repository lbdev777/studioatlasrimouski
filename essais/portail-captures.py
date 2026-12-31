# Les quatre captures du portail montrées sur le site public : le vrai portail, sur cellulaire (390 × 844, densité 2),
# avec des données neutres (« Votre commerce »). À lancer sur une base locale neuve, moteur en HTTPS, pour que l'adresse
# affichée soit un domaine d'exemple (voir phase3_lib.py) :
#   PROTO=https NODE_TLS_REJECT_UNAUTHORIZED=0 python3 essais/portail-captures.py      → captures/portail-*.jpg
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from phase3_lib import *
from playwright.async_api import async_playwright
from PIL import Image
S = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "captures", "portail-%s.jpg")
async def prise(p, nom, y=0):
    await p.evaluate(f"scrollTo(0,{y})"); await p.wait_for_timeout(3000); await p.screenshot(path="/tmp/cap.png")
    im = Image.open("/tmp/cap.png").convert("RGB"); assert im.size == (780, 1688), im.size; im.save(S % nom, quality=84, optimize=True, progressive=True); print(nom, im.size)
async def main():
    async with async_playwright() as pw:
        br = await chrome(pw)
        c, pa = await console(br)
        s1 = await site(c, "Votre commerce", H1); await post(c, f"/admin/commerces/{s1}/forfait", {"forfait": "professionnel", "quota": ""})
        ch, code = await acces(c, s1, "Camille", "418 555-0101"); m, p = await cellulaire(br, B1, ch, code)
        d2 = await demande(m, B1, ch, "Ajouter la tourtière du temps des Fêtes au menu, 16 $")
        await c.request.get(BASE + f"/admin/demandes/{d2}"); await studio(c, d2, action="prendre"); await studio(c, d2, action="faite", texte="La tourtière est au menu, à 16 $, juste avant la tarte au sucre.", minutes="6")
        d1 = await demande(m, B1, ch, "Remplacer la photo du comptoir\nLa nouvelle est jointe. Merci!", image((186, 140, 84)))
        await c.request.get(BASE + f"/admin/demandes/{d1}"); await studio(c, d1, action="prendre"); await studio(c, d1, action="message", texte="Bien reçu! On la place tout en haut de votre page aujourd'hui.")
        await p.goto(B1 + ch + "/horaire"); await prise(p, "horaire")
        await p.goto(B1 + ch + f"/aide/{d1}"); await prise(p, "demande")
        await p.goto(B1 + ch); await p.wait_for_timeout(900); await prise(p, "accueil", 0)
        # L'entrée : un appareil qui a une empreinte ou un visage (simulé ici, comme sur un vrai cellulaire), puis la page d'entrée.
        cdp = await m.new_cdp_session(p); await cdp.send("WebAuthn.enable")
        await cdp.send("WebAuthn.addVirtualAuthenticator", {"options": {"protocol": "ctap2", "transport": "internal", "hasResidentKey": True, "hasUserVerification": True, "isUserVerified": True, "automaticPresenceSimulation": True}})
        await p.goto(B1 + ch + "/compte"); await p.wait_for_timeout(700); print((await p.inner_text("main"))[:260].replace("\n", " | "))
        b = p.locator("button:has-text('Activer')").first
        if await b.count(): await b.click(); await p.wait_for_timeout(1500)
        await p.goto(B1 + ch + "/compte"); await p.wait_for_timeout(500); print((await p.inner_text("main"))[:200].replace("\n", " | "))
        await p.locator("text=Me déconnecter").click(); await p.wait_for_timeout(1200); await prise(p, "connexion")
        print((await p.inner_text("body"))[:300].replace("\n", " | "))
        await br.close()
asyncio.run(main())
