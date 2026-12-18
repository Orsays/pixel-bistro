// e2e logique de jeu (phase E) : serveur `npx vite --port 5173` FRAÎCHEMENT lancé, puis `node tests/e2e/logic.mjs`.
// Sauvegardes, découvertes, panne/réparation, plats rapportés, vaisselle jetée, déblocage du mode infini,
// transitions d'écran (menu → cinématique → service → bilan → boutique/équipe/carte/journal/collection/réglages → jour suivant → mode infini),
// et erreur fatale (boucle arrêtée + écran d'erreur, plus d'erreur avalée).
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 1000, height: 600 } });
const logs = [];
p.on("console", (m) => { if (m.type() === "error" && !m.text().includes("TEST-CRASH")) logs.push("ERR " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message));
await p.goto(process.env.URL ?? "http://localhost:5173/"); await p.waitForFunction("window.__ready === true");
await p.evaluate(() => { localStorage.clear(); localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "low" })); });
await p.reload(); await p.waitForFunction("window.__ready === true");
await p.evaluate(async () => { window.__st = (await import("/src/ui/store.ts")).ui; window.__save = await import("/src/core/save.ts"); window.__input = (await import("/src/core/input.ts")).input; window.__data = await import("/src/data/story.ts"); });
const R = {};
const check = (k, v) => { R[k] = v; };

// ---- 1. transitions d'écran (jour 1 → jour 2)
const tr = await p.evaluate(() => {
  const G = window.__game, st = window.__st, seq = [];
  const sc = () => st.get().screen;
  G.newGame("Logique", 0, 2); seq.push(sc());         // cine
  G.startService(); seq.push(sc());      // play
  G.ds.served = 99; G.t = G.def.length; for (let i = 0; i < 1000 && G.phase !== "idle"; i++) G.update(0.05);
  seq.push(sc());   // dayEnd
  G.afterDayEnd(); seq.push(sc());       // shop
  return { seq, day: G.save.day, saved: window.__save.loadSlot(2)?.day };
});
await p.waitForTimeout(400); // laisse React rendre l'écran avant de cliquer
check("transitions jour 1", tr.seq.join(" → ") === "cine → play → dayEnd → shop" && tr.day === 2 && tr.saved === 2 ? "ok" : tr);
for (const [btn, screen] of [["Équipe", "team"], ["Carte", "map"], ["Journal", "journal"], ["Collection", "collection"]]) {
  await p.getByRole("button", { name: btn, exact: true }).first().click(); await p.waitForTimeout(150);
  const got = await p.evaluate(() => window.__st.get().screen);
  await p.getByRole("button", { name: "Retour" }).last().click(); await p.waitForTimeout(150);
  const back = await p.evaluate(() => window.__st.get().screen);
  check("écran " + screen, got === screen && back === "shop" ? "ok" : { got, back });
}
await p.getByRole("button", { name: /Paramètres/ }).first().click(); await p.waitForTimeout(150);
const setg = await p.evaluate(() => window.__st.get().screen); await p.getByRole("button", { name: "Retour" }).last().click(); await p.waitForTimeout(150);
check("écran settings", setg === "settings" && (await p.evaluate(() => window.__st.get().screen)) === "shop" ? "ok" : setg);
await p.getByRole("button", { name: /Jour suivant/ }).click(); await p.waitForTimeout(150);
check("jour suivant → cinématique", (await p.evaluate(() => window.__st.get().screen)) === "cine" ? "ok" : "ÉCHEC");

// ---- 2. quitter en plein service : la journée non terminée n'est pas sauvegardée
R["quitter en plein service"] = await p.evaluate(() => {
  const G = window.__game; G.startService(); const before = G.save.money; G.save.money += 123; G.ds.earned = 123;
  G.persist(); G.quitToMenu(); const s = window.__save.loadSlot(2);
  return s.money === before && s.day === 2 ? "ok" : { saved: s.money, before };
});

// ---- 3. note dorée : sauvegardée tout de suite, conservée après un échec et après « recommencer »
R["note dorée conservée"] = await p.evaluate(() => {
  const G = window.__game, s = window.__save.loadSlot(2); s.day = 6; s.completed = 5; G.loadSave(s, 2); G.showDayCine(); G.startService();
  if (!G.notes.length) return "aucune note ce jour-là (test non concluant)";
  const id = G.notes[0].id; G.collect(id);
  const savedNow = !!window.__save.loadSlot(2).inventory.items["doc_" + id];
  G.restartDay(); const afterRestart = G.docsFound().includes(id);
  G.ds.served = 0; G.t = G.def.length; for (let i = 0; i < 1000 && G.phase !== "idle"; i++) G.update(0.05);
  const afterFail = !window.__st.get().dayEnd.met && G.docsFound().includes(id) && !!window.__save.loadSlot(2).inventory.items["doc_" + id];
  return savedNow && afterRestart && afterFail ? "ok" : { savedNow, afterRestart, afterFail };
});

// ---- 4. panne de plaque : retirée des cibles pendant la panne, rétablie après
R["panne puis réparation"] = await p.evaluate(() => {
  const G = window.__game; G.startService(); const sl = G.kitchen.find("grill")[0], h = sl.hitMesh;
  G.kitchen.setBroken(sl, 0.5); const during = !G.kitchen.targets.includes(h) && sl.off;
  for (let i = 0; i < 20; i++) G.kitchen.update(0.05, G.ctx, () => {}, () => {});
  const after = G.kitchen.targets.includes(h) && !sl.off && sl.broken === 0;
  return during && after ? "ok" : { during, after };
});

// ---- 5. serveur : plats non servis (clients partis) rapportés au passe-plat
R["plats rapportés"] = await p.evaluate(() => {
  const G = window.__game, s = G.save; s.day = 22; s.upgrades = ["tables_a", "tables_b"]; s.emp.mirabelle = { hired: true, level: 1, mood: 0.8, order: "dining", bond: 1 };
  G.loadSave(s, 2); G.startService(); G.svc.spawnT = 1e9;
  const e = G.emps.list.find((x) => x.def.id === "mirabelle"); const dish = { type: "plate", state: "raw", parts: ["bun:raw", "patty:cooked", "tomato:chopped"], q: 1 };
  e.carry = [dish]; e.task = { type: "serve", table: "T1" }; e.back = [{ x: e.def.home[0], z: e.def.home[1] }];
  G.emps.finishWork(e); for (let i = 0; i < 200 && e.task; i++) G.update(0.05);
  const onPass = G.kitchen.slots.some((x) => (x.station === "pass" || x.station === "island") && x.item === dish);
  return onPass && e.carry.length === 0 ? "ok" : { onPass, carry: e.carry.length, task: e.task };
});

// ---- 6. vaisselle sale jetée : vers la plonge (plus perdue) ; assiettes de la veille non reportées
R["vaisselle jetée → plonge"] = await p.evaluate(() => {
  const G = window.__game; G.startService(); const p0 = G.plates;
  G.held.push({ type: "dirty", state: "raw", parts: ["x", "x"], q: 1 }); G.active = 0; window.__input.press("drop"); G.update(0.016);
  for (let i = 0; i < 80; i++) G.update(0.05);
  return G.plates === p0 + 2 ? "ok" : { p0, now: G.plates };
});
R["assiettes en retour remises à zéro"] = await p.evaluate(() => { const G = window.__game; G.svc.pendingPlates.push(3, 4); G.startService(); return G.svc.pendingPlates.length === 0 ? "ok" : "ÉCHEC"; });

// ---- 7. « continuer avec l'aide de l'équipe » au jour 30 débloque le mode infini, puis entrée en mode infini
R["aide jour 30 → mode infini"] = await p.evaluate(() => {
  const G = window.__game, s = G.save; s.day = 30; s.completed = 29; s.fails = 2; G.loadSave(s, 2); G.startService();
  G.ds.served = 0; G.t = G.def.length; for (let i = 0; i < 1000 && G.phase !== "idle"; i++) G.update(0.05);
  G.assistSkip(); if (window.__st.get().screen === "cine") G.afterEndCine();
  const ok = G.save.endless.unlocked && window.__save.loadSlot(2).endless.unlocked;
  G.quitToMenu(); return ok ? "ok" : { unlocked: G.save.endless.unlocked };
});
await p.waitForTimeout(300); await p.getByRole("button", { name: "Service sans fin" }).click(); await p.waitForTimeout(150); await p.locator(".slotbtn").nth(1).click(); await p.waitForTimeout(150);
R["entrée mode infini"] = await p.evaluate(() => { const G = window.__game; return G.endless && G.save.day >= 31 && window.__st.get().screen === "cine" ? "ok" : { endless: G.endless, day: G.save.day }; });

// ---- 8. erreur fatale : boucle arrêtée + écran d'erreur (plus d'erreur avalée)
await p.evaluate(() => { const G = window.__game; G.startService(); G.svc.update = () => { throw new Error("TEST-CRASH"); }; });
await p.waitForTimeout(500);
R["erreur fatale"] = await p.evaluate(() => { const t0 = window.__game.time; return new Promise((res) => setTimeout(() => res(window.__game.crashed && !!document.querySelector(".screen.crash") && window.__game.time === t0 ? "ok" : { crashed: window.__game.crashed, ui: !!document.querySelector(".screen.crash") }), 300)); });

console.log(JSON.stringify(R, null, 1));
const ok = Object.values(R).every((v) => v === "ok");
console.log(ok ? "LOGIC : OK" : "LOGIC : ÉCHEC");
console.log(logs.slice(0, 8).join("\n") || "no console errors");
await b.close(); process.exit(ok ? 0 : 1);
