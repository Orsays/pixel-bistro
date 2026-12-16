// E2E relations (phase 2 / lot 4) : commerçant = personnage de save.relations ; palier affiché dans le vrai dialogue
// de boutique, passage de palier annoncé en bavardant, remise de relation, gain des visiteurs récurrents, persistance.
// Usage : npm run e2e -- relations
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

// 1. Soirée en ville, épicerie : relation de départ = Inconnu
const s0 = await g(async () => {
  const G = window.__game; const { ui } = await import("/src/ui/store.ts");
  G.newGame("Relations", 0, 1, false); Object.assign(G.save, { day: 8, completed: 7, money: 2000, townPhase: "evening" });
  G.town.enter(); G.town.enterShop("grocer"); await new Promise((r) => setTimeout(r, 300));
  const d = ui.get().shopDialog; return { rel: d?.relation, pts: d?.relPts, next: d?.relNext, discount: d?.discount };
});
check(s0.rel === "stranger" && s0.pts === 0, `épicerie : relation de départ Inconnu (${JSON.stringify(s0)})`);
check(s0.next && s0.next.n === 3 && /Connaissance/.test(s0.next.r), `prochain palier affiché en jours : ${JSON.stringify(s0.next)}`);
await p.waitForSelector(".dlg-rel");
check(/Inconnu/.test((await p.textContent(".dlg-rel")) ?? ""), "libellé « Inconnu » affiché dans le dialogue");

// 2. Bavarder à 34 d'affinité → passage à Habitué annoncé, remise de relation 5 %
const s1 = await g(async () => {
  const G = window.__game; const { ui } = await import("/src/ui/store.ts"); const E = await import("/src/gameplay/economy.ts");
  G.save.relations.aff[E.vendorId("grocer")] = 34;
  const r = E.chat(G.save.eco, G.save.relations, "grocer", G.save.day);
  const again = E.chat(G.save.eco, G.save.relations, "grocer", G.save.day);
  G.town.exitShop(true); G.town.enterShop("grocer"); await new Promise((res) => setTimeout(res, 300));
  const d = ui.get().shopDialog;
  return { r, again: again.gained, rel: d?.relation, discount: d?.discount, label: E.relationOf(G.save.relations, "grocer") };
});
check(s1.r.gained === 5 && s1.r.tierUp && s1.r.to === "regular", `bavardage : +5, passage à Habitué (${JSON.stringify(s1.r)})`);
check(s1.again === 0, "2e bavardage le même jour : aucun gain");
check(s1.rel === "regular" && s1.discount >= 0.05, `dialogue : palier Habitué et remise ${s1.discount}`);
await p.waitForTimeout(200);
check(/Habitué/.test((await p.textContent(".dlg-rel")) ?? ""), "libellé « Habitué » affiché après le passage de palier");

// 3. Annonce du passage de palier par le vrai chemin (action « chat » du dialogue de boutique)
const s2 = await g(async () => {
  const G = window.__game; const E = await import("/src/gameplay/economy.ts");
  G.save.relations.aff[E.vendorId("florist")] = 12; G.save.day = 9;
  G.town.exitShop(true); G.town.enterShop("florist"); await new Promise((res) => setTimeout(res, 300));
  const res = G.town.apply({ type: "chat", topic: "trade" }); // gestionnaire réel des actions du dialogue de boutique
  return { notes: [G.town.toast], aff: G.save.relations.aff[E.vendorId("florist")], gained: res.gained };
});
check(s2.gained === true, "action « chat » : gain signalé au dialogue");
check(s2.aff === 17, `fleuriste : +5 par l'action « chat » du dialogue (affinité ${s2.aff})`);
check(s2.notes.some((n) => /et toi : Connaissance/.test(n)), "passage de palier annoncé : " + JSON.stringify(s2.notes));

// 4. Visiteur récurrent : +4 par visite (une fois par jour)
const s3 = await g(async () => {
  const G = window.__game; const { ui } = await import("/src/ui/store.ts");
  G.town.exitShop(false); G.save.townPhase = "none"; G.save.day = 10; G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9;
  const a0 = G.save.relations.aff.renard ?? 0; G.onVisit("renard3"); const a1 = G.save.relations.aff.renard;
  G.chooseVisit("renard3", "a"); const a2 = G.save.relations.aff.renard; G.closeDialog();
  ui.set({ dialog: null }); G.onVisit("renard3"); const a3 = G.save.relations.aff.renard; G.closeDialog();
  return { a0, a1, a2, a3 };
});
check(s3.a1 - s3.a0 === 4, `visite de renard3 : +4 (${s3.a0} → ${s3.a1})`);
check(s3.a2 - s3.a1 === 5, `réponse au choix : +5 (${s3.a1} → ${s3.a2})`);
check(s3.a3 === s3.a2, "2e visite le même jour : pas de gain");

// 5. Persistance : journée validée, rechargement
await g(() => { const G = window.__game; G.ds.served = G.def.goal; G.endDay(); G.persist(); });
await p.reload(); await p.waitForFunction("window.__ready === true");
const s4 = await g(async () => { const { loadSlot } = await import("/src/core/save.ts"); const s = loadSlot(1); return { renard: s?.relations?.aff?.renard, grocer: s?.relations?.aff?.vendor_grocer }; });
check(s4.renard === s3.a2 && s4.grocer === 39, `relations conservées après rechargement (${JSON.stringify(s4)})`);

check(logs.length === 0, "aucune erreur console" + (logs.length ? " : " + logs.slice(0, 5).join(" | ") : ""));
await b.close();
console.log(fails.length ? `${fails.length} échec(s)` : "Tout est OK");
process.exit(fails.length ? 1 : 0);
