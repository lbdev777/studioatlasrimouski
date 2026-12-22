// Essais du site public (phase 2, M09 à M17), contre le vrai moteur lancé sur le poste (voir essais/lancer.sh).
// Ce qui est vérifié : chaque page et chaque lien interne, les trois sites de démonstration et leur lien avec le bureau des employés,
// les listes modifiables, les prix (une seule source, trois calculs recomptés), les formulaires en essai (aucun courriel), l'indexation.
// Les parcours à l'écran (calculateur, textos de démonstration, demandes d'essai) sont vérifiés à part, dans Chrome (essais/vitrine-ecran.py).
import http from "node:http";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const racine = new URL("..", import.meta.url).pathname;
const MDP = readFileSync(racine + ".dev.vars", "utf8").match(/^ADMIN_PASSWORD=(.+)$/m)[1];
const IP = `10.9.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`;
let reussis = 0; const rates = [];
async function essai(nom, f) { try { await f(); reussis++; } catch (e) { rates.push(nom); console.log("ÉCHEC", nom, "\n   ", String(e && e.message || e).split("\n").slice(0, 6).join("\n    ")); } }
function appel(chemin, { method = "GET", cookie = "", form, json, entetes = {}, ip = IP } = {}) {
  return new Promise((ok, ko) => {
    if (form || json !== undefined) method = "POST";
    const corps = form ? new URLSearchParams(form).toString() : json !== undefined ? JSON.stringify(json) : null;
    const h = { host: "localhost:8787", "cf-connecting-ip": ip, ...entetes };
    if (cookie) h.cookie = cookie;
    if (method === "POST") { h.origin = "http://localhost:8787"; h["content-type"] = form ? "application/x-www-form-urlencoded" : "application/json"; h["content-length"] = Buffer.byteLength(corps || ""); }
    const r = http.request({ host: "127.0.0.1", port: 8787, path: chemin, method, headers: h }, (res) => {
      let t = ""; res.setEncoding("utf8"); res.on("data", (c) => (t += c));
      res.on("end", () => ok({ status: res.statusCode, headers: res.headers, texte: t, temoins: res.headers["set-cookie"] || [], json: () => JSON.parse(t) }));
    });
    r.on("error", ko); if (corps !== null) r.write(corps); r.end();
  });
}
const valeur = (temoins, nom) => (temoins.find((c) => c.startsWith(nom + "=")) || "").split(";")[0];
const PAGES = ["/", "/forfaits", "/exemples/", "/engagements", "/apres-la-mise-en-ligne", "/partenaires", "/contact", "/demo", "/demo-garage", "/demo-salon",
  "/a-propos", "/cybersecurite", "/conditions", "/confidentialite", "/site-web-restaurant-rimouski", "/site-web-salon-coiffure-rimouski", "/site-web-garage-rimouski",
  "/site-web-entrepreneur-construction-rimouski", "/site-web-boutique-rimouski"];
const VITRINES = ["bistro-du-havre", "salon-maree", "garage-boreal"];
const html = {};
// Le bureau des employés, ouvert par le propriétaire. remise() remet le Bistro du Havre à ses valeurs d'origine, même après un essai interrompu.
let bureau = valeur((await appel("/admin/login", { form: { password: MDP, suite: "/employee" } })).temoins, "atlas_bureau");
const bistro = async () => (await appel("/employee/etat", { cookie: bureau })).json().sites.find((x) => x.slug === "vitrine-bistro-du-havre");
async function remise() {
  const s = await bistro(); if (!s) return;
  const e = (await appel(`/employee/sites/${s.id}/edition`, { cookie: bureau })).json(), d = Object.fromEntries(e.mesure.map((f) => [f.cle, f.defaut]));
  if (!e.brouillon && e.mesure.every((f) => !Object.hasOwn(e.publie.mesure || {}, f.cle) || e.publie.mesure[f.cle] === f.defaut)) return;
  const b = await appel(`/employee/sites/${s.id}/brouillon`, { cookie: bureau, json: { rev: e.brouillon ? e.brouillon.rev : 0, c: { mesure: d } } });
  await appel(`/employee/sites/${s.id}/publier`, { cookie: bureau, json: { rev: b.json().rev } });
}
await remise();

await essai("M09 à M16 · chaque page répond, a un seul titre principal, un titre et une description uniques, et aucun script écrit dedans", async () => {
  const titres = new Set(), descriptions = new Set();
  for (const p of PAGES) {
    const r = await appel(p); assert.equal(r.status, 200, p); html[p] = r.texte;
    assert.match(r.headers["content-security-policy"], /script-src 'self';/, p);
    assert.equal((r.texte.match(/<h1[ >]/g) || []).length, 1, "un seul h1 : " + p);
    assert.ok(!/<script>/.test(r.texte) && !/ on[a-z]+="/.test(r.texte), "aucun script en ligne : " + p);
    const t = r.texte.match(/<title>(.*?)<\/title>/)[1], d = r.texte.match(/<meta name="description" content="(.*?)"/)[1];
    assert.ok(t.length >= 20 && t.length <= 95, "titre : " + p + " (" + t.length + ")"); assert.ok(d.length >= 70 && d.length <= 190, "description : " + p + " (" + d.length + ")");
    if (!/^\/demo-/.test(p)) { assert.ok(!titres.has(t), "titre en double : " + t); assert.ok(!descriptions.has(d), "description en double : " + p); }
    titres.add(t); descriptions.add(d);
    assert.ok(/<html lang="fr-CA">/.test(r.texte) && /og:title/.test(r.texte) && /og:image/.test(r.texte), "langue et métadonnées sociales : " + p);
    for (const [, alt] of r.texte.matchAll(/<img\b(?![^>]*\balt=)[^>]*>/g)) assert.fail("image sans texte de remplacement : " + p + alt);
  }
  assert.equal((await appel("/une-page-qui-n-existe-pas")).status, 404);
});

await essai("M14, M17 · aucun lien interne brisé, et chaque ancre mène à une section qui existe", async () => {
  const vus = new Map();
  const page = async (chemin) => { if (!vus.has(chemin)) { let r = await appel(chemin); if (r.status === 301 || r.status === 303) r = await appel(r.headers.location.replace("http://localhost:8787", "")); vus.set(chemin, r); } return vus.get(chemin); };
  let n = 0;
  for (const p of [...PAGES, ...VITRINES.map((v) => "/exemples/" + v)]) {
    const source = html[p] || (await page(p)).texte;
    for (const [, lien] of source.matchAll(/href="([^"]+)"/g)) {
      if (/^(mailto:|tel:|https?:|data:)/.test(lien)) { assert.ok(!/^https?:/.test(lien) || /^https:\/\/studioatlasrimouski\.ca\//.test(lien), "lien externe inattendu dans " + p + " : " + lien); continue; }
      const [chemin, ancre] = lien.replace(/&amp;/g, "&").split("#"), cible = chemin.split("?")[0] || p;
      if (/\.(css|svg|woff2?|png|jpg)$/.test(cible)) continue;
      assert.ok(!/\.html$/.test(cible), "lien vers une adresse qui redirige (.html) dans " + p + " : " + lien);
      const r = await page(cible); n++;
      assert.equal(r.status, 200, "lien brisé dans " + p + " : " + lien);
      if (ancre) assert.ok(new RegExp('id="' + ancre + '"').test(r.texte), "ancre introuvable dans " + p + " : " + lien);
    }
  }
  assert.ok(n > 300, "liens vérifiés : " + n);
  for (const [vieux, neuf] of [["/exemples/essentiel.html", "/exemples/garage-boreal"], ["/exemples/rendez-vous.html", "/exemples/salon-maree"], ["/exemples/professionnel.html", "/exemples/bistro-du-havre"], ["/exemples/boutique.html", "/exemples/"]]) {
    const r = await appel(vieux); assert.equal(r.status, 301, vieux); assert.ok(r.headers.location.endsWith(neuf), vieux);
  }
});

await essai("M10 · les prix viennent d'une seule liste : tableau, calculateur, accueil et calculs écrits disent la même chose", async () => {
  const f = html["/forfaits"], prix = JSON.parse(f.match(/<script type="application\/json" id="prix">(.*?)<\/script>/)[1]);
  assert.deepEqual(prix.forfaits.map((p) => [p.n, p.m, p.c]), [["Essentiel", 30, 99], ["Rendez-vous", 45, 149], ["Professionnel", 60, 199], ["Entreprise", 75, 249], ["Boutique", 89, 349]], "les prix approuvés, inchangés");
  const o = Object.fromEntries(prix.options.map((x) => [x.k, x]));
  assert.deepEqual([o.domaine.m, o.mention.m, o.banniere.m, o.google.m, o.courriel.m, o.prioritaire.m, o.reservations.m, o.reservations.c, o.commandes.m, o.commandes.c, o.page.c, o.page.m, o.qr.c, o.anglais.pct], [4, 5, 3, 15, 3, 10, 10, 49, 15, 99, 49, 10, 19, 50]);
  // Le même calcul que la page, refait ici à la main.
  const cout = (k, opts, annuel = false, apercu = false) => { const p = prix.forfaits.find((x) => x.k === k); let mens = p.m, instal = 0; for (const c of opts) { if (o[c].pct) { mens += p.m * o[c].pct / 100; instal += p.c * o[c].pct / 100; } else { mens += o[c].m; instal += o[c].c; } }
    const depart = (annuel || (apercu && k === "essentiel") ? 0 : p.c) + instal; return [depart, mens, annuel ? p.m * 10 + (mens - p.m) * 12 + instal : depart + mens * 12]; };
  assert.deepEqual(cout("rendez-vous", ["domaine"]), [149, 49, 737]);
  assert.deepEqual(cout("professionnel", ["domaine", "banniere", "reservations"]), [248, 77, 1172]);
  assert.deepEqual(cout("essentiel", ["mention"], false, true), [0, 35, 420]);
  assert.deepEqual([cout("rendez-vous", ["domaine"], true)[2], cout("professionnel", ["domaine", "banniere", "reservations"], true)[2]], [498, 853]);
  const net = f.replace(/\u00a0/g, " ");
  for (const preuve of ["149 $ + 12 × 49 $ = 737 $", "248 $ + 12 × 77 $ = 1 172 $", "12 × 35 $ = 420 $", "Payé à l'année : 498 $", "Payé à l'année : 853 $"]) assert.ok(net.includes(preuve), "calcul écrit : " + preuve);
  for (const p of prix.forfaits) { assert.ok(net.includes(`<td class="">${p.m} $</td>`), "tableau : " + p.n); assert.ok(html["/"].replace(/\u00a0/g, " ").includes(`<div class="prix">${p.m} $`), "accueil : " + p.n); }
  for (const p of PAGES) { assert.ok(!/95 \$|autre agence|3 998/.test(html[p].replace(/\u00a0/g, " ")), "aucune comparaison avec un concurrent : " + p); assert.ok(!/gratuit pour toujours|garanti(e)? à vie|n° ?1|numéro un/i.test(html[p]), p); }
  for (const lien of ["/contact?sujet=forfait&amp;forfait=Professionnel#apercu", 'id="t-go"']) assert.ok(f.includes(lien), "le bouton de sélection mène à la demande : " + lien);
});

await essai("M11 à M13 · les trois sites de démonstration : contenu par défaut, bandeau honnête, hors des moteurs, affichables seulement chez nous", async () => {
  const attendu = { "bistro-du-havre": ["Chaudrée de palourdes", "9,50 $", "Réserver une table", "Chercher un plat"], "salon-maree": ["Carré lisse", "Coupe femme", "48 $", "Demander un rendez-vous"], "garage-boreal": ["Ça grince quand je freine", "Pose de pneus", "60 $", "Votre véhicule"] };
  const polices = new Set(), fonds = new Set();
  for (const v of VITRINES) {
    const r = await appel("/exemples/" + v); assert.equal(r.status, 200, v);
    for (const t of attendu[v]) assert.ok(r.texte.includes(t), v + " : " + t);
    assert.ok(r.texte.includes("Démonstration") && r.texte.includes("commerce inventé") && r.texte.includes("Retour aux exemples") && r.texte.includes("n&#39;existe pas") === false && /n'existe pas\. Votre commerce, oui\./.test(r.texte), "bandeau et fin honnêtes : " + v);
    assert.equal(r.headers["x-robots-tag"], "noindex, follow"); assert.ok(r.texte.includes('<meta name="robots" content="noindex, follow">'));
    assert.match(r.headers["content-security-policy"], /frame-ancestors 'self'/); assert.equal(r.headers["x-frame-options"], "SAMEORIGIN");
    assert.ok(!/\{\{|\{[1-9n]\}|\{\?/.test(r.texte.replace(/<script[\s\S]*?<\/script>/g, "")), "aucun repère de gabarit oublié : " + v);
    assert.ok(/Rien n\\?'a été envoyé/.test(r.texte) && !/action="\/api\//.test(r.texte), "les demandes d'essai n'envoient rien : " + v);
    polices.add(r.texte.match(/body\{font:[^}]*?(\w[\w ]*),/)[1]); fonds.add(r.texte.match(/<meta name="theme-color" content="(#\w+)"/)[1]);
    const c = await appel("/exemples/" + v + "?cadre"); assert.equal(c.status, 200);
    assert.ok(!c.texte.includes("sa-demo") && !c.texte.includes("sa-finale") && c.texte.includes('e.data.atlas!=="texto"'), "dans le cadre de l'accueil : sans bandeau, avec l'écoute des textos : " + v);
  }
  assert.equal(polices.size, 3, "trois familles de caractères différentes"); assert.equal(fonds.size, 3, "trois couleurs de fond différentes");
  assert.equal((await appel("/exemples/inconnu")).status, 404); assert.equal((await appel("/sur-mesure/bistro-du-havre/index.html")).status, 404, "le gabarit brut n'est pas servi");
  assert.equal((await appel("/exemples/bistro-du-havre", { form: { x: "1" } })).status !== 200, true, "aucun envoi accepté");
  const essais = JSON.parse(html["/"].match(/<script type="application\/json" id="essai-donnees">(.*?)<\/script>/)[1]);
  for (const m of essais) { const page = (await appel(m.adresse)).texte; for (const t of m.textos) assert.ok(page.includes(`data-demo="${t.cible}"`), "le texto de l'accueil vise un élément qui existe : " + m.id + " / " + t.cible); }
});

await essai("M11 à M13 + phase 1 · un site de démonstration se modifie depuis le bureau des employés : brouillon, publication, puis retour en arrière", async () => {
  const s = await bistro(); assert.ok(s && s.mesure, "le Bistro du Havre est dans le bureau, comme page sur mesure");
  const e = (await appel(`/employee/sites/${s.id}/edition`, { cookie: bureau })).json();
  assert.deepEqual(e.mesure.map((f) => f.cle), ["annonce", "accroche", "telephone", "plat-du-jour", "entrees", "plats", "desserts", "boissons", "horaire"], "les champs modifiables viennent de la page");
  const liste = "Soupe <b>du jour</b> | {{champ:telephone}} {{FIN}} | 7 $\nHuîtres (6) | Mignonnette | 18 $ | d-tartare";
  const b = await appel(`/employee/sites/${s.id}/brouillon`, { cookie: bureau, json: { rev: e.brouillon ? e.brouillon.rev : 0, c: { mesure: { entrees: liste, annonce: "Fermé le 24 décembre" } } } }); assert.equal(b.status, 200, b.texte);
  assert.ok(!(await appel("/exemples/bistro-du-havre")).texte.includes("Huîtres (6)"), "un brouillon ne change pas le site public");
  const p = (await appel(`/employee/sites/${s.id}/publier`, { cookie: bureau, json: { rev: b.json().rev } })).json(); assert.equal(p.ok, true, JSON.stringify(p)); assert.equal(p.problemes, 0, "Atlas Monitor ne trouve aucun lien brisé dans la page");
  const pub = (await appel("/exemples/bistro-du-havre")).texte;
  assert.ok(pub.includes("Huîtres (6)") && pub.includes("18 $") && pub.includes("/img/bistro/d-tartare.jpg") && pub.includes("Fermé le 24 décembre"), "la publication paraît sur le site public");
  assert.ok(pub.includes("Soupe &lt;b&gt;du jour&lt;/b&gt;") && !pub.includes("<b>du jour</b>"), "le texte saisi reste du texte");
  assert.ok(pub.includes("{{champ:telephone}} {{FIN}}") && (pub.match(/<section class="sa-finale"/g) || []).length === 1, "un repère tapé dans un champ n'est pas réinterprété");
  assert.ok(!pub.includes("Chaudrée de palourdes"), "la liste remplace bien l'ancienne");
  const v = (await appel(`/employee/sites/${s.id}/versions`, { cookie: bureau })).json(); assert.ok(v.length >= 1 && /^Publication/.test(v[0].resume), "une version est gardée");
  const rest = await appel(`/employee/sites/${s.id}/restaurer`, { cookie: bureau, json: { version: v[0].id } }); assert.equal(rest.status, 200, rest.texte);
  const apres = (await appel("/exemples/bistro-du-havre")).texte; assert.ok(apres.includes("Chaudrée de palourdes") && !apres.includes("Huîtres (6)"), "la restauration remet la carte d'origine");
});
await remise();

await essai("M16 · formulaires en essai : la demande est gardée dans la console avec son sujet, et aucun courriel réel ne part", async () => {
  const marque = "essai-" + Date.now();
  const base = { nom: "Camille Essai", entreprise: "Studio Photo Essai", courriel: "camille@exemple.test", telephone: "", duree: "9000", site_web: "" };
  const r = await appel("/api/contact", { form: { ...base, sujet: "partenariat", genre: "Photographe ou vidéaste", message: "Je photographie des restaurants. " + marque }, entetes: { accept: "application/json" } });
  assert.equal(r.status, 200, r.texte); assert.deepEqual(r.json(), { ok: true, essai: true }, "environnement d'essai : enregistré, sans courriel");
  const a = await appel("/api/contact", { form: { ...base, sujet: "apercu", message: "Un aperçu pour mon commerce. " + marque }, entetes: { accept: "application/json" } }); assert.deepEqual(a.json(), { ok: true, essai: true });
  const sans = await appel("/api/contact", { form: { ...base, sujet: "n'importe quoi<script>", message: "Sujet inconnu. " + marque } }); assert.equal(sans.status, 303); assert.ok(sans.headers.location.includes("envoye=1&essai=1"), "sans JavaScript : retour à la page, avec la mention d'essai");
  const admin = valeur((await appel("/admin/login", { form: { password: MDP } })).temoins, "atlas_admin");
  const m = (await appel("/admin/messages", { cookie: admin })).texte;
  assert.ok(m.includes("[Partenariat : Photographe ou vidéaste] Je photographie des restaurants. " + marque), "le sujet et le genre de partenaire sont devant le message");
  assert.ok(m.includes("[Aperçu gratuit] Un aperçu pour mon commerce. " + marque) && m.includes("Sujet inconnu. " + marque) && !m.includes("[n'importe"), "un sujet inconnu est ignoré");
  const mauvais = await appel("/api/contact", { form: { ...base, courriel: "pas-un-courriel", message: "x" }, entetes: { accept: "application/json" } }); assert.equal(mauvais.status, 400); assert.match(mauvais.json().error, /courriel/);
  const piege = await appel("/api/contact", { form: { ...base, site_web: "http://robot.example", message: "Robot " + marque }, entetes: { accept: "application/json" } }); assert.equal(piege.json().ok, true);
  assert.ok(!(await appel("/admin/messages", { cookie: admin })).texte.includes("Robot " + marque), "le champ piège écarte les robots");
  for (const p of ["/", "/contact", "/partenaires"]) assert.ok(/<form class="formulaire" action="\/api\/contact" method="post" data-envoi="/.test(html[p]) && html[p].includes('name="site_web"'), "formulaire réel et protégé : " + p);
  assert.ok(!/commission de|% de commission|\d+ ?% par/.test(html["/partenaires"]), "aucune commission promise");
});

await essai("M17 · la préproduction ne peut pas être indexée ; la production garde son plan du site", async () => {
  const worker = (await import("../worker/index.js")).default, ctx = { waitUntil() {} };
  const ASSETS = { fetch: async () => new Response("<p>x</p>", { headers: { "content-type": "text/html" } }) };
  const pre = { ASSETS, HOTE_PREPROD: "essai-preprod.example" };
  let r = await worker.fetch(new Request("https://essai-preprod.example/robots.txt"), pre, ctx); assert.equal(await r.text(), "User-agent: *\nDisallow: /\n");
  r = await worker.fetch(new Request("https://essai-preprod.example/forfaits.html"), pre, ctx); assert.equal(r.headers.get("x-robots-tag"), "noindex, nofollow");
  r = await worker.fetch(new Request("https://studioatlasrimouski.ca/forfaits.html"), { ASSETS }, ctx); assert.equal(r.headers.get("x-robots-tag"), null, "la production reste indexable");
  const plan = readFileSync(racine + "sitemap.xml", "utf8"), robots = readFileSync(racine + "robots.txt", "utf8");
  for (const p of ["/", "/forfaits", "/exemples/", "/engagements", "/apres-la-mise-en-ligne", "/partenaires", "/contact"]) assert.ok(plan.includes(`<loc>https://studioatlasrimouski.ca${p}</loc>`), "plan du site : " + p);
  assert.ok(!/exemples\/(bistro|salon|garage)|404|demo-garage/.test(plan), "les démonstrations et les pages hors index ne sont pas dans le plan");
  for (const l of ["Disallow: /admin", "Disallow: /employee", "Disallow: /client", "Disallow: /api/"]) assert.ok(robots.includes(l), l);
});

console.log(`${reussis} essais du site public réussis, ${rates.length} ratés${rates.length ? " : " + rates.join(" ; ") : ""}`);
process.exit(rates.length ? 1 : 0);
