// E2E cave interactive (phase 2 / lot 8), dans le vrai jeu : trappe inactive avant le jour 15, visée et interaction
// réelles (rayon + portée + murs), panneau (pause du service, pas d'écran Pause), bocal du jour rangé dans l'inventaire,
// ingrédient rare utilisé (bonus appliqué aux stats), plafond par service, quête, reprise de mi-journée, persistance.
// Usage : npm run e2e -- cellar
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

// 1. Jour 14 : trappe invisible et hors des cibles
const d14 = await g(async () => {
  const G = window.__game; const { ui } = await import("/src/ui/store.ts");
  G.newGame("Cave", 0, 1, false); Object.assign(G.save, { day: 14, completed: 13, tutorialDone: true });
  G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9; G.update(0.016);
  const hit = G.kitchen.byId.get("cellar").hit;
  return { target: G.kitchen.targets.includes(hit), visible: G.world.cellar.visible };
});
check(!d14.target && !d14.visible, `jour 14 : trappe invisible et inactive (${JSON.stringify(d14)})`);

// 2. Jour 15 : la trappe se vise depuis une position libre, à portée, sans mur ; l'invite est « Descendre à la cave »
const aim = await g(async () => {
  const G = window.__game, L = await import("/src/world/layout.ts"); const { ui } = await import("/src/ui/store.ts");
  Object.assign(G.save, { day: 15, completed: 14 }); G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9; G.update(0.016);
  const hit = G.kitchen.byId.get("cellar").hit, h = hit.position, cam = G["cam"];
  const aimFrom = (x, z) => { G.p.x = x; G.p.z = z; G.p.y = 0; cam.position.set(x, 1.55, z); cam.lookAt(h.x, h.y, h.z); cam.updateMatrixWorld(true); return G.pick(); };
  let stand = null;
  for (let r = 0.6; r <= 2.2 && !stand; r += 0.1) for (let a = 0; a < 36 && !stand; a++) {
    const x = h.x + Math.cos(a * Math.PI / 18) * r, z = h.z + Math.sin(a * Math.PI / 18) * r;
    if (L.isFree(x, z, 0, G.solids) && aimFrom(x, z)?.st?.kind === "cellar") stand = { x: +x.toFixed(2), z: +z.toFixed(2) };
  }
  const tg = stand ? aimFrom(stand.x, stand.z) : null;
  return { target: G.kitchen.targets.includes(hit), visible: G.world.cellar.visible, stand, label: tg ? G["label"](tg) : "", tgOk: !!tg && G.inReach(tg) };
});
check(aim.target && aim.visible, "jour 15 : trappe visible et active");
check(!!aim.stand && aim.tgOk, `trappe visée depuis une position libre et à portée ${JSON.stringify(aim.stand)}`);
check(aim.label === "Descendre à la cave", `invite : « ${aim.label} »`);

// 3. Interaction réelle : panneau ouvert, service en pause (sans écran Pause), quête démarrée
const open = await g(async (st) => {
  const G = window.__game; const { ui } = await import("/src/ui/store.ts");
  // Même appel que la visée : entre deux evaluate, la boucle du jeu réoriente la caméra.
  const h = G.kitchen.byId.get("cellar").hit.position, cam = G["cam"];
  G.p.x = st.x; G.p.z = st.z; cam.position.set(st.x, 1.55, st.z); cam.lookAt(h.x, h.y, h.z); cam.updateMatrixWorld(true);
  G.doUse(G.pick());
  return { panel: !!ui.get().cellar, first: ui.get().cellar?.first, paused: G.paused, flag: G.save.flags.values["cellar.open"], quest: G.save.quests.q.cellar_jars?.status, note: ui.get().cellar?.note };
}, aim.stand);
await p.waitForSelector(".cellar .panel", { timeout: 5000 });
check(open.panel && open.first && open.paused && open.flag === true, `panneau ouvert, première ouverture, service en pause (${JSON.stringify(open)})`);
check(open.quest === "active" && /bocaux de la cave/.test(open.note ?? ""), `quête « Les bocaux de la cave » démarrée : ${open.note}`);
check((await p.$(".screen.pause")) === null, "pas d'écran Pause par-dessus la cave");

// 4. Ranger le bocal du jour (clic réel)
await p.click(".cellar-jar button");
const jar = await g(async () => { const G = window.__game; const { ui } = await import("/src/ui/store.ts"); const c = ui.get().cellar; return { jar: c.jar, n: G.save.inventory.items[c.jar] ?? 0, taken: c.jarTaken, note: c.note }; });
check(jar.n === 1 && jar.taken, `bocal du jour rangé dans l'inventaire : ${jar.jar} (${jar.note})`);
check(await p.isDisabled(".cellar-jar button"), "bouton désactivé : un bocal par jour");

// 5. Utiliser deux ingrédients rares (clics réels) ; le troisième est refusé (plafond par service)
const before = await g(() => window.__game.stats);
await g(async () => { const { addItem } = await import("/src/systems/inventory.ts"); const { ui } = await import("/src/ui/store.ts"); const G = window.__game;
  addItem(G.save.inventory, "rare_truffle", 1); addItem(G.save.inventory, "rare_cheese", 1);
  // possédés AVANT le service (dans l’instantané) : sans keepCellar, la reprise les rendrait avec leur bonus actif
  addItem(G.snap.inventory, "rare_truffle", 1); addItem(G.snap.inventory, "rare_cheese", 1); ui.set({ cellar: G.cellarView(true, "") }); });
await p.click('[data-rare="rare_truffle"] button');
await p.click('[data-rare="rare_cheese"] button');
const used = await g(async () => { const G = window.__game; const { ui } = await import("/src/ui/store.ts"); const c = ui.get().cellar;
  return { active: c.active, price: G.stats.price, tip: G.stats.tip, truffle: G.save.inventory.items.rare_truffle ?? 0, boostIds: [...G.boostIds], note: c.note, q: G.save.quests.q.cellar_jars };
});
check(used.active.length === 2 && used.truffle === 0, `deux ingrédients utilisés et retirés (${used.active})`);
check(Math.abs(used.price - before.price - 0.06) < 1e-9 && Math.abs(used.tip - before.tip - 0.05) < 1e-9, `bonus appliqués aux stats : prix ${before.price} → ${used.price}, pourboires ${before.tip} → ${used.tip}`);
const rest = await p.$$('.cellar-list button:not([disabled])');
check(rest.length === 0, "plafond atteint : boutons « Utiliser » désactivés");
check(await p.textContent(".cellar-note").then((s) => /fermeture|Quête|Étape/.test(s ?? "")), `annonce dans le panneau : ${used.note}`);
await p.screenshot({ path: "docs/screens/cellar.png" });
const fit = async () => p.evaluate(() => { const r = document.querySelector(".cellar .panel").getBoundingClientRect(); return { ok: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, w: Math.round(r.width), h: Math.round(r.height) }; });
const f1 = await fit(); await p.setViewportSize({ width: 390, height: 844 }); const f2 = await fit(); await p.setViewportSize({ width: 1280, height: 720 });
check(f1.ok && f2.ok, `panneau entièrement visible en 1280×720 (${f1.w}×${f1.h}) et 390×844 (${f2.w}×${f2.h})`);

// 6. Échap : on remonte, le service reprend
await p.keyboard.press("Escape");
const closed = await g(async () => { const { ui } = await import("/src/ui/store.ts"); return { panel: !!ui.get().cellar, paused: window.__game.paused }; });
check(!closed.panel && !closed.paused, "Échap : panneau fermé, service repris");

// 7. Sauvegarde de mi-journée puis reprise : bonus toujours actifs, ingrédients non rendus ni redépensés
const resume = await g(async () => {
  const G = window.__game; const { loadSlot } = await import("/src/core/save.ts"); const { ui } = await import("/src/ui/store.ts");
  G.saveMidDay(); const s = loadSlot(1);
  G.loadSave(s, 1); G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9;
  return { ids: G.raresUsed(), truffle: G.save.inventory.items.rare_truffle ?? 0, cheese: G.save.inventory.items.rare_cheese ?? 0, saffron: G.save.inventory.items.rare_saffron ?? 0, price: G.stats.price, jarTaken: G.save.flags.values["cellar.jarDay"] };
});
check(resume.ids.length === 2 && resume.truffle === 0 && resume.cheese === 0 && resume.saffron === 1 && Math.abs(resume.price - used.price) < 1e-9 && resume.jarTaken === 15, `reprise de mi-journée : bonus conservés, ingrédients utilisés non rendus (pas de duplication), bocal gardé (${JSON.stringify(resume)})`);

// 8. Fin de journée réussie puis rechargement : inventaire et drapeaux conservés ; nouveau jour = nouveau bocal
const next = await g(async () => {
  const G = window.__game; G.ds.served = G.def.goal; G.endDay(); G.persist();
  return { day: G.save.day };
});
await p.reload(); await p.waitForFunction("window.__ready === true");
const after = await g(async () => {
  const G = window.__game; const { loadSlot } = await import("/src/core/save.ts"); const { ui } = await import("/src/ui/store.ts");
  const s = loadSlot(1); G.loadSave(s, 1); G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9;
  G.openCellarPanel(); const c = ui.get().cellar;
  const r = { day: G.save.day, open: G.save.flags.values["cellar.open"], jarTaken: c.jarTaken, jar: c.jar, owned: c.owned.map((o) => o.id), active: c.active.length };
  G.closeCellar(); return r;
});
check(after.open === true && after.day === next.day && !after.jarTaken && after.active === 0, `jour ${after.day} : cave toujours ouverte, nouveau bocal (${after.jar}), bonus remis à zéro`);
check(after.owned.length >= 1, `ingrédients conservés après rechargement : ${after.owned}`);

// 9. Écran Collection (lot 17) : les 6 ingrédients rares, trouvés avec stock et bonus, les autres verrouillés
await g(async () => { const G = window.__game; const { ui } = await import("/src/ui/store.ts"); G.pause(true); ui.set({ screen: "collection" }); });
await p.waitForSelector("[data-rare]", { timeout: 4000 }).catch(() => {});
const col = await g(() => [...document.querySelectorAll("[data-rare]")].map((e) => ({ id: e.dataset.rare, n: +e.dataset.n, on: e.classList.contains("on"), text: e.textContent })));
const inv = await g(() => window.__game.save.inventory);
check(col.length === 6, `Collection : ${col.length} ingrédients rares affichés`);
check(col.every((c) => c.on === inv.order.includes(c.id) && c.n === (inv.items[c.id] ?? 0)), `Collection : trouvés et quantités conformes à l'inventaire (${col.filter((c) => c.on).map((c) => c.id + "×" + c.n).join(", ")})`);
check(col.filter((c) => c.on).every((c) => /En stock/.test(c.text)) && col.filter((c) => !c.on).every((c) => /Pas encore trouvé/.test(c.text)), "Collection : textes des cases (stock, bonus, « Pas encore trouvé »)");
await p.screenshot({ path: "docs/screens/collection-rares.png" });

check(logs.length === 0, "aucune erreur console" + (logs.length ? " : " + logs.slice(0, 5).join(" | ") : ""));
await b.close();
console.log(fails.length ? `${fails.length} échec(s)` : "Tout est OK");
process.exit(fails.length ? 1 : 0);
