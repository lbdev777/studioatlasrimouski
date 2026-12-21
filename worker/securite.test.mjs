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
