-- Équipe du studio, Atlas Monitor, brouillons et relève (missions M02 à M08). Rien ici ne touche aux comptes des commerçants.
-- Employés : mot de passe haché, clé de double vérification (TOTP) chiffrée, code d'activation à usage unique.
CREATE TABLE employes (id INTEGER PRIMARY KEY AUTOINCREMENT, nom TEXT NOT NULL, identifiant TEXT NOT NULL UNIQUE, mdp TEXT, totp TEXT, totp_pas INTEGER NOT NULL DEFAULT 0, actif INTEGER NOT NULL DEFAULT 1, generation INTEGER NOT NULL DEFAULT 0, droits TEXT NOT NULL DEFAULT 'voir', service TEXT NOT NULL DEFAULT '{}', code_h TEXT, code_exp INTEGER, cree INTEGER NOT NULL, vu INTEGER);
CREATE TABLE affectations (employe_id INTEGER NOT NULL REFERENCES employes(id) ON DELETE CASCADE, site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE, PRIMARY KEY (employe_id, site_id));
CREATE TABLE sessions_equipe (id_h TEXT PRIMARY KEY, employe_id INTEGER NOT NULL REFERENCES employes(id) ON DELETE CASCADE, generation INTEGER NOT NULL, cree INTEGER NOT NULL, vu INTEGER NOT NULL, expire INTEGER NOT NULL);
CREATE TABLE essais_equipe (cle TEXT NOT NULL, ts INTEGER NOT NULL);
-- Clés tirées au hasard par le Worker (signature des jetons d'aperçu). Aucune ne dérive du mot de passe de la console.
CREATE TABLE secrets_equipe (nom TEXT PRIMARY KEY, valeur TEXT NOT NULL);
CREATE INDEX essais_equipe_cle ON essais_equipe(cle, ts);
-- Brouillon d'un site : un seul à la fois, partagé. « rev » empêche deux personnes de s'écraser sans le savoir ;
-- « base » est l'état publié d'où le brouillon est parti.
CREATE TABLE brouillons (site_id INTEGER PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE, data TEXT NOT NULL, base INTEGER NOT NULL, rev INTEGER NOT NULL DEFAULT 1, auteur TEXT NOT NULL, modifie INTEGER NOT NULL);
-- Atlas Monitor : dernier contrôle de chaque site (« vu » = l'état du site qui a été contrôlé) et alertes.
CREATE TABLE controles (site_id INTEGER PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE, ts INTEGER NOT NULL, vu INTEGER NOT NULL, problemes INTEGER NOT NULL DEFAULT 0);
CREATE TABLE alertes (id INTEGER PRIMARY KEY AUTOINCREMENT, site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE, cle TEXT NOT NULL, page TEXT NOT NULL, element TEXT NOT NULL, cible TEXT NOT NULL, diagnostic TEXT NOT NULL, detecte INTEGER NOT NULL,
  statut TEXT NOT NULL DEFAULT 'ouverte' CHECK (statut IN ('ouverte', 'prise', 'resolue')), responsable_id INTEGER, priorite TEXT NOT NULL DEFAULT 'normale' CHECK (priorite IN ('basse', 'normale', 'haute')), echeance INTEGER, note TEXT, resolu INTEGER, UNIQUE (site_id, cle));
-- Historique d'un dossier (alerte ou demande d'un commerçant) : qui a fait quoi, quand, et le résultat des contrôles.
CREATE TABLE dossiers_journal (id INTEGER PRIMARY KEY AUTOINCREMENT, genre TEXT NOT NULL, ref INTEGER NOT NULL, ts INTEGER NOT NULL, qui TEXT NOT NULL, action TEXT NOT NULL, detail TEXT);
CREATE INDEX dossiers_journal_ref ON dossiers_journal(genre, ref, ts);
-- Relève : les demandes des commerçants reçoivent aussi un responsable, une priorité, une échéance et une note.
ALTER TABLE changements ADD COLUMN responsable_id INTEGER;
ALTER TABLE changements ADD COLUMN priorite TEXT NOT NULL DEFAULT 'normale';
ALTER TABLE changements ADD COLUMN echeance INTEGER;
ALTER TABLE changements ADD COLUMN note TEXT;
