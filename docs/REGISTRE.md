# Registre de progression du projet Atlas

Ce registre dit où en est chaque partie de la plateforme, avec la preuve. Il est mis à jour à la fin
de chaque phase. Une chose n'est « vérifiée » que si un essai ou une commande le montre.

Dernière mise à jour : 30 décembre 2026, en fin de soirée (heure de Rimouski). **Le nouveau site est en production** depuis 21 h 59, les photos de Rimouski depuis 22 h 30 (demande nº 92), les mots clés et la preuve de Search Console depuis 22 h 40 (demande nº 93).

**En production depuis le 30 décembre 2026, 21 h 59 (31 décembre, 02 h 59 UTC).** Le propriétaire a répondu « Oui, mets en ligne » à la question
posée en clair (nouveau site, nouvelle console, prix de 30 $, 49 $ et 79 $). La demande de fusion nº 91 est fusionnée dans `main` (commit `3694741`),
version du Worker `f932ec01-b83b-4f64-8b8a-4979b94b2af4`. Vérifié ensuite dans Chrome sur studioatlasrimouski.ca : les pages publiques, la console et
l'entrée du portail répondent, les fichiers du dépôt ne sont pas servis, les anciens aperçus ne répondent plus. Aucun formulaire n'a été envoyé en
production. Pour revenir en arrière : annuler cette fusion dans `main` (la version d'avant est `ef3afefe-3655-4edd-91b7-e6f319c05402`).

**Photos de Rimouski, 30 décembre 2026, 21 h 51.** Le propriétaire a envoyé huit photos de la ville. Ses réponses : la maquette reste en haut de
l'accueil et de vraies photos s'ajoutent dans les pages ; ses huit photos viennent d'Internet, donc **elles ne sont pas mises en ligne** et ne sont
pas dans le dépôt. À leur place, quatre photos du même genre prises sur Wikimedia Commons, sous licence libre vérifiée sur la page de chacune,
recadrées, créditées sous l'image (auteur, licence, lien) : le centre-ville vu des airs à l'accueil, la promenade, le phare de Pointe-au-Père et un
coucher de soleil sur le fleuve dans « À propos ». Détail : `vues/CREDITS.txt`, liste `PHOTOS` dans `outils/site.py`. Un essai refuse une photo sans
crédit. Il a vu le résultat et a répondu « publish everything » à 22 h 27 : **les photos partent en production** par la demande de fusion nº 92
(rien d'autre ne change : ni le Worker, ni la base, ni les prix). Ses propres photos, prises au cellulaire, pourront les remplacer.
**Fait à 22 h 30** (31 décembre, 03 h 30 UTC) : commit `003b15c` de `main`, version du Worker `16c54614-5d1a-48b0-9537-b66be7a513ca`. Vérifié dans Chrome
sur studioatlasrimouski.ca : les pages publiques répondent, les cinq photos sont servies avec leur crédit, les fichiers du dépôt ne le sont pas.

**Google Search Console et mots clés, 30 décembre 2026, 22 h 31.** Demande du propriétaire : « make sure de publier sur google search console
tous les mots clés […] pour que notre site sorte premier ». Search Console ne reçoit pas de mots clés : Google les lit dans les pages. Deux choses
sont donc faites.

- **Search Console** : la propriété `https://studioatlasrimouski.ca/` est ajoutée dans le compte Google déjà ouvert dans son Chrome (celui qui
  contient underhyped.net). La preuve de propriété est la balise `google-site-verification` de l'accueil (`GOOGLE` dans `outils/site.py`, gardée par
  un essai) : l'enlever fait sortir le site de Search Console. Ensuite : validation, envoi de `sitemap.xml`, demande d'indexation de l'accueil.
  La validation par le DNS n'a pas été utilisée (la lecture des enregistrements DNS a été refusée par le mode automatique ; rien n'a été contourné).
- **Mots clés dans les pages** (ceux que les gens tapent n'y étaient pas, mot pour mot) : « Création de site web à Rimouski » dans le titre et la
  description de l'accueil, « studio de création de sites web » dans le texte de l'accueil, « conception de sites web » et « agence web » dans
  « À propos ». Pas de balise de mots clés (Google l'ignore), pas de texte caché, pas de répétition.
- **Fait le 30 décembre 2026 entre 22 h 40 et 22 h 55** : fusion nº 93 (commit `d136fbf` de `main`, version du Worker
  `6d4ad05e-1376-4157-84dc-d9687b34a341`) ; propriété **validée** par la balise ; `sitemap.xml` envoyé (« Opération effectuée », 16 pages
  découvertes) ; indexation demandée pour dix pages : l'accueil, Forfaits, Demande d'aperçu, À propos, Notre service et les cinq pages par métier.
- **Constat dans Search Console** : seul l'accueil était indexé. L'ancien site (en ligne jusqu'au 30 décembre) déclarait des adresses canoniques
  en `.html` (`/forfaits.html`), alors que le serveur redirige ces adresses vers la forme courte : Google classait donc Forfaits, À propos et les
  pages par métier comme « autre page avec balise canonique correcte », sans les indexer. Le nouveau site déclare la forme courte, comme le plan du
  site : c'est corrigé à la source, et la réindexation est demandée. À revoir dans Search Console dans une à deux semaines.
- **Aucune promesse de première position** : le site est neuf, Google met des jours ou des semaines à l'indexer, et le rang dépend aussi de ce
  que le studio n'a pas encore (fiche d'entreprise Google, liens d'autres sites d'ici, avis de clients).

**Comparaison des prix corrigée, 30 décembre 2026, 23 h.** Le propriétaire a montré deux annonces payées qui sortent à Rimouski pour
« création de site web » : une page autour de 500 $ (domaine et hébergement en sus) et des modèles à 790 $. L'accueil disait « Un site acheté :
1 500 $ à 5 000 $ » : le bas de la fourchette était trop haut. Il devient **500 $ à 5 000 $** (`MARCHE` dans `outils/argumentaire.py`), la tour de
l'image est refaite à cette hauteur (`outils/ville/vues.py`), et le texte dit ce qui s'ajoute (domaine, hébergement, changements). Le titre « Moins
cher qu'un site acheté » reste vrai pour la première année (459 $ contre 500 $ et plus) ; au-delà, un site payé une fois peut revenir moins cher.
Fait sur sa consigne du même soir : carte blanche, sans dépense, pendant qu'il dort.

**Ce qui attend que son ordinateur soit ouvert** (Chrome n'était plus joignable à 23 h 08, et la production n'est pas joignable d'ici) : la demande
d'aperçu d'essai sur le vrai site, la publication de lancement sur la page Facebook, la fiche d'entreprise Google. Les trois textes de la
publication sont prêts dans la conversation.

**Territoire et pages pour les recherches, 1er janvier 2027.** Décision du propriétaire : la spécialité est le Bas-Saint-Laurent, et le studio
sert tout le Québec, à distance ; tous les métiers sont possibles, y compris les systèmes de gestion faits en site web (sur mesure). Le nom reste
« Studio Atlas Rimouski » pour l'instant. Ajouté : six pages par métier (plombier, électricien, esthétique, clinique, gîte et auberge, déneigement et
paysagement) et cinq pages par lieu (Bas-Saint-Laurent, Mont-Joli, Matane, Rivière-du-Loup, Amqui), une colonne « Par ville » au bas de page, et la
date de révision visible sur chaque page. Volontairement peu de pages par ville : une page par village serait vue par Google comme des pages
satellites. Search Console, lu ce jour-là : une seule journée de données (4 affichages, position moyenne 30), accueil indexé, plan du site lu.

**Protection du code, 2 janvier 2027.** Le propriétaire ne veut pas que des concurrents copient son code. Constat : le dépôt GitHub est
public (aucune copie ni étoile à ce jour). Il a dit oui pour le rendre privé ; l'accès de cette session à GitHub ne permet pas de changer ce
réglage, donc **c'est à lui de le faire** dans les réglages du dépôt. À vérifier ensuite : que les mises en ligne automatiques de Cloudflare
marchent encore. Ce qui ne peut pas être caché : les pages publiques elles-mêmes (HTML, styles, script), que tout navigateur reçoit. Ce qui
reste privé une fois le dépôt fermé : le Worker, le portail, la console, le générateur, les essais et ce registre. Les robots des assistants
IA ne sont pas bloqués : le propriétaire veut que le site soit trouvé.

**Page « Systèmes de gestion », 2 janvier 2027.** `/systeme-gestion-sur-mesure` : ce qu'on peut bâtir (listes d'`argumentaire.py`), ce que
c'est (un site web privé, avec connexion) et ce que ce n'est pas (ni logiciel Windows, ni application à télécharger), prix sur soumission.
Search Console, 1er janvier : indexation demandée pour cinq des onze nouvelles pages (Bas-Saint-Laurent, Matane, Rivière-du-Loup, Mont-Joli,
Plombiers) ; Amqui et Électriciens non confirmées.

**Chemin d'une demande en production, regardé le 30 décembre 2026 sans rien envoyer.** La liaison d'envoi de courriel du Worker existe, le routage des
courriels du domaine est actif et l'adresse du studio est vérifiée : une demande d'aperçu doit donc arriver dans la console et dans la boîte du studio.
**Aucune vraie demande n'a encore été envoyée en production** (la table des messages était vide avant la mise en ligne) : le propriétaire doit en faire
une lui-même avant d'annoncer le studio.
Vérifié ce soir-là sur ce code : `essais/lancer.sh` (portail 55, bureau 10, équipe 23, site public 10, phase 3 23), `essais/vitrine-ecran.py` (235
vérifications à 390, 768 et 1440 points), `essais/phase3-film.py` (59), puis l'accueil et « À propos » ouverts en préproduction dans Chrome (photos
servies, aucune image cassée). Pas vérifié : un vrai iPhone, Safari, Firefox.

**Réponse du propriétaire aux quatre designs, 30 décembre 2026, 20 h 21** : « la rue est beau mais look beaucoup trop AI generated, la
carte est belle aussi mais on est dans le futur pas dans le passé, le facturier est moyen, une journée est beau mais same thing […] sinon
tu peux tout poster ». Lecture retenue : **« La carte » est la direction gardée, à refaire au présent**, et **la publication en
production est autorisée** une fois ce défaut corrigé.

- **La nouvelle direction : la maquette de Rimouski.** Une seule image porte l'identité : le vrai centre-ville en 3D blanche (3 124 bâtiments,
  rues et rive tirés d'OpenStreetMap, hauteurs estimées), rendu avec Cycles, de jour ou de nuit selon le vrai soleil à Rimouski. Le visiteur
  touche un bâtiment, écrit le nom de son commerce, et l'enseigne se pose dessus. Rien n'est dessiné ni généré par une IA d'images. Source et
  mode d'emploi : `outils/ville/`.
- La comparaison des prix est faite de trois tours à l'échelle dans la ville ; les forfaits, d'un bâtiment de plus en plus gros ; l'en-tête des
  autres pages, du plan de la rive ; le pied, de la ville la nuit. Polices : Radio Canada Big et Radio Canada (OFL).
- Le portail du commerçant et ses captures ont pris les mêmes couleurs. Les quatre maquettes refusées sont retirées du dépôt (elles restent dans
  l'historique, commit `fdd8325`).

**Directive du propriétaire du 30 décembre 2026 :**

- Le studio doit être **lancé bientôt**. Aucune date fixée, et **aucune publication en production n'est autorisée** pour l'instant.
- **Plusieurs designs du site public**, locaux et dignes de confiance : il choisit. Quatre pages d'accueil complètes sont prêtes
  (« La rue », « La carte », « Le facturier », « Une journée »), hors du site. Le site public de
  préproduction n'a pas changé : il attend le choix.
- **L'argumentaire** : moins cher et mieux suivi qu'un site acheté ou qu'une plateforme de boutique, tout ce qu'on sait bâtir (43
  éléments), et l'invitation à parler de son projet sans engagement. Le forfait à 30 $ est présenté comme une page simple. Aucun
  compétiteur n'est nommé (règle du propriétaire, toujours en vigueur).
- **Les aperçus de vrais commerces sont retirés** : les 11 aperçus de production sont **archivés** (réversible) le 30 décembre 2026 ;
  leurs liens ne répondent plus. Aucun n'avait été ouvert. La page sur mesure et les photos de Maison Clara sortent du dépôt
  (branches `phase3` et `preprod`) ; elles restent dans `main` et dans l'historique de Git, qui est public.
- **La console est refaite** (préproduction) : « Aujourd'hui » réunit dans une seule liste les demandes, les gens qui ont écrit, les
  remboursements et les relances ; les visites ont leur page (`/admin/visites`) ; les prospects sont rangés par étape ; menu au bas de
  l'écran sur cellulaire. Mêmes fonctions, mêmes adresses.

**Décisions du propriétaire du 22 décembre 2026, 23 h 19 :**

- Le retrait des commerces fictifs de la préproduction est **confirmé**.
- Ses 11 vrais prospects **ne sont pas copiés** en préproduction pour le moment : ils restent en production seulement.
- La nouvelle direction artistique sera définie **séparément, avec ChatGPT**.
- **L'apparence du site ne change plus** avant une référence visuelle précise et une nouvelle directive.
- La phase 4 reste suspendue. Toutes les fonctions sont conservées. Aucune dépense, aucune publication en production.

**Décisions du propriétaire du 22 décembre 2026, 18 h 12 :**

- **La validation visuelle de la phase 3 est refusée.** Le site public garde une apparence jugée générique et artificielle.
- **Aucune nouvelle refonte visuelle sans lui.** La direction artistique sera définie avec le propriétaire, de façon précise,
  avant de refaire le site public. Le site de préproduction reste tel quel d'ici là.
- **La phase 4 est suspendue.**
- **Plus aucun commerce fictif dans les interfaces de travail** (console, bureau, listes de prospects). Les données inventées
  restent dans l'environnement des essais automatiques (moteur et base locaux). Fait le jour même pour la préproduction.
- Les fonctions techniques des phases 1 à 3 sont conservées. Budget : 0 $. Aucune publication en production.

Phase 3 (missions M18 à M22 et corrections commerciales) livrée en préproduction le 22 décembre 2026.
Les phases 1 et 2 (M01 à M17) restent en préproduction : **aucune des trois phases n'est validée par le propriétaire**, et la
direction artistique de la phase 2 a été refusée, puis refaite en phase 3. Rien n'est en production depuis le 21 décembre.
La phase 4 n'est pas autorisée ; les missions M23 à M41 ne sont définies dans aucun document reçu.

## Les mots employés

| État | Ce que ça veut dire |
| --- | --- |
| En production | En ligne sur studioatlasrimouski.ca, vérifié |
| Préproduction | Fonctionne et est essayé ; attend la validation du propriétaire avant la production |
| Partiel | Une partie fonctionne ; ce qui manque est écrit |
| Reporté | Pas commencé ; la phase prévue est indiquée |
| Bloqué | Attend une décision, une dépense ou un tiers |

Rien dans la plateforme n'est simulé. Depuis la phase 3, il n'y a plus de page de démonstration ni de commerce inventé en public.

## Registre des 41 missions

Le plan d'origine compte 41 missions. Trois directives de phase ont été reçues ; elles définissent les missions M01 à M22.
**Aucune mission n'est validée par le propriétaire, et aucune n'est en production.**

| Missions | Phase | Sujet | État au 22 décembre 2026 |
| --- | --- | --- | --- |
| M01 à M08 | 1 | Atlas Employee, Atlas Console, Atlas Monitor | Préproduction, à valider. M06 partielle : une seule page sur mesure d'essai |
| M09, M10 | 2 | Accueil, forfaits et comparateur | Refaites en phase 3 ; **direction artistique refusée une deuxième fois** le 22 décembre 2026 ; en attente d'une direction définie avec le propriétaire |
| M11 à M14 | 2 | Salon Marée, Bistro du Havre, Garage Boréal, galerie | **Remplacées dans leur objectif commercial** par la directive de la phase 3 : retirées du public. Leur mécanisme (pages sur mesure, listes modifiables) est conservé |
| M15, M16 | 2 | Engagements, partenariats et relation client | Préproduction, à valider ; refaites dans la nouvelle identité |
| M17 | 2 | Performance et finition mobile | Préproduction ; revérifiée sur le nouveau site. Partielle : aucun vrai téléphone, ni Safari, ni Firefox |
| M18 à M22 | 3 | Atlas Client : portail, modifications autonomes, centre de demandes, garantie, intégration d'un client | Préproduction, à valider |
| M23 à M41 | 4 à 7 | Non définies dans les documents reçus (Atlas Billing, l'écran Atlas Live et les contrats y sont annoncés) | **Non commencées. Phase 4 suspendue par le propriétaire le 22 décembre 2026** |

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
Les deux ont été repassés après la phase 3, chacun sur une base neuve : 54 sur 54 et 57 sur 57. Le premier a trouvé une vraie
régression de la phase 3 (le lien « Demandes » faisait déborder la barre du bureau sur un cellulaire), corrigée depuis.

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

**La phase 2 a été livrée techniquement, mais le propriétaire n'a pas validé sa direction artistique.** La directive de la phase 3
(22 décembre 2026) a retiré les commerces fictifs du site public et remplacé l'objectif commercial des missions M11 à M14.
Le tableau garde l'histoire : ce qui a été fait en phase 2, et ce qu'il en reste. Rien n'est en production.

| Mission | Ce qui a été livré en phase 2 | État après la phase 3 |
| --- | --- | --- |
| M09 Page d'accueil | démonstration par texto sur un site d'exemple | **Refaite** : l'offre, le prix de départ et la demande d'aperçu au premier écran ; plus de démonstration sur un commerce fictif |
| M10 Forfaits et comparateur | cinq forfaits, comparateur, calculateur | **Refaite** : trois forfaits et le sur mesure, depuis `worker/forfaits.json` ; les calculs publiés sont recomptés par le générateur |
| M11 Salon Marée | site d'exemple et parcours d'essai | **Remplacée dans son objectif commercial** : retiré du site public ; l'adresse redirige vers `/notre-service` |
| M12 Bistro du Havre | site d'exemple et parcours d'essai | **Remplacée dans son objectif commercial** : retiré du site public ; l'adresse redirige |
| M13 Garage Boréal | site d'exemple et parcours d'essai | **Remplacée dans son objectif commercial** : retiré du site public ; l'adresse redirige |
| M14 Galerie | galerie des exemples | **Remplacée dans son objectif commercial** : remplacée par la demande d'aperçu personnalisé et par de vraies captures du portail |
| M15 Confiance et engagements | page Engagements | Gardée, refaite dans la nouvelle identité ; la garantie nomme aussi le portail |
| M16 Partenariats et relation client | `/apres-la-mise-en-ligne`, `/partenaires` | `/partenaires` gardée, hors de la navigation principale ; `/apres-la-mise-en-ligne` retirée (redirige), son contenu utile est dans `/notre-service` |
| M17 Performance et finition mobile | mesures, contrastes, zones tactiles | Revérifiée sur le nouveau site : 211 vérifications dans Chrome à 390, 768 et 1440 points |

Le mécanisme des pages sur mesure et de leurs listes modifiables (`{{lignes:…}}`), né pour les sites d'exemple, est conservé : il sert
maintenant aux commerçants, depuis leur portail (M19). Les sections ci-dessous décrivent la phase 2 telle qu'elle a été livrée ;
elles ne sont plus à jour pour le site public.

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

## Phase 3 (Atlas Client et corrections commerciales) : où en sont les missions

Directive du 22 décembre 2026. **Tout est en préproduction seulement, en attente de validation. Rien n'est en production,
0,00 $ dépensé, aucun courriel ni texto réel envoyé.**

| Travail | État | Preuve principale |
| --- | --- | --- |
| A. Commerces fictifs retirés du public | Préproduction | `essais/phase3.test.mjs` et `essais/vitrine.test.mjs` : aucune page ni plan du site ne les nomme, les anciennes adresses redirigent ; le générateur refuse d'en écrire un ; vérifié sur la préproduction déployée |
| B. Direction artistique et demande d'aperçu | **Direction artistique refusée par le propriétaire le 22 décembre 2026** (apparence jugée générique et artificielle) ; à refaire seulement après une direction définie ensemble. La demande d'aperçu fonctionne | identité « Rouge phare » (noir, blanc, rouge signal, Archivo) ; `essais/vitrine-ecran.py` : 211 vérifications ; la demande arrive dans « Prospects » avec ses détails (essai local et préproduction) |
| C. Nouveaux forfaits | Préproduction, **prix à valider** | une seule source (`worker/forfaits.json`) pour le site, le portail, la console et le bureau ; essai « forfaits » |
| M18 Portail reconstruit | Préproduction | accueil : le vrai site, son état, forfait, modifications restantes, actions attendues ; code à 8 chiffres, clés d'accès, mot de passe, isolation et historique conservés (55 essais du portail toujours verts) |
| M19 Modifications autonomes | Préproduction | horaire et horaires spéciaux, prix, annonce, photos, coordonnées ; aperçu, confirmation, résultat public, annulation ; pages sur mesure (textes, listes, image) ; accès des employés gérés par le commerçant |
| M20 Centre de demandes | Préproduction | dossier, conversation, photos (réduites, privées, vérifiées par le serveur), accusés de lecture liés à un événement réel ; console et bureau (portée par employé) |
| M21 Compteurs et garantie | Préproduction | échéance du serveur, quatre niveaux, tri par urgence, compteurs ; attente encadrée ; saisie manuelle avec heure de réception ; quotas ; hors forfait avec accord ; registre des remboursements |
| M22 Intégration d'un client | Préproduction | « Mise en route » reprenable dans le portail, approbation de l'aperçu, éléments manquants dans la fiche, « Inscrire comme client » ; aucun contrat, paiement, domaine ni DNS |
| Console réorganisée | Préproduction | Voix retirée (fichier et routes) ; Prospects, Clients, Demandes, Remboursements, Journal ; sélecteur de trois applications qui existent |
| Atlas Live | **Source de données seulement** | `/admin/api/atlas-live` ; l'écran et son accès en lecture seule sont prévus aux phases 5 et 6 |
| Correctifs techniques | Préproduction, **secrets à poser par le propriétaire** | voir « Correctifs du rapport M01 à M17 » plus bas |

### Vérifications de la phase 3

- `essais/lancer.sh`, base neuve, tout vert : sécurité, **55** essais du portail, **10** du bureau, **23** de l'équipe, **10** du site public,
  **22** de la phase 3 (`essais/phase3.test.mjs` : isolation entre deux commerces, demande expirée, remboursement, quotas, attentes,
  hors forfait, pièces jointes, saisie manuelle, site ordinaire et page sur mesure, équipe du commerçant, mise en route, bureau).
- `essais/vitrine-ecran.py` : **211** vérifications dans Chrome sur le site public.
- `essais/phase3-film.py` : **59** vérifications dans Chrome, la démonstration complète de la directive avec quatre personnes
  (prospect, propriétaire, commerçante, employée), filmée (24 scènes, 4 minutes) et photographiée (47 captures).
- `essais/bureau-ecran.py` (54) et `essais/equipe-ecran.py` (57) : repassés, voir la phase 1.
- `essais/suivi-vivant.py` : attente réelle de 65 secondes dans Chrome ; le compte à rebours avance seul (48 h 00, puis 47 h 59) et la
  liste du studio montre seule une demande arrivée entre-temps.
- **Préproduction déployée** (schéma `0006` appliqué, version du 22 décembre 2026, 21 h 27 UTC), dans le Chrome du propriétaire :
  pages publiques, redirections, fichiers statiques et leurs en-têtes, fichiers internes fermés ; une demande d'aperçu gardée sans
  courriel et retrouvée dans « Prospects » ; avec un accès d'essai au portail : une modification préparée, invisible en public,
  puis confirmée et visible ; une demande avec photo, son dossier, la pièce jointe privée, l'accusé de lecture, l'attente refusée
  sans question, la reprise à 48 heures, la fermeture refusée sans texte ; les trois demandes d'avant la phase 3 reprises comme dossiers.
- **Reprise du 22 décembre 2026, 23 h 30 à 23 h 55**, après les dernières modifications (phrase du bandeau du bureau, documents) :
  `essais/lancer.sh` vert **12 fois de suite** (sécurité, 55, 10, 23, 10, 22), puis à l'écran `bureau-ecran.py` 54, `equipe-ecran.py` 57,
  `vitrine-ecran.py` 211, `phase3-film.py` 59 et `suivi-vivant.py`. Avant cela, **3 passes sur 9 avaient chacune un essai du portail
  raté**, jamais le même : deux caprices du moteur local des essais, absents de Cloudflare. Sa limite d'envois repart à zéro à
  chaque minute d'horloge (une série de 7 envois à cheval sur la minute ne voit pas de refus), et il perd parfois sa connexion
  interne quand un envoi de 3 Mo est refusé avant la fin (wrangler ne refait seul que les lectures). Corrigé dans
  `essais/portail.test.mjs` seulement : la série attend le début de la minute, et l'échange coupé est refait une fois. Le code du
  site n'a pas changé.
- **Ce qui n'a pas été fait** : aucun essai sur un vrai téléphone, ni dans Safari ou Firefox (Chrome simule un cellulaire) ; le bureau
  des employés et l'envoi d'une photo par le sélecteur de fichiers n'ont pas été essayés sur la préproduction déployée (seulement sur le
  moteur local, qui est le même moteur) ; **aucune revue indépendante** : ce sont les vérifications de celui qui a écrit le code.

### Correctifs du rapport M01 à M17

| Constat | Ce qui a été fait | Ce qui reste |
| --- | --- | --- |
| Un seul secret pour tout | `CLE_SESSIONS`, `CLE_CODES`, `CLE_TOTP` dans le code, avec repli sur l'ancien | **les trois secrets sont à poser par le propriétaire** (EXPLOITATION.md) ; rien n'a été touché en production |
| Envoi réel possible en préproduction | la liaison d'envoi est retirée de la préproduction, et un garde-fou dans le code (`worker/courriel.js`) | rien |
| Pièces jointes | préfixe privé du KV, servies après vérification de la session et du dossier, images reconnues à leurs octets | pas d'analyse antivirus (aucun service gratuit branché) |
| Signal de présence | un signal par minute au lieu de quatre | rien |
| Requêtes inutiles | polices, styles, scripts, captures et icône servis sans passer par le Worker (`run_worker_first`, `_headers`) | les pages et les photos passent encore par le Worker |
| Anciennes images perdues | une photo retirée d'un site reste dans le KV | pas de ménage automatique des photos orphelines |
| Promesse de sauvegarde | textes publics vérifiés : 7 jours, comme le forfait gratuit ; ce registre disait 30 jours, corrigé | rien |
| Sauvegarde indépendante | `outils/sauvegarde.sh` (base et photos hors de Cloudflare), essayé sur une base locale | **jamais lancé sur la production** : à faire par le propriétaire |
| Registre périmé | lignes « Environnements » et « Sauvegardes » corrigées | la base de production n'a pas été relue pendant la phase 3 |
| Dépôt public | risques écrits dans ARCHITECTURE.md | décision du propriétaire |

### Limites connues de la phase 3

- **Aucune vraie photographie.** Le site public n'en montre aucune : seulement de vraies captures du portail. Aucune photo
  autorisée n'était disponible, et aucune image n'a été générée ni achetée.
- **Les aperçus privés des prospects utilisent encore la banque d'images générées par ordinateur** (c'est écrit sur l'aperçu).
- **Aucune notification externe** : le commerçant voit les réponses dans son portail seulement. Le studio, lui, reçoit un courriel
  à chaque demande, en production seulement (adresse vérifiée du studio).
- **La garantie, telle que codée, est plus stricte que les conditions publiées**, en faveur du commerçant : seule une première
  attente posée dans les 24 heures fait repartir les 48 heures. À confirmer, ou à écrire dans les conditions.
- **Les demandes reçues par texto dépendent d'une saisie honnête** de l'heure de réception. Chaque saisie est signée et datée.
- **Un commerce en ligne sans domaine** garde son portail sous l'adresse de son aperçu.
- **La console garde son habillage de la phase 1** (bleu nuit, serif) ; le site public et le portail ont la nouvelle identité.
- **Atlas Billing n'existe pas.** La fiche client, le forfait souhaité, le courriel de facturation, les minutes par dossier, les
  prix acceptés et le registre des remboursements sont prêts à lui servir de données.

Choix de conception (à tenir d'un bout à l'autre) :

- **Forfaits** : une seule source, `worker/forfaits.json`, lue par `outils/site.py` et par `worker/forfaits.js`. Le forfait d'un site
  est dans ses données (`forfait`, et `quota` s'il a été convenu autrement). Les minutes visées n'apparaissent jamais en public.
- **Dossiers** : la table `changements` reste (rien n'est supprimé) et devient le dossier d'une demande. `statut` garde ses trois valeurs
  (`recue`, `faite`, `refusee`) ; `etat` précise un dossier ouvert (`recue`, `traitement`, `attente`). Conversation dans `dossier_messages`
  (accusé de lecture = colonne `lu`, posée quand l'autre côté ouvre le dossier), pièces jointes dans `dossier_pieces` (octets dans le
  stockage des photos sous `envois/<site>/…`, préfixe que `/img` refuse), historique dans `dossiers_journal`.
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
- **Console** : Accueil, Prospects, Clients, Demandes, Remboursements, Équipe, Journal ; sélecteur d'applications ; Voix retiré.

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
| Worker de production | `studioatlasrimouski` | en ligne ; version `6d4ad05e-1376-4157-84dc-d9687b34a341`, déployée le 31 décembre 2026 à 03 h 40 UTC par la fusion de la demande nº 93 (commit `d136fbf` de `main`) : mots clés et preuve de Search Console. Avant : `16c54614-5d1a-48b0-9537-b66be7a513ca` (demande nº 92, 03 h 30 UTC : les photos de Rimouski), `f932ec01-b83b-4f64-8b8a-4979b94b2af4` (demande nº 91, 02 h 59 UTC : phases 1 à 3, maquette de Rimouski, nouvelle console), et `ef3afefe-3655-4edd-91b7-e6f319c05402` (22 décembre). Aucun déclencheur planifié |
| Base de production | D1 `atlas-admin` | schémas `0001` à `0006` appliqués (`0005` et `0006` le 30 décembre 2026 en soirée ; signet D1 d'avant : `00000101-00000000-00005152-b2a6c7fba75649ba2eca904160f4a636`) ; tables et colonnes identiques à la préproduction ; 11 aperçus de vrais commerces, **archivés le 30 décembre 2026** à la demande du propriétaire (copie gardée hors du dépôt ; signet D1 d'avant : `000000f8-00000000-00005151-250a36010bcc007d2ebcaa8baf4068e7`) ; aucun commerce inventé, aucun client, aucun message |
| Worker de préproduction | `studioatlasrimouski-preprod` | déployé par la branche `preprod` ; déclencheur planifié `*/2 * * * *` (ronde d'Atlas Monitor) ; **aucune liaison d'envoi de courriel** depuis la phase 3 |
| Base de préproduction | D1 `atlas-preprod` | schémas jusqu'à `0006_phase3.sql`. **Aucun commerce** depuis le 22 décembre 2026 (23 h 20 UTC) : ses 22 commerces inventés et tout ce qui s'y rattachait (dossiers, demandes, journal, compte d'essai) ont été retirés. Restent le compte d'essai du propriétaire et sa clé d'accès, sans commerce. Retour en arrière possible 7 jours par l'historique de D1, signet `0000020c-00000000-00005149-6b7c76dce6793b974b960ebe29d4b164` |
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
| Historique de la base (D1 Time Travel) | actif par défaut ; **7 jours** sur le forfait gratuit (30 sur le forfait payant, que le compte n'a pas, à ce qu'on a pu lire) |
| Essai de restauration | fait le 21 décembre 2026 sur la base de préproduction : 1 commerce et 2 demandes effacés, puis retrouvés par Time Travel en 3 secondes. Pas refait sur la base de production : ce serait une vraie restauration |
| Code | GitHub ; chaque version déployée est une fusion datée |
| Photos | KV, sans historique. Depuis la phase 3, une photo retirée d'un site reste dans le KV |
| Copie hors de Cloudflare | `outils/sauvegarde.sh` : base en SQL et photos, sur le poste du propriétaire. Essayé sur une base locale ; **jamais lancé sur la production** |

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

**Phase 3, à valider ou à trancher** (rien de tout cela n'a été décidé à votre place) :

1. **La direction artistique du site public** : la maquette de Rimouski est en ligne depuis le 30 décembre 2026. Il a choisi de la
   garder en haut de l'accueil (« Photos et maquette ») ; il n'a pas encore dit ce qu'il en pense dans ses mots.
2. **Les nouveaux forfaits et leurs prix** : Essentiel 30 $ et 99 $, Professionnel 49 $ et 149 $, Signature 79 $ et 199 $, Sur mesure
   sur soumission ; inclusions et nombre de modifications par mois (2, 3, 4). Les prix par mois (30 $, 49 $, 79 $) sont en ligne
   avec son accord du 30 décembre 2026 ; les frais de création et les inclusions n'ont pas été nommés dans la question.
3. **Le tarif hors forfait** : 15 $ par tranche de 30 minutes. C'est une proposition, affichée au commerçant dans son portail.
4. **Les objectifs internes** : 10 minutes par modification (Essentiel, Professionnel), 15 (Signature). Jamais publics.
5. **« Création offerte si vous gardez l'aperçu qu'on a préparé »** : reprise des règles existantes, pour l'Essentiel seulement.
   Comme tout client passe maintenant par un aperçu, presque tous les clients Essentiel l'auront : 99 $ de moins par client.
6. **Paiement annuel** : 10 mois payés pour 12, création offerte. Effet sur la première année : 159 $ de moins (Essentiel),
   247 $ (Professionnel), 357 $ (Signature).
7. **La règle de l'attente**, plus stricte que les conditions publiées (voir « Limites connues de la phase 3 ») : la garder
   telle quelle, ou l'écrire dans les conditions.
8. **« On répond en un jour ouvrable »**, écrit sur le site public (demande d'aperçu, soutien) : c'est un engagement à tenir.
9. **Les anciens aperçus au forfait « Professionnel » de l'ancienne grille** afficheraient 49 $ au lieu de 60 $ le jour d'une mise
   en production. Aucun contrat existant n'a été modifié. Sans effet aujourd'hui : les 11 aperçus sont archivés.
10. **Les trois secrets** `CLE_SESSIONS`, `CLE_CODES`, `CLE_TOTP` : à poser dans Cloudflare (préproduction, puis production).
11. **Une première sauvegarde indépendante de la production** avec `outils/sauvegarde.sh`.
12. **Le dépôt GitHub public**, dont l'historique contient une page préparée pour un vrai prospect (Maison Clara) et les objectifs
    internes : le rendre privé, ou retirer ce qui ne doit pas être lu. Compte GitHub verrouillé : à régler.
13. **Notifications au commerçant** (courriel ou texto à chaque réponse) : il faut choisir un service d'envoi, possiblement payant.
14. **Remplacer les photos de Rimouski par les siennes**, s'il en prend (celles de Wikimedia Commons sont en production, avec leur crédit).
    Le sort de la banque d'images générées des aperçus privés reste à décider.

Réglé le 30 décembre 2026 : la **mise en production des phases 1 à 3** (ancien point 15), faite à 21 h 59 sur son « Oui, mets en ligne ». En
production, Atlas Monitor reste éteint (aucun déclencheur planifié) et aucun employé n'existe.

## Dépenses

Phase 1 du portail : **0 $**. Missions M01 à M08 : **0,00 $**. Missions M09 à M17 : **0,00 $**. Phase 3 (M18 à M22 et corrections) :
**0,00 $** (police Archivo sous licence libre SIL OFL, aucune image achetée ni générée, aucun service activé, aucun crédit de
synthèse vocale utilisé). Aucun service payant activé, aucun essai gratuit, aucun moyen de paiement saisi, aucun domaine acheté,
aucune transaction. Quatre des cinq déclencheurs planifiés gratuits du compte sont pris, dont trois par les Workers de 1608.

## Chantiers suivants (ancien ordre, d'avant Project Atlas Reconstruction)

Les numéros ci-dessous sont ceux du premier plan interne, pas ceux des phases de la reconstruction : celles-ci sont définies par les
directives du propriétaire, et la phase 4 n'a pas été reçue. Le tableau reste utile pour voir ce qui manque.

| Phase | Contenu | Ce qui la bloque |
| --- | --- | --- |
| 2. Vendre | **Fait** : étapes, relances, notes et messages prêts (déjà là), temps de vente par commerce et sommaire « heures par client signé » (essai 55, schéma `0003_ventes.sql`). **Reste** : aucun envoi automatique | consentement pour les messages écrits |
| 3. Signer et facturer | contrat signé en ligne, factures Interac, rappels, clients à l'année | relecture du contrat ; immatriculation |
| 4. Accueillir un client | **Fait en préproduction** (M22) : mise en route reprenable, logo, préférences, domaine souhaité, forfait, approbation de l'aperçu, fiche client. Rien d'automatique : ni contrat, ni paiement, ni domaine | validation de la phase 3 |
| 5. Avertir | **Dans le portail seulement** (pastilles, « À faire », accusés de lecture). Restent : courriel ou texto au commerçant, résumé mensuel | décision sur le service d'envoi |
| 6. Surveiller | **Commencé** (M03) : liens internes brisés. Restent : liens externes, images, formulaires, page d'état, alertes de sécurité | |
| 7. Équipe du studio | **Fait en préproduction** (M02) : comptes par employé, cinq droits, double vérification. La console reste à un seul mot de passe, celui du propriétaire | validation de la phase |
| 8. Confiance | durées de conservation, suppression de compte, registre des incidents, test d'intrusion par une firme | budget pour la firme |

## Critères pour dire « prêt à prendre des clients »

| Critère | Mesure | État |
| --- | --- | --- |
| Le portail est validé par le propriétaire sur un vrai cellulaire | parcours complet sans aide | à faire |
| Les essais passent | `essais/lancer.sh` sans échec | oui (portail 55, bureau 10, équipe 23, site public 10, phase 3 : 22) |
| Une restauration de la base a été essayée | essai daté dans ce registre | oui, en préproduction |
| L'entreprise est immatriculée | numéro d'entreprise du Québec | à faire |
| Le contrat couvre les renseignements personnels | annexe relue par un juriste | à faire |
| Un incident a une marche à suivre | `docs/EXPLOITATION.md` | oui |
| Le temps de vente par client est mesuré | cinq premières ventes notées | à faire |

## Pour reprendre le travail

- **Branches** : `main` = production (inchangée) ; `preprod` = préproduction déployée (phases 1 à 3) ; `phase3` = la même chose.
- **Forfaits et règles** : `worker/forfaits.json` (une seule source), `worker/forfaits.js`.
- **Portail** : `worker/portail.js` (accès, sections, historique), `worker/client-pages.js` (accueil, confirmation, photos, pages sur
  mesure, demandes, équipe, mise en route), `worker/acces.js`, `client.css`, `client.js`.
- **Demandes** : `worker/dossiers.js` (toute la logique), `worker/studio-dossiers.js` (fiche et liste, console et bureau),
  `worker/console-demandes.js` (console : demandes, remboursements, journal, relation commerciale, Atlas Live), `suivi.css`, `suivi.js`.
- **Bureau de l'équipe** : `worker/bureau.js`, `worker/equipe.js`, `worker/moniteur.js`, `worker/edition.js`, `employee.js`, `employee.css`.
- **Site public** : `outils/site.py` (toutes les pages), `outils/textes/`, `atlas.css`, `atlas.js`, `captures/`.
- **Courriel et secrets** : `worker/courriel.js`. **Statiques sans Worker** : `wrangler.jsonc` (`run_worker_first`) et `_headers`.
- **Schéma** : `donnees/` (0001 à 0006). **Essais** : `essais/lancer.sh` ; à l'écran : `essais/vitrine-ecran.py`, `essais/bureau-ecran.py`,
  `essais/equipe-ecran.py` (chacun sur une base neuve), `essais/phase3-film.py` (démonstration filmée) et `essais/portail-captures.py`
  (captures du site public). Ces deux derniers demandent le moteur local en HTTPS : la marche à suivre est en tête de `essais/phase3_lib.py`.
- Architecture et menaces : [ARCHITECTURE.md](ARCHITECTURE.md). Marches à suivre : [EXPLOITATION.md](EXPLOITATION.md).
- Comptes rendus : documents privés du propriétaire dans Claude (rapport de transfert M01 à M17, rapport de la phase 3).
