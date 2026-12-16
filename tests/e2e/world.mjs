// E2E monde (phase 2 / lot 2) : revérifie DANS LE JEU les points de AUDIT_PHASE1.md (collisions, escalier, étage,
// occlusion, Tab, sprint remappable, mode tactile B). Les tests unitaires (tests/collision.test.ts) couvrent les
// fonctions pures ; ici on passe par la vraie boucle G.update et de vrais événements clavier.
// Remplace audit/collide.mjs et audit/stairs2.mjs (qui affichaient des positions sans verdict, Linux uniquement).
// Usage : npm run e2e -- world   (ou node tests/e2e/world.mjs avec un serveur sur E2E_URL / localhost:5173)
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const logs = [], fails = [];
const check = (ok, msg) => { console.log((ok ? "OK   " : "FAIL ") + msg); if (!ok) fails.push(msg); };
p.on("console", (m) => { if (m.type() === "error") logs.push("ERR " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message));
await p.goto(process.env.E2E_URL ?? "http://localhost:5173/");
await p.waitForFunction("window.__ready === true");
await p.evaluate(() => localStorage.clear());
await p.reload(); await p.waitForFunction("window.__ready === true");
const g = (fn, a) => p.evaluate(fn, a);

// Partie avec l'étage acheté, sans clients (on teste le déplacement et la visée).
await g(async () => {
  const G = window.__game; const { ui } = await import("/src/ui/store.ts");
  const S = await import("/src/core/settings.ts"); window.__S = S;
  G.newGame("Monde", 0, 1); G.save.upgrades.push("upstairs"); G.startService(); ui.set({ screen: "play" });
  G.refreshWorld(); G.svc.spawnT = 1e9; G.paused = false; G.update(0.016);
  const key = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? "keydown" : "keyup", { code: c }));
  window.T = {
    key,
    place: (x, z, yaw, y = 0) => { G.p.x = x; G.p.z = z; G.p.yaw = yaw; G.p.y = y; G.p.pitch = 0; G.p.vx = G.p.vz = 0; },
    run: (secs, dt = 1 / 60) => { for (let i = 0; i < Math.round(secs / dt); i++) { G.svc.spawnT = 1e9; G.update(dt); } },
    walk: (keys, secs, dt) => { keys.forEach((k) => key(k, true)); window.T.run(secs, dt); keys.forEach((k) => key(k, false)); G.update(1 / 60); },
    pos: () => ({ x: +G.p.x.toFixed(2), z: +G.p.z.toFixed(2), y: +G.p.y.toFixed(2) }),
    hitOf: (tg) => (tg ? (tg.slot ? tg.slot.hitMesh : tg.st.hit) : null),
    aim: (m) => { const ax = m.position.x - G.p.x, az = m.position.z - G.p.z, ay = m.position.y - (G.p.y + 1.55); G.p.yaw = Math.atan2(-ax, -az); G.p.pitch = Math.atan2(ay, Math.hypot(ax, az)); },
  };
});
const st = await g(() => ({ phase: window.__game.phase, active: true, up: window.__game.save.upgrades.includes("upstairs") }));
check(st.phase === "running" && st.up, `service démarré avec l'étage (${st.phase})`);

// 1. Poubelle solide : placé sur son centre, le joueur est repoussé hors de sa boîte.
const trash = await g(async () => {
  const L = await import("/src/world/layout.ts"); const { place, run, pos } = window.T;
  place(L.TRASH.x, L.TRASH.z, 0); run(0.1); const q = pos();
  const dx = Math.max(0, Math.abs(q.x - L.TRASH.x) - 0.22), dz = Math.max(0, Math.abs(q.z - L.TRASH.z) - 0.22);
  return { q, gap: +Math.hypot(dx, dz).toFixed(3) };
});
check(trash.gap >= 0.29, `poubelle solide : joueur repoussé à ${trash.gap} m de sa boîte (${JSON.stringify(trash.q)})`);

// 2. Escalier : depuis la salle on rejoint le couloir, on monte à l'étage, on redescend.
const stairs = await g(() => {
  const { place, walk, pos } = window.T; const out = {};
  place(-1.2, -3.6, Math.PI / 2); walk(["KeyW"], 2.0); out.corridor = pos();   // vers -x, le long de l'entrée
  window.__game.p.yaw = 0; walk(["KeyW"], 6.0); out.top = pos();      // vers -z : montée
  window.__game.p.yaw = Math.PI; walk(["KeyW"], 6.0); out.down = pos();      // vers +z : descente
  place(-1.2, -3.6, Math.PI / 2); walk(["KeyW"], 2.0); window.__game.p.yaw = 0; walk(["KeyW", "ShiftLeft"], 4.0, 0.05); out.sprintLowFps = pos();
  return out;
});
check(stairs.corridor.x < -2.5, `entrée de l'escalier atteinte depuis la salle (x=${stairs.corridor.x}, avant : bloqué à -1,85)`);
check(stairs.top.y > 2.6 && stairs.top.z < -8.5, `montée jusqu'à l'étage (${JSON.stringify(stairs.top)})`);
check(stairs.down.y < 0.1 && stairs.down.z > -4.2, `redescente en salle (${JSON.stringify(stairs.down)})`);
check(stairs.sprintLowFps.y > 2.6, `montée au sprint à 20 i/s (${JSON.stringify(stairs.sprintLowFps)})`);

// 3. Étage : les murs retiennent le joueur (avant : marche jusqu'à z≈-25,8 dans le vide).
const upper = await g(async () => {
  const L = await import("/src/world/layout.ts"); const { place, walk, pos } = window.T;
  // z = -9,3 : couloir libre entre la rambarde (z > -8,6) et les tables U1–U3 (z < -10,15) → seul le mur arrête.
  place(0, -9.3, -Math.PI / 2, L.UPPER_Y); walk(["KeyW"], 3.0); const east = pos();
  place(0, -9.3, Math.PI / 2, L.UPPER_Y); walk(["KeyW"], 3.0); const west = pos();
  place(0, -9.6, 0, L.UPPER_Y); walk(["KeyW", "ShiftLeft"], 3.0, 0.05); const north = pos();
  return { east, west, north };
});
// Arrêt CONTRE le mur (x ≈ ±2,9 = mur ±3,2 − rayon 0,3), pas avant (table) ni après (vide).
check(upper.east.x >= 2.8 && upper.east.x <= 2.95 && upper.east.y > 2.6, `mur est de l'étage (${JSON.stringify(upper.east)})`);
check(upper.west.x <= -2.8 && upper.west.x >= -2.95 && upper.west.y > 2.6, `mur ouest de l'étage (${JSON.stringify(upper.west)})`);
check(upper.north.z <= -11.4 && upper.north.z >= -12.0 && upper.north.y > 2.6, `banc / mur nord de l'étage, au sprint (${JSON.stringify(upper.north)})`);

// 4. Occlusion : un poste de la cuisine à portée mais derrière le mur n'est pas visable depuis la salle ;
//    le même poste est visable depuis la cuisine (témoin positif).
const occ = await g(async () => {
  const G = window.__game, L = await import("/src/world/layout.ts"); const { place, run, aim, hitOf } = window.T;
  const P = { x: -2.3, z: -3.3 };
  const cand = G.kitchen.targets.filter((m) => m.position.x < -1.3 && m.position.z > -2.6 && m.position.y > 0.6 && m.position.y < 1.4 && Math.hypot(m.position.x - P.x, m.position.z - P.z) <= L.REACH - 0.1)
    .sort((a, c) => Math.hypot(a.position.x - P.x, a.position.z - P.z) - Math.hypot(c.position.x - P.x, c.position.z - P.z));
  const m = cand[0]; if (!m) return { err: "aucun poste candidat derrière le mur" };
  place(P.x, P.z, 0); run(0.05); aim(m); run(0.3);
  const through = hitOf(G.target) === m, anyThrough = !!G.target;
  // Contre-épreuve : sans occluders, la même visée atteint le poste → c'est bien le mur qui bloquait.
  const occ0 = G.occ; G.occ = []; run(0.3); const withoutWalls = hitOf(G.target) === m; G.occ = occ0; run(0.05);
  // Témoin : depuis la cuisine, 0,9 m devant le poste, du côté du centre de la cuisine (assemblage + îlot)
  const ref = G.kitchen.slots.filter((s) => s.station === "assembly" || s.station === "island");
  const cx = ref.reduce((a, s) => a + s.x, 0) / ref.length, cz = ref.reduce((a, s) => a + s.z, 0) / ref.length;
  let dx = cx - m.position.x, dz = cz - m.position.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  place(m.position.x + dx * 0.9, m.position.z + dz * 0.9, 0); run(0.05); aim(m); run(0.3);
  return { id: m.userData.target.st.id, dist: +Math.hypot(m.position.x - P.x, m.position.z - P.z).toFixed(2), through, anyThrough, withoutWalls, fromKitchen: hitOf(G.target) === m };
});
if (occ.err) check(false, occ.err);
else {
  check(!occ.through && !occ.anyThrough, `poste « ${occ.id} » à ${occ.dist} m derrière le mur : non visable depuis la salle`);
  check(occ.withoutWalls, `contre-épreuve : sans les murs, « ${occ.id} » serait visé (l'occlusion est bien la cause)`);
  check(occ.fromKitchen, `témoin : « ${occ.id} » visable depuis la cuisine`);
}

// 4 bis. Priorité des notes dorées : une note posée SUR l'îlot l'emporte sur l'îlot (la contre-épreuve ci-dessus
// couvre l'inverse : une note 1,9 m derrière l'évier ne vole plus la visée).
const noteOnIsland = await g(async () => {
  const G = window.__game; const { place, run, aim, hitOf } = window.T; const n = G.notes[0]; if (!n) return { err: "aucune note dorée ce jour" };
  const isl = G.kitchen.byId.get("island").slots[0]?.hitMesh; if (!isl) return { err: "emplacement d'îlot introuvable" };
  // note au centre de la hitbox de l'emplacement (donc « posée dessus »)
  n.hit.position.set(isl.position.x, isl.position.y, isl.position.z); n.hit.updateMatrixWorld(true);
  place(isl.position.x, isl.position.z - 1.4, 0); run(0.05); G.p.yaw = 0; aim(n.hit); run(0.3);
  const tg = G.target; return { id: tg?.st.id ?? null, note: hitOf(tg) === n.hit };
});
if (noteOnIsland.err) check(false, noteOnIsland.err);
else check(noteOnIsland.note, `note posée sur l'îlot prioritaire (cible : ${noteOnIsland.id})`);

// 5. Tab ouvre / ferme les tickets (avant : ui.set({}), rien ne se passait).
const tab = await g(() => {
  const G = window.__game, { key } = window.T; const r = [G.ticketsOpen];
  key("Tab", true); G.update(1 / 60); key("Tab", false); G.update(1 / 60); r.push(G.ticketsOpen);
  key("Tab", true); G.update(1 / 60); key("Tab", false); G.update(1 / 60); r.push(G.ticketsOpen);
  return r;
});
check(tab[0] === false && tab[1] === true && tab[2] === false, `Tab bascule les tickets (${tab.join(" → ")})`);

// 6. Sprint remappable : la touche configurée accélère, l'ancienne touche codée en dur non.
const sprint = await g(() => {
  const G = window.__game, S = window.__S, { place, walk } = window.T, keys0 = S.getSettings().keys;
  const speed = (ks) => { place(1.6, -4.0, 0); ks.forEach((k) => window.T.key(k, true)); window.T.run(0.4); const v = Math.hypot(G.p.vx, G.p.vz); ks.forEach((k) => window.T.key(k, false)); G.update(1 / 60); return +v.toFixed(2); };
  const r = { walk: speed(["KeyW"]), shiftDefault: speed(["KeyW", "ShiftLeft"]) };
  S.updateSettings({ keys: { ...keys0, sprint: ["KeyQ"] } });
  r.remapped = speed(["KeyW", "KeyQ"]); r.shiftAfter = speed(["KeyW", "ShiftLeft"]);
  S.updateSettings({ keys: keys0 }); void walk;
  return r;
});
check(sprint.shiftDefault > sprint.walk + 0.8, `sprint par défaut (Maj) : ${sprint.walk} → ${sprint.shiftDefault} m/s`);
check(sprint.remapped > sprint.walk + 0.8 && sprint.shiftAfter < sprint.walk + 0.2, `sprint remappé sur Q : Q ${sprint.remapped} m/s, Maj ${sprint.shiftAfter} m/s`);

// 7. Mode tactile B : le trajet vers un nœud respecte collisions et escalier (avant : lerp à travers tout, y = 0).
const modeB = await g(async () => {
  const G = window.__game, S = window.__S, L = await import("/src/world/layout.ts"), { place, run, pos } = window.T;
  S.updateSettings({ controls: "touchB" });
  const idx = (id) => L.NAV_NODES.findIndex((n) => n.id === id);
  const go = (id) => { G.view.node = idx(id); let ok = true; for (let i = 0; i < 25 * 60; i++) { G.svc.spawnT = 1e9; G.update(1 / 60); if (!L.isFree(G.p.x, G.p.z, G.p.y, G.solids, L.PLAYER_R - 0.02)) ok = false; } const n = L.NAV_NODES[idx(id)]; const q = pos(); return { q, d: +Math.hypot(q.x - n.x, q.z - n.z).toFixed(2), free: ok }; };
  place(L.NAV_NODES[idx("window")].x, L.NAV_NODES[idx("window")].z, 0); G.view.node = idx("window"); G.nav.node = -1; run(0.5);
  const up = go("upper"), back = go("window"), room = go("room");
  S.updateSettings({ controls: "pc" });
  return { up, back, room };
});
check(modeB.up.d < 0.2 && modeB.up.q.y > 2.6 && modeB.up.free, `mode B → étage par l'escalier, sans traverser de solide (${JSON.stringify(modeB.up)})`);
check(modeB.back.d < 0.2 && modeB.back.q.y < 0.1 && modeB.back.free, `mode B → retour en cuisine (${JSON.stringify(modeB.back)})`);
check(modeB.room.d < 0.2 && modeB.room.free, `mode B → nœud « room » (ne chevauche plus T2) (${JSON.stringify(modeB.room)})`);

check(logs.length === 0, "aucune erreur console" + (logs.length ? " : " + logs.slice(0, 5).join(" | ") : ""));
await b.close();
console.log(fails.length ? `${fails.length} échec(s)` : "Tout est OK");
process.exit(fails.length ? 1 : 0);
