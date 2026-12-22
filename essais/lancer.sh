#!/bin/bash
# Lance le moteur local (workerd) avec une base neuve, puis tous les essais. Rien ne touche Cloudflare.
#   essais/lancer.sh                      (wrangler pris avec npx)
#   WRANGLER=/chemin/wrangler GARDER=1 essais/lancer.sh    (laisse le moteur ouvert sur le port 8787)
cd "$(dirname "$0")/.." || exit 1
W=${WRANGLER:-npx wrangler}; ETAT=${ETAT:-/tmp/atlas-essais}; export WRANGLER_SEND_METRICS=false CI=1
# Mot de passe de la console pour les essais seulement : il ne quitte pas ce poste (fichier ignoré par git).
[ -f .dev.vars ] || echo "ADMIN_PASSWORD=$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9')" > .dev.vars
# On n'arrête que ce qui écoute sur notre port : un autre moteur (autre port) peut tourner à côté.
arreter() { pkill -f "wrangler dev --env preprod --port 8787" 2>/dev/null; fuser -k 8787/tcp > /dev/null 2>&1; }
arreter; sleep 1; rm -rf "$ETAT"; mkdir -p "$ETAT"
for f in donnees/000*.sql; do $W d1 execute atlas-preprod --env preprod --local --persist-to "$ETAT" --file "$f" > /dev/null || { echo "schéma refusé : $f"; exit 1; }; done
($W dev --env preprod --port 8787 --ip 127.0.0.1 --test-scheduled --persist-to "$ETAT" > "$ETAT/dev.log" 2>&1 &)
for i in $(seq 1 40); do sleep 1; curl -s -o /dev/null http://localhost:8787/client && break; done
node worker/securite.test.mjs && node essais/portail.test.mjs && node essais/bureau.test.mjs && {
  # Un site sur mesure d'essai (commerce inventé) : la console ne sait pas en créer, il est posé dans la base locale.
  node essais/commerces-essai.mjs | grep ebenisterie-estran > "$ETAT/mesure.sql"; $W d1 execute atlas-preprod --env preprod --local --persist-to "$ETAT" --file "$ETAT/mesure.sql" > /dev/null 2>&1
  node essais/equipe.test.mjs && {
    # Phase 2 : les trois sites de démonstration publics, posés dans la base locale pour être modifiables depuis le bureau.
    node essais/vitrines-essai.mjs > "$ETAT/vitrines.sql"; $W d1 execute atlas-preprod --env preprod --local --persist-to "$ETAT" --file "$ETAT/vitrines.sql" > /dev/null 2>&1
    node essais/vitrine.test.mjs; }; }; code=$?
[ -n "$GARDER" ] || arreter
exit $code
