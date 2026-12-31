// Vérifie les en-têtes de sécurité, la limite des formulaires et l'adresse d'image mal formée.
import assert from "node:assert/strict";
import worker from "./index.js";
const compte = {};
const env = {
  ASSETS: { fetch: async () => new Response("<h1>ok</h1>", { headers: { "content-type": "text/html" } }) },
  IMAGES: { get: async () => null },
  LIMITE: { limit: async ({ key }) => ({ success: (compte[key] = (compte[key] || 0) + 1) <= 5 }) },
};
const ctx = { waitUntil() {} };
const get = (p, init) => worker.fetch(new Request("https://studioatlasrimouski.ca" + p, init), env, ctx);

let r = await get("/");
assert.equal(r.headers.get("x-frame-options"), "SAMEORIGIN");
assert.equal(r.headers.get("strict-transport-security"), "max-age=31536000");
assert.match(r.headers.get("content-security-policy"), /frame-ancestors 'self'/);

r = await get("/admin");                       // l'admin garde ses en-têtes plus stricts
assert.equal(r.headers.get("x-frame-options"), "DENY");

r = await get("/img/%zz.jpg");                 // plus d'exception
assert.equal(r.status, 404);

const envoi = () => get("/api/contact", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "1.2.3.4" }, body: JSON.stringify({ site_web: "robot" }) });
for (let i = 0; i < 5; i++) assert.notEqual((await envoi()).status, 429);
assert.equal((await envoi()).status, 429);

console.log("ok : en-têtes, admin DENY, image mal formée 404, 6e envoi bloqué (429)");

// Pages statiques : CSP stricte, et chaque script écrit dans une page est permis (sinon il serait bloqué en ligne).
import { SCRIPTS_PERMIS } from "./index.js";
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
const racine = new URL("..", import.meta.url).pathname;
const pages = [...readdirSync(racine).filter((f) => f.endsWith(".html")), ...readdirSync(racine + "exemples").filter((f) => f.endsWith(".html")).map((f) => "exemples/" + f)];
for (const f of pages) for (const [, js] of readFileSync(racine + f, "utf8").matchAll(/<script>([\s\S]*?)<\/script>/g))
  assert.ok(SCRIPTS_PERMIS.includes("sha256-" + createHash("sha256").update(js).digest("base64")), "script non permis dans " + f);
const envHtml = { ...env, ASSETS: { fetch: async () => new Response("<p>x</p>", { headers: { "content-type": "text/html" } }) } };
r = await worker.fetch(new Request("https://studioatlasrimouski.ca/forfaits.html"), envHtml, ctx);
assert.match(r.headers.get("content-security-policy"), /script-src 'self';/); // phase 2 : aucun script en ligne, donc aucune empreinte
r = await worker.fetch(new Request("https://studioatlasrimouski.ca/api/contact", { method: "OPTIONS", headers: { origin: "https://lbdev777.github.io" } }), env, ctx);
assert.equal(r.headers.get("access-control-allow-origin"), null);
console.log("ok : CSP stricte sur", pages.length, "pages, CORS limité au domaine");

// L'adresse technique workers.dev ne donne pas accès à l'admin : elle contournerait Cloudflare Access.
r = await worker.fetch(new Request("https://studioatlasrimouski.1608qc.workers.dev/admin"), env, ctx);
assert.ok(r.status === 503 || r.status === 404, "workers.dev ne doit pas servir l'admin");
assert.ok(!(await r.text()).includes("Admin Studio Atlas"));
r = await worker.fetch(new Request("https://preprod.exemple.workers.dev/"), { ...env, HOTE_PREPROD: "preprod.exemple.workers.dev" }, ctx);
assert.equal(r.status, 200);
console.log("ok : workers.dev fermé, hôte de préproduction reconnu seulement s'il est déclaré");

// Une barre oblique à la fin ne contourne pas la limite d'envoi, et un sous-domaine inconnu n'est pas le site du studio.
const connexion = (chemin) => get(chemin, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "cf-connecting-ip": "5.6.7.8" }, body: "password=x" });
for (let i = 0; i < 5; i++) await connexion("/admin/login/");
assert.equal((await connexion("/admin/login/")).status, 429);
assert.equal((await connexion("/admin/login//")).status, 429);
r = await worker.fetch(new Request("https://autre.studioatlasrimouski.ca/admin"), env, ctx);
assert.ok(!(await r.text()).includes("Admin Studio Atlas") && r.status !== 200, "un sous-domaine inconnu ne doit pas servir l'admin");
console.log("ok : limite d'envoi insensible à la barre oblique finale, sous-domaine inconnu refusé");

// Phase 3 : les démonstrations publiques (commerces inventés) sont retirées. Leurs anciennes adresses mènent à « Notre service ».
for (const ancienne of ["/demo/portail?m=garage", "/demo", "/exemples/bistro-du-havre", "/exemples/"]) {
  r = await get(ancienne);
  assert.equal(r.status, 301, ancienne); assert.match(r.headers.get("location"), /\/notre-service/, ancienne);
}
console.log("ok : anciennes démonstrations redirigées, plus aucune page de commerce inventé");

// Un envoi public trop gros est refusé avant d'être lu, que sa longueur soit annoncée ou non. Un envoi normal passe.
const gros = "x".repeat(70000);
r = await get("/api/contact", { method: "POST", headers: { "content-type": "application/json", "content-length": String(gros.length), "cf-connecting-ip": "9.9.9.1" }, body: gros });
assert.equal(r.status, 413);
r = await get("/api/contact", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "9.9.9.2" }, body: gros });   // sans longueur annoncée
assert.equal(r.status, 413);
r = await get("/api/contact", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "9.9.9.3" }, body: JSON.stringify({ site_web: "robot" }) });
assert.ok(r.status === 200 || r.status === 303, "un envoi normal sans longueur annoncée doit être traité comme avant");   // ici : un robot, ignoré poliment
console.log("ok : envoi public plafonné à 64 000 octets, avec ou sans longueur annoncée");
