// Atlas Client : comptes, appareils connectés, liens d'invitation et clés d'accès du portail.
//
// Une personne entre par un lien d'invitation à usage unique (envoyé par texto), puis par sa clé d'accès :
// l'empreinte, le visage ou le NIP de son appareil (norme WebAuthn). Un mot de passe est possible, pour un
// appareil qui n'a rien de tout ça ; il est facultatif et dérivé par PBKDF2 (jamais gardé en clair).
// La base ne garde que l'empreinte SHA-256 des jetons, jamais les jetons eux-mêmes.
// Toute la cryptographie passe par WebCrypto ; rien n'est inventé ici.

import { secret } from "./courriel.js";

export const COOKIE = "__Host-atlas_client";
const JOUR = 864e5;
export const DUREES = { invitation: 3 * JOUR, defi: 5 * 60e3, inactif: 60 * JOUR, session: 180 * JOUR };
export const MAX_CLES = 8;

const enc = new TextEncoder(), dec = new TextDecoder();
export const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const deb64u = (s) => {
  s = String(s || "");
  if (!/^[A-Za-z0-9_-]+$/.test(s) || s.length > 4096) throw new Error("base64");
  return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
};
export const alea = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));
export const empreinte = async (txt) => b64u(await crypto.subtle.digest("SHA-256", enc.encode(txt)));
const JETON = /^[A-Za-z0-9_-]{43}$/;

// Hôte et origine attendus par les clés d'accès : ceux de la requête (le portail ne répond que sur les hôtes de Studio Atlas).
// Clé interne tirée au hasard par le Worker et gardée dans la base : elle signe des jetons de courte durée (la vue du site dans le
// portail). Elle ne dérive d'aucun mot de passe : qui lit un jeton n'apprend rien d'autre.
let cleInterne = null;
async function cleSignature(env, usages) {
  if (!cleInterne) {
    await env.DB.prepare("INSERT OR IGNORE INTO secrets_equipe (nom, valeur) VALUES ('portail', ?)").bind(alea(32)).run();
    cleInterne = (await env.DB.prepare("SELECT valeur FROM secrets_equipe WHERE nom = 'portail'").first()).valeur;
  }
  return crypto.subtle.importKey("raw", enc.encode(cleInterne), { name: "HMAC", hash: "SHA-256" }, false, usages);
}
export const signer = async (env, texte) => b64u(await crypto.subtle.sign("HMAC", await cleSignature(env, ["sign"]), enc.encode(texte)));
export async function signeBon(env, texte, sig) {
  try { return await crypto.subtle.verify("HMAC", await cleSignature(env, ["verify"]), deb64u(sig), enc.encode(texte)); } catch { return false; }
}
export const rp = (url) => ({ origine: url.origin, rpId: url.hostname });

export function appareil(request) {
  const ua = request.headers.get("user-agent") || "";
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Macintosh|Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Appareil";
  const nav = /Edg\//.test(ua) ? "Edge" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /FxiOS|Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "";
  return nav ? `${os}, ${nav}` : os;
}

// ---------- journal ----------
// acteur : « client », « studio » ou « systeme ». Le détail reste court et ne contient pas de renseignements sur les clients des commerçants.
export async function noter(env, acteur, action, { compte = null, site = null, detail = "" } = {}) {
  try {
    await env.DB.prepare("INSERT INTO journal (ts, acteur, compte_id, site_id, action, detail) VALUES (?,?,?,?,?,?)")
      .bind(Date.now(), acteur, compte, site, action, String(detail || "").slice(0, 500)).run();
  } catch (e) { console.error("Journal non écrit", action, String(e && e.message || e).slice(0, 200)); }
}

// ---------- sessions ----------
// generation : le numéro du compte au moment où la personne a prouvé qui elle est (lien ou clé), pas au moment d'écrire.
// Si ses accès ont été coupés entre les deux, le numéro a changé : la session n'est pas écrite, et la fonction retourne null.
export async function ouvrirSession(env, compteId, request, methode, generation) {
  const jeton = alea(), now = Date.now();
  const r = await env.DB.prepare("INSERT INTO sessions (id_h, compte_id, generation, cree, vu, expire, appareil, methode) SELECT ?1, ?2, ?3, ?4, ?4, ?5, ?6, ?7 WHERE (SELECT generation FROM comptes WHERE id = ?2 AND actif = 1) = ?3")
    .bind(await empreinte(jeton), compteId, generation, now, now + DUREES.session, appareil(request), methode).run();
  if (r.meta.changes !== 1) return null;
  await env.DB.prepare("UPDATE comptes SET derniere_connexion = ? WHERE id = ?").bind(now, compteId).run();
  return `${COOKIE}=${jeton}; Path=/; Max-Age=${DUREES.session / 1000}; HttpOnly; Secure; SameSite=Lax`;
}
export const COOKIE_VIDE = `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

// La personne connectée, ou null. Un compte désactivé, une session expirée, restée 60 jours sans visite,
// ou ouverte avant la dernière coupure des accès (numéro de génération différent) ne passent pas.
export async function session(env, request) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)__Host-atlas_client=([A-Za-z0-9_-]{43})(?:;|$)/);
  if (!m) return null;
  const now = Date.now(), id_h = await empreinte(m[1]);
  const r = await env.DB.prepare("SELECT s.vu, s.cree, s.methode, c.id, c.nom, c.telephone, c.tel, c.generation FROM sessions s JOIN comptes c ON c.id = s.compte_id WHERE s.id_h = ? AND s.expire > ? AND s.vu > ? AND c.actif = 1 AND s.generation = c.generation")
    .bind(id_h, now, now - DUREES.inactif).first();
  if (!r) return null;
  if (now - r.vu > 36e5) await env.DB.prepare("UPDATE sessions SET vu = ? WHERE id_h = ?").bind(now, id_h).run();
  return { id: r.id, nom: r.nom, telephone: r.telephone, tel: r.tel, session: id_h, generation: r.generation, methode: r.methode, ouverte: r.cree };
}

// Coupe tout ce qui ouvre un compte, en une seule transaction. Le numéro de génération change en même temps :
// une session ou une clé écrite par une requête partie juste avant la coupure porte l'ancien numéro, donc ne vaut rien.
export const coupure = (env, id, { desactiver = false } = {}) => [
  env.DB.prepare(`UPDATE comptes SET generation = generation + 1, mdp = NULL${desactiver ? ", actif = 0" : ""} WHERE id = ?`).bind(id),
  env.DB.prepare("DELETE FROM sessions WHERE compte_id = ?").bind(id),
  env.DB.prepare("DELETE FROM cles WHERE compte_id = ?").bind(id),
  env.DB.prepare("DELETE FROM invitations WHERE compte_id = ? AND utilise IS NULL").bind(id),
];
// Un compte qui n'a plus aucun site est supprimé, avec ses sessions, ses clés et ses liens (ON DELETE CASCADE).
// On ne garde pas le nom et le cellulaire de quelqu'un qui n'a plus rien à faire ici.
export const fermerOrphelins = (env) => env.DB.prepare("DELETE FROM comptes WHERE id NOT IN (SELECT compte_id FROM acces)").run();

export async function menage(env) {
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM defis WHERE expire < ?").bind(now),
    env.DB.prepare("DELETE FROM sessions WHERE expire < ? OR vu < ?").bind(now, now - DUREES.inactif),
    env.DB.prepare("DELETE FROM invitations WHERE expire < ?").bind(now - 30 * JOUR),
    env.DB.prepare("DELETE FROM essais_mdp WHERE ts < ?").bind(now - JOUR),
  ]);
}

// ---------- invitations ----------
// Un nouveau lien annule les liens précédents qui n'ont pas servi.
// Un code d'accès à 8 chiffres, que la personne peut lire dans un texto et taper : c'est plus simple qu'un long lien secret.
// Il est court, donc il est borné : une seule fois, 72 heures, seulement à l'adresse d'un site où ce compte a un accès,
// et les essais ratés ferment la porte pour ce site (voir essais_mdp).
export const CODE = /^\d{8}$/;
export const codePropre = (v) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/[\s-]/g, "") : "");
// Le cellulaire sert d'identifiant pour le mot de passe : ses 10 derniers chiffres, ou "" s'il n'y en a pas 10.
export const chiffresTel = (v) => { const c = (typeof v === "string" ? v : "").replace(/\D/g, ""); return c.length >= 10 && c.length <= 15 ? c.slice(-10) : ""; };
// Un code n'a que 10^8 valeurs : une simple empreinte se retrouverait en quelques minutes par qui lirait la base.
// On garde donc un HMAC-SHA-256 dont la clé est un secret du Worker, absent de la base. Changer ce secret annule les codes en attente.
async function empreinteCode(env, code, compteId) {
  const cle = await crypto.subtle.importKey("raw", enc.encode(`codes:${secret(env, "CLE_CODES")}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", cle, enc.encode(`${code}:${compteId}`)));
}
export async function inviter(env, compteId) {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1e8, code = String(n).padStart(8, "0"), now = Date.now();   // biais négligeable : 2^32 / 10^8
  await env.DB.batch([
    env.DB.prepare("DELETE FROM invitations WHERE compte_id = ? AND utilise IS NULL").bind(compteId),
    env.DB.prepare("INSERT INTO invitations (jeton_h, compte_id, expire, cree) VALUES (?,?,?,?)").bind(await empreinteCode(env, code, compteId), compteId, now + DUREES.invitation, now),
  ]);
  return code;
}
// Une seule requête marque le code comme utilisé : deux essais en même temps ne peuvent pas réussir tous les deux.
export async function accepterInvitation(env, code, site) {
  if (!CODE.test(code)) return null;
  const now = Date.now();
  const gens = (await env.DB.prepare("SELECT i.compte_id FROM invitations i JOIN acces a ON a.compte_id = i.compte_id JOIN comptes c ON c.id = i.compte_id WHERE a.site_id = ? AND i.utilise IS NULL AND i.expire > ? AND c.actif = 1 ORDER BY i.cree DESC LIMIT 20").bind(site, now).all()).results || [];
  for (const g of gens) {
    const r = await env.DB.prepare("UPDATE invitations SET utilise = ? WHERE jeton_h = ? AND utilise IS NULL AND expire > ? AND compte_id IN (SELECT id FROM comptes WHERE actif = 1) RETURNING compte_id, (SELECT generation FROM comptes WHERE id = invitations.compte_id) AS generation")
      .bind(now, await empreinteCode(env, code, g.compte_id), now).first();
    if (r) return { id: r.compte_id, generation: r.generation };
  }
  return null;
}

// ---------- clés d'accès (WebAuthn) ----------
const ALGS = {
  "-7": { importer: { name: "ECDSA", namedCurve: "P-256" }, verifier: { name: "ECDSA", hash: "SHA-256" } },
  "-257": { importer: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, verifier: { name: "RSASSA-PKCS1-v1_5" } },
};

async function nouveauDefi(env, type, compteId = null) {
  const defi = alea();
  await env.DB.prepare("INSERT INTO defis (defi, compte_id, type, expire) VALUES (?,?,?,?)").bind(defi, compteId, type, Date.now() + DUREES.defi).run();
  return defi;
}
// Un défi ne sert qu'une fois : il est effacé au moment où il est lu.
async function consommerDefi(env, defi, type) {
  if (!JETON.test(String(defi))) return null;
  return env.DB.prepare("DELETE FROM defis WHERE defi = ? AND type = ? AND expire > ? RETURNING compte_id").bind(defi, type, Date.now()).first();
}

export async function optionsCreation(env, compte, r) {
  const c = await env.DB.prepare("SELECT poignee FROM comptes WHERE id = ?").bind(compte.id).first();
  const deja = (await env.DB.prepare("SELECT id FROM cles WHERE compte_id = ?").bind(compte.id).all()).results || [];
  if (deja.length >= MAX_CLES) throw new Error("trop");
  return {
    challenge: await nouveauDefi(env, "creation", compte.id),
    rp: { name: "Studio Atlas", id: r.rpId },
    user: { id: c.poignee, name: compte.nom, displayName: compte.nom },
    pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "required", userVerification: "required" },
    excludeCredentials: deja.map((k) => ({ type: "public-key", id: k.id })),
    attestation: "none", timeout: 120000,
  };
}
export async function optionsConnexion(env, r) {
  return { challenge: await nouveauDefi(env, "connexion"), rpId: r.rpId, userVerification: "required", timeout: 120000 };
}

// Signature ECDSA : WebAuthn l'envoie en DER (ASN.1), WebCrypto la veut en r||s (64 octets).
export function derVersBrut(der) {
  const d = new Uint8Array(der);
  if (d.length < 8 || d[0] !== 0x30) throw new Error("signature");
  let i = d[1] & 0x80 ? 2 + (d[1] & 0x7f) : 2;
  const entier = () => {
    if (d[i++] !== 0x02) throw new Error("signature");
    const n = d[i++];
    if (!(n > 0) || i + n > d.length) throw new Error("signature");
    let v = d.subarray(i, i + n); i += n;
    while (v.length > 32 && v[0] === 0) v = v.subarray(1);
    if (v.length > 32) throw new Error("signature");
    const o = new Uint8Array(32); o.set(v, 32 - v.length);
    return o;
  };
  const brut = new Uint8Array(64);
  brut.set(entier(), 0); brut.set(entier(), 32);
  if (i !== d.length) throw new Error("signature");
  return brut;
}

// Ce que le navigateur atteste : le bon type de cérémonie, notre origine, notre hôte, la personne présente ET vérifiée
// (empreinte, visage ou NIP). Retourne les drapeaux et le compteur de la clé, ou lève une erreur.
export async function verifierContexte(cd, authData, { type, origine, rpId }) {
  if (!cd || cd.type !== type) throw new Error("type");
  if (cd.origin !== origine || cd.crossOrigin === true) throw new Error("origine");
  const a = authData;
  if (a.length < 37) throw new Error("authData");
  const attendu = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(rpId)));
  for (let i = 0; i < 32; i++) if (a[i] !== attendu[i]) throw new Error("hote");
  if (!(a[32] & 0x01)) throw new Error("presence");
  if (!(a[32] & 0x04)) throw new Error("verification");
  return { drapeaux: a[32], compteur: new DataView(a.buffer, a.byteOffset + 33, 4).getUint32(0) };
}

export async function verifierSignature(cleSpki, alg, authData, clientDataJSON, signature) {
  const a = ALGS[String(alg)];
  if (!a) throw new Error("alg");
  const cle = await crypto.subtle.importKey("spki", cleSpki, a.importer, false, ["verify"]);
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", clientDataJSON));
  const signe = new Uint8Array(authData.length + 32);
  signe.set(authData, 0); signe.set(h, authData.length);
  return crypto.subtle.verify(a.verifier, cle, Number(alg) === -7 ? derVersBrut(signature) : signature, signe);
}

// Enregistre la clé d'accès d'une personne DÉJÀ connectée. rep vient du navigateur (tout en base64url).
// Sans attestation (« none ») : la clé publique est celle que le navigateur remet ; on vérifie tout le reste.
export async function enregistrerCle(env, compte, rep, r, request) {
  const cdj = deb64u(rep.clientDataJSON), ad = deb64u(rep.authenticatorData);
  const cd = JSON.parse(dec.decode(cdj));
  const d = await consommerDefi(env, cd.challenge, "creation");
  if (!d || d.compte_id !== compte.id) throw new Error("defi");
  const v = await verifierContexte(cd, ad, { type: "webauthn.create", ...r });
  if (!(v.drapeaux & 0x40) || ad.length < 55) throw new Error("authData");
  // L'identifiant de la clé est lu dans ce que l'appareil a produit : aaguid (16), longueur (2), identifiant.
  const n = (ad[53] << 8) | ad[54];
  if (n < 1 || n > 1023 || ad.length < 55 + n || b64u(ad.subarray(55, 55 + n)) !== String(rep.id)) throw new Error("id");
  if (!ALGS[String(rep.alg)]) throw new Error("alg");
  await crypto.subtle.importKey("spki", deb64u(rep.cle), ALGS[String(rep.alg)].importer, false, ["verify"]);
  const nb = await env.DB.prepare("SELECT COUNT(*) AS n FROM cles WHERE compte_id = ?").bind(compte.id).first();
  if ((nb?.n || 0) >= MAX_CLES) throw new Error("trop");
  // Écrite seulement si les accès n'ont pas été coupés depuis l'ouverture de cette session.
  const ecrit = await env.DB.prepare("INSERT INTO cles (id, compte_id, generation, cle, alg, compteur, appareil, cree) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8 WHERE (SELECT generation FROM comptes WHERE id = ?2 AND actif = 1) = ?3")
    .bind(String(rep.id), compte.id, compte.generation, String(rep.cle), Number(rep.alg), v.compteur, appareil(request), Date.now()).run();
  if (ecrit.meta.changes !== 1) throw new Error("coupe");
}

// Vérifie une connexion par clé d'accès. Retourne le compte et son numéro de génération, ou lève une erreur.
// Une erreur qui porte « compte » concerne une vraie clé de ce compte : elle va au journal. Les autres sont du bruit anonyme.
export async function verifierConnexion(env, rep, r) {
  const cdj = deb64u(rep.clientDataJSON), ad = deb64u(rep.authenticatorData), sig = deb64u(rep.signature);
  const cd = JSON.parse(dec.decode(cdj));
  if (!(await consommerDefi(env, cd.challenge, "connexion"))) throw new Error("defi");
  const cle = await env.DB.prepare("SELECT k.id, k.compte_id, k.generation, k.cle, k.alg, k.compteur FROM cles k JOIN comptes c ON c.id = k.compte_id WHERE k.id = ? AND c.actif = 1 AND k.generation = c.generation").bind(String(rep.id || "")).first();
  if (!cle) throw new Error("cle");
  try {
    const v = await verifierContexte(cd, ad, { type: "webauthn.get", ...r });
    if (!(await verifierSignature(deb64u(cle.cle), cle.alg, ad, cdj, sig))) throw new Error("signature");
    // Un compteur qui recule ou stagne (quand la clé en tient un) : la clé a peut-être été copiée.
    if ((v.compteur || cle.compteur) && v.compteur <= cle.compteur) throw new Error("compteur");
    await env.DB.prepare("UPDATE cles SET compteur = ?, vu = ? WHERE id = ?").bind(v.compteur, Date.now(), cle.id).run();
  } catch (e) { e.compte = cle.compte_id; throw e; }
  return { id: cle.compte_id, generation: cle.generation };
}

// ---------- mot de passe (facultatif) ----------
// Format gardé : pbkdf2-sha256$<tours>$<sel>$<dérivé>. Les tours sont écrits avec le dérivé : on peut les augmenter
// sans rien casser. 600 000 est la recommandation de l'OWASP pour PBKDF2-SHA256 ; si la plateforme refuse ce nombre
// (Cloudflare Workers a déjà plafonné à 100 000), on prend son plafond plutôt que d'échouer.
const TOURS = 600000, TOURS_PLAFOND = 100000;
export const MDP_MIN = 10, MDP_MAX = 200;
const FACILES = ["motdepasse", "password", "passe", "qwertyuiop", "azertyuiop", "qwerty", "azerty", "abcdefghij", "iloveyou", "jetaime", "bonjour", "soleil", "studioatlas", "rimouski", "admin", "gestion", "1q2w3e4r5t"];
// Un mot de passe qui CONTIENT une de ces suites est refusé, où qu'elle soit.
const SUITES = ["123456", "654321", "abcdef", "qwerty", "azerty", "password", "motdepasse", "iloveyou", "jetaime"];
const simple = (t) => String(t ?? "").normalize("NFKC").toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
// Ce qui ne va pas avec ce mot de passe, ou "" s'il est acceptable. La longueur compte plus que les symboles.
// proches : ce qu'un inconnu devinerait en premier (nom du commerce, son domaine, nom et cellulaire de la personne).
export function mdpRefuse(mdp, proches = []) {
  if (typeof mdp !== "string" || mdp.length < MDP_MIN) return `Il faut au moins ${MDP_MIN} caractères.`;
  if (mdp.length > MDP_MAX) return "Ce mot de passe est trop long.";
  const n = simple(mdp), sansChiffres = n.replace(/\d+/g, ""), facile = "Ce mot de passe est trop facile à deviner. Choisissez-en un autre.";
  // Les caractères différents se comptent sur le texte entier : un mot de passe en cyrillique ou en chinois est aussi valable qu'un autre.
  if (new Set(mdp.normalize("NFKC").toLowerCase()).size < 6 || /^\d+$/.test(n) && /^(?:0?123456789\d*|9876543210\d*|0?987654321\d*)$/.test(n)
    || FACILES.includes(sansChiffres) || FACILES.includes(n) || SUITES.some((x) => n.includes(x))) return facile;
  // Un proche de 5 lettres ou plus est reconnu à ses 6 premières : « gaterie2026 » contient « Gâteries ».
  for (const p of proches) for (const mot of String(p ?? "").split(/[\s.@/'’-]+/).map(simple)) if (mot.length >= 5 && n.includes(mot.slice(0, 6))) return "Ce mot de passe contient votre nom, votre numéro ou celui du commerce. Choisissez-en un autre.";
  return "";
}
async function deriver(mdp, sel, tours) {
  const cle = await crypto.subtle.importKey("raw", enc.encode(mdp.normalize("NFKC")), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sel, iterations: tours }, cle, 256));
}
export async function hacherMdp(mdp) {
  const sel = crypto.getRandomValues(new Uint8Array(16));
  for (const tours of [TOURS, TOURS_PLAFOND]) {
    try { return `pbkdf2-sha256$${tours}$${b64u(sel)}$${b64u(await deriver(mdp, sel, tours))}`; } catch (e) { if (tours === TOURS_PLAFOND) throw e; }
  }
}
// Un dérivé qui ne correspond à aucun mot de passe : quand le compte n'existe pas ou n'a pas de mot de passe, on fait
// quand même le même calcul, pour que le temps de réponse ne dise rien.
let factice;
// Comparaison en temps constant. Un format inconnu ne passe jamais.
export async function verifierMdp(mdp, garde) {
  mdp = typeof mdp === "string" ? mdp.slice(0, MDP_MAX) : "";
  factice ??= await hacherMdp(alea());   // fabriqué au premier appel, quel que soit le compte : ce premier appel ne dit rien non plus
  let m = String(garde || "").match(/^pbkdf2-sha256\$(\d{5,7})\$([A-Za-z0-9_-]{22})\$([A-Za-z0-9_-]{43})$/);
  const vrai = !!m;
  if (!m) m = factice.match(/^pbkdf2-sha256\$(\d+)\$([^$]+)\$([^$]+)$/);
  const a = await deriver(mdp, deb64u(m[2]), +m[1]), b = deb64u(m[3]);
  let d = vrai ? 0 : 1;
  for (let i = 0; i < 32; i++) d |= a[i] ^ b[i];
  return d === 0;
}
