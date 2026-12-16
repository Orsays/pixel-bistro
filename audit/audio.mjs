// Vérification en navigateur de l'audio adaptatif (lot 4) : contexte audio actif, couches qui suivent un vrai rush de
// clients et changent en début de mesure, ducking sous les sons importants, murmure de salle, variations, silence avant
// le jingle, niveaux de mixage (dB RMS). Usage (serveur `npx vite --port 5173` lancé) : node audit/audio.mjs
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--autoplay-policy=no-user-gesture-required"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [];
p.on("console", (m) => { if (m.type() === "error" || (m.type() === "warning" && !/GL Driver|CONTEXT_LOST|AudioContext/.test(m.text()))) logs.push(m.type() + ": " + m.text()); });
p.on("pageerror", (e) => logs.push("PAGEERROR: " + e.message));
await p.goto("http://localhost:5173/");
await p.evaluate(() => { localStorage.clear(); localStorage.setItem("pixelbistro.settings.v1", JSON.stringify({ first: false, quality: "low", controls: "pc" })); });
await p.reload();
await p.waitForFunction("window.__ready === true", null, { timeout: 30000 });
await p.evaluate(() => { const G = window.__game; G.newGame("Test", 0, 3); G.save.day = 8; G.save.completed = 7; G.save.tutorialDone = true; G.startService(); G.tut.on = false; G.svc.spawnT = 999; });
await p.waitForTimeout(800);
const A = () => p.evaluate(() => window.__audio.snapshot());
/** Échantillonne fn() toutes les `every` ms pendant `ms` ms, dans la page. */
const sample = (fn, ms, every = 100) => p.evaluate(({ src, ms, every }) => new Promise((res) => {
  const f = new Function("return (" + src + ")()"); const out = []; const t0 = performance.now();
  const iv = setInterval(() => { out.push({ t: Math.round(performance.now() - t0), ...f() }); if (performance.now() - t0 >= ms) { clearInterval(iv); res(out); } }, every);
}), { src: fn.toString(), ms, every });
const R = {};
/** Niveau moyen (moyenne d'énergie) sur `ms` ms : une mesure instantanée de 21 ms tombe souvent entre deux notes. */
const avgLevels = (ms = 1500) => p.evaluate((ms) => new Promise((res) => {
  const A = window.__audio; let m = 0, s = 0, n = 0; const t0 = performance.now();
  const iv = setInterval(() => { const l = A.levels(); m += Math.pow(10, l.music / 10); s += Math.pow(10, l.sfx / 10); n++;
    if (performance.now() - t0 >= ms) { clearInterval(iv); const db = (x) => +(10 * Math.log10(Math.max(1e-12, x / n))).toFixed(1); res({ musique_db: db(m), effets_db: db(s) }); } }, 20);
}), ms);

// 1) Contexte et état calme (aucun client)
R["1_calme"] = await A();
R["1_calme"].niveaux = await avgLevels();

// 2) Vrai rush : 2 clients à la fenêtre + des tables, qui attendent sans être servis
R["2_clients_crees"] = await p.evaluate(() => { const G = window.__game; let n = 0; for (let i = 0; i < 2; i++) if (G.svc.spawnWindow({})) n++; for (let i = 0; i < 6; i++) if (G.svc.spawnTable({})) n++; return n; });
const rush = await sample(() => { const s = window.__audio.snapshot(); return { cible_jeu: +window.__game.musicI.toFixed(2), intensite: s.intensity, perc: s.perc, arp: s.arp, salle: s.crowd }; }, 16000, 1000);
R["2_rush_par_seconde"] = rush;
R["2_changements_de_couches"] = await p.evaluate(() => window.__audio.layerLog.map((l) => ({ pas: l.step, debut_de_mesure: l.step % 8 === 0, perc: l.perc, arp: l.arp })));
R["2_niveaux_rush"] = await avgLevels();

// 3) Ducking : son « perfect » → musique baisse puis remonte ; niveaux moyens de la musique et de l'effet pendant 400 ms
const avant = await avgLevels(800);
const pendant = p.evaluate(() => new Promise((r) => setTimeout(r, 0))).then(() => avgLevels(400));
await p.evaluate(() => window.__audio.sfx("perfect"));
R["3_niveaux_avant_pendant_perfect"] = { avant, pendant: await pendant };
await p.waitForTimeout(800);
await p.evaluate(() => window.__audio.sfx("perfect"));
const dk = await sample(() => ({ db: window.__audio.snapshot().duckDb, ...window.__audio.levels() }), 1200, 50);
R["3_ducking_perfect"] = { min_db: Math.min(...dk.map((d) => d.db)), remonte_a_ms: dk.find((d, i) => i > 3 && d.db > -0.5)?.t ?? null, effets_max_db: Math.max(...dk.map((d) => d.sfx)), musique_pendant_db: Math.min(...dk.slice(1, 8).map((d) => d.music)) };
await p.evaluate(() => window.__audio.sfx("pop"));
const dk2 = await sample(() => ({ db: window.__audio.snapshot().duckDb }), 300, 50);
R["3_pas_de_ducking_pop"] = Math.min(...dk2.map((d) => d.db));

// 4) Variations : 12 « pop » espacés de 60 ms → aucune hauteur identique deux fois de suite
R["4_variations_pop"] = await p.evaluate(() => new Promise((res) => {
  const A = window.__audio; const start = A.log.length; let n = 0;
  const iv = setInterval(() => { A.sfx("pop"); if (++n >= 12) { clearInterval(iv); const v = A.log.slice(start).filter((e) => e.name === "pop" && e.v).map((e) => e.v); res({ hauteurs: v, repetitions_consecutives: v.filter((x, i) => i && x === v[i - 1]).length }); } }, 60);
}));

// 5) Salle qui se vide → murmure qui retombe
await p.evaluate(() => { window.__game.svc.clearAll(); });
await p.waitForTimeout(3500);
R["5_salle_videe"] = { salle: (await A()).crowd };

// 6) Fin de journée : silence puis jingle
const fan = await p.evaluate(() => new Promise((res) => {
  const A = window.__audio; const t0 = performance.now(); const start = A.log.length; A.fanfare("jingle"); const dbs = [];
  const iv = setInterval(() => { dbs.push(A.snapshot().duckDb); const j = A.log.slice(start).find((e) => e.name === "jingle"); if (j || performance.now() - t0 > 2000) { clearInterval(iv); res({ jingle_apres_ms: j ? Math.round(j.t - t0) : null, musique_min_db: Math.min(...dbs) }); } }, 20);
}));
R["6_silence_avant_jingle"] = fan;
console.log(JSON.stringify(R, null, 1));
console.log(logs.slice(0, 10).join("\n") || "console : aucune erreur");
await b.close();
