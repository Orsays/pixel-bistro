// E2E drapeaux et conséquences (phase 2 / lot 3) : vrai clic sur une réponse de dialogue → décision enregistrée,
// effet appliqué et annoncé, pas de double récompense, visite suivante qui relit le choix, persistance après rechargement.
// Usage : npm run e2e -- story
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [], fails = [];
const check = (ok, msg) => { console.log((ok ? "OK   " : "FAIL ") + msg); if (!ok) fails.push(msg); };
p.on("console", (m) => { if (m.type() === "error") logs.push("ERR " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message));
const url = process.env.E2E_URL ?? "http://localhost:5173/";
await p.goto(url); await p.waitForFunction("window.__ready === true");
await p.evaluate(() => localStorage.clear());
await p.reload(); await p.waitForFunction("window.__ready === true");
const g = (fn, a) => p.evaluate(fn, a);

await g(async () => {
  const G = window.__game; const { ui } = await import("/src/ui/store.ts");
  G.newGame("Récit", 0, 1); G.save.day = 10; G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9; G.update(0.016);
});
const before = await g(() => ({ money: window.__game.save.money, rep: window.__game.save.rep }));

// 1. Visite à choix renard3 (critique) : clic réel sur « Un peu de moutarde » (option b → +6 €)
await g(() => window.__game.onVisit("renard3"));
await p.waitForSelector(".dialog");
const q = (await p.textContent(".dialog p")) ?? "";
check(/sauce/.test(q), "question du critique affichée : " + q.slice(0, 60));
await p.locator(".dialog .row button", { hasText: "moutarde" }).click();
await p.waitForTimeout(150);
const r1 = await g(() => { const G = window.__game; return { money: G.save.money, rep: G.save.rep, dec: G.save.flags.values["decision.visit_renard3"], toast: G.toast, legacy: G.save.choices?.renard3 ?? null }; });
check(r1.dec === "b", "décision enregistrée dans les drapeaux (visit_renard3 = b)");
check(r1.money === before.money + 6 && r1.rep === before.rep, `effet de l'option b : +6 €, réputation inchangée (${before.money} → ${r1.money})`);
check(/\+6/.test(r1.toast), "effet annoncé au joueur : " + r1.toast);
check(r1.legacy === null, "v7 : l'ancien champ save.choices n'existe plus");
check(/moutarde/i.test((await p.textContent(".dialog p")) ?? ""), "réponse du personnage affichée");
await p.locator(".dialog .row button").last().click(); // « Suite » → fermeture
await p.waitForTimeout(150);
const closed = await g(async () => { const { ui } = await import("/src/ui/store.ts"); return ui.get().dialog === null && !window.__game.paused; });
check(closed, "dialogue fermé, jeu repris");

// 2. Pas de double récompense : rejouer le choix (ancienne voie closeDialog) ne change rien
const r2 = await g(() => { const G = window.__game; G.closeDialog("a", "renard3"); return { money: G.save.money, rep: G.save.rep, dec: G.save.flags.values["decision.visit_renard3"] }; });
check(r2.money === r1.money && r2.rep === r1.rep && r2.dec === "b", "décision définitive : pas de 2e récompense ni de changement d'avis");

// 3a. En cours de service, la sauvegarde sûre = état d'avant le service (règle existante) : la décision ET son gain
//     sont annulés ensemble (cohérent : si la journée est rejouée, la visite et le choix se rejouent aussi).
const mid = await g(async () => { const { loadSlot } = await import("/src/core/save.ts"); window.__game.persist(); const s = loadSlot(1); return { dec: s?.flags?.values?.["decision.visit_renard3"] ?? null, money: s?.money }; });
check(mid.dec === null && mid.money === before.money, `sauvegarde en plein service : décision et gain annulés ensemble (pas de demi-état)`);
// 3b. Journée réussie → décision enregistrée ; rechargement de la page, chargement de l'emplacement
await g(() => { const G = window.__game; G.ds.served = G.def.goal; G.endDay(); G.persist(); });
await p.reload(); await p.waitForFunction("window.__ready === true");
const r3 = await g(async () => {
  const { loadSlot } = await import("/src/core/save.ts"); const s = loadSlot(1);
  const G = window.__game; const { ui } = await import("/src/ui/store.ts");
  G.loadSave(s, 1); G.save.day = 16; G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9; G.update(0.016);
  return { dec: s?.flags?.values?.["decision.visit_renard3"] };
});
check(r3.dec === "b", "décision conservée après rechargement");

// 4. Visite suivante (renard4, jour 16) : la réplique relit le choix
await g(() => window.__game.onVisit("renard4"));
await p.waitForSelector(".dialog");
const line = (await p.textContent(".dialog p")) ?? "";
check(/moutarde/i.test(line) && /FastFoodix/.test(line), "renard4 se souvient de la moutarde : " + line.slice(0, 70));
await p.screenshot({ path: "docs/screens/story-consequence.png" });

// 5. Sauvegarde v7 : une ancienne partie v6 (choices + found) est archivée telle quelle, migrée, puis réécrite en v7.
const v7 = await g(async () => {
  const { newSave, loadSlot, writeSlot, loadLegacy } = await import("/src/core/save.ts");
  const old = { ...newSave("Ancienne"), v: 6, day: 12, money: 210, choices: { canard3: "a" }, found: ["c03"] }; delete old.flags; delete old.inventory;
  const raw = JSON.stringify(old); localStorage.setItem("pixelbistro.slot.2", raw);
  const s = loadSlot(2); writeSlot(2, s);
  const again = JSON.parse(localStorage.getItem("pixelbistro.slot.2"));
  return { archived: loadLegacy(2) === raw, v: again.v, money: again.money, choices: "choices" in again, found: "found" in again,
    dec: again.flags.values["decision.visit_canard3"] ?? null, doc: !!again.inventory.items.doc_c03 };
});
check(v7.archived && v7.v === 7 && v7.money === 210 && !v7.choices && !v7.found && v7.dec === "a" && v7.doc,
  "v7 : sauvegarde v6 archivée (pixelbistro.legacy.slot.2), migrée et réécrite " + JSON.stringify(v7));

check(logs.length === 0, "aucune erreur console" + (logs.length ? " : " + logs.slice(0, 5).join(" | ") : ""));
await b.close();
console.log(fails.length ? `${fails.length} échec(s)` : "Tout est OK");
process.exit(fails.length ? 1 : 0);
