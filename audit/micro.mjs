// Vérification en navigateur de la boucle micro (lot 3) sur une vraie séquence de jeu :
// assiette → pain → steak sur la plaque → tomate coupée (3 coups) → assemblage → service à la fenêtre → paiement.
// Relève : sons joués (audio.log), échelles/positions animées image par image, éléments flottants du HUD, éclat du steak,
// argent qui roule, balancement de la main, « Réduire les mouvements », FPS. Captures dans audit/micro-*.png.
// Usage (serveur `npx vite --port 5173` lancé) : node audit/micro.mjs
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [];
p.on("console", (m) => { if (m.type() === "error" || (m.type() === "warning" && !/GL Driver|CONTEXT_LOST|AudioContext/.test(m.text()))) logs.push(m.type() + ": " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR: " + e.message));
await p.goto("http://localhost:5173/");
await p.evaluate(() => { localStorage.clear(); localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "low", controls: "pc" })); });
await p.reload();
await p.waitForFunction("window.__ready === true", null, { timeout: 30000 });
await p.evaluate(() => { const G = window.__game; G.newGame("Test", 0, 3); G.save.day = 5; G.save.completed = 4; G.save.tutorialDone = true; G.startService(); G.tut.on = false; G.svc.spawnT = 999; });
await p.waitForTimeout(500);

/** Exécute fn(G) puis échantillonne probe(G) sur N images. */
const act = (fn, probe, frames = 20) => p.evaluate(({ fn, probe, frames }) => new Promise((res) => {
  const G = window.__game; const f = new Function("G", "return (" + fn + ")(G)"); const pr = new Function("G", "return (" + probe + ")(G)");
  const before = window.__audio.log.length; const r0 = f(G); const out = []; let n = 0;
  const tick = () => { out.push(pr(G)); if (++n >= frames) res({ r0, out, sons: window.__audio.log.slice(before).map((s) => s.name + (s.opt?.i !== undefined ? ":" + s.opt.i : "") + (s.opt?.fast ? "!" : "") + (s.opt?.n !== undefined ? "x" + s.opt.n : "")) }); else requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}), { fn: fn.toString(), probe: probe.toString(), frames });
const use = (id, slot) => `(G) => { const st = G.kitchen.byId.get("${id}"); const sl = ${slot ? `G.kitchen.slots.find((s) => s.id === "${slot}")` : "undefined"}; return G.kitchen.use(sl ? { st, slot: sl } : { st }, G.ctx); }`;
const heldScale = (G) => +(G.heldGroup.children[Math.min(G.active, G.held.length - 1)]?.scale.x ?? 0).toFixed(3);
const R = {};
const range = (a) => ({ min: Math.min(...a), max: Math.max(...a), fin: a.at(-1) });

// 1) Assiette, puis pain : pop en main + note de gamme
let r = await act(new Function("return " + use("plates"))(), heldScale, 16);
R["1_assiette"] = { echelle: range(r.out), sons: r.sons };
r = await act(new Function("return " + use("crate_bun"))(), heldScale, 16);
R["2_pain_sur_assiette"] = { echelle: range(r.out), sons: r.sons };

// 2) Steak cru → plaque : rebond de pose (hauteur) + vapeur + grésillement
await p.evaluate(() => { const G = window.__game; G.kitchen.use({ st: G.kitchen.byId.get("crate_patty") }, G.ctx); });
r = await act(new Function("return " + use("grill", "grill0"))(), (G) => { const s = G.kitchen.slots.find((x) => x.id === "grill0"); return s.mesh ? +(s.mesh.position.y - s.y).toFixed(3) : null; }, 14);
R["3_steak_sur_plaque"] = { decalage_y_m: range(r.out.filter((v) => v !== null)), sons: r.sons };

// 3) Tomate → planche → 3 coups rapides : écrasement (échelle Y), son qui monte, aplatissement final
await p.evaluate(() => { const G = window.__game; G.kitchen.use({ st: G.kitchen.byId.get("crate_tomato") }, G.ctx); G.active = G.held.length - 1; G.kitchen.use({ st: G.kitchen.byId.get("board"), slot: G.kitchen.slots.find((s) => s.id === "board") }, G.ctx); });
const chops = [];
for (let i = 0; i < 3; i++) {
  r = await act(new Function("return " + use("board", "board"))(), (G) => { const s = G.kitchen.slots.find((x) => x.id === "board"); return +(s.mesh?.scale.y ?? 0).toFixed(3); }, 8);
  chops.push({ echelleY: range(r.out), sons: r.sons });
}
R["4_decoupe"] = chops;

// 4) Steak grillé : on avance la cuisson à la fin → jingle « perfect », éclat émissif, texte « Grillé à point ! »
r = await act((G) => { const s = G.kitchen.slots.find((x) => x.id === "grill0"); s.t = s.rule.time - 0.02; return s.phase; },
  (G) => { const s = G.kitchen.slots.find((x) => x.id === "grill0"); const e = s.mesh?.material?.emissive; return { phase: s.phase, emissif: e ? +(e.r + e.g + e.b).toFixed(3) : 0 }; }, 30);
R["5_steak_grille"] = { phases: [...new Set(r.out.map((o) => o.phase))], emissif_max: Math.max(...r.out.map((o) => o.emissif)), emissif_fin: r.out.at(-1).emissif, sons: r.sons };
R["5_steak_grille"].toast = await p.evaluate(() => window.__game.toast);

// 5) Assemblage : assiette active, + steak (note 2), + tomate (note 3 = recette complète → accord)
await p.evaluate(() => { window.__game.active = 0; });
r = await act(new Function("return " + use("grill", "grill0"))(), heldScale, 6);
R["6_steak_sur_assiette"] = { sons: r.sons };
r = await act(new Function("return " + use("board", "board"))(), heldScale, 18);
R["7_tomate_burger_fini"] = { echelle: range(r.out), sons: r.sons, recette: await p.evaluate(() => { const G = window.__game; const it = G.held[0]; return G.nameOf(it); }) };

// 6) Balancement de la main : un mouvement de souris décale la main, qui revient au repos
r = await act((G) => { G.updateSway(1 / 60, { x: 300, y: -120 }); return +G.heldGroup.position.x.toFixed(4); }, (G) => +G.heldGroup.position.x.toFixed(4), 40);
R["8_balancement"] = { apres_regard_m: r.r0, fin_m: r.out.at(-1) };

// 7) Vrai client à la fenêtre : on attend qu'il arrive, on lui fait commander le burger, on sert.
const ok = await p.evaluate(() => new Promise((res) => {
  const G = window.__game; const c = G.svc.spawnWindow({}); if (!c) return res("pas de client");
  const t0 = performance.now(); const wait = () => { if (c.state === "wait" && c.spot) { c.order = ["burger_simple"]; c.got = [false]; c.qual = []; c.patience = c.pmax; res("ok"); } else if (performance.now() - t0 > 20000) res("timeout:" + c.state); else setTimeout(wait, 100); }; wait();
}));
R["9_client"] = ok;
const money0 = await p.evaluate(() => window.__game.save.money);
r = await act((G) => G.serveWindow(), (G) => ({ argent: document.querySelector(".hs-money b")?.textContent, texte: [...document.querySelectorAll(".fl-text")].map((e) => e.textContent), pieces: document.querySelectorAll(".fl-coin").length, tampon: document.querySelector(".fl-stamp")?.textContent ?? null }), 40);
await p.screenshot({ path: "audit/micro-paiement.png" });
const money1 = await p.evaluate(() => window.__game.save.money);
R["10_service_paiement"] = { servi: r.r0, gain: money1 - money0, argent_affiche: r.out.map((o) => o.argent).filter((v, i, a) => v !== a[i - 1]), textes: r.out.find((o) => o.texte.length)?.texte, pieces_max: Math.max(...r.out.map((o) => o.pieces)), tampon: r.out.find((o) => o.tampon)?.tampon, sons: r.sons };
await p.waitForTimeout(2200);
R["10_service_paiement"].flottants_apres_2s = await p.evaluate(() => document.querySelectorAll(".floats > *").length);

// 8) Réduire les mouvements : plus de pièces en arc, plus de pop, plus de balancement
await p.evaluate(() => window.__feel.configure({ reduceMotion: true }));
r = await act((G) => { G.onPay({ amount: 20, perfect: true, combo: false, x: 4, y: 1.7, z: 0 }); G.updateSway(1 / 60, { x: 300, y: 0 }); return 0; }, (G) => ({ pieces: document.querySelectorAll(".fl-coin").length, texte: document.querySelectorAll(".fl-text").length, main: G.heldGroup.position.x }), 6);
R["11_reduire_mouvements"] = { pieces: Math.max(...r.out.map((o) => o.pieces)), texte_garde: Math.max(...r.out.map((o) => o.texte)), main: r.out.at(-1).main };
await p.evaluate(() => window.__feel.configure({ reduceMotion: false }));

// 9) Perf : 6 paiements parfaits rapprochés (pires cas de particules + flottants)
R["12_fps_rafale"] = await p.evaluate(() => new Promise((res) => {
  const G = window.__game; let n = 0, frames = 0; const t0 = performance.now();
  const iv = setInterval(() => { G.onPay({ amount: 30, perfect: true, combo: true, combos: n + 1, x: 4, y: 1.7, z: 0 }); if (++n >= 6) clearInterval(iv); }, 150);
  const tick = () => { frames++; if (performance.now() - t0 < 2000) requestAnimationFrame(tick); else res(+(frames / ((performance.now() - t0) / 1000)).toFixed(1)); };
  requestAnimationFrame(tick);
}));
await p.screenshot({ path: "audit/micro-rafale.png" });
console.log(JSON.stringify(R, null, 1));
console.log(logs.slice(0, 10).join("\n") || "console : aucune erreur");
await b.close();
