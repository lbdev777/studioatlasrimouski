// Essais du bureau des employés (/employee), contre le vrai moteur lancé sur le poste (voir essais/lancer.sh).
// Ce qui est vérifié : l'accès protégé, la liste des sites et leurs états, les aperçus (isolés, sans rien compter
// ni envoyer), le suivi des changements. Le parcours à l'écran est vérifié à part, dans Chrome.
import http from "node:http";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const MDP = readFileSync(new URL("../.dev.vars", import.meta.url), "utf8").match(/^ADMIN_PASSWORD=(.+)$/m)[1];
// Une adresse neuve à chaque passe : les essais ratés de mot de passe d'une passe ne bloquent pas la suivante.
const IP = `10.8.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`;
let reussis = 0; const rates = [];
async function essai(nom, f) { try { await f(); reussis++; } catch (e) { rates.push(nom); console.log("ÉCHEC", nom, "\n   ", String(e && e.message || e).split("\n").slice(0, 6).join("\n    ")); } }
function appel(chemin, { method = "GET", cookie = "", form, hote = "localhost:8787", entetes = {} } = {}) {
  return new Promise((ok, ko) => {
    const corps = form ? new URLSearchParams(form).toString() : null;
    const h = { host: hote, "cf-connecting-ip": IP, ...entetes };
    if (cookie) h.cookie = cookie;
    if (method === "POST") { h.origin = "http://localhost:8787"; h["content-type"] = "application/x-www-form-urlencoded"; h["content-length"] = Buffer.byteLength(corps || ""); }
    const r = http.request({ host: "127.0.0.1", port: 8787, path: chemin, method, headers: h }, (res) => {
      let t = ""; res.setEncoding("utf8"); res.on("data", (c) => (t += c));
      res.on("end", () => ok({ status: res.statusCode, headers: res.headers, texte: t, temoins: res.headers["set-cookie"] || [], json: () => JSON.parse(t) }));
    });
    r.on("error", ko); if (corps !== null) r.write(corps); r.end();
  });
}
const valeur = (temoins, nom) => (temoins.find((c) => c.startsWith(nom + "=")) || "").split(";")[0];

let admin = "", bureau = "";
await essai("sans session : la page mène à la connexion, les données et les aperçus sont refusés", async () => {
  const p = await appel("/employee");
  assert.equal(p.status, 303); assert.equal(p.headers.location, "/employee/connexion");
  assert.equal((await appel("/employee/etat")).status, 401);
  const a = await appel("/employee/apercu/1"); assert.equal(a.status, 401); assert.ok(!a.texte.includes("<html"));
  const c = await appel("/admin/bureau"); assert.ok(c.texte.includes('name="suite" value="/employee"'), "la connexion sait qu'on venait du bureau");
  for (const faux of ["atlas_bureau=1", "atlas_bureau=1797910021699.0000000000000000", `atlas_bureau=${Date.now()}.`]) assert.equal((await appel("/employee/etat", { cookie: faux })).status, 401, "un témoin inventé est refusé");
});
await essai("connexion : un témoin pour la console, un autre limité au bureau, et retour au bureau", async () => {
  assert.equal((await appel("/admin/login", { method: "POST", form: { password: "mauvais", suite: "/employee" } })).status, 401);
  const r = await appel("/admin/login", { method: "POST", form: { password: MDP, suite: "/employee" } });
  assert.equal(r.status, 303); assert.equal(r.headers.location, "/employee");
  const t = r.temoins.find((c) => c.startsWith("atlas_bureau="));
  assert.ok(/Path=\/employee;/.test(t) && /HttpOnly/.test(t) && /Secure/.test(t) && /SameSite=Strict/.test(t), t);
  admin = valeur(r.temoins, "atlas_admin"); bureau = valeur(r.temoins, "atlas_bureau");
  assert.equal((await appel("/admin/login", { method: "POST", form: { password: MDP, suite: "https://ailleurs.example/" } })).headers.location, "/admin", "aucune redirection vers une autre adresse");
  // Une session de la console ouverte avant l'arrivée du bureau y gagne son témoin en passant par /admin/bureau.
  const pont = await appel("/admin/bureau", { cookie: admin });
  assert.equal(pont.status, 303); assert.equal(pont.headers.location, "/employee"); assert.ok(valeur(pont.temoins, "atlas_bureau"));
});

const fiche = async (id) => (await appel(`/admin/sites/${id}`, { cookie: admin })).texte;
async function creer(nom, plus = {}) {
  const r = await appel("/admin/sites/nouveau", { method: "POST", cookie: admin, form: { nom, metier: "Restaurant", ville: "Rimouski", telephone: "418 555-0100", services: "Soupe | | 8 $", mention: "on", form_contact: "on", ...plus } });
  assert.equal(r.status, 303); return +r.headers.location.match(/\/admin\/sites\/(\d+)/)[1];
}
async function regler(id, champs) {
  const m = (await fiche(id)).match(/name="m" value="(\d+)"/)[1];
  const r = await appel(`/admin/sites/${id}`, { method: "POST", cookie: admin, form: { m, metier: "Restaurant", ville: "Rimouski", telephone: "418 555-0100", services: "Soupe | | 8 $", mention: "on", form_contact: "on", ...champs } });
  assert.equal(r.status, 303);
}
const etat = async (entetes) => appel("/employee/etat", { cookie: bureau, entetes });
const un = async (id) => (await etat()).json().sites.find((s) => s.id === id);

let A, B, C;
await essai("la page : nos fichiers seulement, jamais indexée ni gardée, les données des sites dedans", async () => {
  A = await creer("Essai Bureau Prospect"); B = await creer("Essai Bureau Client"); C = await creer("Essai Bureau Archive");
  await regler(B, { nom: "Essai Bureau Client", statut: "enligne", domaine: "essai-bureau-client.example", theme: "salon" });
  await regler(C, { nom: "Essai Bureau Archive", statut: "archive" });
  const r = await appel("/employee", { cookie: bureau });
  assert.equal(r.status, 200);
  const csp = r.headers["content-security-policy"];
  assert.ok(/script-src 'self';/.test(csp) && /frame-ancestors 'none'/.test(csp) && /default-src 'none'/.test(csp) && !/unsafe/.test(csp), csp);
  assert.equal(r.headers["cache-control"], "no-store"); assert.match(r.headers["x-robots-tag"], /noindex/); assert.equal(r.headers["x-frame-options"], "DENY");
  assert.equal(r.texte.match(/<script(?![^>]*type="application\/json")[^>]*>/g).length, 1, "un seul script, le nôtre");
  assert.ok(r.texte.includes('<script src="/employee.js" defer>') && !/ on[a-z]+="/.test(r.texte) && !/ style="/.test(r.texte));
  const d = JSON.parse(r.texte.match(/<script type="application\/json" id="donnees">(.*?)<\/script>/s)[1]);
  assert.ok(d.sites.some((s) => s.id === A) && d.moi.proprio === true && d.moi.droits.includes("publier") && d.essai === true);
  assert.equal((await appel("/employee/", { cookie: bureau })).status, 200, "la barre oblique finale mène au même endroit");
});
await essai("états : aperçu privé = prospect, en ligne = client actif, archivé = suspendu", async () => {
  const a = await un(A), b = await un(B), c = await un(C);
  assert.equal(a.etat, "prospect"); assert.equal(a.domaine, ""); assert.match(a.slug, /^essai-bureau-prospect/);
  assert.equal(b.etat, "actif"); assert.equal(b.domaine, "essai-bureau-client.example"); assert.equal(b.type, "salon");
  assert.equal(c.etat, "suspendu");
  assert.ok(/^#[0-9A-F]{6}$/i.test(a.c.bg) && /^#[0-9A-F]{6}$/i.test(a.c.acc), "couleurs du site pour l'esquisse");
  assert.equal(a.demandes, 0);
  const tous = (await etat()).json();
  assert.deepEqual(tous.sites.map((s) => s.nom), [...tous.sites.map((s) => s.nom)].sort((x, y) => x.localeCompare(y, "fr", { sensitivity: "base" })), "triés par nom");
  assert.equal(tous.types.bistro, "Bistro");
});
await essai("aperçus : le vrai site pour chaque état, isolable, sans compteur ni envoi", async () => {
  const a = await appel(`/employee/apercu/${A}`, { cookie: bureau });
  assert.equal(a.status, 200); assert.ok(a.texte.includes("Essai Bureau Prospect") && a.texte.includes("Aperçu préparé par Studio Atlas"), "un prospect garde son bandeau d'aperçu");
  assert.ok(!a.texte.includes("/v'"), "aucune ouverture comptée : la visite d'un employé n'est pas celle du commerce");
  assert.ok(a.texte.includes('{atlas:"pret"}') && a.texte.indexOf('{atlas:"pret"}') < a.texte.lastIndexOf("</body>"));
  assert.match(a.headers["content-security-policy"], /frame-ancestors 'self'/); assert.equal(a.headers["cache-control"], "no-store"); assert.match(a.headers["x-robots-tag"], /noindex/);
  const b = await appel(`/employee/apercu/${B}`, { cookie: bureau });
  assert.ok(b.status === 200 && b.texte.includes("Essai Bureau Client") && !b.texte.includes("Aperçu préparé par Studio Atlas"), "un site en ligne s'affiche comme le public le voit");
  const public_ = await appel("/", { hote: "essai-bureau-client.example" });
  assert.ok(public_.texte.includes("fetch(f.getAttribute('action')") && !b.texte.includes("fetch(f.getAttribute('action')"), "le vrai site envoie ses formulaires ; vu du bureau, ils n'envoient rien");
  assert.ok(b.texte.includes('href="https://essai-bureau-client.example/"'), "adresse du site, pas celle du bureau");
  const c = await appel(`/employee/apercu/${C}`, { cookie: bureau });
  assert.ok(c.status === 200 && c.texte.includes("Essai Bureau Archive"), "un site archivé reste consultable par le studio");
  assert.equal((await appel(`/apercu/${(await un(C)).slug}`)).status, 404, "… mais il reste introuvable pour le public");
  // Derrière Cloudflare Access (préproduction), les polices sont glissées dans la page ; ailleurs, elles restent des adresses.
  assert.ok(/url\(\/exemples\/fonts\/[a-z-]+\.woff\)/.test(a.texte) && !a.texte.includes("data:font/"), "sans Access : polices par leur adresse");
  const acces = await appel(`/employee/apercu/${A}`, { cookie: bureau, entetes: { "cf-access-jwt-assertion": "x" } });
  assert.ok(acces.texte.includes("url(data:font/woff;base64,") && !/url\(\/exemples\/fonts\//.test(acces.texte.replace(/<link[^>]+>/g, "")), "derrière Access : polices dans la page");
  assert.match(acces.headers["content-security-policy"], /font-src 'self' data:/);
  assert.ok(a.texte.includes("atlas-vignette"), "en vignette, la page cache sa barre de défilement");
  assert.equal((await appel("/employee/apercu/99999999", { cookie: bureau })).status, 404);
  for (const p of ["/employee/apercu/abc", "/employee/apercu/1/x", "/employee/autre", "/employee/etat/x"]) assert.equal((await appel(p, { cookie: bureau })).status, 404, p);
  assert.ok(!(await fiche(A)).includes("Ouvert 1 fois"), "la fiche du prospect ne montre aucune ouverture");
});
await essai("jeton d'aperçu : il ouvre les aperçus sans témoin, et rien d'autre", async () => {
  const d = JSON.parse((await appel("/employee", { cookie: bureau })).texte.match(/<script type="application\/json" id="donnees">(.*?)<\/script>/s)[1]);
  assert.match(d.jeton, /^\d{13}\.p\.[0-9a-f]+$/);
  assert.equal((await appel(`/employee/apercu/${A}?j=${d.jeton}`)).status, 200, "un cadre isolé qui n'envoie pas le témoin affiche quand même le site");
  const [e, , sig] = d.jeton.split(".");
  for (const faux of [`${+e + 1}.p.${sig}`, `${e}.p.${sig.slice(0, -1)}${sig.endsWith("0") ? "1" : "0"}`, `${Date.now() - 1000}.p.${sig}`, `${e}.1g0.${sig}`, e, "", "1.2"]) assert.equal((await appel(`/employee/apercu/${A}?j=${faux}`)).status, 401, "jeton modifié, expiré ou vide : refusé");
  assert.equal((await appel(`/employee/etat?j=${d.jeton}`)).status, 401, "le jeton ne donne pas la liste des sites");
  assert.equal((await appel(`/employee?j=${d.jeton}`)).status, 303, "… ni le bureau");
  assert.equal((await appel("/employee/etat", { cookie: `atlas_bureau=${d.jeton}` })).status, 401, "… et il ne vaut pas une session");
  assert.ok(!(await appel("/admin/sites", { cookie: `atlas_admin=${d.jeton}` })).texte.includes("Essai Bureau"), "… ni dans la console");
  const r = await etat(); assert.match(r.headers["x-atlas-jeton"], /^\d{13}\.p\./); assert.ok(!("jeton" in r.json()), "le jeton renouvelé voyage dans un en-tête, pas dans la liste");
});
await essai("lecture seule : aucune écriture par le bureau, rien sur le domaine d'un client", async () => {
  for (const p of ["/employee", "/employee/etat", `/employee/apercu/${A}`]) assert.equal((await appel(p, { method: "POST", cookie: bureau, form: { x: "1" } })).status, 405, p);
  const r = await appel("/employee", { cookie: bureau, hote: "essai-bureau-client.example" });
  assert.ok(r.status === 302 && !r.texte.includes("donnees"), "sur le domaine d'un client, /employee n'existe pas");
  assert.equal((await appel("/employee/etat", { cookie: bureau, hote: "essai-bureau-client.example" })).status, 302);
});
await essai("un nom de commerce ne peut pas injecter de code dans la page", async () => {
  const X = await creer("Essai </script><script>alert(1)</script> & Cie");
  const r = await appel("/employee", { cookie: bureau });
  assert.ok(!r.texte.includes("</script><script>alert(1)"), "la balise de données ne peut pas être refermée");
  const d = JSON.parse(r.texte.match(/<script type="application\/json" id="donnees">(.*?)<\/script>/s)[1]);
  assert.ok(d.sites.find((s) => s.id === X).nom.includes("<script>alert(1)</script>"), "le nom arrive intact au script, qui l'échappe à l'affichage");
  await appel(`/admin/sites/${X}/supprimer`, { method: "POST", cookie: admin, form: {} });
});
await essai("suivi : sans changement la réponse est vide ; un site modifié change de marque", async () => {
  const r1 = await etat(); const e1 = r1.headers.etag; assert.match(e1, /^"[0-9a-f]{40}"$/);
  const r2 = await etat({ "if-none-match": e1 }); assert.equal(r2.status, 304); assert.equal(r2.texte, "");
  const avant = (await un(A)).modifie;
  await regler(A, { nom: "Essai Bureau Prospect", accroche: "Nouvelle phrase d'accueil." });
  const r3 = await etat({ "if-none-match": e1 }); assert.equal(r3.status, 200); assert.notEqual(r3.headers.etag, e1);
  assert.ok(r3.json().sites.find((s) => s.id === A).modifie > avant, "la date de modification avance");
  assert.ok((await appel(`/employee/apercu/${A}`, { cookie: bureau })).texte.includes("Nouvelle phrase d&#39;accueil."), "l'aperçu montre le changement");
});
await essai("fermer la session ferme aussi le bureau", async () => {
  const r = await appel("/admin/logout", { cookie: admin });
  assert.ok(r.temoins.some((c) => /^atlas_bureau=;/.test(c) && /Path=\/employee/.test(c) && /Max-Age=0/.test(c)), "le témoin du bureau est effacé");
  for (const id of [A, B, C]) await appel(`/admin/sites/${id}/supprimer`, { method: "POST", cookie: admin, form: {} });
  assert.ok(!(await etat()).json().sites.some((s) => [A, B, C].includes(s.id)), "les sites d'essai sont retirés");
});

console.log(`\n${reussis} essais du bureau réussis, ${rates.length} ratés${rates.length ? " : " + rates.join(" | ") : ""}`);
process.exit(rates.length ? 1 : 0);
