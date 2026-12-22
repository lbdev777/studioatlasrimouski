# Outils communs des essais du bureau de l'équipe dans Chrome : connexion du propriétaire, création et activation d'un employé (TOTP).
import os, re, hmac, hashlib, struct, time, base64
BASE = "http://localhost:8787"
MDP = re.search(r"^ADMIN_PASSWORD=(.+)$", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".dev.vars")).read(), re.M).group(1)
def totp(cle_b32, decalage=0):
    k = base64.b32decode(cle_b32.replace(" ", "")); pas = int(time.time() // 30) + decalage
    h = hmac.new(k, struct.pack(">Q", pas), hashlib.sha1).digest(); o = h[-1] & 15
    return str((struct.unpack(">I", h[o:o + 4])[0] & 0x7FFFFFFF) % 1000000).zfill(6)
async def proprio(ctx):
    pg = await ctx.new_page()
    await pg.goto(BASE + "/admin/bureau"); await pg.fill("input[name=password]", MDP); await pg.click("button[type=submit]"); await pg.wait_for_url("**/employee")
    return pg
async def pret(pg, n=1, t=25000):
    await pg.wait_for_function("(n) => document.querySelectorAll('.fenetre.pret').length >= n", arg=n, timeout=t); await pg.wait_for_timeout(900)
async def site_id(pg, nom):
    return await pg.evaluate("(nom) => { const a = [...document.querySelectorAll('.case')].find((li) => li.querySelector('h3').textContent === nom); return a ? +a.dataset.id : 0 }", nom)
async def cron(pg, fois=1):   # un passage contrôle deux sites ; fois=10 couvre tous les commerces d'essai
    for _ in range(fois): await pg.request.get(BASE + "/__scheduled?cron=*/5+*+*+*+*")
