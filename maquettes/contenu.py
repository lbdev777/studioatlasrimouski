# L'argumentaire commun aux designs. Prix : worker/forfaits.json. Marché : relevé du 30 décembre 2026 (site vitrine au Québec, 1 500 $ à 5 000 $ ;
# plateforme de boutique connue, 49 $ par mois plus 2,8 % et 30 ¢ par vente). Aucun compétiteur nommé, aucun résultat promis.
N = "\u00a0"
import re
def d(s): return re.sub(r"(\d) (\d{3})", "\\1" + N + "\\2", s).replace(" $", N + "$").replace(" ?", N + "?").replace(" !", N + "!").replace(" :", N + ":").replace(" ;", N + ";").replace("« ", "«" + N).replace(" »", N + "»").replace(" h ", N + "h ").replace("'", "’")

QUESTIONS = [dict(k=k, metier=m, q=d(q), oui=o, rep=d(r), faire=[d(x) for x in f], verif=d(v), prix=d(p)) for k, m, q, o, r, f, v, p in [
 ("cantine", "Casse-croûte", "Pouvez-vous gérer l'inventaire de mon casse-croûte ?", "Oui.",
  "Chaque poutine vendue retire ses patates, son fromage et sa sauce du compte. Vous voyez ce qu'il reste sur votre cellulaire, et le système vous avertit avant d'en manquer.",
  ["Vos recettes, avec la quantité de chaque ingrédient", "Une alerte quand un ingrédient passe sous votre seuil", "La liste d'achats déjà faite, à envoyer au fournisseur", "Un accès pour vous, un autre pour vos employés"],
  "Si votre caisse peut nous transmettre les ventes. Sinon, on fait un écran où compter à la fermeture, en quelques minutes.", "Sur mesure, prix écrit avant de commencer"),
 ("salon", "Coiffure", "Est-ce que mes clientes peuvent demander un rendez-vous le soir ?", "Oui.",
  "Elles choisissent un service et proposent un moment, même à 23 h. Vous recevez la demande dans votre portail et vous confirmez le lendemain matin.",
  ["Vos services, vos prix et la durée de chacun", "La demande de rendez-vous, sur cellulaire", "Vos demandes au même endroit, avec les coordonnées", "Vos congés affichés d'avance"],
  "Si une demande suffit, ou s'il vous faut un vrai agenda qui bloque les plages et envoie des rappels. L'agenda complet se fait sur mesure.", "Dès 49 $ par mois, avec le forfait Professionnel"),
 ("garage", "Garage", "Mes clients pourraient suivre la réparation de leur auto ?", "Oui.",
  "Chaque auto a son lien. Votre client voit où elle est rendue : reçue, pièce commandée, en réparation, prête. Vous changez l'étape en un toucher, et le téléphone sonne moins.",
  ["Une fiche par auto, avec les travaux et les photos", "Un lien privé pour chaque client", "Un avis quand l'auto est prête", "L'historique, quand il revient au printemps pour ses pneus"],
  "Si vos clients préfèrent un courriel ou un texto. Le courriel ne coûte presque rien ; les textos coûtent quelques sous chacun, facturés par le fournisseur.", "Sur mesure, prix écrit avant de commencer"),
 ("boutique", "Boutique", "Je peux vendre en ligne et en magasin sans vendre deux fois le même morceau ?", "Oui.",
  "Un seul inventaire pour les deux. Quand le chandail part au comptoir, il disparaît du site. Quand il se vend en ligne, vous le savez avant de le ranger.",
  ["Vos produits, tailles, couleurs et photos", "Le paiement par carte, sur votre site", "La livraison, ou le ramassage en magasin", "Vos ventes et vos stocks sur une page à vous"],
  "Votre caisse, et le nombre de produits. L'entreprise qui traite les cartes garde un pourcentage de chaque vente ; nous, non.", "Sur mesure, prix écrit avant de commencer"),
 ("boulangerie", "Boulangerie", "Je vends mes gâteaux sur Facebook. Un site, ça changerait quoi ?", "Tout au même endroit.",
  "Vos clients n'ont plus à fouiller dans vos publications. Votre menu complet, vos formats, vos prix et la façon de commander tiennent sur une page, et vous partagez un seul lien.",
  ["Tout votre menu, avec photos et prix", "Comment commander, et combien de jours d'avance", "Vos heures et votre point de cueillette", "Un prix à corriger ? Vous le changez de votre cellulaire"],
  "Rien de compliqué. Si vous voulez aussi prendre les commandes sur le site, avec date et allergies, on vous fait un prix à part.", "30 $ par mois, avec le forfait Essentiel"),
 ("entrepreneur", "Entrepreneur", "Pouvez-vous faire en sorte que je reçoive des demandes complètes ?", "Oui.",
  "Votre formulaire pose les bonnes questions avant que vous vous déplaciez : le type de travaux, les dimensions, l'échéance et l'adresse. Fini, les trois appels pour savoir de quoi il s'agit.",
  ["Les questions que vous posez toujours au téléphone", "Vos réalisations, en photos", "Votre numéro de licence, bien en vue", "Les demandes classées : à rappeler, visitée, soumission envoyée"],
  "Si vos clients doivent joindre des photos ou des plans, ou signer la soumission en ligne. C'est faisable aussi, sur mesure.", "Dès 49 $ par mois, avec le forfait Professionnel"),
 ("auberge", "Auberge", "Peut-on réserver une chambre directement sur mon site ?", "Oui.",
  "Un calendrier montre les nuits libres, prend l'acompte et vous écrit. Vous gardez la main : saison, prix de fin de semaine, nuits bloquées pour la famille.",
  ["Vos chambres, vos photos et vos tarifs par saison", "Le calendrier des nuits libres", "L'acompte par carte", "Votre site en français et en anglais"],
  "Si vous affichez aussi vos chambres sur d'autres sites de réservation. Il faut alors relier les calendriers pour ne jamais louer deux fois la même nuit.", "Sur mesure, prix écrit avant de commencer"),
 ("maraicher", "Maraîcher", "Je voudrais vendre des paniers à la semaine. Ça se fait ?", "Oui.",
  "Vos clients s'abonnent, choisissent leur point de cueillette et mettent leur panier en pause pendant les vacances. Le jeudi, votre liste de paniers est prête à imprimer.",
  ["L'abonnement à la saison ou à la semaine", "Les points de cueillette et leurs heures", "La liste de préparation, par jour et par lieu", "Un mot à tous vos abonnés, d'un seul coup"],
  "Comment vous voulez être payé : par carte à l'inscription, ou par virement. Les deux se font.", "Sur mesure, prix écrit avant de commencer"),
 ("vous", "Votre commerce", "Et mon idée à moi, est-ce que ça se fait ?", "Demandez-nous.",
  "Racontez-la dans vos mots, même si elle n'est pas claire. On vous répond par écrit : ce qui se fait, comment, ce que ça coûterait et ce qu'on ne sait pas encore. Poser la question ne vous engage à rien.",
  ["Ce que vous faites encore à la main", "Ce que vos clients vous demandent toujours", "Ce qui vous fait perdre une heure par jour", "Ce que vous avez vu ailleurs et que vous aimeriez avoir"],
  "Si on n'est pas les bonnes personnes pour votre projet, on vous le dira aussi.", "Gratuit et sans engagement"),
]]

# (élément, compris dans un forfait ?)
CAPACITES = [(nom, d(quoi), [(d(a), b) for a, b in L]) for nom, quoi, L in [
 ("Montrer", "ce que vous faites", [("Menu ou liste de prix", 1), ("Heures d'ouverture et jours fériés", 1), ("Galerie de photos", 1), ("Carte, adresse et itinéraire", 1), ("Annonce ou offre de la semaine", 1), ("Avis laissés sur votre site", 1), ("Site de plusieurs pages", 0), ("Site en français et en anglais", 0)]),
 ("Recevoir", "sans décrocher le téléphone", [("Formulaire de contact", 1), ("Demande de rendez-vous", 1), ("Demande de soumission", 1), ("Commandes à ramasser au comptoir", 0), ("Commande de gâteau avec date et allergies", 0), ("Réservation de chambre, de table ou d'équipement", 0), ("Inscription à un cours ou à une activité", 0), ("Candidatures d'emploi", 0)]),
 ("Vendre", "même quand c'est fermé", [("Boutique en ligne", 0), ("Paiement par carte", 0), ("Cartes-cadeaux", 0), ("Acomptes", 0), ("Abonnements et paniers à la semaine", 0), ("Livraison par secteur", 0), ("Rabais et codes promo", 0)]),
 ("Gérer", "votre commerce, de votre cellulaire", [("Votre portail, pour changer un prix ou une heure", 1), ("Inventaire qui se tient à jour", 0), ("Alerte avant de manquer de stock", 0), ("Liste d'achats pour le fournisseur", 0), ("Fiches de clients et historique", 0), ("Suivi des réparations ou des commandes", 0), ("Horaire des employés", 0), ("Carte de fidélité", 0), ("Tableau de vos ventes", 0)]),
 ("Relier", "ce que vous avez déjà", [("Votre caisse, si elle le permet", 0), ("Votre calendrier", 0), ("Votre comptabilité, par export Excel", 0), ("Infolettre", 0), ("Avis par courriel ou par texto", 0), ("Codes QR et étiquettes", 0)]),
 ("Protéger", "sans que vous ayez à y penser", [("Hébergement et cadenas de sécurité", 1), ("Connexion par Face ID, empreinte ou mot de passe", 1), ("Un accès séparé pour chaque employé", 1), ("Filtre contre les robots et les pourriels", 1), ("Retour en arrière après une erreur", 1)]),
]]

FORFAITS = [dict(nom=n, mois=m, creation=c, pour=d(p), l=[d(x) for x in l]) for n, m, c, p, l in [
 ("Essentiel", 30, 99, "Une page simple, bien faite. Pour bien des commerces, c'est tout ce qu'il faut.", ["Une page, jusqu'à 5 sections", "Vos prix, vos heures, vos photos, votre carte", "2 changements par mois faits par nous"]),
 ("Professionnel", 49, 149, "Un site plus complet, qui reçoit des demandes.", ["Jusqu'à 8 sections, avec galerie", "Un formulaire : contact, rendez-vous ou soumission", "3 changements par mois faits par nous"]),
 ("Signature", 79, 199, "Un site dessiné pour vous, à votre image.", ["Jusqu'à 12 sections", "Une direction artistique à vous", "4 changements par mois faits par nous"]),
 ("Sur mesure", None, None, "Un outil bâti pour votre commerce : inventaire, boutique, réservations.", ["Vous nous décrivez le problème", "On vous dit ce qui se fait et comment", "Le prix est écrit avant de commencer"]),
]]
ETAPES = [(d(a), d(b)) for a, b in [
 ("Vous nous racontez votre projet", "Par le formulaire, par courriel ou sur Facebook. Deux phrases suffisent."),
 ("On vous répond par écrit", "En un jour ouvrable : ce qui se fait, comment, ce que ça coûte et ce qu'il reste à vérifier."),
 ("Vous voyez avant de payer", "On vous prépare un aperçu de votre site, avec vos vraies informations. Il est privé, et il est gratuit."),
 ("On met en ligne, et on reste", "On héberge, on corrige et on tient à jour. Vous demandez un changement, il est fait en 48 heures, ou votre mois est remboursé."),
]]
FAQ = [(d(a), d(b)) for a, b in [
 ("Pourquoi c'est si peu cher ?", "Parce qu'on ne repart pas de zéro à chaque site. Tous nos sites roulent sur le même système, qu'on a bâti et qu'on entretient une seule fois. Vous payez votre site, pas nos réunions."),
 ("À qui appartient le site ?", "Il est loué, comme un local. Tant que vous êtes avec nous, on s'en occupe. Si vous partez, le site s'arrête, et vous repartez avec vos textes, vos photos et votre propre nom de domaine."),
 ("Je m'engage pour combien de temps ?", "Pour douze mois, puis de mois en mois, avec 30 jours de préavis. Tout est écrit dans le contrat, et vous le lisez avant de dire oui."),
 ("Pouvez-vous me garantir la première place sur Google ?", "Non, et personne ne le peut honnêtement. On s'assure que Google comprend bien votre site : votre nom, votre métier, votre adresse, vos heures. Le reste dépend aussi de vos avis et de vos concurrents."),
]]
COURRIEL = "studioatlasrimouski@gmail.com"
FACEBOOK = "https://www.facebook.com/profile.php?id=61593451400932"
