// Calibrage des simulateurs sur de vraies parties : `npm run calibrate -- <export.json> [...autres exports]`
// → docs/CALIBRATION.md. L'export vient du jeu : Réglages → Journal de parties → Exporter (JSON).
// Le modèle de comparaison est dans src/gameplay/calibrate.ts (testé par tests/playlog.test.ts).
import { readFileSync, writeFileSync } from "node:fs";
import { parseLog, type PlayRow } from "../src/systems/playlog";
import { calibrate, calibrationReport } from "../src/gameplay/calibrate";

export function main(args: string[] = []) {
  const files = args.filter((a) => a && !a.startsWith("-"));
  if (!files.length) { console.error("usage : npm run calibrate -- <pixel-bistro-playlog.json> [...]"); process.exitCode = 2; return; }
  const rows: PlayRow[] = [];
  for (const f of files) {
    const r = parseLog(readFileSync(f, "utf8"));
    console.log(`${f} : ${r.length} lignes lues`);
    rows.push(...r);
  }
  const c = calibrate(rows);
  writeFileSync("docs/CALIBRATION.md", calibrationReport(c, files.join(", ")));
  console.log(`docs/CALIBRATION.md écrit (${c.services} services, ${c.days} jours).`);
  if (c.best) for (const f of c.fits) console.log(`${(f.model === "balance" ? "balanceSim" : "flowSim").padEnd(10)} ${f.label.padEnd(9)} écart servis ${f.served} · réussite ${Math.round(f.winRate * 100)} pts`);
}
