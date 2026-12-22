-- Base de Studio Atlas (D1). État de la production au 21 décembre 2026, relevé dans sqlite_master.
-- Sert à créer un environnement neuf (développement, préproduction). La production a déjà ces tables.
CREATE TABLE IF NOT EXISTS admin_ips (ip_h TEXT PRIMARY KEY, dernier INTEGER);
CREATE TABLE IF NOT EXISTS clients (id INTEGER PRIMARY KEY AUTOINCREMENT, nom TEXT NOT NULL, forfait TEXT, prix_mois REAL DEFAULT 0, debut TEXT, site TEXT, telephone TEXT, notes TEXT, actif INTEGER DEFAULT 1, cree INTEGER);
CREATE TABLE IF NOT EXISTS evenements (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, jour TEXT, session TEXT, visiteur TEXT, ip_h TEXT, moi INTEGER DEFAULT 0, page TEXT, type TEXT, label TEXT, cible TEXT, robot INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS login_echecs (id INTEGER PRIMARY KEY AUTOINCREMENT, ip_h TEXT NOT NULL, ts INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, nom TEXT, entreprise TEXT, courriel TEXT, telephone TEXT, message TEXT, infolettre INTEGER DEFAULT 0, traite INTEGER DEFAULT 0, spam INTEGER NOT NULL DEFAULT 0, raison TEXT, config TEXT);
CREATE TABLE IF NOT EXISTS presence (session TEXT PRIMARY KEY, visiteur TEXT, ip_h TEXT, moi INTEGER DEFAULT 0, page TEXT, debut INTEGER, dernier INTEGER, pages INTEGER DEFAULT 1, source TEXT, appareil TEXT, navigateur TEXT, os TEXT, ville TEXT, region TEXT, pays TEXT, cp TEXT, fai TEXT, lat REAL, lon REAL, scroll INTEGER DEFAULT 0, actif_ms INTEGER DEFAULT 0, nb_visites INTEGER, robot INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS site_avis (id INTEGER PRIMARY KEY AUTOINCREMENT, site_id INTEGER NOT NULL, ts INTEGER NOT NULL, nom TEXT NOT NULL, note INTEGER NOT NULL, texte TEXT, statut TEXT NOT NULL DEFAULT 'attente');
CREATE TABLE IF NOT EXISTS site_demandes (id INTEGER PRIMARY KEY AUTOINCREMENT, site_id INTEGER NOT NULL, ts INTEGER NOT NULL, type TEXT, nom TEXT, telephone TEXT, courriel TEXT, contenu TEXT, traite INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS site_vues (id INTEGER PRIMARY KEY AUTOINCREMENT, site_id INTEGER NOT NULL, ts INTEGER NOT NULL, appareil TEXT, ville TEXT);
CREATE TABLE IF NOT EXISTS sites (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, nom TEXT NOT NULL, theme TEXT NOT NULL DEFAULT 'atelier', statut TEXT NOT NULL DEFAULT 'apercu', domaine TEXT, data TEXT NOT NULL DEFAULT '{}', notes TEXT, vues INTEGER NOT NULL DEFAULT 0, premiere_vue INTEGER, derniere_vue INTEGER, notifie INTEGER, cree INTEGER NOT NULL, modifie INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS visites (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, jour TEXT NOT NULL, page TEXT NOT NULL, source TEXT, visiteur TEXT NOT NULL, appareil TEXT, session TEXT, ip_h TEXT, moi INTEGER DEFAULT 0, navigateur TEXT, os TEXT, ville TEXT, region TEXT, pays TEXT, pv TEXT, duree_ms INTEGER DEFAULT 0, scroll INTEGER DEFAULT 0, cp TEXT, fai TEXT, lat REAL, lon REAL, nb_visites INTEGER, robot INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS evenements_jour ON evenements(jour);
CREATE INDEX IF NOT EXISTS evenements_session ON evenements(session);
CREATE INDEX IF NOT EXISTS login_echecs_ip ON login_echecs(ip_h, ts);
CREATE INDEX IF NOT EXISTS presence_dernier ON presence(dernier);
CREATE INDEX IF NOT EXISTS site_avis_site ON site_avis(site_id, statut, ts);
CREATE INDEX IF NOT EXISTS site_demandes_site ON site_demandes(site_id, ts);
CREATE INDEX IF NOT EXISTS site_vues_site ON site_vues(site_id, ts);
CREATE UNIQUE INDEX IF NOT EXISTS sites_domaine ON sites(domaine) WHERE domaine IS NOT NULL;
CREATE INDEX IF NOT EXISTS visites_jour ON visites(jour);
CREATE INDEX IF NOT EXISTS visites_pv ON visites(pv);
CREATE INDEX IF NOT EXISTS visites_session ON visites(session);
CREATE INDEX IF NOT EXISTS visites_ts ON visites(ts);
