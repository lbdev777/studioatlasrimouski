#!/usr/bin/env python3
"""Générateur du site public de Studio Atlas Rimouski (phase 3).

    python3 outils/site.py        écrit toutes les pages publiques, le plan du site et robots.txt

Tout le site sort d'ici : un seul en-tête, un seul pied, et les forfaits lus dans worker/forfaits.json, la source que
le portail et la console lisent aussi. Changer un prix là-bas le change partout ; aucun prix n'est écrit ici en dur.
Aucun commerce inventé, aucune photo générée : le site montre le service, le portail (captures/) et nos engagements.
Les textes légaux viennent de outils/textes/. Aucun script n'est écrit dans les pages : seulement /atlas.js et /stats.js.
"""
import datetime, html, json, os, re
from urllib.parse import quote_plus

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(ICI)
SITE = "https://studioatlasrimouski.ca"
COURRIEL = "studioatlasrimouski@gmail.com"
JOUR = datetime.date.today().isoformat()
e = html.escape


def lire(chemin):
    return open(os.path.join(RACINE, chemin), encoding="utf-8").read()


def ecrire(chemin, texte):
    cible = os.path.join(RACINE, chemin)
    os.makedirs(os.path.dirname(cible), exist_ok=True)
    open(cible, "w", encoding="utf-8").write(texte)


def argent(v):
    """30 -> « 30 $ », 1172 -> « 1 172 $ », 49.5 -> « 49,50 $ » (espaces insécables)."""
    entier, cents = divmod(round(v * 100), 100)
    s = f"{entier:,}".replace(",", "\u00a0")
    return s + (",%02d" % cents if cents else "") + "\u00a0$"


# ───────────────────────────── Forfaits (source unique : worker/forfaits.json) ─────────────────────────────
F = json.loads(lire("worker/forfaits.json"))
FORFAITS = F["forfaits"]
PAYANTS = [f for f in FORFAITS if f["mois"] is not None]      # Sur mesure n'a pas de prix : il est sur soumission
FORFAIT = {f["cle"]: f for f in FORFAITS}
OPTIONS = F["options"]
OPTION = {o["cle"]: o for o in OPTIONS}
HORS, GARANTIE, SIMPLE = F["horsForfait"], F["garantie"], F["modificationSimple"]
PREMIER = PAYANTS[0]


def cout(forfait, options=(), annuel=False, apercu=False):
    """Le même calcul que le calculateur de la page (atlas.js) : (à la signature, par mois, 12 premiers mois)."""
    p = FORFAIT[forfait]
    opt = sum(OPTION[k]["mois"] for k in options)
    if annuel:                                                 # 12 mois pour le prix de 10, création offerte ; les options restent au mois
        return p["mois"] * F["annuel"]["moisPayes"], opt, p["mois"] * F["annuel"]["moisPayes"] + opt * 12
    creation = F["apercuGarde"]["creation"] if apercu and forfait in F["apercuGarde"]["forfaits"] else p["creation"]
    return creation, p["mois"] + opt, creation + (p["mois"] + opt) * 12


# ───────────────────────────── Gabarit commun ─────────────────────────────
LOGO = ('<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="#D22B1F"/>'
        '<path fill="#fff" d="M27.5 14h9L50 50h-8.6l-2.5-7.4H25.1L22.6 50H14zm4.5 8.6-4.5 13.3h9z"/></svg>')
APERCU = "/demande-apercu"
MENU = [("/notre-service", "Notre service"), ("/forfaits", "Forfaits"), ("/engagements", "Engagements"), ("/a-propos", "À propos"), ("/contact", "Contact")]
SANS_JS = ('<noscript><style>@media (max-width:1019px){.menu-b{display:none!important}.tete .w{flex-wrap:wrap}'
           '.menu{display:flex!important;position:static;flex-direction:row;flex-wrap:wrap;border:0;padding:0 0 10px;width:100%;box-shadow:none}}'
           '.etapes-nav,.etape-compte,#calcul-zone{display:none!important}.etape{display:block!important}</style></noscript>')


def haut(courant):
    lien = lambda h, t, c="": '<li%s><a href="%s"%s>%s</a></li>' % (c, h, ' aria-current="page"' if h == courant else "", t)
    liens = lien("/", "Accueil", ' class="menu-acc"') + "".join(lien(h, t) for h, t in MENU) + lien("/client", "Accès client", ' class="menu-client"')
    return ('<a class="saut" href="#contenu">Aller au contenu</a>\n<header class="tete"><div class="w">\n'
            ' <a class="logo" href="/" aria-label="Studio Atlas Rimouski, accueil">%s<span>Studio Atlas <small>Rimouski</small></span></a>\n'
            ' <nav aria-label="Navigation principale"><ul class="menu" id="menu">%s</ul></nav>\n'
            ' <a class="btn btn-rouge tete-btn" href="%s">Aperçu gratuit</a>\n'
            ' <button class="menu-b" type="button" aria-expanded="false" aria-controls="menu">Menu</button>\n'
            '</div></header>') % (LOGO, liens, APERCU)


def bas():
    col = lambda titre, liens: '<div><h2>%s</h2><ul>%s</ul></div>' % (titre, "".join('<li><a href="%s">%s</a></li>' % l for l in liens))
    return ('<footer class="pied"><div class="w">\n <div class="pied-g">\n'
            '  <div class="pied-nous"><a class="logo" href="/">%s<span>Studio Atlas <small>Rimouski</small></span></a>'
            '<p>Le site web de votre commerce, créé et entretenu pour vous. Rimouski et le Bas-Saint-Laurent.</p>'
            '<p><a href="mailto:%s">%s</a></p></div>\n  %s\n  %s\n  %s\n  %s\n </div>\n'
            ' <p class="pied-bas"><span>© %s Studio Atlas Rimouski</span><span>Prix en dollars canadiens, avant taxes.</span></p>\n'
            '</div></footer>') % (
        LOGO, COURRIEL, COURRIEL,
        col("Le service", [("/notre-service", "Notre service"), ("/forfaits", "Forfaits et prix"), ("/forfaits#calculer", "Calculer mon prix"), (APERCU, "Demander mon aperçu"), ("/client", "Accès client")]),
        col("La confiance", [("/engagements", "Nos engagements"), ("/cybersecurite", "Sécurité"), ("/conditions", "Conditions"), ("/confidentialite", "Confidentialité")]),
        col("Le studio", [("/a-propos", "À propos"), ("/partenaires", "Partenaires"), ("/contact", "Nous écrire")]),
        col("Par métier", [("/" + m["fichier"], m["court"]) for m in METIERS]),
        JOUR[:4])


def propre(chemin):
    """index.html -> « / », forfaits.html -> « /forfaits » : l'adresse publique d'une page."""
    return "/" + re.sub(r"\.html$", "", chemin.replace("index.html", ""))


PAGES_ECRITES = []


def page(chemin, titre, description, corps, courant="", index=True, schema=None, donnees=None):
    """Écrit une page complète. donnees : {id: objet} posés en blocs JSON (jamais exécutés)."""
    adresse = SITE + propre(chemin)
    tete = ['<!DOCTYPE html>', '<html lang="fr-CA">', '<head>', '<meta charset="utf-8">', '<meta name="viewport" content="width=device-width, initial-scale=1">',
            '<title>%s</title>' % e(titre), '<meta name="description" content="%s">' % e(description)]
    tete += ['<link rel="canonical" href="%s">' % adresse] if index else ['<meta name="robots" content="noindex">']
    tete += ['<meta property="og:type" content="website">', '<meta property="og:site_name" content="Studio Atlas Rimouski">', '<meta property="og:locale" content="fr_CA">',
             '<meta property="og:title" content="%s">' % e(titre), '<meta property="og:description" content="%s">' % e(description), '<meta property="og:url" content="%s">' % adresse,
             '<meta property="og:image" content="%s/og.png">' % SITE, '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">',
             '<meta name="twitter:card" content="summary_large_image">', '<meta name="theme-color" content="#D22B1F">', '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
             '<link rel="preload" href="/fonts/archivo.woff2" as="font" type="font/woff2" crossorigin>',
             '<link rel="stylesheet" href="/atlas.css">', SANS_JS, '<script src="/atlas.js" defer></script>', '<script src="/stats.js" defer></script>']
    if schema:
        tete.append('<script type="application/ld+json">%s</script>' % json.dumps(schema, ensure_ascii=False))
    for cle, objet in (donnees or {}).items():
        tete.append('<script type="application/json" id="%s">%s</script>' % (cle, json.dumps(objet, ensure_ascii=False).replace("<", "\\u003c")))
    tete.append('</head>')
    doc = "\n".join(tete) + "\n<body>\n" + haut(courant) + '\n<main id="contenu">\n' + corps.strip() + "\n</main>\n" + bas() + "\n</body>\n</html>\n"
    # Les pages sont servies sans « .html » : un lien écrit avec l'extension (textes approuvés) vise tout de suite la bonne adresse.
    ecrire(chemin, re.sub(r'(href|action)="/([a-z0-9-]+)\.html', r'\1="/\2', doc))
    PAGES_ECRITES.append((chemin, index))


def depart(ident, bouton=""):
    """Le début de la demande d'aperçu : le nom du commerce accompagne le visiteur jusqu'au formulaire. Fonctionne sans JavaScript."""
    return ('<form class="depart" action="%s" method="get"><label for="%s">Le nom de votre commerce</label>'
            '<div><input id="%s" name="commerce" type="text" maxlength="160" autocomplete="organization" enterkeyhint="go">'
            '<button class="btn %s" type="submit">Demander mon aperçu</button></div></form>') % (APERCU, ident, ident, bouton)


def faq(questions):
    return '<div class="faq">%s</div>' % "".join('<details><summary>%s</summary><p>%s</p></details>' % (q, r) for q, r in questions)


CAPTURES = {
    "connexion": ("L'entrée du portail sur un cellulaire : le nom du commerce et un seul bouton, Entrer, qui ouvre Face ID ou l'empreinte", "On entre avec son visage ou son empreinte."),
    "accueil": ("L'accueil du portail : le site tel qu'il est en ligne, son adresse, le forfait et les modifications qu'il reste ce mois-ci", "Tout votre site d'un coup d'œil."),
    "horaire": ("La page Horaire du portail : les heures d'ouverture, jour par jour, à modifier soi-même", "Vous changez ce qui change souvent."),
    "demande": ("Une demande dans le portail : le temps qu'il reste, les étapes franchies, puis la conversation et la photo jointe", "Ou vous nous le demandez."),
}


def capture(nom, charge="lazy"):
    """Une vraie capture du portail (cellulaire 390 × 844, à deux fois la densité)."""
    return '<span class="tel"><img src="/captures/portail-%s.jpg" width="780" height="1688" alt="%s" loading="%s" decoding="async"></span>' % (nom, e(CAPTURES[nom][0]), charge)


def prix_mois(f):
    return '<span class="prix">%s <small>par mois</small></span>' % argent(f["mois"]) if f["mois"] is not None else '<span class="prix prix-mots">Sur soumission</span>'


QUESTIONS = [
    ("Est-ce vraiment %s par mois ?" % argent(PREMIER["mois"]),
     "Oui, avant taxes, pour le forfait %s : un site d'une page, l'hébergement, l'entretien, la sécurité, votre portail et %d modifications simples par mois, faites par nous. Les frais de création sont de %s. "
     "Le nom de domaine (votrecommerce.ca) n'est pas compris : vous branchez le vôtre sans frais, ou on s'en occupe pour %s par mois." % (PREMIER["nom"], PREMIER["modifs"], argent(PREMIER["creation"]), argent(OPTION["domaine"]["mois"]))),
    ("Qu'est-ce qu'une modification simple ?",
     "%s Par exemple : %s. Une nouvelle page, une nouvelle section ou une nouvelle fonction n'en sont pas : on vous donne alors un prix avant de commencer. <a href=\"/forfaits#modification\">Voir la définition complète</a>." % (SIMPLE["definition"], ", ".join(x[0].lower() + x[1:] for x in SIMPLE["exemples"][:4]))),
    ("Et si ma modification n'est pas faite en %d heures ?" % GARANTIE["heures"],
     "On vous rembourse l'abonnement du mois. Les %d heures commencent quand on a tout ce qu'il faut pour faire le changement, et l'heure de votre message fait foi. Les détails sont dans <a href=\"/engagements#garantie\">nos engagements</a>." % GARANTIE["heures"]),
    ("Est-ce que je peux changer mon site moi-même ?",
     "Oui, si vous en avez envie. Vous ouvrez votre portail sur votre cellulaire, vous entrez avec Face ID ou votre empreinte, et vous changez votre horaire, vos prix ou une annonce. Ces changements-là ne comptent pas dans vos modifications du mois. Et si vous préférez ne toucher à rien, vous nous écrivez."),
    ("Je ne connais rien aux sites web. C'est grave ?", "Non, c'est fait pour ça. Vous n'avez rien à installer, rien à héberger et rien à apprendre : vous nous dites ce qui change, et on s'en occupe."),
    ("Est-ce que je suis engagé longtemps ?", "Le contrat dure %d mois, puis continue de mois en mois. Vous pouvez annuler avant : vous payez alors seulement le mois commencé et les frais de création qui vous avaient été offerts, sans autre pénalité." % F["engagement"]["mois"]),
    ("J'ai déjà une page Facebook. Pourquoi un site ?", "Gardez-la, elle est utile. Votre site, c'est une adresse à votre nom que Google peut afficher, avec vos services et vos prix au complet, et qui ne disparaît pas dans un fil d'actualité."),
    ("À qui appartient le site ?", "Vos textes, vos photos et votre logo sont à vous. Le site lui-même est loué : si vous arrêtez, on le met hors ligne et on vous renvoie votre contenu sur demande."),
    ("Quelles villes servez-vous ?", "Rimouski, Le Bic, Pointe-au-Père, Sainte-Luce, Saint-Anaclet, Sainte-Blandine, Saint-Narcisse, Saint-Fabien, Mont-Joli et les environs. Tout se fait par écrit, alors on travaille aussi avec les commerces d'ailleurs au Bas-Saint-Laurent."),
]

ETAPES_DEBUT = [
    ("Vous demandez votre aperçu.", "Le nom de votre commerce, ce que vous faites et comment vous joindre. Deux minutes."),
    ("On vous répond en un jour ouvrable.", "On regarde ce que votre commerce affiche déjà, puis on confirme avec vous ce qu'il nous faut et le moment où votre aperçu sera prêt."),
    ("Vous recevez un aperçu de votre site.", "Votre nom, votre horaire, vos services : pas un modèle rempli de faux textes. Il est privé, sur un lien que vous seul recevez."),
    ("Vous décidez.", "S'il vous plaît, on le met en ligne à votre adresse. Sinon, on l'efface et vous ne devez rien."),
]


def suite(items, classe="suite-n"):
    return '<ol class="%s">%s</ol>' % (classe, "".join('<li><h3>%s</h3><p>%s</p></li>' % x for x in items))


# ───────────────────────────── Accueil ─────────────────────────────
def accueil():
    rangs = "".join(
        '<li><h3><a href="/forfaits#%s">%s</a></h3><p class="fl-prix">%s</p><p class="fl-pour">%s</p><p class="fl-sec">%s</p><p class="fl-mod">%s</p></li>' % (
            f["cle"], f["nom"], prix_mois(f), e(f["pour"]),
            "Jusqu'à %d sections" % f["sections"] if f["sections"] else "Sections selon le projet",
            "%d modifications simples par mois, faites par nous" % f["modifs"] if f["modifs"] else "Modifications selon la soumission") for f in FORFAITS)
    corps = f'''
<section class="hero"><div class="hero-mots">
 <h1>Votre site web, fait et entretenu pour vous.</h1>
 <p class="chapo">Studio Atlas crée le site de votre commerce, l'héberge et le tient à jour. Vous n'avez rien à apprendre ni à gérer : vous nous dites ce qui change, et c'est fait.</p>
 <p class="tarif"><span>À partir de</span> <b>{argent(PREMIER["mois"])}</b> <span>par mois</span></p>
 <p class="petit">Frais de création de {argent(PREMIER["creation"])}. Prix avant taxes. <a href="/forfaits">Voir les forfaits</a></p>
</div>
<div class="hero-demande">
 <h2>Voyez ce qu'on ferait pour votre commerce.</h2>
 <p>On prépare un aperçu de votre site, à la main, à partir de vos vraies informations. C'est gratuit, et vous ne vous engagez à rien.</p>
 {depart("commerce-haut")}
</div></section>

<section class="bande" aria-labelledby="t-qui"><div class="w">
 <h2 id="t-qui" class="titre-large">On s'occupe du site. Vous vous occupez de vos clients.</h2>
 <div class="partage">
  <div class="partage-listes">
   <div><h3>Ce qu'on fait pour vous</h3><ul class="liste">
    <li>Votre site : sa conception, sa mise en forme et son adaptation au cellulaire.</li>
    <li>L'hébergement, le cadenas HTTPS, les mises à jour de sécurité et les sauvegardes.</li>
    <li>Vos modifications : un prix, un horaire, une photo à remplacer. C'est en ligne en {GARANTIE["heures"]} heures, ou votre mois est remboursé.</li>
    <li>Le branchement de votre nom de domaine.</li></ul></div>
   <div><h3>Ce que vous faites</h3><ul class="liste">
    <li>Vous nous écrivez ce qui change, par texto, par courriel ou dans votre portail.</li>
    <li>Si vous en avez envie, vous changez vous-même votre horaire, vos prix ou une annonce, depuis votre cellulaire.</li>
    <li>C'est tout.</li></ul>
    <p class="suite"><a href="/notre-service">Voir comment fonctionne le service</a></p></div>
  </div>
  <figure class="duo">{capture("accueil")}{capture("horaire")}
   <figcaption>Votre portail, sur votre cellulaire. On y entre avec Face ID ou son empreinte.</figcaption></figure>
 </div>
</div></section>

<section class="bande bande-brume" aria-labelledby="t-debut"><div class="w rail">
 <div><h2 id="t-debut">Tout commence par un aperçu de votre site.</h2>
  <p class="chapo">Pas le site d'un autre commerce : le vôtre. Vous le voyez avant de payer quoi que ce soit.</p>
  <p class="suite"><a class="btn btn-rouge" href="{APERCU}">Demander mon aperçu</a></p></div>
 {suite(ETAPES_DEBUT)}
</div></section>

<section class="bande" aria-labelledby="t-forfaits"><div class="w">
 <div class="entete-prix"><h2 id="t-forfaits">Trois forfaits. Les prix sont écrits d'avance.</h2>
  <p class="chapo">Des frais de création une seule fois, puis un prix par mois qui comprend l'hébergement, l'entretien, votre portail et des modifications faites par nous.</p></div>
 <ul class="forfaits-l">{rangs}</ul>
 <p class="suite"><a class="btn" href="/forfaits">Comparer les forfaits</a><a href="/forfaits#calculer">Calculer ce que je paierais la première année</a></p>
</div></section>

<section class="bande bande-noire" aria-labelledby="t-paroles"><div class="w rail">
 <div><h2 id="t-paroles">Ce qu'on promet, et ce qu'on ne promet pas.</h2>
  <p class="suite"><a href="/engagements">Lire tous nos engagements</a></p></div>
 <dl class="paroles">
  <div><dt>{GARANTIE["heures"]} heures, ou votre mois est remboursé.</dt><dd>Une modification comprise dans votre forfait est en ligne en {GARANTIE["heures"]} heures. Sinon, on vous rembourse l'abonnement du mois.</dd></div>
  <div><dt>Un prix écrit avant tout travail en plus.</dt><dd>Une nouvelle section, une nouvelle fonction : on vous donne le prix et le délai, et rien ne commence sans votre accord.</dd></div>
  <div><dt>Votre contenu reste à vous.</dt><dd>Vos textes, vos photos, votre logo et les demandes de vos clients vous appartiennent.</dd></div>
  <div><dt>Aucun résultat promis.</dt><dd>On ne promet ni ventes, ni appels, ni position dans Google. On promet ce qu'on contrôle : votre site, sa sécurité et vos changements.</dd></div>
 </dl>
</div></section>

<section class="bande" aria-labelledby="t-questions"><div class="w rail">
 <div><h2 id="t-questions">Les questions qu'on nous pose.</h2>
  <p class="chapo">Une autre question ? <a href="/contact">Écrivez-nous</a> : on répond en un jour ouvrable.</p></div>
 {faq(QUESTIONS)}
</div></section>

<section class="bande bande-rouge" aria-labelledby="t-fin"><div class="w rail">
 <div><h2 id="t-fin">Commencez par voir votre site.</h2>
  <p class="chapo">Un aperçu préparé pour votre commerce, gratuit et sans engagement.</p></div>
 {depart("commerce-bas")}
</div></section>
'''
    schema = {"@context": "https://schema.org", "@graph": [
        {"@type": "ProfessionalService", "@id": SITE + "/#studio", "name": "Studio Atlas Rimouski", "url": SITE + "/", "image": SITE + "/og.png", "email": COURRIEL,
         "description": "Studio web de Rimouski : la création, l'hébergement et l'entretien du site web des commerces du Bas-Saint-Laurent, par abonnement mensuel.",
         "priceRange": "À partir de %d $ par mois" % PREMIER["mois"], "address": {"@type": "PostalAddress", "addressLocality": "Rimouski", "addressRegion": "QC", "addressCountry": "CA"},
         "areaServed": [{"@type": "City", "name": v} for v in ["Rimouski", "Le Bic", "Pointe-au-Père", "Sainte-Luce", "Saint-Anaclet-de-Lessard", "Mont-Joli"]]},
        {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": re.sub(r"<[^>]+>", "", r)}} for q, r in QUESTIONS]}]}
    page("index.html", "Site web pour commerce à Rimouski, créé et entretenu, dès %d $ par mois | Studio Atlas" % PREMIER["mois"],
         "Studio Atlas crée, héberge et tient à jour le site web de votre commerce à Rimouski, à partir de %d $ par mois. Demandez l'aperçu gratuit de votre site : vous ne payez rien avant de l'avoir vu." % PREMIER["mois"],
         corps, courant="/", schema=schema)


# ───────────────────────────── Notre service ─────────────────────────────
SECTIONS_PAGE = [
    ("Votre nom et votre téléphone", "Tout en haut, avec un bouton pour vous appeler en un toucher."),
    ("Votre présentation", "Qui vous êtes et ce que vous faites, en quelques phrases."),
    ("Vos services et vos prix", "Une liste claire, que vous tenez à jour ou qu'on tient à jour pour vous."),
    ("Vos photos", "Les vôtres. Jamais des photos d'un autre commerce."),
    ("Votre horaire", "Jour par jour, avec les jours fériés et les fermetures."),
    ("Vos coordonnées", "L'adresse, la carte et le bouton Itinéraire."),
]
METHODE = [
    ("On part de votre commerce.", "Votre demande, ce que vous affichez déjà (votre page Facebook, votre enseigne, votre menu) et ce que vous nous dites."),
    ("On prépare votre aperçu.", "Un vrai site, à votre nom, sur un lien privé. Il n'apparaît pas dans Google et il n'est jamais présenté comme votre site officiel."),
    ("Vous corrigez.", "Deux rondes de révisions sont comprises : un texte, une photo, une couleur. Vous nous le dites, on ajuste."),
    ("On met en ligne.", "À votre nom de domaine. Si vous en avez déjà un, on le branche sans frais."),
    ("On reste là.", "Vos modifications, la sécurité, les sauvegardes : chaque mois, tant que vous êtes client."),
]
PORTAIL = [
    ("connexion", "Votre portail est à l'adresse de votre site, suivie de /admin. La première fois, vous entrez un code qu'on vous remet. Ensuite, votre visage ou votre empreinte suffit. Sur un ordinateur, un mot de passe fait le même travail."),
    ("accueil", "L'état de votre site, vos demandes en cours, votre forfait et les modifications qu'il vous reste ce mois-ci."),
    ("horaire", "Votre horaire, vos prix, une annonce : vous voyez l'aperçu, vous confirmez, et c'est en ligne. Ces changements-là ne comptent pas dans vos modifications du mois. Une erreur ? Vous revenez en arrière en un geste."),
    ("demande", "Vous écrivez ce qu'il faut changer et vous joignez une photo au besoin. Vous voyez où en est votre demande, et le temps qu'il reste sur les %d heures." % GARANTIE["heures"]),
]


def service():
    schema_page = "".join('<li><b>%s</b><span>%s</span></li>' % x for x in SECTIONS_PAGE)
    ecrans = "".join('<li>%s<h3>%s</h3><p>%s</p></li>' % (capture(k), CAPTURES[k][1], t) for k, t in PORTAIL)
    corps = f'''
<section class="entete-page"><div class="w">
 <h1>Un site web dont quelqu'un s'occupe.</h1>
 <p class="chapo">Studio Atlas ne vous remet pas un site pour vous laisser seul avec lui. On le crée, on l'héberge et on le tient à jour, mois après mois. Voici comment ça se passe, de votre première demande à votre centième changement.</p>
 <p class="suite"><a class="btn btn-rouge" href="{APERCU}">Demander mon aperçu</a><a href="/forfaits">Voir les forfaits</a></p>
</div></section>

<section class="bande bande-brume" id="site" aria-labelledby="t-site"><div class="w rail">
 <div><h2 id="t-site">Ce qu'il y a sur votre site.</h2>
  <p class="chapo">Une page que vos clients parcourent du pouce, faite de sections. Une section, c'est une partie de la page qui répond à une question.</p>
  <p>Le forfait {FORFAITS[0]["nom"]} en compte jusqu'à {FORFAITS[0]["sections"]}, le {FORFAITS[1]["nom"]} jusqu'à {FORFAITS[1]["sections"]} et le {FORFAITS[2]["nom"]} jusqu'à {FORFAITS[2]["sections"]}. On choisit avec vous celles qui servent votre commerce : un formulaire de demande, une galerie, vos questions fréquentes.</p></div>
 <ol class="schema" aria-label="Les sections d'un site, de haut en bas">{schema_page}</ol>
</div></section>

<section class="bande" id="portail" aria-labelledby="t-portail"><div class="w">
 <h2 id="t-portail" class="titre-large">Votre portail : vous changez ce que vous voulez, ou vous nous le demandez.</h2>
 <p class="chapo">Ce sont de vraies captures du portail de Studio Atlas, sur un cellulaire.</p>
 <ol class="ecrans">{ecrans}</ol>
 <div class="deux marge">
  <div><h3>Vous n'êtes pas obligé d'y toucher.</h3><p>Le portail est là si vous en avez envie. Sinon, un texto ou un courriel suffit : on fait la modification pour vous, et elle est comptée dans celles de votre forfait.</p></div>
  <div><h3>Vos employés peuvent y avoir accès.</h3><p>Chacun entre avec son propre accès, limité à ce qui le concerne. Un employé part ? Son accès se retire à l'instant.</p></div>
 </div>
</div></section>

<section class="bande bande-brume" id="methode" aria-labelledby="t-methode"><div class="w rail">
 <div><h2 id="t-methode">Comment on crée votre site.</h2>
  <p class="chapo">Chaque site part du commerce : ses mots, ses photos, ses couleurs. Vous voyez le résultat avant de payer.</p></div>
 {suite(METHODE)}
</div></section>

<section class="bande" id="apres" aria-labelledby="t-apres"><div class="w rail">
 <div><h2 id="t-apres">Une fois en ligne, voici comment ça se passe.</h2>
  <p class="chapo">Un site qu'on ne touche plus devient vite faux : un prix périmé, un horaire d'été en plein hiver. Le vôtre reste à jour.</p></div>
 <dl class="paroles paroles-clair">
  <div><dt>Un mardi ordinaire</dt><dd>Votre fournisseur monte ses prix. Vous nous écrivez le nouveau prix. C'est en ligne en {GARANTIE["heures"]} heures, souvent bien avant, et c'est une modification comprise dans votre forfait.</dd></div>
  <div><dt>La veille d'un congé</dt><dd>Il est 21 h et vous décidez de fermer demain. Vous ouvrez votre portail et vous changez l'horaire vous-même. C'est en ligne tout de suite.</dd></div>
  <div><dt>Quand vous voulez du nouveau</dt><dd>Une nouvelle section, une promotion de printemps. C'est un travail hors forfait : on vous écrit le prix avant de commencer ({argent(HORS["prix"])} par tranche de {HORS["minutes"]} minutes), et rien ne commence sans votre accord.</dd></div>
  <div><dt>Si quelque chose cloche</dt><dd>Vous nous écrivez. On répond en un jour ouvrable, et une panne qui dépend de nous passe avant tout le reste.</dd></div>
  <div><dt>Après douze mois</dt><dd>Vous continuez de mois en mois. Vous pouvez arrêter avec {F["engagement"]["preavisJours"]} jours d'avis, et on vous renvoie vos textes et vos photos sur demande.</dd></div>
 </dl>
</div></section>

<section class="bande bande-noire" aria-labelledby="t-qui"><div class="w rail">
 <div><h2 id="t-qui">Qui vous répond.</h2></div>
 <div class="prose-large">
  <p>Chaque client a un responsable attitré. C'est lui qui construit votre site, qui le connaît et qui répond à vos messages. Il n'y a pas de centre d'appels, pas de billet de soutien, pas de file d'attente.</p>
  <p>Studio Atlas Rimouski est un petit studio web de Rimouski. On préfère vous le dire plutôt que de vous montrer des photos d'une équipe qui n'existe pas.</p>
  <p class="suite"><a href="/engagements">Lire nos engagements</a><a href="/a-propos">À propos du studio</a></p>
 </div>
</div></section>

<section class="bande bande-rouge" aria-labelledby="t-fin"><div class="w rail">
 <div><h2 id="t-fin">Voyez ce que ça donnerait pour vous.</h2>
  <p class="chapo">Un aperçu préparé pour votre commerce, gratuit et sans engagement.</p></div>
 {depart("commerce-bas")}
</div></section>
'''
    page("notre-service.html", "Notre service : création, portail et entretien de votre site | Studio Atlas Rimouski",
         "Comment Studio Atlas crée le site de votre commerce, ce que vous pouvez y changer vous-même depuis votre cellulaire, ce qu'on fait pour vous chaque mois et ce qui se passe après la mise en ligne.",
         corps, courant="/notre-service")


# ───────────────────────────── Forfaits ─────────────────────────────
def forfaits():
    cellule = lambda f, k: ("Jusqu'à %d" % f["sections"] if f["sections"] else "Selon le projet") if k == "sections" else ("%d par mois" % f["modifs"] if f["modifs"] else "Selon la soumission")
    colonnes = "".join(
        '<article class="forfait" id="%s"><h2>%s</h2><p class="forfait-pour">%s</p>%s<p class="forfait-creation">%s</p>'
        '<dl><div><dt>Sections</dt><dd>%s</dd></div><div><dt>Modifications simples faites par nous</dt><dd>%s</dd></div></dl>'
        '<ul class="liste">%s</ul>%s<p class="suite"><a class="btn%s" href="%s?forfait=%s">%s</a></p></article>' % (
            f["cle"], f["nom"], e(f["pour"]), prix_mois(f),
            "Création : %s, une seule fois" % argent(f["creation"]) if f["creation"] is not None else "Prix et délai remis par écrit avant de commencer",
            cellule(f, "sections"), cellule(f, "modifs"),
            "".join("<li>%s</li>" % e(x) for x in f["inclus"] if not re.search(r"sections$|^Jusqu'à \d+ sections|modifications simples par mois", x)),
            '<p class="precision">%s</p>' % e(f["precision"]) if f.get("precision") else "",
            "" if f["mois"] is None else " btn-rouge", APERCU, f["cle"],
            "Demander une soumission" if f["mois"] is None else "Demander mon aperçu") for f in FORFAITS)
    choix = "".join('<label class="choix"><input type="radio" name="forfait" value="%s"%s><span><b>%s</b> %s par mois</span></label>' % (f["cle"], " checked" if i == 0 else "", f["nom"], argent(f["mois"])) for i, f in enumerate(PAYANTS))
    options = "".join('<label class="choix"><input type="checkbox" name="o-%s"><span><b>%s</b> %s par mois<small>%s</small></span></label>' % (o["cle"], e(o["nom"]), argent(o["mois"]), e(o["detail"])) for o in OPTIONS)
    a, b, c = cout("essentiel"), cout("professionnel", ["domaine"]), cout("signature", ["mention"], annuel=True)
    exemples = [
        ("%s, payé au mois" % FORFAIT["essentiel"]["nom"], a, "%s de création + 12 × %s" % (argent(a[0]), argent(a[1]))),
        ("%s avec le nom de domaine clé en main" % FORFAIT["professionnel"]["nom"], b, "%s de création + 12 × %s" % (argent(b[0]), argent(b[1]))),
        ("%s payé à l'année, sans la mention" % FORFAIT["signature"]["nom"], c, "10 × %s de forfait, création offerte + 12 × %s d'option" % (argent(FORFAIT["signature"]["mois"]), argent(c[1]))),
    ]
    calculs = "".join('<tr><th scope="row">%s<small>%s</small></th><td>%s</td><td>%s</td><td class="t-prix"><b>%s</b></td></tr>' % (n, p, argent(x[0]), argent(x[1]), argent(x[2])) for n, x, p in exemples)
    questions = [QUESTIONS[0], QUESTIONS[2], QUESTIONS[5],
                 ("Est-ce que les prix peuvent changer ?", "Le prix de votre forfait est écrit dans votre contrat. Il ne change pas pendant vos %d premiers mois." % F["engagement"]["mois"]),
                 ("Qu'est-ce qui n'est jamais compris ?", "Les taxes, le nom de domaine si vous voulez qu'on s'en occupe, et tout outil fourni par un tiers dans un projet sur mesure, que vous payez directement à son fournisseur.")]
    corps = f'''
<section class="entete-page"><div class="w">
 <h1>Trois forfaits, et le sur-mesure.</h1>
 <p class="chapo">Des frais de création une seule fois, puis un abonnement par mois pour l'hébergement, l'entretien, votre portail et des modifications faites par nous. Tous les prix sont avant taxes.</p>
 <p class="suite"><a class="btn" href="#calculer">Calculer mon prix</a><a href="#modification">Ce qu'est une modification simple</a></p>
</div></section>

<section class="bande bande-serre" aria-label="Les forfaits"><div class="w"><div class="forfaits">{colonnes}</div></div></section>

<section class="bande bande-brume" id="modification" aria-labelledby="t-modif"><div class="w rail">
 <div><h2 id="t-modif">Ce qu'on appelle une modification simple.</h2>
  <p class="chapo">{e(SIMPLE["definition"])}</p></div>
 <div>
  <div class="cotes">
   <div><h3>C'en est une</h3><ul class="liste">{"".join("<li>%s</li>" % e(x) for x in SIMPLE["exemples"])}</ul></div>
   <div><h3>Ce n'en est pas une</h3><ul class="liste liste-non">{"".join("<li>%s</li>" % e(x) for x in SIMPLE["exclus"])}</ul></div>
  </div>
  <dl class="paroles paroles-clair marge">
   <div><dt>Vos propres changements ne comptent pas.</dt><dd>Ce que vous changez vous-même dans votre portail (votre horaire, un prix, une annonce) ne touche pas à vos modifications du mois. Vous pouvez le faire aussi souvent que vous voulez.</dd></div>
   <div><dt>Nos erreurs non plus.</dt><dd>Corriger une erreur qui vient de nous ne compte jamais dans votre forfait.</dd></div>
   <div><dt>Au-delà, on vous donne un prix d'abord.</dt><dd>Une modification de plus ce mois-ci, ou un travail qui n'est pas une modification simple : c'est {argent(HORS["prix"])} par tranche de {HORS["minutes"]} minutes. On vous écrit le prix et le délai avant de commencer. Rien n'est fait ni facturé sans votre accord.</dd></div>
   <div><dt>La garantie de {GARANTIE["heures"]} heures.</dt><dd>Une modification comprise dans votre forfait est en ligne en {GARANTIE["heures"]} heures, ou votre mois est remboursé. <a href="/engagements#garantie">Voir les conditions</a>.</dd></div>
  </dl>
 </div>
</div></section>

<section class="bande" id="calculer" aria-labelledby="t-calcul"><div class="w rail">
 <div><h2 id="t-calcul">Ce que vous paierez la première année.</h2>
  <p class="chapo">Choisissez un forfait : le calcul se fait sous vos yeux, avec les mêmes prix que ci-dessus.</p>
  <table class="calculs"><caption>Trois calculs faits au long</caption>
   <thead><tr><th scope="col">Forfait</th><th scope="col">À la signature</th><th scope="col">Par mois</th><th scope="col" class="t-prix">12 premiers mois</th></tr></thead><tbody>{calculs}</tbody></table>
 </div>
 <div id="calcul-zone"><form id="calcul" class="calcul" autocomplete="off">
  <fieldset><legend>Votre forfait</legend>{choix}</fieldset>
  <fieldset><legend>Votre paiement</legend>
   <label class="choix"><input type="radio" name="paiement" value="mensuel" checked><span><b>Au mois</b></span></label>
   <label class="choix"><input type="radio" name="paiement" value="annuel"><span><b>À l'année</b> {F["annuel"]["moisCouverts"]} mois pour le prix de {F["annuel"]["moisPayes"]}, création offerte</span></label></fieldset>
  <fieldset><legend>Options</legend>{options}
   <label class="choix" id="l-apercu"><input type="checkbox" name="apercu"><span><b>Je garde l'aperçu qu'on m'a préparé</b> Création à {argent(F["apercuGarde"]["creation"])} avec le forfait {FORFAIT[F["apercuGarde"]["forfaits"][0]]["nom"]}</span></label></fieldset>
  <div class="total" id="total" aria-live="polite">
   <p id="t-forfait"></p>
   <dl><div><dt id="t-depart-l">À la signature</dt><dd id="t-depart"></dd></div><div><dt id="t-mois-l">Ensuite, chaque mois</dt><dd id="t-mois"></dd></div><div class="total-an"><dt>Vos 12 premiers mois</dt><dd id="t-an"></dd></div></dl>
   <p class="petit" id="t-preuve"></p>
   <p class="petit">C'est un calcul, pas une soumission : le prix exact est écrit dans votre contrat avant que vous signiez.</p>
   <p><a class="btn btn-rouge" id="t-go" href="{APERCU}">Demander mon aperçu avec ce forfait</a></p>
  </div>
 </form></div>
</div></section>

<section class="bande bande-brume" id="conditions" aria-labelledby="t-cond"><div class="w rail">
 <div><h2 id="t-cond">Les règles, en clair.</h2></div>
 <dl class="paroles paroles-clair">
  <div><dt>La durée</dt><dd>Le contrat dure {F["engagement"]["mois"]} mois, puis continue de mois en mois, avec {F["engagement"]["preavisJours"]} jours d'avis.</dd></div>
  <div><dt>Le paiement à l'année</dt><dd>Vous payez {F["annuel"]["moisPayes"]} mois de forfait pour {F["annuel"]["moisCouverts"]}, et les frais de création sont offerts. Les options restent facturées au mois.</dd></div>
  <div><dt>La création offerte</dt><dd>Avec le forfait {FORFAIT[F["apercuGarde"]["forfaits"][0]]["nom"]}, les frais de création sont de {argent(F["apercuGarde"]["creation"])} si vous gardez l'aperçu qu'on vous a préparé.</dd></div>
  <div><dt>Le nom de domaine</dt><dd>Si vous en avez un, on le branche sans frais. Sinon, on peut l'acheter et le renouveler pour vous : {argent(OPTION["domaine"]["mois"])} par mois, et vous pouvez le racheter pour {argent(OPTION["domaine"]["rachat"])} si vous partez.</dd></div>
  <div><dt>Le sur-mesure</dt><dd>{e(FORFAIT["sur-mesure"]["precision"])}</dd></div>
 </dl>
</div></section>

<section class="bande" aria-labelledby="t-q"><div class="w rail">
 <div><h2 id="t-q">Questions de prix.</h2><p class="suite"><a href="/engagements">Lire nos engagements</a></p></div>
 {faq(questions)}
</div></section>

<section class="bande bande-rouge" aria-labelledby="t-fin"><div class="w rail">
 <div><h2 id="t-fin">Voyez votre site avant de choisir.</h2>
  <p class="chapo">On prépare l'aperçu, vous choisissez le forfait ensuite.</p></div>
 {depart("commerce-bas")}
</div></section>
'''
    prix = {"forfaits": [{"k": f["cle"], "n": f["nom"], "m": f["mois"], "c": f["creation"]} for f in PAYANTS],
            "options": [{"k": o["cle"], "n": o["nom"], "m": o["mois"]} for o in OPTIONS],
            "annuel": F["annuel"]["moisPayes"], "apercu": F["apercuGarde"]}
    page("forfaits.html", "Forfaits et prix : site web dès %d $ par mois | Studio Atlas Rimouski" % PREMIER["mois"],
         "Les forfaits de Studio Atlas : %s par mois. Ce que chacun comprend, et le calcul de votre première année." % ", ".join(
             "%s à %d $" % (f["nom"], f["mois"]) for f in PAYANTS),
         corps, courant="/forfaits", donnees={"prix": prix})


# ───────────────────────────── Demande d'aperçu personnalisé ─────────────────────────────
SECTEURS = ["Restaurant, café ou traiteur", "Salon de coiffure ou d'esthétique", "Garage ou mécanique", "Boutique ou artisan", "Construction ou rénovation", "Santé et bien-être", "Services professionnels", "Autre"]


def demande():
    secteurs = "".join("<option>%s</option>" % e(s) for s in SECTEURS)
    plans = "".join('<option value="%s">%s</option>' % (f["cle"], f["nom"] + (" (%s par mois)" % argent(f["mois"]) if f["mois"] is not None else " (sur soumission)")) for f in FORFAITS)
    corps = f'''
<section class="entete-page"><div class="w demande">
 <div class="demande-titre">
  <h1>Demandez l'aperçu de votre site.</h1>
  <p class="chapo">Dites-nous qui vous êtes. On prépare à la main une première version de votre site, à partir de vos vraies informations, et vous la recevez sur un lien privé.</p>
 </div>
 <div class="demande-suite">
  <h2 class="h3">Ce qui se passe ensuite</h2>
  <ol class="suite-n suite-serre">
   <li><h3>On vous répond en un jour ouvrable.</h3><p>Au numéro ou au courriel que vous nous donnez.</p></li>
   <li><h3>On confirme le délai avec vous.</h3><p>Il dépend de ce qu'il nous faut : on vous le dit à ce moment-là, pas avant.</p></li>
   <li><h3>Vous recevez votre aperçu.</h3><p>Il est privé et n'apparaît pas dans Google.</p></li>
   <li><h3>Vous décidez.</h3><p>C'est gratuit. S'il ne vous plaît pas, on l'efface.</p></li>
  </ol>
 </div>
 <form class="formulaire etapes" action="/api/contact" method="post" data-envoi="apercu" data-etapes novalidate>
  <p class="retour" role="status" hidden></p>
  <div class="piege" aria-hidden="true"><label>Ne pas remplir<input type="text" name="site_web" tabindex="-1" autocomplete="off"></label></div>
  <input type="hidden" name="sujet" value="apercu"><input type="hidden" name="duree" value="">
  <p class="etape-compte" aria-live="polite"></p>
  <fieldset class="etape"><legend>Votre commerce</legend>
   <label>Le nom de votre commerce<input type="text" name="commerce" autocomplete="organization" required maxlength="160"></label>
   <label>Votre secteur<select name="secteur" required><option value="">Choisir</option>{secteurs}</select></label>
  </fieldset>
  <fieldset class="etape"><legend>Où vous trouver aujourd'hui</legend>
   <p class="aide">Facultatif. Ça nous aide à préparer un aperçu qui vous ressemble.</p>
   <label>Votre site web actuel, si vous en avez un<input type="text" name="site_actuel" inputmode="url" autocomplete="url" maxlength="300" placeholder="exemple.ca"></label>
   <label>Vos réseaux sociaux<input type="text" name="reseaux" maxlength="300" placeholder="Le nom ou le lien de votre page Facebook, Instagram…"></label>
  </fieldset>
  <fieldset class="etape"><legend>Votre site</legend>
   <label>Ce que vous aimeriez que vos clients y trouvent<textarea name="besoins" maxlength="3000" rows="4" placeholder="Vos services et vos prix, votre horaire, un formulaire pour vous écrire…"></textarea></label>
   <label>Le forfait qui vous intéresse<select name="forfait"><option value="">Je ne sais pas encore</option>{plans}</select></label>
   <label>Autre chose à savoir ?<textarea name="infos" maxlength="2000" rows="3" placeholder="Votre horaire, l'endroit où vos prix sont déjà affichés, ce que vous n'aimez pas des sites que vous avez vus…"></textarea></label>
  </fieldset>
  <fieldset class="etape"><legend>Comment vous joindre</legend>
   <label>Votre nom<input type="text" name="nom" autocomplete="name" required maxlength="120"></label>
   <div class="rang"><label>Téléphone<input type="tel" name="telephone" autocomplete="tel" maxlength="40"></label><label>Courriel<input type="email" name="courriel" autocomplete="email" maxlength="200"></label></div>
   <p class="aide" id="aide-joindre">Un des deux suffit : on vous répond par le moyen que vous donnez.</p>
   <button class="btn btn-rouge" type="submit">Envoyer ma demande</button>
   <p class="petit">Vos renseignements servent seulement à préparer votre aperçu et à vous répondre. <a href="/confidentialite">Politique de confidentialité</a></p>
  </fieldset>
  <p class="etapes-nav"><button class="btn btn-contour" type="button" data-pas="-1">Retour</button><button class="btn" type="button" data-pas="1">Continuer</button></p>
 </form>
</div></section>
'''
    page("demande-apercu.html", "Demander l'aperçu gratuit de votre site web | Studio Atlas Rimouski",
         "Demandez l'aperçu gratuit du site web de votre commerce : on le prépare à la main avec votre nom, votre horaire et vos services, et vous ne payez rien avant de l'avoir vu.",
         corps, courant=APERCU)


# ───────────────────────────── Engagements ─────────────────────────────
def engagements():
    mini, maxi = PAYANTS[0]["modifs"], PAYANTS[-1]["modifs"]
    corps = f'''
<section class="entete-page"><div class="w">
 <h1>Ce qu'on s'engage à faire, et ce qu'on ne promet pas.</h1>
 <p class="chapo">Louer son site, c'est confier à quelqu'un le soin de s'en occuper. Voici, en mots simples, ce que Studio Atlas prend en charge, ce qui reste à vous et ce qui arrive si vous partez. Votre contrat reprend tout ça par écrit, et c'est lui qui compte.</p>
</div></section>

<section class="bande bande-brume" aria-labelledby="t-entretien"><div class="w rail">
 <div><h2 id="t-entretien">Votre site est entretenu.</h2><p class="suite"><a href="/cybersecurite">Voir tout ce qui protège votre site</a></p></div>
 <dl class="paroles paroles-clair">
  <div><dt>Hébergement et cadenas</dt><dd>Votre site est hébergé sur le réseau de Cloudflare, avec le cadenas HTTPS sur chaque page. Le certificat se renouvelle tout seul : il n'expire pas par oubli.</dd></div>
  <div><dt>Mises à jour de sécurité</dt><dd>Quand une faille est découverte, on corrige tous les sites en même temps. Vous n'avez rien à installer, jamais.</dd></div>
  <div><dt>Sauvegardes</dt><dd>Vos textes, vos prix, votre horaire et les demandes de vos clients sont sauvegardés à mesure. Chaque changement est gardé dans un historique : on revient à l'un des 60 derniers états de votre site en un geste, et la base entière se restaure sur les 7 derniers jours. Gardez quand même une copie de vos photos originales.</dd></div>
  <div><dt>Disponibilité</dt><dd>On prend les moyens raisonnables pour que votre site reste en ligne, rapide et sécurisé. On ne promet pas qu'il ne sera jamais interrompu : personne ne peut le promettre honnêtement. Quand une interruption dépend de nous, on la corrige en priorité.</dd></div>
 </dl>
</div></section>

<section class="bande" id="garantie" aria-labelledby="t-garantie"><div class="w">
 <h2 id="t-garantie" class="titre-large">Vos changements : {GARANTIE["heures"]} heures, ou votre mois est remboursé.</h2>
 <p class="chapo">Un changement compris dans votre forfait, demandé dans votre portail, par texto ou par courriel, est en ligne dans les {GARANTIE["heures"]} heures. Sinon, on vous rembourse l'abonnement du mois en cours.</p>
 <dl class="paroles paroles-clair paroles-deux marge">
  <div><dt>Ce qui compte comme un changement</dt><dd>Votre horaire, un prix, votre menu, vos coordonnées, un texte ou une photo à remplacer, dans la limite du nombre de modifications de votre forfait (de {mini} à {maxi} par mois). <a href="/forfaits#modification">Voir la définition</a>.</dd></div>
  <div><dt>Quand les {GARANTIE["heures"]} heures commencent</dt><dd>Au moment où on a reçu tout ce qu'il faut, comme le texte exact ou la photo. S'il manque quelque chose, on vous le demande, et les {GARANTIE["heures"]} heures commencent à votre réponse.</dd></div>
  <div><dt>Si on dépasse le délai</dt><dd>On rembourse l'abonnement du mois, par virement Interac ou en crédit sur le mois suivant, à votre choix. Vous n'avez rien à prouver : l'heure de votre message fait foi. Un même mois n'est remboursé qu'une fois, et les options payées à un autre fournisseur ne sont pas remboursées.</dd></div>
  <div><dt>Ce qui n'est pas couvert</dt><dd>Les ajouts, comme une nouvelle page, une nouvelle section ou une nouvelle fonction : on vous donne un prix et un délai avant de commencer. La garantie est aussi suspendue pendant une situation hors de notre contrôle, par exemple une panne majeure d'Internet, d'électricité ou de notre hébergeur.</dd></div>
 </dl>
</div></section>

<section class="bande bande-noire" aria-labelledby="t-soutien"><div class="w rail">
 <div><h2 id="t-soutien">Quand vous avez besoin de nous.</h2>
 <p class="chapo">Vous écrivez dans votre portail, par texto ou par courriel. On répond en un jour ouvrable.</p></div>
 <div class="prose-large">
  <p>Chaque client a un responsable attitré. C'est lui qui construit votre site, qui le connaît et qui répond à vos messages. Il n'y a pas de centre d'appels, pas de billet de soutien, pas de file d'attente.</p>
  <p><b>Une urgence sur votre site ?</b> Écrivez-nous : une panne qui dépend de nous passe avant tout le reste. <b>Un appareil perdu ou un employé qui part ?</b> Écrivez-nous tout de suite : on coupe ses accès à votre portail.</p>
 </div>
</div></section>

<section class="bande" aria-labelledby="t-propriete"><div class="w">
 <h2 id="t-propriete" class="titre-large">Ce qui est à vous, ce qui est à nous.</h2>
 <div class="cotes">
  <div><h3>À vous</h3><ul class="liste">
   <li>Vos textes, vos photos et votre logo.</li>
   <li>Les demandes reçues par vos formulaires : vous pouvez les télécharger en tout temps.</li>
   <li>Votre nom de domaine, si vous l'avez acheté vous-même. On le branche sans frais.</li></ul></div>
  <div><h3>À Studio Atlas</h3><ul class="liste">
   <li>Le design et le code du site : il est loué, pas vendu.</li>
   <li>Le domaine clé en main ({argent(OPTION["domaine"]["mois"])} par mois), qu'on achète et qu'on renouvelle pour vous. Vous pouvez le racheter pour {argent(OPTION["domaine"]["rachat"])} si vous partez.</li></ul></div>
 </div>
 <h2 class="titre-large marge-haut">Vos responsabilités, et les nôtres.</h2>
 <div class="cotes">
  <div><h3>De votre côté</h3><ul class="liste">
   <li>Nous donner des informations exactes : prix, horaire, services.</li>
   <li>Avoir le droit d'utiliser les textes, les photos et les logos que vous nous demandez de publier.</li>
   <li>Regarder votre aperçu et nous dire ce qu'il faut corriger, pendant les deux rondes de révisions.</li>
   <li>Garder pour vous l'accès à votre portail : ce que vous y changez paraît sur votre site sous votre responsabilité.</li>
   <li>Payer l'abonnement le 1er du mois.</li></ul></div>
  <div><h3>Du nôtre</h3><ul class="liste">
   <li>Concevoir, héberger et entretenir votre site.</li>
   <li>Faire vos changements dans le délai promis.</li>
   <li>Vous écrire le prix et le délai avant tout ajout.</li>
   <li>Protéger vos renseignements et ceux de vos clients, sans les vendre ni nous en servir pour autre chose.</li>
   <li>Vous tenir au courant s'il y a une panne.</li></ul></div>
 </div>
</div></section>

<section class="bande bande-brume" aria-labelledby="t-limites"><div class="w rail">
 <div><h2 id="t-limites">Les limites du service.</h2><p class="chapo">Autant les connaître avant de signer.</p></div>
 <ul class="liste">
  <li>Le nombre de modifications simples par mois dépend de votre forfait : de {mini} à {maxi}. Au-delà, ou pour un ajout, c'est {argent(HORS["prix"])} par tranche de {HORS["minutes"]} minutes, sur un prix accepté d'avance.</li>
  <li>On ne promet aucun résultat d'affaires : nombre de clients, ventes, appels ou position dans Google.</li>
  <li>Un site de plusieurs pages, en deux langues ou avec une boutique en ligne est un projet sur mesure : il s'évalue et se chiffre avant de commencer.</li>
  <li>Dans un projet sur mesure, un outil fourni par un tiers (réservation, paiement) est payé directement à son fournisseur, y compris ses frais par transaction.</li>
  <li>Le soutien se fait par texto et par courriel. Il n'y a pas de ligne téléphonique de soutien.</li>
  <li>On peut refuser de publier un contenu illégal, trompeur ou haineux.</li>
  <li>Sauf faute intentionnelle ou faute lourde, notre responsabilité se limite aux sommes que vous avez payées pendant les 3 derniers mois.</li>
 </ul>
</div></section>

<section class="bande" id="depart" aria-labelledby="t-depart"><div class="w rail">
 <div><h2 id="t-depart">Si vous partez.</h2><p class="suite"><a href="/conditions">Lire les conditions complètes</a></p></div>
 <dl class="paroles paroles-clair">
  <div><dt>La durée</dt><dd>Le contrat dure {F["engagement"]["mois"]} mois, puis continue de mois en mois, avec {F["engagement"]["preavisJours"]} jours d'avis.</dd></div>
  <div><dt>Avant {F["engagement"]["mois"]} mois</dt><dd>Vous payez seulement le mois commencé et les frais de création qui vous avaient été offerts. Il n'y a pas d'autre pénalité.</dd></div>
  <div><dt>Votre site</dt><dd>Il est mis hors ligne à la fin de la période payée.</dd></div>
  <div><dt>Votre contenu</dt><dd>Vos textes et vos photos vous sont renvoyés sur demande. Les demandes de vos clients se téléchargent depuis votre portail.</dd></div>
  <div><dt>Votre nom de domaine</dt><dd>S'il est à vous, il reste à vous. S'il est clé en main, vous pouvez le racheter pour {argent(OPTION["domaine"]["rachat"])}. Sinon, on ne le renouvelle pas et il expire.</dd></div>
 </dl>
</div></section>

<section class="bande bande-rouge" aria-labelledby="t-fin"><div class="w rail">
 <div><h2 id="t-fin">Commencez par voir votre site.</h2>
  <p class="chapo">Un aperçu préparé pour votre commerce, gratuit et sans engagement.</p></div>
 {depart("commerce-bas")}
</div></section>
'''
    page("engagements.html", "Nos engagements : entretien, garantie 48 heures, départ | Studio Atlas Rimouski",
         "Ce que Studio Atlas prend en charge pour votre site, la garantie 48 heures et ses conditions, ce qui vous appartient, les limites du service et ce qui arrive si vous partez.", corps, courant="/engagements")


# ───────────────────────────── Contact et partenaires ─────────────────────────────
def contact():
    corps = f'''
<section class="entete-page" id="contact"><div class="w rail">
 <div>
  <h1>Nous écrire.</h1>
  <p class="chapo">Une question sur le service, sur un forfait ou sur votre site ? On répond en un jour ouvrable.</p>
  <dl class="fiche">
   <div><dt>Vous voulez un site</dt><dd><a href="{APERCU}">Demandez plutôt l'aperçu de votre site</a><small>C'est gratuit, et c'est le meilleur point de départ.</small></dd></div>
   <div><dt>Vous êtes déjà client</dt><dd><a href="/client">Ouvrir mon portail</a><small>Vos demandes de modification passent par là, ou par texto.</small></dd></div>
   <div><dt>Par courriel</dt><dd><a href="mailto:{COURRIEL}">{COURRIEL}</a></dd></div>
  </dl>
 </div>
 <div><p class="rappel" id="rappel" hidden></p>
 <form class="formulaire" action="/api/contact" method="post" data-envoi="question">
  <p class="retour" role="status" hidden></p>
  <div class="piege" aria-hidden="true"><label>Ne pas remplir<input type="text" name="site_web" tabindex="-1" autocomplete="off"></label></div>
  <input type="hidden" name="sujet" value="question"><input type="hidden" name="duree" value="">
  <div class="rang"><label>Votre nom<input type="text" name="nom" autocomplete="name" required maxlength="120"></label><label>Votre commerce <small>(facultatif)</small><input type="text" name="entreprise" autocomplete="organization" maxlength="160"></label></div>
  <div class="rang"><label>Courriel<input type="email" name="courriel" autocomplete="email" required maxlength="200"></label><label>Téléphone <small>(facultatif)</small><input type="tel" name="telephone" autocomplete="tel" maxlength="40"></label></div>
  <label>Votre message<textarea name="message" required maxlength="5000" rows="5"></textarea></label>
  <button class="btn btn-rouge" type="submit">Envoyer mon message</button>
  <p class="petit">Vos renseignements servent seulement à vous répondre. <a href="/confidentialite">Politique de confidentialité</a></p>
 </form></div>
</div></section>
<section class="bande bande-brume" aria-labelledby="t-q"><div class="w rail">
 <div><h2 id="t-q">Avant de nous écrire.</h2><p class="suite"><a href="/forfaits">Voir les forfaits</a><a href="/engagements">Lire nos engagements</a></p></div>
 {faq(QUESTIONS[:6])}
</div></section>
'''
    page("contact.html", "Nous écrire | Studio Atlas Rimouski",
         "Une question sur le service, sur un forfait ou sur votre site ? Écrivez à Studio Atlas Rimouski : on répond en un jour ouvrable.", corps, courant="/contact")


def partenaires():
    genres = ["Photographe ou vidéaste", "Graphiste ou imprimeur", "Agence ou consultant", "Comptable ou conseiller d'affaires", "Association ou regroupement de commerçants", "Entreprise avec plusieurs succursales", "Autre"]
    corps = f'''
<section class="entete-page"><div class="w">
 <h1>Vous travaillez avec des commerces d'ici ? Parlons-en.</h1>
 <p class="chapo">Vos clients vous demandent parfois un site web, et ce n'est pas votre métier. Studio Atlas peut le faire et l'entretenir, pendant que vous gardez votre relation avec eux.</p>
 <p class="suite"><a class="btn" href="#demande">Proposer une collaboration</a><a href="{APERCU}">Je suis un commerçant : je veux un aperçu</a></p>
</div></section>

<section class="bande bande-brume" aria-labelledby="t-avec"><div class="w rail">
 <div><h2 id="t-avec">Avec qui on aimerait travailler.</h2></div>
 <dl class="paroles paroles-clair">
  <div><dt>Photographes et vidéastes</dt><dd>Vos photos font le site. On les met en valeur dans le site de votre client, avec votre crédit si vous le voulez.</dd></div>
  <div><dt>Graphistes et imprimeurs</dt><dd>Vous avez fait le logo, l'enseigne ou le menu. On monte le site à partir de votre identité visuelle, sans la réinventer.</dd></div>
  <div><dt>Agences et consultants</dt><dd>Vous gardez la stratégie et la relation. On s'occupe du site et de son entretien, chaque mois.</dd></div>
  <div><dt>Comptables et conseillers</dt><dd>Un client se lance et n'a pas de site ? Vous pouvez nous le présenter : il reçoit un aperçu gratuit avant de décider.</dd></div>
  <div><dt>Regroupements et entreprises</dt><dd>Plusieurs commerces ou plusieurs succursales à mettre en ligne en même temps : on en discute ensemble.</dd></div>
 </dl>
</div></section>

<section class="bande" aria-labelledby="t-cadre"><div class="w rail">
 <div><h2 id="t-cadre">Ce qui est décidé, et ce qui ne l'est pas.</h2></div>
 <div class="prose-large">
  <p>Il n'y a pas de programme de partenariat officiel pour l'instant, et aucune commission n'est promise sur cette page. Chaque collaboration se discute au cas par cas et se met par écrit avant de commencer.</p>
  <p>La seule formule déjà en place est le parrainage entre clients : un client qui nous recommande un commerce reçoit un mois gratuit, et le nouveau client aussi.</p>
  <p>Ce qui ne change pas, peu importe l'entente : les prix affichés sont les mêmes pour tous, le commerçant voit son site avant de payer, et on ne publie jamais de faux avis ni de faux chiffres.</p>
 </div>
</div></section>

<section class="bande bande-brume" id="demande" aria-labelledby="t-demande"><div class="w rail">
 <div><h2 id="t-demande">Proposez une collaboration.</h2>
  <p class="chapo">Dites-nous ce que vous faites et avec quel genre de commerces vous travaillez. On lit chaque demande et on répond par courriel.</p>
  <p class="petit">Ce formulaire est réservé aux partenaires. Pour le site de votre propre commerce, <a href="{APERCU}">demandez plutôt votre aperçu</a>.</p></div>
 <form class="formulaire" action="/api/contact" method="post" data-envoi="partenariat" data-merci="On lit chaque demande de partenariat et on vous répond par courriel.">
  <p class="retour" role="status" hidden></p>
  <div class="piege" aria-hidden="true"><label>Ne pas remplir<input type="text" name="site_web" tabindex="-1" autocomplete="off"></label></div>
  <input type="hidden" name="sujet" value="partenariat"><input type="hidden" name="duree" value="">
  <div class="rang"><label>Votre nom<input type="text" name="nom" autocomplete="name" required maxlength="120"></label><label>Votre entreprise<input type="text" name="entreprise" autocomplete="organization" required maxlength="160"></label></div>
  <label>Ce que vous faites<select name="genre" required><option value="">Choisir</option>{"".join("<option>%s</option>" % e(g) for g in genres)}</select></label>
  <div class="rang"><label>Courriel<input type="email" name="courriel" autocomplete="email" required maxlength="200"></label><label>Téléphone <small>(facultatif)</small><input type="tel" name="telephone" autocomplete="tel" maxlength="40"></label></div>
  <label>Votre idée de collaboration<textarea name="message" required maxlength="5000" rows="5" placeholder="Le genre de commerces avec qui vous travaillez, et ce que vous imaginez faire ensemble."></textarea></label>
  <button class="btn btn-rouge" type="submit">Envoyer ma proposition</button>
  <p class="petit">Vos renseignements servent seulement à vous répondre.</p>
 </form>
</div></section>
'''
    page("partenaires.html", "Partenaires : photographes, graphistes et agences du Bas-Saint-Laurent | Studio Atlas Rimouski",
         "Vous travaillez avec des commerces de Rimouski et du Bas-Saint-Laurent ? Proposez une collaboration à Studio Atlas : on fait et on entretient le site de vos clients.", corps)


# ───────────────────────────── Pages par métier ─────────────────────────────
# Une page par métier, pour les gens qui cherchent « site web restaurant Rimouski ». Le forfait conseillé et ses prix viennent de forfaits.json.
METIERS = [
    dict(fichier="site-web-restaurant-rimouski", court="Restaurants et cafés", secteur=SECTEURS[0], forfait="professionnel",
         h1="Un site web pour votre restaurant, à Rimouski.", titre="Site web pour restaurant à Rimouski | Studio Atlas",
         description="Votre menu avec ses prix, vos vraies heures et un bouton Appeler. Un site pour restaurant, café ou traiteur à Rimouski, créé et entretenu pour vous.",
         chapo="Avant de venir, vos clients cherchent trois choses : le menu, les heures et comment vous joindre. Votre site leur répond en quelques secondes, sur leur cellulaire, et on le garde à jour pour vous.",
         cherche=[("Le menu, à jour", "Avec les prix. Un prix change ? Vous nous l'écrivez, ou vous le changez vous-même dans votre portail."), ("Les vraies heures", "Fériés, vacances, fermeture d'hiver : l'horaire affiché est le bon."),
                  ("Appeler ou venir", "Un bouton Appeler et un bouton Itinéraire, bien visibles sur un cellulaire."), ("L'envie de venir", "Vos plats, votre salle et votre terrasse, avec vos propres photos.")],
         pourquoi="Un menu avec ses prix, une galerie et un formulaire pour vous écrire ou demander une réservation. Un petit café au menu court ? L'Essentiel suffit.",
         questions=[("Je change mon menu chaque semaine. Ça coûte plus cher ?", "Non, si vous le changez vous-même : vos propres changements dans le portail ne comptent pas dans votre forfait. Si vous préférez qu'on le fasse, chaque changement est une modification simple de votre mois."),
                    ("Mes clients peuvent-ils réserver en ligne ?", "Ils peuvent vous envoyer une demande de réservation : vous la recevez dans votre portail et vous confirmez avec eux. Un système de réservation automatique est un projet sur mesure.")]),
    dict(fichier="site-web-salon-coiffure-rimouski", court="Salons de coiffure", secteur=SECTEURS[1], forfait="professionnel",
         h1="Un site web pour votre salon, à Rimouski.", titre="Site web pour salon de coiffure à Rimouski | Studio Atlas",
         description="Vos services, vos prix et les demandes de rendez-vous reçues même quand vous avez les mains occupées. Un site pour salon à Rimouski, créé et entretenu pour vous.",
         chapo="Vos clientes veulent voir vos prix et vos réalisations, puis demander un rendez-vous sans attendre que vous ayez les mains libres. Votre site s'en charge.",
         cherche=[("Vos services et vos prix", "Une liste claire, à jour, que vous changez en une minute."), ("Vos réalisations", "Vos propres photos, bien mises en valeur."),
                  ("Une demande de rendez-vous", "Le formulaire reçoit les demandes à toute heure. Vous les lisez dans votre portail et vous confirmez."), ("Vos heures", "Avec vos congés et vos journées spéciales.")],
         pourquoi="Vos services avec leurs prix, une galerie et un formulaire de demande de rendez-vous.",
         questions=[("Est-ce que la cliente choisit son heure elle-même ?", "Elle propose un moment et vous confirmez avec elle. Ce n'est pas un agenda en ligne : un agenda automatique est un projet sur mesure."),
                    ("Je travaille seule. Est-ce trop pour moi ?", "Non. Vous nous écrivez ce qui change, et c'est fait. Vous n'avez rien à apprendre.")]),
    dict(fichier="site-web-garage-rimouski", court="Garages", secteur=SECTEURS[2], forfait="essentiel",
         h1="Un site web pour votre garage, à Rimouski.", titre="Site web pour garage à Rimouski | Studio Atlas",
         description="Vos services, vos heures et un gros bouton Appeler pour le client en panne. Un site pour garage à Rimouski, créé et entretenu pour vous.",
         chapo="Un client en panne cherche un garage sur son cellulaire. Il veut savoir si vous êtes ouvert, ce que vous faites et comment vous appeler. Votre site le lui dit tout de suite.",
         cherche=[("Êtes-vous ouvert ?", "Vos heures, jour par jour, et vos fermetures."), ("Ce que vous faites", "Mécanique générale, pneus, freins, inspection : vos services, dans vos mots."),
                  ("Vous appeler", "Un bouton Appeler en haut de la page, en un toucher."), ("Vous trouver", "L'adresse, la carte et l'itinéraire.")],
         pourquoi="Une page qui dit l'essentiel : vos services, vos heures, votre téléphone et votre adresse. Vous voulez recevoir des demandes de rendez-vous ? C'est le Professionnel.",
         questions=[("Mes clients peuvent-ils prendre rendez-vous ?", "Avec le forfait Professionnel, ils vous envoient une demande et vous confirmez avec eux."),
                    ("La saison des pneus, ça se gère comment ?", "Une annonce en haut de votre site, que vous posez et retirez vous-même dans votre portail, ou qu'on pose pour vous.")]),
    dict(fichier="site-web-entrepreneur-construction-rimouski", court="Construction et rénovation", secteur=SECTEURS[4], forfait="professionnel",
         h1="Un site web pour votre entreprise de construction, à Rimouski.", titre="Site web pour entrepreneur en construction à Rimouski | Studio Atlas",
         description="Votre licence RBQ bien en vue, vos réalisations et un formulaire de demande de soumission. Un site pour entrepreneur à Rimouski, créé et entretenu pour vous.",
         chapo="Avant de vous appeler, un client veut voir vos travaux et savoir si vous êtes en règle. Votre site montre vos réalisations, votre licence et la façon de vous demander un prix.",
         cherche=[("Vos réalisations", "Vos propres photos de chantiers terminés."), ("Votre licence RBQ", "Affichée clairement, avec vos spécialités."),
                  ("Une demande de soumission", "Le client décrit son projet dans un formulaire. Vous le lisez dans votre portail et vous le rappelez."), ("Votre territoire", "Les villes que vous servez.")],
         pourquoi="Vos services, une galerie de réalisations et un formulaire de demande de soumission.",
         questions=[("Je suis sur les chantiers toute la journée.", "C'est pour ça que les demandes s'accumulent dans votre portail : vous les lisez le soir, sur votre cellulaire."),
                    ("Puis-je afficher une offre d'emploi ?", "Oui. Une section d'embauche peut faire partie des sections de votre site.")]),
    dict(fichier="site-web-boutique-rimouski", court="Boutiques et artisans", secteur=SECTEURS[3], forfait="professionnel",
         h1="Un site web pour votre boutique, à Rimouski.", titre="Site web pour boutique à Rimouski | Studio Atlas",
         description="Vos produits en photos, vos heures et la façon de vous joindre. Un site pour boutique ou artisan à Rimouski, créé et entretenu pour vous.",
         chapo="Vos clients veulent voir ce que vous vendez avant de se déplacer. Votre site montre vos produits, vos heures et où vous trouver.",
         cherche=[("Ce que vous vendez", "Vos produits ou vos créations, avec vos propres photos et vos prix si vous le voulez."), ("Vos heures", "Avec vos horaires des Fêtes et vos fermetures."),
                  ("Vous écrire", "Un formulaire pour une question ou une commande spéciale."), ("Vous trouver", "L'adresse, la carte et l'itinéraire.")],
         pourquoi="Une galerie de vos produits, vos prix et un formulaire pour vous écrire.",
         questions=[("Puis-je vendre en ligne ?", "Une boutique en ligne, avec un panier et un paiement, est un projet sur mesure : on évalue d'abord la faisabilité, le coût et le délai, puis on vous remet une soumission. Ce n'est pas compris dans les trois forfaits."),
                    ("Je vends surtout sur Marketplace.", "Gardez-le. Votre site vous donne une adresse à votre nom, avec tous vos produits au même endroit.")]),
]


def metiers():
    for m in METIERS:
        f = FORFAIT[m["forfait"]]
        lien = "%s?secteur=%s" % (APERCU, quote_plus(m["secteur"]))
        autres = ", ".join('<a href="/%s">%s</a>' % (x["fichier"], x["court"].lower()) for x in METIERS if x is not m)
        corps = f'''
<section class="entete-page"><div class="w">
 <h1>{m["h1"]}</h1>
 <p class="chapo">{m["chapo"]}</p>
 <p class="suite"><a class="btn btn-rouge" href="{lien}">Demander mon aperçu</a><a href="/notre-service">Voir comment fonctionne le service</a></p>
</div></section>
<section class="bande bande-brume" aria-labelledby="t-cherche"><div class="w rail">
 <div><h2 id="t-cherche">Ce que vos clients cherchent.</h2></div>
 <dl class="paroles paroles-clair">{"".join("<div><dt>%s</dt><dd>%s</dd></div>" % x for x in m["cherche"])}</dl>
</div></section>
<section class="bande" aria-labelledby="t-forfait"><div class="w rail">
 <div><h2 id="t-forfait">Le forfait conseillé : {f["nom"]}.</h2>
  <p class="tarif tarif-petit"><b>{argent(f["mois"])}</b> <span>par mois</span></p>
  <p class="petit">Création : {argent(f["creation"])}, une seule fois. Prix avant taxes.</p></div>
 <div class="prose-large">
  <p>{m["pourquoi"]}</p>
  <p>Jusqu'à {f["sections"]} sections, l'hébergement, l'entretien, votre portail et {f["modifs"]} modifications simples par mois, faites par nous en {GARANTIE["heures"]} heures, ou votre mois est remboursé.</p>
  <p class="suite"><a class="btn" href="/forfaits">Comparer les forfaits</a></p>
 </div>
</div></section>
<section class="bande bande-brume" aria-labelledby="t-q"><div class="w rail">
 <div><h2 id="t-q">Vos questions.</h2><p>On fait aussi des sites pour : {autres}.</p></div>
 {faq(m["questions"])}
</div></section>
<section class="bande bande-rouge" aria-labelledby="t-fin"><div class="w rail">
 <div><h2 id="t-fin">Voyez ce que ça donnerait pour vous.</h2>
  <p class="chapo">Un aperçu préparé pour votre commerce, gratuit et sans engagement.</p></div>
 {depart("commerce-bas")}
</div></section>
'''
        page(m["fichier"] + ".html", m["titre"], m["description"], corps)


# ───────────────────────────── Pages de texte (outils/textes) ─────────────────────────────
TEXTES = [
    ("a-propos", "À propos du studio | Studio Atlas Rimouski", "Studio web de Rimouski qui conçoit, héberge et entretient les sites des commerces du Bas-Saint-Laurent, avec un responsable attitré par client.", "/a-propos"),
    ("cybersecurite", "Sécurité : comment on protège votre site | Studio Atlas Rimouski", "HTTPS partout, protection contre les attaques, sauvegardes et mises à jour faites pour vous : ce qui protège votre site, dès le forfait à %d $ par mois." % PREMIER["mois"], ""),
    ("conditions", "Conditions d'utilisation | Studio Atlas Rimouski", "Les règles du service de Studio Atlas Rimouski : la garantie 48 heures, ce qu'elle couvre, votre contenu, votre portail et nos limites de responsabilité.", ""),
    ("confidentialite", "Politique de confidentialité | Studio Atlas Rimouski", "Ce que Studio Atlas Rimouski recueille sur son site, pourquoi, combien de temps et comment demander la suppression de vos renseignements.", ""),
]


def prose(nom):
    """Texte approuvé de outils/textes/, avec ses liens d'action rangés en une ligne de boutons."""
    s = lire("outils/textes/%s.html" % nom).replace(" data-reveal", "")

    def actions(m):
        liens = re.findall(r'<a [^>]*>.*?</a>', m.group(0))
        liens[0] = liens[0].replace("<a ", '<a class="btn btn-rouge" ', 1)
        return '<p class="suite">%s</p>' % "".join(liens)
    return re.sub(r'^\s*(?:<p>)?(?:<a [^>]*>[^<]*</a>\s*)+(?:</p>)?\s*$', actions, s, flags=re.M)


def textes():
    for nom, titre, description, courant in TEXTES:
        page(nom + ".html", titre, description, '<section class="bande bande-texte"><div class="w"><article class="texte">%s</article></div></section>' % prose(nom), courant=courant)


def introuvable():
    page("404.html", "Page introuvable | Studio Atlas Rimouski", "Cette page n'existe pas ou a changé d'adresse.",
         '<section class="entete-page"><div class="w"><h1>Cette page n\'existe pas.</h1><p class="chapo">Elle a peut-être changé d\'adresse. Voici où aller.</p>'
         '<p class="suite"><a class="btn" href="/">Retour à l\'accueil</a><a href="/notre-service">Notre service</a><a href="/forfaits">Forfaits</a><a href="/contact">Nous écrire</a></p></div></section>', index=False)


def plan_du_site():
    prio = {"index.html": "1.0", "forfaits.html": "0.9", "notre-service.html": "0.9", "demande-apercu.html": "0.9", "engagements.html": "0.7", "contact.html": "0.6"}
    urls = "".join("  <url><loc>%s%s</loc><lastmod>%s</lastmod><priority>%s</priority></url>\n" % (SITE, propre(c), JOUR, prio.get(c, "0.5")) for c, index in PAGES_ECRITES if index)
    ecrire("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s</urlset>\n' % urls)
    ecrire("robots.txt", "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nDisallow: /client\nDisallow: /employee\nDisallow: /apercu/\n\nSitemap: %s/sitemap.xml\n" % SITE)


if __name__ == "__main__":
    accueil(); service(); forfaits(); demande(); engagements(); contact(); partenaires(); metiers(); textes(); introuvable(); plan_du_site()
    # Vérifications : les calculs publiés, une seule structure par page, aucun script écrit dans une page, aucun lien interne brisé,
    # aucun objectif interne (minutes) ni commerce inventé en public.
    assert cout("essentiel") == (99, 30, 459) and cout("professionnel", ["domaine"]) == (149, 53, 785) and cout("signature", ["mention"], annuel=True) == (790, 5, 850) and cout("essentiel", ["domaine"], apercu=True) == (0, 34, 408), "calculs de référence"
    connues = {propre(c) for c, _ in PAGES_ECRITES} | {"/client"}
    titres, descriptions = set(), set()
    for chemin, _ in PAGES_ECRITES:
        s = lire(chemin)
        assert s.count('<header class="tete">') == 1 and s.count('<footer class="pied">') == 1 and s.count("<h1") == 1, chemin
        assert not re.search(r"<script>", s) and "onclick=" not in s and '.html"' not in s, chemin
        assert not re.search(r"Bistro du Havre|Salon Marée|Garage Boréal|Café du Quai|Mécanique du Phare|Coiffure Embruns|/exemples|/demo|/vitrines|minutes\"", s), "référence interdite dans " + chemin
        for lien in re.findall(r'href="(/[^"#?]*)', s):
            assert lien in connues or re.match(r"/(atlas\.css|favicon\.svg|fonts/)", lien), "lien brisé dans %s : %s" % (chemin, lien)
        for ancre in re.findall(r'href="(/[a-z-]*)#([a-z0-9-]+)"', s):
            cible = lire("index.html" if ancre[0] == "/" else ancre[0][1:] + ".html")
            assert 'id="%s"' % ancre[1] in cible, "ancre brisée dans %s : %s#%s" % (chemin, ancre[0], ancre[1])
        t, d = re.search(r"<title>(.*?)</title>", s).group(1), re.search(r'name="description" content="(.*?)"', s).group(1)
        assert t not in titres and d not in descriptions, "titre ou description en double : " + chemin
        titres.add(t); descriptions.add(d)
    print("site ok : %d pages" % len(PAGES_ECRITES))
