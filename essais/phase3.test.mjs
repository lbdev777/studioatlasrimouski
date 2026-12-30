// Essais de la phase 3 (M18 à M22), contre le vrai moteur lancé sur le poste de travail (voir essais/lancer.sh).
// Ce qui est vérifié : la demande d'aperçu d'un prospect, les dossiers (conversation, photos, accusés de lecture), les
// échéances de 48 heures et leurs attentes, les quotas, le hors forfait, les remboursements, l'isolation entre deux
// commerces, les modifications autonomes (site ordinaire et page sur mesure), l'équipe du commerçant, la mise en route
// d'un nouveau client, la console réorganisée. Aucun service extérieur n'est touché ; tous les commerces sont inventés.
import http from "node:http";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import * as D from "../worker/dossiers.js";
import { FORFAITS, REGLES, forfaitDe, quotaDe } from "../worker/forfaits.js";
import { postier, secret } from "../worker/courriel.js";
import { codeTotp } from "../worker/equipe.js";
import { heureLocale } from "../worker/studio-dossiers.js";

const MDP = readFileSync(new URL("../.dev.vars", import.meta.url), "utf8").match(/^ADMIN_PASSWORD=(.+)$/m)[1];
const N = Math.floor(Math.random() * 9000) + 1000, H = 3600e3;
let reussis = 0, dernier = null; const rates = [];
// VOIR=1 : la dernière page reçue avant un échec est gardée dans /tmp, pour comprendre sans relancer.
async function essai(nom, f) { try { await f(); reussis++; console.log("ok :", nom); } catch (e) { rates.push(nom); if (process.env.VOIR && dernier) writeFileSync(`/tmp/p3-${rates.length}.html`, `${dernier.chemin} ${dernier.status} ${dernier.lieu}\n${dernier.texte}`); console.log("ÉCHEC", nom, "\n   ", String(e && e.stack || e).split("\n").slice(0, 5).join("\n    ")); } }

// Une image d'essai : seuls ses premiers octets comptent pour le serveur (il ne se fie ni au nom ni au type annoncé).
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7)]);
const photo = (nom = "photo.jpg", corps = JPEG, type = "image/jpeg") => ({ nom, corps, type });
function multi(champs) {
  const b = "----essai" + Math.random().toString(16).slice(2), o = [];
  for (const [k, v] of champs) {
    if (v && typeof v === "object") o.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"; filename="${v.nom}"\r\nContent-Type: ${v.type}\r\n\r\n`), v.corps, Buffer.from("\r\n"));
    else o.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  }
  o.push(Buffer.from(`--${b}--\r\n`));
  return { corps: Buffer.concat(o), type: "multipart/form-data; boundary=" + b };
}
let nIp = 1;
const ipNeuve = () => `10.3.${Math.floor(nIp / 250)}.${nIp++ % 250}`;
function appel(chemin, { method, cookie = "", form, json, multiple, hote = "localhost:8787", origine, ip = "10.3.200.1" } = {}) {
  return new Promise((ok, ko) => {
    const m = multiple ? multi(multiple) : null;
    const corps = m ? m.corps : form ? new URLSearchParams(form).toString() : json !== undefined ? JSON.stringify(json) : null;
    method ??= corps === null ? "GET" : "POST";
    const h = { host: hote, "cf-connecting-ip": ip };
    if (cookie) h.cookie = cookie;
    if (method === "POST") { h.origin = origine ?? "http://" + hote; h["content-type"] = m ? m.type : form ? "application/x-www-form-urlencoded" : "application/json"; h["content-length"] = Buffer.byteLength(corps || ""); }
    const r = http.request({ host: "127.0.0.1", port: 8787, path: chemin, method, headers: h }, (res) => {
      const morceaux = []; res.on("data", (c) => morceaux.push(c));
      res.on("end", () => { const brut = Buffer.concat(morceaux), t = brut.toString("utf8"); dernier = { chemin, status: res.statusCode, lieu: res.headers.location || "", texte: t }; ok({ status: res.statusCode, headers: res.headers, texte: t, brut, lieu: res.headers.location || "", cookie: (res.headers["set-cookie"] || []).map((c) => c.split(";")[0]).join("; "), json: () => JSON.parse(t) }); });
    });
    r.on("error", ko); if (corps !== null) r.write(corps); r.end();
  });
}

// ---------- 1. règles pures ----------
await essai("forfaits : une seule source, trois forfaits et le sur mesure, objectifs internes jamais publics", async () => {
  assert.deepEqual(FORFAITS.map((f) => [f.cle, f.mois, f.creation, f.modifs]), [["essentiel", 30, 99, 2], ["professionnel", 49, 149, 3], ["signature", 79, 199, 4], ["sur-mesure", null, null, null]]);
  assert.equal(forfaitDe({ forfait: "rendez-vous" }).cle, "professionnel", "un ancien forfait est rangé dans le nouveau");
  assert.equal(quotaDe({ forfait: "signature" }), 4); assert.equal(quotaDe({ forfait: "essentiel", quota: 5 }), 5, "un quota convenu par écrit l'emporte");
  const page = (await appel("/forfaits")).texte.replace(/\u00a0|&nbsp;/g, " ");
  for (const f of FORFAITS.slice(0, 3)) assert.ok(page.includes(f.nom) && page.includes(`${f.mois} $`) && page.includes(`${f.creation} $`), f.nom);
  assert.ok(!/\b60 \$|\b120 \$|Boutique en ligne<\/h/.test(page), "les anciens forfaits ne sont plus vendus");
  assert.ok(!/minutes? par modification|10 minutes|15 minutes/.test(page), "les objectifs de temps internes ne paraissent pas");
});
await essai("échéance : niveaux, attentes et remboursement, calculés sur les moments du serveur", () => {
  const t = 1e12, d = (plus) => ({ statut: "recue", etat: "recue", genre: "simple", ts: t, complet: t, echeance: t + D.GARANTIE, attentes: 0, site_statut: "enligne", ...plus });
  assert.equal(D.GARANTIE, 48 * H);
  assert.equal(D.echeance(d(), t + 10 * H).niveau, "normal"); assert.equal(D.echeance(d(), t + 31 * H).niveau, "proche");
  assert.equal(D.echeance(d(), t + 43 * H).niveau, "critique"); assert.equal(D.echeance(d(), t + 49 * H).niveau, "depasse");
  assert.equal(D.aRembourser(d(), D.echeance(d(), t + 49 * H)), true); assert.equal(D.aRembourser(d({ site_statut: "apercu" }), D.echeance(d(), t + 49 * H)), false, "un aperçu n'a pas d'abonnement à rembourser");
  assert.equal(D.echeance(d({ genre: "hors" }), t + 99 * H).niveau, "sans", "le hors forfait n'a pas de délai garanti");
  // Une première attente posée tôt : 48 heures à la réponse. Une attente tardive : le temps restant seulement.
  assert.equal(D.echeance(d({ etat: "attente", attentes: 1, suspendu: t + 2 * H, reste: 46 * H }), t + 5 * H).ms, D.GARANTIE);
  assert.equal(D.echeance(d({ etat: "attente", attentes: 1, suspendu: t + 30 * H, reste: 18 * H }), t + 40 * H).ms, 18 * H);
  assert.equal(D.echeance(d({ etat: "attente", attentes: 2, suspendu: t + 3 * H, reste: 45 * H }), t + 5 * H).ms, 45 * H, "une deuxième attente ne redonne jamais 48 heures");
  assert.equal(D.echeance(d({ statut: "faite", regle: t + 50 * H })).niveau, "retard"); assert.equal(D.echeance(d({ statut: "faite", regle: t + 20 * H })).niveau, "regle");
  assert.equal(D.echeance(d({ statut: "refusee", regle: t + 60 * H })).niveau, "regle", "un refus justifié n'est pas un retard");
});
await essai("préproduction : aucun courriel ne peut partir, et les secrets sont séparés par usage", () => {
  const boite = { send() { throw new Error("un courriel est parti"); } };
  assert.equal(postier({ HOTE_PREPROD: "preprod.example", EMAIL: boite }), null); assert.equal(postier({ EMAIL: boite }), boite); assert.equal(postier({}), null);
  assert.equal(secret({ ADMIN_PASSWORD: "a", CLE_TOTP: "b" }, "CLE_TOTP"), "b"); assert.equal(secret({ ADMIN_PASSWORD: "a" }, "CLE_TOTP"), "a", "tant que le secret propre n'est pas posé, rien ne casse");
  assert.ok(!/"send_email"[\s\S]*"preprod"[\s\S]*"send_email"/.test(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8")), "la préproduction n'a aucune liaison d'envoi");
  assert.equal(heureLocale("2026-12-22T15:01"), Date.UTC(2026, 11, 22, 20, 1)); assert.equal(heureLocale("2026-07-01T09:00"), Date.UTC(2026, 6, 1, 13, 0)); assert.equal(heureLocale("hier"), 0);
});

// ---------- 2. la console ----------
let admin = "";
const adm = (chemin, form) => appel(chemin, { cookie: admin, form, ip: "10.3.9.1" });
await essai("console : Voix retirée, navigation réorganisée, sélecteur d'applications sans raccourci factice", async () => {
  const r = await appel("/admin/login", { form: { password: MDP }, ip: "10.3.9.1" }); assert.equal(r.status, 303); admin = r.cookie;
  const acc = (await adm("/admin")).texte, nav = acc.match(/<nav[\s\S]*?<\/nav>/)[0];
  for (const x of ["/admin/prospects", "/admin/clients", "/admin/demandes", "/admin/remboursements", "/admin/journal"]) assert.ok(nav.includes(`href="${x}"`), x);
  assert.ok(!/voix/i.test(nav) && !nav.includes('href="/admin/sites"') && !nav.includes('href="/admin/portail"'), "ni Voix, ni liste de sites, ni page Portail dans la navigation");
  for (const x of ["/admin/voix", "/admin/voix/generer", "/admin/api/voix"]) assert.ok([404, 303, 302].includes((await adm(x)).status) && !(await adm(x)).texte.includes("ElevenLabs"), x);
  assert.equal((await adm("/admin/portail")).lieu, "/admin/demandes");
  const apps = [...acc.match(/<details class="apps">[\s\S]*?<\/details>/)[0].matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(apps, ["/admin", "/admin/bureau", "/"], "trois applications qui existent, rien d'autre");
  assert.ok((await adm("/admin/bureau")).lieu.startsWith("/employee"), "Atlas Employee s'ouvre depuis la console");
  for (const a of apps) assert.ok([200, 302, 303].includes((await adm(a)).status), `le raccourci ${a} mène quelque part`);
  assert.equal((await adm("/admin/sites")).status, 200, "la liste complète des sites reste joignable, hors navigation");
});

// ---------- 3. un prospect demande son aperçu ----------
await essai("prospect : la demande d'aperçu arrive dans Prospects, avec ce qu'il a écrit, et rien n'est promis", async () => {
  const page = (await appel("/demande-apercu")).texte;
  assert.ok(page.includes('name="commerce"') && page.includes('name="secteur"') && page.includes('name="besoins"'));
  assert.ok(!/en \d+ (minutes|heures)|automatiquement|instantan/i.test(page.replace(/<script[\s\S]*?<\/script>/g, "")), "aucun délai promis, aucun aperçu « automatique »");
  const f = { sujet: "apercu", nom: `Prospect ${N}`, commerce: `Savonnerie Essai ${N}`, secteur: "Boutique", telephone: "418 555-0142", site_actuel: "aucun", reseaux: "facebook.com/savonnerie-essai", besoins: "Montrer mes savons et mes heures.", infos: "Ouvert de mai à décembre.", forfait: "professionnel", duree: "9000" };
  assert.equal((await appel("/api/contact", { form: { ...f, commerce: "" }, ip: ipNeuve() })).lieu.includes("erreur=1"), true, "sans commerce, refusée");
  const r = await appel("/api/contact", { form: f, ip: ipNeuve() }); assert.equal(r.status, 303); assert.ok(r.lieu.includes("/demande-apercu?envoye=1"));
  const pr = (await adm("/admin/prospects")).texte;
  assert.ok(pr.includes(`Savonnerie Essai ${N}`) && pr.includes("Montrer mes savons") && pr.includes("facebook.com/savonnerie-essai") && pr.includes("Boutique"), "le propriétaire voit la demande et son détail");
  const id = pr.match(new RegExp(`/admin/sites/nouveau\\?message=(\\d+)[^>]*>[^<]*</a>[\\s\\S]{0,400}`))?.[1] || pr.match(/\/admin\/sites\/nouveau\?message=(\d+)/)?.[1];
  assert.ok(id, "un bouton mène à la préparation de l'aperçu");
  const cree = (await adm(`/admin/sites/nouveau?message=${id}`)).texte;
  assert.ok(cree.includes(`Savonnerie Essai ${N}`) && cree.includes("418 555-0142"), "l'aperçu se prépare à partir de la demande, sans tout retaper");
});

// ---------- 4. deux commerces en ligne, un aperçu, une page sur mesure ----------
const champsSite = (nom, plus = {}) => ({ nom, metier: "Boulangerie", ville: "Rimouski", telephone: "418 555-0100", adresse: "100, rue de l'Exemple", services: "Pain de ménage | Blanc ou blé | 4,50 $\nCroissant | | 2,25 $", mention: "on", form_contact: "on", etape: "signe", ...plus });
async function creerSite(nom, plus) { const r = await adm("/admin/sites/nouveau", champsSite(nom, plus)); assert.equal(r.status, 303, r.texte.slice(0, 200)); return +r.lieu.match(/\/admin\/sites\/(\d+)/)[1]; }
let nTel = 10;
// Le code d'accès est émis par la console pour une adresse précise : celle du site (en ligne) ou de son aperçu.
async function entrer(site, nom, role = "proprietaire") {
  const r = await adm("/admin/portail/acces", { site_id: site, nom, telephone: `418 6${nTel++}-${N}`, role }); assert.equal(r.status, 200);
  const m = r.texte.match(/https?:\/\/([a-z0-9.:-]+?)((?:\/apercu\/[a-z0-9-]+)?\/admin)#(\d{8})/); assert.ok(m, "le code d'accès est affiché");
  const s = { id: site, hote: m[1], base: m[2], nom };
  const a = await appel(s.base + "/api/invitation", { json: { jeton: m[3] }, hote: s.hote, ip: ipNeuve() }); assert.equal(a.status, 200, a.texte.slice(0, 200));
  s.cookie = a.cookie; return s;
}
const P = (s, chemin = "", o = {}) => appel(s.base + chemin, { hote: s.hote, cookie: s.cookie, ...o });
// Un changement du commerçant : il le prépare, il voit l'aperçu, il confirme.
async function changer(s, section, o) {
  const r = await P(s, "/" + section, o);
  if (r.status !== 303 || !/\/confirmer$/.test(r.lieu)) return r;
  return P(s, "/confirmer", { form: { action: "confirmer" } });
}
const m_ = async (s, section) => (await P(s, "/" + section)).texte.match(/name="m" value="(\d+)"/)[1];
const publicDe = async (s) => (await appel(s.base === "/admin" ? "/" : s.base.replace(/\/admin$/, ""), { hote: s.hote })).texte;

const A = {}, B = {}, C = {}, M = {};
await essai("mise en place : deux clients en ligne (Essentiel), un aperçu en préparation, une page sur mesure", async () => {
  A.id = await creerSite(`Boulangerie Essai ${N}`); B.id = await creerSite(`Fleuriste Essai ${N}`, { metier: "Fleuriste" }); C.id = await creerSite(`Aperçu Essai ${N}`);
  A.hote = `boulangerie-essai-${N}.test`; B.hote = `fleuriste-essai-${N}.test`;
  assert.equal((await adm(`/admin/sites/${A.id}`, champsSite(`Boulangerie Essai ${N}`, { statut: "enligne", domaine: A.hote }))).status, 303);
  assert.equal((await adm(`/admin/sites/${B.id}`, champsSite(`Fleuriste Essai ${N}`, { metier: "Fleuriste", statut: "enligne", domaine: B.hote }))).status, 303);
  // Alice a le quota du forfait (2). Bob a un quota convenu de 9, pour essayer les échéances sans buter sur le quota.
  assert.equal((await adm(`/admin/commerces/${A.id}/forfait`, { forfait: "essentiel", quota: "" })).status, 303); assert.equal((await adm(`/admin/commerces/${B.id}/forfait`, { forfait: "essentiel", quota: "9" })).status, 303);
  Object.assign(A, await entrer(A.id, "Alice Essai")); Object.assign(B, await entrer(B.id, "Bob Essai")); Object.assign(C, await entrer(C.id, "Carl Essai"));
  assert.equal(A.base, "/admin"); assert.equal(A.hote, `boulangerie-essai-${N}.test`); assert.match(C.base, /^\/apercu\/[a-z0-9-]+\/admin$/);
  const liste = (await adm("/admin/sites")).texte, idM = liste.match(/\/admin\/sites\/(\d+)">Ouvrir<\/a>\s*<a[^>]*href="\/apercu\/ebenisterie-estran"/)?.[1];
  assert.ok(idM, "le site sur mesure d'essai est dans la base locale"); Object.assign(M, await entrer(+idM, "Maude Essai"));
});

// ---------- 5. l'accueil du portail ----------
await essai("M18 · accueil : le site d'abord, son état, le forfait, ce qui reste, les actions", async () => {
  const acc = (await P(A)).texte;
  assert.ok(acc.includes(A.hote), "l'adresse du site est en évidence");
  assert.ok(/<iframe[^>]+src="\/admin\/site\?j=/.test(acc), "le vrai site est montré, pas une image");
  const lu = acc.replace(/<[^>]+>/g, "").replace(/\u00a0|&nbsp;/g, " ");
  assert.ok(lu.includes("En ligne") && lu.includes("Essentiel") && lu.includes("30 $ par mois") && lu.includes("2 sur 2 : modifications restantes"), "état, forfait et modifications restantes");
  for (const x of ["/admin/modifier", "/admin/aide", "/admin/horaire"]) assert.ok(acc.includes(`href="${x}"`), x);
  assert.ok(!acc.includes("/client/s/") && !/workers\.dev|cloudflare/i.test(acc), "aucune adresse technique");
  const src = acc.match(/<iframe[^>]+src="([^"]+)"/)[1].replace(/&amp;/g, "&"), vue = await appel(src, { hote: A.hote });
  assert.equal(vue.status, 200); assert.ok(vue.texte.includes("Pain de ménage"));
  assert.equal((await appel("/admin/site?j=faux.faux", { hote: A.hote })).status, 401, "la vue du site ne s'ouvre pas sans son jeton");
  assert.equal((await appel(src, { hote: B.hote })).status, 401, "et le jeton d'un commerce ne vaut pas chez un autre");
  const accC = (await P(C)).texte; assert.ok(/pr[ée]paration|aperçu/i.test(accC) && accC.includes("/depart"), "un aperçu est présenté comme tel, avec sa mise en route");
});

// ---------- 6. modifications autonomes ----------
await essai("M19 · horaire spécial : aperçu, confirmation, résultat public, puis annulation par l'historique", async () => {
  const avant = await publicDe(A), m = await m_(A, "horaire");
  const f = { m, o_lun: "07:00", f_lun: "17:00", sp_du: ["2027-01-01"], sp_au: ["2027-01-02"], sp_etat: ["ferme"], sp_o: [""], sp_f: [""], sp_note: ["Jour de l'An"] };
  const form = Object.entries(f).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]]));
  const prep = await P(A, "/horaire", { form }); assert.equal(prep.status, 303); assert.equal(prep.lieu, "/admin/confirmer");
  const conf = (await P(A, "/confirmer")).texte; assert.ok(/du 1(er)? janvier au 2 janvier, fermé \(Jour de l(&#39;|')An\)/.test(conf) && conf.includes("Lundi : 7 h à 17 h"), "le changement préparé est résumé en mots simples");
  assert.equal(await publicDe(A), avant, "rien n'est en ligne avant la confirmation");
  assert.equal((await P(A, "/confirmer", { form: { action: "annuler" } })).lieu, "/admin?ok=annule"); assert.equal(await publicDe(A), avant, "annuler ne change rien");
  const r = await changer(A, "horaire", { form: [...form.filter(([k]) => k !== "m"), ["m", await m_(A, "horaire")]] }); assert.equal(r.lieu, "/admin?ok=publie");
  const apres = await publicDe(A); assert.ok(/Jour de l(&#39;|')An/.test(apres) && apres.includes("7 h"), "le site public porte l'horaire spécial");
  assert.ok((await P(A)).texte.includes("C'est en ligne") || (await P(A, "?ok=publie")).texte.includes("en ligne"), "la réussite n'est annoncée qu'après la publication réelle");
  const hist = (await P(A, "/historique")).texte, v = hist.match(/name="version" value="(\d+)"/)?.[1] || hist.match(/historique\/(\d+)/)?.[1];
  assert.ok(v, "l'historique garde l'état d'avant");
});
await essai("M19 · photos : ajoutées par le commerçant, en ligne après confirmation ; une photo retirée reste gardée", async () => {
  assert.equal((await P(A, "/photos", { multiple: [["m", await m_(A, "photos")], ["photos", photo("virus.jpg", Buffer.from("<script>alert(1)</script>"), "image/jpeg")]] })).status, 422, "un fichier qui n'est pas une image est refusé, quel que soit son nom");
  const r = await changer(A, "photos", { multiple: [["m", await m_(A, "photos")], ["photos", photo("a.jpg")], ["photos", photo("b.jpg")]] }); assert.equal(r.lieu, "/admin?ok=publie", r.texte.slice(0, 300));
  const cles = [...(await P(A, "/photos")).texte.matchAll(/name="k" value="(sites\/\d+\/[a-f0-9]+\.jpg)"/g)].map((x) => x[1]); assert.equal(cles.length, 2);
  assert.ok(cles.every((k) => k.startsWith(`sites/${A.id}/`)));
  const pub = await publicDe(A); assert.ok(pub.includes(cles[0]), "la photo est sur le site public");
  assert.equal((await appel("/img/" + cles[0], { hote: A.hote })).status, 200);
  const r2 = await changer(A, "photos", { multiple: [["m", await m_(A, "photos")], ["k", cles[0]], ["k", cles[1]], ["premiere", cles[1]], ["retirer", cles[0]]] }); assert.equal(r2.lieu, "/admin?ok=publie");
  assert.ok(!(await publicDe(A)).includes(cles[0]), "retirée du site"); assert.equal((await appel("/img/" + cles[0], { hote: A.hote })).status, 200, "mais l'ancienne image est conservée, pour pouvoir revenir en arrière");
  // L'adresse d'une photo ne s'invente pas : celle d'un autre commerce est ignorée.
  const r3 = await P(A, "/photos", { multiple: [["m", await m_(A, "photos")], ["k", `sites/${B.id}/abcdef0123456789.jpg`], ["premiere", `sites/${B.id}/abcdef0123456789.jpg`]] });
  assert.ok(r3.lieu.includes("ok=rien") && !(await publicDe(A)).includes(`sites/${B.id}/`));
});
await essai("M19 · page sur mesure : textes, liste de prix et image modifiés par le commerçant, visibles après confirmation", async () => {
  const mod = (await P(M, "/modifier")).texte; for (const x of ["horaire", "prix", "annonce", "coordonnees", "photos", "textes"]) assert.ok(mod.includes(`${M.base}/${x}"`), `tuile ${x}`);
  const avant = await publicDe(M); assert.ok(avant.includes("<li><b>Table de cuisine</b>, Érable : 1 450 $</li>") && avant.includes("<li><b>Bibliothèque</b>, Merisier : 980 $</li>"), "la liste par défaut est rendue ligne par ligne");
  const prix = (await P(M, "/prix")).texte; assert.ok(prix.includes('name="l_meubles_0"') && prix.includes('value="Table de cuisine"') && prix.includes("Essence"));
  const r = await changer(M, "prix", { multiple: [["m", await m_(M, "prix")], ["l_meubles_0", "Banc d'entrée"], ["l_meubles_1", ""], ["l_meubles_2", `${N} $`], ["l_meubles_0", "Lit <b>double</b> | piège"], ["l_meubles_1", "Frêne"], ["l_meubles_2", ""], ["l_meubles_0", ""], ["l_meubles_1", ""], ["l_meubles_2", ""]] });
  assert.ok(r.lieu.endsWith("?ok=publie"), r.lieu + r.texte.slice(0, 200));
  const apres = await publicDe(M);
  assert.ok(apres.includes(`<li><b>Banc d&#39;entrée</b> : ${N} $</li>`), "colonne vide sautée, prix posé"); assert.ok(apres.includes("<li><b>Lit &lt;b&gt;double&lt;/b&gt; piège</b>, Frêne</li>"), "une valeur ne peut ni injecter du code ni ajouter une colonne");
  assert.ok(!apres.includes("Table de cuisine"));
  const t = await changer(M, "textes", { multiple: [["m", await m_(M, "textes")], ["c_accroche", `Meubles faits main, essai ${N}.`], ["c_delai", "{{FIN}} {{champ:telephone}}"]] }); assert.ok(t.lieu.endsWith("?ok=publie"));
  const p2 = await publicDe(M); assert.ok(p2.includes(`Meubles faits main, essai ${N}.`) && p2.includes("{{FIN}} {{champ:telephone}}"), "un repère écrit par le commerçant reste du texte");
  assert.ok(!/<img src="\/img\/[^"]+" alt="L(&#39;|')atelier"/.test(p2), "sans image, la page n'en montre pas");
  const im = await changer(M, "photos", { multiple: [["m", await m_(M, "photos")], ["i_photo-atelier", photo("atelier.jpg")]] }); assert.ok(im.lieu.endsWith("?ok=publie"), im.lieu + im.texte.slice(0, 200));
  const cle = (await publicDe(M)).match(/<img src="\/img\/(sites\/\d+\/[a-f0-9]+\.jpg)\?w=960" alt="L/)?.[1]; assert.ok(cle && cle.startsWith(`sites/${M.id}/`), "l'image envoyée est sur la page");
  assert.equal((await appel("/img/" + cle)).status, 200);
  // Bob (un autre commerce) ne peut rien y écrire, et la page d'un site ordinaire n'a pas de champs sur mesure.
  assert.equal((await appel(`${M.base}/textes`, { hote: M.hote, cookie: B.cookie })).status, 404); assert.equal((await P(A, "/textes")).status, 404);
});

// ---------- 7. dossiers : conversation, photos, accusés de lecture ----------
const idDe = (lieu) => +lieu.match(/\/aide\/(\d+)/)[1];
const fiche = (id, form) => (form ? appel(`/admin/demandes/${id}`, { cookie: admin, form, ip: "10.3.9.1" }) : adm(`/admin/demandes/${id}`));
await essai("M20 · une demande avec photo : son dossier, la pièce jointe privée, l'accusé de lecture réel", async () => {
  assert.equal((await P(A, "/aide", { multiple: [["texte", "ok"]] })).status, 422, "une demande vide est refusée");
  const r = await P(A, "/aide", { multiple: [["texte", `Remplacer la photo du comptoir, essai ${N}\nLa nouvelle est jointe.`], ["photos", photo("comptoir.jpg")]] });
  assert.equal(r.status, 303); A.d1 = idDe(r.lieu); assert.equal(r.lieu, `/admin/aide/${A.d1}?ok=1`);
  let d = (await P(A, `/aide/${A.d1}`)).texte;
  assert.ok(d.includes("C'est reçu") || d.includes("Reçue")); assert.ok(d.includes("Envoyé, pas encore lu"), "tant que le studio n'a pas ouvert le dossier, rien ne dit « lu »");
  assert.ok(/<li class="avenir"><b>Consultée par Studio Atlas<\/b><\/li>/.test(d)); assert.ok(d.includes('data-echeance="'), "le compte à rebours part de l'échéance du serveur");
  const piece = d.match(new RegExp(`/admin/aide/${A.d1}/piece/(\\d+)`)); assert.ok(piece, "la photo est dans la conversation");
  const img = await P(A, `/aide/${A.d1}/piece/${piece[1]}`); assert.equal(img.status, 200); assert.equal(img.headers["content-type"], "image/jpeg"); assert.ok(img.brut.equals(JPEG));
  assert.match(img.headers["cache-control"], /private|no-store/); assert.equal(img.headers["x-content-type-options"], "nosniff");
  // Pièce jointe : ni sans connexion, ni depuis un autre commerce, ni par l'adresse publique des images.
  assert.notEqual((await appel(`/admin/aide/${A.d1}/piece/${piece[1]}`, { hote: A.hote })).status, 200);
  assert.equal((await appel(`/admin/aide/${A.d1}/piece/${piece[1]}`, { hote: B.hote, cookie: B.cookie })).status, 404);
  assert.equal((await appel(`/admin/aide/${A.d1}`, { hote: B.hote, cookie: B.cookie })).status, 404, "le dossier d'Alice n'existe pas pour Bob");
  assert.equal((await appel(`/admin/aide/${A.d1}`, { hote: A.hote, cookie: B.cookie })).status, 404);
  const cleKv = `envois/${A.id}/`; assert.equal((await appel(`/img/${cleKv}0000000000000000.jpg`)).status, 404); assert.ok(!(await publicDe(A)).includes("envois/"));
  // Côté studio : la liste la compte « non consultée », puis l'ouverture du dossier crée l'accusé de lecture.
  const liste = (await adm("/admin/demandes")).texte; assert.ok(liste.includes(`Remplacer la photo du comptoir, essai ${N}`) && liste.includes(`Boulangerie Essai ${N}`));
  const f = (await fiche(A.d1)).texte; assert.ok(f.includes("La nouvelle est jointe.") && f.includes(`/admin/demandes/${A.d1}/piece/${piece[1]}`) && f.includes("Alice Essai"));
  assert.equal((await adm(`/admin/demandes/${A.d1}/piece/${piece[1]}`)).status, 200);
  d = (await P(A, `/aide/${A.d1}`)).texte; assert.ok(/Lu le /.test(d) && /<li class="fait"><b>Consultée par Studio Atlas<\/b><span>/.test(d), "le commerçant voit que sa demande a été consultée, avec le moment");
});
await essai("M20 · précision demandée, réponse du commerçant, prise en charge, fermeture avec résultat", async () => {
  assert.ok((await fiche(A.d1, { action: "attendre", texte: "" })).texte.includes("ce qu’il vous manque"), "pas d'attente sans question écrite");
  assert.equal((await fiche(A.d1, { action: "prendre" })).status, 303);
  assert.equal((await fiche(A.d1, { action: "attendre", texte: "Voulez-vous la photo en haut de la page ou dans la galerie?" })).status, 303);
  let d = (await P(A, `/aide/${A.d1}`)).texte;
  assert.ok(d.includes("En attente de votre réponse") && d.includes("Voulez-vous la photo en haut") && d.includes("48 h à sa réponse") === false && d.includes("Votre réponse"));
  assert.ok(d.includes("Prise en charge par Studio Atlas"));
  assert.ok((await P(A)).texte.includes("attend votre réponse") || /1 (nouveau message|action attendue|réponse attendue)/.test((await P(A)).texte), "l'accueil signale l'action attendue");
  assert.ok((await fiche(A.d1)).texte.includes("Envoyé, pas encore lu") === false, "ouvert par le commerçant : le studio voit « lu »");
  const avant = Date.now();
  assert.equal((await P(A, `/aide/${A.d1}`, { multiple: [["texte", "En haut de la page, merci."], ["photos", photo("comptoir-2.jpg")]] })).status, 303);
  const f = (await fiche(A.d1)).texte; assert.ok(f.includes("En haut de la page, merci.") && f.includes("les 48 heures commencent"), "la réponse relance le dossier, et le journal le dit");
  const ech = +f.match(/data-echeance="(\d+)"/)[1]; assert.ok(Math.abs(ech - (avant + D.GARANTIE)) < 60e3, "première attente, posée tôt : 48 heures à partir de la réponse");
  assert.ok((await fiche(A.d1, { action: "faite", texte: "" })).texte.includes("Écrivez au commerçant ce qui a été fait"), "un dossier ne se ferme pas sans résultat écrit");
  assert.equal((await fiche(A.d1, { action: "faite", texte: "La photo du comptoir est en haut de votre page.", minutes: "8" })).status, 303);
  d = (await P(A, `/aide/${A.d1}`)).texte; assert.ok(d.includes("Ce qui a été fait") && d.includes("La photo du comptoir est en haut") && d.includes("Voir le résultat sur mon site") && d.includes("Ce dossier est fermé"));
  assert.ok((await fiche(A.d1)).texte.includes("8 min de travail"));
  assert.ok((await P(A, `/aide/${A.d1}`, { multiple: [["texte", "Encore une chose"]] })).texte.includes("Ce dossier est fermé"), "on n'écrit plus dans un dossier fermé");
  assert.ok((await fiche(A.d1, { action: "message", texte: "Encore" })).texte.includes("Ce dossier est fermé."));
});
await essai("M20 · une photo du commerçant entre dans le brouillon du site, jamais directement en ligne", async () => {
  const r = await P(B, "/aide", { multiple: [["texte", `Ajouter cette photo de bouquet, essai ${N}`], ["photos", photo("bouquet.jpg")]] }); B.d1 = idDe(r.lieu);
  const f = (await fiche(B.d1)).texte, pid = f.match(/name="piece" value="(\d+)"/)[1];
  const p = await fiche(B.d1, { action: "photo", piece: pid }); assert.ok(p.texte.includes("Photo ajoutée au brouillon du site"), p.texte.match(/ds-(alerte|ok)[^<]*<?[^<]*/)?.[0]);
  assert.ok(!(await publicDe(B)).includes(`sites/${B.id}/`), "rien n'est en ligne tant que le bureau n'a pas publié");
  assert.ok((await fiche(B.d1)).texte.includes("copiée dans les photos du site"), "l'historique du dossier garde l'action");
});

// ---------- 8. quotas et hors forfait ----------
await essai("M21 · quota : ce que le commerçant change lui-même ne compte pas ; au-delà du forfait, un prix et son accord", async () => {
  // Alice a une demande réglée ce mois-ci (1 sur 2). Son horaire et ses photos, changés par elle, n'ont rien consommé.
  assert.ok(/Il vous reste <b>1 modification comprise<\/b>/.test((await P(A, "/aide")).texte));
  const r2 = await P(A, "/aide", { multiple: [["texte", `Changer le prix du croissant à 2,50 $, essai ${N}`]] }); A.d2 = idDe(r2.lieu);
  const page = (await P(A, "/aide")).texte; assert.ok(page.includes("sont utilisées") && page.includes("on vous proposera un prix"), "à zéro, le portail le dit avant l'envoi");
  const r3 = await P(A, "/aide", { multiple: [["texte", `Ajouter une page pour les commandes de gâteaux, essai ${N}`]] }); A.d3 = idDe(r3.lieu);
  let d = (await P(A, `/aide/${A.d3}`)).texte; assert.ok(d.includes("Hors forfait") && d.includes("rien ne commence, et rien n'est facturé, sans votre accord"), "le commerçant est prévenu dans le dossier, pas seulement à l'envoi");
  let f = (await fiche(A.d3)).texte; assert.ok(f.includes("Hors forfait") && f.includes("2 sur 2 modifications comprises"));
  assert.ok((await fiche(A.d3, { action: "faite", texte: "C'est fait, la page est en ligne." })).texte.includes("n’a pas encore accepté le prix"), "aucun travail hors forfait sans accord");
  assert.ok((await fiche(A.d3, { action: "classer", genre: "hors", prix: "", texte: "Une page de plus." })).texte.includes("Écrivez le prix proposé"));
  assert.equal((await fiche(A.d3, { action: "classer", genre: "hors", prix: "45", texte: "Une page de commande avec son formulaire, environ 90 minutes." })).status, 303);
  d = (await P(A, `/aide/${A.d3}`)).texte; assert.ok(d.includes("Prix proposé : 45 $") && d.includes("J'accepte ce prix") && d.includes("rien n'est facturé, sans votre accord"));
  assert.equal((await appel(`/admin/aide/${A.d3}/prix`, { hote: B.hote, cookie: B.cookie, form: { reponse: "oui" } })).status, 404, "Bob ne peut pas accepter un prix à la place d'Alice");
  assert.equal((await P(A, `/aide/${A.d3}/prix`, { form: { reponse: "oui" } })).lieu, `/admin/aide/${A.d3}?ok=prix`);
  f = (await fiche(A.d3)).texte; assert.ok(f.includes("45 $ (accepté)") && f.includes("Prix de 45 $ accepté par Alice Essai"));
  assert.equal((await fiche(A.d3, { action: "faite", texte: "La page de commande est en ligne.", minutes: "85" })).status, 303);
  // Un prix refusé ferme le dossier sans frais. Une correction d'une erreur du studio ne compte pas dans le quota.
  const r4 = await P(A, "/aide", { multiple: [["texte", `Refaire tout le site en bleu, essai ${N}`]] }); A.d4 = idDe(r4.lieu);
  assert.equal((await fiche(A.d4, { action: "classer", genre: "hors", prix: "120,50", texte: "Une refonte des couleurs, environ quatre heures." })).status, 303);
  assert.equal((await P(A, `/aide/${A.d4}/prix`, { form: { reponse: "non" } })).status, 303);
  d = (await P(A, `/aide/${A.d4}`)).texte; assert.ok(d.includes("Refusée") && d.includes("rien ne sera facturé"));
  assert.equal((await fiche(A.d2, { action: "classer", genre: "correction" })).status, 303);
  assert.ok(/Il vous reste <b>1 modification comprise<\/b>/.test((await P(A, "/aide")).texte), "la correction d'une erreur du studio rend sa place au quota");
  assert.equal((await fiche(A.d2, { action: "faite", texte: "Le prix du croissant est corrigé." })).status, 303);
  const cl = (await adm("/admin/clients")).texte; assert.ok(cl.includes(`Boulangerie Essai ${N}`) && /1 sur 2|1 \/ 2/.test(cl), "le registre des quotas est visible dans Clients");
});

// ---------- 9. échéances, attentes, remboursements ----------
const local = (ts) => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Toronto", dateStyle: "short", timeStyle: "short" }).format(new Date(ts)).replace(" ", "T");
const saisir = async (site, texte, ts, canal = "texto") => { const r = await appel("/admin/demandes", { cookie: admin, ip: "10.3.9.1", multiple: [["action", "saisir"], ["site", site], ["canal", canal], ["recu", local(ts)], ["texte", texte]] }); return r; };
await essai("M21 · demande reçue par texto : inscrite à la main, l'heure de réception fait foi", async () => {
  assert.ok((await saisir(B.id, "Demande datée de demain", Date.now() + 26 * H)).texte.includes("doit être passée"), "une réception future est refusée");
  const recu = Date.now() - 20 * H, r = await saisir(B.id, `Changer le numéro de téléphone, essai ${N}`, recu); assert.equal(r.status, 303); B.d2 = +r.lieu.match(/demandes\/(\d+)/)[1];
  const f = (await fiche(B.d2)).texte; assert.ok(f.includes("Texto, inscrite par Propriétaire") && f.includes("Demande reçue par texto"));
  const ech = +f.match(/data-echeance="(\d+)"/)[1]; assert.ok(Math.abs(ech - (Math.floor(recu / 60e3) * 60e3 + D.GARANTIE)) <= 60e3, "l'échéance part de la réception, pas de l'inscription");
  const chezBob = (await P(B, "/aide")).texte; assert.ok(chezBob.includes(`Changer le numéro de téléphone, essai ${N}`), "le commerçant la retrouve dans son portail, avec les autres");
  // Une attente tardive (plus de 24 heures après la réception) ne fait que suspendre : au retour, le temps restant, pas 48 heures.
  const recu2 = Date.now() - 30 * H, r2 = await saisir(B.id, `Changer l'adresse au bas de la page, essai ${N}`, recu2, "courriel"); B.d3 = +r2.lieu.match(/demandes\/(\d+)/)[1];
  assert.equal((await fiche(B.d3, { action: "attendre", texte: "Quelle est la nouvelle adresse exacte, avec le code postal?" })).status, 303);
  let f3 = (await fiche(B.d3)).texte; assert.ok(f3.includes("le compte à rebours est suspendu") && /il restait 1[78] h/.test(f3));
  assert.ok((await fiche(B.d3, { action: "attendre", texte: "Une deuxième question pour gagner du temps?" })).texte.includes("attend déjà le commerçant"));
  await P(B, `/aide/${B.d3}`, { multiple: [["texte", "250, rue de l'Essai, G5L 0A0"]] });
  f3 = (await fiche(B.d3)).texte; const e3 = +f3.match(/data-echeance="(\d+)"/)[1];
  assert.ok(e3 - Date.now() < 18.1 * H && e3 - Date.now() > 17 * H, "le compte à rebours reprend où il s'était arrêté");
  assert.ok(f3.includes("reprend où il s'était arrêté") || f3.includes("reprend où il s&#39;était arrêté"));
});
await essai("M21 · demande expirée : rouge, impossible à mettre en attente, remboursement inscrit une seule fois par mois", async () => {
  const r = await saisir(B.id, `Corriger le prix des roses, essai ${N}`, Date.now() - 50 * H); B.d4 = +r.lieu.match(/demandes\/(\d+)/)[1];
  let f = (await fiche(B.d4)).texte; assert.ok(f.includes("ech-depasse") && f.includes("Échéance dépassée") && f.includes("Remboursement applicable"));
  assert.ok((await fiche(B.d4, { action: "attendre", texte: "Pouvez-vous préciser quel prix, s'il vous plaît?" })).texte.includes("ne peut plus être mis en attente"), "pas d'attente pour échapper au remboursement");
  const liste = (await adm("/admin/demandes")).texte, rang = (t) => liste.indexOf(t);
  assert.ok(rang(`Corriger le prix des roses, essai ${N}`) > 0 && rang(`Corriger le prix des roses, essai ${N}`) < rang(`Changer le numéro de téléphone, essai ${N}`), "l'expirée passe devant");
  assert.ok(/class="rouge"><b>[1-9]\d*<\/b>Expirées/.test(liste), "le compteur des expirées est rouge");
  assert.ok((await P(B, `/aide/${B.d4}`)).texte.includes("Votre mois est remboursable"), "le commerçant le voit aussi, sans le demander");
  let reg = (await adm("/admin/remboursements")).texte; const ligne = reg.match(new RegExp(`Fleuriste Essai ${N}[\\s\\S]*?</tr>`))[0];
  assert.ok(ligne.includes("30 $") && ligne.includes(`Dossier ${B.d4}`) && /value="a_verifier" selected/.test(ligne), "le mois (30 $) est inscrit « à vérifier »");
  // Une deuxième demande en retard le même mois : pas de deuxième remboursement.
  const r2 = await saisir(B.id, `Autre demande en retard, essai ${N}`, Date.now() - 49 * H); B.d5 = +r2.lieu.match(/demandes\/(\d+)/)[1];
  reg = (await adm("/admin/remboursements")).texte; assert.equal(reg.split(`Fleuriste Essai ${N}`).length - 1, 1);
  assert.ok((await fiche(B.d5)).texte.includes("déjà au registre"));
  // Fermée en retard : elle reste « en retard ». Le registre se règle à la main, sans aucune transaction.
  assert.equal((await fiche(B.d4, { action: "faite", texte: "Le prix des roses est corrigé." })).status, 303);
  f = (await fiche(B.d4)).texte; assert.ok(f.includes("Terminée en retard") && f.includes("après l’échéance"));
  const idR = ligne.match(/\/admin\/remboursements\/(\d+)/)[1];
  assert.equal((await adm(`/admin/remboursements/${idR}`, { statut: "credite", note: "Crédit sur le mois suivant" })).status, 303);
  assert.ok(/value="credite" selected/.test((await adm("/admin/remboursements")).texte.match(new RegExp(`Fleuriste Essai ${N}[\\s\\S]*?</tr>`))[0]));
  assert.ok((await adm("/admin/journal")).texte.includes("remboursement.credite"));
  // Un aperçu en préparation n'a pas d'abonnement : même en retard, rien à rembourser.
  const r3 = await saisir(C.id, `Demande en retard sur un aperçu, essai ${N}`, Date.now() - 60 * H); C.d1 = +r3.lieu.match(/demandes\/(\d+)/)[1];
  assert.ok(!(await fiche(C.d1)).texte.includes("Remboursement applicable")); assert.ok(!(await adm("/admin/remboursements")).texte.includes(`Aperçu Essai ${N}`));
});

await essai("console : « Aujourd'hui » met tout dans une liste, l'expirée en premier ; un aperçu archivé quitte les prospects et son lien s'éteint", async () => {
  let acc = (await adm("/admin")).texte; const rang = (x) => acc.indexOf(x);
  assert.ok(new RegExp(`href="/admin/demandes/${B.d5}" class="retard"`).test(acc) && acc.includes("en retard de"), "le dossier expiré est dans la liste, marqué en retard");
  assert.ok(rang(`/admin/demandes/${B.d5}"`) < rang(`Changer le numéro de téléphone, essai ${N}`), "le plus pressant d'abord");
  assert.ok(!acc.includes('id="live-table"') && (await adm("/admin/visites")).texte.includes('id="live-table"'), "les visites ont leur page");
  const id = await creerSite(`Archive Essai ${N}`, { etape: "envoyer", relance: "2026-01-05" }), lien = (await adm(`/admin/sites/${id}`)).texte.match(/\/apercu\/[a-z0-9-]+/)[0];
  acc = (await adm("/admin")).texte; assert.ok(acc.includes(`Relancer Archive Essai ${N}`)); assert.equal((await appel(lien)).status, 200);
  assert.equal((await adm(`/admin/sites/${id}`, champsSite(`Archive Essai ${N}`, { etape: "envoyer", relance: "2026-01-05", statut: "archive" }))).status, 303);
  for (const x of ["/admin", "/admin/prospects"]) assert.ok(!(await adm(x)).texte.includes(`Archive Essai ${N}`), `${x} : plus rien`);
  assert.equal((await appel(lien)).status, 404); assert.ok((await adm("/admin/sites")).texte.match(/Archives \(\d+\)[\s\S]*/)[0].includes(`Archive Essai ${N}`), "la fiche reste retrouvable, dans les archives");
});

// ---------- 10. l'équipe du commerçant ----------
await essai("M19 · le propriétaire du commerce gère les accès de ses employés ; un employé reste limité", async () => {
  assert.equal((await P(A, "/equipe", { form: { nom: "", telephone: "" } })).lieu, "/admin/equipe?ok=incomplet");
  const c = await P(A, "/equipe", { form: { nom: "Émile Essai", telephone: `418 558-${N}` } }); assert.equal(c.status, 200);
  const code = c.texte.match(/class="code-acces">(\d{4}) (\d{4})</).slice(1).join(""); assert.ok(c.texte.includes("ne sera plus affiché") && c.texte.includes(`${A.hote}/admin`));
  assert.ok(!(await P(A, "/equipe")).texte.includes(code.slice(0, 4) + " " + code.slice(4)), "le code n'est montré qu'une fois");
  assert.equal((await P(A, "/equipe", { form: { nom: "Émile Bis", telephone: `418 558-${N}` } })).lieu, "/admin/equipe?ok=deja");
  const e = await appel("/admin/api/invitation", { json: { jeton: code }, hote: A.hote, ip: ipNeuve() }); assert.equal(e.status, 200); const emile = { ...A, cookie: e.cookie };
  assert.equal((await appel("/admin/api/invitation", { json: { jeton: code }, hote: B.hote, ip: ipNeuve() })).status, 400, "le code ne vaut que pour ce commerce");
  for (const p of ["", "/horaire", "/annonce", "/demandes", "/modifier"]) assert.equal((await P(emile, p)).status, 200, p);
  for (const p of ["/prix", "/photos", "/aide", `/aide/${A.d1}`, "/equipe", "/historique", "/depart", "/coordonnees"]) assert.equal((await P(emile, p)).status, 404, p);
  assert.equal((await P(emile, "/equipe", { form: { nom: "Pirate", telephone: "418 559-0001" } })).status, 404, "un employé ne crée pas d'accès");
  const acc = (await P(emile)).texte; assert.ok(!acc.includes("Essentiel") && !acc.includes("/admin/aide"), "il ne voit ni le forfait ni les demandes au studio");
  const idE = (await P(A, "/equipe")).texte.match(/\/admin\/equipe\/(\d+)\/retirer/)[1];
  assert.equal((await appel(`/admin/equipe/${idE}/retirer`, { hote: B.hote, cookie: B.cookie, form: {} })).status, 404, "Bob ne retire pas l'employé d'Alice");
  assert.equal((await P(A, `/equipe/${idE}/retirer`, { form: {} })).lieu, "/admin/equipe?ok=retire");
  assert.notEqual((await P(emile, "/horaire")).status, 200, "accès retiré : sa session est fermée sur-le-champ");
  assert.ok((await adm("/admin/journal")).texte.includes("acces.retire"));
});

// ---------- 11. mise en route d'un nouveau client ----------
await essai("M22 · mise en route : le prospect fournit ses éléments, reprend plus tard, approuve ; le studio voit ce qui manque", async () => {
  let p = (await P(C, "/depart")).texte; assert.ok(p.includes("À fournir") && p.includes("Votre entreprise") && p.includes("Approuver votre aperçu"));
  assert.ok(!/payer|carte de crédit|acheter le domaine/i.test(p.replace(/Rien n'est acheté[^<]*/, "")), "aucun paiement ni achat à partir d'ici");
  let fc = (await adm(`/admin/sites/${C.id}`)).texte; assert.ok(fc.includes("Relation commerciale") && /Votre entreprise<\/td><td><span class="tag hot">Manquant/.test(fc) && fc.includes("Pas encore"), "la fiche du studio liste les éléments manquants");
  assert.ok((await P(C, "/depart", { form: { groupe: "entreprise", nom: `Aperçu Essai ${N} inc.`, responsable: "Carl Essai", courriel: "CARL@exemple.test", adresse: "", neq: "1234567890" } })).lieu.includes("ok=1#entreprise"));
  await P(C, "/depart", { form: { groupe: "domaine", choix: "veux", domaine: "", registraire: "" } });
  await P(C, "/depart", { form: { groupe: "preferences", preferences: "Des couleurs sobres. Pas de rose." } });
  assert.ok((await P(C, "/depart", { multiple: [["groupe", "logo"], ["logo", photo("logo.png", Buffer.from("pas une image"), "image/png")]] })).lieu.includes("ok=logo"), "un logo qui n'est pas une image est refusé");
  assert.ok((await P(C, "/depart", { multiple: [["groupe", "logo"], ["logo", photo("logo.jpg")]] })).lieu.includes("ok=1#logo"));
  // Il revient plus tard (une autre session du même compte) : tout est gardé.
  p = (await P(C, "/depart")).texte; assert.ok(p.includes(`value="Aperçu Essai ${N} inc."`) && p.includes('value="carl@exemple.test"') && p.includes("Pas de rose.") && /value="veux" checked/.test(p));
  await P(C, "/depart", { form: { groupe: "forfait", cle: "professionnel", frequence: "annuel" } });
  assert.ok((await P(C, "/depart", { form: { groupe: "approuver" } })).lieu.includes("ok=approuve"));
  p = (await P(C, "/depart")).texte; assert.ok(p.includes("Approuvé le") && !p.includes("J'approuve mon aperçu"));
  // Le site change ensuite : l'approbation est montrée comme à refaire.
  assert.ok((await changer(C, "annonce", { form: { m: await m_(C, "annonce"), annonce: `Ouverture bientôt, essai ${N}` } })).lieu.includes("ok=publie"));
  p = (await P(C, "/depart")).texte; assert.ok(p.includes("votre site a changé depuis") && p.includes("J'approuve mon aperçu"));
  fc = (await adm(`/admin/sites/${C.id}`)).texte; assert.ok(fc.includes("Professionnel") && fc.includes("carl@exemple.test") && /à refaire|a changé/i.test(fc), "le studio voit le forfait souhaité et l'approbation périmée");
  // Le passage à « client » prépare la fiche (contrat, facturation) ; rien d'autre ne se déclenche.
  assert.equal((await adm(`/admin/commerces/${C.id}/client`, {})).status, 303);
  const cl = (await adm("/admin/clients")).texte; assert.ok(cl.includes(`Aperçu Essai ${N}`) && cl.includes("Professionnel"));
  assert.equal((await adm(`/admin/commerces/${C.id}/client`, {})).status, 303); assert.equal((await adm("/admin/clients")).texte.split(`Aperçu Essai ${N}`).length, cl.split(`Aperçu Essai ${N}`).length, "deux clics ne créent pas deux fiches");
  assert.ok((await adm(`/admin/sites/${C.id}`)).texte.includes("Aperçu privé"), "le site reste un aperçu : la mise en ligne est une autre décision");
});

// ---------- 12. le bureau des employés ----------
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const deb32 = (s) => { let bits = ""; for (const c of s) bits += B32.indexOf(c).toString(2).padStart(5, "0"); const o = new Uint8Array(Math.floor(bits.length / 8)); for (let i = 0; i < o.length; i++) o[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2); return o; };
await essai("M20 · bureau : un employé ne voit et ne traite que les dossiers de ses sites, selon ses droits", async () => {
  const identifiant = `nora.${N}`, c = await adm("/admin/equipe/nouveau", { nom: "Nora", identifiant });
  const code = c.texte.match(/letter-spacing:.08em">(\d{4}) (\d{4})</).slice(1).join(""), id = +c.texte.match(/\/admin\/equipe\/(\d+)"/)[1];
  assert.equal((await adm(`/admin/equipe/${id}`, { nom: "Nora", d_modifier: "on", ["s_" + B.id]: "on" })).status, 303);
  const mdp = `Estran-${N}-fleuve-gris`, a = await appel("/employee/activer", { form: { identifiant, activation: code, mdp }, ip: ipNeuve() }); assert.equal(a.status, 200, a.texte.slice(0, 200));
  const cle = deb32(a.texte.match(/class="cle">([A-Z2-7 ]+)</)[1].replace(/ /g, ""));
  const fin = await appel("/employee/activer/code", { form: { identifiant, activation: code, code: await codeTotp(cle, Math.floor(Date.now() / 30000)) }, ip: ipNeuve() }); assert.equal(fin.status, 303, fin.texte.slice(0, 200));
  const nora = fin.cookie, emp = (chemin, form) => appel(chemin, { cookie: nora, form, ip: "10.3.8.1" });
  const liste = (await emp("/employee/demandes")).texte;
  assert.ok(liste.includes(`Autre demande en retard, essai ${N}`) && !liste.includes(`Boulangerie Essai ${N}`) && !liste.includes(`Aperçu Essai ${N}`), "seulement les commerces qui lui sont assignés");
  assert.equal((await emp(`/employee/demandes/${A.d1}`)).status, 404); assert.equal((await emp(`/employee/demandes/${A.d1}`, { action: "message", texte: "Bonjour" })).status, 404);
  assert.equal((await emp(`/employee/demandes/${B.d5}`)).status, 200);
  assert.equal((await emp(`/employee/demandes/${B.d5}`, { action: "prendre" })).status, 303);
  assert.equal((await emp(`/employee/demandes/${B.d5}`, { action: "message", texte: "Je regarde ça ce matin." })).status, 303);
  const chezBob = (await P(B, `/aide/${B.d5}`)).texte; assert.ok(chezBob.includes("Nora, Studio Atlas") && chezBob.includes("Prise en charge par Nora") && chezBob.includes("Je regarde ça ce matin."));
  assert.ok((await emp(`/employee/demandes/${B.d5}`)).texte.includes("Lu le "), "l'employée voit que le commerçant a lu");
  // Sans le droit « Préparer un brouillon », la photo d'un commerçant ne part pas vers le site.
  const pid = (await emp(`/employee/demandes/${B.d1}`)).texte.match(/\/piece\/(\d+)/)[1];
  assert.ok(!(await emp(`/employee/demandes/${B.d1}`)).texte.includes('value="photo"'));
  assert.ok((await emp(`/employee/demandes/${B.d1}`, { action: "photo", piece: pid })).texte.includes("Préparer un brouillon"));
  assert.equal((await appel("/employee/demandes", { cookie: nora, ip: "10.3.8.1", multiple: [["action", "saisir"], ["site", A.id], ["canal", "texto"], ["recu", local(Date.now() - H)], ["texte", "Demande pour un commerce non assigné"]] })).texte.includes("non assigné"), true);
  // Le compte en lecture seule consulte sans agir.
  assert.equal((await adm(`/admin/equipe/${id}`, { nom: "Nora", ["s_" + B.id]: "on" })).status, 303);
  assert.ok((await emp(`/employee/demandes/${B.d5}`, { action: "message", texte: "Encore moi" })).texte.includes("sans pouvoir les modifier"));
  assert.equal((await appel("/employee/demandes")).status === 200 && (await appel("/employee/demandes")).texte.includes("Demandes des commerçants"), false, "sans connexion, rien");
});

// ---------- 13. sources de données d'Atlas Live, et ce qui ne doit pas fuir ----------
await essai("Atlas Live : des compteurs seulement, derrière la console, sans donnée personnelle", async () => {
  assert.notEqual((await appel("/admin/api/atlas-live")).status === 200 && (await appel("/admin/api/atlas-live")).texte.startsWith("{"), true, "fermé sans connexion");
  const r = await adm("/admin/api/atlas-live"); assert.equal(r.status, 200); const j = r.json(), brut = r.texte;
  assert.ok(j.demandes && j.demandes.ouvertes >= 1 && "expirees" in j.demandes && "nonVues" in j.demandes);
  assert.ok(!/418[ -]?55|@|Alice|Bob Essai|Carl/.test(brut), "ni téléphone, ni courriel, ni nom de personne");
});
await essai("isolation : le portail d'un commerce ne montre rien d'un autre, par aucune adresse", async () => {
  for (const p of ["", "/aide", "/photos", "/equipe", "/historique", "/depart", "/confirmer"]) {
    assert.equal((await appel(A.base + p, { hote: A.hote, cookie: B.cookie })).status, 404, "session de Bob chez Alice : " + p);
    assert.notEqual((await appel(A.base + p, { hote: A.hote })).status === 200 && (await appel(A.base + p, { hote: A.hote })).texte.includes("Boulangerie Essai " + N + "</h1>"), true, "sans session : " + p);
  }
  assert.equal((await appel(`/client/s/${A.id}/aide/${A.d1}`, { cookie: B.cookie })).status, 404);
  assert.equal((await appel(`/admin/aide`, { hote: A.hote, cookie: B.cookie, multiple: [["texte", "Demande écrite chez Alice par Bob"]] })).status, 404);
  assert.ok(!(await adm("/admin/demandes")).texte.includes("écrite chez Alice par Bob"));
  const bob = (await P(B, "/aide")).texte; assert.ok(!bob.includes(`Boulangerie Essai ${N}`) && !bob.includes("croissant"));
});
await essai("site public : plus aucun commerce fictif, ni dans les pages, ni dans le plan du site", async () => {
  for (const p of ["/", "/notre-service", "/forfaits", "/engagements", "/a-propos", "/contact", "/demande-apercu", "/sitemap.xml"]) {
    const t = (await appel(p)).texte; assert.ok(!/Bistro du Havre|Salon Mar[ée]e|Garage Bor[ée]al|\/exemples\/|\/demo/i.test(t), p);
  }
  for (const p of ["/exemples/bistro-du-havre", "/exemples/", "/demo", "/apres-la-mise-en-ligne"]) { const r = await appel(p); assert.ok([301, 302, 308].includes(r.status) && /\/notre-service/.test(r.lieu), `${p} → ${r.status} ${r.lieu}`); }
  const acc = (await appel("/")).texte; assert.ok(acc.includes("/demande-apercu") && /30 \$/.test(acc));
  const nav = acc.match(/<nav[\s\S]*?<\/nav>/)[0]; for (const x of ["Notre service", "Forfaits", "Engagements", "À propos", "Contact"]) assert.ok(nav.includes(x), x);
  assert.ok(/Accès client/.test(acc) && !/Partenaires/.test(nav));
});

console.log(`\n${reussis} essais réussis, ${rates.length} échoués.`);
if (rates.length) { console.log("Échecs :\n - " + rates.join("\n - ")); process.exit(1); }
