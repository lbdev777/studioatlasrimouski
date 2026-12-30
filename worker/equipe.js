// Équipe du studio : un compte par employé, mot de passe et double vérification (TOTP), sites assignés et droits.
// Le propriétaire gère l'équipe dans la console (/admin/equipe). Un employé n'entre jamais dans la console :
// sa session ne vaut que sous /employee, et chaque droit est revérifié ici, côté serveur, à chaque requête.
import * as A from "./acces.js";
import { secret } from "./courriel.js";
import { hmac, safeEqual, getCookie, isLogged, COOKIE_BUREAU } from "./admin.js";
import { JOURS, okHeure } from "./sites.js";

const enc = new TextEncoder();
const TZ = "America/Toronto";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const quand = (ts) => new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }).format(new Date(ts));
export const COOKIE_EQUIPE = "atlas_equipe";
const SESSION = 12 * 36e5, ACTIVATION = 72 * 36e5;
// Cinq droits distincts. « voir » est la lecture seule ; les autres s'ajoutent un par un.
export const DROITS = [
  ["voir", "Consulter", "voir ses sites, leurs alertes et leurs dossiers"],
  ["brouillon", "Préparer un brouillon", "modifier un site dans l'éditeur, sans rien mettre en ligne"],
  ["modifier", "Traiter les dossiers", "prendre une intervention en charge, la corriger, la noter, la fermer"],
  ["publier", "Publier", "mettre un brouillon en ligne"],
  ["restaurer", "Restaurer", "remettre un site à une version précédente"],
];
const TOUS = DROITS.map((d) => d[0]);

// ---------- double vérification : TOTP (RFC 6238, SHA-1, 30 secondes, 6 chiffres), compatible avec toutes les applications ----------
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const b32 = (o) => { let bits = "", s = ""; for (const x of o) bits += x.toString(2).padStart(8, "0"); for (let i = 0; i < bits.length; i += 5) s += B32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)]; return s; };
export async function codeTotp(secret, pas) {
  const cle = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const m = new Uint8Array(8); new DataView(m.buffer).setUint32(4, pas);
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", cle, m)), o = h[19] & 15;
  return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, "0");
}
// La clé TOTP doit pouvoir être relue pour vérifier un code : elle est donc chiffrée (AES-GCM), jamais gardée en clair.
// La clé de chiffrement dérive du secret CLE_TOTP, distinct du mot de passe de la console (qui sert encore tant que ce secret n'est pas posé).
async function cleSecrets(env) {
  const base = await crypto.subtle.importKey("raw", enc.encode(secret(env, "CLE_TOTP")), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode("atlas-equipe"), info: enc.encode("totp") }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function sceller(env, octets) { const iv = crypto.getRandomValues(new Uint8Array(12)); return A.b64u(iv) + "." + A.b64u(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cleSecrets(env), octets)); }
async function desceller(env, t) { const [iv, c] = String(t).split("."); return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: A.deb64u(iv) }, await cleSecrets(env), A.deb64u(c))); }
// Retourne le pas de temps du code s'il est bon et n'a jamais servi, sinon 0.
async function totpBon(env, e, code) {
  if (!e || !e.totp || !/^\d{6}$/.test(code)) return 0;
  let secret; try { secret = await desceller(env, e.totp); } catch { return 0; }
  const t = Math.floor(Date.now() / 30000);
  for (const pas of [t, t - 1, t + 1]) if (pas > e.totp_pas && safeEqual(await codeTotp(secret, pas), code)) return pas;
  return 0;
}

// ---------- qui est là ----------
// Le propriétaire entre par la console (témoin atlas_bureau) : il voit tout et peut tout. Un employé a sa propre session.
export async function identite(request, env) {
  if (await isLogged(request, env, COOKIE_BUREAU)) return { proprio: true, id: 0, nom: "Propriétaire", acteur: "studio", droits: new Set(TOUS), service: "{}" };
  const j = getCookie(request, COOKIE_EQUIPE);
  if (!j || !env.DB) return null;
  const e = await env.DB.prepare("SELECT e.* FROM sessions_equipe s JOIN employes e ON e.id = s.employe_id WHERE s.id_h = ? AND s.expire > ? AND s.generation = e.generation AND e.actif = 1").bind(await A.empreinte(j), Date.now()).first();
  return e ? personne(e) : null;
}
// L'historique suit le numéro du compte : deux personnes du même nom, ou un nom corrigé, ne se confondent pas.
const acteurDe = (e) => `employe:${e.id}:${e.nom}`;
const personne = (e) => ({ proprio: false, id: e.id, nom: e.nom, acteur: acteurDe(e), droits: new Set(String(e.droits).split(",").filter((d) => TOUS.includes(d))), generation: e.generation, service: e.service });
// Un droit sur un site : il faut le droit ET que le site soit assigné à cette personne.
export async function peut(env, qui, siteId, droit) {
  if (!qui || !qui.droits.has(droit)) return false;
  return qui.proprio || !!(await env.DB.prepare("SELECT 1 FROM affectations WHERE employe_id = ? AND site_id = ?").bind(qui.id, siteId).first());
}
// Jeton d'aperçu : il voyage dans l'adresse des cadres (certains navigateurs n'envoient pas le témoin à un cadre isolé).
// Il porte l'identité de la personne : suspendue, révoquée ou retirée du site, son jeton ne vaut plus rien.
// Sa clé de signature est tirée au hasard par le Worker et gardée dans la base : elle ne dérive PAS du mot de passe de la
// console. Un employé, qui reçoit ce jeton, n'a donc rien entre les mains pour essayer des mots de passe hors ligne.
const VIE_JETON = 30 * 60e3;   // renouvelé à chaque passage du bureau (toutes les 15 secondes)
let cleJetons = null;
async function cleApercu(env) {
  if (cleJetons) return cleJetons;
  await env.DB.prepare("INSERT OR IGNORE INTO secrets_equipe (nom, valeur) VALUES ('apercu', ?)").bind(A.alea(32)).run();
  return (cleJetons = (await env.DB.prepare("SELECT valeur FROM secrets_equipe WHERE nom = 'apercu'").first()).valeur);
}
export async function jeton(env, qui) {
  const e = String(Date.now() + VIE_JETON), w = qui.proprio ? "p" : `${qui.id}g${qui.generation}`;
  return `${e}.${w}.${await hmac(await cleApercu(env), e + "." + w)}`;
}
export async function jetonPour(env, j, siteId) {
  const [e, w, sig] = String(j || "").split(".");
  if (!env.DB || !sig || !/^\d{13}$/.test(e) || +e < Date.now() || +e > Date.now() + VIE_JETON || !safeEqual(sig, await hmac(await cleApercu(env), e + "." + w))) return null;
  if (w === "p") return { proprio: true, id: 0, nom: "Propriétaire", acteur: "studio", droits: new Set(TOUS) };
  const m = w.match(/^(\d+)g(\d+)$/);
  const r = m && await env.DB.prepare("SELECT e.* FROM employes e JOIN affectations a ON a.employe_id = e.id AND a.site_id = ? WHERE e.id = ? AND e.generation = ? AND e.actif = 1").bind(siteId, +m[1], +m[2]).first();
  return r ? personne(r) : null;
}
// En service ou non, d'après l'horaire que le propriétaire a inscrit. Aucune surveillance : seulement l'horaire prévu.
export function enService(service, maintenant = new Date()) {
  let h = {}; try { h = JSON.parse(service || "{}") || {}; } catch {}
  const p = {}; new Intl.DateTimeFormat("en-CA", { timeZone: TZ, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(maintenant).forEach((x) => (p[x.type] = x.value));
  const r = h[{ Sun: "dim", Mon: "lun", Tue: "mar", Wed: "mer", Thu: "jeu", Fri: "ven", Sat: "sam" }[p.weekday]], m = (+p.hour % 24) * 60 + +p.minute, mn = (t) => +t.split(":")[0] * 60 + +t.split(":")[1];
  return Array.isArray(r) && m >= mn(r[0]) && m < mn(r[1]);
}
export const tracer = (env, qui, action, o = {}) => A.noter(env, qui.acteur, "equipe." + action, o);

// ---------- essais limités, réservés avant la vérification (deux requêtes en même temps ne passent pas) ----------
async function reserver(env, cle, plafond) {
  const now = Date.now();
  return (await env.DB.prepare("INSERT INTO essais_equipe (cle, ts) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM essais_equipe WHERE cle = ?1 AND ts > ?3) < ?4 RETURNING rowid").bind(cle, now, now - 15 * 60e3, plafond).first())?.rowid || 0;
}
const rendre = (env, ...ids) => env.DB.prepare(`DELETE FROM essais_equipe WHERE rowid IN (${ids.map(() => "?").join(",")})`).bind(...ids).run();
const idPropre = (v) => String(v || "").trim().toLowerCase().slice(0, 60);

// ---------- pages de la porte : connexion, activation, sortie ----------
const CSP = "default-src 'none'; style-src 'self'; img-src 'self' data:; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
const ENTETES = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", "content-security-policy": CSP, "x-frame-options": "DENY", "referrer-policy": "same-origin" };
const porte = (titre, corps, status = 200, plus = {}) => new Response(`<!DOCTYPE html><html lang="fr-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="color-scheme" content="dark"><meta name="theme-color" content="#0B1B33">
<title>${esc(titre)} · Studio Atlas</title><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/employee.css"></head><body class="porte"><main>${corps}</main></body></html>`, { status, headers: { ...ENTETES, ...plus } });
const champ = (nom, etiquette, plus = "") => `<label>${etiquette}<input name="${nom}" required ${plus}></label>`;
const pageConnexion = (erreur = "", status = 200) => porte("Connexion", `<h1>Bureau de l’équipe</h1>${erreur ? `<p class="erreur" role="alert">${esc(erreur)}</p>` : ""}
<form method="post" action="/employee/connexion">${champ("identifiant", "Identifiant", 'autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="60"')}${champ("mdp", "Mot de passe", 'type="password" autocomplete="current-password" maxlength="200"')}${champ("code", "Code à 6 chiffres de votre application", 'inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7"')}<button type="submit">Entrer</button></form>
<p class="suite"><a href="/employee/activer">Première fois ici : activer mon compte</a><br><a href="/admin/bureau">Propriétaire du studio : passer par la console</a></p>`, status);
const pageActiver = (erreur = "", status = 200) => porte("Activer mon compte", `<h1>Activer mon compte</h1><p>Le propriétaire du studio vous a remis un identifiant et un code d’activation à 8 chiffres.</p>${erreur ? `<p class="erreur" role="alert">${esc(erreur)}</p>` : ""}
<form method="post" action="/employee/activer">${champ("identifiant", "Identifiant", 'autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="60"')}${champ("activation", "Code d’activation", 'inputmode="numeric" autocomplete="off" maxlength="9"')}${champ("mdp", `Choisissez un mot de passe (au moins ${A.MDP_MIN} caractères)`, 'type="password" autocomplete="new-password" maxlength="200"')}<button type="submit">Continuer</button></form>
<p class="suite"><a href="/employee/connexion">J’ai déjà activé mon compte</a></p>`, status);
const pageCle = (e, activation, cle, erreur = "") => porte("Double vérification", `<h1>Double vérification</h1>
<p>Ouvrez votre application d’authentification (Google Authenticator, Microsoft Authenticator, 1Password ou une autre) et ajoutez-y cette clé. Elle ne sera plus affichée.</p>
<p class="cle">${esc(cle.match(/.{1,4}/g).join(" "))}</p><p><a href="otpauth://totp/Studio%20Atlas:${encodeURIComponent(e.identifiant)}?secret=${cle}&amp;issuer=Studio%20Atlas">Sur ce cellulaire : l’ajouter à mon application</a></p>
${erreur ? `<p class="erreur" role="alert">${esc(erreur)}</p>` : ""}<form method="post" action="/employee/activer/code"><input type="hidden" name="identifiant" value="${esc(e.identifiant)}"><input type="hidden" name="activation" value="${esc(activation)}">
${champ("code", "Le code à 6 chiffres que l’application affiche", 'inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7" autofocus')}<button type="submit">Terminer</button></form>`, erreur ? 400 : 200);

async function ouvrir(env, e) {
  const j = A.alea(32), now = Date.now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO sessions_equipe (id_h, employe_id, generation, cree, vu, expire) VALUES (?,?,?,?,?,?)").bind(await A.empreinte(j), e.id, e.generation, now, now, now + SESSION),
    env.DB.prepare("UPDATE employes SET vu = ? WHERE id = ?").bind(now, e.id),
    env.DB.prepare("DELETE FROM sessions_equipe WHERE expire < ?").bind(now),
    env.DB.prepare("DELETE FROM essais_equipe WHERE ts < ?").bind(now - 36e5),
  ]);
  return new Response(null, { status: 303, headers: { location: "/employee", "cache-control": "no-store", "set-cookie": `${COOKIE_EQUIPE}=${j}; Path=/employee; Max-Age=${SESSION / 1000}; HttpOnly; Secure; SameSite=Strict` } });
}
const codeH = (env, id, code) => hmac(secret(env, "CLE_CODES") + ":activation", id + ":" + code);

export async function pagesEquipe(request, env, url, p) {
  if (!["/employee/connexion", "/employee/activer", "/employee/activer/code", "/employee/sortie"].includes(p)) return null;
  if (request.method === "GET" || request.method === "HEAD") return p === "/employee/connexion" ? pageConnexion() : p === "/employee/activer" ? pageActiver() : new Response(null, { status: 303, headers: { location: "/employee/connexion" } });
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if ((request.headers.get("origin") || url.origin) !== url.origin) return new Response("Origine refusée.", { status: 403 });
  if (p === "/employee/sortie") {
    const j = getCookie(request, COOKIE_EQUIPE);
    if (j) await env.DB.prepare("DELETE FROM sessions_equipe WHERE id_h = ?").bind(await A.empreinte(j)).run();
    return new Response(null, { status: 303, headers: { location: "/employee/connexion", "cache-control": "no-store", "set-cookie": `${COOKIE_EQUIPE}=; Path=/employee; Max-Age=0; HttpOnly; Secure; SameSite=Strict` } });
  }
  const fd = await request.formData(), identifiant = idPropre(fd.get("identifiant")), code = String(fd.get("code") || "").replace(/\s/g, "");
  const ip = await A.empreinte("ip:" + (request.headers.get("cf-connecting-ip") || ""));
  const r1 = await reserver(env, "id:" + identifiant, 5), r2 = r1 && await reserver(env, "ip:" + ip, 30);
  const bloque = "Trop d’essais. Réessayez dans 15 minutes.";
  if (!r1 || !r2) { if (r1) await rendre(env, r1); return p === "/employee/connexion" ? pageConnexion(bloque, 429) : pageActiver(bloque, 429); }
  const e = await env.DB.prepare("SELECT * FROM employes WHERE identifiant = ?").bind(identifiant).first();
  if (p === "/employee/connexion") {
    // Le mot de passe est toujours calculé, même pour un identifiant inconnu : le temps de réponse ne dit rien.
    const bonMdp = await A.verifierMdp(String(fd.get("mdp") || ""), e && e.actif && !e.code_h ? e.mdp : null);
    const pas = bonMdp ? await totpBon(env, e, code) : 0;
    // Un code ne sert qu'une fois : le pas de temps n'avance que s'il était plus ancien.
    if (!pas || (await env.DB.prepare("UPDATE employes SET totp_pas = ? WHERE id = ? AND totp_pas < ?").bind(pas, e.id, pas).run()).meta.changes !== 1) {
      // Le propriétaire voit les essais ratés sur un vrai compte (cinq au plus par quart d'heure : la porte se ferme ensuite).
      if (e) await A.noter(env, acteurDe(e), "equipe.refus", { detail: bonMdp ? "Connexion refusée : code à 6 chiffres incorrect" : "Connexion refusée" });
      return pageConnexion("Identifiant, mot de passe ou code incorrect.", 401);
    }
    await rendre(env, r1, r2);
    await A.noter(env, acteurDe(e), "equipe.connexion", { detail: "Connexion avec double vérification" });
    return ouvrir(env, e);
  }
  // Activation : le code à 8 chiffres remis par le propriétaire, valable 72 heures, jusqu'à la fin de l'activation.
  const activation = A.codePropre(fd.get("activation"));
  if (!e || !e.actif || !e.code_h || !A.CODE.test(activation) || e.code_exp < Date.now() || !safeEqual(e.code_h, await codeH(env, e.id, activation))) return pageActiver("Cet identifiant ou ce code d’activation n’est pas valide, ou le code est expiré.", 401);
  if (p === "/employee/activer") {
    const mdp = String(fd.get("mdp") || ""), refus = A.mdpRefuse(mdp, [e.nom, e.identifiant]);
    if (refus) { await rendre(env, r1, r2); return pageActiver(refus, 400); }
    const secret = crypto.getRandomValues(new Uint8Array(20));
    await env.DB.prepare("UPDATE employes SET mdp = ?, totp = ?, totp_pas = 0 WHERE id = ?").bind(await A.hacherMdp(mdp), await sceller(env, secret), e.id).run();
    await rendre(env, r1, r2);
    return pageCle(e, activation, b32(secret));
  }
  const pas = e.mdp ? await totpBon(env, e, code) : 0;
  if (!pas) { let cle = ""; try { cle = b32(await desceller(env, e.totp)); } catch {} return cle ? pageCle(e, activation, cle, "Ce code n’est pas le bon. Attendez le prochain et réessayez.") : pageActiver("Recommencez l’activation.", 400); }
  await env.DB.prepare("UPDATE employes SET code_h = NULL, code_exp = NULL, totp_pas = ? WHERE id = ?").bind(pas, e.id).run();
  await rendre(env, r1, r2);
  await A.noter(env, acteurDe(e), "equipe.activation", { detail: "Compte activé, double vérification en place" });
  return ouvrir(env, e);
}

// ---------- console du propriétaire : /admin/equipe ----------
async function nouveauCode(env, id) {
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e8).padStart(8, "0");
  await env.DB.prepare("UPDATE employes SET code_h = ?, code_exp = ? WHERE id = ?").bind(await codeH(env, id, code), Date.now() + ACTIVATION, id).run();
  return code;
}
const fermer = (env, id) => [env.DB.prepare("UPDATE employes SET generation = generation + 1 WHERE id = ?").bind(id), env.DB.prepare("DELETE FROM sessions_equipe WHERE employe_id = ?").bind(id)];
const etatDe = (e) => !e.actif ? "Suspendu" : e.code_h ? (e.code_exp < Date.now() ? "Code d’activation expiré" : "À activer") : enService(e.service) ? "Actif, en service" : "Actif, hors service";
const pageCode = (e, code, url) => `<div class="hd"><h1>Code d’activation de ${esc(e.nom)}</h1></div><section class="card"><h2>À remettre en personne ou par un moyen sûr</h2>
<p>Identifiant : <strong>${esc(e.identifiant)}</strong><br>Code d’activation : <strong style="font-size:22px;letter-spacing:.08em">${code.slice(0, 4)} ${code.slice(4)}</strong><br>Adresse : <strong>${esc(url.origin)}/employee/activer</strong></p>
<p class="muted">Le code vaut 72 heures et ne sera plus affiché. À l’activation, la personne choisit son mot de passe et installe sa double vérification.</p><p><a class="btn" href="/admin/equipe/${e.id}">Continuer</a></p></section>`;

export async function equipeAdmin(request, env, p, ui, url) {
  if (!(p === "/admin/equipe" || p.startsWith("/admin/equipe/"))) return null;
  const DB = env.DB, post = request.method === "POST";
  let m;
  if (post && request.headers.get("origin") !== url.origin) return new Response("Origine refusée.", { status: 403 });
  const un = (id) => DB.prepare("SELECT * FROM employes WHERE id = ?").bind(id).first();
  if (post && p === "/admin/equipe/nouveau") {
    const fd = await request.formData(), nom = String(fd.get("nom") || "").trim().slice(0, 60), identifiant = idPropre(fd.get("identifiant"));
    if (!nom || !/^[a-z0-9][a-z0-9._@-]{2,59}$/.test(identifiant) || await DB.prepare("SELECT 1 FROM employes WHERE identifiant = ?").bind(identifiant).first()) return ui.redirect("/admin/equipe?erreur=1");
    const r = await DB.prepare("INSERT INTO employes (nom, identifiant, cree) VALUES (?,?,?) RETURNING *").bind(nom, identifiant, Date.now()).first();
    await A.noter(env, "studio", "equipe.compte", { detail: `Compte créé pour ${nom}` });
    return ui.page("Code d’activation", "equipe", pageCode(r, await nouveauCode(env, r.id), url), await ui.counts(env));
  }
  // Réaffecter un dossier (alerte ou demande d'un commerçant) à un employé, ou à personne.
  if (post && (m = p.match(/^\/admin\/equipe\/dossiers\/(alerte|demande)\/(\d+)$/))) {
    const fd = await request.formData(), choisi = await un(+fd.get("employe") || 0), e = choisi && choisi.actif ? choisi : null;
    const r = m[1] === "alerte"
      ? await DB.prepare("UPDATE alertes SET responsable_id = ?1, statut = CASE WHEN ?1 IS NULL THEN 'ouverte' ELSE 'prise' END WHERE id = ?2 AND statut != 'resolue' RETURNING site_id").bind(e ? e.id : null, +m[2]).first()
      : await DB.prepare("UPDATE changements SET responsable_id = ? WHERE id = ? AND statut = 'recue' RETURNING site_id").bind(e ? e.id : null, +m[2]).first();
    if (r) {
      await DB.prepare("INSERT INTO dossiers_journal (genre, ref, ts, qui, action, detail) VALUES (?,?,?,?,?,?)").bind(m[1], +m[2], Date.now(), "Propriétaire", "confie", e ? `Dossier confié à ${e.nom}` : "Dossier remis à l’équipe, sans responsable").run();
      await A.noter(env, "studio", "equipe.dossier", { site: r.site_id, detail: e ? `Dossier confié à ${e.nom}` : "Dossier sans responsable" });
    }
    return ui.redirect("/admin/equipe?ok=1#dossiers");
  }
  if ((m = p.match(/^\/admin\/equipe\/(\d+)(?:\/(suspendre|reactiver|sessions|reinitialiser))?$/))) {
    const e = await un(+m[1]);
    if (!e) return ui.redirect("/admin/equipe");
    if (post && m[2]) {
      const texte = { suspendre: "Compte suspendu, sessions fermées", reactiver: "Compte réactivé", sessions: "Sessions fermées", reinitialiser: "Accès réinitialisés : nouveau code d’activation" }[m[2]];
      if (m[2] === "reactiver") await DB.prepare("UPDATE employes SET actif = 1 WHERE id = ?").bind(e.id).run();
      else await DB.batch([...fermer(env, e.id), ...(m[2] === "suspendre" ? [DB.prepare("UPDATE employes SET actif = 0 WHERE id = ?").bind(e.id)] : m[2] === "reinitialiser" ? [DB.prepare("UPDATE employes SET mdp = NULL, totp = NULL, totp_pas = 0 WHERE id = ?").bind(e.id)] : [])]);
      await A.noter(env, "studio", "equipe.compte", { detail: `${e.nom} : ${texte}` });
      if (m[2] === "reinitialiser") return ui.page("Code d’activation", "equipe", pageCode(e, await nouveauCode(env, e.id), url), await ui.counts(env));
      return ui.redirect(`/admin/equipe/${e.id}?ok=1`);
    }
    const sites = (await DB.prepare("SELECT s.id, s.nom, s.statut, a.employe_id AS oui FROM sites s LEFT JOIN affectations a ON a.site_id = s.id AND a.employe_id = ? ORDER BY s.nom COLLATE NOCASE").bind(e.id).all()).results;
    if (post) {
      const fd = await request.formData(), droits = ["voir", ...TOUS.slice(1).filter((d) => fd.get("d_" + d))], service = {};
      for (const [k] of JOURS) { const o = String(fd.get("o_" + k) || ""), f = String(fd.get("f_" + k) || ""); if (okHeure(o) && okHeure(f) && o < f) service[k] = [o.padStart(5, "0"), f.padStart(5, "0")]; }
      const choisis = sites.filter((s) => fd.get("s_" + s.id)).map((s) => s.id);
      // Un droit ou un site retiré s'applique tout de suite : les droits sont relus à chaque requête, et le jeton d'aperçu vérifie l'affectation.
      await DB.batch([DB.prepare("UPDATE employes SET nom = ?, droits = ?, service = ? WHERE id = ?").bind(String(fd.get("nom") || e.nom).trim().slice(0, 60) || e.nom, droits.join(","), JSON.stringify(service), e.id),
        DB.prepare("DELETE FROM affectations WHERE employe_id = ?").bind(e.id), ...choisis.map((s) => DB.prepare("INSERT INTO affectations (employe_id, site_id) VALUES (?,?)").bind(e.id, s))]);
      await A.noter(env, "studio", "equipe.compte", { detail: `${e.nom} : droits (${droits.join(", ")}), ${choisis.length} site${choisis.length > 1 ? "s" : ""} assigné${choisis.length > 1 ? "s" : ""}` });
      return ui.redirect(`/admin/equipe/${e.id}?ok=1`);
    }
    const a = new Set(String(e.droits).split(",")); let h = {}; try { h = JSON.parse(e.service) || {}; } catch {}
    const journal = (await DB.prepare("SELECT ts, action, detail, site_id FROM journal WHERE acteur LIKE ? ORDER BY ts DESC LIMIT 60").bind(`employe:${e.id}:%`).all()).results;
    const bouton = (act, texte, cls = "") => `<form method="post" action="/admin/equipe/${e.id}/${act}" style="display:inline"><button class="btn sm ${cls}" type="submit">${texte}</button></form>`;
    return ui.page(e.nom, "equipe", `<p><a href="/admin/equipe">← Toute l’équipe</a></p><div class="hd"><h1>${esc(e.nom)}</h1><span class="sub">${esc(e.identifiant)} · ${etatDe(e)}</span></div>
<form method="post" action="/admin/equipe/${e.id}"><section class="card"><h2>Droits</h2><label>Nom<input name="nom" value="${esc(e.nom)}" maxlength="60"></label>
${DROITS.map(([k, n, quoi]) => `<label class="coche"><input type="checkbox" name="d_${k}"${a.has(k) || k === "voir" ? " checked" : ""}${k === "voir" ? " disabled" : ""}><span><strong>${n}</strong> : ${quoi}</span></label>`).join("")}
<p class="muted">Aucun de ces droits n’ouvre la console. Un employé ne peut pas changer ses propres droits.</p></section>
<section class="card"><h2>Sites assignés</h2><div style="columns:3 240px">${sites.map((s) => `<label class="coche"><input type="checkbox" name="s_${s.id}"${s.oui ? " checked" : ""}><span>${esc(s.nom)} <span class="muted">${s.statut === "enligne" ? "en ligne" : s.statut === "archive" ? "archivé" : "aperçu"}</span></span></label>`).join("") || '<p class="muted">Aucun site.</p>'}</div></section>
<section class="card"><h2>Horaire de service</h2><p class="muted">Sert à indiquer qui est en service sur le bureau. Rien n’est surveillé : c’est seulement l’horaire prévu.</p>
<table>${JOURS.map(([k, l]) => `<tr><td>${l}</td><td><input type="time" name="o_${k}" value="${esc(h[k]?.[0] || "")}" aria-label="${l}, début"> à <input type="time" name="f_${k}" value="${esc(h[k]?.[1] || "")}" aria-label="${l}, fin"></td></tr>`).join("")}</table></section>
<p><button class="btn" type="submit">Enregistrer</button></p></form>
<section class="card"><h2>Accès</h2><p>${e.actif ? bouton("suspendre", "Suspendre le compte", "danger") : bouton("reactiver", "Réactiver le compte")} ${bouton("sessions", "Fermer ses sessions")} ${bouton("reinitialiser", "Réinitialiser ses accès")}</p>
<p class="muted">Suspendre ou fermer les sessions agit tout de suite, sur tous ses appareils. Réinitialiser efface son mot de passe et sa double vérification, et donne un nouveau code d’activation.</p></section>
<section class="card"><h2>Ses actions</h2>${journal.length ? `<table>${journal.map((j) => `<tr><td style="white-space:nowrap">${quand(j.ts)}</td><td>${esc(j.detail || j.action)}</td></tr>`).join("")}</table>` : '<p class="muted">Aucune action pour l’instant.</p>'}</section>`, await ui.counts(env));
  }
  if (p !== "/admin/equipe") return ui.redirect("/admin/equipe");
  const tous = (await DB.prepare("SELECT e.*, (SELECT COUNT(*) FROM affectations a WHERE a.employe_id = e.id) AS n FROM employes e ORDER BY e.nom COLLATE NOCASE").all()).results;
  const dossiers = (await DB.prepare(`SELECT 'alerte' AS genre, a.id, s.nom AS site, a.element || ' : ' || a.diagnostic AS quoi, a.statut, a.responsable_id, a.priorite, a.echeance FROM alertes a JOIN sites s ON s.id = a.site_id WHERE a.statut != 'resolue'
    UNION ALL SELECT 'demande', c.id, s.nom, c.texte, c.statut, c.responsable_id, c.priorite, COALESCE(c.echeance, c.ts + 172800000) FROM changements c JOIN sites s ON s.id = c.site_id WHERE c.statut = 'recue' ORDER BY 8`).all()).results;
  const journal = (await DB.prepare("SELECT ts, acteur, detail, action FROM journal WHERE action LIKE 'equipe.%' ORDER BY ts DESC LIMIT 80").all()).results;
  const choix = (d) => `<form method="post" action="/admin/equipe/dossiers/${d.genre}/${d.id}" style="display:flex;gap:6px"><select name="employe" aria-label="Responsable"><option value="0">Personne</option>${tous.filter((e) => e.actif).map((e) => `<option value="${e.id}"${e.id === d.responsable_id ? " selected" : ""}>${esc(e.nom)}</option>`).join("")}</select><button class="btn sm" type="submit">Confier</button></form>`;
  return ui.page("Équipe", "equipe", `<div class="hd"><h1>Équipe</h1><span class="sub">${tous.length} compte${tous.length > 1 ? "s" : ""}</span></div>
${url.searchParams.get("erreur") ? '<p class="card" style="border-color:#C63D24">Il faut un nom et un identifiant libre (lettres, chiffres, point, tiret ; au moins 3 caractères).</p>' : ""}
<section class="card"><h2>Comptes</h2>${tous.length ? `<table><tr><th>Nom</th><th>État</th><th>Droits</th><th>Sites</th><th>Dernière connexion</th></tr>${tous.map((e) => `<tr><td><a href="/admin/equipe/${e.id}"><strong>${esc(e.nom)}</strong></a><br><span class="muted">${esc(e.identifiant)}</span></td><td>${etatDe(e)}</td><td>${esc(String(e.droits).split(",").map((d) => (DROITS.find((x) => x[0] === d) || [0, d])[1]).join(", "))}</td><td>${e.n}</td><td>${e.vu ? quand(e.vu) : "Jamais"}</td></tr>`).join("")}</table>` : '<p class="muted">Aucun employé pour l’instant.</p>'}
<form method="post" action="/admin/equipe/nouveau" style="display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin-top:14px"><label>Nom<input name="nom" required maxlength="60"></label><label>Identifiant<input name="identifiant" required maxlength="60" autocapitalize="none" placeholder="prenom.nom"></label><button class="btn" type="submit">Créer le compte</button></form></section>
<section class="card" id="dossiers"><h2>Dossiers ouverts</h2>${dossiers.length ? `<table><tr><th>Commerce</th><th>Dossier</th><th>Priorité</th><th>Échéance</th><th>Responsable</th></tr>${dossiers.map((d) => `<tr><td>${esc(d.site)}</td><td>${d.genre === "alerte" ? "Alerte" : "Demande"} : ${esc(String(d.quoi).slice(0, 140))}</td><td>${esc(d.priorite)}</td><td style="white-space:nowrap">${d.echeance ? quand(d.echeance) : ""}</td><td>${choix(d)}</td></tr>`).join("")}</table>` : '<p class="muted">Aucun dossier ouvert.</p>'}</section>
<section class="card"><h2>Historique de l’équipe</h2>${journal.length ? `<table>${journal.map((j) => `<tr><td style="white-space:nowrap">${quand(j.ts)}</td><td>${esc(j.acteur === "studio" ? "Propriétaire" : j.acteur.replace(/^employe:(\d+:)?/, ""))}</td><td>${esc(j.detail || j.action)}</td></tr>`).join("")}</table>` : '<p class="muted">Rien pour l’instant.</p>'}</section>`, await ui.counts(env));
}
