// Essais du portail client, contre le vrai moteur (workerd) lancé sur le poste de travail :
//   npx wrangler dev --env preprod --port 8787      (dans un autre terminal, avec une base locale neuve)
//   node essais/portail.test.mjs
// Ce qui est vérifié : l'isolation entre commerces, les rôles, les clés d'accès (avec un appareil simulé),
// les validations, l'historique, la console, et les limites d'envoi. Aucun service extérieur n'est touché.
import http from "node:http";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto as wc } from "node:crypto";
import { SECTIONS, resumer, prixPropre, DROITS } from "../worker/portail.js";
import { derVersBrut, b64u, deb64u } from "../worker/acces.js";

const ORIGINE = "http://localhost:8787";
const MDP = readFileSync(new URL("../.dev.vars", import.meta.url), "utf8").match(/^ADMIN_PASSWORD=(.+)$/m)[1];
let reussis = 0; const rates = [];
async function essai(nom, f) { try { await f(); reussis++; } catch (e) { rates.push(nom); console.log("ÉCHEC", nom, "\n   ", String(e && e.message || e).split("\n").slice(0, 6).join("\n    ")); } }

function appel(chemin, { method = "GET", cookie = "", form, json, hote = "localhost:8787", origine = ORIGINE, ip = "10.0.0.1", brut, entetes = {}, sansLongueur = false } = {}) {
  return new Promise((ok, ko) => {
    const corps = brut !== undefined ? brut : form ? new URLSearchParams(form).toString() : json !== undefined ? JSON.stringify(json) : null;
    const h = { host: hote, "cf-connecting-ip": ip, ...entetes };
    if (cookie) h.cookie = cookie;
    if (method === "POST") { if (origine) h.origin = origine; h["content-type"] = form ? "application/x-www-form-urlencoded" : "application/json"; if (!sansLongueur) h["content-length"] = Buffer.byteLength(corps || ""); }
    const r = http.request({ host: "127.0.0.1", port: 8787, path: chemin, method, headers: h }, (res) => {
      let t = ""; res.setEncoding("utf8"); res.on("data", (c) => (t += c));
      res.on("end", () => ok({ status: res.statusCode, headers: res.headers, texte: t, cookie: (res.headers["set-cookie"] || []).map((c) => c.split(";")[0]).join("; "), json: () => JSON.parse(t) }));
    });
    r.on("error", ko); if (corps !== null) r.write(corps); r.end();
  });
}

// ---------- un appareil simulé : il fait ce que fait un téléphone avec une clé d'accès ----------
function brutVersDer(s) {
  const e = (b) => { let i = 0; while (i < 31 && b[i] === 0) i++; let v = [...b.slice(i)]; if (v[0] & 0x80) v = [0, ...v]; return [0x02, v.length, ...v]; };
  const r = e(s.slice(0, 32)), t = e(s.slice(32));
  return new Uint8Array([0x30, r.length + t.length, ...r, ...t]);
}
class Appareil {
  constructor(alg = -7) { this.alg = alg; this.compteur = 0; }
  async authData(drapeaux, avecCle) {
    const h = new Uint8Array(await wc.subtle.digest("SHA-256", new TextEncoder().encode(this.rpId)));
    const c = new Uint8Array(4); new DataView(c.buffer).setUint32(0, this.compteur);
    const o = [...h, drapeaux, ...c];
    if (avecCle) o.push(...new Uint8Array(16), this.id.length >> 8, this.id.length & 255, ...this.id, 0xa0);
    return new Uint8Array(o);
  }
  async creer(options, { origine = ORIGINE, drapeaux = 0x45 } = {}) {
    this.cles = this.alg === -7 ? await wc.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])
      : await wc.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
    this.id = wc.getRandomValues(new Uint8Array(32)); this.rpId = options.rp.id;
    const cdj = Buffer.from(JSON.stringify({ type: "webauthn.create", challenge: options.challenge, origin: origine, crossOrigin: false }));
    return { id: b64u(this.id), clientDataJSON: b64u(cdj), authenticatorData: b64u(await this.authData(drapeaux, true)), cle: b64u(await wc.subtle.exportKey("spki", this.cles.publicKey)), alg: this.alg };
  }
  async signer(options, { origine = ORIGINE, drapeaux = 0x05, type = "webauthn.get", avancer = true } = {}) {
    if (avancer) this.compteur++;
    const cdj = Buffer.from(JSON.stringify({ type, challenge: options.challenge, origin: origine, crossOrigin: false }));
    const ad = await this.authData(drapeaux, false);
    const donnees = new Uint8Array([...ad, ...new Uint8Array(await wc.subtle.digest("SHA-256", cdj))]);
    let sig = new Uint8Array(await wc.subtle.sign(this.alg === -7 ? { name: "ECDSA", hash: "SHA-256" } : { name: "RSASSA-PKCS1-v1_5" }, this.cles.privateKey, donnees));
    if (this.alg === -7) sig = brutVersDer(sig);
    return { id: b64u(this.id), clientDataJSON: b64u(cdj), authenticatorData: b64u(ad), signature: b64u(sig) };
  }
}
let nIp = 100;
// Deux caprices du moteur local, absents de Cloudflare, qui faisaient rater un essai de temps en temps :
// sa limite d'envois repart à zéro à chaque minute d'horloge, alors une série qui la mesure ne commence pas dans les 3 dernières secondes ;
const debutCalme = () => new Promise((r) => setTimeout(r, Date.now() % 6e4 > 57e3 ? 6e4 - (Date.now() % 6e4) + 50 : 0));
// et il perd parfois sa connexion interne quand un envoi de 3 Mo est refusé avant la fin : l'échange coupé (erreur, ou 5xx) est refait une seule fois.
const tenace = async (f) => { try { const r = await f(); if (r.status < 500) return r; } catch {} return f(); };
const ipNeuve = () => `10.1.${Math.floor(nIp / 250)}.${nIp++ % 250}`;      // chaque essai de connexion vient d'une « connexion » différente
async function connexionPar(appareil, opts = {}, modifier = (x) => x) {
  const ip = ipNeuve();
  const o = (await appel("/client/api/connexion/options", { method: "POST", json: {}, ip })).json();
  return appel("/client/api/connexion", { method: "POST", json: modifier(await appareil.signer(o, opts), o), ip });
}

// ---------- 1. fonctions pures ----------
await essai("prix : même écriture partout", () => {
  assert.equal(prixPropre("16.99"), "16,99 $"); assert.equal(prixPropre("16,9 $"), "16,90 $"); assert.equal(prixPropre("12"), "12 $");
  assert.equal(prixPropre("à partir de 25 $"), "à partir de 25 $"); assert.equal(prixPropre("  sur   demande "), "sur demande");
});
await essai("validation : horaire", () => {
  const fd = new FormData(); fd.set("o_lun", "09:00"); fd.set("f_lun", "17:00"); fd.set("o_mar", "09:00"); fd.set("f_mar", ""); fd.set("ferme_mer", "on"); fd.set("o_mer", "10:00"); fd.set("f_mer", "11:00"); fd.set("o_jeu", "25:00"); fd.set("f_jeu", "26:00");
  const r = SECTIONS.horaire.lire(fd, {});
  assert.deepEqual(r.champs.horaire, { lun: ["09:00", "17:00"] }); assert.equal(r.erreurs.length, 2);
});
await essai("validation : coordonnées", () => {
  const fd = new FormData(); fd.set("telephone", "418 555"); fd.set("courriel", "pas un courriel"); fd.set("codepostal", "g5l1a1"); fd.set("facebook", "https://exemple.com/pirate"); fd.set("instagram", "javascript:alert(1)");
  const r = SECTIONS.coordonnees.lire(fd, { ville: "Rimouski" });
  assert.equal(r.erreurs.length, 4); assert.equal(r.champs.codepostal, "G5L 1A1"); assert.equal(r.champs.ville, "Rimouski");
  const ok = new FormData(); ok.set("telephone", "418 555-1234 poste 12"); ok.set("facebook", "https://www.facebook.com/monresto"); ok.set("instagram", "https://instagram.com/monresto");
  assert.equal(SECTIONS.coordonnees.lire(ok, {}).erreurs.length, 0);
});
await essai("validation : menu (caractères de contrôle, lignes sans nom, limite)", () => {
  const fd = new FormData(); fd.append("n", "Burger\u0000\u0007 maison"); fd.append("p", "14.99"); fd.append("d", "  avec\tfrites  "); fd.append("n", ""); fd.append("p", "5"); fd.append("d", "");
  const r = SECTIONS.prix.lire(fd, {});
  assert.deepEqual(r.champs.services, [{ n: "Burger maison", d: "avec frites", p: "14,99 $" }]); assert.equal(r.erreurs.length, 1);
  const gros = new FormData(); for (let i = 0; i < 60; i++) { gros.append("n", "x" + i); gros.append("p", ""); gros.append("d", ""); }
  const g = SECTIONS.prix.lire(gros, {}); assert.equal(g.champs.services.length, 40); assert.equal(g.erreurs.length, 1);
});
await essai("validation : offre (date passée refusée)", () => {
  const fd = new FormData(); fd.set("promo_titre", "2 pour 1"); fd.set("promo_fin", "2020-01-01");
  assert.equal(SECTIONS.annonce.lire(fd, {}).erreurs.length, 1);
  const ok = new FormData(); ok.set("annonce", "Fermé le 25"); assert.deepEqual(SECTIONS.annonce.lire(ok, {}).champs, { annonce: "Fermé le 25", promo: null });
});
await essai("résumé d'un changement", () => {
  assert.equal(resumer("prix", { services: [{ n: "Burger", p: "14,99 $" }] }, { services: [{ n: "Burger", p: "16,99 $" }] }), "Burger : 14,99 $ → 16,99 $");
  assert.equal(resumer("horaire", { horaire: { lun: ["09:00", "17:00"] } }, { horaire: {} }), "Lundi : fermé");
  assert.equal(resumer("prix", { services: [] }, { services: [] }), "");
});
await essai("signature : conversion DER stricte", () => {
  assert.equal(derVersBrut(brutVersDer(new Uint8Array(64).fill(7))).length, 64);
  assert.throws(() => derVersBrut(new Uint8Array([0x30, 2, 2, 0])));
  assert.throws(() => derVersBrut(new Uint8Array([...brutVersDer(new Uint8Array(64).fill(200)), 0])));          // octets en trop
  assert.throws(() => deb64u("pas du base64 !"));
});
await essai("rôles : l'employé a strictement moins de droits", () => {
  assert.ok(DROITS.employe.every((d) => DROITS.proprietaire.includes(d))); assert.ok(!DROITS.employe.includes("prix") && !DROITS.employe.includes("historique"));
});

// ---------- 2. mise en place par la console ----------
let admin = "", A = {}, B = {};        // A : resto d'Alice (et de son employée Ève). B : garage de Bob.
await essai("console : connexion du propriétaire du studio", async () => {
  assert.equal((await appel("/admin/portail", { ip: "10.0.9.1" })).texte.includes("Portail client"), false, "l'admin ne s'ouvre pas sans connexion");
  const r = await appel("/admin/login", { method: "POST", form: { password: MDP }, ip: "10.0.9.1" });
  assert.equal(r.status, 303); admin = r.cookie; assert.match(admin, /atlas_admin=/);
});
const champsSite = (nom, metier, services, plus = {}) => ({ nom, metier, ville: "Rimouski", telephone: "418 555-0100", services, mention: "on", form_rdv: "on", etape: "signe", ...plus });
async function creerSite(nom, metier, services) {
  const r = await appel("/admin/sites/nouveau", { method: "POST", cookie: admin, form: champsSite(nom, metier, services), ip: "10.0.9.1" });
  assert.equal(r.status, 303); return +r.headers.location.match(/\/admin\/sites\/(\d+)/)[1];
}
let nTel = 1000;
async function inviter(site, nom, role) {
  const r = await appel("/admin/portail/acces", { method: "POST", cookie: admin, form: { site_id: site, nom, telephone: `418 556-${nTel++}`, role }, ip: "10.0.9.1" });
  assert.equal(r.status, 200); const m = lire(r.texte); assert.ok(m, "le code d'accès est affiché"); return m;
}
// Un code ne vaut qu'à l'adresse du site pour lequel il a été émis : on retient cette adresse en le lisant dans la console.
const OU = new Map();
function lire(texte) {
  const m = texte.match(/https?:\/\/([a-z0-9.:-]+?)((?:\/apercu\/[a-z0-9-]+)?\/admin)#(\d{8})/);
  if (!m) return null;
  OU.set(m[3], { hote: m[1], base: m[2] }); return m[3];
}
// Un code inconnu est essayé à la dernière adresse vue.
function accepter(jeton, ip, o = {}) {
  const ou = OU.get(jeton) || [...OU.values()].pop();
  return appel(ou.base + "/api/invitation", { method: "POST", json: { jeton }, ip, hote: ou.hote, origine: "http://" + ou.hote, ...o });
}
await essai("console : deux commerces, trois personnes", async () => {
  A.id = await creerSite("Resto Essai A", "Restaurant", "Burger | Boeuf, cheddar | 14,99 $\nPoutine | | 9 $");
  B.id = await creerSite("Garage Essai B", "Garage", "Changement d'huile | | 69 $");
  assert.notEqual(A.id, B.id);
  A.jeton = await inviter(A.id, "Alice Essai", "proprietaire"); A.jetonEve = await inviter(A.id, "Ève Essai", "employe"); B.jeton = await inviter(B.id, "Bob Essai", "proprietaire");
  const fiche = await appel(`/admin/sites/${A.id}`, { cookie: admin, ip: "10.0.9.1" });
  assert.ok(fiche.texte.includes("Alice Essai") && fiche.texte.includes("Code envoyé") && !fiche.texte.includes(A.jeton), "la fiche montre l'accès, jamais le lien");
});

// ---------- 3. invitations ----------
await essai("invitation : refusée d'un autre site (origine), puis acceptée une seule fois", async () => {
  assert.equal((await accepter(A.jeton, "10.0.1.1", { origine: "https://pirate.example" })).status, 403);
  assert.equal((await accepter(A.jeton, "10.0.1.1", { origine: null })).status, 403);
  assert.equal((await appel("/client/api/invitation", { method: "POST", json: { jeton: A.jeton }, ip: "10.0.1.1" })).status, 404, "un code ne vaut pas hors de l'adresse d'un site");
  const chezB = OU.get(B.jeton);
  assert.equal((await appel(chezB.base + "/api/invitation", { method: "POST", json: { jeton: A.jeton }, ip: "10.0.1.1", hote: chezB.hote, origine: "http://" + chezB.hote })).status, 400, "le code de A ne vaut rien à l'adresse de B");
  const r = await accepter(A.jeton, "10.0.1.1"); assert.equal(r.status, 200); A.cookie = r.cookie; assert.match(A.cookie, /^__Host-atlas_client=[A-Za-z0-9_-]{43}$/);
  assert.match(r.headers["set-cookie"][0], /HttpOnly; Secure; SameSite=Lax/);
  assert.equal((await accepter(A.jeton, "10.0.1.2")).status, 400, "un lien ne sert qu'une fois");
  assert.equal((await accepter("x".repeat(43), "10.0.1.3")).status, 400);
  B.cookie = (await accepter(B.jeton, "10.0.2.1")).cookie; A.eve = (await accepter(A.jetonEve, "10.0.3.1")).cookie;
  assert.ok(B.cookie && A.eve);
});
await essai("invitation : un nouveau lien annule l'ancien", async () => {
  const ancien = await inviter(B.id, "Carl Essai", "employe");
  const fiche = await appel(`/admin/sites/${B.id}`, { cookie: admin, ip: "10.0.9.1" });
  const id = fiche.texte.match(/Carl Essai[\s\S]*?\/admin\/portail\/comptes\/(\d+)\/lien/)[1];
  const r = await appel(`/admin/portail/comptes/${id}/lien`, { method: "POST", cookie: admin, form: {}, ip: "10.0.9.1" });
  const neuf = lire(r.texte); assert.notEqual(neuf, ancien);
  assert.equal((await accepter(ancien, "10.0.4.1")).status, 400); B.carl = { id, jeton: neuf };
});

// ---------- 4. isolation entre commerces ----------
const pagesSite = ["", "/horaire", "/coordonnees", "/prix", "/annonce", "/demandes", "/aide", "/historique", "/export"];
await essai("isolation : chaque propriétaire voit son site, et seulement le sien", async () => {
  for (const p of pagesSite) assert.equal((await appel(`/client/s/${A.id}${p}`, { cookie: A.cookie })).status, 200, "Alice " + p);
  for (const p of pagesSite) assert.equal((await appel(`/client/s/${B.id}${p}`, { cookie: A.cookie })).status, 404, "Alice chez Bob " + p);
  for (const p of pagesSite) assert.equal((await appel(`/client/s/${A.id}${p}`, { cookie: B.cookie, ip: "10.0.2.1" })).status, 404, "Bob chez Alice " + p);
  assert.equal((await appel(`/client/s/999999`, { cookie: A.cookie })).status, 404);
  const sans = await appel(`/client/s/${A.id}/prix`); assert.equal(sans.status, 303); assert.equal(sans.headers.location, "/client");
});
await essai("isolation : impossible de modifier le site d'un autre", async () => {
  const avant = (await appel(`/client/s/${B.id}/prix`, { cookie: B.cookie, ip: "10.0.2.1" })).texte;
  const m = avant.match(/name="m" value="(\d+)"/)[1];
  for (const p of ["/prix", "/horaire", "/coordonnees", "/annonce", "/aide", "/demandes/1", "/historique/1/restaurer"])
    assert.equal((await appel(`/client/s/${B.id}${p}`, { method: "POST", cookie: A.cookie, form: [["m", m], ["n", "PIRATÉ"], ["p", "0"], ["d", ""], ["annonce", "PIRATÉ"], ["texte", "PIRATÉ PIRATÉ"], ["statut", "archivee"], ["telephone", "418 555-6666"]] })).status, 404, p);
  assert.ok(!(await appel(`/apercu/${await slug(B.id)}`)).texte.includes("PIRATÉ"));
  assert.equal((await appel(`/client/s/${B.id}/prix`, { cookie: B.cookie, ip: "10.0.2.1" })).texte.match(/name="m" value="(\d+)"/)[1], m, "le site de Bob n'a pas bougé");
});
async function slug(id) { return (await appel(`/admin/sites/${id}`, { cookie: admin, ip: "10.0.9.1" })).texte.match(/\/apercu\/([a-z0-9-]+)/)[1]; }

// ---------- 5. rôles ----------
await essai("rôles : l'employée gère l'horaire, les annonces et les demandes, rien d'autre", async () => {
  for (const p of ["", "/horaire", "/annonce", "/demandes"]) assert.equal((await appel(`/client/s/${A.id}${p}`, { cookie: A.eve, ip: "10.0.3.1" })).status, 200, p);
  for (const p of ["/prix", "/coordonnees", "/historique", "/aide", "/export"]) assert.equal((await appel(`/client/s/${A.id}${p}`, { cookie: A.eve, ip: "10.0.3.1" })).status, 404, p);
  const acc = (await appel(`/client/s/${A.id}`, { cookie: A.eve, ip: "10.0.3.1" })).texte;
  assert.ok(!acc.includes(`/client/s/${A.id}/prix`) && acc.includes(`/client/s/${A.id}/horaire`));
  const m = (await appel(`/client/s/${A.id}/prix`, { cookie: A.cookie })).texte.match(/name="m" value="(\d+)"/)[1];
  assert.equal((await appel(`/client/s/${A.id}/prix`, { method: "POST", cookie: A.eve, ip: "10.0.3.1", form: [["m", m], ["n", "Burger"], ["p", "1"], ["d", ""]] })).status, 404);
});

// ---------- 6. modifier son site ----------
// Depuis la phase 3, un changement du commerçant se fait en deux temps : il le prépare (l'aperçu), puis il le confirme.
// changer() fait les deux et retourne la réponse de la confirmation ; si la préparation est refusée, c'est elle qui revient.
async function changer(chemin, opts) {
  const r = await appel(chemin, { method: "POST", ...opts });
  if (r.status !== 303 || !/\/confirmer$/.test(r.headers.location)) return r;
  return appel(r.headers.location, { method: "POST", cookie: opts.cookie, ip: opts.ip, hote: opts.hote, origine: opts.origine, form: { action: "confirmer" } });
}
const m_ = async (section, cookie = A.cookie) => (await appel(`/client/s/${A.id}/${section}`, { cookie })).texte.match(/name="m" value="(\d+)"/)[1];
await essai("prix : le changement paraît sur le site, entre dans l'historique, et s'annule", async () => {
  A.slug = await slug(A.id);
  assert.ok((await appel(`/apercu/${A.slug}`)).texte.includes("14,99 $"));
  const neuf = [["m", await m_("prix")], ["n", "Burger"], ["p", "16.99"], ["d", "Boeuf, cheddar"], ["n", "Poutine"], ["p", "9 $"], ["d", ""], ["n", ""], ["p", ""], ["d", ""]];
  // Préparé, pas confirmé : le site public n'a pas bougé, et la page de confirmation montre ce qui changera.
  let r = await appel(`/client/s/${A.id}/prix`, { method: "POST", cookie: A.cookie, form: neuf });
  assert.equal(r.status, 303); assert.equal(r.headers.location, `/client/s/${A.id}/confirmer`);
  assert.ok((await appel(`/apercu/${A.slug}`)).texte.includes("14,99 $"), "rien n'est en ligne avant la confirmation");
  const conf = (await appel(`/client/s/${A.id}/confirmer`, { cookie: A.cookie })).texte;
  assert.ok(conf.includes("14,99 $ → 16,99 $") && /<iframe src="\/client\/s\/\d+\/site\?j=[^"#]+&amp;attente=1#services"/.test(conf), "la confirmation montre le changement et l'aperçu");
  const vue = conf.match(/<iframe src="([^"#]+)/)[1].replace(/&amp;/g, "&");
  assert.ok((await appel(vue)).texte.includes("16,99 $"), "l'aperçu montre le site avec le changement, sans session (jeton)");
  assert.equal((await appel(vue.replace(/\/s\/\d+\//, `/s/${B.id}/`))).status, 401, "le jeton d'un site n'ouvre pas la vue d'un autre");
  r = await appel(`/client/s/${A.id}/confirmer`, { method: "POST", cookie: A.cookie, form: { action: "confirmer" } });
  assert.equal(r.status, 303); assert.equal(r.headers.location, `/client/s/${A.id}?ok=publie`);
  const site = (await appel(`/apercu/${A.slug}`)).texte; assert.ok(site.includes("16,99 $") && !site.includes("14,99 $"));
  const h = (await appel(`/client/s/${A.id}/historique`, { cookie: A.cookie })).texte; assert.ok(h.includes("Burger : 14,99 $ → 16,99 $"));
  const v = h.match(/historique\/(\d+)\/restaurer/)[1];
  r = await appel(`/client/s/${A.id}/historique/${v}/restaurer`, { method: "POST", cookie: A.cookie, form: {} }); assert.equal(r.headers.location, `/client/s/${A.id}?ok=retour`);
  assert.ok((await appel(`/apercu/${A.slug}`)).texte.includes("14,99 $"));
  assert.equal((await appel(`/client/s/${A.id}/historique/${v}/restaurer`, { method: "POST", cookie: B.cookie, ip: "10.0.2.1", form: {} })).status, 404, "Bob ne peut pas restaurer une version d'Alice");
  assert.equal((await appel(`/client/s/${B.id}/historique/${v}/restaurer`, { method: "POST", cookie: B.cookie, ip: "10.0.2.1", form: {} })).status, 404, "ni l'appliquer à son propre site");
});
await essai("prix : sans changement, rien n'est enregistré", async () => {
  const r = await appel(`/client/s/${A.id}/prix`, { method: "POST", cookie: A.cookie, form: [["m", await m_("prix")], ["n", "Burger"], ["p", "14,99 $"], ["d", "Boeuf, cheddar"], ["n", "Poutine"], ["p", "9 $"], ["d", ""]] });
  assert.equal(r.headers.location, `/client/s/${A.id}?ok=rien`);
});
await essai("saisie hostile : le code tapé dans un champ s'affiche comme du texte, jamais comme du code", async () => {
  const r = await changer(`/client/s/${A.id}/prix`, { cookie: A.cookie, form: [["m", await m_("prix")], ["n", `<script>alert(1)</script>`], ["p", `"><img src=x onerror=alert(1)>`], ["d", "{{BANDEAU}} ${7*7}"]] });
  assert.equal(r.status, 303);
  for (const page of [(await appel(`/apercu/${A.slug}`)).texte, (await appel(`/client/s/${A.id}/prix`, { cookie: A.cookie })).texte, (await appel(`/client/s/${A.id}/historique`, { cookie: A.cookie })).texte, (await appel(`/admin/journal`, { cookie: admin, ip: "10.0.9.1" })).texte]) {
    assert.ok(!page.includes("<script>alert(1)") && !page.includes("<img src=x"), "aucune balise injectée");
  }
  assert.ok((await appel(`/apercu/${A.slug}`)).texte.includes("&lt;script&gt;alert(1)"));
  await changer(`/client/s/${A.id}/prix`, { cookie: A.cookie, form: [["m", await m_("prix")], ["n", "Burger"], ["p", "14,99 $"], ["d", "Boeuf, cheddar"], ["n", "Poutine"], ["p", "9 $"], ["d", ""]] });
});
await essai("validations : une erreur n'enregistre rien et garde ce qui a été tapé", async () => {
  const r = await appel(`/client/s/${A.id}/coordonnees`, { method: "POST", cookie: A.cookie, form: { m: await m_("coordonnees"), telephone: "123", courriel: "alice@exemple.com", adresse: "1, rue Essai", ville: "Rimouski", codepostal: "" } });
  assert.equal(r.status, 422); assert.ok(r.texte.includes("10 chiffres") && r.texte.includes('value="alice@exemple.com"'));
  assert.ok(!(await appel(`/client/s/${A.id}/coordonnees`, { cookie: A.cookie })).texte.includes("alice@exemple.com"));
});
await essai("deux modifications en même temps : la deuxième est refusée, rien n'est écrasé", async () => {
  const vieux = await m_("annonce"), poster = (cookie, ip, annonce) => appel(`/client/s/${A.id}/annonce`, { method: "POST", cookie, ip, form: { m: vieux, annonce } });
  // Les deux préparent à partir du même état. La première confirmée passe ; la seconde est renvoyée à sa page, avec ce qu'elle avait écrit.
  assert.equal((await poster(A.cookie, undefined, "Fermé lundi")).headers.location, `/client/s/${A.id}/confirmer`);
  assert.equal((await poster(A.eve, "10.0.3.1", "Ouvert lundi")).headers.location, `/client/s/${A.id}/confirmer`);
  assert.equal((await appel(`/client/s/${A.id}/confirmer`, { method: "POST", cookie: A.cookie, form: { action: "confirmer" } })).headers.location, `/client/s/${A.id}?ok=publie`);
  const r = await appel(`/client/s/${A.id}/confirmer`, { method: "POST", cookie: A.eve, ip: "10.0.3.1", form: { action: "confirmer" } });
  assert.equal(r.headers.location, `/client/s/${A.id}/annonce?reprendre=1&conflit=1`);
  const page = (await appel(r.headers.location, { cookie: A.eve, ip: "10.0.3.1" })).texte;
  assert.ok(page.includes("a été modifié depuis") && page.includes('value="Ouvert lundi"'), "elle retrouve ce qu'elle avait écrit, avec l'avertissement");
  assert.ok((await appel(`/apercu/${A.slug}`)).texte.includes("Fermé lundi"));
  // Une page ouverte avant le changement est refusée dès la préparation.
  const tard = await poster(A.eve, "10.0.3.1", "Encore autre chose");
  assert.equal(tard.status, 422); assert.ok(tard.texte.includes("a été modifié depuis"));
  assert.equal((await appel(`/client/s/${A.id}/confirmer`, { method: "POST", cookie: A.eve, ip: "10.0.3.1", form: { action: "annuler" } })).headers.location, `/client/s/${A.id}?ok=annule`);
});
await essai("formulaire trop gros ou d'un autre site : refusé", async () => {
  assert.equal((await appel(`/client/s/${A.id}/annonce`, { method: "POST", cookie: A.cookie, form: { m: await m_("annonce"), annonce: "x".repeat(70000) } })).status, 400);
  assert.equal((await appel(`/client/s/${A.id}/annonce`, { method: "POST", cookie: A.cookie, origine: "https://pirate.example", form: { m: await m_("annonce"), annonce: "Depuis un autre site" } })).status, 403);
  assert.equal((await appel(`/client/s/${A.id}/annonce`, { method: "POST", cookie: A.cookie, origine: null, form: { m: await m_("annonce"), annonce: "Sans origine" } })).status, 403);
  assert.equal((await appel(`/client/s/${A.id}/annonce`, { method: "POST", cookie: A.cookie, origine: "null", entetes: { "sec-fetch-site": "cross-site" }, form: { m: await m_("annonce"), annonce: "Origine masquée, autre site" } })).status, 403);
  assert.ok(!(await appel(`/apercu/${A.slug}`)).texte.match(/Depuis un autre site|Sans origine|Origine masquée/));
  // Un navigateur qui masque l'origine (outil de confidentialité) reste accepté s'il atteste que la requête vient de notre page.
  assert.equal((await appel(`/client/s/${A.id}/annonce`, { method: "POST", cookie: A.cookie, origine: "null", entetes: { "sec-fetch-site": "same-origin" }, form: { m: await m_("annonce"), annonce: "Fermé lundi" } })).status, 303);
});

// ---------- 7. clés d'accès ----------
const tel = new Appareil(-7), ordi = new Appareil(-257);
await essai("clé d'accès : activation (courbe P-256 et RSA), refus d'un défi rejoué ou d'un autre site", async () => {
  assert.equal((await appel("/client/api/cle/options", { method: "POST", json: {} })).status, 401, "il faut être connecté");
  let o = (await appel("/client/api/cle/options", { method: "POST", json: {}, cookie: A.cookie })).json();
  assert.equal(o.rp.id, "localhost"); assert.equal(o.authenticatorSelection.userVerification, "required"); assert.ok(!/alice/i.test(o.user.id), "l'identifiant remis à la clé n'est pas le nom");
  const mauvais = await new Appareil().creer(o, { origine: "https://pirate.example" });
  assert.equal((await appel("/client/api/cle", { method: "POST", json: mauvais, cookie: A.cookie })).status, 400);
  o = (await appel("/client/api/cle/options", { method: "POST", json: {}, cookie: A.cookie })).json();
  const rep = await tel.creer(o);
  assert.equal((await appel("/client/api/cle", { method: "POST", json: rep, cookie: B.cookie, ip: "10.0.2.1" })).status, 400, "le défi d'Alice ne sert pas à Bob");
  o = (await appel("/client/api/cle/options", { method: "POST", json: {}, cookie: A.cookie })).json();
  const bon = await tel.creer(o);
  assert.equal((await appel("/client/api/cle", { method: "POST", json: bon, cookie: A.cookie })).status, 200);
  assert.equal((await appel("/client/api/cle", { method: "POST", json: bon, cookie: A.cookie })).status, 400, "un défi ne sert qu'une fois");
  o = (await appel("/client/api/cle/options", { method: "POST", json: {}, cookie: A.cookie })).json();
  assert.equal(o.excludeCredentials.length, 1);
  const sansVerif = await new Appareil().creer(o, { drapeaux: 0x41 });
  assert.equal((await appel("/client/api/cle", { method: "POST", json: sansVerif, cookie: A.cookie })).status, 400, "sans empreinte, visage ni NIP : refusé");
  o = (await appel("/client/api/cle/options", { method: "POST", json: {}, cookie: A.cookie })).json();
  assert.equal((await appel("/client/api/cle", { method: "POST", json: await ordi.creer(o), cookie: A.cookie })).status, 200);
});
await essai("clé d'accès : connexion réussie, sur le bon compte", async () => {
  const r = await connexionPar(tel); assert.equal(r.status, 200); A.parCle = r.cookie;
  assert.equal((await appel(`/client/s/${A.id}/prix`, { cookie: A.parCle })).status, 200);
  assert.equal((await appel(`/client/s/${B.id}/prix`, { cookie: A.parCle })).status, 404);
  assert.equal((await connexionPar(ordi)).status, 200, "clé RSA");
});
await essai("clé d'accès : toutes les tricheries sont refusées", async () => {
  assert.equal((await connexionPar(tel, { origine: "https://pirate.example" })).status, 401, "hameçonnage : mauvaise origine");
  assert.equal((await connexionPar(tel, { drapeaux: 0x01 })).status, 401, "personne non vérifiée");
  assert.equal((await connexionPar(tel, { type: "webauthn.create" })).status, 401, "mauvais type");
  assert.equal((await connexionPar(tel, {}, (x) => ({ ...x, signature: b64u(brutVersDer(wc.getRandomValues(new Uint8Array(64)).map((b) => b & 0x7f))) }))).status, 401, "signature fausse");
  assert.equal((await connexionPar(tel, {}, (x) => ({ ...x, id: b64u(wc.getRandomValues(new Uint8Array(32))) }))).status, 401, "clé inconnue");
  assert.equal((await connexionPar(tel, {}, (x) => ({ ...x, authenticatorData: x.authenticatorData.slice(0, -2) + "AA" }))).status, 401, "données modifiées après signature");
  // Rejouer une réponse déjà acceptée : le défi a été effacé.
  const ip = ipNeuve(), o = (await appel("/client/api/connexion/options", { method: "POST", json: {}, ip })).json(), rep = await tel.signer(o);
  assert.equal((await appel("/client/api/connexion", { method: "POST", json: rep, ip })).status, 200);
  assert.equal((await appel("/client/api/connexion", { method: "POST", json: rep, ip })).status, 401, "réponse rejouée");
  // Une clé copiée : son compteur n'avance pas.
  assert.equal((await connexionPar(tel, { avancer: false })).status, 401, "compteur qui stagne");
  tel.compteur -= 3; assert.equal((await connexionPar(tel)).status, 401, "compteur qui recule"); tel.compteur += 5;
  assert.equal((await connexionPar(tel)).status, 200, "la vraie clé fonctionne toujours");
  // Un défi inventé, jamais émis par le serveur.
  assert.equal((await appel("/client/api/connexion", { method: "POST", json: await tel.signer({ challenge: b64u(wc.getRandomValues(new Uint8Array(32))) }), ip: ipNeuve() })).status, 401);
  for (const corps of ["{", "[]", "null", JSON.stringify({ id: 1, clientDataJSON: "%%%", authenticatorData: {}, signature: [] })])
    assert.equal((await appel("/client/api/connexion", { method: "POST", brut: corps, ip: ipNeuve() })).status, 401, "corps illisible : " + corps);
});

// ---------- 8. demandes reçues par le site ----------
await essai("demandes : le site en ligne reçoit, le bon commerçant voit, l'autre non", async () => {
  for (const [id, nom, hote] of [[A.id, "Resto Essai A", "resto-essai-a.test"], [B.id, "Garage Essai B", "garage-essai-b.test"]]) {
    const r = await appel(`/admin/sites/${id}`, { method: "POST", cookie: admin, ip: "10.0.9.1", form: champsSite(nom, id === A.id ? "Restaurant" : "Garage", id === A.id ? "Burger | Boeuf, cheddar | 14,99 $\nPoutine | | 9 $" : "Changement d'huile | | 69 $", { statut: "enligne", domaine: hote }) });
    assert.equal(r.status, 303);
  }
  assert.equal((await appel("/", { hote: "resto-essai-a.test" })).status, 200);
  assert.equal((await appel("/client", { hote: "resto-essai-a.test" })).status, 302, "le portail ne répond pas sur le domaine d'un client");
  const entree = await appel("/admin", { hote: "resto-essai-a.test" });
  assert.equal(entree.status, 200); assert.ok(entree.texte.includes("Resto Essai A") && !entree.texte.includes("Admin Studio Atlas"), "sur le domaine d'un client, /admin est son portail, jamais la console du studio");
  const env = (hote, nom, message, ip) => appel("/api/site-demande", { method: "POST", hote, origine: "http://" + hote, ip, json: { type: "rdv", nom, telephone: "418 555-0142", moment: "Vendredi 18 h", message, duree: 9000 } });
  assert.equal((await env("resto-essai-a.test", "Client du resto", "=HYPERLINK(\"http://pirate\")", "10.0.5.1")).json().ok, true);
  assert.equal((await env("garage-essai-b.test", "Client du garage", "Mes freins grincent", "10.0.5.2")).json().ok, true);
  const a = (await appel(`/client/s/${A.id}/demandes`, { cookie: A.cookie })).texte, b = (await appel(`/client/s/${B.id}/demandes`, { cookie: B.cookie, ip: "10.0.2.1" })).texte;
  assert.ok(a.includes("Client du resto") && !a.includes("Client du garage")); assert.ok(b.includes("Client du garage") && !b.includes("Client du resto"));
  assert.ok((await appel(`/client/s/${A.id}`, { cookie: A.eve, ip: "10.0.3.1" })).texte.includes("Mes clients"));
  A.demande = a.match(/demandes\/(\d+)"/)[1]; B.demande = b.match(/demandes\/(\d+)"/)[1];
});
await essai("demandes : statut et note, seulement sur ses propres demandes", async () => {
  assert.equal((await appel(`/client/s/${A.id}/demandes/${B.demande}`, { method: "POST", cookie: A.cookie, form: { statut: "archivee", note: "piraté" } })).status, 404, "la demande du garage, visée par le numéro");
  assert.equal((await appel(`/client/s/${A.id}/demandes/${A.demande}`, { method: "POST", cookie: A.cookie, form: { statut: "inventé", note: "" } })).status, 404);
  const r = await appel(`/client/s/${A.id}/demandes/${A.demande}`, { method: "POST", cookie: A.eve, ip: "10.0.3.1", form: { statut: "contacte", note: "Rappelée à 15 h", voir: "ouvertes" } });
  assert.equal(r.status, 303);
  assert.ok((await appel(`/client/s/${A.id}/demandes`, { cookie: A.cookie })).texte.includes("Rappelée à 15 h"));
  assert.ok((await appel(`/client/s/${B.id}/demandes`, { cookie: B.cookie, ip: "10.0.2.1" })).texte.includes("Client du garage"), "la demande du garage n'a pas bougé");
});
await essai("export : seulement ses demandes, formules de tableur neutralisées", async () => {
  const r = await appel(`/client/s/${A.id}/export`, { cookie: A.cookie });
  assert.match(r.headers["content-type"], /text\/csv/); assert.ok(r.texte.includes("Client du resto") && !r.texte.includes("Client du garage"));
  assert.ok(r.texte.includes(`"'=HYPERLINK`), "la cellule qui commence par = est neutralisée");
});

// ---------- 9. changements demandés au studio ----------
await essai("changement demandé : un dossier au centre de demandes, avec son échéance, puis le résultat visible par le client", async () => {
  let r = await appel(`/client/s/${A.id}/aide`, { method: "POST", cookie: A.cookie, form: { texte: "Ajouter une photo de la terrasse" } });
  const id = r.headers.location.match(/^\/client\/s\/\d+\/aide\/(\d+)\?ok=1$/)[1], fiche = `/admin/demandes/${id}`, adm = { cookie: admin, ip: "10.0.9.1" };
  const c = (await appel("/admin/demandes", adm)).texte;
  assert.ok(c.includes("Ajouter une photo de la terrasse") && c.includes("Resto Essai A") && /data-echeance="\d{13}"/.test(c) && c.includes("Non consultée"));
  assert.ok(!(await appel(`/client/s/${A.id}/aide/${id}`, { cookie: A.cookie })).texte.includes('class="fait"><b>Consultée'), "pas consultée tant que le studio n'a pas ouvert le dossier");
  assert.equal((await appel(fiche, adm)).status, 200);
  assert.ok((await appel(`/client/s/${A.id}/aide/${id}`, { cookie: A.cookie })).texte.match(/class="fait"><b>Consultée par Studio Atlas[\s\S]*Lu le /), "l'ouverture par le studio fait l'accusé de lecture");
  // Un dossier ne se ferme pas sans un mot pour le commerçant.
  r = await appel(fiche, { method: "POST", ...adm, form: { action: "faite", texte: "" } });
  assert.ok(r.status === 200 && r.texte.includes("Écrivez au commerçant ce qui a été fait"));
  assert.equal((await appel(fiche, { method: "POST", ...adm, form: { action: "faite", texte: "C'est en ligne, regardez votre galerie.", minutes: "8" } })).status, 303);
  const vu = (await appel(`/client/s/${A.id}/aide/${id}`, { cookie: A.cookie })).texte; assert.ok(vu.includes("C&#39;est en ligne, regardez votre galerie.") && vu.includes("Ce qui a été fait") && vu.includes("Terminée"));
  assert.equal((await appel(`/client/s/${B.id}/aide/${id}`, { cookie: B.cookie, ip: "10.0.2.1" })).status, 404, "le dossier d'un autre commerce n'existe pas pour Bob");
  assert.ok(!(await appel(`/client/s/${B.id}/aide`, { cookie: B.cookie, ip: "10.0.2.1" })).texte.includes("terrasse"));
});

// ---------- 10. révocation ----------
await essai("compte : fermer un autre appareil, retirer une clé", async () => {
  const c = (await appel("/client/compte", { cookie: A.cookie })).texte; assert.ok(c.includes("(celui-ci)"));
  const autre = c.match(/action="\/client\/compte\/appareil"><input type="hidden" name="id" value="([A-Za-z0-9_-]{43})"/)[1];
  assert.equal((await appel("/client/compte/appareil", { method: "POST", cookie: B.cookie, ip: "10.0.2.1", form: { id: autre } })).status, 303, "Bob vise la session d'Alice…");
  assert.equal((await appel(`/client/s/${A.id}`, { cookie: A.parCle })).status, 200, "…et rien ne se ferme");
  assert.equal((await appel("/client/compte/appareil", { method: "POST", cookie: A.cookie, form: { id: autre } })).status, 303);
  assert.ok(!(await appel("/client/compte", { cookie: A.cookie })).texte.includes(autre));
});
await essai("console : couper les accès ferme tout, tout de suite", async () => {
  const fiche = (await appel(`/admin/sites/${A.id}`, { cookie: admin, ip: "10.0.9.1" })).texte;
  const alice = fiche.match(/Alice Essai[\s\S]*?\/admin\/portail\/comptes\/(\d+)\/lien/)[1];
  assert.equal((await appel(`/admin/portail/comptes/${alice}/couper`, { method: "POST", cookie: admin, ip: "10.0.9.1", form: {} })).status, 303);
  assert.equal((await appel(`/client/s/${A.id}`, { cookie: A.cookie })).status, 303, "la session d'Alice est fermée");
  assert.equal((await connexionPar(tel)).status, 401, "sa clé d'accès est retirée");
  assert.equal((await appel(`/client/s/${A.id}`, { cookie: A.eve, ip: "10.0.3.1" })).status, 200, "Ève n'est pas touchée");
  // Désactiver : même un lien neuf ne fonctionne plus.
  const jeton = lire((await appel(`/admin/portail/comptes/${B.carl.id}/lien`, { method: "POST", cookie: admin, ip: "10.0.9.1", form: {} })).texte);
  assert.equal((await appel(`/admin/portail/comptes/${B.carl.id}/desactiver`, { method: "POST", cookie: admin, ip: "10.0.9.1", form: {} })).status, 303);
  assert.equal((await accepter(jeton, "10.0.4.2")).status, 400);
  // Retirer Ève du site : sa session ne lui ouvre plus rien.
  const eve = fiche.match(/Ève Essai[\s\S]*?\/admin\/portail\/comptes\/(\d+)\/lien/)[1];
  assert.equal((await appel(`/admin/portail/acces/${eve}/${A.id}/retirer`, { method: "POST", cookie: admin, ip: "10.0.9.1", form: {} })).status, 303);
  assert.equal((await appel(`/client/s/${A.id}`, { cookie: A.eve, ip: "10.0.3.1" })).status, 303);
});
await essai("console : fermée sans connexion", async () => {
  for (const p of ["/admin/portail", `/admin/portail/comptes/1/lien`, "/admin/portail/acces"]) {
    const r = await appel(p, { method: p === "/admin/portail" ? "GET" : "POST", form: { site_id: A.id, nom: "Intrus", role: "proprietaire" }, ip: "10.0.9.2" });
    assert.ok(!r.texte.includes("/admin#") && !r.texte.includes("Journal"), p);
  }
});
await essai("journal : les actions importantes y sont, sans renseignement sur les clients des commerçants", async () => {
  const j = (await appel("/admin/journal", { cookie: admin, ip: "10.0.9.1" })).texte;
  for (const a of ["invitation.acceptee", "connexion.echec", "site.prix", "cle.ajoutee", "demande.statut", "compte.couper", "acces.cree", "changement.demande"]) assert.ok(j.includes(a), a);
  assert.ok(!j.includes("418 555-0142") && !j.includes("Client du resto"));
});

// ---------- 11. en-têtes et limites ----------
await essai("en-têtes : pages du portail jamais gardées en cache, jamais dans un cadre, scripts de chez nous seulement", async () => {
  const r = await appel(`/client/s/${B.id}`, { cookie: B.cookie, ip: "10.0.2.1" });
  assert.equal(r.headers["cache-control"], "no-store"); assert.equal(r.headers["x-frame-options"], "DENY"); assert.equal(r.headers["referrer-policy"], "same-origin");
  assert.match(r.headers["content-security-policy"], /default-src 'none'; script-src 'self'; style-src 'self'/);
  assert.ok(!/<script(?![^>]*src=)/.test(r.texte) && !/ style="/.test(r.texte) && !/ on[a-z]+="/.test(r.texte), "aucun script ni style écrit dans la page");
});
await essai("limite : pas plus de 5 essais de lien par minute par connexion", async () => {
  await debutCalme();
  const codes = []; for (let i = 0; i < 7; i++) codes.push((await accepter("y".repeat(43), "10.0.7.7")).status);
  assert.deepEqual(codes, [400, 400, 400, 400, 400, 429, 429]);
  assert.equal((await accepter("y".repeat(43), "10.0.7.8")).status, 400, "une autre connexion n'est pas bloquée");
});


// ---------- 12. ce que la revue indépendante a trouvé (un essai par correctif) ----------
const C = {}, pause = (ms) => new Promise((r) => setTimeout(r, ms));
const idCompte = async (site, nom) => (await appel(`/admin/sites/${site}`, { cookie: admin, ip: "10.0.9.1" })).texte.match(new RegExp(nom + "[\\s\\S]*?/admin/portail/comptes/(\\d+)/lien"))?.[1];
async function entrer(site, nom, role = "proprietaire") { const r = await accepter(await inviter(site, nom, role), ipNeuve()); assert.equal(r.status, 200); return r.cookie; }
async function activer(cookie, appareil = new Appareil()) {
  const o = (await appel("/client/api/cle/options", { method: "POST", json: {}, cookie })).json();
  assert.equal((await appel("/client/api/cle", { method: "POST", json: await appareil.creer(o), cookie })).status, 200); return appareil;
}
const admPost = (chemin, form = {}) => appel(chemin, { method: "POST", cookie: admin, ip: "10.0.9.1", form });

await essai("coupure : une connexion partie au même instant ne survit pas, et un compte réactivé ne retrouve rien", async () => {
  C.id = await creerSite("Commerce Essai C", "Boutique", "Soupe | du jour | 6 $\nSoupe | de la semaine | 7 $\nPain | | 4 $");
  for (let t = 0; t < 4; t++) {
    const nom = "Cible " + t, cookie = await entrer(C.id, nom), cle = await activer(cookie), id = await idCompte(C.id, nom);
    const reps = [];
    for (let i = 0; i < 6; i++) { const o = (await appel("/client/api/connexion/options", { method: "POST", json: {}, ip: ipNeuve() })).json(); reps.push(await cle.signer(o, { avancer: false })); }
    const envois = reps.map((rep, i) => pause(i * 0.4).then(() => appel("/client/api/connexion", { method: "POST", json: rep, ip: ipNeuve() })));
    const coupe = pause(1).then(() => admPost(`/admin/portail/comptes/${id}/${t % 2 ? "desactiver" : "couper"}`));
    const rs = await Promise.all(envois); assert.equal((await coupe).status, 303);
    if (t % 2) assert.equal((await admPost(`/admin/portail/comptes/${id}/reactiver`)).status, 303);
    await pause(30);
    for (const r of [...rs.filter((x) => x.status === 200), { cookie }]) assert.equal((await appel(`/client/s/${C.id}`, { cookie: r.cookie })).status, 303, "aucune session d'avant la coupure ne vit encore");
    assert.equal((await connexionPar(cle, { avancer: false })).status, 401, "la clé d'avant la coupure ne vaut plus rien");
  }
});
await essai("limite : une barre oblique à la fin de l'adresse ne contourne rien", async () => {
  await debutCalme();
  const codes = []; for (let i = 0; i < 7; i++) codes.push((await appel("/client/api/invitation/", { method: "POST", json: { jeton: "z".repeat(43) }, ip: "10.0.7.9" })).status);
  assert.deepEqual(codes, [404, 404, 404, 404, 404, 429, 429]);
  const avant = (await appel("/admin/journal", { cookie: admin, ip: "10.0.9.1" })).texte;
  assert.ok(!avant.includes("invitation.refusee"), "un refus anonyme ne remplit pas le journal");
});
await essai("envoi sans longueur annoncée : plafonné s'il est gros, traité s'il est normal", async () => {
  C.cookie = await entrer(C.id, "Dana Essai");
  const m = (await appel(`/client/s/${C.id}/annonce`, { cookie: C.cookie })).texte.match(/name="m" value="(\d+)"/)[1];
  assert.equal((await tenace(() => appel(`/client/s/${C.id}/annonce`, { method: "POST", cookie: C.cookie, sansLongueur: true, form: { m, annonce: "x".repeat(3e6) } }))).status, 400);
  assert.equal((await tenace(() => appel("/client/api/invitation", { method: "POST", sansLongueur: true, brut: "x".repeat(3e6), ip: ipNeuve() }))).status, 413);
  assert.equal((await tenace(() => changer(`/client/s/${C.id}/annonce`, { cookie: C.cookie, sansLongueur: true, form: { m, annonce: "Ouvert le dimanche" } }))).headers.location, `/client/s/${C.id}?ok=publie`);
  assert.ok((await appel(`/apercu/${await slug(C.id)}`)).texte.includes("Ouvert le dimanche"));
});
await essai("nouveau lien : la console et la personne sont prévenues qu'un appareil est déjà connecté", async () => {
  const id = await idCompte(C.id, "Dana Essai");
  assert.ok((await appel(`/admin/sites/${C.id}`, { cookie: admin, ip: "10.0.9.1" })).texte.includes("1 appareil connecté"));
  const page = (await admPost(`/admin/portail/comptes/${id}/lien`)).texte;
  assert.ok(page.includes("a déjà 1 appareil connecté") && page.includes("Couper ses accès"), "la console le dit avant l'envoi du lien");
  const r = await accepter(lire(page), ipNeuve());
  assert.equal(r.json().autres, true);
  assert.ok((await appel("/client/compte?autres=1", { cookie: r.cookie })).texte.includes("Un autre appareil est déjà connecté"));
  const seule = await accepter(await inviter(C.id, "Fred Essai", "employe"), ipNeuve()); assert.equal(seule.json().autres, false);
});
await essai("console : n'écrase pas un changement que le commerçant vient de faire", async () => {
  const fiche = (await appel(`/admin/sites/${C.id}`, { cookie: admin, ip: "10.0.9.1" })).texte, vieux = fiche.match(/name="m" value="(\d+)"/)[1];
  const m = (await appel(`/client/s/${C.id}/prix`, { cookie: C.cookie })).texte.match(/name="m" value="(\d+)"/)[1];
  assert.equal((await changer(`/client/s/${C.id}/prix`, { cookie: C.cookie, form: [["m", m], ["n", "Soupe"], ["p", "6 $"], ["d", "du jour"], ["n", "Soupe"], ["p", "7 $"], ["d", "de la semaine"], ["n", "Pain"], ["p", "4,50 $"], ["d", ""]] })).headers.location, `/client/s/${C.id}?ok=publie`);
  const champs = champsSite("Commerce Essai C", "Boutique", "Soupe | du jour | 6 $\nSoupe | de la semaine | 7 $\nPain | | 4 $");
  const r = await admPost(`/admin/sites/${C.id}`, { ...champs, m: vieux });
  assert.equal(r.headers.location, `/admin/sites/${C.id}?ok=conflit`);
  assert.ok((await appel(r.headers.location, { cookie: admin, ip: "10.0.9.1" })).texte.includes("ce site a changé depuis l"));
  assert.ok((await appel(`/apercu/${await slug(C.id)}`)).texte.includes("4,50 $"), "le prix du commerçant est toujours là");
  const frais = (await appel(`/admin/sites/${C.id}`, { cookie: admin, ip: "10.0.9.1" })).texte.match(/name="m" value="(\d+)"/)[1];
  assert.equal((await admPost(`/admin/sites/${C.id}`, { ...champs, services: "Soupe | du jour | 6 $\nSoupe | de la semaine | 7 $\nPain | | 4,50 $", m: frais })).headers.location, `/admin/sites/${C.id}?ok=1`);
  assert.ok((await appel("/admin/journal", { cookie: admin, ip: "10.0.9.1" })).texte.includes("site.modifie"), "le journal note aussi les changements du studio");
});
await essai("prix : deux lignes du même nom, le changement de la première est bien enregistré", async () => {
  const m = (await appel(`/client/s/${C.id}/prix`, { cookie: C.cookie })).texte.match(/name="m" value="(\d+)"/)[1];
  const r = await changer(`/client/s/${C.id}/prix`, { cookie: C.cookie, form: [["m", m], ["n", "Soupe"], ["p", "6,75 $"], ["d", "du jour"], ["n", "Soupe"], ["p", "7 $"], ["d", "de la semaine"], ["n", "Pain"], ["p", "4,50 $"], ["d", ""]] });
  assert.equal(r.headers.location, `/client/s/${C.id}?ok=publie`);
  assert.ok((await appel(`/apercu/${await slug(C.id)}`)).texte.includes("6,75 $"));
  assert.equal(resumer("prix", { services: [{ n: "Soupe", p: "6 $" }, { n: "Soupe", p: "7 $" }] }, { services: [{ n: "Soupe", p: "6,75 $" }, { n: "Soupe", p: "7 $" }] }), "liste modifiée");
});
await essai("retirer le dernier accès : la clé et le lien en attente ne servent plus, et le compte disparaît", async () => {
  const cookie = await entrer(C.id, "Gina Essai", "employe"), cle = await activer(cookie), id = await idCompte(C.id, "Gina Essai");
  const attente = lire((await admPost(`/admin/portail/comptes/${id}/lien`)).texte);
  assert.equal((await admPost(`/admin/portail/acces/${id}/${C.id}/retirer`)).status, 303);
  assert.equal((await connexionPar(cle)).status, 401, "sa clé");
  assert.equal((await accepter(attente, ipNeuve())).status, 400, "son lien en attente");
  assert.equal((await appel("/client", { cookie })).texte.includes("Gina"), false, "sa session");
  assert.ok(!(await appel(`/admin/sites/${C.id}`, { cookie: admin, ip: "10.0.9.1" })).texte.includes("Gina Essai</strong>"), "elle n'est plus dans la fiche du commerce");
});
await essai("console : un rôle absent ou inconnu est refusé, jamais « propriétaire » par défaut", async () => {
  for (const role of ["", "constructor", "admin"]) {
    const r = await admPost("/admin/portail/acces", { site_id: C.id, nom: "Sans Role", telephone: "", role });
    assert.equal(r.status, 303); assert.ok(!r.texte.includes("/admin#"));
  }
  assert.ok(!(await appel(`/admin/sites/${C.id}`, { cookie: admin, ip: "10.0.9.1" })).texte.includes("Sans Role"));
});
await essai("adresses piégées : un nom comme « constructor » ne casse rien", async () => {
  assert.equal((await appel(`/client/s/${C.id}/demandes?voir=constructor`, { cookie: C.cookie })).status, 200);
});
await essai("changements demandés : pas plus de 5 par jour pour un commerce", async () => {
  const lieux = [];
  for (let i = 0; i < 7; i++) lieux.push((await appel(`/client/s/${C.id}/aide`, { method: "POST", cookie: C.cookie, form: { texte: "Changement numéro " + i } })).headers.location.split("ok=")[1]);
  assert.deepEqual(lieux, ["1", "1", "1", "1", "1", "trop", "trop"]);
  assert.ok((await appel(`/client/s/${C.id}/aide?ok=trop`, { cookie: C.cookie })).texte.includes("déjà envoyé 5 demandes"));
});
await essai("demandes : au-delà d'une page, les suivantes restent nouvelles ; l'export neutralise aussi le point-virgule", async () => {
  const hote = "commerce-essai-c.test";
  assert.equal((await admPost(`/admin/sites/${C.id}`, champsSite("Commerce Essai C", "Boutique", "Pain | | 4,50 $", { statut: "enligne", domaine: hote }))).status, 303);
  const env = (nom, message) => appel("/api/site-demande", { method: "POST", hote, origine: "http://" + hote, ip: ipNeuve(), json: { type: "rdv", nom, telephone: "418 555-0142", message, duree: 9000 } });
  assert.equal((await env("Piège Excel", "bonjour;=cmd|' /C calc'!A0")).json().ok, true);
  for (let i = 0; i < 54; i++) assert.equal((await env("Cliente " + i, "Message " + i)).json().ok, true);
  const p1 = (await appel(`/client/s/${C.id}/demandes`, { cookie: C.cookie })).texte;
  assert.equal((p1.match(/<li class="demande/g) || []).length, 50); assert.ok(p1.includes("page=2") && p1.includes("Plus anciennes"));
  await pause(300);
  assert.ok((await appel(`/client/s/${C.id}`, { cookie: C.cookie })).texte.includes("5 nouvelles"), "les 5 demandes de la page 2 n'ont pas été marquées comme vues");
  const p2 = (await appel(`/client/s/${C.id}/demandes?page=2`, { cookie: C.cookie })).texte;
  assert.equal((p2.match(/<li class="demande/g) || []).length, 5); assert.ok(p2.includes("Plus récentes") && p2.includes("Piège Excel"));
  const csv = (await appel(`/client/s/${C.id}/export`, { cookie: C.cookie })).texte;
  assert.ok(csv.includes("bonjour,=cmd") && !csv.includes(";="), "aucune cellule ne peut commencer par = dans un tableur qui coupe aux points-virgules");
});
await essai("supprimer un site : ses accès, son historique et ses demandes partent avec lui, sans erreur", async () => {
  const id = await creerSite("Commerce À Supprimer", "Boutique", "Thé | | 3 $");
  const cookie = await entrer(id, "Hugo Essai");
  const m = (await appel(`/client/s/${id}/annonce`, { cookie })).texte.match(/name="m" value="(\d+)"/)[1];
  assert.equal((await changer(`/client/s/${id}/annonce`, { cookie, form: { m, annonce: "Bientôt fermé" } })).status, 303);   // une ligne d'historique existe
  assert.equal((await appel(`/client/s/${id}/aide`, { method: "POST", cookie, form: { texte: "Une demande de changement" } })).status, 303);
  const r = await admPost(`/admin/sites/${id}/supprimer`);
  assert.equal(r.status, 303); assert.equal(r.headers.location, "/admin/sites");
  assert.equal((await appel(`/admin/sites/${id}`, { cookie: admin, ip: "10.0.9.1" })).status, 303, "la fiche n'existe plus");
  assert.equal((await appel("/client", { cookie })).texte.includes("Hugo"), false, "la session de la personne ne vaut plus rien");
  const adm = { cookie: admin, ip: "10.0.9.1" }, demandes = (await appel("/admin/demandes", adm)).texte + (await appel("/admin/demandes?voir=fermees", adm)).texte;
  assert.ok(!demandes.includes("Une demande de changement") && (await appel("/admin/journal", adm)).texte.includes("site.supprime"));
});

// ---------- 12. le portail à l'adresse du site ----------
// A est en ligne sur resto-essai-a.test, B sur garage-essai-b.test (essai « demandes »). C n'a pas de domaine : son portail est sous son aperçu.
const HA = "resto-essai-a.test", HB = "garage-essai-b.test", OA = "http://" + HA, OB = "http://" + HB;
const sur = (hote, chemin, o = {}) => appel(chemin, { hote, origine: "http://" + hote, ...o });
const S = {};
await essai("adresse du site : le lien mène au domaine du commerce, et la page ne parle que de « /admin »", async () => {
  const page = (await admPost("/admin/portail/acces", { site_id: A.id, nom: "Sam Essai", telephone: "418 555-0188", role: "proprietaire" })).texte;
  const m = page.match(/https:\/\/resto-essai-a\.test\/admin#(\d{8})/); assert.ok(m, "le lien est à l'adresse du site"); assert.ok(page.includes(`${m[1].slice(0, 4)} ${m[1].slice(4)}`), "le code est aussi écrit en clair, pour le taper");
  const e = await sur(HA, "/admin");
  assert.ok(e.texte.includes('data-base="/admin"') && e.texte.includes("Activer et entrer") && e.texte.includes('src="/client.js"') && !/"\/client["\/?#]/.test(e.texte));
  assert.equal(e.headers["cache-control"], "no-store"); assert.match(e.headers["content-security-policy"], /default-src 'none'/);
  for (const f of ["/client.js", "/client.css"]) assert.equal((await sur(HA, f)).status, 200, f);
  assert.ok((await sur(HA, "/robots.txt")).texte.includes("Disallow: /admin"));
  assert.equal((await sur(HA, "/admin/api/invitation", { method: "POST", json: { jeton: m[1] }, origine: OB, ip: ipNeuve() })).status, 403, "refusé depuis un autre site");
  const r = await sur(HA, "/admin/api/invitation", { method: "POST", json: { jeton: m[1] }, ip: ipNeuve() });
  assert.equal(r.status, 200); S.cookie = r.cookie;
});
await essai("adresse du site : gérer, s'activer et revenir par la clé, tout sous « /admin »", async () => {
  const acc = await sur(HA, "/admin", { cookie: S.cookie });
  assert.equal(acc.status, 200); assert.ok(acc.texte.includes('href="/admin/horaire"') && acc.texte.includes('href="/admin/prix"') && !acc.texte.includes("/client/s/"));
  const h = await sur(HA, "/admin/horaire", { cookie: S.cookie }); assert.ok(h.texte.includes('action="/admin/horaire"'));
  const r = await sur(HA, "/admin/horaire", { method: "POST", cookie: S.cookie, form: { m: h.texte.match(/name="m" value="(\d+)"/)[1], o_lun: "10:00", f_lun: "20:00" } });
  assert.equal(r.status, 303); assert.equal(r.headers.location, "/admin/confirmer");
  const conf = (await sur(HA, "/admin/confirmer", { cookie: S.cookie })).texte;
  assert.ok(/<iframe src="\/admin\/site\?j=[^"#]+attente=1#horaire"/.test(conf) && conf.includes('action="/admin/confirmer"') && !conf.includes("/client/s/"), "la confirmation et sa vue du site vivent aussi sous /admin");
  assert.ok((await sur(HA, conf.match(/<iframe src="([^"#]+)/)[1].replace(/&amp;/g, "&"))).texte.includes("10 h"), "la vue montre l'horaire préparé");
  assert.ok(!(await sur(HA, "/")).texte.includes("10 h"), "rien n'est en ligne avant la confirmation");
  assert.equal((await sur(HA, "/admin/confirmer", { method: "POST", cookie: S.cookie, form: { action: "confirmer" } })).headers.location, "/admin?ok=publie");
  assert.ok((await sur(HA, "/")).texte.includes("10 h"), "le site public a suivi");
  assert.equal((await sur(HA, "/admin/s/" + B.id, { cookie: S.cookie })).status, 404);
  const o = (await sur(HA, "/admin/api/cle/options", { method: "POST", cookie: S.cookie, json: {} })).json(); assert.equal(o.rp.id, HA);
  S.app = new Appareil();
  assert.equal((await sur(HA, "/admin/api/cle", { method: "POST", cookie: S.cookie, json: await S.app.creer(o, { origine: OA }) })).status, 200);
  const d = await sur(HA, "/admin/deconnexion", { method: "POST", cookie: S.cookie, form: {} }); assert.equal(d.headers.location, "/admin");
  assert.equal((await sur(HA, "/admin/horaire", { cookie: S.cookie })).headers.location, "/admin", "sans connexion, retour à l'entrée du site");
  const ip = ipNeuve(), oc = (await sur(HA, "/admin/api/connexion/options", { method: "POST", json: {}, ip })).json();
  const c = await sur(HA, "/admin/api/connexion", { method: "POST", json: await S.app.signer(oc, { origine: OA }), ip });
  assert.equal(c.status, 200); S.cookie = c.cookie;
});
await essai("adresse du site : une session ou une clé d'un commerce n'ouvre pas le portail d'un autre", async () => {
  assert.equal((await sur(HB, "/admin", { cookie: S.cookie })).status, 404, "la session de A ne montre rien sur le domaine de B");
  assert.equal((await sur(HB, "/admin/horaire", { cookie: S.cookie })).status, 404);
  assert.equal((await sur(HB, "/admin/demandes", { cookie: S.cookie })).status, 404);
  const ip = ipNeuve(), o = (await sur(HB, "/admin/api/connexion/options", { method: "POST", json: {}, ip })).json(); assert.equal(o.rpId, HB);
  assert.equal((await sur(HB, "/admin/api/connexion", { method: "POST", json: await S.app.signer(o, { origine: OB }), ip })).status, 401, "la clé créée pour A est refusée chez B");
  await debutCalme();
  const codes = []; for (let i = 0; i < 7; i++) codes.push((await sur(HA, "/admin/api/invitation", { method: "POST", json: { jeton: "z".repeat(43) }, ip: "10.0.7.77" })).status);
  assert.ok(codes.includes(429), "la limite d'envoi vaut aussi à l'adresse du site : " + codes.join(","));
});
await essai("adresse du site : sans domaine, le portail vit sous l'aperçu ; avec domaine, l'aperçu y renvoie", async () => {
  const id = await creerSite("Aperçu Essai P", "Salon", "Coupe | | 30 $");
  const page = (await admPost("/admin/portail/acces", { site_id: id, nom: "Paul Essai", telephone: "418 555-0177", role: "proprietaire" })).texte;
  const m = page.match(/http:\/\/localhost:8787(\/apercu\/[a-z0-9-]+\/admin)#(\d{8})/); assert.ok(m, "le lien est sous l'aperçu");
  const base = m[1], e = await appel(base);
  assert.equal(e.status, 200); assert.ok(e.texte.includes(`data-base="${base}"`) && e.texte.includes("Aperçu Essai P"));
  const r = await appel(base + "/api/invitation", { method: "POST", json: { jeton: m[2] }, ip: ipNeuve() }); assert.equal(r.status, 200);
  const acc = await appel(base, { cookie: r.cookie }); assert.ok(acc.texte.includes(`href="${base}/horaire"`) && acc.texte.includes("Aperçu Essai P"));
  assert.equal((await appel(base + "/compte", { cookie: r.cookie })).status, 200);
  const slugA = (await appel(`/admin/sites/${A.id}`, { cookie: admin, ip: "10.0.9.1" })).texte.match(/\/apercu\/([a-z0-9-]+)/)[1];
  const renvoi = await appel(`/apercu/${slugA}/admin`); assert.equal(renvoi.status, 302); assert.equal(renvoi.headers.location, "https://resto-essai-a.test/admin");
  assert.equal((await appel(`/apercu/${slugA}/admin`, { cookie: r.cookie })).status, 302);
  assert.equal((await appel("/apercu/nexiste-pas-abc/admin")).status, 404);
});

await essai("code d'accès : tapé avec des espaces, une seule fois, et dix mauvais codes ferment la porte de ce site seulement", async () => {
  const id = await creerSite("Code Essai K", "Salon", "Coupe | | 30 $"), autre = await creerSite("Code Essai L", "Salon", "Coupe | | 30 $");
  const code = await inviter(id, "Kim Essai", "proprietaire"), k = OU.get(code), codeL = await inviter(autre, "Léa Essai", "proprietaire"), l = OU.get(codeL);
  const taper = (ou, jeton) => appel(ou.base + "/api/invitation", { method: "POST", json: { jeton }, ip: ipNeuve() });
  const entree = (await appel(k.base)).texte;
  assert.ok(entree.includes('data-mdp="code"') && entree.includes('autocomplete="one-time-code"') && entree.includes('class="choix-mdp"'), "sans appareil activé, la page montre le mot de passe et le code, pas la clé d'accès");
  assert.equal((await taper(k, "1234")).status, 400); assert.equal((await taper(k, 12345678)).status, 400, "un code deviné au hasard");
  const r = await taper(k, `${code.slice(0, 4)} ${code.slice(4)}`); assert.equal(r.status, 200, "les espaces sont permis");
  assert.equal((await taper(k, code)).status, 400, "une seule fois");
  assert.ok((await appel(k.base + "/compte?ok=premier", { cookie: r.cookie })).texte.includes("Choisissez maintenant comment vous reviendrez"));
  // Dix mauvais codes bien formés : la porte se ferme pour K. Celle de L, un autre commerce, reste ouverte.
  const codes = []; for (let i = 0; i < 12; i++) codes.push((await taper(k, String(10000000 + i))).status);
  assert.ok(codes.slice(0, 8).every((c) => c === 400) && codes[10] === 429 && codes[11] === 429, codes.join(","));
  assert.equal((await taper(l, codeL)).status, 200, "le verrou d'un commerce ne ferme pas la porte d'un autre");
  // Le témoin de l'appareil : après une connexion par clé, la page propose d'abord la clé.
  const cookie = (await taper(l, await inviter(autre, "Luc Essai", "proprietaire"))).cookie, app = new Appareil();
  const o = (await appel(l.base + "/api/cle/options", { method: "POST", cookie, json: {} })).json();
  const cle = await appel(l.base + "/api/cle", { method: "POST", cookie, json: await app.creer(o) });
  assert.equal(cle.status, 200); assert.match(cle.cookie, /__Host-atlas_cle=1/);
  assert.ok(!(await appel(l.base, { cookie: "__Host-atlas_cle=1" })).texte.includes('class="choix-mdp"'), "appareil activé : la clé d'accès est proposée en premier");
});

// ---------- 13. mot de passe facultatif ----------
const TEL_SAM = "418 555-0188", BON = "tarte au sucre 418";
const entre = (hote, tel, mdp, o = {}) => sur(hote, "/admin/api/connexion/mdp", { method: "POST", json: { tel, mdp }, ip: ipNeuve(), ...o });
await essai("mot de passe : refusé s'il est faible ou devinable, accepté sinon, et il n'ouvre que le compte nommé, sur son propre site", async () => {
  const def = (mdp, o = {}) => sur(HA, "/admin/api/mdp", { method: "POST", cookie: S.cookie, json: { mdp }, ...o });
  for (const faible of ["court", "1234567890", "aaaaaaaaaaaa", "MotDePasse", "motdepasse12", "Password1234", "１２３４５６７８９０", "resto essai 2026", "mon 4185550188 a moi", "samessai-secret", "passwordpassword", "monmotdepasse", "abc123456xyz", "1234512345", 12345678901, null, { toString: 1 }])
    assert.equal((await def(faible)).status, 400, JSON.stringify(faible));
  // Un mot de passe dans un autre alphabet est aussi valable qu'un autre ; il est remplacé juste après.
  assert.equal((await def("пароль-для-сайта-26")).status, 200); assert.equal((await sur(HA, "/admin/compte/mdp/retirer", { method: "POST", cookie: S.cookie, form: { ancien: "пароль-для-сайта-26" } })).headers.location, "/admin/compte?ok=1");
  assert.equal((await sur(HA, "/admin/api/mdp", { method: "POST", json: { mdp: BON } })).status, 401, "il faut être connecté pour en créer un");
  assert.equal((await def(BON, { origine: OB })).status, 403);
  assert.equal((await def(BON)).status, 200);
  assert.ok((await sur(HA, "/admin/compte", { cookie: S.cookie })).texte.includes("Vous avez un mot de passe"));
  assert.ok((await appel(`/admin/sites/${A.id}`, { cookie: admin, ip: "10.0.9.1" })).texte.includes(", mot de passe"), "la console le signale, sans jamais le montrer");
  assert.equal((await entre(HA, TEL_SAM, "tarte au sucre 419")).status, 401);
  assert.equal((await entre(HA, "418 555-0000", BON)).status, 401, "le bon mot de passe avec un autre cellulaire n'ouvre rien");
  assert.equal((await entre(HA, "", BON)).status, 400); assert.equal((await entre(HA, { toString: 1 }, { toString: 1 })).status, 400, "des valeurs piégées ne font pas d'erreur 500");
  assert.equal((await entre(HA, TEL_SAM, BON, { origine: OB })).status, 403);
  assert.equal((await entre(HB, TEL_SAM, BON)).status, 401, "le mot de passe d'un commerce n'ouvre pas celui d'un autre");
  assert.notEqual((await appel("/client/api/connexion/mdp", { method: "POST", json: { tel: TEL_SAM, mdp: BON }, ip: ipNeuve() })).status, 200, "hors de l'adresse d'un site, pas de mot de passe");
  const r = await entre(HA, "(418) 555-0188", BON); assert.equal(r.status, 200, "le cellulaire s'écrit comme on veut"); assert.match(r.cookie, /^__Host-atlas_client=/);
  assert.ok((await sur(HA, "/admin", { cookie: r.cookie })).texte.includes('href="/admin/horaire"'));
  // Changer demande l'ancien mot de passe ; retirer ferme cette porte.
  const changer = (form) => sur(HA, "/admin/compte/mdp", { method: "POST", cookie: r.cookie, form });
  assert.equal((await changer({ mdp: "pouding chomeur 2026" })).headers.location, "/admin/compte?ok=mdp-ancien");
  assert.equal((await changer({ ancien: "pas le bon du tout", mdp: "pouding chomeur 2026" })).headers.location, "/admin/compte?ok=mdp-ancien");
  assert.equal((await changer({ ancien: BON, mdp: "court" })).headers.location, "/admin/compte?ok=mdp-refuse");
  assert.equal((await changer({ ancien: BON, mdp: "pouding chomeur 2026" })).headers.location, "/admin/compte?ok=1");
  assert.equal((await entre(HA, TEL_SAM, BON)).status, 401, "l'ancien mot de passe ne vaut plus rien"); assert.equal((await entre(HA, TEL_SAM, "pouding chomeur 2026")).status, 200);
  assert.equal((await sur(HA, "/admin", { cookie: S.cookie })).texte.includes("/admin/horaire"), false, "changer le mot de passe a fermé les autres appareils");
  // Retirer demande aussi le mot de passe actuel : sinon on le remplacerait en deux gestes sans le connaître.
  const retirer = (form) => sur(HA, "/admin/compte/mdp/retirer", { method: "POST", cookie: r.cookie, form });
  assert.equal((await retirer({})).headers.location, "/admin/compte?ok=mdp-ancien"); assert.equal((await retirer({ ancien: BON })).headers.location, "/admin/compte?ok=mdp-ancien");
  assert.equal((await entre(HA, TEL_SAM, "pouding chomeur 2026")).status, 200, "rien n'a été retiré");
  assert.equal((await retirer({ ancien: "pouding chomeur 2026" })).headers.location, "/admin/compte?ok=1");
  assert.equal((await entre(HA, TEL_SAM, "pouding chomeur 2026")).status, 401, "retiré : il n'ouvre plus rien");
  assert.equal((await sur(HA, "/admin/api/mdp", { method: "POST", cookie: r.cookie, json: { mdp: BON } })).status, 200);
  // Dix faux « mot de passe actuel » ferment aussi cette porte, même pour le bon.
  for (let i = 0; i < 10; i++) assert.equal((await changer({ ancien: "faux actuel " + i, mdp: "sirop derable 2027" })).headers.location, "/admin/compte?ok=mdp-ancien");
  assert.equal((await changer({ ancien: BON, mdp: "sirop derable 2027" })).headers.location, "/admin/compte?ok=mdp-ancien");
  assert.equal((await entre(HA, TEL_SAM, BON)).status, 200, "le mot de passe n'a pas bougé");
  assert.ok(!(await sur(HA, "/admin/compte?ok=nimporte&autres=x", { cookie: r.cookie })).texte.match(/C'est fait|déjà connecté/), "aucun message ne s'affiche sur commande");
  assert.ok((await sur(HA, "/admin?ok=__proto__", { cookie: r.cookie })).texte.includes("C'est enregistré") === false, "un faux message ne s'affiche pas");
});
await essai("mot de passe : le même que celui d'un collègue n'ouvre pas son compte, et l'entrée d'un employé n'efface pas les essais contre le propriétaire", async () => {
  // Une employée sur le même site, avec son propre cellulaire et, par hasard, le même mot de passe que Sam.
  const code = lire((await admPost("/admin/portail/acces", { site_id: A.id, nom: "Emma Aide", telephone: "418 555-0333", role: "employe" })).texte);
  assert.ok((await admPost("/admin/portail/acces", { site_id: A.id, nom: "Autre Sam", telephone: "1 (418) 555-0188", role: "proprietaire" })).texte.includes("a déjà un accès"), "un cellulaire, un seul accès par site");
  // Deux envois au même instant (double clic) : un seul compte naît.
  const double = await Promise.all([1, 2, 3].map(() => admPost("/admin/portail/acces", { site_id: A.id, nom: "Double Clic", telephone: "418 555-0777", role: "employe" })));
  assert.equal(double.filter((x) => x.texte.includes("Code d'accès de")).length, 1, "un seul des envois crée l'accès");
  assert.equal(((await appel(`/admin/sites/${A.id}`, { cookie: admin, ip: "10.0.9.1" })).texte.match(/<strong>Double Clic<\/strong>/g) || []).length, 1);
  const e = await sur(HA, "/admin/api/invitation", { method: "POST", json: { jeton: code }, ip: ipNeuve() });
  assert.equal((await sur(HA, "/admin/api/mdp", { method: "POST", cookie: e.cookie, json: { mdp: BON } })).status, 200);
  const emma = await entre(HA, "418 555-0333", BON), sam = await entre(HA, TEL_SAM, BON);
  assert.equal((await sur(HA, "/admin/prix", { cookie: emma.cookie })).status, 404, "Emma reste employée");
  assert.equal((await sur(HA, "/admin/prix", { cookie: sam.cookie })).status, 200);
  // Neuf mauvais essais contre Sam, une entrée d'Emma, un dixième essai : la porte de Sam est fermée, celle d'Emma ne l'est pas.
  for (let i = 0; i < 9; i++) assert.equal((await entre(HA, TEL_SAM, "mauvais essai " + i)).status, 401);
  assert.equal((await entre(HA, "418 555-0333", BON)).status, 200);
  assert.equal((await entre(HA, TEL_SAM, "mauvais essai 9")).status, 401);
  assert.equal((await entre(HA, TEL_SAM, BON)).status, 429, "les essais contre Sam sont restés comptés");
  assert.equal((await entre(HA, "418 555-0333", BON)).status, 200, "fermer la porte de Sam ne ferme pas celle d'Emma");
  // Un cellulaire inconnu se ferme de la même façon : la réponse ne dit pas qui a un compte.
  const inconnu = []; for (let i = 0; i < 11; i++) inconnu.push((await entre(HA, "418 555-0999", "nimporte quoi " + i)).status);
  assert.deepEqual(inconnu, [...Array(10).fill(401), 429]);
  // La clé d'accès de Sam ouvre toujours.
  const ip = ipNeuve(), o = (await sur(HA, "/admin/api/connexion/options", { method: "POST", json: {}, ip })).json();
  assert.equal((await sur(HA, "/admin/api/connexion", { method: "POST", json: await S.app.signer(o, { origine: OA }), ip })).status, 200);
});
await essai("mot de passe : des essais en rafale ne dépassent pas dix, et couper les accès efface le mot de passe", async () => {
  const rafale = await Promise.all(Array.from({ length: 30 }, (_, i) => entre(HA, "418 555-0444", "rafale " + i)));
  assert.equal(rafale.filter((r) => r.status === 401).length, 10, rafale.map((r) => r.status).join(","));
  assert.equal(rafale.filter((r) => r.status === 429).length, 20);
  await admPost(`/admin/portail/comptes/${await idCompte(A.id, "Emma Aide")}/couper`);
  assert.equal((await entre(HA, "418 555-0333", BON)).status, 401, "coupé : son mot de passe n'ouvre plus rien");
  assert.ok(!(await appel(`/admin/sites/${A.id}`, { cookie: admin, ip: "10.0.9.1" })).texte.match(/Emma Aide[\s\S]{0,400}, mot de passe/));
});

// ---------- 14. console : temps de vente ----------
await essai("ventes : le temps noté s'additionne par commerce, se retire, et le sommaire le rapporte aux clients signés", async () => {
  const id = await creerSite("Vente Essai V", "Boutique", "Savon | | 8 $"), fiche = () => appel(`/admin/sites/${id}`, { cookie: admin, ip: "10.0.9.1" });
  assert.equal((await appel(`/admin/sites/${id}/temps`, { method: "POST", form: { minutes: 60 }, ip: "10.0.9.1" })).status === 303 && (await fiche()).texte.includes("Temps de vente : "), false, "sans connexion à la console, rien n'est noté");
  for (const [minutes, note] of [[90, "Visite en personne"], [30, "<b>Appel</b>"], [0, "rien"], [99999, "trop"], ["abc", "pas un nombre"]]) assert.equal((await admPost(`/admin/sites/${id}/temps`, { minutes, note })).status, 303);
  let t = (await fiche()).texte;
  assert.ok(t.includes("Temps de vente : 2 h") && t.includes("Visite en personne") && t.includes("&lt;b&gt;Appel&lt;/b&gt;") && !t.includes("pas un nombre"), "deux séances valables : 1 h 30 et 30 min");
  const liste = (await appel("/admin/sites", { cookie: admin, ip: "10.0.9.1" })).texte;
  assert.ok(liste.includes("Heures par client signé") && liste.includes("Temps de vente noté"));
  const ligne = t.match(new RegExp(`/admin/sites/${id}/temps/(\\d+)/retirer`))[1];
  assert.equal((await admPost(`/admin/sites/${A.id}/temps/${ligne}/retirer`)).status, 303); assert.ok((await fiche()).texte.includes("Temps de vente : 2 h"), "une séance ne se retire pas par la fiche d'un autre commerce");
  await admPost(`/admin/sites/${id}/temps/${ligne}/retirer`); t = (await fiche()).texte;
  assert.ok(t.includes("Temps de vente : 1 h 30") || t.includes("Temps de vente : 30 min"));
  assert.equal((await appel(`/admin/sites/${id}/temps`, { method: "POST", cookie: admin, ip: "10.0.9.1", json: { minutes: 30 } })).status, 303, "un envoi qui n'est pas un formulaire ne fait pas d'erreur");
  await admPost(`/admin/sites/${id}/supprimer`);
});

console.log(`\n${reussis} essais réussis, ${rates.length} ratés${rates.length ? " : " + rates.join(" | ") : ""}`);
process.exit(rates.length ? 1 : 0);
