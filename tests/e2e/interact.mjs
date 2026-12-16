// e2e collisions / interactions (jeu réel dans Chromium) : serveur `npx vite --port 5173` lancé, puis `node tests/e2e/interact.mjs`.
//  1. aucun pick à travers un mur ; pick correct par le passe-plat
//  2. chaque emplacement (planche, plaques, friteuses, four, gaufrier, mixeur, assemblage, îlot, passe) : poser puis reprendre
//  3. mode tactile B : marche vers chaque nœud (escalier/étage compris) sans jamais être dans un solide
//  4. sprint avec une touche remappée ; 5. la cible tactile mémorisée est oubliée une fois hors de portée
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const logs = [];
p.on("console", (m) => { if (m.type() === "error") logs.push("ERR " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message));
await p.goto(process.env.URL ?? "http://localhost:5173/"); await p.waitForFunction("window.__ready === true");
await p.evaluate(async () => { window.__L = await import("/src/world/layout.ts"); window.__settings = await import("/src/core/settings.ts"); window.__input = (await import("/src/core/input.ts")).input; });
const res = await p.evaluate(() => {
  const G = window.__game, L = window.__L, out = {};
  G.ensureSystems(); const s = G.save; s.day = 22; s.completed = 21; s.money = 5000;
  s.upgrades = ["grill2", "fryer2", "grill4", "tables_a", "tables_b", "tables_c", "terrace", "upstairs", "hands2", "hands3"];
  G.loadSave(s, 1); G.startService(); G.svc.spawnT = 1e9; G.update(0.016);
  const cam = G["cam"];
  const aimFrom = (x, z, y, tx, ty, tz) => { G.p.x = x; G.p.z = z; G.p.y = y; cam.position.set(x, y + 1.55, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(true); return G.pick(); };
  // 1. murs
  const crate = G.kitchen.byId.get("crate_patty").hit.position;
  out.throughWall = aimFrom(-2.0, -3.4, 0, crate.x, crate.y, crate.z) === null;
  const pass = G.kitchen.slots.find((x) => x.id === "pass1").hitMesh.position;
  out.passFromKitchen = aimFrom(0.1, -1.5, 0, pass.x, pass.y, pass.z)?.slot?.id === "pass1";
  out.passFromDining = aimFrom(0.1, -3.6, 0, pass.x, pass.y, pass.z)?.slot?.id === "pass1";
  // 2. poser / reprendre sur chaque emplacement actif
  const items = { board: { type: "tomato", state: "raw" }, grill: { type: "patty", state: "raw" }, fryer: { type: "potato", state: "chopped" }, oven: { type: "dough", state: "raw" }, waffle: { type: "batter", state: "raw" }, blender: { type: "icecream", state: "done" }, assembly: { type: "cola", state: "done" }, island: { type: "cola", state: "done" }, pass: { type: "cola", state: "done" } };
  const fails = [];
  for (const sl of G.kitchen.slots.filter((x) => !x.off)) {
    const h = sl.hitMesh.position; let stand = null;
    for (let r = 0.5; r <= 2.0 && !stand; r += 0.1) for (let a = 0; a < 36 && !stand; a++) { const x = h.x + Math.cos(a * Math.PI / 18) * r, z = h.z + Math.sin(a * Math.PI / 18) * r; if (z > -2.6 && z < 2.6 && L.isFree(x, z, 0, G.solids) && aimFrom(x, z, 0, h.x, h.y, h.z)?.slot === sl) stand = { x, z }; }
    if (!stand) { fails.push(sl.id + " : aucune position d'où le viser"); continue; }
    G.held.length = 0; G.held.push({ ...items[sl.station], q: 1 }); G.active = 0;
    G.doUse(G.pick());
    if (!sl.item || G.held.length) { fails.push(sl.id + " : pose impossible"); continue; }
    if (sl.phase === "cook") { sl.t = 999; G.kitchen.update(0.016, G.ctx, () => {}, () => {}); }
    if (sl.kind === "board") { for (let i = 0; i < 3; i++) G.doUse(G.pick()); }
    G.doUse(G.pick());
    if (sl.item || G.held.length !== 1) fails.push(sl.id + " : reprise impossible (" + sl.phase + ")");
  }
  out.slotsTested = G.kitchen.slots.filter((x) => !x.off).length; out.slotFails = fails;
  G.held.length = 0; G.renderHeld();
  // 3. mode B : chaque nœud disponible, depuis le précédent
  const S = window.__settings; S.updateSettings({ controls: "touchB" });
  G.p.x = L.START.x; G.p.z = L.START.z; G.p.y = 0;
  const nodeRes = [];
  for (let i = 0; i < L.NAV_NODES.length; i++) {
    const n = L.NAV_NODES[i]; if (!L.nodeAvailable(n, s.upgrades)) continue;
    G.view.node = i; let inside = 0, t = 0;
    for (; t < 25; t += 0.05) { G.update(0.05); if (!L.isFree(G.p.x, G.p.z, G.p.y, G.solids, L.PLAYER_R - 0.01)) inside++; if (Math.hypot(G.p.x - n.x, G.p.z - n.z) < 0.08 && Math.abs(G.p.y - L.heightAt(n.x, n.z, G.p.y, true)) < 0.05) break; }
    nodeRes.push({ id: n.id, ok: t < 25, s: +t.toFixed(1), dansUnSolide: inside, y: +G.p.y.toFixed(2) });
  }
  out.modeB = nodeRes;
  // 5. cible mémorisée hors de portée → oubliée
  const pi = L.NAV_NODES.findIndex((n) => n.id === "prep"); G.view.node = pi; for (let k = 0; k < 200; k++) G.update(0.05);
  G.target = { st: G.kitchen.byId.get("board"), slot: G.kitchen.slots.find((x) => x.id === "board") };
  G.view.node = L.NAV_NODES.findIndex((n) => n.id === "room"); for (let k = 0; k < 200; k++) G.update(0.05);
  out.staleTargetCleared = G.target === null;
  S.updateSettings({ controls: "pc" });
  return out;
});
// 4. sprint remappé (vrais événements clavier)
const sprint = await p.evaluate(async () => {
  const G = window.__game, S = window.__settings, I = window.__input;
  S.updateSettings({ keys: { ...S.getSettings().keys, sprint: ["ShiftRight"] } });
  const speed = async (codes) => { G.p.x = 2.4; G.p.z = -5.2; G.p.y = 0; G.p.yaw = Math.PI / 2; G.p.vx = G.p.vz = 0; I.keys.clear(); for (const c of codes) I.keys.add(c); for (let k = 0; k < 10; k++) G.update(0.05); const x0 = G.p.x; for (let k = 0; k < 4; k++) G.update(0.05); I.keys.clear(); return +((x0 - G.p.x) / 0.2).toFixed(2); };
  const r = { walk: await speed(["KeyW"]), shiftLeftIgnored: await speed(["KeyW", "ShiftLeft"]), shiftRight: await speed(["KeyW", "ShiftRight"]) };
  S.updateSettings({ keys: JSON.parse(JSON.stringify(S.DEFAULT_KEYS)) });
  return r;
}).catch((e) => ({ erreur: String(e) }));
console.log(JSON.stringify({ ...res, sprint }, null, 1));
const okB = res.modeB.every((n) => n.ok && n.dansUnSolide === 0);
const ok = res.throughWall && res.passFromKitchen && res.passFromDining && res.slotFails.length === 0 && okB && res.staleTargetCleared && sprint.shiftRight > 3.9 && sprint.shiftLeftIgnored < 3.2;
console.log(ok ? "INTERACT : OK" : "INTERACT : ÉCHEC");
console.log(logs.slice(0, 8).join("\n") || "no console errors");
await b.close();
process.exit(ok ? 0 : 1);
