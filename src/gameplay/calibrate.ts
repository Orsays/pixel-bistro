// Calibrage (phase 2 / lot 12) : compare le journal de vraies parties (src/systems/playlog.ts) aux deux simulateurs.
// Module pur, testé par tests/playlog.test.ts ; rapport par `npm run calibrate -- <export.json>` → docs/CALIBRATION.md.
// Mesure par jour : clients servis (moyenne des services terminés) et taux de réussite. Pour chaque profil simulé :
// écart absolu moyen sur les servis, et profil le plus proche du joueur réel. Le journal ne dit pas QUI joue : un
// export mélange les joueurs ; il faut un export par personne pour situer un joueur.
import { summarize, type DaySummary, type PlayRow } from "../systems/playlog";
import { simulate as balanceRun, PLAYERS, NO_BONUS } from "./balanceSim";
import { simulate as flowRun, PROFILES } from "./flowSim";

/** angry (lot 19) : clients partis fâchés. balanceSim n'en simule pas (0) ; flowSim oui. Le réel les mesure : c'est la
 *  donnée qui tranche entre l'hypothèse « aucune perte » (balanceSim) et la file d'attente de flowSim. */
export interface SimPoint { served: number; met: number; angry: number }
export interface CalRow { day: number; real: DaySummary; balance: Record<string, SimPoint>; flow: Record<string, SimPoint> }
export interface ModelFit { model: "balance" | "flow"; profile: string; label: string; served: number; winRate: number }
export interface Calibration { rows: CalRow[]; fits: ModelFit[]; best: { balance: string; flow: string } | null; days: number; services: number }

const r1 = (x: number) => Math.round(x * 10) / 10;

/** `flowRuns` : tirages flowSim par jour et par profil (40 dans le rapport, moins dans les tests). */
export function calibrate(rows: PlayRow[], flowRuns = 40): Calibration {
  const sums = summarize(rows).filter((d) => d.runs > 0);
  const services = sums.reduce((a, d) => a + d.runs, 0);
  if (!sums.length) return { rows: [], fits: [], best: null, days: 0, services };
  const maxDay = Math.min(30, Math.max(...sums.map((d) => d.day)));
  const bal: Record<string, Map<number, SimPoint>> = {};
  for (const p of PLAYERS) bal[p.id] = new Map(balanceRun(p, { days: maxDay, bonuses: NO_BONUS }).rows.map((r) => [r.day, { served: r1(r.served), met: r.met ? 1 : 0, angry: 0 }]));
  const out: CalRow[] = sums.filter((d) => d.day <= 30).map((real) => {
    const balance: Record<string, SimPoint> = {}, flow: Record<string, SimPoint> = {};
    for (const p of PLAYERS) balance[p.id] = bal[p.id].get(real.day) ?? { served: 0, met: 0, angry: 0 };
    for (const p of PROFILES) { const f = flowRun(real.day, p, true, flowRuns); flow[p.id] = { served: r1(f.served), met: Math.round(f.met * 100) / 100, angry: r1(f.angry) }; }
    return { day: real.day, real, balance, flow };
  });
  // Écarts pondérés par le nombre de services du jour (un jour joué 10 fois pèse plus qu'un jour joué une fois).
  const w = out.reduce((a, r) => a + r.real.runs, 0) || 1;
  const fit = (model: "balance" | "flow", id: string, label: string): ModelFit => {
    const pick = (r: CalRow) => (model === "balance" ? r.balance : r.flow)[id];
    return { model, profile: id, label,
      served: r1(out.reduce((a, r) => a + Math.abs(pick(r).served - r.real.served) * r.real.runs, 0) / w),
      winRate: Math.round((out.reduce((a, r) => a + Math.abs(pick(r).met - r.real.winRate) * r.real.runs, 0) / w) * 100) / 100 };
  };
  const fits = [...PLAYERS.map((p) => fit("balance", p.id, p.label)), ...PROFILES.map((p) => fit("flow", p.id, p.label))];
  const bestOf = (m: "balance" | "flow") => fits.filter((f) => f.model === m).sort((a, b) => a.served - b.served || a.winRate - b.winRate)[0].profile;
  return { rows: out, fits, best: { balance: bestOf("balance"), flow: bestOf("flow") }, days: out.length, services };
}

/** Rapport Markdown (docs/CALIBRATION.md). */
export function calibrationReport(c: Calibration, source: string): string {
  const L: string[] = ["# Calibrage des simulateurs sur de vraies parties", "", `Source : \`${source}\` — ${c.services} services terminés sur ${c.days} jours de campagne.`, "",
    "Généré par `npm run calibrate -- <export.json>` (export du journal : menu Réglages, section « Journal de parties »).", ""];
  const lbl = (m: string, id: string) => c.fits.find((f) => f.model === m && f.profile === id)?.label ?? id;
  if (!c.rows.length) { L.push("Aucun service de campagne terminé dans ce fichier : rien à comparer."); return L.join("\n") + "\n"; }
  L.push("## Écart moyen par profil", "", "Écart absolu moyen, pondéré par le nombre de services de chaque jour. Plus c'est bas, plus le profil ressemble au joueur réel.", "",
    "| Modèle | Profil | Servis (écart) | Réussite (écart) |", "|---|---|---|---|");
  for (const f of c.fits) L.push(`| ${f.model === "balance" ? "balanceSim" : "flowSim"} | ${f.label} | ${f.served} | ${Math.round(f.winRate * 100)} pts |`);
  L.push("", `Profil le plus proche : balanceSim **${lbl("balance", c.best!.balance)}**, flowSim **${lbl("flow", c.best!.flow)}**.`, "", "## Détail par jour", "",
    "Réel : servis moyens, réussite (services terminés), essais moyens pour réussir. Simulateurs : servis (réussite).", "",
    `| Jour | Objectif | Services | Réel servis | Réel réussite | Essais | Arrivés | Réel fâchés | Durée réelle | ${PLAYERS.map((p) => "bal. " + p.label).join(" | ")} | ${PROFILES.map((p) => "flow " + p.label).join(" | ")} |`,
    `|${"---|".repeat(9 + PLAYERS.length + PROFILES.length)}`);
  for (const r of c.rows) {
    const x = r.real;
    L.push(`| ${r.day} | ${x.goal} | ${x.runs}${x.restarts ? ` (+${x.restarts} rec.)` : ""}${x.quits ? ` (+${x.quits} abandon${x.quits > 1 ? "s" : ""})` : ""}${x.skips ? " (passé avec l'aide)" : ""} | ${x.served} | ${Math.round(x.winRate * 100)} % | ${x.attemptsToWin || "-"} | ${x.arrived} | ${x.angry} | ${Math.round(x.realSec)} s | `
      + PLAYERS.map((p) => `${r.balance[p.id].served} (${r.balance[p.id].met ? "ok" : "raté"})`).join(" | ") + " | "
      + PROFILES.map((p) => `${r.flow[p.id].served} (${Math.round(r.flow[p.id].met * 100)} %, ${r.flow[p.id].angry} fâchés)`).join(" | ") + " |");
  }
  L.push("", "## Limites", "", "- Un export peut mélanger plusieurs joueurs et plusieurs emplacements : un export par personne pour situer un joueur.",
    "- balanceSim est joué sans bonus (quêtes, maîtrise, cave) ; le joueur réel en a peut-être.",
    "- balanceSim ne fait partir aucun client fâché (voir docs/SIM_COMPARE.md) : comparer « Réel fâchés » aux fâchés de flowSim.",
    "- Peu de services par jour = écarts très bruités. Viser au moins 5 services terminés par jour mesuré.", "");
  return L.join("\n");
}
