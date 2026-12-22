// Console (/admin) : accès au portail client, changements demandés (l'horloge de la garantie 48 heures) et journal.
// Ce module n'est appelé que par l'admin, donc après la connexion du propriétaire.

import * as A from "./acces.js";

const TZ = "America/Toronto";
const GARANTIE = 48 * 36e5;
const ROLES = Object.assign(Object.create(null), { proprietaire: "Propriétaire", employe: "Employé" });
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const quand = (ts) => new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }).format(new Date(ts));
const texte = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

const GENS = `SELECT c.id, c.nom, c.telephone, c.actif, c.derniere_connexion, a.role, a.site_id, s.nom AS site, s.slug, s.statut, s.domaine,
  (SELECT COUNT(*) FROM cles k WHERE k.compte_id = c.id) AS cles, c.mdp IS NOT NULL AS mdp,
  (SELECT COUNT(*) FROM sessions x WHERE x.compte_id = c.id AND x.expire > ?1) AS appareils,
  (SELECT MAX(i.expire) FROM invitations i WHERE i.compte_id = c.id AND i.utilise IS NULL AND i.expire > ?1) AS invite
  FROM acces a JOIN comptes c ON c.id = a.compte_id JOIN sites s ON s.id = a.site_id`;

const etat = (g) => (!g.actif ? '<span class="tag gris">Désactivé</span>'
  : g.derniere_connexion ? `<span class="tag ok">Actif</span> <span class="muted">dernière connexion ${esc(quand(g.derniere_connexion))}, ${g.appareils} appareil${g.appareils > 1 ? "s" : ""} connecté${g.appareils > 1 ? "s" : ""}, ${g.cles ? "empreinte ou visage activé" : "sans empreinte ni visage"}${g.mdp ? ", mot de passe" : ""}</span>`
  : g.invite ? `<span class="tag">Code envoyé</span> <span class="muted">valide jusqu'au ${esc(quand(g.invite))}</span>` : '<span class="tag hot">Code expiré</span>');
const bouton = (action, label, classe = "light", confirmer = "") =>
  `<form class="inline" method="post" action="${action}"${confirmer ? ` onsubmit="return confirm('${confirmer}')"` : ""}><button class="${classe}" type="submit">${label}</button></form>`;
// Un nouveau code ajoute un appareil et garde les autres. Si la personne dit n'être jamais entrée, c'est que quelqu'un d'autre a
// pris son lien : il faut couper d'abord. La console le rappelle avant de créer le lien.
const DEJA = "Cette personne a déjà un appareil connecté. Un nouveau code en ajoute un et garde les autres. Si elle vous dit qu\\'elle n\\'est jamais entrée elle-même, annulez et touchez d\\'abord « Couper ses accès ». Créer le code?";
const actions = (g) => `${bouton(`/admin/portail/comptes/${g.id}/lien`, g.derniere_connexion ? "Nouveau code" : "Renvoyer un code", "light", g.appareils || g.cles ? DEJA : "")}
${bouton(`/admin/portail/comptes/${g.id}/couper`, "Couper ses accès", "light", "Fermer toutes ses sessions et retirer ses appareils? La personne devra recevoir un nouveau code.")}
${g.actif ? bouton(`/admin/portail/comptes/${g.id}/desactiver`, "Désactiver", "danger", "Désactiver ce compte? La personne ne pourra plus entrer.") : bouton(`/admin/portail/comptes/${g.id}/reactiver`, "Réactiver")}
${bouton(`/admin/portail/acces/${g.id}/${g.site_id}/retirer`, "Retirer de ce site", "danger", "Retirer son accès à ce site?")}`;

// Bloc « Portail client » dans la fiche d'un site.
export async function blocAcces(env, row) {
  let gens;
  try { gens = (await env.DB.prepare(`${GENS} WHERE a.site_id = ?2 ORDER BY c.nom`).bind(Date.now(), row.id).all()).results || []; }
  catch { return ""; }                                             // tables du portail absentes : la fiche reste utilisable
  return `<section class="card" id="portail"><h2>Portail client</h2>
<p class="muted">Les personnes qui peuvent gérer ce site elles-mêmes : horaire, prix, annonces et demandes reçues. Chacune entre par un lien à usage unique, puis par l'empreinte ou le visage de son appareil.</p>
${gens.length ? `<table><tr><th>Personne</th><th>Rôle</th><th>État</th><th></th></tr>${gens.map((g) => `<tr><td><strong>${esc(g.nom)}</strong>${g.telephone ? `<br>${esc(g.telephone)}` : ""}</td><td>${ROLES[g.role] || esc(g.role)}</td><td>${etat(g)}</td><td>${actions(g)}</td></tr>`).join("")}</table>` : `<p class="empty">Personne n'a encore accès au portail de ce site.</p>`}
<h3 style="font-size:14px;margin:18px 0 8px">Donner un accès</h3>
<form method="post" action="/admin/portail/acces" class="fgrid"><input type="hidden" name="site_id" value="${row.id}">
<label>Nom de la personne<input name="nom" required maxlength="80" placeholder="Prénom et nom"></label>
<label>Son cellulaire (pour le texto, et pour entrer)<input name="telephone" type="tel" maxlength="30" placeholder="418 555-1234" required></label>
<label>Rôle<select name="role"><option value="proprietaire">Propriétaire : tout</option><option value="employe">Employé : horaire, annonces, demandes</option></select></label>
<div><button type="submit">Créer l'accès et son code</button></div></form></section>`;
}

// Page affichée une seule fois après la création d'un lien. Le lien n'est gardé nulle part en clair.
function pageLien(g, jeton, origine) {
  // Le portail vit à l'adresse du site : son domaine s'il est en ligne, sinon son aperçu.
  const lien = `${g.statut === "enligne" && g.domaine ? `https://${g.domaine}` : `${origine}/apercu/${g.slug}`}/admin#${jeton}`, prenom = String(g.nom).split(" ")[0];
  const code = `${jeton.slice(0, 4)} ${jeton.slice(4)}`;
  const msg = `Bonjour ${prenom}! Pour gérer le site de ${g.site} vous-même : ${lien}\nSi on vous demande un code : ${code}. Il sert une seule fois, d'ici 3 jours.`;
  const tel = String(g.telephone || "").replace(/[^\d+]/g, "");
  return `<div class="hd"><h1>Code d'accès de ${esc(g.nom)}</h1><span class="sub">${esc(g.site)}</span></div>
${g.appareils || g.cles ? `<div style="background:#FFF4E5;border:1px solid #E8B45A;color:#5A3B00;padding:12px 16px;border-radius:10px;margin:0 0 16px"><strong>${esc(prenom)} a déjà ${g.appareils} appareil${g.appareils > 1 ? "s" : ""} connecté${g.appareils > 1 ? "s" : ""}.</strong> Ce lien en ajoute un autre et les garde connectés. Si cette personne vous dit ne jamais avoir ouvert son portail, n'envoyez pas ce lien : revenez à la fiche, touchez « Couper ses accès », puis créez un nouveau lien.</div>` : ""}
<section class="card"><h2>À envoyer maintenant</h2>
<p style="font-size:26px;font-weight:800;letter-spacing:2px;margin:4px 0 10px">${code}</p>
<p><strong>Ce code ne sera plus jamais affiché.</strong> Il sert une seule fois, d'ici 72 heures, et seulement à l'adresse de ce site. Envoyez-le seulement à ${esc(prenom)}, à son propre numéro.</p>
<label>Message prêt à envoyer<textarea id="msg" rows="4" readonly>${esc(msg)}</textarea></label>
<p style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">${tel ? `<a class="btn" href="sms:${esc(tel)}?&body=${encodeURIComponent(msg)}">Ouvrir un texto à ${esc(g.telephone)}</a>` : ""}
<button class="light" type="button" onclick="navigator.clipboard.writeText(document.getElementById('msg').value).then(()=>{this.textContent='Copié'})">Copier le message</button></p>
<p class="muted">Si le code est perdu ou expiré, créez-en un nouveau : l'ancien cesse aussitôt de fonctionner.</p>
<p><a href="/admin/sites/${g.site_id}#portail">Revenir à la fiche du site</a></p></section>`;
}

export async function compterChangements(env) {
  try { return (await env.DB.prepare("SELECT COUNT(*) AS n FROM changements WHERE statut = 'recue'").first())?.n || 0; } catch { return 0; }
}

export async function portailAdmin(request, env, p, ui, url) {
  if (!(p === "/admin/portail" || p.startsWith("/admin/portail/"))) return null;
  const { page, redirect, counts } = ui, DB = env.DB, post = request.method === "POST", now = Date.now();
  const personne = (compte, site) => DB.prepare(`${GENS} WHERE c.id = ?2 ${site ? "AND a.site_id = ?3" : ""} LIMIT 1`).bind(now, compte, ...(site ? [site] : [])).first();
  let m;

  if (post && p === "/admin/portail/acces") {
    let fd; try { fd = await request.formData(); } catch { return redirect("/admin/portail"); }
    const nom = texte(fd.get("nom"), 80), site = Number(fd.get("site_id")), role = String(fd.get("role") || "");
    const row = await DB.prepare("SELECT id FROM sites WHERE id = ?").bind(site).first();
    // Un rôle absent ou inconnu est refusé : on ne donne jamais « propriétaire » par défaut.
    if (!nom || !row || !ROLES[role]) return redirect(`/admin/sites/${site || ""}#portail`);
    // Le cellulaire est l'identifiant de la personne pour entrer par mot de passe : il en faut un, et un seul par site.
    // La forme gardée (telephone) et sa forme normalisée (tel) viennent de la même valeur.
    const telephone = texte(fd.get("telephone"), 30), tel = A.chiffresTel(telephone), retour = `<p><a href="/admin/sites/${site}#portail">Revenir à la fiche du site</a></p>`;
    if (!tel) return page("Accès", "portail", `<div class="hd"><h1>Il manque le cellulaire</h1></div><p>Écrivez le numéro au complet, avec l'indicatif régional (exemple : 418 555-1234). Il sert à envoyer le code, et à entrer par mot de passe.</p>${retour}`, await counts(env));
    // Le compte et son accès naissent ensemble (un compte n'existe jamais sans site), et seulement si ce cellulaire n'a pas
    // déjà un accès à ce site. La condition est dans la requête : deux envois en même temps n'en créent qu'un.
    const poignee = A.alea(16);
    await DB.batch([
      DB.prepare("INSERT INTO comptes (nom, telephone, tel, poignee, cree) SELECT ?1, ?2, ?3, ?4, ?5 WHERE NOT EXISTS (SELECT 1 FROM comptes c JOIN acces a ON a.compte_id = c.id WHERE a.site_id = ?6 AND c.tel = ?3)").bind(nom, telephone, tel, poignee, now, site),
      DB.prepare("INSERT INTO acces (compte_id, site_id, role, cree) SELECT id, ?, ?, ? FROM comptes WHERE poignee = ?").bind(site, role, now, poignee),
    ]);
    const c = await DB.prepare("SELECT id FROM comptes WHERE poignee = ?").bind(poignee).first();
    if (!c) return page("Accès", "portail", `<div class="hd"><h1>Ce cellulaire a déjà un accès à ce site</h1></div><p>Chaque personne a son propre accès, avec son propre cellulaire. Pour cette personne, utilisez « Nouveau code » dans la fiche.</p>${retour}`, await counts(env));
    const jeton = await A.inviter(env, c.id);
    await A.noter(env, "studio", "acces.cree", { compte: c.id, site, detail: role });
    return page("Lien d'accès", "portail", pageLien(await personne(c.id, site), jeton, url.origin), await counts(env));
  }
  if (post && (m = p.match(/^\/admin\/portail\/comptes\/(\d+)\/(lien|couper|desactiver|reactiver)$/))) {
    const id = +m[1], g = await personne(id);
    if (!g) return redirect("/admin/portail");
    if (m[2] === "lien") {
      if (!g.actif) return redirect(`/admin/sites/${g.site_id}#portail`);
      const jeton = await A.inviter(env, id);
      await A.noter(env, "studio", "invitation.creee", { compte: id });
      return page("Lien d'accès", "portail", pageLien(g, jeton, url.origin), await counts(env));
    }
    // Couper ou désactiver : les sessions, les appareils et les liens en attente disparaissent tout de suite.
    if (m[2] === "couper") await DB.batch(A.coupure(env, id));
    if (m[2] === "desactiver") await DB.batch(A.coupure(env, id, { desactiver: true }));
    if (m[2] === "reactiver") await DB.prepare("UPDATE comptes SET actif = 1 WHERE id = ?").bind(id).run();
    await A.noter(env, "studio", "compte." + m[2], { compte: id });
    return redirect(`/admin/sites/${g.site_id}#portail`);
  }
  if (post && (m = p.match(/^\/admin\/portail\/acces\/(\d+)\/(\d+)\/retirer$/))) {
    await DB.prepare("DELETE FROM acces WHERE compte_id = ? AND site_id = ?").bind(+m[1], +m[2]).run();
    // Sans aucun site, le compte ne sert plus à rien : il est supprimé avec ses sessions, ses clés et ses liens en attente.
    await A.fermerOrphelins(env);
    await A.noter(env, "studio", "acces.retire", { compte: +m[1], site: +m[2] });
    return redirect(`/admin/sites/${+m[2]}#portail`);
  }
  if (post && (m = p.match(/^\/admin\/portail\/changements\/(\d+)\/(faite|refusee)$/))) {
    const fd = await request.formData();
    await DB.prepare("UPDATE changements SET statut = ?, reponse = ?, regle = ? WHERE id = ? AND statut = 'recue'").bind(m[2], texte(fd.get("reponse"), 600), now, +m[1]).run();
    await A.noter(env, "studio", "changement." + m[2], { detail: `changement ${+m[1]}` });
    return redirect("/admin/portail");
  }
  if (post) return redirect("/admin/portail");

  const ch = (await DB.prepare("SELECT x.*, s.nom AS site, c.nom AS qui FROM changements x JOIN sites s ON s.id = x.site_id LEFT JOIN comptes c ON c.id = x.compte_id ORDER BY (x.statut = 'recue') DESC, x.ts DESC LIMIT 60").all()).results || [];
  const gens = (await DB.prepare(`${GENS} ORDER BY s.nom, c.nom`).bind(now).all()).results || [];
  const jr = (await DB.prepare("SELECT j.*, c.nom AS qui, s.nom AS site FROM journal j LEFT JOIN comptes c ON c.id = j.compte_id LEFT JOIN sites s ON s.id = j.site_id ORDER BY j.ts DESC LIMIT 120").all()).results || [];
  const horloge = (x) => { const reste = x.ts + GARANTIE - now, h = Math.floor(Math.abs(reste) / 36e5); return reste > 0 ? `<span class="tag${h < 12 ? " hot" : ""}">Reste ${h} h</span>` : `<span class="tag hot">Garantie dépassée de ${h} h : mois à rembourser</span>`; };
  const attente = ch.filter((x) => x.statut === "recue");
  const body = `<div class="hd"><h1>Portail client</h1><span class="sub">${attente.length} changement${attente.length > 1 ? "s" : ""} à faire</span></div>
<section class="card"><h2>Changements demandés par les clients</h2>
<p class="muted">Garantie : fait en 48 heures, ou le mois est remboursé. L'horloge part à l'envoi de la demande.</p>
${ch.length ? ch.map((x) => `<div class="msg${x.statut === "recue" ? "" : " done"}"><div><span class="who">${esc(x.site)}</span> ${x.statut === "recue" ? horloge(x) : `<span class="tag ${x.statut === "faite" ? "ok" : "gris"}">${x.statut === "faite" ? "Fait" : "Pas possible"}${x.regle ? ` en ${Math.max(1, Math.round((x.regle - x.ts) / 36e5))} h` : ""}</span>`}</div>
<div class="meta">${esc(x.qui || "")}, le ${esc(quand(x.ts))}</div><p>${esc(x.texte)}</p>${x.reponse ? `<p class="muted">Réponse : ${esc(x.reponse)}</p>` : ""}
${x.statut === "recue" ? `<form method="post" action="/admin/portail/changements/${x.id}/faite" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><input name="reponse" maxlength="600" placeholder="Mot pour le client (facultatif)" style="flex:1 1 260px"><button type="submit">C'est fait</button><button class="light" type="submit" formaction="/admin/portail/changements/${x.id}/refusee">Pas possible</button></form>` : ""}</div>`).join("") : `<p class="empty">Aucune demande de changement pour l'instant.</p>`}</section>
<section class="card"><h2>Personnes qui ont un accès</h2>${gens.length ? `<table><tr><th>Personne</th><th>Site</th><th>Rôle</th><th>État</th></tr>${gens.map((g) => `<tr><td><strong>${esc(g.nom)}</strong></td><td><a href="/admin/sites/${g.site_id}#portail">${esc(g.site)}</a></td><td>${ROLES[g.role] || esc(g.role)}</td><td>${etat(g)}</td></tr>`).join("")}</table>` : `<p class="empty">Aucun accès pour l'instant. Ouvrez la fiche d'un site, section « Portail client », pour en créer un.</p>`}</section>
<section class="card"><h2>Journal</h2><p class="muted">Les 120 dernières actions : connexions, changements, accès. On n'y efface rien.</p>
${jr.length ? `<table><tr><th>Quand</th><th>Qui</th><th>Action</th><th>Détail</th></tr>${jr.map((j) => `<tr><td style="white-space:nowrap">${esc(quand(j.ts))}</td><td>${j.acteur === "studio" ? "Studio Atlas" : j.acteur === "systeme" ? "Système" : esc(j.qui || "Client")}${j.site ? `<br><span class="muted">${esc(j.site)}</span>` : ""}</td><td>${esc(j.action)}</td><td>${esc(j.detail || "")}</td></tr>`).join("")}</table>` : `<p class="empty">Rien pour l'instant.</p>`}</section>`;
  return page("Portail client", "portail", body, await counts(env));
}
