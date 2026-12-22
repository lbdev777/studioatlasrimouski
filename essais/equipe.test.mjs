// Essais de l'équipe du studio (missions M02 à M08), contre le vrai moteur lancé sur le poste (voir essais/lancer.sh) :
// comptes et double vérification, sites assignés, droits, jetons d'aperçu, Atlas Monitor, interventions, brouillons,
// page sur mesure, versions, conflits et relève. Rien ici n'est simulé : chaque alerte vient d'un vrai contrôle.
import http from "node:http";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { codeTotp } from "../worker/equipe.js";
import { hmac } from "../worker/admin.js";

const MDP = readFileSync(new URL("../.dev.vars", import.meta.url), "utf8").match(/^ADMIN_PASSWORD=(.+)$/m)[1];
const IP = `10.9.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`, N = Math.floor(Math.random() * 9000) + 1000;
let reussis = 0; const rates = [];
async function essai(nom, f) { try { await f(); reussis++; console.log("ok :", nom); } catch (e) { rates.push(nom); console.log("ÉCHEC", nom, "\n   ", String(e && e.stack || e).split("\n").slice(0, 5).join("\n    ")); } }
function appel(chemin, { method = "GET", cookie = "", form, json, hote = "localhost:8787", entetes = {} } = {}) {
  return new Promise((ok, ko) => {
    if (form || json !== undefined) method = "POST";
    const corps = form ? new URLSearchParams(form).toString() : json !== undefined ? JSON.stringify(json) : null;
    const h = { host: hote, "cf-connecting-ip": IP, ...entetes };
    if (cookie) h.cookie = cookie;
    if (method === "POST") { h.origin ??= "http://localhost:8787"; h["content-type"] = form ? "application/x-www-form-urlencoded" : "application/json"; h["content-length"] = Buffer.byteLength(corps || ""); }
    const r = http.request({ host: "127.0.0.1", port: 8787, path: chemin, method, headers: h }, (res) => {
      let t = ""; res.setEncoding("utf8"); res.on("data", (c) => (t += c));
      res.on("end", () => ok({ status: res.statusCode, headers: res.headers, texte: t, temoins: res.headers["set-cookie"] || [], json: () => JSON.parse(t) }));
    });
    r.on("error", ko); if (corps !== null) r.write(corps); r.end();
  });
}
const temoin = (r, nom) => (r.temoins.find((c) => c.startsWith(nom + "=")) || "").split(";")[0];
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const deb32 = (s) => { let bits = ""; for (const c of s) bits += B32.indexOf(c).toString(2).padStart(5, "0"); const o = new Uint8Array(Math.floor(bits.length / 8)); for (let i = 0; i < o.length; i++) o[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2); return o; };
const pas = () => Math.floor(Date.now() / 30000);

let admin = "", proprio = "";
const adm = (chemin, form) => appel(chemin, { cookie: admin, form });
async function site(nom, plus = {}) {
  const r = await adm("/admin/sites/nouveau", { nom, metier: "Restaurant", ville: "Rimouski", telephone: "418 555-0100", services: "Soupe du jour | | 8 $\nClub sandwich | Frites | 15 $", mention: "on", form_contact: "on", form_rdv: "on", ...plus });
  assert.equal(r.status, 303); return +r.headers.location.match(/\/admin\/sites\/(\d+)/)[1];
}
// Un employé : créé par le propriétaire, puis activé avec son code, son mot de passe et sa double vérification.
async function employe(nom, droits, sites, service = {}) {
  const identifiant = `${nom.toLowerCase()}.${N}`;
  const c = await adm("/admin/equipe/nouveau", { nom, identifiant });
  assert.equal(c.status, 200);
  const code = c.texte.match(/letter-spacing:.08em">(\d{4}) (\d{4})</).slice(1).join(""), id = +c.texte.match(/\/admin\/equipe\/(\d+)"/)[1];
  const f = { nom }; for (const d of droits) f["d_" + d] = "on"; for (const s of sites) f["s_" + s] = "on"; for (const j in service) { f["o_" + j] = service[j][0]; f["f_" + j] = service[j][1]; }
  assert.equal((await adm(`/admin/equipe/${id}`, f)).status, 303);
  const e = { id, nom, identifiant, code, mdp: `Estran-${N}-fleuve-bleu` };
  const a = await appel("/employee/activer", { form: { identifiant, activation: code, mdp: e.mdp } });
  assert.equal(a.status, 200, a.texte.slice(0, 200));
  e.secret = deb32(a.texte.match(/class="cle">([A-Z2-7 ]+)</)[1].replace(/ /g, ""));
  e.pas = pas();
  const fin = await appel("/employee/activer/code", { form: { identifiant, activation: code, code: await codeTotp(e.secret, e.pas) } });
  assert.equal(fin.status, 303, fin.texte.slice(0, 200)); assert.equal(fin.headers.location, "/employee");
  e.cookie = temoin(fin, "atlas_equipe"); assert.ok(e.cookie.length > 30);
  return e;
}
const etat = async (cookie) => (await appel("/employee/etat", { cookie })).json();
const agit = (cookie, chemin, json = {}) => appel(chemin, { cookie, json });
const dossiers = async (cookie, id) => (await appel(`/employee/sites/${id}/dossiers`, { cookie })).json();
const edition = async (cookie, id) => (await appel(`/employee/sites/${id}/edition`, { cookie })).json();
// Un passage de la ronde contrôle un site, le plus récemment modifié d'abord.
const cron = async (fois = 1) => { let r; for (let i = 0; i < fois; i++) r = await appel("/__scheduled?cron=*/2+*+*+*+*"); return r; };

let A, B, C, nadia, marc, rose, paul;
await essai("M02 · le code TOTP suit la norme (vecteur de la RFC 6238)", async () => {
  assert.equal(await codeTotp(new TextEncoder().encode("12345678901234567890"), 1), "287082");
  assert.equal(await codeTotp(new TextEncoder().encode("12345678901234567890"), 37037036), "081804");
});
await essai("M02 · le propriétaire crée des comptes, assigne des sites et des droits ; chacun s'active avec son mot de passe et sa double vérification", async () => {
  const r = await appel("/admin/login", { form: { password: MDP, suite: "/employee" } });
  admin = temoin(r, "atlas_admin"); proprio = temoin(r, "atlas_bureau"); assert.ok(admin && proprio);
  A = await site(`Essai Équipe A ${N}`); B = await site(`Essai Équipe B ${N}`); C = await site(`Essai Équipe C ${N}`);
  nadia = await employe("Nadia", ["brouillon", "modifier", "publier", "restaurer"], [A, B]);
  marc = await employe("Marc", [], [B, C]);
  rose = await employe("Rose", ["brouillon"], [A]);
  paul = await employe("Paul", ["brouillon", "modifier", "publier"], [A], Object.fromEntries(["lun", "mar", "mer", "jeu", "ven", "sam", "dim"].map((j) => [j, ["00:00", "23:59"]])));
  // Un mot de passe trop faible, puis un mauvais code d'activation : refusés.
  const c = await adm("/admin/equipe/nouveau", { nom: "Faible", identifiant: `faible.${N}` }), code = c.texte.match(/letter-spacing:.08em">(\d{4}) (\d{4})</).slice(1).join("");
  assert.equal((await appel("/employee/activer", { form: { identifiant: `faible.${N}`, activation: code, mdp: "motdepasse1" } })).status, 400);
  assert.equal((await appel("/employee/activer", { form: { identifiant: `faible.${N}`, activation: "00000000", mdp: "Un-vrai-mot-de-passe-42" } })).status, 401);
  assert.equal((await adm("/admin/equipe/nouveau", { nom: "Double", identifiant: nadia.identifiant })).status, 303, "un identifiant déjà pris est refusé");
});
await essai("M02 · deux employés voient des sites différents ; le propriétaire voit tout et peut filtrer par employé", async () => {
  const n = await etat(nadia.cookie), m = await etat(marc.cookie), p = await etat(proprio);
  assert.deepEqual(n.sites.map((s) => s.id).sort(), [A, B].sort()); assert.deepEqual(m.sites.map((s) => s.id).sort(), [B, C].sort());
  assert.ok([A, B, C].every((id) => p.sites.some((s) => s.id === id)) && p.moi.proprio);
  assert.deepEqual(n.moi.droits.sort(), ["brouillon", "modifier", "publier", "restaurer", "voir"]); assert.deepEqual(m.moi.droits, ["voir"]);
  assert.deepEqual(p.equipe.find((e) => e.id === nadia.id).sites.sort(), [A, B].sort(), "le propriétaire reçoit les affectations");
  assert.deepEqual(n.equipe, [], "un employé ne reçoit ni la liste de l'équipe ni ses affectations");
  assert.equal(p.equipe.find((e) => e.id === paul.id).enService, true); assert.equal(p.equipe.find((e) => e.id === nadia.id).enService, false, "en service selon l'horaire inscrit, pas selon une surveillance");
});
await essai("M02 · un site non assigné est refusé par toutes les adresses directes", async () => {
  for (const chemin of [`/employee/sites/${A}/edition`, `/employee/sites/${A}/dossiers`, `/employee/sites/${A}/versions`]) assert.equal((await appel(chemin, { cookie: marc.cookie })).status, 404, chemin);
  assert.equal((await appel(`/employee/apercu/${A}`, { cookie: marc.cookie })).status, 401);
  for (const chemin of [`/employee/sites/${A}/brouillon`, `/employee/sites/${A}/publier`, `/employee/sites/${A}/controler`]) assert.equal((await agit(marc.cookie, chemin, { rev: 0, c: { annonce: "x" } })).status, 404, chemin);
  assert.equal((await appel(`/employee/apercu/${B}`, { cookie: marc.cookie })).status, 200, "son propre site s'affiche");
});
await essai("M02 · un compte en lecture seule ne peut ni modifier, ni publier, ni restaurer, ni traiter un dossier", async () => {
  assert.equal((await agit(marc.cookie, `/employee/sites/${B}/brouillon`, { rev: 0, c: { annonce: "Piraté" } })).status, 403);
  assert.equal((await agit(marc.cookie, `/employee/sites/${B}/publier`, { rev: 0 })).status, 403);
  assert.equal((await agit(marc.cookie, `/employee/sites/${B}/restaurer`, { version: 1 })).status, 403);
  assert.equal((await agit(marc.cookie, `/employee/sites/${B}/annuler`)).status, 403);
  assert.equal((await edition(marc.cookie, B)).brouillon, null, "rien n'a été écrit");
  assert.equal((await appel(`/employee/sites/${B}/brouillon`, { method: "POST", cookie: nadia.cookie, json: { rev: 0, c: {} }, entetes: { origin: "https://ailleurs.example" } })).status, 403, "un envoi venu d'un autre site est refusé");
});
await essai("M02 · un employé n'entre jamais dans la console et ne peut pas augmenter ses droits", async () => {
  const valeur = marc.cookie.split("=")[1];
  for (const c of [marc.cookie, `atlas_admin=${valeur}`, `atlas_bureau=${valeur}`]) {
    assert.ok((await appel("/admin/equipe", { cookie: c })).texte.includes('name="password"'), "la console demande son mot de passe");
    await appel(`/admin/equipe/${marc.id}`, { cookie: c, form: { nom: "Marc", d_publier: "on", d_brouillon: "on", ["s_" + A]: "on" } });
    assert.equal((await appel("/employee/etat", { cookie: `atlas_bureau=${valeur}` })).status, 401, "sa session ne vaut pas celle du propriétaire");
  }
  assert.deepEqual((await etat(marc.cookie)).moi.droits, ["voir"]); assert.deepEqual((await etat(marc.cookie)).sites.map((s) => s.id).sort(), [B, C].sort());
});
await essai("M02 · connexion : mot de passe ET code à 6 chiffres ; un code ne sert qu'une fois ; cinq erreurs bloquent", async () => {
  const bon = await codeTotp(marc.secret, marc.pas + 1);
  assert.equal((await appel("/employee/connexion", { form: { identifiant: marc.identifiant, mdp: marc.mdp, code: "000000" } })).status, 401, "bon mot de passe, mauvais code");
  assert.equal((await appel("/employee/connexion", { form: { identifiant: marc.identifiant, mdp: "pas-le-bon-mot-de-passe", code: bon } })).status, 401, "bon code, mauvais mot de passe");
  assert.equal((await appel("/employee/connexion", { form: { identifiant: marc.identifiant, mdp: marc.mdp, code: await codeTotp(marc.secret, marc.pas) } })).status, 401, "le code de l'activation ne ressert pas");
  const r = await appel("/employee/connexion", { form: { identifiant: marc.identifiant, mdp: marc.mdp, code: bon } });
  assert.equal(r.status, 303); const t = r.temoins.find((c) => c.startsWith("atlas_equipe="));
  assert.ok(/Path=\/employee;/.test(t) && /HttpOnly/.test(t) && /Secure/.test(t) && /SameSite=Strict/.test(t), t);
  assert.equal((await appel("/employee/etat", { cookie: temoin(r, "atlas_equipe") })).status, 200);
  assert.equal((await appel("/employee/connexion", { form: { identifiant: marc.identifiant, mdp: marc.mdp, code: bon } })).status, 401, "le même code, une seconde fois : refusé");
  for (let i = 0; i < 5; i++) assert.equal((await appel("/employee/connexion", { form: { identifiant: `inconnu.${N}`, mdp: "x", code: "123456" } })).status, 401);
  assert.equal((await appel("/employee/connexion", { form: { identifiant: `inconnu.${N}`, mdp: "x", code: "123456" } })).status, 429, "sixième essai : bloqué");
});
await essai("M02 · le jeton d'aperçu est lié à la personne : son site seulement, et plus rien après une révocation", async () => {
  const j = (await appel("/employee/etat", { cookie: rose.cookie })).headers["x-atlas-jeton"];
  assert.match(j, new RegExp(`^\\d{13}\\.${rose.id}g\\d+\\.`));
  assert.equal((await appel(`/employee/apercu/${A}?j=${j}`)).status, 200, "son site, sans témoin");
  assert.equal((await appel(`/employee/apercu/${B}?j=${j}`)).status, 401, "un site qui ne lui est pas assigné");
  assert.equal((await appel(`/employee/etat?j=${j}`)).status, 401);
  assert.equal((await adm(`/admin/equipe/${rose.id}/sessions`, {})).status, 303);
  assert.equal((await appel("/employee/etat", { cookie: rose.cookie })).status, 401, "session fermée par le propriétaire : refusée tout de suite");
  assert.equal((await appel(`/employee/apercu/${A}?j=${j}`)).status, 401, "son ancien jeton ne vaut plus rien");
  assert.equal((await appel("/employee", { cookie: rose.cookie })).headers.location, "/employee/connexion");
});
await essai("M02 · le jeton d'un employé ne dit rien du mot de passe de la console, et ce mot de passe ne signe aucun jeton", async () => {
  const j = (await appel("/employee/etat", { cookie: nadia.cookie })).headers["x-atlas-jeton"], [exp, qui, sig] = j.split(".");
  // Revue de sécurité (H1) : avant, la signature était un HMAC du mot de passe. Un employé pouvait alors essayer des mots de passe hors ligne.
  for (const sel of [":apercu", ":session", ""]) assert.notEqual(sig, await hmac(MDP + sel, exp + "." + qui));
  assert.ok(+exp - Date.now() <= 30 * 60e3 + 2000, "le jeton vaut 30 minutes au plus");
  const faux = `${exp}.p.${await hmac(MDP + ":apercu", exp + ".p")}`;
  assert.equal((await appel(`/employee/apercu/${C}?j=${faux}`)).status, 401, "un jeton « propriétaire » signé avec le mot de passe est refusé");
  assert.equal((await appel(`/employee/apercu/${A}?j=${j}`)).status, 200);
});
await essai("M02 · suspendre coupe l'accès ; réinitialiser efface mot de passe et double vérification", async () => {
  const luc = await employe("Luc", [], [C]), j = (await appel("/employee/etat", { cookie: luc.cookie })).headers["x-atlas-jeton"];
  assert.equal((await appel(`/employee/apercu/${C}?j=${j}`)).status, 200);
  await adm(`/admin/equipe/${luc.id}/suspendre`, {});
  assert.equal((await appel("/employee/etat", { cookie: luc.cookie })).status, 401); assert.equal((await appel(`/employee/apercu/${C}?j=${j}`)).status, 401);
  assert.equal((await appel("/employee/connexion", { form: { identifiant: luc.identifiant, mdp: luc.mdp, code: await codeTotp(luc.secret, luc.pas + 1) } })).status, 401, "suspendu, il ne peut plus se connecter");
  await adm(`/admin/equipe/${luc.id}/reactiver`, {});
  assert.equal((await appel("/employee/etat", { cookie: luc.cookie })).status, 401, "réactivé, il doit se reconnecter");
  const r = await adm(`/admin/equipe/${rose.id}/reinitialiser`, {});
  assert.match(r.texte, /Code d’activation de Rose/);
  assert.equal((await appel("/employee/connexion", { form: { identifiant: rose.identifiant, mdp: rose.mdp, code: await codeTotp(rose.secret, rose.pas + 1) } })).status, 401, "ses anciens accès ne valent plus rien");
  const h = (await adm("/admin/equipe")).texte;
  assert.ok(h.includes("Compte suspendu") && h.includes("Accès réinitialisés") && h.includes("Connexion avec double vérification"), "l'historique garde chaque action");
  assert.ok(h.includes("Connexion refusée : code à 6 chiffres incorrect"), "un essai raté sur un vrai compte est au journal");
  // Réinitialiser un compte suspendu ne lève pas la suspension.
  await adm(`/admin/equipe/${luc.id}/suspendre`, {}); await adm(`/admin/equipe/${luc.id}/reinitialiser`, {});
  assert.match((await adm(`/admin/equipe/${luc.id}`)).texte, /· Suspendu</, "réinitialisé, le compte reste suspendu");
  // Un envoi vers la console qui ne vient pas de nos pages est refusé, même avec la session du propriétaire.
  assert.equal((await appel(`/admin/equipe/${luc.id}/reactiver`, { cookie: admin, form: {}, entetes: { origin: "https://ailleurs.example" } })).status, 403);
});

let alerte;
await essai("M03 · un site jamais contrôlé le dit ; la ronde automatique le contrôle", async () => {
  assert.equal((await etat(nadia.cookie)).sites.find((s) => s.id === A).verifie, 0, "jamais vérifié : pas présenté comme en bon état");
  assert.equal((await cron(3)).status, 200);   // A, B et C viennent d'être créés : trois passages les couvrent
  const s = (await etat(nadia.cookie)).sites.find((x) => x.id === A);
  assert.ok(s.verifie > 0 && s.alertes.length === 0, "contrôlé, sans problème");
});
await essai("M03 · un bouton « Réserver » mène à la section des rendez-vous ; la section disparaît ; Atlas Monitor le détecte seul", async () => {
  const c = { libres: { libre1: { titre: "Réservez votre table", texte: "Pour les groupes, écrivez-nous.", bouton: "Réserver", lien: "#rdv" } } };
  const b = await agit(nadia.cookie, `/employee/sites/${A}/brouillon`, { rev: 0, c }); assert.equal(b.status, 200, b.texte);
  const p = (await agit(nadia.cookie, `/employee/sites/${A}/publier`, { rev: 1 })).json(); assert.equal(p.ok, true); assert.equal(p.problemes, 0, "le lien mène à une section qui existe");
  // Le propriétaire retire le formulaire de rendez-vous dans la console : la section « rdv » n'existe plus. Personne ne lance de contrôle.
  const fiche = (await adm(`/admin/sites/${A}`)).texte, m = fiche.match(/name="m" value="(\d+)"/)[1];
  assert.equal((await adm(`/admin/sites/${A}`, { m, nom: `Essai Équipe A ${N}`, metier: "Restaurant", ville: "Rimouski", telephone: "418 555-0100", services: "Soupe du jour | | 8 $\nClub sandwich | Frites | 15 $", mention: "on", form_contact: "on", statut: "apercu", theme: "bistro" })).status, 303);
  let s = (await etat(nadia.cookie)).sites.find((x) => x.id === A);
  assert.equal(s.verifie, 0, "le site a changé depuis son contrôle : il n'est plus présenté comme vérifié"); assert.equal(s.alertes.length, 0);
  await cron();
  s = (await etat(nadia.cookie)).sites.find((x) => x.id === A);
  assert.equal(s.alertes.length, 1, "la ronde automatique a créé l'alerte"); assert.equal(s.alertes[0].element, "Réserver"); assert.equal(s.alertes[0].cible, "#rdv");
  alerte = (await dossiers(nadia.cookie, A)).alertes[0];
  assert.equal(alerte.page, "Accueil"); assert.match(alerte.diagnostic, /« Réserver » mène à #rdv, une section qui n’existe pas/); assert.ok(alerte.detecte > Date.now() - 60000); assert.equal(alerte.statut, "ouverte");
  assert.equal(alerte.journal[0].qui, "Atlas Monitor"); assert.equal(alerte.journal[0].action, "detectee");
  assert.ok((await appel(`/employee/apercu/${A}`, { cookie: nadia.cookie })).texte.includes('href="#rdv"'), "le bouton fautif est bien dans la page");
  for (const action of ["creer", "resoudre", "fermer"]) assert.equal((await agit(nadia.cookie, `/employee/dossiers/alerte/${alerte.id}`, { action })).status, 400, "personne ne crée ni ne ferme une alerte à la main");
  assert.equal((await agit(marc.cookie, `/employee/dossiers/alerte/${alerte.id}`, { action: "prendre" })).status, 404, "l'alerte d'un site non assigné est invisible");
});
await essai("M04 · prise en charge, mauvaise correction : l'incident reste ouvert", async () => {
  assert.equal((await agit(nadia.cookie, `/employee/dossiers/alerte/${alerte.id}`, { action: "prendre" })).status, 200);
  let d = (await dossiers(nadia.cookie, A)).alertes[0]; assert.equal(d.statut, "prise"); assert.equal(d.responsable, "Nadia");
  const e = await edition(nadia.cookie, A); assert.ok(e.ancres.some((a) => a.id === "joindre") && !e.ancres.some((a) => a.id === "rdv"), "les destinations proposées sont les sections qui existent");
  assert.equal((await agit(nadia.cookie, `/employee/dossiers/alerte/${alerte.id}`, { action: "corriger", lien: "#reservations" })).status, 200);
  const br = (await edition(nadia.cookie, A)).brouillon; assert.equal(br.brises.length, 1, "l'aperçu du brouillon montre que le lien est encore brisé"); assert.equal(br.champs.libres.libre1.lien, "#reservations");
  assert.ok((await appel(`/employee/apercu/${A}`, { cookie: nadia.cookie })).texte.includes('href="#rdv"'), "rien n'est en ligne avant la publication");
  assert.ok((await appel(`/employee/apercu/${A}?b=1`, { cookie: nadia.cookie })).texte.includes('href="#reservations"'), "la correction se voit dans l'aperçu du brouillon");
  const p = (await agit(nadia.cookie, `/employee/sites/${A}/publier`, { rev: br.rev })).json(); assert.equal(p.ok, true); assert.equal(p.problemes, 1, "le contrôle relancé à la publication échoue encore");
  d = (await dossiers(nadia.cookie, A)).alertes; assert.equal(d.length, 1, "c'est le même incident");
  assert.equal(d[0].id, alerte.id); assert.equal(d[0].statut, "prise", "l'incident reste ouvert"); assert.equal(d[0].cible, "#reservations"); assert.match(d[0].diagnostic, /mène à #reservations/);
  assert.equal(d[0].journal.at(-1).action, "controle"); assert.match(d[0].journal.at(-1).detail, /Contrôle échoué.*après la publication de Nadia/);
});
await essai("M04 · bonne correction : le contrôle confirme, Atlas Monitor ferme l'incident", async () => {
  await agit(nadia.cookie, `/employee/dossiers/alerte/${alerte.id}`, { action: "corriger", lien: "#joindre" });
  const br = (await edition(nadia.cookie, A)).brouillon; assert.equal(br.brises.length, 0, "dans le brouillon, le lien mène à une section qui existe");
  const p = (await agit(nadia.cookie, `/employee/sites/${A}/publier`, { rev: br.rev })).json(); assert.equal(p.problemes, 0);
  const d = (await dossiers(nadia.cookie, A)).alertes.find((a) => a.id === alerte.id);
  assert.equal(d.statut, "resolue"); assert.ok(d.resolu > 0);
  const actions = d.journal.map((j) => `${j.qui}:${j.action}`);
  assert.deepEqual(actions, ["Atlas Monitor:detectee", "Nadia:prise", "Nadia:correction", "Atlas Monitor:controle", "Nadia:correction", "Atlas Monitor:resolue"], "identité, modifications et résultat de chaque contrôle sont dans l'historique");
  assert.ok(d.journal.every((j) => j.ts > Date.now() - 120000) && /Contrôle réussi/.test(d.journal.at(-1).detail));
  assert.equal((await etat(nadia.cookie)).sites.find((s) => s.id === A).alertes.length, 0);
});
await essai("M04 · restaurer l'ancienne version défectueuse rouvre l'incident", async () => {
  const v = (await appel(`/employee/sites/${A}/versions`, { cookie: nadia.cookie })).json();
  assert.match(v[0].resume, /^Publication/); assert.equal(v[0].auteur, "Nadia");
  const r = (await agit(nadia.cookie, `/employee/sites/${A}/restaurer`, { version: v[0].id })).json(); assert.equal(r.ok, true); assert.equal(r.problemes, 1, "le contrôle lancé par la restauration retrouve le problème");
  const d = (await dossiers(nadia.cookie, A)).alertes.find((a) => a.id === alerte.id);
  assert.equal(d.statut, "prise", "rouvert, toujours confié à Nadia"); assert.equal(d.journal.at(-1).action, "rouverte"); assert.match(d.journal.at(-1).detail, /après une restauration par Nadia/);
});

await essai("M05 · éditeur : une image remplacée et un prix modifié restent dans le brouillon ; la version en ligne ne change pas avant la publication", async () => {
  const photo = "bistro/d-soupe.jpg", autre = "bistro/s-salle.jpg";
  let b = await agit(nadia.cookie, `/employee/sites/${B}/brouillon`, { rev: 0, c: { photos: [photo] } }); assert.equal(b.status, 200, b.texte);
  await agit(nadia.cookie, `/employee/sites/${B}/publier`, { rev: 1 });
  const avant = (await appel(`/employee/apercu/${B}`, { cookie: nadia.cookie })).texte;
  assert.ok(avant.includes("d-soupe.jpg") && avant.includes("15 $"));
  b = await agit(nadia.cookie, `/employee/sites/${B}/brouillon`, { rev: 0, c: { photos: [autre], services: [{ n: "Soupe du jour", d: "", p: "8 $" }, { n: "Club sandwich", d: "Frites", p: "16,50 $" }] } }); assert.equal(b.json().rev, 1);
  const e = await edition(nadia.cookie, B);
  assert.deepEqual(e.brouillon.diffs.map((x) => x.champ).sort(), ["photos", "services"]); assert.equal(e.brouillon.auteur, "Nadia"); assert.equal(e.publie.services[1].p, "15 $");
  for (const largeur of ["ordinateur", "tablette", "cellulaire"]) {   // changer de format d'écran ne touche pas au brouillon : il vit sur le serveur
    const br = (await appel(`/employee/apercu/${B}?b=1&ecran=${largeur}`, { cookie: nadia.cookie })).texte;
    assert.ok(br.includes("16,50 $") && br.includes("s-salle.jpg") && !br.includes("d-soupe.jpg"), largeur);
  }
  const enLigne = (await appel(`/employee/apercu/${B}`, { cookie: nadia.cookie })).texte;
  assert.ok(enLigne.includes("15 $") && !enLigne.includes("16,50 $") && enLigne.includes("d-soupe.jpg"), "la version en ligne n'a pas changé");
  assert.ok((await appel(`/apercu/${(await etat(nadia.cookie)).sites.find((s) => s.id === B).slug}`)).texte.includes("15 $"), "le public voit toujours l'ancien prix");
  assert.equal((await etat(nadia.cookie)).sites.find((s) => s.id === B).brouillon, "Nadia", "le bureau signale le brouillon");
});
await essai("M05 · ce qui ne se modifie pas d'ici est refusé, et rien n'est écrit", async () => {
  const rev = (await edition(nadia.cookie, B)).brouillon.rev;
  for (const c of [{ surMesure: "sur-mesure/x/index.html" }, { design: {} }, { photos: ["envois/abcdefgh.jpg"] }, { photos: ["../secret.jpg"] }, { horaire: { lun: ["25:00", "09:00"] } }, { libres: { libre1: { titre: "T", texte: "x", bouton: "Aller", lien: "javascript:alert(1)" } } }, { services: "x" }, { mesure: { a: "b" } }])
    assert.equal((await agit(nadia.cookie, `/employee/sites/${B}/brouillon`, { rev, c })).status, 400, JSON.stringify(c));
  assert.equal((await edition(nadia.cookie, B)).brouillon.rev, rev);
  const r = await agit(nadia.cookie, `/employee/sites/${B}/brouillon`, { rev, c: { annonce: "  Fermé <b>lundi</b>\u0000  " } });
  assert.equal(r.status, 200); assert.ok((await appel(`/employee/apercu/${B}?b=1`, { cookie: nadia.cookie })).texte.includes("Fermé &lt;b&gt;lundi&lt;/b&gt;"), "le texte est affiché tel quel, jamais exécuté");
});
await essai("M07 · deux personnes sur le même brouillon : aucune n'écrase l'autre sans le savoir", async () => {
  const rev = (await edition(nadia.cookie, B)).brouillon.rev;
  assert.equal((await agit(proprio, `/employee/sites/${B}/brouillon`, { rev, c: { accroche: "Texte du propriétaire" } })).status, 200);
  const perdu = await agit(nadia.cookie, `/employee/sites/${B}/brouillon`, { rev, c: { accroche: "Texte de Nadia" } });
  assert.equal(perdu.status, 409); assert.match(perdu.json().raison, /Propriétaire a modifié ce brouillon/);
  assert.equal((await edition(nadia.cookie, B)).brouillon.champs.accroche, "Texte du propriétaire");
  assert.equal((await agit(nadia.cookie, `/employee/sites/${B}/publier`, { rev })).status, 409, "publier une révision dépassée est refusé");
  // Le site en ligne change pendant qu'un brouillon existe : la publication est refusée, pour ne rien écraser.
  const fiche = (await adm(`/admin/sites/${B}`)).texte, m = fiche.match(/name="m" value="(\d+)"/)[1];
  await adm(`/admin/sites/${B}`, { m, nom: `Essai Équipe B ${N}`, metier: "Restaurant", ville: "Rimouski", telephone: "418 555-0177", services: "Soupe du jour | | 8 $", mention: "on", form_contact: "on", statut: "apercu", theme: "bistro" });
  const e = await edition(nadia.cookie, B); assert.equal(e.brouillon.perime, true);
  const refus = await agit(nadia.cookie, `/employee/sites/${B}/publier`, { rev: e.brouillon.rev }); assert.equal(refus.status, 409); assert.match(refus.json().raison, /a changé depuis le début de ce brouillon/);
  assert.equal((await agit(nadia.cookie, `/employee/sites/${B}/annuler`)).status, 200); assert.equal((await edition(nadia.cookie, B)).brouillon, null);
});
await essai("M07 · brouillon, publication, comparaison, restauration ; une publication non autorisée est refusée", async () => {
  // Rose a été réinitialisée : on lui redonne un accès, avec le droit de préparer un brouillon mais pas de publier.
  const r = await adm(`/admin/equipe/${rose.id}/reinitialiser`, {}), code = r.texte.match(/letter-spacing:.08em">(\d{4}) (\d{4})</).slice(1).join("");
  const a = await appel("/employee/activer", { form: { identifiant: rose.identifiant, activation: code, mdp: rose.mdp } }), secret = deb32(a.texte.match(/class="cle">([A-Z2-7 ]+)</)[1].replace(/ /g, ""));
  rose.cookie = temoin(await appel("/employee/activer/code", { form: { identifiant: rose.identifiant, activation: code, code: await codeTotp(secret, pas()) } }), "atlas_equipe");
  await adm(`/admin/equipe/${rose.id}`, { nom: "Rose", d_brouillon: "on", ["s_" + C]: "on" });
  const b = await agit(rose.cookie, `/employee/sites/${C}/brouillon`, { rev: 0, c: { annonce: "Ouvert le lundi de Pâques", telephone: "418 555-0142" } }); assert.equal(b.status, 200, b.texte);
  const refus = await agit(rose.cookie, `/employee/sites/${C}/publier`, { rev: 1 }); assert.equal(refus.status, 403); assert.match(refus.json().refus, /Publier/);
  assert.ok(!(await appel(`/employee/apercu/${C}`, { cookie: rose.cookie })).texte.includes("lundi de Pâques"), "son brouillon n'est pas en ligne");
  assert.equal((await agit(proprio, `/employee/sites/${C}/publier`, { rev: 1 })).json().ok, true, "un compte autorisé publie le brouillon préparé par Rose");
  const v = (await appel(`/employee/sites/${C}/versions`, { cookie: rose.cookie })).json();
  assert.equal(v[0].auteur, "Propriétaire"); assert.match(v[0].resume, /Publication : Annonce, Téléphone/); assert.ok(v[0].ts > Date.now() - 60000);
  const cmp = (await appel(`/employee/sites/${C}/versions/${v[0].id}`, { cookie: rose.cookie })).json();
  assert.deepEqual(cmp.diffs.map((d) => [d.nom, d.avant, d.apres]), [["Annonce", "", "Ouvert le lundi de Pâques"], ["Téléphone", "418 555-0100", "418 555-0142"]], "avant et après, champ par champ");
  assert.ok((await appel(`/employee/apercu/${C}?v=${v[0].id}`, { cookie: rose.cookie })).texte.includes("418 555-0100"), "on peut revoir le site tel qu'il était");
  assert.equal((await agit(rose.cookie, `/employee/sites/${C}/restaurer`, { version: v[0].id })).status, 403, "restaurer demande son propre droit");
  assert.equal((await agit(proprio, `/employee/sites/${C}/restaurer`, { version: v[0].id })).json().ok, true);
  const apres = (await appel(`/employee/apercu/${C}`, { cookie: rose.cookie })).texte; assert.ok(apres.includes("418 555-0100") && !apres.includes("lundi de Pâques"));
  assert.match((await appel(`/employee/sites/${C}/versions`, { cookie: rose.cookie })).json()[0].resume, /^Restauration/);
  assert.equal((await appel(`/employee/sites/${C}/versions/999999`, { cookie: rose.cookie })).status, 404);
});
await essai("M06 · page sur mesure : un champ modifié depuis le bureau change vraiment la page, après rechargement", async () => {
  const s = (await etat(proprio)).sites.find((x) => x.slug === "ebenisterie-estran"); assert.ok(s && s.mesure, "le site sur mesure d'essai est là");
  await adm(`/admin/equipe/${nadia.id}`, { nom: "Nadia", d_brouillon: "on", d_modifier: "on", d_publier: "on", d_restaurer: "on", ["s_" + A]: "on", ["s_" + B]: "on", ["s_" + s.id]: "on" });
  const e = await edition(nadia.cookie, s.id);
  assert.deepEqual(e.mesure.map((f) => f.cle), ["accroche", "annonce", "telephone", "heures", "delai", "meubles", "photo-atelier"], "les champs modifiables viennent de la page elle-même");
  const actuel = e.publie.mesure.delai || e.mesure.find((f) => f.cle === "delai").defaut;
  const avant = (await appel(`/employee/apercu/${s.id}`, { cookie: nadia.cookie })).texte; assert.ok(avant.includes(actuel) && avant.includes('data-champ="delai"'));
  const delai = `${N} jours ouvrables`;
  const b = await agit(nadia.cookie, `/employee/sites/${s.id}/brouillon`, { rev: e.brouillon ? e.brouillon.rev : 0, c: { mesure: { delai, inconnu: "x" } } }); assert.equal(b.status, 200, b.texte);
  assert.equal((await agit(nadia.cookie, `/employee/sites/${s.id}/publier`, { rev: b.json().rev })).json().ok, true);
  const pub = (await appel(`/apercu/${s.slug}`)).texte; assert.ok(pub.includes(delai) && !pub.includes(actuel), "la page publique, rechargée, porte le changement");
  assert.ok(!pub.includes("inconnu"), "un champ que la page ne déclare pas est ignoré");
  assert.equal((await agit(nadia.cookie, `/employee/sites/${s.id}/brouillon`, { rev: 0, c: { accroche: "x" } })).status, 200, "les champs du gabarit ordinaire n'ont aucun effet sur une page sur mesure, mais ne cassent rien");
  await agit(nadia.cookie, `/employee/sites/${s.id}/annuler`);
  // Une valeur qui imite un repère du gabarit reste du texte : elle ne fait pas apparaître une seconde fois le pied de l'aperçu.
  const b2 = await agit(nadia.cookie, `/employee/sites/${s.id}/brouillon`, { rev: 0, c: { mesure: { annonce: "{{FIN}}{{SCRIPT}}<b>x</b>" } } });
  assert.equal((await agit(nadia.cookie, `/employee/sites/${s.id}/publier`, { rev: b2.json().rev })).json().ok, true);
  const piege = (await appel(`/apercu/${s.slug}`)).texte;
  assert.ok(piege.includes("{{FIN}}{{SCRIPT}}&lt;b&gt;x&lt;/b&gt;") && piege.split('class="sa-fin"').length === 2, "le repère reste du texte, le pied n'apparaît qu'une fois");
  const v0 = (await appel(`/employee/sites/${s.id}/versions`, { cookie: nadia.cookie })).json()[0];
  assert.equal((await agit(nadia.cookie, `/employee/sites/${s.id}/restaurer`, { version: v0.id })).json().ok, true);
});
await essai("M08 · relève : note, priorité, échéance, réaffectation par le propriétaire ; le deuxième employé reprend et termine", async () => {
  let d = (await dossiers(nadia.cookie, A)).alertes.find((a) => a.statut !== "resolue"); assert.equal(d.responsable, "Nadia");
  const echeance = Date.now() + 6 * 36e5;
  assert.equal((await agit(nadia.cookie, `/employee/dossiers/alerte/${d.id}`, { action: "noter", note: "Le client veut garder le bouton. Lien à renvoyer vers Nous joindre, pas vers le menu.", priorite: "haute", echeance })).status, 200);
  assert.equal((await agit(nadia.cookie, `/employee/dossiers/alerte/${d.id}`, { action: "corriger", lien: "#services" })).status, 200, "elle commence la correction, sans publier");
  assert.equal((await agit(nadia.cookie, `/employee/dossiers/alerte/${d.id}`, { action: "confier", employe: paul.id })).status, 400, "un employé ne réaffecte pas un dossier");
  assert.ok((await adm("/admin/equipe")).texte.includes(`/admin/equipe/dossiers/alerte/${d.id}`), "la console liste le dossier ouvert");
  assert.equal((await adm(`/admin/equipe/dossiers/alerte/${d.id}`, { employe: String(paul.id) })).status, 303);
  const p = await etat(paul.cookie); assert.equal(p.moi.enService, true);
  assert.equal(p.sites.find((s) => s.id === A).alertes[0].responsable, "Paul"); assert.equal(p.sites.find((s) => s.id === A).alertes[0].priorite, "haute");
  d = (await dossiers(paul.cookie, A)).alertes.find((a) => a.id === d.id);
  assert.match(d.note, /Nous joindre, pas vers le menu/); assert.equal(d.echeance, echeance); assert.equal(d.responsable, "Paul");
  const qui = d.journal.map((j) => `${j.qui}:${j.action}`);
  assert.deepEqual(qui.slice(-4), ["Atlas Monitor:rouverte", "Nadia:note", "Nadia:correction", "Propriétaire:confie"], "ce qui s'est passé et ce qui a été tenté");
  const br = (await edition(paul.cookie, A)).brouillon; assert.equal(br.auteur, "Nadia"); assert.equal(br.champs.libres.libre1.lien, "#services", "le travail commencé par Nadia est là");
  assert.equal((await agit(paul.cookie, `/employee/dossiers/alerte/${d.id}`, { action: "corriger", lien: "#joindre" })).status, 200, "il suit la note de relève");
  const fin = (await agit(paul.cookie, `/employee/sites/${A}/publier`, { rev: (await edition(paul.cookie, A)).brouillon.rev })).json(); assert.equal(fin.problemes, 0);
  d = (await dossiers(proprio, A)).alertes.find((a) => a.id === d.id);
  assert.equal(d.statut, "resolue"); assert.equal(d.responsable, "Paul"); assert.match(d.note, /Nous joindre/);
  assert.deepEqual(d.journal.slice(-2).map((j) => `${j.qui}:${j.action}`), ["Paul:correction", "Atlas Monitor:resolue"]);
  const h = (await adm("/admin/equipe")).texte; assert.ok(h.includes("Dossier confié à Paul") && h.includes("Publication : Sections libres et liens"), "le propriétaire relit tout dans l'historique");
  assert.equal((await appel(`/employee/sites/${A}/versions`, { cookie: proprio })).json()[0].auteur, "Paul");
});
await essai("revue de sécurité · échéance bornée, contrôle à la demande limité, site archivé, correction réservée à qui traite les dossiers", async () => {
  // Un lien brisé sur le site C, publié par le propriétaire : Atlas Monitor ouvre une alerte.
  const b = await agit(proprio, `/employee/sites/${C}/brouillon`, { rev: 0, c: { libres: { libre1: { titre: "Commander", texte: "Pour emporter.", bouton: "Commander", lien: "#commande" } } } });
  assert.equal((await agit(proprio, `/employee/sites/${C}/publier`, { rev: b.json().rev })).json().problemes, 1);
  let a = (await dossiers(proprio, C)).alertes.find((x) => x.statut !== "resolue");
  // L4 : préparer un brouillon ne suffit pas pour corriger un dossier. Rose (brouillon seulement, site C) est refusée.
  const refus = await agit(rose.cookie, `/employee/dossiers/alerte/${a.id}`, { action: "corriger", lien: "#joindre" });
  assert.equal(refus.status, 403); assert.match(refus.json().refus, /Traiter les dossiers/); assert.equal((await edition(proprio, C)).brouillon, null);
  // M1 : une échéance hors du calendrier est ignorée ; la page « Équipe » de la console s'affiche toujours.
  for (const echeance of [9e15, 1e300, -5, "demain"]) await agit(proprio, `/employee/dossiers/alerte/${a.id}`, { action: "noter", note: "n", echeance });
  assert.equal((await dossiers(proprio, C)).alertes.find((x) => x.id === a.id).echeance, a.echeance, "échéance inchangée");
  assert.equal((await adm("/admin/equipe")).status, 200);
  // M2 : dix « Contrôler maintenant » de suite, par un compte en lecture seule, ne font qu'un contrôle et n'ajoutent rien à l'historique.
  const avant = (await dossiers(proprio, C)).alertes.find((x) => x.id === a.id).journal.length, heures = new Set();
  for (let i = 0; i < 10; i++) { const r = await agit(marc.cookie, `/employee/sites/${C}/controler`); assert.equal(r.status, 200); heures.add(r.json().ts); assert.equal(r.json().problemes, 1); }
  assert.equal(heures.size, 1, "un seul vrai contrôle par minute"); assert.equal((await dossiers(proprio, C)).alertes.find((x) => x.id === a.id).journal.length, avant);
  // L1 : le site est archivé. Un contrôle ne ferme pas son alerte, faute de page à contrôler.
  const fiche = (await adm(`/admin/sites/${C}`)).texte, m = fiche.match(/name="m" value="(\d+)"/)[1];
  assert.equal((await adm(`/admin/sites/${C}`, { m, nom: `Essai Équipe C ${N}`, metier: "Restaurant", ville: "Rimouski", telephone: "418 555-0100", services: "Soupe du jour | | 8 $", mention: "on", form_contact: "on", statut: "archive", theme: "bistro" })).status, 303);
  const r = (await agit(proprio, `/employee/sites/${C}/controler`)).json(); assert.equal(r.horsLigne, true);
  await cron();
  a = (await dossiers(proprio, C)).alertes.find((x) => x.id === a.id); assert.notEqual(a.statut, "resolue", "l'alerte d'un site archivé reste ouverte");
});
await essai("non-régression : le propriétaire garde le bureau de M01, et la console ne perd rien", async () => {
  const p = await appel("/employee", { cookie: proprio }); assert.equal(p.status, 200); assert.ok(p.texte.includes('id="donnees"') && p.texte.includes("Gérer l’équipe"));
  assert.ok((await appel("/employee", { cookie: nadia.cookie })).texte.includes("Fermer ma session") && !(await appel("/employee", { cookie: nadia.cookie })).texte.includes("/admin"), "la page d'un employé ne mène nulle part dans la console");
  assert.ok((await adm("/admin/sites")).texte.includes(`Essai Équipe A ${N}`)); assert.ok((await adm("/admin/demandes")).texte.includes("Centre de demandes"));
  for (const id of [A, B, C]) await adm(`/admin/sites/${id}/supprimer`, {});
  for (const e of [nadia, marc, rose, paul]) await adm(`/admin/equipe/${e.id}/suspendre`, {});
});

console.log(`\n${reussis} essais de l'équipe réussis, ${rates.length} ratés${rates.length ? " : " + rates.join(" | ") : ""}`);
process.exit(rates.length ? 1 : 0);
