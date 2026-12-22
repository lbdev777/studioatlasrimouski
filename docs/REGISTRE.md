# Registre de progression du projet Atlas

Ce registre dit où en est chaque partie de la plateforme, avec la preuve. Il est mis à jour à la fin
de chaque phase. Une chose n'est « vérifiée » que si un essai ou une commande le montre.

Dernière mise à jour : 21 décembre 2026, mission M01 (bureau des employés) en préproduction.

## Les mots employés

| État | Ce que ça veut dire |
| --- | --- |
| En production | En ligne sur studioatlasrimouski.ca, vérifié |
| Préproduction | Fonctionne et est essayé ; attend la validation du propriétaire avant la production |
| Partiel | Une partie fonctionne ; ce qui manque est écrit |
| Reporté | Pas commencé ; la phase prévue est indiquée |
| Bloqué | Attend une décision, une dépense ou un tiers |

Rien dans la plateforme n'est simulé : la seule page de démonstration le dit elle-même à l'écran.

## Mission M01 : le bureau des employés (`/employee`)

Deuxième directive du propriétaire (« Phase 01 : Atlas Employee, Console et Monitor »), huit missions M01 à M08,
une à la fois. **M01 est en préproduction seulement, en attente de sa validation. Rien n'est en production.**

| Demandé | État | Preuve |
| --- | --- | --- |
| Vraie route `/employee`, accès protégé | Fait | essais du bureau 1 et 2 ; sans session : renvoi à la connexion, données et aperçus refusés (401) |
| Sites en fenêtres avec un aperçu réel et dynamique | Fait | chaque fenêtre charge le vrai site (`/employee/apercu/<id>`) ; écran : vérification « vrai site, cadre isolé » |
| Nom, domaine, état, dernière actualisation, accès consulter et modifier | Fait | écran |
| Logo ou favicon | Partiel | aucun site n'a de logo public ni de favicon propre aujourd'hui : pastille à l'initiale, aux couleurs du site |
| Interventions en attente | Fait | demandes de changement du portail (table `changements`), avec le temps qui reste sur 48 heures |
| Alertes techniques | Partiel | une seule alerte réelle : l'aperçu qui ne s'affiche pas. La surveillance des liens est la mission M03 |
| Clic pour agrandir, retour facile | Fait | écran : Entrée, Échap, bouton Bureau, bouton Précédent du navigateur, adresse `#site-…` |
| Recherche instantanée | Fait | écran : sans accents ni majuscules ; 20 à 30 ms par frappe avec 500 sites |
| Filtres par état et par type de commerce | Fait | écran |
| Filtre par employé | **Pas fait** | il n'existe encore ni employé ni site assigné : c'est la mission M02. Aucun bouton factice n'a été mis |
| Taille réglable, grille adaptative | Fait | écran ; la taille est gardée par appareil |
| Clients actifs, prospects, suspendus bien séparés | Fait | trois groupes, trois marques ; aucun client actif : le groupe le dit |
| Clavier et souris | Fait | écran : `/`, flèches, Entrée, Échap, R ; un seul point de tabulation dans la grille |
| Un site modifié actualise son aperçu | Fait | essai du bureau « suivi » ; écran : l'aperçu se recharge sans recharger la page |
| 5, 20, 100, 500 sites | Fait | 500 sites générés sur le poste : 12 cadres au repos, jamais plus de 44 pendant un défilement complet |
| Ordinateur et cellulaire | Fait pour Chrome | écran à 1440 et à 390 points sur le poste ; préproduction ouverte dans le Chrome du propriétaire (Windows). **Pas encore essayé sur un vrai iPhone ni dans Safari** |
| Aucune dépense | Fait | 0,00 $ |

Essais : `essais/bureau.test.mjs` (10 essais, contre le moteur local) et `essais/bureau-ecran.py` (52 vérifications dans
un vrai Chrome). Les 55 essais du portail passent toujours.

Données d'essai : 18 commerces **inventés** dans la base de préproduction (`essais/commerces-essai.mjs`), marqués « Essai »
sur chaque fenêtre, avec un bandeau en haut du bureau. Aucun prospect réel n'a été touché ni présenté comme client.

Ce qui reste hors de M01, volontairement : comptes d'employés, double vérification et permissions (M02) ; surveillance
(M03) ; interventions (M04) ; éditeur visuel (M05) ; sur mesure (M06) ; historique (M07) ; quarts (M08).
En production plus tard, `/employee` aura besoin de sa propre application Cloudflare Access, comme `/admin`.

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
| Base de production | D1 `atlas-admin` | schéma `0001` ; `0002_portail.sql` **pas appliqué** |
| Worker de préproduction | `studioatlasrimouski-preprod` | déployé par la branche `preprod` |
| Base de préproduction | D1 `atlas-preprod` | schémas `0001` et `0002`, données inventées |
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

1. Valider le portail sur la préproduction, puis autoriser la mise en production.
2. Poser le secret `ADMIN_PASSWORD` sur le Worker de préproduction (personne d'autre ne doit le connaître) : Cloudflare, Workers & Pages, `studioatlasrimouski-preprod`, Settings, Variables and Secrets, Add, type Secret, puis Deploy.
3. Immatriculation au Registraire des entreprises.
4. Annexe au contrat sur les renseignements personnels, à faire relire par un juriste.
5. Prospection par courriel ou par texto : rien n'est envoyé tant que le consentement n'est pas validé.
6. Courriels automatiques aux commerçants (nouvelle demande reçue) : service possiblement payant.
7. Dépôt GitHub public ou privé, et compte GitHub verrouillé pour un problème de facturation (à régler par le propriétaire).
8. Offre : trois forfaits d'abord, prix de rachat du site.

## Dépenses

Phase 1 : **0 $**. Mission M01 : **0,00 $**. Aucun service payant activé, aucun essai gratuit, aucun moyen de paiement saisi.

## Phases suivantes, dans l'ordre proposé

| Phase | Contenu | Ce qui la bloque |
| --- | --- | --- |
| 2. Vendre | **Fait** : étapes, relances, notes et messages prêts (déjà là), temps de vente par commerce et sommaire « heures par client signé » (essai 55, schéma `0003_ventes.sql`). **Reste** : aucun envoi automatique | consentement pour les messages écrits |
| 3. Signer et facturer | contrat signé en ligne, factures Interac, rappels, clients à l'année | relecture du contrat ; immatriculation |
| 4. Accueillir un client | parcours d'entrée : domaine, contenu, photos envoyées depuis le portail | |
| 5. Avertir | courriel au commerçant à chaque demande reçue ; résumé mensuel | décision sur le service d'envoi |
| 6. Surveiller | état des sites, alertes, page d'état, alertes de sécurité | |
| 7. Équipe du studio | comptes par employé, rôles, double vérification | utile dès la première embauche |
| 8. Confiance | durées de conservation, suppression de compte, registre des incidents, test d'intrusion par une firme | budget pour la firme |

## Critères pour dire « prêt à prendre des clients »

| Critère | Mesure | État |
| --- | --- | --- |
| Le portail est validé par le propriétaire sur un vrai cellulaire | parcours complet sans aide | à faire |
| Les essais passent | `essais/lancer.sh` sans échec | oui, 55 essais |
| Une restauration de la base a été essayée | essai daté dans ce registre | oui, en préproduction |
| L'entreprise est immatriculée | numéro d'entreprise du Québec | à faire |
| Le contrat couvre les renseignements personnels | annexe relue par un juriste | à faire |
| Un incident a une marche à suivre | `docs/EXPLOITATION.md` | oui |
| Le temps de vente par client est mesuré | cinq premières ventes notées | à faire |

## Pour reprendre le travail

- Code du portail : `worker/portail.js`, `worker/acces.js`, `worker/console-portail.js`, `worker/demo.js`.
- Schéma : `donnees/`. Essais : `essais/`. Site public : `python3 outils/site.py`.
- Architecture et menaces : [ARCHITECTURE.md](ARCHITECTURE.md). Marches à suivre : [EXPLOITATION.md](EXPLOITATION.md).
- Rapport de phase et simulateur financier : deux documents privés du propriétaire dans Claude, « Projet Atlas : rapport de la phase 1 » et « Simulateur financier – Studio Atlas ».
