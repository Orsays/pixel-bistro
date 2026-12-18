// E2E HUD du service (phase 2 / lot 9) : jauge de Flow et quête suivie, dans le vrai jeu.
// Colonne gauche (ardoise, Flow, quête) sans chevauchement avec le centre et les tickets, à deux tailles d'écran ;
// Flow piloté par le vrai gestionnaire de paiement ; quête la plus avancée ; clic = quête suivante ; suivi choisi
// dans le Journal, persistant ; pas de carte de quête en mode infini.
// Usage : npm run e2e -- hud
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [], fails = [];
const check = (ok, msg) => { console.log((ok ? "OK   " : "FAIL ") + msg); if (!ok) fails.push(msg); };
p.on("console", (m) => { if (m.type() === "error") logs.push("ERR " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message));
await p.goto(process.env.E2E_URL ?? "http://localhost:5173/"); await p.waitForFunction("window.__ready === true");
await p.evaluate(() => localStorage.clear());
await p.reload(); await p.waitForFunction("window.__ready === true");
const g = (fn, a) => p.evaluate(fn, a);

// 1. Jour 3 : service lancé, la colonne gauche affiche ardoise + Flow + quête
await g(async () => {
  const G = window.__game; const { ui } = await import("/src/ui/store.ts");
  G.newGame("Hud", 0, 1, false); Object.assign(G.save, { day: 3, completed: 2, tutorialDone: true });
  G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9;
});
await p.waitForSelector(".hleft .hquest", { timeout: 8000 });
const col = await g(() => [...document.querySelector(".hleft").children].map((e) => e.className.split(" ").find((c) => c.startsWith("hs") || c === "hflow" || c === "hquest") ?? e.className));
check(col.join(",") === "hstatus,hflow,hquest", `colonne gauche : ${col}`);

// Mise en page : dans l'écran, sans chevauchement avec le centre (objectif, mission) ni le fil à tickets
const layout = () => p.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
  const inter = (a, c) => a && c && a.l < c.r && c.l < a.r && a.t < c.b && c.t < a.b;
  const L = r(".hleft"), C = r(".hcenter"), R = r(".rail"), H = r(".heldbar");
  return { inView: !!L && L.l >= 0 && L.t >= 0 && L.r <= innerWidth && L.b <= innerHeight, center: inter(L, C), rail: inter(L, R), held: inter(L, H), h: L ? Math.round(L.b - L.t) : 0 };
});
const l1 = await layout();
check(l1.inView && !l1.center && !l1.rail && !l1.held, `1280×720 : colonne visible (${l1.h} px), sans chevauchement ${JSON.stringify(l1)}`);
await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(300);
const l2 = await layout();
const hidden = await g(() => getComputedStyle(document.querySelector(".hq-text")).display === "none");
check(l2.inView && !l2.center && !l2.rail && !l2.held && hidden, `844×390 (mobile paysage) : version compacte, sans chevauchement ${JSON.stringify(l2)}`);
await p.setViewportSize({ width: 1280, height: 720 }); await p.waitForTimeout(200);

// 2. Flow : éteint au départ ; 10 commandes parfaites (vrai gestionnaire de paiement) → Flow actif dans le HUD
const f0 = await g(() => ({ flow: document.querySelector(".hflow").dataset.flow, note: document.querySelector(".hf-note").textContent }));
check(f0.flow === "off" && /parfaites/.test(f0.note), `Flow éteint au départ : « ${f0.note} »`);
await g(() => { const G = window.__game; G.onPay({ c: { order: ["burger_simple"], qual: [1], kind: "window" }, amount: 8, tip: 1, combo: false, perfect: true, quality: 1, waited: 10, x: 0, y: 1.7, z: 0 }); G.update(0.05); });
await p.waitForFunction(() => /Série parfaite : 1/.test(document.querySelector(".hf-note")?.textContent ?? ""), null, { timeout: 4000 }).catch(() => {});
check(await g(() => /Série parfaite : 1/.test(document.querySelector(".hf-note").textContent)), "série parfaite affichée après une commande parfaite");
await g(() => { const G = window.__game; for (let i = 0; i < 9; i++) { G.onPay({ c: { order: ["burger_simple"], qual: [1], kind: "window" }, amount: 8, tip: 1, combo: false, perfect: true, quality: 1, waited: 10, x: 0, y: 1.7, z: 0 }); G.update(0.05); } });
await p.waitForSelector('.hflow[data-flow="on"]', { timeout: 4000 }).catch(() => {});
const f1 = await g(() => { const e = document.querySelector(".hflow"); return { flow: e.dataset.flow, now: +e.getAttribute("aria-valuenow"), note: e.querySelector(".hf-note").textContent, lbl: e.querySelector(".hf-lbl").textContent, active: window.__game.mastery.flow.active }; });
check(f1.flow === "on" && f1.active && f1.now >= 70 && /\+2 €/.test(f1.note) && f1.lbl === "Flow !", `Flow actif dans le HUD : ${JSON.stringify(f1)}`);
await p.screenshot({ path: "docs/screens/hud-flow.png" });

// 3. Quête affichée = la plus avancée (calcul de référence du module pur) ; objectifs chiffrés
const q1 = await g(async () => {
  const G = window.__game; const { pickTracked } = await import("/src/systems/quests.ts"); const { QUESTS } = await import("/src/data/quests.ts");
  const e = document.querySelector(".hquest");
  return { shown: e.dataset.hquest, ref: pickTracked(G.save.quests, QUESTS, G.save)?.id, goals: [...e.querySelectorAll(".hq-goal b")].map((x) => x.textContent), many: e.classList.contains("many"), active: Object.values(G.save.quests.q).filter((q) => q.status === "active").length };
});
check(q1.shown === q1.ref && q1.goals.length > 0, `quête suivie automatiquement : ${q1.shown} (${q1.goals.join(", ")})`);
check(q1.many === (q1.active > 1), `${q1.active} quêtes actives : carte cliquable = ${q1.many}`);

// 4. PC : la souris est capturée pendant le service (tous les clics vont au canvas) → touche J = quête suivante.
//    Touche V (sauvegarde de mi-journée) vérifiée au passage : elle n'était jamais transmise avant ce lot.
await p.keyboard.press("KeyJ");
await p.waitForFunction((prev) => document.querySelector(".hquest")?.dataset.hquest !== prev, q1.shown, { timeout: 4000 }).catch(() => {});
const q2 = await g(() => ({ shown: document.querySelector(".hquest").dataset.hquest, flag: window.__game.save.flags.values["hud.tracked_quest"], st: window.__game.save.quests.q[document.querySelector(".hquest").dataset.hquest]?.status, kbd: document.querySelector(".hq-head kbd")?.textContent }));
check(q2.shown !== q1.shown && q2.flag === q2.shown && q2.st === "active", `touche J : quête suivante ${q1.shown} → ${q2.shown}`);
check(q2.kbd === "J", `la carte affiche la touche : ${q2.kbd}`);
await g(() => localStorage.removeItem("pixelbistro.slot.1"));
await p.keyboard.press("KeyV");
const mid = await g(() => { const s = localStorage.getItem("pixelbistro.slot.1"); return s ? JSON.parse(s)._midDay === true : false; });
check(mid, "touche V : sauvegarde de mi-journée écrite (_midDay)");
// Tactile : pas de capture, la carte se touche
const touch = await g(async () => {
  const { updateSettings } = await import("/src/core/settings.ts"); document.exitPointerLock?.(); updateSettings({ controls: "touch" });
  window.__game.pushHud?.(); return true;
});
await p.waitForTimeout(300);
const before = await g(() => document.querySelector(".hquest").dataset.hquest);
await p.click(".hquest", { timeout: 4000 });
await p.waitForFunction((prev) => document.querySelector(".hquest")?.dataset.hquest !== prev, before, { timeout: 4000 }).catch(() => {});
const after = await g(() => ({ shown: document.querySelector(".hquest").dataset.hquest, kbd: !!document.querySelector(".hq-head kbd") }));
check(touch && after.shown !== before && !after.kbd, `tactile : la carte se touche (${before} → ${after.shown}), flèche au lieu de la touche`);
await g(async () => { const { updateSettings } = await import("/src/core/settings.ts"); updateSettings({ controls: "pc" }); });
const q2b = { shown: after.shown };

// 5. Journal : « Suivre » une autre quête, puis retour au service → carte de cette quête, épinglée
await g(async () => { const { ui } = await import("/src/ui/store.ts"); window.__game.pause(true); ui.set({ screen: "journal" }); });
await p.waitForSelector("[data-track]");
const target = await g((cur) => [...document.querySelectorAll("[data-track]")].map((e) => e.dataset.track).find((id) => id !== cur), q2b.shown);
await p.click(`[data-track="${target}"]`);
const jr = await g((id) => document.querySelector(`[data-track="${id}"]`).textContent, target);
check(/Suivie/.test(jr), `Journal : « ${target} » marquée Suivie`);
await g(async () => { const { ui } = await import("/src/ui/store.ts"); ui.set({ screen: "play" }); window.__game.pause(false); });
await p.waitForFunction((id) => document.querySelector(".hquest")?.dataset.hquest === id, target, { timeout: 4000 }).catch(() => {});
const q3 = await g(() => ({ shown: document.querySelector(".hquest")?.dataset.hquest, star: !!document.querySelector(".hq-head .ico") }));
check(q3.shown === target, `HUD : la quête choisie dans le Journal est suivie (${q3.shown})`);

// 6. Le choix survit à la sauvegarde et au rechargement
await g(() => { const G = window.__game; G.ds.served = G.def.goal; G.endDay(); G.persist(); });
await p.reload(); await p.waitForFunction("window.__ready === true");
const q4 = await g(async () => {
  const G = window.__game; const { loadSlot } = await import("/src/core/save.ts"); const { ui } = await import("/src/ui/store.ts");
  G.loadSave(loadSlot(1), 1); G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9; return G.hudQuest()?.id;
});
check(q4 === target, `après rechargement, toujours suivie : ${q4}`);

// 7. Mode infini : pas de carte de quête (les quêtes sont celles de la campagne), Flow toujours là
const inf = await g(() => { const G = window.__game; const was = G.endless; G.endless = true; const r = { q: G.hudQuest(), f: !!G.hudFlow() }; G.endless = was; return r; });
check(inf.q === null && inf.f, "mode infini : pas de quête dans le HUD, jauge de Flow conservée");

check(logs.length === 0, "aucune erreur console" + (logs.length ? " : " + logs.slice(0, 5).join(" | ") : ""));
await b.close();
console.log(fails.length ? `${fails.length} échec(s)` : "Tout est OK");
process.exit(fails.length ? 1 : 0);
