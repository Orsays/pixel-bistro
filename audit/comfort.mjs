// Lot 11 — confort : aimantation, tolérance de visée (100 ms), mémoire d'appui (150 ms), retrait de garniture, tickets crème → orange.
// Usage (serveur `npx vite --port 5173 --strictPort` lancé) : node audit/comfort.mjs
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

// Outils dans la page : viser un point, attendre des images, trouver une position d'où la cible est visée.
await p.evaluate(() => {
  const G = window.__game;
  G.newGame("Test", 0, 3); G.save.day = 5; G.save.completed = 4; G.startService(); G.tut.on = false; G.svc.update = () => {}; // pas de clients : on teste la visée seule
  window.frames_ = (n = 2) => new Promise((r) => { const f = () => (--n <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  window.aim = (x, y, z, dyaw = 0) => { const ex = G.p.x, ey = G.p.y + 1.55, ez = G.p.z, dx = x - ex, dz = z - ez; G.p.yaw = Math.atan2(-dx, -dz) + dyaw; G.p.pitch = Math.atan2(y - ey, Math.hypot(dx, dz)); };
  window.placeFor = async (h) => {
    for (const [ox, oz] of [[0, 0.9], [0, -0.9], [0.9, 0], [-0.9, 0], [0.6, 0.6], [-0.6, 0.6], [0.6, -0.6], [-0.6, -0.6]]) {
      G.p.x = h.position.x + ox; G.p.z = h.position.z + oz; G.p.y = 0; aim(h.position.x, h.position.y, h.position.z); await frames_(3);
      if (G.pickAt(0, 0, false)?.st === h.userData.target.st && G.pickAt(0, 0, false)?.slot === h.userData.target.slot) return [ox, oz];
    }
    return null;
  };
});

// 1) Aimantation : on tourne le regard petit à petit (des deux côtés) ; jusqu'où le rayon central / l'aimant gardent-ils la cible ?
for (const kind of ['assembly', 'crate', 'bell']) for (const side of [1, -1]) {
  const mag = await p.evaluate(async ([kind, side]) => {
    const G = window.__game;
    const h = kind === 'assembly' ? G.kitchen.find('assembly')[0].hitMesh : G.kitchen.targets.find((m) => m.userData.target?.st.kind === kind);
    if (!h) return { err: 'pas de cible ' + kind };
    const me = h.userData.target; const from = await placeFor(h); if (!from) return { err: 'position introuvable' };
    const same = (t) => t && t.st === me.st && t.slot === me.slot;
    let center = 0, magnet = 0, after = '';
    for (let d = 0; d <= 0.3; d += 0.0025) {
      aim(h.position.x, h.position.y, h.position.z, d * side); await frames_(1); G.cam.updateMatrixWorld(true);
      const c = G.pickAt(0, 0, false);
      if (same(c)) center = d; else if (!after) after = c ? c.st.kind + (c.slot ? ':' + c.slot.id : '') : 'rien';
      if (same(G.pick())) magnet = d;
    }
    return { centre: +(center * 57.3).toFixed(1), aimant: +(magnet * 57.3).toFixed(1), after };
  }, [kind, side]);
  console.log(`== 1. Aimantation ${kind} (${side > 0 ? 'gauche' : 'droite'}) : rayon central jusqu'à ${mag.centre}°, avec aimant ${mag.aimant}° (gain ${(mag.aimant - mag.centre).toFixed(1)}°) ; ensuite le centre vise : ${mag.after}`, mag.err ?? '');
}

// 2) Tolérance de visée : on sort brutalement la cible du viseur ; elle doit rester ~100 ms puis disparaître.
const coy = await p.evaluate(async () => {
  const G = window.__game, h = G.kitchen.find("assembly")[0].hitMesh;
  await placeFor(h); await frames_(3);
  const had = !!G.target; const off = await (async () => { for (const d of [1.2, 1.6, 2.2, Math.PI]) { aim(h.position.x, h.position.y, h.position.z, d); G.cam.rotation.set(G.p.pitch, G.p.yaw, 0); G.cam.updateMatrixWorld(true); if (!G.pick()) return d; } return Math.PI; })(); aim(h.position.x, h.position.y, h.position.z); await frames_(3); aim(h.position.x, h.position.y, h.position.z, off); const t0 = performance.now(); const seen = [];
  while (performance.now() - t0 < 300) { await frames_(1); seen.push([Math.round(performance.now() - t0), !!G.target]); }
  const lastOn = seen.filter(([, v]) => v).pop()?.[0] ?? 0;
  return { had, lastOn, offAt: seen.find(([, v]) => !v)?.[0] };
});
console.log(`== 2. Tolérance : cible tenue jusqu'à ${coy.lastOn} ms après le décrochage, perdue à ${coy.offAt} ms (visée initiale ${coy.had})`);

// 3) Mémoire d'appui : E pressé dans le vide, puis viseur sur une caisse 80 ms plus tard → ingrédient pris.
//    Contre-épreuve : 300 ms plus tard → rien.
const crateOf = async () => p.evaluate(async () => {
  const G = window.__game;
  for (const h of G.kitchen.targets.filter((m) => m.userData.target?.st.kind === 'crate')) if (await placeFor(h)) { window.__crate = h; return true; }
  return false;
});
/** Décalage de regard pour lequel le viseur (aimant compris) ne vise rien. */
await p.evaluate(() => { window.awayFrom = async (h) => { for (const d of [0, 1.2, 2.2]) { aim(h.position.x, h.position.y, h.position.z, d); window.__game.p.pitch = 1.3; /* plafond */ await frames_(10); if (!window.__game.target) return d; } return null; }; });
for (const delay of [40, 400]) {
  await crateOf();
  const r = await p.evaluate(async (delay) => {
    const G = window.__game, h = window.__crate; G.held.length = 0; G.renderHeld();
    const off = await awayFrom(h); await frames_(10);
    const before = G.target ? G.target.st.kind : 'rien';
    let usedAt = -1; const orig = G.kitchen.use.bind(G.kitchen); G.kitchen.use = (...a) => { const ok = orig(...a); if (ok && usedAt < 0) usedAt = performance.now(); return ok; };
    const t0 = performance.now();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }));
    await new Promise((r) => setTimeout(r, delay)); const aimAt = performance.now() - t0;
    aim(h.position.x, h.position.y, h.position.z); await frames_(6);
    G.kitchen.use = orig;
    return { before, aimAt: Math.round(aimAt), usedAt: usedAt < 0 ? null : Math.round(usedAt - t0), held: G.held.map((i) => i.type) };
  }, delay);
  console.log(`== 3. Mémoire d'appui : E sur « ${r.before} », viseur sur la caisse à ${r.aimAt} ms → action à ${r.usedAt ?? '—'} ms, en main ${JSON.stringify(r.held)} ${delay < 150 ? '(attendu : pris)' : '(attendu : rien)'}`);
}

// 4) Retrait de garniture : assiette pain + steak + tomate posée ; F reprend la tomate (coupée), l'invite l'annonce.
const rm = await p.evaluate(async () => {
  const G = window.__game, sl = G.kitchen.find("assembly")[0];
  const plate = { type: "plate", state: "raw", parts: ["bun:raw", "patty:cooked", "tomato:chopped"], q: 1 };
  G.kitchen.place(sl, plate); G.held.length = 0; G.renderHeld();
  await placeFor(sl.hitMesh); await frames_(8); G.pushHud?.(); await frames_(4);
  const prompt = document.querySelector(".prompt")?.textContent ?? "";
  window.__audio.log.length = 0;
  return { prompt };
});
await p.keyboard.press("KeyF");
await p.waitForTimeout(150);
const rm2 = await p.evaluate(() => { const G = window.__game, sl = G.kitchen.find("assembly")[0]; return { held: G.held.map((i) => `${i.type}:${i.state}`), parts: sl.item?.parts, sons: window.__audio.log.map((e) => e.name + (e.opt?.i !== undefined ? ":" + e.opt.i : "")) }; });
console.log(`== 4. Retrait : invite « ${rm.prompt} » → en main ${JSON.stringify(rm2.held)}, assiette ${JSON.stringify(rm2.parts)}, sons ${rm2.sons.join(" ")}`);
await p.screenshot({ path: "audit/comfort-retrait.png" });

// 5) Tickets : couleur du papier selon l'attente (--wait 0 → 1), sans rouge.
const tk = await p.evaluate(() => {
  const rail = document.querySelector(".rail") ?? document.body; const out = [];
  for (const w of [0, 0.5, 1]) { const d = document.createElement("div"); d.className = "ticket"; d.style.setProperty("--wait", String(w)); rail.appendChild(d); out.push([w, getComputedStyle(d).backgroundColor, getComputedStyle(d).borderTopColor]); d.remove(); }
  return out;
});
console.log("== 5. Tickets (attente → fond / bord) :", tk.map(([w, bg, bd]) => `${w} → ${bg} / ${bd}`).join(" | "));

console.log(logs.slice(0, 10).join("\n") || "console : aucune erreur");
await b.close();
