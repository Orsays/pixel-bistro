// E2E HUD au PC (phase 2 / lot 14) : pendant le service, la souris est capturée (pointer lock) et tous les clics vont au
// canvas. On vérifie, avec une vraie capture et un vrai clavier, que chaque bouton du HUD a un équivalent clavier
// affiché : pause (Échap), livre (B : toucher = livre, maintenir = fiches épinglées), tickets (Tab), quête (J), et
// le tutoriel, qui ne pouvait pas être passé au PC avant ce lot (bouton seulement) : désormais dans le menu Pause.
// Usage : npm run e2e -- hudpc
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [], fails = [];
const check = (ok, msg) => { console.log((ok ? "OK   " : "FAIL ") + msg); if (!ok) fails.push(msg); };
p.on("console", (m) => { if (m.type() === "error") logs.push("ERR " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message));
await p.goto(process.env.E2E_URL ?? "http://localhost:5173/"); await p.waitForFunction("window.__ready === true");
await p.evaluate(() => localStorage.clear());
await p.reload(); await p.waitForFunction("window.__ready === true");
const g = (fn, a) => p.evaluate(fn, a);
const locked = () => g(() => !!document.pointerLockElement);
const lock = async () => {
  // Un clic sur le canvas demande la capture (input.md) ; on attend la capture accordée.
  await p.mouse.click(640, 360);
  await p.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 3000 }).catch(() => {});
  return locked();
};

// 1. Jour 1 avec tutoriel, contrôles PC
await g(async () => {
  const G = window.__game; const { ui } = await import("/src/ui/store.ts"); const { updateSettings } = await import("/src/core/settings.ts");
  updateSettings({ controls: "pc" });
  G.newGame("PC", 0, 1, false); G.save.tutorialDone = false;
  G.startService(); ui.set({ screen: "play", cine: null }); G.svc.spawnT = 1e9;
});
await p.waitForSelector(".hud .pausebtn", { timeout: 8000 });
const hints = await g(() => ({ pause: document.querySelector(".pausebtn kbd")?.textContent, book: document.querySelector(".bookbtn kbd")?.textContent,
  tskip: document.querySelector("[data-tskip]")?.textContent ?? null, tbtn: !!document.querySelector(".tutorial button") }));
check(hints.pause === "Esc" && hints.book === "B", `touches affichées sur les boutons : pause « ${hints.pause} », livre « ${hints.book} »`);
check(hints.tskip?.includes("Passer le tutoriel") && !hints.tbtn, `tutoriel : consigne clavier « ${hints.tskip} » à la place d'un bouton incliquable`);

// 2. Le problème, constaté : souris capturée, un clic sur le bouton Pause n'ouvre pas la pause
const got = await lock();
check(got, `souris capturée après un clic sur le canvas (${got})`);
if (got) {
  const box = await p.locator(".pausebtn").boundingBox();
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(200);
  check(await g(() => !window.__game.paused), "clic sur le bouton Pause pendant la capture : sans effet (constat du problème)");
}

// 3. Livre : maintenir B = fiches épinglées, relâcher = fermées ; toucher B = livre ouvert (pause)
await p.keyboard.down("KeyB"); await p.waitForTimeout(450);
const pins = await g(() => !!document.querySelector(".pins"));
await p.keyboard.up("KeyB"); await p.waitForTimeout(250);
const pinsAfter = await g(() => !!document.querySelector(".pins"));
check(pins && !pinsAfter, `B maintenu : fiches épinglées (${pins}), relâché : fermées (${!pinsAfter})`);
await p.keyboard.press("KeyB"); await p.waitForTimeout(300);
const book = await g(() => ({ paused: window.__game.paused, lock: !!document.pointerLockElement }));
const bookScreen = await g(async () => (await import("/src/ui/store.ts")).ui.get().screen);
check(bookScreen === "recipes" && book.paused && !book.lock, `B touché : livre ouvert (${bookScreen}), jeu en pause, souris libérée`);
await g(async () => { const { ui } = await import("/src/ui/store.ts"); ui.set({ screen: window.__game.bookBack }); window.__game.pause(false); });

// 4. Tickets : Tab ouvre et ferme la vue des tickets (bouton « fermer » incliquable pendant la capture)
await lock();
await p.keyboard.press("Tab"); await p.waitForTimeout(250);
const rOpen = await g(() => !!document.querySelector(".receipts"));
await p.keyboard.press("Tab"); await p.waitForTimeout(250);
const rClosed = await g(() => !document.querySelector(".receipts"));
check(rOpen && rClosed, `Tab : tickets ouverts (${rOpen}) puis fermés (${rClosed})`);

// 5. Échap : pause (la capture est rendue) ; le menu Pause propose « Passer le tutoriel », qui marche
await lock();
await p.keyboard.press("Escape");
await p.waitForFunction(() => window.__game.paused, null, { timeout: 3000 }).catch(() => {});
const paused = await g(() => ({ paused: window.__game.paused, lock: !!document.pointerLockElement }));
check(paused.paused && !paused.lock, `Échap : pause, souris libérée ${JSON.stringify(paused)}`);
const skipBtn = p.locator(".pause button", { hasText: "Passer le tutoriel" });
check(await skipBtn.count() === 1, "menu Pause : bouton « Passer le tutoriel » présent pendant le tutoriel");
await p.screenshot({ path: "docs/screens/hudpc-pause.png" });
await skipBtn.click(); await p.waitForTimeout(300);
const after = await g(() => ({ tut: window.__game.tut.on, done: window.__game.save.tutorialDone, paused: window.__game.paused, box: !!document.querySelector(".tutorial") }));
check(!after.tut && after.done && !after.paused && !after.box, `tutoriel passé depuis la pause, jeu repris ${JSON.stringify(after)}`);
await g(() => window.__game.pause(true)); await p.waitForTimeout(200);
check(await p.locator(".pause button", { hasText: "Revoir le tutoriel" }).count() === 1, "hors tutoriel : la pause propose de nouveau « Revoir le tutoriel »");
await g(() => window.__game.pause(false));

// 6. Tactile : pas de capture, le bouton du tutoriel reste un vrai bouton, pas de touche affichée
await g(async () => {
  const { updateSettings } = await import("/src/core/settings.ts"); document.exitPointerLock?.(); updateSettings({ controls: "touchA" });
  const G = window.__game; G.tut.on = true; G.save.tutorialDone = false; G.pushHud();
});
await p.waitForTimeout(300);
const touch = await g(() => ({ btn: !!document.querySelector(".tutorial button"), kbd: document.querySelectorAll(".hbtn kbd").length }));
check(touch.btn && touch.kbd === 0, `tactile : bouton « Passer » cliquable, aucune touche affichée ${JSON.stringify(touch)}`);
await p.click(".tutorial button"); await p.waitForTimeout(200);
check(await g(() => !window.__game.tut.on && window.__game.save.tutorialDone), "tactile : tutoriel passé par le bouton");

check(!logs.length, `aucune erreur console (${logs.length})${logs.length ? " : " + logs.slice(0, 3).join(" | ") : ""}`);
await b.close();
console.log(fails.length ? `\n${fails.length} échec(s)` : "\nhudpc : tout OK");
process.exit(fails.length ? 1 : 0);
