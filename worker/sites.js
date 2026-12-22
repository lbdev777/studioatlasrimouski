// Moteur de sites de Studio Atlas Rimouski.
// Un formulaire dans /admin crée un site d'une page (forfait Essentiel) pour un commerce :
//  - en « aperçu » : page privée /apercu/<slug>, non indexée, avec un bandeau qui dit que ce n'est pas un site officiel ;
//    chaque ouverture est comptée et un courriel prévient Studio Atlas à la première ouverture ;
//  - « en ligne » : servi sur le domaine du client (domaine branché au Worker dans Cloudflare).
// Les données vivent dans D1 (table sites), les photos dans KV (clés sites/<id>/<x>.jpg, servies par /img/).

import { PHOTOS } from "./photos.js";
import { blocAcces } from "./console-portail.js";
import { portailDuSite } from "./portail.js";
import { noter, fermerOrphelins } from "./acces.js";
import { FORFAITS } from "./forfaits.js";
import { THEMES, POLICES_TITRE, POLICES_TEXTE, design, nettoyerDesign, nettoyerSections, SECTIONS_LIBRES, SECTIONS_MESURE } from "./design.js";

const TZ = "America/Toronto";
const ORIGINE = "https://studioatlasrimouski.ca";
export const JOURS = [["lun", "Lundi"], ["mar", "Mardi"], ["mer", "Mercredi"], ["jeu", "Jeudi"], ["ven", "Vendredi"], ["sam", "Samedi"], ["dim", "Dimanche"]];

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|facebot|preview|headless|lighthouse|pingdom|uptime|curl|wget|python|monitor|whatsapp|telegram|skype|discord|slack/i;

// Styles, palettes, polices et mises en page : voir design.js.
export { THEMES };

// Devine un style à partir du métier écrit dans le formulaire.
export function themePour(metier) {
  const m = String(metier || "").toLowerCase();
  if (/garage|m[ée]cani|pneu|carross|auto|moto|machin|remorqu|d[ée]bosse/.test(m)) return "atelier";
  if (/coiff|salon|barbi|esth[ée]ti|ongle|beaut|massoth|spa|cil|tatou/.test(m)) return "salon";
  if (/resto|restaurant|caf[ée]|boulang|p[âa]tiss|bar\b|bistro|traiteur|pizz|cantine|cuisine|brasserie|[ée]picerie|boucherie|poissonn/.test(m)) return "bistro";
  if (/boutique|fleur|librair|mode|v[êe]tement|cadeau|quincaill|d[ée]panneur|magasin|bijou|friperie|animal/.test(m)) return "boutique";
  if (/construct|r[ée]nov|plomb|[ée]lectri|toit|couvreur|paysag|d[ée]neig|menuis|charpent|excavat|peintre|chauffage|ventilation|entrepreneur|rbq/.test(m)) return "chantier";
  return "cabinet";
}

// ---------- petites fonctions ----------
const chiffres = (t) => String(t || "").replace(/\D/g, "");
function telHref(t) {
  const d = chiffres(t);
  if (d.length === 10) return "tel:+1" + d;
  if (d.length === 11 && d[0] === "1") return "tel:+" + d;
  return d ? "tel:" + d : "";
}
function heure(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || ""));
  if (!m) return "";
  const h = +m[1], mi = +m[2];
  return h + " h" + (mi ? " " + String(mi).padStart(2, "0") : "");
}
export const okHeure = (t) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(String(t || ""));
export const okUrl = (u) => /^https:\/\/[^\s"'<>]+$/i.test(String(u || ""));
function itineraire(d) {
  if (!d.adresse) return "";
  const q = [d.adresse, d.ville, d.codepostal].filter(Boolean).join(", ");
  return q ? "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(q + ", QC") : "";
}
// Une photo ajoutée dans Composer (« client:<id> ») vit seulement dans le navigateur : la page parente remplace « cpb-client:<id> ».
const img = (k, w) => (String(k).startsWith("client:") ? "cpb-client:" + String(k).slice(7) : "/img/" + k.split("/").map(encodeURIComponent).join("/") + "?w=" + w);
const srcset = (k) => (String(k).startsWith("client:") || /\.png$/.test(k) ? "" : `${img(k, 480)} 480w, ${img(k, 960)} 960w, ${img(k, 1600)} 1600w`);
export const estExemple = (k) => !/^(sites|photos-clients)\//.test(String(k));

export function lireData(row) {
  let d = {};
  try { d = JSON.parse(row.data || "{}") || {}; } catch {}
  d.services = Array.isArray(d.services) ? d.services : [];
  d.photos = Array.isArray(d.photos) ? d.photos : [];
  d.horaire = d.horaire && typeof d.horaire === "object" ? d.horaire : {};
  d.horaireSpecial = Array.isArray(d.horaireSpecial) ? d.horaireSpecial.filter((x) => x && /^\d{4}-\d{2}-\d{2}$/.test(x.du)) : [];
  d.faq = Array.isArray(d.faq) ? d.faq.filter((x) => x && x.q) : [];
  d.embauche = d.embauche && typeof d.embauche === "object" && d.embauche.poste ? d.embauche : null;
  d.infos = Array.isArray(d.infos) ? d.infos.filter(Boolean) : [];
  d.promo = d.promo && typeof d.promo === "object" ? d.promo : null;
  d.design = d.design && typeof d.design === "object" ? d.design : {};
  d.sections = d.sections && typeof d.sections === "object" ? d.sections : {};
  return d;
}

// Nettoie une composition reçue de l'outil public (ou d'un message) : longueurs, types, photos de la bibliothèque seulement.
export function nettoyerComposition(c) {
  c = c && typeof c === "object" ? c : {};
  const s = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
  const nom = s(c.nom, 80) || "Votre commerce";
  const theme = THEMES[c.theme] ? c.theme : themePour(c.metier);
  const d = { metier: s(c.metier, 60), ville: s(c.ville, 60) || "Rimouski", accroche: s(c.accroche, 170), apropos: s(c.apropos, 1400), aproposTitre: s(c.aproposTitre, 60),
    telephone: s(c.telephone, 30), courriel: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s(c.courriel, 120)) ? s(c.courriel, 120) : "", adresse: s(c.adresse, 160), codepostal: s(c.codepostal, 10).toUpperCase(),
    facebook: okUrl(c.facebook) ? s(c.facebook, 300) : "", instagram: okUrl(c.instagram) ? s(c.instagram, 300) : "", rbq: s(c.rbq, 24),
    horaireNote: s(c.horaireNote, 160), servicesNote: s(c.servicesNote, 200), mention: c.mention !== false };
  d.services = (Array.isArray(c.services) ? c.services : []).slice(0, 24).map((x) => ({ n: s(x && x.n, 90), d: s(x && x.d, 220), p: s(x && x.p, 30) })).filter((x) => x.n);
  d.faq = (Array.isArray(c.faq) ? c.faq : []).slice(0, 8).map((x) => ({ q: s(x && x.q, 160), a: s(x && x.a, 600) })).filter((x) => x.q && x.a);
  d.horaire = {};
  for (const [k] of JOURS) { const h = c.horaire && c.horaire[k]; if (Array.isArray(h) && okHeure(h[0]) && okHeure(h[1])) d.horaire[k] = [h[0].padStart(5, "0"), h[1].padStart(5, "0")]; }
  const lib = new Set(PHOTOS.map((x) => x.k));
  d.photos = (Array.isArray(c.photos) ? c.photos : []).map(String).filter((k) => lib.has(k) || /^client:[a-z0-9]{4,24}$/.test(k) || /^envois\/[a-z0-9]{8,24}\.jpg$/.test(k)).filter((k, i, a) => a.indexOf(k) === i).slice(0, 10);
  d.logo = /^client:[a-z0-9]{4,24}$/.test(String(c.logo || "")) || /^envois\/[a-z0-9]{8,24}\.png$/.test(String(c.logo || "")) ? String(c.logo) : "";
  d.annonce = s(c.annonce, 120);
  d.embauche = c.embauche && s(c.embauche.poste, 80) ? { poste: s(c.embauche.poste, 80), texte: s(c.embauche.texte, 600) } : null;
  d.formRdv = !!c.formRdv; d.formSoumission = !!c.formSoumission; d.formContact = !!c.formContact;
  d.reservation = !!c.reservation; d.reservationUrl = okUrl(c.reservationUrl) ? s(c.reservationUrl, 300) : "";
  d.commande = !!c.commande; d.commandeUrl = okUrl(c.commandeUrl) ? s(c.commandeUrl, 300) : "";
  d.anglais = !!c.anglais;
  d.avis = !!c.avis;
  d.ordre = (Array.isArray(c.ordre) ? c.ordre : []).map(String).filter((k, i, a) => ORDRE_DEFAUT.includes(k) && a.indexOf(k) === i);
  d.promo = c.promo && (s(c.promo.titre, 90) || s(c.promo.texte, 400)) ? { titre: s(c.promo.titre, 90), texte: s(c.promo.texte, 400), fin: /^\d{4}-\d{2}-\d{2}$/.test(String(c.promo.fin || "")) ? String(c.promo.fin) : "" } : null;
  d.concu = !!c.concu;
  d.design = nettoyerDesign(c.design, theme);
  d.sections = nettoyerSections(c.sections, ORDRE_DEFAUT);
  d.infos = (Array.isArray(c.infos) ? c.infos : []).map((x) => s(x, 60)).filter(Boolean).slice(0, 10);
  if (!c.apropos) delete d.apropos;
  return { nom, theme, data: d };
}

const NOMS_BLOCS = { apropos: "À propos", services: "Services", rdv: "Rendez-vous", soumission: "Soumission", galerie: "Galerie", promo: "Offre spéciale", avis: "Avis", embauche: "On embauche", faq: "Questions fréquentes", coordonnees: "Horaire et coordonnées", contact: "Contact", libre1: "Section libre 1", libre2: "Section libre 2", libre3: "Section libre 3", mesure1: "Sur mesure 1", mesure2: "Sur mesure 2", mesure3: "Sur mesure 3" };
export const ORDRE_DEFAUT = ["apropos", "services", "rdv", "soumission", "galerie", "promo", "avis", "embauche", "faq", "coordonnees", "contact", ...SECTIONS_LIBRES, ...SECTIONS_MESURE];

// ---------- rendu d'un site ----------
// mode : « apercu » (lien privé envoyé au commerce), « composer » (outil public Composer mon site, rien n'est enregistré)
// ou « enligne » (site d'un client, sur son domaine).
// suivi : false pour le bureau du studio. La page ne compte alors aucune ouverture et ses formulaires n'envoient rien :
// un employé qui regarde un site ne doit ni fausser « ouvert par le commerce », ni créer une fausse demande.
export function renderSite(row, { mode = "apercu", origine = ORIGINE, suivi = true } = {}) {
  const d = lireData(row);
  const theme = THEMES[row.theme] ? row.theme : "cabinet";
  const D = design(theme, d);
  const nom = row.nom;
  const ville = d.ville || "Rimouski";
  const tel = telHref(d.telephone);
  const iti = itineraire(d);
  const apercu = mode === "apercu", composer = mode === "composer", enligne = mode === "enligne";
  // Photos ajoutées dans Composer et pas encore envoyées : seulement dans Composer, jamais sur un aperçu ou un site.
  const publique = (k) => k && (composer || !/^(client:|envois\/)/.test(String(k)));
  const photos = d.photos.filter(publique);
  const heroV = D.hero;
  const hero = heroV === "texte" ? null : photos[0];
  let gal = heroV === "texte" ? photos.slice(0, 9) : photos.slice(1, 10);
  if (gal.length === 7) gal = gal.slice(0, 6);
  // Mosaïque : une grande photo et des petites, en nombres qui remplissent la grille (1, 2, 3, 5 ou 9).
  if (D.v("galerie") === "mosaique") gal = gal.slice(0, gal.length >= 9 ? 9 : gal.length >= 5 ? 5 : gal.length >= 3 ? 3 : gal.length);
  const exemples = photos.some(estExemple);
  const desc = d.accroche || `${d.metier || "Commerce"} à ${ville}.`;
  const sousTitre = [d.metier, ville].filter(Boolean).join(" à ");
  const ouvertsJours = JOURS.filter(([k]) => d.horaire[k]);
  const bistro = theme === "bistro";
  const S = d.sections || {};
  const paras = (txt, premiere = "") => String(txt || "").split(/\n{2,}/).filter((p) => p.trim()).map((p, i) => `<p${i === 0 && premiere ? ` class="${premiere}"` : ""}>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  const tete = (k, hid, def) => `<h2 id="${hid}">${esc(D.titre(k, def))}</h2>${D.intro(k) ? `<p class="intro">${esc(D.intro(k))}</p>` : ""}`;
  const photoTag = (k, sizes, extra = "") => `<img src="${img(k, 960)}"${srcset(k) ? ` srcset="${srcset(k)}" sizes="${sizes}"` : ""} alt=""${extra}>`;

  const logoImg = d.logo && publique(d.logo) && !String(d.logo).startsWith("envois/") ? `<img class="logo-img" src="${img(d.logo, 480)}" alt="${esc(nom)}">` : "";
  const logo = logoImg || (theme === "atelier"
    ? `<span class="plaque"><b>${esc(nom)}</b><small>${esc(ville)}</small></span>`
    : `<span class="nom">${esc(nom)}</span>`);

  // Boutons d'action : réservation ou commande en ligne d'abord (si le module est actif), puis Appeler et Itinéraire.
  const lienExterne = (u) => okUrl(u) ? esc(u) : "#";
  const resa = d.reservation ? `<a class="btn" href="${lienExterne(d.reservationUrl)}" target="_blank" rel="noopener">Réserver en ligne</a>` : "";
  // Commandes par Messenger (vendeurs Facebook et Marketplace) : le bouton le dit.
  const parMessage = /^https:\/\/(www\.|m\.)?(facebook\.com|m\.me|messenger\.com)\//i.test(d.commandeUrl || "");
  const cmd = d.commande ? `<a class="btn" href="${lienExterne(d.commandeUrl)}" target="_blank" rel="noopener">${parMessage ? "Commander par message" : "Commander en ligne"}</a>` : "";
  const boutons = (cls = "") => `${tel ? `<a class="btn${cls}${resa || cmd ? " ghost" : ""}" href="${tel}">Appeler</a>` : ""}${iti ? `<a class="btn ghost${cls}" href="${esc(iti)}" target="_blank" rel="noopener">Itinéraire</a>` : ""}`;
  const actsHero = `${resa}${cmd}${boutons()}`;

  const annonce = d.annonce ? `<div class="annonce" role="note" data-bloc="annonce"><div class="w">${esc(d.annonce)}</div></div>` : "";

  // Haut de page : côte à côte, photo pleine largeur derrière le texte, bandeau photo au-dessus, ou texte seul.
  const heroTxt = `<div class="hero-txt"><h1>${esc(nom)}</h1>${sousTitre ? `<p class="sous">${esc(sousTitre)}</p>` : ""}${d.accroche ? `<p class="lead">${esc(d.accroche)}</p>` : ""}
<p class="etat" data-etat hidden><i></i><span></span></p><div class="acts">${actsHero}</div></div>`;
  const heroFig = (sizes) => hero ? `<figure class="hero-img">${photoTag(hero, sizes, ' fetchpriority="high"')}</figure>` : "";
  const heroHtml = !hero || heroV === "texte"
    ? `<section class="hero h-texte" data-bloc="hero"><div class="w">${heroTxt}</div></section>`
    : heroV === "plein" ? `<section class="hero h-plein" data-bloc="hero">${heroFig("100vw")}<div class="w">${heroTxt}</div></section>`
    : heroV === "bandeau" ? `<section class="hero h-bandeau" data-bloc="hero">${heroFig("100vw")}<div class="w">${heroTxt}</div></section>`
    : `<section class="hero h-cote" data-bloc="hero"><div class="w">${heroTxt}${heroFig("(max-width:860px) 100vw, 50vw")}</div></section>`;

  const services = d.services.length ? `<section class="sec svc v-${D.v("services")}${D.fond("services")}" id="services" data-bloc="services" aria-labelledby="h-svc"><div class="w">
${tete("services", "h-svc", bistro ? "Au menu" : "Nos services")}
<ul class="svc-list">${d.services.map((s) => `<li><b>${esc(s.n)}</b>${s.p ? `<i>${esc(s.p)}</i>` : ""}${s.d ? `<span>${esc(s.d)}</span>` : ""}</li>`).join("")}</ul>
${d.servicesNote ? `<p class="note">${esc(d.servicesNote)}</p>` : ""}</div></section>` : "";

  const vA = D.v("apropos"), photoApropos = vA === "photo" ? (heroV === "texte" ? photos[0] : photos[1] || photos[0]) : null;
  const about = d.apropos ? `<section class="sec about v-${photoApropos ? "photo" : vA === "photo" ? "texte" : vA}${D.fond("apropos")}" id="apropos" data-bloc="apropos" aria-labelledby="h-about"><div class="w${photoApropos ? " about-g" : ""}"><div>
${tete("apropos", "h-about", d.aproposTitre || "À propos")}${paras(d.apropos, "a1")}</div>${photoApropos ? `<figure class="about-img">${photoTag(photoApropos, "(max-width:860px) 100vw, 45vw", ' loading="lazy" decoding="async"')}</figure>` : ""}</div></section>` : "";

  const vG = D.v("galerie");
  const galerie = gal.length ? `<section class="sec gal${D.fond("galerie")}" id="photos" data-bloc="galerie" aria-labelledby="h-gal"><div class="w">${tete("galerie", "h-gal", "En photos")}
<div class="gal-grid v-${vG} n${gal.length}${gal.length % 2 ? " impair" : ""}">${gal.map((k) => `<figure>${photoTag(k, vG === "bande" ? "(max-width:760px) 70vw, 30vw" : "(max-width:760px) 50vw, 33vw", ' loading="lazy" decoding="async"')}</figure>`).join("")}</div></div></section>`
    : composer && Array.isArray(d.ordre) && d.ordre.includes("galerie") ? `<section class="sec gal${D.fond("galerie")}" id="photos" data-bloc="galerie" aria-labelledby="h-gal"><div class="w">${tete("galerie", "h-gal", "En photos")}
<div class="gal-grid v-${vG} n6">${'<figure class="gal-vide"><span>Votre photo</span></figure>'.repeat(6)}</div></div></section>` : "";

  const emb = d.embauche && d.embauche.poste ? `<section class="sec emb${D.fond("embauche")}" id="emploi" data-bloc="embauche" aria-labelledby="h-emb"><div class="w"><div class="emb-box">
<h2 id="h-emb">${esc(D.titre("embauche", "On embauche"))}</h2><p class="emb-poste">${esc(d.embauche.poste)}</p>${d.embauche.texte ? `<p>${esc(d.embauche.texte).replace(/\n/g, "<br>")}</p>` : ""}
<p class="emb-how">${d.telephone ? `Pour postuler, appelez-nous au <a href="${tel}">${esc(d.telephone)}</a>${d.courriel ? ` ou écrivez à ${esc(d.courriel)}` : ""}.` : d.courriel ? `Pour postuler, écrivez à ${esc(d.courriel)}.` : "Pour postuler, passez nous voir."}</p></div></div></section>` : "";

  const faq = d.faq && d.faq.length ? `<section class="sec faq v-${D.v("faq")}${D.fond("faq")}" id="faq" data-bloc="faq" aria-labelledby="h-faq"><div class="w">${tete("faq", "h-faq", "Questions fréquentes")}
${D.v("faq") === "ouvert"
    ? `<dl class="faq-o">${d.faq.map((x) => `<div><dt>${esc(x.q)}</dt><dd>${esc(x.a)}</dd></div>`).join("")}</dl>`
    : `<div class="faq-l">${d.faq.map((x) => `<details><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`).join("")}</div>`}</div></section>` : "";

  // Formulaires (rendez-vous, soumission, contact). En ligne : envoyés à /api/site-demande. Ailleurs : ils ne partent pas.
  const champ = (lab, html) => `<label>${lab}${html}</label>`;
  const optsServices = d.services.length ? `<option value="">Choisir</option>${d.services.slice(0, 30).map((s) => `<option>${esc(s.n)}</option>`).join("")}<option>Autre</option>` : "";
  const piege = `<label class="hp" aria-hidden="true">Ne pas remplir<input name="site_web" tabindex="-1" autocomplete="off"></label>`;
  const formBloc = (id, type, titre, texte, champs, bouton) => `<section class="sec frm-sec${D.fond(type)}" id="${id}" data-bloc="${type}" aria-labelledby="h-${id}"><div class="w frm-grid">
<div><h2 id="h-${id}">${esc(D.titre(type, titre))}</h2><p class="frm-lead">${esc(D.intro(type) || texte)}</p></div>
<form class="frm" method="post" action="/api/site-demande" data-frm="${type}"><input type="hidden" name="type" value="${type}">${champs}${piege}
<button class="btn" type="submit">${bouton}</button><p class="frm-note" role="status">Vos renseignements servent seulement à répondre à votre demande.</p></form></div></section>`;
  const fNom = champ("Votre nom", `<input name="nom" required maxlength="120" autocomplete="name">`);
  const fTel = champ("Téléphone", `<input name="telephone" required maxlength="40" inputmode="tel" autocomplete="tel">`);
  const fCourriel = (req) => champ(req ? "Courriel" : "Courriel (facultatif)", `<input name="courriel" type="email" maxlength="200" autocomplete="email"${req ? " required" : ""}>`);
  const formRdv = d.formRdv ? formBloc("rdv", "rdv", "Demander un rendez-vous", "Laissez vos coordonnées et le moment qui vous convient. On vous rappelle pour confirmer.",
    `<div class="frm-2">${fNom}${fTel}</div>${optsServices ? champ("Service", `<select name="service">${optsServices}</select>`) : ""}${champ("Moment souhaité", `<input name="moment" maxlength="120" placeholder="Ex. mardi après-midi">`)}${champ("Message (facultatif)", `<textarea name="message" rows="3" maxlength="2000"></textarea>`)}`, "Envoyer la demande") : "";
  const formSoum = d.formSoumission ? formBloc("soumission", "soumission", "Demander une soumission", "Décrivez vos travaux. On vous rappelle pour en parler et vous donner un prix.",
    `<div class="frm-2">${fNom}${fTel}</div>${fCourriel(false)}${optsServices ? champ("Type de travaux", `<select name="service">${optsServices}</select>`) : ""}${champ("Adresse des travaux", `<input name="adresse" maxlength="200" autocomplete="street-address">`)}${champ("Vos travaux en quelques mots", `<textarea name="message" rows="4" maxlength="3000" required></textarea>`)}`, "Demander ma soumission") : "";
  const formContact = d.formContact ? formBloc("ecrire", "contact", "Nous écrire", "Une question? Écrivez-nous, on vous répond rapidement.",
    `<div class="frm-2">${fNom}${fCourriel(true)}</div>${champ("Message", `<textarea name="message" rows="4" maxlength="3000" required></textarea>`)}`, "Envoyer") : "";

  // Offre spéciale : masquée automatiquement après sa date de fin, sur un site en ligne.
  const auj = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const dateLongue = (iso) => { try { const dt = new Date(iso + "T12:00:00Z"); return new Intl.DateTimeFormat("fr-CA", { timeZone: "UTC", day: "numeric", month: "long", ...(iso.slice(0, 4) !== auj.slice(0, 4) ? { year: "numeric" } : {}) }).format(dt); } catch { return iso; } };
  const promoFin = d.promo && /^\d{4}-\d{2}-\d{2}$/.test(d.promo.fin || "") ? d.promo.fin : "";
  const promo = d.promo && (d.promo.titre || d.promo.texte) && !(enligne && promoFin && promoFin < auj) ? `<section class="sec promo v-${D.v("promo")}${D.fond("promo")}" id="offre" data-bloc="promo" aria-labelledby="h-promo"><div class="w"><div class="promo-box">
<h2 id="h-promo">${esc(d.promo.titre || "Offre spéciale")}</h2>${d.promo.texte ? `<p>${esc(d.promo.texte).replace(/\n/g, "<br>")}</p>` : ""}${promoFin ? `<p class="promo-fin">Jusqu'au ${esc(dateLongue(promoFin))}.</p>` : ""}</div></div></section>` : "";

  const infos = d.infos.length ? `<div class="infos"><h3>Bon à savoir</h3><ul>${d.infos.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : "";
  // Avis clients : seulement de vrais avis, publiés après vérification. Jamais d'avis d'exemple.
  const avisL = Array.isArray(row.avis) ? row.avis : [];
  const moy = avisL.length ? avisL.reduce((a, x) => a + (+x.note || 0), 0) / avisL.length : 0;
  const etoiles = (n) => "★★★★★".slice(0, Math.round(n)) + "☆☆☆☆☆".slice(0, 5 - Math.round(n));
  const moisAn = (ts) => new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, month: "long", year: "numeric" }).format(new Date(ts));
  const avisSec = d.avis ? `<section class="sec avis${D.fond("avis")}" id="avis" data-bloc="avis" aria-labelledby="h-avis"><div class="w frm-grid">
<div><h2 id="h-avis">${esc(D.titre("avis", "Avis de nos clients"))}</h2>
${avisL.length ? `<p class="avis-moy"><span class="etoiles" aria-hidden="true">${etoiles(moy)}</span> ${String(Math.round(moy * 10) / 10).replace(".", ",")} sur 5, ${avisL.length} avis</p>
<ul class="avis-l">${avisL.slice(0, 12).map((a) => `<li><p class="avis-n"><span class="etoiles" role="img" aria-label="${+a.note} sur 5">${etoiles(+a.note)}</span> <b>${esc(a.nom)}</b> <span class="avis-d">${esc(moisAn(a.ts))}</span></p>${a.texte ? `<p>${esc(a.texte)}</p>` : ""}</li>`).join("")}</ul>` : `<p class="frm-lead">${esc(D.intro("avis") || "Aucun avis pour l'instant. Soyez le premier à donner le vôtre.")}</p>`}</div>
<form class="frm" method="post" action="/api/site-avis" data-frm="avis"><p class="frm-t">Donner votre avis</p>
<fieldset class="stars-in"><legend>Votre note</legend><div class="stars-r">${[5, 4, 3, 2, 1].map((n) => `<input type="radio" id="note-${n}" name="note" value="${n}"${n === 5 ? " required" : ""}><label for="note-${n}" title="${n} sur 5"><span class="sr">${n} sur 5</span><span aria-hidden="true">★</span></label>`).join("")}</div></fieldset>
<label>Votre prénom<input name="nom" required maxlength="60" autocomplete="given-name"></label>
<label>Votre avis (facultatif)<textarea name="texte" rows="3" maxlength="800"></textarea></label>
<label class="hp" aria-hidden="true">Ne pas remplir<input name="site_web" tabindex="-1" autocomplete="off"></label>
<button class="btn" type="submit">Envoyer mon avis</button><p class="frm-note" role="status">Votre avis est publié après vérification par le commerce.</p></form></div></section>` : "";

  // Horaires spéciaux (Fêtes, vacances) : ceux qui ne sont pas passés, affichés sous l'horaire et pris en compte par « Ouvert maintenant ».
  const jourMois = (iso) => new Intl.DateTimeFormat("fr-CA", { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(iso + "T12:00:00Z"));
  const speciaux = d.horaireSpecial.filter((x) => (x.au || x.du) >= auj).sort((a, b) => a.du.localeCompare(b.du)).slice(0, 6);
  const horaire = ouvertsJours.length || d.horaireNote || speciaux.length ? `<div class="hours"><h2 id="horaire">Horaire</h2>
<table>${JOURS.map(([k, l]) => { const h = d.horaire[k]; return `<tr data-j="${k}"><td>${l}</td><td>${h ? `${heure(h[0])} à ${heure(h[1])}` : "Fermé"}</td></tr>`; }).join("")}</table>
${speciaux.length ? `<ul class="special">${speciaux.map((x) => `<li><b>${x.au && x.au !== x.du ? `Du ${jourMois(x.du)} au ${jourMois(x.au)}` : `Le ${jourMois(x.du)}`}</b> : ${Array.isArray(x.h) ? `${heure(x.h[0])} à ${heure(x.h[1])}` : "fermé"}${x.note ? ` <span>${esc(x.note)}</span>` : ""}</li>`).join("")}</ul>` : ""}
${d.horaireNote ? `<p class="note">${esc(d.horaireNote)}</p>` : ""}${infos}</div>` : "";

  const adresse = [d.adresse, [ville, d.codepostal].filter(Boolean).join(" ")].filter(Boolean);
  const carte = d.lat && d.lon ? (() => {
    const lat = +d.lat, lon = +d.lon;
    const bbox = [lon - 0.0065, lat - 0.0032, lon + 0.0065, lat + 0.0032].map((n) => n.toFixed(5)).join(",");
    return `<div class="map"><iframe title="Carte : ${esc(nom)}" loading="lazy" src="https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&amp;layer=mapnik&amp;marker=${lat.toFixed(5)},${lon.toFixed(5)}"></iframe></div>`;
  })() : composer && d.adresse ? `<div class="map map-vide"><span>La carte s'affiche ici, à partir de votre adresse.</span></div>` : "";
  const joindre = `<div class="contact"><h2 id="joindre">${esc(D.titre("coordonnees", "Nous joindre"))}</h2>
${adresse.length ? `<address>${adresse.map(esc).join("<br>")}</address>` : ""}
${d.telephone ? `<p class="big"><a href="${tel}">${esc(d.telephone)}</a></p>` : ""}
${d.courriel ? `<p>${esc(d.courriel)}</p>` : ""}
${okUrl(d.facebook) || okUrl(d.instagram) ? `<p class="soc">${okUrl(d.facebook) ? `<a href="${esc(d.facebook)}" target="_blank" rel="noopener">Facebook</a>` : ""}${okUrl(d.instagram) ? `<a href="${esc(d.instagram)}" target="_blank" rel="noopener">Instagram</a>` : ""}</p>` : ""}
${d.rbq ? `<p class="rbq">Licence RBQ ${esc(d.rbq)}</p>` : ""}${!horaire ? infos : ""}
${iti ? `<p><a class="btn ghost" href="${esc(iti)}" target="_blank" rel="noopener">Itinéraire dans Google Maps</a></p>` : ""}
${carte}</div>`;

  // Sections libres : un titre, un texte et un bouton, que le client écrit lui-même.
  const libres = {};
  for (const k of SECTIONS_LIBRES) {
    const L = S[k];
    if (!L || !(L.titre || L.texte)) continue;
    libres[k] = `<section class="sec libre v-${L.v || "texte"}${D.fond(k)}" id="${k}" data-bloc="${k}"${L.titre ? ` aria-labelledby="h-${k}"` : ""}><div class="w"><div class="libre-box">
${L.titre ? `<h2 id="h-${k}">${esc(L.titre)}</h2>` : ""}${L.intro ? `<p class="intro">${esc(L.intro)}</p>` : ""}${paras(L.texte)}${L.bouton && L.lien ? `<p class="libre-act"><a class="btn" href="${esc(L.lien)}"${L.lien.startsWith("https://") ? ' target="_blank" rel="noopener"' : ""}>${esc(L.bouton)}</a></p>` : ""}</div></div></section>`;
  }
  // Demandes sur mesure : ce que Composer n'offre pas encore. Visibles seulement dans Composer ; Studio Atlas les construit.
  const mesures = {};
  if (composer) for (const k of SECTIONS_MESURE) {
    const M = S[k];
    if (!M) continue;
    mesures[k] = `<section class="sec mesure${D.fond(k)}" data-bloc="${k}"><div class="w"><div class="mesure-box"><h2>${esc(M.titre || "Votre section sur mesure")}</h2>${M.texte ? paras(M.texte) : ""}<p class="mesure-n">Section sur mesure : Studio Atlas la conçoit pour vous et vous la montre avant la mise en ligne.</p></div></div></section>`;
  }

  // Ordre des sections : celui choisi dans Composer (glisser-déposer), sinon l'ordre par défaut.
  const BLOCS = { apropos: about, services, rdv: formRdv, soumission: formSoum, galerie, promo, avis: avisSec, embauche: emb, faq,
    coordonnees: `<section class="sec info${D.fond("coordonnees")}" data-bloc="coordonnees" aria-label="Horaire et coordonnées"><div class="w">${horaire}${joindre}</div></section>`, contact: formContact, ...libres, ...mesures };
  const vus = new Set();
  const corps = [...(Array.isArray(d.ordre) ? d.ordre : []), ...ORDRE_DEFAUT].filter((k) => BLOCS[k] !== undefined && !vus.has(k) && vus.add(k)).map((k) => BLOCS[k]).join("\n");

  const lienSlug = encodeURIComponent(row.slug || "");
  const bandeau = mode === "demo" ? `<div class="apercu" role="note"><div class="w"><p><strong>Site de démonstration.</strong> Ce commerce est inventé, et ses photos sont générées par IA.</p></div></div>`
    : apercu ? `<div class="apercu" role="note"><div class="w"><p><strong>Aperçu préparé par Studio Atlas Rimouski pour ${esc(nom)}.</strong> Ce n'est pas un site officiel.${exemples ? " Les photos sont des exemples générés par IA." : ""}</p><a href="${origine}/contact.html?apercu=${lienSlug}&amp;entreprise=${encodeURIComponent(nom)}#contact">Je veux ce site</a></div></div>` : "";
  const finApercu = apercu ? `<section class="fin"><div class="w"><h2>Ce site peut être le vôtre cette semaine.</h2>
<p>30 $ par mois, tout compris : hébergement, sécurité, Google et vos changements par texto en 48 heures, ou votre mois est remboursé. On change les textes, les photos ou les couleurs gratuitement avant la mise en ligne. Vous n'avez rien à payer tant que vous n'avez pas dit oui.</p>
<p><a class="btn" href="${origine}/contact.html?apercu=${lienSlug}&amp;entreprise=${encodeURIComponent(nom)}#contact">Je veux ce site</a> <a class="btn ghost" href="${origine}/forfaits.html">Voir les prix</a></p>
<p class="petit">Pas intéressé ? Aucun souci : répondez « Non merci » à notre message et on efface cet aperçu.</p></div></section>` : "";

  const credit = d.mention !== false ? `<a href="${origine}/" rel="noopener">Site par Studio Atlas Rimouski</a>` : "";
  const jsonld = enligne ? `<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org", "@type": "LocalBusiness", name: nom, description: d.accroche || undefined,
    url: row.domaine ? "https://" + row.domaine + "/" : undefined, telephone: d.telephone || undefined, email: d.courriel || undefined,
    image: (hero || photos[0]) && !estExemple(hero || photos[0]) && row.domaine ? "https://" + row.domaine + img(hero || photos[0], 1600) : undefined,
    address: d.adresse ? { "@type": "PostalAddress", streetAddress: d.adresse, addressLocality: ville, postalCode: d.codepostal || undefined, addressRegion: "QC", addressCountry: "CA" } : undefined,
    geo: d.lat && d.lon ? { "@type": "GeoCoordinates", latitude: +d.lat, longitude: +d.lon } : undefined,
    openingHoursSpecification: ouvertsJours.map(([k]) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: { lun: "Monday", mar: "Tuesday", mer: "Wednesday", jeu: "Thursday", ven: "Friday", sam: "Saturday", dim: "Sunday" }[k], opens: d.horaire[k][0], closes: d.horaire[k][1] })),
    sameAs: [d.facebook, d.instagram].filter(okUrl),
  }).replace(/</g, "\\u003c")}</script>` : "";

  const heures = Object.fromEntries(ouvertsJours.map(([k]) => [k, d.horaire[k]]));
  const beacon = apercu && suivi ? `setTimeout(function(){try{var b=JSON.stringify({w:innerWidth});if(!(navigator.sendBeacon&&navigator.sendBeacon('/apercu/${lienSlug}/v',b)))fetch('/apercu/${lienSlug}/v',{method:'POST',body:b,keepalive:true})}catch(e){}},1500);` : "";
  // Formulaires : vrais envois en ligne ; dans un aperçu ou dans Composer, un message explique qu'ils ne partent pas.
  const formsJs = d.formRdv || d.formSoumission || d.formContact || d.avis ? (enligne && suivi
    ? `document.querySelectorAll('form.frm').forEach(function(f){f.addEventListener('submit',function(e){e.preventDefault();var n=f.querySelector('.frm-note'),b=f.querySelector('button');b.disabled=true;n.textContent='Envoi…';var o={};new FormData(f).forEach(function(v,k){o[k]=v});o.duree=Date.now()-T0;fetch(f.getAttribute('action'),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(o)}).then(function(r){return r.json()}).then(function(j){if(j.ok){f.reset();n.textContent=f.dataset.frm==='avis'?'Merci! Votre avis sera publié après vérification.':'Merci! Votre demande est envoyée. On vous répond rapidement.';n.className='frm-note ok';}else{n.textContent=j.error||'L\\'envoi n\\'a pas fonctionné. Appelez-nous.';}b.disabled=false;}).catch(function(){n.textContent='L\\'envoi n\\'a pas fonctionné. Appelez-nous.';b.disabled=false;});});});`
    : `document.querySelectorAll('form.frm').forEach(function(f){f.addEventListener('submit',function(e){e.preventDefault();var n=f.querySelector('.frm-note');n.textContent=f.dataset.frm==='avis'?'Ceci est un aperçu : les avis ne s\\'envoient pas encore. Une fois le site en ligne, chaque avis est vérifié avant d\\'être publié.':'Ceci est un aperçu : le formulaire ne s\\'envoie pas encore. Une fois le site en ligne, chaque demande arrive par courriel.';n.className='frm-note ok';});});`) : "";
  // Composer : la page parente reçoit la position de chaque section (glisser-déposer, barre d'outils) et la sélection.
  const composerJs = composer ? COMPOSER_JS : "";

  const navLiens = [
    d.services.length ? `<a href="#services">${bistro ? "Menu" : "Services"}</a>` : "",
    d.formRdv ? '<a href="#rdv">Rendez-vous</a>' : d.formSoumission ? '<a href="#soumission">Soumission</a>' : "",
    horaire ? '<a href="#horaire">Horaire</a>' : "",
    d.avis ? '<a href="#avis">Avis</a>' : "",
    '<a href="#joindre">Nous joindre</a>',
    composer && d.anglais ? '<a href="#haut" lang="en" title="Version anglaise, traduite par Studio Atlas">EN</a>' : "",
  ].join("");

  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(nom)}${sousTitre ? " | " + esc(sousTitre) : ""}</title>
<meta name="description" content="${esc(desc)}">
${enligne ? (row.domaine ? `<link rel="canonical" href="https://${esc(row.domaine)}/">` : "") : '<meta name="robots" content="noindex,nofollow">'}
<meta property="og:title" content="${esc(nom)}"><meta property="og:description" content="${esc(desc)}">${(hero || photos[0]) && !String(hero || photos[0]).startsWith("client:") ? `<meta property="og:image" content="${origine}${img(hero || photos[0], 1600)}">` : ""}
<meta name="theme-color" content="${D.couleurEntete}">
<link rel="preload" href="/exemples/fonts/${D.policeTitre}.woff" as="font" type="font/woff" crossorigin>
<style>${D.css}${CSS}${THEME_CSS[theme] || ""}</style>${jsonld}</head>
<body class="t-${theme} ${D.corps}${composer ? " mode-composer" : ""}">${bandeau}${annonce}
<header class="hd"><div class="w"><a class="logo" href="#haut" aria-label="${esc(nom)}, haut de la page">${logo}</a>
<nav aria-label="Sections">${navLiens}</nav>
${tel ? `<a class="btn sm" href="${tel}">Appeler</a>` : ""}</div></header>
${theme === "chantier" && d.rbq ? `<div class="rbq-bar"><div class="w">Licence RBQ ${esc(d.rbq)}${d.telephone ? ` <a href="${tel}">${esc(d.telephone)}</a>` : ""}</div></div>` : ""}
<main id="haut">
${heroHtml}
${corps}
${finApercu}</main>
<footer><div class="w"><p><strong>${esc(nom)}</strong>${adresse.length ? "<br>" + adresse.map(esc).join(", ") : ""}${d.telephone ? `<br><a href="${tel}">${esc(d.telephone)}</a>` : ""}</p><p>${enligne && exemples ? "Certaines photos sont des illustrations.<br>" : ""}${credit}${enligne ? `${credit ? " · " : ""}<a href="/admin" rel="nofollow">Gestion</a>` : ""}</p></div></footer>
${tel || iti || resa || cmd ? `<div class="bar">${resa || cmd ? (resa || cmd).replace('class="btn"', 'class="btn full"') + (tel ? `<a class="btn ghost full" href="${tel}">Appeler</a>` : "") : boutons(" full")}</div>` : ""}
<script>(function(){var T0=Date.now();var H=${JSON.stringify(heures).replace(/</g, "\\u003c")};var S=${JSON.stringify(speciaux.map((x) => [x.du, x.au || x.du, Array.isArray(x.h) ? x.h : 0])).replace(/</g, "\\u003c")};var J=['dim','lun','mar','mer','jeu','ven','sam'],N={dim:'dimanche',lun:'lundi',mar:'mardi',mer:'mercredi',jeu:'jeudi',ven:'vendredi',sam:'samedi'};
function mn(t){var a=t.split(':');return +a[0]*60+(+a[1]);}function f(t){var a=t.split(':'),h=+a[0],m=+a[1];return h+' h'+(m?' '+(m<10?'0':'')+m:'');}
try{var p={};new Intl.DateTimeFormat('en-CA',{timeZone:'${TZ}',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date()).forEach(function(x){p[x.type]=x.value});
var di={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6}[p.weekday],m=(+p.hour%24)*60+(+p.minute),k=J[di];
var A0=new Intl.DateTimeFormat('en-CA',{timeZone:'${TZ}',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());function sp(i){var t=new Date(A0+'T12:00:00Z');t.setUTCDate(t.getUTCDate()+i);var s=t.toISOString().slice(0,10);for(var q=0;q<S.length;q++)if(s>=S[q][0]&&s<=S[q][1])return S[q];}function hj(i,j){var x=sp(i);return x?x[2]||null:H[j];}
var tr=document.querySelector('tr[data-j="'+k+'"]');if(tr)tr.className='auj';
var el=document.querySelector('[data-etat]'),r=hj(0,k),txt='',o=false;
if(el&&(Object.keys(H).length||S.length)){if(r&&m>=mn(r[0])&&m<(mn(r[1])||1440)){o=true;txt='Ouvert maintenant, jusqu’à '+f(r[1]);}
else{for(var i=0;i<8;i++){var dd=J[(di+i)%7],rr=hj(i,dd);if(!rr)continue;if(i===0&&m>=mn(rr[0]))continue;txt='Fermé en ce moment. Ouvre '+(i===0?'aujourd’hui':i===1?'demain':N[dd])+' à '+f(rr[0])+'.';break;}}
if(txt){el.querySelector('span').textContent=txt;if(o)el.className='etat ouvert';el.hidden=false;}}}catch(e){}
${formsJs}${composerJs}${beacon}})();</script>
</body></html>`;
}

// Script de Composer dans la page : position de chaque section, sélection, défilement, raccourcis.
const COMPOSER_JS = `document.documentElement.style.scrollBehavior='auto';var B=[].slice.call(document.querySelectorAll('[data-bloc]')),J=0;function geo(){parent.postMessage({atlasGeo:1,j:J,y:scrollY,h:document.documentElement.scrollHeight,vh:innerHeight,b:B.map(function(el){var r=el.getBoundingClientRect();return{id:el.getAttribute('data-bloc'),t:r.top+scrollY,h:r.height};})},'*');}var rq=0;function q(){if(!rq)rq=requestAnimationFrame(function(){rq=0;geo();});}addEventListener('scroll',q,{passive:true});addEventListener('resize',q);addEventListener('load',q);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(q);[].forEach.call(document.images,function(im){if(!im.complete)im.addEventListener('load',q);});document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a');if(a&&!/^#/.test(a.getAttribute('href')||''))e.preventDefault();var b=e.target.closest&&e.target.closest('[data-bloc]');parent.postMessage({atlasSelect:b?b.getAttribute('data-bloc'):null},'*');});document.addEventListener('keydown',function(e){if(e.key==='Escape')parent.postMessage({atlasSelect:null},'*');else if((e.ctrlKey||e.metaKey)&&/^[zy]$/i.test(e.key)){e.preventDefault();parent.postMessage({atlasKey:e.key.toLowerCase()==='y'||e.shiftKey?'redo':'undo'},'*');}});function sel(id){B.forEach(function(el){el.classList.toggle('cp-sel',el.getAttribute('data-bloc')===id);});}addEventListener('message',function(e){var m=e.data||{};if(m.jeton)J=m.jeton;if(typeof m.y==='number')scrollTo(0,m.y);if(m.voir){var el=document.querySelector('[data-bloc="'+m.voir+'"]'),hd=document.querySelector('.hd');if(el)scrollTo(0,Math.max(0,el.getBoundingClientRect().top+scrollY-(hd&&getComputedStyle(hd).position==='sticky'?hd.offsetHeight:0)-8));}if(m.scrollBy)scrollBy(0,m.scrollBy);if('sel' in m)sel(m.sel);if(m.flash){var f=document.querySelector('[data-bloc="'+m.flash+'"]');if(f){f.classList.remove('cp-flash');void f.offsetWidth;f.classList.add('cp-flash');}}q();});geo();parent.postMessage({atlasPret:1},'*');`;

const CSS = `*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;scroll-padding-top:96px}@media(prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}
body{margin:0;background:var(--bg);color:var(--fg);font:400 17px/1.6 B,system-ui,sans-serif;overflow-wrap:break-word}
.w{width:min(1120px,calc(100% - 40px));margin-inline:auto}
h1,h2{font-family:T,Georgia,serif;font-weight:var(--tw,700);line-height:1.05;margin:0;hyphens:manual;text-wrap:balance}
h1{font-size:clamp(42px,7.4vw,88px);letter-spacing:-.02em}h2{font-size:clamp(30px,4vw,46px);letter-spacing:-.01em;margin-bottom:28px}
.cs-majuscules h1,.cs-majuscules h2,.cs-majuscules .logo .nom{text-transform:uppercase;letter-spacing:0}
a{color:inherit}p{margin:0}
:focus-visible{outline:3px solid var(--acc2);outline-offset:3px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:50px;padding:0 24px;border-radius:var(--btn-r);font:700 16px/1.1 B,system-ui,sans-serif;text-decoration:none;border:2px solid var(--btn-line,var(--acc));background:var(--acc);color:var(--acc-ink);text-align:center}
.btn.ghost{background:transparent;color:inherit;border-color:currentColor}.btn.sm{min-height:42px;padding:0 18px;font-size:15px}
.hd{position:sticky;top:0;z-index:20;background:var(--hd-bg);color:var(--hd-fg);border-bottom:1px solid var(--line)}
.hd .w{display:flex;align-items:center;gap:24px;min-height:72px}.logo{text-decoration:none;min-width:0}
.logo .nom{font-family:T,Georgia,serif;font-weight:var(--tw,700);font-size:clamp(19px,2.4vw,25px);line-height:1.1;display:block}
.logo-img{display:block;max-height:48px;max-width:min(220px,46vw);width:auto;height:auto}
.hd nav{margin-left:auto;display:flex;gap:26px}.hd nav a{text-decoration:none;font-weight:700;font-size:15px}.hd nav a:hover{text-decoration:underline;text-underline-offset:5px}
@media(max-width:760px){.hd nav{display:none}.hd .btn{margin-left:auto}}
.hero{padding:clamp(28px,6vw,80px) 0 clamp(40px,7vw,96px)}
.sous{margin-top:14px;font-weight:700;color:var(--muted)}.lead{font-size:clamp(19px,2.1vw,23px);line-height:1.45;max-width:30em;margin-top:18px}
.etat{display:flex;align-items:center;gap:10px;margin-top:22px;font-weight:700}.etat[hidden]{display:none}
.etat i{width:11px;height:11px;border-radius:50%;background:#98A1AB;flex:none}.etat.ouvert i{background:#1E9E57;box-shadow:0 0 0 4px rgba(30,158,87,.18)}
.acts{display:flex;flex-wrap:wrap;gap:12px;margin-top:26px}
.hero-img{margin:0;overflow:hidden;background:var(--line)}.hero-img img{width:100%;height:100%;object-fit:cover;display:block}
.h-cote .w{display:grid;grid-template-columns:1.05fr .95fr;gap:clamp(24px,5vw,72px);align-items:center}
.h-cote .hero-img{aspect-ratio:5/4;border-radius:var(--img-r)}
@media(max-width:860px){.h-cote .w{grid-template-columns:1fr}.h-cote .hero-img{order:-1;aspect-ratio:16/11}}
.h-texte{padding:clamp(48px,9vw,128px) 0 clamp(44px,7vw,96px)}.h-texte h1{font-size:clamp(52px,10vw,132px)}.h-texte .lead{max-width:34em}
.h-plein{position:relative;padding:0;min-height:clamp(480px,74vh,780px);display:grid;align-items:end;color:#fff;background:#141414}
.h-plein .hero-img{position:absolute;inset:0}
.h-plein::after{content:"";position:absolute;inset:0;background:rgba(12,12,12,.5)}
.h-plein .w{position:relative;z-index:1;padding:clamp(120px,16vw,200px) 0 clamp(40px,6vw,72px)}
.h-plein .sous,.h-plein .etat{color:#fff}.h-plein .sous{opacity:.86}.h-plein .btn.ghost{color:#fff;border-color:#fff}
.h-plein .btn:not(.ghost){background:#fff;border-color:#fff;color:#141414}
.h-bandeau{padding-top:0}.h-bandeau .hero-img{aspect-ratio:21/8;max-height:64vh;width:100%}
.h-bandeau .hero-txt{position:relative;background:var(--bg);max-width:780px;margin-top:clamp(-150px,-10vw,-64px);padding:clamp(20px,3vw,36px) clamp(20px,3vw,40px) 0 0}
@media(max-width:860px){.h-bandeau .hero-img{aspect-ratio:4/3}.h-bandeau .hero-txt{margin-top:-48px;padding:20px 20px 0 0}}
.sec{padding:clamp(52px,8vw,100px) 0;border-top:1px solid var(--line)}
.intro{font-size:clamp(18px,1.9vw,21px);line-height:1.5;color:var(--muted);max-width:36em;margin:-14px 0 30px}
.about p{font-size:clamp(19px,2vw,23px);line-height:1.5;max-width:36em}.about p+p{margin-top:16px}.about .intro{font-size:clamp(18px,1.9vw,21px)}
.about-g{display:grid;grid-template-columns:1.1fr .9fr;gap:clamp(28px,5vw,72px);align-items:center}
.about-img{margin:0;aspect-ratio:4/5;overflow:hidden;border-radius:var(--img-r);background:var(--line)}.about-img img{width:100%;height:100%;object-fit:cover;display:block}
@media(max-width:860px){.about-g{grid-template-columns:1fr}.about-img{aspect-ratio:4/3}}
.about.v-grand .a1{font-family:T,Georgia,serif;font-weight:var(--tw,700);font-size:clamp(28px,3.8vw,46px);line-height:1.18;max-width:21em;letter-spacing:-.01em}
.about.v-grand .a1~p{max-width:40em;font-size:clamp(17px,1.8vw,20px);color:var(--muted)}
.svc-list{list-style:none;margin:0;padding:0}
.svc-list li{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 16px;padding:18px 0;border-bottom:1px solid var(--line)}
.svc-list b{font-size:19px;line-height:1.3;flex:1 1 auto}.svc-list i{font-style:normal;font-weight:700;white-space:nowrap;margin-left:auto}
.svc-list span{flex-basis:100%;color:var(--muted);font-size:16px;line-height:1.45}
.v-colonnes .svc-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 56px}
@media(max-width:760px){.v-colonnes .svc-list{grid-template-columns:1fr}}
.v-menu .svc-list{max-width:820px}.v-menu .svc-list li{border-bottom:0;padding:14px 0}
.v-menu .svc-list li::after{content:"";order:2;flex:1 1 40px;border-bottom:2px dotted var(--muted);transform:translateY(-6px);min-width:24px}
.v-menu .svc-list b{flex:0 1 auto;order:1;font-family:T,Georgia,serif;font-weight:var(--tw,700)}.v-menu .svc-list i{order:3;margin-left:0;color:var(--acc);font-size:19px}.v-menu .svc-list span{order:4}
.v-cartes .svc-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:14px}
.v-cartes .svc-list li{flex-direction:column;align-items:flex-start;flex-wrap:nowrap;gap:6px;background:var(--card);border:1px solid var(--line);border-top:4px solid var(--acc);border-radius:var(--img-r);padding:20px 20px 22px}
.v-cartes .svc-list b{flex:0 0 auto;order:1}.v-cartes .svc-list span{order:2;flex-basis:auto}.v-cartes .svc-list i{order:3;margin:auto 0 0;padding-top:12px;font-size:20px}
.v-grand .svc-list li{padding:22px 0;gap:6px 28px}
.v-grand .svc-list b{font-family:T,Georgia,serif;font-weight:var(--tw,700);font-size:clamp(24px,3vw,36px);line-height:1.12}
.v-grand .svc-list i{font-family:T,Georgia,serif;font-weight:var(--tw,700);font-size:clamp(21px,2.4vw,30px)}
.note{margin-top:20px;color:var(--muted)}
.gal-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.gal-grid figure{margin:0;aspect-ratio:4/3;overflow:hidden;border-radius:var(--img-r);background:var(--line)}.gal-grid img{width:100%;height:100%;object-fit:cover;display:block}
.gal-grid .gal-vide{display:grid;place-items:center;background:transparent;border:2px dashed currentColor;opacity:.35;font-size:15px}
.v-grille.n1{grid-template-columns:1fr}.v-grille.n1 figure{aspect-ratio:21/9}.v-grille.n2,.v-grille.n4{grid-template-columns:1fr 1fr}
@media(max-width:760px){.v-grille{grid-template-columns:1fr 1fr;gap:8px}.v-grille.impair figure:first-child{grid-column:1/-1;aspect-ratio:16/10}}
.v-mosaique{grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:clamp(110px,15vw,210px)}.v-mosaique figure{aspect-ratio:auto}
.v-mosaique figure:first-child{grid-column:span 2;grid-row:span 2}.v-mosaique.n3 figure:not(:first-child){grid-column:span 2}
.v-mosaique.n1,.v-mosaique.n2{grid-template-columns:repeat(2,minmax(0,1fr))}.v-mosaique.n1 figure:first-child{grid-column:span 2}.v-mosaique.n2 figure:first-child{grid-column:auto}
@media(max-width:760px){.v-mosaique{grid-template-columns:1fr 1fr;grid-auto-rows:140px;gap:8px}}
.v-bande{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:12px;padding-bottom:10px;scrollbar-width:thin}
.v-bande figure{flex:0 0 clamp(230px,30vw,380px);aspect-ratio:3/4;scroll-snap-align:start}
.info .w{display:grid;grid-template-columns:1fr 1fr;gap:clamp(40px,6vw,88px);align-items:start}@media(max-width:860px){.info .w{grid-template-columns:1fr}}
.hours table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:18px}
.hours td{padding:12px 0;border-bottom:1px solid var(--line)}.hours td+td{text-align:right}
.hours .special{list-style:none;margin:14px 0 0;padding:0;font-size:17px}.hours .special li{padding:9px 0;border-bottom:1px solid var(--line)}.hours .special span{color:var(--muted)}
.hours tr.auj td{font-weight:700}.hours tr.auj td:first-child::after{content:" (aujourd’hui)";font-weight:400;color:var(--muted)}
address{font-style:normal;font-size:20px;line-height:1.5}.contact p{margin-top:12px}.contact .big{font-size:24px;font-weight:700}.contact .big a{text-decoration:none}
.soc{display:flex;gap:20px;font-weight:700}.rbq{color:var(--muted)}
.map{margin-top:26px;aspect-ratio:16/10;border:1px solid var(--line);border-radius:var(--img-r);overflow:hidden;background:var(--line)}.map iframe{width:100%;height:100%;border:0;display:block}
footer{padding:44px 0 48px;border-top:1px solid var(--line);font-size:15px;color:var(--muted)}footer .w{display:flex;flex-wrap:wrap;gap:16px 40px;justify-content:space-between}footer strong{color:var(--fg)}
.bar{position:fixed;left:0;right:0;bottom:0;z-index:30;display:none;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:var(--bar-bg);border-top:1px solid var(--line)}
.bar .btn{flex:1;min-height:48px;padding:0 10px;font-size:15px}
@media(max-width:760px){.bar{display:flex}footer{padding-bottom:110px}}
.apercu{background:#0B1B33;color:#E8F2F8;font:400 14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
.apercu .w{display:flex;flex-wrap:wrap;align-items:center;gap:10px 20px;padding:11px 0}.apercu p{flex:1 1 420px}.apercu strong{color:#fff}
.apercu a{background:#A9D9EC;color:#0B1B33;padding:9px 16px;border-radius:999px;text-decoration:none;font-weight:700;white-space:nowrap}
.annonce{background:var(--acc2);color:var(--acc2-ink);font-weight:700;font-size:15px;text-align:center}.annonce .w{padding:10px 0}
.emb-box{background:var(--card);border:1px solid var(--line);border-left:6px solid var(--acc);border-radius:var(--img-r);padding:clamp(24px,4vw,44px);max-width:860px}
.emb-box h2{margin-bottom:10px}.emb-poste{font-size:clamp(20px,2.4vw,26px);font-weight:700;margin-bottom:12px}.emb-box p+p{margin-top:12px}.emb-how{color:var(--muted)}
.faq-l{max-width:860px;border-top:1px solid var(--line)}.faq-l details{border-bottom:1px solid var(--line)}
.faq-l summary{cursor:pointer;list-style:none;padding:18px 40px 18px 0;font-weight:700;font-size:18px;position:relative}.faq-l summary::-webkit-details-marker{display:none}
.faq-l summary::after{content:"+";position:absolute;right:6px;top:14px;font-size:24px;font-weight:400;color:var(--acc)}.faq-l details[open] summary::after{content:"–"}.faq-l details p{padding:0 0 18px;color:var(--muted);max-width:44em}
.faq-o{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:30px 56px;margin:0;max-width:1040px}
.faq-o div{border-top:2px solid var(--fg);padding-top:14px}.faq-o dt{font-weight:700;font-size:19px;line-height:1.35;margin-bottom:8px}.faq-o dd{margin:0;color:var(--muted)}
@media(max-width:760px){.faq-o{grid-template-columns:1fr;gap:24px}}
.frm-grid{display:grid;grid-template-columns:.8fr 1.2fr;gap:clamp(28px,5vw,72px);align-items:start}@media(max-width:860px){.frm-grid{grid-template-columns:1fr}}
.frm-lead{font-size:19px;color:var(--muted);max-width:26em}
.frm{display:grid;gap:14px;background:var(--card);border:1px solid var(--line);border-radius:var(--img-r);padding:clamp(20px,3vw,32px)}
.frm label{display:grid;gap:6px;font-weight:700;font-size:15px}.frm-2{display:grid;grid-template-columns:1fr 1fr;gap:14px}@media(max-width:560px){.frm-2{grid-template-columns:1fr}}
.frm input,.frm select,.frm textarea{font:400 16px/1.4 B,system-ui,sans-serif;color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:min(var(--btn-r),8px);padding:12px 14px;width:100%}
.frm input:focus,.frm select:focus,.frm textarea:focus{outline:2px solid var(--acc2);outline-offset:1px}
.frm .btn{justify-self:start}.frm-note{font-size:14px;color:var(--muted)}.frm-note.ok{color:var(--fg);font-weight:700}
.hp{position:absolute!important;left:-9999px;width:1px;height:1px;overflow:hidden}
.infos{margin-top:28px}.infos h3{font:700 18px/1.3 B,system-ui,sans-serif;margin:0 0 8px}.infos ul{list-style:none;margin:0;padding:0}
.infos li{padding:8px 0 8px 28px;position:relative;border-bottom:1px solid var(--line)}.infos li::before{content:"✓";position:absolute;left:4px;color:var(--acc);font-weight:700}
.t-atelier .infos li::before,.t-bistro .infos li::before{color:var(--acc2)}
.sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.etoiles{color:#D99A00;letter-spacing:2px}.avis-moy{font-weight:700;font-size:19px;margin-top:-10px}.avis-moy .etoiles{font-size:22px}
.avis-l{list-style:none;margin:22px 0 0;padding:0}.avis-l li{padding:16px 0;border-top:1px solid var(--line)}.avis-l p+p{margin-top:6px;color:var(--muted)}
.avis-d{color:var(--muted);font-size:14px}.frm-t{font:var(--tw,700) 20px/1.2 T,Georgia,serif}
.stars-in{border:0;margin:0;padding:0}.stars-in legend{font-weight:700;font-size:15px;padding:0;margin-bottom:4px}
.stars-r{display:inline-flex;flex-direction:row-reverse;gap:2px}.stars-r input{position:absolute;opacity:0;width:1px;height:1px}
.stars-r label{display:block!important;font-size:32px;line-height:1;color:#C9CDD2;cursor:pointer;padding:2px}
.stars-r input:checked~label,.stars-r label:hover,.stars-r label:hover~label{color:#D99A00}
.stars-r input:focus-visible+label{outline:2px solid var(--acc2);outline-offset:2px}
.promo-box{background:var(--acc);color:var(--acc-ink);border-radius:var(--img-r);padding:clamp(28px,5vw,56px);max-width:900px}
.promo-box h2{margin-bottom:14px}.promo-box p{font-size:clamp(18px,2vw,21px);max-width:36em}.promo-box p+p{margin-top:12px}.promo-fin{font-weight:700;opacity:.85}
.promo.v-bandeau{background:var(--acc);color:var(--acc-ink);border-top-color:transparent}
.promo.v-bandeau .promo-box{background:none;padding:0;border-radius:0;max-width:none}.promo.v-bandeau h2{font-size:clamp(34px,5vw,62px);max-width:16em}
.libre-box{max-width:800px}.libre-box p{font-size:clamp(18px,1.9vw,21px);line-height:1.55;max-width:38em}.libre-box p+p{margin-top:14px}.libre-box .libre-act{margin-top:26px}
.libre.v-centre .libre-box{margin-inline:auto;text-align:center}.libre.v-centre .libre-box p{margin-inline:auto}
.libre.v-encadre .libre-box{background:var(--card);border:1px solid var(--line);border-radius:var(--img-r);padding:clamp(24px,4vw,48px);max-width:920px}
.mesure-box{border:2px dashed var(--muted);border-radius:var(--img-r);padding:clamp(24px,4vw,44px);max-width:920px}.mesure-box p{font-size:18px;max-width:38em}.mesure-box p+p{margin-top:10px}
.mesure-n{color:var(--muted);font-size:15px!important;font-weight:700;margin-top:18px!important}
.sec.f-clair{background:var(--bg)}
.sec.f-teinte{background:var(--tint);border-top-color:transparent}
.sec.f-fonce{background:var(--dark);color:var(--dark-ink);--fg:var(--dark-ink);--muted:var(--dark-muted);--line:var(--dark-line);--card:var(--dark-card);border-top-color:transparent}
.sec.f-accent{background:var(--acc);color:var(--acc-ink);--fg:var(--acc-ink);--muted:var(--acc-muted);--line:var(--acc-line);--card:var(--acc-card);border-top-color:transparent}
.f-fonce .btn:not(.ghost){background:var(--dark-ink);border-color:var(--dark-ink);color:var(--dark)}.f-accent .btn:not(.ghost){background:var(--acc-ink);border-color:var(--acc-ink);color:var(--acc)}
.f-fonce .frm,.f-accent .frm{color:#15181C;--fg:#15181C;--muted:#5A6068;--line:#D5D8DC;background:#fff}.f-fonce .frm input,.f-fonce .frm select,.f-fonce .frm textarea,.f-accent .frm input,.f-accent .frm select,.f-accent .frm textarea{background:#F4F5F6}
.f-fonce .frm .btn,.f-accent .frm .btn{background:var(--acc);border-color:var(--acc);color:var(--acc-ink)}
.f-fonce .svc-list i,.f-accent .svc-list i,.f-fonce .faq-l summary::after,.f-accent .faq-l summary::after,.f-fonce .infos li::before,.f-accent .infos li::before,.f-fonce .hours tr.auj td,.f-accent .hours tr.auj td{color:inherit}
.f-accent .promo-box,.f-fonce .promo-box{background:var(--card);color:inherit}.f-accent .v-cartes .svc-list li{border-top-color:var(--acc-ink)}
.mode-composer [data-bloc]{cursor:pointer;transition:outline-color .15s}
.mode-composer [data-bloc]:hover{outline:2px dashed rgba(18,58,107,.55);outline-offset:-4px}
.mode-composer [data-bloc].cp-sel{outline:3px solid #123A6B;outline-offset:-3px}
.mode-composer .f-fonce[data-bloc]:hover,.mode-composer .h-plein[data-bloc]:hover{outline-color:rgba(255,255,255,.75)}.mode-composer .f-fonce[data-bloc].cp-sel,.mode-composer .h-plein[data-bloc].cp-sel{outline-color:#A9D9EC}
.cp-flash{animation:cpf 1.4s ease-out}@keyframes cpf{0%{box-shadow:inset 0 0 0 9999px rgba(169,217,236,.55)}100%{box-shadow:inset 0 0 0 9999px rgba(169,217,236,0)}}
@media(prefers-reduced-motion:reduce){.cp-flash{animation:none}}
.map-vide{display:grid;place-items:center;color:var(--muted);font-size:15px;padding:20px;text-align:center}
.fin{background:#0B1B33;color:#E8F2F8;padding:clamp(52px,8vw,96px) 0;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
.fin h2{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;font-weight:800;color:#fff;letter-spacing:-.02em;max-width:18em}
.fin p{max-width:40em;font-size:18px}.fin p+p{margin-top:22px}.fin .btn{background:#A9D9EC;border-color:#A9D9EC;color:#0B1B33;border-radius:999px;margin:0 8px 8px 0;font-family:inherit}
.fin .btn.ghost{background:transparent;color:#fff;border-color:#fff}.fin .petit{font-size:14px;color:#A9C4D6}`;

// Ce qui donne à chaque style sa signature (au-delà des couleurs et des polices, que le client peut changer).
const THEME_CSS = {
  atelier: `.hd{border-bottom:4px solid var(--acc2)}
.plaque{display:inline-flex;flex-direction:column;align-items:center;border:3px solid var(--acc2);border-radius:9px;padding:5px 14px 4px;background:#fff;color:var(--acc2);line-height:1;max-width:62vw}
.plaque b{font-family:T,sans-serif;font-weight:var(--tw,700);font-size:clamp(17px,2.2vw,23px);text-transform:uppercase;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.plaque small{font-size:10px;font-weight:700;letter-spacing:.06em;margin-top:3px}
h1{font-size:clamp(46px,8vw,100px);line-height:.95}.h-cote .hero-img{border:8px solid #fff}
.cs-majuscules .v-colonnes .svc-list b{font-family:T,sans-serif;font-weight:var(--tw,700);text-transform:uppercase;font-size:21px}
.svc-list li{border-bottom-width:2px}.hours tr.auj td{color:var(--acc2)}.etat.ouvert{color:inherit}`,
  salon: `h1{letter-spacing:-.025em}.logo .nom{letter-spacing:.005em;font-size:clamp(21px,2.5vw,27px)}
.h-plein h1{font-size:clamp(54px,9vw,120px)}.v-grand .svc-list li{border-bottom-color:var(--line)}
.h-cote .hero-img{aspect-ratio:4/5}.gal-grid figure{background:var(--card)}`,
  bistro: `.hd{border-bottom:0}.hd::after{content:"";display:block;height:16px;background:repeating-linear-gradient(90deg,var(--hd-bg) 0 30px,var(--bg) 30px 60px);-webkit-mask:radial-gradient(15px at 15px 0,#000 98%,transparent) 0 0/30px 16px repeat-x;mask:radial-gradient(15px at 15px 0,#000 98%,transparent) 0 0/30px 16px repeat-x;position:absolute;left:0;right:0;top:100%}
.hd .btn{background:var(--acc2);border-color:var(--acc2);color:var(--acc2-ink)}.logo .nom{font-size:clamp(21px,2.6vw,28px)}
.hero{padding-top:clamp(48px,7vw,96px)}.h-plein{padding-top:0}.h-bandeau{padding-top:16px}
.hours tr.auj td{color:var(--acc)}.btn.ghost{border-width:2px}`,
  boutique: `.logo .nom{text-transform:lowercase;letter-spacing:-.03em;font-size:clamp(22px,2.6vw,28px)}
h1{letter-spacing:-.035em}.gal-grid.v-grille figure{aspect-ratio:1}.svc-list i{color:var(--acc)}.v-cartes .svc-list i{color:var(--fg)}`,
  chantier: `.hd{border-bottom:0}.logo .nom{display:flex;align-items:center;gap:12px}.logo .nom::before{content:"";width:16px;height:16px;background:var(--acc);flex:none}
.rbq-bar{background:var(--acc2);color:var(--acc2-ink);font-size:14px;font-weight:700}.rbq-bar .w{display:flex;justify-content:space-between;gap:16px;padding:9px 0}.rbq-bar a{color:inherit}
.h-cote,.h-texte{background:var(--acc2);color:var(--acc2-ink)}.h-cote .sous,.h-texte .sous{color:inherit;opacity:.72}.h-cote .btn.ghost,.h-texte .btn.ghost{color:inherit}
.etat i{background:#7C8794}h2{letter-spacing:-.015em}.hours tr.auj td{color:var(--acc)}`,
  cabinet: `.h-cote,.h-texte{background:var(--card)}.h-cote .hero-img{box-shadow:0 1px 0 var(--line)}
.svc-list i{color:var(--acc)}.hours tr.auj td{color:var(--acc)}.logo .nom{letter-spacing:-.01em}`,
};

// ---------- pages publiques ----------
export const PUBLIC_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "content-security-policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; font-src 'self'; frame-src https://www.openstreetmap.org; connect-src 'self'; base-uri 'none'; form-action 'self' https://studioatlasrimouski.ca",
};

async function isMe(request, env) {
  if (/(?:^|;\s*)atlas_moi=/.test(request.headers.get("cookie") || "")) return true;
  try {
    const ip_h = (await sha("ip|" + (request.headers.get("cf-connecting-ip") || "") + "|" + (env.ADMIN_PASSWORD || "atlas"))).slice(0, 16);
    const r = await env.DB.prepare("SELECT 1 AS x FROM admin_ips WHERE ip_h = ? AND dernier > ?").bind(ip_h, Date.now() - 60 * 864e5).first();
    return !!r;
  } catch { return false; }
}
async function sha(data) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// /apercu/<slug> (page) et /apercu/<slug>/v (ouverture, envoyée par la page après 1,5 s)
export async function handleApercu(request, env, ctx, url) {
  const m = url.pathname.match(/^\/apercu\/([a-z0-9-]{3,60})(\/v|\/admin(?:\/.*)?)?\/?$/);
  if (!m || !env.DB) return null;
  const row = await env.DB.prepare("SELECT * FROM sites WHERE slug = ? AND statut != 'archive'").bind(m[1]).first();
  // Le portail du commerce vit à l'adresse de son site : ici tant qu'il n'a pas son domaine, puis sur son domaine.
  if (m[2] && m[2] !== "/v") {
    if (!row) return new Response(PAGE_INTROUVABLE, { status: 404, headers: { ...PUBLIC_HEADERS, "cache-control": "no-store", "x-robots-tag": "noindex" } });
    if (row.statut === "enligne" && row.domaine) return Response.redirect(`https://${row.domaine}/admin`, 302);
    return portailDuSite(request, env, ctx, url, row, `/apercu/${m[1]}/admin`, url.origin);
  }
  if (m[2]) {
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const corps = (await request.text().catch(() => "")).slice(0, 500);
    if (row) ctx.waitUntil(compterOuverture(request, env, row, corps));
    return new Response(null, { status: 204 });
  }
  if (!row) return new Response(PAGE_INTROUVABLE, { status: 404, headers: { ...PUBLIC_HEADERS, "cache-control": "no-store", "x-robots-tag": "noindex" } });
  const surMesure = await pageSurMesure(env, url, row, "apercu");
  if (surMesure) return new Response(surMesure, { headers: { ...PUBLIC_HEADERS, "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
  row.avis = await avisPublies(env, row);
  return new Response(renderSite(row, { mode: "apercu", origine: url.origin }), { headers: { ...PUBLIC_HEADERS, "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
}

// Page conçue sur mesure par Studio Atlas (dossier sur-mesure/ du dépôt) : servie à la place du gabarit.
// Elle porte trois repères que le Worker remplit : {{BANDEAU}} et {{FIN}} (aperçu seulement) et {{SCRIPT}}.
// Les champs qu'une page sur mesure laisse modifier : [{ cle, nom, defaut, max, long }]. null si le site n'est pas sur mesure.
export async function champsMesure(env, origine, d) {
  if (!env.ASSETS || !/^sur-mesure\/[a-z0-9-]+\/index\.html$/.test(d.surMesure || "")) return null;
  try {
    const r = await env.ASSETS.fetch(new Request(origine + "/" + d.surMesure.replace("index.html", "champs.json")));
    const l = r.ok ? await r.json() : [];
    return (Array.isArray(l) ? l : []).filter((f) => f && /^[a-z0-9-]{1,40}$/.test(f.cle) && typeof f.nom === "string").slice(0, 40)
      .map((f) => ({ cle: f.cle, nom: f.nom.slice(0, 60), defaut: String(f.defaut ?? "").slice(0, 2000), max: Math.min(2000, +f.max || 200), long: !!f.long,
        // Pour le portail du commerçant : la tuile où ranger le champ, les colonnes d'une liste « a | b | c », et les champs qui sont une image.
        section: ["horaire", "prix", "annonce", "coordonnees", "photos"].includes(f.section) ? f.section : "textes", image: f.type === "image",
        colonnes: Array.isArray(f.colonnes) ? f.colonnes.slice(0, 5).map((c) => String(c).slice(0, 30)) : null }));
  } catch { return []; }
}
const BANDEAU_DEMO = (nom, q) => `<style>.sa-demo{background:#0B1B33;color:#E8F2F8;font:400 14px/1.35 system-ui,-apple-system,"Segoe UI",Arial,sans-serif;display:flex;gap:6px 18px;align-items:center;justify-content:center;flex-wrap:wrap;padding:9px 16px;text-align:center}.sa-demo strong{font-weight:700}.sa-demo a{color:#fff;font-weight:700;text-underline-offset:3px}.sa-demo a.sa-oui{background:#FFDD4A;color:#0B1B33;text-decoration:none;padding:6px 12px;border-radius:4px;white-space:nowrap}.sa-demo a:focus-visible{outline:2px solid #FFDD4A;outline-offset:2px}.sa-demo .sa-court{display:none}@media(max-width:640px){.sa-demo{font-size:13px;padding:8px 10px;gap:6px 12px}.sa-demo .sa-long{display:none}.sa-demo .sa-court{display:inline}.sa-demo a.sa-oui{padding:5px 10px}}</style>
<div class="sa-demo" role="note"><span><strong>Démonstration<span class="sa-long"> de Studio Atlas Rimouski</span>.</strong> <span class="sa-long">${nom} est un commerce inventé : essayez tout, rien n'est envoyé.</span><span class="sa-court">Commerce inventé.</span></span><a href="/exemples/">Retour aux exemples</a><a class="sa-oui" href="/contact?sujet=apercu&amp;exemple=${q}#apercu">Je veux un site comme ça</a></div>`;
const FIN_DEMO = (nom, q) => `<style>.sa-finale{background:#0B1B33;color:#E8F2F8;font:400 17px/1.5 system-ui,-apple-system,"Segoe UI",Arial,sans-serif;padding:44px 20px 52px}.sa-finale div{max-width:720px;margin:0 auto}.sa-finale h2{font:700 26px/1.2 system-ui,-apple-system,"Segoe UI",Arial,sans-serif;color:#fff;margin:0 0 10px;letter-spacing:0;text-transform:none}.sa-finale p{margin:0 0 18px;max-width:none;color:#E8F2F8}.sa-finale a{color:#fff;font-weight:700;margin-right:20px;display:inline-block;margin-bottom:10px;text-underline-offset:3px}.sa-finale a.sa-oui{background:#FFDD4A;color:#0B1B33;text-decoration:none;padding:12px 18px;border-radius:4px}.sa-finale a:focus-visible{outline:2px solid #FFDD4A;outline-offset:2px}</style>
<section class="sa-finale" aria-label="Studio Atlas Rimouski"><div><h2>${nom} n'existe pas. Votre commerce, oui.</h2><p>Ce site est une démonstration de Studio Atlas Rimouski : le commerce, les prix et les coordonnées sont inventés, les photos ont été générées par ordinateur, et les formulaires n'envoient rien. Le vôtre serait fait avec vos photos, vos textes et vos prix.</p><p><a class="sa-oui" href="/contact?sujet=apercu&amp;exemple=${q}#apercu">Demander mon aperçu gratuit</a><a href="/forfaits">Voir les forfaits</a><a href="/exemples/">Voir les autres exemples</a></p></div></section>`;
// Dans le cadre de l'accueil, la page applique les « textos » de la démonstration : un texte change et il est surligné. Rien n'est enregistré.
const ECOUTE_DEMO = `<style>.sa-change{background:#FFDD4A!important;color:#0B1B33!important;box-shadow:0 0 0 4px #FFDD4A;transition:background .4s}</style><script>addEventListener("message",function(e){if(e.origin!==location.origin||!e.data||e.data.atlas!=="texto")return;var c=document.querySelector('[data-demo="'+String(e.data.cible).replace(/[^a-z0-9-]/g,"")+'"]');if(!c)return;if(e.data.texte!=null){c.textContent=String(e.data.texte).slice(0,200);c.hidden=false}var v=document.querySelector(".sa-change");if(v)v.classList.remove("sa-change");c.classList.add("sa-change");c.scrollIntoView({block:"center",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})});parent.postMessage({atlas:"cadre-pret"},location.origin)</script>`;
export async function pageSurMesure(env, url, row, mode, suivi = true) {
  const d = lireData(row);
  if (!env.ASSETS || !/^sur-mesure\/[a-z0-9-]+\/index\.html$/.test(d.surMesure || "")) return null;
  const r = await env.ASSETS.fetch(new Request(url.origin + "/" + d.surMesure));
  if (!r.ok) return null;
  const html = await r.text();
  // Champs modifiables : « {{champ:cle}} » dans la page, décrits dans champs.json à côté d'elle. La valeur du site, sinon celle par défaut.
  // Listes : « {{lignes:cle}}gabarit{{/lignes}} » répète le gabarit pour chaque ligne « a | b | c » du champ ({1}, {2}… = colonnes, {n} = rang,
  // {?3}…{/3} = seulement si la colonne 3 est remplie). Un menu ou une liste de prix se modifie donc comme un texte, depuis le bureau.
  // Tout est posé en une seule passe, après les repères du gabarit : une valeur qui contiendrait « {{FIN}} » ou « {{champ:x}} » reste du texte.
  const liste = /\{\{(champ|lignes):/.test(html) ? (await champsMesure(env, url.origin, d)) || [] : [], valeurs = d.mesure && typeof d.mesure === "object" ? d.mesure : {};
  const valeur = (k) => { const f = liste.find((x) => x.cle === k); return f ? String(Object.hasOwn(valeurs, k) ? valeurs[k] : f.defaut) : ""; };
  const champsPoses = (h) => h.replace(/\{\{lignes:([a-z0-9-]{1,40})\}\}([\s\S]*?)\{\{\/lignes\}\}|\{\{champ:([a-z0-9-]{1,40})\}\}/g, (_, kl, gab, kc) => {
    if (kc) return esc(valeur(kc)).replace(/\n/g, "<br>");
    return valeur(kl).split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 80).map((l, i) => {
      const c = l.split("|").map((x) => x.trim());
      return gab.replace(/\{\?([1-9])\}([\s\S]*?)\{\/\1\}/g, (_, n, dedans) => (c[n - 1] ? dedans : "")).replace(/\{([1-9n])\}/g, (_, n) => (n === "n" ? String(i + 1) : esc(c[n - 1] || "")));
    }).join("");
  });
  const apercu = mode === "apercu", slug = encodeURIComponent(row.slug || ""), nom = esc(row.nom);
  const lien = `${ORIGINE}/contact.html?apercu=${slug}&amp;entreprise=${encodeURIComponent(row.nom)}#contact`;
  if (mode === "demo" || mode === "cadre") {
    // Vitrine publique d'un commerce inventé (/exemples/<slug>). « cadre » : affichée dans la démonstration de l'accueil, sans bandeau.
    const cadre = mode === "cadre";
    return champsPoses(html.replace("{{BANDEAU}}", cadre ? "" : BANDEAU_DEMO(nom, encodeURIComponent(row.nom))).replace("{{FIN}}", cadre ? "" : FIN_DEMO(nom, encodeURIComponent(row.nom))).replace("{{SCRIPT}}", cadre ? ECOUTE_DEMO : "")
      .replace("{{ROBOTS}}", '<meta name="robots" content="noindex, follow">'));
  }
  const bandeau = apercu ? `<div class="sa-apercu" role="note"><p><strong>Aperçu préparé par Studio Atlas Rimouski pour ${nom}.</strong> Ce n'est pas un site officiel.</p><a href="${lien}">Je veux ce site</a></div>` : "";
  const fin = apercu ? `<section class="sa-fin"><div class="sa-in"><h2>Ce site peut être le vôtre cette semaine.</h2>
<p>À partir de 30 $ par mois, tout compris : hébergement, sécurité, Google et vos changements par texto en 48 heures, ou votre mois est remboursé. On change les textes, les photos ou les couleurs gratuitement avant la mise en ligne. Vous n'avez rien à payer tant que vous n'avez pas dit oui.</p>
<p><a class="sa-btn" href="${lien}">Je veux ce site</a> <a class="sa-btn sa-ghost" href="${ORIGINE}/forfaits.html">Voir les prix</a></p>
<p class="sa-petit">Pas intéressé ? Aucun souci : répondez « Non merci » à notre message et on efface cet aperçu.</p></div></section>` : "";
  const script = apercu && suivi ? `<script>setTimeout(function(){try{var b=JSON.stringify({w:innerWidth});if(!(navigator.sendBeacon&&navigator.sendBeacon('/apercu/${slug}/v',b)))fetch('/apercu/${slug}/v',{method:'POST',body:b,keepalive:true})}catch(e){}},1500);</script>` : "";
  return champsPoses(html.replace("{{BANDEAU}}", bandeau).replace("{{FIN}}", fin).replace("{{SCRIPT}}", script)
    .replace("{{ROBOTS}}", apercu ? '<meta name="robots" content="noindex, nofollow">' : ""));
}

const PAGE_INTROUVABLE = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Aperçu introuvable</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0B1B33;color:#E8F2F8;font:17px/1.5 system-ui,sans-serif;padding:24px}a{color:#A9D9EC}</style></head>
<body><main><h1>Cet aperçu n'existe plus.</h1><p>Il a peut-être été effacé à la demande du commerce. <a href="/">Studio Atlas Rimouski</a></p></main></body></html>`;

async function compterOuverture(request, env, row, corps) {
  try {
    if (BOT.test(request.headers.get("user-agent") || "")) return;
    if (await isMe(request, env)) return;
    const cf = request.cf || {};
    if (/amazon|google llc|microsoft|digitalocean|ovh|hetzner|linode|akamai|oracle|alibaba|tencent|contabo|vultr|leaseweb|facebook|meta platforms/i.test(cf.asOrganization || "")) return;
    let w = 0;
    try { w = Number(JSON.parse(corps).w) || 0; } catch {}
    const appareil = w ? (w < 768 ? "Cellulaire" : w < 1100 ? "Tablette" : "Ordinateur") : "Inconnu";
    const ville = cf.city ? String(cf.city).slice(0, 60) : null;
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO site_vues (site_id, ts, appareil, ville) VALUES (?,?,?,?)").bind(row.id, now, appareil, ville),
      env.DB.prepare("UPDATE sites SET vues = vues + 1, derniere_vue = ?, premiere_vue = COALESCE(premiere_vue, ?) WHERE id = ?").bind(now, now, row.id),
    ]);
    // Courriel à Studio Atlas : à la première ouverture, puis au plus une fois aux 6 heures.
    if (env.EMAIL && row.statut === "apercu" && (!row.notifie || now - row.notifie > 6 * 3600e3)) {
      await env.DB.prepare("UPDATE sites SET notifie = ? WHERE id = ?").bind(now, row.id).run();
      const premiere = !row.vues;
      await env.EMAIL.send({
        to: "studioatlasrimouski@gmail.com",
        from: { email: "site@studioatlasrimouski.ca", name: "Aperçus Studio Atlas" },
        subject: (premiere ? "Aperçu ouvert pour la première fois : " : "Aperçu ouvert de nouveau : ") + row.nom,
        text: [
          `L'aperçu de ${row.nom} vient d'être ouvert (${appareil}${ville ? ", " + ville : ""}).`,
          `Ouvertures jusqu'ici : ${(row.vues || 0) + 1}.`,
          "",
          premiere ? "C'est le bon moment pour faire un suivi : la personne vient de regarder son site." : "La personne y revient : elle y pense. Un appel ou un passage en personne aujourd'hui a de bonnes chances.",
          "",
          "Aperçu : " + ORIGINE + "/apercu/" + row.slug,
          "Fiche dans l'admin : " + ORIGINE + "/admin/sites/" + row.id,
        ].join("\n"),
      });
    }
  } catch (e) { console.error("Ouverture d'aperçu non comptée", String(e && e.message || e).slice(0, 200)); }
}

// Sites en ligne : le domaine du client pointe vers ce Worker (domaine personnalisé dans Cloudflare).
export async function handleClientDomain(request, env, ctx, url, host) {
  if (!env.DB) return new Response("Site indisponible", { status: 503 });
  const nu = host.replace(/^www\./, "");
  const row = await env.DB.prepare("SELECT * FROM sites WHERE domaine = ? AND statut = 'enligne'").bind(nu).first();
  if (!row) return new Response("Ce site n'est pas en ligne.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  if (host !== nu) return Response.redirect("https://" + nu + url.pathname + url.search, 301);
  if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) return portailDuSite(request, env, ctx, url, row, "/admin", ORIGINE);
  if (["/client.css", "/client.js", "/suivi.css", "/suivi.js", "/favicon.svg"].includes(url.pathname)) return env.ASSETS.fetch(request);   // les fichiers du portail
  if (url.pathname === "/robots.txt") return new Response(`User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: https://${nu}/sitemap.xml\n`, { headers: { "content-type": "text/plain; charset=utf-8" } });
  if (url.pathname === "/sitemap.xml") return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://${nu}/</loc><lastmod>${new Date(row.modifie).toISOString().slice(0, 10)}</lastmod></url></urlset>`, { headers: { "content-type": "application/xml; charset=utf-8" } });
  if (url.pathname === "/api/site-demande") return siteDemande(request, env, row);
  if (url.pathname === "/api/site-avis") return siteAvis(request, env, row);
  if (url.pathname === "/favicon.ico") return new Response(null, { status: 404, headers: { "cache-control": "public, max-age=86400" } });
  if (url.pathname !== "/" && url.pathname !== "/index.html") return Response.redirect("https://" + nu + "/", 302);
  row.avis = await avisPublies(env, row);
  const surMesure = url.pathname === "/" ? await pageSurMesure(env, url, row, "enligne") : null;
  if (surMesure) return new Response(surMesure, { headers: { ...PUBLIC_HEADERS, "cache-control": "public, max-age=300" } });
  return new Response(renderSite(row, { mode: "enligne", origine: ORIGINE }), { headers: { ...PUBLIC_HEADERS, "cache-control": "public, max-age=300" } });
}

// ---------- admin ----------
const ETAPES = [["envoyer", "À envoyer"], ["envoye", "Envoyé"], ["rencontre", "Rencontré"], ["interesse", "Intéressé"], ["signe", "Signé"], ["non", "Pas intéressé"]];
const STATUTS = [["apercu", "Aperçu privé"], ["enligne", "En ligne"], ["archive", "Archivé"]];
const LIB = [["bistro/", "Restaurant"], ["salon/", "Salon"], ["garage/", "Garage"], ["fjord/", "Boutique"], ["nordet/", "Construction"]];

function slugifier(nom) {
  const base = String(nom).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "") || "site";
  const a = "abcdefghjkmnpqrstuvwxyz23456789", r = crypto.getRandomValues(new Uint8Array(3));
  return base + "-" + [...r].map((x) => a[x % a.length]).join("");
}
const alea = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => "abcdefghijkmnopqrstuvwxyz0123456789"[x % 35]).join("");
const duree = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? " " + String(min % 60).padStart(2, "0") : ""}`);
function ilYa(ts) {
  if (!ts) return "";
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 90) return "à l'instant";
  if (s < 3600) return "il y a " + Math.round(s / 60) + " min";
  if (s < 86400) return "il y a " + Math.round(s / 3600) + " h";
  return "il y a " + Math.round(s / 86400) + " j";
}

function parseServices(txt) {
  return String(txt || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 40).map((l) => {
    const p = l.split("|").map((x) => x.trim());
    let [n, dsc = "", prix = ""] = p;
    if (p.length === 2 && /\d/.test(dsc) && /\$|^\d/.test(dsc) && dsc.length < 24) { prix = dsc; dsc = ""; }
    return { n: n.slice(0, 90), d: dsc.slice(0, 220), p: prix.slice(0, 30) };
  }).filter((s) => s.n);
}
const servicesTexte = (arr) => (arr || []).map((s) => [s.n, s.d, s.p].filter((x, i) => x || (i === 1 && s.p)).join(" | ")).join("\n");

export async function geocoder(d) {
  if (!d.adresse) return null;
  try {
    const q = [d.adresse, d.ville || "Rimouski", d.codepostal, "Québec", "Canada"].filter(Boolean).join(", ");
    const r = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ca&q=" + encodeURIComponent(q), {
      headers: { "user-agent": "StudioAtlasRimouski/1.0 (+https://studioatlasrimouski.ca)", "accept-language": "fr" },
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) return null;
    const j = await r.json();
    if (!j[0]) return null;
    return { lat: Math.round(+j[0].lat * 1e5) / 1e5, lon: Math.round(+j[0].lon * 1e5) / 1e5 };
  } catch { return null; }
}

// Réduit une photo envoyée (cellulaire : 3 à 8 Mo) à 1 800 px de large en JPEG, une seule fois.
async function reduirePhoto(env, buf, type) {
  try {
    if (!env.IMG) throw new Error("pas de liaison Images");
    const out = await env.IMG.input(new Blob([buf]).stream()).transform({ width: 1800, fit: "scale-down" }).output({ format: "image/jpeg", quality: 82 });
    const r = await out.response().arrayBuffer();
    if (r.byteLength > 1000) return r;
  } catch (e) { console.error("Réduction impossible", String(e && e.message || e).slice(0, 160)); }
  return /^image\/(jpeg|png|webp)$/.test(type) ? buf : null;
}

async function supprimerPhoto(env, k) {
  if (!k.startsWith("sites/")) return;
  await Promise.all([k, "opt/480/" + k, "opt/960/" + k, "opt/1600/" + k].map((x) => env.IMAGES.delete(x).catch(() => {})));
}

// « Services, Galerie, Horaire » (noms ou identifiants, accents facultatifs) → ["services", "galerie", "coordonnees"]
function lireOrdre(txt) {
  const norm = (x) => String(x).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
  const table = { horaire: "coordonnees", coordonnees: "coordonnees", photos: "galerie", offre: "promo", "offre speciale": "promo", emploi: "embauche", "on embauche": "embauche", "rendez vous": "rdv", questions: "faq", "a propos": "apropos" };
  for (const [k, n] of Object.entries(NOMS_BLOCS)) { table[norm(n)] = k; table[k] = k; }
  return String(txt || "").split(/[,;\n]/).map((x) => table[norm(x)]).filter((k, i, a) => k && a.indexOf(k) === i);
}

function lireFormulaire(fd, ancien = {}) {
  const g = (k, n) => String(fd.get(k) || "").trim().slice(0, n);
  const d = { ...ancien };
  d.metier = g("metier", 60); d.accroche = g("accroche", 170); d.aproposTitre = g("apropos_titre", 60); d.apropos = g("apropos", 1400);
  d.telephone = g("telephone", 30); d.courriel = g("courriel", 120); d.adresse = g("adresse", 160); d.ville = g("ville", 60) || "Rimouski"; d.codepostal = g("codepostal", 10).toUpperCase();
  d.facebook = okUrl(g("facebook", 300)) ? g("facebook", 300) : ""; d.instagram = okUrl(g("instagram", 300)) ? g("instagram", 300) : "";
  d.rbq = g("rbq", 24); d.horaireNote = g("horaire_note", 160); d.servicesNote = g("services_note", 200);
  d.services = parseServices(g("services", 6000));
  d.horaire = {};
  for (const [k] of JOURS) {
    const o = g("o_" + k, 5), f = g("f_" + k, 5);
    if (!fd.get("ferme_" + k) && okHeure(o) && okHeure(f)) d.horaire[k] = [o.padStart(5, "0"), f.padStart(5, "0")];
  }
  d.mention = !!fd.get("mention");
  d.annonce = g("annonce", 120);
  d.embauche = g("emb_poste", 80) ? { poste: g("emb_poste", 80), texte: g("emb_texte", 600) } : null;
  d.formRdv = !!fd.get("form_rdv"); d.formSoumission = !!fd.get("form_soumission"); d.formContact = !!fd.get("form_contact");
  d.reservationUrl = okUrl(g("reservation_url", 300)) ? g("reservation_url", 300) : ""; d.reservation = !!d.reservationUrl;
  d.commandeUrl = okUrl(g("commande_url", 300)) ? g("commande_url", 300) : ""; d.commande = !!d.commandeUrl;
  d.avis = !!fd.get("avis");
  d.ordre = lireOrdre(g("ordre", 300));
  d.promo = g("promo_titre", 90) || g("promo_texte", 400) ? { titre: g("promo_titre", 90), texte: g("promo_texte", 400), fin: /^\d{4}-\d{2}-\d{2}$/.test(g("promo_fin", 10)) ? g("promo_fin", 10) : "" } : null;
  d.infos = g("infos", 800).split(/\r?\n/).map((x) => x.trim().slice(0, 60)).filter(Boolean).slice(0, 10);
  d.faq = g("faq", 6000).split(/\r?\n/).map((l) => l.split("|").map((x) => x.trim())).filter((x) => x[0] && x[1]).slice(0, 8).map(([q, ...a]) => ({ q: q.slice(0, 160), a: a.join(" | ").slice(0, 600) }));
  d.etape = ETAPES.some(([k]) => k === fd.get("etape")) ? String(fd.get("etape")) : "envoyer";
  d.relance = /^\d{4}-\d{2}-\d{2}$/.test(g("relance", 10)) ? g("relance", 10) : "";
  return d;
}

const ADMIN_CSS = `<style>
.sf .card h2{font-size:16px}.sf label{margin-bottom:10px}.sf .fgrid label{margin-bottom:0}.sf textarea{min-height:44px}
.hrs{max-width:560px}.hrs td{padding:6px 6px;border:0;vertical-align:middle}.hrs input[type=time]{width:118px}.hrs label{flex-direction:row;align-items:center;gap:6px;margin:0;font-weight:400}
.chk{flex-direction:row!important;align-items:center;gap:8px;font-weight:600}.chk input{width:18px;height:18px}
.savebar{position:sticky;bottom:0;background:#F0F6F9;padding:12px 0;display:flex;gap:16px;align-items:center;z-index:5}
.ok{background:#E3F6E8;color:#14532D;border-radius:10px;padding:10px 14px;font-weight:600;margin-bottom:14px}
.ph-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin-bottom:16px}.ph-grid figure{margin:0}.ph-grid img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:10px;display:block}
.ph-grid figcaption{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;font-size:12px}.ph-grid .first{font-weight:700;color:#123A6B}
.lib fieldset{border:0;padding:0;margin:0 0 14px}.lib legend{font-weight:700;margin-bottom:6px}.lib .row{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px}
.lib label{position:relative;display:block;margin:0}.lib img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px;display:block}.lib input{position:absolute;top:6px;left:6px;width:20px;height:20px}
.tpl{margin:14px 0}.tpl h3{font-size:14px;margin:0 0 6px}.tpl textarea{width:100%;font-size:14px}
.linkbox{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.linkbox input{flex:1 1 280px;font-size:14px}
.hot{background:#FFE3D6;color:#8A2A0C}.tag.gris{background:#E6E8EC;color:#4B5563}
td .sm{white-space:nowrap}
main{min-width:0}.layout>*{min-width:0}.sf .fgrid>*{min-width:0}.sf input:not([type=checkbox]),.sf select,.sf textarea{width:100%;min-width:0}.hrs input[type=time]{width:118px}
.hrs .court{display:none}
@media(max-width:700px){
 .hrs td{padding:4px 3px}.hrs td:nth-child(3){display:none}.hrs input[type=time]{width:92px;padding:8px 5px}.hrs .long{display:none}.hrs .court{display:inline}.hrs label{font-size:12px;gap:3px}
 .sites-t tr:first-child{display:none}.sites-t tr{display:grid;grid-template-columns:1fr auto;gap:6px 12px;padding:14px 0;border-bottom:1px solid #E9F2F7}
 .sites-t td{border:0;padding:0}.sites-t td:nth-child(1){grid-column:1/-1}.sites-t td:nth-child(4){grid-column:1/-1}
}
</style>`;

// defauts : nom et notes proposés pour un nouvel aperçu préparé à partir d'une demande reçue.
function formulaire(row, d, { msg = "", defauts = {} } = {}) {
  const v = (k) => esc(d[k] || "");
  const id = row ? row.id : null;
  const action = id ? `/admin/sites/${id}` : "/admin/sites/nouveau";
  const theme = row?.theme || themePour(d.metier);
  const lien = row ? `${ORIGINE}/apercu/${row.slug}` : "";
  const heures = JOURS.map(([k, l]) => {
    const h = d.horaire?.[k];
    return `<tr><td><strong><span class="long">${l}</span><span class="court">${l.slice(0, 3)}.</span></strong></td><td><input type="time" name="o_${k}" value="${esc(h ? h[0] : "")}" aria-label="${l}, ouverture"></td><td>à</td><td><input type="time" name="f_${k}" value="${esc(h ? h[1] : "")}" aria-label="${l}, fermeture"></td><td><label><input type="checkbox" name="ferme_${k}"${row && !h ? " checked" : ""}> Fermé</label></td></tr>`;
  }).join("");
  const photos = d.photos || [];
  const exemple = photos.some(estExemple);
  const messages = row ? messagesTypes(row, d) : "";
  return `${ADMIN_CSS}<p><a href="/admin/sites">← Tous les sites</a></p>
<div class="hd"><h1>${row ? esc(row.nom) : "Créer un aperçu"}</h1>${row ? `<span class="tag ${row.statut === "enligne" ? "ok" : row.statut === "archive" ? "gris" : ""}">${esc(Object.fromEntries(STATUTS)[row.statut] || "")}</span><span class="sub">${row.vues ? `Ouvert ${row.vues} fois, dernière fois ${ilYa(row.derniere_vue)}` : "Pas encore ouvert par le commerce"}</span>` : `<span class="sub">Environ 10 minutes. Les photos s'ajoutent à l'étape suivante.</span>`}</div>
${msg ? `<div class="ok">${esc(msg)}</div>` : ""}
${row ? `<section class="card"><h2>Lien de l'aperçu</h2><div class="linkbox"><input readonly value="${esc(lien)}" aria-label="Lien de l'aperçu"><button type="button" data-copy="${esc(lien)}">Copier le lien</button><a class="btn" style="background:#E9F2F7;color:#0B1B33" href="${esc(lien)}" target="_blank" rel="noopener">Voir l'aperçu</a></div>
<p class="muted" style="font-size:13px;margin:8px 0 0">Vos propres ouvertures ne sont pas comptées. Vous recevez un courriel quand le commerce l'ouvre.</p></section>` : ""}
<form method="post" action="${action}" class="sf">${row ? `<input type="hidden" name="m" value="${row.modifie}">` : ""}
<section class="card"><h2>Le commerce</h2>
<div class="fgrid"><label>Nom du commerce<input name="nom" required maxlength="80" value="${esc(row?.nom || defauts.nom || "")}"></label>
<label>Métier<input name="metier" id="metier" maxlength="60" value="${v("metier")}" placeholder="Garage, salon de coiffure, café…"></label>
<label>Style<select name="theme" id="theme">${Object.entries(THEMES).map(([k, t]) => `<option value="${k}"${k === theme ? " selected" : ""}>${t.nom} : ${esc(t.pour)}</option>`).join("")}</select></label></div>
<label style="margin-top:12px">Phrase d'accroche<input name="accroche" maxlength="170" value="${v("accroche")}" placeholder="Ex. Mécanique générale et pneus, avec ou sans rendez-vous."></label>
<div class="fgrid"><label>Titre de la section « À propos »<input name="apropos_titre" maxlength="60" value="${v("aproposTitre")}" placeholder="À propos"></label></div>
<label style="margin-top:12px">À propos (facultatif, une ligne vide entre les paragraphes)<textarea name="apropos" rows="4" maxlength="1400">${v("apropos")}</textarea></label>
<p class="muted" style="font-size:13px;margin:0">Seulement des faits vrais, tirés du commerce lui-même (son site, sa page Facebook, ce qu'il vous a dit). Rien d'inventé : pas d'avis, pas d'années d'expérience, pas de promesses.</p></section>
<section class="card"><h2>Coordonnées</h2><div class="fgrid">
<label>Téléphone<input name="telephone" maxlength="30" value="${v("telephone")}" inputmode="tel" placeholder="418 555-0123"></label>
<label>Courriel affiché<input name="courriel" maxlength="120" value="${v("courriel")}" inputmode="email"></label>
<label>Adresse<input name="adresse" maxlength="160" value="${v("adresse")}" placeholder="123, rue Saint-Germain Est"></label>
<label>Ville<input name="ville" maxlength="60" value="${esc(d.ville || "Rimouski")}"></label>
<label>Code postal<input name="codepostal" maxlength="10" value="${v("codepostal")}"></label>
<label>Licence RBQ (construction)<input name="rbq" maxlength="24" value="${v("rbq")}" placeholder="0000-0000-00"></label>
<label>Page Facebook (https://…)<input name="facebook" maxlength="300" value="${v("facebook")}" inputmode="url"></label>
<label>Instagram (https://…)<input name="instagram" maxlength="300" value="${v("instagram")}" inputmode="url"></label>
</div><p class="muted" style="font-size:13px;margin:10px 0 0">La carte se place toute seule à partir de l'adresse, à l'enregistrement.</p></section>
<section class="card"><h2>Horaire</h2><table class="hrs">${heures}</table>
<p style="margin:10px 0"><button type="button" class="light" id="copie-h">Mettre l'horaire du lundi du mardi au vendredi</button></p>
<label>Note sous l'horaire (facultatif)<input name="horaire_note" maxlength="160" value="${v("horaireNote")}" placeholder="Ex. Fermé les jours fériés."></label>
<p class="muted" style="font-size:13px;margin:0">Fermeture après minuit : inscrivez 23 h 59.</p></section>
<section class="card"><h2>Services ou menu</h2>
<label>Un par ligne, sous la forme : nom | détail | prix (le détail et le prix sont facultatifs)<textarea name="services" rows="8" maxlength="6000" placeholder="Changement d'huile | Huile et filtre, inspection en 20 points | 69,95 $&#10;Pose de pneus | 4 pneus, balancement compris | 80 $&#10;Freins | Plaquettes et disques">${esc(servicesTexte(d.services))}</textarea></label>
<label>Note sous les services (facultatif)<input name="services_note" maxlength="200" value="${v("servicesNote")}" placeholder="Ex. Prix avant taxes. Pièces en sus."></label></section>
<section class="card"><h2>Modules</h2>
<label>Bannière d'annonce en haut du site (vide = aucune)<input name="annonce" maxlength="120" value="${v("annonce")}" placeholder="Ex. Pneus d'hiver : prenez rendez-vous dès maintenant."></label>
<div class="fgrid"><label>On embauche : le poste (vide = aucune section)<input name="emb_poste" maxlength="80" value="${esc(d.embauche?.poste || "")}" placeholder="Ex. Mécanicien ou mécanicienne, temps plein"></label>
<label>On embauche : détails<input name="emb_texte" maxlength="600" value="${esc(d.embauche?.texte || "")}" placeholder="Horaire, conditions, ce qu'on cherche"></label></div>
<div class="fgrid" style="margin-top:10px"><label class="chk"><input type="checkbox" name="form_rdv"${d.formRdv ? " checked" : ""}> Formulaire de rendez-vous</label>
<label class="chk"><input type="checkbox" name="form_soumission"${d.formSoumission ? " checked" : ""}> Formulaire de soumission</label>
<label class="chk"><input type="checkbox" name="form_contact"${d.formContact ? " checked" : ""}> Formulaire de contact</label>
<label class="chk"><input type="checkbox" name="avis"${d.avis ? " checked" : ""}> Avis clients (vérifiés avant publication)</label></div>
<label style="margin-top:10px">Bon à savoir, une info par ligne (stationnement, paiements, accessibilité…)<textarea name="infos" rows="3" maxlength="800" placeholder="Stationnement gratuit&#10;Débit et crédit acceptés">${esc((d.infos || []).join("\n"))}</textarea></label>
<div class="fgrid" style="margin-top:10px"><label>Lien de réservation en ligne (https://…)<input name="reservation_url" maxlength="300" value="${v("reservationUrl")}" inputmode="url"></label>
<label>Lien de commande en ligne (https://…)<input name="commande_url" maxlength="300" value="${v("commandeUrl")}" inputmode="url"></label></div>
<div class="fgrid" style="margin-top:10px"><label>Offre spéciale : titre (vide = aucune)<input name="promo_titre" maxlength="90" value="${esc(d.promo?.titre || "")}" placeholder="Ex. 2 pour 1 sur les cafés, le lundi"></label>
<label>Offre spéciale : détails<input name="promo_texte" maxlength="400" value="${esc(d.promo?.texte || "")}"></label>
<label>Offre spéciale : jusqu'au (masquée ensuite)<input type="date" name="promo_fin" value="${esc(d.promo?.fin || "")}"></label></div>
<label style="margin-top:10px">Questions fréquentes, une par ligne : question | réponse<textarea name="faq" rows="4" maxlength="6000" placeholder="Faut-il prendre rendez-vous? | Non, on vous prend avec ou sans rendez-vous.">${esc((d.faq || []).map((x) => x.q + " | " + x.a).join("\n"))}</textarea></label>
<label style="margin-top:10px">Ordre des sections, séparées par des virgules (vide = ordre habituel)<input name="ordre" maxlength="300" value="${esc((Array.isArray(d.ordre) ? d.ordre : []).map((k) => NOMS_BLOCS[k] || k).join(", "))}" placeholder="Services, Galerie, Offre spéciale, Horaire et coordonnées"></label>
<p class="muted" style="font-size:13px;margin:4px 0 12px">Noms possibles : ${Object.values(NOMS_BLOCS).join(", ")}. Une section sans contenu n'apparaît pas ; une section absente de la liste se place après les autres.</p>
<p class="muted" style="font-size:13px;margin:0">Les demandes envoyées par les formulaires d'un site en ligne arrivent par courriel à Studio Atlas et dans la fiche du site, plus bas.</p></section>
<section class="card"><h2>Suivi et publication</h2><div class="fgrid">
<label>Étape de vente<select name="etape">${ETAPES.map(([k, l]) => `<option value="${k}"${(d.etape || "envoyer") === k ? " selected" : ""}>${l}</option>`).join("")}</select></label>
<label>Relancer le<input type="date" name="relance" value="${v("relance")}"></label>
<label>Statut du site<select name="statut">${STATUTS.map(([k, l]) => `<option value="${k}"${(row?.statut || "apercu") === k ? " selected" : ""}>${l}</option>`).join("")}</select></label>
<label>Domaine (seulement quand le site est en ligne)<input name="domaine" maxlength="100" value="${esc(row?.domaine || "")}" placeholder="garagedupont.ca"></label>
<label class="chk" style="align-self:end"><input type="checkbox" name="mention"${d.mention === false ? "" : " checked"}> Mention « Site par Studio Atlas » en bas de page</label></div>
<label style="margin-top:12px">Notes privées (jamais affichées)<textarea name="notes" rows="3" maxlength="2000" placeholder="Qui vous avez rencontré, ce qu'il a dit, le forfait qui l'intéresse…">${esc(row?.notes || defauts.notes || "")}</textarea></label></section>
<div class="savebar"><button type="submit">${row ? "Enregistrer" : "Créer l'aperçu"}</button>${row ? `<a href="${esc(lien)}" target="_blank" rel="noopener">Voir l'aperçu</a>` : ""}</div>
</form>
${row ? `<section class="card" id="photos"><h2>Photos</h2>
<p class="muted" style="margin:-4px 0 12px">La première photo est la grande photo du haut ; les autres forment la galerie (10 au total). Pour un vrai client, utilisez ses photos. Pour un aperçu, les photos de sa page Facebook ou de son site peuvent servir, puisque l'aperçu est privé ; demandez-lui la permission avant la mise en ligne.</p>
${photos.length ? `<div class="ph-grid">${photos.map((k, i) => `<figure><img src="${img(k, 480)}" alt="" loading="lazy"><figcaption>${i === 0 ? '<span class="first">Grande photo</span>' : `<form class="inline" method="post" action="/admin/sites/${id}/photos/premier"><input type="hidden" name="k" value="${esc(k)}"><button class="light sm" type="submit">Mettre en premier</button></form>`}<form class="inline" method="post" action="/admin/sites/${id}/photos/retirer"><input type="hidden" name="k" value="${esc(k)}"><button class="danger sm" type="submit">Retirer</button></form>${estExemple(k) ? '<span class="muted">Exemple IA</span>' : ""}</figcaption></figure>`).join("")}</div>` : `<p class="empty">Aucune photo pour l'instant : le site s'affiche quand même, avec un grand titre.</p>`}
${exemple ? `<p class="muted" style="font-size:13px">L'aperçu indique que les photos sont des exemples générés par IA. Remplacez-les par les vraies photos avant la mise en ligne.</p>` : ""}
<form method="post" action="/admin/sites/${id}/photos" enctype="multipart/form-data" style="display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin:0 0 14px">
<label style="margin:0">Ajouter des photos (JPEG, PNG ou WebP, plusieurs à la fois)<input type="file" name="photos" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple required></label><button type="submit">Téléverser</button></form>
<details><summary><strong>Photos d'exemple</strong> (générées par IA, pour un aperçu seulement)</summary>
<form method="post" action="/admin/sites/${id}/photos/biblio" class="lib" style="margin-top:12px">
${LIB.map(([pre, l]) => `<fieldset><legend>${l}</legend><div class="row">${PHOTOS.filter((p) => p.k.startsWith(pre)).map((p) => `<label><input type="checkbox" name="k" value="${esc(p.k)}"${photos.includes(p.k) ? " checked disabled" : ""}><img src="${img(p.k, 480)}" alt="" loading="lazy"></label>`).join("")}</div></fieldset>`).join("")}
<button type="submit">Ajouter les photos cochées</button></form></details></section>
${messages}
${"{{DEMANDES}}"}
<section class="card"><h2>Ouvertures par le commerce</h2><div id="vues">${"{{VUES}}"}</div></section>
<form method="post" action="/admin/sites/${id}/supprimer" onsubmit="return confirm('Supprimer ce site, son lien et ses photos ? Impossible d\\'annuler.')"><button class="danger" type="submit">Supprimer ce site et ses photos</button></form>` : ""}
<script>
(function(){
  document.querySelectorAll('[data-copy]').forEach(function(b){b.addEventListener('click',function(){navigator.clipboard.writeText(b.dataset.copy).then(function(){var t=b.textContent;b.textContent='Copié';setTimeout(function(){b.textContent=t},1600)})})});
  document.querySelectorAll('[data-copy-prev]').forEach(function(b){b.addEventListener('click',function(){var ta=b.previousElementSibling;navigator.clipboard.writeText(ta.value).then(function(){var t=b.textContent;b.textContent='Copié';setTimeout(function(){b.textContent=t},1600)})})});
  var c=document.getElementById('copie-h');if(c)c.addEventListener('click',function(){var f=c.form||document.querySelector('form.sf'),o=f.o_lun.value,fe=f.f_lun.value,fm=f.ferme_lun.checked;['mar','mer','jeu','ven'].forEach(function(k){f['o_'+k].value=o;f['f_'+k].value=fe;f['ferme_'+k].checked=fm;});});
  var m=document.getElementById('metier'),th=document.getElementById('theme'),touche=${row ? "true" : "false"};
  if(th)th.addEventListener('change',function(){touche=true});
  if(m&&th)m.addEventListener('input',function(){if(touche)return;var v=m.value.toLowerCase(),r='cabinet';
    if(/garage|m[ée]cani|pneu|carross|auto|moto|machin|remorqu/.test(v))r='atelier';else if(/coiff|salon|barbi|esth[ée]ti|ongle|beaut|massoth|spa|cil|tatou/.test(v))r='salon';
    else if(/resto|restaurant|caf[ée]|boulang|p[âa]tiss|bar\\b|bistro|traiteur|pizz|cantine|cuisine|brasserie|[ée]picerie|boucherie|poissonn/.test(v))r='bistro';
    else if(/boutique|fleur|librair|mode|v[êe]tement|cadeau|quincaill|d[ée]panneur|magasin|bijou|friperie|animal/.test(v))r='boutique';
    else if(/construct|r[ée]nov|plomb|[ée]lectri|toit|couvreur|paysag|d[ée]neig|menuis|charpent|excavat|peintre|chauffage|entrepreneur/.test(v))r='chantier';
    th.value=r;});
})();
</script>`;
}

function messagesTypes(row, d) {
  const lien = `${ORIGINE}/apercu/${row.slug}`;
  const premier = `Bonjour,

Ici Studio Atlas, à Rimouski. On a préparé gratuitement un aperçu de site web pour ${row.nom}, avec votre horaire${d.services?.length ? " et vos services" : ""} : ${lien}

Si vous l'aimez, il peut être en ligne en quelques jours pour 30 $ par mois, tout compris : hébergement, sécurité, Google et vos changements par texto. On ajuste les textes, les photos ou les couleurs gratuitement avant. Vous n'avez rien à payer tant que vous n'avez pas dit oui.

Studio Atlas Rimouski
studioatlasrimouski.ca
Pour ne plus recevoir de message de notre part, répondez simplement « Non merci ».`;
  const texto = `Bonjour! Ici Studio Atlas (Rimouski). On a préparé un aperçu gratuit de site web pour ${row.nom} : ${lien} — 30 $/mois tout compris si vous l'aimez. Répondez « Non merci » pour ne plus être contacté.`;
  const relance = `Bonjour,

Petit suivi pour l'aperçu de site web de ${row.nom} : ${lien}

Voulez-vous qu'on change quelque chose (photos, textes, couleurs) ? C'est gratuit. Si le site vous convient, on peut le mettre en ligne cette semaine.

Studio Atlas Rimouski
Pour ne plus recevoir de message de notre part, répondez « Non merci ».`;
  const tpl = (titre, txt, rows) => `<div class="tpl"><h3>${titre}</h3><textarea readonly rows="${rows}">${esc(txt)}</textarea><button type="button" class="light sm" data-copy-prev style="margin-top:6px">Copier</button></div>`;
  return `<section class="card" id="envoyer"><h2>Envoyer l'aperçu</h2>
<p class="muted" style="margin:-4px 0 6px">Le mieux : y aller en personne et montrer le site sur votre cellulaire. Sinon, un de ces messages, sur la page Facebook ou à l'adresse publiée par le commerce.</p>
${tpl("Premier message (Messenger ou courriel)", premier, 12)}${tpl("Texto (seulement à un numéro d'affaires publié)", texto, 4)}${tpl("Relance, 3 ou 4 jours plus tard, une seule fois", relance, 8)}
<p class="muted" style="font-size:13px;margin:0">Loi anti-pourriel (LCAP) : écrivez seulement à une adresse ou une page publiée par le commerce lui-même, à propos de son commerce, avec votre nom d'entreprise et un moyen de refuser. Dès qu'on vous répond « Non merci », arrêtez et archivez l'aperçu.</p></section>`;
}

// statut : « apercu » pour la page Prospects ; rien pour la vue technique de tous les sites.
async function listePage(env, statut = "") {
  const rows = (await env.DB.prepare("SELECT id, slug, nom, theme, statut, domaine, data, vues, derniere_vue, modifie FROM sites WHERE ?1 = '' OR statut = ?1 ORDER BY CASE statut WHEN 'enligne' THEN 0 WHEN 'apercu' THEN 1 ELSE 2 END, COALESCE(derniere_vue, 0) DESC, modifie DESC").bind(statut).all()).results || [];
  const now = Date.now();
  const aujourdhui = new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const etapes = Object.fromEntries(ETAPES);
  const enligne = rows.filter((r) => r.statut === "enligne").length, apercus = rows.filter((r) => r.statut === "apercu").length;
  const chauds = rows.filter((r) => r.statut === "apercu" && r.derniere_vue && now - r.derniere_vue < 72 * 3600e3);
  // Sommaire des ventes : où en est chaque prospect, qui relancer, et ce que coûte un client signé en heures.
  let parSite = null;
  try { parSite = new Map(((await env.DB.prepare("SELECT site_id, SUM(minutes) AS m FROM temps_vente GROUP BY site_id").all()).results || []).map((x) => [x.site_id, x.m])); } catch {}   // table absente : pas de sommaire
  const vifs = rows.filter((r) => r.statut !== "archive"), etapeDe = (r) => (r.statut === "enligne" ? "signe" : lireData(r).etape || "envoyer");
  const signes = vifs.filter((r) => etapeDe(r) === "signe").length, aRelancer = vifs.filter((r) => { const d = lireData(r); return r.statut === "apercu" && d.relance && d.relance <= aujourdhui; }).length;
  const minutes = parSite ? vifs.reduce((t, r) => t + (parSite.get(r.id) || 0), 0) : 0;
  const ventesHtml = !parSite || !vifs.length ? "" : `<section class="card" id="ventes"><h2>Ventes</h2><div class="kpis">
<div class="kpi"><div class="l">Prospects</div><div class="v">${vifs.length - signes}</div><div class="s">${ETAPES.filter(([k]) => k !== "signe").map(([k, l]) => [l, vifs.filter((r) => etapeDe(r) === k).length]).filter((x) => x[1]).map(([l, n]) => `${n} ${l.toLowerCase()}`).join(", ") || "aucun"}</div></div>
<div class="kpi"><div class="l">Clients signés</div><div class="v">${signes}</div><div class="s">${aRelancer ? `${aRelancer} à relancer aujourd'hui` : "aucune relance due"}</div></div>
<div class="kpi"><div class="l">Temps de vente noté</div><div class="v">${duree(minutes)}</div><div class="s">sur ${vifs.filter((r) => parSite.get(r.id)).length} commerce${vifs.filter((r) => parSite.get(r.id)).length > 1 ? "s" : ""}</div></div>
<div class="kpi"><div class="l">Heures par client signé</div><div class="v">${signes && minutes ? (minutes / 60 / signes).toFixed(1).replace(".", ",") + " h" : "—"}</div><div class="s">${signes && minutes ? "tout le temps de vente, divisé par les clients signés" : "se calcule dès le premier client signé"}</div></div></div>
<p class="muted" style="margin:10px 0 0">Le simulateur financier suppose 6 heures de vente par client signé. Remplacez cette hypothèse par le vrai chiffre dès qu'il existe.</p></section>`;
  const ligne = (r) => {
    const d = lireData(r);
    const chaud = r.statut === "apercu" && r.derniere_vue && now - r.derniere_vue < 72 * 3600e3;
    const relancer = d.relance && d.relance <= aujourdhui && r.statut === "apercu";
    return `<tr><td><a href="/admin/sites/${r.id}"><strong>${esc(r.nom)}</strong></a><br><span class="muted">${esc(d.metier || THEMES[r.theme]?.nom || "")}</span></td>
<td>${r.statut === "enligne" ? `<span class="tag ok">En ligne</span>${r.domaine ? `<br><span class="muted">${esc(r.domaine)}</span>` : ""}` : r.statut === "archive" ? '<span class="tag gris">Archivé</span>' : `<span class="tag">${esc(etapes[d.etape] || "À envoyer")}</span>`}${relancer ? '<br><span class="tag hot">Relancer</span>' : ""}</td>
<td>${r.vues ? `${chaud ? '<span class="tag hot">Vient de l\'ouvrir</span><br>' : ""}${r.vues} fois<br><span class="muted">${ilYa(r.derniere_vue)}</span>` : '<span class="muted">Jamais</span>'}</td>
<td style="white-space:nowrap">${parSite?.get(r.id) ? duree(parSite.get(r.id)) : '<span class="muted">—</span>'}</td>
<td style="white-space:nowrap"><a class="btn sm" href="/admin/sites/${r.id}">Ouvrir</a> <a class="btn sm" style="background:#E9F2F7;color:#0B1B33" href="${r.statut === "enligne" && r.domaine ? "https://" + esc(r.domaine) : "/apercu/" + esc(r.slug)}" target="_blank" rel="noopener">Voir</a></td></tr>`;
  };
  return `${ADMIN_CSS}<div class="hd"><h1>${statut ? "Aperçus préparés" : "Tous les sites"}</h1><span class="sub">${apercus} aperçu${apercus > 1 ? "s" : ""}${statut ? "" : `, ${enligne} en ligne`}</span>${statut ? '<a href="/admin/sites">Tous les sites</a>' : ""}<a class="btn" href="/admin/sites/nouveau" style="margin-left:auto">Créer un aperçu</a></div>
${chauds.length ? `<section class="card" style="border-color:#F3B59B"><h2>À appeler aujourd'hui</h2><p style="margin:0">${chauds.map((r) => `<a href="/admin/sites/${r.id}"><strong>${esc(r.nom)}</strong></a> a ouvert son aperçu ${ilYa(r.derniere_vue)}`).join("<br>")}.</p></section>` : ""}
${ventesHtml}
<section class="card">${rows.length ? `<table class="sites-t"><tr><th>Commerce</th><th>Étape</th><th>Ouvert par le commerce</th><th>Temps de vente</th><th></th></tr>${rows.map(ligne).join("")}</table>` : `<p class="empty">Aucun site pour l'instant. Créez un premier aperçu : nom, horaire, services, quelques photos. Le lien privé est prêt tout de suite.</p>`}</section>
<section class="card"><h2>La méthode</h2><ol style="margin:0;padding-left:20px;line-height:1.7">
<li>Choisir un commerce sans site (ou avec un vieux site) et noter ses vraies infos : horaire, services, adresse.</li>
<li>Créer l'aperçu ici (10 minutes) et ajouter quelques photos.</li>
<li>Le montrer en personne sur votre cellulaire, ou envoyer le lien avec le message prêt à copier.</li>
<li>Quand le commerce ouvre le lien, vous recevez un courriel : c'est le moment d'appeler.</li>
<li>Il dit oui : vous changez le statut à « En ligne », vous branchez son domaine et vous l'ajoutez dans Clients.</li></ol></section>`;
}

// Petit encadré pour l'accueil de l'admin : les aperçus ouverts dans les 7 derniers jours.
export async function apercusRecents(env) {
  try {
    const rows = (await env.DB.prepare("SELECT id, nom, vues, derniere_vue FROM sites WHERE statut = 'apercu' AND derniere_vue > ? ORDER BY derniere_vue DESC LIMIT 8").bind(Date.now() - 7 * 864e5).all()).results || [];
    if (!rows.length) return "";
    return `<section class="card" style="border-color:#F3B59B"><h2>Aperçus ouverts cette semaine</h2><table><tr><th>Commerce</th><th>Ouvert</th><th>Dernière fois</th></tr>${rows.map((r) => `<tr><td><a href="/admin/sites/${r.id}"><strong>${esc(r.nom)}</strong></a></td><td>${r.vues} fois</td><td>${ilYa(r.derniere_vue)}</td></tr>`).join("")}</table><p class="muted" style="font-size:13px;margin:10px 0 0">Un commerce qui revient sur son aperçu y pense : c'est le moment d'appeler ou de passer.</p></section>`;
  } catch { return ""; }
}

// Retourne une Response, ou null si la route n'est pas une route de sites.
export async function sitesAdmin(request, env, p, ui) {
  if (!(p === "/admin/sites" || p.startsWith("/admin/sites/") || p === "/admin/prospects")) return null;
  const { page, redirect, counts } = ui;
  const now = Date.now();
  const DB = env.DB;
  let m;
  if (request.method === "POST") {
    if (p === "/admin/sites/nouveau") {
      const fd = await request.formData();
      const nom = String(fd.get("nom") || "").trim().slice(0, 80);
      if (!nom) return redirect("/admin/sites/nouveau");
      const d = lireFormulaire(fd, { photos: [] });
      const geo = await geocoder(d);
      if (geo) Object.assign(d, geo);
      const theme = THEMES[fd.get("theme")] ? String(fd.get("theme")) : themePour(d.metier);
      const slug = slugifier(nom);
      const r = await DB.prepare("INSERT INTO sites (slug, nom, theme, statut, domaine, data, notes, cree, modifie) VALUES (?,?,?,?,?,?,?,?,?) RETURNING id")
        .bind(slug, nom, theme, "apercu", null, JSON.stringify(d), String(fd.get("notes") || "").slice(0, 2000), now, now).first();
      return redirect(`/admin/sites/${r.id}?ok=cree#photos`);
    }
    // Temps de vente : une ligne par séance (une visite, un appel, un aperçu préparé).
    if ((m = p.match(/^\/admin\/sites\/(\d+)\/temps(?:\/(\d+)\/retirer)?$/))) {
      if (m[2]) await DB.prepare("DELETE FROM temps_vente WHERE id = ? AND site_id = ?").bind(+m[2], +m[1]).run();
      else {
        let fd; try { fd = await request.formData(); } catch { return redirect(`/admin/sites/${m[1]}#temps`); }
        const minutes = Math.round(Number(fd.get("minutes")));
        if (minutes >= 1 && minutes <= 600 && (await DB.prepare("SELECT id FROM sites WHERE id = ?").bind(+m[1]).first()))
          await DB.prepare("INSERT INTO temps_vente (site_id, ts, minutes, note) VALUES (?,?,?,?)").bind(+m[1], now, minutes, String(fd.get("note") || "").replace(/\s+/g, " ").trim().slice(0, 200)).run();
      }
      return redirect(`/admin/sites/${m[1]}#temps`);
    }
    if ((m = p.match(/^\/admin\/sites\/(\d+)\/avis\/(\d+)\/(publier|refuser|supprimer)$/))) {
      if (m[3] === "supprimer") await DB.prepare("DELETE FROM site_avis WHERE id = ? AND site_id = ?").bind(+m[2], +m[1]).run();
      else await DB.prepare("UPDATE site_avis SET statut = ? WHERE id = ? AND site_id = ?").bind(m[3] === "publier" ? "publie" : "refuse", +m[2], +m[1]).run();
      return redirect(`/admin/sites/${m[1]}#avis`);
    }
    if ((m = p.match(/^\/admin\/sites\/depuis-message\/(\d+)$/))) {
      const msg = await DB.prepare("SELECT * FROM messages WHERE id = ?").bind(+m[1]).first();
      if (!msg || !msg.config) return redirect("/admin/messages");
      let c = {};
      try { c = JSON.parse(msg.config); } catch {}
      const { nom, theme, data } = nettoyerComposition(c);
      data.etape = "envoyer";
      const geo = await geocoder(data);
      if (geo) Object.assign(data, geo);
      const px = prixComposition({ ...c, ...data, theme, domaine: !!c.domaine, courrielNom: !!c.courrielNom, google: !!c.google, rapport: !!c.rapport });
      const notes = `Composition envoyée par ${msg.nom} (${msg.courriel}${msg.telephone ? ", " + msg.telephone : ""}) le ${new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, dateStyle: "long" }).format(new Date(msg.ts))}. Forfait ${px.plan}, ${px.mois} $ par mois${data.concu ? ", création 0 $ (conçu par le client dans Composer)" : ""}.${px.lignes.length ? " Options : " + px.lignes.map((l) => l[0]).join(", ") + "." : ""}${SECTIONS_MESURE.filter((k) => data.sections[k]).map((k) => ` À construire sur mesure : ${data.sections[k].titre || "(sans titre)"}${data.sections[k].texte ? " (" + data.sections[k].texte.replace(/\n+/g, " ") + ")" : ""}.`).join("")}`;
      const r = await DB.prepare("INSERT INTO sites (slug, nom, theme, statut, domaine, data, notes, cree, modifie) VALUES (?,?,?,?,?,?,?,?,?) RETURNING id")
        .bind(slugifier(nom), nom, theme, "apercu", null, JSON.stringify(data), notes, now, now).first();
      // Photos et logo envoyés par le client : gardés en privé sous envois/, copiés dans le site maintenant.
      if (env.IMAGES && (data.photos.some((k) => k.startsWith("envois/")) || String(data.logo || "").startsWith("envois/"))) {
        const copier = async (k) => {
          if (!String(k).startsWith("envois/")) return k;
          const buf = await env.IMAGES.get(k, { type: "arrayBuffer" });
          if (!buf) return null;
          const ext = k.endsWith(".png") ? "png" : "jpg", nk = `sites/${r.id}/${alea(10)}.${ext}`;
          await env.IMAGES.put(nk, buf, { metadata: { type: ext === "png" ? "image/png" : "image/jpeg", site: r.id, at: now } });
          return nk;
        };
        data.photos = (await Promise.all(data.photos.map(copier))).filter(Boolean);
        data.logo = data.logo ? (await copier(data.logo)) || "" : "";
        await DB.prepare("UPDATE sites SET data = ? WHERE id = ?").bind(JSON.stringify(data), r.id).run();
      }
      await DB.prepare("UPDATE messages SET traite = 1 WHERE id = ?").bind(msg.id).run();
      return redirect(`/admin/sites/${r.id}?ok=compo`);
    }
    if ((m = p.match(/^\/admin\/sites\/(\d+)(?:\/(photos|photos\/biblio|photos\/premier|photos\/retirer|supprimer))?$/))) {
      const id = +m[1];
      const row = await DB.prepare("SELECT * FROM sites WHERE id = ?").bind(id).first();
      if (!row) return redirect("/admin/sites");
      const d = lireData(row);
      // Enregistre seulement si le site n'a pas changé depuis sa lecture (modifie) : la console n'écrase jamais un changement
      // fait entre-temps par le commerçant ou dans un autre onglet. Retourne false s'il faut recommencer.
      const save = async (data, extra = "", binds = []) => {
        const apres = JSON.stringify(data), quand = Math.max(now, row.modifie + 1);
        const maj = DB.prepare(`UPDATE sites SET data = ?, modifie = ?${extra} WHERE id = ? AND modifie = ?`).bind(apres, quand, ...binds, id, row.modifie);
        // L'état d'avant est gardé pour l'historique du portail client, dans la même transaction.
        const avant = DB.prepare("INSERT INTO versions (site_id, ts, acteur, section, resume, data) SELECT id, ?, 'studio', 'studio', 'Mise à jour par Studio Atlas', data FROM sites WHERE id = ? AND modifie = ? AND data != ?").bind(quand, id, row.modifie, apres);
        let r;
        try { r = (await DB.batch([avant, maj]))[1]; }
        catch { r = await maj.run(); }                               // tables du portail absentes : on enregistre quand même
        if (r.meta.changes !== 1) return false;
        await noter(env, "studio", "site.modifie", { site: id });
        return true;
      };
      const conflit = () => redirect(`/admin/sites/${id}?ok=conflit`);
      // Les photos se changent seules, dans la base : le reste du site (un prix que le commerçant vient de modifier) n'est pas réécrit.
      const savePhotos = async (photos) => {
        await DB.prepare("UPDATE sites SET data = json_set(data, '$.photos', json(?)), modifie = MAX(?, modifie + 1) WHERE id = ?").bind(JSON.stringify(photos), now, id).run();
        await noter(env, "studio", "site.modifie", { site: id, detail: "photos" });
      };
      if (!m[2]) {
        const fd = await request.formData();
        // La fiche a été ouverte avant un changement : on n'enregistre pas par-dessus.
        if (fd.get("m") !== null && String(fd.get("m")) !== String(row.modifie)) return conflit();
        const nom = String(fd.get("nom") || "").trim().slice(0, 80) || row.nom;
        const nd = lireFormulaire(fd, d);
        if (nd.adresse !== d.adresse || nd.ville !== d.ville || !d.lat) {
          delete nd.lat; delete nd.lon;
          const geo = await geocoder(nd);
          if (geo) Object.assign(nd, geo);
        }
        const theme = THEMES[fd.get("theme")] ? String(fd.get("theme")) : row.theme;
        const statut = STATUTS.some(([k]) => k === fd.get("statut")) ? String(fd.get("statut")) : row.statut;
        let domaine = String(fd.get("domaine") || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
        if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/.test(domaine) || domaine.endsWith("studioatlasrimouski.ca")) domaine = null;
        if (domaine) {
          const pris = await DB.prepare("SELECT id FROM sites WHERE domaine = ? AND id != ?").bind(domaine, id).first();
          if (pris) domaine = row.domaine;
        }
        if (!(await save(nd, ", nom = ?, theme = ?, statut = ?, domaine = ?, notes = ?", [nom, theme, statut, domaine, String(fd.get("notes") || "").slice(0, 2000)]))) return conflit();
        return redirect(`/admin/sites/${id}?ok=1`);
      }
      if (m[2] === "photos") {
        const fd = await request.formData();
        const files = fd.getAll("photos").filter((f) => f && typeof f === "object" && f.size > 0).slice(0, 10);
        let ajout = 0, refus = 0;
        for (const f of files) {
          if (d.photos.length >= 10 || f.size > 25e6) { refus++; continue; }
          const buf = await reduirePhoto(env, await f.arrayBuffer(), f.type);
          if (!buf) { refus++; continue; }
          const k = `sites/${id}/${alea(10)}.jpg`;
          await env.IMAGES.put(k, buf, { metadata: { type: "image/jpeg", site: id, at: now } });
          d.photos.push(k); ajout++;
        }
        await savePhotos(d.photos);
        return redirect(`/admin/sites/${id}?ok=photos&n=${ajout}&r=${refus}#photos`);
      }
      if (m[2] === "photos/biblio") {
        const fd = await request.formData();
        const valides = new Set(PHOTOS.map((x) => x.k));
        for (const k of fd.getAll("k").map(String)) if (valides.has(k) && !d.photos.includes(k) && d.photos.length < 10) d.photos.push(k);
        await savePhotos(d.photos);
        return redirect(`/admin/sites/${id}?ok=photos#photos`);
      }
      if (m[2] === "photos/premier" || m[2] === "photos/retirer") {
        const fd = await request.formData();
        const k = String(fd.get("k") || "");
        if (d.photos.includes(k)) {
          d.photos = d.photos.filter((x) => x !== k);
          // Une photo retirée reste dans le stockage : revenir à un état d'avant doit pouvoir la remontrer. Elle part avec le site, s'il est supprimé.
          if (m[2] === "photos/premier") d.photos.unshift(k);
          await savePhotos(d.photos);
        }
        return redirect(`/admin/sites/${id}#photos`);
      }
      if (m[2] === "supprimer") {
        // La base d'abord : si elle refuse, les photos sont encore là. Les accès, l'historique et les changements du portail
        // partent avec le site (ON DELETE CASCADE), et les demandes de ses clients aussi : on ne les garde pas sans lui.
        await DB.batch([DB.prepare("DELETE FROM site_vues WHERE site_id = ?").bind(id), DB.prepare("DELETE FROM site_demandes WHERE site_id = ?").bind(id), DB.prepare("DELETE FROM site_avis WHERE site_id = ?").bind(id), DB.prepare("DELETE FROM sites WHERE id = ?").bind(id)]);
        try { await fermerOrphelins(env); } catch {}                 // tables du portail absentes : rien à fermer
        await noter(env, "studio", "site.supprime", { detail: row.nom });
        for (const k of d.photos) await supprimerPhoto(env, k);
        return redirect("/admin/sites");
      }
    }
    return redirect("/admin/sites");
  }
  const c = await counts(env);
  // Prospects : les demandes d'aperçu reçues, puis les aperçus préparés. « Tous les sites » reste la vue technique, hors du menu.
  if (p === "/admin/prospects") return page("Prospects", "prospects", (ui.demandesApercu ? await ui.demandesApercu(env) : "") + await listePage(env, "apercu"), c);
  if (p === "/admin/sites") return page("Tous les sites", "", await listePage(env), c);
  if (p === "/admin/sites/nouveau") {
    const dm = ui.depuisMessage ? await ui.depuisMessage(env, +new URL(request.url).searchParams.get("message") || 0) : null;
    return page("Créer un aperçu", "prospects", formulaire(null, { ville: "Rimouski", mention: true, horaire: {}, ...(dm ? dm.d : {}) }, { defauts: dm || {} }), c);
  }
  if ((m = p.match(/^\/admin\/sites\/(\d+)$/))) {
    const row = await DB.prepare("SELECT * FROM sites WHERE id = ?").bind(+m[1]).first();
    if (!row) return redirect("/admin/sites");
    const u = new URL(request.url);
    const ok = u.searchParams.get("ok");
    const msg = ok === "compo" ? "Aperçu créé à partir de la composition du client. Remplacez les photos d'exemple par ses vraies photos, vérifiez les textes, puis envoyez-lui le lien." : ok === "cree" ? "Aperçu créé. Ajoutez maintenant quelques photos, puis copiez le lien." : ok === "photos" ? `Photos enregistrées.${u.searchParams.get("r") > 0 ? ` ${u.searchParams.get("r")} photo(s) refusée(s) : format non reconnu, trop lourde, ou limite de 10 atteinte.` : ""}` : ok === "conflit" ? "Rien n'a été enregistré : ce site a changé depuis l'ouverture de la fiche (par le commerçant dans son portail, ou dans un autre onglet). La fiche montre maintenant l'état à jour. Refaites votre changement." : ok ? "Enregistré." : "";
    const vues = (await DB.prepare("SELECT * FROM site_vues WHERE site_id = ? ORDER BY ts DESC LIMIT 50").bind(row.id).all()).results || [];
    const vuesHtml = vues.length ? `<table><tr><th>Quand</th><th>Appareil</th><th>Lieu</th></tr>${vues.map((v) => `<tr><td>${esc(new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }).format(new Date(v.ts)))}</td><td>${esc(v.appareil || "")}</td><td>${esc(v.ville || "")}</td></tr>`).join("")}</table>` : `<p class="empty">Pas encore ouvert. Vos propres visites ne comptent pas.</p>`;
    let dem = [];
    try { dem = (await DB.prepare("SELECT * FROM site_demandes WHERE site_id = ? ORDER BY ts DESC LIMIT 50").bind(row.id).all()).results || []; } catch {}
    let avisT = [];
    try { avisT = (await DB.prepare("SELECT * FROM site_avis WHERE site_id = ? ORDER BY CASE statut WHEN 'attente' THEN 0 ELSE 1 END, ts DESC LIMIT 100").bind(row.id).all()).results || []; } catch {}
    const statLab = { attente: "En attente", publie: "Publié", refuse: "Refusé" };
    const avisHtml = avisT.length ? `<section class="card" id="avis"><h2>Avis (${avisT.filter((a) => a.statut === "attente").length} en attente)</h2>${avisT.map((a) => `<div class="msg"><div><span class="who">${esc(a.nom)}</span> <span class="etoiles" style="color:#D99A00">${"★".repeat(a.note)}${"☆".repeat(5 - a.note)}</span> <span class="tag${a.statut === "publie" ? " ok" : a.statut === "refuse" ? " gris" : ""}">${statLab[a.statut] || a.statut}</span></div><div class="meta">${esc(new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }).format(new Date(a.ts)))}</div>${a.texte ? `<p>${esc(a.texte)}</p>` : ""}${a.statut !== "publie" ? `<form class="inline" method="post" action="/admin/sites/${row.id}/avis/${a.id}/publier"><button class="sm" type="submit">Publier</button></form>` : ""}${a.statut !== "refuse" ? `<form class="inline" method="post" action="/admin/sites/${row.id}/avis/${a.id}/refuser"><button class="light sm" type="submit">Refuser</button></form>` : ""}<form class="inline" method="post" action="/admin/sites/${row.id}/avis/${a.id}/supprimer"><button class="danger sm" type="submit">Supprimer</button></form></div>`).join("")}<p class="muted" style="font-size:13px">Publiez seulement les avis qui semblent venir de vrais clients. Un avis négatif honnête se publie aussi : il rend les autres crédibles.</p></section>` : "";
    const typeLab = { rdv: "Rendez-vous", soumission: "Soumission", contact: "Message" };
    const portailHtml = await blocAcces(env, row);
    let temps = null;
    try { temps = (await DB.prepare("SELECT * FROM temps_vente WHERE site_id = ? ORDER BY ts DESC LIMIT 40").bind(row.id).all()).results || []; } catch {}   // table absente : la fiche reste utilisable
    const tempsHtml = temps === null ? "" : `<section class="card" id="temps"><h2>Temps de vente${temps.length ? ` : ${duree(temps.reduce((t, x) => t + x.minutes, 0))}` : ""}</h2>
<p class="muted">Notez chaque séance passée à vendre à ce commerce : préparer l'aperçu, une visite, un appel. C'est ce qui dira combien d'heures coûte un client signé.</p>
<form method="post" action="/admin/sites/${row.id}/temps" class="fgrid"><label>Durée<select name="minutes">${[15, 30, 45, 60, 90, 120, 180].map((n) => `<option value="${n}"${n === 30 ? " selected" : ""}>${duree(n)}</option>`).join("")}</select></label>
<label>Quoi (facultatif)<input name="note" maxlength="200" placeholder="Visite en personne, aperçu montré"></label><div><button type="submit">Ajouter</button></div></form>
${temps.length ? `<table style="margin-top:12px"><tr><th>Quand</th><th>Durée</th><th>Quoi</th><th></th></tr>${temps.map((x) => `<tr><td style="white-space:nowrap">${esc(new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }).format(new Date(x.ts)))}</td><td style="white-space:nowrap">${duree(x.minutes)}</td><td>${esc(x.note || "")}</td><td><form class="inline" method="post" action="/admin/sites/${row.id}/temps/${x.id}/retirer"><button class="light" type="submit">Retirer</button></form></td></tr>`).join("")}</table>` : ""}</section>`;
    const demHtml = dem.length ? `<section class="card"><h2>Demandes reçues par le site (${dem.length})</h2>${dem.map((x) => { let k = {}; try { k = JSON.parse(x.contenu || "{}"); } catch {} return `<div class="msg"><div><span class="who">${esc(x.nom)}</span> <span class="tag">${esc(typeLab[x.type] || x.type)}</span></div><div class="meta">${esc(new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }).format(new Date(x.ts)))}${x.telephone ? " · " + esc(x.telephone) : ""}${x.courriel ? " · " + esc(x.courriel) : ""}</div><p>${[k.service && "Service : " + k.service, k.moment && "Moment : " + k.moment, k.adresse && "Adresse : " + k.adresse, k.message].filter(Boolean).map(esc).join("<br>")}</p></div>`; }).join("")}</section>` : "";
    const commerceHtml = ui.blocCommerce ? await ui.blocCommerce(env, row) : "";
    return page(row.nom, row.statut === "enligne" ? "clients" : "prospects", formulaire(row, lireData(row), { msg }).replace("{{VUES}}", () => vuesHtml).replace("{{DEMANDES}}", () => commerceHtml + tempsHtml + avisHtml + demHtml + portailHtml), c);
  }
  return redirect("/admin/sites");
}

// ---------- Composer mon site (outil public) ----------
// Prix : les mêmes que sur la page Prix. La page composer.js fait le même calcul, pour l'affichage en direct.
// shortcut: reste de l'ancien outil public « Composer » (les compositions déjà reçues) ; prix lus dans la source commune, à retirer avec lui.
const PLANS_PRIX = { "Essentiel": [FORFAITS[0].mois, FORFAITS[0].creation], "Rendez-vous": [FORFAITS[1].mois, FORFAITS[1].creation] };
export function prixComposition(c) {
  c = c || {};
  const lignes = [];
  const nbForms = (c.formRdv ? 1 : 0) + (c.formSoumission ? 1 : 0) + (c.formContact ? 1 : 0);
  const plan = c.formRdv || c.formSoumission ? "Rendez-vous" : "Essentiel";
  let [mois, creation] = PLANS_PRIX[plan];
  if (c.concu) creation = 0; // conçu par le client dans Composer : pas de frais de création
  let unique = 0;
  const add = (lab, m, u = 0) => { lignes.push([lab, m, u]); mois += m; unique += u; };
  if (plan === "Essentiel" && c.formContact) add("Formulaire de contact", 5, c.concu ? 0 : 29);
  if (plan === "Rendez-vous" && nbForms > 2) add("Formulaire supplémentaire", 3, c.concu ? 0 : 29);
  if (c.annonce) add("Bannière d'annonce", 3);
  if (c.embauche && c.embauche.poste) add("Section « On embauche »", 3);
  if (c.avis) add("Avis clients", 5);
  if (c.reservation) add("Réservations en ligne", 10, 49);
  if (c.commande) add("Commandes pour emporter", 15, 99);
  if (c.anglais) { const m = PLANS_PRIX[plan][0] / 2; lignes.push(["Version anglaise", m, c.concu ? 0 : PLANS_PRIX[plan][1] / 2]); mois += m; if (!c.concu) creation += PLANS_PRIX[plan][1] / 2; }
  if (c.mention === false) add("Sans la mention Studio Atlas", 5);
  if (c.domaine) add("Domaine clé en main", 4);
  if (c.courrielNom) add("Courriel à votre nom", 3);
  if (c.google) add("Fiche Google entretenue", 15);
  if (c.rapport) add("Rapport de visites mensuel", 5);
  return { plan, mois, creation, unique, lignes, annee: mois * 10 };
}

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
async function lireJson(request, max = 40000) {
  const txt = await request.text();
  if (txt.length > max) throw new Error("trop long");
  return JSON.parse(txt || "{}");
}

// POST /api/site-demande sur le domaine d'un client : demande de rendez-vous, de soumission ou message.
export async function siteDemande(request, env, row) {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  let f;
  try { f = await lireJson(request, 20000); } catch { return new Response(JSON.stringify({ ok: false, error: "Formulaire illisible." }), { status: 400, headers: JSON_HEADERS }); }
  const g = (k, n) => String(f[k] || "").trim().slice(0, n);
  const type = ["rdv", "soumission", "contact"].includes(f.type) ? f.type : "contact";
  if (g("site_web", 100) || (+f.duree > 0 && +f.duree < 2500)) return new Response(JSON.stringify({ ok: true }), { headers: JSON_HEADERS });
  const nom = g("nom", 120), tel = g("telephone", 40), courriel = g("courriel", 200);
  if (!nom || (!tel && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel))) return new Response(JSON.stringify({ ok: false, error: "Il manque votre nom, ou un téléphone ou un courriel pour vous joindre." }), { status: 400, headers: JSON_HEADERS });
  const contenu = { service: g("service", 120), moment: g("moment", 120), adresse: g("adresse", 200), message: g("message", 3000) };
  const now = Date.now();
  try {
    await env.DB.prepare("INSERT INTO site_demandes (site_id, ts, type, nom, telephone, courriel, contenu) VALUES (?,?,?,?,?,?,?)").bind(row.id, now, type, nom, tel, courriel, JSON.stringify(contenu)).run();
  } catch (e) { console.error("Demande non enregistrée", String(e && e.message || e).slice(0, 200)); }
  const titre = { rdv: "Demande de rendez-vous", soumission: "Demande de soumission", contact: "Message" }[type];
  try {
    await env.EMAIL.send({
      to: "studioatlasrimouski@gmail.com",
      from: { email: "site@studioatlasrimouski.ca", name: row.nom },
      ...(courriel ? { replyTo: { email: courriel, name: nom } } : {}),
      subject: `${titre} sur le site de ${row.nom} : ${nom}`,
      text: [`${titre} reçue sur ${row.domaine || row.nom}.`, "", `Nom : ${nom}`, `Téléphone : ${tel || "(non précisé)"}`, `Courriel : ${courriel || "(non précisé)"}`,
        contenu.service ? `Service : ${contenu.service}` : "", contenu.moment ? `Moment souhaité : ${contenu.moment}` : "", contenu.adresse ? `Adresse des travaux : ${contenu.adresse}` : "",
        contenu.message ? `\nMessage :\n${contenu.message}` : "", "", `À transmettre au commerce. Fiche du site : ${ORIGINE}/admin/sites/${row.id}`].filter((x) => x !== "").join("\n"),
    });
  } catch (e) { console.error("Courriel de demande non envoyé", String(e && e.message || e).slice(0, 200)); }
  return new Response(JSON.stringify({ ok: true }), { headers: JSON_HEADERS });
}

// Avis publiés d'un site (les avis en attente ne sont jamais affichés).
export async function avisPublies(env, row) {
  try {
    if (!lireData(row).avis) return [];
    return (await env.DB.prepare("SELECT nom, note, texte, ts FROM site_avis WHERE site_id = ? AND statut = 'publie' ORDER BY ts DESC LIMIT 30").bind(row.id).all()).results || [];
  } catch { return []; }
}

// POST /api/site-avis sur le domaine d'un client : l'avis attend la vérification avant d'être publié.
export async function siteAvis(request, env, row) {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  let f;
  try { f = await lireJson(request, 8000); } catch { return new Response(JSON.stringify({ ok: false, error: "Avis illisible." }), { status: 400, headers: JSON_HEADERS }); }
  if (!lireData(row).avis) return new Response(JSON.stringify({ ok: false, error: "Les avis ne sont pas ouverts sur ce site." }), { status: 400, headers: JSON_HEADERS });
  if (String(f.site_web || "").trim() || (+f.duree > 0 && +f.duree < 3000)) return new Response(JSON.stringify({ ok: true }), { headers: JSON_HEADERS });
  const nom = String(f.nom || "").trim().slice(0, 60), texte = String(f.texte || "").trim().slice(0, 800), note = Math.round(+f.note);
  if (!nom || !(note >= 1 && note <= 5)) return new Response(JSON.stringify({ ok: false, error: "Il manque votre prénom ou votre note." }), { status: 400, headers: JSON_HEADERS });
  if ((texte.match(/https?:\/\/|www\./g) || []).length) return new Response(JSON.stringify({ ok: false, error: "Les liens ne sont pas acceptés dans les avis." }), { status: 400, headers: JSON_HEADERS });
  try { await env.DB.prepare("INSERT INTO site_avis (site_id, ts, nom, note, texte, statut) VALUES (?,?,?,?,?,'attente')").bind(row.id, Date.now(), nom, note, texte).run(); }
  catch (e) { console.error("Avis non enregistré", String(e && e.message || e).slice(0, 200)); }
  try {
    await env.EMAIL.send({ to: "studioatlasrimouski@gmail.com", from: { email: "site@studioatlasrimouski.ca", name: row.nom },
      subject: `Avis à vérifier sur le site de ${row.nom} : ${note} sur 5`,
      text: `Nouvel avis sur ${row.domaine || row.nom}, en attente de vérification.\n\n${nom} : ${note} sur 5\n${texte || "(sans commentaire)"}\n\nPour le publier ou le refuser : ${ORIGINE}/admin/sites/${row.id}#avis` });
  } catch (e) { console.error("Courriel d'avis non envoyé", String(e && e.message || e).slice(0, 200)); }
  return new Response(JSON.stringify({ ok: true }), { headers: JSON_HEADERS });
}
