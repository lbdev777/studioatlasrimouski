// Le seul chemin d'envoi de courriel du Worker. Il n'écrit qu'à la boîte du studio (adresse vérifiée dans Cloudflare) :
// jamais à un commerçant, jamais à un visiteur. En préproduction rien ne part, d'aucune route : la liaison d'envoi n'y
// existe plus (wrangler.jsonc), et ce garde-fou le redit ici pour le jour où quelqu'un la remettrait.
export const postier = (env) => (env.HOTE_PREPROD ? null : env.EMAIL || null);
export const STUDIO = "studioatlasrimouski@gmail.com", EXPEDITEUR = "site@studioatlasrimouski.ca";
// Un avis au studio qui ne doit jamais faire échouer l'action qui le déclenche.
export async function avertir(env, nom, sujet, texte) {
  try { await postier(env)?.send({ to: STUDIO, from: { email: EXPEDITEUR, name: nom }, subject: sujet, text: texte }); }
  catch (e) { console.error("Courriel non envoyé", sujet.slice(0, 60), String(e && e.message || e).slice(0, 160)); }
}
// Les secrets du Worker, séparés par usage. Chacun a son propre secret Cloudflare ; tant qu'il n'est pas posé, l'ancien
// (le mot de passe de la console) sert encore, pour ne rien couper en production avant que le propriétaire les ajoute.
export const secret = (env, nom) => env[nom] || env.ADMIN_PASSWORD || "";
