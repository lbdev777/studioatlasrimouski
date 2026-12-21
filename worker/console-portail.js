// Console (/admin) : accès au portail client, changements demandés (l'horloge de la garantie 48 heures) et journal.
// Ce module n'est appelé que par l'admin, donc après la connexion du propriétaire.

import * as A from "./acces.js";

const TZ = "America/Toronto";
const GARANTIE = 48 * 36e5;
const ROLES = { proprietaire: "Propriétaire", employe: "Employé" };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const quand = (ts) => new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }).format(new Date(ts));
const texte = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

const GENS = `SELECT c.id, c.nom, c.telephone, c.actif, c.derniere_connexion, a.role, a.site_id, s.nom AS site,
  (SELECT COUNT(*) FROM cles k WHERE k.compte_id = c.id) AS cles,
  (SELECT COUNT(*) FROM sessions x WHERE x.compte_id = c.id AND x.expire > ?1) AS appareils,
  (SELECT MAX(i.expire) FROM invitations i WHERE i.compte_id = c.id AND i.utilise IS NULL AND i.expire > ?1) AS invite
  FROM acces a JOIN comptes c ON c.id = a.compte_id JOIN sites s ON s.id = a.site_id`;

const etat = (g) => (!g.actif ? '<span class="tag gris">Désactivé</span>'
  : g.derniere_connexion ? `<span class="tag ok">Actif</span> <span class="muted">dernière connexion ${esc(quand(g.derniere_connexion))}, ${g.cles ? "empreinte ou visage activé" : "sans empreinte ni visage"}</span>`
  : g.invite ? `<span class="tag">Lien envoyé</span> <span class="muted">valide jusqu'au ${esc(quand(g.invite))}</span>` : '<span class="tag hot">Lien expiré</span>');
const bouton = (action, label, classe = "light", confirmer = "") =>
  `<form class="inline" method="post" action="${action}"${confirmer ? ` onsubmit="return confirm('${confirmer}')"` : ""}><button class="${classe}" type="submit">${label}</button></form>`;
const actions = (g) => `${bouton(`/admin/portail/comptes/${g.id}/lien`, g.derniere_connexion ? "Nouveau lien" : "Renvoyer un lien")}
${bouton(`/admin/portail/comptes/${g.id}/couper`, "Couper ses accès", "light", "Fermer toutes ses sessions et retirer ses appareils? La personne devra recevoir un nouveau lien.")}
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
<label>Son cellulaire (pour le texto)<input name="telephone" type="tel" maxlength="30" placeholder="418 555-1234"></label>
<label>Rôle<select name="role"><option value="proprietaire">Propriétaire : tout</option><option value="employe">Employé : horaire, annonces, demandes</option></select></label>
<div><button type="submit">Créer l'accès et son lien</button></div></form></section>`;
}

// Page affichée une seule fois après la création d'un lien. Le lien n'est gardé nulle part en clair.
function pageLien(g, jeton, origine) {
  const lien = `${origine}/client/bienvenue#${jeton}`, prenom = String(g.nom).split(" ")[0];
  const msg = `Bonjour ${prenom}! Voici votre accès au portail de ${g.site}, pour gérer votre site vous-même. Le lien sert une seule fois, d'ici 3 jours : ${lien}`;
  const tel = String(g.telephone || "").replace(/[^\d+]/g, "");
  return `<div class="hd"><h1>Lien d'accès de ${esc(g.nom)}</h1><span class="sub">${esc(g.site)}</span></div>
<section class="card"><h2>À envoyer maintenant</h2>
<p><strong>Ce lien ne sera plus jamais affiché.</strong> Il sert une seule fois et expire dans 72 heures. Envoyez-le seulement à ${esc(prenom)}, à son propre numéro.</p>
<label>Message prêt à envoyer<textarea id="msg" rows="4" readonly>${esc(msg)}</textarea></label>
<p style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">${tel ? `<a class="btn" href="sms:${esc(tel)}?&body=${encodeURIComponent(msg)}">Ouvrir un texto à ${esc(g.telephone)}</a>` : ""}
<button class="light" type="button" onclick="navigator.clipboard.writeText(document.getElementById('msg').value).then(()=>{this.textContent='Copié'})">Copier le message</button></p>
<p class="muted">Si le lien est perdu ou expiré, créez-en un nouveau : l'ancien cesse aussitôt de fonctionner.</p>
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
    const fd = await request.formData(), nom = texte(fd.get("nom"), 80), site = Number(fd.get("site_id")), role = ROLES[fd.get("role")] ? String(fd.get("role")) : "proprietaire";
    const row = await DB.prepare("SELECT id FROM sites WHERE id = ?").bind(site).first();
    if (!nom || !row) return redirect(`/admin/sites/${site || ""}#portail`);
    const c = await DB.prepare("INSERT INTO comptes (nom, telephone, poignee, cree) VALUES (?,?,?,?) RETURNING id").bind(nom, texte(fd.get("telephone"), 30), A.alea(16), now).first();
    await DB.prepare("INSERT INTO acces (compte_id, site_id, role, cree) VALUES (?,?,?,?)").bind(c.id, site, role, now).run();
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
    const coupe = [DB.prepare("DELETE FROM sessions WHERE compte_id = ?").bind(id), DB.prepare("DELETE FROM cles WHERE compte_id = ?").bind(id), DB.prepare("DELETE FROM invitations WHERE compte_id = ? AND utilise IS NULL").bind(id)];
    if (m[2] === "couper") await DB.batch(coupe);
    if (m[2] === "desactiver") await DB.batch([DB.prepare("UPDATE comptes SET actif = 0 WHERE id = ?").bind(id), ...coupe]);
    if (m[2] === "reactiver") await DB.prepare("UPDATE comptes SET actif = 1 WHERE id = ?").bind(id).run();
    await A.noter(env, "studio", "compte." + m[2], { compte: id });
    return redirect(`/admin/sites/${g.site_id}#portail`);
  }
  if (post && (m = p.match(/^\/admin\/portail\/acces\/(\d+)\/(\d+)\/retirer$/))) {
    await DB.prepare("DELETE FROM acces WHERE compte_id = ? AND site_id = ?").bind(+m[1], +m[2]).run();
    // Sans aucun site, le compte ne sert plus à rien : on ferme aussi ses sessions.
    const reste = await DB.prepare("SELECT COUNT(*) AS n FROM acces WHERE compte_id = ?").bind(+m[1]).first();
    if (!reste?.n) await DB.prepare("DELETE FROM sessions WHERE compte_id = ?").bind(+m[1]).run();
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
