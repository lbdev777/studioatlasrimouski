-- Atlas Console : le temps passé à vendre, noté par commerce.
-- C'est la mesure qui manque au simulateur financier : combien d'heures de vente pour un client signé.
CREATE TABLE temps_vente (id INTEGER PRIMARY KEY AUTOINCREMENT, site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE, ts INTEGER NOT NULL, minutes INTEGER NOT NULL, note TEXT);
CREATE INDEX temps_vente_site ON temps_vente (site_id, ts);
