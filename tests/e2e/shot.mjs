// Usage: node tests/e2e/shot.mjs "<query>" out.png [w] [h]
import { chromium } from "playwright";
const [,, query = "", out = "shot.png", w = "1280", h = "720"] = process.argv;
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
const logs = [];
p.on("console", (m) => { if (["error", "warning"].includes(m.type())) logs.push(m.type() + ": " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR: " + e.message));
await p.goto("http://localhost:5173/?" + query);
await p.waitForFunction("window.__ready === true", null, { timeout: 30000 }).catch(() => logs.push("not ready"));
await p.waitForTimeout(800);
await p.screenshot({ path: out });
console.log(logs.slice(0, 8).join("\n") || "no console issues");
await b.close();
