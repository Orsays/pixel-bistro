// Revue du lot F (15/12/2026) : soirée complète dans le navigateur, en anglais.
// Musique et ambiance de la place puis d'une boutique, achat d'une provision, retour au bistro, service,
// sauvegarde de mi-journée, rechargement, reprise : la provision doit toujours agir.
// Usage (serveur lancé : npx vite --port 5173) : node audit/lotf-review.mjs
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] });
const cx = await b.newContext({ viewport: { width: 1280, height: 720 } });
const p = await cx.newPage(); const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
p.on("console", (m) => { if (m.type() === "error" || /Failed to load/.test(m.text())) errs.push(m.text()); });
const rows = []; const row = (id, ok, d) => { rows.push(ok); console.log(`${ok ? "  OK    " : "  DÉFAUT"} ${id} — ${d}`); };
const E = (fn, a) => p.evaluate(fn, a); const wait = (ms) => p.waitForTimeout(ms);
const snap = () => E(() => { const s = window.__audio.snapshot(); return { music: s.musicFile, zone: s.ambience, indoor: s.weather?.isIndoors }; });
const boot = async () => { await p.reload(); await p.waitForFunction("window.__ready === true", null, { timeout: 30000 }); await wait(800);
  await p.locator("button[data-nav]:not([disabled])").first().hover(); await p.mouse.down(); await p.mouse.up(); await p.keyboard.press("Escape"); await wait(400); };

await p.goto("http://localhost:5173/");
await E(() => { localStorage.clear(); localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "low", controls: "pc", lang: "en" })); });
await boot();

// 1. Soirée en ville
await E(() => { const G = window.__game; G.newGame("Review", 0, 2); G.save.day = 8; G.save.completed = 7; G.save.tutorialDone = true; G.save.money = 2000; G.save.townPhase = "evening"; G.town.enter(); });
await wait(3500);
let s = await snap();
row("musique de la place", s.music === "music/closing.ogg", `piste ${s.music}`);
row("ambiance de la place", s.zone === "town" && s.indoor === false, `zone ${s.zone}, météo intérieure ${s.indoor}`);
const ui1 = await E(() => document.querySelector(".tw")?.innerText ?? "");
row("interface de la ville en anglais", /Evening in town/.test(ui1) && !/Soirée|Fermé|Ouvert/.test(ui1), ui1.split("\n").slice(0, 2).join(" | "));

// 2. Boutique ouverte vendant le café (épicerie) ou à défaut la première ouverte
const target = await E(() => { const G = window.__game; const open = (id) => G.town["isOpen"](id); return open("grocer") ? "grocer" : ["hardware", "carpenter", "florist", "service", "builders"].find(open); });
await E((id) => window.__game.town.goTo(id), target); await wait(2500);
s = await snap();
row(`ambiance intérieure (${target})`, s.zone === `shop_${target}` && s.indoor === true && s.music === "music/closing.ogg", `zone ${s.zone}, intérieure ${s.indoor}, piste ${s.music}`);
const dlg = await E(() => document.querySelector(".dlg, [class*=dlg]")?.innerText ?? "");
row("dialogue affiché", dlg.length > 20, dlg.replace(/\s+/g, " ").slice(0, 90));

// 3. Achat d'une provision (café à l'épicerie) puis sortie
let bought = null;
if (target === "grocer") bought = await E(() => window.__game.town.buyItem("coffee") ? "coffee" : null);
row("achat d'une provision", target !== "grocer" || bought === "coffee", bought ? `panier : ${await E(() => window.__game.save.eco.boosts.join(","))}` : `épicerie fermée ce soir (${target})`);
await E(() => window.__game.town.exitShop(true)); await wait(2500);
s = await snap();
row("retour sur la place", s.zone === "town" && s.indoor === false, `zone ${s.zone}`);

// 4. Fin de soirée, service du lendemain
await E(() => window.__game.town.leave()); await wait(800);
s = await snap();
row("fin de soirée : ambiance coupée", s.zone === null, `zone ${s.zone}`);
await E(() => { const G = window.__game; G.startService(); G.tut.on = false; G.svc.spawnT = 999; }); await wait(2500);
s = await snap();
const b1 = await E(() => ({ ids: window.__game.boostIds, fx: window.__game.boost }));
row("service : ambiance du restaurant", s.zone === "restaurant" && s.indoor === true, `zone ${s.zone}`);
if (bought) row("service : la provision agit", b1.ids.includes("coffee") && (b1.fx.cookSpeed ?? 0) > 0, JSON.stringify(b1));

// 5. Sauvegarde de mi-journée, rechargement, reprise
await E(() => window.__game.saveMidDay()); await wait(300);
await boot();
await E(() => { const G = window.__game; const d = JSON.parse(localStorage.getItem("pixelbistro.slot.2")); G.loadSave(d, 2, false); G.resumeSave(); }); await wait(800);
// le menu « Continuer » passe par la cinématique du jour ; sa fin lance startService(), qui détecte la mi-journée
await E(() => window.__game.startService()); await wait(2000);
const b2 = await E(() => ({ phase: window.__game.phase, ids: window.__game.boostIds, fx: window.__game.boost }));
if (bought) row("reprise mi-journée : la provision agit toujours", b2.phase === "running" && b2.ids.includes("coffee") && (b2.fx.cookSpeed ?? 0) > 0, JSON.stringify(b2));
else row("reprise mi-journée", b2.phase === "running", JSON.stringify(b2));

row("console", errs.length === 0, errs.length ? errs.slice(0, 4).join(" || ") : "aucune erreur");
console.log(rows.every(Boolean) ? "Aucune erreur." : `${rows.filter((x) => !x).length} défaut(s).`);
await b.close();
