// Rattache les trois sites de démonstration publics (sur-mesure/<slug>/) aux commerces inventés du même nom, pour qu'on puisse
// les modifier depuis le bureau des employés comme de vrais sites. Écrit du SQL : à passer à la base LOCALE ou à la préproduction,
// jamais à la production (la vitrine publique n'a besoin d'aucune donnée : sans ces lignes, elle montre ses valeurs par défaut).
//   node essais/vitrines-essai.mjs > /tmp/vitrines.sql
const VITRINES = [["salon-maree", "Salon Marée", "salon", "Salon de coiffure"], ["bistro-du-havre", "Bistro du Havre", "bistro", "Restaurant"], ["garage-boreal", "Garage Boréal", "atelier", "Garage"]];
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const t = Date.now();
for (const [slug, nom, theme, metier] of VITRINES) {
  const chemin = `sur-mesure/${slug}/index.html`;
  console.log(`INSERT INTO sites (slug, nom, theme, statut, domaine, data, notes, cree, modifie) SELECT ${q(slug)}, ${q(nom)}, ${q(theme)}, 'apercu', NULL, ${q(JSON.stringify({ metier, ville: "Rimouski", surMesure: chemin }))}, 'Commerce inventé : site de démonstration public (/exemples/${slug}).', ${t}, ${t} WHERE NOT EXISTS (SELECT 1 FROM sites WHERE slug = ${q(slug)});`);
  console.log(`UPDATE sites SET data = json_set(data, '$.surMesure', ${q(chemin)}), notes = 'Commerce inventé : site de démonstration public (/exemples/${slug}).', modifie = ${t} WHERE slug = ${q(slug)} AND json_extract(data, '$.surMesure') IS NOT ${q(chemin)};`);
}
