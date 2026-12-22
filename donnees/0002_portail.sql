-- Portail client (Atlas Client). À appliquer une seule fois par environnement, après 0001_base.sql.
-- Aucun mot de passe n'est gardé. Les jetons (invitation, session) n'existent ici que sous forme d'empreinte SHA-256.
-- Supprimer un site ou un compte efface ce qui en dépend (ON DELETE CASCADE) : rien ne reste orphelin, et la suppression ne peut pas échouer à moitié.

-- Une personne qui se connecte au portail.
CREATE TABLE comptes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nom TEXT NOT NULL,
  telephone TEXT,                 -- pour lui envoyer son lien par texto
  poignee TEXT NOT NULL UNIQUE,   -- identifiant aléatoire remis à ses clés d'accès (jamais son nom)
  actif INTEGER NOT NULL DEFAULT 1,
  generation INTEGER NOT NULL DEFAULT 0,   -- change à chaque coupure : une session ou une clé d'avant ne vaut plus rien
  mdp TEXT,                       -- mot de passe facultatif, dérivé par PBKDF2 (jamais en clair) ; NULL = aucun
  cree INTEGER NOT NULL,
  derniere_connexion INTEGER
);
-- Qui a accès à quel site, et à quel titre. Pas de ligne ici = aucun accès.
CREATE TABLE acces (
  compte_id INTEGER NOT NULL REFERENCES comptes(id) ON DELETE CASCADE,
  site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('proprietaire', 'employe')),
  cree INTEGER NOT NULL,
  PRIMARY KEY (compte_id, site_id)
);
CREATE INDEX acces_site ON acces(site_id);
-- Lien d'invitation : usage unique, 72 heures.
CREATE TABLE invitations (jeton_h TEXT PRIMARY KEY, compte_id INTEGER NOT NULL REFERENCES comptes(id) ON DELETE CASCADE, expire INTEGER NOT NULL, utilise INTEGER, cree INTEGER NOT NULL);
CREATE INDEX invitations_compte ON invitations(compte_id);
-- Appareils connectés.
CREATE TABLE sessions (id_h TEXT PRIMARY KEY, compte_id INTEGER NOT NULL REFERENCES comptes(id) ON DELETE CASCADE, generation INTEGER NOT NULL DEFAULT 0, cree INTEGER NOT NULL, vu INTEGER NOT NULL, expire INTEGER NOT NULL, appareil TEXT, methode TEXT);
CREATE INDEX sessions_compte ON sessions(compte_id);
-- Clés d'accès (WebAuthn) : la partie publique seulement. L'empreinte ou le visage ne quitte jamais l'appareil.
CREATE TABLE cles (id TEXT PRIMARY KEY, compte_id INTEGER NOT NULL REFERENCES comptes(id) ON DELETE CASCADE, generation INTEGER NOT NULL DEFAULT 0, cle TEXT NOT NULL, alg INTEGER NOT NULL, compteur INTEGER NOT NULL DEFAULT 0, appareil TEXT, cree INTEGER NOT NULL, vu INTEGER);
CREATE INDEX cles_compte ON cles(compte_id);
-- Défis à usage unique des clés d'accès (5 minutes).
CREATE TABLE defis (defi TEXT PRIMARY KEY, compte_id INTEGER, type TEXT NOT NULL, expire INTEGER NOT NULL);
-- Journal : qui a fait quoi. On y ajoute des lignes, on n'en modifie jamais.
CREATE TABLE journal (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, acteur TEXT NOT NULL, compte_id INTEGER, site_id INTEGER, action TEXT NOT NULL, detail TEXT);
CREATE INDEX journal_site ON journal(site_id, ts);
CREATE INDEX journal_ts ON journal(ts);
-- État d'un site juste avant chaque changement : sert à l'historique et au retour en arrière.
CREATE TABLE versions (id INTEGER PRIMARY KEY AUTOINCREMENT, site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE, ts INTEGER NOT NULL, acteur TEXT NOT NULL, compte_id INTEGER, section TEXT NOT NULL, resume TEXT, data TEXT NOT NULL);
CREATE INDEX versions_site ON versions(site_id, ts);
-- Changements demandés au studio depuis le portail : l'horloge de la garantie 48 heures.
CREATE TABLE changements (id INTEGER PRIMARY KEY AUTOINCREMENT, site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE, compte_id INTEGER, ts INTEGER NOT NULL, texte TEXT NOT NULL, statut TEXT NOT NULL DEFAULT 'recue' CHECK (statut IN ('recue', 'faite', 'refusee')), reponse TEXT, regle INTEGER);
CREATE INDEX changements_site ON changements(site_id, ts);
-- Demandes reçues par le site d'un commerçant : statut et note du commerçant.
ALTER TABLE site_demandes ADD COLUMN statut TEXT NOT NULL DEFAULT 'nouvelle';
ALTER TABLE site_demandes ADD COLUMN note TEXT;
ALTER TABLE site_demandes ADD COLUMN modifie INTEGER;

-- Essais de code ou de mot de passe : 10 en 15 minutes ferment UNE porte d'un site (la clé d'accès reste toujours).
-- porte : « code » pour le code à 8 chiffres du site, ou l'empreinte du cellulaire nommé pour un mot de passe.
-- L'essai est inscrit AVANT la vérification, par une seule requête conditionnelle : des essais en rafale ne passent pas.
CREATE TABLE essais_mdp (site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE, porte TEXT NOT NULL, ts INTEGER NOT NULL);
CREATE INDEX essais_mdp_site ON essais_mdp (site_id, porte, ts);
