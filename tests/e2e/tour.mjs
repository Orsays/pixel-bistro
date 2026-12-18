// Visite guidée : état avancé (jour 22, toutes extensions, équipe) + écrans de menus + émulation tactile.
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const logs = [];
async function open(opts = {}) {
  const ctx = await b.newContext(opts); const p = await ctx.newPage();
  p.on("console", (m) => { if (m.type() === "error") logs.push("ERR " + m.text()); });
  p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message + "\n" + (e.stack || "").split("\n").slice(0, 3).join("\n")));
  await p.goto("http://localhost:5173/"); await p.waitForFunction("window.__ready === true"); await p.waitForTimeout(400);
  await p.evaluate(() => { localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "high" })); });
  return p;
}
const p = await open({ viewport: { width: 1280, height: 720 } });
await p.reload(); await p.waitForFunction("window.__ready === true");
const shot = (n) => p.screenshot({ path: `docs/screens/${n}.png` });
await p.evaluate(() => {
  const G = window.__game; G.ensureSystems(); const s = G.save;
  s.playerName = "Test"; s.day = 22; s.completed = 21; s.money = 3000; s.rep = 60;
  s.upgrades = ["grill2", "fryer2", "timer", "knife", "hands2", "speed1", "grill4", "kitchenxl", "tables_a", "comfort", "tables_b", "terrace", "tables_c", "upstairs", "roof", "sauces", "combo", "plants", "frames", "garland", "rug", "jukebox", "training"];
  const orders = { mirabelle: "dining", gaston: "both", cannelle: "both", pepin: "dishes", bouchon: "both" };
  for (const id of Object.keys(orders)) s.emp[id] = { hired: true, level: 1, mood: 0.8, order: orders[id], bond: 1.5 };
  s.inventory = { items: { doc_c01: 1, doc_c02: 1, doc_c03: 1, doc_c09: 1 }, order: ["doc_c01", "doc_c02", "doc_c03", "doc_c09"], unseen: [], log: [] };
  G.loadSave(s, 1); G.showDayCine();
  window.sim = (n) => { for (let i = 0; i < n * 20; i++) G.update(0.05); };
  window.cam = (x, y, z, yaw, pitch) => { G.p.x = x; G.p.y = y; G.p.z = z; G.p.yaw = yaw; G.p.pitch = pitch; G.update(0.016); };
});
await p.waitForTimeout(1200); await shot("t1-cine22");
await p.evaluate(() => { window.__game.startService(); window.sim(70); });
await p.evaluate(() => window.cam(0.9, 0, 0.5, Math.PI, -0.15)); await p.waitForTimeout(500); await shot("t2-kitchen-full");
await p.evaluate(() => window.cam(0.4, 0, -3.4, 0.0, -0.1)); await p.waitForTimeout(500); await shot("t3-dining");
await p.evaluate(() => window.cam(3.6, 0.08, -5.5, -Math.PI / 2 + 0.5, -0.15)); await p.waitForTimeout(500); await shot("t4-terrace");
await p.evaluate(() => window.cam(-2.7, 2.7, -9.2, -0.3, -0.12)); await p.waitForTimeout(500); await shot("t5-upstairs");
await p.evaluate(() => { const G = window.__game; G.p.x = 1.4; G.p.z = 1; G.p.y = 0; G.endDay(); }); await p.waitForTimeout(600); await shot("t6-dayend");
console.log("custs", await p.evaluate(() => window.__game.svc.custs.length), "money", await p.evaluate(() => window.__game.save.money));
for (const sc of ["shop", "team", "collection", "settings", "map", "journal"]) { await p.evaluate((s) => window.__ui?.(s), sc); }
await p.evaluate(async () => { const m = await import("/src/ui/store.ts"); window.__st = m.ui; });
for (const sc of ["shop", "team", "collection", "settings", "journal"]) { await p.evaluate((s) => window.__st.set({ screen: s }), sc); await p.waitForTimeout(400); await shot("t7-" + sc); }
// tactile mode B
const m = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
await m.evaluate(() => { localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, controls: "touchB", resolution: 180, quality: "auto" })); });
await m.reload(); await m.waitForFunction("window.__ready === true");
await m.evaluate(() => { const G = window.__game; G.newGame("Mobi", 0, 2); });
await m.waitForTimeout(800); await m.evaluate(() => window.__game.startService()); await m.waitForTimeout(1500);
await m.screenshot({ path: "docs/screens/m1-touchB.png" });
await m.tap(".arrow.r"); await m.waitForTimeout(1500); await m.screenshot({ path: "docs/screens/m2-touchB-next.png" });
console.log(logs.slice(0, 12).join("\n") || "no console errors");
await b.close();
