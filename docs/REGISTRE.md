# Registre de progression du projet Atlas

Ce registre dit où en est chaque partie de la plateforme, avec la preuve. Il est mis à jour à la fin
de chaque phase. Une chose n'est « vérifiée » que si un essai ou une commande le montre.

Dernière mise à jour : 22 décembre 2026, phase 2 complète (missions M09 à M17) en préproduction ; phase 1 (M01 à M08) toujours en préproduction.
Les missions M18 à M41 ne sont pas commencées : la phase 3 (M18 à M22) n'est pas autorisée.

## Les mots employés

| État | Ce que ça veut dire |
| --- | --- |
| En production | En ligne sur studioatlasrimouski.ca, vérifié |
| Préproduction | Fonctionne et est essayé ; attend la validation du propriétaire avant la production |
| Partiel | Une partie fonctionne ; ce qui manque est écrit |
| Reporté | Pas commencé ; la phase prévue est indiquée |
| Bloqué | Attend une décision, une dépense ou un tiers |

Rien dans la plateforme n'est simulé : la seule page de démonstration le dit elle-même à l'écran.

## Phase 1 (Atlas Employee, Console et Monitor) : où en sont les huit missions

**Les huit missions sont en préproduction seulement, en attente de la validation de la phase. Rien n'est en production.**

| Mission | État | Preuve principale |
| --- | --- | --- |
| M01 Bureau visuel | Préproduction | `essais/bureau-ecran.py` : 54 vérifications dans Chrome |
| M02 Comptes et affectations | Préproduction | `essais/equipe.test.mjs` (10 essais M02) ; scénario à l'écran, étapes 1 à 4 |
| M03 Première alerte automatique | Préproduction | essais M03 ; scénario, étapes 5 à 7 |
| M04 Correction jusqu'à la fermeture | Préproduction | essais M04 (mauvaise correction, bonne correction, restauration) ; scénario, étapes 8 à 13 |
| M05 Édition visuelle | Préproduction | essais M05 ; scénario : prix, image, trois formats |
| M06 Pages sur mesure | Préproduction, **une page d'essai** | essai M06 ; scénario : champ relié à un élément réel |
| M07 Publication et retour arrière | Préproduction | essais M07 ; scénario : conflit, comparaison, restauration, refus |
| M08 Relève entre employés | Préproduction | essai M08 ; scénario, étapes 14 à 16 |

Essais automatiques : `essais/lancer.sh` lance tout contre le moteur local (le même moteur que Cloudflare, sur le poste) :
sécurité, 55 essais du portail, 10 du bureau, 23 de l'équipe. À l'écran, dans un vrai Chrome : `essais/bureau-ecran.py`
(54 vérifications, M01) et `essais/equipe-ecran.py` (57 vérifications, le scénario intégré en 16 étapes avec deux employés).

**Ce que ces preuves ne couvrent pas.** Le scénario à plusieurs employés a tourné sur le moteur local, pas sur l'adresse
de préproduction : celle-ci est derrière Cloudflare Access, et la double vérification d'un employé vit sur son propre
téléphone. En préproduction, le déploiement, la base, la ronde automatique et le parcours du propriétaire ont été
vérifiés ; les comptes d'employés y sont à créer par le propriétaire. Rien n'a été essayé sur un vrai iPhone ni dans Safari.

## Mission M01 : le bureau de l'équipe (`/employee`)

Deuxième directive du propriétaire (« Phase 01 : Atlas Employee, Console et Monitor »), huit missions M01 à M08.

| Demandé | État | Preuve |
| --- | --- | --- |
| Vraie route `/employee`, accès protégé | Fait | essais du bureau 1 et 2 ; sans session : renvoi à la connexion, données et aperçus refusés (401) |
| Sites en fenêtres avec un aperçu réel et dynamique | Fait | chaque fenêtre charge le vrai site (`/employee/apercu/<id>`) ; écran : vérification « vrai site, cadre isolé » |
| Nom, domaine, état, dernière actualisation, accès consulter et modifier | Fait | écran |
| Logo ou favicon | Partiel | aucun site n'a de logo public ni de favicon propre aujourd'hui : pastille à l'initiale, aux couleurs du site |
| Interventions en attente | Fait | demandes de changement du portail (table `changements`), avec le temps qui reste sur 48 heures |
| Alertes techniques | Fait (avec M03) | l'aperçu qui ne s'affiche pas, et les liens internes brisés détectés par Atlas Monitor |
| Clic pour agrandir, retour facile | Fait | écran : Entrée, Échap, bouton Bureau, bouton Précédent du navigateur, adresse `#site-…` |
| Recherche instantanée | Fait | écran : sans accents ni majuscules ; 20 à 30 ms par frappe avec 500 sites |
| Filtres par état et par type de commerce | Fait | écran |
| Filtre par employé | Fait (avec M02) | le propriétaire choisit un employé : seuls ses sites assignés restent ; scénario, étape 4 |
| Taille réglable, grille adaptative | Fait | écran ; la taille est gardée par appareil |
| Clients actifs, prospects, suspendus bien séparés | Fait | trois groupes, trois marques ; aucun client actif : le groupe le dit |
| Clavier et souris | Fait | écran : `/`, flèches, Entrée, Échap, R ; un seul point de tabulation dans la grille |
| Un site modifié actualise son aperçu | Fait | essai du bureau « suivi » ; écran : l'aperçu se recharge sans recharger la page |
| 5, 20, 100, 500 sites | Fait | 500 sites générés sur le poste : 12 cadres au repos, jamais plus de 44 pendant un défilement complet |
| Ordinateur et cellulaire | Fait pour Chrome | écran à 1440 et à 390 points sur le poste ; préproduction ouverte dans le Chrome du propriétaire (Windows). **Pas encore essayé sur un vrai iPhone ni dans Safari** |
| Aucune dépense | Fait | 0,00 $ |

Essais : `essais/bureau.test.mjs` (10 essais, contre le moteur local) et `essais/bureau-ecran.py` (54 vérifications dans
un vrai Chrome, relancées après M02 à M08 : rien n'a régressé). Les 55 essais du portail passent toujours.

Données d'essai : 19 commerces **inventés** dans la base de préproduction (`essais/commerces-essai.mjs`), marqués « Essai »
sur chaque fenêtre, avec un bandeau en haut du bureau. Aucun prospect réel n'a été touché ni présenté comme client.

Changé depuis la livraison de M01 : le crayon qui menait à la console a disparu des fenêtres (un employé n'y entre pas) ;
« Modifier » ouvre maintenant l'éditeur dans la fenêtre. Au cellulaire, « Actualiser » et « Ouvrir dans un onglet »
sont retirés de la barre du bas pour faire place à Dossiers, Modifier et Versions : l'aperçu s'actualise seul.

## Missions M02 à M08 : l'équipe au travail

Directive corrective du 21 décembre 2026 : terminer la phase 1 d'un trait, en préproduction, à 0,00 $.
Un seul environnement : le bureau de M01. Une fenêtre agrandie ouvre trois panneaux à côté du site, qui garde
la grande part de l'écran : **Dossiers**, **Modifier**, **Versions**.

### M02 : comptes et affectations

| Demandé | État | Preuve |
| --- | --- | --- |
| Créer un compte, assigner des sites, changer les droits | Fait | console, page « Équipe » ; essai « le propriétaire crée des comptes » |
| Suspendre, fermer les sessions, réinitialiser les accès | Fait | essais « suspendre coupe l'accès » et « jeton d'aperçu » : effet immédiat |
| Historique des actions | Fait | console : « Ses actions » par personne, « Historique de l'équipe » pour tous |
| Identifiants propres à chaque employé, double vérification | Fait | mot de passe (PBKDF2, mêmes règles que le portail) et code TOTP (RFC 6238) ; vecteur de la norme vérifié |
| TOTP gratuit, sans abonnement | Fait | calculé par le Worker (WebCrypto) ; toute application d'authentification convient ; 0,00 $ |
| Cinq droits distincts | Fait | consulter, préparer un brouillon, traiter les dossiers, publier, restaurer |
| Droits vérifiés côté serveur | Fait | chaque requête repasse par `identite()` et `peut()` ; essais « lecture seule », « site non assigné » |
| Jamais d'accès à Atlas Console, jamais de droits augmentés | Fait | essai « un employé n'entre jamais dans la console » (trois témoins essayés) |
| Affectations dans le bureau, filtre par employé | Fait | scénario, étapes 3 et 4 |
| Jeton d'aperçu lié à la personne, mort après révocation | Fait | essai « le jeton d'aperçu est lié à la personne » |
| Comptes des commerçants préservés | Fait | aucune table du portail n'est modifiée ; ses 55 essais passent |

Limites connues : pas de code QR à l'activation (la clé s'affiche en texte, avec un lien « ajouter à mon application »
qui fonctionne sur le cellulaire même) ; pas de codes de secours : un téléphone perdu se règle par « Réinitialiser ses
accès » dans la console ; la clé qui chiffre les secrets TOTP dérive du mot de passe de la console, donc le changer
oblige à réactiver les employés.

### M03 : première alerte automatique

| Demandé | État | Preuve |
| --- | --- | --- |
| Détection automatique des liens internes brisés | Fait | `worker/moniteur.js` ; ronde toutes les 2 minutes (préproduction), plus un contrôle après chaque publication et restauration |
| Commerce, page, élément, diagnostic, heure, état de l'intervention | Fait | scénario, étape 6 |
| Cliquer l'alerte mène à l'élément, mis en évidence | Fait | scénario, étape 7 : le bouton « Réserver » est encadré en rouge dans la page |
| Un site jamais vérifié n'est pas présenté comme sain | Fait | « Jamais vérifié », « Modifié, à revérifier », ou « Vérifié à … » ; essai M03 |
| Aucune alerte créée à la main | Fait | une alerte naît et se ferme seulement dans `controler()` ; essai : créer, résoudre, fermer sont refusés |

Limites connues : un seul contrôle (les liens `#section` de la page d'accueil). Les liens vers d'autres sites, les images
manquantes et les formulaires ne sont pas contrôlés. Un site par passage, toutes les 2 minutes, pour tenir dans les 10 ms de
processeur du forfait gratuit (3 à 9 ms mesurés, marge mince) : 30 contrôles à l'heure, donc 720 par jour. En production, la ronde demandera le cinquième et dernier déclencheur planifié
gratuit du compte.

### M04 : correction jusqu'à la fermeture

| Demandé | État | Preuve |
| --- | --- | --- |
| Prendre en charge, voir le diagnostic, aller à la page | Fait | panneau Dossiers |
| Modifier la destination du lien, prévisualiser | Fait | la correction va dans le brouillon ; l'aperçu du brouillon dit si le lien est encore brisé |
| Appliquer en préproduction, contrôle relancé | Fait | publier relance `controler()` aussitôt |
| Fermeture seulement si le contrôle confirme | Fait | essais : mauvaise correction → reste ouvert ; bonne → fermé par Atlas Monitor ; restauration → rouvert |
| Historique complet | Fait | par dossier : qui, quoi, quand, résultat de chaque contrôle |

Limite connue : la correction d'un geste vaut pour les boutons des sections libres. Un lien brisé ailleurs dans un gabarit
est signalé, avec la mention « demande une intervention technique ».

### M05 : édition visuelle

| Demandé | État | Preuve |
| --- | --- | --- |
| Le site reste visible, on y choisit les sections | Fait | on clique une section dans le site, ses champs s'ouvrent ; la section reste encadrée |
| Textes, images, prix, coordonnées, horaire, liens, services | Fait | annonce, haut de page, prix et services, à propos, photos, horaire et coordonnées, sections libres, formulaires |
| Publié et brouillon bien distincts | Fait | bascule « En ligne / Brouillon » ; liste des changements ; essai M05 |
| Brouillon gardé d'un format à l'autre | Fait | le brouillon vit sur le serveur ; scénario : tablette, cellulaire, ordinateur |
| Annuler ou revenir | Fait | « Annuler le brouillon » ; Versions pour revenir après publication |

Limites connues : les photos se choisissent dans la banque et parmi celles du site ; l'envoi d'une nouvelle photo se fait
encore par la console ou le portail. Couleurs, mise en page, offre spéciale, questions fréquentes, avis et offre d'emploi
restent dans la console : le panneau le dit. Pas de glisser-déposer ni d'écriture directement dans la page.

### M06 : pages sur mesure

| Demandé | État | Preuve |
| --- | --- | --- |
| Champs reliés aux éléments réels d'une page sur mesure | Fait | `champs.json` à côté de la page, `{{champ:cle}}` dans la page, `data-champ` sur l'élément |
| Dire ce qui demande une intervention technique | Fait | le panneau le dit ; une page sans champ déclaré le dit aussi |
| Aucun faux message de réussite | Fait | essai M06 : la page publique, rechargée, porte le changement |

Limite connue : **la seule page sur mesure qui existe est une page d'essai inventée** (« Ébénisterie de l'Estran »). Relier
une vraie page sur mesure demande d'y poser les repères à la main, une fois.

### M07 : publication et retour arrière

| Demandé | État | Preuve |
| --- | --- | --- |
| Brouillons, versions, auteur, date et heure, historique | Fait | panneau Versions ; table `versions` (celle du portail, partagée) |
| Comparaison avant / après | Fait | champ par champ ; pour les listes, seulement les lignes changées |
| Restaurer une version | Fait | deux gestes ; l'état d'avant est gardé ; le contrôle se relance |
| Protection contre les modifications simultanées | Fait | révision du brouillon (`rev`) et état de départ (`base`) ; essai « deux personnes sur le même brouillon » |
| Respect des droits | Fait | essais : publication et restauration refusées sans le droit |

Limite connue : un seul brouillon par site, partagé par l'équipe. Les « publications » touchent des sites d'essai de la
préproduction seulement.

### M08 : relève entre employés

| Demandé | État | Preuve |
| --- | --- | --- |
| Responsable, priorité, statut, échéance, note de relève, historique | Fait | sur les alertes et sur les demandes des commerçants |
| Employés en service, d'après des données réelles | Fait | l'horaire que le propriétaire inscrit pour chacun ; rien n'est surveillé |
| Réaffecter depuis Atlas Console | Fait | console, « Dossiers ouverts » ; aussi depuis le bureau pour le propriétaire |
| Le second employé reprend et termine | Fait | essai M08 ; scénario, étapes 14 à 16 |

En production plus tard : `/employee` aura besoin de sa propre application Cloudflare Access, le schéma `0005_equipe.sql`
devra être appliqué à la base de production et la ronde activée. Rien de cela n'est fait, et rien ne le sera sans l'accord
du propriétaire.

### Mise en préproduction du 22 décembre 2026

| Geste | Résultat vérifié |
| --- | --- |
| Schéma `0005_equipe.sql` sur `atlas-preprod` | 15 instructions passées ; comptes avant et après identiques (18 sites, 3 demandes, 1 compte, 2 versions) : le schéma n'a fait qu'ajouter |
| Données d'essai | « Ébénisterie de l'Estran » (page sur mesure) ajoutée ; « Bistro du Havre » reçoit un formulaire de rendez-vous et un bouton « Réserver » qui y mène. 19 commerces, tous inventés |
| Déploiement | commit `3d9647b`, Worker de préproduction déployé à 06 h 01 UTC |
| Ronde automatique | déclencheur `*/5 * * * *` inscrit ; passages de 06 h 10 et 06 h 15 UTC réussis : 6 sites chacun, 0 problème, 0 échec. Mais 15,6 et 17,0 ms de processeur, au-dessus des 10 ms du forfait gratuit. Ramenée à deux sites : 8,2 et 9,1 ms. Réglage final, un site par passage toutes les 2 minutes : 8,7, 7,0 puis 3,0 ms, tous les passages réussis, les 17 sites non archivés vérifiés à 06 h 47 UTC. **La marge sous les 10 ms reste mince** : si Cloudflare coupait des passages, les fenêtres resteraient « à revérifier », et il faudrait alléger le contrôle ou passer au forfait payant |
| Production | inchangée : dernier déploiement à 01 h 13 UTC (portail), aucun déclencheur planifié, branche `main` au commit `b38aaf5` |

Pas vérifié : l'écran de la préproduction dans un navigateur (le Chrome du propriétaire n'était pas joignable cette nuit-là),
et aucun compte d'employé n'y a été créé.

### Revue de sécurité indépendante du 22 décembre 2026 : l'équipe, Atlas Monitor, l'édition

Faite par un second agent qui n'avait pas vu le code s'écrire, en lecture seule, sur douze propriétés (console
inaccessible aux employés, droits côté serveur, révocation, double vérification, requêtes forgées, code injecté, cadre
isolé, intégrité des brouillons, alertes, SQL, etc.). **Ce n'est pas un audit par une firme**, et rien n'a été attaqué
sur un Worker en ligne ni dans un navigateur : c'est une lecture du code, complétée par nos essais.

Résultat : aucun accès d'un employé à la console ni à un site non assigné, aucune injection trouvée. Un constat élevé,
deux moyens, huit faibles. Tous sont corrigés sauf deux, acceptés et écrits ci-dessous.

| Constat | Gravité | Correction | Essai |
| --- | --- | --- | --- |
| Le jeton d'aperçu remis à chaque employé était signé avec le mot de passe de la console : il permettait d'essayer des mots de passe hors ligne | Élevée | la clé de signature est tirée au hasard par le Worker et gardée en base (`secrets_equipe`) ; elle ne dérive plus du mot de passe. Jeton ramené de 2 heures à 30 minutes | « le jeton d'un employé ne dit rien du mot de passe » |
| Une échéance hors du calendrier faisait planter la page « Équipe » et le panneau Dossiers | Moyenne | échéance bornée à deux ans | « revue de sécurité », M1 |
| « Contrôler maintenant » sans limite, ouvert à la lecture seule : écritures et historique gonflés à volonté | Moyenne | un vrai contrôle par minute et par site ; un contrôle à la demande n'ajoute rien à l'historique s'il ne change rien ; historique lu par tranche de 400 lignes | « revue de sécurité », M2 |
| Un contrôle sur un site archivé fermait toutes ses alertes | Faible | un site hors ligne n'est pas contrôlé, ses alertes ne bougent pas | « revue de sécurité », L1 |
| Prendre ou confier un dossier pouvait rouvrir une alerte tout juste fermée | Faible | l'écriture exige que le dossier soit encore ouvert | lecture du code |
| Corriger un lien ne demandait que le droit de brouillon | Faible | il faut aussi « Traiter les dossiers », et un dossier ouvert | « revue de sécurité », L4 |
| Versions jamais élaguées du côté de l'équipe | Faible | 60 par site, comme le portail | lecture du code |
| Chaque employé recevait la liste de l'équipe (noms, en service) | Faible | la liste ne va plus qu'au propriétaire | essai M02 |
| Réinitialiser un compte suspendu levait la suspension | Faible | la suspension reste | essai M02 |
| L'historique suivait le nom affiché, ni unique ni stable | Faible | il suit le numéro du compte | lecture du code |
| Un aperçu ouvert dans un onglet tournait sur l'origine du studio | Durcissement | la réponse porte elle-même `sandbox allow-scripts` | essais à l'écran (les aperçus s'affichent toujours) |
| Console « Équipe » : envois protégés par SameSite seulement | Durcissement | origine vérifiée sur chaque envoi | essai M02 |
| Essais de connexion ratés absents du journal | Durcissement | notés pour un vrai compte | essai M02 |
| Une valeur de champ égale à un repère du gabarit (`{{FIN}}`) le détournait | Durcissement | les champs sont posés après les repères | essai M06 |

**Acceptés, pas corrigés.**
- N'importe qui peut fermer la porte d'un employé 15 minutes à la fois, avec cinq essais ratés sur son identifiant. C'est
  le prix de la protection contre la devinette du code à 6 chiffres ; même choix que pour le portail.
- La clé qui chiffre les secrets de double vérification dérive encore du mot de passe de la console. Elle ne sort jamais
  du Worker, mais qui volerait la base pourrait essayer des mots de passe hors ligne. **Avant la production : un secret
  propre, long et tiré au hasard (ou un mot de passe de console de 20 caractères au moins, tiré au hasard).**

**Hors de cette phase, à savoir.** La session du propriétaire dans la console est un témoin signé, valable 30 jours, que la
déconnexion n'annule pas côté serveur ; ce témoin vaut aussi « propriétaire » sur `/employee`. C'était déjà ainsi avant
cette phase. En production, `/employee` n'est pas derrière Cloudflare Access tant qu'on ne l'ajoute pas.

## Phase 2 (Atlas Web) : où en sont les neuf missions

**Les neuf missions sont en préproduction seulement. Rien n'est en production, aucune dépense, aucun message réel envoyé.**
Le site public a été reconstruit en entier (générateur, feuille de style, scripts, pages, sites d'exemple), pas repeint.

| Mission | État | Preuve principale |
| --- | --- | --- |
| M09 Page d'accueil | Préproduction | `essais/vitrine-ecran.py`, étapes 1 à 3 : le premier écran d'un cellulaire dit quoi, pour qui, combien, pourquoi et comment obtenir l'aperçu ; un texto change un vrai site d'exemple |
| M10 Forfaits et comparateur | Préproduction | `essais/vitrine.test.mjs` (prix d'une seule liste, trois calculs recomptés) ; à l'écran, étapes 4 et 5 : 737 $, 1 172 $, 420 $, 853 $ payé à l'année |
| M11 Salon Marée | Préproduction | à l'écran, étape 6 : d'un style à la confirmation d'une demande d'essai, rien d'envoyé |
| M12 Bistro du Havre | Préproduction | à l'écran, étape 7 : chercher « moules », voir 22 $, l'horaire du jour, réservation d'essai pour quatre |
| M13 Garage Boréal | Préproduction | à l'écran, étape 8 : du problème à la demande avec le véhicule ; planche « trois sites, logos masqués » |
| M14 Galerie | Préproduction | `/exemples/` : inventé, vrai et à venir distingués ; essai des liens (plus de 300 liens internes, aucune adresse brisée) |
| M15 Confiance et engagements | Préproduction | `/engagements` : entretien, garantie 48 heures et ses conditions, propriété, limites, départ ; rien de plus que les conditions approuvées |
| M16 Partenariats et relation client | Préproduction | `/apres-la-mise-en-ligne`, `/partenaires` ; deux parcours distincts à l'écran ; la demande de partenariat arrive dans la console avec son sujet |
| M17 Performance et finition mobile | Préproduction | 390, 768 et 1440 points : aucun défilement horizontal, contrastes, zones tactiles, clavier ; mesures avant et après ci-dessous |

### Ce qui a été reconstruit

- **Générateur** `outils/site.py` réécrit : 20 pages, un seul en-tête, un seul pied, **une seule liste de prix** (`FORFAITS`, `OPTIONS`)
  qui nourrit l'accueil, le comparateur, le calculateur et les calculs écrits. Les prix sont ceux déjà approuvés, inchangés.
  Les textes légaux et les pages par métier sont repris tels quels de `outils/textes/` (prose simple, plus aucune classe de l'ancien habillage).
- **Feuille de style** `atlas.css` et **script** `atlas.js` réécrits à la main. Plus aucun script n'est écrit dans les pages :
  la politique de sécurité des pages est maintenant `script-src 'self'`, sans empreinte.
- **Accueil** : au centre, une démonstration vivante. Le visiteur touche un texto (« Peux-tu monter la chaudrée à 10,50 $ ? ») et le vrai
  site d'exemple, affiché dans la page, change et surligne le prix. C'est annoncé comme une démonstration instantanée ; les textos sont
  seulement des mises à jour comprises dans tous les forfaits (un prix, l'horaire, un texte).
- **Trois sites d'exemple** écrits un par un, comme des pages sur mesure (`sur-mesure/<slug>/`), servis à `/exemples/<slug>` :
  - Salon Marée : rose poudre et vert algue, Bodoni Moda et Jost ; on part d'un style, le site donne le service, le prix et la durée.
  - Bistro du Havre : ardoise et craie, Libre Caslon ; la carte est la page, avec recherche, photo d'un plat au toucher, « ouvert ou fermé ».
  - Garage Boréal : blanc, asphalte et orange, Barlow Condensed ; on part du problème du conducteur, puis une demande en quatre questions.
  Leurs listes (carte, services, styles, horaire) se modifient depuis le bureau des employés comme un texte, une ligne par élément
  (nouveau repère `{{lignes:cle}}` du moteur des pages sur mesure). Essai : brouillon, publication, puis restauration depuis le bureau.
- **Adresses** : les pages sont servies sans « .html » (l'hébergement redirigeait déjà) ; les liens visent maintenant la bonne adresse
  du premier coup. Les anciennes adresses des exemples redirigent vers les nouvelles.

### Mesures avant et après (M17)

Mêmes conditions pour les deux : Chrome sur ce poste, écran de 390 points, réseau simulé (150 ms de latence, 1,6 Mbit/s), processeur
ralenti quatre fois, cache vidé, médiane de trois passes. Ce sont des mesures de laboratoire sur le moteur local, pas des mesures de vrais visiteurs.

| Page | Plus grand affichage (LCP) | Décalage (CLS) | Poids transféré |
| --- | --- | --- | --- |
| Accueil | 744 → 732 ms | 0 → 0 | 145 → 80 ko |
| Forfaits | 872 → 748 ms | 0 → 0 | 92 → 85 ko |
| Galerie des exemples | 708 → 900 ms | 0 → 0 | 83 → 154 ko (trois captures des sites) |
| Salon Marée | 1 312 → 1 176 ms | 0,001 → 0,001 | 155 → 298 ko (quatre grandes photos de styles) |
| Bistro du Havre | 1 616 → 1 380 ms | 0,032 → 0,018 | 274 → 269 ko |
| Garage Boréal | 1 768 → 348 ms | 0,034 → 0 | 249 → 101 ko |
| Demande d'aperçu | 860 → 684 ms | 0 → 0 | 84 → 75 ko |

L'accueil ne charge le site d'exemple de sa démonstration que lorsqu'elle arrive à l'écran. Deux pages sont plus lourdes qu'avant, pour une
raison voulue : la galerie montre de vraies captures des trois sites, et le salon montre ses styles en grandes photos.

### Vérifications de la phase 2

- `essais/lancer.sh` (non-régression de la phase 1, puis la phase 2) : sécurité, 55 essais du portail, 10 du bureau, 23 de l'équipe,
  **7 du site public** (`essais/vitrine.test.mjs`).
- `essais/vitrine-ecran.py` : **67 vérifications dans Chrome**, dont le parcours complet d'un prospect (14 étapes) et celui d'un partenaire.
- `essais/bureau-ecran.py` (54 sur 54) et le scénario d'équipe de la phase 1 (`essais/equipe-ecran.py`, 57 sur 57) : repassés après la phase 2.
- Préproduction déployée, ouverte dans le Chrome du propriétaire (Windows) : pages, photos, démonstration par texto, demande d'essai
  (gardée, sans courriel), puis brouillon, publication et restauration d'un site d'exemple depuis le bureau.
- Film du parcours : `essais/vitrine-film.py` (20 scènes, 3 min 26 s).
- Ce qui n'a pas été fait : aucun essai sur un vrai téléphone, ni dans Safari ou Firefox. Chrome simule un cellulaire ; ce n'est pas un iPhone.
- Aucune revue indépendante n'a été faite pour la phase 2 : ce sont les vérifications de celui qui a écrit le code.

### Limites connues de la phase 2

- Les photos des sites d'exemple sont celles de la banque existante, générées par ordinateur. C'est dit dans la galerie et au bas de
  chaque site d'exemple. Aucune nouvelle image n'a été générée ni achetée.
- Le Bistro du Havre tient en une page, alors que le forfait Professionnel permet jusqu'à cinq pages.
- Le forfait Essentiel n'a plus d'exemple à lui : le Garage Boréal a maintenant un formulaire de demande (forfait Rendez-vous).
- Les exemples Entreprise et Boutique ont quitté la galerie ; elle les annonce « en préparation ».
- La démonstration du portail (`/demo`) garde le moteur ordinaire ; ses commerces ont été renommés (Café du Quai, Mécanique du Phare,
  Coiffure Embruns) pour ne pas porter le même nom que les nouveaux sites d'exemple.

## Phase 3 (Atlas Client et corrections commerciales) : plan de travail

Directive du 22 décembre 2026 : retirer les commerces fictifs du site public, refaire sa direction artistique, remplacer les forfaits,
puis M18 à M22 (portail reconstruit, modifications autonomes, centre de demandes, compteurs et garantie, intégration des clients),
réorganiser la console et traiter les correctifs du rapport M01 à M17. Préproduction seulement, 0,00 $, aucune production.

Répartition : le site public se fait sur la branche `phase3-site` (worktree `/home/claude/atlas-site`), le reste sur `phase3`.
Les deux partent du socle `1aec564` et se rejoignent avant la mise en préproduction (branche `preprod`).

Choix de conception (à tenir d'un bout à l'autre) :

- **Forfaits** : une seule source, `worker/forfaits.json`, lue par `outils/site.py` et par `worker/forfaits.js`. Le forfait d'un site
  est dans ses données (`forfait`, et `quota` s'il a été convenu autrement). Les minutes visées n'apparaissent jamais en public.
- **Dossiers** : la table `changements` reste (rien n'est supprimé) et devient le dossier d'une demande. `statut` garde ses trois valeurs
  (`recue`, `faite`, `refusee`) ; `etat` précise un dossier ouvert (`recue`, `traitement`, `attente`). Conversation dans `dossier_messages`
  (accusé de lecture = colonne `lu`, posée quand l'autre côté ouvre le dossier), pièces jointes dans `dossier_pieces` (octets dans le
  stockage des photos sous `prive/…`, jamais servis par `/img`), historique dans `dossiers_journal`.
- **Garantie de 48 heures** : `complet` = moment où tout le nécessaire est reçu, `echeance` = `complet` + 48 h, toujours côté serveur.
  Mise en attente : seulement avec une question écrite au commerçant, jamais après l'échéance. La première attente, si elle est posée
  dans les 24 premières heures, fait repartir 48 h à la réponse (conditions approuvées) ; toute autre attente ne fait que suspendre
  le compte à rebours (`reste`). Une demande ne peut donc pas être mise en attente pour éviter un remboursement.
- **Quotas** : une demande `simple` réglée par le studio compte dans le mois de sa réception (`mois`). Ne comptent pas : ce que le
  commerçant change lui-même, les corrections d'une erreur du studio (`correction`), le travail hors forfait (`hors`, prix proposé
  puis accepté par le commerçant avant de commencer, aucune facturation automatique).
- **Remboursements** : table `remboursements`, une ligne par commerce et par mois au plus ; états à vérifier, confirmé, effectué,
  crédité, refusé. Aucune transaction réelle.
- **Portail** : mêmes fondations d'accès (code à 8 chiffres, clés d'accès, mot de passe, `siteDe`). Une modification du commerçant
  passe par un aperçu (table `attentes_client`) puis une confirmation. Les sites sur mesure se modifient par les champs de leur
  `champs.json` (propriétés ajoutées : `section`, `colonnes`, `type: "image"`).
- **Console** : Accueil, Prospects, Clients, Demandes, Équipe, Journal ; sélecteur d'applications ; Voix retiré.

## Phase 1 : le portail des commerçants

**En production depuis le 21 décembre 2026** (demande de fusion 87), à la demande du propriétaire. Schéma `0002_portail.sql`
appliqué à `atlas-admin` juste avant, après le repère Time Travel `000000d8-00000006-00005149-f7fa7a7d35eff6f24ea96bc20c2ac852`.

| Partie | État | Preuve | Limite connue |
| --- | --- | --- | --- |
| Entrée sans mot de passe : lien à usage unique, puis clé d'accès | En production | essais 11, 12, 22, 23, 24, 35, 38 ; parcours complet dans Chrome | pas encore essayé sur un vrai iPhone ou Android |
| Horaire, coordonnées, prix, annonces et offres, modifiables par le commerçant | En production | essais 2 à 5, 16 à 20 | pas de téléversement de photos |
| Demandes reçues : liste par pages de 50, statut, note, export CSV | En production | essais 25, 26, 27, 45 | le commerçant n'est pas averti d'une nouvelle demande |
| Historique et retour en arrière | En production | essais 16, 20, 39, 40 | 60 versions par commerce ; un changement du studio ne s'annule pas d'un geste |
| Demande de changement au studio, horloge de 48 heures | En production | essais 28, 44 | 5 par jour au plus ; le nombre compris dans le forfait n'est pas compté |
| Rôles propriétaire et employé | En production | essais 8, 15 | le propriétaire ne gère pas lui-même ses employés |
| Mes appareils : fermer une session, retirer une clé | En production | essai 29 | |
| Console : donner, couper, retirer un accès ; journal | En production | essais 9, 10, 30, 31, 32, 35, 41, 42, 46 | un seul compte pour tout le studio |
| Cloisonnement entre commerces | En production | essais 13, 14, 25, 26, 27 ; revue adversariale : aucun accès trouvé | revue par un second agent, pas par une firme |
| Démonstration publique `/demo.html` | En production | `securite.test.mjs`, parcours Chrome en bureau et en cellulaire | trois commerces inventés |
| Environnement de préproduction | Voir « Environnements » | | |
| Simulateur financier | Livré | formules relues cellule par cellule | hypothèses non mesurées |
| Étude de marché et de prix | Livrée | deux concurrents relus à la source | neuf prix à revalider |

Les numéros d'essais renvoient à `essais/portail.test.mjs`. Lancer tout : `essais/lancer.sh`.

## Revue de sécurité indépendante du 21 décembre 2026

Faite par un second agent qui n'avait pas vu le code s'écrire, avec des attaques réelles contre le moteur local.
Aucun constat critique, et aucun accès entre commerces. Les 14 constats sont corrigés ; chacun a son essai, sauf F4.

| Constat | Gravité | Correctif | Essai |
| --- | --- | --- | --- |
| É1. Supprimer un site effaçait ses photos, puis échouait | Élevée | la base d'abord, `ON DELETE CASCADE`, photos ensuite | 46 |
| É2. « Couper ses accès » ne coupait pas une connexion partie au même instant | Élevée | numéro de génération vérifié à l'écriture | 35 |
| M1. Une barre oblique finale contournait la limite d'envoi | Moyenne | chemin comparé sans ses barres de fin ; refus anonymes hors du journal | 36 |
| M2. Taille des envois non bornée | Moyenne | 64 000 octets au plus, avant lecture | 37 |
| M3. « Nouveau lien » ne signalait pas un appareil déjà connecté | Moyenne | avertissement dans la console et pour la personne | 38 |
| M4. La console écrasait un changement du commerçant | Moyenne | verrou sur chaque enregistrement de la console | 39 |
| F1. Deux lignes du même nom : changement ignoré | Faible | la liste entière est comparée | 40 |
| F2. « Retirer de ce site » laissait la clé et le lien actifs | Faible | compte sans site supprimé | 41 |
| F3. Rôle absent : « propriétaire » par défaut | Faible | refusé | 42 |
| F4. Site sur mesure : le portail disait « en ligne » sans effet | Faible | sections retirées pour ces sites | vérifié à la main |
| F5. Demandes au-delà de 100 invisibles, mais marquées vues | Faible | pages de 50, seules les affichées sont marquées | 45 |
| F6. Export : formule possible après un point-virgule | Faible | point-virgule remplacé | 45 |
| F7. Adresse piégée (`constructor`) : erreur 500 | Faible | tables sans prototype | 43 |
| F8. 25 demandes de changement en rafale | Faible | 5 par jour, compté à l'écriture | 44 |

### Deuxième revue, le même jour : portail à l'adresse du site et mot de passe

Un second agent a attaqué le moteur local après le déménagement du portail vers `sondomaine.ca/admin` et l'ajout du mot de
passe. Aucun accès entre commerces ni à la console du studio. Tous ses constats visaient la porte du mot de passe.

| Constat | Gravité | Correctif | Essai |
| --- | --- | --- | --- |
| M1. Une entrée réussie effaçait les essais de tout le site : un employé devinait le mot de passe du propriétaire sans blocage | Moyenne | essais comptés par cellulaire nommé ; une réussite n'efface que les siens | 53 |
| M2. Le mot de passe seul désignait le compte : le même que celui d'un collègue ouvrait son compte | Moyenne | la personne se nomme par son cellulaire, unique par site | 53 |
| M3. Des essais en rafale contournaient le verrou | Moyenne | essai inscrit avant la vérification, par une requête conditionnelle | 54 |
| F1. Dix essais anonymes fermaient la porte de tout le site | Faible | verrou par cellulaire ; le reste est un risque accepté (voir ARCHITECTURE) | 53 |
| F2. Changer le mot de passe ne demandait pas l'ancien | Faible | l'ancien est exigé, sauf après un code neuf. En créer un premier ne demande que la session : risque accepté | 52 |
| F3. Le temps de réponse révélait combien de comptes ont un mot de passe | Faible | toujours un calcul, et un seul, contre un dérivé factice au besoin | lecture |
| F4. Mots de passe faciles mal filtrés (pleine largeur, nom du commerce) | Faible | normalisation avant le filtre ; nom, cellulaire, commerce et domaine refusés | 52 |
| I1. Erreur 500 sur une valeur JSON piégée | Info | types vérifiés | 52 |
| I2. Un jeton accepté à l'adresse de n'importe quel site | Info | le code ne vaut qu'à l'adresse d'un site où le compte a un accès | 3, 51 |
| I3. Code laissé dans la barre d'adresse sur un appareil déjà connecté | Info | retiré sur toutes les pages | lecture |
| I5. Le document disait la session liée à l'hôte | Info | phrase corrigée | — |
| I7. Limite d'envoi comptée sans l'hôte | Info | l'hôte fait partie de la clé | lecture |
| I8. `?ok=__proto__` affichait un faux message | Info | seules les vraies sections | 52 |
| I4, I6. Attache de la clé non vérifiable sans attestation ; le portail partage l'origine du site public | Info | notés, rien à corriger aujourd'hui | — |

### Contre-revue, le soir même : le code à 8 chiffres et les correctifs du mot de passe

Un agent neuf a rejoué les douze constats ci-dessus et attaqué ce qui avait été ajouté. Aucun accès entre commerces ni à la
console, aucun constat critique, élevé ou moyen. Dix correctifs tenaient ; deux ne tenaient pas complètement.

| Constat | Gravité | Correctif | Essai |
| --- | --- | --- | --- |
| N1. On changeait le mot de passe sans l'ancien en le retirant d'abord ; l'ancien se devinait sans limite | Faible | retirer demande aussi le mot de passe actuel ; dix faux « actuel » ferment cette porte | 52 |
| N2. Un code à 8 chiffres se retrouvait à partir de son empreinte, pour qui lirait la base | Faible | HMAC dont la clé est un secret du Worker | lecture |
| N3. Un double clic créait deux comptes avec le même cellulaire | Faible | cellulaire normalisé dans `comptes.tel`, création conditionnelle dans la requête | 53 |
| N4. Des mots de passe très courants passaient le filtre | Faible | suites courantes refusées où qu'elles soient ; noms coupés au trait d'union, reconnus à leurs 6 premières lettres ; refus journalisé si le compte existe | 52 |
| N5. Chaque essai sur un cellulaire inventé écrivait une ligne, sans autre borne | Faible | plafond de 300 essais par site en 15 minutes ; index sur la date | lecture |
| N7. Le premier calcul d'un isolat neuf révélait encore si le compte a un mot de passe | Info | le dérivé factice est fabriqué avant de regarder le compte | lecture |
| N9. Un bon code effaçait les essais inscrits à la même milliseconde | Info | retrait par rangée | lecture |
| N10, N14. Limites sans ordre ; cellulaire vérifié en entier mais gardé tronqué | Info | recherche par `comptes.tel`, tiré de la même valeur que celle gardée | 53 |
| N11. Changer le mot de passe ne fermait pas les autres appareils | Info | les autres sessions sont fermées | 52 |
| N12, N13, N15, N16. Messages affichables par l'adresse ; erreur 500 sur un envoi qui n'est pas un formulaire ; mots de passe raisonnables refusés à tort ; témoin jamais retiré | Info | corrigés | 52, 55 |
| N6, N8. Une seule adresse peut tenir fermée la porte du code d'un site ou d'un cellulaire ; le temps de réponse dit si un site a des codes en attente | Info | **risques acceptés** (voir ARCHITECTURE) : la clé d'accès ouvre toujours | — |

**Les correctifs de cette contre-revue (N1 à N16) sont couverts par les essais, pas par une quatrième revue.**

La même revue a signalé, hors du portail, une adresse de secours du formulaire de contact qui exposait un nom :
retirée en production (demande de fusion 88).

## Corrections faites en production pendant la phase

| Date | Quoi | Demande de fusion |
| --- | --- | --- |
| 21 déc. | Adresse `workers.dev` fermée : elle contournait Cloudflare Access devant `/admin` | 85 |
| 21 déc. | Pied de page illisible sur cellulaire ; liens du menu des sites clients cachés sous l'en-tête | 86 |
| 21 déc. | Adresse de secours qui exposait un nom retirée ; limite d'envoi insensible à la barre oblique finale ; seuls le domaine et son « www » sont reconnus | 88 |

## Environnements

| | Identifiant | État |
| --- | --- | --- |
| Worker de production | `studioatlasrimouski` | en ligne |
| Base de production | D1 `atlas-admin` | schéma `0001` ; `0002_portail.sql` **pas appliqué** ; `0005_equipe.sql` **pas appliqué** (ligne non revérifiée le 22 décembre : la base de production n'a pas été interrogée pendant les missions M01 à M08) |
| Worker de préproduction | `studioatlasrimouski-preprod` | déployé par la branche `preprod` ; déclencheur planifié `*/2 * * * *` (ronde d'Atlas Monitor) depuis le 22 décembre 2026 |
| Base de préproduction | D1 `atlas-preprod` | schémas jusqu'à `0005_equipe.sql` (appliqué le 22 décembre 2026), 19 commerces inventés |
| Photos de préproduction | KV `atlas-preprod-images` | 127 photos d'exemple copiées, aucune d'un vrai commerce |
| Verrou de préproduction | Cloudflare Access « Studio Atlas - Préproduction » | tout l'hôte, deux courriels du propriétaire |

## Essais automatiques sur GitHub

Le fichier `.github/workflows/essais.yml` lance `essais/lancer.sh` sur GitHub. Il n'a encore jamais tourné :
le 21 décembre 2026, GitHub a refusé de démarrer la tâche parce que le compte est verrouillé pour un problème de
facturation. Il est donc réglé sur « à la demande ». En attendant, les essais se lancent à la main avant chaque poussée.

Les aperçus de branche de Workers Builds (`npx wrangler preview`) ont été désactivés sur le Worker de production :
52 constructions, toutes ratées, aucune réussie, et un échec affiché sur chaque demande de fusion. La préproduction les
remplace. Pour les remettre : `previews_enabled: true` dans la configuration de construction du Worker.

## Sauvegardes

| Quoi | État |
| --- | --- |
| Historique de la base (D1 Time Travel, 30 jours) | actif par défaut |
| Essai de restauration | fait le 21 décembre 2026 sur la base de préproduction : 1 commerce et 2 demandes effacés, puis retrouvés par Time Travel en 3 secondes. Pas refait sur la base de production : ce serait une vraie restauration |
| Code | GitHub ; chaque version déployée est une fusion datée |
| Photos | KV, sans historique : une photo supprimée est perdue |

## Décisions prises, et pourquoi

| Décision | Raison |
| --- | --- |
| Aucun mot de passe pour les commerçants | rien à deviner, à réutiliser ou à hameçonner ; rien à réinitialiser par courriel |
| Lien d'invitation envoyé par texto par le studio | aucun service d'envoi payant ; le studio connaît le numéro du commerçant |
| Pas de Cloudflare Access pour les commerçants | gratuit jusqu'à 50 personnes, payant ensuite par personne |
| Un seul Worker, une seule base | rien de plus à entretenir, coût fixe |
| Préproduction derrière Access, sur un hôte à part | le portail n'est pas public tant qu'il n'est pas validé |
| La démonstration n'enregistre rien | aucune base à protéger, aucun abus possible du stockage |
| Le portail vit à l'adresse du site du commerce (`sondomaine.ca/admin`) | demandé par le propriétaire après son essai sur iPhone : plus simple à retenir, et Face ID affiche le domaine du commerce (essais 47 à 50) |
| Le lien du texto active l'empreinte ou le visage dans le même geste | une étape de moins à la première entrée |
| Un code à 8 chiffres remplace le long lien secret | le propriétaire a trouvé les liens déroutants à son essai : un code se lit, se tape et se comprend. Il est court, donc borné (une fois, 72 heures, par site, verrou après 10 essais) |
| Mot de passe facultatif, en plus de la clé d'accès | demandé par le propriétaire : un ordinateur sans empreinte ni visage réclamait une clé USB. Porte plus faible, donc bornée (essais 51 et 52). Revue le même jour (voir la deuxième revue) ; ses correctifs restent à faire revoir |
| Aucune dépendance npm en ligne | rien à mettre à jour, rien à compromettre par un paquet |

## Ce qui attend une décision du propriétaire

0. **Valider la phase 1 (M01 à M08) en préproduction**, après l'avoir essayée, y compris sur un iPhone dans Safari. Pour la
   production, le moment venu : un secret tiré au hasard pour chiffrer les clés de double vérification, une protection
   Cloudflare Access sur `/employee`, et le cinquième déclencheur planifié gratuit du compte pour la ronde.
1. Valider le portail sur la préproduction, puis autoriser la mise en production.
2. Poser le secret `ADMIN_PASSWORD` sur le Worker de préproduction (personne d'autre ne doit le connaître) : Cloudflare, Workers & Pages, `studioatlasrimouski-preprod`, Settings, Variables and Secrets, Add, type Secret, puis Deploy.
3. Immatriculation au Registraire des entreprises.
4. Annexe au contrat sur les renseignements personnels, à faire relire par un juriste.
5. Prospection par courriel ou par texto : rien n'est envoyé tant que le consentement n'est pas validé.
6. Courriels automatiques aux commerçants (nouvelle demande reçue) : service possiblement payant.
7. Dépôt GitHub public ou privé, et compte GitHub verrouillé pour un problème de facturation (à régler par le propriétaire).
8. Offre : trois forfaits d'abord, prix de rachat du site.
9. **Phase 2, à valider ou à trancher** (rien de tout cela n'a été décidé à votre place) :
   - Valider le nouveau site en préproduction, puis autoriser ou non sa mise en production.
   - **Rabais annuel et options** : le calculateur applique « 10 mois pour 12 » au forfait seulement ; les options restent au mois et
     leurs frais d'installation restent dus. C'est écrit sous le calculateur. À confirmer ou à corriger.
   - **Version anglaise payée à l'année** : calculée comme une option (50 % de plus, au mois). À confirmer.
   - **Sauvegardes « 30 jours »** : la page Sécurité (texte déjà approuvé) promet une restauration sur 30 jours. C'est vrai avec le
     forfait payant de Cloudflare Workers, et 7 jours avec le forfait gratuit. Le forfait du compte n'a pas pu être lu : à vérifier.
     La nouvelle page Engagements ne donne pas de nombre de jours.
   - **Comparaison « 95 $ chez une autre agence »** : retirée de la page Forfaits (chiffre d'un tiers, impossible à vérifier d'ici).
   - **« Nom de domaine compris »** : cinq pages par métier le laissaient entendre ; corrigé en « branchement de votre nom de domaine »,
     comme le dit la page Forfaits (le domaine se paie à part, ou 4 $ par mois).
   - **Exemple du forfait Essentiel**, et exemples Entreprise et Boutique : à refaire ou non.
   - **Vraies photos** : un photographe local pour les sites d'exemple, ou garder les images actuelles.
   - **Partenariats** : aucune commission ni programme n'est promis sur la page. À définir si vous en voulez un.
   - **Soutien** : la page Engagements dit « par texto et par courriel, pas de ligne téléphonique ». À confirmer.
   - **« Un courriel à chaque demande »** : la page Forfaits (texte déjà approuvé) le promet au commerçant, mais cette fonction
     n'est pas construite (phase « Avertir », en attente du choix du service d'envoi). Construire la fonction, ou corriger la phrase.
     Les nouveaux textes de la phase 2 disent seulement que la demande arrive dans le portail.

## Dépenses

Phase 1 du portail : **0 $**. Missions M01 à M08 : **0,00 $**. Missions M09 à M17 : **0,00 $** (polices sous licence libre
SIL OFL, aucune image achetée ni générée, aucun service activé). Aucun service payant activé, aucun essai gratuit, aucun moyen
de paiement saisi. La double vérification est calculée par le Worker ; la ronde d'Atlas Monitor utilise un déclencheur
planifié du forfait gratuit (quatre des cinq du compte sont maintenant pris, dont trois par les Workers de 1608).

## Phases suivantes, dans l'ordre proposé

| Phase | Contenu | Ce qui la bloque |
| --- | --- | --- |
| 2. Vendre | **Fait** : étapes, relances, notes et messages prêts (déjà là), temps de vente par commerce et sommaire « heures par client signé » (essai 55, schéma `0003_ventes.sql`). **Reste** : aucun envoi automatique | consentement pour les messages écrits |
| 3. Signer et facturer | contrat signé en ligne, factures Interac, rappels, clients à l'année | relecture du contrat ; immatriculation |
| 4. Accueillir un client | parcours d'entrée : domaine, contenu, photos envoyées depuis le portail | |
| 5. Avertir | courriel au commerçant à chaque demande reçue ; résumé mensuel | décision sur le service d'envoi |
| 6. Surveiller | **Commencé** (M03) : liens internes brisés. Restent : liens externes, images, formulaires, page d'état, alertes de sécurité | |
| 7. Équipe du studio | **Fait en préproduction** (M02) : comptes par employé, cinq droits, double vérification. La console reste à un seul mot de passe, celui du propriétaire | validation de la phase |
| 8. Confiance | durées de conservation, suppression de compte, registre des incidents, test d'intrusion par une firme | budget pour la firme |

## Critères pour dire « prêt à prendre des clients »

| Critère | Mesure | État |
| --- | --- | --- |
| Le portail est validé par le propriétaire sur un vrai cellulaire | parcours complet sans aide | à faire |
| Les essais passent | `essais/lancer.sh` sans échec | oui (portail 55, bureau 10, équipe 23, site public 7) |
| Une restauration de la base a été essayée | essai daté dans ce registre | oui, en préproduction |
| L'entreprise est immatriculée | numéro d'entreprise du Québec | à faire |
| Le contrat couvre les renseignements personnels | annexe relue par un juriste | à faire |
| Un incident a une marche à suivre | `docs/EXPLOITATION.md` | oui |
| Le temps de vente par client est mesuré | cinq premières ventes notées | à faire |

## Pour reprendre le travail

- Code du portail : `worker/portail.js`, `worker/acces.js`, `worker/console-portail.js`, `worker/demo.js`.
- Code du bureau de l'équipe : `worker/bureau.js` (adresses), `worker/equipe.js` (comptes, droits, double vérification),
  `worker/moniteur.js` (Atlas Monitor, dossiers), `worker/edition.js` (brouillons, versions), `employee.js`, `employee.css`.
- Site public (phase 2) : `outils/site.py` (toutes les pages et tous les prix), `atlas.css`, `atlas.js`, `outils/textes/` (textes approuvés),
  `sur-mesure/<slug>/` (les trois sites d'exemple), `worker/demo.js` (`handleVitrine`), `outils/captures.py` (photos des sites pour la galerie).
- Phase 3 (M18 à M22) : non autorisée, non commencée.
- Schéma : `donnees/`. Essais : `essais/`. Site public : `python3 outils/site.py`.
- Architecture et menaces : [ARCHITECTURE.md](ARCHITECTURE.md). Marches à suivre : [EXPLOITATION.md](EXPLOITATION.md).
- Rapport de phase et simulateur financier : deux documents privés du propriétaire dans Claude, « Projet Atlas : rapport de la phase 1 » et « Simulateur financier – Studio Atlas ».
