// Parcours e2e : menu -> nouvelle partie -> cinématique -> service jour 1 (burger complet) -> bilan. Captures dans docs/screens.
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [];
p.on("console", (m) => { if (m.type() === "error") logs.push("ERR " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message + "\n" + (e.stack || "").split("\n").slice(0, 4).join("\n")));
await p.goto("http://localhost:5173/");
await p.waitForFunction("window.__ready === true");
const shot = (n) => p.screenshot({ path: `docs/screens/${n}.png` });
await p.waitForTimeout(500); await shot("e1-firstrun");
await p.click(".card >> nth=0");
await p.waitForTimeout(300); await shot("e2-menu");
await p.click(".menucol .btn >> nth=1"); await p.click(".slotbtn >> nth=0"); await p.click(".btn.primary");
await p.waitForTimeout(1500); await shot("e3-cine");
await p.waitForTimeout(2500); await shot("e3b-cine"); await p.click(".cinebox .btn >> nth=-1");
await p.waitForTimeout(800);
const g = (fn, ...a) => p.evaluate(fn, ...a);
await g(() => { const G = window.__game; window.aim = (x, y, z, px, pz) => { if (px !== undefined) { G.p.x = px; G.p.z = pz; } const dx = x - G.p.x, dz = z - G.p.z, dy = y - 1.55; G.p.yaw = Math.atan2(-dx, -dz); G.p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); G.update(0.016); }; window.press = (k) => { window.dispatchEvent(new KeyboardEvent("keydown", { code: k })); G.update(0.016); }; window.sim = (s) => { for (let i = 0; i < s * 20; i++) G.update(0.05); }; });
const act = async (x, y, z, px, pz, key = "KeyE", n = 1) => { await g(([x, y, z, px, pz]) => window.aim(x, y, z, px, pz), [x, y, z, px, pz]); for (let i = 0; i < n; i++) await g((k) => window.press(k), key); };
await act(-1.55, 1.1, -2.15, -1.0, -1.2);           // assiette
await act(-2.95, 1.32, -1.95, -1.2, -1.2);          // pain -> assiette
await act(-2.5, 1.08, -1.95, -1.2, -1.2);           // steak
await act(-1.15, 1.05, 2.1, -0.7, 0.9);             // plaque
await act(-2.95, 1.32, -1.3, -1.2, -0.7);           // tomate
await act(-1.85, 0.94, 2.15, -1.3, 0.9, "KeyE", 4); // planche : poser + 3 coups
await g(() => window.sim(1)); await shot("e4-cooking");
await g(() => window.sim(10)); await shot("e5-ready");
await act(-1.15, 1.05, 2.1, -0.7, 0.9);             // reprendre steak (cuit)
await act(-1.85, 0.94, 2.15, -1.3, 0.9);            // tomate coupée
await g(() => { const G = window.__game; G.held.sort((a, b) => (a.type === "plate" ? 0 : 1) - (b.type === "plate" ? 0 : 1)); });
console.log("held:", JSON.stringify(await g(() => window.__game.held.map(h => h.type + ":" + h.state + (h.parts ? "[" + h.parts + "]" : "")))));
console.log("held:", JSON.stringify(await g(() => window.__game.held)));
await g(() => { const G = window.__game; G.svc.spawnT = 0; }); await g(() => window.sim(6));
await g(() => { const G = window.__game; G.p.x = 1.8; G.p.z = -0.2; G.p.yaw = -Math.PI / 2; G.p.pitch = -0.12; window.sim(1); });
await act(3.95, 1.3, 0, 1.8, -0.2); await g(() => window.sim(2));
await shot("e6-window");
console.log("custs:", JSON.stringify(await g(() => window.__game.svc.custs.map((c) => ({ s: c.state, o: c.order, k: c.kind })))));
console.log("hud:", JSON.stringify(await g(() => { const G = window.__game; return { served: G.ds.served, money: G.save.money, plates: G.plates }; })));
console.log(logs.slice(0, 10).join("\n") || "no console errors");
await b.close();
