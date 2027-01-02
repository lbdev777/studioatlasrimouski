# Architecture de la plateforme Atlas

État au 21 décembre 2026. Ce document décrit ce qui existe dans le code, pas ce qui est prévu.
Ce qui est prévu est dans [REGISTRE.md](REGISTRE.md).

## En une page

Un seul Worker Cloudflare (`worker/index.js`) répond à tout. Il n'y a ni serveur à entretenir,
ni dépendance npm dans le code qui tourne en ligne.

| Module | Adresse | Fichiers | État |
| --- | --- | --- | --- |
| Atlas Web (site du studio) | `/` | fichiers HTML produits par `outils/site.py` | En production |
| Moteur de sites clients | domaine du client, `/apercu/<nom>` | `worker/sites.js`, `worker/photos.js` | En production |
| Atlas Console (studio) | `/admin` | `worker/admin.js`, `worker/sites.js`, `worker/console-portail.js`, `worker/console-demandes.js` | En production dans sa version d'avant la phase 1 ; la console réorganisée (Prospects, Clients, Demandes, Remboursements, Journal) est en préproduction |
| Atlas Client (portail des commerçants) | adresse du site + `/admin` (et `/client`) | `worker/portail.js`, `worker/client-pages.js`, `worker/acces.js`, `client.js`, `client.css` | Préproduction, à valider (reconstruit en phase 3) |
| Centre de demandes | `/admin/demandes`, `/employee/demandes`, portail « Studio Atlas » | `worker/dossiers.js`, `worker/studio-dossiers.js`, `suivi.css`, `suivi.js` | Préproduction, à valider |
| Forfaits et règles | (pas d'adresse) | `worker/forfaits.json`, `worker/forfaits.js` | Source unique du site public, du portail, de la console et du bureau |
| Atlas Employee (bureau de l'équipe) | `/employee` | `worker/bureau.js`, `worker/equipe.js`, `worker/edition.js`, `employee.js`, `employee.css` | Préproduction, à valider |
| Atlas Monitor (surveillance) | ronde planifiée, pas d'adresse | `worker/moniteur.js` | Préproduction, à valider ; un seul contrôle (liens internes) |

Les autres modules de la directive (facturation, contrats, rapports, écran Atlas Live) n'existent pas encore. La démonstration
publique de la phase 2 (`worker/demo.js`, `/exemples`, `/demo`) a été retirée en phase 3 : ses adresses redirigent vers `/notre-service`.

```
navigateur ──> Cloudflare (TLS 1.2+, pare-feu, Access devant /admin)
                 └─> Worker « studioatlasrimouski »
                       ├─ fichiers statiques (ASSETS) : site du studio, client.js, client.css
                       ├─ D1 (DB)      : sites, demandes, comptes, sessions, clés, journal, versions
                       ├─ KV (IMAGES)  : photos et leurs versions réduites
                       ├─ Images (IMG) : réduction des photos, une fois par photo et par largeur
                       ├─ EMAIL        : courriels vers la boîte du studio seulement (production ; aucune liaison en préproduction)
                       └─ LIMITE       : 5 envois par minute par connexion et par formulaire
```

## Ordre des routes

`worker/index.js` décide dans cet ordre :

1. Limite d'envoi sur les formulaires publics (`FORMULAIRES`), avant tout le reste.
2. `/img/…` : photos.
3. Hôte qui n'est pas celui du studio : c'est le domaine d'un client, servi par `handleClientDomain`
   (seulement les sites au statut `enligne`). L'adresse `*.workers.dev` de production est fermée.
4. `/admin` : console du studio (sur nos hôtes seulement).
5. Portail d'un commerce : à l'adresse de son site, `sondomaine.ca/admin`, ou `/apercu/<slug>/admin` tant qu'il n'a pas de domaine
   (`portailDuSite` dans `worker/portail.js`). Ce sont les pages de `/client`, limitées à ce site ; `/client` reste l'entrée
   commune, utile à une personne qui a plusieurs commerces.
6. `/employee` : bureau des employés (sur nos hôtes seulement), `worker/bureau.js`.
7. Le reste : pages HTML, avec les en-têtes de sécurité.

Les fichiers purement statiques (polices, feuilles de style, scripts, captures, icône) ne passent plus par le Worker :
`run_worker_first` de `wrangler.jsonc` les en exclut, et leurs en-têtes viennent du fichier `_headers`. Ils ne comptent donc
pas dans les 100 000 requêtes par jour du forfait gratuit. Tout le reste (pages, `/img`, `/sur-mesure`, portail) passe d'abord par le Worker.

Une clé d'accès est liée à l'hôte où elle a été créée : celle d'un domaine ne sert sur aucun autre, et un commerce qui
reçoit son domaine après coup a besoin d'un nouveau code. Le témoin de session, lui, est propre à chaque hôte dans le
navigateur (`__Host-`), mais la base ne note pas l'hôte : une session présentée à la main sur un autre hôte est reconnue,
et n'y ouvre que ce que son compte a le droit de voir (rien, sur le site d'un autre commerce).

`estAtlas()` reconnaît l'hôte du studio. En préproduction, l'hôte déclaré dans `HOTE_PREPROD` est reconnu aussi.

## Atlas Employee : le bureau (`/employee`)

Une page (`worker/bureau.js`, `employee.css`, `employee.js`). Ses deux adresses de base, en lecture seule :

- `/employee/etat` : une ligne légère par site (nom, adresse, état, type, couleurs, date de modification, demandes en
  attente). La grande colonne `data` n'est jamais lue en entier. Interrogée toutes les 15 secondes ; sans changement, la
  réponse est vide (304).
- `/employee/apercu/<id>` : le site tel que le public le voit (en ligne pour un client, lien privé avec son bandeau pour
  un prospect), rendu par les mêmes fonctions que le vrai site (`renderSite`, `pageSurMesure`) avec `suivi: false` :
  aucune ouverture n'est comptée et les formulaires n'envoient rien.

**Pourquoi des cadres en direct plutôt que des captures d'écran.** Quatre solutions ont été comparées, à 0 $ :

| Solution | Fidèle | À jour | Coût | Retenue |
| --- | --- | --- | --- | --- |
| Captures par Cloudflare Browser Rendering | oui | à régénérer à chaque changement | quota gratuit, puis facturé à l'usage | non : risque de dépassement payant |
| Service de captures d'un tiers | oui | selon le service | payant, et une dépendance de plus | non |
| Image fabriquée dans le navigateur à partir de la page | à peu près (polices, photos) | oui | 0 $ | non : pas fidèle |
| **Le vrai site dans un cadre, chargé à la demande** | **oui, c'est le site** | **toujours** | **0 $** | **oui** |

Le cadre garde la largeur d'un vrai écran (1280 points), puis il est réduit à la taille de la fenêtre. Seuls les cadres
proches de l'écran existent (quatre chargements à la fois, les cadres éloignés sont retirés au-delà de 36). Pendant le
chargement, la fenêtre montre une esquisse aux couleurs du site.

**Isolement.** Chaque aperçu tourne dans un bac à sable (`sandbox="allow-scripts"`, sans `allow-same-origin`, et la même
consigne dans l'en-tête de la réponse, pour un aperçu ouvert dans un onglet) : la page
affichée n'a accès ni au témoin de session, ni au bureau, ni à la console, même si le contenu d'un site portait un jour
du code malveillant. Elle ne peut que dire au bureau « je suis affichée », « on a cliqué ce lien », « Échap ». Un lien
qui sort du site n'est pas suivi : le bureau dit où il mène.

**Accès.** Deux sortes de personnes entrent au bureau (`identite()` dans `worker/equipe.js`) :

- le propriétaire, par la console : sa session y est copiée dans un second témoin limité à `/employee` (`atlas_bureau`).
  Il voit tous les sites et a tous les droits ;
- un employé, par `/employee/connexion` : identifiant, mot de passe et code à 6 chiffres. Sa session vit dans la base
  (`sessions_equipe`, 12 heures, témoin `atlas_equipe` HttpOnly, Secure, SameSite=Strict, limité à `/employee`). Elle est
  comparée à chaque requête à l'état du compte : suspendu, ou sessions fermées (numéro de génération), elle ne vaut plus rien.

Les cadres reçoivent en plus un jeton d'aperçu dans leur adresse, parce que certains navigateurs n'envoient pas les
témoins à un cadre isolé. Il est signé, dure 30 minutes, est renouvelé à chaque passage et **porte l'identité de la
personne** : pour un employé, il n'ouvre que les aperçus de ses sites assignés, et meurt avec sa suspension ou la
fermeture de ses sessions. Il n'ouvre ni la liste, ni les données, ni aucun envoi. Sa clé de signature est tirée au
hasard par le Worker et gardée dans la base (`secrets_equipe`) : elle ne dérive pas du mot de passe de la console, pour
qu'un jeton entre les mains d'un employé ne serve pas à essayer des mots de passe hors ligne.

**Droits.** Cinq droits, cochés par le propriétaire dans la console : consulter (toujours), préparer un brouillon,
traiter les dossiers, publier, restaurer. Un droit ne vaut que sur un site assigné (`affectations`). `peut()` est appelé
par le serveur à chaque requête ; un site non assigné répond 404, comme s'il n'existait pas. Le navigateur cache les
boutons que le compte ne peut pas utiliser, mais ne décide de rien. Aucun droit n'ouvre `/admin`.

**Double vérification.** TOTP de la RFC 6238 (HMAC-SHA-1, 30 secondes, 6 chiffres), calculé par le Worker avec WebCrypto :
aucun service externe. La clé est chiffrée dans la base (AES-GCM, clé dérivée par HKDF du mot de passe de la console).
Un code vaut pour son pas de temps et ses deux voisins, et ne sert qu'une fois (`totp_pas`). Un essai raté sur un vrai
compte est noté au journal. L'activation se fait avec
un code à 8 chiffres remis par le propriétaire (72 heures, gardé haché). Cinq essais par identifiant et trente par
connexion en 15 minutes, réservés avant la vérification.

**Le panneau de travail.** Une fenêtre agrandie ouvre, à droite du site, l'un de trois panneaux :

| Panneau | Ce qu'on y fait | Adresses |
| --- | --- | --- |
| Dossiers | alertes d'Atlas Monitor et demandes du commerçant : prise en charge, correction du lien, note de relève, priorité, échéance, historique | `/employee/sites/<id>/dossiers`, `/employee/dossiers/(alerte\|demande)/<id>` |
| Modifier | éditeur visuel : on clique une section dans le site, ses champs s'ouvrent ; tout va dans le brouillon | `/employee/sites/<id>/edition`, `…/brouillon`, `…/annuler`, `…/publier` |
| Versions | chaque publication et restauration, avant / après, voir une version, restaurer | `/employee/sites/<id>/versions`, `…/versions/<v>`, `…/restaurer` |

Tout envoi est en JSON, doit venir de nos propres pages (en-tête `Origin` comparé) et repasse par les droits.

**Le pont entre le bureau et un aperçu.** L'aperçu est isolé ; il parle au bureau par messages : « je suis affichée »,
« on a cliqué ce lien », « ce lien mène à une section absente », « on a choisi cette section », « Échap ». Le bureau lui
dit s'il est en vignette ou agrandi, en édition ou non, quel élément mettre en évidence. Un message venu d'un aperçu ne
déclenche jamais une écriture : au pire, il ouvre le champ d'une section dans le panneau.

## Atlas Monitor : la surveillance

`worker/moniteur.js`. Un contrôle rend le site comme le public le reçoit, puis cherche les liens `#section` dont la
section n'existe pas dans la page. C'est le seul contrôle pour l'instant.

- **Quand.** Une ronde planifiée toutes les 2 minutes (déclencheur `scheduled`, en préproduction seulement pour
  l'instant) : les sites jamais contrôlés ou modifiés depuis leur contrôle d'abord, puis ceux dont le contrôle a échoué
  (une tentative à l'heure), puis ceux contrôlés il y a plus d'un jour. Un site par passage : mesuré sur Cloudflare, un passage à vide coûte 2 ms de processeur
  et un passage avec un site 3 à 9 ms selon que le Worker est déjà chaud ou non ; le forfait gratuit en donne 10. La marge est mince. Donc 30 contrôles à l'heure, 720 par jour. En plus : aussitôt après chaque publication et chaque restauration, et sur demande (« Contrôler
  maintenant », un vrai contrôle par minute et par site au plus). Un site archivé n'est pas contrôlé.
- **Ce que le bureau affiche.** `controles` garde l'heure du contrôle et l'état du site qui a été contrôlé. Si le site a
  changé depuis, il n'est plus « vérifié » : la fenêtre dit « Modifié, à revérifier ». Jamais contrôlé : « Jamais vérifié ».
- **Alertes.** Une alerte, c'est un élément de la page (« le bouton Réserver »). Elle naît, se rouvre et se ferme
  seulement dans `controler()`, d'après le rendu réel. Personne ne peut en créer ni en fermer une à la main. Si on
  renvoie le bouton vers une autre section absente, c'est le même incident, toujours ouvert.

## Édition, brouillons et versions

`worker/edition.js`. Un brouillon par site (`brouillons`), partagé par l'équipe. Rien n'est en ligne avant la publication.

- **Liste fermée.** Seuls ces champs passent : textes d'accueil, annonce, à propos, prix et services, horaire,
  coordonnées, photos (banque et photos du site seulement), sections libres et leurs liens, trois formulaires, champs
  déclarés d'une page sur mesure. Tout autre champ est refusé et rien n'est écrit.
- **Pas d'écrasement silencieux.** Chaque écriture porte la révision qu'elle avait sous les yeux (`rev`). Le brouillon
  retient l'état publié d'où il est parti (`base`) : si le site en ligne a changé entre-temps, la publication est refusée.
- **Publication et restauration.** L'état d'avant va dans `versions` dans la même transaction que le changement, puis
  Atlas Monitor contrôle le site. `versions` est la table du portail : les changements du commerçant, du studio et de
  l'équipe sont dans la même liste.
- **Pages sur mesure.** La page déclare ses champs dans `champs.json` (clé, nom, longueur) et porte `{{champ:cle}}` là
  où la valeur s'affiche, dans un élément marqué `data-champ`. Ce qui n'est pas déclaré ne se modifie pas d'ici, et
  le panneau le dit.

## Dossiers et relève

Un dossier est une alerte ou une demande d'un commerçant (`changements`). Chacun a un responsable, une priorité, une
échéance, une note de relève et un historique (`dossiers_journal`) : qui a fait quoi, quand, et le résultat de chaque
contrôle. Le propriétaire réaffecte un dossier depuis la console ou depuis le bureau. « En service »
vient de l'horaire que le propriétaire inscrit pour chaque employé : aucune présence n'est mesurée.

### Demandes des commerçants (phase 3)

Toute la logique est dans `worker/dossiers.js`, appelée par le portail, la console et le bureau (un seul chemin d'écriture).

- **Dossier** : `statut` (`recue`, `faite`, `refusee`) et, tant qu'il est ouvert, `etat` (`recue`, `traitement`, `attente`).
  `genre` : `simple` (comprise au forfait, garantie), `hors` (hors forfait, sans délai garanti), `correction` (erreur du studio).
  `canal` : `portail`, ou `texto`, `courriel`, `telephone` pour une demande inscrite à la main avec son heure de réception.
- **Conversation** : `dossier_messages`. L'accusé de lecture est la colonne `lu`, écrite quand l'autre côté ouvre le dossier
  (ou agit dessus), jamais autrement. `vue` = première consultation par le studio.
- **Pièces jointes** : images seulement, reconnues à leurs premiers octets, 4 par envoi, 900 ko chacune (le navigateur les
  réduit à 1600 points avant l'envoi), 16 par dossier. Octets dans le KV sous `envois/<site>/…`, préfixe que `/img` refuse :
  elles ne sortent que par `…/piece/<n>`, après vérification de la session et de l'appartenance du dossier.
- **Garantie de 48 heures** : `complet` (tout le nécessaire est reçu) + 48 h = `echeance`, calculée par le serveur. Une attente
  exige une question écrite et est refusée après l'échéance. La première, posée dans les 24 heures, fait repartir 48 h à la
  réponse ; les autres suspendent seulement (`reste`). Niveaux d'affichage : plus de 18 h, moins de 18 h, moins de 6 h, dépassée.
- **Quota** : `simple` réglée ou en cours, dans le mois de réception. Au-delà : le dossier naît `hors` ; le studio propose un prix
  (`prix`, `prix_etat`), le commerçant accepte ou refuse dans son portail ; « fait » est refusé sans son accord. Aucune facturation.
- **Remboursements** : `verifier()` inscrit une ligne « à vérifier » dans `remboursements` (un mois par commerce au plus) quand une
  modification garantie d'un commerce en ligne dépasse son échéance. Le reste se fait à la main. Aucune transaction.
- **Modifications du commerçant** : préparées dans `attentes_client`, montrées sur son site dans un cadre isolé (jeton signé,
  propre à la personne et au site), puis confirmées. Elles ne comptent jamais dans le quota.

**Particularité de la préproduction.** Tout l'hôte y est derrière Cloudflare Access. Un cadre isolé demande ses polices
sans témoin, donc Access les refuse : en préproduction seulement (requête passée par Access), les polices sont glissées
dans la page de l'aperçu. En production, les polices et les photos sont publiques et rien n'est modifié.

## Atlas Web : le site public (refait en phase 3)

| Pièce | Rôle |
| --- | --- |
| `outils/site.py` | Écrit les 29 pages publiques (dont 11 par métier, 5 par ville et celle des systèmes de gestion), `sitemap.xml` et `robots.txt`. Lit les prix et les règles dans `worker/forfaits.json` ; une seule fonction de calcul (`cout`), la même que le calculateur de la page. Refuse de produire un lien brisé, un calcul faux, un commerce inventé ou un objectif interne |
| `outils/textes/*.html` | Textes approuvés des pages légales et des pages par métier, en prose simple |
| `atlas.css`, `atlas.js` | Feuille de style et interactions (menu, comparateur, calculateur, formulaire par étapes). Aucun script n'est écrit dans une page |
| `captures/portail-*.jpg` | Quatre vraies captures du portail, données neutres (« Votre commerce », votrecommerce.ca), refaites par `essais/portail-captures.py` |
| `outils/argumentaire.py` | Les questions par métier, la liste de ce qu'on sait bâtir et les prix du marché cités (avec leur date) |
| `outils/ville/` | La maquette 3D de Rimouski : données d'OpenStreetMap, scène, caméras. Ne tourne pas à la construction du site : ses images sont dans `vues/` |
| `vues/` | Les images de la maquette (WebP), le plan de la rive (`plan.svg`), les silhouettes qu'on peut toucher (`ville-l.json`, `ville-m.json`) et les vraies photos de Rimouski (`photo-*.webp`, licences libres, crédits dans `CREDITS.txt` et sous chaque image) |
| `fonts/radio-canada*.woff2` | Les polices du site et du portail (Radio Canada Big et Radio Canada, licence OFL) |

**Plus aucun commerce fictif en public.** Les sites d'exemple, la galerie, les démonstrations et leurs photos ont été retirés.
Le site montre ce qui est vrai : le portail (captures réelles), les forfaits, la méthode, les engagements.

**Demande d'aperçu personnalisé.** `/demande-apercu` envoie à `/api/contact` avec `sujet=apercu`. Le commerce, le secteur, le site
actuel, les réseaux, les besoins et le forfait souhaité sont gardés dans `messages.details` (JSON) et montrés dans « Prospects »,
d'où « Préparer son aperçu » ouvre la fiche déjà remplie. L'aperçu se prépare à la main ; la page ne promet aucun délai.
En préproduction (`HOTE_PREPROD` défini), la demande est gardée dans la console et **aucun courriel ne part**.

**Listes modifiables des pages sur mesure.** `{{lignes:cle}}gabarit{{/lignes}}` répète le gabarit pour chaque ligne « a | b | c » du
champ : `{1}`, `{2}`… sont les colonnes, `{n}` le rang, `{?3}…{/3}` un morceau gardé seulement si la colonne 3 est remplie. Chaque valeur
est échappée, et tout est posé en une seule passe : un repère tapé dans un champ reste du texte. `champs.json` range chaque champ dans
une tuile du portail (`section`), décrit les colonnes d'une liste (`colonnes`) et marque les images (`type: "image"`).

**Indexation.** La préproduction répond `x-robots-tag: noindex, nofollow` sur tout et sert un `robots.txt` qui interdit tout, en plus de
son verrou Cloudflare Access.

## Atlas Client : qui peut entrer

La clé d'accès (empreinte, visage ou NIP de l'appareil) est la porte normale. Un mot de passe est possible, au choix du
commerçant, pour un appareil qui n'a rien de tout ça (souvent un ordinateur) : c'est la porte la plus faible, et elle est
bornée (voir le point 5).

1. **Code d'accès.** Dans la console, « Donner un accès » crée le compte et un code à 8 chiffres, envoyé par texto avec
   l'adresse `<adresse du site>/admin`. Un code court se lit et se tape, sur n'importe quel appareil ; en échange il est
   borné : une seule fois, 72 heures, seulement à l'adresse d'un site où ce compte a un accès, et 10 essais ratés en
   15 minutes ferment la porte pour ce site (`essais_mdp`, partagé avec le mot de passe). La base garde l'empreinte de
   « code:compte ». Le lien du texto porte aussi le code après le `#` : sur un cellulaire, un seul bouton l'accepte et
   active la clé d'accès. Un nouveau code annule l'ancien.
2. **Session.** Le serveur pose le témoin `__Host-atlas_client` (HttpOnly, Secure, SameSite=Lax).
   La base garde seulement l'empreinte SHA-256 du jeton de session. Une session s'éteint après
   60 jours sans visite, ou 180 jours au plus.
3. **Clé d'accès (WebAuthn).** Le commerçant peut activer l'empreinte, le visage ou le NIP de son
   appareil. À la connexion suivante, aucun lien n'est nécessaire. Le serveur vérifie le défi
   (à usage unique, 5 minutes), l'origine, l'identifiant du site, la présence et la vérification de
   l'utilisateur, la signature (ES256 ou RS256, par WebCrypto) et le compteur. Au plus 8 clés par compte.
4. **Coupure.** Chaque compte porte un numéro de génération. « Couper ses accès » et « Désactiver »
   l'augmentent dans la même transaction que l'effacement des sessions et des clés. Une session ou une
   clé n'est écrite que si le numéro n'a pas changé depuis que la personne a prouvé qui elle est : une
   connexion partie une milliseconde avant la coupure ne laisse donc rien derrière elle.

Rien de cryptographique n'est inventé : hasard, empreintes et signatures viennent de WebCrypto.

5. **Mot de passe (facultatif).** Seulement à l'adresse d'un site (`…/admin/api/connexion/mdp`), jamais sous `/client`.
   La personne se nomme par son cellulaire (un seul compte par cellulaire et par site, garanti par la console) : un mot de
   passe n'ouvre que le compte nommé. Elle le crée à sa première entrée ou dans « Compte ». Le changer ou le retirer demande
   l'ancien (dix faux essais ferment cette porte), sauf dans les 30 minutes après une entrée par un code neuf (mot de passe
   oublié : le studio envoie un code). Un changement ferme les autres appareils.
   « Couper ses accès » l'efface avec le reste.
6. **Verrou des essais.** La table `essais_mdp` compte les essais par porte : « code » pour le code du site, ou l'empreinte
   du cellulaire nommé pour un mot de passe (que le compte existe ou non : la réponse ne dit pas qui a un compte). Dix
   essais en 15 minutes ferment cette porte-là. L'essai est inscrit avant la vérification, par une seule requête
   conditionnelle : une rafale ne passe pas. Une entrée réussie n'efface que les essais de son propre cellulaire.

## Atlas Client : qui peut faire quoi

`siteDe(env, compte, id, droit)` dans `worker/portail.js` est la seule porte vers un commerce.
Elle vérifie la ligne `acces(compte, site)` et le droit demandé. Un refus répond 404, comme si la
page n'existait pas.

| Droit | Propriétaire | Employé |
| --- | --- | --- |
| Horaire | oui | oui |
| Annonces et offres | oui | oui |
| Demandes reçues (voir, statut, note) | oui | oui |
| Coordonnées | oui | non |
| Menu, services et prix | oui | non |
| Export des demandes (CSV) | oui | non |
| Historique et retour en arrière | oui | non |
| Demander un changement au studio | oui | non |

Chaque enregistrement passe par `enregistrer()` : une copie de l'état d'avant va dans `versions`,
puis le site est mis à jour seulement si personne ne l'a modifié entre-temps (`sites.modifie`).
Deux personnes qui enregistrent en même temps : la deuxième est refusée et rien n'est écrasé.
La console suit la même règle : une fiche ouverte avant un changement du commerçant ne s'enregistre pas par-dessus.
Chaque action importante laisse une ligne dans `journal`. Les refus anonymes (lien inconnu, clé inconnue)
n'y vont pas, pour que personne ne puisse le remplir : ils restent dans les journaux de Cloudflare.

Un site conçu sur mesure (page fixe du dépôt) ne se dessine pas à partir de ces champs : le portail
n'y offre que les demandes reçues, l'historique et « Demander un changement ».

## Données

Schéma complet : `donnees/0001_base.sql` à `donnees/0006_phase3.sql`. La production a les schémas 0001 à 0004 ; 0005 (équipe) et
0006 (phase 3) ne sont appliqués qu'en préproduction.

| Table | Contenu | Renseignements personnels |
| --- | --- | --- |
| `sites` | un commerce : nom, thème, statut, domaine, contenu (JSON) | coordonnées d'affaires |
| `site_demandes` | demandes envoyées par les clients d'un commerçant | **oui** : nom, téléphone, courriel, message |
| `comptes`, `acces` | personnes du portail et leurs commerces | nom, téléphone |
| `sessions`, `invitations`, `defis` | empreintes de jetons, appareil | type d'appareil |
| `cles` | partie publique des clés d'accès | non |
| `versions` | état d'un site avant chaque changement (60 par site) | coordonnées d'affaires |
| `changements` | une demande au studio = un dossier : état, genre, canal, échéance, attentes, mois, minutes, prix | texte libre |
| `dossier_messages`, `dossier_pieces` | conversation d'un dossier, accusés de lecture, pièces jointes (octets dans le KV, préfixe privé) | texte libre, photos envoyées par le commerçant |
| `remboursements` | registre des mois remboursables (un par commerce et par mois), tenu à la main | non |
| `attentes_client` | modification préparée par un commerçant, pas encore confirmée | coordonnées d'affaires |
| `integrations` | mise en route d'un prospect : entreprise, courriel de facturation, domaine, forfait souhaité, approbation | **oui** : nom du responsable, courriel |
| `messages` | messages et demandes d'aperçu du site public (`details` en JSON) | **oui** : nom, téléphone, courriel |
| `journal` | qui a fait quoi, quand | pas de détail sur les clients des commerçants |
| `visites`, `evenements`, `presence` | statistiques du site du studio | adresse IP hachée, ville |
| `employes`, `affectations` | comptes de l'équipe, droits, horaire, sites assignés (`0005_equipe.sql`) | nom ; mot de passe haché, clé TOTP chiffrée |
| `sessions_equipe`, `essais_equipe` | empreintes des sessions de l'équipe, essais de connexion récents | empreinte de l'adresse IP dans la clé d'un essai, une heure au plus |
| `secrets_equipe` | clé de signature des jetons d'aperçu, tirée au hasard | non |
| `brouillons` | le brouillon en cours d'un site | coordonnées d'affaires |
| `controles`, `alertes` | dernier contrôle de chaque site, incidents d'Atlas Monitor | non |
| `dossiers_journal` | historique des alertes et des demandes | nom de l'employé, texte des notes |

## Environnements

| | Développement | Essais | Préproduction | Production |
| --- | --- | --- | --- | --- |
| Où | poste de travail, `wrangler dev --env preprod` | même moteur, base neuve à chaque lancement | `studioatlasrimouski-preprod.1608qc.workers.dev` | `studioatlasrimouski.ca` |
| Base | fichier local | fichier local jetable | D1 `atlas-preprod` | D1 `atlas-admin` |
| Photos | KV local | KV local | KV `atlas-preprod-images` | KV de production |
| Données | inventées | inventées | inventées | réelles |
| Accès | local | local | Cloudflare Access sur tout l'hôte | Access sur `/admin` |
| Déploiement | aucun | `essais/lancer.sh` | poussée sur la branche `preprod` | fusion dans `main` |

Aucune donnée d'un vrai client ne doit entrer en développement, en essais ou en préproduction.
La préproduction n'a ni la liaison d'IA ni la liaison d'envoi de courriel : aucun essai ne peut écrire à qui que ce soit.
La page « Voix » de la console a été retirée en phase 3 (son fichier et ses routes n'existent plus).

## Modèle de menaces

Ce modèle sert à décider quoi vérifier. Ce n'est pas un audit indépendant.

### Ce qu'on protège

1. Les demandes des clients des commerçants (renseignements personnels confiés par un tiers).
2. Le contenu des sites : un prix ou un horaire faux nuit au commerçant.
3. L'accès à la console, qui voit et modifie tous les commerces.
4. La disponibilité des sites.
5. Le compte Cloudflare, le dépôt GitHub et la boîte courriel du studio.

### Qui pourrait nuire

| Acteur | Ce qu'il peut faire |
| --- | --- |
| Robot ou visiteur anonyme | envoyer des requêtes à toutes les adresses publiques |
| Commerçant ou employé connecté | changer les identifiants dans les adresses, rejouer des requêtes |
| Ancien employé d'un commerçant | réutiliser un appareil ou un lien encore valide |
| Personne qui a le téléphone d'un commerçant | lire ses textos, ouvrir un lien d'invitation |
| Site web malveillant visité par un commerçant | envoyer des requêtes à son insu (CSRF) |
| Personne qui prend le contrôle d'un compte du studio | tout |

### Menaces et défenses

| Menace | Défense | Vérifié par |
| --- | --- | --- |
| Un commerçant lit ou modifie un autre commerce | `siteDe()` sur chaque route, requêtes SQL filtrées par commerce, 404 au refus | essais 13, 14, 25, 26, 27 |
| Un employé dépasse son rôle | droits vérifiés côté serveur, jamais seulement cachés à l'écran | essais 8, 15 |
| Vol ou devinette d'un code d'accès | 8 chiffres, donc borné : usage unique, 72 heures, seulement à l'adresse du site, 10 essais en 15 minutes par site (2 880 en 72 heures, soit environ 0,003 % de chances par code en attente). En base : un HMAC dont la clé est un secret du Worker, pas le code | essais 11, 12, 34, 51 |
| Vol de session | témoin HttpOnly, Secure, préfixe `__Host-`, expiration, « Couper les accès » dans la console | essais 29, 30, 33 |
| Hameçonnage | une clé d'accès ne fonctionne que sur le vrai site. Un mot de passe, lui, peut être donné à un faux site : **risque accepté** pour le commerçant qui en choisit un | essais 22, 23, 24 |
| Deviner un mot de passe ou un code | mot de passe de 10 caractères au moins, sans les plus courants ni le nom, le cellulaire ou le commerce ; 5 essais par minute par connexion et par hôte ; 10 essais en 15 minutes ferment la porte visée (un cellulaire, ou le code du site), essai inscrit avant la vérification | essais 51 à 54 |
| Fermer la porte de quelqu'un exprès | **risque accepté** : qui connaît le cellulaire d'un commerçant peut fermer sa porte du mot de passe 15 minutes à la fois, et n'importe qui peut fermer la porte du code d'un site. La clé d'accès ouvre toujours | essai 53 |
| Session volée qui pose un mot de passe | changer un mot de passe demande l'ancien ; en créer un premier ne demande que la session : **risque accepté**, « Couper ses accès » efface tout | essai 52 |
| Vol de la base | le mot de passe est dérivé par PBKDF2-SHA256 (600 000 tours, ou 100 000 si la plateforme plafonne ; sel par compte), jamais gardé en clair | lecture du code |
| Requête forgée depuis un autre site (CSRF) | origine vérifiée sur chaque envoi, SameSite=Lax | essais 11, 21 |
| Code injecté dans un champ (XSS) | tout texte est échappé à l'affichage ; CSP sans script en ligne sur le portail | essais 18, 33 |
| Injection SQL | requêtes préparées partout, aucun texte collé dans une requête | lecture du code |
| Formule piégée dans l'export CSV | préfixe `'` devant `= + - @`, point-virgule remplacé | essais 27, 45 |
| Écrasement d'un changement par un autre | verrou sur `sites.modifie`, historique, retour en arrière | essais 16, 20, 40 |
| Inondation de formulaires | 5 envois par minute par connexion et par formulaire, barre oblique finale comprise | essais 34, 36, `securite.test.mjs` |
| Envoi énorme pour épuiser le serveur | tout envoi public est plafonné à 64 000 octets avant d'être lu | essai 37, `securite.test.mjs` |
| Connexion lancée à l'instant où le studio coupe un accès | numéro de génération vérifié à l'écriture | essai 35, et 100 tentatives du script de la revue |
| Lien d'invitation ouvert par quelqu'un d'autre avant la vraie personne | la console et la personne sont prévenues qu'un appareil est déjà connecté | essai 38 |
| La console écrase un changement du commerçant | même verrou que le portail, sur chaque enregistrement | essai 39 |
| Suppression d'un site qui échoue à moitié | la base d'abord, les photos ensuite ; ce qui dépend du site part avec lui | essai 46 |
| Contournement de Cloudflare Access par `workers.dev` | adresse fermée en production | `securite.test.mjs` |
| Démonstration détournée pour afficher un faux contenu | valeurs acceptées seulement depuis notre propre page, texte échappé, rien en base | `securite.test.mjs` |
| Perte de la base | D1 Time Travel, 30 jours | essai de restauration du 21 décembre 2026, en préproduction |
| Un employé entre dans la console ou se donne des droits | la console ne reconnaît que son propre témoin ; les droits ne s'écrivent que depuis la console | essai « un employé n'entre jamais dans la console » |
| Un employé ouvre un site qui ne lui est pas assigné | `peut()` sur chaque route, 404 au refus ; jeton d'aperçu lié à ses sites | essais « site non assigné », « jeton d'aperçu » |
| Mot de passe d'employé volé | second facteur TOTP, code à usage unique | essai « connexion » |
| Devinette du code à 6 chiffres | 5 essais par identifiant en 15 minutes, réservés avant la vérification | essai « cinq erreurs bloquent » |
| Employé parti, ou téléphone perdu | suspendre, fermer les sessions ou réinitialiser : effet à la requête suivante, jeton d'aperçu compris | essais « suspendre », « jeton d'aperçu » |
| Deux employés écrivent en même temps | révision du brouillon, état de départ du brouillon | essai « deux personnes sur le même brouillon » |
| Un site piégé agit sur le bureau depuis son aperçu | cadre isolé ; ses messages n'écrivent rien | lecture du code |
| Fausse alerte, ou alerte fermée à tort | une alerte ne naît et ne se ferme que par le contrôle ; un site archivé n'est pas contrôlé | essais M03 et « revue de sécurité » |
| Un employé devine le mot de passe de la console à partir de ce qu'il reçoit | rien de ce qu'un employé reçoit ne dérive de ce mot de passe | essai « le jeton d'un employé ne dit rien du mot de passe » |
| Un employé inonde la base (contrôles, versions) | un contrôle par minute et par site ; 60 versions par site | essai « revue de sécurité » |

### Ce qui n'est pas couvert

- **Aucun audit indépendant par une firme.** Les vérifications sont les nôtres : essais automatisés,
  et une revue adversariale par un second agent qui n'avait pas vu le code s'écrire (21 décembre 2026).
  Cette revue n'a trouvé aucun accès entre commerces ; ses 14 constats (2 élevés, 4 moyens, 8 faibles)
  sont corrigés, chacun avec son essai. Un test d'intrusion par une firme reste à faire avant de
  dépasser quelques clients.
- **Un lien d'invitation pris par quelqu'un d'autre ne déconnecte personne automatiquement.** La console
  et la vraie personne voient l'appareil en trop ; c'est le studio qui coupe.
- **Un changement fait par le studio ne s'annule pas d'un geste.** L'état d'avant est gardé, mais ni la
  console ni le portail n'ont encore de bouton pour y revenir.
- **Le lien d'invitation vaut ce que vaut le téléphone.** Qui lit les textos du commerçant dans les
  72 heures peut entrer à sa place. Le commerçant le voit ensuite dans « Mes appareils ».
- **La console repose sur un seul mot de passe** derrière Cloudflare Access : celui du propriétaire. Les employés ont
  leurs propres comptes, mais seulement pour le bureau (`/employee`), en préproduction. La session du propriétaire est
  un témoin signé valable 30 jours, que la déconnexion n'annule pas côté serveur.
- **Les secrets sont séparés dans le code, pas encore dans Cloudflare.** `CLE_SESSIONS`, `CLE_CODES` et `CLE_TOTP` remplacent le
  mot de passe de la console là où il servait à autre chose, mais tant que le propriétaire ne les a pas posés, c'est encore ce mot de
  passe qui sert (voir EXPLOITATION.md).
- **Le dépôt GitHub est public.** Il ne contient aucun secret ni aucune donnée de client, mais il montre le code, les textes de
  vente, les objectifs internes de temps (`worker/forfaits.json`) et, dans son
  historique et dans `main`, une page préparée pour un vrai prospect (Maison Clara). Le rendre privé est une décision du propriétaire.
- **Aucune notification au commerçant.** Une réponse du studio se voit dans son portail (pastille, accueil), pas par courriel ni
  par texto : aucun fournisseur d'envoi n'est branché, et la liaison de Cloudflare n'écrit qu'à des adresses vérifiées.
- **Le classement « hors forfait » est une décision du studio.** Il retire le délai garanti ; il est inscrit à l'historique du
  dossier et le commerçant doit accepter le prix, mais rien n'empêche techniquement un classement abusif.
- **L'équipe et Atlas Monitor n'ont eu qu'une revue par un second agent**, en lecture seule, pas un test d'intrusion.
- **Aucune alerte automatique** : une série de refus ou une connexion inhabituelle ne prévient personne.
- **Pas de chiffrement applicatif** des demandes : elles reposent sur le chiffrement au repos de Cloudflare.
- **La restauration n'a été essayée qu'en préproduction**, et l'historique de la base est de 7 jours (forfait gratuit). Les photos
  (KV) n'ont pas d'historique ; depuis la phase 3 une photo retirée d'un site reste dans le KV, et `outils/sauvegarde.sh` copie
  la base et les photos hors de Cloudflare, mais ce script n'a encore jamais tourné sur la production.
- Les clés d'accès ont été essayées avec un appareil simulé et avec Chrome, pas encore sur un vrai iPhone ou Android.

## Repères OWASP ASVS

Autoévaluation partielle, niveau 1 visé. Elle indique où regarder, pas une conformité.

| Chapitre | État | Note |
| --- | --- | --- |
| V2 Authentification | en grande partie | sans mot de passe, clés d'accès ; pas de second facteur distinct côté console (Access en tient lieu) |
| V3 Sessions | couvert | jeton aléatoire, empreinte en base, expiration, révocation |
| V4 Contrôle d'accès | couvert | refus par défaut, une seule porte, essais d'isolation |
| V5 Validation et encodage | couvert | validations par champ, échappement à la sortie |
| V7 Journalisation | partiel | journal des actions ; pas d'alerte ni de conservation définie |
| V8 Protection des données | partiel | pages jamais en cache ; pas de durée de conservation des demandes |
| V9 Communications | couvert | TLS 1.2 et plus, HSTS |
| V13 API | couvert | origine vérifiée, taille des envois limitée |
| V14 Configuration | couvert | en-têtes de sécurité, CSP, secrets hors du dépôt |
