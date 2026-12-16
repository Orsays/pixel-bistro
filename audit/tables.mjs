// Diagnostic « on ne voit pas les tables » : lance un service au jour N, place le joueur à l'entrée de la salle,
// relève l'état 3D des tables (visibilité, parent, matériau, boîte englobante) et fait une capture.
// Usage (serveur `npx vite --port 5173` lancé) : node audit/tables.mjs [jour] [sortie.png]
import { chromium } from "playwright";
const [,, day = "5", out = "audit/tables.png"] = process.argv;
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [];
p.on("console", (m) => { if (["error", "warning"].includes(m.type())) logs.push(m.type() + ": " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR: " + e.message));
await p.goto("http://localhost:5173/");
await p.evaluate(() => { localStorage.clear(); localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "low" })); });
await p.reload();
await p.waitForFunction("window.__ready === true", null, { timeout: 30000 });
const info = await p.evaluate(async (d) => {
  const G = window.__game;
  G.newGame("Test", 0, 3); G.save.day = d; G.save.completed = d - 1; G.startService(); G.tut.on = false;
  G.p.x = 0.3; G.p.z = -2.9; G.p.yaw = 0; G.p.pitch = -0.25;
  await new Promise((r) => setTimeout(r, 1200));
  const THREE_box = (g) => { const bb = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }; g.traverse((o) => { if (o.geometry) { o.geometry.computeBoundingBox(); const bx = o.geometry.boundingBox; ["x", "y", "z"].forEach((k, i) => { bb.min[i] = Math.min(bb.min[i], bx.min[k]); bb.max[i] = Math.max(bb.max[i], bx.max[k]); }); } }); return bb.min.map((v, i) => `${v.toFixed(2)}..${bb.max[i].toFixed(2)}`).join(" "); };
  const tables = Object.entries(G.world.tableGroups).map(([id, g]) => ({ id, visible: g.visible, inScene: !!g.parent, meshes: g.children.length,
    mats: g.children.map((m) => `${m.material?.type}:${m.material?.visible}`).join(","), box: THREE_box(g) }));
  return { day: G.save.day, phase: G.phase, upgrades: G.save.upgrades, active: G.svc ? Object.keys(G.svc.tablesRT).length : -1, player: [G.p.x, G.p.y, G.p.z].map((v) => +v.toFixed(2)), tables };
}, +day);
await p.screenshot({ path: out });
// Les tables visibles sont-elles réellement dessinées ? Capture avec / sans T1+T2 + projection écran de leur centre.
const proj = await p.evaluate(() => {
  const G = window.__game; const out = {};
  for (const id of ["T1", "T2"]) { const t = G.world.tableGroups[id]; const v = { x: id === "T1" ? -1.4 : 0.2, y: 0.75, z: -4.3 }; const THREE = Object.getPrototypeOf(G.cam.position).constructor; const w = new THREE(v.x, v.y, v.z).project(G.cam); out[id] = [+w.x.toFixed(2), +w.y.toFixed(2), +w.z.toFixed(3)]; }
  out.cam = [G.cam.position.x, G.cam.position.y, G.cam.position.z].map((v) => +v.toFixed(2)); out.rot = [G.cam.rotation.x, G.cam.rotation.y].map((v) => +v.toFixed(2));
  return out;
});
const withT = await p.screenshot();
await p.evaluate(() => { const G = window.__game; G.world.tableGroups.T1.visible = false; G.world.tableGroups.T2.visible = false; });
await p.waitForTimeout(500);
const withoutT = await p.screenshot({ path: out.replace(".png", "-sans.png") });
console.log("projection (NDC, visible si |x|,|y| < 1 et z < 1) :", JSON.stringify(proj));
console.log("captures identiques avec/sans tables :", withT.equals(withoutT), "| tailles", withT.length, withoutT.length);
console.log(JSON.stringify(info, null, 1).slice(0, 400));
console.log(logs.slice(0, 10).join("\n") || "no console issues");
await b.close();
