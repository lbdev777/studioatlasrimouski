// Moteur de sites de Studio Atlas Rimouski.
// Un formulaire dans /admin crée un site d'une page (forfait Essentiel) pour un commerce :
//  - en « aperçu » : page privée /apercu/<slug>, non indexée, avec un bandeau qui dit que ce n'est pas un site officiel ;
//    chaque ouverture est comptée et un courriel prévient Studio Atlas à la première ouverture ;
//  - « en ligne » : servi sur le domaine du client (domaine branché au Worker dans Cloudflare).
// Les données vivent dans D1 (table sites), les photos dans KV (clés sites/<id>/<x>.jpg, servies par /img/).

import { PHOTOS } from "./photos.js";

const TZ = "America/Toronto";
const ORIGINE = "https://studioatlasrimouski.ca";
export const JOURS = [["lun", "Lundi"], ["mar", "Mardi"], ["mer", "Mercredi"], ["jeu", "Jeudi"], ["ven", "Vendredi"], ["sam", "Samedi"], ["dim", "Dimanche"]];

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|facebot|preview|headless|lighthouse|pingdom|uptime|curl|wget|python|monitor|whatsapp|telegram|skype|discord|slack/i;

// ---------- styles (un par famille de métiers) ----------
// Polices : TeX Gyre (licence GUST, libre), déjà servies sous /exemples/fonts/.
export const THEMES = {
  atelier: {
    nom: "Atelier", pour: "Garage, mécanique, pneus, carrosserie, machinerie",
    titre: "heros-cn-gras", texte: "heros", texteGras: "heros-gras",
    vars: "--bg:#E9EAEC;--fg:#14171B;--muted:#4F5761;--line:#C9CDD2;--card:#fff;--acc:#F2C230;--acc-ink:#14171B;--acc2:#1D3E8F;--hd-bg:#fff;--hd-fg:#14171B;--btn-r:2px;--img-r:2px;--bar-bg:#fff",
  },
  salon: {
    nom: "Salon", pour: "Coiffure, barbier, esthétique, ongles, massothérapie",
    titre: "pagella", titreItal: "pagella-italique", texte: "heros", texteGras: "heros-gras", titrePoids: 400,
    vars: "--bg:#F7F1F3;--fg:#2A1622;--muted:#6A5260;--line:#E2D2D9;--card:#fff;--acc:#5B2245;--acc-ink:#fff;--acc2:#B9855A;--hd-bg:#F7F1F3;--hd-fg:#2A1622;--btn-r:999px;--img-r:0;--bar-bg:#F7F1F3",
  },
  bistro: {
    nom: "Bistro", pour: "Restaurant, café, boulangerie, bar, traiteur",
    titre: "bistro-titre", titreItal: "bistro-titre-italique", texte: "bistro-texte", texteGras: "bistro-texte-gras",
    vars: "--bg:#F3F4EE;--fg:#18241F;--muted:#516058;--line:#D3D8CD;--card:#fff;--acc:#1F4A3A;--acc-ink:#fff;--acc2:#A88433;--hd-bg:#1F4A3A;--hd-fg:#fff;--btn-r:0;--img-r:0;--bar-bg:#F3F4EE",
  },
  boutique: {
    nom: "Boutique", pour: "Commerce de détail, fleuriste, librairie, mode, cadeaux",
    titre: "adventor-gras", texte: "adventor", texteGras: "adventor-gras",
    vars: "--bg:#EEF0F2;--fg:#1B2230;--muted:#56606D;--line:#D2D7DE;--card:#fff;--acc:#28477F;--acc-ink:#fff;--acc2:#9DB8A6;--hd-bg:#EEF0F2;--hd-fg:#1B2230;--btn-r:4px;--img-r:4px;--bar-bg:#EEF0F2",
  },
  chantier: {
    nom: "Chantier", pour: "Construction, rénovation, plomberie, électricité, toiture, paysagement",
    titre: "heros-gras", texte: "heros", texteGras: "heros-gras",
    vars: "--bg:#F1F2F3;--fg:#1E252E;--muted:#56616E;--line:#D2D7DD;--card:#fff;--acc:#C63E0E;--acc-ink:#fff;--acc2:#232B35;--hd-bg:#fff;--hd-fg:#1E252E;--btn-r:0;--img-r:0;--bar-bg:#fff",
  },
  cabinet: {
    nom: "Cabinet", pour: "Clinique, comptable, notaire, assurance, immobilier, services",
    titre: "pagella-gras", texte: "heros", texteGras: "heros-gras",
    vars: "--bg:#FFFFFF;--fg:#10233A;--muted:#536274;--line:#DCE4EA;--card:#F4F8F8;--acc:#0F5257;--acc-ink:#fff;--acc2:#7FB2AE;--hd-bg:#fff;--hd-fg:#10233A;--btn-r:6px;--img-r:10px;--bar-bg:#fff",
  },
};
// Devine un style à partir du métier écrit dans le formulaire.
export function themePour(metier) {
  const m = String(metier || "").toLowerCase();
  if (/garage|m[ée]cani|pneu|carross|auto|moto|machin|remorqu|d[ée]bosse/.test(m)) return "atelier";
  if (/coiff|barbi|esth[ée]ti|ongle|beaut|massoth|spa|cil|tatou/.test(m)) return "salon";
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
const okHeure = (t) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(String(t || ""));
const okUrl = (u) => /^https:\/\/[^\s"'<>]+$/i.test(String(u || ""));
function itineraire(d) {
  const q = [d.adresse, d.ville, d.codepostal].filter(Boolean).join(", ");
  return q ? "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(q + ", QC") : "";
}
const img = (k, w) => "/img/" + k.split("/").map(encodeURIComponent).join("/") + "?w=" + w;
const srcset = (k) => `${img(k, 480)} 480w, ${img(k, 960)} 960w, ${img(k, 1600)} 1600w`;
export const estExemple = (k) => !String(k).startsWith("sites/");

export function lireData(row) {
  let d = {};
  try { d = JSON.parse(row.data || "{}") || {}; } catch {}
  d.services = Array.isArray(d.services) ? d.services : [];
  d.photos = Array.isArray(d.photos) ? d.photos : [];
  d.horaire = d.horaire && typeof d.horaire === "object" ? d.horaire : {};
  return d;
}

// ---------- rendu d'un site ----------
export function renderSite(row, { mode = "apercu", origine = ORIGINE } = {}) {
  const d = lireData(row);
  const t = THEMES[row.theme] || THEMES.cabinet;
  const nom = row.nom;
  const ville = d.ville || "Rimouski";
  const tel = telHref(d.telephone);
  const iti = itineraire(d);
  const photos = d.photos.filter(Boolean);
  const hero = photos[0];
  let gal = photos.slice(1, 10);
  if (gal.length === 7) gal = gal.slice(0, 6);
  const exemples = photos.some(estExemple);
  const apercu = mode === "apercu";
  const desc = d.accroche || `${d.metier || "Commerce"} à ${ville}.`;
  const sousTitre = [d.metier, ville].filter(Boolean).join(" à ");
  const ouvertsJours = JOURS.filter(([k]) => d.horaire[k]);

  const font = (fam, file, poids, style = "normal") => file ? `@font-face{font-family:${fam};src:url(/exemples/fonts/${file}.woff) format("woff");font-weight:${poids};font-style:${style};font-display:swap}` : "";
  const fonts = font("T", t.titre, t.titrePoids || 700) + font("TI", t.titreItal, t.titrePoids || 700, "italic") + font("B", t.texte, 400) + font("B", t.texteGras, 700);

  const logo = row.theme === "atelier"
    ? `<span class="plaque"><b>${esc(nom)}</b><small>${esc(ville)}</small></span>`
    : `<span class="nom">${esc(nom)}</span>`;

  const boutons = (cls = "") => `${tel ? `<a class="btn${cls}" href="${tel}">Appeler</a>` : ""}${iti ? `<a class="btn ghost${cls}" href="${esc(iti)}" target="_blank" rel="noopener">Itinéraire</a>` : ""}`;

  const services = d.services.length ? `<section class="sec svc" id="services" aria-labelledby="h-svc"><div class="w">
<h2 id="h-svc">${row.theme === "bistro" ? "Au menu" : "Nos services"}</h2>
<ul class="svc-list">${d.services.map((s) => `<li><b>${esc(s.n)}</b>${s.p ? `<i>${esc(s.p)}</i>` : ""}${s.d ? `<span>${esc(s.d)}</span>` : ""}</li>`).join("")}</ul>
${d.servicesNote ? `<p class="note">${esc(d.servicesNote)}</p>` : ""}</div></section>` : "";

  const about = d.apropos ? `<section class="sec about" aria-labelledby="h-about"><div class="w"><h2 id="h-about">${esc(d.aproposTitre || "À propos")}</h2>${d.apropos.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("")}</div></section>` : "";

  const galerie = gal.length ? `<section class="sec gal" aria-labelledby="h-gal"><div class="w"><h2 id="h-gal">En photos</h2>
<div class="gal-grid n${gal.length}${gal.length % 2 ? " impair" : ""}">${gal.map((k) => `<figure><img src="${img(k, 960)}" srcset="${srcset(k)}" sizes="(max-width:760px) 50vw, 33vw" alt="" loading="lazy" decoding="async"></figure>`).join("")}</div></div></section>` : "";

  const horaire = ouvertsJours.length || d.horaireNote ? `<div class="hours"><h2 id="horaire">Horaire</h2>
<table>${JOURS.map(([k, l]) => { const h = d.horaire[k]; return `<tr data-j="${k}"><td>${l}</td><td>${h ? `${heure(h[0])} à ${heure(h[1])}` : "Fermé"}</td></tr>`; }).join("")}</table>
${d.horaireNote ? `<p class="note">${esc(d.horaireNote)}</p>` : ""}</div>` : "";

  const adresse = [d.adresse, [ville, d.codepostal].filter(Boolean).join(" ")].filter(Boolean);
  const carte = d.lat && d.lon ? (() => {
    const lat = +d.lat, lon = +d.lon;
    const bbox = [lon - 0.0065, lat - 0.0032, lon + 0.0065, lat + 0.0032].map((n) => n.toFixed(5)).join(",");
    return `<div class="map"><iframe title="Carte : ${esc(nom)}" loading="lazy" src="https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&amp;layer=mapnik&amp;marker=${lat.toFixed(5)},${lon.toFixed(5)}"></iframe></div>`;
  })() : "";
  const joindre = `<div class="contact"><h2 id="joindre">Nous joindre</h2>
${adresse.length ? `<address>${adresse.map(esc).join("<br>")}</address>` : ""}
${d.telephone ? `<p class="big"><a href="${tel}">${esc(d.telephone)}</a></p>` : ""}
${d.courriel ? `<p>${esc(d.courriel)}</p>` : ""}
${okUrl(d.facebook) || okUrl(d.instagram) ? `<p class="soc">${okUrl(d.facebook) ? `<a href="${esc(d.facebook)}" target="_blank" rel="noopener">Facebook</a>` : ""}${okUrl(d.instagram) ? `<a href="${esc(d.instagram)}" target="_blank" rel="noopener">Instagram</a>` : ""}</p>` : ""}
${d.rbq ? `<p class="rbq">Licence RBQ ${esc(d.rbq)}</p>` : ""}
${iti ? `<p><a class="btn ghost" href="${esc(iti)}" target="_blank" rel="noopener">Itinéraire dans Google Maps</a></p>` : ""}
${carte}</div>`;

  const bandeau = apercu ? `<div class="apercu" role="note"><div class="w"><p><strong>Aperçu préparé par Studio Atlas Rimouski pour ${esc(nom)}.</strong> Ce n'est pas un site officiel.${exemples ? " Les photos sont des exemples générés par IA." : ""}</p><a href="${origine}/contact.html?apercu=${encodeURIComponent(row.slug)}&amp;entreprise=${encodeURIComponent(nom)}#contact">Je veux ce site</a></div></div>` : "";
  const finApercu = apercu ? `<section class="fin"><div class="w"><h2>Ce site peut être le vôtre cette semaine.</h2>
<p>30 $ par mois, tout compris : hébergement, sécurité, Google et vos changements par texto en moins de 48 heures. On change les textes, les photos ou les couleurs gratuitement avant la mise en ligne. Vous n'avez rien à payer tant que vous n'avez pas dit oui.</p>
<p><a class="btn" href="${origine}/contact.html?apercu=${encodeURIComponent(row.slug)}&amp;entreprise=${encodeURIComponent(nom)}#contact">Je veux ce site</a> <a class="btn ghost" href="${origine}/forfaits.html">Voir les prix</a></p>
<p class="petit">Pas intéressé ? Aucun souci : répondez « Non merci » à notre message et on efface cet aperçu.</p></div></section>` : "";

  const credit = d.mention !== false ? `<a href="${origine}/" rel="noopener">Site par Studio Atlas Rimouski</a>` : "";
  const jsonld = !apercu ? `<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org", "@type": "LocalBusiness", name: nom, description: d.accroche || undefined,
    url: row.domaine ? "https://" + row.domaine + "/" : undefined, telephone: d.telephone || undefined, email: d.courriel || undefined,
    image: hero && !estExemple(hero) && row.domaine ? "https://" + row.domaine + img(hero, 1600) : undefined,
    address: d.adresse ? { "@type": "PostalAddress", streetAddress: d.adresse, addressLocality: ville, postalCode: d.codepostal || undefined, addressRegion: "QC", addressCountry: "CA" } : undefined,
    geo: d.lat && d.lon ? { "@type": "GeoCoordinates", latitude: +d.lat, longitude: +d.lon } : undefined,
    openingHoursSpecification: ouvertsJours.map(([k]) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: { lun: "Monday", mar: "Tuesday", mer: "Wednesday", jeu: "Thursday", ven: "Friday", sam: "Saturday", dim: "Sunday" }[k], opens: d.horaire[k][0], closes: d.horaire[k][1] })),
    sameAs: [d.facebook, d.instagram].filter(okUrl),
  }).replace(/</g, "\\u003c")}</script>` : "";

  const heures = Object.fromEntries(ouvertsJours.map(([k]) => [k, d.horaire[k]]));
  const beacon = apercu ? `setTimeout(function(){try{var b=JSON.stringify({w:innerWidth});if(!(navigator.sendBeacon&&navigator.sendBeacon('/apercu/${encodeURIComponent(row.slug)}/v',b)))fetch('/apercu/${encodeURIComponent(row.slug)}/v',{method:'POST',body:b,keepalive:true})}catch(e){}},1500);` : "";

  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(nom)}${sousTitre ? " | " + esc(sousTitre) : ""}</title>
<meta name="description" content="${esc(desc)}">
${apercu ? '<meta name="robots" content="noindex,nofollow">' : row.domaine ? `<link rel="canonical" href="https://${esc(row.domaine)}/">` : ""}
<meta property="og:title" content="${esc(nom)}"><meta property="og:description" content="${esc(desc)}">${hero ? `<meta property="og:image" content="${origine}${img(hero, 1600)}">` : ""}
<meta name="theme-color" content="${/--hd-bg:([^;]+)/.exec(t.vars)[1]}">
<link rel="preload" href="/exemples/fonts/${t.titre}.woff" as="font" type="font/woff" crossorigin>
<style>${fonts}:root{${t.vars}}${CSS}${THEME_CSS[row.theme] || ""}</style>${jsonld}</head>
<body class="t-${esc(row.theme)}">${bandeau}
<header class="hd"><div class="w"><a class="logo" href="#haut" aria-label="${esc(nom)}, haut de la page">${logo}</a>
<nav aria-label="Sections">${d.services.length ? `<a href="#services">${row.theme === "bistro" ? "Menu" : "Services"}</a>` : ""}${horaire ? '<a href="#horaire">Horaire</a>' : ""}<a href="#joindre">Nous joindre</a></nav>
${tel ? `<a class="btn sm" href="${tel}">Appeler</a>` : ""}</div></header>
${row.theme === "chantier" && d.rbq ? `<div class="rbq-bar"><div class="w">Licence RBQ ${esc(d.rbq)}${d.telephone ? ` <a href="${tel}">${esc(d.telephone)}</a>` : ""}</div></div>` : ""}
<main id="haut">
<section class="hero${hero ? "" : " sans-photo"}"><div class="w">
<div class="hero-txt"><h1>${esc(nom)}</h1>${sousTitre ? `<p class="sous">${esc(sousTitre)}</p>` : ""}${d.accroche ? `<p class="lead">${esc(d.accroche)}</p>` : ""}
<p class="etat" data-etat hidden><i></i><span></span></p><div class="acts">${boutons()}</div></div>
${hero ? `<figure class="hero-img"><img src="${img(hero, 960)}" srcset="${srcset(hero)}" sizes="(max-width:860px) 100vw, 50vw" alt="" fetchpriority="high"></figure>` : ""}
</div></section>
${about}${services}${galerie}
<section class="sec info" aria-label="Horaire et coordonnées"><div class="w">${horaire}${joindre}</div></section>
${finApercu}</main>
<footer><div class="w"><p><strong>${esc(nom)}</strong>${adresse.length ? "<br>" + adresse.map(esc).join(", ") : ""}${d.telephone ? `<br><a href="${tel}">${esc(d.telephone)}</a>` : ""}</p><p>${!apercu && exemples ? "Certaines photos sont des illustrations.<br>" : ""}${credit}</p></div></footer>
${tel || iti ? `<div class="bar">${boutons(" full")}</div>` : ""}
<script>(function(){var H=${JSON.stringify(heures)};var J=['dim','lun','mar','mer','jeu','ven','sam'],N={dim:'dimanche',lun:'lundi',mar:'mardi',mer:'mercredi',jeu:'jeudi',ven:'vendredi',sam:'samedi'};
function mn(t){var a=t.split(':');return +a[0]*60+(+a[1]);}function f(t){var a=t.split(':'),h=+a[0],m=+a[1];return h+' h'+(m?' '+(m<10?'0':'')+m:'');}
try{var p={};new Intl.DateTimeFormat('en-CA',{timeZone:'${TZ}',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date()).forEach(function(x){p[x.type]=x.value});
var di={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6}[p.weekday],m=(+p.hour%24)*60+(+p.minute),k=J[di];
var tr=document.querySelector('tr[data-j="'+k+'"]');if(tr)tr.className='auj';
var el=document.querySelector('[data-etat]'),r=H[k],txt='',o=false;
if(el&&Object.keys(H).length){if(r&&m>=mn(r[0])&&m<(mn(r[1])||1440)){o=true;txt='Ouvert maintenant, jusqu’à '+f(r[1]);}
else{for(var i=0;i<8;i++){var dd=J[(di+i)%7],rr=H[dd];if(!rr)continue;if(i===0&&m>=mn(rr[0]))continue;txt='Fermé en ce moment. Ouvre '+(i===0?'aujourd’hui':i===1?'demain':N[dd])+' à '+f(rr[0])+'.';break;}}
if(txt){el.querySelector('span').textContent=txt;if(o)el.className='etat ouvert';el.hidden=false;}}}catch(e){}
${beacon}})();</script>
</body></html>`;
}

const CSS = `*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}@media(prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}
body{margin:0;background:var(--bg);color:var(--fg);font:400 17px/1.6 B,system-ui,sans-serif;overflow-wrap:break-word}
.w{width:min(1120px,calc(100% - 40px));margin-inline:auto}
h1,h2{font-family:T,Georgia,serif;font-weight:700;line-height:1.05;margin:0;hyphens:manual;text-wrap:balance}
h1{font-size:clamp(42px,7.4vw,88px);letter-spacing:-.02em}h2{font-size:clamp(30px,4vw,46px);letter-spacing:-.01em;margin-bottom:28px}
a{color:inherit}p{margin:0}
:focus-visible{outline:3px solid var(--acc2);outline-offset:3px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:50px;padding:0 24px;border-radius:var(--btn-r);font:700 16px/1.1 B,system-ui,sans-serif;text-decoration:none;border:2px solid var(--acc);background:var(--acc);color:var(--acc-ink);text-align:center}
.btn.ghost{background:transparent;color:inherit;border-color:currentColor}.btn.sm{min-height:42px;padding:0 18px;font-size:15px}
.hd{position:sticky;top:0;z-index:20;background:var(--hd-bg);color:var(--hd-fg);border-bottom:1px solid var(--line)}
.hd .w{display:flex;align-items:center;gap:24px;min-height:72px}.logo{text-decoration:none;min-width:0}
.logo .nom{font-family:T,Georgia,serif;font-weight:700;font-size:clamp(19px,2.4vw,25px);line-height:1.1;display:block}
.hd nav{margin-left:auto;display:flex;gap:26px}.hd nav a{text-decoration:none;font-weight:700;font-size:15px}.hd nav a:hover{text-decoration:underline;text-underline-offset:5px}
@media(max-width:760px){.hd nav{display:none}.hd .btn{margin-left:auto}}
.hero{padding:clamp(28px,6vw,80px) 0 clamp(40px,7vw,96px)}
.hero .w{display:grid;grid-template-columns:1.05fr .95fr;gap:clamp(24px,5vw,72px);align-items:center}
.hero.sans-photo .w{grid-template-columns:1fr}.hero.sans-photo h1{font-size:clamp(48px,9vw,120px)}
.sous{margin-top:14px;font-weight:700;color:var(--muted)}.lead{font-size:clamp(19px,2.1vw,23px);line-height:1.45;max-width:30em;margin-top:18px}
.etat{display:flex;align-items:center;gap:10px;margin-top:22px;font-weight:700}.etat[hidden]{display:none}
.etat i{width:11px;height:11px;border-radius:50%;background:#98A1AB;flex:none}.etat.ouvert i{background:#1E9E57;box-shadow:0 0 0 4px rgba(30,158,87,.18)}
.acts{display:flex;flex-wrap:wrap;gap:12px;margin-top:26px}
.hero-img{margin:0;aspect-ratio:5/4;overflow:hidden;border-radius:var(--img-r);background:var(--line)}
.hero-img img,.gal-grid img{width:100%;height:100%;object-fit:cover;display:block}
@media(max-width:860px){.hero .w{grid-template-columns:1fr}.hero-img{order:-1;aspect-ratio:16/11}}
.sec{padding:clamp(52px,8vw,100px) 0;border-top:1px solid var(--line)}
.about p{font-size:clamp(19px,2vw,23px);line-height:1.5;max-width:36em}.about p+p{margin-top:16px}
.svc-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 56px}
.svc-list li{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 16px;padding:18px 0;border-bottom:1px solid var(--line)}
.svc-list b{font-size:19px;line-height:1.3;flex:1 1 auto}.svc-list i{font-style:normal;font-weight:700;white-space:nowrap;margin-left:auto}
.svc-list span{flex-basis:100%;color:var(--muted);font-size:16px;line-height:1.45}
@media(max-width:760px){.svc-list{grid-template-columns:1fr}}
.note{margin-top:20px;color:var(--muted)}
.gal-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.gal-grid figure{margin:0;aspect-ratio:4/3;overflow:hidden;border-radius:var(--img-r);background:var(--line)}
.gal-grid.n1{grid-template-columns:1fr}.gal-grid.n1 figure{aspect-ratio:21/9}.gal-grid.n2,.gal-grid.n4{grid-template-columns:1fr 1fr}
@media(max-width:760px){.gal-grid{grid-template-columns:1fr 1fr;gap:8px}.gal-grid.impair figure:first-child{grid-column:1/-1;aspect-ratio:16/10}}
.info .w{display:grid;grid-template-columns:1fr 1fr;gap:clamp(40px,6vw,88px);align-items:start}@media(max-width:860px){.info .w{grid-template-columns:1fr}}
.hours table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:18px}
.hours td{padding:12px 0;border-bottom:1px solid var(--line)}.hours td+td{text-align:right}
.hours tr.auj td{font-weight:700}.hours tr.auj td:first-child::after{content:" (aujourd’hui)";font-weight:400;color:var(--muted)}
address{font-style:normal;font-size:20px;line-height:1.5}.contact p{margin-top:12px}.contact .big{font-size:24px;font-weight:700}.contact .big a{text-decoration:none}
.soc{display:flex;gap:20px;font-weight:700}.rbq{color:var(--muted)}
.map{margin-top:26px;aspect-ratio:16/10;border:1px solid var(--line);border-radius:var(--img-r);overflow:hidden;background:var(--line)}.map iframe{width:100%;height:100%;border:0;display:block}
footer{padding:44px 0 48px;border-top:1px solid var(--line);font-size:15px;color:var(--muted)}footer .w{display:flex;flex-wrap:wrap;gap:16px 40px;justify-content:space-between}footer strong{color:var(--fg)}
.bar{position:fixed;left:0;right:0;bottom:0;z-index:30;display:none;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:var(--bar-bg);border-top:1px solid var(--line)}
.bar .btn{flex:1;min-height:48px;padding:0 10px}
@media(max-width:760px){.bar{display:flex}footer{padding-bottom:110px}}
.apercu{background:#0B1B33;color:#E8F2F8;font:400 14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
.apercu .w{display:flex;flex-wrap:wrap;align-items:center;gap:10px 20px;padding:11px 0}.apercu p{flex:1 1 420px}.apercu strong{color:#fff}
.apercu a{background:#A9D9EC;color:#0B1B33;padding:9px 16px;border-radius:999px;text-decoration:none;font-weight:700;white-space:nowrap}
.fin{background:#0B1B33;color:#E8F2F8;padding:clamp(52px,8vw,96px) 0;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
.fin h2{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;font-weight:800;color:#fff;letter-spacing:-.02em;max-width:18em}
.fin p{max-width:40em;font-size:18px}.fin p+p{margin-top:22px}.fin .btn{background:#A9D9EC;border-color:#A9D9EC;color:#0B1B33;border-radius:999px;margin:0 8px 8px 0;font-family:inherit}
.fin .btn.ghost{background:transparent;color:#fff;border-color:#fff}.fin .petit{font-size:14px;color:#A9C4D6}`;

const THEME_CSS = {
  atelier: `.hd{border-bottom:4px solid var(--acc2)}
.plaque{display:inline-flex;flex-direction:column;align-items:center;border:3px solid var(--acc2);border-radius:9px;padding:5px 14px 4px;background:#fff;color:var(--acc2);line-height:1;max-width:62vw}
.plaque b{font-family:T,sans-serif;font-size:clamp(17px,2.2vw,23px);text-transform:uppercase;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.plaque small{font-size:10px;font-weight:700;letter-spacing:.06em;margin-top:3px}
h1{text-transform:uppercase;letter-spacing:0;font-size:clamp(46px,8vw,100px);line-height:.95}h2{text-transform:uppercase;letter-spacing:.01em}
.hero-img{border:8px solid #fff}.svc-list b{font-family:T,sans-serif;text-transform:uppercase;font-size:21px;letter-spacing:.01em}
.svc-list li{border-bottom:2px solid var(--line)}.hours tr.auj td{color:var(--acc2)}.etat.ouvert{color:#14171B}`,
  salon: `h1,h2{font-weight:400}h1{letter-spacing:-.025em}.logo .nom{font-family:TI,T,serif;font-weight:400;font-size:clamp(22px,2.6vw,28px)}
.hero-img{border-radius:999px 999px 0 0;aspect-ratio:4/5}@media(max-width:860px){.hero-img{aspect-ratio:1;max-width:340px}}.hero.sans-photo h1{font-size:clamp(52px,10vw,128px)}
.svc-list i{font-family:T,serif;font-size:20px;font-weight:400;color:var(--acc)}.svc-list b{font-weight:700}
.gal-grid figure{aspect-ratio:3/4}.lead{font-family:TI,T,serif;font-size:clamp(21px,2.3vw,26px)}`,
  bistro: `.hd{border-bottom:0}.hd::after{content:"";display:block;height:16px;background:repeating-linear-gradient(90deg,var(--acc) 0 30px,#F3F4EE 30px 60px);-webkit-mask:radial-gradient(15px at 15px 0,#000 98%,transparent) 0 0/30px 16px repeat-x;mask:radial-gradient(15px at 15px 0,#000 98%,transparent) 0 0/30px 16px repeat-x;position:absolute;left:0;right:0;top:100%}
.hd .btn{background:var(--acc2);border-color:var(--acc2);color:#fff}.logo .nom{font-size:clamp(21px,2.6vw,28px)}
.hero{padding-top:clamp(48px,7vw,96px)}h2{font-family:TI,T,serif}
.svc-list{grid-template-columns:1fr;max-width:820px}
.svc-list li::after{content:"";order:2;flex:1 1 40px;border-bottom:2px dotted var(--muted);transform:translateY(-6px);min-width:24px}
.svc-list b{flex:0 1 auto;order:1;font-family:T,serif}.svc-list i{order:3;margin-left:0;color:var(--acc);font-size:19px}.svc-list span{order:4}.svc-list li{border-bottom:0;padding:14px 0}
.hours tr.auj td{color:var(--acc)}.btn.ghost{border-width:2px}`,
  boutique: `.logo .nom{text-transform:lowercase;letter-spacing:-.03em;font-size:clamp(22px,2.6vw,28px)}
h1{letter-spacing:-.035em}.hero .w{grid-template-columns:1fr}.hero-img{order:-1;aspect-ratio:21/9}
.hero:not(.sans-photo) .hero-txt{background:var(--bg);position:relative;margin-top:clamp(-150px,-10vw,-60px);max-width:760px;padding:clamp(20px,3vw,36px) clamp(20px,3vw,40px) 0 0}
@media(max-width:860px){.hero-img{aspect-ratio:4/3}.hero:not(.sans-photo) .hero-txt{margin-top:-48px;padding:20px 20px 0 0}}
.gal-grid figure{aspect-ratio:1}.svc-list i{color:var(--acc)}`,
  chantier: `.hd{border-bottom:0}.logo .nom{display:flex;align-items:center;gap:12px}.logo .nom::before{content:"";width:16px;height:16px;background:var(--acc);flex:none}
.rbq-bar{background:var(--acc2);color:#E3E7EC;font-size:14px;font-weight:700}.rbq-bar .w{display:flex;justify-content:space-between;gap:16px;padding:9px 0}.rbq-bar a{color:#fff}
.hero{background:var(--acc2);color:#fff}.hero .sous{color:#AEB8C4}.hero .btn.ghost{color:#fff}.hero-img{border-radius:0}
.etat i{background:#7C8794}.svc-list{gap:12px 24px}.svc-list li{background:#fff;border:0;border-left:5px solid var(--acc);padding:18px 20px}
h2{letter-spacing:-.015em}.hours tr.auj td{color:var(--acc)}`,
  cabinet: `.hero{background:linear-gradient(var(--card),var(--card)) 0 0/100% 78% no-repeat}.hero-img{box-shadow:0 1px 0 var(--line)}
.svc-list li{border-bottom:1px solid var(--line)}.svc-list i{color:var(--acc)}.hours tr.auj td{color:var(--acc)}.logo .nom{letter-spacing:-.01em}`,
};

// ---------- pages publiques ----------
const PUBLIC_HEADERS = {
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
  const m = url.pathname.match(/^\/apercu\/([a-z0-9-]{3,60})(\/v)?\/?$/);
  if (!m || !env.DB) return null;
  const row = await env.DB.prepare("SELECT * FROM sites WHERE slug = ? AND statut != 'archive'").bind(m[1]).first();
  if (m[2]) {
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const corps = (await request.text().catch(() => "")).slice(0, 500);
    if (row) ctx.waitUntil(compterOuverture(request, env, row, corps));
    return new Response(null, { status: 204 });
  }
  if (!row) return new Response(PAGE_INTROUVABLE, { status: 404, headers: { ...PUBLIC_HEADERS, "cache-control": "no-store", "x-robots-tag": "noindex" } });
  return new Response(renderSite(row, { mode: "apercu", origine: url.origin }), { headers: { ...PUBLIC_HEADERS, "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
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
  if (url.pathname === "/robots.txt") return new Response(`User-agent: *\nAllow: /\nSitemap: https://${nu}/sitemap.xml\n`, { headers: { "content-type": "text/plain; charset=utf-8" } });
  if (url.pathname === "/sitemap.xml") return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://${nu}/</loc><lastmod>${new Date(row.modifie).toISOString().slice(0, 10)}</lastmod></url></urlset>`, { headers: { "content-type": "application/xml; charset=utf-8" } });
  if (url.pathname === "/favicon.ico") return new Response(null, { status: 404, headers: { "cache-control": "public, max-age=86400" } });
  if (url.pathname !== "/" && url.pathname !== "/index.html") return Response.redirect("https://" + nu + "/", 302);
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

async function geocoder(d) {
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

function formulaire(row, d, { msg = "" } = {}) {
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
<form method="post" action="${action}" class="sf">
<section class="card"><h2>Le commerce</h2>
<div class="fgrid"><label>Nom du commerce<input name="nom" required maxlength="80" value="${esc(row?.nom || "")}"></label>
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
<section class="card"><h2>Suivi et publication</h2><div class="fgrid">
<label>Étape de vente<select name="etape">${ETAPES.map(([k, l]) => `<option value="${k}"${(d.etape || "envoyer") === k ? " selected" : ""}>${l}</option>`).join("")}</select></label>
<label>Relancer le<input type="date" name="relance" value="${v("relance")}"></label>
<label>Statut du site<select name="statut">${STATUTS.map(([k, l]) => `<option value="${k}"${(row?.statut || "apercu") === k ? " selected" : ""}>${l}</option>`).join("")}</select></label>
<label>Domaine (seulement quand le site est en ligne)<input name="domaine" maxlength="100" value="${esc(row?.domaine || "")}" placeholder="garagedupont.ca"></label>
<label class="chk" style="align-self:end"><input type="checkbox" name="mention"${d.mention === false ? "" : " checked"}> Mention « Site par Studio Atlas » en bas de page</label></div>
<label style="margin-top:12px">Notes privées (jamais affichées)<textarea name="notes" rows="3" maxlength="2000" placeholder="Qui vous avez rencontré, ce qu'il a dit, le forfait qui l'intéresse…">${esc(row?.notes || "")}</textarea></label></section>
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
    if(/garage|m[ée]cani|pneu|carross|auto|moto|machin|remorqu/.test(v))r='atelier';else if(/coiff|barbi|esth[ée]ti|ongle|beaut|massoth|spa|cil|tatou/.test(v))r='salon';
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

async function listePage(env) {
  const rows = (await env.DB.prepare("SELECT id, slug, nom, theme, statut, domaine, data, vues, derniere_vue, modifie FROM sites ORDER BY CASE statut WHEN 'enligne' THEN 0 WHEN 'apercu' THEN 1 ELSE 2 END, COALESCE(derniere_vue, 0) DESC, modifie DESC").all()).results || [];
  const now = Date.now();
  const aujourdhui = new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const etapes = Object.fromEntries(ETAPES);
  const enligne = rows.filter((r) => r.statut === "enligne").length, apercus = rows.filter((r) => r.statut === "apercu").length;
  const chauds = rows.filter((r) => r.statut === "apercu" && r.derniere_vue && now - r.derniere_vue < 72 * 3600e3);
  const ligne = (r) => {
    const d = lireData(r);
    const chaud = r.statut === "apercu" && r.derniere_vue && now - r.derniere_vue < 72 * 3600e3;
    const relancer = d.relance && d.relance <= aujourdhui && r.statut === "apercu";
    return `<tr><td><a href="/admin/sites/${r.id}"><strong>${esc(r.nom)}</strong></a><br><span class="muted">${esc(d.metier || THEMES[r.theme]?.nom || "")}</span></td>
<td>${r.statut === "enligne" ? `<span class="tag ok">En ligne</span>${r.domaine ? `<br><span class="muted">${esc(r.domaine)}</span>` : ""}` : r.statut === "archive" ? '<span class="tag gris">Archivé</span>' : `<span class="tag">${esc(etapes[d.etape] || "À envoyer")}</span>`}${relancer ? '<br><span class="tag hot">Relancer</span>' : ""}</td>
<td>${r.vues ? `${chaud ? '<span class="tag hot">Vient de l\'ouvrir</span><br>' : ""}${r.vues} fois<br><span class="muted">${ilYa(r.derniere_vue)}</span>` : '<span class="muted">Jamais</span>'}</td>
<td style="white-space:nowrap"><a class="btn sm" href="/admin/sites/${r.id}">Ouvrir</a> <a class="btn sm" style="background:#E9F2F7;color:#0B1B33" href="${r.statut === "enligne" && r.domaine ? "https://" + esc(r.domaine) : "/apercu/" + esc(r.slug)}" target="_blank" rel="noopener">Voir</a></td></tr>`;
  };
  return `${ADMIN_CSS}<div class="hd"><h1>Sites</h1><span class="sub">${apercus} aperçu${apercus > 1 ? "s" : ""}, ${enligne} en ligne</span><a class="btn" href="/admin/sites/nouveau" style="margin-left:auto">Créer un aperçu</a></div>
${chauds.length ? `<section class="card" style="border-color:#F3B59B"><h2>À appeler aujourd'hui</h2><p style="margin:0">${chauds.map((r) => `<a href="/admin/sites/${r.id}"><strong>${esc(r.nom)}</strong></a> a ouvert son aperçu ${ilYa(r.derniere_vue)}`).join("<br>")}.</p></section>` : ""}
<section class="card">${rows.length ? `<table class="sites-t"><tr><th>Commerce</th><th>Étape</th><th>Ouvert par le commerce</th><th></th></tr>${rows.map(ligne).join("")}</table>` : `<p class="empty">Aucun site pour l'instant. Créez un premier aperçu : nom, horaire, services, quelques photos. Le lien privé est prêt tout de suite.</p>`}</section>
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
  if (!(p === "/admin/sites" || p.startsWith("/admin/sites/"))) return null;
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
    if ((m = p.match(/^\/admin\/sites\/(\d+)(?:\/(photos|photos\/biblio|photos\/premier|photos\/retirer|supprimer))?$/))) {
      const id = +m[1];
      const row = await DB.prepare("SELECT * FROM sites WHERE id = ?").bind(id).first();
      if (!row) return redirect("/admin/sites");
      const d = lireData(row);
      const save = (data, extra = "", binds = []) => DB.prepare(`UPDATE sites SET data = ?, modifie = ?${extra} WHERE id = ?`).bind(JSON.stringify(data), now, ...binds, id).run();
      if (!m[2]) {
        const fd = await request.formData();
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
        await save(nd, ", nom = ?, theme = ?, statut = ?, domaine = ?, notes = ?", [nom, theme, statut, domaine, String(fd.get("notes") || "").slice(0, 2000)]);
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
        await save(d);
        return redirect(`/admin/sites/${id}?ok=photos&n=${ajout}&r=${refus}#photos`);
      }
      if (m[2] === "photos/biblio") {
        const fd = await request.formData();
        const valides = new Set(PHOTOS.map((x) => x.k));
        for (const k of fd.getAll("k").map(String)) if (valides.has(k) && !d.photos.includes(k) && d.photos.length < 10) d.photos.push(k);
        await save(d);
        return redirect(`/admin/sites/${id}?ok=photos#photos`);
      }
      if (m[2] === "photos/premier" || m[2] === "photos/retirer") {
        const fd = await request.formData();
        const k = String(fd.get("k") || "");
        if (d.photos.includes(k)) {
          d.photos = d.photos.filter((x) => x !== k);
          if (m[2] === "photos/premier") d.photos.unshift(k); else await supprimerPhoto(env, k);
          await save(d);
        }
        return redirect(`/admin/sites/${id}#photos`);
      }
      if (m[2] === "supprimer") {
        for (const k of d.photos) await supprimerPhoto(env, k);
        await DB.batch([DB.prepare("DELETE FROM site_vues WHERE site_id = ?").bind(id), DB.prepare("DELETE FROM sites WHERE id = ?").bind(id)]);
        return redirect("/admin/sites");
      }
    }
    return redirect("/admin/sites");
  }
  const c = await counts(env);
  if (p === "/admin/sites") return page("Sites", "sites", await listePage(env), c);
  if (p === "/admin/sites/nouveau") return page("Créer un aperçu", "sites", formulaire(null, { ville: "Rimouski", mention: true, horaire: {} }), c);
  if ((m = p.match(/^\/admin\/sites\/(\d+)$/))) {
    const row = await DB.prepare("SELECT * FROM sites WHERE id = ?").bind(+m[1]).first();
    if (!row) return redirect("/admin/sites");
    const u = new URL(request.url);
    const ok = u.searchParams.get("ok");
    const msg = ok === "cree" ? "Aperçu créé. Ajoutez maintenant quelques photos, puis copiez le lien." : ok === "photos" ? `Photos enregistrées.${u.searchParams.get("r") > 0 ? ` ${u.searchParams.get("r")} photo(s) refusée(s) : format non reconnu, trop lourde, ou limite de 10 atteinte.` : ""}` : ok ? "Enregistré." : "";
    const vues = (await DB.prepare("SELECT * FROM site_vues WHERE site_id = ? ORDER BY ts DESC LIMIT 50").bind(row.id).all()).results || [];
    const vuesHtml = vues.length ? `<table><tr><th>Quand</th><th>Appareil</th><th>Lieu</th></tr>${vues.map((v) => `<tr><td>${esc(new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }).format(new Date(v.ts)))}</td><td>${esc(v.appareil || "")}</td><td>${esc(v.ville || "")}</td></tr>`).join("")}</table>` : `<p class="empty">Pas encore ouvert. Vos propres visites ne comptent pas.</p>`;
    return page(row.nom, "sites", formulaire(row, lireData(row), { msg }).replace("{{VUES}}", () => vuesHtml), c);
  }
  return redirect("/admin/sites");
}
