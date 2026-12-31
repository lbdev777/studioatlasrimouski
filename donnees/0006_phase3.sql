-- Phase 3 : demandes d'aperçu, centre de demandes (dossiers, conversation, pièces jointes), compteurs de la garantie,
-- quotas, remboursements, modifications du commerçant en attente de confirmation, intégration d'un nouveau client.
-- S'applique après 0005. Rien n'est supprimé : la table changements garde ses lignes et reçoit de nouvelles colonnes.

-- Demande d'aperçu personnalisé : ce que le formulaire public envoie en plus du message (JSON).
ALTER TABLE messages ADD COLUMN details TEXT;

-- Un changement demandé devient un dossier. statut reste « recue | faite | refusee » ; etat précise un dossier ouvert.
ALTER TABLE changements ADD COLUMN etat TEXT NOT NULL DEFAULT 'recue';      -- recue | traitement | attente (attend le commerçant)
ALTER TABLE changements ADD COLUMN genre TEXT NOT NULL DEFAULT 'simple';    -- simple (quota, garantie) | hors (hors forfait) | correction (erreur du studio)
ALTER TABLE changements ADD COLUMN canal TEXT NOT NULL DEFAULT 'portail';   -- portail | texto | courriel | telephone
ALTER TABLE changements ADD COLUMN saisie TEXT;          -- qui, au studio, a inscrit une demande reçue hors du portail
ALTER TABLE changements ADD COLUMN complet INTEGER;      -- moment où tout le nécessaire a été reçu : départ des 48 heures
ALTER TABLE changements ADD COLUMN vue INTEGER;          -- première consultation par le studio
ALTER TABLE changements ADD COLUMN pris INTEGER;         -- moment où quelqu'un du studio en a pris la charge
ALTER TABLE changements ADD COLUMN pris_par TEXT;        -- son nom, tel que le commerçant le voit
ALTER TABLE changements ADD COLUMN repondu INTEGER;      -- première réponse du studio
ALTER TABLE changements ADD COLUMN suspendu INTEGER;     -- début de l'attente en cours
ALTER TABLE changements ADD COLUMN reste INTEGER;        -- temps qui restait au début de l'attente (ms)
ALTER TABLE changements ADD COLUMN attentes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE changements ADD COLUMN mois TEXT;            -- AAAA-MM auquel la modification est comptée
ALTER TABLE changements ADD COLUMN minutes INTEGER;      -- temps passé, pour suivre la rentabilité
ALTER TABLE changements ADD COLUMN prix REAL;            -- prix proposé pour un travail hors forfait
ALTER TABLE changements ADD COLUMN prix_etat TEXT;       -- propose | accepte | refuse
UPDATE changements SET complet = ts WHERE complet IS NULL;
UPDATE changements SET echeance = ts + 172800000 WHERE echeance IS NULL;
UPDATE changements SET mois = strftime('%Y-%m', ts / 1000, 'unixepoch', '-5 hours') WHERE mois IS NULL;

CREATE TABLE IF NOT EXISTS dossier_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, dossier_id INTEGER NOT NULL REFERENCES changements(id) ON DELETE CASCADE,
  ts INTEGER NOT NULL, cote TEXT NOT NULL CHECK (cote IN ('client', 'studio')), auteur TEXT NOT NULL, compte_id INTEGER, texte TEXT NOT NULL,
  lu INTEGER);                                           -- moment où l'autre côté a ouvert le dossier après ce message
CREATE INDEX IF NOT EXISTS dossier_messages_dossier ON dossier_messages(dossier_id, ts);
-- Les demandes d'avant la phase 3 deviennent des dossiers : leur texte d'origine ouvre la conversation.
INSERT INTO dossier_messages (dossier_id, ts, cote, auteur, compte_id, texte)
  SELECT c.id, c.ts, 'client', COALESCE(k.nom, 'Commerçant'), c.compte_id, c.texte FROM changements c LEFT JOIN comptes k ON k.id = c.compte_id
  WHERE NOT EXISTS (SELECT 1 FROM dossier_messages m WHERE m.dossier_id = c.id);
-- Pièces jointes : les octets sont dans le stockage des photos, sous une clé privée que /img ne sert jamais.
CREATE TABLE IF NOT EXISTS dossier_pieces (id INTEGER PRIMARY KEY AUTOINCREMENT, dossier_id INTEGER NOT NULL REFERENCES changements(id) ON DELETE CASCADE,
  message_id INTEGER, site_id INTEGER NOT NULL, cle TEXT NOT NULL UNIQUE, type TEXT NOT NULL, taille INTEGER NOT NULL, ts INTEGER NOT NULL, cote TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS dossier_pieces_dossier ON dossier_pieces(dossier_id);

-- Un mois n'est remboursé qu'une fois par commerce (règle de la garantie).
CREATE TABLE IF NOT EXISTS remboursements (id INTEGER PRIMARY KEY AUTOINCREMENT, site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE, mois TEXT NOT NULL,
  dossier_id INTEGER, montant REAL NOT NULL DEFAULT 0, statut TEXT NOT NULL DEFAULT 'a_verifier' CHECK (statut IN ('a_verifier', 'confirme', 'effectue', 'credite', 'refuse')),
  note TEXT, cree INTEGER NOT NULL, modifie INTEGER NOT NULL, UNIQUE (site_id, mois));

-- Modification préparée par un commerçant, pas encore confirmée : il voit l'aperçu, puis confirme ou annule.
CREATE TABLE IF NOT EXISTS attentes_client (site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE, compte_id INTEGER NOT NULL REFERENCES comptes(id) ON DELETE CASCADE,
  section TEXT NOT NULL, champs TEXT NOT NULL, base INTEGER NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (site_id, compte_id));

-- Intégration d'un nouveau client : ce que le commerçant a fourni, étape par étape, et l'approbation de son aperçu.
CREATE TABLE IF NOT EXISTS integrations (site_id INTEGER PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE, data TEXT NOT NULL DEFAULT '{}',
  approuve INTEGER, approuve_etat INTEGER, approuve_par INTEGER, modifie INTEGER NOT NULL);

-- Relation commerciale : un client de la liste est relié à son site.
ALTER TABLE clients ADD COLUMN site_id INTEGER;
ALTER TABLE clients ADD COLUMN details TEXT;
