// Le côté studio des demandes : la même liste et la même fiche pour le propriétaire (console) et pour un employé (bureau).
// L'appelant a déjà établi qui est là (qui) et vérifié son accès au site du dossier.
import * as D from "./dossiers.js";
import * as E from "./edition.js";
import { REGLES, argent } from "./forfaits.js";

export const TETE = '<link rel="stylesheet" href="/suivi.css"><script src="/suivi.js" defer></script>';
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const titre = (x) => esc(String(x.texte).split("\n")[0].slice(0, 90));
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");

export const compteursHtml = (n) => `<ul class="ds-compteurs" aria-label="État des demandes"><li class="${n.expirees ? "rouge" : ""}"><b>${n.expirees}</b>Expirées</li><li class="${n.urgentes ? "orange" : ""}"><b>${n.urgentes}</b>Urgentes (moins de 18 h)</li>
<li><b>${n.nonVues}</b>Non consultées</li><li><b>${n.nonAssignees}</b>Non assignées</li><li><b>${n.attente}</b>En attente du commerçant</li><li><b>${n.nonLus}</b>Messages non lus</li></ul>`;

export function listeHtml(liste, base) {
  if (!liste.length) return '<p class="empty">Aucune demande ici.</p>';
  return `<ul class="ds-liste" data-rafraichir>${liste.map((x) => `<li><a href="${base}/${x.id}"><span class="ds-quoi"><b>${esc(x.site)}</b><span>${titre(x)}</span>
<span class="ds-meta">${x.statut === "recue" && !x.vue ? '<i class="vif">Non consultée</i>' : ""}${x.non_lus ? `<i class="vif">${x.non_lus} message${x.non_lus > 1 ? "s" : ""} non lu${x.non_lus > 1 ? "s" : ""}</i>` : ""}${x.statut === "recue" ? (x.pris ? `<i>${esc(x.responsable || x.pris_par || "Studio Atlas")}</i>` : '<i class="doux">Non assignée</i>') : ""}
${x.genre !== "simple" ? `<i>${esc(D.GENRES[x.genre])}</i>` : ""}${x.prix_etat === "propose" ? '<i class="doux">Prix en attente d’accord</i>' : ""}<span>${esc(D.CANAUX[x.canal] || x.canal)}, reçue le ${esc(D.quand(x.ts))}</span></span></span>${D.compteur(x)}</a></li>`).join("")}</ul>`;
}

// Formulaire d'inscription d'une demande reçue hors du portail. L'heure du message fait foi : c'est d'elle que partent les 48 heures.
export const saisieHtml = (action, sites) => `<form method="post" action="${action}" enctype="multipart/form-data" class="fgrid"><input type="hidden" name="action" value="saisir">
<label>Commerce<select name="site" required><option value="">Choisir…</option>${sites.map((s) => `<option value="${s.id}">${esc(s.nom)}</option>`).join("")}</select></label>
<label>Reçue par<select name="canal"><option value="texto">Texto</option><option value="courriel">Courriel</option><option value="telephone">Téléphone</option></select></label>
<label>Reçue le<input type="datetime-local" name="recu" required></label>
<label style="grid-column:1/-1">Ce que le commerçant demande<textarea name="texte" rows="3" maxlength="2000" required></textarea></label>
<div style="grid-column:1/-1">${D.CHAMP_PHOTOS}</div><div><button type="submit">Inscrire la demande</button></div></form>`;
// « 2026-12-22T15:01 », heure de Rimouski, vers un moment. L'écart du fuseau est lu à cette date-là (heure d'été ou d'hiver).
export function heureLocale(v) {
  const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) return 0;
  const utc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const p = {}; new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(utc)).forEach((x) => (p[x.type] = +x.value));
  return utc + (utc - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute));
}
export async function saisir(env, fd, qui) {
  const row = await env.DB.prepare("SELECT * FROM sites WHERE id = ? AND statut != 'archive'").bind(+fd.get("site") || 0).first();
  const texte = D.para(fd.get("texte"), 2000), canal = Object.hasOwn(D.CANAUX, String(fd.get("canal"))) && fd.get("canal") !== "portail" ? String(fd.get("canal")) : "", ts = heureLocale(fd.get("recu"));
  if (!row || !canal || texte.length < 5) return { erreur: "Il faut le commerce, le moyen de réception et la demande." };
  if (!ts || ts > Date.now() + 60e3 || ts < Date.now() - 31 * 864e5) return { erreur: "L’heure de réception doit être passée, et dater d’un mois au plus." };
  const lu = await D.lireImages(fd.getAll("photos"));
  if (lu.erreur) return { erreur: lu.erreur };
  const r = await D.ouvrir(env, row, { auteur: `${row.nom} (par ${D.CANAUX[canal].toLowerCase()})`, texte, images: lu.images, canal, saisie: qui.nom, ts });
  return r.trop ? { erreur: "Trop de demandes inscrites pour ce commerce depuis 24 heures." } : { ok: true, id: r.id, row };
}

// Une photo jointe par le commerçant entre dans le brouillon du site : rien n'est en ligne avant la publication, au bureau.
async function photoAuSite(env, origine, x, qui, pid) {
  if (!qui.droits.has("brouillon")) return { refus: "Votre compte n’a pas le droit « Préparer un brouillon »." };
  const p = await env.DB.prepare("SELECT * FROM dossier_pieces WHERE id = ? AND dossier_id = ?").bind(pid, x.id).first(), row = await env.DB.prepare("SELECT * FROM sites WHERE id = ?").bind(x.site_id).first();
  const corps = p && row ? await env.IMAGES.get(p.cle, { type: "arrayBuffer" }) : null;
  if (!corps) return { erreur: "Photo introuvable." };
  const cle = `sites/${row.id}/${hex(8)}.jpg`;
  await env.IMAGES.put(cle, corps, { metadata: { type: p.type, site: row.id, at: Date.now(), dossier: x.id } });
  await env.DB.prepare("INSERT INTO dossiers_journal (genre, ref, ts, qui, action, detail) VALUES ('demande',?,?,?,'photo',?)").bind(x.id, Date.now(), qui.nom, `Photo du commerçant copiée dans les photos du site (${cle})`).run();
  if (x.site_data && JSON.parse(x.site_data).surMesure) return { ok: true, info: `Photo copiée : ${cle}. Ce site est sur mesure : collez cette adresse dans le champ image voulu, depuis l’éditeur du bureau.` };
  const b = await E.brouillonDe(env, row.id), d = JSON.parse(b ? b.data : row.data || "{}"), photos = [...(Array.isArray(d.photos) ? d.photos : []), cle];
  const r = await E.ecrire(env, origine, row, qui, b ? b.rev : 0, { photos }, [cle]);
  return r.ok ? { ok: true, info: "Photo ajoutée au brouillon du site. Ouvrez le site dans le bureau pour la placer et publier." } : { erreur: r.erreur || r.raison || "Le brouillon n’a pas pu être écrit." };
}

// Reçoit le formulaire d'une fiche et applique l'action demandée.
export async function traiter(env, request, origine, x, qui) {
  const n = Number(request.headers.get("content-length"));
  if (!(n >= 0) || n > 4e6) return { erreur: "Envoi trop lourd : moins de photos à la fois." };
  let fd; try { fd = await request.formData(); } catch { return { erreur: "Envoi illisible." }; }
  const c = Object.fromEntries(["action", "texte", "genre", "prix", "minutes", "employe", "priorite", "note"].map((k) => [k, typeof fd.get(k) === "string" ? fd.get(k) : ""]));
  // Agir sur un dossier, c'est l'avoir ouvert : l'accusé de lecture ne dépend pas du chemin pris pour arriver au formulaire.
  await D.marquerLu(env, x, "studio", qui.nom);
  if (c.action === "photo") return photoAuSite(env, origine, x, qui, +fd.get("piece") || 0);
  const lu = await D.lireImages(fd.getAll("photos"));
  return lu.erreur ? { erreur: lu.erreur } : D.agir(env, x, qui, c, lu.images);
}

// La fiche d'un dossier. base : « /admin/demandes » ou « /employee/demandes ». employes : pour confier (propriétaire seulement).
export async function ficheHtml(env, x, qui, base, { employes = [], message = "", erreur = "" } = {}) {
  const { messages, journal } = await D.contenu(env, x), ouvert = x.statut === "recue", peut = qui.droits.has("modifier"), u = `${base}/${x.id}`;
  const q = await D.quota(env, { id: x.site_id, data: x.site_data, statut: x.site_statut }, x.mois || undefined), f = q.forfait, client = x.site_statut === "enligne";
  const form = (corps, plus = "") => `<form method="post" action="${u}"${plus}>${corps}</form>`;
  const bouton = (action, nom, classe = "") => `<button type="submit" name="action" value="${action}"${classe ? ` class="${classe}"` : ""}>${nom}</button>`;
  const fil = D.fil(x, messages, "studio", u).replace(/<a href="([^"]+\/piece\/(\d+))"[^>]*>(<img[^>]*>)<\/a>/g, (_, href, pid, im) =>
    `<span class="ds-piece"><a href="${href}" target="_blank" rel="noopener">${im}</a>${ouvert && qui.droits.has("brouillon") ? form(`<input type="hidden" name="piece" value="${pid}">${bouton("photo", "Ajouter au site", "light")}`) : ""}</span>`);
  return `${TETE}<p><a href="${base}">← Toutes les demandes</a></p>
<div class="hd"><h1>${titre(x)}</h1><span class="sub">${esc(x.site)} · ${esc(D.CANAUX[x.canal] || x.canal)}${x.saisie ? `, inscrite par ${esc(x.saisie)}` : x.demandeur ? `, par ${esc(x.demandeur)}` : ""}</span></div>
${erreur ? `<p class="ds-alerte" role="alert">${esc(erreur)}</p>` : ""}${message ? `<p class="ds-ok" role="status">${esc(message)}</p>` : ""}
<div class="ds-fiche"><div>
<section class="card"><h2 style="margin-top:0">Conversation</h2>${fil}
${ouvert && peut ? form(`<label>Message au commerçant<textarea name="texte" rows="3" maxlength="1500"></textarea></label>${D.CHAMP_PHOTOS}
<div class="ds-boutons">${bouton("message", "Envoyer")}${x.etat === "attente" ? "" : bouton("attendre", "Envoyer et attendre sa réponse", "light")}</div>
<p class="muted">${x.etat === "attente" ? "Ce dossier attend la réponse du commerçant. Votre message s'ajoute à la conversation." : `« Attendre sa réponse » met le dossier en attente : il faut donc y écrire ce qu'il vous manque. ${x.genre === "hors" ? "" : x.attentes === 0 && Date.now() - x.complet <= D.PREMIERE ? "Les 48 heures repartiront à sa réponse." : "Le compte à rebours sera seulement suspendu : il reprendra où il s’est arrêté."}`}</p>`, ' enctype="multipart/form-data"') : ""}</section>
${ouvert && peut ? `<section class="card"><h2 style="margin-top:0">Fermer le dossier</h2>${form(`<label>Pour le commerçant : ce qui a été fait, ou pourquoi ce n'est pas possible<textarea name="texte" rows="3" maxlength="1500" required></textarea></label>
<label>Temps passé, en minutes (objectif du forfait ${esc(f.nom)} : ${f.minutes} min)<input name="minutes" type="number" min="0" max="6000" inputmode="numeric"></label>
<div class="ds-boutons">${bouton("faite", "C’est fait")}${bouton("refusee", "Refuser, avec cette justification", "danger")}</div>`)}</section>` : ""}
${!ouvert && x.reponse ? `<section class="card"><h2 style="margin-top:0">${x.statut === "faite" ? "Ce qui a été fait" : "Justification du refus"}</h2><p>${esc(x.reponse).replace(/\n/g, "<br>")}</p>${x.minutes != null ? `<p class="muted">${x.minutes} min de travail (objectif : ${f.minutes} min).</p>` : ""}</section>` : ""}
<section class="card"><h2 style="margin-top:0">Historique</h2><ol class="ds-journal">${journal.map((j) => `<li><b>${esc(D.quand(j.ts))}</b> · ${esc(j.qui)} · ${esc(j.detail || j.action)}</li>`).join("")}</ol></section>
</div><aside class="ds-cote">${D.compteur(x)}
<section class="card"><h2 style="margin-top:0">Dossier</h2>
<p><b>${esc(D.GENRES[x.genre])}</b>${x.genre === "hors" && x.prix != null ? ` · ${argent(x.prix)} (${x.prix_etat === "accepte" ? "accepté" : x.prix_etat === "refuse" ? "refusé" : "en attente d’accord"})` : ""}</p>
<p class="muted">${client ? `Forfait ${esc(f.nom)} : ${q.faites + q.cours} sur ${q.inclus} modification${q.inclus > 1 ? "s" : ""} comprise${q.inclus > 1 ? "s" : ""} en ${esc(D.moisLisible(q.mois))}.` : "Site en préparation : les demandes ne sont pas comptées, et aucun remboursement ne s’applique."}</p>
<p class="muted">Responsable : <b>${x.pris ? esc(x.responsable || x.pris_par || "Studio Atlas") : "personne"}</b>${x.vue ? ` · consultée le ${esc(D.quand(x.vue))}` : ""}</p>
${ouvert && peut ? `${form(`<div class="ds-boutons">${bouton("prendre", x.pris ? "Reprendre le dossier" : "Prendre en charge")}${x.etat === "attente" && x.prix_etat !== "propose" ? bouton("reprendre", "Lever l’attente", "light") : ""}</div>`)}
${qui.proprio && employes.length ? form(`<label>Confier à<select name="employe"><option value="0">Personne (remettre à l'équipe)</option>${employes.map((e) => `<option value="${e.id}"${e.id === x.responsable_id ? " selected" : ""}>${esc(e.nom)}</option>`).join("")}</select></label>${bouton("confier", "Confier", "light")}`) : ""}
<h2>Classer</h2>${form(`<label>Genre<select name="genre">${Object.entries(D.GENRES).map(([k, nom]) => `<option value="${k}"${k === x.genre ? " selected" : ""}>${esc(nom)}</option>`).join("")}</select></label>
<label>Prix proposé, si hors forfait (${argent(REGLES.horsForfait.prix)} par ${REGLES.horsForfait.minutes} min)<input name="prix" inputmode="decimal" value="${x.prix ?? ""}"></label>
<label>Ce que le prix comprend (envoyé au commerçant)<textarea name="texte" rows="2" maxlength="1500"></textarea></label>${bouton("classer", "Classer", "light")}`)}
<h2>Relève</h2>${form(`<label>Note pour l'équipe (jamais montrée au commerçant)<textarea name="note" rows="2" maxlength="1200">${esc(x.note || "")}</textarea></label>
<label>Priorité<select name="priorite">${[["basse", "Basse"], ["normale", "Normale"], ["haute", "Haute"]].map(([k, nom]) => `<option value="${k}"${k === x.priorite ? " selected" : ""}>${nom}</option>`).join("")}</select></label>${bouton("noter", "Garder la note", "light")}`)}` : x.note ? `<p class="muted"><b>Note de relève.</b> ${esc(x.note)}</p>` : ""}</section>
<section class="card"><h2 style="margin-top:0">Vu par le commerçant</h2>${D.etapes(x)}</section></aside></div>`;
}
