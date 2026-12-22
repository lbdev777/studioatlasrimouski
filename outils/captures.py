#!/usr/bin/env python3
"""Photos des trois sites d'exemple pour l'accueil et la galerie : de vraies captures des sites, prises dans Chrome.
    python3 outils/captures.py [http://localhost:8787]     (le moteur local doit tourner : essais/lancer.sh ou wrangler dev)
Écrit vitrines/<slug>.jpg (600 x 770, le haut du site sur un cellulaire de 390 points de large)."""
import asyncio, io, os, sys
from PIL import Image
from playwright.async_api import async_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8787"
ICI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        c = await br.new_context(viewport={"width": 390, "height": 500}, device_scale_factor=2, is_mobile=True, locale="fr-CA", timezone_id="America/Toronto")
        pg = await c.new_page()
        await pg.clock.install(time="2026-12-17T15:30:00-05:00")  # un jeudi après-midi : les trois commerces sont « ouverts »
        for slug in ("bistro-du-havre", "salon-maree", "garage-boreal"):
            await pg.goto(BASE + "/exemples/" + slug + "?cadre", wait_until="load"); await pg.wait_for_timeout(900)
            im = Image.open(io.BytesIO(await pg.screenshot())).convert("RGB").resize((600, 770), Image.LANCZOS)
            im.save(os.path.join(ICI, "vitrines", slug + ".jpg"), quality=74, optimize=True, progressive=True); print(slug, os.path.getsize(os.path.join(ICI, "vitrines", slug + ".jpg")) // 1024, "ko")
        await br.close()
asyncio.run(main())
