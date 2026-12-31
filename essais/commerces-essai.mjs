// Commerces INVENTÉS pour essayer le bureau (/employee) avec plusieurs sites. Aucun n'existe : adresse « rue de l'Exemple »,
// téléphones 555, domaines en « .example » (un suffixe réservé qui ne mène nulle part). Jamais en production.
//   node essais/commerces-essai.mjs          → le SQL des commerces d'essai (à passer à la base locale des essais, jamais à la préproduction ni à la production)
//   node essais/commerces-essai.mjs 500      → 500 commerces générés, pour les essais de charge sur le poste seulement
const B = (...n) => n.map((x) => `bistro/${x}.jpg`), S = (...n) => n.map((x) => `salon/${x}.jpg`), G = (...n) => n.map((x) => `garage/${x}.jpg`), F = (...n) => n.map((x) => `fjord/${x}.jpg`), N = (...n) => n.map((x) => `nordet/${x}.jpg`);
const SEMAINE = { lun: ["09:00", "17:00"], mar: ["09:00", "17:00"], mer: ["09:00", "17:00"], jeu: ["09:00", "20:00"], ven: ["09:00", "20:00"], sam: ["10:00", "16:00"] };
const sv = (...l) => l.map(([n, d, p]) => ({ n, d, p }));

export const COMMERCES = [
  // ---------- en ligne (pour montrer le groupe « Clients actifs ») ----------
  { nom: "Salon Marée", theme: "salon", statut: "enligne", metier: "Salon de coiffure", accroche: "Coupes, couleurs et soins, à deux pas du fleuve.", photos: S("hero", "svc-1", "svc-2", "svc-3", "gal-1", "gal-2", "gal-3"), services: sv(["Coupe femme", "Lavage et mise en plis", "48 $"], ["Coupe homme", "", "26 $"], ["Coloration", "Racines ou complète", "à partir de 75 $"], ["Balayage", "", "à partir de 140 $"]), design: { palette: "marine" }, rdv: true },
  { nom: "Atelier Fjord", theme: "boutique", statut: "enligne", metier: "Poterie artisanale", accroche: "Des tasses, des bols et des vases tournés à la main.", photos: F("hero", "p-maree", "p-feu", "p-brume", "p-tasse-fleuve", "p-bol-goemon", "p-vase-anse"), services: sv(["Tasse Fleuve", "Grès émaillé", "38 $"], ["Bol Goémon", "", "44 $"], ["Vase Anse", "Pièce unique", "120 $"]), design: { palette: "fleuve", hero: "plein" } },
  { nom: "Constructions Nordet", theme: "chantier", statut: "enligne", metier: "Entrepreneur général", accroche: "Rénovations, agrandissements et toitures.", photos: N("hero", "r1", "r2", "r3"), services: sv(["Rénovation de cuisine", "Plans, démolition, finition", ""], ["Agrandissement", "", ""], ["Toiture", "Bardeaux et tôle", ""]), design: { palette: "orange" }, soumission: true, rbq: "5555-5555-01" },
  { nom: "Pneus Grand-Héron", theme: "atelier", statut: "enligne", metier: "Pneus et mécanique", accroche: "Pose de pneus sans rendez-vous, mécanique générale.", photos: G("svc-pneus", "hero", "gal-pneus", "svc-freins", "gal-facade"), services: sv(["Pose de quatre pneus", "Équilibrage compris", "80 $"], ["Entreposage", "Par saison", "65 $"], ["Freins", "Inspection gratuite", ""]), design: { palette: "rouge-noir" }, rdv: true },
  { nom: "Café Banquise", theme: "bistro", statut: "enligne", metier: "Café", accroche: "Café de spécialité, soupes et sandwichs du jour.", photos: B("s-comptoir", "d-soupe", "d-salade", "d-tarte", "s-salle"), services: sv(["Latte", "", "5,25 $"], ["Soupe du jour", "Avec pain maison", "8 $"], ["Sandwich au saumon fumé", "", "13 $"], ["Tarte au sucre", "", "6 $"]), design: { palette: "marine", services: "menu" } },
  // ---------- aperçus privés : des prospects, pas des clients ----------
  { nom: "Bistro du Havre", theme: "bistro", sections: { libre1: { titre: "Une table pour ce soir?", texte: "Les groupes de six et plus sont priés de réserver.", bouton: "Réserver", lien: "#rdv" } }, metier: "Restaurant", accroche: "Cuisine de la mer et du terroir, au bord du fleuve.", photos: B("s-salle", "s-terrasse", "s-cuisine", "s-comptoir", "d-soupe"), services: sv(["Chaudrée de palourdes", "Bacon, pommes de terre", "9,51 $"], ["Hamburger du Havre", "Boeuf, cheddar fort, frites maison", "14,99 $"], ["Fish and chips", "Morue, sauce tartare", "19 $"], ["Pouding chômeur", "Sirop d'érable", "8 $"]), rdv: true },
  { nom: "Garage Boréal", theme: "atelier", metier: "Garage", accroche: "Mécanique générale, pneus et freins.", photos: G("hero", "svc-entretien", "svc-pneus", "svc-freins", "gal-facade"), services: sv(["Changement d'huile", "", "à partir de 69 $"], ["Pose de pneus", "", "80 $"], ["Freins", "", ""]), rdv: true },
  { nom: "Coiffure Lichen", theme: "salon", metier: "Salon de coiffure", accroche: "Un salon tranquille, des produits doux.", photos: S("gal-4", "svc-4", "svc-5", "svc-6", "gal-1"), services: sv(["Coupe", "", "40 $"], ["Soin en profondeur", "", "35 $"], ["Mise en plis", "", "30 $"]), design: { palette: "foret", hero: "plein" }, rdv: true },
  { nom: "Barbier Brise-Glace", theme: "salon", metier: "Barbier", accroche: "Coupe, barbe et rasage à l'ancienne.", photos: S("svc-2", "hero", "svc-1"), services: sv(["Coupe", "", "28 $"], ["Barbe", "", "18 $"], ["Coupe et barbe", "", "40 $"]), design: { palette: "noir-blanc", titre: "robuste" }, rdv: true },
  { nom: "Boulangerie Petit Phoque", theme: "bistro", metier: "Boulangerie", accroche: "Pains au levain et viennoiseries, cuits chaque matin.", photos: B("d-tarte", "d-pouding", "s-comptoir", "s-cuisine"), services: sv(["Miche au levain", "", "7 $"], ["Croissant", "", "3,25 $"], ["Pouding chômeur", "", "5 $"]), design: { palette: "bordeaux" } },
  { nom: "Traiteur Varech", theme: "bistro", metier: "Traiteur", accroche: "Buffets et boîtes à lunch pour vos événements.", photos: B("s-cuisine", "d-poisson", "d-tartare", "d-risotto", "d-moules"), services: sv(["Boîte à lunch", "Minimum dix", "18 $"], ["Buffet froid", "Par personne", "24 $"], ["Cocktail dînatoire", "Par personne", "32 $"]), design: { palette: "noir", hero: "plein" }, soumission: true },
  { nom: "Fleuriste Salicorne", theme: "boutique", metier: "Fleuriste", accroche: "Bouquets de saison et plantes d'intérieur.", photos: F("story", "p-vase-anse", "p-coffret", "p-brume"), services: sv(["Bouquet de saison", "", "à partir de 35 $"], ["Arrangement de table", "", "à partir de 55 $"], ["Livraison à Rimouski", "", "10 $"]), design: { palette: "sapin" } },
  { nom: "Toitures Noroît", theme: "chantier", metier: "Couvreur", accroche: "Toitures neuves, réparations et déneigement.", photos: N("r2", "hero", "r3"), services: sv(["Toiture de bardeaux", "", ""], ["Toiture de tôle", "", ""], ["Réparation d'urgence", "", ""]), design: { palette: "acier", hero: "bandeau" }, soumission: true },
  { nom: "Mécanique Macareux", theme: "atelier", metier: "Garage", accroche: "Entretien, freins et diagnostic, toutes marques.", photos: G("svc-diagnostic", "svc-entretien", "gal-accueil", "hero"), services: sv(["Changement d'huile", "", "à partir de 69 $"], ["Diagnostic", "", "95 $"], ["Freins", "", ""]), design: { palette: "orange-gris" }, rdv: true },
  { nom: "Comptabilité Estran", theme: "cabinet", metier: "Comptable", accroche: "Tenue de livres et impôts pour les petites entreprises.", photos: [], services: sv(["Tenue de livres", "Par mois", "à partir de 150 $"], ["Déclaration de revenus", "Particulier", "à partir de 85 $"], ["Démarrage d'entreprise", "", ""]), design: { palette: "marine", hero: "texte" } },
  { nom: "Clinique Capelan", theme: "cabinet", metier: "Massothérapie", accroche: "Massages thérapeutiques et de détente, reçus pour assurances.", photos: [], services: sv(["Massage de 60 minutes", "", "90 $"], ["Massage de 90 minutes", "", "125 $"]), design: { palette: "sarcelle", hero: "texte" }, rdv: true },
  // ---------- page sur mesure (hors gabarit), avec ses champs modifiables ----------
  { nom: "Ébénisterie de l'Estran", slug: "ebenisterie-estran", theme: "atelier", metier: "Ébéniste", accroche: "Meubles en bois massif, faits un à la fois.", photos: [], services: [], surMesure: "sur-mesure/essai-atelier/index.html" },
  // ---------- archivés ----------
  { nom: "Librairie Frasil", theme: "boutique", statut: "archive", metier: "Librairie", accroche: "Livres neufs et usagés.", photos: F("p-coffret", "story"), services: sv(["Commande spéciale", "", ""], ["Rachat de livres", "", ""]), design: { palette: "kraft" } },
  { nom: "Rénovations Cap-Tempête", theme: "chantier", statut: "archive", metier: "Rénovation", accroche: "Sous-sols, salles de bain et planchers.", photos: N("r1", "r3"), services: sv(["Salle de bain", "", ""], ["Sous-sol", "", ""]), design: { palette: "jaune" } },
];

const slug = (nom) => nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
function ligne(c, i, maintenant) {
  const s = c.slug || slug(c.nom), statut = c.statut || "apercu";
  const data = { ville: "Rimouski", adresse: `${100 + i * 2}, rue de l'Exemple`, codepostal: "G5L 0A0", mention: true, metier: c.metier, accroche: c.accroche, telephone: `418 555-01${String(10 + i).padStart(2, "0")}`,
    horaire: SEMAINE, photos: c.photos, services: c.services, formRdv: !!c.rdv, formSoumission: !!c.soumission, formContact: true, design: c.design || {}, ...(c.rbq ? { rbq: c.rbq } : {}), ...(c.surMesure ? { surMesure: c.surMesure } : {}), ...(c.sections ? { sections: c.sections } : {}) };
  return `INSERT INTO sites (slug, nom, theme, statut, domaine, data, notes, cree, modifie) SELECT ${q(s)}, ${q(c.nom)}, ${q(c.theme)}, ${q(statut)}, ${statut === "enligne" ? q(s + ".example") : "NULL"}, ${q(JSON.stringify(data))}, 'Commerce inventé pour les essais de préproduction.', ${maintenant - i * 60000}, ${maintenant - i * 60000} WHERE NOT EXISTS (SELECT 1 FROM sites WHERE slug = ${q(s)});`;
}
// Demandes de changement en attente : une dans les délais, deux dont la plus vieille a dépassé les 48 heures.
function demandes(maintenant) {
  const d = (s, heures, texte) => `INSERT INTO changements (site_id, ts, texte) SELECT id, ${maintenant - heures * 36e5}, ${q(texte)} FROM sites WHERE slug = ${q(s)} AND NOT EXISTS (SELECT 1 FROM changements x WHERE x.site_id = sites.id AND x.texte = ${q(texte)});`;
  return [d("salon-maree", 17, "Essai : mettre la coupe homme à 28 $."), d("constructions-nordet", 53, "Essai : ajouter la photo du chantier de la rue de l'Exemple."), d("constructions-nordet", 6, "Essai : changer le numéro de téléphone.")];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const n = parseInt(process.argv[2] || "0", 10), t = Date.now();
  if (n > 0) {
    // Charge : chaque commerce d'essai est répété avec un numéro ; un sur six en ligne, un sur vingt archivé.
    const l = [];
    for (let i = 0; i < n; i++) { const c = COMMERCES[i % COMMERCES.length], k = String(i + 1).padStart(3, "0"); l.push(ligne({ ...c, nom: `${c.nom} ${k}`, slug: `${slug(c.nom)}-${k}`, statut: i % 20 === 19 ? "archive" : i % 6 === 0 ? "enligne" : "apercu" }, i, t)); }
    console.log(l.join("\n"));
  } else console.log([...COMMERCES.map((c, i) => ligne(c, i, t)), ...demandes(t)].join("\n"));
}
