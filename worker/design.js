// ---------- design des sites clients ----------
// Six styles de départ, chacun avec sa propre structure (pas seulement ses couleurs), et tout ce que le client
// peut changer dans Composer : palette ou couleurs à lui, polices, coins, casse des titres, haut de page,
// mise en page, fond, titre et phrase d'intro de chaque section.
// Polices : TeX Gyre (licence GUST, libre), servies sous /exemples/fonts/.

export const POLICES_TITRE = {
  enseigne: { nom: "Enseigne", f: "heros-cn-gras", p: 700 },
  moderne: { nom: "Moderne", f: "heros-gras", p: 700 },
  geometrique: { nom: "Géométrique", f: "adventor-gras", p: 700 },
  retro: { nom: "Rétro", f: "bistro-titre", p: 700 },
  elegante: { nom: "Élégante", f: "pagella", p: 400 },
  journal: { nom: "Journal", f: "termes-gras", p: 700 },
  robuste: { nom: "Robuste", f: "schola-gras", p: 700 },
};
export const POLICES_TEXTE = {
  moderne: { nom: "Moderne", f: "heros", g: "heros-gras" },
  geometrique: { nom: "Géométrique", f: "adventor", g: "adventor-gras" },
  elegante: { nom: "Élégante", f: "pagella", g: "pagella-gras" },
  journal: { nom: "Journal", f: "termes", g: "termes-gras" },
  robuste: { nom: "Robuste", f: "schola", g: "schola-gras" },
  retro: { nom: "Rétro", f: "bonum", g: "bistro-titre" },
};

// Mises en page offertes par section (la première de chaque liste n'est pas forcément celle du style).
export const VARIANTES = {
  hero: ["cote", "plein", "bandeau", "texte"],
  services: ["colonnes", "menu", "cartes", "grand"],
  galerie: ["grille", "mosaique", "bande"],
  apropos: ["texte", "photo", "grand"],
  promo: ["boite", "bandeau"],
  faq: ["liste", "ouvert"],
  libre: ["texte", "centre", "encadre"],
};
export const FONDS = ["clair", "teinte", "fonce", "accent"];
export const COINS = { droits: ["0", "0"], doux: ["6px", "8px"], ronds: ["999px", "18px"] };

// c : bg (fond), fg (texte), acc (couleur principale, boutons), acc2 (couleur d'appoint), hd (en-tête). Le reste se calcule.
export const THEMES = {
  atelier: {
    nom: "Atelier", pour: "Garage, mécanique, pneus, carrosserie, machinerie",
    defaut: { titre: "enseigne", texte: "moderne", coins: "droits", casse: "majuscules", hero: "cote", services: "colonnes", galerie: "grille", apropos: "texte", promo: "boite", faq: "liste", fonds: { avis: "teinte" } },
    palettes: [
      { id: "bleu-jaune", nom: "Bleu et jaune", c: { bg: "#E9EAEC", fg: "#14171B", acc: "#F2C230", acc2: "#1D3E8F", hd: "#FFFFFF" } },
      { id: "rouge-noir", nom: "Rouge et noir", c: { bg: "#ECECEC", fg: "#131313", acc: "#C8202A", acc2: "#131313", hd: "#FFFFFF" } },
      { id: "vert", nom: "Vert et blanc", c: { bg: "#EDF0EE", fg: "#122019", acc: "#1E6B3C", acc2: "#0F3A22", hd: "#FFFFFF" } },
      { id: "orange-gris", nom: "Orange et gris", c: { bg: "#E8E8E6", fg: "#1A1C1F", acc: "#E2621B", acc2: "#33383E", hd: "#FFFFFF" } },
    ],
  },
  salon: {
    nom: "Salon", pour: "Coiffure, barbier, esthétique, ongles, massothérapie",
    defaut: { titre: "elegante", texte: "moderne", coins: "droits", casse: "normale", hero: "plein", services: "grand", galerie: "bande", apropos: "grand", promo: "bandeau", faq: "liste", fonds: { apropos: "fonce" } },
    palettes: [
      { id: "noir-blanc", nom: "Noir et blanc", c: { bg: "#FFFFFF", fg: "#141414", acc: "#141414", acc2: "#8E2433", hd: "#FFFFFF" } },
      { id: "marine", nom: "Marine", c: { bg: "#F4F7F9", fg: "#0F2436", acc: "#173E5E", acc2: "#B5833F", hd: "#F4F7F9" } },
      { id: "bordeaux", nom: "Bordeaux", c: { bg: "#FFFFFF", fg: "#22151A", acc: "#6E1F2E", acc2: "#22151A", hd: "#FFFFFF" } },
      { id: "foret", nom: "Forêt", c: { bg: "#F3F5F2", fg: "#16231C", acc: "#2B5240", acc2: "#16231C", hd: "#F3F5F2" } },
    ],
  },
  bistro: {
    nom: "Bistro", pour: "Restaurant, café, boulangerie, bar, traiteur",
    defaut: { titre: "retro", texte: "moderne", coins: "droits", casse: "normale", hero: "cote", services: "menu", galerie: "mosaique", apropos: "texte", promo: "bandeau", faq: "liste", fonds: { coordonnees: "teinte" } },
    palettes: [
      { id: "vert", nom: "Vert bistro", c: { bg: "#F3F4EE", fg: "#18241F", acc: "#1F4A3A", acc2: "#A88433", hd: "#1F4A3A" } },
      { id: "marine", nom: "Marine et moutarde", c: { bg: "#F2F4F7", fg: "#141D2B", acc: "#1C3253", acc2: "#C08A1E", hd: "#1C3253" } },
      { id: "noir", nom: "Noir et or", c: { bg: "#FFFFFF", fg: "#161616", acc: "#161616", acc2: "#B08A2E", hd: "#161616" } },
      { id: "bordeaux", nom: "Bordeaux", c: { bg: "#FFFFFF", fg: "#24151A", acc: "#6A1C2A", acc2: "#A77F45", hd: "#6A1C2A" } },
    ],
  },
  boutique: {
    nom: "Boutique", pour: "Commerce de détail, fleuriste, librairie, mode, cadeaux",
    defaut: { titre: "geometrique", texte: "geometrique", coins: "doux", casse: "normale", hero: "bandeau", services: "cartes", galerie: "grille", apropos: "photo", promo: "boite", faq: "liste", fonds: { coordonnees: "teinte" } },
    palettes: [
      { id: "bleu", nom: "Bleu et sauge", c: { bg: "#EEF0F2", fg: "#1B2230", acc: "#28477F", acc2: "#9DB8A6", hd: "#EEF0F2" } },
      { id: "kraft", nom: "Noir et kraft", c: { bg: "#FFFFFF", fg: "#1A1A1A", acc: "#1A1A1A", acc2: "#A98157", hd: "#FFFFFF" } },
      { id: "sapin", nom: "Vert sapin", c: { bg: "#F1F4F1", fg: "#16271D", acc: "#234F37", acc2: "#C6A15B", hd: "#F1F4F1" } },
      { id: "fleuve", nom: "Bleu fleuve", c: { bg: "#F1F6F9", fg: "#0F2738", acc: "#1A5C83", acc2: "#E9A72C", hd: "#F1F6F9" } },
    ],
  },
  chantier: {
    nom: "Chantier", pour: "Construction, rénovation, plomberie, électricité, toiture, paysagement",
    defaut: { titre: "moderne", texte: "moderne", coins: "droits", casse: "normale", hero: "cote", services: "cartes", galerie: "mosaique", apropos: "photo", promo: "boite", faq: "ouvert", fonds: { faq: "teinte" } },
    palettes: [
      { id: "orange", nom: "Orange chantier", c: { bg: "#F1F2F3", fg: "#1E252E", acc: "#C63E0E", acc2: "#232B35", hd: "#FFFFFF" } },
      { id: "jaune", nom: "Jaune sécurité", c: { bg: "#F1F1EF", fg: "#1B1D20", acc: "#F2B705", acc2: "#1B1D20", hd: "#FFFFFF" } },
      { id: "acier", nom: "Bleu acier", c: { bg: "#EEF1F4", fg: "#15202C", acc: "#1D5FA6", acc2: "#15202C", hd: "#FFFFFF" } },
      { id: "vert", nom: "Vert", c: { bg: "#EFF2EF", fg: "#17231A", acc: "#2D7A34", acc2: "#17231A", hd: "#FFFFFF" } },
    ],
  },
  cabinet: {
    nom: "Cabinet", pour: "Clinique, comptable, notaire, assurance, immobilier, services",
    defaut: { titre: "journal", texte: "moderne", coins: "doux", casse: "normale", hero: "texte", services: "colonnes", galerie: "grille", apropos: "photo", promo: "boite", faq: "ouvert", fonds: { services: "teinte" } },
    palettes: [
      { id: "sarcelle", nom: "Sarcelle", c: { bg: "#FFFFFF", fg: "#10233A", acc: "#0F5257", acc2: "#0F5257", hd: "#FFFFFF", card: "#F4F8F8" } },
      { id: "marine", nom: "Marine", c: { bg: "#FFFFFF", fg: "#0F1F33", acc: "#1D3A5F", acc2: "#1D3A5F", hd: "#FFFFFF", card: "#F3F6FA" } },
      { id: "ardoise", nom: "Ardoise", c: { bg: "#F7F8F8", fg: "#1D2428", acc: "#2F3E46", acc2: "#52796F", hd: "#F7F8F8" } },
      { id: "prune", nom: "Prune", c: { bg: "#FFFFFF", fg: "#22162A", acc: "#4B2A5E", acc2: "#4B2A5E", hd: "#FFFFFF", card: "#F7F4F9" } },
    ],
  },
};

// ---------- couleurs ----------
const HEX = /^#[0-9a-f]{6}$/i;
export const okHex = (x) => HEX.test(String(x || ""));
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (a) => "#" + a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
// mix(a, b, t) : t = 0 donne a, t = 1 donne b
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
export function lum(h) {
  return rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
}
export const contraste = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const encre = (bg, sombre = "#111111", clair = "#FFFFFF") => (contraste(bg, sombre) >= contraste(bg, clair) ? sombre : clair);

// Palette à partir de deux couleurs choisies par le client : un fond et une couleur principale.
export function palettePerso(p) {
  const bg = p.fond, acc = p.accent, fonce = lum(bg) < 0.2;
  const fg = fonce ? "#F3F4F5" : "#15181C";
  return { bg, fg, acc, acc2: lum(acc) < 0.35 ? acc : mix(acc, "#000000", 0.45), hd: bg };
}

// Toutes les variables CSS d'une palette.
export function variables(c) {
  const bg = c.bg, sombre = lum(bg) < 0.2;
  const fg = c.fg || (sombre ? "#F3F4F5" : "#15181C");
  const acc = c.acc, acc2 = c.acc2 || acc, hd = c.hd || bg;
  const card = c.card || (sombre ? mix(bg, fg, 0.08) : mix(bg, "#FFFFFF", 0.7));
  const dark = lum(acc2) < 0.12 ? acc2 : lum(fg) < 0.12 ? fg : "#16191D";
  const v = {
    "--bg": bg, "--fg": fg, "--muted": mix(fg, bg, 0.33), "--line": mix(fg, bg, 0.84), "--card": card,
    "--acc": acc, "--acc-ink": c.accInk || encre(acc), "--acc2": acc2, "--acc2-ink": encre(acc2),
    "--hd-bg": hd, "--hd-fg": hd === bg ? fg : encre(hd), "--bar-bg": lum(hd) > 0.5 ? hd : bg,
    "--tint": mix(bg, acc, sombre ? 0.16 : 0.09), "--dark": dark, "--dark-ink": encre(dark),
  };
  v["--dark-muted"] = mix(v["--dark-ink"], dark, 0.3); v["--dark-line"] = mix(v["--dark-ink"], dark, 0.8); v["--dark-card"] = mix(dark, v["--dark-ink"], 0.07);
  v["--acc-muted"] = mix(v["--acc-ink"], acc, 0.25); v["--acc-line"] = mix(v["--acc-ink"], acc, 0.75); v["--acc-card"] = mix(acc, v["--acc-ink"], 0.08);
  // Un fond sombre : le bouton principal doit rester lisible sur le fond.
  if (contraste(acc, bg) < 1.6) v["--btn-line"] = fg;
  return Object.entries(v).map(([k, x]) => `${k}:${x}`).join(";");
}

// ---------- nettoyage de ce que le client envoie ----------
const s = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
const sTexte = (v, n) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, n);
// Un lien peut aussi mener à une section de la page (« #rdv ») ; Atlas Monitor vérifie que la section existe.
export const okLien = (u) => /^#[a-z0-9-]{1,40}$/.test(u) || /^https:\/\/[^\s"'<>]+$/i.test(u) || /^tel:\+?[0-9 ().-]{7,20}$/.test(u) || /^mailto:[^\s"'<>@]+@[^\s"'<>@]+\.[a-z]{2,}$/i.test(u);

export function nettoyerDesign(x, theme) {
  x = x && typeof x === "object" ? x : {};
  const T = THEMES[theme] || THEMES.cabinet, D = {};
  if (x.palette === "perso" && x.perso && okHex(x.perso.fond) && okHex(x.perso.accent)) D.palette = "perso", D.perso = { fond: x.perso.fond.toUpperCase(), accent: x.perso.accent.toUpperCase() };
  else if (T.palettes.some((p) => p.id === x.palette)) D.palette = x.palette;
  if (POLICES_TITRE[x.titre]) D.titre = x.titre;
  if (POLICES_TEXTE[x.texte]) D.texte = x.texte;
  if (COINS[x.coins]) D.coins = x.coins;
  if (x.casse === "normale" || x.casse === "majuscules") D.casse = x.casse;
  if (VARIANTES.hero.includes(x.hero)) D.hero = x.hero;
  return D;
}

export const SECTIONS_LIBRES = ["libre1", "libre2", "libre3"];
export const SECTIONS_MESURE = ["mesure1", "mesure2", "mesure3"];
const famille = (k) => (/^libre\d$/.test(k) ? "libre" : k);

export function nettoyerSections(x, cles) {
  x = x && typeof x === "object" ? x : {};
  const out = {};
  for (const k of cles) {
    const o = x[k] && typeof x[k] === "object" ? x[k] : null;
    if (!o) continue;
    const r = {};
    if ((VARIANTES[famille(k)] || []).includes(o.v)) r.v = o.v;
    if (FONDS.includes(o.fond)) r.fond = o.fond;
    if (s(o.titre, 80)) r.titre = s(o.titre, 80);
    if (s(o.intro, 300)) r.intro = s(o.intro, 300);
    if (/^libre\d$/.test(k)) {
      r.texte = sTexte(o.texte, 2000);
      const lien = s(o.lien, 300);
      if (s(o.bouton, 40) && okLien(lien)) { r.bouton = s(o.bouton, 40); r.lien = lien; }
    }
    if (/^mesure\d$/.test(k)) r.texte = sTexte(o.texte, 1500);
    if (Object.keys(r).length) out[k] = r;
  }
  return out;
}

// ---------- ce que le rendu utilise ----------
export function design(theme, d) {
  const T = THEMES[theme] || THEMES.cabinet, D = d.design || {};
  const P = (D.palette === "perso" && D.perso ? null : T.palettes.find((p) => p.id === D.palette)) || T.palettes[0];
  const c = D.palette === "perso" && D.perso ? palettePerso(D.perso) : P.c;
  const titre = POLICES_TITRE[D.titre] || POLICES_TITRE[T.defaut.titre];
  const texte = POLICES_TEXTE[D.texte] || POLICES_TEXTE[T.defaut.texte];
  const coins = COINS[D.coins] || COINS[T.defaut.coins];
  const font = (fam, file, poids) => `@font-face{font-family:${fam};src:url(/exemples/fonts/${file}.woff) format("woff");font-weight:${poids};font-style:normal;font-display:swap}`;
  const S = d.sections || {};
  const v = (k) => (S[k] && S[k].v) || T.defaut[k] || VARIANTES[famille(k)][0];
  return {
    css: font("T", titre.f, titre.p) + font("B", texte.f, 400) + font("B", texte.g, 700) + `:root{${variables(c)};--btn-r:${coins[0]};--img-r:${coins[1]};--tw:${titre.p}}`,
    corps: [`cs-${D.casse || T.defaut.casse}`, `co-${D.coins || T.defaut.coins}`, lum(c.bg) < 0.2 ? "fond-sombre" : ""].filter(Boolean).join(" "),
    hero: D.hero || T.defaut.hero,
    couleurEntete: c.hd || c.bg,
    policeTitre: titre.f,
    v,
    fond: (k) => { const f = (S[k] && S[k].fond) || (T.defaut.fonds || {})[k]; return f && f !== "clair" ? " f-" + f : ""; },
    titre: (k, def) => (S[k] && S[k].titre) || def,
    intro: (k) => (S[k] && S[k].intro) || "",
  };
}
