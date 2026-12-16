// HUD : centre de l'écran dégagé, pas de chevauchement entre blocs, rien hors écran, icônes rendues.
// HUD « chargé » (jour 22 : tickets, notification, événement, 2 objets portés), en 1280×720 et en mobile 844×390.
// Usage : serveur `npx vite --port 5173`, puis `node audit/hud.mjs [prefixe-captures]` (ex. docs/screens/phaseD-hud).
import { chromium } from "playwright";
const shots = process.argv[2];
const b = await chromium.launch({ executablePath: process.env.PW_CHROME || undefined, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const logs = []; let fail = 0;
for (const [w, h, name] of [[1280, 720, "pc"], [844, 390, "mobile"]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on("console", (m) => { if (m.type() === "error") logs.push(name + " error: " + m.text()); });
  p.on("pageerror", (e) => logs.push(name + " PAGEERROR " + e.message));
  await p.goto(process.env.URL ?? "http://localhost:5173/"); await p.waitForFunction("window.__ready === true");
  await p.evaluate(() => localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "high" })));
  await p.reload(); await p.waitForFunction("window.__ready === true");
  await p.evaluate(() => {
    const G = window.__game; G.ensureSystems(); const s = G.save; s.playerName = "Test"; s.day = 22; s.completed = 21; s.money = 1234; s.rep = 60;
    s.upgrades = ["grill2", "fryer2", "tables_a", "tables_b", "tables_c", "hands2", "hands3"];
    G.loadSave(s, 1); G.startService(); for (let i = 0; i < 300; i++) G.update(0.05);
    G.p.x = 0.9; G.p.z = 0.5; G.p.yaw = -Math.PI / 2; G.p.pitch = -0.1;
    G.held.push({ type: "plate", state: "raw", parts: ["bun:raw", "patty:cooked"], q: 1 }, { type: "cola", state: "done", q: 1 }); G.active = 1; G.renderHeld();
    G.say("Ça brûle ! Vite !", "alert"); G.eventMsg = "Festival dans la rue !"; G.eventIcon = "tent"; G.eventT = 5; G.hudT = 0; G.update(0.016);
  });
  await p.waitForTimeout(500);
  if (shots) await p.screenshot({ path: `${shots}-${name}.png` });
  const r = await p.evaluate(() => {
    const W = innerWidth, H = innerHeight;
    const first = (sel) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).find((r) => r.width > 0);
    const center = { left: W * 0.3, right: W * 0.7, top: H * 0.33, bottom: H * 0.62 }; // zone de jeu à garder libre (hors viseur/indication)
    const inter = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    const groups = { status: ".status", centre: ".hcenter", rail: ".rail", pause: ".pausebtn", held: ".heldbar", tuto: ".tutorial", tactile: ".tbtns", fleches: ".arrow.r" };
    const rects = Object.fromEntries(Object.entries(groups).map(([k, s]) => [k, first(s)]).filter(([, v]) => v));
    const inCenter = Object.entries(rects).filter(([, r]) => inter(r, center) > 0).map(([k]) => k);
    const overlaps = []; const ks = Object.keys(rects); for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) if (inter(rects[ks[i]], rects[ks[j]]) > 0) overlaps.push(ks[i] + "×" + ks[j]);
    const svgs = [...document.querySelectorAll("svg.ico")];
    const offscreen = Object.entries(rects).filter(([, r]) => r.left < 0 || r.top < 0 || r.right > W || r.bottom > H).map(([k]) => k);
    return { inCenter, overlaps, offscreen, icons: svgs.length, emptyIcons: svgs.filter((s) => !s.querySelector("rect")).length, worldTagIcons: document.querySelectorAll(".tags svg.ico").length, tickets: document.querySelectorAll(".ticket").length, toast: !!document.querySelector(".hcard.toast"), event: !!document.querySelector(".hcard.event"), held: document.querySelectorAll(".hcard.held").length };
  });
  const ok = !r.inCenter.length && !r.overlaps.length && !r.offscreen.length && !r.emptyIcons && r.toast && r.event && r.held === 2;
  if (!ok) fail++;
  console.log((ok ? "OK    " : "ÉCHEC ") + name, JSON.stringify(r));
  await p.close();
}
console.log(logs.slice(0, 8).join("\n") || "console : aucune erreur");
await b.close();
process.exit(fail ? 1 : 0);
