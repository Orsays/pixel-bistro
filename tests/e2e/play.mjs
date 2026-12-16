// Parcours e2e complet par la vraie interface : premier lancement (choix des contrôles) -> menu « tickets » -> Nouvelle partie
// -> emplacement -> nom -> cinématique -> service du jour 1 (burger simple cuisiné et servi à la fenêtre) -> paiement.
// Les postes sont trouvés via les données de la cuisine (kitchen.byId) : aucune coordonnée codée en dur, le script
// survit aux réaménagements de la cuisine. Captures dans docs/screens/. Serveur dev requis : npx vite --port 5173.
// Usage : node tests/e2e/play.mjs   → code de sortie 1 au premier échec (avec diagnostic).
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [];
p.on("console", (m) => { if (m.type() === "error") logs.push("ERR " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message + "\n" + (e.stack || "").split("\n").slice(0, 4).join("\n")));
const shot = (n) => p.screenshot({ path: `docs/screens/${n}.png` });
const g = (fn, a) => p.evaluate(fn, a);
async function fail(msg) {
  console.log("FAIL " + msg);
  console.log("diag:", JSON.stringify(await g(() => { const G = window.__game; return G?.save ? { phase: G.phase, held: G.held?.map((h) => h.type + ":" + h.state + (h.parts ? "[" + h.parts + "]" : "")), p: { x: +G.p.x.toFixed(2), z: +G.p.z.toFixed(2) }, served: G.ds?.served } : null; }).catch(() => null)));
  if (logs.length) console.log(logs.slice(0, 10).join("\n"));
  await shot("play-echec").catch(() => {}); await b.close(); process.exit(1);
}
const check = async (ok, msg) => { if (!ok) await fail(msg); console.log("OK   " + msg); };

// ---------------------------------------------------------------- Interface : premier lancement et menu
await p.goto(process.env.E2E_URL ?? "http://localhost:5173/");
await p.waitForFunction("window.__ready === true");
await p.evaluate(() => localStorage.clear()); // premier lancement garanti (choix des contrôles affiché)
await p.reload(); await p.waitForFunction("window.__ready === true");
await p.waitForTimeout(400); await shot("e1-firstrun");
await check(await p.locator(".card").count() > 0, "écran de premier lancement : choix des contrôles");
await p.click(".card >> nth=0"); // « PC »
await p.waitForSelector(".mm-rail"); await p.waitForTimeout(300); await shot("e2-menu");
await check(await p.locator(".mm-rail .mt").first().isDisabled(), "menu : « Continuer » désactivé sans sauvegarde");
await p.click(".mm-rail .mt >> nth=1"); // Nouvelle partie
await p.waitForSelector(".mm-slot .mt");
await p.click(".mm-slot .mt >> nth=0"); // emplacement 1 (vide)
await p.waitForSelector(".mm-form input");
await p.fill(".mm-form input", "Testeur");
await p.click(".mm-form .mm-btn.primary"); // Commencer
await p.waitForSelector(".cinebox", { timeout: 10000 }).catch(() => fail("la cinématique du jour 1 ne s'affiche pas"));
await p.waitForTimeout(1200); await shot("e3-cine");
await check(await g(() => window.__game.save.playerName === "Testeur" && localStorage.getItem("pixelbistro.slot.1") !== null), "partie créée et sauvegardée dans l'emplacement 1");
await p.click(".cinebox .btn >> nth=-1"); // Passer
await p.waitForTimeout(800);
await check(await g(() => window.__game.phase === "running"), "service du jour 1 démarré");

// ---------------------------------------------------------------- Cuisine : outils pilotés par les données
await g(() => {
  const G = window.__game;
  window.sim = (s) => { for (let i = 0; i < s * 20; i++) G.update(0.05); };
  window.press = (k) => { window.dispatchEvent(new KeyboardEvent("keydown", { code: k })); G.update(0.016); window.dispatchEvent(new KeyboardEvent("keyup", { code: k })); G.update(0.016); };
  // Centre de la cuisine : moyenne des emplacements d'assemblage et de l'îlot (zone de circulation).
  const ref = G.kitchen.slots.filter((s) => s.station === "assembly" || s.station === "island");
  const cx = ref.reduce((a, s) => a + s.x, 0) / ref.length, cz = ref.reduce((a, s) => a + s.z, 0) / ref.length;
  window.meshOf = (stationId, slotId) => {
    const st = G.kitchen.byId.get(stationId); if (!st) return null;
    return slotId ? st.slots.find((s) => s.id === slotId)?.hitMesh ?? null : st.hit;
  };
  /** Se place à `dist` m du poste, du côté du centre de la cuisine, et le vise. Renvoie la cible effectivement visée. */
  window.useAt = (stationId, slotId, dist = 0.85) => {
    const m = window.meshOf(stationId, slotId); if (!m) return "poste introuvable";
    const tx = m.position.x, ty = m.position.y, tz = m.position.z;
    let dx = cx - tx, dz = cz - tz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    G.p.x = tx + dx * dist; G.p.z = tz + dz * dist;
    for (let i = 0; i < 3; i++) G.update(0.016); // résolution des collisions
    const ax = tx - G.p.x, az = tz - G.p.z, ay = ty - 1.55;
    G.p.yaw = Math.atan2(-ax, -az); G.p.pitch = Math.atan2(ay, Math.hypot(ax, az)); G.update(0.016);
    return "ok";
  };
  window.heldStr = () => G.held.map((h) => h.type + ":" + h.state + (h.parts ? "[" + h.parts.join(",") + "]" : ""));
});
const use = async (st, slot, times = 1, dist = 0.85) => {
  const r = await g(([a, c, d]) => window.useAt(a, c, d), [st, slot ?? null, dist]);
  if (r !== "ok") await fail(`${st}${slot ? "/" + slot : ""} : ${r}`);
  for (let i = 0; i < times; i++) await g(() => window.press("KeyE"));
};
const held = () => g(() => window.heldStr());

// Burger simple (jour 1) : pain + steak cuit + tomate coupée sur une assiette.
await use("plates");
await check((await held()).some((h) => h.startsWith("plate")), "assiette prise : " + (await held()));
await use("crate_bun");
await check((await held()).some((h) => h.startsWith("plate") && h.includes("bun")), "pain posé sur l'assiette : " + (await held()));
await use("crate_patty");
await check((await held()).some((h) => h.startsWith("patty:raw")), "steak cru en main : " + (await held()));
await use("grill", "grill0");
await check(await g(() => window.__game.kitchen.slots.find((s) => s.id === "grill0").item?.type === "patty"), "steak posé sur la plaque");
await use("crate_tomato");
await check((await held()).some((h) => h.startsWith("tomato:raw")), "tomate en main : " + (await held()));
await use("board", "board", 4); // poser + 3 coups (le nombre de coups vient de stats.chopClicks)
const chops = await g(() => window.__game.stats.chopClicks);
const boardItem = await g(() => { const s = window.__game.kitchen.slots.find((x) => x.id === "board"); return s.item ? s.item.type + ":" + s.item.state : null; });
if (boardItem !== "tomato:chopped") { for (let i = 0; i < chops; i++) await g(() => window.press("KeyE")); }
await check((await g(() => { const s = window.__game.kitchen.slots.find((x) => x.id === "board"); return s.item ? s.item.type + ":" + s.item.state : null; })) === "tomato:chopped", "tomate coupée sur la planche");
await g(() => window.sim(1)); await shot("e4-cooking");
// Attendre la cuisson (sans brûler) : on surveille la phase de l'emplacement.
const cooked = await g(() => { const G = window.__game; const s = G.kitchen.slots.find((x) => x.id === "grill0"); for (let i = 0; i < 600 && s.phase !== "ready"; i++) G.update(0.05); return s.phase; });
await check(cooked === "ready", "steak cuit (phase « ready »)");
await shot("e5-ready");
await use("grill", "grill0");
await use("board", "board");
const h1 = await held();
await check(h1.some((h) => h.startsWith("plate") && h.includes("patty:cooked") && h.includes("tomato:chopped")), "burger assemblé : " + h1);

// ---------------------------------------------------------------- Service : un client à la fenêtre
await g(() => { const G = window.__game; G.svc.spawnT = 0; G.held.sort((a, b) => (a.type === "plate" ? 0 : 1) - (b.type === "plate" ? 0 : 1)); });
const waiting = await g(() => { const G = window.__game; for (let i = 0; i < 400 && !G.svc.customersAtWindow().length; i++) G.update(0.05); return G.svc.customersAtWindow().map((c) => c.order); });
await check(waiting.length > 0, "un client attend à la fenêtre : " + JSON.stringify(waiting));
const money0 = await g(() => window.__game.save.money);
// La hitbox de la fenêtre fait 1,4 m de profondeur : à 0,85 m du centre, la caméra serait dedans (cible ignorée par le jeu).
await use("window", null, 1, 1.9);
await g(() => window.sim(2)); await shot("e6-window");
const end = await g(() => { const G = window.__game; return { served: G.ds.served, money: G.save.money }; });
await check(end.served === 1, "client servi (ds.served = 1)");
await check(end.money > money0, `paiement reçu : ${money0} € → ${end.money} €`);
await check(logs.length === 0, "aucune erreur console" + (logs.length ? "\n" + logs.slice(0, 10).join("\n") : ""));
await b.close();
console.log("Parcours complet OK");
