import chromium from "@sparticuz/chromium";
import { chromium as pw } from "playwright-core";
const exe = await chromium.executablePath();
const b = await pw.launch({ executablePath: exe, args: [...chromium.args, "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"], headless: true });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
const logs = [];
p.on("console", (m) => { if (["error","warning"].includes(m.type())) logs.push(m.type().toUpperCase()+" "+m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message));
await p.goto("http://127.0.0.1:5173/");
await p.waitForFunction("window.__ready === true", null, { timeout: 30000 });
const res = await p.evaluate(() => {
  const G = window.__game; const out = {};
  G.newGame("Audit", 0, 1); G.save.upgrades.push("upstairs"); G.startService(); G.paused = false;
  G.svc.spawnT = 1e9; // pas de clients : on teste uniquement le déplacement
  const key = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? "keydown" : "keyup", { code: c }));
  const rel = () => ["KeyW","KeyA","KeyS","KeyD","ShiftLeft"].forEach((c) => key(c, false));
  const place = (x, z, yaw, y = 0) => { G.p.x = x; G.p.z = z; G.p.yaw = yaw; G.p.y = y; G.p.vx = G.p.vz = 0; };
  const run = (secs, dt = 0.016) => { for (let i = 0; i < secs / dt; i++) G.update(dt); };
  const pos = () => [+G.p.x.toFixed(3), +G.p.z.toFixed(3), +G.p.y.toFixed(2)];
  // forward = -z quand yaw=0 ; fx=-sin(yaw), fz=-cos(yaw)
  const walk = (keys, secs, dt, sprint) => { keys.forEach((k) => key(k, true)); if (sprint) key("ShiftLeft", true); run(secs, dt); rel(); };
  const px = (G.p.x), pz = G.p.z;
  // A. Coins de la cuisine : on fonce en diagonale puis on cherche à repartir
  const corners = { "coin arrière-gauche cuisine (x-,z+)": [-2.0, 1.2, "KeyW|KeyA", Math.PI], "coin avant-droit cuisine (x+, z-)": [1.8, -1.5, "KeyW|KeyD", 0] };
  out.corners = {};
  // coin : placer le joueur près d'un angle intérieur entre deux meubles et pousser dans l'angle
  const tests = [
    ["angle comptoir sud/droite (x≈2.0,z≈1.4) -> pousse +x+z", 2.0, 1.2, Math.PI, ["KeyW", "KeyD"]],
    ["angle ilot/comptoir gauche (x≈-1.9,z≈-1.5) -> pousse -x-z", -1.8, -1.4, 0, ["KeyW", "KeyA"]],
    ["angle porte pass (x≈1.3,z≈-2.4) -> pousse -z", 1.3, -2.0, 0, ["KeyW"]],
    ["angle pocket poubelle (x≈2.9,z≈-2.2)", 2.0, -2.2, Math.PI / 2, ["KeyW"]],
  ];
  out.cornerTests = tests.map(([name, x, z, yaw, keys]) => {
    place(x, z, yaw); walk(keys, 2.5, 0.016, false); const stuck = pos();
    // tentative de sortie : marche à l'opposé
    const back = keys.map((k) => ({ KeyW: "KeyS", KeyS: "KeyW", KeyA: "KeyD", KeyD: "KeyA" }[k]));
    walk(back, 1.0, 0.016, false); const after = pos();
    return { name, start: [x, z], pushed: stuck, afterEscape: after, moved: +Math.hypot(after[0] - stuck[0], after[1] - stuck[1]).toFixed(2) };
  });
  // B. Glissement le long d'un mur : mur droit de la cuisine x=3.2 ; marche en diagonale (W+D) contre la paroi
  place(2.0, -3.0, Math.PI); // face +z... on marche vers +x contre mur salle x=3.2 (z=-3..)
  place(2.7, -4.0, 0); walk(["KeyW", "KeyD"], 2.0, 0.016, false); const slide1 = pos();
  out.slide = { from: [2.7, -4.0], to: slide1, note: "yaw=0 : W = -z, D = +x ; mur x=3.2/3.45 (mur de salle) ; le déplacement en z doit rester ~ 2*3.0*cos45 si glissement correct" };
  // C. Sprint contre le rail d'escalier (0.1 m d'épaisseur), dt max du jeu (0.05)
  place(-2.7, -5.0, -Math.PI / 2); // regarde vers +x (fx=-sin(-pi/2)=+1)
  walk(["KeyW"], 1.0, 0.05, true); out.railTunnel = { start: [-2.7, -5.0], end: pos(), note: "x doit rester < -2.55 (rail x∈[-2.25,-2.15])" };
  // D. Escalier : monte tout droit depuis le bas
  place(-2.7, -2.9, 0); walk(["KeyW"], 9, 0.016, false); out.stairsUp = pos();
  place(-2.7, -2.9, 0); walk(["KeyW"], 9, 0.05, true); out.stairsUpSprintLowFps = pos();
  // monter puis redescendre
  place(-2.7, -2.9, 0); walk(["KeyW"], 9, 0.016, false); walk(["KeyS"], 9, 0.016, false); out.stairsDown = pos();
  // E. Entrée escalier en diagonale depuis la salle (x=-1.6 -> -2.7)
  place(-1.2, -3.6, Math.PI / 2 + 0.0); // regarde -x (fx=-sin(pi/2)=-1)
  walk(["KeyW"], 2.0, 0.016, false); out.stairEntrySideways = { end: pos(), note: "cible x≈-2.7 (couloir), z≈-3.6" };
  // F. Poubelle : peut-on se tenir sur la poubelle ?
  place(2.75, -2.2, 0); walk(["KeyW"], 0.1, 0.016, false); out.trashStand = { pos: pos(), note: "poubelle en (2.75,-2.2) : si aucune poussée, la hitbox visible n'a pas de collision" };
  // G. Passage porte cuisine/salle (ouverture x∈[1.2,2.4], z=-2.7)
  place(1.8, -1.5, 0); walk(["KeyW"], 2.0, 0.016, false); out.doorway = pos();
  // H. Porte de rue (x=3.2..3.45 mur, ouverture z∈[-6,-5]) sans terrasse
  place(2.6, -5.5, -Math.PI / 2 * -1); // yaw=pi/2 -> fx=-1 ; on veut +x : yaw=-pi/2
  place(2.6, -5.5, -Math.PI / 2); walk(["KeyW"], 1.5, 0.016, false); out.streetDoorNoTerrace = pos();
  // I. Aucune erreur d'exécution
  return out;
});
console.log(JSON.stringify(res, null, 1));
console.log(logs.slice(0, 10).join("\n") || "console: aucune erreur/warning");
await b.close();
