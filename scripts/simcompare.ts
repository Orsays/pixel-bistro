// Comparaison des deux simulateurs, jour par jour (lot 19) : `npm run simcompare` → docs/SIM_COMPARE.md.
// Même unité pour les deux : arrivées par jour, secondes de travail par client, capacité (clients servables dans la
// journée = durée ÷ secondes par client), pertes, servis. Sert à trouver POURQUOI ils divergent, pas à les régler.
import { writeFileSync } from "node:fs";
import { simulate as balanceRun, PLAYERS, NO_BONUS } from "../src/gameplay/balanceSim";
import { simulate as flowRun, PROFILES, PROGRESS } from "../src/gameplay/flowSim";
import FLOW from "../src/data/flow.json";
import { dayDef } from "../src/data/days";

const r1 = (x: number) => Math.round(x * 10) / 10;

export function main() {
  const L: string[] = ["# Comparaison balanceSim / flowSim (lot 19)", "", "Généré par `npm run simcompare`. Débutant et moyen, jours 1 à 15, sans bonus (balanceSim), flow dynamique actif (flowSim, 40 tirages).", "",
    "Colonnes : **arr.** arrivées sur la journée ; **s/cl** secondes de travail par client (flowSim : temps d'un couloir ÷ nombre de couloirs) ; **cap.** capacité = durée de la journée ÷ s/cl ; **servis** ; **perdus** (balanceSim : part retirée pour impatience ; flowSim : clients partis fâchés).", ""];
  for (const k of [0, 1]) {
    const bp = PLAYERS[k], fp = PROFILES[k];
    const bal = balanceRun(bp, { days: 15, bonuses: NO_BONUS }).rows;
    L.push(`## ${bp.label} (balanceSim vitesse ${bp.skill}) / ${fp.label} (flowSim ${fp.lanes} couloir(s), ${fp.overhead} s + ${fp.perItem} s par plat)`, "",
      "| Jour | Durée | Objectif | bal. arr. | flow arr. | bal. s/cl | flow s/cl | bal. cap. | flow cap. | bal. perdus | flow fâchés | bal. servis | flow servis | flow réussite | rép. bal. / flow |",
      "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
    for (const row of bal) {
      const d = row.day, def = dayDef(d), f = flowRun(d, fp, true, 40);
      const fsc = f.prep / fp.lanes;
      L.push(`| ${d} | ${def.length} s | ${def.goal} | ${row.model.arrivals} | ${r1(f.arrived)} | ${row.model.perCust} | ${r1(fsc)} | ${row.model.capacity} | ${r1(def.length / fsc)} | ${Math.round(row.model.loss * 100)} % | ${r1(f.angry)} | ${row.served}${row.met ? "" : " ✗"} | ${r1(f.served)} | ${Math.round(f.met * 100)} % | ${row.model.rep} / ${Math.min(100, 20 + d * 2.5)} |`);
    }
    L.push("");
  }
  L.push(`Hypothèse de progression de flowSim : temps de préparation divisé par 1 + ${PROGRESS} × (jour − 1).`, "");

  // ---------- à capacité égale : flowSim reçoit la vitesse de balanceSim jour par jour ----------
  L.push("## À capacité égale", "",
    "flowSim reçoit, chaque jour, la vitesse qui donne les mêmes secondes par client que balanceSim (achats simulés). Ce qui reste d'écart vient de la file d'attente : **eff.** = servis ÷ min(arrivées, capacité). Puis balanceSim est relancé avec `queueEff` = efficacité moyenne mesurée les jours où il arrive plus de clients que la capacité.", "");
  const summary: string[] = [];
  for (const k of [0, 1, 2]) {
    const bp = PLAYERS[k], fp = PROFILES[k];
    const bal = balanceRun(bp, { days: 15, bonuses: NO_BONUS }).rows;
    const base = flowRun(1, fp, true, 40, FLOW, 1).prep / fp.lanes;
    const rows = bal.map((row) => {
      const def = dayDef(row.day), speed = base / row.model.perCust, fl = flowRun(row.day, fp, true, 40, FLOW, speed);
      const cap = def.length / (fl.prep / fp.lanes), need = Math.min(fl.arrived, cap);
      return { row, fl, cap, eff: fl.served / Math.max(1e-9, need), over: fl.arrived > cap };
    });
    const ov = rows.filter((r) => r.over), eff = ov.length ? ov.reduce((a, r) => a + r.eff, 0) / ov.length : 1;
    const adj = balanceRun(bp, { days: 15, bonuses: NO_BONUS, queueEff: eff }).rows;
    L.push(`### ${bp.label} — efficacité mesurée en surcharge : ${eff.toFixed(2)} (${ov.length} jours sur 15)`, "",
      "| Jour | Objectif | cap. bal. | cap. flow alignée | arr. | flow servis | eff. | bal. servis (origine) | bal. servis (queueEff) | flow réussite |", "|---|---|---|---|---|---|---|---|---|---|");
    rows.forEach((r, i) => L.push(`| ${r.row.day} | ${r.row.goal} | ${r.row.model.capacity} | ${r1(r.cap)} | ${r1(r.fl.arrived)} | ${r1(r.fl.served)} | ${r.eff.toFixed(2)} | ${r.row.served}${r.row.met ? "" : " ✗"} | ${adj[i].served}${adj[i].met ? "" : " ✗"} | ${Math.round(r.fl.met * 100)} % |`));
    const gap0 = rows.reduce((a, r) => a + Math.abs(r.row.served - r.fl.served), 0) / rows.length;
    const gap1 = rows.reduce((a, r, i) => a + Math.abs(adj[i].served - r.fl.served), 0) / rows.length;
    const fails = (x: { met: boolean }[]) => x.filter((y) => !y.met).length;
    const flowFails = rows.filter((r) => r.fl.met < 0.5).length;
    L.push("", `Écart moyen des servis avec flowSim aligné : **${gap0.toFixed(1)}** (balanceSim d'origine) → **${gap1.toFixed(1)}** (avec queueEff). Jours manqués : balanceSim ${fails(bal)} → ${fails(adj)} ; flowSim aligné (réussite < 50 %) ${flowFails}.`, "");
    summary.push(`${bp.label} : eff. ${eff.toFixed(2)}, écart ${gap0.toFixed(1)} → ${gap1.toFixed(1)}, jours manqués bal. ${fails(bal)} → ${fails(adj)} / flow ${flowFails}`);
  }
  console.log(summary.join("\n"));
  writeFileSync("docs/SIM_COMPARE.md", L.join("\n"));
  console.log("docs/SIM_COMPARE.md écrit.");
}
