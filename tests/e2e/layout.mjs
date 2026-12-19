// E2E audit de mise en page (phase 2 / lot 18) : faute de pouvoir regarder les captures, chaque écran est mesuré dans
// le vrai navigateur, en 1280×720 (PC) et 844×390 (mobile paysage) :
// - bouton ou champ hors de l'écran (sauf dans une zone qui défile) ;
// - bouton recouvert par un autre élément en son centre (chevauchement) ;
// - cible trop petite (< 24 px, critère WCAG 2.2 « taille de cible minimale ») ;
// - texte coupé (contenu plus large que sa boîte, débordement masqué) ;
// - police lisible : < 12 px.
// Le rapport complet est écrit dans docs/LAYOUT_AUDIT.md ; le parcours échoue s'il reste un défaut non accepté.
// Usage : npm run e2e -- layout
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [], fails = [];
const check = (ok, msg) => { console.log((ok ? "OK   " : "FAIL ") + msg); if (!ok) fails.push(msg); };
p.on("console", (m) => { if (m.type() === "error") logs.push("ERR " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message));
await p.goto(process.env.E2E_URL ?? "http://localhost:5173/"); await p.waitForFunction("window.__ready === true");
await p.evaluate(async () => {
  localStorage.clear();
  const { updateSettings } = await import("/src/core/settings.ts"); updateSettings({ first: false, controls: "pc" });
});
await p.reload(); await p.waitForFunction("window.__ready === true");
const g = (fn, a) => p.evaluate(fn, a);

/** Mesures dans la page : renvoie la liste des défauts de l'écran affiché. */
const audit = () => g(() => {
  const out = [], W = innerWidth, H = innerHeight;
  const name = (e) => {
    const id = e.dataset && Object.keys(e.dataset)[0];
    const txt = (e.getAttribute("aria-label") || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);
    return `${e.tagName.toLowerCase()}${e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\s+/)[0] : ""}${id ? `[data-${id}]` : ""} « ${txt} »`;
  };
  const visible = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.visibility !== "hidden" && s.display !== "none" && +s.opacity > 0.05 && r.width > 0 && r.height > 0; };
  const scroller = (e) => { for (let a = e.parentElement; a; a = a.parentElement) { const s = getComputedStyle(a); if (/(auto|scroll)/.test(s.overflowY + s.overflowX) && (a.scrollHeight > a.clientHeight + 1 || a.scrollWidth > a.clientWidth + 1)) return a; } return null; };
  const ctl = [...document.querySelectorAll("button, a[href], input, select, textarea, [role=button], label[data-nav]")].filter((e) => visible(e) && !e.closest("canvas"));
  for (const e of ctl) {
    if (e.matches("input[type=checkbox], input[type=radio], input[type=file]")) continue;
    const r = e.getBoundingClientRect(), sc = scroller(e);
    const off = r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1;
    if (off && !sc) out.push({ kind: "hors écran", el: name(e), r: [r.left, r.top, r.right, r.bottom].map(Math.round) });
    if (!off && !e.disabled) {
      if (r.width < 24 || r.height < 24) out.push({ kind: "cible < 24 px", el: name(e), r: [Math.round(r.width), Math.round(r.height)] });
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (!sc || (cy > sc.getBoundingClientRect().top && cy < sc.getBoundingClientRect().bottom)) {
        const top = document.elementFromPoint(cx, cy);
        // Une fenêtre par-dessus (pause, cave, catalogue) recouvre volontairement ce qui est derrière : seul compte un
 // recouvrement à l'intérieur de la même couche.
        const layer = top && top.closest(".screen, .sf, [role=dialog], .tw-menu, .cellar");
 const behind = layer && !layer.contains(e);
        if (top && !behind && top !== e && !e.contains(top) && !top.contains(e) && !(e.tagName === "LABEL" && e.contains(top))) out.push({ kind: "recouvert", el: name(e), by: name(top) });
      }
    }
  }
  // Textes : coupés ou trop petits
  const seen = new Set();
  for (const e of document.querySelectorAll("#root *")) {
    if (!visible(e) || e.closest("canvas")) continue;
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own) continue;
    const s = getComputedStyle(e);
    if (parseFloat(s.fontSize) < 12 && !seen.has("f" + name(e))) { seen.add("f" + name(e)); out.push({ kind: "police < 12 px", el: name(e), r: [parseFloat(s.fontSize)] }); }
    const clip = /(hidden|clip)/.test(s.overflowX) || s.textOverflow === "ellipsis";
    if (clip && e.scrollWidth > e.clientWidth + 2 && !seen.has("c" + name(e))) { seen.add("c" + name(e)); out.push({ kind: "texte coupé", el: name(e), r: [e.scrollWidth, e.clientWidth] }); }
  }
  return out;
});

// Écrans : préparation par le code du jeu (pas de chemin de clics ici : c'est le rôle des autres parcours)
const SCREENS = [
  ["menu", async () => { const { ui } = await import("/src/ui/store.ts"); ui.set({ screen: "menu" }); }],
  ["menu : parties enregistrées", null],
  ["réglages", async () => { const { openSettings } = await import("/src/ui/screens.tsx"); openSettings(); }],
  ["collection", async () => { const { ui } = await import("/src/ui/store.ts"); ui.set({ screen: "collection" }); }],
  ["journal", async () => { const { ui } = await import("/src/ui/store.ts"); ui.set({ screen: "journal" }); }],
  ["maîtrise", async () => { const { ui } = await import("/src/ui/store.ts"); ui.set({ screen: "mastery" }); }],
  ["livre de recettes", async () => { const { ui } = await import("/src/ui/store.ts"); window.__game.bookBack = "menu"; ui.set({ screen: "recipes" }); }],
  ["service (HUD)", async () => { const G = window.__game; const { ui } = await import("/src/ui/store.ts"); G.startService(); ui.set({ screen: "play" }); G.svc.spawnT = 1e9; G.svc.spawnWindow(); G.svc.spawnTable(); for (let i = 0; i < 30; i++) G.update(0.1); G.pushHud(); }],
  ["pause", async () => { const G = window.__game; G.pause(true); }],
  ["cave", async () => { const G = window.__game; G.pause(false); G.openCellarPanel(); }],
  ["bilan de journée", async () => { const G = window.__game; G.closeCellar(); G.ds.served = G.def.goal; G.endDay(); }],
  ["ville", async () => { const G = window.__game; G.town.enter(); G.town.setMenu(false); }],
  ["ville : menu", async () => { window.__game.town.setMenu(true); }],
  ["boutique : dialogue", async () => { const G = window.__game; G.town.setMenu(false); G.town.enterShop("grocer"); await new Promise((r) => setTimeout(r, 1500)); }],
  ["boutique : catalogue", async () => { const { ui } = await import("/src/ui/store.ts"); ui.set({ catalog: "grocer" }); }],
];
const SIZES = [[1280, 720], [844, 390]];
const report = [];
for (const [w, h] of SIZES) {
  await p.setViewportSize({ width: w, height: h });
  await g(async () => {
    const G = window.__game; const { ui } = await import("/src/ui/store.ts");
    if (G.phase === "shop") G.town.exitShop(false); if (G.phase === "town" || G.phase === "shop") G.quitToMenu();
    G.newGame("Audit", 0, 1, false); Object.assign(G.save, { day: 15, completed: 14, tutorialDone: true, money: 300 });
    G.quitToMenu(); ui.set({ screen: "menu" });
  });
  for (const [label, prep] of SCREENS) {
    if (prep) await g(prep);
    else { await p.click(".mm-rail .mt >> text=Parties enregistrées").catch(() => {}); }
    await p.waitForTimeout(450);
    const issues = await audit();
    report.push({ size: `${w}×${h}`, label, issues });
    if (label === "menu : parties enregistrées") await g(async () => { const { ui } = await import("/src/ui/store.ts"); ui.set({ screen: "menu" }); });
  }
}

// Défauts acceptés (justifiés) : aucun pour l'instant.
const ACCEPT = [];
const md = ["# Audit de mise en page (lot 18)", "", "Généré par `npm run e2e -- layout` : mesures automatiques dans Chromium, pas un regard humain.", "",
  "Critères : élément interactif hors écran (hors zone qui défile), recouvert en son centre, cible < 24 px ; texte coupé ; police < 12 px.", ""];
let total = 0;
for (const r of report) {
  const bad = r.issues.filter((i) => !ACCEPT.some((a) => a(i, r)));
  total += bad.length;
  md.push(`## ${r.label} — ${r.size}`, "", bad.length ? bad.map((i) => `- **${i.kind}** : ${i.el}${i.by ? ` (par ${i.by})` : ""}${i.r ? ` ${JSON.stringify(i.r)}` : ""}`).join("\n") : "Aucun défaut mesuré.", "");
}
writeFileSync("docs/LAYOUT_AUDIT.md", md.join("\n"));
for (const r of report) check(r.issues.length === 0, `${r.size} ${r.label} : ${r.issues.length} défaut(s)${r.issues.length ? " — " + r.issues.slice(0, 3).map((i) => i.kind + " " + i.el).join(" | ") : ""}`);
check(!logs.length, `aucune erreur console (${logs.length})${logs.length ? " : " + logs.slice(0, 3).join(" | ") : ""}`);
await b.close();
console.log(fails.length ? `\n${fails.length} échec(s) — détail : docs/LAYOUT_AUDIT.md` : "\nlayout : tout OK");
process.exit(fails.length ? 1 : 0);
