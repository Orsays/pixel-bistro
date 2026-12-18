// E2E inventaire, collections et quêtes (phase 2 / lots 5–6), dans le vrai jeu : départ des quêtes, événements
// transmis par le bus (visite servie, plat livré), récompense + souvenir, note dorée → inventaire → étape de quête,
// carnet (Journal) et écran Collection, discussion en ville, échec doux, persistance.
// Usage : npm run e2e -- quests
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

// 1. Jour 2 : au début du service, les quêtes disponibles démarrent (avant l'instantané d'avant-service)
const s0 = await g(async () => {
  const G = window.__game; const { ui } = await import("/src/ui/store.ts");
  G.newGame("Quetes", 0, 1, false); Object.assign(G.save, { day: 2, completed: 1, tutorialDone: true });
  G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9;
  return { q: Object.fromEntries(Object.entries(G.save.quests.q).map(([k, v]) => [k, v.status])), flag: G.save.flags.values["quest.familiar_face"], notes: G.notes.map((n) => n.id) };
});
check(s0.q.familiar_face === "active" && s0.q.odette_letters === "active" && !s0.q.steady_hands, `quêtes du jour 2 démarrées (${JSON.stringify(s0.q)})`);
check(s0.flag === "active", "drapeau quest.familiar_face = active");
check(s0.notes.includes("c01"), `notes dorées du jour : ${s0.notes}`);

// 2. Première visite de Renard (bus « visitServed ») : rencontre → quête personnelle démarrée, visite comptée
const s1 = await g(async () => {
  const G = window.__game; const { bus } = await import("/src/core/bus.ts"); const { RECIPE_BY_ID } = await import("/src/data/recipes.ts");
  bus.emit("visitServed", { id: "renard1" }); G.closeDialog();
  const after = JSON.parse(JSON.stringify(G.save.quests.q.fav_renard ?? null)), toast = G.toast;
  for (let i = 0; i < 7; i++) bus.emit("deliver", { c: {}, r: RECIPE_BY_ID.burger });
  bus.emit("deliver", { c: {}, r: RECIPE_BY_ID.cola }); // autre catégorie : ne compte pas
  const seven = [...G.save.quests.q.fav_renard.prog];
  bus.emit("deliver", { c: {}, r: RECIPE_BY_ID.burger });
  return { met: G.save.flags.values["met.renard"], after, toast, seven, step: G.save.quests.q.fav_renard.step, toast2: G.toast };
});
check(s1.met === true && s1.after?.status === "active", `Renard rencontré, quête « Le burger de Renard » démarrée (${JSON.stringify(s1.after)})`);
check(s1.after?.prog?.[1] === 1, "la visite servie compte pour l'objectif « servir Renard »");
check(s1.seven[0] === 7 && s1.seven[1] === 1, `plats livrés comptés par catégorie (${s1.seven})`);
check(s1.step === 1 && /Étape franchie/.test(s1.toast2), `8e burger : étape « confiance » (${s1.toast2})`);

// 3. Confiance : la visite suivante fait passer Connaissance → quête terminée, argent, souvenir annoncé
const s2 = await g(async () => {
  const G = window.__game; const { ui } = await import("/src/ui/store.ts"); const { bus } = await import("/src/core/bus.ts");
  G.save.relations.aff.renard = 11; G.save.day = 3; const m0 = G.save.money; ui.set({ dialog: null });
  bus.emit("visitServed", { id: "renard2" }); const toast = G.toast; G.closeDialog();
  return { status: G.save.quests.q.fav_renard.status, money: G.save.money - m0, keep: G.save.inventory.items.keepsake_renard, toast };
});
check(s2.status === "done" && s2.keep === 1, `quête terminée, souvenir dans l'inventaire (${JSON.stringify(s2)})`);
check(s2.money >= 25 && /Quête terminée/.test(s2.toast) && /briquet/.test(s2.toast), `récompense annoncée : ${s2.toast}`);

// 4. Note dorée ramassée en jeu → inventaire → étape « 3 lettres » de la quête d'Odette
const s3 = await g(async () => {
  const G = window.__game; const I = await import("/src/systems/inventory.ts");
  I.addItem(G.save.inventory, "doc_c04"); I.addItem(G.save.inventory, "doc_c07");
  G.collect("c01");
  return { has: G.save.inventory.items.doc_c01, docs: G.docsFound(), step: G.save.quests.q.odette_letters.step, toast: G.toast, left: G.notes.map((n) => n.id), saved: (await import("/src/core/save.ts")).loadSlot(1)?.inventory?.items?.doc_c01 };
});
check(s3.has === 1 && s3.docs.includes("c01"), `note ramassée → document de l'inventaire (${s3.docs})`);
check(s3.saved === 1, "découverte enregistrée tout de suite dans l'emplacement");
check(s3.step === 1 && /Étape franchie/.test(s3.toast), `3e lettre : étape suivante annoncée (${s3.toast})`);
check(!s3.left.includes("c01"), "la note ramassée disparaît de la cuisine");

// 5. Carnet et collection affichés
await g(async () => { const { ui } = await import("/src/ui/store.ts"); ui.set({ screen: "journal" }); });
await p.waitForSelector("[data-quest=fav_renard]");
check(await p.isVisible(".quest.done[data-quest=fav_renard]"), "Journal : quête de Renard affichée comme terminée");
check(/Étape 2\/2/.test((await p.textContent("[data-quest=odette_letters]")) ?? ""), "Journal : quête d'Odette à l'étape 2/2 avec sa progression");
await g(async () => { const { ui } = await import("/src/ui/store.ts"); ui.set({ screen: "collection" }); });
await p.waitForSelector("[data-keepsake=renard]");
check(await p.isVisible("[data-keepsake=renard].on"), "Collection : souvenir de Renard affiché");
check(/3\/12/.test((await p.textContent("[data-col=letters]")) ?? ""), "Collection : lettres 3/12");
const unseen = await g(async () => { const { ui } = await import("/src/ui/store.ts"); ui.set({ screen: "play" }); await new Promise((r) => setTimeout(r, 100)); return window.__game.save.inventory.unseen.length; });
check(unseen === 0, "nouveautés marquées vues en quittant la collection");

// 6. Échec doux : la note trouvée reste, la progression de quête de la journée ratée est annulée
const s4 = await g(async () => {
  const G = window.__game; const { bus } = await import("/src/core/bus.ts");
  G.save.relations.aff.canard = 0; bus.emit("visitServed", { id: "canard1" }); G.closeDialog(); // quête de Canard démarrée pendant la journée
  const n = G.notes[0]?.id; if (n) G.collect(n);
  G.ds.served = 0; G.endDay();
  return { n, kept: n ? !!G.save.inventory.items["doc_" + n] : null, canard: G.save.quests.q.fav_canard ?? null, renard: G.save.quests.q.fav_renard ?? null, fails: G.save.fails };
});
check(s4.fails === 1 && s4.kept === true, `échec doux : document ${s4.n} conservé`);
check(s4.canard === null && s4.renard === null, "échec doux : quêtes de la journée ratée annulées (état d'avant-service)");

// 7. Journée réussie, soirée en ville : bavarder avec deux commerçants → étape de « Un visage familier »
const s5 = await g(async () => {
  const G = window.__game;
  G.startService(); G.svc.spawnT = 1e9; G.ds.served = G.def.goal; G.endDay();
  G.save.townPhase = "evening"; G.town.enter(); const out = [];
  for (const shop of ["grocer", "florist"]) { G.town.enterShop(shop); await new Promise((r) => setTimeout(r, 250)); G.town.apply({ type: "chat", topic: "trade" }); out.push(G.town.toast); G.town.exitShop(true); }
  return { day: G.save.day, step: G.save.quests.q.familiar_face?.step, toasts: out };
});
check(s5.step === 1, `deux commerçants différents : étape « Habitué » atteinte (${JSON.stringify(s5)})`);
check(/Étape franchie/.test(s5.toasts[1] ?? ""), `annonce en ville : ${s5.toasts[1]}`);

// 8. Persistance après rechargement
await g(() => window.__game.persist());
await p.reload(); await p.waitForFunction("window.__ready === true");
const s6 = await g(async () => { const { loadSlot } = await import("/src/core/save.ts"); const s = loadSlot(1); return { q: s?.quests?.q, inv: s?.inventory?.items, found: s && "found" in s }; });
check(s6.q?.familiar_face?.step === 1 && s6.q?.odette_letters?.step === 1, "quêtes et étapes conservées après rechargement");
check(s6.inv?.doc_c01 === 1 && s6.found === false, "inventaire conservé, plus de champ `found`");

check(logs.length === 0, "aucune erreur console" + (logs.length ? " : " + logs.slice(0, 5).join(" | ") : ""));
await b.close();
console.log(fails.length ? `${fails.length} échec(s)` : "Tout est OK");
process.exit(fails.length ? 1 : 0);
