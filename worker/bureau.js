// Bureau de l'équipe (/employee) : les sites en fenêtres, chacune avec le vrai site dedans, et tout le travail qui s'y fait :
// alertes d'Atlas Monitor, dossiers, éditeur visuel, versions. Le propriétaire y voit tout ; un employé, ses sites assignés.
// Chaque requête repasse par identite() et peut() : aucun droit n'est décidé dans le navigateur.
import { identite, peut, jeton, jetonPour, pagesEquipe, enService } from "./equipe.js";
import { PUBLIC_HEADERS } from "./sites.js";
import { THEMES, palettePerso } from "./design.js";
import { rendu, dossiersDe, agir, controlerSurDemande } from "./moniteur.js";
import * as E from "./edition.js";
import * as D from "./dossiers.js";
import * as S from "./studio-dossiers.js";
import { CSS as CSS_CONSOLE, FONTS } from "./admin.js";

const ETATS = { enligne: "actif", apercu: "prospect", archive: "suspendu" };
const PRIVE = { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" };
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", ...PRIVE, ...h } });
const texte = (t, status) => new Response(t, { status, headers: { "content-type": "text/plain; charset=utf-8", ...PRIVE } });

// Couleurs du site (fond, en-tête, accent) : la fenêtre les montre pendant que le vrai site charge.
function couleurs(theme, texteDesign) {
  let D = null;
  try { D = texteDesign ? JSON.parse(texteDesign) : null; } catch {}
  const T = THEMES[theme] || THEMES.cabinet;
  const c = D && D.palette === "perso" && D.perso ? palettePerso(D.perso) : (T.palettes.find((p) => p.id === (D && D.palette)) || T.palettes[0]).c;
  return { bg: c.bg, hd: c.hd || c.bg, acc: c.acc, fg: c.fg };
}

// Une ligne légère par site que cette personne a le droit de voir, avec l'état d'Atlas Monitor et les dossiers ouverts.
export async function listerSites(env, qui) {
  const DB = env.DB, ou = qui.proprio ? "" : "WHERE s.id IN (SELECT site_id FROM affectations WHERE employe_id = ?1)", lier = (q) => (qui.proprio ? q : q.bind(qui.id));
  const [sites, attente, alertes, brouillons] = await DB.batch([
    lier(DB.prepare(`SELECT s.id, s.slug, s.nom, s.theme, s.statut, s.domaine, s.modifie, c.ts AS verifie, c.vu AS verifie_etat,
      json_extract(s.data, '$.metier') AS metier, json_extract(s.data, '$.ville') AS ville, json_extract(s.data, '$.design') AS design, json_extract(s.data, '$.surMesure') AS mesure
      FROM sites s LEFT JOIN controles c ON c.site_id = s.id ${ou} ORDER BY s.nom COLLATE NOCASE, s.id`)),
    DB.prepare("SELECT site_id, COUNT(*) AS n, MIN(COALESCE(echeance, ts + 172800000)) AS t FROM changements WHERE statut = 'recue' GROUP BY site_id"),
    DB.prepare("SELECT a.id, a.site_id, a.element, a.cible, a.statut, a.priorite, a.echeance, e.nom AS responsable FROM alertes a LEFT JOIN employes e ON e.id = a.responsable_id WHERE a.statut != 'resolue' ORDER BY a.detecte"),
    DB.prepare("SELECT site_id, auteur FROM brouillons"),
  ]);
  const dem = new Map(attente.results.map((x) => [x.site_id, x])), bro = new Map(brouillons.results.map((x) => [x.site_id, x.auteur]));
  // L'ordre des noms se fait ici : la base classe « Ébénisterie » après « Z ».
  return sites.results.sort((a, b) => a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }) || a.id - b.id).map((r) => ({
    id: r.id, nom: r.nom, slug: r.slug, domaine: r.domaine || "", etat: ETATS[r.statut] || "prospect", type: THEMES[r.theme] ? r.theme : "cabinet", metier: r.metier || "", ville: r.ville || "",
    c: r.mesure ? null : couleurs(r.theme, r.design), mesure: !!r.mesure, modifie: r.modifie,
    // « verifie » : l'heure du dernier contrôle, seulement s'il porte sur l'état actuel du site. Jamais contrôlé = 0, et le bureau le dit.
    verifie: r.verifie && r.verifie_etat === r.modifie ? r.verifie : 0, controle: r.verifie || 0,
    alertes: alertes.results.filter((a) => a.site_id === r.id).map(({ site_id, ...a }) => a),
    demandes: dem.get(r.id)?.n || 0, echeance: dem.get(r.id)?.t || 0, brouillon: bro.get(r.id) || "",
  }));
}
// La liste de l'équipe (noms, horaires, affectations) ne sert qu'au propriétaire : un employé ne la reçoit pas.
async function equipe(env, qui) {
  if (!qui.proprio) return [];
  const { results } = await env.DB.prepare("SELECT e.id, e.nom, e.service, (SELECT group_concat(site_id) FROM affectations a WHERE a.employe_id = e.id) AS sites FROM employes e WHERE e.actif = 1 ORDER BY e.nom COLLATE NOCASE").all();
  return results.map((e) => ({ id: e.id, nom: e.nom, enService: enService(e.service), sites: String(e.sites || "").split(",").filter(Boolean).map(Number) }));
}

// Petit pont glissé dans chaque aperçu. La page tourne isolée (bac à sable, sans accès à la session) et ne peut que parler au
// bureau : « je suis affichée », « on a cliqué ce lien », « on a choisi cette section », « Échap ». Le bureau lui dit si elle est
// en vignette ou agrandie, en édition ou non, et quel élément montrer. Les liens du menu font défiler la page sans changer
// d'adresse : le bouton Précédent du navigateur reste celui du bureau.
const PONT = `<style>html.atlas-vignette{scrollbar-width:none}html.atlas-vignette::-webkit-scrollbar{display:none}
.atlas-fautif{outline:4px solid #C63D24!important;outline-offset:4px!important;box-shadow:0 0 0 12px rgba(198,61,36,.28)!important}
html.atlas-edition [data-bloc],html.atlas-edition [data-champ]{cursor:pointer}
html.atlas-edition [data-bloc]:hover,html.atlas-edition [data-champ]:hover{outline:2px dashed #123A6B;outline-offset:-2px}
html.atlas-edition .atlas-choisi{outline:3px solid #123A6B!important;outline-offset:-3px}</style>
<script>(function(){var P=window.parent;if(!P||P===window)return;var R=document.documentElement;R.classList.add("atlas-vignette");
function dire(m){try{P.postMessage(m,"*")}catch(e){}}
function un(s){return document.querySelector(s)}
function pret(){dire({atlas:"pret"})}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",pret);else pret();
document.addEventListener("click",function(e){var t=e.target;
if(R.classList.contains("atlas-edition")){e.preventDefault();var b=t.closest&&t.closest("[data-champ],[data-bloc]");if(b){var c=un(".atlas-choisi");if(c)c.classList.remove("atlas-choisi");b.classList.add("atlas-choisi");dire({atlas:"bloc",bloc:b.getAttribute("data-champ")?"mesure":b.getAttribute("data-bloc"),champ:b.getAttribute("data-champ")||""})}return}
var a=t.closest&&t.closest("a[href]");if(!a)return;var h=a.getAttribute("href")||"";e.preventDefault();
if(h.charAt(0)==="#"){var c=null;try{c=h.length>1?document.getElementById(decodeURIComponent(h.slice(1))):null}catch(x){}if(c)c.scrollIntoView({behavior:"smooth"});else if(h.length>1)dire({atlas:"brise",href:h.slice(0,60),texte:(a.textContent||"").trim().slice(0,60)});else window.scrollTo({top:0,behavior:"smooth"});return}
dire({atlas:"lien",href:String(a.href).slice(0,300),texte:(a.textContent||"").trim().slice(0,60)})},true);
document.addEventListener("keydown",function(e){if(e.key==="Escape")dire({atlas:"echap"})});
var T=0;window.addEventListener("scroll",function(){clearTimeout(T);T=setTimeout(function(){dire({atlas:"defile",y:Math.round(window.scrollY)})},120)},{passive:true});
window.addEventListener("message",function(e){var d=e.data;if(e.source!==P||!d)return;
if(d.atlas==="vue"){R.classList.toggle("atlas-vignette",!d.grande);R.classList.toggle("atlas-edition",!!d.edition);if(!d.grande)window.scrollTo(0,0);else if(d.y)window.scrollTo(0,d.y)}
if(d.atlas==="montrer"){var l=[].slice.call(document.querySelectorAll("a[href]")).filter(function(a){return a.getAttribute("href")===d.href&&(!d.texte||(a.textContent||"").trim().indexOf(d.texte)===0)})[0];var v=un(".atlas-fautif");if(v)v.classList.remove("atlas-fautif");if(l){l.classList.add("atlas-fautif");l.scrollIntoView({block:"center"})}dire({atlas:"montre",ok:l?1:0})}
if(d.atlas==="choisir"){var k=un(".atlas-choisi");if(k)k.classList.remove("atlas-choisi");var b=un('[data-champ="'+d.bloc+'"]')||un('[data-bloc="'+d.bloc+'"]');if(b){b.classList.add("atlas-choisi");b.scrollIntoView({block:"nearest"})}}
});})();</script>`;

// Préproduction seulement : tout l'hôte y est derrière Cloudflare Access, qui refuse les polices demandées par un cadre
// isolé (une police part toujours sans témoin). On les glisse donc dans la page. En production, les polices sont publiques.
export async function policesDedans(env, url, html) {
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
// L'aperçu d'un site : sa version en ligne, son brouillon (?b=1) ou une version passée (?v=12). Aucune ouverture n'est comptée.
async function apercu(request, env, url, row) {
  let source = row;
  const v = +url.searchParams.get("v") || 0;
  if (v) {
    const ancienne = await env.DB.prepare("SELECT data FROM versions WHERE id = ? AND site_id = ?").bind(v, row.id).first();
    if (!ancienne) return texte("Version introuvable.", 404);
    source = { ...row, data: ancienne.data };
  } else if (url.searchParams.get("b")) {
    const b = await E.brouillonDe(env, row.id);
    if (b) source = { ...row, data: b.data };
  }
  let html = await rendu(env, url.origin, source);
  const i = html.lastIndexOf("</body>");
  html = i < 0 ? html + PONT : html.slice(0, i) + PONT + html.slice(i);
  // « sandbox » dans la réponse elle-même : même ouvert dans un onglet, un aperçu ne tourne jamais sur l'origine du studio.
  let csp = PUBLIC_HEADERS["content-security-policy"] + "; frame-ancestors 'self'; sandbox allow-scripts";
  if (env.HOTE_PREPROD && request.headers.has("cf-access-jwt-assertion")) { html = await policesDedans(env, url, html); csp = csp.replace("font-src 'self'", "font-src 'self' data:"); }
  return new Response(html, { headers: { ...PUBLIC_HEADERS, ...PRIVE, "content-security-policy": csp } });
}

const I = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONES = {
  loupe: "M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM15.5 15.5 20 20", retour: "M14 6l-6 6 6 6", avant: "M10 6l6 6-6 6",
  ordinateur: "M3 5h18v11H3zM9 20h6M12 16v4", tablette: "M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM11 18h2", cellulaire: "M8 2.5h8a1 1 0 0 1 1 1v17a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-17a1 1 0 0 1 1-1ZM11 18.5h2",
  actualiser: "M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7", onglet: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  crayon: "M4 20l1-5L16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 2ZM14.5 5.5l3 3", dossier: "M12 9v4m0 4h.01M10.3 4a2 2 0 0 1 3.4 0l7.5 13a2 2 0 0 1-1.7 3h-15a2 2 0 0 1-1.7-3z", versions: "M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2",
};
const LOGO = '<svg width="30" height="26" viewBox="0 0 46 40" aria-hidden="true"><path d="M6 6h32a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H20l-8 7v-7H6a6 6 0 0 1-6-6V12a6 6 0 0 1 6-6z" fill="#A9D9EC"/><text x="22" y="25" text-anchor="middle" font-family="Overpass,Arial,sans-serif" font-weight="900" font-size="17" fill="#0B1B33">a</text></svg>';

// Seules nos propres feuilles et nos propres scripts tournent ici ; les aperçus sont les seuls cadres permis.
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

function page(d) {
  // « < » échappé : le texte d'un commerce ne peut pas refermer la balise de données.
  const brut = JSON.stringify(d).replace(/</g, "\\u003c"), outil = (action, icone, nom) => `<button type="button" class="outil large" data-panneau="${action}" aria-pressed="false" title="${nom}">${I(ICONES[icone])}<span>${nom}</span></button>`;
  return `<!DOCTYPE html><html lang="fr-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><meta name="color-scheme" content="dark"><meta name="theme-color" content="#0B1B33">
<title>Bureau · Studio Atlas</title><link rel="icon" href="/favicon.svg">
<link rel="preload" href="/fonts/overpass-700.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/employee.css"><script src="/employee.js" defer></script></head>
<body${d.essai ? ' class="essai"' : ""}>
<a class="saut" href="#fenetres">Aller aux sites</a>
${d.essai ? '<p class="ruban"><strong>Préproduction.</strong> Espace de validation, séparé du site en ligne : ce qui est publié ici ne l’est pas en production.</p>' : ""}
<header class="barre">
<a class="marque" href="/employee" aria-label="Bureau Studio Atlas">${LOGO}<span>Bureau</span></a>
<label class="cherche">${I(ICONES.loupe)}<span class="cache">Rechercher un site</span><input id="q" type="search" placeholder="Rechercher un site" autocomplete="off" spellcheck="false" enterkeyhint="search"><kbd aria-hidden="true">/</kbd></label>
<div class="reglages">
<label class="taille" title="Taille des fenêtres"><span class="cache">Taille des fenêtres</span><i class="petit" aria-hidden="true"></i><input id="taille" type="range" min="200" max="720" step="10" value="400"><i class="grand" aria-hidden="true"></i></label>
<a class="vers-demandes" href="/employee/demandes">Demandes<b id="nb-demandes" hidden></b></a><span class="moi" id="moi"></span>
</div>
</header>
<nav class="filtres" aria-label="Filtres">
<div class="etats" role="group" aria-label="État des sites">
<button type="button" data-etat="" aria-pressed="true">Tous <b></b></button><button type="button" data-etat="actif" aria-pressed="false">Clients actifs <b></b></button><button type="button" data-etat="prospect" aria-pressed="false">Prospects <b></b></button><button type="button" data-etat="suspendu" aria-pressed="false">Suspendus <b></b></button>
</div>
<button type="button" class="bascule" id="f-dossiers" aria-pressed="false">Dossiers ouverts <b></b></button>
<label class="type"><span>Type de commerce</span><select id="type"><option value="">Tous</option></select></label>
<label class="type" id="f-employe" hidden><span>Employé</span><select id="employe"><option value="">Tous</option></select></label>
</nav>
<main id="fenetres" tabindex="-1"></main>
<footer class="pied">
<p class="touches" aria-label="Raccourcis clavier"><span><kbd>/</kbd> rechercher</span><span><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> parcourir</span><span><kbd>Entrée</kbd> agrandir</span><span><kbd>Échap</kbd> revenir</span></p>
${d.moi.proprio ? '<p>Chaque fenêtre affiche le vrai site, chargé en direct. <a href="/admin/equipe">Gérer l’équipe</a> · <a href="/admin/logout">Fermer la session</a></p>' : '<form method="post" action="/employee/sortie"><button type="submit" class="lien">Fermer ma session</button></form>'}
</footer>
<button type="button" id="retour" class="retour" data-action="fermer" title="Revenir au bureau (Échap)" hidden>${I(ICONES.retour)}<span>Bureau</span></button>
<div id="outils" class="outils" hidden>
<div class="appareils" role="group" aria-label="Largeur de l’écran">
<button type="button" data-appareil="ordinateur" aria-pressed="true" title="Ordinateur">${I(ICONES.ordinateur)}<span>Ordinateur</span></button><button type="button" data-appareil="tablette" aria-pressed="false" title="Tablette">${I(ICONES.tablette)}<span>Tablette</span></button><button type="button" data-appareil="cellulaire" aria-pressed="false" title="Cellulaire">${I(ICONES.cellulaire)}<span>Cellulaire</span></button>
</div>
<button type="button" class="outil" data-action="actualiser" title="Actualiser l’aperçu (R)" aria-label="Actualiser l’aperçu">${I(ICONES.actualiser)}</button>
<a class="outil" data-action="onglet" target="_blank" rel="noopener" title="Ouvrir dans un onglet" aria-label="Ouvrir dans un onglet">${I(ICONES.onglet)}</a>
${outil("dossiers", "dossier", "Dossiers")}${outil("edition", "crayon", "Modifier")}${outil("versions", "versions", "Versions")}
<span class="rang"><button type="button" class="outil" data-action="precedent" title="Site précédent (←)" aria-label="Site précédent">${I(ICONES.retour)}</button><output id="rang"></output><button type="button" class="outil" data-action="suivant" title="Site suivant (→)" aria-label="Site suivant">${I(ICONES.avant)}</button></span>
</div>
<aside id="panneau" class="panneau" aria-live="polite" hidden></aside>
<div id="avis" class="avis" role="status" hidden></div>
<script type="application/json" id="donnees">${brut}</script>
</body></html>`;
}

// Demandes des commerçants, côté équipe : la liste des sites de cette personne, par urgence, et la fiche d'un dossier
// (conversation, photos, échéance). Même fiche que dans la console ; seuls l'habillage et la portée changent.
async function demandes(request, env, url, md) {
  const post = request.method === "POST", esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  if (post && request.headers.get("origin") !== url.origin) return texte("Origine refusée.", 403);
  const qui = await identite(request, env);
  if (!qui) return new Response(null, { status: 303, headers: { location: "/employee/connexion", ...PRIVE } });
  const cadre = (titre, corps, status = 200) => new Response(`<!DOCTYPE html><html lang="fr-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${titre} · Bureau Studio Atlas</title><link rel="icon" href="/favicon.svg">${FONTS}<style>${CSS_CONSOLE}</style></head><body data-maintenant="${Date.now()}">
<header class="top"><a class="brand" href="/employee">${LOGO}<span>Bureau · Demandes</span></a><div class="right"><a href="/employee">Revenir aux sites</a><span>${esc(qui.nom)}</span></div></header>
<main style="margin:0 auto">${corps}</main></body></html>`, { status, headers: { "content-type": "text/html; charset=utf-8", ...PRIVE, "x-frame-options": "DENY", "referrer-policy": "same-origin",
    "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" } });
  const retour = (ou) => new Response(null, { status: 303, headers: { location: ou, ...PRIVE } });
  if (!md[1]) {
    let erreur = "";
    if (post) {
      if (!qui.droits.has("modifier")) return texte("Votre compte consulte les dossiers, sans pouvoir en inscrire.", 403);
      let fd = null; try { fd = Number(request.headers.get("content-length")) <= 4e6 ? await request.formData() : null; } catch {}
      // Un employé n'inscrit une demande que pour un site qui lui est assigné.
      const r = fd && (await peut(env, qui, +fd.get("site") || 0, "modifier")) ? await S.saisir(env, fd, qui) : { erreur: "Envoi illisible, ou commerce non assigné." };
      if (r.ok) return retour(`/employee/demandes/${r.id}`);
      erreur = r.erreur;
    }
    await D.verifier(env);
    const fermes = url.searchParams.get("voir") === "fermees", [n, liste, sites] = await Promise.all([D.compteurs(env, qui), D.lister(env, { qui, fermes }), listerSites(env, qui)]);
    return cadre("Demandes", `${S.TETE}<div class="hd"><h1>Demandes des commerçants</h1><span class="sub">${n.ouvertes} ouverte${n.ouvertes > 1 ? "s" : ""} sur ${qui.proprio ? "tous les sites" : "vos sites"}, classées par urgence</span></div>
${erreur ? `<p class="ds-alerte" role="alert">${esc(erreur)}</p>` : ""}${S.compteursHtml(n)}
<section class="card"><p style="margin:0 0 6px"><a href="/employee/demandes"${fermes ? "" : ' style="font-weight:700"'}>Ouvertes</a> · <a href="/employee/demandes?voir=fermees"${fermes ? ' style="font-weight:700"' : ""}>Fermées</a></p>${S.listeHtml(liste, "/employee/demandes")}</section>
${qui.droits.has("modifier") ? `<section class="card"><h2>Inscrire une demande reçue par texto, courriel ou téléphone</h2><p class="muted">L'heure de réception fait foi : la garantie part de là.</p>${S.saisieHtml("/employee/demandes", sites.filter((s) => s.etat !== "suspendu"))}</section>` : ""}`);
  }
  let x = await D.un(env, +md[1]);
  if (!x || !(await peut(env, qui, x.site_id, "voir"))) return cadre("Introuvable", '<p>Ce dossier n’existe pas, ou son site ne vous est pas assigné.</p><p><a href="/employee/demandes">Toutes les demandes</a></p>', 404);
  if (md[2]) return D.servirPiece(env, x, +md[2]);
  let r = null;
  if (post) { r = await S.traiter(env, request, url.origin, x, qui); if (r.ok && !r.info) return retour(`/employee/demandes/${x.id}`); }
  else await D.marquerLu(env, x, "studio", qui.nom);
  x = await D.un(env, x.id);
  const employes = qui.proprio ? (await env.DB.prepare("SELECT id, nom FROM employes WHERE actif = 1 ORDER BY nom COLLATE NOCASE").all()).results : [];
  return cadre("Demande", await S.ficheHtml(env, x, qui, "/employee/demandes", { employes, erreur: r?.erreur || r?.refus || "", message: r?.info || "" }), r && (r.erreur || r.refus) ? 400 : 200);
}

export async function handleBureau(request, env, url) {
  const p = url.pathname.replace(/\/+$/, "") || "/employee";
  if (!env.DB) return texte("Introuvable", 404);
  const porte = await pagesEquipe(request, env, url, p);
  if (porte) return porte;
  const md = p.match(/^\/employee\/demandes(?:\/(\d{1,9})(?:\/piece\/(\d{1,9}))?)?$/);
  if (md) return demandes(request, env, url, md);
  const m = p.match(/^\/employee(?:\/(etat)|\/apercu\/(\d{1,9})|\/sites\/(\d{1,9})\/(dossiers|edition|brouillon|annuler|publier|versions|restaurer|controler)(?:\/(\d{1,9}))?|\/dossiers\/(alerte|demande)\/(\d{1,9}))?$/);
  if (!m) return texte("Introuvable", 404);
  const lecture = request.method === "GET" || request.method === "HEAD", action = m[4] || (m[6] ? "dossier" : "");
  const ecrit = ["brouillon", "annuler", "publier", "restaurer", "controler", "dossier"].includes(action);
  if (ecrit ? request.method !== "POST" : !lecture) return new Response(null, { status: 405, headers: { allow: ecrit ? "POST" : "GET, HEAD", ...PRIVE } });
  // Un envoi doit venir de nos propres pages.
  if (ecrit && request.headers.get("origin") !== url.origin) return json({ refus: "Origine refusée." }, 403);
  let qui = await identite(request, env);

  if (m[2]) {
    // Aperçu : la session, sinon le jeton que le bureau a remis à cette personne pour ses cadres.
    if (!qui || !(await peut(env, qui, +m[2], "voir"))) qui = await jetonPour(env, url.searchParams.get("j"), +m[2]);
    const row = qui && await env.DB.prepare("SELECT * FROM sites WHERE id = ?").bind(+m[2]).first();
    return row ? apercu(request, env, url, row) : texte(qui ? "Site introuvable." : "Session requise.", qui ? 404 : 401);
  }
  if (!qui) return p === "/employee" ? new Response(null, { status: 303, headers: { location: "/employee/connexion", ...PRIVE } }) : texte("Session requise.", 401);

  if (!m[3] && !m[6]) {
    const donnees = { sites: await listerSites(env, qui), types: Object.fromEntries(Object.entries(THEMES).map(([k, t]) => [k, t.nom])), equipe: await equipe(env, qui),
      moi: { nom: qui.nom, proprio: qui.proprio, id: qui.id, droits: [...qui.droits], enService: qui.proprio ? null : enService(qui.service) }, essai: !!env.HOTE_PREPROD };
    const j = await jeton(env, qui);
    if (m[1]) {
      // Interrogé toutes les quelques secondes : sans changement, la réponse est vide (304). Le jeton d'aperçu est renouvelé à chaque passage.
      const empreinte = [...new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(JSON.stringify(donnees))))].map((b) => b.toString(16).padStart(2, "0")).join("");
      const h = { etag: `"${empreinte}"`, "x-atlas-jeton": j };
      return request.headers.get("if-none-match") === h.etag ? new Response(null, { status: 304, headers: { ...h, ...PRIVE } }) : json(donnees, 200, h);
    }
    return new Response(page({ ...donnees, jeton: j }), { headers: { "content-type": "text/html; charset=utf-8", ...PRIVE, "content-security-policy": CSP, "x-frame-options": "DENY", "referrer-policy": "same-origin" } });
  }

  let corps = {};
  if (ecrit) { try { corps = await request.json(); } catch { return json({ erreur: "Envoi illisible." }, 400); } if (!corps || typeof corps !== "object") corps = {}; }
  const pas = (droit) => json({ refus: `Votre compte n’a pas le droit « ${droit} ».` }, 403);

  // Dossier (alerte ou demande d'un commerçant) : on retrouve son site, puis on vérifie l'accès à ce site.
  if (m[6]) {
    const d = await env.DB.prepare(`SELECT * FROM ${m[6] === "alerte" ? "alertes" : "changements"} WHERE id = ?`).bind(+m[7]).first();
    if (!d || !(await peut(env, qui, d.site_id, "voir"))) return json({ erreur: "Dossier introuvable." }, 404);
    if (corps.action === "corriger" && m[6] === "alerte") {
      // Corriger la destination du lien fautif : le changement va dans le brouillon, rien n'est en ligne avant la publication.
      if (!qui.droits.has("modifier")) return pas("Traiter les dossiers");
      if (!qui.droits.has("brouillon")) return pas("Préparer un brouillon");
      if (d.statut === "resolue") return json({ erreur: "Ce dossier est fermé." }, 400);
      const row = await env.DB.prepare("SELECT * FROM sites WHERE id = ?").bind(d.site_id).first(), b = await E.brouillonDe(env, row.id), enLigne = E.champs(row.data).libres, libres = { ...enLigne, ...E.champs(b ? b.data : row.data).libres };
      // L'alerte décrit la page en ligne : c'est là qu'on retrouve le lien fautif, même si le brouillon l'a déjà changé.
      const touchees = Object.keys(enLigne).filter((k) => enLigne[k].lien === d.cible);
      if (!touchees.length) return json({ erreur: "Ce lien ne se corrige pas d’ici : il demande une intervention technique." }, 409);
      const r = await E.ecrire(env, url.origin, row, qui, b ? b.rev : 0, { libres: Object.fromEntries(touchees.map((k) => [k, { ...libres[k], lien: String(corps.lien || "") }])) });
      if (r.ok) await env.DB.prepare("INSERT INTO dossiers_journal (genre, ref, ts, qui, action, detail) VALUES ('alerte',?,?,?,'correction',?)").bind(d.id, Date.now(), qui.nom, `Correction préparée dans le brouillon : le lien mènera à ${String(corps.lien || "").slice(0, 60)}`).run();
      return json(r, r.ok ? 200 : r.conflit ? 409 : 400);
    }
    // Une demande d'un commerçant suit les règles du centre de demandes (dossiers.js) ; une alerte, celles d'Atlas Monitor.
    const r = m[6] === "demande" ? await D.agir(env, await D.un(env, d.id), qui, { ...corps, texte: corps.reponse || corps.texte }) : await agir(env, url.origin, qui, m[6], d, corps);
    return json(r, r.ok ? 200 : r.refus ? 403 : 400);
  }

  const id = +m[3];
  if (!(await peut(env, qui, id, "voir"))) return json({ erreur: "Site introuvable." }, 404);   // un site non assigné n'existe pas pour cette personne
  const row = await env.DB.prepare("SELECT * FROM sites WHERE id = ?").bind(id).first();
  if (!row) return json({ erreur: "Site introuvable." }, 404);
  const rep = (r) => json(r, r.ok ? 200 : r.conflit ? 409 : 400);
  if (action === "dossiers") return json(await dossiersDe(env, id));
  if (action === "edition") return json(await E.etat(env, url.origin, row));
  if (action === "versions") { const r = m[5] ? await E.comparer(env, row, +m[5]) : await E.versions(env, row); return r ? json(r) : json({ erreur: "Version introuvable." }, 404); }
  if (action === "controler") return json({ ok: true, ...(await controlerSurDemande(env, url.origin, row, qui)) });
  if (action === "brouillon") return qui.droits.has("brouillon") ? rep(await E.ecrire(env, url.origin, row, qui, +corps.rev || 0, corps.c)) : pas("Préparer un brouillon");
  if (action === "annuler") return qui.droits.has("brouillon") ? rep(await E.annuler(env, row, qui)) : pas("Préparer un brouillon");
  if (action === "publier") return qui.droits.has("publier") ? rep(await E.publier(env, url.origin, row, qui, +corps.rev || 0)) : pas("Publier");
  if (action === "restaurer") return qui.droits.has("restaurer") ? rep(await E.restaurer(env, url.origin, row, qui, +corps.version || 0)) : pas("Restaurer");
  return texte("Introuvable", 404);
}
