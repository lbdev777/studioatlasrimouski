// Atlas Client : le portail des commerçants, sous /client.
//
// Règle de base : chaque page et chaque action vérifie d'abord, côté serveur, que la personne connectée a le droit
// voulu sur CE site (fonction siteDe). Un site auquel on n'a pas accès répond « introuvable », comme un site qui n'existe pas.
// Chaque changement garde l'état d'avant (table versions) et s'inscrit au journal.

import { JOURS, lireData, okHeure, okUrl, geocoder, champsMesure, PUBLIC_HEADERS } from "./sites.js";
import * as A from "./acces.js";
import { rendu } from "./moniteur.js";
import { policesDedans } from "./bureau.js";
import * as C from "./client-pages.js";

const TZ = "America/Toronto";
const COURRIEL = "studioatlasrimouski@gmail.com";
export const MAX_LIGNES = 40;

// Ce que chaque rôle peut faire. Un rôle absent de cette table ne peut rien faire.
// « modifier » et « confirmer » sont les deux temps d'un changement fait par le commerçant : il prépare, voit l'aperçu, puis confirme.
export const DROITS = {
  proprietaire: ["horaire", "coordonnees", "prix", "annonce", "photos", "textes", "modifier", "confirmer", "demandes", "export", "aide", "historique", "equipe", "depart"],
  employe: ["horaire", "annonce", "modifier", "confirmer", "demandes"],
};
// Les tuiles de modification. Un site ordinaire les remplit de ses données ; un site sur mesure, des champs de sa page (champs.json).
export const GROUPES = ["horaire", "prix", "annonce", "photos", "coordonnees", "textes"];
export const STATUTS = [["nouvelle", "Nouvelle"], ["consultee", "Consultée"], ["a_traiter", "À traiter"], ["en_attente", "En attente"], ["contacte", "Client contacté"],
  ["acceptee", "Acceptée"], ["refusee", "Refusée"], ["terminee", "Terminée"], ["archivee", "Archivée"]];
// Sans prototype : un nom pris dans l'adresse (« constructor ») n'y trouve rien d'autre que ces trois vues.
const VUES = Object.assign(Object.create(null), { ouvertes: ["nouvelle", "consultee", "a_traiter", "en_attente", "contacte"], reglees: ["acceptee", "refusee", "terminee"], archives: ["archivee"] });
const PAR_PAGE = 50, MAX_CHANGEMENTS_PAR_JOUR = 5;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ligne1 = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const para = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, n);
const maj = (t) => { t = String(t || ""); return t.charAt(0).toUpperCase() + t.slice(1); };
const hh = (t) => { const [h, m] = String(t).split(":"); return `${+h} h${m && m !== "00" ? " " + m : ""}`; };
const quand = (ts) => new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(ts));
const aujourdhui = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());   // AAAA-MM-JJ, à l'heure de Rimouski

// Aucune ressource d'ailleurs, aucun script écrit dans la page, aucun cadre : le portail ne charge que ses deux fichiers.
// Un seul cadre est permis : la vue du site du commerçant, servie par le portail lui-même, isolée dans un bac à sable.
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";
// « same-origin » : rien ne sort vers un autre site, et le navigateur continue d'annoncer l'origine de nos propres formulaires.
export const ENTETES = { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "same-origin", "x-frame-options": "DENY", "content-security-policy": CSP };
const html = (corps, status = 200, h = {}) => new Response(corps, { status, headers: { "content-type": "text/html; charset=utf-8", ...ENTETES, ...h } });
const json = (data, status = 200, h = {}) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", ...ENTETES, ...h } });
const vers = (ou, h = {}) => new Response(null, { status: 303, headers: { location: ou, ...ENTETES, ...h } });

const LOGO = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="#D22B1F"/><path fill="#fff" d="M27.5 14h9L50 50h-8.6l-2.5-7.4H25.1L22.6 50H14zm4.5 8.6-4.5 13.3h9z"/></svg>';

// onglets : la barre du bas des pages principales d'un site (voir C.onglets). Une page de formulaire n'en a pas : elle a sa barre d'enregistrement.
export function page(titre, corps, { compte = null, onglets = "" } = {}) {
  return `<!DOCTYPE html><html lang="fr-CA" data-base="/client"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="theme-color" content="#000000">
<title>${esc(titre)} · Studio Atlas</title><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/suivi.css"><link rel="stylesheet" href="/client.css"><script src="/client.js" defer></script><script src="/suivi.js" defer></script></head><body${onglets ? ' class="avec-onglets"' : ""} data-maintenant="${Date.now()}">
<header class="haut"><a class="marque" href="/client">${LOGO}<span>Studio Atlas</span></a>${compte ? `<a class="qui" href="/client/compte">${esc(compte.nom)}</a>` : ""}</header>
<main class="page">${corps}</main>${onglets}</body></html>`;
}
// La page d'entrée du portail d'un site. Trois portes : la clé d'accès (empreinte, visage, NIP), le mot de passe,
// et, la première fois, le code à 8 chiffres reçu par texto.
// data-bio : montré seulement si l'appareil a une empreinte, un visage ou un NIP (client.js le vérifie).
// data-mdp : les formulaires ; cachés quand la clé d'accès est la porte proposée, jusqu'à « Entrer autrement ».
const BIO = (verbe) => `data-ios="${verbe} Face ID" data-touch="${verbe} Touch ID" data-android="${verbe} mon empreinte" data-windows="${verbe} Windows Hello"`;
// Pour entrer par mot de passe, la personne se nomme par son cellulaire : un mot de passe n'ouvre que le compte nommé.
const CHAMP_MDP = (neuf) => `${neuf ? "" : `<label>Votre cellulaire<input type="tel" name="tel" autocomplete="username" maxlength="30" placeholder="418 555-1234" required></label>`}<label>${neuf ? `Mot de passe (${A.MDP_MIN} caractères ou plus)` : "Mot de passe"}<input type="password" name="mdp" autocomplete="${neuf ? "new" : "current"}-password" ${neuf ? `minlength="${A.MDP_MIN}" ` : ""}maxlength="${A.MDP_MAX}" required></label>`;
// Arrivée par le lien du texto (le code est après le #) : un seul geste accepte le code et active l'empreinte ou le visage.
const BIENVENUE = `<h1>Bienvenue</h1>
<div data-bio><p class="sous">Un seul geste, et c'est votre visage ou votre empreinte qui ouvre votre site.</p>
<p><button class="btn gros" type="button" data-action="accepter" ${BIO("Activer")} data-suffixe=" et entrer">Activer et entrer</button></p>
<p><button class="lien" type="button" data-action="voir-mdp">Je préfère un mot de passe</button></p></div>
<form data-mdp="neuf"><p class="sous">Choisissez le mot de passe qui ouvrira votre site.</p>${CHAMP_MDP(true)}<p><button class="btn gros" type="submit">Créer mon mot de passe et entrer</button></p></form>
<p class="retourjs" role="status" aria-live="polite"></p>`;
// aCle : cet appareil a déjà activé une clé d'accès (témoin posé par le serveur). Sinon, on ne propose pas en premier
// une clé qu'il n'a sans doute pas : le navigateur réclamerait une clé USB.
const ENTREE = (aCle) => `<div data-bienvenue hidden>${BIENVENUE}</div>
<div data-retour${aCle ? "" : ' class="choix-mdp"'}><h1>Gérer mon site</h1>
<div data-bio><p><button class="btn gros" type="button" data-action="entrer" ${BIO("Entrer avec")}>Entrer</button></p>
<p><button class="lien" type="button" data-action="voir-mdp">Entrer autrement</button></p></div>
<form data-mdp="entrer">${CHAMP_MDP(false)}<p><button class="btn gros" type="submit">Entrer</button></p></form>
<p class="retourjs" role="status" aria-live="polite"></p>
<form data-mdp="code"><h2>Première visite, ou accès oublié?</h2><label>Code à 8 chiffres reçu par texto<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="12" pattern="[0-9 \\-]{8,12}" required></label><p><button class="btn second" type="submit">Continuer</button></p></form>
<p data-autre><button class="lien" type="button" data-action="entrer" ${BIO("Entrer avec")}>Entrer avec mon empreinte ou mon visage</button></p>
<p class="aide">Pas de code? Écrivez-nous par texto, ou à ${COURRIEL} : on vous en envoie un.</p></div>
<noscript><p class="alerte">Votre navigateur bloque JavaScript. Activez-le pour entrer.</p></noscript>`;
// Témoin « cet appareil a une clé d'accès » : il ne donne aucun droit, il choisit seulement le bouton montré en premier.
const TEMOIN_CLE = "__Host-atlas_cle=1; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax";
// Dix essais en 15 minutes ferment UNE porte d'un site : celle du code, ou celle du mot de passe d'un cellulaire nommé.
// La clé d'accès n'est jamais touchée. L'essai est inscrit AVANT la vérification, par une seule requête conditionnelle :
// des essais envoyés en rafale ne passent pas entre le compte et l'écriture. Retourne 0 si la porte est fermée,
// sinon le moment inscrit (pour retirer cet essai s'il réussit).
const FENETRE = 15 * 60e3, MAX_ESSAIS = 10, FERMEE = "Trop d'essais. Réessayez dans 15 minutes.";
const MAX_SITE = 300;   // plafond de tous les essais d'un site en 15 minutes, très au-dessus de l'usage : borne la table et le calcul
async function reserverEssai(env, site, porte) {
  const now = Date.now();
  const r = await env.DB.prepare("INSERT INTO essais_mdp (site_id, porte, ts) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM essais_mdp WHERE site_id = ?1 AND porte = ?2 AND ts > ?4) < ?5 AND (SELECT COUNT(*) FROM essais_mdp WHERE site_id = ?1 AND ts > ?4) < ?6 RETURNING rowid")
    .bind(site, porte, now, now - FENETRE, MAX_ESSAIS, MAX_SITE).first();
  return r ? r.rowid : 0;
}
// Le mot de passe actuel, demandé pour le changer ou le retirer. Dix essais ratés en 15 minutes ferment aussi cette porte.
// Exception : la personne vient d'entrer par un code neuf (mot de passe oublié), il y a moins de 30 minutes.
async function ancienBon(env, compte, site, ancien, garde) {
  if (compte.methode === "invitation" && Date.now() - compte.ouverte < 30 * 60e3) return true;
  const essai = await reserverEssai(env, site, `ancien:${compte.id}`);
  if (!essai || !(await A.verifierMdp(ancien, garde))) return false;
  await env.DB.prepare("DELETE FROM essais_mdp WHERE rowid = ?").bind(essai).run();
  return true;
}
const introuvable = (compte) => html(page("Introuvable", `<h1>Page introuvable</h1><p>Cette page n'existe pas, ou vous n'y avez pas accès.</p><p><a href="/client">Revenir à mon portail</a></p>`, { compte }), 404);

// ---------- les sections qu'un commerçant modifie lui-même ----------
// lire(fd, d) valide ce qui vient du formulaire et retourne { champs, erreurs }. Rien n'est accepté tel quel.
const TEL = /^\+?[0-9 ().-]{7,20}(\s?(poste|ext\.?|x)\s?\d{1,6})?$/i;
function lien(v, hotes, nom, erreurs) {
  v = ligne1(v, 300);
  if (!v) return "";
  let h = "";
  try { h = new URL(v).hostname.replace(/^(www|m)\./, ""); } catch {}
  if (!okUrl(v) || !hotes.includes(h)) { erreurs.push(`Le lien ${nom} doit commencer par https://www.${hotes[0]}/`); return v; }
  return v;
}
export function prixPropre(p) {
  p = ligne1(p, 30);
  const m = p.match(/^\$?\s?(\d{1,6})(?:[.,](\d{1,2}))?\s?\$?$/);       // « 16.99 », « 16,9 $ », « 12 » : même écriture partout
  return m ? `${m[1]}${m[2] ? "," + m[2].padEnd(2, "0") : ""} $` : p;
}

const MAX_SPECIAUX = 6, DATE = /^\d{4}-\d{2}-\d{2}$/;
export const SECTIONS = {
  horaire: {
    champs: ["horaire", "horaireNote", "horaireSpecial"],
    lire(fd) {
      const horaire = {}, erreurs = [], horaireSpecial = [];
      // Horaires spéciaux : des dates qui remplacent l'horaire habituel. Une date passée s'efface d'elle-même.
      const du = fd.getAll("sp_du"), au = fd.getAll("sp_au"), et = fd.getAll("sp_etat"), so = fd.getAll("sp_o"), sf = fd.getAll("sp_f"), sn = fd.getAll("sp_note");
      du.slice(0, MAX_SPECIAUX).forEach((x, i) => {
        x = String(x || ""); const fin = String(au[i] || "") || x, o = String(so[i] || ""), f = String(sf[i] || "");
        if (!x) return;
        if (!DATE.test(x) || !DATE.test(fin) || isNaN(Date.parse(x)) || isNaN(Date.parse(fin)) || fin < x) return erreurs.push(`Horaire spécial ${i + 1} : vérifiez les dates.`);
        if (fin < aujourdhui()) return;
        if (et[i] === "ouvert" && (!okHeure(o) || !okHeure(f) || o === f)) return erreurs.push(`Horaire spécial ${i + 1} : il faut une heure d'ouverture et une heure de fermeture, ou choisir « Fermé ».`);
        horaireSpecial.push({ du: x, au: fin, h: et[i] === "ouvert" ? [o.padStart(5, "0"), f.padStart(5, "0")] : null, note: ligne1(sn[i], 60) });
      });
      for (const [k, nom] of JOURS) {
        const o = String(fd.get("o_" + k) || ""), f = String(fd.get("f_" + k) || "");
        if (fd.get("ferme_" + k) || (!o && !f)) continue;
        if (!okHeure(o) || !okHeure(f) || o === f) { erreurs.push(`${nom} : il faut une heure d'ouverture et une heure de fermeture, ou cocher « Fermé ».`); continue; }
        horaire[k] = [o.padStart(5, "0"), f.padStart(5, "0")];
      }
      return { champs: { horaire, horaireNote: ligne1(fd.get("horaire_note"), 160), horaireSpecial }, erreurs };
    },
  },
  coordonnees: {
    champs: ["telephone", "courriel", "adresse", "ville", "codepostal", "facebook", "instagram", "lat", "lon"],
    lire(fd, d) {
      const erreurs = [], c = { telephone: ligne1(fd.get("telephone"), 30), courriel: ligne1(fd.get("courriel"), 120).toLowerCase(), adresse: ligne1(fd.get("adresse"), 160),
        ville: ligne1(fd.get("ville"), 60) || d.ville || "Rimouski", codepostal: ligne1(fd.get("codepostal"), 10).toUpperCase().replace(/^([A-Z]\d[A-Z])\s?(\d[A-Z]\d)$/, "$1 $2") };
      if (c.telephone && (!TEL.test(c.telephone) || c.telephone.replace(/\D/g, "").length < 10)) erreurs.push("Le téléphone doit avoir au moins 10 chiffres (exemple : 418 555-1234).");
      if (c.courriel && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.courriel)) erreurs.push("L'adresse courriel semble incomplète (exemple : nom@domaine.com).");
      if (c.codepostal && !/^[A-Z]\d[A-Z] \d[A-Z]\d$/.test(c.codepostal)) erreurs.push("Le code postal doit ressembler à G5L 1A1.");
      c.facebook = lien(fd.get("facebook"), ["facebook.com", "fb.com"], "Facebook", erreurs);
      c.instagram = lien(fd.get("instagram"), ["instagram.com"], "Instagram", erreurs);
      c.lat = d.lat; c.lon = d.lon;
      return { champs: c, erreurs };
    },
  },
  prix: {
    champs: ["services", "servicesNote"],
    lire(fd) {
      const erreurs = [], n = fd.getAll("n"), p = fd.getAll("p"), dd = fd.getAll("d"), services = [];
      if (n.length > MAX_LIGNES + 5) erreurs.push(`La liste ne peut pas dépasser ${MAX_LIGNES} lignes.`);
      n.slice(0, MAX_LIGNES).forEach((x, i) => {
        const s = { n: ligne1(x, 90), d: ligne1(dd[i], 220), p: prixPropre(p[i]) };
        if (s.n) services.push(s);
        else if (s.d || s.p) erreurs.push(`Ligne ${i + 1} : il manque le nom.`);
      });
      return { champs: { services, servicesNote: ligne1(fd.get("services_note"), 200) }, erreurs };
    },
  },
  photos: { champs: ["photos"] },   // lues par C.photos (envoi de fichiers)
  annonce: {
    champs: ["annonce", "promo"],
    lire(fd) {
      const erreurs = [], titre = ligne1(fd.get("promo_titre"), 90), texte = para(fd.get("promo_texte"), 400), fin = ligne1(fd.get("promo_fin"), 10);
      if (fin && (!/^\d{4}-\d{2}-\d{2}$/.test(fin) || isNaN(Date.parse(fin)))) erreurs.push("La date de fin de l'offre n'est pas valide.");
      else if (fin && fin < aujourdhui()) erreurs.push("La date de fin de l'offre est déjà passée.");
      return { champs: { annonce: ligne1(fd.get("annonce"), 120), promo: titre || texte ? { titre, texte, fin: erreurs.length ? "" : fin } : null }, erreurs };
    },
  },
};

// Ce qui a changé, en une phrase lisible : pour l'historique et le journal. Chaîne vide = rien n'a changé.
export function resumer(section, a, b) {
  const out = [], v = (x) => x || "";
  if (section === "horaire") {
    const f = (h) => (h ? `${hh(h[0])} à ${hh(h[1])}` : "fermé");
    for (const [k, nom] of JOURS) if (f(a.horaire?.[k]) !== f(b.horaire?.[k])) out.push(`${nom} : ${f(b.horaire?.[k])}`);
    if (v(a.horaireNote) !== v(b.horaireNote)) out.push(b.horaireNote ? "note modifiée" : "note retirée");
    const jm = (iso) => new Intl.DateTimeFormat("fr-CA", { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(iso + "T12:00:00Z"));
    const sp = (l) => (l || []).map((x) => `${!x.au || x.du === x.au ? `le ${jm(x.du)}` : `du ${jm(x.du)} au ${jm(x.au)}`}, ${x.h ? `${hh(x.h[0])} à ${hh(x.h[1])}` : "fermé"}${x.note ? ` (${x.note})` : ""}`);
    if (JSON.stringify(a.horaireSpecial || []) !== JSON.stringify(b.horaireSpecial || [])) out.push(sp(b.horaireSpecial).length ? `horaire spécial : ${sp(b.horaireSpecial).join(", ")}` : "horaires spéciaux retirés");
  } else if (section === "photos") {
    const av = a.photos || [], ap = b.photos || [], plus = ap.filter((k) => !av.includes(k)).length, moins = av.filter((k) => !ap.includes(k)).length;
    if (plus) out.push(`${plus} photo${plus > 1 ? "s" : ""} ajoutée${plus > 1 ? "s" : ""}`);
    if (moins) out.push(`${moins} photo${moins > 1 ? "s" : ""} retirée${moins > 1 ? "s" : ""}`);
    if (!plus && !moins && av.join() !== ap.join()) out.push("ordre des photos modifié");
  } else if (section === "prix") {
    const av = new Map((a.services || []).map((s) => [s.n, s])), ap = new Map((b.services || []).map((s) => [s.n, s]));
    for (const [n, s] of ap) {
      const o = av.get(n);
      if (!o) out.push(`ajout : ${n}`);
      else if (v(o.p) !== v(s.p)) out.push(`${n} : ${o.p || "sans prix"} → ${s.p || "sans prix"}`);
      else if (v(o.d) !== v(s.d)) out.push(`${n} : détail modifié`);
    }
    for (const n of av.keys()) if (!ap.has(n)) out.push(`retrait : ${n}`);
    if (!out.length && (a.services || []).map((s) => s.n).join("\n") !== (b.services || []).map((s) => s.n).join("\n")) out.push("ordre modifié");
    // Deux lignes du même nom se confondent plus haut : la liste entière est comparée pour ne rater aucun changement.
    const tout = (l) => JSON.stringify((l || []).map((s) => [v(s.n), v(s.p), v(s.d)]));
    if (!out.length && tout(a.services) !== tout(b.services)) out.push("liste modifiée");
    if (v(a.servicesNote) !== v(b.servicesNote)) out.push("note modifiée");
  } else if (section === "coordonnees") {
    for (const [k, nom] of [["telephone", "téléphone"], ["courriel", "courriel"], ["adresse", "adresse"], ["ville", "ville"], ["codepostal", "code postal"], ["facebook", "Facebook"], ["instagram", "Instagram"]]) if (v(a[k]) !== v(b[k])) out.push(nom);
  } else if (section === "annonce") {
    if (v(a.annonce) !== v(b.annonce)) out.push(b.annonce ? `annonce : « ${b.annonce} »` : "annonce retirée");
    if (JSON.stringify(a.promo || null) !== JSON.stringify(b.promo || null)) out.push(b.promo ? `offre : ${b.promo.titre || "modifiée"}` : "offre retirée");
  }
  return out.length > 4 ? `${out.slice(0, 4).join(" ; ")} ; et ${out.length - 4} de plus` : out.join(" ; ");
}

// Enregistre les champs d'une section. Dans la même transaction : l'état d'avant va dans versions, puis le site change,
// seulement si personne ne l'a modifié depuis la lecture (modifie). Retourne false si quelqu'un est passé avant.
export async function enregistrer(env, row, acteur, compteId, section, champs, resume) {
  const now = Math.max(Date.now(), row.modifie + 1);
  const apres = JSON.stringify({ ...JSON.parse(row.data || "{}"), ...champs });
  const r = await env.DB.batch([
    env.DB.prepare("INSERT INTO versions (site_id, ts, acteur, compte_id, section, resume, data) SELECT id, ?, ?, ?, ?, ?, data FROM sites WHERE id = ? AND modifie = ?").bind(now, acteur, compteId, section, resume, row.id, row.modifie),
    env.DB.prepare("UPDATE sites SET data = ?, modifie = ? WHERE id = ? AND modifie = ?").bind(apres, now, row.id, row.modifie),
  ]);
  if (r[1].meta.changes !== 1) return false;
  await A.noter(env, acteur, "site." + section, { compte: compteId, site: row.id, detail: resume });
  // On garde les 60 derniers états d'un site.
  if (Math.random() < 0.1) await env.DB.prepare("DELETE FROM versions WHERE site_id = ?1 AND id NOT IN (SELECT id FROM versions WHERE site_id = ?1 ORDER BY ts DESC, id DESC LIMIT 60)").bind(row.id).run();
  return true;
}

// Le site demandé, seulement si cette personne y a accès avec ce droit. C'est la seule porte vers les données d'un site.
export async function siteDe(env, compte, id, droit) {
  const row = await env.DB.prepare("SELECT s.*, a.role FROM sites s JOIN acces a ON a.site_id = s.id AND a.compte_id = ? WHERE s.id = ? AND s.statut != 'archive'").bind(compte.id, id).first();
  return row && (!droit || (DROITS[row.role] || []).includes(droit)) ? row : null;
}

// ---------- formulaires (les mêmes servent à la démonstration publique) ----------
const ligne = (s = {}) => `<li class="ligne"><label>Nom<input name="n" maxlength="90" value="${esc(s.n || "")}"></label><label>Prix<input name="p" maxlength="30" value="${esc(s.p || "")}" placeholder="16,99 $"></label><label class="large">Détail (facultatif)<input name="d" maxlength="220" value="${esc(s.d || "")}"></label><p class="outils"><button type="button" data-action="monter">Monter</button><button type="button" data-action="retirer">Retirer</button></p></li>`;
export const FORMS = {
  horaire: (d) => `<div class="jours">${JOURS.map(([k, nom]) => { const h = d.horaire?.[k]; return `<div class="jour${h ? "" : " est-ferme"}" role="group" aria-label="${nom}"><b>${nom}</b><label class="coche"><input type="checkbox" name="ferme_${k}"${h ? "" : " checked"}> Fermé</label><p class="heures"><input type="time" name="o_${k}" aria-label="${nom}, ouverture" value="${h ? esc(h[0]) : ""}"><span>à</span><input type="time" name="f_${k}" aria-label="${nom}, fermeture" value="${h ? esc(h[1]) : ""}"></p></div>`; }).join("")}</div>
<label>Note sous l'horaire (facultatif)<input name="horaire_note" maxlength="160" value="${esc(d.horaireNote || "")}" placeholder="Exemple : fermé les jours fériés"></label>
<h2>Horaires spéciaux</h2><p class="aide">Les Fêtes, des vacances, un jour férié. Ces dates remplacent votre horaire habituel sur votre site, puis s'effacent toutes seules une fois passées.</p>
<ol class="speciaux">${[...(d.horaireSpecial || []), {}, {}].slice(0, MAX_SPECIAUX).map((x, i) => `<li role="group" aria-label="Horaire spécial ${i + 1}"><div class="deux"><label>Du<input type="date" name="sp_du" value="${esc(x.du || "")}"></label><label>Au (facultatif)<input type="date" name="sp_au" value="${esc(x.au && x.au !== x.du ? x.au : "")}"></label></div>
<label>Ce jour-là<select name="sp_etat"><option value="ferme">Fermé</option><option value="ouvert"${x.h ? " selected" : ""}>Ouvert, à des heures différentes</option></select></label>
<p class="heures"><input type="time" name="sp_o" aria-label="Horaire spécial ${i + 1}, ouverture" value="${x.h ? esc(x.h[0]) : ""}"><span>à</span><input type="time" name="sp_f" aria-label="Horaire spécial ${i + 1}, fermeture" value="${x.h ? esc(x.h[1]) : ""}"></p>
<label>Raison affichée (facultatif)<input name="sp_note" maxlength="60" value="${esc(x.note || "")}" placeholder="Exemple : congé des Fêtes"></label></li>`).join("")}</ol>`,
  coordonnees: (d) => `<label>Téléphone<input name="telephone" type="tel" maxlength="30" autocomplete="tel" value="${esc(d.telephone || "")}"></label>
<label>Courriel affiché sur le site (facultatif)<input name="courriel" type="email" maxlength="120" autocomplete="email" value="${esc(d.courriel || "")}"></label>
<label>Adresse<input name="adresse" maxlength="160" autocomplete="street-address" value="${esc(d.adresse || "")}"></label>
<div class="deux"><label>Ville<input name="ville" maxlength="60" value="${esc(d.ville || "")}"></label><label>Code postal<input name="codepostal" maxlength="10" autocomplete="postal-code" value="${esc(d.codepostal || "")}"></label></div>
<label>Lien de votre page Facebook (facultatif)<input name="facebook" type="url" maxlength="300" value="${esc(d.facebook || "")}" placeholder="https://www.facebook.com/…"></label>
<label>Lien de votre compte Instagram (facultatif)<input name="instagram" type="url" maxlength="300" value="${esc(d.instagram || "")}" placeholder="https://www.instagram.com/…"></label>`,
  prix: (d) => `<ol class="lignes" id="lignes">${[...(d.services || []), {}, {}].slice(0, MAX_LIGNES).map(ligne).join("")}</ol><template id="ligne-vide">${ligne()}</template>
<p><button type="button" class="btn second" data-action="ajouter">Ajouter une ligne</button></p>
<label>Note sous la liste (facultatif)<input name="services_note" maxlength="200" value="${esc(d.servicesNote || "")}" placeholder="Exemple : taxes en sus"></label>`,
  annonce: (d) => `<label>Annonce en haut du site (facultatif)<input name="annonce" maxlength="120" value="${esc(d.annonce || "")}" placeholder="Exemple : fermé du 24 au 26 décembre"></label>
<p class="aide">Une ligne courte, visible tout en haut de votre site. Videz la case pour la retirer.</p>
<h2>Offre spéciale</h2>
<label>Titre de l'offre (facultatif)<input name="promo_titre" maxlength="90" value="${esc(d.promo?.titre || "")}" placeholder="Exemple : 2 pour 1 le mardi"></label>
<label>Détails<textarea name="promo_texte" maxlength="400" rows="3">${esc(d.promo?.texte || "")}</textarea></label>
<label>Dernier jour de l'offre (facultatif)<input name="promo_fin" type="date" value="${esc(d.promo?.fin || "")}"></label>`,
};
const TITRES = {
  horaire: () => ["Horaire", "Vos heures d'ouverture, jour par jour."],
  coordonnees: () => ["Coordonnées", "Votre téléphone, votre adresse et vos liens."],
  prix: (menu) => [menu ? "Menu et prix" : "Services et prix", menu ? "Ajoutez un plat, changez un prix, retirez ce qui n'est plus offert." : "Ajoutez un service, changez un prix, retirez ce qui n'est plus offert."],
  annonce: () => ["Annonce et offre", "Un message temporaire pour vos clients : une fermeture, une promotion, une nouveauté."],
  photos: () => ["Photos", "Ajoutez des photos, retirez-en, choisissez celle qui paraît en premier."],
  textes: () => ["Textes", "Les textes de votre site."],
};
export const erreursHtml = (erreurs) => (erreurs.length ? `<div class="alerte" role="alert"><b>Ce n'est pas encore enregistré.</b><ul>${erreurs.map((e) => `<li>${esc(e)}</li>`).join("")}</ul></div>` : "");

function pageSection(row, d, section, compte, erreurs = []) {
  const [titre, aide] = TITRES[section](row.theme === "bistro");
  return page(titre, `<a class="retour" href="/client/s/${row.id}/modifier">Modifier mon site</a><h1>${titre}</h1><p class="sous">${aide}</p>${erreursHtml(erreurs)}
<form method="post" action="/client/s/${row.id}/${section}"><input type="hidden" name="m" value="${row.modifie}">${FORMS[section](d)}
<div class="barre"><button class="btn" type="submit">Voir l'aperçu</button><a href="/client/s/${row.id}/modifier">Annuler</a></div></form>`, { compte });
}

export const adresseSite = (row) => (row.statut === "enligne" && row.domaine ? `https://${row.domaine}/` : `/apercu/${encodeURIComponent(row.slug)}`);
export function etatHoraire(d) {
  const k = ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"][new Date(aujourdhui() + "T12:00:00Z").getUTCDay()], h = d.horaire?.[k];
  const sp = (d.horaireSpecial || []).find((x) => x.du <= aujourdhui() && aujourdhui() <= (x.au || x.du));
  if (sp) return sp.h ? `Aujourd'hui (horaire spécial) : ${hh(sp.h[0])} à ${hh(sp.h[1])}` : "Aujourd'hui : fermé (horaire spécial)";
  return h ? `Aujourd'hui : ${hh(h[0])} à ${hh(h[1])}` : Object.keys(d.horaire || {}).length ? "Aujourd'hui : fermé" : "Aucun horaire";
}

// Modification préparée par le commerçant, en attente de sa confirmation. Une par personne et par site ; oubliée après un jour.
export async function attenteDe(env, row, compte) {
  const a = await env.DB.prepare("SELECT * FROM attentes_client WHERE site_id = ? AND compte_id = ? AND ts > ?").bind(row.id, compte.id, Date.now() - 864e5).first();
  if (!a) return null;
  try { return { section: a.section, base: a.base, ...JSON.parse(a.champs) }; } catch { return null; }
}
export const poserAttente = (env, row, compte, section, champs, resume) => env.DB.prepare(`INSERT INTO attentes_client (site_id, compte_id, section, champs, base, ts) VALUES (?1,?2,?3,?4,?5,?6)
  ON CONFLICT (site_id, compte_id) DO UPDATE SET section = ?3, champs = ?4, base = ?5, ts = ?6`).bind(row.id, compte.id, section, JSON.stringify({ champs, resume }), row.modifie, Date.now()).run();
// Le site tel que le public le reçoit, pour le cadre du portail : sans compter d'ouverture, isolé dans un bac à sable.
async function vueSite(request, env, url, row, data) {
  let corps = await rendu(env, url.origin, data ? { ...row, data } : row);
  let csp = PUBLIC_HEADERS["content-security-policy"] + "; frame-ancestors 'self'; sandbox allow-scripts";
  if (env.HOTE_PREPROD && request.headers.has("cf-access-jwt-assertion")) { corps = await policesDedans(env, url, corps); csp = csp.replace("font-src 'self'", "font-src 'self' data:"); }
  return new Response(corps, { headers: { ...PUBLIC_HEADERS, "content-security-policy": csp, "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
}
// Jeton de cette vue : le cadre est isolé, et certains navigateurs ne lui envoient pas le témoin de session.
export const jetonVue = async (env, siteId, compteId, e = Date.now() + 20 * 60e3) => `${e}.${compteId}.${await A.signer(env, `vue:${siteId}:${compteId}:${e}`)}`;

// ---------- demandes reçues par le site du commerçant ----------
const TYPES = { rdv: "Rendez-vous", soumission: "Soumission", contact: "Message" };
async function pageDemandes(env, ctx, row, compte, url, nb) {
  const vue = VUES[url.searchParams.get("voir")] ? url.searchParams.get("voir") : "ouvertes";
  const no = Math.min(Math.max(parseInt(url.searchParams.get("page"), 10) || 1, 1), 1000);
  const lues = (await env.DB.prepare(`SELECT * FROM site_demandes WHERE site_id = ? AND statut IN (${VUES[vue].map(() => "?").join(",")}) ORDER BY ts DESC, id DESC LIMIT ? OFFSET ?`).bind(row.id, ...VUES[vue], PAR_PAGE + 1, (no - 1) * PAR_PAGE).all()).results || [];
  const liste = lues.slice(0, PAR_PAGE), suite = lues.length > PAR_PAGE;
  const onglet = (k, nom) => `<a href="?voir=${k}"${k === vue ? ' aria-current="page"' : ""}>${nom}</a>`;
  const corps = liste.map((x) => {
    let k = {}; try { k = JSON.parse(x.contenu || "{}"); } catch {}
    const tel = String(x.telephone || "").replace(/[^\d+]/g, "");
    return `<li class="demande${x.statut === "nouvelle" ? " neuve" : ""}" id="d${x.id}"><p class="entete"><b>${esc(x.nom)}</b><span>${esc(TYPES[x.type] || "Message")}, le ${esc(quand(x.ts))}</span></p>
<p class="joindre">${x.telephone ? `<a href="tel:${esc(tel)}">${esc(x.telephone)}</a>` : ""}${x.courriel ? `<a href="mailto:${esc(x.courriel)}">${esc(x.courriel)}</a>` : ""}</p>
${[["Service", k.service], ["Moment souhaité", k.moment], ["Adresse", k.adresse]].filter((y) => y[1]).map(([a, b]) => `<p><b>${a} :</b> ${esc(b)}</p>`).join("")}${k.message ? `<p class="message">${esc(k.message)}</p>` : ""}
<form method="post" action="/client/s/${row.id}/demandes/${x.id}"><input type="hidden" name="voir" value="${vue}"><div class="deux"><label>Statut<select name="statut">${STATUTS.map(([s, nom]) => `<option value="${s}"${s === x.statut ? " selected" : ""}>${nom}</option>`).join("")}</select></label>
<label>Note pour vous (facultatif)<input name="note" maxlength="500" value="${esc(x.note || "")}"></label></div><button class="btn second" type="submit">Enregistrer</button></form></li>`;
  }).join("");
  // Les demandes affichées ne sont plus « nouvelles » à la prochaine visite. Celles des pages suivantes le restent.
  const neuves = liste.filter((x) => x.statut === "nouvelle").map((x) => x.id);
  if (neuves.length) ctx.waitUntil(env.DB.prepare(`UPDATE site_demandes SET statut = 'consultee', modifie = ? WHERE site_id = ? AND statut = 'nouvelle' AND id IN (${neuves.map(() => "?").join(",")})`).bind(Date.now(), row.id, ...neuves).run());
  return html(page("Demandes de vos clients", `<h1>Demandes de vos clients</h1>
<p class="sous">Les rendez-vous, soumissions et messages que vos clients ont envoyés à partir de votre site. Rien n'est confirmé automatiquement : c'est vous qui rappelez.</p>
<nav class="onglets" aria-label="Filtrer">${onglet("ouvertes", "À traiter")}${onglet("reglees", "Réglées")}${onglet("archives", "Archivées")}</nav>
${url.searchParams.get("ok") ? `<p class="succes" role="status">Demande mise à jour.</p>` : ""}
${corps ? `<ul class="demandes">${corps}</ul>` : `<p class="vide">Aucune demande ici pour l'instant.</p>`}
${no > 1 || suite ? `<nav class="onglets" aria-label="Pages">${no > 1 ? `<a href="?voir=${vue}&amp;page=${no - 1}">Plus récentes</a>` : ""}${suite ? `<a href="?voir=${vue}&amp;page=${no + 1}">Plus anciennes</a>` : ""}</nav>` : ""}
${(DROITS[row.role] || []).includes("export") ? `<p><a href="/client/s/${row.id}/export">Télécharger toutes mes demandes (fichier CSV)</a></p>` : ""}`, { compte, onglets: C.onglets(row, "demandes", nb) }));
}
// Une cellule qui commence par = + - @ serait lue comme une formule par un tableur : on la neutralise.
// Le point-virgule devient une virgule : un Excel en français coupe les colonnes aux points-virgules, même entre guillemets mal lus,
// et le morceau suivant pourrait alors commencer par « = ».
const csv = (v) => { v = String(v ?? "").replace(/[\r\n\t]+/g, " ").replace(/;/g, ","); if (/^[=+\-@]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };

// ---------- routes ----------
async function corpsJson(request) {
  if (!(Number(request.headers.get("content-length")) <= 12000)) throw new Error("trop long");   // vérifié avant de lire quoi que ce soit
  const t = await request.text();
  if (t.length > 12000) throw new Error("trop long");
  const j = JSON.parse(t || "{}");
  return j && typeof j === "object" ? j : {};
}
// max : un formulaire du portail pèse quelques kilo-octets ; seuls ceux qui portent des photos en annoncent davantage.
async function formulaire(request, max = 64000) {
  const n = Number(request.headers.get("content-length"));
  if (!(n >= 0) || n > max) return null;
  try {
    // La longueur annoncée peut manquer : on compte ce qui est réellement arrivé, puis on lit le formulaire.
    const corps = await request.arrayBuffer();
    return corps.byteLength > max ? null : await new Response(corps, { headers: { "content-type": request.headers.get("content-type") || "" } }).formData();
  } catch { return null; }
}

// portee : présent quand le portail est ouvert à l'adresse d'un site (portailDuSite). Il ne montre alors que ce site.
export async function handlePortail(request, env, ctx, url, portee = null) {
  if (!env.DB) return html("Le portail n'est pas disponible pour l'instant.", 503);
  if (!portee && url.hostname.startsWith("www.")) return Response.redirect(`https://${url.hostname.slice(4)}${url.pathname}${url.search}`, 301);
  const p = url.pathname.replace(/\/+$/, "") || "/client", post = request.method === "POST";
  if (!post && request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: ENTETES });
  // Une action ne peut partir que de nos propres pages. Le navigateur l'atteste de deux façons, qu'une page ne peut pas falsifier :
  // l'en-tête Origin, ou, s'il a été retiré (outil de confidentialité), l'en-tête Sec-Fetch-Site.
  const origine = request.headers.get("origin");
  const deChezNous = origine === url.origin || ((origine === null || origine === "null") && request.headers.get("sec-fetch-site") === "same-origin");
  if (post && !deChezNous) return json({ ok: false, error: "Requête refusée." }, 403);
  if (Math.random() < 0.02) ctx.waitUntil(A.menage(env).catch(() => {}));
  // Vue du site dans le portail (cadre isolé) : le jeton remis à la page tient lieu de session, vingt minutes, pour ce site seulement.
  // « attente » : avec la modification que cette personne a préparée et pas encore confirmée.
  const mv = !post && p.match(/^\/client\/s\/(\d{1,9})\/site$/);
  if (mv) {
    const [e, cid, sig] = String(url.searchParams.get("j") || "").split(".");
    if ((portee && +mv[1] !== portee.site) || !/^\d{13}$/.test(e) || +e < Date.now() || !/^\d{1,12}$/.test(cid) || !(await A.signeBon(env, `vue:${+mv[1]}:${+cid}:${e}`, sig))) return new Response("Session requise.", { status: 401, headers: ENTETES });
    const vu = await env.DB.prepare("SELECT s.* FROM sites s JOIN acces a ON a.site_id = s.id AND a.compte_id = ?1 JOIN comptes c ON c.id = a.compte_id AND c.actif = 1 WHERE s.id = ?2 AND s.statut != 'archive'").bind(+cid, +mv[1]).first();
    if (!vu) return new Response("Introuvable", { status: 404, headers: ENTETES });
    const a = url.searchParams.get("attente") ? await attenteDe(env, vu, { id: +cid }) : null;
    return vueSite(request, env, url, vu, a ? JSON.stringify({ ...JSON.parse(vu.data || "{}"), ...a.champs }) : null);
  }
  const compte = await A.session(env, request);

  // --- sans connexion ---
  // Le code reçu par texto : seulement à l'adresse d'un site, et seulement pour un compte qui y a un accès.
  if (post && p === "/client/api/invitation") {
    if (!portee) return json({ ok: false, error: "Ouvrez l'adresse de votre site, suivie de /admin." }, 404);
    let f; try { f = await corpsJson(request); } catch { return json({ ok: false, error: "Requête illisible." }, 400); }
    const code = A.codePropre(f.jeton);
    if (!A.CODE.test(code)) return json({ ok: false, error: "Le code a 8 chiffres. Regardez le texto qu'on vous a envoyé." }, 400);
    const essai = await reserverEssai(env, portee.site, "code");
    if (!essai) return json({ ok: false, error: FERMEE }, 429);
    const inv = await A.accepterInvitation(env, code, portee.site);
    if (inv) await env.DB.prepare("DELETE FROM essais_mdp WHERE rowid = ?").bind(essai).run();   // un bon code ne compte pas, et lui seul
    // Un refus anonyme ne va pas au journal : n'importe qui pourrait le remplir. Il reste dans les journaux de Cloudflare.
    if (!inv) { console.warn("Code refusé", portee.site); return json({ ok: false, error: "Ce code a déjà servi, ou il n'est plus valide. Écrivez-nous par texto et on vous en envoie un nouveau." }, 400); }
    const cookie = await A.ouvrirSession(env, inv.id, request, "invitation", inv.generation);
    if (!cookie) return json({ ok: false, error: "Cet accès vient d'être fermé. Écrivez-nous par texto pour recevoir un nouveau code." }, 401);
    await A.noter(env, "client", "invitation.acceptee", { compte: inv.id, site: portee.site, detail: A.appareil(request) });
    // La personne qui entre par un code est prévenue si un autre appareil est déjà connecté à son compte.
    const deja = await env.DB.prepare("SELECT (SELECT COUNT(*) FROM sessions WHERE compte_id = ?1 AND generation = ?2 AND expire > ?3) + (SELECT COUNT(*) FROM cles WHERE compte_id = ?1 AND generation = ?2) AS n").bind(inv.id, inv.generation, Date.now()).first();
    return json({ ok: true, autres: (deja?.n || 0) > 1 }, 200, { "set-cookie": cookie });
  }
  if (post && p === "/client/api/connexion/options") return json(await A.optionsConnexion(env, A.rp(url)));
  if (post && p === "/client/api/connexion") {
    let c;
    try { c = await A.verifierConnexion(env, await corpsJson(request), A.rp(url)); }
    catch (e) {
      // Au journal seulement si l'échec concerne une vraie clé d'un compte (signature fausse, compteur qui recule).
      if (e && e.compte) await A.noter(env, "systeme", "connexion.echec", { compte: e.compte, detail: String(e.message || "").slice(0, 40) });
      else console.warn("Connexion refusée", String(e && e.message || "").slice(0, 40));
      return json({ ok: false, error: "Cette clé d'accès n'a pas été reconnue. Réessayez, ou écrivez-nous par texto pour recevoir un nouveau lien." }, 401);
    }
    const cookie = await A.ouvrirSession(env, c.id, request, "cle", c.generation);
    if (!cookie) return json({ ok: false, error: "Cet accès vient d'être fermé. Écrivez-nous par texto pour recevoir un nouveau lien." }, 401);
    await A.noter(env, "client", "connexion", { compte: c.id, detail: A.appareil(request) });
    const r = json({ ok: true }, 200, { "set-cookie": cookie }); r.headers.append("set-cookie", TEMOIN_CLE);
    return r;
  }
  if (post && p === "/client/api/connexion/mdp" && portee) {
    let f; try { f = await corpsJson(request); } catch { return json({ ok: false, error: "Requête illisible." }, 400); }
    const tel = A.chiffresTel(f.tel), REFUS = "Ce cellulaire ou ce mot de passe n'est pas le bon.";
    if (!tel) return json({ ok: false, error: "Écrivez votre cellulaire au complet, avec l'indicatif régional." }, 400);
    const porte = await A.empreinte(`tel:${tel}`);
    if (!(await reserverEssai(env, portee.site, porte))) return json({ ok: false, error: FERMEE + " Ou entrez avec votre empreinte ou votre visage." }, 429);
    // Le compte nommé : un seul peut porter ce cellulaire sur ce site (la console le garantit). S'il y en avait deux, aucun n'ouvre.
    const nommes = (await env.DB.prepare("SELECT c.id, c.generation, c.mdp FROM comptes c JOIN acces a ON a.compte_id = c.id WHERE a.site_id = ? AND c.tel = ? AND c.actif = 1 LIMIT 2").bind(portee.site, tel).all()).results || [];
    const g = nommes.length === 1 ? nommes[0] : null;
    // Toujours un calcul, et un seul : sans compte ou sans mot de passe, la vérification se fait contre un dérivé factice.
    if (!(await A.verifierMdp(f.mdp, g?.mdp)) || !g) {
      // Au journal seulement si le cellulaire nommé a un compte : le verrou borne ces lignes à dix par quart d'heure.
      if (g) await A.noter(env, "systeme", "connexion.echec", { compte: g.id, site: portee.site, detail: "mot de passe refusé" }); else console.warn("Mot de passe refusé", portee.site);
      return json({ ok: false, error: REFUS }, 401);
    }
    const cookie = await A.ouvrirSession(env, g.id, request, "mdp", g.generation);
    if (!cookie) return json({ ok: false, error: "Cet accès vient d'être fermé. Écrivez-nous par texto pour recevoir un nouveau code." }, 401);
    // Réussi : seuls les essais de CE cellulaire sont effacés. Ceux qui visent quelqu'un d'autre restent comptés.
    await env.DB.prepare("DELETE FROM essais_mdp WHERE site_id = ? AND porte = ?").bind(portee.site, porte).run();
    await A.noter(env, "client", "connexion", { compte: g.id, site: portee.site, detail: `mot de passe, ${A.appareil(request)}` });
    return json({ ok: true }, 200, { "set-cookie": cookie });
  }
  if (!compte) {
    if (p.startsWith("/client/api/")) return json({ ok: false, error: "Connexion requise." }, 401);
    if (p !== "/client") return vers("/client");
    // À l'adresse d'un site : les trois portes. Sous /client (entrée commune), seulement la clé d'accès.
    if (portee) return html(page("Gérer mon site", `<p class="surtitre">${esc(portee.nom)}</p>${ENTREE(/(?:^|;\s*)__Host-atlas_cle=1(?:;|$)/.test(request.headers.get("cookie") || ""))}`));
    return html(page("Gérer mon site", `<div data-retour><h1>Gérer mon site</h1>
<p><button class="btn gros" type="button" data-action="entrer" ${BIO("Entrer avec")}>Entrer</button></p><p class="retourjs" role="status" aria-live="polite"></p>
<p class="aide">Première fois? Ouvrez l'adresse de votre site suivie de /admin, avec le code reçu par texto. Une question? Écrivez-nous par texto, ou à ${COURRIEL}.</p></div>`));
  }

  // --- connecté ---
  if (post && p === "/client/deconnexion") {
    await env.DB.prepare("DELETE FROM sessions WHERE id_h = ?").bind(compte.session).run();
    return vers("/client", { "set-cookie": A.COOKIE_VIDE });
  }
  if (post && p === "/client/api/cle/options") {
    try { return json(await A.optionsCreation(env, compte, A.rp(url))); } catch { return json({ ok: false, error: "Vous avez déjà le nombre maximal d'appareils. Retirez-en un dans « Compte »." }, 400); }
  }
  if (post && p === "/client/api/cle") {
    try { await A.enregistrerCle(env, compte, await corpsJson(request), A.rp(url), request); }
    catch (e) { await A.noter(env, "systeme", "cle.refusee", { compte: compte.id, detail: String(e && e.message || "").slice(0, 40) }); return json({ ok: false, error: "L'activation n'a pas fonctionné sur cet appareil. Vous pouvez continuer sans, et réessayer plus tard." }, 400); }
    await A.noter(env, "client", "cle.ajoutee", { compte: compte.id, detail: A.appareil(request) });
    return json({ ok: true }, 200, { "set-cookie": TEMOIN_CLE });
  }
  if (p === "/client" && !portee) {
    const sites = (await env.DB.prepare("SELECT s.id, s.nom, s.statut, s.domaine FROM sites s JOIN acces a ON a.site_id = s.id WHERE a.compte_id = ? AND s.statut != 'archive' ORDER BY s.nom").bind(compte.id).all()).results || [];
    if (sites.length === 1) return vers(`/client/s/${sites[0].id}${url.search}`);
    return html(page("Mes sites", sites.length ? `<h1>Vos sites</h1><nav class="liste" aria-label="Vos sites">${sites.map((s) => `<a href="/client/s/${s.id}"><b>${esc(s.nom)}</b><span>${s.statut === "enligne" && s.domaine ? esc(s.domaine) : "Aperçu privé"}</span></a>`).join("")}</nav>`
      : `<h1>Bonjour ${esc(compte.nom)}</h1><p>Votre accès est actif, mais aucun site n'y est encore rattaché. Écrivez-nous par texto, ou à ${COURRIEL}.</p>`, { compte }));
  }
  if (post && (p === "/client/api/mdp" || p === "/client/compte/mdp")) {
    const parJson = p === "/client/api/mdp", non = (msg, code, ou) => (parJson ? json({ ok: false, error: msg }, code) : vers(ou));
    let f; try { f = parJson ? await corpsJson(request) : Object.fromEntries((await formulaire(request)) || []); } catch { f = {}; }
    const moi = await env.DB.prepare("SELECT c.mdp, c.telephone, (SELECT MIN(a.site_id) FROM acces a WHERE a.compte_id = c.id) AS site, (SELECT group_concat(s.nom || ' ' || COALESCE(s.domaine, ''), ' ') FROM sites s JOIN acces a ON a.site_id = s.id WHERE a.compte_id = c.id) AS sites FROM comptes c WHERE c.id = ?").bind(compte.id).first();
    // Sans cellulaire au dossier, la personne ne pourrait pas se nommer pour entrer.
    if (!compte.tel || !moi?.site) return non("Il manque votre cellulaire à votre dossier. Écrivez-nous par texto pour l'ajouter.", 400, "/client/compte?ok=mdp-tel");
    if (moi.mdp && !(await ancienBon(env, compte, moi.site, f.ancien, moi.mdp))) return non("Le mot de passe actuel n'est pas le bon.", 403, "/client/compte?ok=mdp-ancien");
    const refus = A.mdpRefuse(f.mdp, [compte.nom, compte.tel, moi.sites]);
    if (refus) return non(refus, 400, "/client/compte?ok=mdp-refuse");
    // generation dans la condition : des accès coupés entre-temps ne retrouvent pas un mot de passe.
    // Un mot de passe changé ferme les autres appareils : si quelqu'un d'autre était entré, il est dehors.
    const r = await env.DB.batch([
      env.DB.prepare("UPDATE comptes SET mdp = ? WHERE id = ? AND generation = ? AND actif = 1").bind(await A.hacherMdp(f.mdp), compte.id, compte.generation),
      env.DB.prepare("DELETE FROM sessions WHERE compte_id = ?1 AND id_h != ?2 AND ?3 = 1 AND EXISTS (SELECT 1 FROM comptes WHERE id = ?1 AND generation = ?4 AND actif = 1)").bind(compte.id, compte.session, moi.mdp ? 1 : 0, compte.generation),
    ]);
    if (r[0].meta.changes !== 1) return non("Cet accès vient d'être fermé.", 401, "/client");
    await A.noter(env, "client", "mdp.defini", { compte: compte.id, detail: A.appareil(request) });
    return parJson ? json({ ok: true }) : vers("/client/compte?ok=1");
  }
  if (post && p === "/client/compte/mdp/retirer") {
    // Retirer demande le mot de passe actuel, comme le changer : sinon on le remplacerait en deux gestes sans le connaître.
    const fd = await formulaire(request);
    const moi = await env.DB.prepare("SELECT c.mdp, (SELECT MIN(a.site_id) FROM acces a WHERE a.compte_id = c.id) AS site FROM comptes c WHERE c.id = ?").bind(compte.id).first();
    if (moi?.mdp && moi.site && !(await ancienBon(env, compte, moi.site, fd?.get("ancien"), moi.mdp))) return vers("/client/compte?ok=mdp-ancien");
    await env.DB.prepare("UPDATE comptes SET mdp = NULL WHERE id = ?").bind(compte.id).run();
    await A.noter(env, "client", "mdp.retire", { compte: compte.id });
    return vers("/client/compte?ok=1");
  }
  if (p === "/client/compte") return pageCompte(env, compte, url);
  if (post && p === "/client/compte/appareil") {
    const fd = await formulaire(request); if (!fd) return introuvable(compte);
    await env.DB.prepare("DELETE FROM sessions WHERE id_h = ? AND compte_id = ?").bind(String(fd.get("id") || ""), compte.id).run();
    await A.noter(env, "client", "session.fermee", { compte: compte.id });
    return vers("/client/compte?ok=1");
  }
  if (post && p === "/client/compte/cle") {
    const fd = await formulaire(request); if (!fd) return introuvable(compte);
    await env.DB.prepare("DELETE FROM cles WHERE id = ? AND compte_id = ?").bind(String(fd.get("id") || ""), compte.id).run();
    await A.noter(env, "client", "cle.retiree", { compte: compte.id });
    const reste = (await env.DB.prepare("SELECT COUNT(*) AS n FROM cles WHERE compte_id = ?").bind(compte.id).first())?.n || 0;
    return vers("/client/compte?ok=1", reste ? {} : { "set-cookie": TEMOIN_CLE.replace("=1;", "=;").replace("Max-Age=31536000", "Max-Age=0") });
  }

  const m = (portee && p === "/client" ? `/client/s/${portee.site}` : p).match(/^\/client\/s\/(\d{1,9})(?:\/([a-z]+)(?:\/(\d{1,12})(?:\/([a-z]+)(?:\/(\d{1,12}))?)?)?)?$/);
  if (!m || (portee && +m[1] !== portee.site)) return introuvable(compte);
  const [, sid, sec, sous, action, sous2] = m;
  if (sec && !DROITS.proprietaire.includes(sec)) return introuvable(compte);
  const row = await siteDe(env, compte, +sid, sec || null);
  if (!row) return introuvable(compte);
  const d = lireData(row), droits = DROITS[row.role] || [], nb = await C.pastilles(env, row, droits);
  const c = { env, ctx, request, url, row, d, compte, post, sec, sous, action, sous2, nb, droits, portee, ui: UI, manifeste: d.surMesure ? await champsMesure(env, url.origin, d) : null };

  if (!sec) return post ? introuvable(compte) : C.accueil(c);
  if (sec === "modifier") return post || sous ? introuvable(compte) : C.modifier(c);
  if (sec === "confirmer") return sous ? introuvable(compte) : C.confirmer(c);
  if (sec === "aide") return C.studio(c);
  if (sec === "equipe") return C.equipe(c);
  if (sec === "depart") return sous ? introuvable(compte) : C.depart(c);

  // Les tuiles de modification. Un site sur mesure se modifie par les champs de sa page ; un site ordinaire, par ses données.
  // Rien n'est mis en ligne ici : la modification est gardée en attente, et le commerçant la confirme après avoir vu l'aperçu.
  if (GROUPES.includes(sec)) {
    if (sous) return introuvable(compte);
    if (d.surMesure) return C.mesure(c);
    if (sec === "photos") return C.photos(c);
    if (!SECTIONS[sec] || !SECTIONS[sec].lire) return introuvable(compte);
    const att = await attenteDe(env, row, compte);
    if (!post) return html(pageSection(row, url.searchParams.get("reprendre") && att && att.section === sec ? { ...d, ...att.champs } : d, sec, compte, url.searchParams.get("conflit") ? [CONFLIT] : []));
    const fd = await formulaire(request);
    if (!fd) return html(pageSection(row, d, sec, compte, ["Le formulaire n'a pas pu être lu. Réessayez."]), 400);
    const { champs, erreurs } = SECTIONS[sec].lire(fd, d);
    if (String(fd.get("m")) !== String(row.modifie)) erreurs.unshift(CONFLIT);
    if (erreurs.length) return html(pageSection(row, { ...d, ...champs }, sec, compte, erreurs), 422);
    if (sec === "coordonnees" && (champs.adresse !== d.adresse || champs.ville !== d.ville)) { const geo = await geocoder(champs).catch(() => null); champs.lat = geo?.lat; champs.lon = geo?.lon; }
    const resume = resumer(sec, d, { ...d, ...champs });
    if (!resume) return vers(`/client/s/${row.id}?ok=rien`);
    await poserAttente(env, row, compte, sec, champs, resume);
    return vers(`/client/s/${row.id}/confirmer`);
  }

  if (sec === "demandes") {
    if (!post) return sous ? introuvable(compte) : pageDemandes(env, ctx, row, compte, url, nb);
    const fd = await formulaire(request);
    const statut = fd && STATUTS.some(([k]) => k === fd.get("statut")) ? String(fd.get("statut")) : null;
    if (!sous || !statut) return introuvable(compte);
    // site_id dans la condition : une demande d'un autre commerce ne peut pas être touchée, même avec son numéro.
    const r = await env.DB.prepare("UPDATE site_demandes SET statut = ?, note = ?, modifie = ? WHERE id = ? AND site_id = ?").bind(statut, ligne1(fd.get("note"), 500), Date.now(), +sous, row.id).run();
    if (r.meta.changes !== 1) return introuvable(compte);
    await A.noter(env, "client", "demande.statut", { compte: compte.id, site: row.id, detail: `demande ${+sous} : ${statut}` });
    return vers(`/client/s/${row.id}/demandes?voir=${VUES[fd.get("voir")] ? fd.get("voir") : "ouvertes"}&ok=1#d${+sous}`);
  }

  if (sec === "export" && !post && !sous) {
    const liste = (await env.DB.prepare("SELECT * FROM site_demandes WHERE site_id = ? ORDER BY ts DESC LIMIT 5000").bind(row.id).all()).results || [];
    const lignes = liste.map((x) => { let k = {}; try { k = JSON.parse(x.contenu || "{}"); } catch {} return [new Date(x.ts).toISOString(), TYPES[x.type] || x.type, x.nom, x.telephone, x.courriel, k.service, k.moment, k.adresse, k.message, (STATUTS.find(([s]) => s === x.statut) || [])[1] || x.statut, x.note].map(csv).join(","); });
    await A.noter(env, "client", "demandes.export", { compte: compte.id, site: row.id, detail: `${liste.length} demandes` });
    return new Response("\ufeff" + ["Date,Type,Nom,Téléphone,Courriel,Service,Moment,Adresse,Message,Statut,Note", ...lignes].join("\r\n"), { headers: { ...ENTETES, "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="demandes-${row.slug}.csv"` } });
  }

  if (sec === "historique") {
    if (post) {
      if (!sous || action !== "restaurer") return introuvable(compte);
      const v = await env.DB.prepare("SELECT * FROM versions WHERE id = ? AND site_id = ?").bind(+sous, row.id).first();
      // Un site sur mesure garde ses valeurs dans « mesure » : c'est ce groupe entier qui revient à son état d'avant.
      const cles = !v || !GROUPES.includes(v.section) ? null : d.surMesure ? ["mesure"] : SECTIONS[v.section]?.champs;
      if (!cles) return introuvable(compte);
      let avant = {}; try { avant = JSON.parse(v.data); } catch {}
      const champs = {}; for (const k of cles) champs[k] = avant[k];
      if (JSON.stringify({ ...d, ...champs }) === JSON.stringify({ ...d })) return vers(`/client/s/${row.id}?ok=rien`);
      if (!(await enregistrer(env, row, "client", compte.id, v.section, champs, `retour à l'état du ${quand(v.ts)}`))) return vers(`/client/s/${row.id}/historique?ok=conflit`);
      return vers(`/client/s/${row.id}?ok=retour`);
    }
    if (sous) return introuvable(compte);
    const liste = (await env.DB.prepare("SELECT v.id, v.ts, v.acteur, v.section, v.resume, c.nom FROM versions v LEFT JOIN comptes c ON c.id = v.compte_id WHERE v.site_id = ? ORDER BY v.ts DESC LIMIT 40").bind(row.id).all()).results || [];
    const menu = row.theme === "bistro";
    return html(page("Historique", `<a class="retour" href="/client/s/${row.id}/modifier">Modifier mon site</a><h1>Historique</h1><p class="sous">Chaque changement fait à votre site. Une erreur? Revenez à l'état d'avant en un geste.</p>
${url.searchParams.get("ok") === "conflit" ? `<div class="alerte" role="alert">Votre site a changé au même moment. Réessayez.</div>` : ""}
${liste.length ? `<ul class="demandes">${liste.map((v) => `<li class="demande"><p class="entete"><b>${GROUPES.includes(v.section) ? TITRES[v.section](menu)[0] : "Mise à jour par Studio Atlas"}</b><span>Le ${esc(quand(v.ts))}${v.acteur === "studio" ? "" : `, par ${esc(v.nom || "une personne qui n'a plus d'accès")}`}</span></p>${GROUPES.includes(v.section) ? `<p>${esc(maj(v.resume))}</p>` : ""}
${GROUPES.includes(v.section) ? `<form method="post" action="/client/s/${row.id}/historique/${v.id}/restaurer"><button class="btn second" type="submit">Revenir à l'état d'avant ce changement</button></form>` : ""}</li>`).join("")}</ul>` : `<p class="vide">Aucun changement pour l'instant.</p>`}`, { compte }));
  }
  return introuvable(compte);
}

const CONFLIT = "Votre site a été modifié depuis l'ouverture de cette page. Vérifiez ce qui est écrit ci-dessous, puis continuez.";
// Ce que les pages de client-pages.js reçoivent de ce module (elles n'importent rien d'ici : pas de dépendance en rond).
const UI = { page, html, json, vers, esc, ligne1, para, quand, maj, introuvable, formulaire, enregistrer, attenteDe, poserAttente, jetonVue, adresseSite, etatHoraire, erreursHtml, SECTIONS, TITRES, DROITS, GROUPES, COURRIEL, BIO, ENTETES, MAX_LIGNES };

async function pageCompte(env, compte, url) {
  const ses = (await env.DB.prepare("SELECT id_h, cree, vu, appareil, methode FROM sessions WHERE compte_id = ? AND expire > ? ORDER BY vu DESC").bind(compte.id, Date.now()).all()).results || [];
  const cles = (await env.DB.prepare("SELECT id, appareil, cree, vu FROM cles WHERE compte_id = ? ORDER BY cree DESC").bind(compte.id).all()).results || [];
  const aMdp = !!(await env.DB.prepare("SELECT mdp IS NOT NULL AS a FROM comptes WHERE id = ?").bind(compte.id).first())?.a, ok = url.searchParams.get("ok");
  const REFUS = { "mdp-refuse": `Ce mot de passe n'a pas été gardé : il en faut un d'au moins ${A.MDP_MIN} caractères, difficile à deviner, sans votre nom ni celui du commerce.`, "mdp-ancien": "Le mot de passe actuel n'est pas le bon. Rien n'a changé.", "mdp-tel": "Il manque votre cellulaire à votre dossier. Écrivez-nous par texto pour l'ajouter." };
  return html(page("Compte", `<a class="retour" href="/client">Mon portail</a><h1>${esc(compte.nom)}</h1>${Object.hasOwn(REFUS, ok) ? `<div class="alerte" role="alert">${REFUS[ok]}</div>` : ok === "premier" ? `<p class="succes" role="status"><b>Bienvenue!</b> Choisissez maintenant comment vous reviendrez : votre empreinte ou votre visage, ou un mot de passe.</p>` : ok === "1" ? `<p class="succes" role="status">C'est fait. <a href="/client">Continuer vers mon site</a></p>` : ""}
${url.searchParams.get("autres") === "1" && ses.length + cles.length > 1 ? `<div class="alerte" role="alert"><b>Un autre appareil est déjà connecté à votre compte.</b> Regardez la liste ci-dessous. Si vous ne le reconnaissez pas, déconnectez-le, retirez son accès et le mot de passe s'il n'est pas le vôtre, puis écrivez-nous tout de suite par texto.</div><p><a class="btn second" href="/client">Tout est beau, continuer vers mon portail</a></p>` : ""}
<h2>Accès par empreinte ou visage</h2>
${cles.length ? `<ul class="demandes">${cles.map((k) => `<li class="demande"><p class="entete"><b>${esc(k.appareil || "Appareil")}</b><span>Activé le ${esc(quand(k.cree))}${k.vu ? `, utilisé le ${esc(quand(k.vu))}` : ""}</span></p><form method="post" action="/client/compte/cle"><input type="hidden" name="id" value="${esc(k.id)}"><button class="btn second" type="submit">Retirer cet accès</button></form></li>`).join("")}</ul>` : `<p>Aucun appareil activé pour l'instant.</p>`}
<div data-bio><p><button class="btn" type="button" data-action="creer-cle" ${BIO("Activer")} data-suffixe=" sur cet appareil">Activer sur cet appareil</button></p></div><p class="retourjs" role="status" aria-live="polite"></p>
<h2>Mot de passe</h2>
<p class="aide">${aMdp ? "Vous avez un mot de passe." : "Facultatif. Utile sur un ordinateur qui n'a ni empreinte ni visage."}${compte.tel ? ` Pour entrer, vous donnez votre cellulaire (${esc(compte.telephone)}) et ce mot de passe.` : ""}</p>
<form method="post" action="/client/compte/mdp">${aMdp ? `<label>Mot de passe actuel<input type="password" name="ancien" autocomplete="current-password" maxlength="${A.MDP_MAX}"></label>` : ""}${CHAMP_MDP(true).replace("Mot de passe (", aMdp ? "Nouveau mot de passe (" : "Mot de passe (")}<button class="btn second" type="submit">${aMdp ? "Changer mon mot de passe" : "Créer un mot de passe"}</button>${aMdp ? ` <button class="btn second" type="submit" formaction="/client/compte/mdp/retirer" formnovalidate>Retirer mon mot de passe</button>` : ""}</form>
<h2>Appareils connectés</h2><ul class="demandes">${ses.map((s) => `<li class="demande"><p class="entete"><b>${esc(s.appareil || "Appareil")}${s.id_h === compte.session ? " (celui-ci)" : ""}</b><span>Dernière visite : ${esc(quand(s.vu))}</span></p>${s.id_h === compte.session ? "" : `<form method="post" action="/client/compte/appareil"><input type="hidden" name="id" value="${esc(s.id_h)}"><button class="btn second" type="submit">Déconnecter cet appareil</button></form>`}</li>`).join("")}</ul>
<form method="post" action="/client/deconnexion"><button class="btn second" type="submit">Me déconnecter</button></form>
<p class="pied">Un appareil perdu ou volé? Écrivez-nous tout de suite par texto, ou à ${COURRIEL} : on coupe ses accès.</p>`, { compte }));
}

// ---------- le portail à l'adresse du site ----------
// « monsite.ca/admin », ou « …/apercu/<slug>/admin » tant que le site n'a pas son domaine. Ce sont les pages de /client,
// limitées à ce site : seules les adresses changent, à l'entrée (ici) et à la sortie (liens, redirections).
// studio : l'adresse de la console du studio, pour le courriel d'une demande de changement.
const HORS_SITE = /^\/(api|compte|bienvenue|deconnexion)(\/|$)/;
export async function portailDuSite(request, env, ctx, url, row, base, studio) {
  if (url.hostname.startsWith("www.")) return Response.redirect(`https://${url.hostname.slice(4)}${url.pathname}${url.search}`, 301);
  const reste = url.pathname.slice(base.length).replace(/\/+$/, ""), u = new URL(url);
  u.pathname = !reste ? "/client" : HORS_SITE.test(reste) ? "/client" + reste : `/client/s/${row.id}${reste}`;
  const r = await handlePortail(request, env, ctx, u, { site: row.id, nom: row.nom, studio });
  const duSite = new RegExp(`^/client/s/${row.id}(?=[/?#]|$)`), h = new Headers(r.headers), loc = h.get("location");
  if (loc) h.set("location", loc.replace(duSite, base).replace(/^\/client(?=[/?#]|$)/, base));
  if (!(h.get("content-type") || "").includes("text/html")) return new Response(r.body, { status: r.status, headers: h });
  // Dans une page, une adresse du portail est toujours entre guillemets (href, action, data-base) ; « /client.css » n'en est pas une.
  const page = (await r.text()).replace(new RegExp(`"/client/s/${row.id}(?=["/?#])`, "g"), `"${base}`).replace(/"\/client(?=["\/?#])/g, `"${base}`);
  return new Response(page, { status: r.status, headers: h });
}
