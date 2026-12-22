// Pose dans la base les trois sites de démonstration publics (sur-mesure/<slug>/), sous les lignes « vitrine-<slug> », pour qu'on puisse
// les modifier depuis le bureau des employés comme de vrais sites. Les commerces d'essai du même nom ne sont pas touchés. Écrit du SQL : à passer à la base LOCALE ou à la préproduction,
// jamais à la production (la vitrine publique n'a besoin d'aucune donnée : sans ces lignes, elle montre ses valeurs par défaut).
//   node essais/vitrines-essai.mjs > /tmp/vitrines.sql
const VITRINES = [["salon-maree", "Salon Marée", "salon", "Salon de coiffure"], ["bistro-du-havre", "Bistro du Havre", "bistro", "Restaurant"], ["garage-boreal", "Garage Boréal", "atelier", "Garage"]];
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const t = Date.now();
for (const [slug, nom, theme, metier] of VITRINES) {
  const chemin = `sur-mesure/${slug}/index.html`;
  const ligne = "vitrine-" + slug, titre = nom + " (démonstration publique)";
  console.log(`INSERT INTO sites (slug, nom, theme, statut, domaine, data, notes, cree, modifie) SELECT ${q(ligne)}, ${q(titre)}, ${q(theme)}, 'apercu', NULL, ${q(JSON.stringify({ metier, ville: "Rimouski", surMesure: chemin }))}, 'Commerce inventé : site de démonstration public (/exemples/${slug}).', ${t}, ${t} WHERE NOT EXISTS (SELECT 1 FROM sites WHERE slug = ${q(ligne)});`);
}
