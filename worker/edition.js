// Édition des sites par l'équipe : brouillon, publication, versions et retour arrière.
// Un seul brouillon par site, partagé. Rien n'est en ligne avant la publication, et chaque publication garde l'état d'avant.
import * as A from "./acces.js";
import { lireData, okHeure, JOURS, champsMesure } from "./sites.js";
import { nettoyerSections, SECTIONS_LIBRES } from "./design.js";
import { PHOTOS } from "./photos.js";
import { controler, rendu, liensBrises, ancres } from "./moniteur.js";

const s = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
const sTexte = (v, n) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, n);
const TEXTES = { accroche: 200, metier: 60, annonce: 120, telephone: 30, adresse: 120, ville: 60, codepostal: 10, horaireNote: 160, servicesNote: 160 };
const BASCULES = ["formRdv", "formSoumission", "formContact"];
export const NOMS = { accroche: "Phrase d’accueil", metier: "Métier", annonce: "Annonce", apropos: "À propos", services: "Prix et services", servicesNote: "Note sous les prix", horaire: "Horaire", horaireNote: "Note sous l’horaire",
  telephone: "Téléphone", adresse: "Adresse", ville: "Ville", codepostal: "Code postal", photos: "Photos", libres: "Sections libres et liens", formRdv: "Formulaire de rendez-vous", formSoumission: "Formulaire de soumission", formContact: "Formulaire de contact", mesure: "Page sur mesure" };

// Ce que l'équipe peut modifier, tiré des données d'un site.
export function champs(texte) {
  const d = lireData({ data: texte }), o = {};
  for (const k in TEXTES) o[k] = d[k] || "";
  o.apropos = d.apropos || "";
  o.services = d.services.map((x) => ({ n: x.n || "", d: x.d || "", p: x.p || "" }));
  o.horaire = d.horaire; o.photos = d.photos;
  o.libres = Object.fromEntries(SECTIONS_LIBRES.filter((k) => d.sections[k]).map((k) => [k, { titre: d.sections[k].titre || "", texte: d.sections[k].texte || "", bouton: d.sections[k].bouton || "", lien: d.sections[k].lien || "" }]));
  for (const k of BASCULES) o[k] = !!d[k];
  o.mesure = d.mesure && typeof d.mesure === "object" ? d.mesure : {};
  return o;
}
// Applique des changements à des données, champ par champ. Tout ce qui n'est pas dans la liste est refusé.
function appliquer(d, c, manifeste, photosPermises) {
  for (const k of Object.keys(c)) if (!Object.hasOwn(NOMS, k)) return "Ce champ ne se modifie pas ici.";
  for (const k in TEXTES) if (k in c) d[k] = s(c[k], TEXTES[k]);
  if ("apropos" in c) d.apropos = sTexte(c.apropos, 1500);
  if ("services" in c) {
    if (!Array.isArray(c.services)) return "Liste de prix illisible.";
    d.services = c.services.slice(0, 24).map((x) => ({ n: s(x && x.n, 90), d: s(x && x.d, 220), p: s(x && x.p, 30) })).filter((x) => x.n);
  }
  if ("horaire" in c) {
    const h = {};
    for (const [k, nom] of JOURS) {
      const v = c.horaire && c.horaire[k];
      if (v == null) continue;
      if (!Array.isArray(v) || !okHeure(v[0]) || !okHeure(v[1]) || v[0] === v[1]) return `${nom} : il faut une heure d’ouverture et une heure de fermeture.`;
      h[k] = [v[0].padStart(5, "0"), v[1].padStart(5, "0")];
    }
    d.horaire = h;
  }
  if ("photos" in c) {
    if (!Array.isArray(c.photos) || c.photos.length > 12 || !c.photos.every((k) => photosPermises.has(k))) return "Cette photo n’est pas dans la banque ni dans les photos du site.";
    d.photos = c.photos.filter((k, i, a) => a.indexOf(k) === i);
  }
  if ("libres" in c) {
    const voulu = c.libres && typeof c.libres === "object" ? c.libres : {}, propres = nettoyerSections(voulu, SECTIONS_LIBRES);
    d.sections = { ...(d.sections || {}) };
    for (const k of SECTIONS_LIBRES) if (k in voulu) {
      if (voulu[k] && s(voulu[k].bouton, 40) && !(propres[k] && propres[k].bouton)) return "Ce lien n’est pas valide : il faut une section de la page, une adresse https, un téléphone ou un courriel.";
      const { bouton, lien, ...reste } = d.sections[k] || {};
      if (propres[k] && (propres[k].titre || propres[k].texte)) d.sections[k] = { ...reste, ...propres[k] }; else delete d.sections[k];
    }
  }
  for (const k of BASCULES) if (k in c) d[k] = !!c[k];
  if ("mesure" in c) {
    if (!manifeste) return "Ce site n’a pas de champs sur mesure.";
    d.mesure = { ...(d.mesure && typeof d.mesure === "object" ? d.mesure : {}) };
    for (const f of manifeste) if (c.mesure && f.cle in c.mesure) d.mesure[f.cle] = (f.long ? sTexte : s)(c.mesure[f.cle], f.max);
  }
  return "";
}
const lisible = (k, v) => k === "services" ? v.map((x) => [x.n, x.p].filter(Boolean).join(" : ")).join(" | ") : k === "horaire" ? JOURS.map(([j, n]) => v[j] ? `${n} ${v[j][0]} à ${v[j][1]}` : "").filter(Boolean).join(", ") || "Aucun horaire"
  : k === "photos" ? v.map((p) => String(p).replace(/\.\w+$/, "")).join(", ") : k === "libres" ? Object.values(v).map((x) => [x.titre, x.bouton && `${x.bouton} → ${x.lien}`].filter(Boolean).join(" ; ")).join(" | ") : k === "mesure" ? Object.entries(v).map(([a, b]) => `${a} : ${b}`).join(" | ") : typeof v === "boolean" ? (v ? "Activé" : "Désactivé") : String(v);
// Différences entre deux états, champ par champ, en mots lisibles.
export function differences(a, b) {
  const sans = (x, y) => x.filter((e) => !y.some((f) => JSON.stringify(f) === JSON.stringify(e)));
  return Object.keys(NOMS).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => {
    // Pour une liste (prix, photos), on montre les lignes retirées et ajoutées, pas toute la liste deux fois. Un simple changement d'ordre montre tout.
    let av = a[k], ap = b[k];
    if (k === "services" || k === "photos") { const x = sans(av, ap), y = sans(ap, av); if (x.length || y.length) { av = x; ap = y; } }
    return { champ: k, nom: NOMS[k], avant: lisible(k, av).slice(0, 400), apres: lisible(k, ap).slice(0, 400) };
  });
}
export const brouillonDe = (env, id) => env.DB.prepare("SELECT * FROM brouillons WHERE site_id = ?").bind(id).first();

// L'état d'édition d'un site : ce qui est publié, le brouillon s'il y en a un, et ce qu'on peut y changer.
export async function etat(env, origine, row) {
  const b = await brouillonDe(env, row.id), manifeste = await champsMesure(env, origine, lireData(row));
  const html = await rendu(env, origine, b ? { ...row, data: b.data } : row), pub = champs(row.data);
  return { modifie: row.modifie, publie: pub, mesure: manifeste, ancres: ancres(html), banque: PHOTOS.map((p) => p.k),
    brouillon: b ? { champs: champs(b.data), rev: b.rev, auteur: b.auteur, modifie: b.modifie, perime: b.base !== row.modifie, diffs: differences(pub, champs(b.data)), brises: liensBrises(html) } : null };
}
// Écrit dans le brouillon. rev : la révision que la personne avait sous les yeux (0 s'il n'y avait pas de brouillon).
// permises : photos que le studio pose lui-même (une photo jointe à une demande), en plus de la banque et de celles du site.
export async function ecrire(env, origine, row, qui, rev, c, permises = []) {
  const DB = env.DB, b = await brouillonDe(env, row.id);
  if ((b ? b.rev : 0) !== rev) return { conflit: true, raison: b ? `${b.auteur} a modifié ce brouillon pendant ce temps. Rechargez-le avant de continuer.` : "Ce brouillon n’existe plus : il a été publié ou annulé." };
  const d = JSON.parse(b ? b.data : row.data || "{}"), pub = lireData(row);
  const erreur = appliquer(d, c && typeof c === "object" ? c : {}, await champsMesure(env, origine, pub), new Set([...pub.photos, ...(Array.isArray(d.photos) ? d.photos : []), ...PHOTOS.map((p) => p.k), ...permises]));
  if (erreur) return { erreur };
  const texte = JSON.stringify(d), now = Date.now();
  const ok = b ? (await DB.prepare("UPDATE brouillons SET data = ?, rev = rev + 1, auteur = ?, modifie = ? WHERE site_id = ? AND rev = ?").bind(texte, qui.nom, now, row.id, rev).run()).meta.changes === 1
    : (await DB.prepare("INSERT OR IGNORE INTO brouillons (site_id, data, base, rev, auteur, modifie) VALUES (?,?,?,1,?,?)").bind(row.id, texte, row.modifie, qui.nom, now).run()).meta.changes === 1;
  if (!ok) return { conflit: true, raison: "Quelqu’un d’autre vient d’écrire dans ce brouillon. Rechargez-le avant de continuer." };
  if (!b) await A.noter(env, qui.acteur, "equipe.brouillon", { site: row.id, detail: "Brouillon commencé" });
  return { ok: true, rev: rev + 1 };
}
export async function annuler(env, row, qui) {
  if ((await env.DB.prepare("DELETE FROM brouillons WHERE site_id = ?").bind(row.id).run()).meta.changes) await A.noter(env, qui.acteur, "equipe.brouillon", { site: row.id, detail: "Brouillon annulé" });
  return { ok: true };
}
// Remplace les données publiées. L'état d'avant va dans versions, dans la même transaction, seulement si personne n'est passé entre-temps.
async function remplacer(env, row, qui, section, resume, texte) {
  const now = Math.max(Date.now(), row.modifie + 1);
  const r = await env.DB.batch([
    env.DB.prepare("INSERT INTO versions (site_id, ts, acteur, section, resume, data) SELECT id, ?, ?, ?, ?, data FROM sites WHERE id = ? AND modifie = ?").bind(now, qui.acteur, section, resume, row.id, row.modifie),
    env.DB.prepare("UPDATE sites SET data = ?, modifie = ? WHERE id = ? AND modifie = ?").bind(texte, now, row.id, row.modifie),
  ]);
  if (r[1].meta.changes !== 1) return false;
  await A.noter(env, qui.acteur, "equipe." + section, { site: row.id, detail: resume });
  // On garde les 60 derniers états d'un site, comme le portail.
  if (Math.random() < 0.1) await env.DB.prepare("DELETE FROM versions WHERE site_id = ?1 AND id NOT IN (SELECT id FROM versions WHERE site_id = ?1 ORDER BY ts DESC, id DESC LIMIT 60)").bind(row.id).run();
  return true;
}
const apresCoup = async (env, origine, id, contexte) => controler(env, origine, await env.DB.prepare("SELECT * FROM sites WHERE id = ?").bind(id).first(), contexte);
export async function publier(env, origine, row, qui, rev) {
  const b = await brouillonDe(env, row.id);
  if (!b) return { erreur: "Il n’y a aucun brouillon à publier." };
  if (b.rev !== rev) return { conflit: true, raison: `${b.auteur} a modifié ce brouillon pendant ce temps. Rechargez-le avant de publier.` };
  if (b.base !== row.modifie) return { conflit: true, raison: "Le site en ligne a changé depuis le début de ce brouillon. Annulez le brouillon et repartez de la version en ligne." };
  const diffs = differences(champs(row.data), champs(b.data));
  if (!diffs.length) return { erreur: "Ce brouillon ne change rien." };
  if (!(await remplacer(env, row, qui, "publication", "Publication : " + diffs.map((x) => x.nom).join(", "), b.data))) return { conflit: true, raison: "Quelqu’un vient de modifier ce site. Rechargez avant de publier." };
  await env.DB.prepare("DELETE FROM brouillons WHERE site_id = ?").bind(row.id).run();
  return { ok: true, ...(await apresCoup(env, origine, row.id, `après la publication de ${qui.nom}`)) };
}
const nomActeur = (a) => a === "studio" ? "Propriétaire" : a === "client" ? "Commerçant" : String(a).replace(/^employe:(\d+:)?/, "");
// Chaque ligne est un changement : qui, quand, quoi, et l'état du site juste avant.
export async function versions(env, row) {
  return ((await env.DB.prepare("SELECT v.id, v.ts, v.acteur, v.section, v.resume, c.nom FROM versions v LEFT JOIN comptes c ON c.id = v.compte_id WHERE v.site_id = ? ORDER BY v.ts DESC, v.id DESC LIMIT 40").bind(row.id).all()).results || [])
    .map((v) => ({ id: v.id, ts: v.ts, auteur: v.nom || nomActeur(v.acteur), genre: v.section, resume: v.resume || "" }));
}
const uneVersion = (env, row, id) => env.DB.prepare("SELECT * FROM versions WHERE id = ? AND site_id = ?").bind(id, row.id).first();
// Avant et après un changement : l'état gardé avec lui, et l'état qui l'a suivi.
export async function comparer(env, row, id) {
  const v = await uneVersion(env, row, id);
  if (!v) return null;
  const suivant = await env.DB.prepare("SELECT data FROM versions WHERE site_id = ? AND (ts > ?2 OR (ts = ?2 AND id > ?3)) ORDER BY ts, id LIMIT 1").bind(row.id, v.ts, v.id).first();
  return { id: v.id, ts: v.ts, auteur: nomActeur(v.acteur), resume: v.resume || "", diffs: differences(champs(v.data), champs(suivant ? suivant.data : row.data)), actuel: differences(champs(row.data), champs(v.data)) };
}
export async function restaurer(env, origine, row, qui, id) {
  const v = await uneVersion(env, row, id);
  if (!v) return { erreur: "Cette version n’existe plus." };
  if (v.data === row.data) return { erreur: "Le site est déjà dans cet état." };
  const date = new Intl.DateTimeFormat("fr-CA", { timeZone: "America/Toronto", dateStyle: "medium", timeStyle: "short" }).format(new Date(v.ts));
  if (!(await remplacer(env, row, qui, "restauration", `Restauration de l’état d’avant le changement du ${date}`, v.data))) return { conflit: true, raison: "Quelqu’un vient de modifier ce site. Rechargez avant de restaurer." };
  return { ok: true, ...(await apresCoup(env, origine, row.id, `après une restauration par ${qui.nom}`)) };
}
