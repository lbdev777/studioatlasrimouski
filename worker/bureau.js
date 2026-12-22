// Bureau des employés (/employee) : tous les sites du studio en fenêtres, chacune avec le vrai site dedans.
// Mission M01 : la vue d'ensemble seulement. La session est celle de la console (un témoin limité à /employee) ;
// les comptes d'employés, leurs sites assignés et leurs permissions arrivent avec M02. Rien ici n'écrit dans la base.
import { COOKIE_BUREAU, isLogged, jetonApercu, jetonApercuBon } from "./admin.js";
import { renderSite, pageSurMesure, avisPublies, PUBLIC_HEADERS } from "./sites.js";
import { THEMES, palettePerso } from "./design.js";

const ETATS = { enligne: "actif", apercu: "prospect", archive: "suspendu" };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const PRIVE = { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" };
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", ...PRIVE, ...h } });

// Couleurs du site (fond, en-tête, accent) : la fenêtre les montre pendant que le vrai site charge.
function couleurs(theme, texteDesign) {
  let D = null;
  try { D = texteDesign ? JSON.parse(texteDesign) : null; } catch {}
  const T = THEMES[theme] || THEMES.cabinet;
  const c = D && D.palette === "perso" && D.perso ? palettePerso(D.perso) : (T.palettes.find((p) => p.id === (D && D.palette)) || T.palettes[0]).c;
  return { bg: c.bg, hd: c.hd || c.bg, acc: c.acc, fg: c.fg };
}

// Une ligne légère par site : la grande colonne « data » n'est jamais lue en entier (elle pèserait des mégaoctets à 500 sites).
export async function listerSites(env) {
  const { results } = await env.DB.prepare(`SELECT id, slug, nom, theme, statut, domaine, modifie,
    json_extract(data, '$.metier') AS metier, json_extract(data, '$.ville') AS ville,
    json_extract(data, '$.design') AS design, json_extract(data, '$.surMesure') AS mesure
    FROM sites ORDER BY nom COLLATE NOCASE, id`).all();
  // Demandes de changement reçues d'un commerçant et pas encore réglées (l'horloge des 48 heures part de la plus ancienne).
  let attente = [];
  try { attente = (await env.DB.prepare("SELECT site_id, COUNT(*) AS n, MIN(ts) AS t FROM changements WHERE statut = 'recue' GROUP BY site_id").all()).results; } catch {}
  const parSite = new Map(attente.map((x) => [x.site_id, x]));
  return results.map((r) => {
    const a = parSite.get(r.id);
    return {
      id: r.id, nom: r.nom, slug: r.slug, domaine: r.domaine || "", etat: ETATS[r.statut] || "prospect",
      type: THEMES[r.theme] ? r.theme : "cabinet", metier: r.metier || "", ville: r.ville || "",
      c: r.mesure ? null : couleurs(r.theme, r.design), modifie: r.modifie,
      demandes: a ? a.n : 0, depuis: a ? a.t : 0,
    };
  });
}

// Petit pont glissé dans chaque aperçu. La page tourne isolée (bac à sable, sans accès à la session) et ne peut que
// dire au bureau : « je suis affichée », « on a cliqué ce lien », « Échap ». Le bureau lui dit si elle est en vignette
// (sans barre de défilement, remontée en haut) ou agrandie.
// Les liens du menu (« #horaire ») font défiler la page sans changer d'adresse : le bouton Précédent du navigateur
// reste celui du bureau, pas celui du site affiché.
const PONT = `<style>html.atlas-vignette{scrollbar-width:none}html.atlas-vignette::-webkit-scrollbar{display:none}</style><script>(function(){var P=window.parent;if(!P||P===window)return;var R=document.documentElement;R.classList.add("atlas-vignette");function dire(m){try{P.postMessage(m,"*")}catch(e){}}
function pret(){dire({atlas:"pret"})}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",pret);else pret();
document.addEventListener("click",function(e){var a=e.target&&e.target.closest&&e.target.closest("a[href]");if(!a)return;var h=a.getAttribute("href")||"";e.preventDefault();if(h.charAt(0)==="#"){var c=null;try{c=h.length>1?document.getElementById(decodeURIComponent(h.slice(1))):null}catch(x){}if(c)c.scrollIntoView({behavior:"smooth"});else window.scrollTo({top:0,behavior:"smooth"});return}dire({atlas:"lien",href:String(a.href).slice(0,300),texte:(a.textContent||"").trim().slice(0,60)})},true);
document.addEventListener("keydown",function(e){if(e.key==="Escape")dire({atlas:"echap"})});
window.addEventListener("message",function(e){if(e.source!==P||!e.data||e.data.atlas!=="vue")return;R.classList.toggle("atlas-vignette",!e.data.grande);if(!e.data.grande)window.scrollTo(0,0)});})();</script>`;

// Préproduction seulement : tout l'hôte y est derrière Cloudflare Access, qui refuse les polices demandées par un cadre
// isolé (une police part toujours sans témoin). On les glisse donc dans la page. En production, les polices sont publiques.
async function policesDedans(env, url, html) {
  const noms = [...new Set([...html.matchAll(/url\((\/(?:exemples\/)?fonts\/[a-z0-9-]+\.woff2?)\)/g)].map((m) => m[1]))].slice(0, 6);
  for (const n of noms) {
    const r = await env.ASSETS.fetch(new Request(url.origin + n));
    if (!r.ok) continue;
    const o = new Uint8Array(await r.arrayBuffer());
    let b = "";
    for (let i = 0; i < o.length; i += 0x8000) b += String.fromCharCode.apply(null, o.subarray(i, i + 0x8000));
    html = html.replaceAll(`url(${n})`, `url(data:font/${n.endsWith("2") ? "woff2" : "woff"};base64,${btoa(b)})`);
  }
  return html;
}

async function apercu(request, env, url, id) {
  const row = await env.DB.prepare("SELECT * FROM sites WHERE id = ?").bind(id).first();
  if (!row) return new Response("Site introuvable.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", ...PRIVE } });
  // Ce que le public voit : le site en ligne pour un client, le lien privé (avec son bandeau) pour un prospect.
  const mode = row.statut === "enligne" ? "enligne" : "apercu";
  let html = await pageSurMesure(env, url, row, mode, false);
  if (!html) {
    row.avis = await avisPublies(env, row);
    html = renderSite(row, { mode, origine: row.statut === "enligne" && row.domaine ? `https://${row.domaine}` : url.origin, suivi: false });
  }
  const i = html.lastIndexOf("</body>");
  html = i < 0 ? html + PONT : html.slice(0, i) + PONT + html.slice(i);
  let csp = PUBLIC_HEADERS["content-security-policy"] + "; frame-ancestors 'self'";
  if (env.HOTE_PREPROD && request.headers.has("cf-access-jwt-assertion")) { html = await policesDedans(env, url, html); csp = csp.replace("font-src 'self'", "font-src 'self' data:"); }
  return new Response(html, { headers: { ...PUBLIC_HEADERS, ...PRIVE, "content-security-policy": csp } });
}

const I = (d, plus = "") => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${plus}><path d="${d}"/></svg>`;
const ICONES = {
  loupe: "M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM15.5 15.5 20 20",
  retour: "M14 6l-6 6 6 6",
  avant: "M10 6l6 6-6 6",
  ordinateur: "M3 5h18v11H3zM9 20h6M12 16v4",
  tablette: "M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM11 18h2",
  cellulaire: "M8 2.5h8a1 1 0 0 1 1 1v17a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-17a1 1 0 0 1 1-1ZM11 18.5h2",
  actualiser: "M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7",
  onglet: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  crayon: "M4 20l1-5L16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 2ZM14.5 5.5l3 3",
};
const LOGO = '<svg width="30" height="26" viewBox="0 0 46 40" aria-hidden="true"><path d="M6 6h32a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H20l-8 7v-7H6a6 6 0 0 1-6-6V12a6 6 0 0 1 6-6z" fill="#A9D9EC"/><text x="22" y="25" text-anchor="middle" font-family="Overpass,Arial,sans-serif" font-weight="900" font-size="17" fill="#0B1B33">a</text></svg>';

// Seules nos propres feuilles et nos propres scripts tournent ici ; les aperçus sont les seuls cadres permis.
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

function page(donnees) {
  // « < » échappé : le texte d'un commerce ne peut pas refermer la balise de données.
  const brut = JSON.stringify(donnees).replace(/</g, "\\u003c");
  return `<!DOCTYPE html><html lang="fr-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><meta name="color-scheme" content="dark"><meta name="theme-color" content="#0B1B33">
<title>Bureau · Studio Atlas</title><link rel="icon" href="/favicon.svg">
<link rel="preload" href="/fonts/overpass-700.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/employee.css"><script src="/employee.js" defer></script></head>
<body${donnees.essai ? ' class="essai"' : ""}>
<a class="saut" href="#fenetres">Aller aux sites</a>
${donnees.essai ? '<p class="ruban"><strong>Préproduction.</strong> Tous les commerces affichés ici sont inventés pour les essais. Aucun n’est un client.</p>' : ""}
<header class="barre">
<a class="marque" href="/employee" aria-label="Bureau Studio Atlas">${LOGO}<span>Bureau</span></a>
<label class="cherche">${I(ICONES.loupe)}<span class="cache">Rechercher un site</span><input id="q" type="search" placeholder="Rechercher un site" autocomplete="off" spellcheck="false" enterkeyhint="search"><kbd aria-hidden="true">/</kbd></label>
<div class="reglages">
<label class="taille" title="Taille des fenêtres"><span class="cache">Taille des fenêtres</span><i class="petit" aria-hidden="true"></i><input id="taille" type="range" min="200" max="720" step="10" value="400"><i class="grand" aria-hidden="true"></i></label>
<a class="discret" href="/admin">Console</a>
</div>
</header>
<nav class="filtres" aria-label="Filtres">
<div class="etats" role="group" aria-label="État des sites">
<button type="button" data-etat="" aria-pressed="true">Tous <b></b></button><button type="button" data-etat="actif" aria-pressed="false">Clients actifs <b></b></button><button type="button" data-etat="prospect" aria-pressed="false">Prospects <b></b></button><button type="button" data-etat="suspendu" aria-pressed="false">Suspendus <b></b></button>
</div>
<label class="type"><span>Type de commerce</span><select id="type"><option value="">Tous</option></select></label>
</nav>
<main id="fenetres" tabindex="-1"></main>
<footer class="pied">
<p class="touches" aria-label="Raccourcis clavier"><span><kbd>/</kbd> rechercher</span><span><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> parcourir</span><span><kbd>Entrée</kbd> agrandir</span><span><kbd>Échap</kbd> revenir</span></p>
<p>Chaque fenêtre affiche le vrai site, chargé en direct. <a href="/admin/logout">Fermer la session</a></p>
</footer>
<button type="button" id="retour" class="retour" data-action="fermer" title="Revenir au bureau (Échap)" hidden>${I(ICONES.retour)}<span>Bureau</span></button>
<div id="outils" class="outils" hidden>
<div class="appareils" role="group" aria-label="Largeur de l’écran">
<button type="button" data-appareil="ordinateur" aria-pressed="true" title="Ordinateur">${I(ICONES.ordinateur)}<span>Ordinateur</span></button><button type="button" data-appareil="tablette" aria-pressed="false" title="Tablette">${I(ICONES.tablette)}<span>Tablette</span></button><button type="button" data-appareil="cellulaire" aria-pressed="false" title="Cellulaire">${I(ICONES.cellulaire)}<span>Cellulaire</span></button>
</div>
<button type="button" class="outil" data-action="actualiser" title="Actualiser l’aperçu (R)" aria-label="Actualiser l’aperçu">${I(ICONES.actualiser)}</button>
<a class="outil" data-action="onglet" target="_blank" rel="noopener" title="Ouvrir dans un onglet" aria-label="Ouvrir dans un onglet">${I(ICONES.onglet)}</a>
<a class="outil plein" data-action="modifier" target="_blank" rel="noopener">${I(ICONES.crayon)}<span>Modifier</span></a>
<span class="rang"><button type="button" class="outil" data-action="precedent" title="Site précédent (←)" aria-label="Site précédent">${I(ICONES.retour)}</button><output id="rang"></output><button type="button" class="outil" data-action="suivant" title="Site suivant (→)" aria-label="Site suivant">${I(ICONES.avant)}</button></span>
</div>
<div id="avis" class="avis" role="status" hidden></div>
<script type="application/json" id="donnees">${brut}</script>
</body></html>`;
}

export async function handleBureau(request, env, url) {
  const p = url.pathname.replace(/\/+$/, "");
  const voulu = p === "/employee" || p === "/employee/etat" || /^\/employee\/apercu\/\d{1,9}$/.test(p);
  if (!voulu || !env.DB) return new Response("Introuvable", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", ...PRIVE } });
  if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: { allow: "GET, HEAD", ...PRIVE } });
  const estApercu = p.startsWith("/employee/apercu/");
  if (!(await isLogged(request, env, COOKIE_BUREAU)) && !(estApercu && (await jetonApercuBon(env, url.searchParams.get("j"))))) {
    // La page mène à la connexion de la console ; les données et les aperçus refusent sans rien montrer.
    return p === "/employee" ? new Response(null, { status: 303, headers: { location: "/admin/bureau", ...PRIVE } })
      : new Response("Session requise.", { status: 401, headers: { "content-type": "text/plain; charset=utf-8", ...PRIVE } });
  }
  if (estApercu) return apercu(request, env, url, +p.slice(17));
  const jeton = await jetonApercu(env);
  // M01 : la seule session est celle du propriétaire du studio, qui voit tout et peut tout modifier.
  const donnees = { sites: await listerSites(env), types: Object.fromEntries(Object.entries(THEMES).map(([k, t]) => [k, t.nom])), droits: { modifier: true }, essai: !!env.HOTE_PREPROD };
  if (p === "/employee/etat") {
    // Interrogé toutes les quelques secondes : sans changement, la réponse est vide (304).
    const empreinte = [...new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(JSON.stringify([donnees.sites, donnees.droits]))))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const etag = `"${empreinte}"`, h = { etag, "x-atlas-jeton": jeton };   // le jeton est renouvelé à chaque passage
    if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: { ...h, ...PRIVE } });
    return json(donnees, 200, h);
  }
  return new Response(page({ ...donnees, jeton }), { headers: { "content-type": "text/html; charset=utf-8", ...PRIVE, "content-security-policy": CSP, "x-frame-options": "DENY", "referrer-policy": "same-origin" } });
}
