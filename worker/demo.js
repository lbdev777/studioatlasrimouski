// Démonstration publique du portail : un commerce inventé, le vrai formulaire du portail et le vrai moteur de sites.
// Rien n'est enregistré nulle part : le formulaire envoie ses valeurs au cadre voisin, qui redessine le site avec.
// Les pages qui montrent les deux cadres côte à côte sont /demo.html, /demo-garage.html et /demo-salon.html (outils/site.py).

import { renderSite, PUBLIC_HEADERS, pageSurMesure, lireData } from "./sites.js";
import { PHOTOS } from "./photos.js";
import { SECTIONS, FORMS, page, ENTETES } from "./portail.js";

const photos = (dossier, n) => PHOTOS.filter((x) => x.k.startsWith(dossier)).slice(0, n).map((x) => x.k);
const semaine = (o, f, fermes) => Object.fromEntries(["lun", "mar", "mer", "jeu", "ven", "sam", "dim"].filter((k) => !fermes.includes(k)).map((k) => [k, [o, f]]));
const commun = { ville: "Rimouski", adresse: "100, rue de l'Exemple", codepostal: "G5L 0A0", mention: true };
export const DEMOS = {
  restaurant: { nom: "Café du Quai", theme: "bistro", data: { ...commun, metier: "Restaurant", accroche: "Cuisine de la mer et du terroir, au bord du fleuve.", telephone: "418 555-0134", horaire: semaine("11:00", "21:00", ["lun"]), photos: photos("bistro/", 5),
    services: [{ n: "Chaudrée de palourdes", d: "Bacon, pommes de terre", p: "9,50 $" }, { n: "Hamburger du Havre", d: "Boeuf, cheddar fort, frites maison", p: "14,99 $" }, { n: "Fish and chips", d: "Morue, sauce tartare", p: "19 $" }, { n: "Pouding chômeur", d: "Sirop d'érable", p: "8 $" }] } },
  garage: { nom: "Mécanique du Phare", theme: "atelier", data: { ...commun, metier: "Garage", accroche: "Mécanique générale, pneus et freins.", telephone: "418 555-0167", horaire: semaine("08:00", "17:00", ["sam", "dim"]), photos: photos("garage/", 4),
    services: [{ n: "Changement d'huile", d: "Huile synthétique, filtre, inspection en 20 points", p: "69 $" }, { n: "Pose de pneus", d: "Quatre pneus sur jantes", p: "60 $" }, { n: "Inspection des freins", d: "", p: "49 $" }, { n: "Diagnostic électronique", d: "", p: "95 $" }] } },
  salon: { nom: "Coiffure Embruns", theme: "salon", data: { ...commun, metier: "Salon de coiffure", accroche: "Coupe, couleur et mise en plis.", telephone: "418 555-0121", horaire: semaine("09:00", "18:00", ["dim", "lun"]), photos: photos("salon/", 3),
    services: [{ n: "Coupe femme", d: "Shampoing et mise en plis", p: "45 $" }, { n: "Coupe homme", d: "", p: "28 $" }, { n: "Coloration", d: "", p: "à partir de 85 $" }, { n: "Mèches", d: "", p: "à partir de 110 $" }] } },
};
// Ces deux pages s'affichent dans un cadre de notre propre page de démonstration, et nulle part ailleurs.
const CADRE = { "x-frame-options": "SAMEORIGIN", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" };

export function handleDemo(request, url) {
  const m = Object.hasOwn(DEMOS, url.searchParams.get("m") || "") ? url.searchParams.get("m") : "restaurant", demo = DEMOS[m], d = structuredClone(demo.data);
  if (url.pathname === "/demo/portail") {
    const menu = demo.theme === "bistro";
    return new Response(page(menu ? "Menu et prix" : "Services et prix", `<p class="note">Démonstration : rien n'est enregistré, et ce commerce est inventé.</p>
<h1>${menu ? "Menu et prix" : "Services et prix"}</h1><p class="sous">Changez un prix ou ajoutez une ligne, puis touchez « Mettre en ligne ».</p>
<form method="get" action="/demo/site#services" target="site-demo" data-demo><input type="hidden" name="m" value="${m}">${FORMS.prix(d)}
<label>Annonce en haut du site (facultatif)<input name="annonce" maxlength="120" placeholder="Exemple : fermé du 24 au 26 décembre"></label>
<div class="barre"><button class="btn" type="submit">Mettre en ligne</button><span class="retourjs" role="status" aria-live="polite"></span></div></form>`, { vitrine: demo.nom }),
      { headers: { "content-type": "text/html; charset=utf-8", ...ENTETES, ...CADRE, "content-security-policy": ENTETES["content-security-policy"].replace("frame-ancestors 'none'", "frame-ancestors 'self'") } });
  }
  if (url.pathname === "/demo/site") {
    // Les valeurs ne sont prises que si elles viennent de notre page de démonstration : un lien fabriqué ailleurs montre le site d'origine.
    const sfs = request.headers.get("sec-fetch-site"), sp = url.searchParams;
    const deChezNous = sfs ? sfs === "same-origin" : (request.headers.get("referer") || "").startsWith(url.origin + "/demo");
    if (deChezNous && sp.has("n")) {
      const r = SECTIONS.prix.lire(sp, d);
      if (!r.erreurs.length) Object.assign(d, r.champs);
      d.annonce = SECTIONS.annonce.lire(sp, d).champs.annonce;
    }
    const row = { id: 0, slug: "demo", nom: demo.nom, theme: demo.theme, statut: "apercu", domaine: null, data: JSON.stringify(d), cree: 0, modifie: 0 };
    return new Response(renderSite(row, { mode: "demo", origine: url.origin }), { headers: { ...PUBLIC_HEADERS, ...CADRE } });
  }
  return null;
}

// Vitrines publiques : trois commerces inventés, chacun avec son propre site sur mesure (sur-mesure/<slug>/), à /exemples/<slug>.
// Si la base contient la ligne « vitrine-<slug> » et qu'elle pointe vers la même page, ses valeurs publiées servent (on la modifie donc
// depuis le bureau, comme un vrai site). Sinon, les valeurs par défaut de champs.json : la vitrine n'a besoin d'aucune donnée pour exister.
// Ces lignes sont distinctes des commerces d'essai du même nom (essais/commerces-essai.mjs), qui gardent le moteur ordinaire.
export const VITRINES = { "salon-maree": "Salon Marée", "bistro-du-havre": "Bistro du Havre", "garage-boreal": "Garage Boréal" };
export async function handleVitrine(request, env, url) {
  const m = url.pathname.match(/^\/exemples\/([a-z0-9-]+)$/);
  if (!m || !Object.hasOwn(VITRINES, m[1]) || (request.method !== "GET" && request.method !== "HEAD")) return null;
  const chemin = "sur-mesure/" + m[1] + "/index.html";
  let row = null;
  try { if (env.DB) row = await env.DB.prepare("SELECT slug, nom, data FROM sites WHERE slug = ? AND statut != 'archive'").bind("vitrine-" + m[1]).first(); } catch (e) { console.error("Vitrine : base illisible", e); }
  row = row && lireData(row).surMesure === chemin ? { ...row, nom: VITRINES[m[1]] } : { slug: m[1], nom: VITRINES[m[1]], data: JSON.stringify({ surMesure: chemin }) };
  const html = await pageSurMesure(env, url, row, url.searchParams.has("cadre") ? "cadre" : "demo");
  if (!html) return null;
  return new Response(html, { headers: { ...PUBLIC_HEADERS, "content-security-policy": PUBLIC_HEADERS["content-security-policy"] + "; frame-ancestors 'self'", "x-frame-options": "SAMEORIGIN", "x-robots-tag": "noindex, follow", "cache-control": "no-cache" } });
}
