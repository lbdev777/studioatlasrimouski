# Construit le site de Studio Atlas Rimouski : python3 outils/site.py
#  - atlas.css          = outils/base.css + outils/refonte.css
#  - index.html, cybersecurite.html, conditions.html : écrites d'ici, au complet
#  - les autres pages   : on remplace seulement l'en-tête, le menu, le pied de page et quelques phrases
# Ces fichiers ne sont pas servis aux visiteurs (voir .assetsignore).
import os, re, html
import carte

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(ICI)
JOUR = "2026-12-20"
COURRIEL = "studioatlasrimouski@gmail.com"

# Les commerces clients à montrer sur la carte de l'accueil. Seulement de vrais clients, avec leur accord écrit
# (le contrat le prévoit). Exemple : {"nom": "Garage Untel", "ville": "Rimouski", "lat": 48.4512, "lon": -68.5301}
CLIENTS = []

lire = lambda p: open(os.path.join(RACINE, p), encoding="utf-8").read()
def ecrire(p, s):
    os.makedirs(os.path.dirname(os.path.join(RACINE, p)) or RACINE, exist_ok=True)
    open(os.path.join(RACINE, p), "w", encoding="utf-8").write(s)

LOGO = ('<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#123A6B"/>'
        '<path d="M14 14h36a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6H30l-10 9v-9h-6a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6z" fill="#A9D9EC"/>'
        '<text x="32" y="38" text-anchor="middle" font-family="Overpass,Arial,sans-serif" font-weight="900" font-size="24" fill="#0B1B33">a</text></svg>')
MENU = [("/forfaits.html", "Forfaits"), ("/exemples/", "Exemples"), ("/demo.html", "Démo"), ("/cybersecurite.html", "Sécurité"), ("/contact.html", "Contact")]


def haut(courant, apercu):
    """Lien d'évitement, en-tête et menu du cellulaire. apercu : l'adresse du formulaire d'aperçu depuis cette page."""
    liens = "".join('<a href="%s"%s>%s</a>' % (h, ' aria-current="page"' if h == courant else "", t) for h, t in MENU)
    return ('<a class="skip" href="#contenu">Aller au contenu</a>\n'
            '<header class="hd"><div class="w">\n'
            ' <a class="mark" href="/" aria-label="Studio Atlas Rimouski, accueil">%s<b>Studio Atlas</b><span>Rimouski</span></a>\n'
            ' <nav class="nav" aria-label="Menu principal">%s<a class="btn btn-signal" href="%s">Aperçu gratuit</a></nav>\n'
            ' <button class="menu-btn" type="button" aria-expanded="false" aria-controls="menu"><i></i>Menu</button>\n'
            '</div></header>\n'
            '<div class="sheet" id="menu" aria-hidden="true">\n'
            ' <div class="sheet-top"><a class="mark" href="/">%s<b>Studio Atlas</b><span>Rimouski</span></a><button class="sheet-close" type="button">Fermer</button></div>\n'
            ' <nav aria-label="Menu"><a href="/">Accueil</a>%s</nav>\n'
            ' <a class="btn btn-signal" href="%s">Recevoir mon aperçu gratuit</a>\n'
            ' <p class="sheet-foot">%s<br>Rimouski, Bas-Saint-Laurent</p>\n'
            '</div>\n') % (LOGO, liens, apercu, LOGO, "".join('<a href="%s">%s</a>' % m for m in MENU), apercu, COURRIEL)


def bas(apercu):
    return ('<footer class="ft">\n'
            ' <div class="w ft-top">\n'
            '  <div><p class="ft-big">Voyez votre site avant de payer quoi que ce soit.</p><a class="btn btn-signal" href="%s">Recevoir mon aperçu gratuit</a></div>\n'
            '  <div><h4>Le site</h4><ul><li><a href="/forfaits.html">Forfaits et prix</a></li><li><a href="/exemples/">Exemples</a></li><li><a href="/cybersecurite.html">Cybersécurité</a></li><li><a href="/a-propos.html">Le studio</a></li><li><a href="/contact.html">Questions et contact</a></li></ul></div>\n'
            '  <div><h4>Nous joindre</h4><ul><li>%s</li><li><a href="https://www.facebook.com/profile.php?id=61593451400932">Facebook</a></li><li>Rimouski (Québec)</li></ul></div>\n'
            '  <div><h4>Déjà client</h4><ul><li>Changements : par texto</li><li><a href="/conditions.html#garantie">Garantie 48 heures</a></li><li><a href="/contact.html#apercu">Annuler mon abonnement</a></li></ul></div>\n'
            ' </div>\n'
            ' <div class="w ft-metiers"><p>Sites web pour <a href="/site-web-restaurant-rimouski.html">restaurants</a>, <a href="/site-web-salon-coiffure-rimouski.html">salons</a>, <a href="/site-web-garage-rimouski.html">garages</a>, <a href="/site-web-entrepreneur-construction-rimouski.html">entrepreneurs en construction</a> et <a href="/site-web-boutique-rimouski.html">boutiques</a> de Rimouski.</p></div>\n'
            ' <div class="w"><div class="ft-line"></div></div>\n'
            ' <div class="w ft-bot"><span>Studio Atlas Rimouski, studio web à Rimouski, Bas-Saint-Laurent.</span><span><a href="/conditions.html">Conditions d\'utilisation</a> · <a href="/confidentialite.html">Confidentialité</a></span><span>Tous les prix sont avant taxes.</span></div>\n'
            '</footer>\n'
            '<div class="dock"><p><b>Aperçu gratuit</b>Dès 30 $ par mois</p><a class="btn btn-signal" href="%s">Mon aperçu</a></div>\n'
            '<script src="/stats.js" defer></script>\n'
            '<script src="/atlas.js" defer></script>\n') % (apercu, COURRIEL, apercu)


PRECHARGE = ('<link rel="preload" href="/fonts/overpass-900.woff2" as="font" type="font/woff2" crossorigin>\n'
             '<link rel="preload" href="/fonts/overpass-400.woff2" as="font" type="font/woff2" crossorigin>')


def tete(s):
    """Dans l'en-tête HTML : les nouvelles polices à précharger et la couleur du navigateur."""
    s = re.sub(r'(<link rel="preload" href="/fonts/[^>]+>\s*)+', PRECHARGE + "\n", s, count=1)
    return re.sub(r'<meta name="theme-color" content="[^"]*">', '<meta name="theme-color" content="#0B1B33">', s)


def habiller(page, courant, apercu, phrases=()):
    """Page existante : nouvel en-tête et nouveau pied, le contenu reste tel quel (sauf les phrases à remplacer)."""
    s = lire(page)
    a, b = s.index("<body>") + 6, s.index('<main id="contenu">')
    c, d = s.index("</main>") + 7, s.index("</body>")
    milieu = s[b:c]
    for avant, apres in phrases:
        if apres not in milieu:
            assert avant in milieu, (page, avant)
            milieu = milieu.replace(avant, apres)
    ecrire(page, tete(s[:a]) + "\n" + haut(courant, apercu) + milieu + "\n" + bas(apercu) + s[d:])


def nouvelle(page, titre, desc, courant, apercu, contenu):
    """Page écrite d'ici : on reprend l'en-tête HTML de l'accueil et on change le titre, la description et l'adresse."""
    t = lire("index.html"); t = t[:t.index("<body>") + 6]
    url = "https://studioatlasrimouski.ca/" + page
    e = html.escape
    t = re.sub(r"<title>.*?</title>", "<title>%s</title>" % e(titre), t, flags=re.S)
    t = re.sub(r'(<meta name="description" content=)"[^"]*"', r'\1"%s"' % e(desc), t)
    t = re.sub(r'(<meta property="og:title" content=)"[^"]*"', r'\1"%s"' % e(titre), t)
    t = re.sub(r'(<meta property="og:description" content=)"[^"]*"', r'\1"%s"' % e(desc), t)
    t = re.sub(r'(<meta property="og:url" content=)"[^"]*"', r'\1"%s"' % url, t)
    t = re.sub(r'(<link rel="canonical" href=)"[^"]*"', r'\1"%s"' % url, t)
    t = re.sub(r'<script type="application/ld\+json">.*?</script>\s*', "", t, flags=re.S)
    ecrire(page, tete(t) + "\n" + haut(courant, apercu) + '<main id="contenu">\n' + contenu + "\n</main>\n" + bas(apercu) + "</body>\n</html>\n")


FORMULAIRE = lambda: re.search(r'<form class="form contact-form".*?</form>', lire("contact.html"), re.S).group(0)

FORFAITS = [
    ("Essentiel", "Garage, atelier, dépanneur, vendeur Marketplace", "Une belle page avec vos photos, votre horaire, la carte et les boutons Appeler et Itinéraire.", 30, "Création : 99 $, ou 0 $ si vous gardez l'aperçu"),
    ("Rendez-vous", "Salon, clinique, esthétique", "Vos clients demandent un rendez-vous en ligne à toute heure, et vous les rappelez pour confirmer.", 45, "Création : 149 $"),
    ("Professionnel", "Restaurant, café, traiteur", "Jusqu'à 5 pages, un menu cliquable avec photos et prix, une galerie et un formulaire de contact.", 60, "Création : 199 $"),
    ("Entreprise", "Commerce établi, clientèle de passage", "Jusqu'à 10 pages, en français et en anglais, avec vos nouvelles et vos promotions.", 75, "Création : 249 $"),
    ("Boutique", "Boutique, artisan", "Vendez en ligne : jusqu'à 25 produits, un panier et le paiement sécurisé.", 89, "Création : 349 $"),
]
EXEMPLES = [("Garage Boréal", "Forfait Essentiel, 30 $ par mois", "/exemples/essentiel.html"),
            ("Salon Marée", "Forfait Rendez-vous, 45 $ par mois", "/exemples/rendez-vous.html"),
            ("Bistro du Havre", "Forfait Professionnel, 60 $ par mois", "/exemples/professionnel.html")]
QUESTIONS = [
    ("Est-ce vraiment 30 $ par mois, tout compris?", "Oui, avant taxes, pour le forfait Essentiel : la conception, l'hébergement, la sécurité, les sauvegardes et 2 changements par mois par texto. Les frais de création sont de 99 $, ou de 0 $ si vous gardez l'aperçu qu'on vous a préparé. Le nom de domaine (votrecommerce.ca) n'est pas compris : vous l'achetez vous-même, ou on s'en occupe pour 4 $ par mois."),
    ("Qu'est-ce qui arrive si mon changement n'est pas fait en 48 heures?", "On vous rembourse l'abonnement du mois. Les 48 heures commencent quand on a tout ce qu'il faut pour faire le changement, et l'heure de votre texto fait foi. Les détails sont dans <a href=\"/conditions.html#garantie\">nos conditions</a>."),
    ("Est-ce que je suis engagé longtemps?", "Le contrat dure 12 mois, puis continue de mois en mois. Vous pouvez annuler avant : vous payez alors seulement le mois commencé et les frais de création qui vous avaient été offerts, sans autre pénalité."),
    ("J'ai déjà une page Facebook. Pourquoi un site?", "Gardez-la, elle est utile. Votre site, c'est une adresse à votre nom que Google peut afficher, avec votre menu ou vos prix au complet, et qui ne disparaît pas dans un fil d'actualité."),
    ("Est-ce que je peux changer mon site moi-même?", "Oui. Vous ouvrez votresite.ca/admin sur votre cellulaire et vous entrez avec Face ID ou votre empreinte. Sur un ordinateur, un mot de passe fait le même travail. Vous y changez votre horaire, vos prix et vos annonces, et vous y voyez les demandes de vos clients. Vous pouvez <a href=\"/demo.html\">l'essayer en démonstration</a>. Et si vous préférez ne toucher à rien, un texto suffit."),
    ("Je ne connais rien aux sites web. C'est grave?", "Non, c'est fait pour ça. Vous n'avez rien à installer ni à apprendre : vous nous envoyez un texto, et on fait le changement."),
    ("À qui appartient le site?", "Vos textes, vos photos et votre logo sont à vous. Le site lui-même est loué : si vous arrêtez, on le met hors ligne et on vous renvoie votre contenu sur demande."),
    ("Quelles villes servez-vous?", "Rimouski, Le Bic, Pointe-au-Père, Sainte-Luce, Saint-Anaclet, Sainte-Blandine, Saint-Narcisse, Saint-Fabien, Mont-Joli et les environs. Tout se fait par texto et par courriel, alors on travaille aussi avec les commerces d'ailleurs au Bas-Saint-Laurent."),
]


def accueil():
    o = []
    o.append('''<section class="cote" aria-labelledby="h-cote">
 <div class="w"><div class="cote-txt">
  <h1 id="h-cote">Votre site web, dès 30 $ par mois.</h1>
  <p class="cote-sous">On s'occupe de tout, pour les commerces de Rimouski et des environs. Vous voyez votre site avant de payer, et vos changements par texto sont faits en 48 heures, ou votre mois est remboursé.</p>
  <div class="cote-acts"><a class="btn btn-signal" href="#apercu">Recevoir mon aperçu gratuit</a><a class="link" href="#forfaits">Voir les forfaits</a></div>
 </div></div>
 <div class="cote-carte">%s%s</div>
 <p class="cote-legende">Tracé des côtes : <a href="https://www.openstreetmap.org/copyright">© les contributeurs d'OpenStreetMap</a></p>
</section>''' % (carte.carte_large(CLIENTS), carte.carte_mobile(CLIENTS)))
    if CLIENTS:
        o.append('<section class="bloc"><div class="w"><h2 class="t2">Ils nous ont confié leur site.</h2><ul class="liste" style="margin-top:32px;max-width:40em">%s</ul></div></section>'
                 % "".join("<li><b>%s</b>%s</li>" % (html.escape(c["nom"]), html.escape(c["ville"])) for c in CLIENTS))
    o.append('''<section class="bloc" id="comment" aria-labelledby="h-comment"><div class="w">
 <h2 class="t2" id="h-comment">Trois étapes, et votre commerce est en ligne.</h2>
 <ol class="pas">
  <li><h3>On prépare votre aperçu</h3><p>Vous nous écrivez quelques mots sur votre commerce. On monte une première version de votre site, avec votre nom, votre horaire et vos photos. C'est gratuit.</p></li>
  <li><h3>Vous le regardez</h3><p>Sur votre cellulaire, tranquillement. Si ça vous plaît, on continue. Sinon, on l'efface et vous ne devez rien.</p></li>
  <li><h3>On le met en ligne</h3><p>En une semaine environ pour une page simple. Ensuite, on s'occupe de l'hébergement, de la sécurité et de vos changements.</p></li>
 </ol>
</div></section>''')
    lignes = "".join('<a class="tarif" href="/forfaits.html"><h3>%s<span class="pour">%s</span></h3><p class="quoi">%s<span class="frais">%s.</span></p><p class="prix">%d $<small>par mois</small></p></a>\n' % (n, pour, quoi, frais, prix) for n, pour, quoi, prix, frais in FORFAITS)
    o.append('''<section class="bloc bloc-givre" id="forfaits" aria-labelledby="h-forfaits"><div class="w">
 <h2 class="t2" id="h-forfaits">Cinq forfaits. Le prix est écrit d'avance.</h2>
 <p class="chapo">Chaque forfait comprend la conception, l'hébergement, la sécurité, les sauvegardes, votre portail et vos changements par texto. Prix avant taxes.</p>
 <div class="tarifs">
%s </div>
 <p class="tarifs-note">Payé à l'année : 10 mois pour 12, et la création est offerte. Options à la carte : domaine clé en main, fiche Google entretenue, avis clients.</p>
 <div class="suite"><a class="btn btn-signal" href="#apercu">Recevoir mon aperçu gratuit</a><a class="link" href="/forfaits.html">Voir chaque forfait en détail</a></div>
</div></section>''' % lignes)
    o.append('''<section class="bloc" id="garantie" aria-labelledby="h-garantie"><div class="w promesse">
 <div>
  <h2 class="t2" id="h-garantie">Un changement? Un texto. Fait en 48 heures, ou votre mois est remboursé.</h2>
  <p class="chapo">Votre horaire des Fêtes, un nouveau prix, une photo à remplacer : vous nous l'écrivez, on s'en occupe. Pas de mot de passe à retenir, pas de logiciel à apprendre.</p>
  <ul class="precis">
   <li><b>On vise quelques heures.</b>La garantie, elle, est de 48 heures.</li>
   <li><b>Vous n'avez rien à prouver.</b>L'heure de votre texto fait foi.</li>
   <li><b>C'est écrit noir sur blanc.</b>Dans votre contrat et dans <a href="/conditions.html#garantie">nos conditions</a>.</li>
  </ul>
 </div>
 <figure class="sms" style="background:var(--frost);padding:clamp(20px,3vw,36px);border-radius:28px">
  <p class="eux">Bonjour! On ferme à 14 h le 24, et on est fermés le 25 et le 26.</p>
  <p class="nous">C'est noté. Je mets l'horaire des Fêtes sur votre site.</p>
  <p class="nous">C'est en ligne. Joyeuses Fêtes!</p>
  <figcaption>Exemple d'une demande de changement.</figcaption>
 </figure>
</div></section>''')
    o.append('''<section class="bloc bloc-givre" id="portail" aria-labelledby="h-portail"><div class="w promesse">
 <div>
  <h2 class="t2" id="h-portail">Ou gérez-le vous-même, avec Face ID ou votre empreinte.</h2>
  <p class="chapo">Ouvrez votresite.ca/admin sur votre cellulaire : votre visage ou votre empreinte suffit, sans application à installer. Sur un ordinateur, un mot de passe fait le même travail. Vous y changez votre horaire, vos prix et vos annonces, et vous y lisez les demandes de vos clients.</p>
  <ul class="precis">
   <li><b>En ligne tout de suite.</b>Vous changez un prix, vos clients le voient.</li>
   <li><b>Une erreur? On revient en arrière.</b>Chaque changement est gardé dans l'historique.</li>
   <li><b>Vous préférez ne toucher à rien?</b>Un texto, et on le fait pour vous.</li>
  </ul>
  <div class="suite"><a class="btn btn-signal" href="/demo.html">Essayer le portail</a></div>
 </div>
 <div class="vitrine portail-vit"><div class="vit-ecran"><div class="frame" data-w="390"><iframe src="/demo/portail?m=restaurant" loading="lazy" title="Le portail, en démonstration" tabindex="-1" aria-hidden="true"></iframe></div><a href="/demo.html" aria-label="Essayer le portail en démonstration"></a></div></div>
</div></section>''')
    o.append('''<section class="bloc bloc-marine" id="securite" aria-labelledby="h-securite"><div class="w">
 <h2 class="t2" id="h-securite">Un site protégé, sans que vous ayez à y penser.</h2>
 <p class="chapo">La sécurité est comprise dans chaque forfait. Voici ce que ça veut dire, en mots simples.</p>
 <ul class="garde">
  <li><h3>Le cadenas sur toutes vos pages</h3><p>Ce que vos clients lisent et écrivent sur votre site voyage chiffré. Le certificat se renouvelle tout seul.</p></li>
  <li><h3>Une seule porte, bien gardée</h3><p>Aucune extension à mettre à jour. Votre page de gestion s'ouvre avec Face ID ou votre empreinte ; le mot de passe est facultatif.</p></li>
  <li><h3>Un réseau qui encaisse les attaques</h3><p>Si des pirates inondent votre site de fausses visites pour le faire tomber, c'est le réseau qui absorbe le coup.</p></li>
  <li><h3>Votre contenu sauvegardé en continu</h3><p>On peut tout remettre comme c'était à n'importe quel moment des 30 derniers jours.</p></li>
 </ul>
 <div class="suite"><a class="btn btn-clair" href="/cybersecurite.html">Voir tout ce qu'on fait pour protéger votre site</a></div>
</div></section>''')
    vit = "".join('<div class="vitrine"><div class="vit-ecran"><div class="frame" data-w="390"><iframe src="%s" loading="lazy" title="Site d\'exemple : %s" tabindex="-1" aria-hidden="true"></iframe></div><a href="%s" aria-label="Visiter le site d\'exemple %s"></a></div><p><b>%s</b>%s</p></div>\n' % (u, n, u, n, n, f) for n, f, u in EXEMPLES)
    o.append('''<section class="bloc" id="exemples" aria-labelledby="h-exemples"><div class="w">
 <h2 class="t2" id="h-exemples">Voyez de quoi ça a l'air.</h2>
 <p class="chapo">Trois sites d'exemple, un par forfait. Touchez-en un pour le visiter.</p>
 <div class="vitrines">
%s </div>
 <p class="vit-note">Les commerces sont inventés et les photos, générées par IA. Les sites, eux, fonctionnent pour vrai. <a href="/exemples/">Voir les cinq exemples</a></p>
</div></section>''' % vit)
    faq = "".join("<details><summary>%s</summary><p>%s</p></details>\n" % q for q in QUESTIONS)
    o.append('''<section class="bloc bloc-givre" id="questions" aria-labelledby="h-questions"><div class="w">
 <h2 class="t2" id="h-questions">Avant de dire oui.</h2>
 <div class="faq" style="margin-top:36px;max-width:56em">
%s </div>
</div></section>''' % faq)
    o.append('''<section class="bloc" id="apercu" aria-labelledby="h-apercu">
 <div class="w ask">
  <div>
   <h2 class="t2" id="h-apercu">Recevez un aperçu de votre site, gratuitement.</h2>
   <p class="chapo">On prépare une première version avec votre nom, vos photos et votre horaire. Si elle vous plaît, on continue. Sinon, on l'efface et vous ne devez rien.</p>
   <ul class="ask-points">
    <li><b>0 $ de création pour l'Essentiel</b>Si l'aperçu qu'on vous prépare vous plaît et que vous le gardez.</li>
    <li><b>Réponse en un jour ouvrable</b>Par la personne qui fera votre site.</li>
    <li><b>Rien à préparer</b>Quelques mots sur votre commerce suffisent pour commencer.</li>
    <li><b>Aucun paiement maintenant</b>Rien n'est payé avant que vous ayez vu votre site et dit oui.</li>
   </ul>
  </div>
  <div>%s</div>
 </div>
</section>''' % FORMULAIRE())
    s = lire("index.html")
    ecrire("index.html", tete(s[:s.index("<body>") + 6]) + "\n" + haut("/", "#apercu") + '<main id="contenu">\n' + "\n".join(o) + "\n</main>\n" + bas("#apercu") + "</body>\n</html>\n")


def cyber():
    mesures = [
        ("Le cadenas sur toutes vos pages", "Tout ce que vos clients lisent ou écrivent sur votre site voyage chiffré. Le certificat se renouvelle tout seul : il n'expire jamais par oubli.", "HTTPS obligatoire sur chaque page (HSTS), chiffrement TLS 1.2 ou plus récent."),
        ("Une seule porte, bien gardée", "Une extension oubliée ou un mot de passe faible, c'est la porte d'entrée classique des pirates. Votre site n'a aucune extension, et sa page de gestion s'ouvre avec Face ID ou votre empreinte. Si vous choisissez un mot de passe, dix essais ratés ferment cette porte pendant quinze minutes.", "Aucune extension tierce. Mot de passe facultatif, d'au moins 10 caractères, bloqué après 10 essais ratés."),
        ("Un réseau qui encaisse les attaques", "Quand des pirates inondent un site de fausses visites pour le faire tomber, c'est le réseau qui absorbe le coup, pas votre site.", "Hébergement sur le réseau mondial de Cloudflare, protection contre les attaques par déni de service comprise."),
        ("Des formulaires qui ne se font pas inonder", "Les robots qui remplissent les formulaires sont écartés, et le nombre d'envois par minute est limité. Votre boîte de réception reste propre.", "Champ piège, délai minimal et limite de 5 envois par minute par connexion."),
        ("Personne ne peut maquiller votre site", "Un fraudeur ne peut pas afficher votre site à l'intérieur d'une fausse page pour piéger vos clients.", "En-têtes de sécurité sur chaque page, dont la protection contre le détournement de clic."),
        ("Face ID ou votre empreinte d'abord", "Vous entrez avec l'empreinte ou le visage de votre appareil : rien à deviner ni à voler, et un faux site ne peut pas se faire passer pour le vrai. Sur un ordinateur, vous pouvez choisir un mot de passe ; on n'en garde qu'une empreinte, jamais le mot de passe lui-même.", "Clés d'accès (norme WebAuthn), mot de passe facultatif dérivé par PBKDF2, liens d'invitation à usage unique, appareils révocables, journal de chaque action."),
        ("Votre contenu sauvegardé en continu", "Vos textes, vos prix, votre horaire et les demandes de vos clients sont sauvegardés à mesure. On peut tout remettre comme c'était à n'importe quel moment des 30 derniers jours.", "Restauration à la minute près sur 30 jours. Gardez quand même une copie de vos photos originales."),
        ("Les mises à jour, c'est nous", "Quand une faille est découverte, on corrige tous les sites en même temps. Vous n'avez rien à installer, jamais.", "Un seul moteur, tenu à jour pour tous les sites."),
        ("Vos renseignements restent les vôtres", "Les messages reçus par vos formulaires vous sont transmis. On ne les vend pas et on ne s'en sert pas pour autre chose.", 'Les détails sont dans notre <a href="/confidentialite.html">politique de confidentialité</a>.'),
    ]
    li = "".join('<li><h3>%s</h3><p>%s</p><p class="mes-tech">%s</p></li>\n' % m for m in mesures)
    contenu = '''<section class="ph"><div class="w">
 <h1>La sécurité de votre site, comprise dans chaque forfait.</h1>
 <p>Un site piraté, c'est un client qui tombe sur une page louche à votre nom. Voici, en mots simples, ce qu'on fait pour l'éviter, et ce qu'on fait si ça arrive quand même.</p>
</div></section>
<section class="bloc" aria-labelledby="h-compris"><div class="w">
 <h2 class="t2" id="h-compris">Ce qui protège votre site, dès le forfait à 30 $.</h2>
 <p class="chapo">Rien à activer, rien à payer en plus. C'est pareil pour tous les forfaits.</p>
 <ul class="mesures">
%s </ul>
</div></section>
<section class="bloc bloc-givre" aria-labelledby="h-domaine"><div class="w deux">
 <div><h2 class="t2" id="h-domaine">Avec le domaine clé en main, votre adresse est protégée aussi.</h2>
 <p class="chapo">Votre adresse web, c'est votre enseigne. Quand on s'en occupe pour vous (4 $ par mois), on la verrouille.</p></div>
 <ul class="liste">
  <li><b>Renouvellement automatique</b>Votre adresse ne peut pas expirer par oubli et tomber entre d'autres mains.</li>
  <li><b>Verrou de transfert</b>Personne ne peut déplacer votre domaine ailleurs sans autorisation.</li>
  <li><b>Pas de faux courriels à votre nom</b>On règle votre domaine pour que les messageries rejettent les courriels qui prétendent venir de vous.</li>
 </ul>
</div></section>
<section class="bloc bloc-marine" aria-labelledby="h-incident"><div class="w">
 <h2 class="t2" id="h-incident">Si quelque chose arrive quand même.</h2>
 <p class="chapo">Aucun site au monde n'est impossible à pirater, et ceux qui promettent le contraire mentent. Ce qu'on promet, c'est de réagir vite.</p>
 <ol class="garde" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">
  <li><h3>1. On vous avertit</h3><p>Dès qu'on constate un problème qui touche votre site, vous le savez : ce qui s'est passé, et ce qu'on fait.</p></li>
  <li><h3>2. On répare</h3><p>On corrige la faille et on remet votre site en ligne à partir de la dernière sauvegarde saine.</p></li>
  <li><h3>3. Sans frais</h3><p>C'est compris dans votre abonnement. Vous ne recevez pas de facture pour ça.</p></li>
 </ol>
 <p class="chapo" style="font-size:16px;margin-top:36px">Pour une panne ou une attaque majeure hors de notre contrôle, <a href="/conditions.html#force-majeure" style="color:#fff">nos conditions</a> expliquent ce qui s'applique.</p>
</div></section>
<section class="bloc" aria-labelledby="h-vous"><div class="w deux">
 <div><h2 class="t2" id="h-vous">Six réglages pour protéger le reste de votre commerce.</h2>
 <p class="chapo">Votre site est entre bonnes mains. Votre page Facebook, votre fiche Google et votre courriel, eux, dépendent de vous. Voici l'aide-mémoire qu'on remet à chaque client.</p></div>
 <ul class="liste">
  <li><b>Activez la validation en deux étapes</b>Sur Facebook, Google et votre courriel. Même si quelqu'un devine votre mot de passe, il ne peut pas entrer.</li>
  <li><b>Un mot de passe différent partout</b>Si un site se fait voler ses mots de passe, vos autres comptes restent à l'abri.</li>
  <li><b>Deux administrateurs sur votre page Facebook</b>Si un compte est bloqué ou piraté, l'autre peut reprendre la page.</li>
  <li><b>Méfiez-vous des messages pressants</b>« Votre page sera supprimée dans 24 heures » : ne cliquez pas. Vérifiez dans l'application elle-même.</li>
  <li><b>Vérifiez qui a accès</b>Un ancien employé ou un ancien fournisseur a peut-être encore les clés de votre page ou de votre fiche Google.</li>
  <li><b>On ne vous demandera jamais votre mot de passe</b>Si quelqu'un le fait en notre nom, ce n'est pas nous. Écrivez-nous.</li>
 </ul>
</div></section>
<section class="bloc bloc-givre" aria-labelledby="h-faille"><div class="w">
 <h2 class="h3" id="h-faille">Vous avez trouvé une faille sur un de nos sites?</h2>
 <p class="chapo">Écrivez-nous à %s. On vous répond, on corrige, et on vous remercie.</p>
 <div class="suite"><a class="btn btn-signal" href="/contact.html#apercu">Recevoir mon aperçu gratuit</a><a class="link" href="/forfaits.html">Voir les forfaits</a></div>
</div></section>''' % (li, COURRIEL)
    nouvelle("cybersecurite.html", "Cybersécurité : comment on protège votre site | Studio Atlas Rimouski",
             "HTTPS partout, protection contre les attaques, sauvegardes en continu et mises à jour faites pour vous : la sécurité est comprise dans chaque forfait de Studio Atlas, à Rimouski.",
             "/cybersecurite.html", "/contact.html#apercu", contenu)


def conditions():
    contenu = '''<section class="ph"><div class="w">
 <h1>Conditions d'utilisation</h1>
 <p>Les règles du service, écrites pour être lues. Dernière mise à jour : 20 décembre 2026.</p>
</div></section>
<section class="sec"><div class="w legal">
 <h2>Le service</h2>
 <p>Studio Atlas Rimouski conçoit, héberge et entretient le site web de votre commerce contre un abonnement mensuel. Le site est loué, pas vendu : vos textes, vos photos et votre logo restent à vous.</p>
 <p>Chaque client signe un contrat qui précise son forfait, son prix et ses options. Si une phrase de cette page contredit votre contrat, c'est le contrat qui compte.</p>

 <h2 id="garantie">La garantie 48 heures</h2>
 <p>Un changement compris dans votre forfait, demandé par texto ou par courriel, est en ligne dans les 48 heures. Sinon, on vous rembourse l'abonnement du mois en cours.</p>
 <ul>
  <li><b>Ce qui compte comme un changement :</b> votre horaire, un prix, votre menu, vos coordonnées, un texte ou une photo à remplacer, dans la limite du nombre de changements de votre forfait.</li>
  <li><b>Le départ des 48 heures :</b> le moment où on a reçu tout ce qu'il faut, comme le texte exact ou la photo. S'il manque quelque chose, on vous le demande, et les 48 heures commencent à votre réponse.</li>
  <li><b>Ce qui n'est pas couvert :</b> les ajouts, comme une nouvelle page, une nouvelle section ou une nouvelle fonction. On vous donne un prix et un délai avant de commencer.</li>
  <li><b>Le remboursement :</b> l'abonnement du mois, par virement Interac ou en crédit sur le mois suivant, à votre choix. Les options payées à un autre fournisseur ne sont pas remboursées, et un même mois n'est remboursé qu'une fois.</li>
  <li><b>Vous n'avez rien à prouver :</b> l'heure de votre message fait foi.</li>
 </ul>
 <p>La garantie est suspendue pendant une situation hors de notre contrôle, décrite ci-dessous.</p>

 <h2 id="force-majeure">Les situations hors de notre contrôle</h2>
 <p>On ne peut pas être tenus responsables d'un retard ou d'une interruption causés par un événement qu'on ne contrôle pas. Par exemple :</p>
 <ul>
  <li>une panne majeure d'Internet, d'électricité ou de téléphonie;</li>
  <li>une cyberattaque de grande ampleur qui touche le réseau, notre hébergeur ou un autre fournisseur;</li>
  <li>une panne chez l'hébergeur ou chez le registraire de noms de domaine;</li>
  <li>une catastrophe naturelle, ou une décision d'une autorité publique.</li>
 </ul>
 <p>Pendant ce temps, la garantie 48 heures est suspendue. On remet tout en marche dès que c'est possible, et on vous tient au courant par texto ou par courriel.</p>

 <h2 id="portail">Votre portail</h2>
 <p>Votre accès au portail est personnel. Vous y entrez par un lien à usage unique, puis par l'empreinte, le visage ou le NIP de votre appareil, ou par un mot de passe que vous choisissez et que vous gardez pour vous. Ce que vous y changez paraît sur votre site sous votre responsabilité, et chaque changement est gardé dans un historique qui permet de revenir en arrière.</p>
 <ul>
  <li><b>Un appareil perdu ou volé :</b> écrivez-nous tout de suite. On coupe ses accès et on vous envoie un nouveau lien.</li>
  <li><b>Un employé qui part :</b> demandez-nous de retirer son accès. Il perd l'accès à l'instant.</li>
  <li><b>Les demandes de vos clients :</b> elles vous appartiennent. Vous pouvez les télécharger en tout temps.</li>
 </ul>

 <h2>La disponibilité de votre site</h2>
 <p>On prend les moyens raisonnables pour que votre site reste en ligne, rapide et sécurisé. Comme pour n'importe quel service en ligne, on ne peut pas promettre qu'il ne sera jamais interrompu. Quand une interruption dépend de nous, on la corrige en priorité. Notre page <a href="/cybersecurite.html">Cybersécurité</a> décrit ce qu'on fait pour protéger votre site.</p>

 <h2>Ce qu'on ne garantit pas</h2>
 <p>On ne promet aucun résultat d'affaires : nombre de clients, ventes, appels ou position dans Google. On promet ce qu'on contrôle : votre site, son hébergement, sa sécurité et vos changements.</p>

 <h2>Votre contenu</h2>
 <p>Vous nous donnez des informations exactes (prix, horaire, services) et vous avez le droit d'utiliser les textes, les photos et les logos que vous nous demandez de publier. On peut refuser de publier un contenu illégal, trompeur ou haineux.</p>

 <h2>Les exemples et les aperçus</h2>
 <p>Les sites de la page <a href="/exemples/">Exemples</a> présentent des commerces inventés, avec des photos générées par IA. Un aperçu préparé pour un vrai commerce est privé, n'apparaît pas dans Google, porte une mention claire et n'est jamais présenté comme son site officiel. On l'efface sur simple demande.</p>

 <h2>Notre responsabilité</h2>
 <p>Sauf faute intentionnelle ou faute lourde, la responsabilité de Studio Atlas Rimouski se limite aux sommes que vous avez payées pendant les 3 derniers mois.</p>

 <h2>Loi applicable et contact</h2>
 <p>Ces conditions sont régies par les lois du Québec. Pour vos renseignements personnels, voyez notre <a href="/confidentialite.html">politique de confidentialité</a>. Une question? Écrivez-nous à %s.</p>
</div></section>''' % COURRIEL
    nouvelle("conditions.html", "Conditions d'utilisation | Studio Atlas Rimouski",
             "Les règles du service de Studio Atlas Rimouski : la garantie 48 heures (changement fait ou mois remboursé), les situations hors de notre contrôle et ce qu'on promet.",
             "", "/contact.html#apercu", contenu)


DEMOS = [("restaurant", "demo.html", "Restaurant", "un restaurant"), ("garage", "demo-garage.html", "Garage", "un garage"), ("salon", "demo-salon.html", "Salon", "un salon de coiffure")]


def demos():
    for m, fichier, nom, un in DEMOS:
        choix = "".join('<a href="/%s"%s>%s</a>' % (f, ' aria-current="page"' if f == fichier else "", n) for _, f, n, _ in DEMOS)
        contenu = '''<section class="ph"><div class="w">
 <h1>Changez un prix. Voyez-le sur le site.</h1>
 <p>Voici le portail que chaque client reçoit. Ici, le commerce est inventé et rien n'est enregistré. Essayez-le autant que vous voulez.</p>
 <p class="demo-choix">%s</p>
</div></section>
<section class="bloc"><div class="w demo-cadres">
 <div><h2 class="demo-titre">1. Le portail du commerçant</h2><div class="demo-cadre"><iframe src="/demo/portail?m=%s" title="Portail de démonstration : le menu et les prix"></iframe></div></div>
 <div><h2 class="demo-titre">2. Son site, tel que ses clients le voient</h2><div class="demo-cadre"><iframe name="site-demo" id="site-demo" src="/demo/site?m=%s" title="Site de démonstration"></iframe></div></div>
</div></section>
<section class="bloc bloc-givre" aria-labelledby="h-vrai"><div class="w deux">
 <div><h2 class="t2" id="h-vrai">Dans le vrai portail, vous gérez aussi le reste.</h2>
 <p class="chapo">La démonstration montre les prix. Le portail de chaque client va plus loin, toujours aussi simplement.</p>
 <div class="suite"><a class="btn btn-signal" href="/contact.html#apercu">Recevoir mon aperçu gratuit</a><a class="link" href="/forfaits.html">Voir les forfaits</a></div></div>
 <ul class="liste">
  <li><b>Votre horaire</b>Vos heures d'ouverture, une fermeture, une note pour les jours fériés.</li>
  <li><b>Vos annonces et vos offres</b>Un message en haut du site, une promotion avec sa date de fin.</li>
  <li><b>Les demandes de vos clients</b>Rendez-vous, soumissions et messages reçus par votre site, avec le numéro à rappeler.</li>
  <li><b>L'historique</b>Chaque changement est gardé. Une erreur se corrige en un geste.</li>
  <li><b>Face ID, votre empreinte ou un mot de passe</b>Vous ouvrez votresite.ca/admin, et c'est votre visage qui ouvre la porte.</li>
  <li><b>Et pour tout le reste, un texto</b>Une photo, une nouvelle section : on s'en occupe en 48 heures, ou votre mois est remboursé.</li>
 </ul>
</div></section>''' % (choix, m, m)
        nouvelle(fichier, "Démonstration du portail pour %s | Studio Atlas Rimouski" % un,
                 "Changez un prix dans le portail et voyez-le paraître sur le site : la démonstration de l'outil que reçoit chaque client de Studio Atlas, à Rimouski.",
                 "/demo.html", "/contact.html#apercu", contenu)


G48 = ("en moins de 48 heures", "en 48 heures, ou votre mois est remboursé")
PAGES = [  # page, lien du menu à marquer, adresse de l'aperçu, phrases à remplacer
    ("forfaits.html", "/forfaits.html", "/contact.html#apercu", [G48]),
    ("contact.html", "/contact.html", "#apercu", [G48]),
    ("a-propos.html", "", "/contact.html#apercu", [G48]),
    ("confidentialite.html", "", "/contact.html#apercu", []),
    ("404.html", "", "/contact.html#apercu", []),
    ("exemples/index.html", "/exemples/", "/contact.html#apercu", []),
    ("site-web-restaurant-rimouski.html", "", "/contact.html#apercu", [G48]),
    ("site-web-salon-coiffure-rimouski.html", "", "/contact.html#apercu", [G48]),
    ("site-web-garage-rimouski.html", "", "/contact.html#apercu", [G48]),
    ("site-web-entrepreneur-construction-rimouski.html", "", "/contact.html#apercu", [G48]),
    ("site-web-boutique-rimouski.html", "", "/contact.html#apercu", [G48]),
]


def plan_du_site():
    s = lire("sitemap.xml")
    for page, prio in (("cybersecurite.html", "0.7"), ("conditions.html", "0.3"), ("demo.html", "0.8"), ("demo-garage.html", "0.6"), ("demo-salon.html", "0.6")):
        loc = "https://studioatlasrimouski.ca/" + page
        if loc not in s:
            s = s.replace("</urlset>", "  <url><loc>%s</loc><lastmod>%s</lastmod><priority>%s</priority></url>\n</urlset>" % (loc, JOUR, prio))
    s = re.sub(r"(<loc>https://studioatlasrimouski\.ca/</loc><lastmod>)[^<]*", r"\g<1>" + JOUR, s)
    ecrire("sitemap.xml", s)


if __name__ == "__main__":
    ecrire("atlas.css", open(os.path.join(ICI, "base.css"), encoding="utf-8").read().rstrip() + "\n" + open(os.path.join(ICI, "refonte.css"), encoding="utf-8").read())
    for page, courant, apercu, phrases in PAGES:
        habiller(page, courant, apercu, phrases)
    accueil(); cyber(); conditions(); demos(); plan_du_site()
    # Où signaler une faille : la norme security.txt
    ecrire(".well-known/security.txt", "Contact: mailto:%s\nExpires: 2027-12-20T00:00:00Z\nPreferred-Languages: fr, en\nCanonical: https://studioatlasrimouski.ca/.well-known/security.txt\nPolicy: https://studioatlasrimouski.ca/cybersecurite.html\n" % COURRIEL)
    # Vérifications : chaque page a un seul en-tête et un seul pied, et plus aucune trace de l'ancien menu.
    for page in [p[0] for p in PAGES] + ["index.html", "cybersecurite.html", "conditions.html"] + [d[1] for d in DEMOS]:
        s = lire(page)
        assert s.count('<header class="hd">') == 1 and s.count('<footer class="ft">') == 1 and s.count('<main id="contenu">') == 1, page
        assert ">Prix</a>" not in s and "moins de 48 heures" not in s, page
    print("site ok")
