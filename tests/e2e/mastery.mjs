// E2E maîtrise (phase 2 / lot 1) : vraie partie, 10 commandes parfaites via le chemin de paiement du jeu (onPay),
// puis écran Maîtrise. Serveur dev requis (npx vite --port 5173). Capture : docs/screens/mastery-ecran.png.
// Usage : node tests/e2e/mastery.mjs   → code de sortie 1 si une vérification échoue.
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [], fails = [];
const check = (ok, msg) => { console.log((ok ? "OK   " : "FAIL ") + msg); if (!ok) fails.push(msg); };
p.on("console", (m) => { if (m.type() === "error") logs.push("ERR " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message));
await p.goto(process.env.E2E_URL ?? "http://localhost:5173/");
await p.waitForFunction("window.__ready === true");
await p.evaluate(() => localStorage.clear());
await p.reload(); await p.waitForFunction("window.__ready === true");
const g = (fn, a) => p.evaluate(fn, a);
// Nouvelle partie par l'API du jeu (indépendant de la mise en page du menu), puis service du jour 1.
const phase = await g(async () => {
  const G = window.__game; const { ui } = await import("/src/ui/store.ts");
  G.newGame("Test", 0, 1); G.startService(); ui.set({ screen: "play" }); G.update(0.016);
  return G.phase;
});
console.log("phase après startService :", phase);
check(phase === "running" || phase === "closing" || phase === "intro", "service démarré (" + phase + ")");
const money0 = await g(() => window.__game.save.money);
// 10 commandes parfaites et rapides, par le vrai gestionnaire de paiement
const res = await g(() => {
  const G = window.__game; const out = [];
  for (let i = 0; i < 10; i++) {
    G.onPay({ c: { order: ["burger_simple"], qual: [1], kind: "window" }, amount: 8, tip: 1, combo: false, perfect: true, quality: 1, waited: 10, x: 0, y: 1.7, z: 0 });
    out.push({ chain: G.mastery.chain.current, flow: G.mastery.flow.active });
    G.update(0.05);
  }
  return { out, save: G.save.mastery, toast: G.toast, money: G.save.money, unlocked: G.save.mastery.challenges.perfectChain.completed };
});
check(res.out[9].chain === 10, "chaîne de 10 atteinte");
check(res.out.some((o) => o.flow), "entrée en Flow pendant la série");
check(res.unlocked === true, "défi Chaîne Parfaite terminé et sauvegardé");
check(/Burger du Ma/.test(res.toast), "annonce de la récompense : " + res.toast);
check(res.save.challenges.speedServe.progress === 10, "Service éclair : 10 commandes rapides comptées");
check(res.money > money0, `argent en hausse (bonus Flow inclus) : ${money0} → ${res.money}`);
check(await g(() => window.__game.save.mastery.grades.burger_simple === "S"), "note S enregistrée (qualité transmise)");
// 2 s de jeu sans commande : la jauge baisse modérément (avant : vidée en ~0,6 s)
const meter = await g(() => { const G = window.__game; const a = G.mastery.flow.meter; for (let i = 0; i < 120; i++) G.update(1 / 60); return [a, G.mastery.flow.meter]; });
check(meter[0] - meter[1] < 0.05 && meter[0] - meter[1] > 0, `décroissance sur 2 s : ${meter[0].toFixed(3)} → ${meter[1].toFixed(3)}`);

// Écran Maîtrise
await g(async () => { const { ui } = await import("/src/ui/store.ts"); ui.set({ screen: "mastery" }); });
await p.waitForTimeout(400);
const txt = await p.textContent("body");
check(/Maîtrise/.test(txt) && /Chaîne Parfaite/.test(txt) && /TERMINÉ/.test(txt), "écran Maîtrise affiché avec le défi terminé");
check(/Burger du Maître/.test(txt) && /Verrouillé/.test(txt), "récompenses et astuces verrouillées affichées");
await p.screenshot({ path: "docs/screens/mastery-ecran.png" });
check(logs.length === 0, "aucune erreur console" + (logs.length ? " : " + logs.slice(0, 5).join(" | ") : ""));
await b.close();
console.log(fails.length ? `${fails.length} échec(s)` : "Tout est OK");
process.exit(fails.length ? 1 : 0);
