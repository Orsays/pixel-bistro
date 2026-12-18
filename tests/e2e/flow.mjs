// Session longue : 30 jours accélérés (service simulé, bilan, boutique, cinématiques, fin d'acte, finale), mémoire et console.
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1000, height: 600 } });
const logs = []; p.on("console", (m) => { if (m.type() === "error") logs.push("ERR " + m.text()); }); p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message + "\n" + (e.stack || "").split("\n").slice(0, 3).join("\n")));
await p.goto("http://localhost:5173/"); await p.waitForFunction("window.__ready === true");
await p.evaluate(() => localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "low" }))); await p.reload(); await p.waitForFunction("window.__ready === true");
const res = await p.evaluate(async () => {
  const G = window.__game, st = (await import("/src/ui/store.ts")).ui; const out = { screens: [], geoms: [], heap: [] };
  G.newGame("Long", 0, 3);
  for (let day = 1; day <= 30; day++) {
    G.save.day = day; G.save.money += 400; if (day % 5 === 0) for (const e of ["mirabelle", "gaston"]) { if (G.save.emp[e]) G.save.emp[e].order = G.save.emp[e].order; }
    G.showDayCine(); G.startService();
    for (let i = 0; i < 900; i++) G.update(0.05);
    G.ds.served = 999; G.t = G.def.length;
    for (let i = 0; i < 900 && G.phase !== "idle"; i++) G.update(0.05);
    if (st.get().screen !== "dayEnd") { out.screens.push("day" + day + ":" + st.get().screen); continue; }
    G.afterDayEnd(); const sc = st.get().screen; if (sc === "cine") { out.screens.push("day" + day + ":endcine"); G.afterEndCine(); }
    if (st.get().screen === "finale") out.screens.push("finale@" + day);
    if (day % 10 === 0) { out.geoms.push(G.pipe.renderer.info.memory.geometries); out.heap.push(Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6)); }
  }
  // dialogue de visite avec choix
  G.showDayCine(); G.startService(); G.onVisit("renard3"); out.dialog = !!st.get().dialog; G.closeDialog("a", "renard3");
  out.found = G.docsFound().length; out.completed = G.save.completed; out.endless = G.save.endless.unlocked; out.day = G.save.day;
  return out;
});
console.log(JSON.stringify(res)); console.log(logs.slice(0, 10).join("\n") || "no console errors"); await b.close();
