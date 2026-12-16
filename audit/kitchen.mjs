// Lisibilité / accessibilité des postes de cuisine (état jour 22, tout débloqué).
// Pour chaque cible : point libre de la cuisine le plus proche d'où la cible est utilisable (rayon joueur 0,3), visée du centre, puis
//  - pick : le rayon du jeu (G.pick, portée 3,1 m) sélectionne-t-il bien cette cible ?
//  - visible % : part de 27 points de la hitbox dont le rayon n'est pas coupé par le décor AVANT d'entrer dans la boîte
//  - px : surface de la hitbox projetée à l'écran (480×270)
// + chevauchements de hitboxes (volume > 0) + captures depuis les points de vue du mode B.
// Usage : serveur `npx vite --port 5173`, puis `node audit/kitchen.mjs [prefixe-captures]`.
import { writeFileSync } from "node:fs";
import { chromium as pw } from "playwright";
const shots = process.argv[2];
const b = await pw.launch({ executablePath: process.env.PW_CHROME || undefined, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const logs = [];
p.on("console", (m) => { if (["error", "warning"].includes(m.type())) logs.push(m.type() + ": " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR: " + e.message));
await p.goto(process.env.URL ?? "http://localhost:5173/"); await p.waitForFunction("window.__ready === true", null, { timeout: 30000 });
await p.evaluate(async () => { window.__layout = await import("/src/world/layout.ts"); });
const res = await p.evaluate(() => {
  const G = window.__game; G.ensureSystems(); const s = G.save;
  s.playerName = "Audit"; s.day = 22; s.completed = 21; s.money = 3000;
  s.upgrades = ["grill2", "fryer2", "grill4", "kitchenxl", "tables_a", "tables_b", "tables_c", "sauces", "combo"];
  G.loadSave(s, 1); G.startService(); G.svc.spawnT = 1e9; G.update(0.016); G.pipe.setOptions({ height: 270 });
  const K = G.kitchen, cam = G["cam"], V = cam.position.constructor;
  const R = 0.3, solids = G.solids.filter((so) => so.y0 < 1.2);
  const free = (x, z) => solids.every((so) => { const cx = Math.max(so.x0, Math.min(x, so.x1)), cz = Math.max(so.z0, Math.min(z, so.z1)); return Math.hypot(x - cx, z - cz) >= R; });
  const inside = (x, z) => x > -3.2 && x < 3.2 && z > -2.6 && z < 2.6; // le cuisinier travaille depuis la cuisine
  const occluders = []; G.world.scene.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || o.userData.target) return; let v = o; while (v) { if (!v.visible) return; v = v.parent; } if (o.material && o.material.visible === false) return; occluders.push(o); });
  const ray = G.raycaster;
  const entry = (o, d, mn, mx) => { let t0 = 0, t1 = 1e9; for (const k of ["x", "y", "z"]) { const inv = 1 / d[k]; let a = (mn[k] - o[k]) * inv, c = (mx[k] - o[k]) * inv; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); } return t0 <= t1 ? t0 : null; };
  const rows = [];
  const boxes = [];
  const all = [...K.stations.filter((st) => st.hit && K.targets.includes(st.hit) && st.kind !== "table").map((st) => ({ name: st.id, h: st.hit, st })),
    ...K.slots.filter((sl) => !sl.off).map((sl) => ({ name: sl.id, h: sl.hitMesh, st: K.byId.get(sl.station), slot: sl }))];
  for (const t of all) {
    const h = t.h, c = h.position, sc = h.scale;
    const mn = new V(c.x - sc.x / 2, c.y - sc.y / 2, c.z - sc.z / 2), mx = new V(c.x + sc.x / 2, c.y + sc.y / 2, c.z + sc.z / 2);
    boxes.push({ name: t.name, mn, mx });
    // Point de travail : le plus proche (≤ 2,2 m ; la portée du rayon du jeu est 3,1 m depuis l'œil) d'où le poste est utilisable (pick correct et ≥ 80 % visible) ;
    // à défaut, le meilleur candidat rencontré.
    const evalAt = (x, z) => {
      G.p.x = x; G.p.z = z; G.p.y = 0; // le jeu vérifie la portée depuis la position du joueur (REACH)
      cam.position.set(x, 1.55, z); cam.lookAt(c); cam.updateMatrixWorld(true);
      const got = G.pick();
      const ok = !!got && got.st === t.st && (t.slot ? got.slot === t.slot : !got.slot);
      let vis = 0, n = 0;
      for (const fx of [-0.35, 0, 0.35]) for (const fy of [-0.35, 0, 0.35]) for (const fz of [-0.35, 0, 0.35]) {
        const tp = new V(c.x + fx * sc.x, c.y + fy * sc.y, c.z + fz * sc.z); const d = tp.clone().sub(cam.position).normalize();
        const te = entry(cam.position, d, mn, mx); if (te === null) continue; n++;
        ray.set(cam.position, d); ray.far = 10; const hit = ray.intersectObjects(occluders, false)[0];
        if (!hit || hit.distance >= te - 0.03) vis++;
      }
      return { ok, got, vis: Math.round(100 * vis / Math.max(1, n)) };
    };
    let best = null, chosen = null;
    outer: for (let r = 0.35; r <= 2.2; r += 0.1) for (let a = 0; a < 36; a++) {
      const x = c.x + Math.cos(a * Math.PI / 18) * r, z = c.z + Math.sin(a * Math.PI / 18) * r;
      if (!inside(x, z) || !free(x, z)) continue;
      const e = { x, z, r, ...evalAt(x, z) };
      if (!best || (e.ok && !best.ok) || (e.ok === best.ok && e.vis > best.vis)) best = e;
      if (e.ok && e.vis >= 80) { chosen = e; break outer; }
    }
    if (!best) { rows.push({ name: t.name, stand: null }); continue; }
    if (!chosen) chosen = best;
    best = chosen; evalAt(best.x, best.z); // caméra replacée pour la mesure de surface
    const pickOk = best.ok, got = best.got, vis = best.vis, n = 100;
    // surface écran
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const X of [mn.x, mx.x]) for (const Y of [mn.y, mx.y]) for (const Z of [mn.z, mx.z]) { const q = new V(X, Y, Z).project(cam); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    const W = G.pipe.width, Hh = G.pipe.height; const cl = (v) => Math.max(-1, Math.min(1, v));
    const px = Math.round(((cl(x1) - cl(x0)) / 2 * W) * ((cl(y1) - cl(y0)) / 2 * Hh));
    rows.push({ name: t.name, at: `${best.x.toFixed(2)},${best.z.toFixed(2)}`, stand: +best.r.toFixed(2), pick: pickOk ? "ok" : "ÉCHEC→" + (got ? (got.slot?.id ?? got.st.id) : "rien"), visible: Math.round(100 * vis / n), px });
  }
  // notes dorées (collectibles) : hitbox cubique centrée 0,12 m au-dessus de l'emplacement
  const NH = window.__layout.NOTE_HIT ?? 0.5;
  (window.__layout.NOTE_SPOTS ?? []).forEach(([x, y, z], i) => boxes.push({ name: "note" + i, mn: new V(x - NH / 2, y + 0.12 - NH / 2, z - NH / 2), mx: new V(x + NH / 2, y + 0.12 + NH / 2, z + NH / 2) }));
  const overlaps = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const A = boxes[i], B = boxes[j]; const ox = Math.min(A.mx.x, B.mx.x) - Math.max(A.mn.x, B.mn.x), oy = Math.min(A.mx.y, B.mx.y) - Math.max(A.mn.y, B.mn.y), oz = Math.min(A.mx.z, B.mx.z) - Math.max(A.mn.z, B.mn.z); if (ox > 0.001 && oy > 0.001 && oz > 0.001) overlaps.push(`${A.name} × ${B.name} (${ox.toFixed(2)}×${oy.toFixed(2)}×${oz.toFixed(2)})`); }
  // captures depuis les vues « postes » du mode B
  const views = { crates: [-1.3, 0.1, Math.PI / 2, -0.3], prep: [-1.0, 1.0, Math.PI, -0.4], cook: [0.8, 0.9, Math.PI, -0.4], drinks: [1.5, 0.9, -Math.PI / 2, -0.3], dessert: [1.5, -1.0, -Math.PI / 2 - 0.3, -0.3], assembly: [-0.3, -1.2, 0, -0.4], overview: [0.9, 0.5, Math.PI, -0.15] };
  const pngs = {};
  for (const [k, [x, z, yaw, pitch]] of Object.entries(views)) { cam.position.set(x, 1.55, z); cam.rotation.set(pitch, yaw, 0, "YXZ"); cam.updateMatrixWorld(true); G.pipe.render(G.world.scene, cam, 1); pngs[k] = G.canvas.toDataURL("image/png"); }
  return { rows, overlaps, pngs };
});
const pad = (s, n) => String(s).padEnd(n);
console.log(pad("cible", 16) + pad("joueur x,z", 13) + pad("dist", 6) + pad("pick", 22) + pad("visible%", 10) + "px");
for (const r of res.rows) console.log(pad(r.name, 16) + pad(r.at ?? "", 13) + pad(r.stand ?? "AUCUN", 6) + pad(r.pick ?? "", 22) + pad(r.visible ?? "", 10) + (r.px ?? ""));
const fails = res.rows.filter((r) => r.pick !== "ok").length, hidden = res.rows.filter((r) => r.visible < 60).length;
console.log(`\nRésumé : ${res.rows.length} cibles, pick en échec : ${fails}, visibles < 60 % : ${hidden}, chevauchements : ${res.overlaps.length}`);
if (res.overlaps.length) console.log("Chevauchements :\n  " + res.overlaps.join("\n  "));
if (shots) { for (const [k, v] of Object.entries(res.pngs)) writeFileSync(`${shots}-${k}.png`, Buffer.from(v.split(",")[1], "base64")); console.log("captures :", Object.keys(res.pngs).map((k) => `${shots}-${k}.png`).join(" ")); }
console.log(logs.slice(0, 8).join("\n") || "console : aucune erreur/warning");
await b.close();
