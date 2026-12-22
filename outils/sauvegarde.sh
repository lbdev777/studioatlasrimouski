#!/bin/bash
# Sauvegarde indépendante de Cloudflare : la base (D1) exportée en SQL et les photos (KV) copiées sur ce poste.
# Elle complète l'historique de Cloudflare (D1 Time Travel : 7 jours sur le forfait gratuit) et couvre ce qu'il ne
# couvre pas : les photos, qui n'ont aucun historique. Rien n'est modifié en ligne.
#
#   outils/sauvegarde.sh              production (base atlas-admin, photos atlas-images)
#   outils/sauvegarde.sh preprod      préproduction
#   LOCAL=/chemin/etat outils/sauvegarde.sh preprod    base locale des essais (pour vérifier le script)
#
# À lancer par le propriétaire, connecté à Cloudflare (npx wrangler login), à un moment calme : la base ne répond
# pas pendant les quelques secondes de son export. Le dossier produit contient des données de clients : il se garde
# hors du dépôt (il est ignoré par git), sur un disque chiffré, et ne se partage pas.
set -euo pipefail
cd "$(dirname "$0")/.."
W=${WRANGLER:-npx wrangler}; ENV=${1:-}; export WRANGLER_SEND_METRICS=false
if [ "$ENV" = "preprod" ]; then BASE=atlas-preprod; CIBLE="--env preprod"; else BASE=atlas-admin; CIBLE=""; ENV=production; fi
if [ -n "${LOCAL:-}" ]; then OU="--local --persist-to $LOCAL"; else OU="--remote"; fi
D="sauvegardes/$ENV-$(date +%Y-%m-%d-%H%M)"; mkdir -p "$D/photos"

echo "Base $BASE → $D/base.sql"
$W d1 export "$BASE" $CIBLE $OU --output "$D/base.sql" > "$D/export.log" 2>&1 || { echo "Export de la base refusé : voir $D/export.log"; exit 1; }

echo "Photos → $D/photos/"
$W kv key list --binding IMAGES $CIBLE $OU > "$D/photos.json" 2>> "$D/export.log" || { echo "Liste des photos refusée : voir $D/export.log"; exit 1; }
n=0
for cle in $(node -e 'for (const k of JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))) console.log(k.name)' "$D/photos.json"); do
  mkdir -p "$D/photos/$(dirname "$cle")"
  $W kv key get --binding IMAGES $CIBLE $OU "$cle" > "$D/photos/$cle" 2>> "$D/export.log" && n=$((n + 1)) || echo "photo non copiée : $cle"
done

# Preuve que la sauvegarde se relit : la base exportée est rechargée dans une base SQLite vide, et on compte ses commerces.
if command -v sqlite3 > /dev/null; then
  sites=$(sqlite3 :memory: ".read $D/base.sql" "SELECT COUNT(*) FROM sites;" 2> /dev/null || echo "illisible")
  echo "Relecture : $sites commerces dans la base exportée."
fi
echo "Terminé : $(du -sh "$D" | cut -f1), $n photos. Dossier : $D"
