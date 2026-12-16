// Lot B (ville) — lisibilité des tickets : contraste de chaque texte du fil à tickets et de la vue Tab, sur 3 fonds réels
// (le plus clair, un moyen, le plus sombre trouvés en faisant tourner la caméra), taille du plus petit texte, captures.
// Usage (serveur `npx vite --port 5173 --strictPort` lancé) :
//   node audit/tickets.mjs <prefixe> [largeur] [hauteur] [tactile 0|1]
//   ex. node audit/tickets.mjs avant 1920 1080   → docs/screens/tickets-avant-1920-{clair,moyen,sombre,tab}.png
import { chromium } from "playwright";
const [,, prefix = "mesure", W = "1280", H = "720", touchArg = "0", opa = ""] = process.argv;
const touch = touchArg === "1";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] });
const ctx = await b.newContext({ viewport: { width: +W, height: +H }, hasTouch: touch, isMobile: touch });
const p = await ctx.newPage();
const logs = [];
p.on("pageerror", (e) => logs.push("PAGEERROR: " + e.message));
p.on("console", (m) => { if (m.type() === "error") logs.push("error: " + m.text()); });
await p.goto("http://localhost:5173/");
await p.evaluate(({ tc, opa }) => { localStorage.clear(); localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "low", controls: tc ? "touchA" : "pc", ...(opa ? { ticketOpacity: +opa } : {}) })); }, { tc: touch, opa });
await p.reload();
await p.waitForFunction("window.__ready === true", null, { timeout: 30000 });

// Service au jour 8 avec 4 tickets figés : patience 100 %, 60 %, 20 % (urgent), et un habitué.
await p.evaluate(async () => {
  const G = window.__game;
  G.newGame("Test", 0, 3); G.save.day = 8; G.save.completed = 7; G.startService(); G.tut.on = false;
  const S = G.svc;
  for (let i = 0; i < 4; i++) S.spawnWindow(i === 3 ? { named: "renard", pref: "burger" } : {});
  const pats = [1, 0.6, 0.2, 0.8];
  S.custs.slice(0, 4).forEach((c, i) => { c.state = "wait"; c.path = []; c.patience = c.pmax * pats[i]; if (i === 1) c.got[0] = true; });
  S.update = () => {}; // plus de simulation : les tickets restent tels quels
  G.p.x = 0; G.p.z = 0.3; G.p.pitch = 0;
  await new Promise((r) => setTimeout(r, 600));
});
const frames = (n) => p.evaluate((n) => new Promise((r) => { const f = () => (--n <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

/** Couleur moyenne (sRGB 0..255) de la scène sous un rectangle, HUD masqué. */
async function backdrop(rect) {
  await p.addStyleTag({ content: ".hud{visibility:hidden!important}" }).then((h) => h.evaluate((e) => e.id = "__hidehud"));
  await frames(3);
  const png = (await p.screenshot()).toString("base64");
  await p.evaluate(() => document.getElementById("__hidehud")?.remove());
  return p.evaluate(async ({ png, rect }) => {
    const img = new Image(); img.src = "data:image/png;base64," + png; await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
    const k = img.width / innerWidth, d = g.getImageData(Math.round(rect.x * k), Math.round(rect.y * k), Math.max(1, Math.round(rect.w * k)), Math.max(1, Math.round(rect.h * k))).data;
    let r = 0, gg = 0, bb = 0, n = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; bb += d[i + 2]; n++; }
    return [r / n, gg / n, bb / n];
  }, { png, rect });
}

/** Contraste de chaque texte d'un conteneur : couleur du texte contre son fond réel (fonds empilés + scène dessous). */
const contrasts = (sel, bd) => p.evaluate(({ sel, bd }) => {
  const parse = (s) => {
    let m = s.match(/rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v[3] ?? 1]; }
    m = s.match(/color\(srgb ([^)]+)\)/); if (m) { const v = m[1].split(/[ /]+/).filter(Boolean).map(Number); return [v[0] * 255, v[1] * 255, v[2] * 255, v[3] ?? 1]; }
    return null;
  };
  const bgOf = (el) => {
    const cs = getComputedStyle(el); let c = parse(cs.backgroundColor);
    if ((!c || c[3] === 0) && cs.backgroundImage.includes("gradient")) { // dégradé : moyenne de ses couleurs
      const cols = [...cs.backgroundImage.matchAll(/rgba?\([^)]+\)|color\(srgb [^)]+\)/g)].map((x) => parse(x[0])).filter(Boolean);
      if (cols.length) c = [0, 1, 2].map((i) => cols.reduce((s, x) => s + x[i], 0) / cols.length).concat(1);
    }
    return c && c[3] > 0 ? c : null;
  };
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const out = [];
  for (const root of document.querySelectorAll(sel)) for (const el of root.querySelectorAll("*")) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()); if (!own) continue;
    const r = el.getBoundingClientRect(); if (!r.width) continue;
    const layers = []; for (let a = el; a && !a.classList.contains("hud"); a = a.parentElement) { const c = bgOf(a); if (c) { layers.push(c); if (c[3] >= 1) break; } }
    let bg = [...bd]; for (const c of layers.reverse()) bg = [0, 1, 2].map((i) => c[i] * c[3] + bg[i] * (1 - c[3]));
    const fg = parse(getComputedStyle(el).color); const col = [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3]));
    out.push({ text: el.textContent.trim().slice(0, 22), cls: el.className || el.tagName, px: +parseFloat(getComputedStyle(el).fontSize).toFixed(1), ratio: +ratio(col, bg).toFixed(2) });
  }
  return out;
}, { sel, bd });

const rect = await p.evaluate(() => { const r = document.querySelector(".rail").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: Math.min(r.height, innerHeight - r.y) }; });
// Tour de caméra : luminance du fond derrière le fil à tickets.
const samples = [];
for (let i = 0; i < 16; i++) {
  const yaw = (i / 16) * Math.PI * 2;
  await p.evaluate((y) => { window.__game.p.yaw = y; }, yaw); await frames(4);
  const c = await backdrop(rect); samples.push({ yaw, c, l: 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] });
}
samples.sort((a, b) => a.l - b.l);
const picks = { sombre: samples[0], moyen: samples[Math.floor(samples.length / 2)], clair: samples[samples.length - 1] };
const tag = `${prefix}-${W}${touch ? "-tactile" : ""}${opa ? "-opa" + opa : ""}`;
const report = [];
for (const [name, s] of Object.entries(picks)) {
  await p.evaluate((y) => { window.__game.p.yaw = y; }, s.yaw); await frames(6);
  const res = await contrasts(".rail", s.c);
  const worst = res.reduce((a, b) => (b.ratio < a.ratio ? b : a));
  report.push(`fond ${name} (luminance ${s.l.toFixed(0)}/255) : contraste min ${worst.ratio}:1 sur « ${worst.text} » (${worst.cls}) ; < 4,5 : ${res.filter((x) => x.ratio < 4.5).map((x) => `« ${x.text} » ${x.ratio}`).join(", ") || "aucun"} ; plus petit texte ${(() => { const m = res.reduce((a, b) => (b.px < a.px ? b : a)); return m.px + " px (« " + m.text + " », " + m.cls + ")"; })()}`);
  await p.screenshot({ path: `docs/screens/tickets-${tag}-${name}.png` });
}
// Vue Tab sur le fond le plus clair.
await p.evaluate((y) => { window.__game.p.yaw = y; window.__game.toggleTickets(true); }, picks.clair.yaw); await frames(8);
const tab = await contrasts(".receipts", picks.clair.c);
const tw = tab.reduce((a, b) => (b.ratio < a.ratio ? b : a));
report.push(`vue Tab (fond clair) : contraste min ${tw.ratio}:1 sur « ${tw.text} » (${tw.cls}) ; < 4,5 : ${tab.filter((x) => x.ratio < 4.5).map((x) => `« ${x.text} » ${x.ratio}`).join(", ") || "aucun"} ; plus petit texte ${(() => { const m = tab.reduce((a, b) => (b.px < a.px ? b : a)); return m.px + " px (« " + m.text + " », " + m.cls + ")"; })()}`);
await p.screenshot({ path: `docs/screens/tickets-${tag}-tab.png` });
await p.evaluate(() => window.__game.toggleTickets(false));
// Opacité du papier et place du fil (ne doit pas couvrir le viseur).
const geo = await p.evaluate(() => {
  const t = document.querySelector(".ticket"), r = document.querySelector(".rail").getBoundingClientRect();
  const m = getComputedStyle(t).backgroundColor.match(/[\d.]+/g).map(Number); const a = getComputedStyle(t).backgroundColor.startsWith("color(") ? (m[3] ?? 1) : (m[3] ?? 1);
  return { alpha: a, railLeft: Math.round(r.left), centre: Math.round(innerWidth / 2), railW: Math.round(r.width) };
});
report.push(`papier : opacité ${geo.alpha} ; fil de ${geo.railW} px, bord gauche à ${geo.railLeft} px (viseur à ${geo.centre} px)`);
console.log(`== ${tag}\n` + report.join("\n"));
console.log(logs.slice(0, 10).join("\n") || "console : aucune erreur");
await b.close();
