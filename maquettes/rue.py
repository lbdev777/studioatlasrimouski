import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from contenu import *; from rue_dessin import rue
svg, L, pos = rue()
SOL = "#CFC8B8"
def fiche(q):
    demo = """<div class="essai" id="essai"><h4>Essayez : vendez quelques assiettes</h4><div class="vendre"><button type="button" data-v="poutine">Poutine</button><button type="button" data-v="burger">Burger</button><button type="button" data-v="trio">Trio</button><button type="button" data-v="rush">Le rush du midi</button></div>
<ul class="stock" id="stock"></ul><p class="alerte" id="alerte" aria-live="polite"></p><p class="petit">Une démonstration, avec des quantités inventées.</p></div>""" if q["k"] == "cantine" else ""
    return f"""<article id="f-{q['k']}" data-k="{q['k']}"{'' if q['k']=='cantine' else ' hidden'}>
<div class="qr"><p class="metier">{q['metier']}</p><h3>{q['q']}</h3><p class="oui">{q['oui']}</p><p class="rep">{q['rep']}</p>
<p class="combien"><b>Combien</b> {q['prix']}</p><a class="btn" href="#projet" data-projet="{q['metier']}">Parler de mon projet</a></div>
<div class="det">{demo}<h4>{'Ce qu’on aimerait savoir' if q['k']=='vous' else 'Ce qu’on bâtirait'}</h4><ul class="faire">{''.join(f'<li>{x}</li>' for x in q['faire'])}</ul><h4>{'Et si ce n’est pas pour nous' if q['k']=='vous' else 'Ce qu’on vérifierait avec vous'}</h4><p>{q['verif']}</p></div></article>"""
fiches = "".join(fiche(q) for q in QUESTIONS)
puces = "".join(f'<button type="button" data-k="{q["k"]}"{" aria-pressed=true" if i==0 else " aria-pressed=false"}>{q["metier"]}</button>' for i, q in enumerate(QUESTIONS))
def pancarte(f, i):
    prix = f'<p class="px"><b>{f["mois"]}{N}$</b> par mois</p><p class="cr">Création : {f["creation"]}{N}$, une seule fois</p>' if f["mois"] else '<p class="px"><b class="sm">Prix écrit</b></p><p class="cr">avant de commencer, sans surprise</p>'
    return f'<li class="p{i}"><div class="potence"></div><div class="planche"><h3>{f["nom"]}</h3><p class="pour">{f["pour"]}</p>{prix}<ul>{"".join(f"<li>{x}</li>" for x in f["l"])}</ul></div></li>'
cap = "".join(f'<section><h3>{n}</h3><p>{q}</p><ul>{"".join(f"<li{chr(32)+chr(99)+chr(108)+chr(97)+chr(115)+chr(115)+chr(61)+chr(105) if b else str()}>{a}</li>" for a, b in l)}</ul></section>' for n, q, l in CAPACITES)
def barre(nom, som, pct, cls, texte): return f'<li class="{cls}"><div class="bn"><h3>{nom}</h3><strong>{som}</strong></div><div class="toile" style="--l:{pct}%"></div><p>{texte}</p></li>'
D = d
html = f"""<!DOCTYPE html>
<html lang="fr-CA"><head><meta charset="utf-8"><title>La rue</title>
<meta name="claude:search" content="Maquette de page d'accueil pour un studio web de Rimouski. Une rue commerçante illustrée : on touche un commerce et on lit ce que le studio peut bâtir pour lui, avec un essai d'inventaire de casse-croûte, les prix, la comparaison de la première année et un formulaire de projet.">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
@font-face{{font-family:Besley;src:url(fonts/besley.woff2) format("woff2");font-weight:400 900;font-display:swap}}
@font-face{{font-family:Hanken;src:url(fonts/hanken.woff2) format("woff2");font-weight:100 900;font-display:swap}}
:root{{color-scheme:light;--ciel1:#A9D3E4;--ciel2:#E6F1F0;--eau:#4F93AF;--ile:#4E7F86;--vitre:#7FB2C6;--trottoir:{SOL};--titre:#14293A;--encre:#14293A;--brique:#B73B2A;--ocre:#F1B24A;--sapin:#1F524D;--bleu:#1D5C8A;--blanc:#fff;--halo:0}}
.nuit{{--ciel1:#0E2238;--ciel2:#3E5C78;--eau:#1B3C55;--ile:#0F2A3B;--vitre:#FFE59E;--trottoir:#7D8084;--titre:#fff;--halo:.42}}
*{{box-sizing:border-box;min-width:0}}html{{scroll-behavior:smooth;scroll-padding-top:76px}}body{{margin:0;background:#fff;color:var(--encre);font:400 17px/1.55 Hanken,system-ui,sans-serif;overflow-x:clip;-webkit-text-size-adjust:100%}}
h1,h2,h3{{font-family:Besley,Georgia,serif;font-weight:800;line-height:1.08;letter-spacing:-.015em;margin:0;text-wrap:balance}}h4{{font-size:16px;margin:0 0 8px}}p{{margin:0}}ul,ol{{margin:0;padding:0;list-style:none}}a{{color:inherit}}
.large{{width:min(1180px,100% - 40px);margin-inline:auto}}
.btn{{display:inline-flex;align-items:center;min-height:50px;padding:0 24px;background:var(--brique);color:#fff;font:700 17px/1 Hanken,sans-serif;text-decoration:none;border:0;border-radius:6px;box-shadow:0 4px 0 #7E2317;cursor:pointer}}.btn:hover{{background:#C84633}}.btn:active{{transform:translateY(3px);box-shadow:0 1px 0 #7E2317}}
:focus-visible{{outline:3px solid #14293A;outline-offset:3px}}
header{{position:sticky;top:0;z-index:20;background:#fff;border-bottom:4px solid var(--encre)}}
header .large{{display:flex;align-items:center;gap:26px;min-height:64px}}
.marque{{font:800 21px/1 Besley,serif;text-decoration:none;letter-spacing:-.02em;white-space:nowrap}}.marque span{{display:block;font:600 13px/1.2 Hanken,sans-serif;letter-spacing:0;color:#48606F}}
nav{{margin-left:auto;display:flex;gap:22px;font-weight:600;font-size:16px}}nav a{{text-decoration:none;padding:10px 0}}nav a:hover{{text-decoration:underline;text-underline-offset:5px;text-decoration-thickness:2px}}
header .btn{{min-height:44px;padding:0 18px;font-size:16px}}
.scene{{position:relative;background:linear-gradient(var(--ciel1),var(--ciel2) 72%);overflow:hidden;color:var(--titre)}}
.mots{{position:relative;z-index:3;padding:clamp(34px,4.4vw,62px) 0 0;display:grid;grid-template-columns:1.25fr 1fr;gap:18px clamp(30px,5vw,80px);align-items:end}}.mots .suite{{display:grid;gap:18px}}
h1{{font-size:clamp(42px,5.6vw,80px);max-width:9.4em}}.mots p{{font-size:clamp(18px,1.6vw,20px);max-width:33em;font-weight:500}}.mots .act{{display:flex;flex-wrap:wrap;gap:12px 22px;align-items:center}}.mots .act a:not(.btn){{font-weight:700;text-underline-offset:5px;text-decoration-thickness:2px;padding:12px 0}}
.heure{{font-size:16px!important;font-weight:600!important;grid-column:1/-1;display:flex;flex-wrap:wrap;gap:0 14px;align-items:center}}.heure button{{font:inherit;color:inherit;background:none;border:0;padding:10px 0;min-height:44px;text-decoration:underline;text-underline-offset:5px;cursor:pointer}}
.nuit .b{{filter:brightness(.84) saturate(.92)}}.nuit .b.la,.nuit .b:hover{{filter:none}}
.fond{{position:absolute;left:0;right:0;bottom:0;height:62%;width:100%;z-index:0}}
.defile{{position:relative;z-index:2;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;margin-top:4px;-webkit-overflow-scrolling:touch}}.defile::-webkit-scrollbar{{display:none}}
.rue{{display:block;height:clamp(300px,31vw,430px);width:auto;font-family:Besley,serif;font-weight:800;max-width:none}}
.b{{cursor:pointer;outline:none}}.b:hover,.b:focus-visible,.b.la{{filter:brightness(1.06)}}.b.la{{--vitre:#FFD68A}}
.halo{{opacity:var(--halo)}}.fumee{{animation:fumee 7s ease-in-out infinite alternate}}@keyframes fumee{{to{{transform:translate(5px,-5px)}}}}
.comptoir{{background:var(--encre);color:#fff;padding:18px 0}}.puces{{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;width:min(1180px,100%);margin:auto;padding:2px 20px}}.puces::-webkit-scrollbar{{display:none}}
.puces button{{flex:none;min-height:44px;padding:0 16px;border-radius:6px;border:2px solid #5A7284;background:none;color:#fff;font:600 16px/1 Hanken,sans-serif;cursor:pointer}}.puces button[aria-pressed=true]{{background:var(--ocre);border-color:var(--ocre);color:var(--encre)}}.puces button:focus-visible{{outline-color:var(--ocre)}}
.fiches{{padding:clamp(34px,5vw,68px) 0 clamp(44px,6vw,84px)}}
.fiches article{{display:grid;grid-template-columns:1.05fr 1fr;gap:clamp(28px,5vw,72px)}}.fiches article[hidden]{{display:none}}
.metier{{font-weight:700;color:var(--brique)}}.qr h3{{font-size:clamp(27px,3.3vw,42px);margin:6px 0 20px}}.oui{{font:800 clamp(40px,5vw,64px)/1 Besley,serif;color:var(--sapin);margin-bottom:12px}}.rep{{font-size:19px}}.combien{{margin:22px 0 24px;padding-top:16px;border-top:2px solid var(--encre);font-weight:600}}.combien b{{display:block;font-weight:500;color:#48606F;font-size:15px}}
.det h4{{margin-top:26px}}.det h4:first-child{{margin-top:0}}.faire li{{padding:10px 0 10px 32px;position:relative;border-bottom:1px solid #D6DEE2}}.faire li::before{{content:"";position:absolute;left:4px;top:15px;width:14px;height:8px;border-left:3px solid var(--sapin);border-bottom:3px solid var(--sapin);transform:rotate(-45deg)}}
.essai{{background:#17332B;color:#F4EFE0;border:8px solid #B1773C;border-radius:4px;padding:18px 18px 14px;margin-bottom:30px}}.essai h4{{font:800 20px/1.2 Besley,serif}}.vendre{{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 14px}}.vendre button{{min-height:44px;padding:0 14px;border:0;border-radius:5px;background:var(--ocre);color:var(--encre);font:700 16px/1 Hanken,sans-serif;cursor:pointer}}.vendre button:last-child{{background:var(--brique);color:#fff}}.vendre button:active{{transform:scale(.96)}}
.stock li{{display:grid;grid-template-columns:8.6em 1fr 4.4em;gap:10px;align-items:center;padding:5px 0;font-size:16px}}.stock i{{display:block;height:12px;background:#2C4D42;position:relative}}.stock i b{{position:absolute;inset:0 auto 0 0;background:#F4EFE0;transition:width .35s}}.stock i::after{{content:"";position:absolute;left:var(--s);top:-3px;bottom:-3px;width:2px;background:var(--ocre)}}.stock .bas i b{{background:#F0694F}}.stock span:last-child{{text-align:right;font-variant-numeric:tabular-nums}}
.alerte{{min-height:3.1em;margin-top:10px;font-weight:600;color:#FFD68A}}.petit{{font-size:14px;opacity:.85}}
.prix{{background:var(--ocre);padding:clamp(44px,6vw,86px) 0 clamp(50px,6vw,90px)}}h2{{font-size:clamp(31px,4.3vw,54px);max-width:21ch}}.chapo{{font-size:19px;max-width:38em;margin-top:16px}}
.pancartes{{display:grid;grid-template-columns:repeat(4,1fr);gap:20px;margin-top:44px;align-items:start}}
.potence{{height:26px;margin:0 22%;border:4px solid var(--encre);border-top:0;border-bottom:0;position:relative}}.potence::before{{content:"";position:absolute;left:-40%;right:-40%;top:0;height:5px;background:var(--encre);border-radius:3px}}
.planche{{background:var(--c);color:#fff;border-radius:5px;padding:24px 20px 22px;box-shadow:inset 0 0 0 5px var(--c),inset 0 0 0 7px rgba(255,255,255,.55),0 6px 0 rgba(20,41,58,.28)}}.p0{{--c:#1D5C8A}}.p1{{--c:#B73B2A}}.p2{{--c:#1F524D}}.p3{{--c:#14293A}}
.planche h3{{font-size:26px}}.pour{{margin:10px 0 16px;min-height:4.7em}}.px b{{font:800 50px/1 Besley,serif;letter-spacing:-.03em}}.px b.sm{{font-size:34px;line-height:50px}}.cr{{font-size:15px;margin-top:4px}}.planche ul{{margin-top:16px;border-top:2px solid rgba(255,255,255,.4)}}.planche li{{padding:9px 0;border-bottom:1px solid rgba(255,255,255,.25);font-size:16px}}.planche li:last-child{{border:0}}
.inclus{{margin-top:30px;font-size:18px;max-width:52em}}
.compare{{padding:clamp(48px,6vw,92px) 0}}.barres{{margin-top:36px;display:grid;gap:34px}}.bn{{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:4px 20px}}.bn h3{{font-size:22px}}.bn strong{{font:800 30px/1 Besley,serif}}
.toile{{width:var(--l);height:44px;margin:10px 0 12px;background:repeating-linear-gradient(90deg,var(--a) 0 22px,#fff 22px 44px);border:3px solid var(--a);border-radius:3px 3px 0 0;-webkit-mask:radial-gradient(circle at 11px 100%,#000 0 0) 0 0/22px 100%}}.barres li{{--a:#8A979F}}.barres .nous{{--a:var(--brique)}}.barres p{{max-width:44em}}.note{{margin-top:34px;padding-top:18px;border-top:2px solid var(--encre);font-size:16px;max-width:58em}}
.tout{{background:var(--sapin);color:#fff;padding:clamp(48px,6vw,92px) 0}}.cap{{display:grid;grid-template-columns:repeat(3,1fr);gap:44px 40px;margin-top:44px}}.cap h3{{font-size:30px;color:var(--ocre)}}.cap p{{margin:4px 0 12px;opacity:.9}}.cap li{{padding:8px 0 8px 26px;border-top:1px solid rgba(255,255,255,.24);position:relative}}.cap li::before{{content:"";position:absolute;left:2px;top:15px;width:11px;height:11px;border:2px solid var(--ocre);border-radius:50%}}.cap li.i::before{{background:var(--ocre)}}
.cle{{display:flex;flex-wrap:wrap;gap:8px 26px;margin-top:20px;font-weight:600}}.cle span::before{{content:"";display:inline-block;width:12px;height:12px;border:2px solid var(--ocre);border-radius:50%;margin-right:9px}}.cle .i::before{{background:var(--ocre)}}
.projet{{background:#A9492F;background-image:linear-gradient(#943C25 2px,transparent 2px),linear-gradient(90deg,#943C25 2px,transparent 2px),linear-gradient(90deg,#943C25 2px,transparent 2px);background-size:100% 18px,52px 36px,52px 36px;background-position:0 0,0 0,26px 18px;padding:clamp(48px,6vw,92px) 0}}
.vitrine{{display:grid;grid-template-columns:1fr 1.1fr;background:#FFFDF8;border:12px solid var(--encre);border-radius:4px;box-shadow:0 14px 0 rgba(11,27,42,.28)}}.vitrine>*{{padding:clamp(24px,3.6vw,48px)}}.vitrine h2{{font-size:clamp(30px,3.4vw,44px)}}
.etapes{{margin-top:26px;counter-reset:e}}.etapes li{{padding:14px 0;border-top:1px solid #CBD5DA}}.etapes b{{display:block}}
form{{background:#DCEBEF;display:grid;gap:16px;align-content:start}}label{{display:grid;gap:6px;font-weight:700}}label small{{font-weight:400;font-size:15px}}input,textarea{{font:400 17px/1.4 Hanken,sans-serif;padding:12px 14px;border:2px solid var(--encre);border-radius:4px;background:#fff;color:var(--encre);width:100%}}textarea{{min-height:130px;resize:vertical}}.merci{{background:var(--sapin);color:#fff;padding:14px 16px;border-radius:4px;font-weight:600}}
.faq{{padding:clamp(48px,6vw,92px) 0}}.faq dl{{display:grid;grid-template-columns:1fr 1fr;gap:34px 56px;margin:36px 0 0}}.faq dt{{font:800 21px/1.2 Besley,serif;margin-bottom:8px}}.faq dd{{margin:0}}
footer{{background:var(--encre);color:#fff;padding:44px 0 56px}}footer .large{{display:flex;flex-wrap:wrap;gap:24px 60px;justify-content:space-between}}footer a{{text-underline-offset:4px;overflow-wrap:anywhere}}footer p{{max-width:30em}}
@media(max-width:1000px){{.pancartes{{grid-template-columns:1fr 1fr}}.cap{{grid-template-columns:1fr 1fr}}.pour{{min-height:0}}nav{{display:none}}header .btn{{margin-left:auto}}}}
@media(max-width:760px){{.fiches article,.vitrine,.faq dl{{grid-template-columns:1fr}}.pancartes{{grid-template-columns:1fr;gap:10px;margin-top:30px}}.cap{{grid-template-columns:1fr;gap:34px}}.vitrine{{border-width:8px}}.stock li{{grid-template-columns:7.4em 1fr 4em}}.mots{{grid-template-columns:1fr;gap:12px;padding-top:26px}}.mots .suite{{gap:14px}}.mots .btn{{padding:0 18px}}.mots .act{{gap:8px 18px}}.heure{{font-size:15px!important}}}}
@media(prefers-reduced-motion:reduce){{*,*::before,*::after{{animation:none!important;transition:none!important}}html{{scroll-behavior:auto}}}}
</style></head><body>
<header><div class="large"><a class="marque" href="#haut">Studio Atlas<span>Rimouski</span></a><nav aria-label="Sections"><a href="#prix">Prix</a><a href="#comparer">Comparer</a><a href="#tout">Ce qu’on sait faire</a><a href="#questions">Questions</a></nav><a class="btn" href="#projet">Mon projet</a></div></header>
<main id="haut">
<section class="scene" id="scene">
<svg class="fond" viewBox="0 0 1600 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="M0 232h1600v20H0z" fill="var(--ile)" opacity=".35"/><path d="M250 244q30 -12 70 -14q20 -12 48 -10q22 -14 50 -9q30 -12 62 -4q36 -14 74 -2q28 -9 58 1q40 -12 76 1q44 -8 80 5q46 -5 92 9q60 4 120 14q40 4 70 9z" fill="var(--ile)"/><path d="M0 240h1600v180H0z" fill="var(--eau)"/><path d="M80 268h210M420 286h150M700 262h240M1060 290h170M1330 268h200M230 318h160M560 334h260M960 322h140M1240 340h250" stroke="#fff" stroke-width="3" opacity=".28" stroke-linecap="round"/></svg>
<div class="large mots"><h1>{D("Votre site web, par un studio d'ici.")}</h1><div class="suite"><p>{D("À partir de 30 $ par mois, clé en main. On le crée, on l'héberge, on fait vos changements. Et si votre projet est plus gros qu'une page, on le bâtit aussi.")}</p><div class="act"><a class="btn" href="#projet">Parler de mon projet</a><a href="#prix">Voir les prix</a></div></div><p class="heure"><span id="heure">Touchez un commerce pour voir ce qu’on bâtirait.</span><button type="button" id="soir">Voir la rue le soir</button></p></div>
<div class="defile" id="defile">{svg}</div></section>
<div class="comptoir"><div class="puces" id="puces" role="group" aria-label="Choisir un commerce">{puces}</div></div>
<section class="large fiches" id="fiches" aria-live="polite">{fiches}</section>
<section class="prix" id="prix"><div class="large"><h2>{D("À 30 $, une belle page simple. Pour le reste, un outil bâti pour vous.")}</h2><p class="chapo">{D("Une page simple, belle et à jour règle la question pour bien des commerces. Dès qu'il faut compter, réserver ou vendre, il faut un outil, et on sait en bâtir.")}</p><ul class="pancartes">{"".join(pancarte(f, i) for i, f in enumerate(FORFAITS))}</ul>
<p class="inclus">{D("Dans tous les forfaits : l'hébergement, la sécurité, l'entretien, et votre portail pour changer vous-même un prix ou une heure, avec Face ID. Prix avant taxes.")}</p></div></section>
<section class="compare large" id="comparer"><h2>Ce que coûte la première année.</h2><p class="chapo">{D("Le prix d'un site, ce n'est pas seulement ce que vous payez au départ. C'est aussi qui s'en occupe après.")}</p><ol class="barres">
{barre(D("Un site acheté"), D("1 500 $ et plus"), 100, "", D("Un site simple se vend couramment de 1 500 $ à 5 000 $ au Québec. L'hébergement s'ajoute, et chaque changement se facture ou attend."))}
{barre(D("Une plateforme de boutique par abonnement"), D("environ 590 $"), 39, "", D("Près de 49 $ par mois, plus des frais sur chaque vente par carte. Et c'est vous qui montez la boutique, le soir, après la fermeture."))}
{barre(D("Studio Atlas, forfait Professionnel"), D("737 $"), 49, "nous", D("149 $ de création, puis 49 $ par mois. Fait, hébergé et corrigé par nous, avec votre formulaire."))}
{barre(D("Studio Atlas, forfait Essentiel"), D("459 $"), 31, "nous", D("99 $ de création, puis 30 $ par mois. Tout est compris : vous n'avez rien à monter ni à surveiller."))}</ol>
<p class="note">{D("Prix avant taxes, relevés en décembre 2026. Un site acheté vous appartient ; le nôtre est loué. C'est pour ça qu'il coûte peu au départ, et qu'on a tout intérêt à bien s'en occuper.")}</p></section>
<section class="tout" id="tout"><div class="large"><h2>{D("On ne fait pas juste des menus avec un horaire.")}</h2><p class="chapo">{D("Voici ce qu'on peut mettre sur votre site, ou bâtir derrière. Si ce que vous cherchez n'est pas dans la liste, demandez-le quand même.")}</p><p class="cle"><span class="i">Dans un forfait</span><span>Sur mesure</span></p><div class="cap">{cap}</div></div></section>
<section class="projet" id="projet"><div class="large vitrine"><div><h2>{D("Racontez-nous votre projet.")}</h2><p class="chapo" style="font-size:18px">{D("Une question ne vous engage à rien. On vous répond par écrit, avec ce qui se fait et ce que ça coûterait.")}</p><ol class="etapes">{"".join(f"<li><b>{a}</b>{b}</li>" for a, b in ETAPES)}</ol></div>
<form id="form"><label for="f-qui">Votre commerce<input id="f-qui" autocomplete="organization"></label><label for="f-ou">Où vous joindre<small>Téléphone ou courriel</small><input id="f-ou" autocomplete="email"></label><label for="f-quoi">{D("Qu'est-ce que vous aimeriez que votre site fasse ?")}<textarea id="f-quoi" placeholder="{D("Exemple : j'ai un casse-croûte et je manque toujours de fromage le vendredi soir.")}"></textarea></label><button class="btn" style="justify-content:center">Envoyer ma question</button><p class="merci" id="merci" hidden>{D("Ceci est une maquette : rien n'a été envoyé. Sur le vrai site, votre question arrive dans la console du studio.")}</p><p class="petit">{D("Ou écrivez-nous :")} <a href="mailto:{COURRIEL}">{COURRIEL}</a></p></form></div></section>
<section class="faq large" id="questions"><h2>Vous vous demandez peut-être.</h2><dl>{"".join(f"<div><dt>{a}</dt><dd>{b}</dd></div>" for a, b in FAQ)}</dl></section>
</main>
<footer><div class="large"><p><b>Studio Atlas Rimouski</b><br>{D("Des sites web pour les commerces de Rimouski et du Bas-Saint-Laurent.")}</p><p><a href="mailto:{COURRIEL}">{COURRIEL}</a><br><a href="{FACEBOOK}" target="_blank" rel="noopener">Notre page Facebook</a></p></div></footer>
<script>
{{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
// Un commerce choisi : dans la rue, dans les boutons ou dans l'adresse.
const choisir = (k, aller) => {{
  $$("#fiches article").forEach((a) => (a.hidden = a.dataset.k !== k));
  $$(".b").forEach((b) => b.classList.toggle("la", b.dataset.k === k));
  $$("#puces button").forEach((b) => {{ const la = b.dataset.k === k; b.setAttribute("aria-pressed", la); if (la) $("#puces").scrollTo({{ left: b.offsetLeft - innerWidth / 2 + b.offsetWidth / 2, behavior: "smooth" }}); }});
  const g = $(`.b[data-k="${{k}}"]`).getBoundingClientRect(), z = $("#defile");
  z.scrollTo({{ left: z.scrollLeft + g.left + g.width / 2 - innerWidth / 2, behavior: "smooth" }});
  if (aller) $("#puces").parentNode.scrollIntoView({{ behavior: "smooth", block: "start" }});
}};
$$(".b").forEach((b) => {{ b.addEventListener("click", () => choisir(b.dataset.k, innerWidth < 760)); b.addEventListener("keydown", (e) => {{ if (e.key === "Enter" || e.key === " ") {{ e.preventDefault(); choisir(b.dataset.k); }} }}); }});
$$("#puces button").forEach((b) => b.addEventListener("click", () => choisir(b.dataset.k)));
$(".b").classList.add("la");
$$("[data-projet]").forEach((a) => a.addEventListener("click", () => {{ if (!$("#f-qui").value && a.dataset.projet !== "Votre commerce") $("#f-qui").value = a.dataset.projet; }}));
$("#form").addEventListener("submit", (e) => {{ e.preventDefault(); $("#merci").hidden = false; }});
// L'inventaire du casse-croûte : chaque assiette retire ses ingrédients.
const depart = {{ "Patates": [26, 40, 15, "kg"], "Fromage en grains": [2.9, 8, 2.5, "kg"], "Pains": [34, 60, 20, ""], "Galettes": [30, 60, 15, ""], "Sauce": [7, 12, 3, "L"] }};
const recettes = {{ poutine: {{ "Patates": .4, "Fromage en grains": .15, "Sauce": .2 }}, burger: {{ "Pains": 1, "Galettes": 1 }}, trio: {{ "Pains": 1, "Galettes": 1, "Patates": .3 }} }};
const stock = Object.fromEntries(Object.entries(depart).map(([k, v]) => [k, v[0]])); let vendu = 0;
const peindre = () => {{
  $("#stock").innerHTML = Object.entries(depart).map(([n, [, max, seuil, u]]) => `<li class="${{stock[n] < seuil ? "bas" : ""}}"><span>${{n}}</span><i style="--s:${{seuil / max * 100}}%"><b style="width:${{stock[n] / max * 100}}%"></b></i><span>${{(u ? stock[n].toFixed(1).replace(".", ",") : Math.round(stock[n]))}} ${{u}}</span></li>`).join("");
  const bas = Object.keys(depart).filter((n) => stock[n] < depart[n][2]);
  $("#alerte").textContent = !vendu ? "Le trait jaune, c'est votre seuil d'alerte." : bas.length ? `À commander : ${{bas.map((n) => n.toLowerCase()).join(", ")}}.` : `${{vendu}} ${{vendu > 1 ? "assiettes vendues" : "assiette vendue"}}. Rien ne manque.`;
}};
const vendre = (q) => {{ for (const [n, x] of Object.entries(recettes[q])) stock[n] = Math.max(0, stock[n] - x); vendu++; }};
$$("[data-v]").forEach((b) => b.addEventListener("click", () => {{ if (b.dataset.v === "rush") for (let i = 0; i < 9; i++) vendre(["poutine", "burger", "trio"][i % 3]); else vendre(b.dataset.v); peindre(); }}));
peindre();
// L'heure de Rimouski : la rue s'allume quand le soleil est couché (48,45° N, 68,52° O).
const m = new Date(), an = Date.UTC(m.getUTCFullYear(), 0, 0), n = (m - an) / 864e5, decl = -23.44 * Math.cos(2 * Math.PI * (n + 10) / 365.25) * Math.PI / 180, B = 2 * Math.PI * (n - 81) / 364;
const eq = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B), h = m.getUTCHours() + m.getUTCMinutes() / 60 - 68.52 / 15 + eq / 60, lat = 48.45 * Math.PI / 180;
const haut = Math.asin(Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos((h - 12) * Math.PI / 12)) * 180 / Math.PI;
let nuit = haut < -3;
const ici = new Intl.DateTimeFormat("fr-CA", {{ timeZone: "America/Toronto", hour: "numeric", minute: "2-digit" }}).format(m);
$("#heure").textContent = innerWidth < 760 ? `Il est ${{ici}} à Rimouski.` : `Il est ${{ici}} à Rimouski. Touchez un commerce pour voir ce qu’on bâtirait.`;
const eclairer = () => {{ $("#scene").classList.toggle("nuit", nuit); $("#soir").textContent = nuit ? "Voir la rue de jour" : "Voir la rue le soir"; }};
$("#soir").addEventListener("click", () => {{ nuit = !nuit; eclairer(); }}); eclairer();
}}
</script></body></html>"""
open(os.path.join(os.environ.get("SORTIE", "/tmp"), "rue.html"), "w", encoding="utf-8").write(html); print(len(html))
