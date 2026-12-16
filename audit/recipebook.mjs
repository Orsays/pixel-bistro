// Lot C (ville) — livre de recettes : contenu (30 recettes, verrouillage), contraste, tailles, clavier, manette simulée,
// épingles (max 3) sauvegardées, accès menu / pause / HUD / touche B, fiches épinglées en service (B maintenue),
// plats servis comptés. Usage (serveur `npx vite --port 5173 --strictPort` lancé) :
//   node audit/recipebook.mjs <prefixe> [largeur] [hauteur] [tactile 0|1]
import { chromium } from "playwright";
const [,, prefix = "mesure", W = "1280", H = "720", touchArg = "0"] = process.argv;
const touch = touchArg === "1";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] });
const ctx = await b.newContext({ viewport: { width: +W, height: +H }, hasTouch: touch, isMobile: touch });
const p = await ctx.newPage();
const logs = [];
p.on("pageerror", (e) => logs.push("PAGEERROR: " + e.message));
p.on("console", (m) => { if (m.type() === "error") logs.push("error: " + m.text()); });
const tag = `${prefix}-${W}${touch ? "-tactile" : ""}`;
const report = [];
await p.goto("http://localhost:5173/");
await p.evaluate((tc) => { localStorage.clear(); localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "low", controls: tc ? "touchB" : "pc" })); }, touch);
await p.reload(); await p.waitForFunction("window.__ready === true", null, { timeout: 30000 });
// Partie au jour 7, une recette déjà servie, puis retour au menu.
await p.evaluate(() => { const G = window.__game; G.newGame("Maxime", 0, 1); G.save.day = 7; G.save.completed = 6; G.save.cookbook.stats.burger = { n: 4, best: 0.92 }; G.persist(); G.quitToMenu(); });
await p.waitForTimeout(900);

/** Contraste WCAG de chaque texte du livre (fond réel : couches CSS empilées, papier opaque). */
const contrast = (sel) => p.evaluate((sel) => {
  const parse = (s) => { let m = s.match(/rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v[3] ?? 1]; } m = s.match(/color\(srgb ([^)]+)\)/); if (m) { const v = m[1].split(/[ /]+/).filter(Boolean).map(Number); return [v[0] * 255, v[1] * 255, v[2] * 255, v[3] ?? 1]; } return null; };
  const bgOf = (el) => { const cs = getComputedStyle(el); let c = parse(cs.backgroundColor); if ((!c || c[3] === 0) && cs.backgroundImage.includes("gradient")) { const cols = [...cs.backgroundImage.matchAll(/rgba?\([^)]+\)|color\(srgb [^)]+\)/g)].map((x) => parse(x[0])).filter((x) => x && x[3] > 0.5); if (cols.length) c = [0, 1, 2].map((i) => cols.reduce((s, x) => s + x[i], 0) / cols.length).concat(1); } return c && c[3] > 0 ? c : null; };
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const out = [];
  for (const root of document.querySelectorAll(sel)) for (const el of root.querySelectorAll("*")) {
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const r = el.getBoundingClientRect(); if (!r.width || getComputedStyle(el).display === "none") continue;
    const layers = []; for (let a = el; a && a !== document.body; a = a.parentElement) { const c = bgOf(a); if (c) { layers.push(c); if (c[3] >= 1) break; } }
    let bg = [46, 29, 43]; for (const c of layers.reverse()) bg = [0, 1, 2].map((i) => c[i] * c[3] + bg[i] * (1 - c[3]));
    const fg = parse(getComputedStyle(el).color);
    out.push({ text: el.textContent.trim().slice(0, 26), px: +parseFloat(getComputedStyle(el).fontSize).toFixed(1), ratio: +ratio(fg, bg).toFixed(2) });
  }
  const w = out.reduce((a, c) => (c.ratio < a.ratio ? c : a)), s = out.reduce((a, c) => (c.px < a.px ? c : a));
  return `contraste min ${w.ratio}:1 (« ${w.text} ») ; < 4,5 : ${out.filter((x) => x.ratio < 4.5).map((x) => `« ${x.text} » ${x.ratio}`).join(", ") || "aucun"} ; plus petit texte ${s.px} px (« ${s.text} »)`;
}, sel);
const fit = async () => { await p.waitForTimeout(450); return p.evaluate(() => {
  const inScroller = (e) => { for (let a = e.parentElement; a; a = a.parentElement) { const c = getComputedStyle(a); if (/(auto|scroll)/.test(c.overflowY + c.overflowX) && (a.scrollHeight > a.clientHeight + 1 || a.scrollWidth > a.clientWidth + 1)) return true; } return false; };
  const els = [...document.querySelectorAll(".book, .bk-tab, .bk-item, .bk-btn, .bk-sheet")];
  const off = els.filter((e) => { const r = e.getBoundingClientRect(); return r.width && !inScroller(e) && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1); }).map((e) => e.className.split(" ")[0]);
  const small = [...document.querySelectorAll(".book button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 44 || r.height < 44); }).map((e) => e.className + " " + Math.round(e.getBoundingClientRect().height));
  return `hors écran : ${[...new Set(off)].join(", ") || "rien"} ; cibles < 44 px : ${small.join(", ") || "aucune"}`;
}); };
const state = () => p.evaluate(() => ({ cat: document.querySelector(".bk-tab.on")?.textContent, rec: document.querySelector(".bk-sheet h3")?.textContent, pins: [...document.querySelectorAll(".bk-item .bk-pinmark")].length, warn: document.querySelector(".bk-warn")?.textContent ?? "" }));

// 1) Ouverture depuis le menu (ticket « Livre de recettes »).
await p.getByRole("button", { name: /Livre de recettes|Recipe book/ }).first().click(); await p.waitForTimeout(400);
const content = await p.evaluate(async () => {
  const tabs = [...document.querySelectorAll(".bk-tab")]; let total = 0, locked = 0;
  for (const tb of tabs) { tb.click(); await new Promise((r) => setTimeout(r, 60)); total += document.querySelectorAll(".bk-item").length; locked += document.querySelectorAll(".bk-item.locked").length; }
  tabs[0].click(); await new Promise((r) => setTimeout(r, 80));
  return { tabs: tabs.length, total, locked };
});
report.push(`contenu : ${content.tabs} chapitres, ${content.total} recettes, ${content.locked} verrouillées au jour 7`);
await p.waitForTimeout(300);
report.push("menu → livre : " + await contrast(".book") + " ; " + await fit());
const burger = await p.evaluate(async () => { [...document.querySelectorAll(".bk-item")][0].click(); await new Promise((r) => setTimeout(r, 120)); return [...document.querySelectorAll(".bk-steps li")].map((l) => l.textContent).join(" | "); });
report.push("burger simple : " + burger);
await p.screenshot({ path: `docs/screens/livre-${tag}-burger.png` });

if (!touch) {
  // 2) Clavier : recette suivante, chapitre suivant, épingler 4 fois (la 4e est refusée), Échap.
  const kb = [];
  await p.keyboard.press("ArrowDown"); kb.push(`↓ → ${(await state()).rec}`);
  await p.keyboard.press("KeyE"); kb.push(`E → ${(await state()).cat}`);
  await p.keyboard.press("KeyQ"); kb.push(`Q → ${(await state()).cat}`);
  for (let i = 0; i < 4; i++) { await p.keyboard.press("Enter"); await p.waitForTimeout(60); const s = await state(); kb.push(`Entrée sur « ${s.rec} » → épingles ${s.pins}${s.warn ? ` (« ${s.warn} »)` : ""}`); await p.keyboard.press("ArrowDown"); }
  // une recette verrouillée ne s'épingle pas
  await p.evaluate(async () => { const l = document.querySelector(".bk-item.locked"); l?.click(); await new Promise((r) => setTimeout(r, 80)); });
  await p.keyboard.press("Enter"); kb.push(`Entrée sur une recette verrouillée (« ${(await state()).rec} ») → épingles ${(await state()).pins}`);
  await p.screenshot({ path: `docs/screens/livre-${tag}-verrouillee.png` });
  report.push("clavier : " + kb.join(" | "));
  // Manette simulée : RB = chapitre suivant, bas = recette suivante.
  await p.evaluate(() => { const pad = { buttons: Array.from({ length: 17 }, () => ({ pressed: false })), axes: [0, 0, 0, 0] }; window.__pad = pad; navigator.getGamepads = () => [pad]; });
  const tap = async (i) => { await p.evaluate((i) => (window.__pad.buttons[i].pressed = true), i); await p.waitForTimeout(70); await p.evaluate((i) => (window.__pad.buttons[i].pressed = false), i); await p.waitForTimeout(70); };
  const c0 = (await state()).cat; await tap(5); const c1 = (await state()).cat; await tap(13); const r1 = (await state()).rec;
  report.push(`manette : RB ${c0} → ${c1}, bas → ${r1}`);
  await p.evaluate(() => { delete navigator.getGamepads; });
  await p.keyboard.press("Escape"); await p.waitForTimeout(250);
  report.push(`Échap → ${await p.evaluate(() => (document.querySelector(".mmenu") ? "menu" : "?"))} ; épingles enregistrées dans l'emplacement 1 : ${await p.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem("pixelbistro.slot.1")).cookbook.pins))} (v${await p.evaluate(() => JSON.parse(localStorage.getItem("pixelbistro.slot.1")).v)})`);

  // 3) En service : touche B brève → livre + pause ; Échap → pause ; B maintenue → fiches épinglées ; plats servis comptés.
  await p.evaluate(() => { const G = window.__game; G.ensureSystems(); G.loadSave(JSON.parse(localStorage.getItem("pixelbistro.slot.1")), 1); G.save = window.__game.save; G.startService(); G.tut.on = false; });
  await p.waitForTimeout(500);
  await p.keyboard.down("KeyB"); await p.waitForTimeout(90); await p.keyboard.up("KeyB"); await p.waitForTimeout(250);
  const sv = [`B brève → écran ${await p.evaluate(() => window.__ui?.screen ?? (document.querySelector(".book") ? "livre" : "?"))}, jeu en pause ${await p.evaluate(() => window.__game.paused)}`];
  await p.keyboard.press("Escape"); await p.waitForTimeout(250);
  sv.push(`Échap → ${await p.evaluate(() => (document.querySelector(".screen.pause") ? "menu pause" : document.querySelector(".hud") ? "jeu" : "?"))}`);
  await p.evaluate(() => window.__game.pause(false)); await p.waitForTimeout(200);
  await p.keyboard.down("KeyB"); await p.waitForTimeout(500);
  const pins = await p.evaluate(() => ({ cards: [...document.querySelectorAll(".pin-card")].map((c) => c.querySelector("b")?.textContent), paused: window.__game.paused }));
  await p.screenshot({ path: `docs/screens/livre-${tag}-fiches.png` });
  const pinContrast = await contrast(".pins");
  await p.keyboard.up("KeyB"); await p.waitForTimeout(200);
  sv.push(`B maintenue → fiches ${JSON.stringify(pins.cards)} (pause ${pins.paused}) ; relâchée → fiches visibles : ${await p.evaluate(() => !!document.querySelector(".pins"))} ; ${pinContrast}`);
  const served = await p.evaluate(() => { const G = window.__game, S = G.svc; const c = S.spawnWindow({}); c.order = ["burger", "fries"]; c.got = [true, true]; c.qual = [0.97, 0.8]; c.state = "wait"; c.path = []; const before = G.save.cookbook.stats.burger?.n ?? 0; S.pay(c); return `burger ${before} → ${G.save.cookbook.stats.burger.n} (meilleure ${G.save.cookbook.stats.burger.best}), frites ${G.save.cookbook.stats.fries?.n} (${G.save.cookbook.stats.fries?.best})`; });
  sv.push("plats servis : " + served);
  // bouton du HUD (souris) : clic bref → livre
  await p.evaluate(() => window.__game.pause(true)); await p.waitForTimeout(150);
  // pause → livre
  await p.locator(".screen.pause").getByRole("button", { name: /Livre de recettes|Recipe book/ }).click(); await p.waitForTimeout(250);
  sv.push(`menu pause → ${await p.evaluate(() => (document.querySelector(".book") ? "livre" : "?"))}`);
  report.push("en service : " + sv.join(" | "));
}
if (touch) {
  // Tactile : bouton « livre » du HUD — toucher bref = livre ; appui long = fiches épinglées.
  await p.evaluate(() => { const G = window.__game; G.ensureSystems(); G.loadSave(JSON.parse(localStorage.getItem("pixelbistro.slot.1")), 1); G.save.cookbook.pins = ["burger", "fries"]; G.startService(); G.tut.on = false; });
  await p.waitForTimeout(500);
  const bb = await p.locator(".bookbtn").boundingBox(); const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
  const press = (ms) => p.evaluate(async ({ cx, cy, ms }) => { const e = document.elementFromPoint(cx, cy).closest("button"); const o = { bubbles: true, pointerType: "touch", clientX: cx, clientY: cy }; e.dispatchEvent(new PointerEvent("pointerdown", o)); await new Promise((r) => setTimeout(r, ms)); const shown = !!document.querySelector(".pins"); e.dispatchEvent(new PointerEvent("pointerup", o)); await new Promise((r) => setTimeout(r, 150)); return { shown, after: !!document.querySelector(".pins"), book: !!document.querySelector(".book") }; }, { cx, cy, ms });
  const long = await press(450);
  await p.screenshot({ path: `docs/screens/livre-${tag}-service.png` });
  const short = await press(60);
  report.push(`bouton HUD tactile : appui long → fiches ${long.shown}, relâché → fiches ${long.after}, livre ${long.book} | toucher bref → livre ${short.book} (pause ${await p.evaluate(() => window.__game.paused)}) ; ${await fit()}`);
  await p.screenshot({ path: `docs/screens/livre-${tag}-depuis-service.png` });
}
console.log(`== ${tag}\n` + report.join("\n"));
console.log(logs.slice(0, 10).join("\n") || "console : aucune erreur");
await b.close();
