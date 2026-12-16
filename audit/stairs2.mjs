import chromium from "@sparticuz/chromium";
import { chromium as pw } from "playwright-core";
const b = await pw.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], headless: true });
const p = await b.newPage({ viewport: { width: 480, height: 270 } });
await p.goto("http://127.0.0.1:5173/"); await p.waitForFunction("window.__ready === true", null, { timeout: 30000 });
console.log(JSON.stringify(await p.evaluate(() => {
  const G = window.__game; G.newGame("Audit", 0, 1); G.save.upgrades.push("upstairs"); G.startService(); G.svc.spawnT = 1e9;
  const key = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? "keydown" : "keyup", { code: c }));
  const run = (s, dt = 0.016) => { for (let i = 0; i < s / dt; i++) G.update(dt); };
  const place = (x, z, yaw) => { G.p.x = x; G.p.z = z; G.p.yaw = yaw; G.p.y = 0; G.p.vx = G.p.vz = 0; };
  const pos = () => [+G.p.x.toFixed(2), +G.p.z.toFixed(2), +G.p.y.toFixed(2)];
  const out = {};
  // 1) Depuis la salle, approche réelle de l'escalier : on longe z=-3.1 vers -x (yaw=pi/2 => avant = -x)
  place(-1.2, -3.1, Math.PI / 2); key("KeyW", true); run(3); key("KeyW", false); out.approachAlongZ31 = pos();
  // 2) Essais en descendant depuis x=-1.6, z de -3.0 à -3.5
  out.tries = [-3.0, -3.1, -3.2, -3.3, -3.5].map((z) => { place(-1.4, z, Math.PI / 2); key("KeyW", true); run(2); key("KeyW", false); return { z, end: pos() }; });
  // 3) Étage : on place le joueur en haut de l'escalier et on marche vers le fond (-z) puis vers +x
  place(-2.7, -8.0, 0); G.p.y = 2.6; key("KeyW", true); run(6); key("KeyW", false); out.upperWalkBack = pos();
  place(0, -10.6, -Math.PI / 2); G.p.y = 2.7; key("KeyW", true); run(6); key("KeyW", false); out.upperWalkRight = { end: pos(), note: "mur x=3.2/3.45 ; au-delà = vide" };
  // 4) Interaction avec une table de l'étage depuis le sol (hitbox 1.4 de haut centrée à y+0.85)
  return out;
}), null, 1));
await b.close();
