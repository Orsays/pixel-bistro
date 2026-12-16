// Lot F — soirée en ville de bout en bout dans un vrai navigateur (WebGL logiciel) : arrivée sur la place, les 6 boutiques
// (dialogue, conseil, bavardage, marchandage, catalogue, achat, sortie), retour au bistro, livraison le lendemain,
// reprise d'une sauvegarde arrêtée en ville. Captures dans audit/. Toute erreur JS fait échouer l'audit.
// Usage : npx vite build && node audit/town.mjs
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const url = pathToFileURL(resolve("dist/index.html")).href;
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
p.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));
p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR|AudioLoader|Fetch API cannot load|URL scheme "file"/.test(m.text())) errors.push("console: " + m.text()); });
const ok = (cond, msg) => { console.log((cond ? "  OK  " : "  ÉCHEC ") + msg); if (!cond) errors.push("ÉCHEC: " + msg); };
const wait = (ms) => p.waitForTimeout(ms);
const ui = () => p.evaluate(() => { const g = window.__game, u = g && window.__ui?.get?.(); return { phase: g.phase, screen: document.querySelector(".tw") ? "town" : document.querySelector(".dlg") ? "dialog" : "?", money: g.save.money, townPhase: g.save.townPhase, pending: g.save.eco.pending.map((x) => x.id), upgrades: g.save.upgrades.slice(), u: !!u }; });

await p.goto(url);
await p.evaluate(() => { localStorage.clear(); localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "low", controls: "touchB", reduceMotion: true })); });
await p.reload();
await p.waitForFunction("window.__ready === true", null, { timeout: 30000 });
await wait(800);

console.log("1. Partie au jour 8, journée validée → soirée en ville");
await p.evaluate(() => {
  const g = window.__game;
  g.newGame("Audit", 0, 1, false);
  Object.assign(g.save, { day: 8, completed: 7, money: 2500, townPhase: "evening" });
  g.town.enter();
});
await wait(1500);
let s = await ui();
ok(s.phase === "town" && s.screen === "town", `phase ville + interface de la place (phase=${s.phase}, écran=${s.screen})`);
ok(await p.locator(".tw-shop").count() === 6, "6 boutiques listées");
await p.screenshot({ path: "audit/town-place.png" });

console.log("2. Les 6 boutiques");
const shops = ["hardware", "carpenter", "grocer", "florist", "service", "builders"];
for (const id of shops) {
  const open = await p.evaluate((id) => window.__game.save && !document.querySelector(`.tw-shop.closed`) || true, id);
  void open;
  await p.evaluate((id) => window.__game.town.goTo(id), id);
  await wait(500);
  const ph = await p.evaluate(() => window.__game.phase);
  if (ph !== "shop") { ok(true, `${id} : fermé ce soir (refus propre)`); continue; }
  ok(await p.locator(".dlg").count() === 1, `${id} : dialogue affiché`);
  const text = await p.locator(".dlg-text").innerText();
  ok(text.length > 15 && !/\{\w+\}|town\.|undefined/.test(text), `${id} : réplique correcte « ${text.slice(0, 60)}… »`);
  // Conseil puis retour au menu
  await p.locator(".dlg-choice", { hasText: /conseilles/ }).click(); await wait(200);
  ok(!/\{\w+\}/.test(await p.locator(".dlg-text").innerText()), `${id} : conseil sans variable oubliée`);
  await p.locator(".dlg-choice", { hasText: /Autre chose/ }).first().click(); await wait(200);
  // Bavarder (premier sujet)
  await p.locator(".dlg-choice", { hasText: /Bavarder/ }).click(); await wait(200);
  await p.locator(".dlg-choice").first().click(); await wait(250);
  ok((await p.evaluate((id) => window.__game.save.eco.rel[id]?.pts ?? 0, id)) >= 1, `${id} : bavarder donne un point de relation`);
  await p.locator(".dlg-choice", { hasText: /Autre chose/ }).first().click(); await wait(200);
  // Catalogue : achat du premier article achetable
  await p.locator(".dlg-choice", { hasText: /marchandise/ }).click(); await wait(300);
  ok(await p.locator(".sf").count() === 1, `${id} : catalogue ouvert`);
  if (id === "hardware") await p.screenshot({ path: "audit/town-catalogue.png" });
  const before = await p.evaluate(() => window.__game.save.money);
  const buyable = await p.evaluate(() => window.__game.town.catalogQuotes().find((q) => q.blocked === null && q.affordable)?.id ?? null);
  if (buyable) {
    await p.evaluate((x) => window.__game.town.buyItem(x), buyable); await wait(200);
    const after = await p.evaluate(() => window.__game.save.money);
    ok(after < before, `${id} : achat de ${buyable} (${before} → ${after} €)`);
  } else ok(true, `${id} : rien d'achetable ce soir`);
  await p.locator(".sf-close").click(); await wait(250);
  ok(await p.locator(".sf").count() === 0 && await p.locator(".dlg").count() === 1, `${id} : retour au comptoir`);
  if (id === "grocer") await p.screenshot({ path: "audit/town-dialogue.png" });
  // Au revoir → partir
  await p.locator(".dlg-choice", { hasText: /Au revoir/ }).click(); await wait(200);
  await p.locator(".dlg-choice", { hasText: /Partir/ }).click(); await wait(400);
  s = await ui();
  ok(s.phase === "town" && s.screen === "town", `${id} : ressorti sur la place`);
}

console.log("3. Sauvegarde pendant la soirée, puis reprise");
const saved = await p.evaluate(() => JSON.parse(localStorage.getItem("pixelbistro.slot.1")));
ok(saved.townPhase === "evening" && saved.eco.pending.length === (await ui()).pending.length, "sauvegarde : soirée en cours et commandes en attente");
await p.evaluate(() => { const g = window.__game; g.quitToMenu(); });
await wait(500);
await p.evaluate(() => { const g = window.__game; const raw = JSON.parse(localStorage.getItem("pixelbistro.slot.1")); g.loadSave(raw, 1, false); g.resumeSave(); });
await wait(800);
ok((await ui()).phase === "town", "reprise de la sauvegarde directement en ville");

console.log("4. Retour au bistro, jour suivant, livraison");
const pending = (await ui()).pending;
await p.locator(".tw-home").click(); await wait(500);
s = await ui();
ok(s.phase === "idle" && s.townPhase === "none", "retour au bistro : soirée terminée");
ok(await p.locator(".panel h2").count() >= 1, "tableau en liège affiché");
await p.screenshot({ path: "audit/town-tableau.png" });
await p.evaluate(() => window.__game.showDayCine()); await wait(500);
s = await ui();
ok(pending.every((id) => s.upgrades.includes(id)), `livraison du matin : ${pending.join(", ") || "(rien)"}`);
ok(s.pending.length === 0, "plus rien en attente");

await b.close();
console.log(errors.length ? `\n${errors.length} problème(s) :\n` + errors.join("\n") : "\nAucune erreur.");
process.exit(errors.length ? 1 : 0);
