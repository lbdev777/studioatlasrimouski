-- Le cellulaire normalisé (ses 10 derniers chiffres) : c'est l'identifiant de la personne pour entrer par mot de passe.
-- Il est gardé à part pour être comparé par la base elle-même, sans dépendre de la façon dont le numéro a été tapé.
ALTER TABLE comptes ADD COLUMN tel TEXT;
UPDATE comptes SET tel = substr(replace(replace(replace(replace(replace(replace(COALESCE(telephone, ''), ' ', ''), '-', ''), '(', ''), ')', ''), '.', ''), '+', ''), -10)
  WHERE length(replace(replace(replace(replace(replace(replace(COALESCE(telephone, ''), ' ', ''), '-', ''), '(', ''), ')', ''), '.', ''), '+', '')) BETWEEN 10 AND 15;
CREATE INDEX comptes_tel ON comptes (tel);
-- Le ménage des essais se fait par date.
CREATE INDEX essais_mdp_ts ON essais_mdp (ts);
