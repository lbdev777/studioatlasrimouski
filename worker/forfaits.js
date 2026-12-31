// Les forfaits, lus par tout le Worker dans la même source que le site public (worker/forfaits.json).
import F from "./forfaits.json" with { type: "json" };

export const FORFAITS = F.forfaits, REGLES = F;
// Le forfait d'un site : sa clé (les clés d'avant la phase 3 sont converties), sinon Essentiel.
export const forfaitDe = (d) => FORFAITS.find((f) => f.cle === (F.anciens[d && d.forfait] || (d && d.forfait))) || FORFAITS[0];
// Modifications simples comprises par mois : la valeur convenue pour ce site (soumission), sinon celle du forfait.
export const quotaDe = (d) => (Number.isInteger(d && d.quota) && d.quota >= 0 ? d.quota : forfaitDe(d).modifs ?? 0);
export const argent = (n) => (n == null ? "Sur soumission" : `${String(n).replace(".", ",")} $`);
