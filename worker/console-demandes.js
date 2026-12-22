// Console du propriétaire, phase 3 : centre de demandes, remboursements, journal, prospects, clients, relation commerciale
// d'un commerce, et la source de données du futur écran Atlas Live. Appelé par admin.js, donc après la connexion du propriétaire.
import * as A from "./acces.js";
import * as D from "./dossiers.js";
import * as S from "./studio-dossiers.js";
import { FORFAITS, REGLES, forfaitDe, quotaDe, argent } from "./forfaits.js";
import { lireData } from "./sites.js";
import { etatDepart, DOMAINES } from "./client-pages.js";
import { enService } from "./equipe.js";

const TZ = "America/Toronto";
export const PROPRIO = { proprio: true, id: 0, nom: "Propriétaire", acteur: "studio", droits: new Set(["voir", "brouillon", "modifier", "publier", "restaurer"]) };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const quand = (ts) => new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }).format(new Date(ts));
const ligne1 = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const un = async (q) => { try { return await q.first(); } catch { return null; } };   // schéma de la phase 3 absent : zéro partout
const tous = async (q) => { try { return (await q.all()).results || []; } catch { return []; } };

// Les pastilles du menu de la console.
export async function compterTout(env) {
  const [m, d, r] = await Promise.all([un(env.DB.prepare("SELECT COUNT(*) AS n FROM messages WHERE traite = 0 AND spam = 0")), D.compteurs(env), un(env.DB.prepare("SELECT COUNT(*) AS n FROM remboursements WHERE statut = 'a_verifier'"))]);
  return { nouveaux: m?.n || 0, demandes: d.ouvertes, expirees: d.expirees, remboursements: r?.n || 0 };
}
// Encadré du haut de l'accueil : ce qui demande l'attention du propriétaire aujourd'hui.
export async function operations(env) {
  await D.verifier(env);
  const n = await D.compteurs(env), r = await un(env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(montant), 0) AS total FROM remboursements WHERE statut = 'a_verifier'"));
  const a = await un(env.DB.prepare("SELECT COUNT(*) AS n FROM messages WHERE traite = 0 AND spam = 0 AND details LIKE '%\"type\":\"apercu\"%'"));
  return `${S.TETE}<section class="card"><h2>Demandes des commerçants</h2>${S.compteursHtml(n)}
<p style="margin:0"><a class="btn sm" href="/admin/demandes">Ouvrir le centre de demandes</a>${r?.n ? ` <a class="btn sm" style="background:#B42318" href="/admin/remboursements">${r.n} remboursement${r.n > 1 ? "s" : ""} à vérifier (${argent(r.total)})</a>` : ""}${a?.n ? ` <a class="btn sm" style="background:#E9F2F7;color:#0B1B33" href="/admin/prospects">${a.n} demande${a.n > 1 ? "s" : ""} d'aperçu à traiter</a>` : ""}</p></section>`;
}

// ---------- prospects : les demandes d'aperçu reçues par le site public ----------
export async function demandesApercu(env) {
  const rows = await tous(env.DB.prepare("SELECT * FROM messages WHERE spam = 0 AND details IS NOT NULL ORDER BY traite ASC, ts DESC LIMIT 60"));
  const autres = (await un(env.DB.prepare("SELECT COUNT(*) AS n FROM messages WHERE spam = 0 AND traite = 0 AND details IS NULL")))?.n || 0;
  const une = (m) => {
    let k = {}; try { k = JSON.parse(m.details) || {}; } catch {}
    const fait = (nom, v) => (v ? `<div><span>${nom}</span>${esc(v)}</div>` : "");
    return `<div class="msg${m.traite ? " done" : ""}" id="m${m.id}"><div><span class="who">${esc(m.entreprise || m.nom)}</span> ${m.traite ? '<span class="tag ok">Traitée</span>' : '<span class="tag">Nouvelle</span>'}</div>
<div class="meta">${esc(quand(m.ts))} · ${esc(m.nom)}${m.telephone ? ` · ${esc(m.telephone)}` : ""}${m.courriel ? ` · ${esc(m.courriel)}` : ""}</div>
<div class="facts" style="margin:10px 0">${fait("Secteur", k.secteur)}${fait("Site actuel", k.site)}${fait("Réseaux sociaux", k.reseaux)}${fait("Forfait envisagé", k.forfait)}</div>
${m.message ? `<p><b>Ses besoins.</b> ${esc(m.message)}</p>` : ""}${k.infos ? `<p><b>Pour préparer l'aperçu.</b> ${esc(k.infos)}</p>` : ""}
<a class="btn sm" href="/admin/sites/nouveau?message=${m.id}">Préparer son aperçu</a>
<form class="inline" method="post" action="/admin/messages/${m.id}/${m.traite ? "rouvrir" : "traite"}"><input type="hidden" name="suite" value="/admin/prospects"><button class="light" type="submit">${m.traite ? "Remettre à traiter" : "Marquer traitée"}</button></form></div>`;
  };
  return `<section class="card" id="apercus-demandes"><h2>Demandes d'aperçu reçues</h2>
<p class="muted">Envoyées par le formulaire du site public. L'aperçu se prépare à la main : « Préparer son aperçu » ouvre la fiche déjà remplie avec ce que le commerce a écrit.</p>
${rows.length ? rows.map(une).join("") : '<p class="empty">Aucune demande d’aperçu pour l’instant.</p>'}
<p style="margin:12px 0 0"><a href="/admin/messages">Autres messages du site${autres ? ` (${autres} à traiter)` : ""}</a></p></section>`;
}
// Ce qu'une demande d'aperçu apporte à la fiche d'un nouvel aperçu.
export async function depuisMessage(env, id) {
  const m = await un(env.DB.prepare("SELECT * FROM messages WHERE id = ? AND spam = 0").bind(id));
  if (!m) return null;
  let k = {}; try { k = JSON.parse(m.details || "{}") || {}; } catch {}
  return { nom: m.entreprise || "", d: { metier: k.secteur || "", telephone: m.telephone || "", courriel: m.courriel || "", facebook: /^https:\/\/(www\.)?facebook\.com\//.test(k.reseaux || "") ? k.reseaux : "" },
    notes: [`Demande d'aperçu de ${m.nom}, reçue le ${quand(m.ts)}.`, k.site && `Site actuel : ${k.site}`, k.reseaux && `Réseaux : ${k.reseaux}`, m.message && `Besoins : ${m.message}`, k.infos && `À savoir : ${k.infos}`, k.forfait && `Forfait envisagé : ${k.forfait}`].filter(Boolean).join("\n").slice(0, 2000) };
}

// ---------- clients : les commerces en ligne, leur forfait, leur quota, leurs demandes ----------
export async function clientsEnLigne(env) {
  const mois = D.moisDe(Date.now());
  const rows = await tous(env.DB.prepare(`SELECT s.id, s.nom, s.domaine, s.data, (SELECT COUNT(*) FROM changements c WHERE c.site_id = s.id AND c.statut = 'recue') AS ouvertes,
    (SELECT COUNT(*) FROM changements c WHERE c.site_id = s.id AND c.mois = ?1 AND c.genre = 'simple' AND c.statut != 'refusee') AS utilisees,
    (SELECT ROUND(AVG(c.minutes)) FROM changements c WHERE c.site_id = s.id AND c.minutes IS NOT NULL) AS minutes FROM sites s WHERE s.statut = 'enligne' ORDER BY s.nom COLLATE NOCASE`).bind(mois));
  const mrr = rows.reduce((t, r) => t + (forfaitDe(lireData(r)).mois || 0), 0);
  return { n: rows.length, mrr, html: `<section class="card"><h2>Commerces en ligne</h2>${rows.length ? `<table><tr><th>Commerce</th><th>Forfait</th><th style="text-align:right">Par mois</th><th>Modifications de ${esc(D.moisLisible(mois))}</th><th>Demandes ouvertes</th><th>Temps moyen</th></tr>${rows.map((r) => {
    const d = lireData(r), f = forfaitDe(d), q = quotaDe(d);
    return `<tr><td><a href="/admin/sites/${r.id}#commerce"><strong>${esc(r.nom)}</strong></a>${r.domaine ? `<br><span class="muted">${esc(r.domaine)}</span>` : ""}</td><td>${esc(f.nom)}</td><td class="n">${f.mois == null ? "Sur soumission" : argent(f.mois)}</td>
<td>${r.utilisees} sur ${q}${r.utilisees > q ? ' <span class="tag hot">Dépassé</span>' : ""}</td><td>${r.ouvertes ? `<a href="/admin/demandes?site=${r.id}">${r.ouvertes}</a>` : "0"}</td><td>${r.minutes != null ? `${r.minutes} min <span class="muted">(objectif ${f.minutes})</span>` : '<span class="muted">—</span>'}</td></tr>`;
  }).join("")}</table>` : '<p class="empty">Aucun commerce en ligne pour l’instant. Un prospect devient client depuis sa fiche, section « Relation commerciale ».</p>'}</section>` };
}

// Bloc « Relation commerciale » de la fiche d'un commerce : forfait, quota, mise en route, passage en client.
export async function blocCommerce(env, row) {
  const d = lireData(row), f = forfaitDe(d), q = await D.quota(env, row).catch(() => null), dep = await etatDepart(env, row, d), e = dep.data.entreprise || {}, dom = dep.data.domaine || {}, fs = dep.data.forfait || {};
  const cl = await un(env.DB.prepare("SELECT * FROM clients WHERE site_id = ?").bind(row.id)), ouvertes = (await un(env.DB.prepare("SELECT COUNT(*) AS n FROM changements WHERE site_id = ? AND statut = 'recue'").bind(row.id)))?.n || 0;
  const souhait = FORFAITS.find((x) => x.cle === fs.cle);
  return `<section class="card" id="commerce"><h2>Relation commerciale</h2>
<form method="post" action="/admin/commerces/${row.id}/forfait" class="fgrid"><label>Forfait<select name="forfait">${FORFAITS.map((x) => `<option value="${x.cle}"${x.cle === f.cle ? " selected" : ""}>${esc(x.nom)}${x.mois == null ? " (sur soumission)" : ` · ${argent(x.mois)} par mois`}</option>`).join("")}</select></label>
<label>Modifications comprises par mois (vide : celles du forfait)<input name="quota" type="number" min="0" max="50" value="${Number.isInteger(d.quota) ? d.quota : ""}" placeholder="${f.modifs ?? "selon la soumission"}"></label><div style="align-self:end"><button class="light" type="submit">Enregistrer</button></div></form>
<p class="muted" style="margin:12px 0 0">${row.statut === "enligne" && q ? `Ce mois-ci : ${q.faites + q.cours} modification${q.faites + q.cours > 1 ? "s" : ""} sur ${q.inclus}. ` : "Site en préparation : les demandes ne sont pas comptées. "}<a href="/admin/demandes?site=${row.id}">${ouvertes} demande${ouvertes > 1 ? "s" : ""} ouverte${ouvertes > 1 ? "s" : ""}</a>${cl ? ` · client depuis le ${esc(cl.debut || "")}${cl.actif ? "" : " (annulé)"}` : ""}</p>
<h3 style="font-size:14px;margin:18px 0 8px">Mise en route</h3>
<table><tr><th>Élément</th><th>État</th></tr>${dep.etapes.map((x) => `<tr><td>${esc(x.nom)}</td><td>${x.fait ? '<span class="tag ok">Reçu</span>' : '<span class="tag hot">Manquant</span>'}</td></tr>`).join("")}
<tr><td>Approbation de l'aperçu</td><td>${dep.aJour ? `<span class="tag ok">Approuvé le ${esc(quand(dep.approuve))}</span>` : dep.approuve ? `<span class="tag">Approuvé le ${esc(quand(dep.approuve))}, mais le site a changé depuis</span>` : '<span class="tag hot">Pas encore</span>'}</td></tr></table>
${e.nom || dom.choix || souhait || dep.preferences ? `<div class="facts" style="margin:12px 0 0">${e.nom ? `<div><span>Entreprise</span>${esc(e.nom)}${e.neq ? ` · NEQ ${esc(e.neq)}` : ""}</div><div><span>Responsable</span>${esc(e.responsable || "")}</div><div><span>Factures</span>${esc(e.courriel || "")}${e.adresse ? `<br>${esc(e.adresse)}` : ""}</div>` : ""}
${dom.choix ? `<div><span>Nom de domaine</span>${esc(DOMAINES[dom.choix] || "")}${dom.nom ? ` : ${esc(dom.nom)}` : ""}${dom.registraire ? ` (${esc(dom.registraire)})` : ""}</div>` : ""}${souhait ? `<div><span>Forfait souhaité</span>${esc(souhait.nom)}, ${fs.annuel ? "payé à l'année" : "payé chaque mois"}</div>` : ""}
${dep.data.logo ? `<div><span>Logo</span><a href="/img/${esc(dep.data.logo)}?w=960" target="_blank" rel="noopener">Voir le fichier</a></div>` : ""}</div>${dep.preferences ? `<p><b>Préférences.</b> ${esc(dep.preferences)}</p>` : ""}` : '<p class="muted">Le commerçant n’a encore rien fourni dans « Mise en route » de son portail.</p>'}
${cl ? "" : `<form method="post" action="/admin/commerces/${row.id}/client" style="margin-top:14px" onsubmit="return confirm('Inscrire ce commerce comme client ? Aucun contrat, paiement ni domaine n\\'est déclenché.')"><button type="submit">Inscrire comme client</button>
<span class="muted"> Crée sa fiche client avec son forfait et la date d'aujourd'hui. Le contrat, le paiement et le domaine se règlent avec lui, hors d'ici.</span></form>`}</section>`;
}

// ---------- Atlas Live : la source de données de l'écran permanent (son interface viendra aux phases 5 et 6) ----------
// Rien de confidentiel : des comptes, des noms de commerces et des échéances. Ni message, ni coordonnées, ni accès.
export async function atlasLive(env) {
  const now = Date.now(), DB = env.DB;
  const [sites, n, ouverts, remb, alertes, activite, employes, clients] = await Promise.all([
    tous(DB.prepare("SELECT statut, COUNT(*) AS n FROM sites GROUP BY statut")), D.compteurs(env), D.lister(env, { limite: 12 }).catch(() => []),
    un(DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(montant), 0) AS total FROM remboursements WHERE statut IN ('a_verifier', 'confirme')")),
    tous(DB.prepare("SELECT a.element, a.detecte, a.statut, s.nom AS site FROM alertes a JOIN sites s ON s.id = a.site_id WHERE a.statut != 'resolue' ORDER BY a.detecte LIMIT 20")),
    tous(DB.prepare("SELECT j.ts, j.action, s.nom AS site FROM journal j LEFT JOIN sites s ON s.id = j.site_id ORDER BY j.ts DESC LIMIT 20")),
    tous(DB.prepare("SELECT nom, service FROM employes WHERE actif = 1")), clientsEnLigne(env)]);
  return { ts: now, sites: Object.fromEntries(sites.map((x) => [x.statut, x.n])), incidents: alertes.map((a) => ({ site: a.site, element: a.element, depuis: a.detecte, etat: a.statut })),
    demandes: { ...n, prochaines: ouverts.map((x) => ({ site: x.site, echeance: x.echeance, niveau: x.ech.niveau, reste: x.ech.ms, responsable: x.responsable || x.pris_par || null })) },
    remboursements: { aTraiter: remb?.n || 0, montant: remb?.total || 0 }, activite: activite.map((a) => ({ ts: a.ts, action: a.action, site: a.site })),
    employes: employes.filter((e) => enService(e.service)).map((e) => e.nom), revenus: { clients: clients.n, mensuelRecurrent: clients.mrr } };
}

// ---------- routes ----------
export async function demandesAdmin(request, env, p, ui, url) {
  const { page, redirect, counts } = ui, DB = env.DB, post = request.method === "POST", now = Date.now();
  let m;
  if (p === "/admin/portail") return redirect("/admin/demandes");
  if (p === "/admin/api/atlas-live") return new Response(JSON.stringify(await atlasLive(env)), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

  if (p === "/admin/demandes") {
    let erreur = "";
    if (post) {
      const n = Number(request.headers.get("content-length"));
      let fd = null; try { fd = n <= 4e6 ? await request.formData() : null; } catch {}
      const r = fd ? await S.saisir(env, fd, PROPRIO) : { erreur: "Envoi trop lourd ou illisible." };
      if (r.ok) { await A.noter(env, "studio", "changement.saisi", { site: r.row.id, detail: `dossier ${r.id}` }); return redirect(`/admin/demandes/${r.id}`); }
      erreur = r.erreur;
    }
    await D.verifier(env);
    const site = +url.searchParams.get("site") || 0, fermes = url.searchParams.get("voir") === "fermees";
    const [n, liste, sites] = await Promise.all([D.compteurs(env), D.lister(env, { site, fermes }), tous(DB.prepare("SELECT id, nom FROM sites WHERE statut != 'archive' ORDER BY nom COLLATE NOCASE"))]);
    const filtre = site ? sites.find((s) => s.id === site) : null;
    return page("Demandes", "demandes", `${S.TETE}<div class="hd"><h1>Centre de demandes</h1><span class="sub">${n.ouvertes} ouverte${n.ouvertes > 1 ? "s" : ""}, classées par urgence</span></div>
${erreur ? `<p class="ds-alerte" role="alert">${esc(erreur)}</p>` : ""}${S.compteursHtml(n)}
<section class="card"><p style="margin:0 0 6px"><a href="/admin/demandes${site ? `?site=${site}` : ""}"${fermes ? "" : ' style="font-weight:700"'}>Ouvertes</a> · <a href="/admin/demandes?voir=fermees${site ? `&amp;site=${site}` : ""}"${fermes ? ' style="font-weight:700"' : ""}>Fermées</a>${filtre ? ` · <span class="tag">${esc(filtre.nom)}</span> <a href="/admin/demandes">tous les commerces</a>` : ""}</p>
${S.listeHtml(liste, "/admin/demandes")}</section>
<section class="card"><h2>Inscrire une demande reçue par texto, courriel ou téléphone</h2><p class="muted">Elle rejoint le même suivi. L'heure de réception fait foi : la garantie de ${REGLES.garantie.heures} heures part de là, pas du moment de l'inscription.</p>${S.saisieHtml("/admin/demandes", sites)}</section>`, await counts(env));
  }
  if ((m = p.match(/^\/admin\/demandes\/(\d{1,9})(?:\/piece\/(\d{1,9}))?$/))) {
    let x = await D.un(env, +m[1]);
    if (!x) return redirect("/admin/demandes");
    if (m[2]) return D.servirPiece(env, x, +m[2]);
    let r = null;
    if (post) { r = await S.traiter(env, request, url.origin, x, PROPRIO); if (r.ok && !r.info) return redirect(`/admin/demandes/${x.id}`); x = await D.un(env, x.id); }
    else { await D.marquerLu(env, x, "studio", PROPRIO.nom); x = await D.un(env, x.id); }
    const employes = await tous(DB.prepare("SELECT id, nom FROM employes WHERE actif = 1 ORDER BY nom COLLATE NOCASE"));
    return page("Demande", "demandes", await S.ficheHtml(env, x, PROPRIO, "/admin/demandes", { employes, erreur: r?.erreur || r?.refus || "", message: r?.info || "" }), await counts(env));
  }

  if (p === "/admin/remboursements") {
    await D.verifier(env);
    const rows = await tous(DB.prepare("SELECT r.*, s.nom AS site FROM remboursements r JOIN sites s ON s.id = r.site_id ORDER BY (r.statut = 'a_verifier') DESC, r.cree DESC LIMIT 200"));
    const du = rows.filter((r) => r.statut === "a_verifier" || r.statut === "confirme").reduce((t, r) => t + r.montant, 0);
    return page("Remboursements", "remboursements", `<div class="hd"><h1>Remboursements</h1><span class="sub">${argent(du)} à traiter</span></div>
<section class="card"><p class="muted">Garantie : une modification comprise qui n'est pas en ligne en ${REGLES.garantie.heures} heures rend le mois remboursable, une fois par mois au plus. Ce registre ne fait aucune transaction : vous vérifiez, vous remboursez par virement ou par crédit, puis vous l'inscrivez ici.</p>
${rows.length ? `<table><tr><th>Commerce</th><th>Mois</th><th style="text-align:right">Montant</th><th>Dossier</th><th>État et note</th></tr>${rows.map((r) => `<tr><td><a href="/admin/sites/${r.site_id}#commerce"><strong>${esc(r.site)}</strong></a></td><td>${esc(D.moisLisible(r.mois))}</td><td class="n">${argent(r.montant)}</td>
<td>${r.dossier_id ? `<a href="/admin/demandes/${r.dossier_id}">Dossier ${r.dossier_id}</a>` : ""}<br><span class="muted">inscrit le ${esc(quand(r.cree))}</span></td>
<td><form method="post" action="/admin/remboursements/${r.id}" style="display:flex;gap:8px;flex-wrap:wrap"><select name="statut">${Object.entries(D.REMB).map(([k, nom]) => `<option value="${k}"${k === r.statut ? " selected" : ""}>${nom}</option>`).join("")}</select>
<input name="note" maxlength="300" value="${esc(r.note || "")}" placeholder="Note (facultatif)" style="flex:1 1 180px"><button class="light" type="submit">Enregistrer</button></form></td></tr>`).join("")}</table>` : '<p class="empty">Aucun remboursement au registre.</p>'}</section>`, await counts(env));
  }
  if (post && (m = p.match(/^\/admin\/remboursements\/(\d{1,9})$/))) {
    const fd = await request.formData(), statut = Object.hasOwn(D.REMB, String(fd.get("statut"))) ? String(fd.get("statut")) : "";
    if (statut) { await DB.prepare("UPDATE remboursements SET statut = ?, note = ?, modifie = ? WHERE id = ?").bind(statut, ligne1(fd.get("note"), 300), now, +m[1]).run(); await A.noter(env, "studio", "remboursement." + statut, { detail: `remboursement ${+m[1]}` }); }
    return redirect("/admin/remboursements");
  }

  if (p === "/admin/journal") {
    const jr = await tous(DB.prepare("SELECT j.*, c.nom AS qui, s.nom AS site FROM journal j LEFT JOIN comptes c ON c.id = j.compte_id LEFT JOIN sites s ON s.id = j.site_id ORDER BY j.ts DESC LIMIT 300"));
    return page("Journal", "journal", `<div class="hd"><h1>Journal</h1><span class="sub">les 300 dernières actions</span></div>
<section class="card"><p class="muted">Connexions, changements, accès, demandes. On n'y efface rien.</p>
${jr.length ? `<table><tr><th>Quand</th><th>Qui</th><th>Action</th><th>Détail</th></tr>${jr.map((j) => `<tr><td style="white-space:nowrap">${esc(quand(j.ts))}</td><td>${j.acteur === "studio" ? "Studio Atlas" : j.acteur === "systeme" ? "Système" : esc(j.qui || String(j.acteur).replace(/^employe:(\d+:)?/, "") || "Client")}${j.site ? `<br><span class="muted">${esc(j.site)}</span>` : ""}</td><td>${esc(j.action)}</td><td>${esc(j.detail || "")}</td></tr>`).join("")}</table>` : '<p class="empty">Rien pour l’instant.</p>'}</section>`, await counts(env));
  }

  if (post && (m = p.match(/^\/admin\/commerces\/(\d{1,9})\/(forfait|client)$/))) {
    const row = await un(DB.prepare("SELECT * FROM sites WHERE id = ?").bind(+m[1]));
    if (!row) return redirect("/admin/clients");
    const d = lireData(row);
    if (m[2] === "forfait") {
      const fd = await request.formData(), cle = FORFAITS.some((f) => f.cle === fd.get("forfait")) ? String(fd.get("forfait")) : "essentiel", qv = String(fd.get("quota") ?? "").trim(), quota = /^\d{1,2}$/.test(qv) ? +qv : null;
      // Seuls ces deux champs changent, dans la base : le reste du site (un prix que le commerçant vient de modifier) n'est pas réécrit.
      await DB.prepare("UPDATE sites SET data = json_set(json_remove(data, '$.quota'), '$.forfait', ?1, '$.quota', json(?2)) WHERE id = ?3").bind(cle, quota == null ? "null" : String(quota), row.id).run();
      await A.noter(env, "studio", "commerce.forfait", { site: row.id, detail: `${cle}${quota == null ? "" : `, ${quota} modifications par mois`}` });
    } else if (!(await un(DB.prepare("SELECT id FROM clients WHERE site_id = ?").bind(row.id)))) {
      const dep = await etatDepart(env, row, d), fs = dep.data.forfait || {}, f = FORFAITS.find((x) => x.cle === fs.cle) || forfaitDe(d), jour = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
      // La fiche client porte ce qu'il faudra au contrat et à la facturation. Rien d'autre ne se déclenche : ni contrat, ni paiement, ni domaine.
      await DB.batch([
        DB.prepare("INSERT INTO clients (nom, forfait, prix_mois, debut, site, telephone, notes, actif, cree, site_id, details) VALUES (?,?,?,?,?,?,?,1,?,?,?)").bind(row.nom, f.nom, f.mois || 0, jour, row.domaine || "", d.telephone || "", "", now, row.id,
          JSON.stringify({ forfait: f.cle, annuel: !!fs.annuel, entreprise: dep.data.entreprise || null, domaine: dep.data.domaine || null, approuve: dep.approuve || null })),
        DB.prepare("UPDATE sites SET data = json_set(data, '$.forfait', ?1, '$.etape', 'signe') WHERE id = ?2").bind(f.cle, row.id)]);
      await A.noter(env, "studio", "commerce.client", { site: row.id, detail: f.nom });
    }
    return redirect(`/admin/sites/${row.id}#commerce`);
  }
  return null;
}
