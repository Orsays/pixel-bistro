// E2E journal de parties (phase 2 / lots 12-13), dans le vrai jeu : une ligne par service (réussi, raté, recommencé,
// abandonné), reprise d'une sauvegarde de mi-journée (compteurs, clients, argent gagné et progression de quête gardés ;
// un échec après la reprise rend l'état d'avant-service), écran Réglages : compte, exports JSON et CSV (vrais
// téléchargements), effacement confirmé.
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
const steady = "steady_hands"; // quête « commandes parfaites », disponible dès le jour 3

// 1. Jour 3 : 3 clients arrivent (vrai code : 2 fenêtre, 1 table), 2 servis, 25 € gagnés, 3 commandes parfaites (quête),
//    sauvegarde de mi-journée, puis retour au menu (abandon noté)
const before = await g(async (q) => {
  const G = window.__game; const { ui } = await import("/src/ui/store.ts");
  G.newGame("Log", 0, 1, false); Object.assign(G.save, { day: 3, completed: 2, tutorialDone: true });
  G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9;
  const money0 = G.save.money;
  G.svc.spawnWindow(); G.svc.spawnWindow(); G.svc.spawnTable();
  for (let i = 0; i < 40; i++) G.update(0.1);
  G.ds.served = 2; G.realT = 12; G.save.money += 25;
  for (let i = 0; i < 3; i++) G.questEvent({ type: "order", perfect: true, combo: false });
  const prog = G.save.quests.q[q]?.prog?.[0] ?? 0;
  const ok = G.saveMidDay();
  const s = JSON.parse(localStorage.getItem("pixelbistro.slot.1"));
  G.quitToMenu();
  return { ok, money0, prog, arrived: G.ds.arrived, saved: s._midDayStats, real: s._midDayReal, baseMoney: s.money, liveMoney: s._midDayLive?.money, liveProg: s._midDayLive?.quests?.q?.[q]?.prog?.[0] };
}, steady);
check(before.ok && before.arrived === 3, `3 clients comptés à l'arrivée (${before.arrived})`);
check(before.saved?.served === 2 && before.saved?.arrived === 3 && before.real === 12, `sauvegarde : compteurs écrits (servis ${before.saved?.served}, arrivés ${before.saved?.arrived}, ${before.real} s)`);
check(before.prog === 3 && before.baseMoney === before.money0 && before.liveMoney === before.money0 + 25 && before.liveProg === 3,
  `sauvegarde : état d'avant-service (${before.baseMoney} €) + état réel à part (${before.liveMoney} €, quête ${before.liveProg}/5)`);
let rows = await log();
check(rows.length === 1 && rows[0].outcome === "quit" && rows[0].served === 2 && rows[0].day === 3, `retour au menu en plein service : abandon noté (${rows[0]?.outcome})`);

// 2. Reprise : compteurs, clients, argent et quête rendus ; 60 images sans plantage ; fin de journée réussie
const resumed = await g(async (q) => {
  const G = window.__game; const { loadSlot } = await import("/src/core/save.ts"); const { ui } = await import("/src/ui/store.ts");
  G.loadSave(loadSlot(1), 1, false); G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9;
  const r = { served: G.ds.served, arrived: G.ds.arrived, real: G.realT, resumed: G.resumed, money: G.save.money, prog: G.save.quests.q[q]?.prog?.[0] ?? 0, snapMoney: G.snap.money, snapLive: G.snap._midDayLive };
  const inScene = G.svc.custs.filter((c) => c.rig && c.rig.root.parent).length;
  const seats = Object.values(G.svc.tablesRT).flatMap((t) => t.seats).filter(Boolean).concat(G.svc.winSpots.filter(Boolean));
  r.custs = G.svc.custs.length; r.inScene = inScene; r.linked = seats.length > 0 && seats.every((c) => G.svc.custs.includes(c));
  let crash = null; try { for (let i = 0; i < 60; i++) G.update(0.1); } catch (e) { crash = String(e); }
  r.crash = crash; r.realAfter = Math.round(G.realT);
  for (let i = 0; i < 2; i++) G.questEvent({ type: "order", perfect: true, combo: false });
  G.ds.served = G.def.goal; G.endDay();
  r.doneStep = G.save.quests.q[q]?.step ?? 0; r.moneyEnd = G.save.money;
  return r;
}, steady);
check(resumed.served === 2 && resumed.arrived === 3 && resumed.real === 12 && resumed.resumed, `reprise : compteurs rendus (servis ${resumed.served}, arrivés ${resumed.arrived}, ${resumed.real} s)`);
check(resumed.money === before.money0 + 25 && resumed.prog === 3, `reprise : argent gagné le matin gardé (${resumed.money} €) et quête à ${resumed.prog}/5 (avant : perdus)`);
check(resumed.snapMoney === before.money0 && resumed.snapLive === undefined, `reprise : instantané = état d'avant-service (${resumed.snapMoney} €)`);
check(resumed.custs === 3 && resumed.inScene === 3 && resumed.linked, `reprise : ${resumed.inScene}/${resumed.custs} clients visibles, places liées aux mêmes clients (${resumed.linked})`);
check(resumed.crash === null && resumed.realAfter >= 17, `reprise : 60 images sans plantage (${resumed.crash ?? "ok"}), temps réel ${resumed.realAfter} s`);
check(resumed.doneStep >= 1, `quête : 3 + 2 commandes parfaites = étape « cinq » validée (étape ${resumed.doneStep})`);
rows = await log();
const r1 = rows[1];
check(rows.length === 2 && r1.outcome === "met" && r1.day === 3 && r1.attempt === 1 && r1.resumed === true && r1.arrived === 3 && r1.served === r1.goal, `ligne « réussi » : ${JSON.stringify({ o: r1?.outcome, d: r1?.day, s: r1?.served, g: r1?.goal, a: r1?.arrived, res: r1?.resumed })}`);
check(r1.realSec >= 17 && r1.realSec < 60 && r1.gameSec > 0, `durées : réel ${r1.realSec} s, jeu ${r1.gameSec} s`);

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
check(day4 === 4 && rows.length === 5, `jour ${day4} : 3 lignes de plus (${rows.length} au total)`);
check(rows.slice(2).map((r) => `${r.outcome}/${r.attempt}`).join(",") === "restart/1,failed/1,failed/2", `issues et essais : ${rows.slice(2).map((r) => `${r.outcome}/${r.attempt}`).join(",")}`);

// 3b. Après 2 échecs, « continuer avec l'aide » (bouton du bilan) : ligne « skip », essai 2, jour suivant
const skip = await g(async () => { const G = window.__game; const d = G.save.day; G.assistSkip(); return { d, next: G.save.day }; });
rows = await log();
check(rows.length === 6 && rows[5].outcome === "skip" && rows[5].day === 4 && rows[5].attempt === 2 && skip.next === 5, `aide acceptée : ligne ${rows[5]?.outcome}/${rows[5]?.attempt}, jour ${skip.d} → ${skip.next}`);

// 4. Échec APRÈS une reprise : argent et ingrédient rare utilisé le matin sont rendus (avant : rare perdu)
const fail = await g(async () => {
  const G = window.__game; const { loadSlot } = await import("/src/core/save.ts"); const { ui } = await import("/src/ui/store.ts");
  const { addItem, countItem } = await import("/src/systems/inventory.ts");
  Object.assign(G.save, { day: 15, completed: 14, fails: 0 }); // cave ouverte dès le jour 15
  addItem(G.save.inventory, "rare_honey", 1, G.save.day, "test"); G.persist();
  const money0 = G.save.money;
  G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9;
  G.openCellarPanel(); const used = G.cellarUse("rare_honey"); G.closeCellar();
  G.save.money += 30; G.saveMidDay();
  G.quitToMenu();
  G.loadSave(loadSlot(1), 1, false); G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9;
  const mid = { money: G.save.money, honey: countItem(G.save.inventory, "rare_honey"), active: G.raresUsed().length };
  G.update(0.5); G.endDay();
  return { money0, used, mid, money: G.save.money, honey: countItem(G.save.inventory, "rare_honey") };
});
check(fail.used && fail.mid.money === fail.money0 + 30 && fail.mid.honey === 0 && fail.mid.active === 1, `reprise : ${fail.mid.money} €, miel utilisé (0 en stock, 1 actif) — pas de duplication`);
check(fail.money === fail.money0 && fail.honey === 1, `échec après la reprise : ${fail.money} € (= avant-service), miel rendu (${fail.honey})`);

// 5. Réglages : compte, exports JSON et CSV téléchargés et relus, effacement confirmé
rows = await log();
await g(async () => { const G = window.__game; G.quitToMenu(); const { openSettings } = await import("/src/ui/screens.tsx"); openSettings(); });
await p.waitForSelector(".playlog", { timeout: 6000 });
const n = await g(() => document.querySelector(".playlog").dataset.playlog);
check(n === String(rows.length) && rows.length === 8, `Réglages : ${n} services notés (abandon, aide et échec du jour 15 compris)`);
const [dj] = await Promise.all([p.waitForEvent("download"), p.click('[data-playlog-export="json"]')]);
const json = JSON.parse(readFileSync(await dj.path(), "utf8"));
check(dj.suggestedFilename() === "pixel-bistro-playlog.json" && json.kind === "playlog" && json.rows.length === rows.length, `export JSON : ${dj.suggestedFilename()}, ${json.rows?.length} lignes`);
const [dc] = await Promise.all([p.waitForEvent("download"), p.click('[data-playlog-export="csv"]')]);
const csv = readFileSync(await dc.path(), "utf8").trim().split("\n");
check(csv.length === rows.length + 1 && csv[0].startsWith("at,slot,day,"), `export CSV : ${csv.length - 1} lignes, en-tête « ${csv[0].slice(0, 30)}… »`);
await p.screenshot({ path: "docs/screens/playlog-settings.png" });
p.once("dialog", (d) => d.dismiss());
await p.click("[data-playlog-clear]");
check((await log()).length === rows.length, "effacement refusé : journal intact");
p.once("dialog", (d) => d.accept());
await p.click("[data-playlog-clear]");
await p.waitForFunction(() => document.querySelector(".playlog")?.dataset.playlog === "0", null, { timeout: 3000 }).catch(() => {});
check((await log()).length === 0 && await g(() => document.querySelector('[data-playlog-export="json"]').disabled), "effacement accepté : journal vide, exports désactivés");

check(!logs.length, `aucune erreur console (${logs.length})${logs.length ? " : " + logs.slice(0, 3).join(" | ") : ""}`);
await b.close();
console.log(fails.length ? `\n${fails.length} échec(s)` : "\nplaylog : tout OK");
process.exit(fails.length ? 1 : 0);
