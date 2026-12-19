// E2E ville et boutiques au PC (phase 2 / lot 18), avec une vraie capture de souris et de vrais clics / touches :
// sur la place, la souris est capturée (les clics vont au canvas) ; Échap ouvre le menu et rend la liste cliquable ;
// en boutique la souris est libre (dialogue, catalogue, achat, fermeture) ; en sortant, la capture revient ;
// devant une porte, E fait entrer ; « Rentrer » depuis le menu ramène au bistro.
// Usage : npm run e2e -- townpc
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [], fails = [];
const check = (ok, msg) => { console.log((ok ? "OK   " : "FAIL ") + msg); if (!ok) fails.push(msg); };
p.on("console", (m) => { if (m.type() === "error") logs.push("ERR " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message));
await p.goto(process.env.E2E_URL ?? "http://localhost:5173/"); await p.waitForFunction("window.__ready === true");
await p.evaluate(async () => { localStorage.clear(); const { updateSettings } = await import("/src/core/settings.ts"); updateSettings({ first: false, controls: "pc" }); });
await p.reload(); await p.waitForFunction("window.__ready === true");
const g = (fn, a) => p.evaluate(fn, a);
const locked = () => g(() => !!document.pointerLockElement);
const state = () => g(async () => { const { ui } = await import("/src/ui/store.ts"); const u = ui.get(); const G = window.__game;
  return { phase: G.phase, screen: u.screen, menu: G.town.menuOpen, dialog: !!u.shopDialog, catalog: u.catalog ?? null, lock: !!document.pointerLockElement, money: G.save.money }; });
const lockNow = async () => { await p.mouse.click(640, 300); await p.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 3000 }).catch(() => {}); return locked(); };

// 1. Soirée en ville (jour 3, 200 €), place : capture de la souris par un clic
await g(async () => { const G = window.__game; G.newGame("Ville", 0, 1, false); Object.assign(G.save, { day: 3, completed: 2, tutorialDone: true, money: 200 }); G.town.enter(); });
await p.waitForSelector(".tw-panel", { timeout: 8000 });
check(await lockNow(), "place : souris capturée après un clic");
const hint = await g(() => ({ locked: document.querySelector(".tw-panel").classList.contains("locked"), esc: document.querySelector(".tw-esc")?.textContent }));
check(hint.locked && /Échap/.test(hint.esc ?? ""), `liste marquée inactive, consigne « ${hint.esc} »`);

// 2. Constat : clic sur une boutique de la liste pendant la capture = sans effet
const row = p.locator(".tw-shop:not(.closed)").first();
const box = await row.boundingBox();
await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(300);
check((await state()).phase === "town", "clic sur la liste pendant la capture : on reste sur la place (attendu, la consigne dit Échap)");

// 3. Échap : menu ouvert, souris libre ; « Reprendre » referme et recapture
await p.keyboard.press("Escape"); await p.waitForTimeout(400);
let s = await state();
check(s.menu && !s.lock, `Échap : menu ouvert, souris libre ${JSON.stringify({ menu: s.menu, lock: s.lock })}`);
await p.click(".tw-menu .btn.primary");
await p.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 3000 }).catch(() => {});
s = await state();
check(!s.menu && s.lock, `« Reprendre » : menu fermé, souris recapturée ${JSON.stringify({ menu: s.menu, lock: s.lock })}`);

// 4. Échap puis clic sur une boutique ouverte de la liste : on entre, dialogue affiché, souris libre
await p.keyboard.press("Escape"); await p.waitForTimeout(400);
const shopName = await row.locator("b").first().textContent();
await row.click(); await p.waitForTimeout(1200);
s = await state();
check(s.phase === "shop" && s.dialog && !s.lock, `liste (menu ouvert) : entrée dans « ${shopName} », dialogue, souris libre ${JSON.stringify({ phase: s.phase, dialog: s.dialog, lock: s.lock })}`);

// 5. Dialogue : « Voir la marchandise » (vrai clic) → catalogue ; achat par double clic ; fermeture
await p.waitForSelector(".dlg-choice", { timeout: 4000 });
// Réplique encore en cours d'écriture : 1er clic = toute la réplique (avant le lot 18, ce clic était perdu), 2e = choix
const typing0 = await g(() => !!document.querySelector(".dlg-caret"));
await p.click(".dlg-choice >> nth=0"); await p.waitForTimeout(300);
const full = await g(() => !document.querySelector(".dlg-caret"));
check(!typing0 || full, `clic pendant l'écriture : réplique affichée en entier (écriture en cours au clic : ${typing0})`);
await p.click(".dlg-choice >> nth=0"); await p.waitForTimeout(500);
s = await state();
check(!!s.catalog, `choix « Voir la marchandise » cliqué : catalogue ouvert (${s.catalog})`);
// Lot 18 : un clic sélectionne seulement (avant : la ligne survolée était déjà sélectionnée, donc chaque clic achetait,
// et la sélection restait sur la même POSITION après réordonnancement : deux clics = deux articles différents achetés).
const before = s.money;
const buyable = p.locator(".sf-row:not(.blocked):not(.poor)").nth(1);
const wanted = (await buyable.locator(".sf-n b, .sf-n").first().textContent()).slice(0, 12);
await buyable.click(); await buyable.click(); await p.waitForTimeout(300);
const sel1 = await g(() => ({ money: window.__game.save.money, detail: document.querySelector(".sf-detail h3")?.textContent }));
check(sel1.money === before && wanted.startsWith(sel1.detail.slice(0, 6)), `deux clics sur une ligne : article affiché (« ${sel1.detail} »), rien acheté (${sel1.money} €)`);
await p.click(".sf-buy"); await p.waitForTimeout(400);
const after1 = await g(() => ({ money: window.__game.save.money, bought: [...window.__game.town.bought], detail: document.querySelector(".sf-detail h3")?.textContent }));
check(after1.bought.length === 1 && after1.money < before && after1.detail === sel1.detail, `« Acheter » : 1 achat (${after1.bought}), ${before} € → ${after1.money} €, la sélection reste sur l'article acheté`);
s = await state();
await p.click(".sf-close"); await p.waitForTimeout(400);
s = await state();
check(!s.catalog && s.dialog, "catalogue fermé : retour au dialogue");

// 6. « Au revoir ! » puis « Partir » (vrais clics ; 1er clic = réplique entière si elle s'écrit encore) : retour sur
//    la place, la souris est recapturée (le clic compte comme geste)
const pick = async (label) => { for (let k = 0; k < 2; k++) { const c = p.locator(".dlg-choice", { hasText: label }); if (!(await c.count())) return false; await c.first().click(); await p.waitForTimeout(450); } return true; };
await pick("Au revoir"); await pick("Partir");
await p.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 3000 }).catch(() => {});
s = await state();
check(s.phase === "town" && !s.dialog, `sortie de boutique : retour sur la place (${s.phase})`);
check(s.lock || await lockNow(), `place : souris capturée de nouveau (directement : ${s.lock})`);

// 7. Devant une porte, touche E : on entre (vrai clavier, souris capturée)
const door = await g(async () => {
  const G = window.__game; const { spotWorld } = await import("/src/world/town.ts");
  const open = "hardware"; const w = spotWorld(open); // boutique ouverte vérifiée à l'étape 4
  Object.assign(G.p, { x: w.approach.x, z: w.approach.z, yaw: w.faceDoor, pitch: -0.05, vx: 0, vz: 0 });
  for (let i = 0; i < 5; i++) G.update(0.05);
  return { open, prompt: document.querySelector(".tw-prompt")?.textContent ?? null };
});
await p.keyboard.press("KeyE"); await p.waitForTimeout(1000);
s = await state();
check(s.phase === "shop" && s.dialog && !s.lock, `porte (${door.open}) : touche E, entrée en boutique, souris libre`);
await g(() => window.__game.town.exitShop(true)); await p.waitForTimeout(300);

// 8. Échap puis « Rentrer » : retour au bistro
await lockNow();
await p.keyboard.press("Escape"); await p.waitForTimeout(400);
await p.click(".tw-menu .btn >> nth=1"); await p.waitForTimeout(800);
s = await state();
check(s.phase !== "town" && s.phase !== "shop" && !s.lock, `« Rentrer » : ville quittée (${s.phase}, écran ${s.screen}), souris libre`);

check(!logs.length, `aucune erreur console (${logs.length})${logs.length ? " : " + logs.slice(0, 3).join(" | ") : ""}`);
await b.close();
console.log(fails.length ? `\n${fails.length} échec(s)` : "\ntownpc : tout OK");
process.exit(fails.length ? 1 : 0);
