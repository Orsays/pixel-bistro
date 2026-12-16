// Vérification en navigateur du moteur de ressenti (lot 2). Mesure image par image : secousse caméra, hit-stop,
// pop de l'objet pris en main, réactivité des déplacements pendant un hit-stop, « Réduire les mouvements », FPS.
// Usage (serveur `npx vite --port 5173` lancé) : node audit/feel.mjs
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [];
p.on("console", (m) => { if (m.type() === "error" || (m.type() === "warning" && !/GL Driver|CONTEXT_LOST/.test(m.text()))) logs.push(m.type() + ": " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR: " + e.message));
await p.goto("http://localhost:5173/");
await p.evaluate(() => { localStorage.clear(); localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "low", controls: "pc" })); });
await p.reload();
await p.waitForFunction("window.__ready === true", null, { timeout: 30000 });
await p.evaluate(() => { const G = window.__game; G.newGame("Test", 0, 3); G.save.day = 5; G.save.completed = 4; G.save.tutorialDone = true; G.startService(); G.tut.on = false; });
await p.waitForTimeout(600);

// Échantillonne N images (requestAnimationFrame) en lisant l'état du jeu après chaque image.
const sample = (fn, frames = 40) => p.evaluate(({ src, frames }) => new Promise((res) => {
  const f = new Function("G", "return (" + src + ")(G)"); const out = []; let n = 0;
  const tick = () => { out.push(f(window.__game)); if (++n >= frames) res(out); else requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}), { src: fn.toString(), frames });

const R = {};
// 1) Secousse : écart de la caméra rendue par rapport à la position du joueur, après « cooked » (palier large).
await p.evaluate(() => window.__game.onKitchenEvent("cooked", { station: "grill", type: "patty" }));
const PX = 0.0047; // radians par pixel (270 px de haut, champ de 72°)
const sh = await sample((G) => Math.max(Math.abs(G.cam.rotation.x - G.p.pitch), Math.abs(G.cam.rotation.y - G.p.yaw)), 50);
R.secousse = { max_px: +(Math.max(...sh) / PX).toFixed(2), fin_px: +(sh.at(-1) / PX).toFixed(3), images_avant_repos: sh.findIndex((v, i) => i > 2 && v < 1e-9) };
await p.waitForTimeout(400);
await p.evaluate(() => window.__game.onKitchenEvent("chopHit", { n: 1 }));
const shc = await sample((G) => Math.max(Math.abs(G.cam.rotation.x - G.p.pitch), Math.abs(G.cam.rotation.y - G.p.yaw)), 30);
R.secousse_couteau = { max_px: +(Math.max(...shc) / PX).toFixed(2) };

// 2) Hit-stop : l'horloge de la journée avance-t-elle moins pendant ~40 ms, puis normalement ?
const hs = await p.evaluate(() => new Promise((res) => {
  const G = window.__game; const t0 = G.t; G.onKitchenEvent("collected"); const steps = [];
  let last = G.t, n = 0; const tick = () => { steps.push(+(G.t - last).toFixed(5)); last = G.t; if (++n < 12) requestAnimationFrame(tick); else res({ steps, total: G.t - t0 }); };
  requestAnimationFrame(tick);
}));
R.hitstop = hs;

// 3) Réactivité : le joueur avance-t-il pendant un hit-stop ? (touche maintenue)
await p.keyboard.down("KeyW");
const mv = await p.evaluate(() => new Promise((res) => {
  const G = window.__game; const z0 = G.p.z; G.onKitchenEvent("collected");
  let n = 0; const tick = () => { if (++n < 6) requestAnimationFrame(tick); else res({ dz_cm: +((G.p.z - z0) * 100).toFixed(1), active: window.__game ? true : false }); };
  requestAnimationFrame(tick);
}));
await p.keyboard.up("KeyW");
R.deplacement_pendant_hitstop = mv;

// 4) Pop de l'objet pris en main (vraie interaction de cuisine : bac à steaks).
await p.evaluate(() => { const G = window.__game; G.held.length = 0; G.renderHeld(); G.kitchen.use({ st: G.kitchen.byId.get("crate_patty") }, G.ctx); });
const pop = await sample((G) => +(G.heldGroup.children[0]?.scale.x ?? 0).toFixed(3), 25);
R.pop_echelle = { min: Math.min(...pop), max: Math.max(...pop), fin: pop.at(-1), base: 1.05 };

// 5) Réduire les mouvements : plus de secousse ni de pop.
// (même appel que Game.applySettings ; l'import dynamique de settings.ts depuis la page crée une 2e instance du module)
await p.waitForTimeout(400);
await p.evaluate(() => window.__feel.configure({ reduceMotion: true }));
await p.evaluate(() => { const G = window.__game; G.onKitchenEvent("cooked", { station: "grill", type: "patty" }); G.held.length = 0; G.renderHeld(); G.kitchen.use({ st: G.kitchen.byId.get("crate_bun") }, G.ctx); });
const sh2 = await sample((G) => ({ a: Math.max(Math.abs(G.cam.rotation.x - G.p.pitch), Math.abs(G.cam.rotation.y - G.p.yaw)), s: G.heldGroup.children[0]?.scale.x ?? 0, ts: window.__feel.timeScale }), 20);
R.reduire_mouvements = { secousse_max_px: +(Math.max(...sh2.map((x) => x.a)) / PX).toFixed(3), echelle_max: Math.max(...sh2.map((x) => x.s)), hitstop: sh2.some((x) => x.ts < 1) };
await p.evaluate(() => window.__feel.configure({ reduceMotion: false }));

// 6) Rafale (fatigue + perf) : 40 coups de couteau en 2 s, FPS moyen mesuré.
const fps = await p.evaluate(() => new Promise((res) => {
  const G = window.__game; let n = 0, t0 = performance.now(), frames = 0;
  const iv = setInterval(() => { G.onKitchenEvent("chopHit", { n: 1 }); if (++n >= 40) clearInterval(iv); }, 50);
  const tick = () => { frames++; if (performance.now() - t0 < 2000) requestAnimationFrame(tick); else res(+(frames / ((performance.now() - t0) / 1000)).toFixed(1)); };
  requestAnimationFrame(tick);
}));
R.fps_rafale_swiftshader = fps;
await p.screenshot({ path: "audit/feel-jeu.png" });
console.log(JSON.stringify(R, null, 1));
console.log(logs.slice(0, 10).join("\n") || "console : aucune erreur");
await b.close();
