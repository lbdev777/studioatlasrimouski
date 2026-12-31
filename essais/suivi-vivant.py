# Le compte à rebours bat-il tout seul, et la liste du studio se recharge-t-elle seule ? Attente réelle de 65 secondes.
import asyncio, sys
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from phase3_lib import *
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as pw:
        br = await chrome(pw); c, adm = await console(br)
        s1 = await site(c, "Votre commerce", H1); await post(c, f"/admin/commerces/{s1}/forfait", {"forfait": "signature", "quota": ""})
        ch, code = await acces(c, s1, "Camille", "418 555-0101"); m, p = await cellulaire(br, B1, ch, code, 1)
        d1 = await demande(m, B1, ch, "Première demande, pour voir le compte à rebours battre")
        await p.goto(B1 + ch + f"/aide/{d1}"); t0 = await p.inner_text(".ech-temps"); await adm.goto(BASE + "/admin/demandes"); n0 = await adm.locator(".ds-liste li").count()
        charges = {"portail": 0, "console": 0}; p.on("load", lambda: charges.__setitem__("portail", charges["portail"] + 1)); adm.on("load", lambda: charges.__setitem__("console", charges["console"] + 1))
        await demande(m, B1, ch, "Deuxième demande, arrivée pendant que la liste est ouverte")
        await adm.bring_to_front(); await asyncio.sleep(66)
        n1 = await adm.locator(".ds-liste li").count(); await p.bring_to_front(); await asyncio.sleep(2); t1 = await p.inner_text(".ech-temps")
        print("compte à rebours :", t0, "→", t1, "| liste du studio :", n0, "→", n1, "| rechargements :", charges)
        assert t0 != t1 and n1 == n0 + 1, "le suivi ne vit pas tout seul"
        print("ok : le compte à rebours avance tout seul, et la liste du studio se met à jour seule")
        await br.close()
asyncio.run(main())
