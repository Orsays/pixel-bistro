// E2E journal de parties (phase 2 / lot 12), dans le vrai jeu : une ligne par service (réussi, raté, recommencé),
// compteurs gardés à la reprise d'une sauvegarde de mi-journée (avant : les clients servis repartaient de zéro),
// écran Réglages : compte, export JSON et CSV (vrais téléchargements), effacement confirmé.
// Usage : npm run e2e -- playlog
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
const logs = [], fails = [];
const check = (ok, msg) => { console.log((ok ? "OK   " : "FAIL ") + msg); if (!ok) fails.push(msg); };
p.on("console", (m) => { if (m.type() === "error") logs.push("ERR " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message));
await p.goto(process.env.E2E_URL ?? "http://localhost:5173/"); await p.waitForFunction("window.__ready === true");
await p.evaluate(() => localStorage.clear());
await p.reload(); await p.waitForFunction("window.__ready === true");
const g = (fn, a) => p.evaluate(fn, a);
const log = () => g(() => JSON.parse(localStorage.getItem("pixelbistro.playlog") ?? "[]"));

// 1. Jour 3 : 3 clients arrivent (vrai code d'arrivée : 2 à la fenêtre, 1 à table), 2 sont comptés servis, sauvegarde de mi-journée
const before = await g(async () => {
  const G = window.__game; const { ui } = await import("/src/ui/store.ts");
  G.newGame("Log", 0, 1, false); Object.assign(G.save, { day: 3, completed: 2, tutorialDone: true });
  G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9;
  G.svc.spawnWindow(); G.svc.spawnWindow(); G.svc.spawnTable();
  for (let i = 0; i < 40; i++) G.update(0.1); // les clients avancent (places de la fenêtre prises)
  G.ds.served = 2; G.realT = 12;
  const ok = G.saveMidDay();
  const s = JSON.parse(localStorage.getItem("pixelbistro.slot.1"));
  return { ok, arrived: G.ds.arrived, saved: s._midDayStats, real: s._midDayReal };
});
check(before.ok && before.arrived === 3, `3 clients comptés à l'arrivée (${before.arrived})`);
check(before.saved?.served === 2 && before.saved?.arrived === 3 && before.real === 12, `sauvegarde de mi-journée : compteurs écrits ${JSON.stringify(before.saved)} · ${before.real} s`);

// 2. Retour au menu, reprise : les compteurs reviennent ; fin de journée réussie → ligne « met », reprise notée
const resumed = await g(async () => {
  const G = window.__game; const { loadSlot } = await import("/src/core/save.ts"); const { ui } = await import("/src/ui/store.ts");
  G.quitToMenu();
  G.loadSave(loadSlot(1), 1, false); G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9;
  const r = { served: G.ds.served, arrived: G.ds.arrived, real: G.realT, resumed: G.resumed };
  // Avant ce lot : clients sans modèle 3D, la boucle plantait à la première image ; places liées à des copies.
  const inScene = G.svc.custs.filter((c) => c.rig && c.rig.root.parent).length;
  const seats = Object.values(G.svc.tablesRT).flatMap((t) => t.seats).filter(Boolean).concat(G.svc.winSpots.filter(Boolean));
  r.custs = G.svc.custs.length; r.inScene = inScene; r.linked = seats.length > 0 && seats.every((c) => G.svc.custs.includes(c));
  let crash = null; try { for (let i = 0; i < 60; i++) G.update(0.1); } catch (e) { crash = String(e); }
  r.crash = crash; r.realAfter = Math.round(G.realT);
  G.ds.served = G.def.goal; G.endDay();
  return r;
});
check(resumed.served === 2 && resumed.arrived === 3 && resumed.real === 12 && resumed.resumed, `reprise : compteurs rendus ${JSON.stringify({ s: resumed.served, a: resumed.arrived, r: resumed.real })}`);
check(resumed.custs === 3 && resumed.inScene === 3 && resumed.linked, `reprise : ${resumed.inScene}/${resumed.custs} clients visibles, places liées aux mêmes clients (${resumed.linked})`);
check(resumed.crash === null && resumed.realAfter >= 17, `reprise : 60 images jouées sans plantage (${resumed.crash ?? "ok"}), temps réel ${resumed.realAfter} s`);
let rows = await log();
const r1 = rows[0];
check(rows.length === 1 && r1.outcome === "met" && r1.day === 3 && r1.attempt === 1 && r1.resumed === true && r1.arrived === 3 && r1.served === r1.goal, `ligne 1 : ${JSON.stringify({ o: r1?.outcome, d: r1?.day, s: r1?.served, g: r1?.goal, a: r1?.arrived, res: r1?.resumed })}`);
check(r1.realSec >= 12 && r1.realSec < 60 && r1.gameSec > 0, `durées : réel ${r1.realSec} s, jeu ${r1.gameSec} s`);

// 3. Jour 4 : recommencer depuis la pause → « restart » ; puis deux échecs → essais 1 et 2
const day4 = await g(async () => {
  const G = window.__game; const { ui } = await import("/src/ui/store.ts");
  const d = G.save.day;
  G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9;
  G.update(0.5); G.restartDay(); G.svc.spawnT = 1e9;
  G.update(0.5); G.endDay();
  G.startService(); G.svc.spawnT = 1e9; G.update(0.5); G.endDay();
  return d;
});
rows = await log();
check(day4 === 4 && rows.length === 4, `jour ${day4} : 3 lignes de plus (${rows.length} au total)`);
check(rows.slice(1).map((r) => `${r.outcome}/${r.attempt}`).join(",") === "restart/1,failed/1,failed/2", `issues et essais : ${rows.slice(1).map((r) => `${r.outcome}/${r.attempt}`).join(",")}`);
check(rows.slice(1).every((r) => r.day === 4 && r.resumed === false && r.served === 0), "lignes du jour 4 : jour, pas de reprise, 0 servi");

// 4. Réglages : compte, exports JSON et CSV téléchargés et relus, effacement confirmé
await g(async () => { const G = window.__game; G.quitToMenu(); const { openSettings } = await import("/src/ui/screens.tsx"); openSettings(); });
await p.waitForSelector(".playlog", { timeout: 6000 });
const n = await g(() => document.querySelector(".playlog").dataset.playlog);
check(n === "4", `Réglages : ${n} services notés`);
const [dj] = await Promise.all([p.waitForEvent("download"), p.click('[data-playlog-export="json"]')]);
const json = JSON.parse(readFileSync(await dj.path(), "utf8"));
check(dj.suggestedFilename() === "pixel-bistro-playlog.json" && json.kind === "playlog" && json.rows.length === 4, `export JSON : ${dj.suggestedFilename()}, ${json.rows?.length} lignes`);
const [dc] = await Promise.all([p.waitForEvent("download"), p.click('[data-playlog-export="csv"]')]);
const csv = readFileSync(await dc.path(), "utf8").trim().split("\n");
check(csv.length === 5 && csv[0].startsWith("at,slot,day,"), `export CSV : ${csv.length - 1} lignes, en-tête « ${csv[0].slice(0, 30)}… »`);
await p.screenshot({ path: "docs/screens/playlog-settings.png" });
p.once("dialog", (d) => d.dismiss());
await p.click("[data-playlog-clear]");
check((await log()).length === 4, "effacement refusé : journal intact");
p.once("dialog", (d) => d.accept());
await p.click("[data-playlog-clear]");
await p.waitForFunction(() => document.querySelector(".playlog")?.dataset.playlog === "0", null, { timeout: 3000 }).catch(() => {});
check((await log()).length === 0 && await g(() => document.querySelector('[data-playlog-export="json"]').disabled), "effacement accepté : journal vide, exports désactivés");

check(!logs.length, `aucune erreur console (${logs.length})${logs.length ? " : " + logs.slice(0, 3).join(" | ") : ""}`);
await b.close();
console.log(fails.length ? `\n${fails.length} échec(s)` : "\nplaylog : tout OK");
process.exit(fails.length ? 1 : 0);
