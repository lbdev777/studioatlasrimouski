import * as D from "./dossiers.js";
import { portailAdmin } from "./console-portail.js";
import { demandesAdmin, compterTout, demandesApercu, depuisMessage, clientsEnLigne, blocCommerce } from "./console-demandes.js";
import { FORFAITS as LISTE_FORFAITS } from "./forfaits.js";
import { secret } from "./courriel.js";
import { equipeAdmin } from "./equipe.js";
import { sitesAdmin } from "./sites.js";
// Tableau de bord privé de Studio Atlas Rimouski : /admin
// Visites, messages du formulaire et clients. Protégé par le mot de passe ADMIN_PASSWORD (secret Cloudflare).

const TZ = "America/Toronto";
const COOKIE = "atlas_admin";
const SESSION_DAYS = 30;

// ---------- utilitaires ----------
export function jourLocal(ts = Date.now()) {
  return new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ts));
}
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (n) => new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" }).format(n || 0);
const num = (n) => new Intl.NumberFormat("fr-CA").format(n || 0);
const dateHeure = (ts) => new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }).format(new Date(ts));

export async function hmac(key, data) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(data));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function sha(data) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
export function getCookie(request, name) {
  const c = request.headers.get("cookie") || "";
  const m = c.match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)"));
  return m ? m[1] : "";
}
// Le bureau (/employee) est hors du chemin /admin : il reçoit la même session dans un second témoin, limité à son chemin.
// Quand les employés auront leurs propres comptes, c'est ce témoin-là qui portera leur session.
export const COOKIE_BUREAU = "atlas_bureau";
const temoin = (nom, val, chemin, duree) => `${nom}=${val}; Path=${chemin}; Max-Age=${duree}; HttpOnly; Secure; SameSite=Strict`;
export async function isLogged(request, env, nom = COOKIE) {
  if (!env.ADMIN_PASSWORD) return false;
  const v = getCookie(request, nom);
  const [ts, sig] = v.split(".");
  if (!ts || !sig) return false;
  if (Date.now() - Number(ts) > SESSION_DAYS * 864e5) return false;
  return safeEqual(sig, await hmac(secret(env, "CLE_SESSIONS") + ":session", ts));
}
const SECURITY = {
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "strict-transport-security": "max-age=31536000",
  "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
};
const html = (body, status = 200, headers = {}) =>
  new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "same-origin", ...SECURITY, ...headers } });
const redirect = (to, headers = {}) => new Response(null, { status: 303, headers: { location: to, "cache-control": "no-store", ...headers } });

// ---------- gabarit ----------
export const CSS = `
*,*::before,*::after{box-sizing:border-box}
:root{--encre:#0B1B33;--marine:#123A6B;--glacier:#A9D9EC;--givre:#DDF0F7;--brume:#F3F8FA;--gris:#4E5F76;--trait:#D9E4EB;--signal:#C63D24;--vert:#17633A;--ambre:#9A4A00}
html{scroll-padding-top:20px;-webkit-text-size-adjust:100%}body{margin:0;font:400 16px/1.5 Overpass,system-ui,sans-serif;background:#fff;color:var(--encre)}
a{color:var(--marine);text-underline-offset:3px;text-decoration-thickness:1px}h1,h2,h3{font-weight:900;letter-spacing:-.015em;line-height:1.15;margin:0;text-wrap:balance}
:focus-visible{outline:3px solid #2F7FB5;outline-offset:2px}.muted,.empty{color:var(--gris)}.empty{padding:6px 0;margin:0}
/* Ossature : un rail Encre à gauche, la page en blanc. Au cellulaire, le rail devient la barre du bas. */
.layout{display:grid;grid-template-columns:236px minmax(0,1fr);min-height:100vh}
nav.side{position:sticky;top:0;height:100vh;overflow-y:auto;background:var(--encre);color:#fff;padding:20px 12px;display:flex;flex-direction:column;gap:2px}
.brand{display:block;color:#fff;text-decoration:none;font-weight:900;font-size:21px;letter-spacing:-.02em;line-height:1.1;padding:4px 12px 18px}.brand span{display:block;font-weight:400;font-size:14px;letter-spacing:0;color:var(--glacier);margin-top:3px}
nav.side a.l,nav.side button.l{display:flex;align-items:center;gap:12px;width:100%;min-height:44px;padding:3px 12px 0;border:0;border-radius:8px;background:none;color:#D5E6F0;font:700 16px/1.2 Overpass,sans-serif;text-decoration:none;text-align:left;cursor:pointer}
nav.side a.l:hover,nav.side button.l:hover{background:#142A4A;color:#fff}nav.side a.l[aria-current]{background:#fff;color:var(--encre)}nav.side svg{flex:none;width:21px;height:21px;margin-top:-3px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
.badge{margin-left:auto;background:var(--signal);color:#fff;border-radius:7px;font-size:14px;line-height:1;padding:6px 7px 3px;font-weight:700;font-variant-numeric:tabular-nums}
nav.side .reste{display:flex;flex-direction:column;gap:2px;margin-top:14px;padding-top:14px;border-top:1px solid #2A4163}nav.side .l.plus{display:none}
.apps{margin-top:auto;padding-top:18px}.apps summary{cursor:pointer;list-style:none;color:#D5E6F0;font-weight:700;padding:11px 12px 7px;border-radius:8px}.apps summary::-webkit-details-marker{display:none}.apps summary::after{content:"";display:inline-block;width:7px;height:7px;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg);margin:0 0 3px 10px}.apps summary:hover{background:#142A4A}
.apps div a{display:block;padding:8px 12px 5px;border-radius:8px;color:#B9CFDD;font-size:14px;line-height:1.3;text-decoration:none}.apps div a b{display:block;color:#fff;font-size:15px}.apps div a:hover{background:#142A4A}.sortir{color:#B9CFDD;padding:10px 12px 6px;font-size:15px}
main{padding:34px clamp(16px,4vw,56px) 80px;max-width:1200px;width:100%;min-width:0}
/* La barre du haut du bureau, qui partage cet habillage. */
.top{background:var(--encre);color:#fff;display:flex;align-items:center;gap:16px;padding:12px 20px}.top .brand{display:flex;align-items:center;gap:10px;padding:0;font-size:18px}.top .brand span{display:inline;font:inherit;color:#fff;margin:0}.top .right{margin-left:auto;display:flex;gap:18px;font-size:15px}.top a{color:#D5E6F0}
/* Titres, sections : des traits et du blanc, pas des boîtes. */
.hd{display:flex;align-items:baseline;gap:8px 16px;flex-wrap:wrap;margin-bottom:22px}.hd h1{font-size:clamp(28px,3.2vw,38px)}.hd h2{font-size:26px}.hd .sub{color:var(--gris)}.hd .btn{align-self:center}
.card{border-top:1px solid var(--trait);padding:22px 0 26px;overflow-x:auto}.card h2,main>h2{font-size:20px;margin-bottom:12px}.card h3{font-size:16px!important}.card>p:first-of-type{margin-top:0}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:0 44px}
.kpis{display:flex;flex-wrap:wrap;gap:18px 52px;padding:20px 0 22px}.kpi .l{color:var(--gris);font-size:15px}.kpi .v{font-weight:900;font-size:30px;line-height:1.15;font-variant-numeric:tabular-nums}.kpi .s{font-size:15px;color:var(--gris)}
.live{display:inline-flex;align-items:center;gap:9px;font-weight:700}.live i{width:10px;height:10px;border-radius:50%;background:#1D9A53}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:12px 14px 9px 0;border-bottom:1px solid var(--trait);vertical-align:top}th{font-size:14px;color:var(--gris);font-weight:400;padding-top:4px}td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}tr:last-child td{border-bottom:0}
tr.groupe th{font-size:16px;font-weight:900;color:var(--encre);padding-top:26px;border-bottom:2px solid var(--encre)}tr.groupe th span{font-weight:400;color:var(--gris);margin-left:6px}
/* États : une pastille et un mot. */
.tag{display:inline-flex;align-items:baseline;gap:7px;font-size:15px;font-weight:700;color:var(--ambre)}.tag::before{content:"";flex:none;width:9px;height:9px;border-radius:50%;background:currentColor}
.tag.ok{color:var(--vert)}.tag.hot{color:var(--signal)}.tag.gris,.tag.bot,.tag.maybe{color:var(--gris)}.tag.vis,.tag.ret{color:var(--marine)}.tag.new{color:var(--ambre)}.tag.you{color:var(--encre)}.tag.maybe::before{background:none;box-shadow:inset 0 0 0 2px currentColor}
/* Boutons et champs. */
button,.btn{font:700 16px/1.2 Overpass,sans-serif;display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:4px 18px 0;border:1.5px solid var(--marine);border-radius:8px;background:var(--marine);color:#fff;text-decoration:none;cursor:pointer}button:hover,.btn:hover{background:#0B2A52;border-color:#0B2A52}button:disabled{opacity:.45;cursor:default}
.btn.sm{min-height:38px;padding:3px 13px 0;font-size:15px}button.light,.btn.light{background:#fff;color:var(--marine)}button.light:hover,.btn.light:hover{background:var(--givre);border-color:var(--marine)}button.danger{background:#fff;color:#A3271A;border-color:#A3271A}button.danger:hover{background:#A3271A;color:#fff}form.inline{display:inline}
.fgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}label{display:flex;flex-direction:column;gap:5px;font-weight:700;font-size:15px}
input,select,textarea{font:400 16px/1.35 Overpass,system-ui,sans-serif;color:inherit;padding:11px 12px 8px;min-height:44px;border:1.5px solid #8CA0B3;border-radius:8px;background:#fff}input:hover,select:hover,textarea:hover{border-color:var(--marine)}input[type=checkbox],input[type=radio]{min-height:0;accent-color:var(--marine)}
.coche{flex-direction:row;align-items:flex-start;gap:10px;margin:0 0 10px;font-weight:400;font-size:16px;break-inside:avoid}.coche input{flex:none;width:20px;height:20px;margin:1px 0 0;padding:0}
.err{background:#FDEBE9;color:#A3271A;border-radius:8px;padding:12px 14px 9px;font-weight:700}
details>summary{cursor:pointer}main details>summary{font-weight:700;padding:4px 0}
.msg{border-bottom:1px solid var(--trait);padding:16px 0}.msg:last-child{border:0}.msg .who{font-weight:900;font-size:18px}.msg .meta{color:var(--gris);font-size:15px}.msg p{white-space:pre-wrap;margin:8px 0;max-width:70ch}.msg.done{opacity:.6}
.facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 28px}.facts div{overflow-wrap:anywhere}.facts div span{display:block;font-size:14px;color:var(--gris)}
.bars{display:flex;align-items:flex-end;gap:10px;height:170px;padding-top:10px}.bar{flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;height:100%;justify-content:flex-end}.bar b{display:block;width:100%;max-width:64px;background:var(--marine);min-height:3px}.bar span{font-size:14px;color:var(--gris)}.bar em{font-style:normal;font-size:15px;font-weight:700}
tr.row-bot td,tr.row-maybe td{color:var(--gris)}.legend{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 12px;font-size:15px;color:var(--gris);margin:0 0 12px}body.hide-bots tr.row-bot,body.hide-bots tr.row-maybe{display:none}
.tl{list-style:none;margin:0;padding:0;border-left:3px solid var(--trait)}.tl li{position:relative;padding:8px 0 12px 20px}.tl li::before{content:"";position:absolute;left:-8px;top:13px;width:13px;height:13px;border-radius:50%;background:var(--marine);border:3px solid #fff}.tl li.ev::before{background:var(--glacier)}.tl .h{color:var(--gris);font-size:15px;font-variant-numeric:tabular-nums}
/* Aujourd'hui : une seule liste, la plus pressante en haut. */
.auj{display:grid;grid-template-columns:minmax(0,1fr) 270px;gap:clamp(28px,5vw,72px);align-items:start}.afaire{list-style:none;margin:0;padding:0;border-top:2px solid var(--encre)}
.afaire a{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 20px;align-items:center;min-height:76px;padding:15px 12px 11px 16px;border-bottom:1px solid var(--trait);border-left:5px solid transparent;color:inherit;text-decoration:none}.afaire a:hover{background:var(--brume)}
.afaire b{display:block;font-size:18px;line-height:1.25}.afaire span span{color:var(--gris);overflow-wrap:anywhere}.afaire .t{text-align:right;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}.afaire .retard{border-left-color:var(--signal)}.afaire .retard .t{color:var(--signal)}.afaire .proche{border-left-color:#E0912F}.afaire .proche .t{color:var(--ambre)}
.bref{display:grid;gap:22px}.bref dl{margin:0}.bref dl div{display:flex;justify-content:space-between;gap:14px;align-items:baseline;padding:10px 0 7px;border-bottom:1px solid var(--trait)}.bref dt a{color:inherit}.bref dd{margin:0;font-weight:900;font-size:20px;font-variant-numeric:tabular-nums}.bref .faire{display:grid;gap:10px}.vide{border-top:2px solid var(--encre);padding:26px 0}.vide b{display:block;font-size:22px;font-weight:900;margin-bottom:4px}
/* Demandes : la liste et la fiche partagées avec le bureau. */
main .ds-compteurs{display:flex;flex-wrap:wrap;gap:12px 40px;margin:0 0 20px}main .ds-compteurs li{display:block;border:0;padding:0;background:none;color:var(--gris);font-weight:400;font-size:15px}main .ds-compteurs b{display:block;font-size:30px;line-height:1.15}main .ds-compteurs .rouge,main .ds-compteurs .rouge b{background:none;color:var(--signal)}main .ds-compteurs .orange,main .ds-compteurs .orange b{background:none;color:var(--ambre)}
main .ds-liste a{padding:16px 10px 12px 0}main .ds-liste b{font-size:18px}main .ds-meta{font-size:15px;gap:4px 14px}main .ds-meta i,main .ds-meta .vif,main .ds-meta .doux{background:none;padding:0;color:var(--encre)}main .ds-meta .vif{color:var(--signal)}main .ds-meta .doux{color:var(--ambre)}main .ds-fiche h2{font-size:18px}main .ech{border-radius:8px}main .ech-temps{white-space:nowrap}main .ds-fiche .card{overflow:visible}
.login{min-height:100vh;display:grid;place-items:center;background:var(--encre)}.login form{background:#fff;border-radius:12px;padding:32px 28px;width:min(380px,92vw);display:flex;flex-direction:column;gap:16px}.login .brand{color:var(--encre);padding:0}.login .brand span{color:var(--gris)}
@media(max-width:1000px){.auj{grid-template-columns:minmax(0,1fr)}.fgrid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:860px){
.layout{display:block}main{padding:18px 16px calc(104px + env(safe-area-inset-bottom,0px))}.grid2,.fgrid{grid-template-columns:minmax(0,1fr)}.facts{grid-template-columns:1fr 1fr}
nav.side{position:fixed;inset:auto 0 0;top:auto;height:auto;overflow:visible;z-index:30;flex-direction:row;gap:0;padding:6px 4px calc(6px + env(safe-area-inset-bottom,0px))}nav.side>.brand{display:none}
nav.side>a.l,nav.side>button.l{flex:1 1 0;width:auto;flex-direction:column;justify-content:center;gap:4px;min-height:54px;padding:6px 2px 2px;font-size:13px;line-height:1.1;position:relative}nav.side>.l svg{width:23px;height:23px;margin:0}nav.side>.l .badge{position:absolute;top:2px;left:calc(50% + 7px);margin:0;font-size:13px;padding:4px 5px 2px}
nav.side .l.plus{display:flex}nav.side .reste{display:none;position:absolute;right:8px;left:8px;bottom:calc(100% + 8px);margin:0;padding:10px;border:0;border-radius:12px;background:var(--encre);box-shadow:0 0 0 1px #2A4163,0 -14px 40px rgba(11,27,51,.35)}nav.side.ouvert .reste{display:flex}.apps{margin:8px 0 0;padding:8px 0 0;border-top:1px solid #2A4163}
.afaire a{grid-template-columns:minmax(0,1fr);padding-left:12px;min-height:72px}.afaire .t{text-align:left}.kpis{gap:16px 34px}.hd .btn{margin-left:0!important}main button,main .btn{min-height:46px}
main table[data-pile],[data-pile] tbody{display:block}[data-pile] tr.tetes{display:none}[data-pile] tr{display:block;padding:12px 0;border-bottom:1px solid var(--trait)}[data-pile] tr:last-child{border:0}[data-pile] td{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 16px;border:0;padding:4px 0 2px;text-align:left!important;white-space:normal!important}[data-pile] td:empty{display:none}[data-pile] td::before{content:attr(data-l);color:var(--gris);font-size:15px;flex:none}[data-pile] td:first-child{display:block}[data-pile] td:first-child::before{content:none}
}
`;
// Polices hébergées sur le site (aucun appel à Google Fonts). Le point médian vient de la police du système : celui d'Overpass colle au mot suivant.
export const FONTS = '<style>' + [400, 700, 900].map((g) => `@font-face{font-family:Overpass;src:url(/fonts/overpass-${g}.woff2) format("woff2");font-weight:${g};font-display:swap;unicode-range:U+0-B6,U+B8-10FFFF}`).join("") + '</style>';
const MARQUE = (sous) => `Studio Atlas<span>${sous}</span>`;
// Icônes du rail, tracées à la main sur une grille de 24.
const ICONES = { home: "M4 5h16v15H4zM4 10h16M9 3v4M15 3v4M8.5 15l2.4 2.4 4.6-4.6", demandes: "M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5", prospects: "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3M13 20h7", clients: "M4 10l1.6-5h12.8L20 10M5 10v10h14V10M4 10c0 2.6 4 2.6 4 0 0 2.6 4 2.6 4 0 0 2.6 4 2.6 4 0 0 2.6 4 2.6 4 0M10 20v-5h4v5", visites: "M4 20V11M9.3 20V5M14.6 20v-7M20 20V8", remboursements: "M4 9h12a4 4 0 0 1 0 8H8M7 5.5L3.5 9 7 12.5", equipe: "M9 11a3.4 3.4 0 1 0 0-6.8A3.4 3.4 0 0 0 9 11zM3 20c0-4 2.6-6 6-6s6 2 6 6M16 4.6a3.2 3.2 0 0 1 0 6M18 14.6c2 .8 3 2.7 3 5.4", journal: "M6 3h12v18H6zM9.5 8h5M9.5 12h5M9.5 16h3", plus: "M5 12h.01M12 12h.01M19 12h.01" };

function page(title, current, body, counts = {}) {
  const icone = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"${k === "plus" ? ' style="stroke-width:4"' : ""}><path d="${ICONES[k]}"/></svg>`;
  const item = (href, label, key, badge) =>
    `<a class="l" href="${href}"${current === key ? ' aria-current="page"' : ""}>${icone(key)}${label}${badge ? `<span class="badge">${badge}</span>` : ""}</a>`;
  return html(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><meta name="theme-color" content="#0B1B33">
<title>${esc(title)} · Console Studio Atlas</title><link rel="icon" href="/favicon.svg">${FONTS}<style>${CSS}</style></head><body>
<div class="layout"><nav class="side" aria-label="Console"><a class="brand" href="/admin">${MARQUE("Console")}</a>${item("/admin", "Aujourd'hui", "home")}${item("/admin/demandes", "Demandes", "demandes", counts.demandes)}${item("/admin/prospects", "Prospects", "prospects", counts.nouveaux)}${item("/admin/clients", "Clients", "clients")}
<button class="l plus" type="button" aria-expanded="false" onclick="this.setAttribute('aria-expanded',this.parentNode.classList.toggle('ouvert'))">${icone("plus")}Plus${counts.remboursements ? `<span class="badge">${counts.remboursements}</span>` : ""}</button>
<div class="reste">${item("/admin/visites", "Visites du site", "visites")}${item("/admin/remboursements", "Remboursements", "remboursements", counts.remboursements)}${item("/admin/equipe", "Équipe", "equipe")}${item("/admin/journal", "Journal", "journal")}
<details class="apps"><summary>Changer d'application</summary><div><a href="/admin" aria-current="true"><b>Atlas Console</b>Diriger : prospects, clients, demandes</a><a href="/admin/bureau"><b>Atlas Employee</b>Le bureau : les sites, les alertes, l'édition</a><a href="/" target="_blank" rel="noopener"><b>Site public</b>Ce que voient les commerçants</a></div></details><a class="sortir" href="/admin/logout">Se déconnecter</a></div></nav>
<main>${body}</main></div>
<script>
// Au cellulaire, un tableau devient une pile de lignes : chaque case reprend le nom de sa colonne.
(function(){var m=document.querySelector('main');function pile(){m.querySelectorAll('table:not(.sites-t):not(.hrs):not([data-pile])').forEach(function(t){var r=t.rows[0];if(!r||!r.querySelector('th'))return;r.className='tetes';t.dataset.pile='';[].forEach.call(t.rows,function(l){[].forEach.call(l.cells,function(c,i){if(r.cells[i])c.dataset.l=r.cells[i].textContent})})})}pile();new MutationObserver(pile).observe(m,{childList:true,subtree:true})})();
</script></body></html>`);
}

function loginPage(error = "", status, suite = "") {
  return html(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Connexion · Admin Studio Atlas</title><link rel="icon" href="/favicon.svg">${FONTS}<style>${CSS}</style></head><body class="login">
<form method="post" action="/admin/login">${suite ? `<input type="hidden" name="suite" value="${esc(suite)}">` : ""}<h1 class="brand">${MARQUE(suite ? "Bureau de l'équipe" : "Console du propriétaire")}</h1>
${error ? `<div class="err">${esc(error)}</div>` : ""}
<label>Mot de passe<input type="password" name="password" autocomplete="current-password" required autofocus></label>
<button type="submit">Se connecter</button></form></body></html>`, status || (error ? 401 : 200));
}

// ---------- pages ----------
const PAGE_NAMES = { "/engagements": "Engagements", "/notre-service": "Notre service", "/demande-apercu": "Demande d'aperçu", "/partenaires": "Partenaires", "/": "Accueil", "/forfaits": "Forfaits", "/a-propos": "À propos", "/contact": "Contact", "/site-web-restaurant-rimouski": "Page Restaurants", "/site-web-salon-coiffure-rimouski": "Page Salons", "/site-web-garage-rimouski": "Page Garages", "/site-web-entrepreneur-construction-rimouski": "Page Construction", "/site-web-boutique-rimouski": "Page Boutiques", "/confidentialite": "Confidentialité", "/composer": "Composer mon site" };
const pageName = (p) => PAGE_NAMES[p] || p;

const counts = (env) => compterTout(env);

const dureeTxt = (ms) => { const m = Math.floor(ms / 60e3), sec = Math.floor((ms % 60e3) / 1e3); return m >= 60 ? Math.floor(m / 60) + " h " + (m % 60) + " min" : m ? m + " min " + String(sec).padStart(2, "0") + " s" : sec + " s"; };
const lieu = (r) => [r.ville, r.region].filter(Boolean).join(", ") + (r.pays && r.pays !== "CA" ? (r.ville || r.region ? " · " : "") + r.pays : "") || "Inconnu";
const lieuPlus = (r) => esc(lieu(r)) + (r.cp ? ` <span class="muted">(${esc(r.cp)})</span>` : "") + (r.fai ? `<br><span class="muted">${esc(r.fai)}</span>` : "");
const retour = (r) => (r.nb_visites || 1) > 1 ? `<span class="tag ret">${num(r.nb_visites)}ᵉ visite</span>` : `<span class="tag new">Nouveau</span>`;
const dureeCourte = (ms) => !ms ? "—" : ms < 60e3 ? Math.round(ms / 1e3) + " s" : Math.floor(ms / 60e3) + " min " + String(Math.round((ms % 60e3) / 1e3)).padStart(2, "0") + " s";
// Robot probable : comportement de robot (1 page, 0 à 2 s, aucun défilement) sans être sur un serveur connu.
const probable = (r) => !r.moi && !r.robot && (r.duree_ms || r.actif_ms || 0) <= 2000 && !(r.scroll > 0) && (r.pages || 1) <= 1 && r.ts && Date.now() - (r.ts || r.debut) > 60e3;
const kind = (r) => r.moi ? "you" : r.robot ? "bot" : probable(r) ? "maybe" : "vis";
const qui = (r) => {
  const id = esc(String(r.visiteur || "").slice(0, 4).toUpperCase());
  const k = kind(r);
  if (k === "you") return '<span class="tag you">Vous</span>';
  if (k === "bot") return `<span class="tag bot" title="Vient d'un serveur (${esc(r.fai || "")}) : robot, pas une personne">Robot ${id}</span>`;
  if (k === "maybe") return `<span class="tag maybe" title="0 à 2 secondes, aucun défilement : comportement de robot ou visite éclair">Robot probable ${id}</span>`;
  return `<span class="tag vis">Visiteur ${id}</span>`;
};

async function liveData(env) {
  const now = Date.now();
  const rows = (await env.DB.prepare("SELECT * FROM presence WHERE dernier > ? ORDER BY moi ASC, debut ASC").bind(now - LIVE_MS).all()).results || [];
  const others = rows.filter((r) => !r.moi && !r.robot).length, mine = rows.filter((r) => r.moi).length, bots = rows.filter((r) => r.robot).length;
  const today = jourLocal(now);
  const t = await env.DB.prepare("SELECT COUNT(DISTINCT CASE WHEN moi = 0 AND robot = 0 THEN visiteur END) AS v, SUM(CASE WHEN moi = 0 AND robot = 0 THEN 1 ELSE 0 END) AS p, SUM(CASE WHEN moi = 1 THEN 1 ELSE 0 END) AS mp, COUNT(DISTINCT CASE WHEN robot = 1 THEN visiteur END) AS rb FROM visites WHERE jour = ?").bind(today).first();
  const recent = (await env.DB.prepare("SELECT * FROM visites ORDER BY ts DESC LIMIT 15").all()).results || [];
  const liveHtml = rows.length
    ? `<table><tr><th>Qui</th><th>Page en ce moment</th><th>Sur le site</th><th style="text-align:right">Pages</th><th style="text-align:right">Défilé</th><th>Provenance</th><th>Appareil</th><th>Lieu</th><th></th></tr>${rows.map((r) => `<tr class="row-${kind(r)}">
<td>${qui(r)}<br>${retour(r)}</td><td><strong>${esc(pageName(r.page))}</strong></td><td>${dureeTxt(now - r.debut)}<br><span class="muted">actif ${dureeCourte(r.actif_ms)}</span></td><td class="n">${num(r.pages)}</td><td class="n">${num(r.scroll)} %</td>
<td>${esc(r.source || "Accès direct")}</td><td>${esc(r.appareil || "")}<br><span class="muted">${esc([r.navigateur, r.os].filter(Boolean).join(" · "))}</span></td><td>${lieuPlus(r)}</td>
<td><a class="btn sm" href="/admin/visite/${esc(r.session)}">Parcours</a></td></tr>`).join("")}</table>`
    : `<p class="empty">Personne sur le site en ce moment. Cette liste se met à jour toute seule.</p>`;
  const recentHtml = recent.length
    ? `<table><tr><th>Heure</th><th>Qui</th><th>Page</th><th style="text-align:right">Temps</th><th style="text-align:right">Défilé</th><th>Provenance</th><th>Appareil</th><th>Lieu</th></tr>${recent.map((r) => `<tr class="row-${kind(r)}">
<td>${r.session ? `<a href="/admin/visite/${esc(r.session)}">` : ""}${esc(new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }).format(new Date(r.ts)))}${r.session ? "</a>" : ""}</td><td>${qui(r)}</td>
<td>${esc(pageName(r.page))}</td><td class="n">${dureeCourte(r.duree_ms)}</td><td class="n">${r.scroll != null ? num(r.scroll) + " %" : "—"}</td><td>${esc(r.source || "Accès direct")}</td><td>${esc([r.appareil, r.navigateur].filter(Boolean).join(" · "))}</td><td>${lieuPlus(r)}</td></tr>`).join("")}</table>`
    : `<p class="empty">Aucune visite enregistrée pour l'instant.</p>`;
  const label = `${num(others)} visiteur${others > 1 ? "s" : ""} en ce moment` + (mine ? ` · ${mine === 1 ? "vous êtes" : "vous avez " + mine + " onglets"} sur le site` : "") + (bots ? ` · ${bots} robot${bots > 1 ? "s" : ""}` : "");
  return { others, mine, label, todayV: t?.v || 0, todayP: t?.p || 0, todayMine: t?.mp || 0, todayBots: t?.rb || 0, liveHtml, recentHtml, at: now };
}

// L'accueil : ce qui attend le propriétaire, dans une seule liste, la plus pressante en haut.
async function accueil(env) {
  await D.verifier(env);
  const now = Date.now(), DB = env.DB, jour = jourLocal(now), tous = async (q) => { try { return (await q.all()).results || []; } catch { return []; } };
  const [ouverts, msgs, remb, sites, live, c] = await Promise.all([D.lister(env, { limite: 60 }).catch(() => []), tous(DB.prepare("SELECT id, ts, nom, entreprise, details FROM messages WHERE traite = 0 AND spam = 0 ORDER BY ts LIMIT 40")),
    tous(DB.prepare("SELECT r.montant, r.cree, s.nom AS site FROM remboursements r JOIN sites s ON s.id = r.site_id WHERE r.statut = 'a_verifier' ORDER BY r.cree LIMIT 20")),
    tous(DB.prepare("SELECT id, nom, statut, data, derniere_vue FROM sites WHERE statut != 'archive'")), liveData(env), counts(env)]);
  const enLigne = await clientsEnLigne(env), prospects = sites.filter((s) => s.statut === "apercu"), age = (ts) => { const h = Math.floor((now - ts) / 36e5); return h < 1 ? "à l'instant" : h < 24 ? `depuis ${h} h` : `depuis ${Math.floor(h / 24)} j`; };
  const L = [];   // [rang, classe, lien, titre, détail, temps]
  for (const x of ouverts) {
    const n = x.ech.niveau, r = { depasse: 0, critique: 1, proche: 3, normal: 5, pause: 8, sans: 6 }[n] ?? 7;
    L.push([r, r === 0 ? "retard" : r < 4 ? "proche" : "", `/admin/demandes/${x.id}`, String(x.texte).split("\n")[0].slice(0, 90), `${x.site}${x.non_lus ? ", message non lu" : !x.pris ? ", personne ne s'en occupe" : ""}`,
      n === "pause" ? "attend sa réponse" : n === "sans" ? "hors forfait" : n === "depasse" ? `en retard de ${D.duree(x.ech.ms)}` : `reste ${D.duree(x.ech.ms)}`]);
  }
  for (const r of remb) L.push([2, "retard", "/admin/remboursements", `Remboursement à vérifier : ${money(r.montant)}`, r.site, age(r.cree)]);
  for (const m of msgs) { const ap = /"type":"apercu"/.test(m.details || ""); L.push([now - m.ts > 864e5 ? 2 : 4, now - m.ts > 864e5 ? "retard" : "proche", ap ? `/admin/prospects#m${m.id}` : "/admin/messages", ap ? `${m.entreprise || m.nom} demande un aperçu` : `Message de ${m.nom}`, ap ? "Le site promet une réponse en un jour ouvrable" : m.entreprise || "Reçu par le site public", age(m.ts)]); }
  for (const s of prospects) {
    let d = {}; try { d = JSON.parse(s.data || "{}"); } catch {}
    if (s.derniere_vue && now - s.derniere_vue < 72 * 36e5) L.push([4, "proche", `/admin/sites/${s.id}`, `${s.nom} a ouvert son aperçu`, "C'est le bon moment pour l'appeler", age(s.derniere_vue)]);
    else if (d.relance && d.relance <= jour) L.push([5, "", `/admin/sites/${s.id}`, `Relancer ${s.nom}`, "Vous l'aviez noté dans sa fiche", d.relance === jour ? "aujourd'hui" : `prévu le ${new Intl.DateTimeFormat("fr-CA", { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(d.relance + "T12:00:00Z"))}`]);
  }
  L.sort((a, b) => a[0] - b[0]);
  const retard = L.filter((x) => x[1] === "retard").length, date = new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(new Date(now));
  return page("Aujourd'hui", "home", `<div class="hd"><h1>${esc(date[0].toUpperCase() + date.slice(1))}</h1><span class="sub">${L.length ? `${L.length} chose${L.length > 1 ? "s" : ""} à faire${retard ? `, dont ${retard} en retard` : ""}` : "rien en attente"}</span></div>
<div class="auj"><div>${L.length ? `<ul class="afaire">${L.map(([, k, u, t, s, q]) => `<li><a href="${u}"${k ? ` class="${k}"` : ""}><span><b>${esc(t)}</b><span>${esc(s)}</span></span><span class="t">${esc(q)}</span></a></li>`).join("")}</ul>`
    : `<div class="vide"><b>Tout est fait.</b><p class="muted" style="margin:0">Une demande d'aperçu, un changement à faire ou un prospect à rappeler s'affichera ici, le plus pressant en haut.</p></div>`}</div>
<aside class="bref"><div class="faire"><a class="btn" href="/admin/sites/nouveau">Créer un aperçu</a><a class="btn light" href="/admin/demandes#inscrire">Inscrire une demande</a></div>
<dl><div><dt><a href="/admin/clients">Commerces en ligne</a></dt><dd>${num(enLigne.n)}</dd></div><div><dt><a href="/admin/clients">Revenu par mois</a></dt><dd>${money(enLigne.mrr)}</dd></div><div><dt><a href="/admin/prospects">Aperçus en cours</a></dt><dd>${num(prospects.length)}</dd></div><div><dt><a href="/admin/visites">Visiteurs aujourd'hui</a></dt><dd>${num(live.todayV)}</dd></div></dl></aside></div>`, c);
}

async function visitesPage(env) {
  const now = Date.now();
  const days = [];
  for (let i = 6; i >= 0; i--) days.push(jourLocal(now - i * 864e5));
  const since7 = days[0];
  const DB = env.DB;
  const [live, perDay, topPages, sources, devices, villes, v7row, actions, moy] = await Promise.all([
    liveData(env),
    DB.prepare("SELECT jour, COUNT(DISTINCT visiteur) AS v, COUNT(*) AS p FROM visites WHERE jour >= ? AND moi = 0 AND robot = 0 GROUP BY jour").bind(since7).all(),
    DB.prepare("SELECT page, COUNT(*) AS p, COUNT(DISTINCT visiteur) AS v FROM visites WHERE jour >= ? AND moi = 0 AND robot = 0 GROUP BY page ORDER BY p DESC LIMIT 8").bind(since7).all(),
    DB.prepare("SELECT source, COUNT(DISTINCT visiteur) AS v FROM visites WHERE jour >= ? AND moi = 0 AND robot = 0 GROUP BY source ORDER BY v DESC LIMIT 8").bind(since7).all(),
    DB.prepare("SELECT appareil, COUNT(DISTINCT visiteur) AS v FROM visites WHERE jour >= ? AND moi = 0 AND robot = 0 GROUP BY appareil ORDER BY v DESC").bind(since7).all(),
    DB.prepare("SELECT ville, region, pays, COUNT(DISTINCT visiteur) AS v FROM visites WHERE jour >= ? AND moi = 0 AND robot = 0 GROUP BY ville, region, pays ORDER BY v DESC LIMIT 8").bind(since7).all(),
    DB.prepare("SELECT COUNT(DISTINCT visiteur) AS v FROM visites WHERE jour >= ? AND moi = 0 AND robot = 0").bind(since7).first(),
    DB.prepare("SELECT type, label, COUNT(*) AS n, COUNT(DISTINCT visiteur) AS v FROM evenements WHERE jour >= ? AND moi = 0 AND robot = 0 GROUP BY type, label ORDER BY n DESC LIMIT 12").bind(since7).all(),
    DB.prepare("SELECT AVG(duree_ms) AS d, AVG(scroll) AS sc FROM visites WHERE jour >= ? AND moi = 0 AND robot = 0 AND duree_ms > 0").bind(since7).first(),
  ]);
  const map = Object.fromEntries((perDay.results || []).map((r) => [r.jour, r]));
  const week = days.map((d) => ({ d, v: map[d]?.v || 0, p: map[d]?.p || 0 }));
  const max = Math.max(1, ...week.map((w) => w.v));
  const dayLabel = (d) => new Intl.DateTimeFormat("fr-CA", { weekday: "short", timeZone: "UTC" }).format(new Date(d + "T12:00:00Z")).replace(".", "");
  const c = await counts(env);
  const list = (rows, label, fmt) => rows.length
    ? `<table><tr><th>${label}</th><th style="text-align:right">Visiteurs</th></tr>${rows.map((r) => `<tr><td>${esc(fmt(r))}</td><td class="n">${num(r.v)}</td></tr>`).join("")}</table>`
    : `<p class="empty">Pas encore de données.</p>`;

  const body = `
<div class="hd"><h1>Visites du site</h1><span class="live"><i></i><span id="live-label">${esc(live.label)}</span></span><span class="sub" id="live-upd">Mis à jour en direct</span></div>
<section class="card kpis">
  <div class="kpi"><div class="l">Visiteurs aujourd'hui</div><div class="v" id="k-today">${num(live.todayV)}</div><div class="s" id="k-today-s">${num(live.todayP)} pages vues${live.todayMine ? ` · sans vos ${num(live.todayMine)}` : ""}</div></div>
  <div class="kpi"><div class="l">Visiteurs (7 jours)</div><div class="v">${num(v7row?.v)}</div><div class="s">personnes différentes</div></div>
</section>
<section class="card"><h2>En direct sur le site</h2><div id="live-table">${live.liveHtml}</div></section>
<section class="card"><h2>Ce que les visiteurs font (7 jours)</h2>
<p class="muted" style="margin:-4px 0 10px">Temps moyen par page : <strong>${dureeCourte(moy?.d)}</strong> · défilement moyen : <strong>${moy?.sc != null ? Math.round(moy.sc) + " %" : "—"}</strong></p>
${(actions.results || []).length ? `<table><tr><th>Action</th><th>Type</th><th style="text-align:right">Fois</th><th style="text-align:right">Visiteurs</th></tr>${actions.results.map((a) => `<tr><td>${esc(a.label || "(sans nom)")}</td><td>${esc({ clic: "Clic", formulaire: "Formulaire", test: "Test des forfaits" }[a.type] || a.type)}</td><td class="n">${num(a.n)}</td><td class="n">${num(a.v)}</td></tr>`).join("")}</table>` : `<p class="empty">Aucune action pour l'instant. Les clics sur les boutons et les liens, les formulaires et les résultats du test apparaîtront ici.</p>`}</section>
<section class="card"><h2>Visiteurs, 7 derniers jours</h2>
<div class="bars">${week.map((w) => `<div class="bar" title="${w.v} visiteurs, ${w.p} pages vues"><em>${w.v}</em><b style="height:${Math.round((w.v / max) * 120)}px"></b><span>${dayLabel(w.d)}</span></div>`).join("")}</div></section>
<section class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px"><h2 style="margin:0">Dernières visites</h2>
<label style="flex-direction:row;align-items:center;gap:8px;font-size:14px"><input type="checkbox" id="hide-bots" style="width:18px;height:18px;padding:0"> Cacher les robots</label></div>
<p class="legend"><span class="tag vis">Visiteur</span> une vraie personne <span class="tag maybe">Robot probable</span> 0 à 2 s, aucun défilement <span class="tag bot">Robot</span> vient d'un serveur (Amazon, Cisco, hébergeur…) <span class="tag you">Vous</span> vos visites</p>
<div id="recent-table">${live.recentHtml}</div><p class="muted" style="font-size:15px;margin:10px 0 0">Les robots et vos visites ne sont pas comptés dans les chiffres.${live.todayBots ? ` Aujourd'hui : ${num(live.todayBots)} robot${live.todayBots > 1 ? "s" : ""} filtré${live.todayBots > 1 ? "s" : ""}.` : ""}</p></section>
<div class="grid2">
<section class="card"><h2>Pages les plus vues (7 jours)</h2>${topPages.results?.length ? `<table><tr><th>Page</th><th style="text-align:right">Vues</th></tr>${topPages.results.map((r) => `<tr><td>${esc(pageName(r.page))}</td><td class="n">${num(r.p)}</td></tr>`).join("")}</table>` : `<p class="empty">Pas encore de données.</p>`}</section>
<section class="card"><h2>D'où viennent les visiteurs (7 jours)</h2>${list(sources.results || [], "Source", (r) => r.source || "Accès direct")}</section>
<section class="card"><h2>Villes (7 jours)</h2>${list(villes.results || [], "Lieu", (r) => lieu(r))}</section>
<section class="card"><h2>Appareils (7 jours)</h2>${list(devices.results || [], "Appareil", (r) => r.appareil || "Inconnu")}</section>
</div>
<section class="card"><h2>Nettoyer les statistiques</h2>
<p class="muted" style="margin:-4px 0 12px">Efface les visites, les parcours et les actions. Les messages et les clients ne sont jamais touchés. Impossible d'annuler.</p>
<div style="display:flex;flex-wrap:wrap;gap:8px">
<form class="inline" method="post" action="/admin/nettoyer/moi" onsubmit="return confirm('Effacer toutes vos visites (marquées « Vous »)?')"><button class="light" type="submit">Effacer mes visites (« Vous »)</button></form>
<form class="inline guard" method="post" action="/admin/nettoyer/aujourdhui" data-n="2" data-title="Effacer les visites d’aujourd’hui"><input type="hidden" name="ok" value=""><button class="light" type="submit">Effacer aujourd'hui</button></form>
<form class="inline guard" method="post" action="/admin/nettoyer/7jours" data-n="3" data-title="Effacer les 7 derniers jours"><input type="hidden" name="ok" value=""><button class="light" type="submit">Effacer les 7 derniers jours</button></form>
<form class="inline guard" method="post" action="/admin/nettoyer/tout" data-n="5" data-title="Tout effacer, depuis le début"><input type="hidden" name="ok" value=""><button class="danger" type="submit">Tout effacer</button></form>
</div></section>
<div id="guard" hidden style="position:fixed;inset:0;z-index:50;background:rgba(16,18,58,.82)">
  <div id="guard-box" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:#fff;border-radius:18px;padding:20px 22px;width:min(380px,90vw);text-align:center;z-index:2">
    <h2 id="guard-title" style="font-size:17px;margin-bottom:6px"></h2>
    <p class="muted" id="guard-help" style="margin:0 0 14px"></p>
    <button id="guard-ok" class="danger" type="button" disabled style="opacity:.45">Confirmer</button>
    <button id="guard-cancel" class="light" type="button">Annuler</button>
  </div>
</div>
<script>
(function(){
  var ov=document.getElementById('guard'), box=document.getElementById('guard-box'), ok=document.getElementById('guard-ok'), help=document.getElementById('guard-help'), current=null, boxes=[];
  function close(){ ov.hidden=true; boxes.forEach(function(b){b.remove()}); boxes=[]; current=null; }
  function update(){ var left=boxes.filter(function(b){return !b.firstChild.checked}).length; ok.disabled=left>0; ok.style.opacity=left?'.45':'1'; help.textContent= left ? 'Cochez les '+boxes.length+' cases jaunes dispersées sur l’écran pour confirmer. Encore '+left+'.' : 'Toutes les cases sont cochées. Vous pouvez confirmer.'; }
  function overlaps(x,y){ var r=box.getBoundingClientRect(); return x>r.left-60&&x<r.right+20&&y>r.top-60&&y<r.bottom+20; }
  document.querySelectorAll('form.guard').forEach(function(f){
    f.addEventListener('submit',function(e){
      if(f.dataset.passed==='1') return;
      e.preventDefault(); current=f; ov.hidden=false;
      document.getElementById('guard-title').textContent=f.dataset.title+' ?';
      var n=+f.dataset.n, W=window.innerWidth, H=window.innerHeight, placed=[];
      for(var i=0;i<n;i++){
        var x,y,tries=0;
        do { x=20+Math.random()*(W-80); y=20+Math.random()*(H-80); tries++; }
        while(tries<300 && (overlaps(x,y) || placed.some(function(p){return Math.abs(p[0]-x)<90&&Math.abs(p[1]-y)<70;})));
        placed.push([x,y]);
        var l=document.createElement('label');
        l.style.cssText='position:absolute;left:'+x+'px;top:'+y+'px;background:#A9D9EC;border-radius:12px;padding:10px;cursor:pointer;display:flex;box-shadow:0 4px 14px rgba(0,0,0,.3)';
        l.innerHTML='<input type="checkbox" style="width:24px;height:24px;margin:0;cursor:pointer" aria-label="Case de confirmation '+(i+1)+'">';
        l.firstChild.addEventListener('change',update);
        ov.appendChild(l); boxes.push(l);
      }
      update();
    });
  });
  ok.addEventListener('click',function(){ if(!current||ok.disabled) return; var f=current; f.querySelector('input[name=ok]').value=f.dataset.n; f.dataset.passed='1'; close(); f.submit(); });
  document.getElementById('guard-cancel').addEventListener('click',close);
  document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&!ov.hidden) close(); });
})();
</script>

<p class="muted" style="font-size:15px">Vos visites sont marquées « Vous » (reconnues par ce navigateur ou votre adresse IP) et ne sont pas comptées dans les chiffres. Les adresses IP ne sont jamais conservées, seulement une empreinte chiffrée. La ville est estimée par Cloudflare.</p>
<script>
(function(){
  var last=Date.now();
  function tick(){
    fetch('/admin/api/live',{headers:{'Accept':'application/json'},cache:'no-store'}).then(function(r){ if(r.status===401){location.reload();return null;} return r.json(); }).then(function(d){
      if(!d) return; last=Date.now();
      document.getElementById('live-label').textContent=d.label;
      document.getElementById('live-table').innerHTML=d.liveHtml;
      document.getElementById('recent-table').innerHTML=d.recentHtml;
      document.getElementById('k-today').textContent=new Intl.NumberFormat('fr-CA').format(d.todayV);
      document.getElementById('k-today-s').textContent=new Intl.NumberFormat('fr-CA').format(d.todayP)+' pages vues'+(d.todayMine?' · sans vos '+d.todayMine:'');
    }).catch(function(){});
  }
  var hb=document.getElementById('hide-bots');
  try{ hb.checked=localStorage.getItem('atlas_hide_bots')==='1'; }catch(e){}
  function applyHB(){ document.body.classList.toggle('hide-bots',hb.checked); try{localStorage.setItem('atlas_hide_bots',hb.checked?'1':'0')}catch(e){} }
  hb.addEventListener('change',applyHB); applyHB();
  setInterval(function(){ if(document.visibilityState==='visible') tick(); },5000);
  setInterval(function(){ var s=Math.round((Date.now()-last)/1000); document.getElementById('live-upd').textContent= s<3 ? 'Mis à jour à l’instant' : 'Mis à jour il y a '+s+' s'; },1000);
  document.addEventListener('visibilitychange',function(){ if(document.visibilityState==='visible') tick(); });
})();
</script>`;
  return page("Visites", "visites", body, c);
}

async function messagesPage(env) {
  const rows = (await env.DB.prepare("SELECT * FROM messages WHERE spam = 0 ORDER BY traite ASC, ts DESC LIMIT 200").all()).results || [];
  const spam = (await env.DB.prepare("SELECT * FROM messages WHERE spam = 1 ORDER BY ts DESC LIMIT 200").all()).results || [];
  const c = await counts(env);
  const one = (m) => `
<div class="msg${m.traite ? " done" : ""}">
  <div><span class="who">${esc(m.nom)}</span>${m.entreprise ? ` · ${esc(m.entreprise)}` : ""} ${m.config ? '<span class="tag ok">Composition</span> ' : ""}${m.spam ? `<span class="tag bot">Pourriel</span>` : m.traite ? '<span class="tag ok">Traité</span>' : '<span class="tag">Nouveau</span>'}</div>
  <div class="meta">${esc(dateHeure(m.ts))} · ${esc(m.courriel)}${m.telephone ? ` · ${esc(m.telephone)}` : ""}${m.infolettre ? " · veut l'infolettre" : ""}${m.raison ? ` · <b>${esc(m.raison)}</b>` : ""}</div>
  <p style="white-space:pre-line">${esc(m.message)}</p>
  ${m.config && !m.spam ? `<form class="inline" method="post" action="/admin/sites/depuis-message/${m.id}"><button type="submit">Créer l'aperçu à partir de cette composition</button></form>` : ""}
  ${m.spam
    ? `<form class="inline" method="post" action="/admin/messages/${m.id}/passpam"><button class="light" type="submit">Ce n'est pas du pourriel</button></form>`
    : `<form class="inline" method="post" action="/admin/messages/${m.id}/${m.traite ? "rouvrir" : "traite"}"><button class="light" type="submit">${m.traite ? "Remettre à traiter" : "Marquer traité"}</button></form>
  <form class="inline" method="post" action="/admin/messages/${m.id}/spam"><button class="light" type="submit">C'est du pourriel</button></form>`}
  <form class="inline" method="post" action="/admin/messages/${m.id}/supprimer" onsubmit="return confirm('Supprimer ce message?')"><button class="danger" type="submit">Supprimer</button></form>
</div>`;
  const body = `<p><a href="/admin/prospects">← Prospects</a></p><div class="hd"><h1>Messages</h1><span class="sub">${num(c.nouveaux)} à traiter · reçus par les formulaires du site public</span></div>
<section class="card">${rows.length ? rows.map(one).join("") : `<p class="empty">Aucun message pour l'instant. Ceux envoyés par le formulaire apparaîtront ici (et dans votre Gmail).</p>`}</section>
<section class="card"><details><summary><strong>Pourriel filtré (${num(spam.length)})</strong></summary>
<p class="muted" style="font-size:15px">Messages publicitaires envoyés par des robots. Ils ne vous sont pas envoyés par courriel. Si un vrai client s'y trouve, cliquez « Ce n'est pas du pourriel ».</p>
${spam.length ? spam.map(one).join("") + `<form method="post" action="/admin/messages/pourriel/vider" onsubmit="return confirm('Supprimer tout le pourriel?')"><button class="danger" type="submit">Supprimer tout le pourriel</button></form>` : `<p class="empty">Rien pour l'instant.</p>`}
</details></section>`;
  return page("Messages", "prospects", body, c);
}


async function parcoursPage(env, session) {
  const DB = env.DB;
  const pages = (await DB.prepare("SELECT * FROM visites WHERE session = ? ORDER BY ts").bind(session).all()).results || [];
  const evs = (await DB.prepare("SELECT * FROM evenements WHERE session = ? ORDER BY ts").bind(session).all()).results || [];
  const pres = await DB.prepare("SELECT * FROM presence WHERE session = ?").bind(session).first();
  const c = await counts(env);
  if (!pages.length && !pres) return page("Parcours", "visites", `<div class="hd"><h1>Parcours introuvable</h1></div><p><a href="/admin/visites">Retour aux visites</a></p>`, c);
  const f = pres || pages[0];
  const first = pages[0] || f;
  const enDirect = pres && pres.dernier > Date.now() - LIVE_MS;
  const items = [
    ...pages.map((p) => ({ ts: p.ts, html: `<li><span class="h">${esc(new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, timeStyle: "medium" }).format(new Date(p.ts)))}</span><br><strong>A ouvert : ${esc(pageName(p.page))}</strong><br><span class="muted">${dureeCourte(p.duree_ms)} d'attention · défilé jusqu'à ${num(p.scroll)} % de la page</span></li>` })),
    ...evs.map((e) => ({ ts: e.ts, html: `<li class="ev"><span class="h">${esc(new Intl.DateTimeFormat("fr-CA", { timeZone: TZ, timeStyle: "medium" }).format(new Date(e.ts)))}</span><br>${esc({ clic: "A cliqué sur", formulaire: "Formulaire :", test: "" }[e.type] ?? e.type)} <strong>${esc(e.label || "(sans nom)")}</strong>${e.cible && e.type === "clic" && e.cible !== e.label ? ` <span class="muted">→ ${esc(e.cible)}</span>` : ""}<br><span class="muted">sur ${esc(pageName(e.page))}</span></li>` })),
  ].sort((a, b) => a.ts - b.ts);
  const map = f.lat && f.lon ? ` · <a href="https://www.openstreetmap.org/?mlat=${f.lat}&mlon=${f.lon}#map=11/${f.lat}/${f.lon}" target="_blank" rel="noopener">Voir la zone sur la carte</a>` : "";
  const body = `<p><a href="/admin/visites">← Visites</a></p>
<div class="hd"><h1>Parcours du ${f.moi ? "vôtre" : "visiteur " + esc(String(f.visiteur || "").slice(0, 4).toUpperCase())}</h1>${enDirect ? '<span class="live"><i></i>Sur le site en ce moment</span>' : ""}${qui(f)} ${retour(f)}</div>
${kind(f) === "bot" ? `<p class="legend"><span class="tag bot">Robot</span> Ce visiteur vient d\u2019un serveur (${esc(f.fai || "")}) : c\u2019est un programme automatique, pas une personne. Il n\u2019est pas compté dans vos chiffres.</p>` : kind(f) === "maybe" ? `<p class="legend"><span class="tag maybe">Robot probable</span> Visite de 0 à 2 secondes sans défilement : souvent un robot, parfois une personne partie très vite.</p>` : ""}<section class="card"><div class="facts">
<div><span>Arrivé</span>${esc(dateHeure(first.ts))}</div>
<div><span>Provenance</span>${esc(first.source || "Accès direct")}</div>
<div><span>Pages vues</span>${num(pages.length)} · ${dureeCourte(pages.reduce((s, p) => s + (p.duree_ms || 0), 0))} au total</div>
<div><span>Appareil</span>${esc([f.appareil, f.navigateur, f.os].filter(Boolean).join(" · "))}</div>
<div><span>Lieu (approximatif)</span>${esc(lieu(f))}${f.cp ? " · région postale " + esc(f.cp) : ""}${map}</div>
<div><span>Fournisseur Internet</span>${esc(f.fai || "Inconnu")}</div>
</div></section>
<section class="card"><h2>Ce qu'il a fait, dans l'ordre</h2>${items.length ? `<ul class="tl">${items.map((i) => i.html).join("")}</ul>` : `<p class="empty">Rien d'enregistré.</p>`}</section>
<form method="post" action="/admin/visite/${esc(session)}/supprimer" onsubmit="return confirm('Supprimer ce visiteur et tout son parcours?')" style="margin-bottom:10px"><button class="danger" type="submit">Supprimer ce visiteur</button></form>
${f.moi ? "" : `<form method="post" action="/admin/visite/${esc(session)}/moi"><button class="light" type="submit">C'est moi : marquer ce visiteur comme « Vous »</button></form>
<p class="muted" style="font-size:15px">Marque cet appareil et sa connexion Internet comme les vôtres. Ses visites ne compteront plus dans vos chiffres.</p>`}
<p class="muted" style="font-size:15px">La position vient de l'adresse du réseau, pas du GPS : elle indique la ville ou le quartier du fournisseur, parfois à quelques kilomètres près.</p>`;
  return page("Parcours", "visites", body, c);
}

// Les forfaits de la liste tenue à la main viennent de la même source que le site public et le portail.
const FORFAITS = [...LISTE_FORFAITS.map((f) => [f.nom, f.mois || 0]), ["Autre", 0]];

async function clientsPage(env) {
  const rows = (await env.DB.prepare("SELECT * FROM clients ORDER BY actif DESC, nom COLLATE NOCASE").all()).results || [];
  const actifs = rows.filter((r) => r.actif);
  const mrr = actifs.reduce((s, r) => s + (r.prix_mois || 0), 0);
  const c = await counts(env), enLigne = await clientsEnLigne(env);
  const body = `<div class="hd"><h1>Clients</h1><span class="sub">${num(enLigne.n)} en ligne · ${num(actifs.length)} à la liste</span></div>${enLigne.html}
<section class="card kpis">
 <div class="kpi"><div class="l">Revenu mensuel récurrent</div><div class="v">${money(mrr)}</div></div>
 <div class="kpi"><div class="l">Sur 12 mois</div><div class="v">${money(mrr * 12)}</div></div>
 <div class="kpi"><div class="l">Clients actifs</div><div class="v">${num(actifs.length)}</div></div>
</section>
<section class="card"><h2>Liste des clients</h2><p class="muted">Un prospect y entre par « Inscrire comme client », dans sa fiche. Le revenu ci-dessus se calcule sur cette liste.</p>${rows.length ? `<table><tr><th>Client</th><th>Forfait</th><th style="text-align:right">Par mois</th><th>Depuis</th><th>Statut</th><th></th></tr>${rows.map((r) => `<tr>
<td><strong>${esc(r.nom)}</strong>${r.site ? `<br><a href="${esc(/^https?:\/\//.test(r.site) ? r.site : "https://" + r.site)}" target="_blank" rel="noopener">${esc(r.site)}</a>` : ""}${r.telephone ? `<br>${esc(r.telephone)}` : ""}${r.notes ? `<br><span style="color:#475B70">${esc(r.notes)}</span>` : ""}</td>
<td>${esc(r.forfait)}</td><td class="n">${money(r.prix_mois)}</td><td>${esc(r.debut)}</td>
<td>${r.actif ? '<span class="tag ok">Actif</span>' : '<span class="tag">Annulé</span>'}</td>
<td style="white-space:nowrap"><form class="inline" method="post" action="/admin/clients/${r.id}/${r.actif ? "annuler" : "reactiver"}"><button class="light" type="submit">${r.actif ? "Annuler" : "Réactiver"}</button></form>
<form class="inline" method="post" action="/admin/clients/${r.id}/supprimer" onsubmit="return confirm('Supprimer ce client de la liste?')"><button class="danger" type="submit">Supprimer</button></form></td></tr>`).join("")}</table>` : `<p class="empty">Aucun client pour l'instant. Ajoutez votre premier client ci-dessous.</p>`}</section>
<section class="card"><h2>Ajouter un client</h2>
<form method="post" action="/admin/clients" class="fgrid">
<label>Nom du commerce<input name="nom" required maxlength="120"></label>
<label>Forfait<select name="forfait" onchange="var p=this.selectedOptions[0].dataset.prix;if(p)this.form.prix_mois.value=p">${FORFAITS.map(([n, p]) => `<option data-prix="${p || ""}">${n}</option>`).join("")}</select></label>
<label>Prix par mois ($)<input name="prix_mois" type="number" step="0.01" min="0" value="30" required></label>
<label>Client depuis<input name="debut" type="date" value="${jourLocal()}"></label>
<label>Site web<input name="site" placeholder="exemple.ca" maxlength="200"></label>
<label>Téléphone<input name="telephone" maxlength="40"></label>
<label style="grid-column:1/-1">Notes (options, domaine clé en main, etc.)<textarea name="notes" rows="2" maxlength="1000"></textarea></label>
<div><button type="submit">Ajouter le client</button></div></form></section>`;
  return page("Clients", "clients", body, c);
}

// ---------- routeur ----------
export async function handleAdmin(request, env, url) {
  const p = url.pathname.replace(/\/+$/, "") || "/admin";
  if (!env.DB) return html("Base de données non branchée.", 500);

  if (p === "/admin/login" && request.method === "POST") {
    const ip_h = await ipHash(request, env);
    const now = Date.now();
    // Blocage : 5 essais ratés en 15 minutes = 15 minutes d'attente pour cette connexion.
    const fails = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_echecs WHERE ip_h = ? AND ts > ?").bind(ip_h, now - 15 * 60e3).first();
    if ((fails?.n || 0) >= 5) return loginPage("Trop d'essais ratés. Réessayez dans 15 minutes.", 429);
    const fd = await request.formData();
    const pw = String(fd.get("password") || "").slice(0, 200), suite = fd.get("suite") === "/employee" ? "/employee" : "";
    if (!env.ADMIN_PASSWORD || !safeEqual(await sha(pw), await sha(env.ADMIN_PASSWORD))) {
      await env.DB.prepare("INSERT INTO login_echecs (ip_h, ts) VALUES (?, ?)").bind(ip_h, now).run();
      if (Math.random() < 0.1) await env.DB.prepare("DELETE FROM login_echecs WHERE ts < ?").bind(now - 864e5).run();
      await new Promise((r) => setTimeout(r, 800));
      const left = 4 - (fails?.n || 0);
      return loginPage(left > 0 ? `Mot de passe incorrect. Encore ${left} essai${left > 1 ? "s" : ""} avant un blocage de 15 minutes.` : "Trop d'essais ratés. Réessayez dans 15 minutes.", left > 0 ? 401 : 429, suite);
    }
    await env.DB.prepare("DELETE FROM login_echecs WHERE ip_h = ?").bind(ip_h).run();
    const ts = String(Date.now());
    const val = ts + "." + (await hmac(secret(env, "CLE_SESSIONS") + ":session", ts));
    const h = new Headers({ location: suite || "/admin", "cache-control": "no-store" });
    h.append("set-cookie", temoin(COOKIE, val, "/admin", SESSION_DAYS * 86400));
    h.append("set-cookie", temoin(COOKIE_BUREAU, val, "/employee", SESSION_DAYS * 86400));
    h.append("set-cookie", `atlas_moi=1; Path=/; Max-Age=${365 * 86400}; Secure; SameSite=Lax`);
    return new Response(null, { status: 303, headers: h });
  }
  if (p === "/admin/logout") {
    const h = new Headers({ location: "/admin", "cache-control": "no-store" });
    h.append("set-cookie", temoin(COOKIE, "", "/admin", 0)); h.append("set-cookie", temoin(COOKIE_BUREAU, "", "/employee", 0));
    return new Response(null, { status: 303, headers: h });
  }
  if (!(await isLogged(request, env))) return p === "/admin/api/live" ? new Response("{}", { status: 401 }) : loginPage("", undefined, p === "/admin/bureau" ? "/employee" : "");
  // Passage vers le bureau : une session de la console ouverte avant l'arrivée du bureau y gagne son témoin.
  if (p === "/admin/bureau") return redirect("/employee", { "set-cookie": temoin(COOKIE_BUREAU, getCookie(request, COOKIE), "/employee", SESSION_DAYS * 86400) });
  try { await env.DB.prepare("INSERT INTO admin_ips (ip_h, dernier) VALUES (?, ?) ON CONFLICT(ip_h) DO UPDATE SET dernier = excluded.dernier").bind(await ipHash(request, env), Date.now()).run(); } catch {}
  if (p === "/admin/api/live") {
    return new Response(JSON.stringify(await liveData(env)), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  }

  // Le module Voix est retiré (phase 3) : il ne correspond pas à la vocation du studio, et plus rien ne peut dépenser de crédits de synthèse.
  { const rd = await demandesAdmin(request, env, p, { page, redirect, counts }, url); if (rd) return rd; }
  { const rs = await sitesAdmin(request, env, p, { page, redirect, counts, blocCommerce, depuisMessage, demandesApercu }); if (rs) return rs; }
  { const rp = await portailAdmin(request, env, p, { page, redirect, counts }, url); if (rp) return rp; }
  { const re = await equipeAdmin(request, env, p, { page, redirect, counts }, url); if (re) return re; }

  if (request.method === "POST") {
    let m;
    if (p === "/admin/messages/pourriel/vider") {
      await env.DB.prepare("DELETE FROM messages WHERE spam = 1").run();
      return redirect("/admin/messages");
    }
    if ((m = p.match(/^\/admin\/messages\/(\d+)\/(spam|passpam)$/))) {
      await env.DB.prepare("UPDATE messages SET spam = ?, raison = ? WHERE id = ?").bind(m[2] === "spam" ? 1 : 0, m[2] === "spam" ? "Marqué à la main" : null, +m[1]).run();
      return redirect("/admin/messages");
    }
    if ((m = p.match(/^\/admin\/messages\/(\d+)\/(traite|rouvrir|supprimer)$/))) {
      const id = Number(m[1]);
      if (m[2] === "supprimer") await env.DB.prepare("DELETE FROM messages WHERE id = ?").bind(id).run();
      else await env.DB.prepare("UPDATE messages SET traite = ? WHERE id = ?").bind(m[2] === "traite" ? 1 : 0, id).run();
      const fd = await request.formData().catch(() => null);
      return redirect(fd && fd.get("suite") === "/admin/prospects" ? "/admin/prospects" : "/admin/messages");
    }
    if (p === "/admin/clients") {
      const fd = await request.formData();
      const g = (k, n) => String(fd.get(k) || "").trim().slice(0, n);
      const nom = g("nom", 120);
      if (nom) {
        await env.DB.prepare("INSERT INTO clients (nom, forfait, prix_mois, debut, site, telephone, notes, actif, cree) VALUES (?,?,?,?,?,?,?,1,?)")
          .bind(nom, g("forfait", 40), Math.max(0, Number(fd.get("prix_mois")) || 0), g("debut", 10), g("site", 200), g("telephone", 40), g("notes", 1000), Date.now()).run();
      }
      return redirect("/admin/clients");
    }
    if ((m = p.match(/^\/admin\/clients\/(\d+)\/(annuler|reactiver|supprimer)$/))) {
      const id = Number(m[1]);
      if (m[2] === "supprimer") await env.DB.prepare("DELETE FROM clients WHERE id = ?").bind(id).run();
      else await env.DB.prepare("UPDATE clients SET actif = ? WHERE id = ?").bind(m[2] === "reactiver" ? 1 : 0, id).run();
      return redirect("/admin/clients");
    }
    if ((m = p.match(/^\/admin\/nettoyer\/(moi|aujourdhui|7jours|tout)$/))) {
      const need = { aujourdhui: "2", "7jours": "3", tout: "5" }[m[1]];
      if (need) { const fd = await request.formData(); if (String(fd.get("ok") || "") !== need) return redirect("/admin/visites"); }
      const now = Date.now();
      const since = m[1] === "aujourdhui" ? jourLocal(now) : jourLocal(now - 6 * 864e5);
      const run = (sql, ...a) => env.DB.prepare(sql).bind(...a).run();
      if (m[1] === "moi") {
        await run("DELETE FROM visites WHERE moi = 1"); await run("DELETE FROM evenements WHERE moi = 1"); await run("DELETE FROM presence WHERE moi = 1");
      } else if (m[1] === "tout") {
        await run("DELETE FROM visites"); await run("DELETE FROM evenements"); await run("DELETE FROM presence");
      } else {
        await run("DELETE FROM presence WHERE session IN (SELECT session FROM visites WHERE jour >= ?)", since);
        await run("DELETE FROM visites WHERE jour >= ?", since); await run("DELETE FROM evenements WHERE jour >= ?", since);
      }
      return redirect("/admin/visites");
    }
    if ((m = p.match(/^\/admin\/visite\/([a-z0-9]{1,40})\/supprimer$/i))) {
      for (const t of ["visites", "evenements", "presence"]) await env.DB.prepare(`DELETE FROM ${t} WHERE session = ?`).bind(m[1]).run();
      return redirect("/admin/visites");
    }
    if ((m = p.match(/^\/admin\/visite\/([a-z0-9]{1,40})\/moi$/i))) {
      const row = await env.DB.prepare("SELECT ip_h, visiteur FROM presence WHERE session = ? UNION SELECT ip_h, visiteur FROM visites WHERE session = ? LIMIT 1").bind(m[1], m[1]).first();
      if (row) {
        const now = Date.now();
        if (row.ip_h) await env.DB.prepare("INSERT INTO admin_ips (ip_h, dernier) VALUES (?, ?) ON CONFLICT(ip_h) DO UPDATE SET dernier = excluded.dernier").bind(row.ip_h, now).run();
        for (const t of ["visites", "presence", "evenements"]) {
          await env.DB.prepare(`UPDATE ${t} SET moi = 1 WHERE session = ? OR (ip_h IS NOT NULL AND ip_h = ?) OR visiteur = ?`).bind(m[1], row.ip_h || "", row.visiteur || "").run();
        }
      }
      return redirect("/admin/visite/" + m[1]);
    }
    return redirect("/admin");
  }

  if (p === "/admin") return accueil(env);
  if (p === "/admin/visites") return visitesPage(env);
  { const mv = p.match(/^\/admin\/visite\/([a-z0-9]{1,40})$/i); if (mv) return parcoursPage(env, mv[1]); }
  if (p === "/admin/messages") return messagesPage(env);
  if (p === "/admin/clients") return clientsPage(env);
  return redirect("/admin");
}

// ---------- comptage des visites (appelé par /api/v, depuis /stats.js) ----------
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|pingdom|uptime|curl|wget|python|monitor/i;
const LIVE_MS = 150e3; // une page est « en direct » si elle a donné signe de vie dans les 150 dernières secondes (un signal par minute)

function parseUA(ua) {
  const nav = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox\//.test(ua) ? "Firefox" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Autre";
  const os = /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "macOS" : /CrOS/.test(ua) ? "ChromeOS" : /Linux/.test(ua) ? "Linux" : "Autre";
  return { nav, os };
}
function cleanPage(p) {
  return String(p || "/").slice(0, 200).replace(/\.html$/, "").replace(/\/index$/, "/").replace(/\/+$/, "") || "/";
}
function sourceOf(d) {
  let source = "";
  try {
    const host = new URL(String(d.r || "")).hostname.replace(/^www\./, "");
    if (host && !host.endsWith("studioatlasrimouski.ca") && !host.endsWith("workers.dev") && host !== "lbdev777.github.io") {
      source = /google\./.test(host) ? "Google" : /facebook\.com|fb\.me|messenger/.test(host) ? "Facebook" : /instagram/.test(host) ? "Instagram" : /bing\./.test(host) ? "Bing" : host;
    }
  } catch {}
  if (!source && d.u) source = String(d.u).slice(0, 60);
  return source || null;
}
export async function ipHash(request, env) {
  return (await sha("ip|" + (request.headers.get("cf-connecting-ip") || "") + "|" + (secret(env, "CLE_SESSIONS") || "atlas"))).slice(0, 16);
}

// Fournisseurs de serveurs et de robots (pas des gens chez eux ou sur leur cellulaire).
const DATACENTER = /amazon|aws|google llc|google cloud|microsoft|azure|digitalocean|ovh|hetzner|linode|akamai|cisco|egihosting|dataprovider|m247|oracle|alibaba|tencent|contabo|vultr|choopa|leaseweb|cloudflare|fastly|scaleway|colocrossing|datacamp|psychz|quadranet|zscaler|palo alto|censys|shadowserver|hostinger|ionos|godaddy|hostroyale|hostwinds|interserver|servers\.com|packet|equinix|internet archive|semrush|ahrefs|bytedance|facebook|meta platforms|apple inc|yandex|baidu|petalbot|huawei cloud|kamatera|dedipath|tzulo|clouvider|datapacket|cdn77|g-core|gcore|hivelocity|serverion|netcup|ucloud|logicweb|psinet|frantech|buyvm|ponynet|racknerd|ovh|greencloud|terrahost|i3d|zenlayer|cogent|hostpapa|a2 hosting|liquid web|ramnode|nexeon|sharktech|incapsula|imperva|tier\.net|wholesale internet|choopa/i;
export function isDatacenter(fai) { return !!fai && DATACENTER.test(fai); }

async function isMe(request, env, ip_h, now) {
  if (getCookie(request, "atlas_moi")) return 1;
  const admin = await env.DB.prepare("SELECT 1 AS x FROM admin_ips WHERE ip_h = ? AND dernier > ?").bind(ip_h, now - 60 * 864e5).first();
  return admin ? 1 : 0;
}

export async function recordVisit(request, env) {
  const ok = () => new Response(null, { status: 204 });
  if (!env.DB) return ok();
  const ua = request.headers.get("user-agent") || "";
  if (BOT.test(ua)) return ok();
  const raw = await request.text();
  if (raw.length > 4000) return ok();
  let d = {};
  try { d = JSON.parse(raw); } catch {}
  const page = cleanPage(d.p);
  if (page.startsWith("/admin") || page.startsWith("/api")) return ok();
  const t = ["v", "h", "x", "e"].includes(d.t) ? d.t : "v";
  const id = (v, n) => String(v || "").replace(/[^a-z0-9]/gi, "").slice(0, n) || null;
  const session = id(d.s, 40), pv = id(d.pv, 16);
  const actif = Math.max(0, Math.min(Number(d.a) || 0, 6 * 3600e3));
  const sc = Math.max(0, Math.min(Number(d.sc) || 0, 100));
  const now = Date.now();
  const DB = env.DB;

  if (t === "h" || t === "x") {
    if (pv) await DB.prepare("UPDATE visites SET duree_ms = MAX(duree_ms, ?), scroll = MAX(scroll, ?) WHERE pv = ?").bind(actif, sc, pv).run();
    if (session) {
      const r = await DB.prepare("UPDATE presence SET dernier = ?, page = ?, scroll = ?, actif_ms = ? WHERE session = ?")
        .bind(t === "x" ? now - LIVE_MS - 1000 : now, page, sc, actif, session).run();
      if (t === "x" || (r.meta && r.meta.changes > 0)) return ok();
    } else return ok();
  }

  const jour = jourLocal(now);
  const ip_h = await ipHash(request, env);
  const visiteur = (await sha(ip_h + "|" + ua + "|" + jour)).slice(0, 16);
  const moi = await isMe(request, env, ip_h, now);

  if (t === "e") {
    const type = String(d.k || "action").slice(0, 20);
    const rb = isDatacenter((request.cf || {}).asOrganization) ? 1 : 0;
    await DB.prepare("INSERT INTO evenements (ts, jour, session, visiteur, ip_h, moi, page, type, label, cible, robot) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
      .bind(now, jour, session, visiteur, ip_h, moi, page, type, String(d.l || "").slice(0, 80), String(d.c || "").slice(0, 200), moi ? 0 : rb).run();
    return ok();
  }

  const { nav, os } = parseUA(ua);
  const w = Number(d.w) || 0;
  const appareil = w ? (w < 768 ? "Cellulaire" : w < 1100 ? "Tablette" : "Ordinateur") : "Inconnu";
  const cf = request.cf || {};
  const ville = cf.city || null, region = cf.region === "Quebec" ? "Québec" : cf.region || null, pays = cf.country || null;
  const cp = cf.postalCode ? String(cf.postalCode).slice(0, 3).toUpperCase() : null; // seulement la région postale (ex. G5L)
  const fai = cf.asOrganization ? String(cf.asOrganization).slice(0, 80) : null;
  const lat = cf.latitude ? Math.round(Number(cf.latitude) * 100) / 100 : null; // ~1 km, position approximative du réseau
  const lon = cf.longitude ? Math.round(Number(cf.longitude) * 100) / 100 : null;
  const nb = Math.max(1, Math.min(Number(d.n) || 1, 9999));
  const source = sourceOf(d);
  const robot = !moi && (isDatacenter(fai) || (nav === "Autre" && os === "Autre")) ? 1 : 0;

  if (t === "v") {
    // Politique de confidentialité : les statistiques de plus de 24 mois sont effacées (vérifié environ une visite sur 50).
    if (Math.random() < 0.02) {
      const limite = now - 730 * 864e5;
      try { await DB.batch([DB.prepare("DELETE FROM visites WHERE ts < ?").bind(limite), DB.prepare("DELETE FROM evenements WHERE ts < ?").bind(limite)]); } catch {}
    }
    await DB.prepare("INSERT INTO visites (ts, jour, page, source, visiteur, appareil, session, ip_h, moi, navigateur, os, ville, region, pays, pv, duree_ms, scroll, cp, fai, lat, lon, nb_visites, robot) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .bind(now, jour, page, source, visiteur, appareil, session, ip_h, moi, nav, os, ville, region, pays, pv, 0, sc, cp, fai, lat, lon, nb, robot).run();
  }
  if (session) {
    await DB.prepare(`INSERT INTO presence (session, visiteur, ip_h, moi, page, debut, dernier, pages, source, appareil, navigateur, os, ville, region, pays, cp, fai, lat, lon, scroll, actif_ms, nb_visites, robot)
      VALUES (?,?,?,?,?,?,?,1,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(session) DO UPDATE SET page = excluded.page, dernier = excluded.dernier, moi = MAX(presence.moi, excluded.moi), scroll = excluded.scroll, actif_ms = excluded.actif_ms,
        pages = presence.pages + (CASE WHEN ? = 'v' THEN 1 ELSE 0 END)`)
      .bind(session, visiteur, ip_h, moi, page, now, now, source, appareil, nav, os, ville, region, pays, cp, fai, lat, lon, sc, actif, nb, robot, t).run();
  }
  if (Math.random() < 0.03) await DB.prepare("DELETE FROM presence WHERE dernier < ?").bind(now - 864e5).run();
  return ok();
}
