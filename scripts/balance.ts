// Simulateur d'équilibrage (Node, sans rendu) : modèle analytique de débit. Usage : npx vite-node scripts/balance.ts
import { newSave } from "../src/core/save";
import { dayDef } from "../src/data/days";
import { UPGRADES } from "../src/data/upgrades";
import { EMPLOYEES } from "../src/data/employees";
import { computeStats, unlockedRecipes, upgradeState, buyUpgrade, hireEmployee, upgradeEmployee, orderTotal, wageTotal } from "../src/gameplay/progression";
import { MAIN_CATS } from "../src/data/recipes";
import { UP_BY_ID } from "../src/data/upgrades";
import { ESSENTIALS } from "../src/data/shops";
import { newEcoState, quote, buy, deliver, worstPrice, hash32 } from "../src/gameplay/economy";

/** Mode d'achat : prix catalogue (tableau en liège), pire prix de la ville (plafond), ou vrais devis de la ville (graine). */
type BuyMode = "catalog" | "worst" | "town";
const ESS_ALL = ESSENTIALS;

function run(skill: number, label: string, days: number, endless = false, mode: BuyMode = "catalog", seed = 1) {
  const s = newSave(); const eco = newEcoState(); let essDay = 0; let out = `\n### Joueur virtuel « ${label} » (compétence ${skill})\n\n| Jour | Objectif | Servis (est.) | Gain | Fin de journée | Stats |\n|---|---|---|---|---|---|\n`; let fails = 0;
  const start = endless ? 31 : 1; s.day = start; if (endless) { s.upgrades = UPGRADES.map((u) => u.id); for (const e of EMPLOYEES) { hireEmployee(s, e.id); s.emp[e.id].level = 3; } }
  for (let d = start; d < start + days; d++) {
    s.day = d; if (mode === "town") deliver(eco, s, d);
    if (!essDay && ESS_ALL.every((id) => s.upgrades.includes(id))) essDay = d;
    for (const e of EMPLOYEES) if (d >= e.hireDay && !s.emp[e.id]?.hired && !endless) hireEmployee(s, e.id);
    const st = computeStats(s), def = dayDef(d, endless), un = unlockedRecipes(s);
    const mains = un.filter((r) => MAIN_CATS.includes(r.cat)); const avgParts = mains.reduce((a, r) => a + (r.parts?.length ?? 2), 0) / mains.length;
    const extras = 0.7; const handsWork = (avgParts * 2.6 + 11 + extras * 8) / skill;               // secondes de travail manuel par client
    const empHelp = EMPLOYEES.filter((e) => s.emp[e.id]?.hired).reduce((a, e) => a + 0.16 * (1 + (s.emp[e.id].level ?? 0) * 0.25), 0);
    const par = Math.min(3.2, 1 + 0.4 * (st.grillSlots - 2) + 0.25 * (st.hands - 2) + empHelp) * (1 + st.cookSpeed - 1);
    const perCust = handsWork / par;
    const arrivals = (def.length / def.spawn) * 1.18 * (0.8 + s.rep / 250);
    const capacity = def.length / perCust;
    const patienceLoss = Math.max(0, 1 - (def.spawn * 1.4 * st.patience * 2.0) / perCust) * 0.35;  // clients perdus si trop lent
    const served = Math.floor(Math.min(arrivals, capacity) * (1 - patienceLoss));
    const price = mains.reduce((a, r) => a + r.price, 0) / mains.length * st.price;
    const gain = Math.round(served * (price + 5.2 * st.price + 2.1 * st.price + 2) + served * 0.18 * (price) * 1.0);
    const met = served >= def.goal; if (!met) fails++;
    const wages = wageTotal(s);
    s.money += gain - wages; if (!endless) s.rep = Math.min(100, s.rep + (met ? 1 : -1));
    // Achats : améliorations disponibles les moins chères, puis formations
    // (ville : achats du soir au prix du jour, livrés le lendemain matin ; ruptures et fermetures respectées, pas de marchandage)
    for (let k = 0; k < 8; k++) {
      if (mode === "town") {
        const qs = UPGRADES.map((u) => quote(seed, eco, s, u.id, d)).filter((q) => !q.blocked && q.affordable).sort((a, b) => a.price - b.price);
        if (!qs.length || s.money - qs[0].price < 30) break; buy(seed, eco, s, qs[0].id, d); continue;
      }
      const cost = (id: string) => (mode === "worst" ? worstPrice(id) : UP_BY_ID[id].cost);
      const opts = UPGRADES.filter((u) => upgradeState(s, u.id, cost(u.id)) === "ok").sort((a, b) => cost(a.id) - cost(b.id));
      if (!opts.length || s.money - cost(opts[0].id) < 30) break; buyUpgrade(s, opts[0].id, cost(opts[0].id));
    }
    for (const e of EMPLOYEES) if (s.emp[e.id]?.hired && s.money > 300) upgradeEmployee(s, e.id);
    out += `| ${d} | ${def.goal} | ${served} | ${gain} € | ${s.money} € | tables ${s.upgrades.filter((u) => u.startsWith("tables")).length}, plaque ${st.grillSlots}, mains ${st.hands}, équipe ${EMPLOYEES.filter((e) => s.emp[e.id]?.hired).length} ${met ? "✔" : "✘ (retry doux)"} |\n`;
  }
  return { out, fails, money: s.money, essDay, owned: s.upgrades.length + eco.pending.length };
}
let md = `# BALANCE\n\nSimulateur analytique (\`scripts/balance.ts\`, Node sans rendu) : estime pour chaque jour le nombre de clients servis par un joueur virtuel de compétence réglable\n(travail manuel par client ÷ parallélisme dû aux emplacements de cuisson, mains, employés et vitesse de cuisson), puis rejoue la boutique (achats auto).\nC'est un **modèle de débit**, pas une relecture image par image : il sert à vérifier la forme de la courbe (jamais impossible, jamais trivial) et à repérer les jours à risque.\nLes valeurs finales ont été ajustées en conséquence dans \`src/data/*\`.\n`;
const res: Record<string, number> = {};
for (const [sk, lb] of [[0.7, "débutant"], [0.8, "moyen"], [1.1, "confirmé"]] as [number, string][]) { const r = run(sk, lb, 30); md += r.out; res[lb] = r.fails; }
const e = run(0.9, "mode infini (jours 31-45)", 15, true); md += e.out;
md += `\n## Synthèse\n\n- Jours manqués (puis rejoués sans pénalité) sur 30 : ${Object.entries(res).map(([k, v]) => `${k} ${v}`).join(", ")}.\n- Mode infini (équipe et améliorations au max) : ${e.fails} jour(s) manqué(s) sur 15, la difficulté croît via \`dayDef(n, true)\` (objectif +0,8/jour, rythme plus serré, événements aléatoires).\n- Échec doux : un jour manqué restaure l'état d'avant-service ; après 2 échecs, « Continuer avec l'aide de l'équipe » est proposé.\n`;
// ---------- Économie de la ville : même joueur virtuel, trois façons de payer ----------
md += `\n## Économie de la ville (boutiques)\n\nMême modèle de débit ; seule change la façon d'acheter les améliorations (le soir, les moins chères d'abord, en gardant 30 € de réserve) :\n- **catalogue** : prix fixes du tableau en liège (référence ci-dessus) ;\n- **pire prix** : chaque article payé à son plafond (×1,25, indispensables ×1,15), sans remise : borne pessimiste ;\n- **ville** : vrais devis de \`economy.ts\` (tendances, promos, ruptures, fermetures, livraison le lendemain matin), sans marchandage ni relation, sur 20 graines.\n\n« Indispensables » = ${ESS_ALL.join(", ")} ; « jour » = premier matin où tous sont installés.\n\n| Joueur | Mode | Jours manqués /30 | Indispensables installés | Améliorations à J30 | Argent à J30 |\n|---|---|---|---|---|---|\n`;
const ecoRows: string[] = [];
for (const [sk, lb] of [[0.7, "débutant"], [0.8, "moyen"], [1.1, "confirmé"]] as [number, string][]) {
  const c = run(sk, lb, 30), w = run(sk, lb, 30, false, "worst");
  const t = Array.from({ length: 20 }, (_, i) => run(sk, lb, 30, false, "town", hash32("balance", i)));
  const span = (f: (r: typeof c) => number) => { const v = t.map(f); return Math.min(...v) === Math.max(...v) ? `${v[0]}` : `${Math.min(...v)}–${Math.max(...v)}`; };
  md += `| ${lb} | catalogue | ${c.fails} | J${c.essDay} | ${c.owned} | ${c.money} € |\n`;
  md += `| ${lb} | pire prix | ${w.fails} | J${w.essDay} | ${w.owned} | ${w.money} € |\n`;
  md += `| ${lb} | ville (20 graines) | ${span((r) => r.fails)} | J${span((r) => r.essDay)} | ${span((r) => r.owned)} | ${span((r) => r.money)} € |\n`;
  ecoRows.push(`${lb} : catalogue ${c.fails}, pire prix ${w.fails}, ville ${span((r) => r.fails)}`);
}
md += `\nLecture : l'écart « catalogue » → « pire prix » est le coût maximal de la ville (malchance totale sur tous les prix, aucune remise) ; la ligne « ville » est ce qu'un joueur qui ne regarde pas les prix paierait réellement. Un jour manqué est rejoué sans pénalité (échec doux).\n`;
console.log("Économie — jours manqués :", ecoRows.join(" · "));
import { writeFileSync } from "node:fs";
writeFileSync("docs/BALANCE.md", md); console.log(md.split("\n").slice(-8).join("\n"));
