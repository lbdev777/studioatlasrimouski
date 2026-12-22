#!/usr/bin/env python3
"""Générateur du site public de Studio Atlas Rimouski (phase 2, missions M09 à M17).

    python3 outils/site.py        écrit toutes les pages publiques, le plan du site et robots.txt

Tout le site sort d'ici : un seul en-tête, un seul pied, une seule liste de prix (FORFAITS et OPTIONS) qui nourrit
l'accueil, la page Forfaits, le comparateur, le calculateur et les exemples de calcul. Changer un prix ici le change partout.
Les prix et les conditions sont ceux déjà approuvés par le propriétaire : ne rien y changer sans son accord.
Les textes légaux et les pages par métier viennent de outils/textes/ (textes approuvés, en prose simple).
Aucun script n'est écrit dans les pages : seulement /atlas.js et /stats.js, et des blocs de données JSON.
"""
import datetime, html, json, os, re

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


LOGO = ('<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#123A6B"/>'
        '<path d="M14 14h36a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6H30l-10 9v-9h-6a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6z" fill="#A9D9EC"/>'
        '<text x="32" y="38" text-anchor="middle" font-family="Overpass,Arial,sans-serif" font-weight="900" font-size="24" fill="#0B1B33">a</text></svg>')
MENU = [("/forfaits.html", "Forfaits"), ("/exemples/", "Exemples"), ("/engagements.html", "Engagements"), ("/contact.html", "Contact")]
APERCU = "/contact.html#apercu"

# ───────────────────────────── Prix approuvés (source unique) ─────────────────────────────
FORFAITS = [
    dict(k="essentiel", n="Essentiel", m=30, c=99, delai="environ 1 semaine", delai_court="Environ 1 semaine",
         pour="Garage, atelier, dépanneur, vendeur Marketplace",
         resume="Une belle page avec vos photos, votre horaire, la carte et les boutons Appeler et Itinéraire.",
         intro="Une seule page qui dit l'essentiel : qui vous êtes, ce que vous faites, quand vous êtes ouvert et comment vous joindre. Le client la parcourt en faisant défiler, puis il vous appelle ou vient vous voir.",
         qui="Garage, dépanneur, entrepreneur, atelier, service à domicile : tout commerce dont les clients veulent surtout votre horaire, votre adresse et votre numéro.",
         clients=["Voir vos photos et ce que vous offrez", "Vérifier si vous êtes ouvert en ce moment", "Vous appeler en un toucher sur leur cellulaire", "Ouvrir l'itinéraire jusqu'à chez vous"],
         recu=["1 page qui défile, jusqu'à 6 sections (accueil, services, photos, horaire, carte, contact)", "Jusqu'à 15 photos", "Horaire, carte, boutons « Appeler » et « Itinéraire »"],
         pas=["Pas de formulaire : les clients vous appellent (option Formulaire de contact : 29 $ + 5 $ par mois)", "Pas de deuxième page ni de menu cliquable (c'est le Professionnel)", "Pas de version anglaise (option : +50 %)"],
         chg="2 petites mises à jour par mois, par texto (l'horaire des Fêtes, un prix, un numéro). Pour ajouter quelque chose de nouveau, c'est 15 $ par 30 minutes.",
         exemple=("garage-boreal", "Garage Boréal", "l'exemple le plus proche ; son formulaire de demande fait partie du forfait Rendez-vous")),
    dict(k="rendez-vous", n="Rendez-vous", m=45, c=149, delai="environ 1 semaine", delai_court="Environ 1 semaine",
         pour="Salon, clinique, esthétique, garage",
         resume="Vos clients demandent un rendez-vous en ligne à toute heure, et vous les rappelez pour confirmer.",
         intro="Tout l'Essentiel, plus des formulaires pour que vos clients vous fassent une demande à toute heure. Le client demande un rendez-vous : ce n'est pas un agenda en ligne. Vous recevez la demande et vous le rappelez pour confirmer l'heure.",
         qui="Coiffeuse, esthéticienne, massothérapeute, toiletteur, entrepreneur qui fait des soumissions, ou tout commerce qui veut recevoir des candidatures.",
         clients=["Tout ce que permet l'Essentiel", "Choisir un service et les moments où ils sont disponibles", "Laisser leurs coordonnées pour que vous les rappeliez", "Postuler ou demander une soumission"],
         recu=["Tout ce qu'il y a dans l'Essentiel", "Jusqu'à 2 formulaires au choix : rendez-vous, candidature, soumission", "La liste de vos services avec leurs prix", "Un courriel à chaque demande, et toutes les demandes rangées dans un tableau en ligne"],
         pas=["Pas d'agenda où le client réserve lui-même une heure (option Réservations en ligne : 49 $ + 10 $ par mois, avec un outil payé directement à son fournisseur)", "Pas de menu cliquable ni de galerie avec agrandissement (c'est le Professionnel)", "Pas de version anglaise (option : +50 %)"],
         chg="3 petites mises à jour par mois, par texto. Pour ajouter quelque chose de nouveau, c'est 15 $ par 30 minutes.",
         exemple=("salon-maree", "Salon Marée", "et aussi le Garage Boréal")),
    dict(k="professionnel", n="Professionnel", m=60, c=199, delai="environ 2 semaines", delai_court="Environ 2 semaines",
         pour="Restaurant, café, traiteur",
         resume="Jusqu'à 5 pages, un menu cliquable avec photos et prix, une galerie et un formulaire de contact.",
         intro="Un vrai site de plusieurs pages. C'est le forfait des restaurants et des cafés : le client parcourt votre menu par catégorie, touche un plat pour voir la photo et le prix, regarde votre galerie et vous écrit.",
         qui="Restaurant, café, traiteur, boutique sans vente en ligne, salle de spectacle, studio : tout commerce qui a beaucoup à montrer.",
         clients=["Parcourir votre menu ou votre catalogue par catégories", "Toucher un plat ou un produit pour voir sa photo et son prix", "Agrandir les photos de votre galerie", "Voir l'horaire, y compris les jours fériés, et vous écrire", "Aller lire vos avis Google"],
         recu=["Jusqu'à 5 pages (Accueil, Menu, Galerie, À propos, Contact)", "Menu ou catalogue cliquable, jusqu'à 60 plats ou articles avec photo et prix", "Galerie avec agrandissement", "Formulaire de contact", "Lien vers votre fiche Google et vos avis"],
         pas=["Pas de vente ni de paiement en ligne (c'est la Boutique)", "Pas de commandes pour emporter (option : 99 $ + 15 $ par mois)", "Pas de réservation de table en ligne (option : 49 $ + 10 $ par mois)", "Pas de version anglaise (option : +50 %)"],
         chg="4 petites mises à jour par mois (le plat du jour, un prix, l'horaire), plus 1 heure d'ajouts par mois (une nouvelle section, une promo, des photos).",
         exemple=("bistro-du-havre", "Bistro du Havre", "")),
    dict(k="entreprise", n="Entreprise", m=75, c=249, delai="environ 3 semaines", delai_court="Environ 3 semaines",
         pour="Commerce établi, clientèle de passage",
         resume="Jusqu'à 10 pages, en français et en anglais, avec vos nouvelles et vos promotions.",
         intro="Tout le Professionnel, en plus grand et en deux langues. Pour une entreprise qui a plusieurs services, une équipe, des réalisations à montrer et des nouvelles à publier.",
         qui="Entreprise de services (chauffage, construction, transport), clinique, organisme, commerce avec une clientèle anglophone ou touristique.",
         clients=["Tout ce que permet le Professionnel", "Passer du français à l'anglais en un clic", "Lire vos nouvelles, vos événements et vos promotions", "Découvrir votre équipe, vos réalisations et vos offres d'emploi"],
         recu=["Tout ce qu'il y a dans le Professionnel", "Jusqu'à 10 pages et 150 articles", "Une section Nouvelles, événements et promotions", "La version anglaise complète", "Un bilan annuel : ce qui marche sur votre site et ce qu'on pourrait améliorer"],
         pas=["Pas de vente ni de paiement en ligne (c'est la Boutique)", "Les commandes et les réservations restent des options"],
         chg="10 petites mises à jour par mois, plus 2 heures d'ajouts par mois.", exemple=None),
    dict(k="boutique", n="Boutique", m=89, c=349, delai="confirmé dans votre soumission, selon le nombre de produits", delai_court="Selon le nombre de produits",
         pour="Boutique, artisan",
         resume="Vendez en ligne : jusqu'à 25 produits, un panier et le paiement sécurisé.",
         intro="Tout l'Entreprise, plus une boutique : le client choisit un produit, sa taille ou sa couleur, l'ajoute au panier et paie en ligne de façon sécurisée. Vous recevez la commande par courriel.",
         qui="Boutique de vêtements, artisan, marque locale, épicerie fine, commerce qui veut vendre ses produits ou ses cartes-cadeaux en ligne.",
         clients=["Tout ce que permet l'Entreprise", "Choisir un produit, sa taille et sa couleur", "Mettre des articles dans un panier et payer en ligne", "Recevoir un courriel de confirmation de commande", "Lire vos conditions de livraison et de retour"],
         recu=["Tout ce qu'il y a dans l'Entreprise", "Panier et paiement sécurisé", "Jusqu'à 25 produits avec tailles et couleurs", "Les courriels de confirmation de commande", "Les pages Livraison et Retours", "Aucun abonnement à une application de boutique en plus"],
         pas=["Les frais par transaction du service de paiement (Stripe ou Square, par exemple), payés directement à ce service, comme pour un terminal en magasin", "Plus de 25 produits : sur soumission"],
         chg="10 petites mises à jour par mois (un prix, un produit en rupture), plus 2 heures d'ajouts par mois (de nouveaux produits).", exemple=None),
]
# Le tableau comparatif approuvé (une colonne par forfait, dans l'ordre de FORFAITS).
COMPARE = [
    ("Pages", ["1 qui défile", "1 qui défile", "Jusqu'à 5", "Jusqu'à 10", "Jusqu'à 10, plus la boutique"]),
    ("Photos", ["Jusqu'à 15", "Jusqu'à 15", "Galerie", "Galerie", "Galerie et produits"]),
    ("Horaire, carte, bouton Appeler", ["Oui"] * 5),
    ("Formulaire", ["En option", "2 formulaires", "Contact", "Contact", "Contact"]),
    ("Demande de rendez-vous ou de soumission", ["Non", "Oui", "En option", "En option", "En option"]),
    ("Menu ou catalogue cliquable", ["Non", "Non", "60 articles", "150 articles", "150 articles"]),
    ("Nouvelles et promotions", ["Non", "Non", "Non", "Oui", "Oui"]),
    ("Version anglaise", ["En option", "En option", "En option", "Oui", "Oui"]),
    ("Panier et paiement en ligne", ["Non", "Non", "Non", "Non", "25 produits"]),
    ("Mises à jour par mois", ["2", "3", "4", "10", "10"]),
    ("Temps d'ajouts par mois", ["Aucun", "Aucun", "1 heure", "2 heures", "2 heures"]),
]
# Options : m = par mois, c = une fois. pct = pourcentage du forfait (version anglaise). seulement / compris = rangs des forfaits.
OPTIONS = [
    dict(k="domaine", n="Domaine clé en main", m=4, c=0, d="On réserve, on gère et on renouvelle votre adresse .ca ou .com. Elle reste à Studio Atlas ; rachat de 50 $ si vous partez."),
    dict(k="courriel", n="Adresse courriel à votre nom", m=3, c=0, d="info@votrecommerce.ca, reçu dans votre boîte actuelle. Demande le domaine clé en main."),
    dict(k="mention", n="Retirer la mention en bas de page", m=5, c=0, d="La petite mention « Site créé par Studio Atlas Rimouski »."),
    dict(k="banniere", n="Bannière d'annonce", m=3, c=0, d="Fermé, promo, nouveauté : un message en haut du site."),
    dict(k="google", n="Fiche Google entretenue", m=15, c=0, d="Horaire, fériés, photos et une publication par mois."),
    dict(k="avis", n="Avis clients sur votre site", m=5, c=0, d="Vos clients donnent une note ; vous approuvez avant la publication."),
    dict(k="rapport", n="Rapport de visites mensuel", m=5, c=0, d=""),
    dict(k="embauche", n="Section « On embauche »", m=3, c=0, d=""),
    dict(k="prioritaire", n="Modifications prioritaires", m=10, c=0, d="Faites le jour même."),
    dict(k="ajouts", n="30 minutes d'ajouts en plus", m=15, c=0, d="Chaque mois, pour de nouvelles sections, photos ou promotions."),
    dict(k="reservations", n="Réservations en ligne", m=10, c=49, d="Le client choisit lui-même son heure. L'outil est payé directement à son fournisseur.", groupe=2),
    dict(k="commandes", n="Commandes pour emporter", m=15, c=99, d="L'outil de commande est payé directement à son fournisseur.", groupe=2),
    dict(k="page", n="Une page supplémentaire", m=10, c=49, d="", groupe=2),
    dict(k="formulaire-contact", n="Formulaire de contact", m=5, c=29, d="Pour l'Essentiel. Les autres forfaits ont déjà leurs formulaires.", groupe=2, seulement=[0], compris=[1, 2, 3, 4]),
    dict(k="formulaire", n="Un formulaire supplémentaire", m=3, c=29, d="", groupe=2),
    dict(k="anglais", n="Version anglaise", pct=50, d="50 % de plus sur la création et sur l'abonnement. Comprise dans Entreprise et Boutique.", groupe=2, seulement=[0, 1, 2], compris=[3, 4]),
    dict(k="qr", n="Code QR imprimable", m=0, c=19, d="Vers votre site ou votre menu.", groupe=2),
]
FORFAIT = {f["k"]: f for f in FORFAITS}
OPTION = {o["k"]: o for o in OPTIONS}


def cout(forfait, options=(), annuel=False, apercu=False):
    """Le même calcul que le calculateur de la page (atlas.js) : (à la signature, par mois, 12 premiers mois)."""
    p = FORFAIT[forfait]
    mens, instal = p["m"], 0
    for k in options:
        o = OPTION[k]
        if "pct" in o:
            mens += p["m"] * o["pct"] / 100; instal += p["c"] * o["pct"] / 100
        else:
            mens += o["m"]; instal += o["c"]
    creation = 0 if (annuel or (apercu and forfait == "essentiel")) else p["c"]
    depart, opt = creation + instal, mens - p["m"]
    an = p["m"] * 10 + opt * 12 + instal if annuel else depart + mens * 12
    return depart, mens, an


# ───────────────────────────── Sites d'exemple ─────────────────────────────
VITRINES = [
    dict(slug="bistro-du-havre", nom="Bistro du Havre", metier="Restaurant", forfait="professionnel",
         phrase="La carte est la page : on cherche un plat, on voit son prix, puis on réserve.",
         essais=["Cherchez « moules » dans la carte", "Touchez la photo de la chaudrée", "Demandez une table pour quatre"]),
    dict(slug="salon-maree", nom="Salon Marée", metier="Salon de coiffure", forfait="rendez-vous",
         phrase="On choisit un style, et le site montre le service, le prix et la durée.",
         essais=["Touchez un style qui vous plaît", "Comparez les prix et les durées", "Demandez un rendez-vous d'essai"]),
    dict(slug="garage-boreal", nom="Garage Boréal", metier="Garage", forfait="rendez-vous",
         phrase="On part du problème du conducteur, pas de la liste des services.",
         essais=["Touchez « Ça grince quand je freine »", "Regardez le prix et la durée", "Remplissez la demande avec votre véhicule"]),
]
# Les textos de la démonstration de l'accueil : seulement des mises à jour comprises dans tous les forfaits (prix, horaire, texte).
ESSAI = [
    dict(id="restaurant", nom="Bistro du Havre", adresse="/exemples/bistro-du-havre", textos=[
        dict(message="Peux-tu monter la chaudrée à 10,50 $ ?", cible="prix-entrees-1", texte="10,50 $", reponse="C'est fait. La chaudrée est à 10,50 $."),
        dict(message="Plat du jour demain : pâté chinois, 15 $.", cible="plat-du-jour", texte="Pâté chinois et salade de chou, 15 $", reponse="C'est changé. Bon service !"),
        dict(message="Le dimanche, on ouvre maintenant à 9 h.", cible="horaire-7", texte="9 h à 20 h", reponse="C'est noté dans votre horaire.")]),
    dict(id="salon", nom="Salon Marée", adresse="/exemples/salon-maree", textos=[
        dict(message="La coupe homme passe à 30 $.", cible="prix-services-2", texte="30 $", reponse="C'est fait. La coupe homme est à 30 $."),
        dict(message="Le samedi, je finis maintenant à 16 h.", cible="horaire-5", texte="9 h à 16 h", reponse="C'est noté dans votre horaire."),
        dict(message="Écris que je ne prends plus de nouveaux clients pour l'instant.", cible="note", texte="Le salon ne prend pas de nouveaux clients pour l'instant.", reponse="C'est changé.")]),
    dict(id="garage", nom="Garage Boréal", adresse="/exemples/garage-boreal", textos=[
        dict(message="La pose de pneus est à 65 $ cette année.", cible="prix-services-2", texte="65 $", reponse="C'est fait. La pose de pneus est à 65 $."),
        dict(message="Le vendredi, on ferme à 17 h maintenant.", cible="horaire-2", texte="8 h à 17 h", reponse="C'est noté dans votre horaire."),
        dict(message="Nouveau numéro : 418 555-0190.", cible="telephone", texte="418 555-0190", reponse="C'est changé partout sur le site.")]),
]

QUESTIONS = [
    ("Est-ce vraiment 30 $ par mois, tout compris ?", "Oui, avant taxes, pour le forfait Essentiel : la conception, l'hébergement, la sécurité, les sauvegardes et 2 changements par mois par texto. Les frais de création sont de 99 $, ou de 0 $ si vous gardez l'aperçu qu'on vous a préparé. Le nom de domaine (votrecommerce.ca) n'est pas compris : vous l'achetez vous-même, ou on s'en occupe pour 4 $ par mois."),
    ("Qu'est-ce qui arrive si mon changement n'est pas fait en 48 heures ?", "On vous rembourse l'abonnement du mois. Les 48 heures commencent quand on a tout ce qu'il faut pour faire le changement, et l'heure de votre texto fait foi. Les détails sont dans <a href=\"/engagements.html#garantie\">nos engagements</a>."),
    ("Est-ce que je suis engagé longtemps ?", "Le contrat dure 12 mois, puis continue de mois en mois. Vous pouvez annuler avant : vous payez alors seulement le mois commencé et les frais de création qui vous avaient été offerts, sans autre pénalité."),
    ("J'ai déjà une page Facebook. Pourquoi un site ?", "Gardez-la, elle est utile. Votre site, c'est une adresse à votre nom que Google peut afficher, avec votre menu ou vos prix au complet, et qui ne disparaît pas dans un fil d'actualité."),
    ("Est-ce que je peux changer mon site moi-même ?", "Oui. Vous ouvrez votresite.ca/admin sur votre cellulaire et vous entrez avec Face ID ou votre empreinte. Sur un ordinateur, un mot de passe fait le même travail. Vous y changez votre horaire, vos prix et vos annonces, et vous y voyez les demandes de vos clients. Vous pouvez <a href=\"/demo.html\">l'essayer en démonstration</a>. Et si vous préférez ne toucher à rien, un texto suffit."),
    ("Je ne connais rien aux sites web. C'est grave ?", "Non, c'est fait pour ça. Vous n'avez rien à installer ni à apprendre : vous nous envoyez un texto, et on fait le changement."),
    ("À qui appartient le site ?", "Vos textes, vos photos et votre logo sont à vous. Le site lui-même est loué : si vous arrêtez, on le met hors ligne et on vous renvoie votre contenu sur demande."),
    ("Quelles villes servez-vous ?", "Rimouski, Le Bic, Pointe-au-Père, Sainte-Luce, Saint-Anaclet, Sainte-Blandine, Saint-Narcisse, Saint-Fabien, Mont-Joli et les environs. Tout se fait par texto et par courriel, alors on travaille aussi avec les commerces d'ailleurs au Bas-Saint-Laurent."),
]


# ───────────────────────────── Gabarit commun ─────────────────────────────
SANS_JS = ('<noscript><style>@media (max-width:899px){.menu-b{display:none!important}.tete .w{flex-wrap:wrap;padding-block:8px}'
           '.menu{display:flex!important;position:static;flex-direction:row;flex-wrap:wrap;border:0;padding:0;width:100%}'
           '.compare-choix{display:none!important}.compare :is(th,td){display:table-cell!important}.compare{min-width:820px}}'
           '.essai-cadre,.essai-fil,.essai-textos,.essai-metiers,#calcul-zone{display:none}</style></noscript>')


def haut(courant):
    liens = "".join('<li><a href="%s"%s>%s</a></li>' % (h, ' aria-current="page"' if h == courant else "", t) for h, t in MENU)  # .html retiré par page()
    return ('<a class="saut" href="#contenu">Aller au contenu</a>\n<header class="tete"><div class="w">\n'
            ' <a class="logo" href="/" aria-label="Studio Atlas Rimouski, accueil">%s<span>Studio Atlas <small>Rimouski</small></span></a>\n'
            ' <nav aria-label="Navigation principale"><ul class="menu" id="menu">%s</ul></nav>\n'
            ' <a class="btn btn-oui" href="%s">Aperçu gratuit</a>\n'
            ' <button class="menu-b" type="button" aria-expanded="false" aria-controls="menu">Menu</button>\n'
            '</div></header>') % (LOGO, liens, APERCU)


def bas():
    col = lambda titre, liens: '<div><h2>%s</h2><ul>%s</ul></div>' % (titre, "".join('<li><a href="%s">%s</a></li>' % l for l in liens))
    return ('<footer class="pied"><div class="w">\n <div class="pied-g">\n'
            '  <div><a class="logo" href="/">%s<span>Studio Atlas <small>Rimouski</small></span></a>'
            '<p>Le site web de votre commerce, fait et entretenu chaque mois. Rimouski et le Bas-Saint-Laurent.</p>'
            '<p style="margin-top:10px"><a href="mailto:%s">%s</a></p></div>\n  %s\n  %s\n  %s\n </div>\n'
            ' <div class="pied-bas"><span>© %s Studio Atlas Rimouski</span><span>Prix avant taxes. Les commerces des exemples sont inventés.</span></div>\n'
            '</div></footer>') % (
        LOGO, COURRIEL, COURRIEL,
        col("Le service", [("/forfaits.html", "Forfaits et prix"), ("/forfaits.html#calculer", "Calculer mon prix"), ("/exemples/", "Sites d'exemple"), ("/demo.html", "Essayer le portail"), (APERCU, "Demander un aperçu gratuit")]),
        col("La confiance", [("/engagements.html", "Nos engagements"), ("/apres-la-mise-en-ligne.html", "Après la mise en ligne"), ("/cybersecurite.html", "Sécurité"), ("/conditions.html", "Conditions"), ("/confidentialite.html", "Confidentialité")]),
        col("Le studio", [("/a-propos.html", "À propos"), ("/partenaires.html", "Partenaires"), ("/contact.html", "Nous écrire")]),
        JOUR[:4])


def propre(chemin):
    """index.html -> « / », forfaits.html -> « /forfaits », exemples/index.html -> « /exemples/ » : l'adresse publique d'une page."""
    return "/" + re.sub(r"\.html$", "", chemin.replace("index.html", ""))


def page(chemin, titre, description, corps, courant="", index=True, schema=None, donnees=None):
    """Écrit une page complète. donnees : {id: objet} posés en blocs JSON (jamais exécutés)."""
    adresse = SITE + propre(chemin)
    tete = ['<!DOCTYPE html>', '<html lang="fr-CA">', '<head>', '<meta charset="utf-8">', '<meta name="viewport" content="width=device-width, initial-scale=1">',
            '<title>%s</title>' % e(titre), '<meta name="description" content="%s">' % e(description)]
    if index:
        tete += ['<link rel="canonical" href="%s">' % adresse]
    else:
        tete += ['<meta name="robots" content="noindex">']
    tete += ['<meta property="og:type" content="website">', '<meta property="og:site_name" content="Studio Atlas Rimouski">', '<meta property="og:locale" content="fr_CA">',
             '<meta property="og:title" content="%s">' % e(titre), '<meta property="og:description" content="%s">' % e(description), '<meta property="og:url" content="%s">' % adresse,
             '<meta property="og:image" content="%s/og.png">' % SITE, '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">',
             '<meta name="twitter:card" content="summary_large_image">', '<meta name="theme-color" content="#0B1B33">', '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
             '<link rel="preload" href="/fonts/overpass-900.woff2" as="font" type="font/woff2" crossorigin>', '<link rel="preload" href="/fonts/overpass-400.woff2" as="font" type="font/woff2" crossorigin>',
             '<link rel="stylesheet" href="/atlas.css">', SANS_JS, '<script src="/atlas.js" defer></script>', '<script src="/stats.js" defer></script>']
    if schema:
        tete.append('<script type="application/ld+json">%s</script>' % json.dumps(schema, ensure_ascii=False))
    for cle, objet in (donnees or {}).items():
        tete.append('<script type="application/json" id="%s">%s</script>' % (cle, json.dumps(objet, ensure_ascii=False).replace("<", "\\u003c")))
    tete.append('</head>')
    doc = "\n".join(tete) + "\n<body>\n" + haut(courant) + '\n<main id="contenu">\n' + corps.strip() + "\n</main>\n" + bas() + "\n</body>\n</html>\n"
    # Les pages sont servies sans « .html » (l'adresse avec « .html » redirige) : les liens visent tout de suite la bonne adresse.
    ecrire(chemin, re.sub(r'(href|action)="/([a-z0-9-]+)\.html', r'\1="/\2', doc))
    PAGES_ECRITES.append((chemin, index))


PAGES_ECRITES = []


def faq(questions=QUESTIONS):
    return '<div class="faq">%s</div>' % "".join('<details><summary>%s</summary><p>%s</p></details>' % (q, r) for q, r in questions)


def formulaire_apercu():
    return '''<form class="formulaire" action="/api/contact" method="post" data-envoi="apercu">
 <p class="retour" role="status" hidden></p>
 <div class="piege" aria-hidden="true"><label>Ne pas remplir<input type="text" name="site_web" tabindex="-1" autocomplete="off"></label></div>
 <input type="hidden" name="sujet" value="apercu"><input type="hidden" name="duree" value="">
 <div class="rang"><label>Votre nom<input type="text" name="nom" autocomplete="name" required maxlength="120"></label><label>Votre commerce<input type="text" name="entreprise" autocomplete="organization" maxlength="160"></label></div>
 <div class="rang"><label>Courriel<input type="email" name="courriel" autocomplete="email" required maxlength="200"></label><label>Téléphone <small>(facultatif)</small><input type="tel" name="telephone" autocomplete="tel" maxlength="40"></label></div>
 <label>Votre commerce en quelques mots<textarea name="message" required maxlength="5000" placeholder="Ce que vous faites, où vous êtes, ce que vous aimeriez sur votre site."></textarea></label>
 <label class="coche"><input type="checkbox" name="infolettre" value="oui"><span>J'accepte de recevoir l'infolettre de Studio Atlas Rimouski. C'est facultatif, et on se désabonne en un clic.</span></label>
 <button class="btn btn-oui" type="submit">Envoyer ma demande d'aperçu</button>
 <p class="petit">Gratuit et sans engagement. Vos renseignements servent seulement à vous répondre.</p>
</form>'''


def photo_vitrine(v, charge="lazy"):
    return '<img src="/vitrines/%s.jpg" width="600" height="770" alt="Le site du %s sur un cellulaire" loading="%s">' % (v["slug"], v["nom"], charge)


def etiquette(v):
    f = FORFAIT[v["forfait"]]
    return "%s inventé. Forfait %s : %s par mois, création %s." % (v["metier"], f["n"], argent(f["m"]), argent(f["c"]))


# ───────────────────────────── Accueil (M09) ─────────────────────────────
def accueil():
    essentiel = FORFAIT["essentiel"]
    metiers = "".join('<button type="button" data-metier="%s" aria-pressed="%s">%s</button>' % (m["id"], "true" if i == 0 else "false", n)
                      for i, (m, n) in enumerate(zip(ESSAI, ("Restaurant", "Salon", "Garage"))))
    rangs = "".join('<li><h3>%s</h3><p>%s <b>%s.</b></p><div class="prix">%s <small>par mois</small></div></li>' % (f["n"], f["resume"], f["pour"], argent(f["m"])) for f in FORFAITS)
    vitrines = "".join('''<article class="vitrine"><a class="vitrine-img" href="/exemples/%s" aria-label="Ouvrir le site du %s">%s</a>
 <div><h3>%s</h3><p class="etiq">%s</p><p style="margin-top:10px">%s</p><p class="suite"><a href="/exemples/%s">Ouvrir le site du %s</a></p></div></article>''' % (
        v["slug"], v["nom"], photo_vitrine(v), v["nom"], etiquette(v), v["phrase"], v["slug"], v["nom"]) for v in VITRINES)
    corps = '''
<section class="une"><div class="w une-g">
 <div>
  <h1>On fait le site web de votre commerce, puis on s'en occupe chaque mois.</h1>
  <p class="chapo">Pour les restaurants, les salons, les garages, les entrepreneurs et les boutiques de Rimouski et du Bas-Saint-Laurent.</p>
  <dl class="fiche">
   <div><dt>Chaque mois</dt><dd>À partir de %(m)s<small>Hébergement, sécurité, sauvegardes et vos changements : tout est compris.</small></dd></div>
   <div><dt>Au départ</dt><dd>%(c)s de création, ou 0 $<small>0 $ si vous gardez l'aperçu qu'on vous prépare, avec le forfait Essentiel.</small></dd></div>
   <div><dt>Vos changements</dt><dd>Par texto, faits en 48 heures<small>Sinon, votre mois est remboursé.</small></dd></div>
  </dl>
  <p class="suite"><a class="btn btn-oui" href="#apercu">Demander mon aperçu gratuit</a><a href="/forfaits.html">Voir les cinq forfaits</a></p>
  <p class="petit" style="margin-top:14px">Vous voyez votre site avant de payer quoi que ce soit. Prix avant taxes.</p>
 </div>
 <section class="essai" aria-labelledby="t-essai">
  <div class="essai-tete">
   <h2 id="t-essai">Essayez : envoyez-nous un texto.</h2>
   <p>Voici un vrai site, celui d'un commerce inventé. Choisissez un texto et regardez le site changer.</p>
   <div class="essai-metiers" role="group" aria-label="Genre de commerce">%(metiers)s</div>
  </div>
  <div class="essai-corps">
   <div><div class="essai-textos"><p>Touchez un texto pour l'envoyer :</p><div></div></div><div class="essai-fil" aria-live="polite"></div></div>
   <div class="essai-cadre"><p>Le site d'exemple se charge ici.</p></div>
  </div>
  <p class="essai-pied">Ici, le changement est immédiat pour la démonstration. En vrai, c'est fait en 48 heures, ou votre mois est remboursé. <a href="/exemples/bistro-du-havre">Ouvrir le site du Bistro du Havre</a><noscript> La démonstration demande JavaScript ; vous pouvez ouvrir les sites d'exemple directement.</noscript></p>
 </section>
</div></section>

<section class="bloc bloc-givre" aria-labelledby="t-facture"><div class="w deux">
 <div>
  <h2 id="t-facture">Une facture par mois. Tout est dedans.</h2>
  <p class="chapo">Vous louez votre site, comme vous louez votre terminal de paiement. Pas de grosse facture au départ, pas de frais cachés ensuite : le prix est écrit avant que vous signiez.</p>
  <p style="margin-top:14px">Le nom de domaine (votrecommerce.ca) n'est pas dans le forfait. Vous l'achetez vous-même et on le branche sans frais, ou on s'en occupe pour 4 $ par mois.</p>
  <p class="suite"><a class="btn" href="/forfaits.html#calculer">Calculer mon prix</a><a href="/engagements.html">Lire nos engagements</a></p>
 </div>
 <div class="facture">
  <h3>Exemple de facture, forfait Essentiel</h3><p>Envoyée cinq jours avant le 1er du mois.</p>
  <ul>
   <li><span>Votre site d'une page, conçu sur mesure</span><i></i><span>compris</span></li>
   <li><span>Hébergement et cadenas HTTPS</span><i></i><span>compris</span></li>
   <li><span>Sauvegardes et mises à jour de sécurité</span><i></i><span>compris</span></li>
   <li><span>Référencement de base dans Google</span><i></i><span>compris</span></li>
   <li><span>Votre portail, avec Face ID</span><i></i><span>compris</span></li>
   <li><span>2 changements par texto</span><i></i><span>compris</span></li>
   <li class="somme"><span>Total du mois</span><i></i><span>%(m)s</span></li>
  </ul>
  <p class="hors">Avant taxes. Avec 3 changements et les demandes de rendez-vous : 45 $. Avec un menu cliquable et 5 pages : 60 $.</p>
 </div>
</div></section>

<section class="bloc" aria-labelledby="t-etapes"><div class="w">
 <h2 id="t-etapes">Trois étapes, et votre commerce est en ligne.</h2>
 <ol class="etapes">
  <li><h3>On prépare votre aperçu</h3><p>Vous nous écrivez quelques mots sur votre commerce. On monte une première version de votre site, avec votre nom, votre horaire et vos photos. C'est gratuit.</p></li>
  <li><h3>Vous le regardez</h3><p>Sur votre cellulaire, tranquillement. Si ça vous plaît, on continue. Sinon, on l'efface et vous ne devez rien.</p></li>
  <li><h3>On le met en ligne</h3><p>En une semaine environ pour une page simple. Ensuite, on s'occupe de l'hébergement, de la sécurité et de vos changements.</p></li>
 </ol>
 <p class="suite"><a class="btn btn-oui" href="#apercu">Demander mon aperçu gratuit</a><a href="/apres-la-mise-en-ligne.html">Voir ce qui se passe après la mise en ligne</a></p>
</div></section>

<section class="bloc bloc-givre" aria-labelledby="t-vitrines"><div class="w">
 <h2 id="t-vitrines">Trois commerces inventés, trois sites qui ne se ressemblent pas.</h2>
 <p class="chapo">Un restaurant ne se présente pas comme un garage. Ouvrez-les sur votre cellulaire et essayez-les : cherchez un plat, demandez un rendez-vous. Rien n'est envoyé.</p>
 <div class="vitrines vitrines-rang">%(vitrines)s</div>
</div></section>

<section class="bloc" aria-labelledby="t-portail"><div class="w deux">
 <div>
  <h2 id="t-portail">Votre horaire change ce soir ? Changez-le vous-même, avec Face ID.</h2>
  <p class="chapo">Chaque client reçoit un portail, à l'adresse de son propre site. Vous y entrez avec votre visage, votre empreinte ou un mot de passe.</p>
  <p class="suite"><a class="btn" href="/demo.html">Essayer le portail</a></p>
 </div>
 <dl class="paroles" style="margin-top:0">
  <div><dt>Votre horaire et vos prix</dt><dd>Vous les changez en une minute, et c'est en ligne tout de suite.</dd></div>
  <div><dt>Les demandes de vos clients</dt><dd>Rendez-vous, soumissions et messages, avec le numéro à rappeler.</dd></div>
  <div><dt>Un historique</dt><dd>Chaque changement est gardé. Une erreur se corrige en un geste.</dd></div>
  <div><dt>Et pour tout le reste, un texto</dt><dd>Vous préférez ne toucher à rien ? On s'en occupe.</dd></div>
 </dl>
</div></section>

<section class="bloc bloc-givre" aria-labelledby="t-forfaits"><div class="w">
 <h2 id="t-forfaits">Cinq forfaits. Le prix est écrit d'avance.</h2>
 <p class="chapo">Chaque forfait comprend la conception, l'hébergement, la sécurité, les sauvegardes, votre portail et vos changements par texto.</p>
 <ul class="rangs">%(rangs)s</ul>
 <p class="petit" style="margin-top:14px">Création : de 99 $ à 349 $, une seule fois. Payé à l'année : 10 mois pour 12, et la création est offerte.</p>
 <p class="suite"><a class="btn" href="/forfaits.html">Comparer les forfaits</a><a href="/forfaits.html#calculer">Calculer le coût de ma première année</a></p>
</div></section>

<section class="bloc bloc-encre" aria-labelledby="t-paroles"><div class="w">
 <h2 id="t-paroles">Ce qu'on met par écrit.</h2>
 <dl class="paroles">
  <div><dt>48 heures, ou votre mois est remboursé</dt><dd>Un changement compris dans votre forfait est en ligne en 48 heures. L'heure de votre texto fait foi : vous n'avez rien à prouver.</dd></div>
  <div><dt>Vos textes et vos photos restent à vous</dt><dd>Le site est loué, mais votre contenu vous appartient. Si vous partez, on vous le renvoie sur demande.</dd></div>
  <div><dt>Le prix avant de commencer</dt><dd>Un ajout qui sort de votre forfait ? On vous écrit le prix et le délai d'abord. Vous dites oui ou non.</dd></div>
  <div><dt>Aucune promesse qu'on ne contrôle pas</dt><dd>On ne promet ni ventes ni première place dans Google. On promet votre site, son hébergement, sa sécurité et vos changements.</dd></div>
 </dl>
 <p class="suite"><a class="btn btn-creux" style="color:#fff;border-color:#fff" href="/engagements.html">Lire tous nos engagements</a></p>
</div></section>

<section class="bloc" id="questions" aria-labelledby="t-questions"><div class="w deux">
 <div><h2 id="t-questions">Les questions qu'on nous pose.</h2><p class="chapo">Une autre question ? Écrivez à <a href="mailto:%(courriel)s">%(courriel)s</a>.</p></div>
 %(faq)s
</div></section>

<section class="bloc bloc-givre" id="apercu" aria-labelledby="t-apercu"><div class="w deux">
 <div>
  <h2 id="t-apercu">Demandez votre aperçu gratuit.</h2>
  <p class="chapo">Dites-nous quelques mots sur votre commerce. On vous prépare une première version de votre site et on vous l'envoie. On répond en un jour ouvrable.</p>
  <p style="margin-top:14px">Vous ne payez rien avant d'avoir vu votre site et d'avoir dit oui. Si ça ne vous convient pas, on efface l'aperçu.</p>
  <p class="petit" style="margin-top:14px">Vous travaillez avec des commerces (photographe, graphiste, agence) ? <a href="/partenaires.html">Voyez la page Partenaires.</a></p>
 </div>
 %(form)s
</div></section>
''' % dict(m=argent(essentiel["m"]), c=argent(essentiel["c"]), metiers=metiers, vitrines=vitrines, rangs=rangs, faq=faq(), form=formulaire_apercu(), courriel=COURRIEL)
    schema = {"@context": "https://schema.org", "@type": "ProfessionalService", "name": "Studio Atlas Rimouski", "url": SITE + "/", "image": SITE + "/og.png", "logo": SITE + "/favicon.svg",
              "description": "Studio web de Rimouski : sites sur mesure, adaptés au cellulaire et entretenus chaque mois, dès 30 $ par mois.", "email": COURRIEL,
              "areaServed": [{"@type": "City", "name": "Rimouski"}, {"@type": "AdministrativeArea", "name": "Bas-Saint-Laurent"}],
              "address": {"@type": "PostalAddress", "addressLocality": "Rimouski", "addressRegion": "QC", "addressCountry": "CA"}, "priceRange": "30 $ à 89 $ par mois", "knowsLanguage": "fr-CA"}
    page("index.html", "Site web pour commerce à Rimouski, dès 30 $ par mois | Studio Atlas",
         "Studio Atlas fait le site web de votre commerce à Rimouski, puis s'en occupe chaque mois : dès 30 $ par mois, changements par texto en 48 heures. Aperçu gratuit avant de payer.",
         corps, schema=schema, donnees={"essai-donnees": ESSAI})


# ───────────────────────────── Forfaits, comparateur, calculateur (M10) ─────────────────────────────
def forfaits():
    n = [f["n"] for f in FORFAITS]

    def cellule(v):
        return '<td class="%s">%s</td>' % ("non" if v in ("Non", "Aucun") else "oui" if v == "Oui" else "", v)
    lignes = [("Par mois", [argent(f["m"]) for f in FORFAITS]), ("Création, une fois", ["%s, ou 0 $ si vous gardez l'aperçu préparé" % argent(FORFAITS[0]["c"])] + [argent(f["c"]) for f in FORFAITS[1:]]),
              ("Payé à l'année", ["%s pour 12 mois, création offerte" % argent(f["m"] * 10) for f in FORFAITS])] + COMPARE + [("Mise en ligne", [f["delai_court"] for f in FORFAITS])]
    table = ('<div class="compare-choix"><label>Comparer<select id="compare-a">%s</select></label><label>avec<select id="compare-b">%s</select></label></div>\n'
             '<div class="defile"><table class="compare" data-a="1" data-b="2"><caption>Chaque forfait comprend tout ce qu\'il y a dans le précédent. Prix avant taxes.</caption>'
             '<thead><tr><th scope="col"><span class="sr">Ce qui est compris</span></th>%s</tr></thead><tbody>%s</tbody></table></div>') % (
        "".join('<option value="%d"%s>%s</option>' % (i + 1, " selected" if i == 0 else "", x) for i, x in enumerate(n)),
        "".join('<option value="%d"%s>%s</option>' % (i + 1, " selected" if i == 1 else "", x) for i, x in enumerate(n)),
        "".join('<th scope="col">%s</th>' % x for x in n),
        "".join('<tr><th scope="row">%s</th>%s</tr>' % (t, "".join(cellule(v) for v in vals)) for t, vals in lignes))

    def detail(i, f):
        liste = lambda items: "<ul>%s</ul>" % "".join("<li>%s</li>" % x for x in items)
        ex = ""
        if f["exemple"]:
            ex = '<p><a href="/exemples/%s">Essayer l\'exemple : %s</a>%s.</p>' % (f["exemple"][0], f["exemple"][1], " (" + f["exemple"][2] + ")" if f["exemple"][2] else "")
        creation = "%s, ou 0 $ si vous acceptez l'aperçu gratuit qu'on vous a préparé" % argent(f["c"]) if i == 0 else argent(f["c"]) + (" (sur soumission au-delà de 25 produits)" if f["k"] == "boutique" else "")
        return '''<details id="%s"%s><summary><b>%s</b><i>%s par mois</i><span>%s</span></summary><div class="plan-corps">
 <p>%s</p><p><b>Pour qui :</b> %s</p>
 <p class="petit">Création : %s. En ligne : %s. Payé à l'année : %s pour 12 mois, création offerte.</p>
 <div class="plan-cols"><div><h4>Ce que vos clients peuvent faire</h4>%s</div><div><h4>Ce que vous recevez</h4>%s</div><div><h4>Ce qui n'est pas compris</h4>%s</div></div>
 <p><b>Vos changements :</b> %s</p>%s
 <p class="suite"><a class="btn" href="/contact.html?sujet=forfait&amp;forfait=%s#apercu">Demander le forfait %s</a><a href="?forfait=%s#calculer">Calculer mon prix avec ce forfait</a></p>
</div></details>''' % (f["k"], " open" if i == 0 else "", f["n"], argent(f["m"]), f["pour"], f["intro"], f["qui"], creation, f["delai"], argent(f["m"] * 10),
                       liste(f["clients"]), liste(f["recu"]), liste(f["pas"]), f["chg"], ex, f["n"], f["n"], f["k"])

    def choix_option(o):
        if "pct" in o:
            prix = "+%d %%" % o["pct"]
        else:
            prix = "".join("<span>%s <small>%s</small></span>" % (argent(v), t) for v, t in ((o["m"], "par mois"), (o["c"], "une fois")) if v)
        return '<label><input type="checkbox" name="o-%s"><span>%s<small>%s <b data-etat="%s"></b></small></span><em>%s</em></label>' % (o["k"], o["n"], o["d"], o["k"], prix)

    besoins = [(0, "Montrer mon horaire, mes photos et mes coordonnées"), (1, "Recevoir des demandes de rendez-vous ou de soumission"), (2, "Avoir un menu cliquable, une galerie ou plusieurs pages"),
               (3, "Être en français et en anglais, avec des nouvelles et des promotions"), (4, "Vendre des produits en ligne")]
    # Trois calculs écrits au long, faits par la même fonction que le calculateur (essais/vitrine.test.mjs les recompte).
    exemples = [("Une coiffeuse qui prend des rendez-vous", "rendez-vous", ["domaine"], False),
                ("Un restaurant avec menu cliquable", "professionnel", ["domaine", "banniere", "reservations"], False),
                ("Un garage à qui on a montré son aperçu", "essentiel", ["mention"], True)]
    preuves = []
    for titre, k, opts, ap in exemples:
        f = FORFAIT[k]
        depart, mens, an = cout(k, opts, apercu=ap)
        _, _, an_annuel = cout(k, opts, annuel=True)
        l = ["Forfait %s : %s par mois" % (f["n"], argent(f["m"]))] + ["%s : %s%s" % (OPTION[o]["n"], "+ " + argent(OPTION[o]["m"]) + " par mois" if OPTION[o]["m"] else "", (" et " if OPTION[o]["m"] and OPTION[o]["c"] else "") + (argent(OPTION[o]["c"]) + " une fois" if OPTION[o]["c"] else "")) for o in opts]
        l += ["Création : %s" % ("0 $, il garde l'aperçu préparé" if ap else argent(f["c"]))]
        l += ["<b>À la signature : %s</b>" % (argent(depart) if depart else "rien"), "<b>Chaque mois : %s</b>" % argent(mens),
              "<b>12 premiers mois : %s12 × %s = %s</b>" % (argent(depart) + " + " if depart else "", argent(mens), argent(an)), "Payé à l'année : %s" % argent(an_annuel)]
        preuves.append('<article><h3>%s</h3><pre>%s</pre></article>' % (titre, "\n".join(l)))

    corps = '''
<section class="entete-page"><div class="w">
 <h1>Cinq forfaits. Les prix sont écrits d'avance.</h1>
 <p class="chapo">Des frais de création une seule fois, puis un abonnement par mois qui comprend l'hébergement, la sécurité, les sauvegardes et vos changements par texto. Tous les prix sont avant taxes.</p>
 <p class="suite"><a class="btn" href="#calculer">Calculer mon prix</a><a href="#detail">Lire chaque forfait en détail</a><a href="#paiement">Quand je paie, et pour combien de temps</a></p>
</div></section>

<section class="bloc bloc-serre" aria-labelledby="t-compare" style="padding-top:0"><div class="w">
 <h2 id="t-compare">Les cinq forfaits côte à côte.</h2>
 <div style="margin-top:22px">%(table)s</div>
 <p class="petit" style="margin-top:14px"><b>Compris dans tous les forfaits :</b> conception sur mesure, adaptation au cellulaire, hébergement, certificat HTTPS, sauvegardes, mises à jour de sécurité, référencement de base, deux rondes de révisions avant la mise en ligne, le branchement de votre domaine et votre ligne texto. Une petite mention « Site créé par Studio Atlas Rimouski » apparaît en bas de page.</p>
</div></section>

<section class="bloc bloc-givre" id="calculer" aria-labelledby="t-calcul"><div class="w">
 <h2 id="t-calcul">Calculez votre prix, et le coût de votre première année.</h2>
 <p class="chapo">Choisissez un forfait, cochez vos options : le calcul se fait sous vos yeux, et vous pouvez le refaire à la main.</p>
 <noscript><p class="rappel" style="margin-top:20px">Le calculateur demande JavaScript. Tous les prix sont dans le tableau ci-dessus et dans la liste des options plus bas ; trois calculs complets sont écrits au long sous le calculateur.</p></noscript>
 <div class="calcul" id="calcul-zone">
  <form id="calcul">
   <p class="total-mini" aria-hidden="true"><span>À la signature<b id="m-depart"></b></span><span>Par mois<b id="m-mois"></b></span><span>12 premiers mois<b id="m-an"></b></span></p>
   <fieldset><legend>1. Votre forfait</legend>
    <div class="choix">%(radios)s</div>
    <details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">Pas certain ? Cochez ce que votre site doit faire</summary>
     <div class="choix" style="margin-top:10px">%(besoins)s</div><p class="petit" id="conseil" role="status" style="margin-top:8px"></p></details>
    <div class="choix" id="l-apercu" style="margin-top:8px"><label><input type="checkbox" name="apercu"><span>On m'a déjà préparé un aperçu et je le garde<small>La création de l'Essentiel passe alors de %(c0)s à 0 $.</small></span><em></em></label></div>
   </fieldset>
   <fieldset><legend>2. Vos options par mois</legend><p class="aide">Aucune n'est obligatoire. Vous pouvez en ajouter ou en retirer plus tard.</p><div class="choix">%(opt1)s</div></fieldset>
   <fieldset><legend>3. Les fonctions à installer</legend><p class="aide">Des frais d'installation une fois, puis un montant par mois.</p><div class="choix">%(opt2)s</div></fieldset>
   <fieldset><legend>4. Votre façon de payer</legend>
    <div class="choix"><label><input type="radio" name="paiement" value="mensuel" checked><span>Chaque mois<small>L'abonnement le 1er du mois. La création à la signature.</small></span><em></em></label>
    <label><input type="radio" name="paiement" value="annuel"><span>Une fois par année<small>Vous payez 10 mois pour 12, et la création du site est offerte.</small></span><em></em></label></div></fieldset>
  </form>
  <aside class="total" id="total" aria-live="polite" aria-labelledby="t-total">
   <h3 id="t-total">Votre prix</h3><p class="petit" id="t-forfait" style="margin-top:2px"></p>
   <dl>
    <div><dt id="t-depart-l">À la signature</dt><dd id="t-depart"></dd></div>
    <div><dt id="t-mois-l">Ensuite, chaque mois</dt><dd id="t-mois"></dd></div>
    <div class="an"><dt>Vos 12 premiers mois</dt><dd id="t-an"></dd></div>
   </dl>
   <p class="preuve" id="t-preuve"></p>
   <a class="btn btn-oui" id="t-go" href="%(apercu)s">Demander ce forfait</a>
   <a class="btn btn-creux" href="%(apercu)s">Voir d'abord mon aperçu gratuit</a>
   <p class="petit">Avant taxes. Le reste du mois de la mise en ligne est offert. Le rabais annuel s'applique au forfait ; les options restent au mois. Le prix exact est écrit dans votre contrat avant que vous signiez.</p>
  </aside>
 </div>
 <h3 style="margin-top:48px;font-size:24px;font-weight:900">Trois calculs faits au long.</h3>
 <p class="petit" style="margin-top:6px">Refaites-les à la main, ou entrez les mêmes choix dans le calculateur : vous devez arriver aux mêmes chiffres.</p>
 <div class="preuves">%(preuves)s</div>
</div></section>

<section class="bloc" id="detail" aria-labelledby="t-detail"><div class="w">
 <h2 id="t-detail">Chaque forfait en détail.</h2>
 <p class="chapo">Ce que vos clients peuvent faire, ce que vous recevez, et ce qui n'est pas compris, sans petits caractères.</p>
 <div class="plans">%(details)s</div>
 <p style="margin-top:22px">Pas certain du forfait ? <a href="/contact.html">Écrivez-nous</a> : on vous dit lequel vous convient, même si c'est le moins cher.</p>
</div></section>

<section class="bloc bloc-givre" aria-labelledby="t-options"><div class="w">
 <h2 id="t-options">Toutes les options, avec leur prix.</h2>
 <div class="deux deux-egal" style="margin-top:26px">
  <div class="defile"><table><caption>Extras par mois</caption><tbody>%(extras)s</tbody></table></div>
  <div class="defile"><table><caption>Options à installer</caption><thead><tr><th scope="col">Option</th><th scope="col">Une fois</th><th scope="col">Par mois</th></tr></thead><tbody>%(install)s</tbody></table>
  <p class="petit" style="margin-top:12px">Les outils de réservation, de commande et de paiement choisis avec vous sont payés directement à leur fournisseur.</p></div>
 </div>
</div></section>

<section class="bloc" id="paiement" aria-labelledby="t-paiement"><div class="w">
 <h2 id="t-paiement">Quand vous payez, et pour combien de temps.</h2>
 <dl class="paroles">
  <div><dt>À la signature</dt><dd>Les frais de création, par virement Interac, s'il y en a. Ils sont offerts si vous payez l'année, et à 0 $ pour un Essentiel dont vous acceptez l'aperçu. On commence ensuite.</dd></div>
  <div><dt>À la mise en ligne</dt><dd>Rien. Le reste du mois est offert.</dd></div>
  <div><dt>Le 1er du mois</dt><dd>L'abonnement. La facture est envoyée 5 jours avant.</dd></div>
  <div><dt>Ou une fois par année</dt><dd>10 mois pour 12, et la création est offerte.</dd></div>
  <div><dt>L'engagement</dt><dd>12 mois, puis de mois en mois, avec 30 jours d'avis. Si vous partez avant 12 mois, vous payez seulement les frais de création qui vous avaient été offerts.</dd></div>
  <div><dt>Votre nom de domaine</dt><dd>Achetez-le vous-même : il est à vous et on le branche gratuitement. Ou prenez le domaine clé en main, à 4 $ par mois : on l'achète, on le gère et on le renouvelle. Il reste alors la propriété de Studio Atlas Rimouski. Si vous annulez, vous pouvez le racheter pour 50 $. Sinon, on ne le renouvelle pas et il expire.</dd></div>
  <div><dt>Le site est loué</dt><dd>Son design et son code restent à Studio Atlas, et il est mis hors ligne à la fin de la période payée. Vos textes et vos photos vous sont renvoyés sur demande.</dd></div>
  <div><dt>Parrainage</dt><dd>Vous nous recommandez un commerce et il signe ? Vous recevez chacun un mois gratuit. Il n'y a pas de limite.</dd></div>
 </dl>
</div></section>

<section class="bloc bloc-givre" aria-labelledby="t-changements"><div class="w">
 <h2 id="t-changements">Vos changements, et les mots qu'on utilise.</h2>
 <p class="chapo">Vous changez d'horaire ou de plat du jour ? Envoyez un texto au numéro qu'on vous donne à la signature. C'est fait en 48 heures, ou votre mois est remboursé.</p>
 <dl class="paroles">
  <div><dt>Mises à jour</dt><dd>Gratuites. Horaire, prix, plats du menu, coordonnées, textes, une photo à remplacer. De 2 à 10 par mois selon votre forfait.</dd></div>
  <div><dt>Ajouts</dt><dd>Une nouvelle section, des photos de plus, une promotion. Compris dans le temps de votre forfait, puis 15 $ par 30 minutes.</dd></div>
  <div><dt>Projets</dt><dd>Une nouvelle page, une nouvelle fonction ou une refonte. Toujours avec un prix écrit avant de commencer.</dd></div>
  <div><dt>Page ou section</dt><dd>Une section est un bloc dans une page, comme l'horaire. Une page a sa propre adresse, comme la page Menu. L'Essentiel, c'est une seule page avec jusqu'à 6 sections.</dd></div>
  <div><dt>Demande de rendez-vous ou réservation</dt><dd>Avec une demande (forfait Rendez-vous), le client propose ses disponibilités et vous le rappelez. Avec la réservation en ligne (option), il choisit lui-même une heure libre dans votre agenda.</dd></div>
  <div><dt>Création ou abonnement</dt><dd>La création se paie une fois, au départ, pour concevoir votre site. L'abonnement se paie chaque mois et garde le site en ligne, sécurisé et à jour.</dd></div>
 </dl>
 <p class="suite"><a class="btn btn-oui" href="%(apercu)s">Demander mon aperçu gratuit</a><a href="/engagements.html">Lire nos engagements</a></p>
</div></section>
''' % dict(
        table=table, apercu=APERCU, c0=argent(FORFAITS[0]["c"]),
        radios="".join('<label><input type="radio" name="forfait" value="%s"%s><span>%s<small>%s</small></span><em><span>%s <small>par mois</small></span><span>%s <small>une fois</small></span></em></label>' % (
            f["k"], " checked" if i == 0 else "", f["n"], f["pour"], argent(f["m"]), argent(f["c"])) for i, f in enumerate(FORFAITS)),
        besoins="".join('<label><input type="checkbox" data-besoin="%d"><span>%s</span><em></em></label>' % b for b in besoins),
        opt1="".join(choix_option(o) for o in OPTIONS if o.get("groupe") != 2), opt2="".join(choix_option(o) for o in OPTIONS if o.get("groupe") == 2),
        preuves="".join(preuves), details="".join(detail(i, f) for i, f in enumerate(FORFAITS)),
        extras="".join('<tr><th scope="row" style="color:inherit;font-size:17px">%s%s</th><td style="white-space:nowrap;font-weight:700">%s</td></tr>' % (o["n"], '<br><span class="petit">%s</span>' % o["d"] if o["d"] else "", argent(o["m"])) for o in OPTIONS if o.get("groupe") != 2),
        install="".join('<tr><th scope="row" style="color:inherit;font-size:17px">%s</th><td>%s</td><td>%s</td></tr>' % (
            o["n"], "50 % de la création" if "pct" in o else argent(o["c"]), "+50 %" if "pct" in o else (argent(o["m"]) if o["m"] else "")) for o in OPTIONS if o.get("groupe") == 2)
        + '<tr><th scope="row" style="color:inherit;font-size:17px">Rédaction des textes, travail hors forfait</th><td colspan="2">60 $ l\'heure</td></tr>')
    page("forfaits.html", "Forfaits et prix : site web dès 30 $ par mois | Studio Atlas Rimouski",
         "Cinq forfaits de 30 $ à 89 $ par mois, comparés côte à côte. Calculez vos frais de départ, votre mensualité et le coût de votre première année, options comprises.",
         corps, courant="/forfaits.html", donnees={"prix": {"forfaits": [{x: f[x] for x in ("k", "n", "m", "c")} for f in FORFAITS], "options": [{x: o[x] for x in ("k", "n", "m", "c", "pct", "seulement", "compris") if x in o} for o in OPTIONS]}})


# ───────────────────────────── Galerie des exemples (M14) ─────────────────────────────
def exemples():
    blocs = "".join('''<article class="vitrine"><a class="vitrine-img" href="/exemples/%s" aria-label="Ouvrir le site du %s">%s</a>
 <div><h2 style="font-size:30px">%s</h2><p class="etiq">%s</p><p style="margin-top:12px;font-size:20px">%s</p>
 <p style="margin-top:14px;font-weight:700">À essayer :</p><ul>%s</ul>
 <p class="suite"><a class="btn" href="/exemples/%s">Ouvrir le site du %s</a><a href="/contact.html?exemple=%s#apercu">Je veux un site comme ça</a></p></div></article>''' % (
        v["slug"], v["nom"], photo_vitrine(v, "eager" if i == 0 else "lazy"), v["nom"], etiquette(v), v["phrase"], "".join("<li>%s</li>" % x for x in v["essais"]), v["slug"], v["nom"], v["nom"].replace(" ", "%20")) for i, v in enumerate(VITRINES))
    corps = '''
<section class="entete-page"><div class="w">
 <h1>Trois sites à essayer.</h1>
 <p class="chapo">Ces trois commerces sont inventés. Leurs sites, eux, sont vrais : ouvrez-les, cherchez un plat, demandez un rendez-vous. Aucun formulaire n'envoie quoi que ce soit, et chaque site a un bouton pour revenir ici.</p>
</div></section>
<section class="bloc" style="padding-top:8px"><div class="w"><div class="vitrines vitrines-large">%s</div></div></section>

<section class="bloc bloc-givre" aria-labelledby="t-vrai"><div class="w">
 <h2 id="t-vrai">Ce qui est inventé, ce qui est vrai, ce qui s'en vient.</h2>
 <dl class="paroles">
  <div><dt>Les démonstrations</dt><dd>Le Bistro du Havre, le Salon Marée et le Garage Boréal n'existent pas. Leurs noms, leurs prix et leurs coordonnées sont inventés, et leurs photos ont été générées par ordinateur. Chaque site le dit en haut de la page. Le vôtre serait fait avec vos propres photos.</dd></div>
  <div><dt>Les sites de nos clients</dt><dd>Aucun n'est montré ici pour l'instant. Un site de client paraîtra sur cette page seulement avec l'accord écrit du commerçant. On ne présente jamais un commerce inventé comme un client.</dd></div>
  <div><dt>Ce qui s'en vient</dt><dd>Un exemple du forfait Entreprise (en français et en anglais) et un exemple du forfait Boutique (panier et paiement) sont en préparation. Ils ne sont pas encore disponibles.</dd></div>
  <div><dt>Votre propre aperçu</dt><dd>Le meilleur exemple, c'est le vôtre : on prépare gratuitement une première version de votre site, avec votre nom et votre horaire. Il reste privé et n'apparaît pas dans Google.</dd></div>
 </dl>
 <p class="suite"><a class="btn btn-oui" href="%s">Demander mon aperçu gratuit</a><a href="/demo.html">Essayer aussi le portail du commerçant</a></p>
</div></section>
''' % (blocs, APERCU)
    page("exemples/index.html", "Exemples de sites web à essayer : restaurant, salon, garage | Studio Atlas Rimouski",
         "Trois sites de démonstration à essayer sur votre cellulaire : un restaurant, un salon de coiffure et un garage. Commerces inventés, clairement identifiés.", corps, courant="/exemples/")


# ───────────────────────────── Engagements (M15) ─────────────────────────────
def engagements():
    corps = '''
<section class="entete-page"><div class="w">
 <h1>Ce qu'on s'engage à faire, et ce qu'on ne promet pas.</h1>
 <p class="chapo">Louer son site, c'est confier à quelqu'un le soin de s'en occuper. Voici, en mots simples, ce que Studio Atlas prend en charge, ce qui reste à vous et ce qui arrive si vous partez. Votre contrat reprend tout ça par écrit, et c'est lui qui compte.</p>
</div></section>

<section class="bloc bloc-serre" aria-labelledby="t-entretien" style="padding-top:0"><div class="w">
 <h2 id="t-entretien">Votre site est entretenu.</h2>
 <dl class="paroles">
  <div><dt>Hébergement et cadenas</dt><dd>Votre site est hébergé sur le réseau de Cloudflare, avec le cadenas HTTPS sur chaque page. Le certificat se renouvelle tout seul : il n'expire pas par oubli.</dd></div>
  <div><dt>Mises à jour de sécurité</dt><dd>Quand une faille est découverte, on corrige tous les sites en même temps. Vous n'avez rien à installer, jamais.</dd></div>
  <div><dt>Sauvegardes</dt><dd>Vos textes, vos prix, votre horaire et les demandes de vos clients sont sauvegardés à mesure. Chaque changement fait dans votre portail est gardé dans un historique, et une erreur se corrige en un geste. Gardez quand même une copie de vos photos originales.</dd></div>
  <div><dt>Disponibilité</dt><dd>On prend les moyens raisonnables pour que votre site reste en ligne, rapide et sécurisé. On ne promet pas qu'il ne sera jamais interrompu : personne ne peut le promettre honnêtement. Quand une interruption dépend de nous, on la corrige en priorité.</dd></div>
 </dl>
 <p class="suite"><a href="/cybersecurite.html">Voir tout ce qui protège votre site</a></p>
</div></section>

<section class="bloc bloc-givre" id="garantie" aria-labelledby="t-garantie"><div class="w">
 <h2 id="t-garantie">Vos changements : 48 heures, ou votre mois est remboursé.</h2>
 <p class="chapo">Un changement compris dans votre forfait, demandé par texto ou par courriel, est en ligne dans les 48 heures. Sinon, on vous rembourse l'abonnement du mois en cours.</p>
 <dl class="paroles">
  <div><dt>Ce qui compte comme un changement</dt><dd>Votre horaire, un prix, votre menu, vos coordonnées, un texte ou une photo à remplacer, dans la limite du nombre de changements de votre forfait (de 2 à 10 par mois).</dd></div>
  <div><dt>Quand les 48 heures commencent</dt><dd>Au moment où on a reçu tout ce qu'il faut, comme le texte exact ou la photo. S'il manque quelque chose, on vous le demande, et les 48 heures commencent à votre réponse.</dd></div>
  <div><dt>Si on dépasse le délai</dt><dd>On rembourse l'abonnement du mois, par virement Interac ou en crédit sur le mois suivant, à votre choix. Vous n'avez rien à prouver : l'heure de votre message fait foi. Un même mois n'est remboursé qu'une fois, et les options payées à un autre fournisseur ne sont pas remboursées.</dd></div>
  <div><dt>Ce qui n'est pas couvert</dt><dd>Les ajouts, comme une nouvelle page, une nouvelle section ou une nouvelle fonction : on vous donne un prix et un délai avant de commencer. La garantie est aussi suspendue pendant une situation hors de notre contrôle, par exemple une panne majeure d'Internet, d'électricité ou de notre hébergeur.</dd></div>
 </dl>
</div></section>

<section class="bloc" aria-labelledby="t-soutien"><div class="w deux">
 <div><h2 id="t-soutien">Quand vous avez besoin de nous.</h2>
 <p class="chapo">Vous écrivez par texto ou par courriel. On répond en un jour ouvrable.</p></div>
 <div>
  <p>Chaque client a un responsable attitré. C'est lui qui construit votre site, qui le connaît et qui répond à vos messages. Il n'y a pas de centre d'appels, pas de billet de soutien, pas de file d'attente.</p>
  <p style="margin-top:14px">Studio Atlas Rimouski est un petit studio web de Rimouski. On préfère vous le dire plutôt que de vous montrer des photos d'une équipe qui n'existe pas.</p>
  <p style="margin-top:14px"><b>Une urgence sur votre site ?</b> Écrivez-nous : une panne qui dépend de nous passe avant tout le reste. <b>Un appareil perdu ou un employé qui part ?</b> Écrivez-nous tout de suite : on coupe ses accès à votre portail.</p>
 </div>
</div></section>

<section class="bloc bloc-givre" aria-labelledby="t-propriete"><div class="w">
 <h2 id="t-propriete">Ce qui est à vous, ce qui est à nous.</h2>
 <div class="cotes">
  <div><h3>À vous</h3><ul>
   <li>Vos textes, vos photos et votre logo.</li>
   <li>Les demandes reçues par vos formulaires : vous pouvez les télécharger en tout temps.</li>
   <li>Votre nom de domaine, si vous l'avez acheté vous-même. On le branche sans frais.</li></ul></div>
  <div><h3>À Studio Atlas</h3><ul>
   <li>Le design et le code du site : il est loué, pas vendu.</li>
   <li>Le domaine clé en main (4 $ par mois), qu'on achète et qu'on renouvelle pour vous. Vous pouvez le racheter pour 50 $ si vous partez.</li></ul></div>
 </div>
 <h2 style="margin-top:56px">Vos responsabilités, et les nôtres.</h2>
 <div class="cotes">
  <div><h3>De votre côté</h3><ul>
   <li>Nous donner des informations exactes : prix, horaire, services.</li>
   <li>Avoir le droit d'utiliser les textes, les photos et les logos que vous nous demandez de publier.</li>
   <li>Regarder votre aperçu et nous dire ce qu'il faut corriger, pendant les deux rondes de révisions.</li>
   <li>Garder pour vous l'accès à votre portail : ce que vous y changez paraît sur votre site sous votre responsabilité.</li>
   <li>Payer l'abonnement le 1er du mois.</li></ul></div>
  <div><h3>Du nôtre</h3><ul>
   <li>Concevoir, héberger et entretenir votre site.</li>
   <li>Faire vos changements dans le délai promis.</li>
   <li>Vous écrire le prix et le délai avant tout ajout.</li>
   <li>Protéger vos renseignements et ceux de vos clients, sans les vendre ni nous en servir pour autre chose.</li>
   <li>Vous tenir au courant, par texto ou par courriel, s'il y a une panne.</li></ul></div>
 </div>
</div></section>

<section class="bloc" aria-labelledby="t-limites"><div class="w deux">
 <div><h2 id="t-limites">Les limites du service.</h2><p class="chapo">Autant les connaître avant de signer.</p></div>
 <ul style="padding-left:22px;display:grid;gap:10px">
  <li>Le nombre de changements par mois dépend de votre forfait : de 2 à 10. Au-delà, ou pour un ajout, c'est 15 $ par 30 minutes, annoncé d'avance.</li>
  <li>On ne promet aucun résultat d'affaires : nombre de clients, ventes, appels ou position dans Google.</li>
  <li>Les outils de réservation, de commande et de paiement sont payés directement à leur fournisseur, y compris les frais par transaction.</li>
  <li>Le soutien se fait par texto et par courriel. Il n'y a pas de ligne téléphonique de soutien.</li>
  <li>On peut refuser de publier un contenu illégal, trompeur ou haineux.</li>
  <li>Sauf faute intentionnelle ou faute lourde, notre responsabilité se limite aux sommes que vous avez payées pendant les 3 derniers mois.</li>
 </ul>
</div></section>

<section class="bloc bloc-encre" id="depart" aria-labelledby="t-depart"><div class="w">
 <h2 id="t-depart">Si vous partez.</h2>
 <dl class="paroles">
  <div><dt>La durée</dt><dd>Le contrat dure 12 mois, puis continue de mois en mois, avec 30 jours d'avis.</dd></div>
  <div><dt>Avant 12 mois</dt><dd>Vous payez seulement le mois commencé et les frais de création qui vous avaient été offerts. Il n'y a pas d'autre pénalité.</dd></div>
  <div><dt>Votre site</dt><dd>Il est mis hors ligne à la fin de la période payée.</dd></div>
  <div><dt>Votre contenu</dt><dd>Vos textes et vos photos vous sont renvoyés sur demande. Les demandes de vos clients se téléchargent depuis votre portail.</dd></div>
  <div><dt>Votre nom de domaine</dt><dd>S'il est à vous, il reste à vous. S'il est clé en main, vous pouvez le racheter pour 50 $. Sinon, on ne le renouvelle pas et il expire.</dd></div>
 </dl>
 <p class="suite"><a class="btn btn-oui" href="%s">Demander mon aperçu gratuit</a><a href="/conditions.html">Lire les conditions complètes</a><a href="/apres-la-mise-en-ligne.html">Voir la vie après la mise en ligne</a></p>
</div></section>
''' % APERCU
    page("engagements.html", "Nos engagements : entretien, garantie 48 heures, départ | Studio Atlas Rimouski",
         "Ce que Studio Atlas prend en charge pour votre site, la garantie 48 heures et ses conditions, ce qui vous appartient, les limites du service et ce qui arrive si vous partez.", corps, courant="/engagements.html")


# ───────────────────────────── Après la mise en ligne et partenaires (M16) ─────────────────────────────
def apres():
    corps = '''
<section class="entete-page"><div class="w">
 <h1>Une fois votre site en ligne, voici comment ça se passe.</h1>
 <p class="chapo">Un site qu'on ne touche plus devient vite faux : un prix périmé, un horaire d'été en plein hiver. Le vôtre reste à jour, parce que quelqu'un s'en occupe chaque mois.</p>
</div></section>

<section class="bloc bloc-serre" aria-labelledby="t-annee" style="padding-top:0"><div class="w">
 <h2 id="t-annee">Votre première année, moment par moment.</h2>
 <dl class="paroles">
  <div><dt>Le jour de la mise en ligne</dt><dd>On vous envoie l'adresse de votre site, votre numéro pour les textos et le lien de votre portail. Vous n'avez rien à payer ce jour-là : le reste du mois est offert.</dd></div>
  <div><dt>Un mardi ordinaire</dt><dd>Votre fournisseur monte ses prix. Vous nous écrivez : « La chaudrée passe à 10,50 $. » C'est en ligne en 48 heures, souvent bien avant. C'est une mise à jour comprise dans votre forfait.</dd></div>
  <div><dt>La veille d'un congé</dt><dd>Il est 21 h et vous décidez de fermer demain. Vous ouvrez votre portail avec Face ID et vous changez l'horaire vous-même. C'est en ligne tout de suite.</dd></div>
  <div><dt>Quand vous voulez du nouveau</dt><dd>Une section pour vos gâteaux de fête, une promotion de printemps. C'est un ajout : il entre dans le temps d'ajouts de votre forfait, ou on vous écrit le prix avant de commencer (15 $ par 30 minutes).</dd></div>
  <div><dt>Le 1er de chaque mois</dt><dd>Votre abonnement. La facture arrive cinq jours avant, et le montant est celui de votre contrat.</dd></div>
  <div><dt>Si quelque chose cloche</dt><dd>Vous nous écrivez. On répond en un jour ouvrable, et une panne qui dépend de nous passe avant tout le reste.</dd></div>
  <div><dt>Après douze mois</dt><dd>Vous continuez de mois en mois. Vous pouvez arrêter avec 30 jours d'avis, et on vous renvoie vos textes et vos photos sur demande.</dd></div>
 </dl>
</div></section>

<section class="bloc bloc-givre" aria-labelledby="t-qui"><div class="w">
 <h2 id="t-qui">Ce que vous faites, ce qu'on fait.</h2>
 <div class="cotes">
  <div><h3>Vous, si vous en avez envie</h3><ul>
   <li>Changer votre horaire, vos prix et vos annonces dans votre portail.</li>
   <li>Lire les demandes de vos clients et les rappeler.</li>
   <li>Revenir en arrière si vous vous êtes trompé.</li></ul>
   <p class="suite"><a class="btn" href="/demo.html">Essayer le portail</a></p></div>
  <div><h3>Nous, chaque mois</h3><ul>
   <li>Faire les changements que vous demandez par texto.</li>
   <li>Garder le site en ligne, sécurisé et sauvegardé.</li>
   <li>Faire les mises à jour techniques, sans que vous ayez à y penser.</li>
   <li>Vous écrire le prix avant tout travail qui sort de votre forfait.</li></ul>
   <p class="suite"><a href="/engagements.html">Lire nos engagements</a></p></div>
 </div>
</div></section>

<section class="bloc" aria-labelledby="t-suite"><div class="w deux">
 <div><h2 id="t-suite">Tout commence par un aperçu.</h2><p class="chapo">On prépare une première version de votre site, gratuitement. Vous décidez ensuite.</p>
 <p class="suite"><a class="btn btn-oui" href="%s">Demander mon aperçu gratuit</a><a href="/forfaits.html">Voir les forfaits</a></p></div>
 <p class="petit">Vous n'êtes pas un commerçant, mais vous travaillez avec des commerces de la région ? <a href="/partenaires.html">La page Partenaires est pour vous.</a></p>
</div></section>
''' % APERCU
    page("apres-la-mise-en-ligne.html", "Après la mise en ligne : comment Studio Atlas s'occupe de votre site | Rimouski",
         "Ce qui se passe une fois votre site en ligne : vos changements par texto, votre portail avec Face ID, la facturation, le soutien et la fin du contrat, avec des exemples concrets.", corps)


def partenaires():
    genres = ["Photographe ou vidéaste", "Graphiste ou imprimeur", "Agence ou consultant", "Comptable ou conseiller d'affaires", "Association ou regroupement de commerçants", "Entreprise avec plusieurs succursales", "Autre"]
    corps = '''
<section class="entete-page"><div class="w">
 <h1>Vous travaillez avec des commerces d'ici ? Parlons-en.</h1>
 <p class="chapo">Vos clients vous demandent parfois un site web, et ce n'est pas votre métier. Studio Atlas peut le faire et l'entretenir, pendant que vous gardez votre relation avec eux.</p>
 <p class="suite"><a class="btn" href="#demande">Proposer une collaboration</a><a href="%(apercu)s">Je suis un commerçant : je veux un aperçu</a></p>
</div></section>

<section class="bloc bloc-serre" aria-labelledby="t-qui" style="padding-top:0"><div class="w">
 <h2 id="t-qui">Avec qui on aimerait travailler.</h2>
 <dl class="paroles">
  <div><dt>Photographes et vidéastes</dt><dd>Vos photos font le site. On les met en valeur dans le site de votre client, avec votre crédit si vous le voulez.</dd></div>
  <div><dt>Graphistes et imprimeurs</dt><dd>Vous avez fait le logo, l'enseigne ou le menu. On monte le site à partir de votre identité visuelle, sans la réinventer.</dd></div>
  <div><dt>Agences et consultants</dt><dd>Vous gardez la stratégie et la relation. On s'occupe du site et de son entretien, chaque mois.</dd></div>
  <div><dt>Comptables et conseillers</dt><dd>Un client se lance et n'a pas de site ? Vous pouvez nous le présenter : il reçoit un aperçu gratuit avant de décider.</dd></div>
  <div><dt>Regroupements et entreprises</dt><dd>Plusieurs commerces ou plusieurs succursales à mettre en ligne en même temps : on en discute ensemble.</dd></div>
 </dl>
</div></section>

<section class="bloc bloc-givre" aria-labelledby="t-cadre"><div class="w deux">
 <div><h2 id="t-cadre">Ce qui est décidé, et ce qui ne l'est pas.</h2></div>
 <div>
  <p>Il n'y a pas de programme de partenariat officiel pour l'instant, et aucune commission n'est promise sur cette page. Chaque collaboration se discute au cas par cas et se met par écrit avant de commencer.</p>
  <p style="margin-top:14px">La seule formule déjà en place est le parrainage entre clients : un client qui nous recommande un commerce reçoit un mois gratuit, et le nouveau client aussi.</p>
  <p style="margin-top:14px">Ce qui ne change pas, peu importe l'entente : les prix affichés sont les mêmes pour tous, le commerçant voit son site avant de payer, et on ne publie jamais de faux avis ni de faux chiffres.</p>
 </div>
</div></section>

<section class="bloc" id="demande" aria-labelledby="t-demande"><div class="w deux">
 <div><h2 id="t-demande">Proposez une collaboration.</h2>
  <p class="chapo">Dites-nous ce que vous faites et avec quel genre de commerces vous travaillez. On lit chaque demande et on répond par courriel.</p>
  <p class="petit" style="margin-top:14px">Ce formulaire est réservé aux partenaires. Pour le site de votre propre commerce, <a href="%(apercu)s">demandez plutôt un aperçu gratuit</a>.</p></div>
 <form class="formulaire" action="/api/contact" method="post" data-envoi="partenariat" data-merci="On lit chaque demande de partenariat et on vous répond par courriel.">
  <p class="retour" role="status" hidden></p>
  <div class="piege" aria-hidden="true"><label>Ne pas remplir<input type="text" name="site_web" tabindex="-1" autocomplete="off"></label></div>
  <input type="hidden" name="sujet" value="partenariat"><input type="hidden" name="duree" value="">
  <div class="rang"><label>Votre nom<input type="text" name="nom" autocomplete="name" required maxlength="120"></label><label>Votre entreprise<input type="text" name="entreprise" autocomplete="organization" required maxlength="160"></label></div>
  <label>Ce que vous faites<select name="genre" required><option value="">Choisir</option>%(genres)s</select></label>
  <div class="rang"><label>Courriel<input type="email" name="courriel" autocomplete="email" required maxlength="200"></label><label>Téléphone <small>(facultatif)</small><input type="tel" name="telephone" autocomplete="tel" maxlength="40"></label></div>
  <label>Votre idée de collaboration<textarea name="message" required maxlength="5000" placeholder="Le genre de commerces avec qui vous travaillez, et ce que vous imaginez faire ensemble."></textarea></label>
  <button class="btn" type="submit">Envoyer ma proposition</button>
  <p class="petit">Vos renseignements servent seulement à vous répondre.</p>
 </form>
</div></section>
''' % dict(apercu=APERCU, genres="".join("<option>%s</option>" % g for g in genres))
    page("partenaires.html", "Partenaires : photographes, graphistes et agences du Bas-Saint-Laurent | Studio Atlas Rimouski",
         "Vous travaillez avec des commerces de Rimouski et du Bas-Saint-Laurent ? Proposez une collaboration à Studio Atlas : on fait et on entretient le site de vos clients.", corps)


# ───────────────────────────── Demande d'aperçu, portail, pages de texte ─────────────────────────────
def contact():
    corps = '''
<section class="entete-page" id="apercu"><span id="contact"></span><div class="w deux">
 <div>
  <h1>Demandez votre aperçu gratuit.</h1>
  <p class="chapo">Quelques mots sur votre commerce suffisent. On monte une première version de votre site et on vous l'envoie. On répond en un jour ouvrable.</p>
  <dl class="fiche">
   <div><dt>Le prix</dt><dd>Gratuit<small>Vous ne payez rien avant d'avoir vu votre site et d'avoir dit oui.</small></dd></div>
   <div><dt>Si ça ne vous plaît pas</dt><dd>On l'efface<small>L'aperçu est privé et n'apparaît pas dans Google.</small></dd></div>
   <div><dt>Par courriel</dt><dd><a href="mailto:%(c)s">%(c)s</a></dd></div>
  </dl>
 </div>
 <div><p class="rappel" id="rappel" hidden></p>%(form)s</div>
</div></section>
<section class="bloc bloc-givre" aria-labelledby="t-q"><div class="w deux">
 <div><h2 id="t-q">Avant de nous écrire.</h2><p class="chapo">Les réponses aux questions qu'on nous pose le plus souvent.</p>
 <p class="suite"><a href="/forfaits.html">Voir les forfaits</a><a href="/engagements.html">Lire nos engagements</a></p></div>
 %(faq)s
</div></section>
''' % dict(c=COURRIEL, form=formulaire_apercu(), faq=faq())
    page("contact.html", "Demander un aperçu gratuit de votre site web | Studio Atlas Rimouski",
         "Demandez l'aperçu gratuit du site web de votre commerce à Rimouski : on le prépare avec votre nom et votre horaire, et vous ne payez rien avant d'avoir dit oui.", corps, courant="/contact.html")


DEMOS = [("restaurant", "demo.html", "Restaurant", "un restaurant"), ("garage", "demo-garage.html", "Garage", "un garage"), ("salon", "demo-salon.html", "Salon", "un salon de coiffure")]


def demos():
    for m, fichier, nom, un in DEMOS:
        choix = "".join('<a href="/%s"%s>%s</a>' % (f, ' aria-current="page"' if f == fichier else "", n) for _, f, n, _ in DEMOS)
        corps = '''
<section class="entete-page"><div class="w">
 <h1>Changez un prix. Voyez-le sur le site.</h1>
 <p class="chapo">Voici le portail que chaque client reçoit. Ici, le commerce est inventé et rien n'est enregistré. Essayez-le autant que vous voulez.</p>
 <p class="portail-choix">%s</p>
</div></section>
<section class="bloc bloc-serre" style="padding-top:0"><div class="w portail-cadres">
 <div><h2>1. Le portail du commerçant</h2><iframe src="/demo/portail?m=%s" title="Portail de démonstration : le menu et les prix"></iframe></div>
 <div><h2>2. Son site, tel que ses clients le voient</h2><iframe name="site-demo" id="site-demo" src="/demo/site?m=%s" title="Site de démonstration"></iframe></div>
</div></section>
<section class="bloc bloc-givre" aria-labelledby="t-vrai"><div class="w deux">
 <div><h2 id="t-vrai">Dans le vrai portail, vous gérez aussi le reste.</h2>
 <p class="chapo">La démonstration montre les prix. Le portail de chaque client va plus loin, toujours aussi simplement.</p>
 <p class="suite"><a class="btn btn-oui" href="%s">Demander mon aperçu gratuit</a><a href="/forfaits.html">Voir les forfaits</a></p></div>
 <dl class="paroles" style="margin-top:0">
  <div><dt>Votre horaire</dt><dd>Vos heures d'ouverture, une fermeture, une note pour les jours fériés.</dd></div>
  <div><dt>Vos annonces et vos offres</dt><dd>Un message en haut du site, une promotion avec sa date de fin.</dd></div>
  <div><dt>Les demandes de vos clients</dt><dd>Rendez-vous, soumissions et messages reçus par votre site, avec le numéro à rappeler.</dd></div>
  <div><dt>L'historique</dt><dd>Chaque changement est gardé. Une erreur se corrige en un geste.</dd></div>
  <div><dt>Face ID, votre empreinte ou un mot de passe</dt><dd>Vous ouvrez votresite.ca/admin, et c'est votre visage qui ouvre la porte.</dd></div>
  <div><dt>Et pour tout le reste, un texto</dt><dd>Une photo, une nouvelle section : on s'en occupe en 48 heures, ou votre mois est remboursé.</dd></div>
 </dl>
</div></section>
''' % (choix, m, m, APERCU)
        page(fichier, "Démonstration du portail pour %s | Studio Atlas Rimouski" % un,
             "Changez un prix dans le portail et voyez-le paraître sur le site : la démonstration de l'outil que reçoit chaque client de Studio Atlas, à Rimouski.", corps, index=(m == "restaurant"))


# Pages de texte : (fichier, titre, description, exemple à montrer à côté, indexée)
TEXTES = [
    ("a-propos", "Le studio | Studio Atlas Rimouski", "Studio web de Rimouski qui conçoit, héberge et entretient les sites des commerces du Bas-Saint-Laurent, avec un responsable attitré par client.", None),
    ("cybersecurite", "Cybersécurité : comment on protège votre site | Studio Atlas Rimouski", "HTTPS partout, protection contre les attaques, sauvegardes et mises à jour faites pour vous : ce qui protège votre site, dès le forfait à 30 $ par mois.", None),
    ("conditions", "Conditions d'utilisation | Studio Atlas Rimouski", "Les règles du service de Studio Atlas Rimouski : la garantie 48 heures, ce qu'elle couvre, votre contenu, votre portail et nos limites de responsabilité.", None),
    ("confidentialite", "Politique de confidentialité | Studio Atlas Rimouski", "Ce que Studio Atlas Rimouski recueille sur son site, pourquoi, combien de temps et comment demander la suppression de vos renseignements.", None),
    ("site-web-restaurant-rimouski", "Site web pour restaurant à Rimouski, dès 30 $ par mois | Studio Atlas", "Menu à jour, heures, bouton Appeler et photos de vos plats. Un site pour restaurant, café ou traiteur à Rimouski, entretenu chaque mois.", "bistro-du-havre"),
    ("site-web-salon-coiffure-rimouski", "Site web pour salon de coiffure à Rimouski | Studio Atlas", "Vos services, vos prix et les demandes de rendez-vous en ligne, même quand vous avez les mains occupées. Un site pour salon à Rimouski, entretenu chaque mois.", "salon-maree"),
    ("site-web-garage-rimouski", "Site web pour garage à Rimouski, 30 $ par mois | Studio Atlas", "Vos services, vos heures et un gros bouton Appeler pour le client en panne. Un site pour garage à Rimouski, entretenu chaque mois.", "garage-boreal"),
    ("site-web-entrepreneur-construction-rimouski", "Site web pour entrepreneur en construction à Rimouski | Studio Atlas", "Votre licence RBQ bien en vue, vos réalisations et un formulaire de demande de soumission. Un site pour entrepreneur à Rimouski, entretenu chaque mois.", None),
    ("site-web-boutique-rimouski", "Site web pour boutique à Rimouski | Studio Atlas", "Vos produits, vos heures et la vente en ligne si vous le voulez. Un site pour boutique ou artisan à Rimouski, entretenu chaque mois.", None),
]


def prose(nom):
    """Texte approuvé de outils/textes/, avec les anciens boutons rangés en lignes d'actions."""
    s = lire("outils/textes/%s.html" % nom).replace(" data-reveal", "")

    def actions(m):
        liens = re.findall(r'<a [^>]*>.*?</a>', m.group(0))
        liens[0] = liens[0].replace("<a ", '<a class="btn btn-oui" ' if "apercu" in liens[0] else '<a class="btn" ', 1)
        return '<p class="suite">%s</p>' % "".join(liens)
    s = re.sub(r'^\s*(?:<p>)?(?:<a [^>]*>[^<]*</a>\s*)+(?:</p>)?\s*$', actions, s, flags=re.M)
    return s.replace("Recevoir mon aperçu gratuit", "Demander mon aperçu gratuit")


def textes():
    for nom, titre, description, exemple in TEXTES:
        corps = '<article class="texte">%s</article>' % prose(nom)
        if exemple:
            v = next(x for x in VITRINES if x["slug"] == exemple)
            corps = ('<div class="avec-cote">%s<aside class="cote" aria-label="Site d\'exemple"><h2>Essayez un exemple</h2><p>%s : un commerce inventé, un vrai site à essayer.</p>%s'
                     '<a class="btn" href="/exemples/%s">Ouvrir le site du %s</a></aside></div>') % (corps, v["nom"], photo_vitrine(v), v["slug"], v["nom"])
        page(nom + ".html", titre, description, '<section class="bloc" style="padding-top:clamp(32px,5vw,64px)"><div class="w">%s</div></section>' % corps)


def introuvable():
    page("404.html", "Page introuvable | Studio Atlas Rimouski", "Cette page n'existe pas ou a changé d'adresse.",
         '<section class="bloc"><div class="w"><h1>Cette page n\'existe pas.</h1><p class="chapo">Elle a peut-être changé d\'adresse. Voici où aller.</p>'
         '<p class="suite"><a class="btn" href="/">Retour à l\'accueil</a><a href="/forfaits.html">Forfaits</a><a href="/exemples/">Exemples</a><a href="/contact.html">Nous écrire</a></p></div></section>', index=False)


def plan_du_site():
    prio = {"index.html": "1.0", "forfaits.html": "0.9", "exemples/index.html": "0.8", "contact.html": "0.8", "engagements.html": "0.7"}
    urls = "".join("  <url><loc>%s%s</loc><lastmod>%s</lastmod><priority>%s</priority></url>\n" % (SITE, propre(c), JOUR, prio.get(c, "0.5")) for c, index in PAGES_ECRITES if index)
    ecrire("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s</urlset>\n' % urls)
    ecrire("robots.txt", "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nDisallow: /client\nDisallow: /employee\nDisallow: /apercu/\nDisallow: /demo/\n\nSitemap: %s/sitemap.xml\n" % SITE)


if __name__ == "__main__":
    accueil(); forfaits(); exemples(); engagements(); apres(); partenaires(); contact(); demos(); textes(); introuvable(); plan_du_site()
    # Vérifications : les calculs publiés, une seule structure par page, aucun script écrit dans une page, aucun lien interne brisé.
    assert cout("rendez-vous", ["domaine"]) == (149, 49, 737) and cout("professionnel", ["domaine", "banniere", "reservations"]) == (248, 77, 1172) and cout("essentiel", ["mention"], apercu=True) == (0, 35, 420)
    connues = {propre(c) for c, _ in PAGES_ECRITES} | {"/exemples/" + v["slug"] for v in VITRINES}
    for chemin, _ in PAGES_ECRITES:
        s = lire(chemin)
        assert s.count('<header class="tete">') == 1 and s.count('<footer class="pied">') == 1 and s.count("<h1") == 1, chemin
        assert not re.search(r"<script>", s) and "onclick=" not in s and '.html"' not in s, chemin
        for lien in re.findall(r'href="(/[^"#?]*)', s):
            assert lien in connues or re.match(r"/(atlas\.css|favicon\.svg|fonts/|vitrines/)", lien), "lien brisé dans %s : %s" % (chemin, lien)
    print("site ok : %d pages" % len(PAGES_ECRITES))
