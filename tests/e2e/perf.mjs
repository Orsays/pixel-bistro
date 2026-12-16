// Mesure triangles / draw calls / mémoire dans une scène avancée.
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto("http://localhost:5173/"); await p.waitForFunction("window.__ready === true");
await p.evaluate(() => { localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "high" })); });
await p.reload(); await p.waitForFunction("window.__ready === true");
const r = await p.evaluate(async () => {
  const G = window.__game; G.ensureSystems(); const s = G.save; s.day = 22; s.money = 3000;
  s.upgrades = ["grill2", "fryer2", "tables_a", "tables_b", "terrace", "tables_c", "upstairs", "roof", "plants", "frames", "garland", "rug", "jukebox", "kitchenxl"];
  for (const id of ["mirabelle", "gaston", "cannelle", "pepin", "bouchon"]) s.emp[id] = { hired: true, level: 1, mood: 0.8, order: id === "mirabelle" ? "dining" : "both", bond: 1 };
  G.loadSave(s, 1); G.showDayCine(); G.startService(); for (let i = 0; i < 1400; i++) G.update(0.05);
  G.pipe.renderer.info.autoReset = false; G.pipe.renderer.info.reset(); G.pipe.render(G.world.scene, G.cam, 1);
  const i = G.pipe.renderer.info;
  const t0 = performance.now(); for (let k = 0; k < 30; k++) G.pipe.render(G.world.scene, G.cam, k); G.pipe.renderer.getContext().finish();
  const ms = (performance.now() - t0) / 30; const out = { drawCalls: i.render.calls / 31, triangles: Math.round(i.render.triangles / 31), geometries: i.memory.geometries, textures: i.memory.textures, msPerFrameSoftware: Math.round(ms) };
  return out;
});
console.log(JSON.stringify(r)); await b.close();
