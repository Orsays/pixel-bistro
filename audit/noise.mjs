// Mesure du bruit du rendu (scintillement, transitions de couleur, contours) sur la vue de départ, 480×270.
// Usage : serveur `npx vite --port 5173` lancé, puis `node audit/noise.mjs [prefixe-captures]`
// (ex. `node audit/noise.mjs docs/screens/phaseA-after` → écrit <prefixe>-game.png et <prefixe>-legacy.png).
import { writeFileSync } from "node:fs";
let launch;
try {
  const chromium = (await import("@sparticuz/chromium")).default; const { chromium: pw } = await import("playwright-core");
  launch = async () => pw.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], headless: true });
} catch {
  const { chromium: pw } = await import("playwright");
  // PW_CHROME : chemin d'un Chromium déjà installé si la version attendue par Playwright n'est pas téléchargée
  launch = () => pw.launch({ executablePath: process.env.PW_CHROME || undefined, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], headless: true });
}
const shots = process.argv[2];
const b = await launch();
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const logs = [];
p.on("console", (m) => { if (["error", "warning"].includes(m.type())) logs.push(m.type() + ": " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR: " + e.message));
await p.goto(process.env.URL ?? "http://localhost:5173/"); await p.waitForFunction("window.__ready === true", null, { timeout: 30000 });
const res = await p.evaluate(() => {
  const G = window.__game; G.newGame("Audit", 0, 1); G.startService(); G.svc.spawnT = 1e9; G.update(0.016);
  G.pipe.setOptions({ height: 270 }); // même taille que la mesure d'origine, quels que soient les réglages
  const W = G.pipe.width, H = G.pipe.height;
  const grab = (t) => { G.pipe.render(G.world.scene, G["cam"], t); const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"); x.drawImage(G.canvas, 0, 0); return x.getImageData(0, 0, W, H).data; };
  const png = () => G.canvas.toDataURL("image/png");
  const diff = (a, b2) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b2[i] || a[i+1] !== b2[i+1] || a[i+2] !== b2[i+2]) n++; return +(100 * n / (a.length / 4)).toFixed(2); };
  // transitions horizontales entre pixels voisins de couleur différente (mesure du « bruit » spatial)
  const trans = (a) => { let n = 0; for (let y = 0; y < H; y++) for (let x = 1; x < W; x++) { const i = (y * W + x) * 4, j = i - 4; if (a[i] !== a[j] || a[i+1] !== a[j+1] || a[i+2] !== a[j+2]) n++; } return +(100 * n / (W * H)).toFixed(1); };
  const colors = (a) => { const s = new Set(); for (let i = 0; i < a.length; i += 4) s.add(a[i] << 16 | a[i+1] << 8 | a[i+2]); return s.size; };
  const out = { size: [W, H] };
  // % de contours = pixels qui changent quand on coupe seulement les contours (indépendant de la couleur du trait)
  const measure = (label, o) => {
    G.pipe.setOptions(o); const a = grab(1.0), a2 = grab(1.2);
    G.pipe.setOptions({ outline: 0 }); const a0 = grab(1.0); G.pipe.setOptions({ outline: o.outline });
    out[label] = { opts: { ...o }, "% scintillement (2 images)": diff(a, a2), "% transitions horizontales": trans(a), "% pixels de contour": diff(a, a0), "couleurs distinctes": colors(a) };
  };
  const legacy = { dither: 1, grain: 0.6, vignette: 0.5, outline: 1 };
  measure("ANCIENS DÉFAUTS dith1 grain.6 vig.5 out1", legacy); grab(1.0); const legacyPng = png();
  measure("sans grain", { dither: 1, grain: 0, vignette: 0.5, outline: 1 });
  measure("sans dither ni grain", { dither: 0, grain: 0, vignette: 0.5, outline: 1 });
  measure("ref brief: dith.25 grain.06 vig.1 out.5", { dither: 0.25, grain: 0.06, vignette: 0.1, outline: 0.5 });
  measure("ref brief: dith.15 grain0 vig0 out.35", { dither: 0.15, grain: 0, vignette: 0, outline: 0.35 });
  measure("ref brief: dith.35 grain.12 vig.15 out.65", { dither: 0.35, grain: 0.12, vignette: 0.15, outline: 0.65 });
  measure("outline 0.49", { dither: 0, grain: 0, vignette: 0, outline: 0.49 });
  measure("outline 0.51", { dither: 0, grain: 0, vignette: 0, outline: 0.51 });
  measure("outline 1.0 (sans dither/grain/vig)", { dither: 0, grain: 0, vignette: 0, outline: 1 });
  // réglages réellement appliqués par le jeu (applySettings + réglages par défaut)
  G.applySettings(); G.pipe.setOptions({ height: 270 });
  const { dither, grain, vignette, outline } = G.pipe.opts;
  measure("RÉGLAGES DU JEU (applySettings)", { dither, grain, vignette, outline }); grab(1.0);
  return { out, gamePng: png(), legacyPng };
});
console.log(JSON.stringify(res.out, null, 1));
if (shots) {
  for (const [k, v] of [["game", res.gamePng], ["legacy", res.legacyPng]]) writeFileSync(`${shots}-${k}.png`, Buffer.from(v.split(",")[1], "base64"));
  console.log("captures :", `${shots}-game.png`, `${shots}-legacy.png`);
}
console.log(logs.slice(0, 8).join("\n") || "console : aucune erreur/warning");
await b.close();
