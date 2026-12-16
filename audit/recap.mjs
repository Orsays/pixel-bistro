// Lot 7 — bilan animé : chronologie de révélation, sons, records, teaser, envies, passage rapide (Espace / clic),
// « Réduire les mouvements », journée ratée, persistance des records.
// Usage (serveur `npx vite --port 5173 --strictPort` lancé) : node audit/recap.mjs
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--autoplay-policy=no-user-gesture-required"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [];
p.on("console", (m) => { if (["error", "warning"].includes(m.type())) logs.push(m.type() + ": " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR: " + e.message));
const boot = async (settings = {}) => {
  await p.goto("http://localhost:5173/");
  await p.evaluate((st) => { localStorage.clear(); localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "low", ...st })); }, settings);
  await p.reload();
  await p.waitForFunction("window.__ready === true", null, { timeout: 30000 });
};
/** Lance un service au jour `day`, impose les stats de la journée puis termine la journée. */
const endWith = (day, ds, rec) => p.evaluate(({ day, ds, rec }) => {
  const G = window.__game;
  if (G.phase === "idle" && !G.save?.playerName?.startsWith("Test")) G.newGame("Test", 0, 3);
  G.save.day = day; G.save.completed = day - 1; G.save.money = 60; if (rec) G.save.records = rec;
  G.startService(); G.tut.on = false;
  Object.assign(G.ds, ds);
  window.__audio.log.length = 0;
  window.__t0 = performance.now(); G.endDay();
}, { day, ds, rec });
/** Relève toutes les 40 ms : lignes révélées, étoiles, tampons, cartes. */
const timeline = (ms) => p.evaluate(async (ms) => {
  const out = []; let last = "";
  for (let t = 0; t < ms; t += 40) {
    const q = (s) => document.querySelectorAll(s).length;
    const st = `${q(".rc-row.in")}|${q(".rc-star.shown")}|${q(".rc-star.on")}|${q(".rc-rec")}|${q(".rc-cards")}`;
    if (st !== last) { out.push(`${Math.round(performance.now() - window.__t0)} ms → lignes ${st}`); last = st; }
    await new Promise((r) => setTimeout(r, 40));
  }
  return out;
}, ms);
const sounds = () => p.evaluate(() => window.__audio.log.map((e) => `${Math.round(e.t * 1000) / 1000}:${e.name}${e.opt?.i !== undefined ? ":" + e.opt.i : ""}`));
const text = (sel) => p.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent.trim()), sel);

// 1) Journée réussie, deux records battus (servis, parfaites), un égalé (pourboires).
await boot();
await endWith(5, { served: 11, perfect: 5, bestStreak: 3, earned: 140, tips: 18, combos: 2, angry: 0, burnt: 1, fast: 3 },
  { served: 9, perfect: 2, streak: 3, earned: 160, tips: 18 });
const tl = await timeline(7000);
console.log("== 1. Chronologie (lignes in | étoiles montrées | étoiles pleines | tampons | cartes)\n" + tl.join("\n"));
console.log("sons :", (await sounds()).join(" "));
console.log("tampons record :", JSON.stringify(await text(".rc-row .rc-rec")), "| lignes avec tampon :", JSON.stringify(await p.evaluate(() => [...document.querySelectorAll(".rc-rec")].map((e) => e.parentElement.firstChild.textContent))));
console.log("demain :", JSON.stringify(await text(".rc-next .rc-line")));
console.log("envies :", JSON.stringify(await text(".rc-wish .rc-line")));
console.log("records sauvegardés :", JSON.stringify(await p.evaluate(() => window.__game.save.records)));
await p.screenshot({ path: "audit/recap-final.png" });
console.log("panneau 1280×720 (hauteur visible / contenu) :", JSON.stringify(await p.evaluate(() => { const e = document.querySelector(".panel"); return [e.clientHeight, e.scrollHeight]; })));
await p.setViewportSize({ width: 844, height: 390 });
await p.waitForTimeout(150);
console.log("panneau 844×390 (hauteur visible / contenu, bouton haut/bas, cliquable) :", JSON.stringify(await p.evaluate(() => {
  const e = document.querySelector(".panel"), btn = document.querySelector(".rc-actions .btn"), r = btn.getBoundingClientRect();
  return [e.clientHeight, e.scrollHeight, Math.round(r.top), Math.round(r.bottom), document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === btn];
})));
await p.screenshot({ path: "audit/recap-mobile.png" });
await p.setViewportSize({ width: 1280, height: 720 });

// 2) Passage rapide : Espace à 400 ms → tout affiché immédiatement, aucun son de révélation ensuite.
await p.evaluate(() => window.__game.afterDayEnd());
await endWith(3, { served: 12, perfect: 6, bestStreak: 4, earned: 150, tips: 20 });
await p.waitForTimeout(400);
await p.screenshot({ path: "audit/recap-milieu.png" });
const before = await text(".rc-row.in");
await p.keyboard.press("Space");
await p.waitForTimeout(80);
const after = await p.evaluate(() => ({ rows: document.querySelectorAll(".rc-row.in").length, stars: document.querySelectorAll(".rc-star.shown").length, cards: document.querySelectorAll(".rc-cards").length, hint: !!document.querySelector(".rc-skip"), screen: document.querySelector(".panel h2")?.textContent }));
await p.waitForTimeout(1500);
const snd = await sounds();
console.log(`== 2. Espace à 400 ms : ${before.length} ligne(s) avant → ${JSON.stringify(after)} | sons :`, snd.join(" "));
// Valeurs finales justes après le passage rapide (pas de chiffre resté à mi-course).
console.log("valeurs :", JSON.stringify(await text(".rc-row.in b")));

// 3) Passage rapide au clic (hors bouton), puis un 2e clic sur « Continuer » n'est pas avalé.
await p.evaluate(() => window.__game.afterDayEnd());
await endWith(4, { served: 13, perfect: 1, bestStreak: 1, earned: 120, tips: 10 });
await p.waitForTimeout(300);
await p.mouse.click(640, 120);
await p.waitForTimeout(80);
const clickSkip = await p.evaluate(() => document.querySelectorAll(".rc-row.in").length);
await p.getByRole("button", { name: /Continuer|Continue/ }).click({ timeout: 5000 }); // échouait avant le correctif du verrou de pointeur (input.ts)
await p.waitForTimeout(200);
console.log(`== 3. Clic à 300 ms : ${clickSkip} lignes révélées ; écran après « Continuer » :`, await p.evaluate(() => window.__ui?.get?.().screen ?? document.querySelector(".panel h2")?.textContent));

// 4) Journée ratée : pas de teaser, envies + conseil, records quand même comptés.
await endWith(2, { served: 2, perfect: 0, bestStreak: 0, earned: 20, tips: 400 });
await p.keyboard.press("Enter"); await p.waitForTimeout(100);
console.log("== 4. Ratée : verdict", JSON.stringify(await text(".verdict")), "| demain", (await text(".rc-next")).length, "| envies", (await text(".rc-wish .rc-line")).length,
  "| conseil", (await text(".fact")).length, "| tampons", JSON.stringify(await text(".rc-rec")), "| records.tips", await p.evaluate(() => window.__game.save.records.tips));
await p.screenshot({ path: "audit/recap-rate.png" });

// 5) Persistance : records relus depuis l'emplacement après rechargement.
const slot = await p.evaluate(() => { const k = Object.keys(localStorage).find((x) => /^pixelbistro\.slot\.\d$/.test(x)); return k ? JSON.parse(localStorage.getItem(k)).records : null; });
console.log("== 5. Records dans la sauvegarde :", JSON.stringify(slot));

// 6) « Réduire les mouvements » : tout est affiché d'emblée, sans sons de révélation.
await boot({ reduceMotion: true });
await endWith(5, { served: 11, perfect: 5, bestStreak: 3, earned: 140, tips: 18 });
await p.waitForTimeout(120);
console.log("== 6. Réduire les mouvements :", JSON.stringify(await p.evaluate(() => ({ rows: document.querySelectorAll(".rc-row.in").length, cards: document.querySelectorAll(".rc-cards").length, hint: !!document.querySelector(".rc-skip") }))), "| sons", (await sounds()).join(" "));

console.log(logs.slice(0, 10).join("\n") || "console : aucune erreur");
await b.close();
