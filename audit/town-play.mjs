// Lot F — partie « jouée » au clavier dans un vrai navigateur : marche sur la place, entrée avec E, dialogue et catalogue
// au clavier, rendu 3D réellement visible (analyse des pixels), version anglaise, puis service du lendemain.
// Usage : npx vite build && node audit/town-play.mjs
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const url = pathToFileURL(resolve("dist/index.html")).href;
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
p.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));
p.on("console", (m) => { if (m.type() === "error" && !/Fetch API cannot load|URL scheme "file"|Failed to load resource|AudioLoader/.test(m.text())) errors.push("console: " + m.text()); });
const ok = (c, msg) => { console.log((c ? "  OK     " : "  ÉCHEC  ") + msg); if (!c) errors.push("ÉCHEC: " + msg); };
const wait = (ms) => p.waitForTimeout(ms);
const G = (fn, arg) => p.evaluate(fn, arg);
const key = async (k, ms = 60) => { await p.keyboard.down(k); await wait(ms); await p.keyboard.up(k); await wait(120); };

/** Le rendu n'est ni noir ni uni : luminosité moyenne et contraste de la capture (interface masquée). */
async function picture(name) {
  await p.addStyleTag({ content: ".tw,.dlg,.sf,.fsbtn{visibility:hidden!important}" }).then((h) => h.evaluate((e) => (e.id = "__hide")));
  await wait(150);
  const png = (await p.screenshot({ path: `audit/${name}-3d.png` })).toString("base64");
  await G(() => document.getElementById("__hide")?.remove());
  await p.screenshot({ path: `audit/${name}.png` });
  return G(async (png) => {
    const img = new Image(); img.src = "data:image/png;base64," + png; await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0, s2 = 0, n = 0; const cols = new Set();
    for (let i = 0; i < d.length; i += 16) { const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; s += l; s2 += l * l; n++; cols.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4)); }
    const m = s / n; return { mean: Math.round(m), sd: Math.round(Math.sqrt(s2 / n - m * m)), colors: cols.size };
  }, png);
}
// Le rendu est quantifié sur la palette de 32 couleurs (style pixel) : peu de teintes est normal.
const visible = (r) => r.mean > 25 && r.mean < 235 && r.sd > 12 && r.colors >= 8;

await p.goto(url);
await G(() => { localStorage.clear(); localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "low", controls: "pc", reduceMotion: true, lang: "fr" })); });
await p.reload(); await p.waitForFunction("window.__ready === true", null, { timeout: 30000 }); await wait(800);

console.log("1. Arrivée en ville (jour 8, 2 000 €)");
await G(() => { const g = window.__game; g.newGame("Testeur", 0, 1, false); Object.assign(g.save, { day: 8, completed: 7, money: 2000, townPhase: "evening" }); g.town.enter(); });
await wait(1500);
let r = await picture("play-place");
ok(visible(r), `la place est bien rendue (luminosité ${r.mean}, contraste ${r.sd}, ${r.colors} teintes)`);

console.log("2. Marcher au clavier");
const p0 = await G(() => ({ ...window.__game.p }));
await key("KeyW", 900);
const p1 = await G(() => ({ ...window.__game.p }));
ok(Math.hypot(p1.x - p0.x, p1.z - p0.z) > 1, `Z/W fait avancer (${Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1)} m)`);
await key("KeyW", 10000); // fonce tout droit vers l'Atelier du Chêne : le mur doit l'arrêter (façade en z = 13)
const p2 = await G(() => ({ ...window.__game.p }));
ok(p2.z - 400 < 12.8 && p2.z - 400 > 11, `arrêté par la façade de l'atelier (z=${(p2.z - 400).toFixed(2)}, mur à 12,95)`);
// Vers la fontaine depuis l'est : arrêté avant son bord (rayon 2,1 + 0,3)
await G(() => Object.assign(window.__game.p, { x: 8, z: 400, yaw: -Math.PI / 2, vx: 0, vz: 0 }));
await key("KeyW", 4000);
const p3 = await G(() => ({ ...window.__game.p }));
ok(Math.hypot(p3.x, p3.z - 400) > 2.3, `ne traverse pas la fontaine (arrêté à ${Math.hypot(p3.x, p3.z - 400).toFixed(2)} m du centre)`);

console.log("3. Entrer chez Mimi (Le Panier doré) avec E");
// À 3 m de la porte, face à elle (façade en z = 13, tournée vers -z : regarder +z = lacet π), puis on avance
await G(() => Object.assign(window.__game.p, { x: 8, z: 410, yaw: Math.PI, pitch: -0.05, vx: 0, vz: 0 }));
await key("KeyW", 450);
await wait(400);
const prompt = await p.locator(".tw-prompt").innerText().catch(() => "");
ok(/Entrer chez Le Panier doré/.test(prompt), `invite devant la porte : « ${prompt.trim()} »`);
await key("KeyE");
await wait(500);
ok(await G(() => window.__game.phase) === "shop", "E fait entrer dans la boutique");
r = await picture("play-interieur");
ok(visible(r), `l'intérieur est bien rendu (luminosité ${r.mean}, contraste ${r.sd}, ${r.colors} teintes)`);
const t1 = await p.locator(".dlg-text").innerText();
ok(t1.length > 20 && !/\{|undefined|town\./.test(t1), `accueil : « ${t1.slice(0, 70)}… »`);

console.log("4. Dialogue et catalogue au clavier");
await key("Digit1"); await wait(300); // « Voir la marchandise »
ok(await p.locator(".sf").count() === 1, "touche 1 → catalogue");
const m0 = await G(() => window.__game.save.money);
let bought = false;
for (let i = 0; i < 8 && !bought; i++) { await key("Enter"); bought = (await G(() => window.__game.save.money)) < m0; if (!bought) await key("ArrowDown"); }
ok(bought, `Entrée achète l'article sélectionné (${m0} → ${await G(() => window.__game.save.money)} €)`);
await key("Escape"); await wait(300);
ok(await p.locator(".sf").count() === 0, "Échap ferme le catalogue");
const t2 = await p.locator(".dlg-text").innerText();
ok(/Merci|moustaches|Ajouté/.test(t2), `Mimi réagit à l'achat : « ${t2.slice(0, 60)}… »`);
await key("Escape"); await wait(300); // retour au nœud précédent
ok(await G(() => window.__game.phase) === "shop", "Échap dans le dialogue = retour (on ne sort pas brutalement)");
// Marchander au clavier : sélectionner « Marchander » puis Entrée
const labels = await p.locator(".dlg-choice .dlg-label").allInnerTexts();
const hi = labels.findIndex((l) => /Marchander/.test(l));
await key(`Digit${hi + 1}`); await wait(300); await key("Digit1"); await wait(300);
const t3 = await p.locator(".dlg-text").innerText();
ok(/%|plumée|Demain|pas ce soir/i.test(t3), `résultat du marchandage : « ${t3.slice(0, 60)}… »`);
// Sortir : Au revoir → Partir
const lab2 = await p.locator(".dlg-choice .dlg-label").allInnerTexts();
await key(`Digit${lab2.findIndex((l) => /Au revoir/.test(l)) + 1}`); await wait(250); await key("Digit1"); await wait(500);
ok(await G(() => window.__game.phase) === "town", "Au revoir → Partir : retour sur la place, dos à la porte");

console.log("5. Pause de la ville (Échap) et liste des boutiques");
await key("Escape"); await wait(250);
ok(await p.locator(".tw-menu").count() === 1, "Échap ouvre la pause de la ville");
await p.locator(".tw-menu .btn.primary").click(); await wait(250);
ok(await p.locator(".tw-menu").count() === 0, "Reprendre ferme la pause");
ok(await G(() => !!document.querySelector(".tw-panel.locked") === !!document.pointerLockElement), "pendant la marche (souris capturée), la liste est en lecture seule");
await key("Escape"); await wait(250); // la liste s'utilise depuis la pause
ok(await p.locator(".tw-panel.front").count() === 1, "au menu pause, la liste passe au premier plan");
await p.locator(".tw-shop", { hasText: "Fleur & Fanfare" }).click({ timeout: 5000 }); await wait(500);
const fl = await G(() => window.__game.phase);
ok(fl === "shop" || (await p.locator(".tw-toast").count()) === 1, "clic dans la liste : on entre (ou refus « fermé ce soir »)");
if (fl === "shop") { await p.screenshot({ path: "audit/play-fleuriste.png" }); await G(() => window.__game.town.exitShop(true)); await wait(300); }

console.log("6. Fin de soirée → service du lendemain");
await G(() => { if (window.__game.phase === "shop") window.__game.town.exitShop(true); window.__game.town.leave(); });
await wait(500);
const st = await G(() => ({ phase: window.__game.phase, screen: document.querySelector(".panel h2")?.textContent ?? "" }));
ok(st.phase === "idle", `retour au bistro (tableau : « ${st.screen} »)`);
await G(() => window.__game.showDayCine()); await wait(400);
const lines = await p.locator(".cinebox").innerText().catch(() => "");
ok(/Livré ce matin/.test(lines), "l'intro du jour annonce la livraison");
await G(() => window.__game.startService()); await wait(4000);
const sv = await G(() => ({ phase: window.__game.phase, t: window.__game.t, crash: !!document.querySelector(".crash"), boost: window.__game.boost, solids: window.__game.solids.length }));
ok(sv.phase === "running" && sv.t > 0.5 && !sv.crash, `le service démarre et tourne (${sv.t.toFixed(1)} s de jeu, pas d'écran d'erreur)`);
ok(sv.solids > 5 && sv.solids < 80, `collisions du bistro restaurées (${sv.solids} solides)`);
r = await picture("play-service");
ok(visible(r), `le bistro est bien rendu après la ville (luminosité ${r.mean}, contraste ${r.sd})`);
const town = await G(() => !!window.__game.world.townGroup);
ok(!town, "la place est bien déchargée de la mémoire");

await b.close();
console.log(errors.length ? `\n${errors.length} problème(s) :\n` + errors.join("\n") : "\nAucune erreur.");
process.exit(errors.length ? 1 : 0);
