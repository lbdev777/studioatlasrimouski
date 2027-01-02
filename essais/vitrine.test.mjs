// Essais du site public (phase 3), contre le vrai moteur lancé sur le poste (voir essais/lancer.sh).  PORT=8788 pour un autre port.
// Ce qui est vérifié : chaque page et chaque lien interne, le retrait des commerces inventés et les redirections de leurs anciennes
// adresses, les forfaits (une seule source, calculs recomptés, aucun objectif interne en public), la demande d'aperçu personnalisé
// (enregistrée avec ses détails, sans courriel en essai), les autres formulaires, l'indexation.
// Les parcours à l'écran (calculateur, formulaire en étapes) sont vérifiés à part, dans Chrome (essais/vitrine-ecran.py).
import http from "node:http";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const racine = new URL("..", import.meta.url).pathname, PORT = +process.env.PORT || 8787, HOTE = "localhost:" + PORT;
const MDP = readFileSync(racine + ".dev.vars", "utf8").match(/^ADMIN_PASSWORD=(.+)$/m)[1];
const F = JSON.parse(readFileSync(racine + "worker/forfaits.json", "utf8"));
const IP = `10.9.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`;
let reussis = 0; const rates = [];
async function essai(nom, f) { try { await f(); reussis++; } catch (e) { rates.push(nom); console.log("ÉCHEC", nom, "\n   ", String(e && e.message || e).split("\n").slice(0, 6).join("\n    ")); } }
// Chaque envoi de formulaire part d'une adresse différente : la limite de 5 envois par minute et par connexion est essayée ailleurs.
let envois = 0;
function appel(chemin, { method = "GET", cookie = "", form, entetes = {}, ip = chemin === "/api/contact" ? `10.8.${Math.floor(Math.random() * 250)}.${++envois}` : IP } = {}) {
  return new Promise((ok, ko) => {
    if (form) method = "POST";
    const corps = form ? new URLSearchParams(form).toString() : null;
    const h = { host: HOTE, "cf-connecting-ip": ip, ...entetes };
    if (cookie) h.cookie = cookie;
    if (method === "POST") { h.origin = "http://" + HOTE; h["content-type"] = "application/x-www-form-urlencoded"; h["content-length"] = Buffer.byteLength(corps || ""); }
    const r = http.request({ host: "127.0.0.1", port: PORT, path: chemin, method, headers: h }, (res) => {
      let t = ""; res.setEncoding("utf8"); res.on("data", (c) => (t += c));
      res.on("end", () => ok({ status: res.statusCode, headers: res.headers, texte: t, temoins: res.headers["set-cookie"] || [], json: () => JSON.parse(t) }));
    });
    r.on("error", ko); if (corps !== null) r.write(corps); r.end();
  });
}
const nu = (h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/’/g, "'").replace(/&nbsp;|\u00a0/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const PAGES = ["/", "/notre-service", "/forfaits", "/demande-apercu", "/engagements", "/a-propos", "/contact", "/partenaires", "/cybersecurite", "/conditions", "/confidentialite",
  "/site-web-restaurant-rimouski", "/site-web-salon-coiffure-rimouski", "/site-web-garage-rimouski", "/site-web-entrepreneur-construction-rimouski", "/site-web-boutique-rimouski",
  "/site-web-plombier-rimouski", "/site-web-electricien-rimouski", "/site-web-salon-esthetique-rimouski", "/site-web-clinique-rimouski", "/site-web-gite-auberge-rimouski", "/site-web-deneigement-paysagement-rimouski",
  "/creation-site-web-bas-saint-laurent", "/creation-site-web-mont-joli", "/creation-site-web-matane", "/creation-site-web-riviere-du-loup", "/creation-site-web-amqui", "/systeme-gestion-sur-mesure"];
const html = {};
const console_ = (await appel("/admin/login", { form: { password: MDP } })).temoins.map((c) => c.split(";")[0]).join("; ");

await essai("Chaque page répond, a un seul titre principal, un titre et une description uniques, et aucun script écrit dedans", async () => {
  const titres = new Set(), descriptions = new Set();
  for (const p of PAGES) {
    const r = await appel(p); assert.equal(r.status, 200, p); html[p] = r.texte;
    assert.match(r.headers["content-security-policy"], /script-src 'self';/, p);
    assert.equal((r.texte.match(/<h1[ >]/g) || []).length, 1, "un seul h1 : " + p);
    assert.ok(!/<script>/.test(r.texte) && !/ on[a-z]+="/.test(r.texte), "aucun script en ligne : " + p);
    const t = r.texte.match(/<title>(.*?)<\/title>/)[1], d = r.texte.match(/<meta name="description" content="(.*?)"/)[1];
    assert.ok(t.length >= 20 && t.length <= 95, "titre : " + p + " (" + t.length + ")"); assert.ok(d.length >= 70 && d.length <= 215, "description : " + p + " (" + d.length + ")");
    assert.ok(!titres.has(t), "titre en double : " + t); assert.ok(!descriptions.has(d), "description en double : " + p);
    titres.add(t); descriptions.add(d);
    assert.ok(/<html lang="fr-CA">/.test(r.texte) && /og:title/.test(r.texte) && /og:image/.test(r.texte), "langue et métadonnées sociales : " + p);
    for (const [, alt] of r.texte.matchAll(/<img\b(?![^>]*\balt=)[^>]*>/g)) assert.fail("image sans texte de remplacement : " + p + alt);
    // Une vraie photo ne paraît jamais sans son auteur et sa licence.
    const sansFigures = r.texte.replace(/<figure class="photo[^"]*">(.*?)<\/figure>/gs, (m, f) => { assert.match(f, /Photo : <a href="https:\/\/commons\.wikimedia\.org\/wiki\/File:[^"]+"[^>]*>[^<]+<\/a>, <a href="https:\/\/creativecommons\.org\/licenses\/[^"]+"/, "photo sans crédit : " + p); return ""; });
    assert.ok(!sansFigures.includes("/vues/photo-"), "photo hors d'une figure créditée : " + p);
  }
  assert.equal((await appel("/une-page-qui-n-existe-pas")).status, 404);
});

await essai("Navigation : Notre service, Forfaits, Engagements, À propos, Contact, Accès client et le bouton d'aperçu, sur chaque page", async () => {
  for (const p of PAGES) {
    const menu = html[p].match(/<ul class="menu" id="menu">(.*?)<\/ul>/)[1];
    assert.deepEqual([...menu.matchAll(/href="([^"]+)"/g)].map((m) => m[1]), ["/", "/notre-service", "/forfaits", "/engagements", "/a-propos", "/contact", "/client"], p);
    assert.match(html[p], /<a class="btn btn-rouge tete-btn" href="\/demande-apercu">/, p);
  }
  assert.match(html["/"], /href="\/partenaires"/, "les partenaires restent accessibles, hors du menu principal");
  // La preuve de propriété de Google Search Console reste sur l'accueil : sans elle, le site sort de Search Console.
  assert.match(html["/"], /<meta name="google-site-verification" content="[\w-]{40,}">/, "balise de Google Search Console");
});

await essai("Chaque lien interne mène à une page qui existe, et chaque ancre à un endroit qui existe", async () => {
  const vus = new Map(), page = async (c) => { if (!vus.has(c)) { let r = await appel(c); if (r.status === 307 || r.status === 308) r = await appel(r.headers.location); vus.set(c, r); } return vus.get(c); };
  let n = 0;
  for (const p of PAGES) for (const [, lien] of html[p].matchAll(/(?:href|src|srcset)="(\/[^"]*)"/g)) {   // les images et les scripts aussi
    const [chemin, ancre] = lien.split("#"), c = chemin.split("?")[0];
    if (c === "/client") continue;                                 // le portail : une autre application, essayée à part
    const r = await page(c); n++;
    assert.equal(r.status, 200, `${p} → ${lien}`);
    if (ancre) assert.ok(r.texte.includes(`id="${ancre}"`), `${p} → ${lien} : ancre introuvable`);
  }
  assert.ok(n > 250, "liens vérifiés : " + n);
});

await essai("Plus aucun commerce inventé en public : ni page, ni lien, ni image, ni mention", async () => {
  for (const p of PAGES) assert.ok(!/Bistro du Havre|Salon Marée|Garage Boréal|Café du Quai|Mécanique du Phare|Coiffure Embruns|commerce inventé|\/vitrines\/|généré(e)?s? par (IA|ordinateur)/i.test(html[p]), p);
  // Leurs anciennes adresses mènent, en une redirection permanente, à la page qui montre maintenant le service.
  for (const [de, vers] of [["/exemples/", "/notre-service"], ["/exemples", "/notre-service"], ["/exemples/bistro-du-havre", "/notre-service"], ["/exemples/salon-maree?cadre", "/notre-service"],
    ["/exemples/garage-boreal", "/notre-service"], ["/exemples/essentiel.html", "/notre-service"], ["/demo", "/notre-service#portail"], ["/demo.html", "/notre-service#portail"],
    ["/demo-salon", "/notre-service#portail"], ["/demo-garage", "/notre-service#portail"], ["/demo/portail?m=garage", "/notre-service#portail"], ["/demo/site", "/notre-service#portail"],
    ["/apres-la-mise-en-ligne", "/notre-service#apres"], ["/services", "/forfaits"], ["/faq", "/contact"]]) {
    const r = await appel(de); assert.equal(r.status, 301, de); assert.equal(new URL(r.headers.location).pathname + new URL(r.headers.location).hash, vers, de);
  }
  for (const f of ["/vitrines/bistro-du-havre.jpg", "/sur-mesure/bistro-du-havre/index.html", "/sur-mesure/essai-atelier/index.html"]) assert.equal((await appel(f)).status, 404, f);
  // Les polices des sites des clients vivent toujours sous /exemples/fonts/ : elles ne sont pas redirigées.
  assert.equal((await appel("/exemples/fonts/heros.woff")).status, 200);
  const plan = (await appel("/sitemap.xml")).texte;
  assert.ok(!/exemples|demo|apres-la-mise/.test(plan) && /notre-service/.test(plan) && /demande-apercu/.test(plan), "plan du site");
});

await essai("Premier écran : l'offre, le prix de départ, et le début de la demande d'aperçu", async () => {
  const h = html["/"], t = nu(h);
  assert.match(t, /On met votre commerce sur la carte\./);
  assert.match(t, new RegExp(`À partir de ${F.forfaits[0].mois} \\$ par mois`));
  assert.match(h, /<form class="depart" action="\/demande-apercu" method="get">.*name="commerce"/s);
  assert.ok(h.indexOf('class="depart"') < h.indexOf('class="bande"'), "la demande est dans le premier écran, avant toute autre section");
  assert.ok(!/iframe|bulle|texto de démonstration/i.test(h), "aucune conversation simulée, aucun site dans un cadre");
});

await essai("Forfaits : les prix publiés sont ceux de la source unique, et les calculs se recomptent", async () => {
  const t = nu(html["/forfaits"]), a = nu(html["/"]);
  for (const f of F.forfaits) {
    assert.ok(t.includes(f.nom), f.nom);
    if (f.mois === null) { assert.match(t, /Sur mesure.*Sur soumission/s); continue; }
    assert.ok(t.includes(`${f.mois} $ par mois`) && t.includes(`Création : ${f.creation} $`), `${f.nom} sur la page Forfaits`);
    assert.ok(t.includes(`Jusqu'à ${f.sections}`) && t.includes(`${f.modifs} par mois`), `${f.nom} : sections et modifications`);
    assert.ok(a.includes(`${f.mois} $ par mois`), `${f.nom} à l'accueil`);
  }
  const prix = JSON.parse(html["/forfaits"].match(/<script type="application\/json" id="prix">(.*?)<\/script>/)[1]);
  assert.deepEqual(prix.forfaits.map((p) => [p.k, p.m, p.c]), F.forfaits.filter((f) => f.mois !== null).map((f) => [f.cle, f.mois, f.creation]));
  assert.deepEqual(prix.options.map((o) => [o.k, o.m]), F.options.map((o) => [o.cle, o.mois]));
  // Les trois calculs écrits au long, recomptés ici à partir de la source.
  const P = Object.fromEntries(F.forfaits.map((f) => [f.cle, f])), O = Object.fromEntries(F.options.map((o) => [o.cle, o.mois]));
  for (const an of [P.essentiel.creation + 12 * P.essentiel.mois, P.professionnel.creation + 12 * (P.professionnel.mois + O.domaine), F.annuel.moisPayes * P.signature.mois + 12 * O.mention])
    assert.ok(t.includes(`${an} $`), "calcul publié : " + an);
  // Les objectifs internes de temps ne paraissent nulle part, et le fichier source n'est pas servi.
  for (const p of PAGES) assert.ok(!/"minutes"|minutes par modification|objectif interne/.test(html[p]), p);
  assert.equal((await appel("/worker/forfaits.json")).status, 404);
  // Ce que la directive exige de dire : la modification simple, le hors forfait sur prix accepté, les changements du commerçant, le sur-mesure.
  for (const x of [...F.modificationSimple.exemples, ...F.modificationSimple.exclus]) assert.ok(t.includes(x), x);
  assert.match(t, /Rien n'est fait ni facturé sans votre accord/);
  assert.match(t, /Vos propres changements ne comptent pas/);
  assert.match(t, /ne sont pas offertes d'emblée/);
  assert.match(t, /n'est pas un agenda en ligne/);
  assert.ok(!/Rendez-vous, \d|Entreprise \d|Boutique \d|45 \$|60 \$|75 \$|89 \$|30 jours de restauration|sur 30 jours/.test(t), "plus aucune trace des anciens forfaits");
});

await essai("Demande d'aperçu : enregistrée avec ses détails, visible dans la console, sans courriel en essai", async () => {
  const nom = "Essai aperçu " + Date.now();
  const bon = { sujet: "apercu", nom, commerce: "Atelier d'essai du site", secteur: "Boutique ou artisan", telephone: "418 555-0100", site_actuel: "exemple.test", reseaux: "facebook.com/essai",
    besoins: "Mes heures et mes prix.", infos: "Ouvert le samedi.", forfait: "professionnel", duree: "9000" };
  const r = await appel("/api/contact", { form: bon, entetes: { accept: "application/json" } });
  assert.equal(r.status, 200); assert.deepEqual(r.json(), { ok: true, essai: true });      // téléphone seul : accepté, et aucun courriel en préproduction
  const page = nu((await appel("/admin/messages", { cookie: console_ })).texte);
  assert.ok(page.includes(nom) && page.includes("Atelier d'essai du site") && page.includes("[Aperçu gratuit : Boutique ou artisan] Mes heures et mes prix."), "la demande est dans la console");
  // Sans JavaScript : le formulaire revient à la page de demande avec sa confirmation.
  const sans = await appel("/api/contact", { form: { ...bon, nom: nom + " bis", courriel: "essai@exemple.test", telephone: "" } });
  assert.equal(sans.status, 303); assert.match(sans.headers.location, /\/demande-apercu\?envoye=1&essai=1$/);
  // Refus : sans commerce, sans moyen de joindre, avec un courriel ou un téléphone incomplet.
  for (const [manque, motif] of [[{ commerce: "" }, /nom de votre commerce/], [{ nom: "" }, /votre nom/], [{ telephone: "" }, /téléphone ou un courriel/], [{ telephone: "555" }, /indicatif régional/], [{ courriel: "pas-un-courriel" }, /courriel semble incomplète/]]) {
    const x = await appel("/api/contact", { form: { ...bon, ...manque }, entetes: { accept: "application/json" } });
    assert.equal(x.status, 400, JSON.stringify(manque)); assert.match(x.json().error, motif);
  }
  // Le piège à robots et le filtre à pourriel répondent « reçu » sans rien promettre de plus.
  assert.deepEqual((await appel("/api/contact", { form: { ...bon, site_web: "http://robot.test" }, entetes: { accept: "application/json" } })).json(), { ok: true });
  assert.deepEqual((await appel("/api/contact", { form: { ...bon, duree: "400" }, entetes: { accept: "application/json" } })).json(), { ok: true });
});

await essai("Les autres formulaires gardent leurs règles : question, partenariat, et « Je veux ce site » depuis un aperçu", async () => {
  const base = { nom: "Essai contact", courriel: "essai@exemple.test", message: "Une question d'essai.", duree: "9000" }, j = { accept: "application/json" };
  assert.deepEqual((await appel("/api/contact", { form: { ...base, sujet: "question" }, entetes: j })).json(), { ok: true, essai: true });
  assert.deepEqual((await appel("/api/contact", { form: { ...base, sujet: "partenariat", genre: "Photographe ou vidéaste", entreprise: "Studio d'essai" }, entetes: j })).json(), { ok: true, essai: true });
  assert.deepEqual((await appel("/api/contact", { form: { ...base, sujet: "site" }, entetes: j })).json(), { ok: true, essai: true });
  assert.equal((await appel("/api/contact", { form: { ...base, sujet: "question", message: "" }, entetes: j })).status, 400, "une question sans message est refusée");
  assert.equal((await appel("/api/contact", { form: { ...base, sujet: "question", courriel: "" }, entetes: j })).status, 400, "une question sans courriel est refusée");
  const sans = await appel("/api/contact", { form: { ...base, sujet: "question" } });
  assert.equal(sans.status, 303); assert.match(sans.headers.location, /\/contact\?envoye=1&essai=1#contact$/);
  const page = nu((await appel("/admin/messages", { cookie: console_ })).texte);
  assert.ok(page.includes("[Partenariat : Photographe ou vidéaste]") && page.includes("[Je veux ce site]"));
});

await essai("Textes : aucune promesse fausse (30 jours, courriel au commerçant), aucun nom de personne, un seul courriel", async () => {
  for (const p of PAGES) {
    const t = nu(html[p]);
    assert.ok(!/30 derniers jours|sur 30 jours|Un courriel à chaque demande|vous recevez un courriel|infolettre/i.test(t), p);
    assert.ok(!/garanti(e|s)? (de|des) (ventes|clients|résultats)|première page de Google/i.test(t), p);
    for (const [c] of html[p].matchAll(/[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]{2,}/gi)) assert.ok(c === "studioatlasrimouski@gmail.com" || c === "nom@domaine.com", p + " : " + c);
    assert.ok(!/\b\d{3}[ -]\d{3}-\d{4}\b/.test(t), "aucun numéro de téléphone : " + p);
  }
  assert.match(nu(html["/cybersecurite"]), /7 derniers jours/);
  assert.match(nu(html["/engagements"]), /60 derniers états.*7 derniers jours/s);
  assert.match(nu(html["/demande-apercu"]), /On vous répond en un jour ouvrable.*On confirme le délai avec vous/s);
});

await essai("Indexation : la préproduction locale n'ouvre rien aux moteurs par erreur, et le plan du site ne liste que des pages publiques", async () => {
  const plan = (await appel("/sitemap.xml")).texte, adresses = [...plan.matchAll(/<loc>https:\/\/studioatlasrimouski\.ca([^<]*)<\/loc>/g)].map((m) => m[1] || "/");
  assert.deepEqual(adresses.sort(), [...PAGES].sort());
  const robots = (await appel("/robots.txt")).texte;
  for (const x of ["/admin", "/api/", "/client", "/employee", "/apercu/"]) assert.ok(robots.includes("Disallow: " + x), x);
  assert.match(html["/"], /<link rel="canonical" href="https:\/\/studioatlasrimouski\.ca\/">/);
  assert.match((await appel("/une-page-qui-n-existe-pas")).texte, /<meta name="robots" content="noindex">/);
});

console.log(rates.length ? `\n${rates.length} essai(s) raté(s) sur ${reussis + rates.length}` : `\nSite public : ${reussis} essais réussis`);
process.exit(rates.length ? 1 : 0);
