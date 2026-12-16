// Tables invisibles au jour 1 (signalé le 12/12) : une table cachée ne doit ni bloquer, ni être ciblable.
// Le joueur part devant T1 et avance tout droit (touche Z/W maintenue). Jour 1 : il doit traverser ; jour 3 : T1 visible le bloque.
// Usage (serveur `npx vite --port 5173 --strictPort` lancé) : node audit/tables-day1.mjs
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [];
p.on("pageerror", (e) => logs.push("PAGEERROR: " + e.message));
p.on("console", (m) => { if (m.type() === "error") logs.push("error: " + m.text()); });
await p.goto("http://localhost:5173/");
await p.evaluate(() => { localStorage.clear(); localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "low" })); });
await p.reload();
await p.waitForFunction("window.__ready === true", null, { timeout: 30000 });
for (const day of [1, 2, 3]) {
  await p.evaluate((d) => {
    const G = window.__game; G.newGame("Test", 0, 3); G.save.day = d; G.save.completed = d - 1; G.startService(); G.tut.on = false;
    G.p.x = -1.4; G.p.z = -3.2; G.p.yaw = 0; G.p.pitch = -0.35;
  }, day);
  await p.waitForTimeout(400);
  const look = await p.evaluate(() => { const G = window.__game; return { visible: G.world.tableGroups.T1.visible, tag: document.querySelector(".hint, .target, .tgt, [class*=target]")?.textContent ?? "", tables: G.svc ? Object.keys(G.svc.tablesRT) : [] }; });
  await p.keyboard.down("KeyW"); await p.waitForTimeout(1500); await p.keyboard.up("KeyW");
  const z = await p.evaluate(() => +window.__game.p.z.toFixed(2));
  console.log(`jour ${day} : T1 visible=${look.visible} | tables du service ${JSON.stringify(look.tables)} | texte ciblé « ${look.tag.trim().slice(0, 40)} » | z après 1,5 s d'avance : ${z} (T1 en z=-4.3 → ${z < -4.9 ? "TRAVERSÉE" : "BLOQUÉ"})`);
  await p.screenshot({ path: `audit/tables-jour${day}.png` });
}
console.log(logs.slice(0, 10).join("\n") || "console : aucune erreur");
await b.close();
