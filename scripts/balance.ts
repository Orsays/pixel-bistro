// Rapport d'équilibrage : `npm run balance` → docs/BALANCE.md (le modèle est dans src/gameplay/balanceSim.ts).
// Avant (16/12) : le script ne se lançait plus (vite-node absent) et plantait de toute façon (`let fails` déclaré
// en fin de fichier, erreur TDZ, et compteur partagé entre les joueurs virtuels).
import { writeFileSync } from "node:fs";
import { simulate, failsIn, PLAYERS, NO_BONUS, ALL_BONUS, BURN_SHARE, type Bonuses, type SimResult } from "../src/gameplay/balanceSim";
import { hash32 } from "../src/gameplay/economy";
import { QUESTS } from "../src/data/quests";

const sum = (r: SimResult, f: (x: SimResult["rows"][number]) => number, from = 1, to = 99) => r.rows.filter((x) => x.day >= from && x.day <= to).reduce((a, x) => a + f(x), 0);
const ONLY: [string, Bonuses][] = [["quêtes seules", { quests: true, mastery: false, cellar: false }], ["maîtrise seule", { quests: false, mastery: true, cellar: false }], ["cave seule", { quests: false, mastery: false, cellar: true }]];

export function main() {
  const date = new Date().toISOString().slice(0, 10);
  let md = `# BALANCE\n\nRapport généré par \`npm run balance\` (${date}) — modèle : \`src/gameplay/balanceSim.ts\`, tests : \`tests/balance.test.ts\`.\n\n`;
  md += `## Hypothèses (à lire avant les chiffres)\n\n`;
  md += `- **Débit = modèle analytique**, repris tel quel de l'ancien simulateur : travail manuel par client ÷ parallélisme (plaque, mains, équipe), arrivées selon le rythme du jour et la réputation, clients perdus si le joueur est trop lent. **Non calibré sur des parties réelles** : les chiffres servent à comparer des réglages, pas à prédire une partie.\n`;
  md += `- **Joueurs virtuels** : ${PLAYERS.map((p) => `${p.label} (vitesse ${p.skill}, ${Math.round(p.perfect * 100)} % de commandes parfaites)`).join(", ")}. La part de commandes parfaites est une hypothèse.\n`;
  md += `- **Bonus de la phase 2** simulés avec le vrai code du jeu : quêtes et collections (récompenses), maîtrise = Flow (pourboire bonus) et défis (récompenses permanentes ; attente d'un client = temps de travail par client du modèle, ${Math.round(BURN_SHARE * 100)} % des commandes ratées contiennent un plat brûlé), cave (bocal du jour + 1 ingrédient rare par service, dès le jour 15). Le joueur trouve les notes dorées du jour et bavarde avec un commerçant chaque soir.\n`;
  md += `- **Jour manqué** : compté, puis la simulation continue au jour suivant (en jeu, la journée est rejouée sans pénalité ; après 2 échecs, l'aide de l'équipe est proposée). Achats du soir : améliorations les moins chères, 30 € de réserve.\n\n`;

  // ---------- synthèse ----------
  const base = PLAYERS.map((p) => simulate(p, { days: 30, bonuses: NO_BONUS }));
  const full = PLAYERS.map((p) => simulate(p, { days: 30, bonuses: ALL_BONUS }));
  md += `## Synthèse : jours manqués\n\n| Joueur | J2–15 sans bonus | J2–15 avec bonus | J1–30 sans bonus | J1–30 avec bonus | Quêtes (€, J1–30) | Flow (€, J1–30) | Argent J30 sans → avec | Quêtes terminées |\n|---|---|---|---|---|---|---|---|---|\n`;
  PLAYERS.forEach((p, i) => {
    const b = base[i], f = full[i];
    md += `| ${p.label} | ${failsIn(b, 2, 15)} | ${failsIn(f, 2, 15)} | ${b.fails} | ${f.fails} | ${sum(f, (x) => x.questMoney)} € | ${sum(f, (x) => x.flowBonus)} € | ${b.money} → ${f.money} € | ${f.questsDone.length}/${QUESTS.length} |\n`;
  });
  const missing = QUESTS.map((q) => q.id).filter((id) => !full[0].questsDone.includes(id));
  md += `\nQuêtes non terminées en 30 jours (débutant) : ${missing.length ? missing.map((m) => "`" + m + "`").join(", ") : "aucune"}.\n`;

  md += `\nDéfis de maîtrise terminés (jour) : ${PLAYERS.map((p, i) => `${p.label} : ${Object.entries(full[i].challenges).map(([c, d]) => `${c} J${d}`).join(", ") || "aucun"}`).join(" · ")}.\n`;
  md += `\n### Part de chaque bonus (jours manqués J2–15)\n\n| Joueur | sans bonus | ${ONLY.map(([n]) => n).join(" | ")} | tous |\n|---|---|${ONLY.map(() => "---").join("|")}|---|\n`;
  PLAYERS.forEach((p, i) => { md += `| ${p.label} | ${failsIn(base[i], 2, 15)} | ${ONLY.map(([, b]) => failsIn(simulate(p, { days: 30, bonuses: b }), 2, 15)).join(" | ")} | ${failsIn(full[i], 2, 15)} |\n`; });

  // ---------- détail jours 2–15 ----------
  md += `\n## Détail des jours 2 à 15\n\nServis : estimation du modèle (✗ = objectif manqué). Argent : fin de journée, après les achats du soir.\n`;
  PLAYERS.forEach((p, i) => {
    const b = base[i], f = full[i];
    md += `\n### ${p.label}\n\n| Jour | Objectif | Servis sans bonus | Servis avec bonus | Flow | Quêtes | Argent sans → avec | Équipement (avec bonus) |\n|---|---|---|---|---|---|---|---|\n`;
    for (let d = 2; d <= 15; d++) {
      const x = b.rows[d - 1], y = f.rows[d - 1];
      md += `| ${d} | ${x.goal} | ${x.served}${x.met ? "" : " ✗"} | ${y.served}${y.met ? "" : " ✗"} | ${y.flowBonus} € | ${y.questMoney} € | ${x.money} → ${y.money} € | tables ${y.stats.tables}, plaque ${y.stats.grill}, mains ${y.stats.hands}, équipe ${y.stats.team} |\n`;
    }
  });

  // ---------- mode infini ----------
  const inf = simulate({ id: "endless", label: "mode infini", skill: 0.9, perfect: 0.75 }, { days: 15, endless: true, bonuses: { quests: false, mastery: true, cellar: true } });
  md += `\n## Mode infini (jours 31–45, tout acheté, équipe niveau 3, maîtrise et cave)\n\nJours manqués : ${inf.fails} sur 15 (objectifs ${inf.rows[0].goal} → ${inf.rows.at(-1)!.goal}, servis ${inf.rows[0].served} → ${inf.rows.at(-1)!.served}).\n`;

  // ---------- économie de la ville ----------
  md += `\n## Économie de la ville (sans bonus, pour rester comparable aux rapports précédents)\n\n- **catalogue** : prix fixes ; **pire prix** : chaque achat au plafond du prix du jour ; **ville** : vrais devis (prix du jour, ruptures, fermetures, livraison le lendemain), 20 graines de partie.\n\n| Joueur | Achats | Jours manqués (30) | Indispensables complets | Améliorations | Argent J30 |\n|---|---|---|---|---|---|\n`;
  const eco: string[] = [];
  for (const p of PLAYERS) {
    const c = simulate(p, { days: 30 }), w = simulate(p, { days: 30, mode: "worst" });
    const t = Array.from({ length: 20 }, (_, i) => simulate(p, { days: 30, mode: "town", seed: hash32("balance", i) }));
    const span = (f: (r: SimResult) => number) => { const v = t.map(f); return Math.min(...v) === Math.max(...v) ? `${v[0]}` : `${Math.min(...v)}–${Math.max(...v)}`; };
    md += `| ${p.label} | catalogue | ${c.fails} | J${c.essDay} | ${c.owned} | ${c.money} € |\n| ${p.label} | pire prix | ${w.fails} | J${w.essDay} | ${w.owned} | ${w.money} € |\n| ${p.label} | ville (20 graines) | ${span((r) => r.fails)} | J${span((r) => r.essDay)} | ${span((r) => r.owned)} | ${span((r) => r.money)} € |\n`;
    eco.push(`${p.label} : catalogue ${c.fails}, pire prix ${w.fails}, ville ${span((r) => r.fails)}`);
  }
  writeFileSync("docs/BALANCE.md", md);
  console.log("docs/BALANCE.md écrit.");
  PLAYERS.forEach((p, i) => console.log(`${p.label.padEnd(9)} jours manqués J2–15 : ${failsIn(base[i], 2, 15)} sans bonus → ${failsIn(full[i], 2, 15)} avec bonus · J1–30 : ${base[i].fails} → ${full[i].fails}`));
  console.log("Économie (jours manqués) :", eco.join(" · "));
}
