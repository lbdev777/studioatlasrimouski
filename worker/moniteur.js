// Atlas Monitor : contrôle automatique des sites, alertes et dossiers d'intervention.
// Premier contrôle : les liens internes qui ne mènent nulle part (un bouton « Réserver » vers une section disparue).
// Une alerte naît et se ferme ici seulement, d'après le rendu réel du site. Personne ne peut en créer ni en fermer une à la main.
import { renderSite, pageSurMesure, avisPublies } from "./sites.js";

const texteNu = (h) => h.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const SECTIONS = { haut: "Haut de la page", services: "Services, menu et prix", rdv: "Rendez-vous", soumission: "Soumission", horaire: "Horaire", joindre: "Nous joindre", ecrire: "Nous écrire", photos: "Photos", apropos: "À propos", offre: "Offre spéciale", avis: "Avis", faq: "Questions fréquentes", emploi: "Emploi", libre1: "Section libre 1", libre2: "Section libre 2", libre3: "Section libre 3" };

// Le site tel que le public le reçoit (en ligne pour un client, lien privé pour un prospect), à partir de n'importe quel état de ses données.
export async function rendu(env, origine, row, suivi = false) {
  const mode = row.statut === "enligne" ? "enligne" : "apercu";
  const mesure = await pageSurMesure(env, new URL(origine), row, mode, suivi);
  if (mesure) return mesure;
  return renderSite({ ...row, avis: await avisPublies(env, row) }, { mode, origine: row.statut === "enligne" && row.domaine ? `https://${row.domaine}` : origine, suivi });
}
// Liens « #section » dont la section n'existe pas dans la page.
export function liensBrises(html) {
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])), out = [];
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)) {
    const h = (m[1].match(/\shref="(#[^"]*)"/) || [])[1];
    if (h && h.length > 1 && !ids.has(h.slice(1))) out.push({ href: h, texte: texteNu(m[2]).slice(0, 60) || "(lien sans texte)" });
  }
  return out;
}
// Les sections où un lien peut mener, d'après la page elle-même.
export const ancres = (html) => [...new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))].filter((id) => SECTIONS[id]).map((id) => ({ id, nom: SECTIONS[id] }));

const noteDossier = (env, genre, ref, qui, action, detail, ts = Date.now()) => env.DB.prepare("INSERT INTO dossiers_journal (genre, ref, ts, qui, action, detail) VALUES (?,?,?,?,?,?)").bind(genre, ref, ts, qui, action, detail);

// Contrôle un site et met ses alertes à jour. contexte : ce qui a déclenché le contrôle (publication, restauration, demande d'un employé).
// muet : un contrôle demandé à la main n'ajoute pas une ligne « contrôle échoué » à chaque clic ; il n'écrit que ce qui change.
export async function controler(env, origine, row, contexte = "", muet = false) {
  const DB = env.DB, now = Date.now(), M = "Atlas Monitor", suite = contexte ? ` (contrôle ${contexte})` : "";
  // Un site hors ligne n'est pas surveillé : ses alertes restent telles quelles, rien ne se ferme faute de page à contrôler.
  if (row.statut === "archive") return { problemes: 0, ts: now, horsLigne: true };
  const trouves = liensBrises(await rendu(env, origine, row));
  const ex = (await DB.prepare("SELECT * FROM alertes WHERE site_id = ?").bind(row.id).all()).results, vus = new Set(), ops = [], rang = {};
  for (const t of trouves) {
    // Un incident, c'est un élément de la page (« le bouton Réserver »), pas une adresse : si on le renvoie vers une autre
    // section qui n'existe pas non plus, c'est le même incident, toujours ouvert.
    const cle = `lien:${t.texte}#${(rang[t.texte] = (rang[t.texte] ?? -1) + 1)}`;
    vus.add(cle);
    const a = ex.find((x) => x.cle === cle), diag = `« ${t.texte} » mène à ${t.href}, une section qui n’existe pas dans la page.`;
    if (a && a.cible !== t.href) ops.push(DB.prepare("UPDATE alertes SET cible = ?, diagnostic = ? WHERE id = ?").bind(t.href, diag, a.id));
    if (!a) {
      const r = await DB.prepare("INSERT INTO alertes (site_id, cle, page, element, cible, diagnostic, detecte, echeance) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT (site_id, cle) DO NOTHING RETURNING id").bind(row.id, cle, "Accueil", t.texte, t.href, diag, now, now + 48 * 36e5).first();
      if (r) ops.push(noteDossier(env, "alerte", r.id, M, "detectee", "Lien interne brisé détecté : " + diag + suite, now));
    } else if (a.statut === "resolue") {
      ops.push(DB.prepare("UPDATE alertes SET statut = ?, resolu = NULL, detecte = ?, echeance = ? WHERE id = ?").bind(a.responsable_id ? "prise" : "ouverte", now, now + 48 * 36e5, a.id), noteDossier(env, "alerte", a.id, M, "rouverte", "Le problème est revenu : " + diag + suite, now));
    } else if (contexte && !muet) ops.push(noteDossier(env, "alerte", a.id, M, "controle", "Contrôle échoué : " + diag + suite, now));
  }
  for (const a of ex) if (a.statut !== "resolue" && !vus.has(a.cle)) ops.push(DB.prepare("UPDATE alertes SET statut = 'resolue', resolu = ? WHERE id = ?").bind(now, a.id), noteDossier(env, "alerte", a.id, M, "resolue", "Contrôle réussi : le lien mène à une section qui existe. Incident fermé" + suite, now));
  ops.push(DB.prepare("INSERT INTO controles (site_id, ts, vu, problemes) VALUES (?1,?2,?3,?4) ON CONFLICT (site_id) DO UPDATE SET ts = ?2, vu = ?3, problemes = ?4").bind(row.id, now, row.modifie, vus.size));
  await DB.batch(ops);
  return { problemes: vus.size, ts: now };
}
// « Contrôler maintenant » : au plus un vrai contrôle par minute et par site. Entre-temps, le dernier résultat est rendu tel quel.
export async function controlerSurDemande(env, origine, row, qui) {
  const c = await env.DB.prepare("SELECT ts, vu, problemes FROM controles WHERE site_id = ?").bind(row.id).first();
  if (c && c.vu === row.modifie && c.ts > Date.now() - 60e3) return { problemes: c.problemes, ts: c.ts };
  return controler(env, origine, row, `demandé par ${qui.nom}`, true);
}
// La ronde automatique (toutes les deux minutes) : les sites jamais contrôlés ou changés depuis leur contrôle (le plus récemment
// modifié d'abord), puis ceux dont le contrôle a échoué (une tentative à l'heure), puis ceux contrôlés il y a plus d'un jour.
// Un site par passage : sur le forfait gratuit, un passage n'a que 10 ms de processeur. Mesuré en préproduction le 22 décembre
// 2026 : 2 ms pour un passage à vide, 3 à 9 ms pour un site (3,0 ; 7,0 ; 8,7), 8 à 9 ms pour deux, 16 à 17 ms pour six
// (33 ms après un déploiement). Un passage à froid coûte le plus cher : la marge reste mince. À ce rythme : 30 contrôles à l'heure.
// shortcut: le contrôle rend toute la page pour en lire les liens ; si Cloudflare coupe des passages, alléger le contrôle ou passer au forfait payant.
const PAR_RONDE = 1;
export async function ronde(env, origine) {
  const DB = env.DB, now = Date.now(), frais = "c.ts IS NULL OR (c.vu != s.modifie AND c.ts < s.modifie)";
  const { results } = await DB.prepare(`SELECT s.* FROM sites s LEFT JOIN controles c ON c.site_id = s.id
    WHERE s.statut != 'archive' AND (${frais} OR (c.vu != s.modifie AND c.ts < ?1) OR (c.vu = s.modifie AND c.ts < ?2))
    ORDER BY CASE WHEN ${frais} THEN 0 WHEN c.vu != s.modifie THEN 1 ELSE 2 END, CASE WHEN ${frais} THEN -s.modifie ELSE c.ts END LIMIT ${PAR_RONDE}`).bind(now - 36e5, now - 864e5).all();
  for (const row of results) {
    try { await controler(env, origine, row); } catch (e) {
      // Un site qu'on n'arrive pas à contrôler ne bloque pas la file : la tentative est notée (« vu » à 0 : il n'est pas dit vérifié).
      console.error("Contrôle impossible", row.id, String(e && e.message || e).slice(0, 200));
      await DB.prepare("INSERT INTO controles (site_id, ts, vu, problemes) VALUES (?1,?2,0,0) ON CONFLICT (site_id) DO UPDATE SET ts = ?2, vu = 0").bind(row.id, now).run();
    }
  }
  // Ménage : essais de connexion et sessions de l'équipe expirés.
  await DB.batch([DB.prepare("DELETE FROM essais_equipe WHERE ts < ?").bind(now - 36e5), DB.prepare("DELETE FROM sessions_equipe WHERE expire < ?").bind(now)]);
  return results.length;
}

// ---------- dossiers d'un site : ses alertes et les demandes de son commerçant, avec leur historique ----------
export async function dossiersDe(env, siteId) {
  const DB = env.DB;
  const [al, de, jo] = await DB.batch([
    DB.prepare("SELECT a.*, e.nom AS responsable FROM alertes a LEFT JOIN employes e ON e.id = a.responsable_id WHERE a.site_id = ? ORDER BY (a.statut = 'resolue'), a.detecte DESC LIMIT 30").bind(siteId),
    DB.prepare("SELECT c.id, c.ts, c.texte, c.statut, c.etat, c.genre, c.pris, c.reponse, c.regle, c.responsable_id, c.priorite, COALESCE(c.echeance, c.ts + 172800000) AS echeance, c.note, e.nom AS responsable FROM changements c LEFT JOIN employes e ON e.id = c.responsable_id WHERE c.site_id = ? ORDER BY (c.statut != 'recue'), c.ts DESC LIMIT 30").bind(siteId),
    DB.prepare("SELECT j.* FROM dossiers_journal j WHERE (j.genre = 'alerte' AND j.ref IN (SELECT id FROM alertes WHERE site_id = ?1)) OR (j.genre = 'demande' AND j.ref IN (SELECT id FROM changements WHERE site_id = ?1)) ORDER BY j.ts DESC, j.id DESC LIMIT 400").bind(siteId),
  ]);
  jo.results.reverse();   // les 400 dernières lignes, de la plus ancienne à la plus récente
  const histo = (g, id) => jo.results.filter((j) => j.genre === g && j.ref === id).map((j) => ({ ts: j.ts, qui: j.qui, action: j.action, detail: j.detail }));
  return { alertes: al.results.map((a) => ({ ...a, journal: histo("alerte", a.id) })), demandes: de.results.map((d) => ({ ...d, journal: histo("demande", d.id) })) };
}
// Une action sur un dossier. Les droits et l'accès au site ont été vérifiés par l'appelant ; ici, on vérifie le reste.
export async function agir(env, origine, qui, genre, d, c) {
  const DB = env.DB, table = genre === "alerte" ? "alertes" : "changements", now = Date.now(), s = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, n);
  const noter = (action, detail) => noteDossier(env, genre, d.id, qui.nom, action, detail, now).run();
  const ouvert = genre === "alerte" ? d.statut !== "resolue" : d.statut === "recue";
  if (c.action === "controler") return { ok: true, ...(await controlerSurDemande(env, origine, await DB.prepare("SELECT * FROM sites WHERE id = ?").bind(d.site_id).first(), qui)) };
  if (!qui.droits.has("modifier")) return { refus: "Votre compte consulte les dossiers, sans pouvoir les modifier." };
  if (!ouvert) return { erreur: "Ce dossier est fermé." };
  // Le contrôle peut avoir fermé le dossier pendant qu'on cliquait : on n'écrit que s'il est encore ouvert.
  const encore = genre === "alerte" ? "statut != 'resolue'" : "statut = 'recue'", ferme = { erreur: "Ce dossier vient d’être fermé." };
  if (c.action === "prendre") {
    if (!(await DB.prepare(`UPDATE ${table} SET responsable_id = ?${genre === "alerte" ? ", statut = 'prise'" : ""} WHERE id = ? AND ${encore}`).bind(qui.proprio ? null : qui.id, d.id).run()).meta.changes) return ferme;
    await noter("prise", `${qui.nom} prend le dossier en charge`);
  } else if (c.action === "noter") {
    const note = s(c.note, 1200), pri = ["basse", "normale", "haute"].includes(c.priorite) ? c.priorite : d.priorite;
    // Une échéance est une date d'ici deux ans au plus : une valeur hors du calendrier ferait planter l'affichage.
    const ech = Number.isFinite(+c.echeance) && +c.echeance > 15e11 && +c.echeance < now + 730 * 864e5 ? Math.round(+c.echeance) : d.echeance;
    await DB.prepare(`UPDATE ${table} SET note = ?, priorite = ?, echeance = ? WHERE id = ?`).bind(note, pri, ech, d.id).run();
    const quoi = [note !== (d.note || "") ? `Note de relève : ${note || "(effacée)"}` : "", pri !== d.priorite ? `Priorité : ${pri}` : "", ech !== d.echeance ? "Échéance changée" : ""].filter(Boolean).join(" · ");
    if (quoi) await noter("note", quoi);
  } else if (c.action === "confier" && qui.proprio) {
    const e = await DB.prepare("SELECT id, nom FROM employes WHERE id = ? AND actif = 1").bind(+c.employe || 0).first();
    if (!(await DB.prepare(`UPDATE ${table} SET responsable_id = ?${genre === "alerte" ? `, statut = '${e ? "prise" : "ouverte"}'` : ""} WHERE id = ? AND ${encore}`).bind(e ? e.id : null, d.id).run()).meta.changes) return ferme;
    await noter("confie", e ? `Dossier confié à ${e.nom}` : "Dossier remis à l’équipe, sans responsable");
  } else if (genre === "demande" && (c.action === "faite" || c.action === "refusee")) {
    await DB.prepare("UPDATE changements SET statut = ?, reponse = ?, regle = ? WHERE id = ? AND statut = 'recue'").bind(c.action, s(c.reponse, 600), now, d.id).run();
    await noter(c.action, c.action === "faite" ? "Demande réglée" : "Demande refusée");
  } else return { erreur: "Action inconnue." };
  return { ok: true };
}
