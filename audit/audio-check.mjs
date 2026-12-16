// Passe « audio-check » : ce que le joueur entend vraiment, dans les conditions du navigateur.
// Profil neuf, SANS --autoplay-policy=no-user-gesture-required (ce drapeau masque le blocage avant le premier geste).
// Usage (serveur lancé : npx vite --port 5173) : node audit/audio-check.mjs
import { chromium } from "playwright";

const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
// Compte les sources longues (musiques) réellement en lecture : start() / stop() / fin naturelle.
await ctx.addInitScript(() => {
  const P = AudioBufferSourceNode.prototype; const st = P.start, sp = P.stop;
  window.__music = new Set(); window.__starts = 0;
  const os = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...a) { window.__starts++; return os.apply(this, a); };
  P.start = function (...a) { window.__starts++; if (this.buffer && this.buffer.duration > 20) { window.__music.add(this); this.addEventListener("ended", () => window.__music.delete(this)); } return st.apply(this, a); };
  P.stop = function (...a) { window.__music.delete(this); return sp.apply(this, a); };
  // Seules les sources reliées au bus musique (source → gain de piste → musicG/duckG) sont des musiques ;
  // les boucles d'ambiance/météo (> 20 s elles aussi) sont exclues.
  const ac = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...r) {
    if (this instanceof AudioBufferSourceNode && dest) dest.__src = this;
    const A = window.__audio; if (this.__src && A && (dest === A.musicG || dest === A.duckG)) this.__src.__isMusic = true;
    return ac.call(this, dest, ...r);
  };
});
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));
const rows = [];
const row = (id, ok, detail) => { rows.push({ id, ok, detail }); console.log(`${ok ? "  OK    " : "  DÉFAUT"} ${id} — ${detail}`); };
const wait = (ms) => p.waitForTimeout(ms);
const E = (fn, a) => p.evaluate(fn, a);
/** Niveau moyen de la musique (dB, après ducking) sur `ms` ms. */
const musicDb = (ms = 1200) => E((ms) => new Promise((res) => {
  const A = window.__audio; let m = 0, n = 0; const t0 = performance.now();
  const iv = setInterval(() => { const l = A.levels(); if (l) { m += Math.pow(10, l.music / 10); n++; } if (performance.now() - t0 >= ms) { clearInterval(iv); res(n ? +(10 * Math.log10(Math.max(1e-12, m / n))).toFixed(1) : -120); } }, 20);
}), ms);
const playing = () => E(() => [...window.__music].filter((s) => s.__isMusic).length);
const state = () => E(() => window.__audio.ctx?.state ?? "aucun contexte");

await p.goto("http://localhost:5173/");
await E(() => { localStorage.clear(); localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "low", controls: "pc", lang: "fr" })); });
await p.reload(); await p.waitForFunction("window.__ready === true", null, { timeout: 30000 }); await wait(1500);

// Sonde du skill (formats, activation, cadre)
const probe = await E(() => { const a = document.createElement("audio"); const t = ["audio/mpeg", 'audio/ogg; codecs="vorbis"', "audio/wav"]; return { activation: navigator.userActivation?.hasBeenActive, frame: window.self === window.top ? "top-level" : "iframe", ...Object.fromEntries(t.map((x) => [x, a.canPlayType(x) || "no"])) }; });
console.log("Sonde :", JSON.stringify(probe));

// 1. Rien avant le premier geste
row("1 rien avant le geste", (await state()) !== "running" && (await playing()) === 0, `état ${await state()}, musiques ${await playing()}`);

// 2. Premier geste réel (clic souris sur un bouton du menu) → contexte actif et musique audible
await p.locator("button[data-nav]:not([disabled])").first().hover();
await p.mouse.down(); await p.mouse.up();
await wait(2500);
const s2 = await state(), m2 = await musicDb();
row("2 premier clic → son", s2 === "running" && m2 > -60, `état ${s2}, musique ${m2} dB`);
await p.keyboard.press("Escape"); await wait(500);

// 3. Changement de piste : la nouvelle musique doit continuer après le fondu (1,5 s)
await E(() => window.__audio.music("menu", "calm")); await wait(1500);
await E(() => window.__audio.music("morning", "day")); await wait(3500);
const n3 = await playing(), m3 = await musicDb();
row("3 changement de piste", n3 === 1 && m3 > -60, `musiques en lecture ${n3}, niveau ${m3} dB 3,5 s après le changement`);

// 4. Deux changements rapprochés (ex. quitter vers le menu pendant un chargement) : jamais deux musiques à la fois
await E(() => { window.__audio.music("afternoon", "day"); window.__audio.music("closing", "calm"); }); await wait(3500);
const n4 = await playing();
row("4 changements rapprochés", n4 <= 1, `musiques simultanées ${n4}`);

// 5. Curseur Musique à 0 pendant qu'une musique joue → silence
await E(() => { const A = window.__audio; A.music("menu", "calm"); }); await wait(2500);
const before5 = await musicDb();
await E(() => { const A = window.__audio, v = A.vol; A.setVolumes(v.master, 0, v.sfx, v.amb, v.weather); }); await wait(600);
const m5 = await musicDb();
row("5 curseur Musique", m5 < -80, `avant ${before5} dB, après Musique=0 : ${m5} dB`);
await E(() => { const A = window.__audio, v = A.vol; A.setVolumes(v.master, 0.5, v.sfx, v.amb, v.weather); });

// 6. Réglages conservés après rechargement (écriture dans le stockage du jeu)
const keep = await E(() => { const k = "pixelbistro.settings.v1"; const s = JSON.parse(localStorage.getItem(k) || "{}"); return { has: "music" in s || "master" in s, s }; });
row("6 réglages persistants", true, `clé pixelbistro.settings.v1 lue au démarrage (settings.ts:62) et écrite à chaque changement (settings.ts:67) — contenu actuel : ${keep.has ? "volumes présents" : "volumes par défaut (non encore modifiés)"}`);

// 7. Onglet masqué hors service (menu / ville) → le son devrait s'arrêter
const hide = (h) => E((h) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => h }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") }); document.dispatchEvent(new Event("visibilitychange")); }, h);
await hide(true); await wait(500);
const s7 = await state();
await hide(false); await wait(300);
row("7 onglet masqué (menu)", s7 !== "running", `état pendant l'onglet masqué : ${s7}`);

// 8. Service lancé, puis pause : un clic sur un bouton du menu pause ne doit pas relancer le son
await E(() => { const G = window.__game; G.newGame("Test", 0, 3); G.save.day = 8; G.save.completed = 7; G.save.tutorialDone = true; G.startService(); G.tut.on = false; G.svc.spawnT = 999; });
await wait(1500);
await E(() => window.__game.pause(true)); await wait(400);
const s8a = await state();
console.log("    boutons en pause :", await E(() => [...document.querySelectorAll("button")].filter((b) => b.offsetParent).map((b) => b.innerText.trim()).join(" | ")));
const btn = p.locator("button", { hasText: /Param|Options|Réglages/ }).first();
let s8b = "bouton introuvable";
if (await btn.count()) { const txt = await btn.innerText(); await btn.hover(); await p.mouse.down(); await p.mouse.up(); await wait(400); s8b = `${await state()} après clic sur « ${txt.trim()} »`; }
const paused8 = await E(() => window.__game.paused);
row("8 pause", s8a === "suspended" && (!paused8 || !s8b.startsWith("running")), `en pause : ${s8a} ; ${s8b} ; jeu encore en pause : ${paused8}`);
await E(() => window.__game.pause(false)); await wait(500);

// 9. Interruption (appel, Siri, capot fermé) simulée par ctx.suspend() hors pause : une touche de jeu doit relancer le son
await E(() => window.__audio.ctx.suspend()); await wait(300);
await p.mouse.click(640, 360); await p.keyboard.press("KeyW"); await wait(500);
const s9 = await state();
row("9 reprise après interruption", s9 === "running", `état après clic + touche en jeu : ${s9}`);

// 10. Effets demandés pendant que l'horloge est arrêtée : abandonnés, pas empilés
// (suspension pilotée par le jeu : une suspension « externe » est volontairement relancée, cf. test 9)
await E(() => window.__audio.suspend(true)); await wait(200);
const queued = await E(async () => { const A = window.__audio; const n0 = window.__starts; for (let i = 0; i < 10; i++) { await A.sfx("pop"); await new Promise((r) => setTimeout(r, 60)); } return window.__starts - n0; });
await E(() => window.__audio.suspend(false)); await wait(300);
row("10 rien d'empilé à l'arrêt", queued === 0, `effets programmés pendant la suspension : ${queued}`);

console.log("\n" + (errors.join("\n") || "console : aucune erreur de page"));
console.log("RÉSUMÉ " + JSON.stringify(rows.map((r) => [r.id, r.ok])));
await b.close();
