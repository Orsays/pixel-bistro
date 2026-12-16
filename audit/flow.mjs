// Lot 5 — flow dynamique dans le vrai service (vrais clients, vraies formules), simulation avancée à la main par pas de 50 ms.
// Scénarios : personne ne sert (le joueur coule), service instantané (joueur parfait), réglage désactivé.
// Usage (serveur `npx vite --port 5173 --strictPort` lancé) : node audit/flow.mjs
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const logs = [];
p.on("pageerror", (e) => logs.push("PAGEERROR: " + e.message));
p.on("console", (m) => { if (m.type() === "error") logs.push("error: " + m.text()); });

async function scenario(name, { adaptive = true, serve = false, secs = 120 }) {
  await p.goto("http://localhost:5173/");
  await p.evaluate((a) => { localStorage.clear(); localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "low", adaptive: a })); }, adaptive);
  await p.reload();
  await p.waitForFunction("window.__ready === true", null, { timeout: 30000 });
  return p.evaluate(async ({ serve, secs }) => {
    const G = window.__game; G.newGame("Test", 0, 3); G.save.day = 8; G.save.completed = 7; G.startService(); G.tut.on = false;
    G.pause(true); // la boucle du jeu ne fait plus avancer le service : on le pilote ici
    G.t = G.def.length * 0.2; G.frac = 0.2; // après l'échauffement, avant le premier rush
    const S = G.svc, dt = 0.05, trace = []; let pays = 0, angry0 = G.ds.angry, arrivals = 0; const seen = new Set();
    for (let i = 0; i * dt < secs; i++) {
      G.t += dt; G.frac = Math.min(0.92, G.t / G.def.length);
      if (serve) for (const c of [...S.custs]) {
 if (c.state === "wait_order") c.state = "wait";
        else if (c.state === "wait" && c.pmax - c.patience > 1.5) { c.qual = c.order.map(() => 1); c.got = c.order.map(() => true); S.pay(c); pays++; }
      }
      S.update(dt, G.time + i * dt, true);
      for (const c of S.custs) if (!seen.has(c.id)) { seen.add(c.id); arrivals++; }
      if (i % 100 === 0) trace.push(+S.flow.mul.toFixed(3));
      if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    return { mul: +S.flow.mul.toFixed(3), lo: +S.flow.lo.toFixed(3), hi: +S.flow.hi.toFixed(3), enabled: S.flow.enabled, arrivals, pays, angry: G.ds.angry - angry0,
      patienceNew: +S.flow.patience.toFixed(3), trace };
  }, { serve, secs }).then((r) => console.log(`== ${name} : rythme final ${r.mul} (min ${r.lo}, max ${r.hi}) | arrivés ${r.arrivals}, servis ${r.pays}, fâchés ${r.angry} | patience des nouveaux ×${r.patienceNew} | actif ${r.enabled}\n   trace (toutes les 5 s) : ${r.trace.join(" ")}`));
}

await scenario("1. Personne ne sert", {});
await scenario("2. Service instantané", { serve: true });
await scenario("3. Réglage désactivé, personne ne sert", { adaptive: false });
console.log(logs.slice(0, 10).join("\n") || "console : aucune erreur");
await b.close();
