// Studio Atlas Rimouski : sert le site statique et reçoit le formulaire de contact.
// Les messages sont envoyés au Gmail de l'entreprise (adresse vérifiée dans Cloudflare Email Routing).

import { handleAdmin, recordVisit } from "./admin.js";
import { serveImage } from "./photos.js";
import { handleApercu, handleClientDomain } from "./sites.js";
import { handlePortail } from "./portail.js";
import { handleBureau } from "./bureau.js";
import { ronde } from "./moniteur.js";
import { postier } from "./courriel.js";

// Anciennes adresses du site : redirection permanente vers la page qui les remplace.
const ANCIENNES = { "/faq": "/contact", "/faq.html": "/contact", "/processus": "/notre-service", "/processus.html": "/notre-service", "/services": "/forfaits", "/services.html": "/forfaits",
  // Phase 3 : la page « Après la mise en ligne » est devenue une partie de « Notre service ».
  "/apres-la-mise-en-ligne": "/notre-service#apres", "/apres-la-mise-en-ligne.html": "/notre-service#apres" };
// Phase 3 : les sites d'exemple (commerces inventés) et le portail de démonstration ont quitté le site public.
// Leurs adresses mènent à la page qui montre maintenant le service et le vrai portail.
function ancienne(p) {
  if (ANCIENNES[p]) return ANCIENNES[p];
  if (/^\/exemples(\/|$)/.test(p)) return "/notre-service";
  if (/^\/demo(-salon|-garage)?(\.html)?$|^\/demo\//.test(p)) return "/notre-service#portail";
  return "";
}

// Hôtes de Studio Atlas. Tout autre domaine qui arrive ici est le domaine d'un client (site en ligne).
// L'adresse technique *.workers.dev n'en fait pas partie : elle contournerait le verrou Cloudflare Access de /admin.
// La préproduction déclare son propre hôte dans HOTE_PREPROD (voir wrangler.jsonc).
// Seulement le domaine et son « www » : un autre sous-domaine ne serait pas couvert par Cloudflare Access.
const ATLAS_HOST = /^(www\.)?studioatlasrimouski\.ca$|^localhost$|^127\.0\.0\.1$/;
const estAtlas = (hote, env) => ATLAS_HOST.test(hote) || (!!env.HOTE_PREPROD && hote === env.HOTE_PREPROD);

const MAX = { nom: 120, entreprise: 160, courriel: 200, telephone: 40, message: 5000 };
// Demande d'aperçu personnalisé : ce que le formulaire envoie en plus. Gardé en JSON dans messages.details.
const MAX_APERCU = { secteur: 60, site_actuel: 300, reseaux: 300, infos: 2000, forfait: 40 };
// Sujet de la demande, choisi par la page qui l'envoie. Il est écrit devant le message : la console et le courriel le montrent sans changer la base.
const SUJETS = { apercu: "Aperçu gratuit", site: "Je veux ce site", forfait: "Forfait choisi", partenariat: "Partenariat", question: "Question" };

const ALLOWED_ORIGINS = ["https://studioatlasrimouski.ca", "https://www.studioatlasrimouski.ca"];
let currentOrigin = "";

function json(data, status = 200) {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  if (ALLOWED_ORIGINS.includes(currentOrigin)) { headers["access-control-allow-origin"] = currentOrigin; headers["vary"] = "Origin"; }
  return new Response(JSON.stringify(data), { status, headers });
}

async function readForm(request) {
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/json")) return await request.json();
  const fd = await request.formData();
  const o = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") o[k] = v;
  return o;
}

async function sendContact(env, f, d) {
  const lines = [
    "Nouveau message envoyé depuis studioatlasrimouski.ca/contact",
    "",
    "Nom : " + f.nom,
    "Entreprise : " + (f.entreprise || "(non précisée)"),
    "Courriel : " + (f.courriel || "(non précisé)"),
    "Téléphone : " + (f.telephone || "(non précisé)"),
    ...(d ? [["Secteur", d.secteur], ["Site actuel", d.site], ["Réseaux sociaux", d.reseaux], ["Forfait qui l'intéresse", d.forfait], ["À savoir", d.infos]].filter((x) => x[1]).map((x) => x[0] + " : " + x[1]) : ["Infolettre : " + (f.infolettre ? "oui" : "non")]),
    "",
    "Message :",
    f.message,
    "",
    f.courriel ? "Pour répondre, utilisez simplement « Répondre » : la réponse ira à " + f.courriel + "." : "Cette personne a laissé seulement son téléphone.",
  ];
  const p = postier(env);
  if (!p) throw new Error("aucun envoi de courriel dans cet environnement");
  await p.send({
    to: "studioatlasrimouski@gmail.com",
    from: { email: "site@studioatlasrimouski.ca", name: "Site Studio Atlas" },
    ...(f.courriel ? { replyTo: { email: f.courriel, name: f.nom } } : {}),
    subject: "Nouveau message du site : " + f.nom + (f.entreprise ? " (" + f.entreprise + ")" : ""),
    text: lines.join("\n"),
  });
}

// En-têtes de sécurité sur toutes les réponses. Une route qui en fixe déjà un (l'admin, plus strict) garde le sien.
const SECURITE = {
  "strict-transport-security": "max-age=31536000",
  "x-content-type-options": "nosniff",
  "x-frame-options": "SAMEORIGIN",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "content-security-policy": "frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
};
// Formulaires publics : 5 envois par minute par connexion, pour qu'un robot ne puisse pas inonder la boîte courriel.
const FORMULAIRES = ["/api/contact", "/api/site-demande", "/api/site-avis", "/admin/login", "/client/api/invitation", "/client/api/connexion", "/client/api/connexion/options"];

// Pages du site (fichiers statiques) : seuls nos propres scripts s'exécutent. Un script injecté ne tournerait pas.
// Chaque petit script écrit dans une page a son empreinte ici ; worker/securite.test.mjs vérifie qu'il n'en manque aucune.
export const SCRIPTS_PERMIS = []; // phase 2 : plus aucun script n'est écrit dans une page (seulement /atlas.js et /stats.js)
const CSP_PAGES = "default-src 'self'; script-src 'self'" + SCRIPTS_PERMIS.map((h) => ` '${h}'`).join("") +
  "; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'";

const MAX_ENVOI = 64000;
// Formulaires qui portent des photos, déjà réduites par le navigateur (portail du commerçant, fiche d'une demande au bureau) :
// plafond plus haut, vérifié de la même façon avant toute lecture. La route elle-même vérifie ensuite la session et chaque fichier.
const AVEC_PHOTOS = /\/(aide(\/\d+)?|photos|depart|horaire|prix|annonce|coordonnees|textes)$|^\/employee\/demandes(\/\d+)?$/, MAX_ENVOI_PHOTOS = 4e6;
// Lit un corps sans jamais garder plus que max octets. Retourne null s'il est plus gros.
async function lirePlafonne(corps, max) {
  const lecteur = corps.getReader(), morceaux = [];
  let n = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) return new Blob(morceaux);
    n += value.byteLength;
    if (n > max) { await lecteur.cancel().catch(() => {}); return null; }
    morceaux.push(value);
  }
}

export default {
  // Atlas Monitor : la ronde automatique des sites (toutes les deux minutes, là où un déclencheur est configuré).
  async scheduled(event, env, ctx) {
    if (env.DB) ctx.waitUntil(ronde(env, "https://" + (env.HOTE_PREPROD || "studioatlasrimouski.ca")));
  },
  async fetch(request, env, ctx) {
    const r = await route(request, env, ctx);
    const out = new Response(r.body, r);
    for (const [k, v] of Object.entries(SECURITE)) if (!out.headers.has(k)) out.headers.set(k, v);
    if (env.HOTE_PREPROD && new URL(request.url).hostname === env.HOTE_PREPROD) out.headers.set("x-robots-tag", "noindex, nofollow");
    return out;
  },
};

async function route(request, env, ctx) {
    const url = new URL(request.url);
    // Le chemin est comparé sans ses barres obliques de fin : « /admin/login/ » mène au même endroit que « /admin/login ».
    const chemin = url.pathname.replace(/\/+$/, "") || "/";
    // Le portail vit aussi à l'adresse de chaque site (« …/admin/api/… ») : mêmes limites que sous /client.
    if (request.method === "POST" && env.LIMITE && (FORMULAIRES.includes(chemin) || /\/admin\/api\/(invitation|connexion|connexion\/options|connexion\/mdp)$/.test(chemin))) {
      const { success } = await env.LIMITE.limit({ key: (request.headers.get("cf-connecting-ip") || "") + url.hostname + chemin });
      if (!success) return new Response(JSON.stringify({ ok: false, error: "Trop d'envois d'un coup. Réessayez dans une minute." }), { status: 429, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    }

    // Aucun envoi public ne pèse plus que quelques kilo-octets : un envoi sans longueur annoncée, ou trop gros, est refusé
    // avant d'être lu. Les photos passent par /admin, qui a sa propre connexion.
    // (« /admin » est la console du studio sur nos hôtes seulement ; sur le domaine d'un client, c'est son portail.)
    if (request.method === "POST" && !(chemin.startsWith("/admin") && estAtlas(url.hostname, env))) {
      const annonce = request.headers.get("content-length");
      // Longueur annoncée : elle suffit (le réseau la fait respecter). Sinon, on lit avec un plafond et la suite reçoit ce qui a été lu.
      const plafond = AVEC_PHOTOS.test(chemin) ? MAX_ENVOI_PHOTOS : MAX_ENVOI;
      const lu = annonce !== null ? Number(annonce) <= plafond : request.body ? await lirePlafonne(request.body, plafond) : true;
      if (!lu) return new Response(JSON.stringify({ ok: false, error: "Envoi trop volumineux." }), { status: 413, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
      if (lu !== true) request = new Request(request, { body: lu });
    }

    if (url.pathname.startsWith("/img/")) return serveImage(request, env, ctx, url);
    // Pages sur mesure : servies seulement par leur aperçu (ou le domaine du client), jamais en direct.
    if (url.pathname.startsWith("/sur-mesure/")) return new Response("Introuvable", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex" } });
    // Polices : lisibles aussi depuis les domaines des clients.
    if (url.pathname.startsWith("/exemples/fonts/") || url.pathname.startsWith("/fonts/")) {
      const r = await env.ASSETS.fetch(request);
      const h = new Headers(r.headers);
      h.set("access-control-allow-origin", "*");
      return new Response(r.body, { status: r.status, headers: h });
    }
    if (!estAtlas(url.hostname, env)) return handleClientDomain(request, env, ctx, url, url.hostname);
    const depuis = ancienne(url.pathname);
    if (depuis) return Response.redirect(url.origin + depuis, 301);
    if (url.pathname.startsWith("/apercu/")) { const r = await handleApercu(request, env, ctx, url); if (r) return r; }

    if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) return handleAdmin(request, env, url);
    if (url.pathname === "/client" || url.pathname.startsWith("/client/")) return handlePortail(request, env, ctx, url);
    if (url.pathname === "/employee" || url.pathname.startsWith("/employee/")) return handleBureau(request, env, url);
    // La préproduction ne doit paraître dans aucun moteur de recherche, même si son verrou d'accès tombait.
    if (env.HOTE_PREPROD && url.hostname === env.HOTE_PREPROD && url.pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
    if (url.pathname === "/api/v" && request.method === "POST") {
      try { return await recordVisit(request, env); } catch (e) { console.error("Visite non comptée", e); return new Response(null, { status: 204 }); }
    }
    currentOrigin = request.headers.get("origin") || "";
    if (url.pathname === "/api/contact" && request.method === "OPTIONS") {
      const h = { "access-control-allow-methods": "POST", "access-control-allow-headers": "Accept, Content-Type", "access-control-max-age": "86400" };
      if (ALLOWED_ORIGINS.includes(currentOrigin)) h["access-control-allow-origin"] = currentOrigin;
      return new Response(null, { status: 204, headers: h });
    }
    if (url.pathname === "/api/contact") {
      if (request.method !== "POST") return json({ ok: false, error: "Méthode non permise." }, 405);
      const wantsJson = (request.headers.get("accept") || "").includes("application/json");
      let f;
      try { f = await readForm(request); } catch { return json({ ok: false, error: "Formulaire illisible." }, 400); }
      const clean = {};
      for (const k of Object.keys(MAX)) clean[k] = String(f[k] || "").trim().slice(0, MAX[k]);
      const cle = Object.hasOwn(SUJETS, String(f.sujet || "")) ? String(f.sujet) : "", sujet = SUJETS[cle] || "", apercu = cle === "apercu";
      const genre = String(f.genre || "").replace(/[^\p{L}\p{N} ,'’-]/gu, "").trim().slice(0, 60);
      // Demande d'aperçu : le commerce et ses besoins ont leurs propres champs ; le reste est gardé à part, nettoyé et borné.
      const sansMessage = !clean.message;
      let details = null;
      if (apercu) {
        const net = (k) => String(f[k] || "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, MAX_APERCU[k]);
        clean.entreprise = String(f.commerce || f.entreprise || "").trim().slice(0, MAX.entreprise);
        clean.message = String(f.besoins || f.message || "").trim().slice(0, MAX.message - 80);
        details = { type: "apercu", secteur: net("secteur"), site: net("site_actuel"), reseaux: net("reseaux"), infos: net("infos"), forfait: net("forfait") };
      }
      if (sujet) clean.message = ("[" + sujet + (apercu ? (details.secteur ? " : " + details.secteur : "") : genre ? " : " + genre : "") + "]" + (clean.message ? " " + clean.message : "")).slice(0, MAX.message);
      clean.infolettre = !!f.infolettre;
      const retour = apercu ? "/demande-apercu" : "/contact", ancre = apercu ? "" : "#contact";
      // Champ piège invisible : rempli seulement par les robots.
      if (String(f.site_web || "").trim()) return wantsJson ? json({ ok: true }) : Response.redirect(url.origin + retour + "?envoye=1" + ancre, 303);
      const courrielOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.courriel), telOk = clean.telephone.replace(/\D/g, "").length >= 10;
      // Une demande d'aperçu : le nom, le commerce et un moyen de joindre la personne (téléphone ou courriel). Les autres : nom, courriel, message.
      const why = apercu
        ? (!clean.nom || !clean.entreprise ? "Il manque votre nom ou le nom de votre commerce."
          : clean.courriel && !courrielOk ? "Votre adresse courriel semble incomplète (exemple : nom@domaine.com)."
          : clean.telephone && !telOk && !courrielOk ? "Votre numéro de téléphone semble incomplet : il faut l'indicatif régional (exemple : 418 555-1234)."
          : !courrielOk && !telOk ? "Donnez un téléphone ou un courriel : il nous en faut un pour vous répondre." : "")
        : (!courrielOk ? "Votre adresse courriel semble incomplète (exemple : nom@domaine.com)." : !clean.nom || sansMessage ? "Il manque votre nom ou votre message." : "");
      if (why) return wantsJson ? json({ ok: false, error: why }, 400) : Response.redirect(url.origin + retour + "?erreur=1" + ancre, 303);
      // Filtre à pourriel : le message est gardé dans /admin (section Pourriel), mais aucun courriel n'est envoyé.
      const raison = spamReason(clean, f);
      // Garde une copie dans le tableau de bord (/admin), même si le courriel échoue.
      try {
        const lier = (avec) => env.DB.prepare(`INSERT INTO messages (ts, nom, entreprise, courriel, telephone, message, infolettre, spam, raison${avec ? ", details" : ""}) VALUES (?,?,?,?,?,?,?,?,?${avec ? ",?" : ""})`)
          .bind(Date.now(), clean.nom, clean.entreprise, clean.courriel, clean.telephone, clean.message, clean.infolettre ? 1 : 0, raison ? 1 : 0, raison || null, ...(avec ? [JSON.stringify(details)] : [])).run();
        // Une base qui n'a pas encore la colonne details (schéma 0006) garde quand même la demande.
        if (env.DB) await (details ? lier(true).catch(() => lier(false)) : lier(false));
      } catch (e) { console.error("Enregistrement du message impossible", e); }
      // Le robot reçoit la même réponse qu'une vraie personne, pour ne pas lui apprendre à contourner le filtre.
      if (raison) return wantsJson ? json({ ok: true }) : Response.redirect(url.origin + retour + "?envoye=1" + ancre, 303);
      // Préproduction : la demande est gardée dans la console d'essai, mais aucun courriel réel ne part.
      if (env.HOTE_PREPROD) return wantsJson ? json({ ok: true, essai: true }) : Response.redirect(url.origin + retour + "?envoye=1&essai=1" + ancre, 303);
      try { await sendContact(env, clean, details); }
      catch (e) {
        console.error("Envoi impossible", e);
        return wantsJson ? json({ ok: false, error: "L'envoi n'a pas fonctionné. Écrivez-nous directement à studioatlasrimouski@gmail.com." }, 502)
                         : Response.redirect(url.origin + retour + "?erreur=2" + ancre, 303);
      }
      return wantsJson ? json({ ok: true }) : Response.redirect(url.origin + retour + "?envoye=1" + ancre, 303);
    }

    const page = await env.ASSETS.fetch(request);
    if (!(page.headers.get("content-type") || "").includes("text/html")) return page;
    const h = new Headers(page.headers);
    h.set("content-security-policy", CSP_PAGES);
    return new Response(page.body, { status: page.status, headers: h });
}

// Reconnaît les messages publicitaires envoyés en masse par des robots.
function spamReason(c, f) {
  const duree = parseInt(f.duree, 10);
  if (duree > 0 && duree < 3000) return "Formulaire rempli en moins de 3 secondes";
  const t = [c.nom, c.entreprise, c.message].join(" ").toLowerCase();
  if (/t\.me\/|telegram|wa\.me\/|whatsapp/.test(t)) return "Lien Telegram ou WhatsApp";
  if ((t.match(/https?:\/\/|www\./g) || []).length >= 2) return "Plusieurs liens dans le message";
  if (/[\u0400-\u04ff]{4,}/.test(t)) return "Texte en alphabet cyrillique";
  if (/offres commerciales|via (un|les) formulaires? de contact|formulaires? de contact pour|millions? de messages|backlinks?|\bseo\b|crypto|bitcoin|casino|forex|viagra/.test(t)) return "Publicité envoyée en masse";
  return "";
}
