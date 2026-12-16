// Lot A (ville) — écran de menu : captures (3 formats, avec / sans sauvegarde), contraste de chaque texte et de chaque état
// de bouton (normal, survol, focus, appuyé, désactivé) sur la vraie scène, parcours au clavier seul, tailles des cibles.
// Usage (serveur `npx vite --port 5173 --strictPort` lancé) : node audit/menu.mjs <prefixe> [largeur] [hauteur] [tactile 0|1]
import { chromium } from "playwright";
const [,, prefix = "mesure", W = "1280", H = "720", touchArg = "0"] = process.argv;
const touch = touchArg === "1";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] });
const ctx = await b.newContext({ viewport: { width: +W, height: +H }, hasTouch: touch, isMobile: touch });
const p = await ctx.newPage();
const logs = [];
p.on("pageerror", (e) => logs.push("PAGEERROR: " + e.message));
p.on("console", (m) => { if (m.type() === "error") logs.push("error: " + m.text()); });
const tag = `${prefix}-${W}${touch ? "-tactile" : ""}`;
const boot = async () => {
  await p.goto("http://localhost:5173/");
  await p.evaluate((tc) => { localStorage.clear(); localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "low", controls: tc ? "touchB" : "pc" })); }, touch);
  await p.reload(); await p.waitForFunction("window.__ready === true", null, { timeout: 30000 }); await p.waitForTimeout(1200);
};

/** Couleur moyenne de la scène 3D sous chaque élément (interface masquée), puis contraste WCAG texte / fond réel. */
async function measure(sel) {
  await p.addStyleTag({ content: ".screen,.fsbtn{opacity:0!important}" }).then((h) => h.evaluate((e) => (e.id = "__hide")));
  await p.waitForTimeout(150);
  const png = (await p.screenshot()).toString("base64");
  await p.evaluate(() => document.getElementById("__hide")?.remove());
  await p.waitForTimeout(150);
  return p.evaluate(async ({ png, sel }) => {
    const img = new Image(); img.src = "data:image/png;base64," + png; await img.decode();
    const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height; const g = cv.getContext("2d"); g.drawImage(img, 0, 0);
    const k = img.width / innerWidth;
    const under = (r) => { const d = g.getImageData(Math.max(0, Math.round(r.x * k)), Math.max(0, Math.round(r.y * k)), Math.max(1, Math.round(r.width * k)), Math.max(1, Math.round(r.height * k))).data; let s = [0, 0, 0], n = 0; for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; n++; } return s.map((v) => v / n); };
    const parse = (s) => {
      let m = s.match(/rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v[3] ?? 1]; }
      m = s.match(/color\(srgb ([^)]+)\)/); if (m) { const v = m[1].split(/[ /]+/).filter(Boolean).map(Number); return [v[0] * 255, v[1] * 255, v[2] * 255, v[3] ?? 1]; }
      return null;
    };
    const bgOf = (el) => {
      const cs = getComputedStyle(el); let c = parse(cs.backgroundColor);
      if ((!c || c[3] === 0) && cs.backgroundImage.includes("gradient")) {
        const cols = [...cs.backgroundImage.matchAll(/rgba?\([^)]+\)|color\(srgb [^)]+\)/g)].map((x) => parse(x[0])).filter(Boolean);
        if (cols.length) c = [0, 1, 2, 3].map((i) => cols.reduce((s, x) => s + x[i], 0) / cols.length);
      }
      const op = +cs.opacity; if (c && op < 1) c[3] *= op;
      return c && c[3] > 0 ? c : null;
    };
    const lum = ([r, g2, b2]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g2) + 0.0722 * f(b2); };
    const ratio = (a, b2) => { const x = lum(a), y = lum(b2); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const opacityOf = (el) => { let o = 1; for (let a = el; a && a !== document.body; a = a.parentElement) o *= +getComputedStyle(a).opacity; return o; };
    const out = [];
    for (const root of document.querySelectorAll(sel)) for (const el of [root, ...root.querySelectorAll("*")]) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()); if (!own) continue;
      const r = el.getBoundingClientRect(); if (!r.width || getComputedStyle(el).visibility === "hidden") continue;
      const layers = []; for (let a = el; a && !a.classList.contains("root"); a = a.parentElement) { const c = bgOf(a); if (c) { layers.push(c); if (c[3] >= 1) break; } }
      let bg = under(r); for (const c of layers.reverse()) bg = [0, 1, 2].map((i) => c[i] * c[3] + bg[i] * (1 - c[3]));
      const fg = parse(getComputedStyle(el).color); const a = fg[3] * opacityOf(el);
      const col = [0, 1, 2].map((i) => fg[i] * a + bg[i] * (1 - a));
      out.push({ text: el.textContent.trim().slice(0, 24), px: +parseFloat(getComputedStyle(el).fontSize).toFixed(1), ratio: +ratio(col, bg).toFixed(2) });
    }
    return out;
  }, { png, sel });
}
const worst = (res) => { if (!res.length) return "aucun texte"; const w = res.reduce((a, c) => (c.ratio < a.ratio ? c : a)); const low = res.filter((x) => x.ratio < 4.5); return `min ${w.ratio}:1 (« ${w.text} ») ; < 4,5 : ${low.map((x) => `« ${x.text} » ${x.ratio}`).join(", ") || "aucun"} ; plus petit texte ${Math.min(...res.map((x) => x.px))} px`; };
const report = [];

// 1) Sans sauvegarde.
await boot();
report.push("sans sauvegarde : " + worst(await measure(".screen")));
await p.screenshot({ path: `docs/screens/menu-${tag}-vide.png` });
const disabled = await p.evaluate(() => [...document.querySelectorAll(".screen button")].filter((x) => x.disabled).map((x) => x.textContent.trim()));
report.push("boutons désactivés : " + JSON.stringify(disabled));

// 2) Parcours au clavier seul (sans souris) : focus initial, flèches, Entrée, Échap.
const focused = () => p.evaluate(() => { const a = document.activeElement; return a && a !== document.body ? (a.textContent.trim() || a.getAttribute("aria-label") || a.tagName).slice(0, 24) : "(rien)"; });
const path = [`départ : ${await focused()}`];
for (const k of ["ArrowDown", "ArrowDown", "KeyS", "ArrowUp", "KeyW"]) { await p.keyboard.press(k); path.push(`${k} → ${await focused()}`); }
// Aller sur « Paramètres » au clavier puis Entrée, puis Échap.
let guard = 0; while (!/Param|Settings/.test(await focused()) && guard++ < 12) await p.keyboard.press("ArrowDown");
await p.keyboard.press("Enter"); await p.waitForTimeout(250);
path.push(`Entrée sur « ${await focused()} » → écran ${await p.evaluate(() => document.querySelector(".panel h2")?.textContent ?? "menu")}`);
await p.keyboard.press("Escape"); await p.waitForTimeout(250);
path.push(`Échap → ${await p.evaluate(() => (document.querySelector(".screen.menu, .mmenu") ? "menu" : document.querySelector(".panel h2")?.textContent ?? "?"))}, focus ${await focused()}`);
report.push("clavier : " + path.join(" | "));

// 3) Avec une sauvegarde (jour 7, 312 €).
await p.evaluate(() => { const G = window.__game; G.newGame("Maxime", 0, 1); G.save.day = 7; G.save.completed = 6; G.save.money = 312; G.save.rep = 46; G.persist(); G.quitToMenu(); });
await p.waitForTimeout(1500);
report.push("avec sauvegarde : " + worst(await measure(".screen")));
await p.screenshot({ path: `docs/screens/menu-${tag}-partie.png` });
// États d'un bouton secondaire : normal, survol, focus, appuyé.
const btnSel = await p.evaluate(() => { const bs = [...document.querySelectorAll(".screen button:not([disabled])")]; const x = bs[1] ?? bs[0]; x.setAttribute("data-probe", "1"); return x.textContent.trim(); });
const probe = async (name) => { const st = await p.evaluate(() => { const e = document.querySelector("[data-probe]"), c = getComputedStyle(e); const m = c.transform === "none" ? [1, 0, 0, 1, 0, 0] : c.transform.match(/[-\d.e]+/g).map(Number); return `fond ${c.backgroundColor} / décalage x${Math.round(m[4])} y${Math.round(m[5])} / ombre ${c.boxShadow.replace(/rgb\([^)]+\)/g, (x) => x.replace(/ /g, "")).slice(0, 70)}`; }); const r = await measure("[data-probe]"); return `${name} : ${r[0]?.ratio ?? "?"}:1 — ${st}`; };
await p.evaluate(() => document.activeElement?.blur()); await p.mouse.move(2, 2); await p.waitForTimeout(200);
const states = [await probe("normal")];
const box = await p.locator("[data-probe]").boundingBox();
await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(150); states.push(await probe("survol"));
await p.mouse.down(); await p.waitForTimeout(80); states.push(await probe("appuyé")); await p.mouse.move(5, 5); await p.mouse.up(); await p.evaluate(() => document.activeElement?.blur()); await p.waitForTimeout(200);
await p.evaluate(() => document.querySelector("[data-probe]").focus({ focusVisible: true })); await p.keyboard.press("Shift"); await p.waitForTimeout(150); states.push(await probe("focus"));
report.push(`états de « ${btnSel} » : ` + states.join(" | "));
const sizes = await p.evaluate(() => [...document.querySelectorAll(".screen button, .screen [role=button]")].map((x) => { const r = x.getBoundingClientRect(); return { t: (x.textContent.trim() || x.getAttribute("aria-label") || "?").slice(0, 14), w: Math.round(r.width), h: Math.round(r.height) }; }));
const small = sizes.filter((s) => s.w < 44 || s.h < 44);
report.push(`cibles : ${sizes.length}, sous 44 px : ${small.map((s) => `${s.t} ${s.w}×${s.h}`).join(", ") || "aucune"}`);

// 4) Écran des emplacements (Continuer).
const cont = p.getByRole("button", { name: /Parties enregistrées|Saved games/ }).first();
if (await cont.count()) { await cont.click(); await p.waitForTimeout(300); report.push("emplacements : " + worst(await measure(".screen"))); await p.screenshot({ path: `docs/screens/menu-${tag}-slots.png` }); }

// 5) Parcours complet (une fois, en 1280×720) : Échap, manette simulée, remplacement confirmé, lancement, scène 3D.
if (W === "1280" && !touch) {
  const flow = [];
  const screenName = () => p.evaluate(() => document.querySelector(".mm-head")?.textContent || document.querySelector(".panel h2")?.textContent || (document.querySelector(".mmenu") ? "menu" : "?"));
  await p.keyboard.press("Escape"); await p.waitForTimeout(200); flow.push(`Échap (parties) → ${await screenName()}`);
  const scene = () => p.evaluate(() => { const G = window.__game; return `passants visibles ${G.walkers.filter((w) => w.rig.root.visible).length}, balancier ${G.world.sway}, inMenu ${G.inMenu}`; });
  flow.push("scène du menu : " + await scene());
  // Manette simulée : remplace navigator.getGamepads (aucune vraie manette dans le navigateur de test).
  await p.evaluate(() => { const pad = { buttons: Array.from({ length: 17 }, () => ({ pressed: false })), axes: [0, 0, 0, 0] }; window.__pad = pad; navigator.getGamepads = () => [pad]; });
  const tap = async (i) => { await p.evaluate((i) => (window.__pad.buttons[i].pressed = true), i); await p.waitForTimeout(80); await p.evaluate((i) => (window.__pad.buttons[i].pressed = false), i); await p.waitForTimeout(80); };
  const seq = [`départ ${await focused()}`];
  for (let i = 0; i < 3; i++) { await tap(13); seq.push(`bas → ${await focused()}`); }
  await tap(12); seq.push(`haut → ${await focused()}`);
  let g2 = 0; while (!/Crédits|Credits/.test(await focused()) && g2++ < 10) await tap(13);
  await tap(0); seq.push(`A sur Crédits → ${await screenName()}`);
  await p.keyboard.press("Escape"); await p.waitForTimeout(200); seq.push(`Échap → ${await screenName()}`);
  flow.push("manette : " + seq.join(" | "));
  // Nouvelle partie sur un emplacement occupé : confirmation, puis « Garder ».
  await p.getByRole("button", { name: /^Nouvelle partie|^New game/ }).click(); await p.waitForTimeout(200);
  await p.locator(".mm-slot .mt").first().click(); await p.waitForTimeout(200);
  flow.push(`nouvelle partie sur l'emplacement 1 → « ${await p.evaluate(() => document.querySelector(".mm-confirm p")?.textContent ?? "(pas de confirmation)")} »`);
  await p.screenshot({ path: `docs/screens/menu-${tag}-confirmation.png` });
  await p.getByRole("button", { name: /^Garder|^Keep/ }).click(); await p.waitForTimeout(150);
  flow.push(`Garder → partie intacte : ${await p.evaluate(() => JSON.parse(localStorage.getItem("pixelbistro.slot.1")).day)} (jour attendu 7)`);
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  // Lancement : fondu puis cinématique ; la scène du menu se range.
  await p.getByRole("button", { name: /^Continuer|^Continue/ }).first().click(); await p.waitForTimeout(90);
  const fade = await p.evaluate(() => !!document.querySelector(".mmenu.leaving"));
  await p.waitForTimeout(1200);
  flow.push(`Continuer → fondu ${fade}, puis écran « ${await p.evaluate(() => window.__game.phase)} » ; ${await scene()}`);
  // « Réduire les mouvements » au menu : passants et balancier coupés.
  await p.evaluate(() => { window.__game.quitToMenu(); const st = JSON.parse(localStorage.getItem("pixelbistro.settings.v1")); st.reduceMotion = true; localStorage.setItem("pixelbistro.settings.v1", JSON.stringify(st)); });
  await p.reload(); await p.waitForFunction("window.__ready === true", null, { timeout: 30000 }); await p.waitForTimeout(800);
  flow.push(`Réduire les mouvements : ${await scene()}, animations du menu ${await p.evaluate(() => getComputedStyle(document.querySelector(".mm-board")).animationName)}`);
  report.push(...flow);
}

console.log(`== ${tag}\n` + report.join("\n"));
console.log(logs.slice(0, 10).join("\n") || "console : aucune erreur");
await b.close();
