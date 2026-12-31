// Atlas Client : les pages du portail reconstruit (phase 3, M18 à M22).
// portail.js a déjà vérifié la session et le droit de la personne sur CE site avant d'appeler une fonction d'ici ;
// il passe ses propres outils dans c.ui (ce module n'importe rien de lui).
// c : { env, ctx, request, url, row, d, compte, post, sec, sous, action, sous2, nb, droits, portee, manifeste, ui }
import * as A from "./acces.js";
import * as D from "./dossiers.js";
import { REGLES, FORFAITS, argent } from "./forfaits.js";
import { avertir } from "./courriel.js";

const MAX_PHOTOS = 12, MAX_EMPLOYES = 6, ENVOI_PHOTOS = 4e6;
const s = (n, mot, pluriel = mot + "s") => `${n} ${n > 1 ? pluriel : mot}`;
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const moisNom = (m) => new Intl.DateTimeFormat("fr-CA", { timeZone: "UTC", month: "long" }).format(new Date(m + "-15T12:00:00Z"));
const img = (k, w = 480) => `/img/${k}?w=${w}`;
// Une photo du commerçant, gardée sous la clé d'une photo de site. Elle n'est montrée nulle part tant qu'il n'a pas confirmé.
async function garderPhoto(env, row, im) {
  const k = `sites/${row.id}/${hex(8)}.jpg`;
  await env.IMAGES.put(k, im.buf, { metadata: { type: im.type, site: row.id, at: Date.now(), par: "client" } });
  return k;
}

// ---------- la barre du bas ----------
const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONES = { accueil: I("M3 11.5 12 4l9 7.5V20h-6v-5H9v5H3z"), modifier: I("m4 16.5 10-10 3.5 3.5-10 10H4zM15.5 5l1.8-1.8 3.5 3.5L19 8.5z"), aide: I("M4 5h16v11H9l-5 4z"), demandes: I("M3 6h18v12H3zm0 1.5 9 6 9-6"), compte: I("M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9c0-4 3.6-6 8-6s8 2 8 6z") };
export function onglets(row, actif, nb) {
  const b = `/client/s/${row.id}`, o = (cle, href, nom, n) => `<a href="${href}"${cle === actif ? ' aria-current="page"' : ""}>${ICONES[cle]}<span>${nom}</span>${n ? `<b>${n}<i> à lire</i></b>` : ""}</a>`;
  return `<nav class="onglets-bas" aria-label="Sections du portail">${o("accueil", b, "Accueil")}${o("modifier", `${b}/modifier`, "Modifier")}${nb.aide ? o("aide", `${b}/aide`, "Studio Atlas", nb.studio) : ""}${o("demandes", `${b}/demandes`, "Mes clients", nb.clients)}${o("compte", "/client/compte", "Compte")}</nav>`;
}
// Ce qu'il y a de neuf pour cette personne : réponses du studio non lues, nouvelles demandes des clients du commerce.
export async function pastilles(env, row, droits) {
  const aide = droits.includes("aide");
  try {
    const r = await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM site_demandes WHERE site_id = ?1 AND statut = 'nouvelle') AS clients,
      (SELECT COUNT(*) FROM dossier_messages m JOIN changements x ON x.id = m.dossier_id WHERE x.site_id = ?1 AND m.cote = 'studio' AND m.lu IS NULL) AS studio`).bind(row.id).first();
    return { aide, studio: aide ? r.studio : 0, clients: droits.includes("demandes") ? r.clients : 0 };
  } catch { return { aide, studio: 0, clients: 0 }; }
}
// ancre : la section du site à montrer d'abord (l'horaire, pour un changement d'horaire), sur les sites ordinaires.
const ANCRES = { horaire: "horaire", prix: "services", coordonnees: "joindre" };
async function cadre(c, attente = false, section = "") {
  const j = await c.ui.jetonVue(c.env, c.row.id, c.compte.id), ancre = !c.d.surMesure && ANCRES[section] ? "#" + ANCRES[section] : "";
  return `<div class="vitrine"><iframe src="/client/s/${c.row.id}/site?j=${j}${attente ? "&amp;attente=1" : ""}${ancre}" title="${attente ? "Votre site, avec ce changement" : "Votre site, tel que vos clients le voient"}" sandbox="allow-scripts" tabindex="-1"></iframe></div>`;
}

// ---------- ce que le commerçant peut changer lui-même ----------
function tuiles(c) {
  const { d, row, droits, manifeste, ui } = c, menu = row.theme === "bistro", champs = manifeste || [];
  const dispo = d.surMesure ? ui.GROUPES.filter((g) => champs.some((f) => f.section === g)) : ["horaire", "prix", "annonce", "photos", "coordonnees"];
  const etat = { horaire: () => ui.etatHoraire(d), prix: () => (d.services.length ? s(d.services.length, "ligne") : "Liste vide"), annonce: () => d.annonce || (d.promo ? d.promo.titre || "Offre en cours" : "Aucune"),
    photos: () => (d.photos.length ? s(d.photos.length, "photo") : "Aucune photo"), coordonnees: () => d.telephone || "À compléter" };
  return dispo.filter((g) => droits.includes(g)).map((g) => ({ cle: g, titre: ui.TITRES[g](menu)[0], etat: d.surMesure ? s(champs.filter((f) => f.section === g).length, "élément") : etat[g]() }));
}

// ---------- accueil ----------
export async function accueil(c) {
  const { env, row, d, compte, url, ui, nb, droits } = c, { esc } = ui, b = `/client/s/${row.id}`, enLigne = row.statut === "enligne" && row.domaine, ok = url.searchParams.get("ok");
  const aide = droits.includes("aide"), q = aide ? await D.quota(env, row) : null, dossiers = aide ? await D.lister(env, { site: row.id, limite: 20 }) : [];
  const dep = row.statut === "apercu" && droits.includes("depart") ? await etatDepart(env, row, d) : null;
  const cles = (await env.DB.prepare("SELECT COUNT(*) AS n FROM cles WHERE compte_id = ?").bind(compte.id).first())?.n || 0;
  const titre = (x) => esc(x.texte.split("\n")[0].slice(0, 70));
  // Ce qu'on attend de cette personne, du plus pressant au moins pressant.
  const faire = [];
  for (const x of dossiers) {
    if (x.prix_etat === "propose") faire.push([`${b}/aide/${x.id}`, "Un prix attend votre accord", titre(x)]);
    else if (x.etat === "attente") faire.push([`${b}/aide/${x.id}`, "Studio Atlas attend votre réponse", titre(x)]);
    else if (x.non_lus_client) faire.push([`${b}/aide/${x.id}`, "Studio Atlas vous a répondu", titre(x)]);
  }
  if (nb.clients) faire.push([`${b}/demandes`, `${s(nb.clients, "nouvelle demande", "nouvelles demandes")} de vos clients`, "Reçues par votre site"]);
  if (dep && dep.manquants.length) faire.push([`${b}/depart`, "Mise en route de votre site", `${s(dep.manquants.length, "élément")} à fournir`]);
  else if (dep && !dep.approuve) faire.push([`${b}/depart`, "Approuvez votre aperçu", "La dernière étape avant la mise en ligne"]);
  const vu = `<a href="${esc(ui.adresseSite(row))}" target="_blank" rel="noopener">${enLigne ? "Ouvrir mon site" : "Ouvrir l'aperçu"}</a>`;
  const msg = ok === "rien" ? `<p class="note" role="status">Rien n'a changé : votre site est resté comme il était.</p>`
    : ok === "annule" ? `<p class="note" role="status">Changement annulé. Votre site est resté comme il était.</p>`
    : ok === "cle" ? `<p class="succes" role="status"><b>C'est activé.</b> ${enLigne ? `Pour revenir : <b>${esc(row.domaine)}/admin</b>, et votre visage ou votre empreinte suffit.` : "La prochaine fois, votre visage ou votre empreinte suffit."}</p>`
    : ok === "publie" || ok === "retour" ? `<p class="succes" role="status">${enLigne ? "<b>C'est en ligne.</b> Vos clients voient le changement tout de suite, ou dans les 5 minutes s'ils avaient déjà la page ouverte." : "<b>C'est enregistré.</b> Votre aperçu est à jour."} ${vu}</p>` : "";
  const ouvertes = dossiers.length;
  return ui.html(ui.page(row.nom, `${msg}
<div class="accueil"><section class="monsite" aria-label="Votre site">${await cadre(c)}
<p class="etat">${enLigne ? `<span class="pastille"></span>En ligne : <b>${esc(row.domaine)}</b>` : `<span class="pastille attente"></span>Aperçu privé : pas encore en ligne`} ${vu}</p></section>
<div class="suite"><h1>${esc(row.nom)}</h1>
${faire.length ? `<section class="afaire" aria-label="À faire"><h2>À faire</h2><ul>${faire.map(([href, quoi, detail]) => `<li><a href="${href}"><b>${quoi}</b><span>${detail}</span></a></li>`).join("")}</ul></section>` : ""}
${q ? `<section class="forfait" aria-label="Votre forfait"><h2>Votre forfait</h2>
${row.statut === "enligne" ? `<p class="forfait-nom"><b>${esc(q.forfait.nom)}</b><span>${q.forfait.mois == null ? "Sur soumission" : `${argent(q.forfait.mois)} par mois`}</span></p>
<p class="jauge"><progress max="${Math.max(1, q.inclus)}" value="${Math.min(q.inclus, q.faites + q.cours)}"></progress><span><b>${q.restantes}</b> sur ${q.inclus} : ${q.restantes > 1 ? "modifications restantes" : "modification restante"} en ${moisNom(q.mois)}, faites pour vous par Studio Atlas.</span></p>
<p class="aide">Ce que vous changez vous-même ne compte pas.${ouvertes ? ` <a href="${b}/aide">${s(ouvertes, "demande")} en cours</a>.` : ""}</p>`
    : `<p class="aide">Votre site est en préparation : vos demandes ne sont pas comptées.${ouvertes ? ` <a href="${b}/aide">${s(ouvertes, "demande")} en cours</a>.` : ""}</p>`}</section>` : ""}
<section aria-label="Changer quelque chose"><h2>Changer quelque chose</h2>
<nav class="tuiles" aria-label="Changer moi-même">${tuiles(c).map((t) => `<a href="${b}/${t.cle}"><b>${t.titre}</b><span>${esc(t.etat)}</span></a>`).join("")}</nav>
${aide ? `<p class="deleguer"><span>Vous préférez nous le confier? Écrivez-nous ce que vous voulez : on s'en occupe.</span><a class="btn second" href="${b}/aide">Demander à Studio Atlas</a></p>` : ""}</section>
${cles ? "" : `<div class="cle" id="cle" data-bio><p><b>Entrez plus vite la prochaine fois.</b> Activez votre visage ou votre empreinte sur cet appareil.</p><p><button class="btn second" type="button" data-action="creer-cle" ${ui.BIO("Activer")}>Activer</button></p><p class="retourjs" role="status" aria-live="polite"></p></div>`}
<p class="pied">Une question? Écrivez-nous par texto, ou à ${ui.COURRIEL}.</p></div></div>`, { compte, onglets: onglets(row, "accueil", nb) }));
}

export async function modifier(c) {
  const { row, compte, ui, nb, droits } = c, b = `/client/s/${row.id}`, peut = (x) => droits.includes(x);
  return ui.html(ui.page("Modifier mon site", `<h1>Modifier mon site</h1><p class="sous">Changez-le vous-même en quelques touches : vous voyez l'aperçu avant que rien ne soit en ligne. Ou confiez-le-nous.</p>
<nav class="liste" aria-label="Ce que vous pouvez changer">${tuiles(c).map((t) => `<a href="${b}/${t.cle}"><span><b>${t.titre}</b><span>${ui.esc(t.etat)}</span></span></a>`).join("")}</nav>
${peut("aide") ? `<p class="deleguer"><span>Pour tout le reste, ou si vous manquez de temps.</span><a class="btn second" href="${b}/aide">Demander à Studio Atlas</a></p>` : ""}
<nav class="liste" aria-label="Autres réglages">${peut("historique") ? `<a href="${b}/historique"><span><b>Historique</b><span>Revenir à un état d'avant</span></span></a>` : ""}${peut("equipe") ? `<a href="${b}/equipe"><span><b>Accès de mon équipe</b><span>Qui peut gérer le site avec vous</span></span></a>` : ""}${peut("depart") && row.statut === "apercu" ? `<a href="${b}/depart"><span><b>Mise en route</b><span>Ce qu'il nous faut pour mettre votre site en ligne</span></span></a>` : ""}</nav>`, { compte, onglets: onglets(row, "modifier", nb) }));
}

// ---------- aperçu, puis confirmation ----------
// La modification préparée n'est pas en ligne. Le commerçant la voit sur son site, puis la met en ligne, la corrige ou l'annule.
export async function confirmer(c) {
  const { env, row, d, compte, post, request, ui } = c, b = `/client/s/${row.id}`, a = await ui.attenteDe(env, row, compte);
  if (!a) return ui.vers(b);
  const enLigne = row.statut === "enligne";
  if (post) {
    const fd = await ui.formulaire(request);
    if (fd && fd.get("action") === "annuler") { await env.DB.prepare("DELETE FROM attentes_client WHERE site_id = ? AND compte_id = ?").bind(row.id, compte.id).run(); return ui.vers(`${b}?ok=annule`); }
    // Le site a changé depuis la préparation (un employé du studio, une autre personne) : on ne l'écrase pas, on fait revérifier.
    if (a.base !== row.modifie || !(await ui.enregistrer(env, row, "client", compte.id, a.section, a.champs, a.resume))) return ui.vers(`${b}/${a.section}?reprendre=1&conflit=1`);
    await env.DB.prepare("DELETE FROM attentes_client WHERE site_id = ? AND compte_id = ?").bind(row.id, compte.id).run();
    return ui.vers(`${b}?ok=publie`);
  }
  const [titre] = ui.TITRES[a.section](row.theme === "bistro");
  return ui.html(ui.page("Vérifier avant de confirmer", `<a class="retour" href="${b}/${a.section}?reprendre=1">Corriger</a><h1>Vérifiez, puis confirmez</h1>
<p class="sous">Voici votre site avec ce changement. Rien n'est encore ${enLigne ? "en ligne" : "enregistré"}.</p>
<div class="change"><b>${titre}</b><p>${ui.esc(ui.maj(a.resume))}</p></div>
${await cadre(c, true, a.section)}
<form method="post" action="${b}/confirmer"><div class="barre"><button class="btn" type="submit" name="action" value="confirmer">${enLigne ? "Mettre en ligne" : "Enregistrer"}</button><button class="lien" type="submit" name="action" value="annuler">Annuler</button></div></form>`, { compte }));
}

// ---------- photos d'un site ordinaire ----------
export async function photos(c) {
  const { env, row, d, compte, post, request, url, ui } = c, { esc } = ui, b = `/client/s/${row.id}`;
  const a = url.searchParams.get("reprendre") ? await ui.attenteDe(env, row, compte) : null, liste = a && a.section === "photos" ? a.champs.photos : d.photos;
  const vue = (erreurs = []) => ui.html(ui.page("Photos", `<a class="retour" href="${b}/modifier">Modifier mon site</a><h1>Photos</h1><p class="sous">${ui.TITRES.photos()[1]} La première est la grande photo du haut de votre site.</p>${ui.erreursHtml(erreurs)}
<form method="post" action="${b}/photos" enctype="multipart/form-data"><input type="hidden" name="m" value="${row.modifie}">
${liste.length ? `<ul class="mesphotos">${liste.map((k, i) => `<li><img src="${img(k)}" alt="Photo ${i + 1} de votre site" loading="lazy" width="160" height="120"><input type="hidden" name="k" value="${esc(k)}">
<label class="coche"><input type="radio" name="premiere" value="${esc(k)}"${i === 0 ? " checked" : ""}> En premier</label><label class="coche"><input type="checkbox" name="retirer" value="${esc(k)}"> Retirer</label></li>`).join("")}</ul>` : `<p class="vide">Votre site n'a pas encore de photo.</p>`}
<h2>Ajouter des photos</h2>${liste.length >= MAX_PHOTOS ? `<p class="aide">Votre site a déjà ${MAX_PHOTOS} photos : retirez-en une pour en ajouter.</p>` : D.CHAMP_PHOTOS}
<p class="aide">Une photo retirée n'est pas perdue : l'historique permet de revenir à l'état d'avant.</p>
<div class="barre"><button class="btn" type="submit">Voir l'aperçu</button><a href="${b}/modifier">Annuler</a></div></form>`, { compte }), erreurs.length ? 422 : 200);
  if (!post) return vue(url.searchParams.get("conflit") ? ["Votre site a été modifié entre-temps. Vérifiez, puis continuez."] : []);
  const fd = await ui.formulaire(request, ENVOI_PHOTOS);
  if (!fd) return vue(["L'envoi est trop lourd, ou il n'a pas pu être lu. Réessayez avec moins de photos à la fois."]);
  if (String(fd.get("m")) !== String(row.modifie)) return vue(["Votre site a été modifié depuis l'ouverture de cette page. Vérifiez, puis continuez."]);
  // On ne garde que des photos qui sont déjà celles du site : l'adresse d'une photo ne s'invente pas dans le formulaire.
  const retirer = new Set(fd.getAll("retirer").map(String)), premiere = String(fd.get("premiere") || "");
  let apres = d.photos.filter((k) => !retirer.has(k));
  if (apres.includes(premiere)) apres = [premiere, ...apres.filter((k) => k !== premiere)];
  const lu = await D.lireImages(fd.getAll("photos"), D.MAX_PIECES);
  if (lu.erreur) return vue([lu.erreur]);
  if (apres.length + lu.images.length > MAX_PHOTOS) return vue([`Un site montre au plus ${MAX_PHOTOS} photos. Retirez-en, ou ajoutez-en moins.`]);
  for (const im of lu.images) apres.push(await garderPhoto(env, row, im));
  const resume = resumerPhotos(d.photos, apres);
  if (!resume) return ui.vers(`${b}?ok=rien`);
  await ui.poserAttente(env, row, compte, "photos", { photos: apres }, resume);
  return ui.vers(`${b}/confirmer`);
}
function resumerPhotos(av, ap) {
  const plus = ap.filter((k) => !av.includes(k)).length, moins = av.filter((k) => !ap.includes(k)).length, out = [];
  if (plus) out.push(`${s(plus, "photo ajoutée", "photos ajoutées")}`);
  if (moins) out.push(`${s(moins, "photo retirée", "photos retirées")}`);
  if (!out.length && av.join() !== ap.join()) out.push("ordre des photos modifié");
  return out.join(" ; ");
}

// ---------- site sur mesure : les champs de sa page ----------
// champs.json décrit ce que la page laisse modifier. Un champ avec « colonnes » est une liste (une ligne « a | b | c » par rangée) ;
// un champ « image » reçoit une photo. Les valeurs vont dans « mesure », comme celles que l'équipe modifie depuis le bureau.
const propre = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f|]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
export async function mesure(c) {
  const { env, row, d, compte, post, request, url, ui, sec, manifeste } = c, { esc } = ui, b = `/client/s/${row.id}`, champs = (manifeste || []).filter((f) => f.section === sec);
  if (!champs.length) return ui.introuvable(compte);
  const a = url.searchParams.get("reprendre") ? await ui.attenteDe(env, row, compte) : null, base = { ...(d.mesure && typeof d.mesure === "object" ? d.mesure : {}) };
  const val = (f, m) => (f.cle in m ? m[f.cle] : f.defaut);
  const [titre, sous] = ui.TITRES[sec](row.theme === "bistro");
  const champ = (f, m) => {
    const v = val(f, m);
    if (f.image) return `<div class="champ-image"><b>${esc(f.nom)}</b>${v ? `<img src="${img(v)}" alt="${esc(f.nom)}, image actuelle" width="160" height="120" loading="lazy">` : ""}<label class="photos-bouton">Remplacer cette image<input type="file" name="i_${f.cle}" accept="image/jpeg,image/png,image/webp" data-reduire></label></div>`;
    if (f.colonnes) {
      const rang = (cells = []) => `<li class="ligne colonnes-${f.colonnes.length}">${f.colonnes.map((nom, j) => `<label>${esc(nom)}<input name="l_${f.cle}_${j}" maxlength="160" value="${esc(cells[j] || "")}"></label>`).join("")}<p class="outils"><button type="button" data-action="monter">Monter</button><button type="button" data-action="retirer">Retirer</button></p></li>`;
      const lignes = String(v || "").split("\n").map((l) => l.split("|").map((x) => x.trim())).filter((l) => l.some(Boolean));
      return `<fieldset class="liste-champ" data-liste><legend>${esc(f.nom)}</legend><ol class="lignes">${[...lignes, [], []].slice(0, ui.MAX_LIGNES).map(rang).join("")}</ol><template>${rang()}</template><p><button type="button" class="btn second" data-action="ajouter">Ajouter une ligne</button></p></fieldset>`;
    }
    return `<label>${esc(f.nom)}${f.long ? `<textarea name="c_${f.cle}" rows="4" maxlength="${f.max}">${esc(v)}</textarea>` : `<input name="c_${f.cle}" maxlength="${f.max}" value="${esc(v)}">`}</label>`;
  };
  const vue = (m, erreurs = []) => ui.html(ui.page(titre, `<a class="retour" href="${b}/modifier">Modifier mon site</a><h1>${titre}</h1><p class="sous">${sous}</p>${ui.erreursHtml(erreurs)}
<form method="post" action="${b}/${sec}" enctype="multipart/form-data"><input type="hidden" name="m" value="${row.modifie}">${champs.map((f) => champ(f, m)).join("")}
<div class="barre"><button class="btn" type="submit">Voir l'aperçu</button><a href="${b}/modifier">Annuler</a></div></form>`, { compte }), erreurs.length ? 422 : 200);
  if (!post) return vue(a && a.section === sec ? { ...base, ...a.champs.mesure } : base, url.searchParams.get("conflit") ? ["Votre site a été modifié entre-temps. Vérifiez, puis continuez."] : []);
  const fd = await ui.formulaire(request, ENVOI_PHOTOS);
  if (!fd) return vue(base, ["L'envoi est trop lourd, ou il n'a pas pu être lu. Réessayez."]);
  const neuf = { ...base }, erreurs = [], change = [];
  if (String(fd.get("m")) !== String(row.modifie)) erreurs.push("Votre site a été modifié depuis l'ouverture de cette page. Vérifiez, puis continuez.");
  for (const f of champs) {
    let v;
    if (f.image) {
      const lu = await D.lireImages([fd.get("i_" + f.cle)], 1);
      if (lu.erreur) { erreurs.push(`${f.nom} : ${lu.erreur}`); continue; }
      if (!lu.images.length) continue;
      v = erreurs.length ? val(f, base) : await garderPhoto(env, row, lu.images[0]);
    } else if (f.colonnes) {
      const cols = f.colonnes.map((_, j) => fd.getAll(`l_${f.cle}_${j}`));
      v = cols[0].slice(0, ui.MAX_LIGNES).map((_, i) => cols.map((col) => propre(col[i], 160))).filter((l) => l.some(Boolean)).map((l) => l.join(" | ").replace(/( \| )+$/, "")).join("\n");
      if (v.length > f.max) { erreurs.push(`${f.nom} : la liste est trop longue. Raccourcissez-la ou retirez des lignes.`); v = v.slice(0, f.max); }
    } else v = (f.long ? ui.para : ui.ligne1)(fd.get("c_" + f.cle), f.max);
    if (v !== val(f, base)) { neuf[f.cle] = v; change.push(f.nom.replace(/\s*\(.*\)\s*$/, "")); }
  }
  if (erreurs.length) return vue(neuf, erreurs);
  if (!change.length) return ui.vers(`${b}?ok=rien`);
  await ui.poserAttente(env, row, compte, sec, { mesure: neuf }, `${change.length > 1 ? "modifiés" : "modifié"} : ${change.slice(0, 4).join(", ")}${change.length > 4 ? ` et ${change.length - 4} de plus` : ""}`);
  return ui.vers(`${b}/confirmer`);
}

// ---------- demandes à Studio Atlas ----------
const NOMS_ETAT = { recue: "Reçue", traitement: "En traitement", attente: "En attente de vous" };
export async function studio(c) {
  const { env, row, compte, post, request, url, ui, sous, action, sous2, nb } = c, { esc } = ui, b = `/client/s/${row.id}/aide`;
  const titre = (x) => esc(x.texte.split("\n")[0].slice(0, 80));
  if (!sous) {
    const q = await D.quota(env, row), enLigne = row.statut === "enligne";
    const vue = async (erreurs = [], texte = "") => {
      const ouverts = await D.lister(env, { site: row.id }), fermes = await D.lister(env, { site: row.id, fermes: true, limite: 20 });
      const fiche = (x) => `<li><a class="dossier${x.non_lus_client ? " neuf" : ""}" href="${b}/${x.id}"><span class="dossier-titre"><b>${titre(x)}</b><span>${x.statut === "recue" ? (x.prix_etat === "propose" ? "Un prix attend votre accord" : NOMS_ETAT[x.etat]) : x.statut === "faite" ? "Terminée" : "Refusée"} · envoyée le ${esc(D.quand(x.ts))}${x.non_lus_client ? ` · <em>${s(x.non_lus_client, "nouveau message", "nouveaux messages")}</em>` : ""}</span></span>${D.compteur(x, { client: true })}</a></li>`;
      return ui.html(ui.page("Demander à Studio Atlas", `<h1>Demander à Studio Atlas</h1>
<p class="sous">Pour tout ce que vous ne changez pas vous-même, ou que vous préférez nous confier. Une modification comprise dans votre forfait est en ligne en ${REGLES.garantie.heures} heures, ou votre mois est remboursé.</p>
${url.searchParams.get("ok") === "trop" ? `<div class="alerte" role="alert">Vous avez déjà envoyé ${D.MAX_PAR_JOUR} demandes depuis 24 heures. Pour une urgence, écrivez-nous par texto.</div>` : ""}${ui.erreursHtml(erreurs)}
<form method="post" action="${b}" enctype="multipart/form-data" class="nouvelle"><label>Que voulez-vous changer?<textarea name="texte" rows="4" maxlength="2000" required>${esc(texte)}</textarea></label>
${D.CHAMP_PHOTOS}
${enLigne ? `<p class="aide">${q.restantes ? `Il vous reste <b>${s(q.restantes, "modification comprise", "modifications comprises")}</b> en ${moisNom(q.mois)}, sur ${q.inclus}.` : `Vos ${s(q.inclus, "modification comprise", "modifications comprises")} de ${moisNom(q.mois)} sont utilisées. Vous pouvez envoyer votre demande : on vous proposera un prix, et rien ne commencera sans votre accord.`}</p>` : `<p class="aide">Votre site est en préparation : vos demandes ne sont pas comptées.</p>`}
<button class="btn" type="submit">Envoyer ma demande</button></form>
${ouverts.length ? `<h2>En cours</h2><ul class="dossiers" data-rafraichir>${ouverts.map(fiche).join("")}</ul>` : ""}
${fermes.length ? `<h2>Terminées</h2><ul class="dossiers">${fermes.map(fiche).join("")}</ul>` : ""}
<details class="regle"><summary>Qu'est-ce qu'une modification simple?</summary><p>${esc(REGLES.modificationSimple.definition)} Par exemple : ${REGLES.modificationSimple.exemples.map((x) => esc(x.charAt(0).toLowerCase() + x.slice(1))).join(", ")}.</p>
<p>Ne sont pas des modifications simples : ${REGLES.modificationSimple.exclus.map((x) => esc(x.charAt(0).toLowerCase() + x.slice(1))).join(", ")}. Pour ce genre de travail, on vous propose un prix (${argent(REGLES.horsForfait.prix)} par tranche de ${REGLES.horsForfait.minutes} minutes) et on attend votre accord avant de commencer.</p>
<p>Ce que vous changez vous-même dans votre portail ne compte jamais, pas plus que la correction d'une erreur de notre part.</p></details>`, { compte, onglets: onglets(row, "aide", nb) }), erreurs.length ? 422 : 200);
    };
    if (!post) return vue();
    const fd = await ui.formulaire(request, ENVOI_PHOTOS);
    if (!fd) return vue(["L'envoi est trop lourd, ou il n'a pas pu être lu. Réessayez avec moins de photos à la fois."]);
    const texte = D.para(fd.get("texte"), 2000), lu = await D.lireImages(fd.getAll("photos"));
    if (texte.length < 5) return vue(["Écrivez d'abord ce que vous voulez changer."], texte);
    if (lu.erreur) return vue([lu.erreur], texte);
    const r = await D.ouvrir(env, row, { compteId: compte.id, auteur: compte.nom, texte, images: lu.images });
    if (r.trop) return ui.vers(`${b}?ok=trop`);
    await A.noter(env, "client", "changement.demande", { compte: compte.id, site: row.id, detail: `dossier ${r.id}` });
    await avertir(env, "Portail Studio Atlas", `Demande reçue : ${row.nom}`, `${compte.nom} (${row.nom}) vient d'envoyer une demande depuis son portail.\n\n${texte}\n\n${r.genre === "hors" ? "Son quota du mois est atteint : un prix est à proposer." : `L'échéance de la garantie est dans ${REGLES.garantie.heures} heures.`}`);
    return ui.vers(`${b}/${r.id}?ok=1`);
  }

  // Un dossier : il doit appartenir à ce site, sinon il n'existe pas pour cette personne.
  const x = await D.un(env, +sous);
  if (!x || x.site_id !== row.id) return ui.introuvable(compte);
  if (action === "piece" && sous2 && !post) return D.servirPiece(env, x, +sous2);
  if (action === "prix" && post && !sous2) {
    const fd = await ui.formulaire(request), r = await D.repondrePrix(env, x, compte, fd && fd.get("reponse") === "oui");
    return ui.vers(`${b}/${x.id}${r.erreur ? "" : "?ok=prix"}`);
  }
  if (action) return ui.introuvable(compte);
  const vue = async (erreurs = [], texte = "") => {
    const frais = await D.un(env, x.id), { messages } = await D.contenu(env, frais), ok = url.searchParams.get("ok");
    return ui.html(ui.page("Ma demande", `<a class="retour" href="${b}">Mes demandes</a><h1>${titre(frais)}</h1>
${ok === "1" ? `<p class="succes" role="status"><b>C'est reçu.</b> ${frais.genre === "hors" ? "Vos modifications comprises de ce mois-ci sont utilisées : on vous propose un prix ici, et rien ne commence sans votre accord." : "On s'en occupe, et on vous répond ici."}</p>` : ok === "prix" ? `<p class="succes" role="status">C'est noté.</p>` : ""}${ui.erreursHtml(erreurs)}
<div class="suivi" data-rafraichir>${D.compteur(frais, { client: true })}${D.etapes(frais)}</div>
${frais.statut === "recue" && frais.genre === "hors" && !frais.prix_etat ? `<p class="note">Vos modifications comprises de ce mois-ci sont utilisées, ou ce travail dépasse une modification simple. On vous propose un prix ici : rien ne commence, et rien n'est facturé, sans votre accord.</p>` : ""}
${frais.statut !== "recue" && frais.reponse ? `<div class="resultat"><b>${frais.statut === "faite" ? "Ce qui a été fait" : "Pourquoi ce n'est pas possible"}</b><p>${esc(frais.reponse).replace(/\n/g, "<br>")}</p>${frais.statut === "faite" ? `<p><a href="${esc(ui.adresseSite(row))}" target="_blank" rel="noopener">Voir le résultat sur mon site</a></p>` : ""}</div>` : ""}
${frais.statut === "recue" && frais.prix_etat === "propose" ? `<form method="post" action="${b}/${frais.id}/prix" class="prix"><p><b>Prix proposé : ${argent(frais.prix)}</b> Ce travail dépasse ce que comprend votre forfait. Rien ne commence, et rien n'est facturé, sans votre accord.</p><p><button class="btn" type="submit" name="reponse" value="oui">J'accepte ce prix</button> <button class="btn second" type="submit" name="reponse" value="non">Non merci</button></p></form>` : ""}
<h2>Conversation</h2>${D.fil(frais, messages, "client", `${b}/${frais.id}`)}
${frais.statut === "recue" ? `<form method="post" action="${b}/${frais.id}" enctype="multipart/form-data" class="repondre"><label>${frais.etat === "attente" && frais.prix_etat !== "propose" ? "Votre réponse" : "Ajouter une précision"}<textarea name="texte" rows="3" maxlength="2000">${esc(texte)}</textarea></label>${D.CHAMP_PHOTOS}<button class="btn" type="submit">Envoyer</button></form>` : `<p class="aide">Ce dossier est fermé. Pour autre chose, <a href="${b}">faites une nouvelle demande</a>.</p>`}`, { compte }), erreurs.length ? 422 : 200);
  };
  if (!post) { await D.marquerLu(env, x, "client"); return vue(); }
  const fd = await ui.formulaire(request, ENVOI_PHOTOS);
  if (!fd) return vue(["L'envoi est trop lourd, ou il n'a pas pu être lu. Réessayez avec moins de photos à la fois."]);
  const texte = D.para(fd.get("texte"), 2000), lu = await D.lireImages(fd.getAll("photos"));
  if (lu.erreur) return vue([lu.erreur], texte);
  const r = await D.repondreClient(env, x, compte, texte, lu.images);
  return r.erreur ? vue([r.erreur], texte) : ui.vers(`${b}/${x.id}`);
}

// ---------- accès de l'équipe du commerce ----------
// Le propriétaire du commerce donne lui-même un accès à ses employés (horaire, annonces, demandes de ses clients) et le retire.
// Les autres propriétaires, eux, sont gérés par Studio Atlas : un employé ne peut pas devenir propriétaire d'ici.
export async function equipe(c) {
  const { env, row, compte, post, request, url, ui, sous, action } = c, { esc } = ui, b = `/client/s/${row.id}/equipe`, now = Date.now();
  const gens = (await env.DB.prepare(`SELECT c.id, c.nom, c.telephone, c.actif, c.derniere_connexion, a.role,
    (SELECT MAX(i.expire) FROM invitations i WHERE i.compte_id = c.id AND i.utilise IS NULL AND i.expire > ?1) AS invite FROM acces a JOIN comptes c ON c.id = a.compte_id WHERE a.site_id = ?2 ORDER BY (a.role = 'employe'), c.nom`).bind(now, row.id).all()).results || [];
  const adresse = row.statut === "enligne" && row.domaine ? `${row.domaine}/admin` : `${(c.portee && c.portee.studio ? c.portee.studio : url.origin).replace(/^https?:\/\//, "")}/apercu/${row.slug}/admin`;
  const code = (g, jeton) => ui.html(ui.page("Code d'accès", `<a class="retour" href="${b}">Accès de mon équipe</a><h1>Code de ${esc(g.nom)}</h1>
<p class="code-acces">${jeton.slice(0, 4)} ${jeton.slice(4)}</p>
<p><b>Ce code ne sera plus affiché.</b> Donnez-le à ${esc(String(g.nom).split(" ")[0])}, en personne ou à son propre numéro. Il sert une seule fois, d'ici 3 jours.</p>
<p>Pour entrer, ${esc(String(g.nom).split(" ")[0])} ouvre <b>${esc(adresse)}</b>, écrit ce code, puis active son empreinte, son visage ou un mot de passe.</p>
<p><a class="btn second" href="${b}">J'ai noté le code</a></p>`, { compte }));
  if (post) {
    const fd = await ui.formulaire(request);
    if (!fd) return ui.vers(b);
    if (!sous) {
      // Même règle que dans la console : le compte et son accès naissent ensemble, un seul par cellulaire et par site.
      const nom = ui.ligne1(fd.get("nom"), 80), telephone = ui.ligne1(fd.get("telephone"), 30), tel = A.chiffresTel(telephone);
      if (!nom || !tel) return ui.vers(`${b}?ok=incomplet`);
      if (gens.filter((g) => g.role === "employe").length >= MAX_EMPLOYES) return ui.vers(`${b}?ok=plein`);
      const poignee = A.alea(16);
      await env.DB.batch([
        env.DB.prepare("INSERT INTO comptes (nom, telephone, tel, poignee, cree) SELECT ?1, ?2, ?3, ?4, ?5 WHERE NOT EXISTS (SELECT 1 FROM comptes c JOIN acces a ON a.compte_id = c.id WHERE a.site_id = ?6 AND c.tel = ?3)").bind(nom, telephone, tel, poignee, now, row.id),
        env.DB.prepare("INSERT INTO acces (compte_id, site_id, role, cree) SELECT id, ?, 'employe', ? FROM comptes WHERE poignee = ?").bind(row.id, now, poignee),
      ]);
      const g = await env.DB.prepare("SELECT id, nom FROM comptes WHERE poignee = ?").bind(poignee).first();
      if (!g) return ui.vers(`${b}?ok=deja`);
      await A.noter(env, "client", "acces.cree", { compte: compte.id, site: row.id, detail: `employé : ${nom}` });
      return code(g, await A.inviter(env, g.id));
    }
    // Retirer un accès ou refaire un code : seulement pour un employé de CE site. Un propriétaire (soi-même compris) ne se retire pas d'ici.
    const g = gens.find((x) => x.id === +sous && x.role === "employe");
    if (!g) return ui.introuvable(compte);
    if (action === "code" && g.actif) { await A.noter(env, "client", "invitation.creee", { compte: compte.id, site: row.id, detail: g.nom }); return code(g, await A.inviter(env, g.id)); }
    if (action === "retirer") {
      await env.DB.batch([...A.coupure(env, g.id), env.DB.prepare("DELETE FROM acces WHERE compte_id = ? AND site_id = ? AND role = 'employe'").bind(g.id, row.id)]);
      await A.fermerOrphelins(env);
      await A.noter(env, "client", "acces.retire", { compte: compte.id, site: row.id, detail: g.nom });
      return ui.vers(`${b}?ok=retire`);
    }
    return ui.introuvable(compte);
  }
  if (sous) return ui.introuvable(compte);
  const ok = url.searchParams.get("ok"), MSG = { incomplet: "Il faut le nom et le cellulaire au complet, avec l'indicatif régional.", plein: `Vous avez déjà ${MAX_EMPLOYES} employés. Retirez un accès pour en ajouter un.`, deja: "Ce cellulaire a déjà un accès à votre site." };
  return ui.html(ui.page("Accès de mon équipe", `<a class="retour" href="/client/s/${row.id}/modifier">Modifier mon site</a><h1>Accès de mon équipe</h1>
<p class="sous">Un employé peut changer l'horaire et l'annonce, et voir les demandes de vos clients. Il ne voit ni votre forfait, ni vos demandes à Studio Atlas, ni cette page.</p>
${MSG[ok] ? `<div class="alerte" role="alert">${MSG[ok]}</div>` : ok === "retire" ? `<p class="succes" role="status">Accès retiré. Cette personne est déconnectée.</p>` : ""}
<ul class="demandes">${gens.map((g) => `<li class="demande"><p class="entete"><b>${esc(g.nom)}${g.id === compte.id ? " (vous)" : ""}</b><span>${g.role === "employe" ? "Employé" : "Propriétaire"}</span></p>
<p class="aide">${!g.actif ? "Accès désactivé" : g.derniere_connexion ? `Dernière connexion le ${esc(ui.quand(g.derniere_connexion))}` : g.invite ? `Code remis, valide jusqu'au ${esc(ui.quand(g.invite))}` : "Jamais entré : son code est expiré"}</p>
${g.role === "employe" ? `<form method="post" action="${b}/${g.id}/retirer"><button class="btn second" type="submit" formaction="${b}/${g.id}/code">Nouveau code</button> <button class="btn second" type="submit">Retirer son accès</button></form>` : ""}</li>`).join("")}</ul>
<h2>Ajouter un employé</h2>
<form method="post" action="${b}"><label>Son nom<input name="nom" maxlength="80" autocomplete="off" required></label><label>Son cellulaire<input name="telephone" type="tel" maxlength="30" placeholder="418 555-1234" autocomplete="off" required></label>
<p class="aide">Son cellulaire lui sert à entrer par mot de passe. Aucun texto ne lui est envoyé : c'est vous qui lui remettez son code.</p><button class="btn" type="submit">Créer son accès</button></form>
<p class="pied">Pour ajouter un autre propriétaire, écrivez-nous.</p>`, { compte }));
}

// ---------- mise en route d'un nouveau client ----------
// Ce que le commerçant fournit avant la mise en ligne. Son contenu (coordonnées, horaire, services, photos) est déjà dans son
// aperçu : les étapes y mènent. Le reste (entreprise, préférences, domaine, forfait) est gardé ici, et il reprend quand il veut.
const lire1 = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
export const DOMAINES = { ai: "J'ai déjà un nom de domaine", veux: "Je n'en ai pas : occupez-vous-en", sais: "Je ne sais pas" };
export async function etatDepart(env, row, d) {
  let g = null; try { g = await env.DB.prepare("SELECT * FROM integrations WHERE site_id = ?").bind(row.id).first(); } catch {}
  let data = {}; try { data = JSON.parse(g?.data || "{}") || {}; } catch {}
  const e = data.entreprise || {}, b = `/client/s/${row.id}`, surMesure = !!d.surMesure;
  const etapes = [
    ...(surMesure ? [["contenu", "Le contenu de votre aperçu", true, `${b}/modifier`]] : [
      ["coordonnees", "Vos coordonnées", !!(d.telephone && d.adresse), `${b}/coordonnees`], ["horaire", "Votre horaire", Object.keys(d.horaire).length > 0, `${b}/horaire`],
      ["services", "Vos services et vos prix", d.services.length > 0, `${b}/prix`], ["photos", "Votre logo et vos photos", d.photos.length > 0 || !!data.logo, `${b}/photos`]]),
    ["entreprise", "Votre entreprise", !!(e.nom && e.responsable && e.courriel), "#entreprise"], ["domaine", "Votre nom de domaine", !!(data.domaine && data.domaine.choix), "#domaine"],
    ["forfait", "Votre forfait", !!(data.forfait && data.forfait.cle), "#forfait"],
  ].map(([cle, nom, fait, lien]) => ({ cle, nom, fait, lien }));
  return { data, etapes, manquants: etapes.filter((x) => !x.fait), approuve: g?.approuve || 0, aJour: !!g?.approuve && g.approuve_etat === row.modifie, preferences: data.preferences || "" };
}
export async function depart(c) {
  const { env, row, d, compte, post, request, url, ui } = c, { esc } = ui, b = `/client/s/${row.id}/depart`, now = Date.now();
  if (post) {
    const fd = await ui.formulaire(request, ENVOI_PHOTOS);
    if (!fd) return ui.vers(`${b}?ok=lourd`);
    const etat = await etatDepart(env, row, d), data = etat.data, groupe = String(fd.get("groupe") || "");
    const garder = () => env.DB.prepare("INSERT INTO integrations (site_id, data, modifie) VALUES (?1, ?2, ?3) ON CONFLICT (site_id) DO UPDATE SET data = ?2, modifie = ?3").bind(row.id, JSON.stringify(data), now).run();
    if (groupe === "entreprise") data.entreprise = { nom: lire1(fd.get("nom"), 120), responsable: lire1(fd.get("responsable"), 80), courriel: lire1(fd.get("courriel"), 120).toLowerCase(), adresse: lire1(fd.get("adresse"), 200), neq: lire1(fd.get("neq"), 20) };
    else if (groupe === "preferences") data.preferences = D.para(fd.get("preferences"), 1500);
    else if (groupe === "domaine") data.domaine = { choix: Object.hasOwn(DOMAINES, String(fd.get("choix"))) ? String(fd.get("choix")) : "", nom: lire1(fd.get("domaine"), 80).toLowerCase(), registraire: lire1(fd.get("registraire"), 80) };
    else if (groupe === "forfait") data.forfait = { cle: FORFAITS.some((f) => f.cle === fd.get("cle")) ? String(fd.get("cle")) : "", annuel: fd.get("frequence") === "annuel" };
    else if (groupe === "logo") {
      const lu = await D.lireImages([fd.get("logo")], 1);
      if (lu.erreur || !lu.images.length) return ui.vers(`${b}?ok=logo`);
      data.logo = await garderPhoto(env, row, lu.images[0]);
    } else if (groupe === "approuver") {
      // L'approbation porte sur l'état exact du site à ce moment : s'il change ensuite, elle est montrée comme à refaire.
      await garder();
      await env.DB.prepare("UPDATE integrations SET approuve = ?, approuve_etat = ?, approuve_par = ? WHERE site_id = ?").bind(now, row.modifie, compte.id, row.id).run();
      await A.noter(env, "client", "apercu.approuve", { compte: compte.id, site: row.id });
      return ui.vers(`${b}?ok=approuve`);
    } else return ui.introuvable(compte);
    await garder();
    return ui.vers(`${b}?ok=1#${groupe}`);
  }
  const etat = await etatDepart(env, row, d), { data } = etat, e = data.entreprise || {}, dom = data.domaine || {}, f = data.forfait || {}, ok = url.searchParams.get("ok");
  const bloc = (id, titre, corps) => `<section class="depart-bloc" id="${id}"><h2>${titre}</h2><form method="post" action="${b}"${id === "logo" ? ' enctype="multipart/form-data"' : ""}><input type="hidden" name="groupe" value="${id}">${corps}<button class="btn second" type="submit">Enregistrer</button></form></section>`;
  return ui.html(ui.page("Mise en route", `<a class="retour" href="/client/s/${row.id}">${esc(row.nom)}</a><h1>Mise en route</h1>
<p class="sous">Ce qu'il nous faut pour mettre votre site en ligne. Remplissez ce que vous pouvez : tout est gardé, et vous reprenez quand vous voulez.</p>
${ok === "1" ? `<p class="succes" role="status">C'est gardé.</p>` : ok === "approuve" ? `<p class="succes" role="status"><b>Aperçu approuvé.</b> On vous écrit pour la suite : le contrat, le paiement et la mise en ligne se font avec vous, pas ici.</p>` : ok === "logo" ? `<div class="alerte" role="alert">Ce fichier n'a pas pu être gardé. Choisissez une image (JPEG, PNG ou WebP).</div>` : ok === "lourd" ? `<div class="alerte" role="alert">L'envoi est trop lourd. Réessayez.</div>` : ""}
<ol class="etapes depart">${etat.etapes.map((x) => `<li class="${x.fait ? "fait" : "avenir"}"><a href="${x.lien}"><b>${x.nom}</b><span>${x.fait ? "Reçu" : "À fournir"}</span></a></li>`).join("")}<li class="${etat.aJour ? "fait" : "avenir"}"><a href="#approuver"><b>Approuver votre aperçu</b><span>${etat.aJour ? "Approuvé" : etat.approuve ? "À refaire : le site a changé" : "À faire"}</span></a></li></ol>
${bloc("entreprise", "Votre entreprise", `<label>Nom légal de l'entreprise<input name="nom" maxlength="120" value="${esc(e.nom || "")}" autocomplete="organization"></label>
<label>Personne responsable<input name="responsable" maxlength="80" value="${esc(e.responsable || "")}" autocomplete="name"></label>
<label>Courriel pour les factures<input name="courriel" type="email" maxlength="120" value="${esc(e.courriel || "")}" autocomplete="email"></label>
<label>Adresse de facturation (si elle diffère de celle du commerce)<input name="adresse" maxlength="200" value="${esc(e.adresse || "")}"></label>
<label>Numéro d'entreprise du Québec (facultatif)<input name="neq" maxlength="20" value="${esc(e.neq || "")}" inputmode="numeric"></label>`)}
${bloc("logo", "Votre logo", `${data.logo ? `<p><img src="${img(data.logo)}" alt="Votre logo" width="160" height="120" loading="lazy"></p>` : ""}<label class="photos-bouton">${data.logo ? "Remplacer le logo" : "Choisir votre logo"}<input type="file" name="logo" accept="image/jpeg,image/png,image/webp" data-reduire></label><p class="aide">Pas de logo? Ce n'est pas obligatoire.</p>`)}
${bloc("preferences", "Vos préférences", `<label>Ce que vous aimez, ce que vous voulez éviter (facultatif)<textarea name="preferences" rows="4" maxlength="1500" placeholder="Des couleurs, un style, le ton de vos textes, un site que vous trouvez beau.">${esc(etat.preferences)}</textarea></label>`)}
${bloc("domaine", "Votre nom de domaine", `<p class="aide">C'est l'adresse de votre site, comme moncommerce.ca.</p>${Object.entries(DOMAINES).map(([k, nom]) => `<label class="coche"><input type="radio" name="choix" value="${k}"${dom.choix === k ? " checked" : ""}> ${nom}</label>`).join("")}
<label>Lequel? (si vous en avez un)<input name="domaine" maxlength="80" value="${esc(dom.nom || "")}" placeholder="moncommerce.ca" autocapitalize="none"></label><label>Où l'avez-vous acheté? (si vous le savez)<input name="registraire" maxlength="80" value="${esc(dom.registraire || "")}"></label>
<p class="aide">Rien n'est acheté ni branché à partir d'ici : on règle ça avec vous.</p>`)}
${bloc("forfait", "Votre forfait", `${FORFAITS.map((x) => `<label class="coche"><input type="radio" name="cle" value="${x.cle}"${f.cle === x.cle ? " checked" : ""}> <span><b>${esc(x.nom)}</b> : ${x.mois == null ? "sur soumission" : `${argent(x.mois)} par mois, ${argent(x.creation)} de création`}</span></label>`).join("")}
<label>Paiement<select name="frequence"><option value="mensuel">Chaque mois</option><option value="annuel"${f.annuel ? " selected" : ""}>Une fois par année (${REGLES.annuel.moisPayes} mois payés pour ${REGLES.annuel.moisCouverts})</option></select></label>
<p class="aide">C'est votre souhait, pas un engagement : le forfait est confirmé avec vous avant la signature.</p>`)}
<section class="depart-bloc" id="approuver"><h2>Approuver votre aperçu</h2>
<p>Regardez votre aperçu une dernière fois. S'il vous convient, approuvez-le : on prépare alors sa mise en ligne. <a href="${esc(ui.adresseSite(row))}" target="_blank" rel="noopener">Ouvrir l'aperçu</a></p>
${etat.approuve ? `<p class="${etat.aJour ? "succes" : "note"}">${etat.aJour ? `Approuvé le ${esc(ui.quand(etat.approuve))}.` : `Approuvé le ${esc(ui.quand(etat.approuve))}, mais votre site a changé depuis. Approuvez-le de nouveau s'il vous convient toujours.`}</p>` : ""}
${etat.aJour ? "" : `<form method="post" action="${b}"><input type="hidden" name="groupe" value="approuver"><button class="btn" type="submit">J'approuve mon aperçu</button></form>`}
${etat.manquants.length ? `<p class="aide">Il manque encore : ${etat.manquants.map((x) => esc(x.nom.charAt(0).toLowerCase() + x.nom.slice(1))).join(", ")}. Vous pouvez approuver quand même : on vous relancera pour le reste.</p>` : ""}</section>`, { compte }));
}
