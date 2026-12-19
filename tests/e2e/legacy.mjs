// E2E anciennes parties (phase 2 / lot 15), par la vraie interface du menu : une sauvegarde v6 est archivée à la
// première lecture ; « Parties enregistrées » la montre dans « Anciennes parties » ; « Restaurer une copie » demande
// confirmation et écrit une copie dans un emplacement VIDE (jamais d'écrasement) ; plus de place = message ; l'original
// se télécharge tel quel ; la copie se joue ; sans aucune partie en cours, les archives restent accessibles.
// Usage : npm run e2e -- legacy
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
const logs = [], fails = [];
const check = (ok, msg) => { console.log((ok ? "OK   " : "FAIL ") + msg); if (!ok) fails.push(msg); };
p.on("console", (m) => { if (m.type() === "error") logs.push("ERR " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message));
const g = (fn, a) => p.evaluate(fn, a);
const url = process.env.E2E_URL ?? "http://localhost:5173/";

// Données : emplacement 1 = ancienne partie v6 (Léa, jour 9, 210 €), emplacement 2 = partie v7 en cours
await p.goto(url); await p.waitForFunction("window.__ready === true");
const raw = await g(async () => {
  localStorage.clear();
  const { newSave, writeSlot } = await import("/src/core/save.ts"); const { updateSettings } = await import("/src/core/settings.ts");
  updateSettings({ first: false, controls: "pc" });
  const old = { ...newSave("Léa"), v: 6, day: 9, completed: 8, money: 210, choices: { renard3: "b" }, found: ["c01"] }; delete old.inventory; delete old.flags;
  const text = JSON.stringify(old); localStorage.setItem("pixelbistro.slot.1", text);
  writeSlot(2, newSave("Actuelle"));
  return text;
});
await p.reload(); await p.waitForFunction("window.__ready === true");
await p.waitForSelector(".mm-rail", { timeout: 8000 });

// 1. Parties enregistrées → section « Anciennes parties » (archive créée à la lecture de l'emplacement 1)
await p.click(".mm-rail .mt >> text=Parties enregistrées");
await p.waitForSelector(".mm-legacy", { timeout: 4000 }).catch(() => {});
const sec = await g(() => ({ n: document.querySelector(".mm-legacy")?.dataset.legacy, row: document.querySelector('[data-legacy-slot="1"] span')?.textContent,
  archived: localStorage.getItem("pixelbistro.legacy.slot.1") !== null }));
check(sec.archived && sec.n === "1", `archive créée et montrée (${sec.n} ancienne partie)`);
check(sec.row === "Emplacement 1 — Léa, jour 9, 210 €", `ligne : « ${sec.row} »`);
await p.screenshot({ path: "docs/screens/legacy-menu.png" });

// 2. Restaurer → confirmation (emplacement 3, le seul vide) → copie écrite ; parties 1 et 2 intactes
await p.click('[data-legacy-restore="1"]');
const conf = await g(() => document.querySelector("[data-legacy-confirm] p")?.textContent);
check(/Léa \(jour 9\) dans l'emplacement 3/.test(conf ?? ""), `confirmation : « ${conf} »`);
await p.click("[data-legacy-confirm] .mm-btn.primary");
await p.waitForSelector(".mm-note", { timeout: 3000 }).catch(() => {});
const after = await g(async () => {
  const s3 = JSON.parse(localStorage.getItem("pixelbistro.slot.3") ?? "null");
  return { note: document.querySelector(".mm-note")?.textContent, s3: s3 && { name: s3.playerName, day: s3.day, money: s3.money, v: s3.v, mid: s3._midDay ?? null },
    s2: JSON.parse(localStorage.getItem("pixelbistro.slot.2")).playerName, legacy: localStorage.getItem("pixelbistro.legacy.slot.1"),
    slot3Label: [...document.querySelectorAll(".mm-slot .mt b")].map((e) => e.textContent)[2] };
});
check(after.note === "Copie restaurée dans l'emplacement 3." && after.s3?.name === "Léa" && after.s3.day === 9 && after.s3.money === 210 && after.s3.v === 7,
  `copie restaurée : ${JSON.stringify(after.s3)} — « ${after.note} »`);
check(after.slot3Label === "Emplacement 3 — Léa", `liste à jour : « ${after.slot3Label} »`);
check(after.s2 === "Actuelle" && after.legacy === raw, "partie en cours intacte, archive gardée telle quelle");

// 3. Plus d'emplacement vide : message, pas de confirmation, rien d'écrasé
await p.click('[data-legacy-restore="1"]'); await p.waitForTimeout(200);
const full = await g(() => ({ note: document.querySelector(".mm-note")?.textContent, conf: !!document.querySelector("[data-legacy-confirm]") }));
check(/Aucun emplacement vide/.test(full.note ?? "") && !full.conf, `tous les emplacements pris : « ${full.note} »`);

// 4. Télécharger l'original : texte archivé à l'identique
const [dl] = await Promise.all([p.waitForEvent("download"), p.click('[data-legacy-download="1"]')]);
check(dl.suggestedFilename() === "pixel-bistro-ancienne-partie-1.json" && readFileSync(await dl.path(), "utf8") === raw, `original téléchargé à l'identique (${dl.suggestedFilename()})`);

// 5. La copie se joue : clic sur l'emplacement 3 → partie chargée (Léa, jour 9)
await p.click(".mm-slot .mt >> nth=2");
await p.waitForFunction(() => window.__game?.save?.playerName === "Léa", null, { timeout: 8000 }).catch(() => {});
const played = await g(() => ({ name: window.__game.save.playerName, day: window.__game.save.day, money: window.__game.save.money, slot: window.__game.slot }));
check(played.name === "Léa" && played.day === 9 && played.slot === 3, `copie jouée : ${JSON.stringify(played)}`);

// 6. Aucune partie en cours, archive seule : « Parties enregistrées » reste accessible (avant : bouton masqué)
await g(async () => { const G = window.__game; G.quitToMenu(); const { deleteSlot } = await import("/src/core/save.ts"); [1, 2, 3].forEach(deleteSlot); });
await p.reload(); await p.waitForFunction("window.__ready === true"); await p.waitForSelector(".mm-rail", { timeout: 8000 });
const only = await p.locator(".mm-rail .mt >> text=Parties enregistrées").count();
check(only === 1, "sans partie en cours : « Parties enregistrées » visible pour les anciennes parties");
await p.click(".mm-rail .mt >> text=Parties enregistrées");
await p.click('[data-legacy-restore="1"]');
const own = await g(() => document.querySelector("[data-legacy-confirm] p")?.textContent);
check(/dans l'emplacement 1/.test(own ?? ""), `son propre emplacement d'abord : « ${own} »`);

check(!logs.length, `aucune erreur console (${logs.length})${logs.length ? " : " + logs.slice(0, 3).join(" | ") : ""}`);
await b.close();
console.log(fails.length ? `\n${fails.length} échec(s)` : "\nlegacy : tout OK");
process.exit(fails.length ? 1 : 0);
