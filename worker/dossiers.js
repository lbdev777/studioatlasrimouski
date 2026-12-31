// Dossiers : chaque demande faite à Studio Atlas, de sa réception à son résultat (conversation, pièces jointes,
// échéance de la garantie, quota du forfait, remboursement). Le portail, la console et le bureau passent tous par ici.
// Règle du temps : l'échéance est calculée et gardée par le serveur. Personne ne la saisit, personne ne la repousse.
import * as A from "./acces.js";
import { REGLES, forfaitDe, quotaDe } from "./forfaits.js";
import { lireData } from "./sites.js";

const TZ = "America/Toronto", H = 36e5;
export const GARANTIE = REGLES.garantie.heures * H, PREMIERE = REGLES.garantie.premiereAttenteHeures * H;
export const SEUILS = { proche: 18 * H, critique: 6 * H };
export const MAX_PIECES = 4, MAX_OCTETS = 900e3, MAX_PAR_DOSSIER = 16, MAX_PAR_JOUR = 5;
export const GENRES = { simple: "Modification comprise", hors: "Hors forfait", correction: "Correction d’une erreur du studio" };
export const CANAUX = { portail: "Portail", texto: "Texto", courriel: "Courriel", telephone: "Téléphone" };

// Le propriétaire paraît au commerçant sous le nom du studio ; un employé, sous le sien.
const signe = (qui) => (qui.proprio ? "Studio Atlas" : qui.nom);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const para = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, n);
export const moisDe = (ts) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit" }).format(new Date(ts)).slice(0, 7);
// « 2026-12 » → « décembre 2026 »
export const moisLisible = (m) => new Intl.DateTimeFormat("fr-CA", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(m + "-15T12:00:00Z"));
export const quand = (ts) => new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(ts));
export const duree = (ms) => { const m = Math.round(Math.abs(ms) / 60e3), h = Math.floor(m / 60); return h > 48 ? `${Math.floor(h / 24)} j ${h % 24} h` : h ? `${h} h ${String(m % 60).padStart(2, "0")}` : `${m} min`; };
const note = (env, id, qui, action, detail, ts = Date.now()) => env.DB.prepare("INSERT INTO dossiers_journal (genre, ref, ts, qui, action, detail) VALUES ('demande',?,?,?,?,?)").bind(id, ts, qui, action, String(detail || "").slice(0, 600));

// ---------- l'échéance ----------
// Une première attente posée tôt fait repartir les 48 heures à la réponse (conditions de la garantie : le délai commence
// quand tout le nécessaire est reçu). Toute autre attente ne fait que suspendre le compte à rebours : mettre un dossier
// en attente à la dernière minute, ou plusieurs fois, ne donne donc aucun temps de plus.
const repart = (d) => d.attentes === 1 && d.suspendu - d.complet <= PREMIERE;
export function echeance(d, now = Date.now()) {
  const garanti = d.genre !== "hors";
  if (d.statut !== "recue") { const retard = garanti && d.statut === "faite" && d.regle > d.echeance; return { niveau: retard ? "retard" : "regle", garanti, ms: (d.regle || now) - d.echeance }; }
  if (!garanti) return { niveau: "sans", garanti, ms: 0 };
  if (d.etat === "attente") return { niveau: "pause", garanti, ms: repart(d) ? GARANTIE : d.reste };
  const ms = d.echeance - now;
  return { niveau: ms <= 0 ? "depasse" : ms <= SEUILS.critique ? "critique" : ms <= SEUILS.proche ? "proche" : "normal", garanti, ms };
}
const RANG = { depasse: 0, critique: 1, proche: 2, normal: 3, pause: 4, sans: 5, retard: 6, regle: 7 };
export const parUrgence = (a, b) => RANG[a.ech.niveau] - RANG[b.ech.niveau] || (a.statut === "recue" ? a.echeance - b.echeance : b.ts - a.ts);
// Remboursement applicable : une modification garantie d'un client en ligne, pas en ligne à l'échéance.
export const aRembourser = (d, e = echeance(d)) => (e.niveau === "depasse" || e.niveau === "retard") && d.site_statut === "enligne";

// ---------- quota du forfait ----------
// Compte dans le mois de sa réception : une modification simple réglée par le studio, ou encore en cours.
// Ne comptent pas : ce que le commerçant change lui-même, les corrections d'une erreur du studio, le hors forfait, les refus.
export async function quota(env, row, mois = moisDe(Date.now())) {
  // Un site en préparation n'a pas encore d'abonnement : ses demandes ne sont pas comptées.
  const d = lireData(row), inclus = row.statut === "enligne" ? quotaDe(d) : 99;
  const r = await env.DB.prepare("SELECT COALESCE(SUM(statut = 'faite'), 0) AS faites, COALESCE(SUM(statut = 'recue'), 0) AS cours FROM changements WHERE site_id = ? AND mois = ? AND genre = 'simple'").bind(row.id, mois).first();
  return { mois, forfait: forfaitDe(d), inclus, faites: r.faites, cours: r.cours, restantes: Math.max(0, inclus - r.faites - r.cours) };
}

// ---------- pièces jointes ----------
// Une image seulement, reconnue à ses premiers octets (jamais à son nom ni au type annoncé), bornée en taille et en nombre.
const SIGNES = [["image/jpeg", [0xff, 0xd8, 0xff]], ["image/png", [0x89, 0x50, 0x4e, 0x47]], ["image/webp", [0x52, 0x49, 0x46, 0x46]]];
export async function lireImages(fichiers, max = MAX_PIECES) {
  const out = [], vrais = fichiers.filter((f) => f && typeof f === "object" && f.size > 0);
  if (vrais.length > max) return { erreur: `Au plus ${max} photos à la fois.` };
  for (const f of vrais) {
    if (f.size > MAX_OCTETS) return { erreur: "Une photo est trop lourde. Réessayez : elle est normalement réduite avant l’envoi." };
    const buf = await f.arrayBuffer(), o = new Uint8Array(buf.slice(0, 12));
    const type = (SIGNES.find(([, s]) => s.every((x, i) => o[i] === x)) || [])[0];
    if (!type || (type === "image/webp" && String.fromCharCode(...o.slice(8, 12)) !== "WEBP")) return { erreur: "Ce fichier n’est pas une photo (JPEG, PNG ou WebP)." };
    out.push({ buf, type });
  }
  return { images: out };
}
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
// « envois/ » : préfixe que /img refuse de servir. Une pièce jointe ne sort que par une route qui a vérifié l'accès au dossier.
async function joindre(env, d, messageId, cote, images, now) {
  for (const im of images) {
    const cle = `envois/${d.site_id}/${hex(16)}.jpg`;
    await env.IMAGES.put(cle, im.buf, { metadata: { type: im.type } });
    await env.DB.prepare("INSERT INTO dossier_pieces (dossier_id, message_id, site_id, cle, type, taille, ts, cote) VALUES (?,?,?,?,?,?,?,?)").bind(d.id, messageId, d.site_id, cle, im.type, im.buf.byteLength, now, cote).run();
  }
}
export async function servirPiece(env, d, pid) {
  const p = await env.DB.prepare("SELECT * FROM dossier_pieces WHERE id = ? AND dossier_id = ?").bind(pid, d.id).first();
  const corps = p && env.IMAGES ? await env.IMAGES.get(p.cle, { type: "arrayBuffer" }) : null;
  if (!corps) return new Response("Introuvable", { status: 404, headers: { "cache-control": "no-store" } });
  return new Response(corps, { headers: { "content-type": p.type, "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-disposition": "inline", "content-security-policy": "default-src 'none'; sandbox" } });
}

// ---------- ouvrir un dossier ----------
// ts : le moment de la réception. Pour une demande reçue par texto et inscrite ensuite, c'est l'heure du texto qui fait foi.
export async function ouvrir(env, row, { compteId = null, auteur, texte, images = [], canal = "portail", saisie = null, ts = 0 }) {
  const now = Date.now(), recu = ts && ts <= now && ts > now - 31 * 864e5 ? Math.round(ts) : now, q = await quota(env, row, moisDe(recu));
  const genre = q.restantes > 0 ? "simple" : "hors";
  const ins = await env.DB.prepare(`INSERT INTO changements (site_id, compte_id, ts, texte, complet, echeance, mois, genre, canal, saisie, vue)
    SELECT ?1, ?2, ?3, ?4, ?3, ?5, ?6, ?7, ?8, ?9, ?10 WHERE (SELECT COUNT(*) FROM changements WHERE site_id = ?1 AND ts > ?11) < ?12`)
    .bind(row.id, compteId, recu, texte, recu + GARANTIE, q.mois, genre, canal, saisie, saisie ? now : null, now - 864e5, MAX_PAR_JOUR + (saisie ? 20 : 0)).run();
  if (ins.meta.changes !== 1) return { trop: true };
  const d = { id: ins.meta.last_row_id, site_id: row.id }, m = await env.DB.prepare("INSERT INTO dossier_messages (dossier_id, ts, cote, auteur, compte_id, texte, lu) VALUES (?,?,'client',?,?,?,?)").bind(d.id, recu, auteur, compteId, texte, saisie ? now : null).run();
  if (images.length) await joindre(env, d, m.meta.last_row_id, "client", images, now);
  await note(env, d.id, saisie || auteur, "recue", saisie ? `Demande reçue par ${CANAUX[canal].toLowerCase()} le ${quand(recu)}, inscrite par ${saisie}` : `Demande envoyée depuis le portail${genre === "hors" ? " (quota du mois atteint : hors forfait)" : ""}`, saisie ? now : recu).run();
  return { id: d.id, genre, quota: q };
}

// ---------- lire ----------
const LIGNE = `SELECT c.*, s.nom AS site, s.slug, s.statut AS site_statut, s.domaine, s.data AS site_data, e.nom AS responsable, k.nom AS demandeur,
  (SELECT COUNT(*) FROM dossier_messages m WHERE m.dossier_id = c.id AND m.cote = 'client' AND m.lu IS NULL) AS non_lus,
  (SELECT COUNT(*) FROM dossier_messages m WHERE m.dossier_id = c.id AND m.cote = 'studio' AND m.lu IS NULL) AS non_lus_client
  FROM changements c JOIN sites s ON s.id = c.site_id LEFT JOIN employes e ON e.id = c.responsable_id LEFT JOIN comptes k ON k.id = c.compte_id`;
const habiller = (d, now) => ({ ...d, ech: echeance(d, now) });
// qui : null pour le propriétaire (tout), sinon l'employé (ses sites assignés seulement).
const portee = (qui) => (qui && !qui.proprio ? ["c.site_id IN (SELECT site_id FROM affectations WHERE employe_id = ?)", [qui.id]] : ["1 = 1", []]);
export async function lister(env, { qui = null, site = 0, fermes = false, limite = 80 } = {}) {
  const [ou, v] = portee(qui), now = Date.now();
  const r = await env.DB.prepare(`${LIGNE} WHERE ${ou} AND c.statut ${fermes ? "!=" : "="} 'recue' ${site ? "AND c.site_id = ?" : ""} ORDER BY c.ts DESC LIMIT ${limite}`).bind(...v, ...(site ? [site] : [])).all();
  return (r.results || []).map((d) => habiller(d, now)).sort(parUrgence);
}
export async function un(env, id) {
  let d; try { d = await env.DB.prepare(`${LIGNE} WHERE c.id = ?`).bind(id).first(); } catch { return null; }
  return d ? habiller(d, Date.now()) : null;
}
export async function contenu(env, d) {
  const [m, p, j] = await env.DB.batch([
    env.DB.prepare("SELECT * FROM dossier_messages WHERE dossier_id = ? ORDER BY ts, id").bind(d.id),
    env.DB.prepare("SELECT id, message_id, taille, cote FROM dossier_pieces WHERE dossier_id = ? ORDER BY id").bind(d.id),
    env.DB.prepare("SELECT ts, qui, action, detail FROM dossiers_journal WHERE genre = 'demande' AND ref = ? ORDER BY ts, id").bind(d.id),
  ]);
  return { messages: m.results.map((x) => ({ ...x, pieces: p.results.filter((y) => y.message_id === x.id) })), journal: j.results };
}
// Ouvrir un dossier, c'est lire les messages de l'autre côté : l'accusé de lecture correspond à cet événement, et à rien d'autre.
export async function marquerLu(env, d, cote, qui = "") {
  const now = Date.now(), autre = cote === "studio" ? "client" : "studio";
  const ops = [env.DB.prepare("UPDATE dossier_messages SET lu = ? WHERE dossier_id = ? AND cote = ? AND lu IS NULL").bind(now, d.id, autre)];
  if (cote === "studio" && !d.vue) ops.push(env.DB.prepare("UPDATE changements SET vue = ? WHERE id = ? AND vue IS NULL").bind(now, d.id), note(env, d.id, qui, "consultee", "Demande consultée", now));
  await env.DB.batch(ops);
}
export async function compteurs(env, qui = null) {
  const [ou, v] = portee(qui), now = Date.now();
  try {
    const r = await env.DB.prepare(`SELECT COUNT(*) AS ouvertes, COALESCE(SUM(c.vue IS NULL), 0) AS nonVues, COALESCE(SUM(c.pris IS NULL), 0) AS nonAssignees,
      COALESCE(SUM(c.genre != 'hors' AND c.etat != 'attente' AND c.echeance > ?1 AND c.echeance <= ?2), 0) AS urgentes,
      COALESCE(SUM(c.genre != 'hors' AND c.etat != 'attente' AND c.echeance <= ?1), 0) AS expirees, COALESCE(SUM(c.etat = 'attente'), 0) AS attente,
      (SELECT COUNT(*) FROM dossier_messages m JOIN changements c ON c.id = m.dossier_id WHERE m.cote = 'client' AND m.lu IS NULL AND ${ou}) AS nonLus
      FROM changements c WHERE c.statut = 'recue' AND ${ou}`).bind(now, now + SEUILS.proche, ...v, ...v).first();   // la portée paraît deux fois dans la requête
    return r;
  } catch { return { ouvertes: 0, nonVues: 0, nonAssignees: 0, urgentes: 0, expirees: 0, attente: 0, nonLus: 0 }; }   // schéma de la phase 3 absent
}

// ---------- écrire ----------
async function ecrire(env, d, cote, auteur, compteId, texte, images, now) {
  const m = await env.DB.prepare("INSERT INTO dossier_messages (dossier_id, ts, cote, auteur, compte_id, texte) VALUES (?,?,?,?,?,?)").bind(d.id, now, cote, auteur, compteId, texte).run();
  if (images.length) await joindre(env, d, m.meta.last_row_id, cote, images, now);
}
const place = async (env, d, images) => images.length + ((await env.DB.prepare("SELECT COUNT(*) AS n FROM dossier_pieces WHERE dossier_id = ?").bind(d.id).first())?.n || 0) <= MAX_PAR_DOSSIER;
// La fin d'une attente : le compte à rebours repart selon la règle écrite plus haut.
const reprise = (d, now, neuf = repart(d)) => ({ complet: neuf ? now : d.complet, echeance: neuf ? now + GARANTIE : now + Math.max(0, d.reste || 0), etat: d.pris ? "traitement" : "recue", neuf });

// Le commerçant répond : s'il était attendu, sa réponse relance le dossier.
export async function repondreClient(env, d, compte, texte, images = []) {
  const now = Date.now();
  if (d.statut !== "recue") return { erreur: "Ce dossier est fermé. Pour autre chose, faites une nouvelle demande." };
  if (texte.length < 2 && !images.length) return { erreur: "Écrivez votre message, ou joignez une photo." };
  if (!(await place(env, d, images))) return { erreur: `Ce dossier a déjà ${MAX_PAR_DOSSIER} photos. Faites une nouvelle demande pour en envoyer d'autres.` };
  await ecrire(env, d, "client", compte.nom, compte.id, texte || "(photo)", images, now);
  if (d.etat === "attente") {
    const r = reprise(d, now);
    if ((await env.DB.prepare("UPDATE changements SET etat = ?, complet = ?, echeance = ?, suspendu = NULL, reste = NULL WHERE id = ? AND statut = 'recue' AND etat = 'attente'").bind(r.etat, r.complet, r.echeance, d.id).run()).meta.changes)
      await note(env, d.id, compte.nom, "reprise", d.genre === "hors" ? "Le commerçant a répondu" : r.neuf ? `Le commerçant a répondu : tout est reçu, les 48 heures commencent. Échéance le ${quand(r.echeance)}` : `Le commerçant a répondu : le compte à rebours reprend où il s'était arrêté. Échéance le ${quand(r.echeance)}`, now).run();
  }
  return { ok: true };
}
// Le prix d'un travail hors forfait : rien ne commence, et rien ne sera facturé, sans le oui du commerçant.
export async function repondrePrix(env, d, compte, oui) {
  const now = Date.now();
  if (d.statut !== "recue" || d.genre !== "hors" || d.prix_etat !== "propose") return { erreur: "Il n'y a aucun prix à accepter pour cette demande." };
  if (oui) {
    await env.DB.batch([env.DB.prepare("UPDATE changements SET prix_etat = 'accepte', etat = ? WHERE id = ? AND prix_etat = 'propose'").bind(d.pris ? "traitement" : "recue", d.id),
      note(env, d.id, compte.nom, "prix", `Prix de ${d.prix} $ accepté par ${compte.nom}`, now)]);
  } else {
    await env.DB.batch([env.DB.prepare("UPDATE changements SET prix_etat = 'refuse', statut = 'refusee', regle = ?, reponse = ? WHERE id = ? AND prix_etat = 'propose'").bind(now, "Vous avez refusé le prix proposé. Rien n'a été fait, rien ne sera facturé.", d.id),
      note(env, d.id, compte.nom, "prix", `Prix de ${d.prix} $ refusé par ${compte.nom} : dossier fermé sans frais`, now)]);
  }
  return { ok: true };
}

// Une action du studio sur une demande. L'accès au site a été vérifié par l'appelant ; ici, le droit et les règles.
// qui : { nom, proprio, id, droits }. c : { action, texte, genre, prix, minutes, employe, priorite, note }.
export async function agir(env, d, qui, c, images = []) {
  const DB = env.DB, now = Date.now(), texte = para(c.texte, 1500), ouvert = "statut = 'recue'";
  if (!qui.droits.has("modifier")) return { refus: "Votre compte consulte les dossiers, sans pouvoir les modifier." };
  if (d.statut !== "recue") return { erreur: "Ce dossier est fermé." };
  const ferme = { erreur: "Ce dossier vient d’être fermé." }, maj = async (sql, ...v) => (await DB.prepare(`UPDATE changements SET ${sql} WHERE id = ? AND ${ouvert}`).bind(...v, d.id).run()).meta.changes;
  const dire = (action, detail) => note(env, d.id, qui.nom, action, detail, now).run();
  const repondu = d.repondu ? "" : ", repondu = " + now;

  if (c.action === "prendre") {
    if (!(await maj("responsable_id = ?, pris = ?, pris_par = ?, etat = CASE WHEN etat = 'recue' THEN 'traitement' ELSE etat END", qui.proprio ? null : qui.id, now, signe(qui)))) return ferme;
    await dire("prise", `${qui.nom} prend le dossier en charge`);
  } else if (c.action === "confier" && qui.proprio) {
    const e = await DB.prepare("SELECT id, nom FROM employes WHERE id = ? AND actif = 1").bind(+c.employe || 0).first();
    if (!(await maj("responsable_id = ?, pris = ?, pris_par = ?", e ? e.id : null, e ? now : null, e ? e.nom : null))) return ferme;
    await dire("confie", e ? `Dossier confié à ${e.nom}` : "Dossier remis à l’équipe, sans responsable");
  } else if (c.action === "noter") {
    const n = para(c.note, 1200), pri = ["basse", "normale", "haute"].includes(c.priorite) ? c.priorite : d.priorite;
    await maj("note = ?, priorite = ?", n, pri);
    const quoi = [n !== (d.note || "") ? `Note de relève : ${n || "(effacée)"}` : "", pri !== d.priorite ? `Priorité : ${pri}` : ""].filter(Boolean).join(" · ");
    if (quoi) await dire("note", quoi);
  } else if (c.action === "message") {
    if (texte.length < 2 && !images.length) return { erreur: "Écrivez votre message, ou joignez une photo." };
    if (!(await place(env, d, images))) return { erreur: `Ce dossier a déjà ${MAX_PAR_DOSSIER} photos.` };
    await ecrire(env, d, "studio", signe(qui), null, texte || "(photo)", images, now);
    if (!d.repondu) await maj("repondu = ?", now);
  } else if (c.action === "attendre") {
    // Mettre en attente, c'est poser une question au commerçant : sans question, pas d'attente. Et jamais après l'échéance.
    if (d.etat === "attente") return { erreur: "Ce dossier attend déjà le commerçant." };
    if (texte.length < 10) return { erreur: "Écrivez au commerçant ce qu’il vous manque pour continuer : c’est ce message qui met le dossier en attente." };
    if (d.genre !== "hors" && now >= d.echeance) return { erreur: "L’échéance est passée : ce dossier ne peut plus être mis en attente." };
    if (!(await maj(`etat = 'attente', suspendu = ?, reste = ?, attentes = attentes + 1${repondu}`, now, d.echeance - now))) return ferme;
    await ecrire(env, d, "studio", signe(qui), null, texte, images, now);
    const tot = d.genre !== "hors" && d.attentes === 0 && now - d.complet <= PREMIERE;
    await dire("attente", d.genre === "hors" ? "En attente du commerçant" : tot ? "En attente du commerçant : une précision manque. Les 48 heures commenceront à sa réponse" : `En attente du commerçant (attente n° ${d.attentes + 1}) : le compte à rebours est suspendu, il restait ${duree(d.echeance - now)}`);
  } else if (c.action === "reprendre") {
    if (d.etat !== "attente") return { erreur: "Ce dossier n’est pas en attente." };
    const r = reprise(d, now);
    if (!(await maj("etat = ?, complet = ?, echeance = ?, suspendu = NULL, reste = NULL", r.etat, r.complet, r.echeance))) return ferme;
    await dire("reprise", `Attente levée par ${qui.nom}. Échéance le ${quand(r.echeance)}`);
  } else if (c.action === "classer") {
    // Hors forfait : un prix est proposé, et le dossier attend le oui du commerçant. Aucune facturation automatique.
    const genre = Object.hasOwn(GENRES, c.genre) ? c.genre : "", prix = Math.round(Number(String(c.prix ?? "").replace(",", ".")) * 100) / 100;
    if (!genre) return { erreur: "Genre inconnu." };
    if (genre === "hors") {
      if (!(prix > 0 && prix < 10000)) return { erreur: "Écrivez le prix proposé, en dollars." };
      if (texte.length < 10) return { erreur: "Expliquez au commerçant ce que le prix comprend." };
      if (!(await maj(`genre = 'hors', prix = ?, prix_etat = 'propose', etat = 'attente', suspendu = ?, reste = NULL${repondu}`, prix, now))) return ferme;
      await ecrire(env, d, "studio", signe(qui), null, `${texte}\n\nPrix proposé : ${String(prix).replace(".", ",")} $. Rien ne commence, et rien n'est facturé, sans votre accord.`, [], now);
      await dire("classe", `Hors forfait : prix de ${prix} $ proposé au commerçant`);
    } else {
      if (d.genre === genre) return { ok: true };
      // Retour dans le forfait : la garantie s'applique de nouveau, à partir de la réception d'origine.
      if (!(await maj("genre = ?, prix = NULL, prix_etat = NULL, etat = CASE WHEN etat = 'attente' AND ? THEN ? ELSE etat END", genre, d.genre === "hors" ? 1 : 0, d.pris ? "traitement" : "recue"))) return ferme;
      await dire("classe", genre === "correction" ? "Classé « correction d’une erreur du studio » : ne compte pas dans le quota" : "Classé « modification comprise »");
    }
  } else if (c.action === "faite" || c.action === "refusee") {
    // Un dossier ne se ferme pas sans un mot pour le commerçant : ce qui a été fait, ou pourquoi ce n'est pas possible.
    if (texte.length < 10) return { erreur: c.action === "faite" ? "Écrivez au commerçant ce qui a été fait." : "Écrivez au commerçant pourquoi ce n’est pas possible." };
    if (c.action === "faite" && d.genre === "hors" && d.prix_etat !== "accepte") return { erreur: "Le commerçant n’a pas encore accepté le prix : le travail hors forfait ne peut pas être fait ni fermé comme fait." };
    const minutes = Number.isInteger(+c.minutes) && +c.minutes >= 0 && +c.minutes <= 6000 && String(c.minutes ?? "") !== "" ? +c.minutes : null;
    if (!(await maj(`statut = ?, reponse = ?, regle = ?, minutes = ?${repondu}`, c.action, texte, now, minutes))) return ferme;
    const e = echeance({ ...d, statut: c.action, regle: now });
    await dire(c.action, c.action === "refusee" ? "Demande refusée, avec justification" : `Demande réglée${minutes != null ? ` en ${minutes} min de travail` : ""}${e.niveau === "retard" ? `, ${duree(e.ms)} après l’échéance` : e.garanti ? `, ${duree(e.ms)} avant l’échéance` : ""}`);
    await verifier(env);
  } else return { erreur: "Action inconnue." };
  return { ok: true };
}

// ---------- remboursements ----------
// Inscrit « à vérifier » le mois d'un client dont une modification garantie a dépassé son échéance. Un mois par commerce au plus
// (règle de la garantie). Aucune transaction : c'est un registre, que le propriétaire vérifie puis règle à la main.
export async function verifier(env) {
  const now = Date.now();
  try {
    const r = await env.DB.prepare(`SELECT c.id, c.site_id, c.echeance, s.data FROM changements c JOIN sites s ON s.id = c.site_id
      WHERE s.statut = 'enligne' AND c.genre != 'hors' AND ((c.statut = 'recue' AND c.etat != 'attente' AND c.echeance <= ?1) OR (c.statut = 'faite' AND c.regle > c.echeance))
      AND NOT EXISTS (SELECT 1 FROM dossiers_journal j WHERE j.genre = 'demande' AND j.ref = c.id AND j.action = 'remboursement') LIMIT 20`).bind(now).all();
    for (const x of r.results || []) {
      const mois = moisDe(x.echeance), neuf = (await env.DB.prepare("INSERT OR IGNORE INTO remboursements (site_id, mois, dossier_id, montant, cree, modifie) VALUES (?,?,?,?,?,?)").bind(x.site_id, mois, x.id, forfaitDe(lireData(x)).mois || 0, now, now).run()).meta.changes;
      await note(env, x.id, "Atlas", "remboursement", neuf ? `Échéance dépassée : remboursement de ${moisLisible(mois)} inscrit « à vérifier »` : `Échéance dépassée : ${moisLisible(mois)} est déjà au registre des remboursements (un mois n'est remboursé qu'une fois)`, now).run();
    }
  } catch (e) { console.error("Remboursements non vérifiés", String(e && e.message || e).slice(0, 160)); }
}
export const REMB = { a_verifier: "À vérifier", confirme: "Confirmé", effectue: "Effectué par virement", credite: "Crédité sur le mois suivant", refuse: "Non applicable" };

// ---------- affichage commun ----------
// Le compte à rebours. Le serveur écrit l'état exact au moment de la page ; /suivi.js le fait vivre à partir des mêmes moments.
export function compteur(d, { client = false } = {}) {
  const e = d.ech || echeance(d), T = {
    normal: ["Temps restant", `${duree(e.ms)}`], proche: ["Échéance proche", `${duree(e.ms)}`], critique: ["Échéance imminente", `${duree(e.ms)}`],
    depasse: ["Échéance dépassée", `depuis ${duree(e.ms)}`], pause: [client ? "En attente de votre réponse" : "En attente du commerçant", e.ms === GARANTIE ? (client ? "48 h dès votre réponse" : "48 h à sa réponse") : `${duree(e.ms)} ${client ? "dès votre réponse" : "au retour"}`],
    sans: ["Hors forfait", "sans délai garanti"], regle: [d.statut === "refusee" ? "Refusée" : "Terminée", e.garanti && d.statut === "faite" ? `${duree(e.ms)} d'avance` : ""], retard: ["Terminée en retard", `de ${duree(e.ms)}`],
  }[e.niveau];
  const vivant = ["normal", "proche", "critique", "depasse"].includes(e.niveau);
  return `<div class="ech ech-${e.niveau}"${vivant ? ` data-echeance="${d.echeance}"` : ""}><b>${T[0]}</b><span class="ech-temps">${T[1]}</span>${vivant || e.niveau === "retard" ? `<small>Échéance : ${esc(quand(d.echeance))}</small>` : ""}${aRembourser(d, e) ? `<em>${client ? "Votre mois est remboursable" : "Remboursement applicable"}</em>` : ""}</div>`;
}
// Où en est la demande, en mots simples. Chaque ligne correspond à un moment gardé dans la base.
export function etapes(d) {
  const L = [["Reçue", d.ts, true], ["Consultée par Studio Atlas", d.vue, !!d.vue], [d.pris_par ? `Prise en charge par ${esc(d.pris_par === "Studio Atlas" ? d.pris_par : String(d.pris_par).split(" ")[0])}` : "Prise en charge", d.pris, !!d.pris]];
  if (d.statut === "recue") L.push(d.etat === "attente" ? [d.prix_etat === "propose" ? "En attente de votre accord sur le prix" : "En attente de votre réponse", d.suspendu, true, "ici"] : ["En traitement", null, d.etat === "traitement", d.etat === "traitement" ? "ici" : ""]);
  L.push(d.statut === "refusee" ? ["Refusée", d.regle, true] : ["Terminée", d.regle, d.statut === "faite"]);
  return `<ol class="etapes">${L.map(([nom, ts, fait, ici]) => `<li class="${fait ? "fait" : "avenir"}${ici ? " ici" : ""}"><b>${nom}</b>${ts ? `<span>${esc(quand(ts))}</span>` : ""}</li>`).join("")}</ol>`;
}
// La conversation. base : l'adresse du dossier pour ce lecteur (ses pièces jointes y sont servies après vérification).
export function fil(d, messages, cote, base) {
  return `<ol class="fil">${messages.map((m) => `<li class="msg-${m.cote === cote ? "moi" : "autre"}"><p class="msg-qui"><b>${esc(m.cote === "studio" && cote === "client" && m.auteur !== "Studio Atlas" ? `${String(m.auteur).split(" ")[0]}, Studio Atlas` : m.auteur)}</b><span>${esc(quand(m.ts))}</span></p>
<p class="msg-texte">${esc(m.texte).replace(/\n/g, "<br>")}</p>${m.pieces.length ? `<div class="msg-photos">${m.pieces.map((p) => `<a href="${base}/piece/${p.id}" target="_blank" rel="noopener"><img src="${base}/piece/${p.id}" alt="Photo jointe" loading="lazy" width="120" height="120"></a>`).join("")}</div>` : ""}
${m.cote === cote ? `<p class="msg-lu">${m.lu ? `Lu le ${esc(quand(m.lu))}` : "Envoyé, pas encore lu"}</p>` : ""}</li>`).join("")}</ol>`;
}
// Le champ des photos : /suivi.js montre les vignettes et réduit chaque image avant l'envoi.
export const CHAMP_PHOTOS = `<div class="photos-champ" data-photos="${MAX_PIECES}"><label class="photos-bouton">Joindre des photos (${MAX_PIECES} au plus)<input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple></label><ul class="photos-liste" aria-live="polite"></ul></div>`;
