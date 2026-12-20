// Moteur audio principal — Pixel Bistro v2.0
// Architecture modulaire : délégation vers WeatherAudio, AmbienceAudio, FootstepsAudio, AudioLoader
// Musique : synthèse procédurale (existante) + lecture fichiers (nouvelles boucles)
// Réglages : src/data/audio.json ; logique pure : src/audio/mix.ts.

import AUD from "../data/audio.json";
import { dbToGain, duckDb, layersFor, smoothIntensity, type Layers } from "./mix";
import { audioLoader } from "./loader";
import { WeatherAudio } from "./weather";
import { AmbienceAudio, type ZoneType } from "./ambience";
import { FootstepsAudio } from "./footsteps";

export type { ZoneType } from "./ambience";
export type { AudioEngine };

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
export interface SfxOpt { i?: number; n?: number; fast?: boolean; voice?: string }

/**
 * Voix des personnages (blips de dialogue, lot F) : hauteur de base (MIDI), timbre, durée d'une syllabe,
 * glissé de hauteur (ratio en fin de syllabe) et gamme de 5 notes parcourue selon la lettre (opt.i).
 */
export interface Voice { root: number; wave: OscillatorType; dur: number; glide: number; scale: readonly number[]; vol: number }
export const VOICES: Record<string, Voice> = {
  badger:   { root: 53, wave: "triangle", dur: 0.045, glide: 0.9,  scale: [0, 2, 3, 5, 7],  vol: 0.19 }, // grave, bourru (pas d'onde carrée : palette « ronde »)
  beaver:   { root: 62, wave: "triangle", dur: 0.035, glide: 1.0,  scale: [0, 2, 4, 7, 9],  vol: 0.16 }, // net, « boisé »
  hedgehog: { root: 76, wave: "triangle", dur: 0.025, glide: 1.06, scale: [0, 2, 4, 5, 7],  vol: 0.13 }, // aigu, rapide
  rabbit:   { root: 72, wave: "sine",     dur: 0.04,  glide: 1.04, scale: [0, 4, 7, 9, 12], vol: 0.18 }, // doux, chantant
  owl:      { root: 60, wave: "sine",     dur: 0.06,  glide: 0.88, scale: [0, 3, 5, 7, 10], vol: 0.2 },  // rond, « hou » descendant
  bear:     { root: 48, wave: "triangle", dur: 0.055, glide: 0.95, scale: [0, 2, 4, 7, 9],  vol: 0.2 },  // très grave, posé
  fox:      { root: 67, wave: "triangle", dur: 0.035, glide: 1.02, scale: [0, 2, 4, 7, 9],  vol: 0.15 },
  mouse:    { root: 81, wave: "sine",     dur: 0.022, glide: 1.08, scale: [0, 2, 4, 7, 9],  vol: 0.14 },
};
export const DEFAULT_VOICE: Voice = { root: 69, wave: "triangle", dur: 0.03, glide: 1.0, scale: [0, 7, 12, 7, 0], vol: 0.15 };
interface LogEntry { name: string; opt?: SfxOpt; t: number; v?: number; skip?: boolean }

// Progressions par thème : racines MIDI de chaque accord (mineur/majeur) + tempo
// Conservées pour la synthèse procédurale (fallback / menu)
const THEMES: Record<string, { roots: number[]; minor: boolean[]; bpm: number; scale: number[] }> = {
  menu: { roots: [60, 57, 53, 55], minor: [false, true, false, false], bpm: 76, scale: [0, 2, 4, 7, 9] },
  act1: { roots: [60, 57, 53, 55], minor: [false, true, false, false], bpm: 92, scale: [0, 2, 4, 7, 9] },
  act2: { roots: [62, 59, 55, 57], minor: [false, true, false, true], bpm: 100, scale: [0, 2, 4, 7, 9] },
  act3: { roots: [57, 53, 60, 55], minor: [true, false, false, false], bpm: 96, scale: [0, 3, 5, 7, 10] },
  act4: { roots: [57, 55, 53, 52], minor: [true, false, false, true], bpm: 108, scale: [0, 3, 5, 7, 10] },
  act5: { roots: [60, 55, 57, 53], minor: [false, false, true, false], bpm: 104, scale: [0, 2, 4, 7, 9] },
  calm: { roots: [60, 55, 57, 53], minor: [false, false, true, false], bpm: 68, scale: [0, 2, 4, 7, 9] },
};

// Noms des fichiers musicaux (boucles seamless)
const MUSIC_FILES: Record<string, string> = {
  menu: "music/menu.ogg",
  morning: "music/morning.ogg",
  service_normal: "music/service_normal.ogg",
  service_intense: "music/service_intense.ogg",
  afternoon: "music/afternoon.ogg",
  closing: "music/closing.ogg",
  finale: "music/finale.ogg",
  evening: "music/closing.ogg", // soirée en ville (lot F) : avant, « calm » = thème synthétisé de secours
  recap: "music/recap.ogg",
  calm: "music/recap.ogg", // bilan de fin de journée (lot 16) : avant, synthé de secours en ondes triangle
  // Fallback procédural
  act1: "music/service_normal.ogg",
  act2: "music/service_normal.ogg",
  act3: "music/service_intense.ogg",
  act4: "music/service_intense.ogg",
  act5: "music/afternoon.ogg",
};

class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  musicG!: GainNode;
  duckG!: GainNode;
  sfxG!: GainNode;
  ambG!: GainNode;
  weatherG!: GainNode;
  crowdG!: GainNode;
  noise!: AudioBuffer;

  private lBase!: GainNode;
  private lPerc!: GainNode;
  private lArp!: GainNode;
  private anM!: AnalyserNode;
  private anS!: AnalyserNode;
  private buf = new Float32Array(1024);

  vol = { master: 0.8, music: 0.5, sfx: 0.9, amb: 0.6, weather: 0.5 };
  theme = "menu";
  mood = "calm";
  step = 0;
  nextT = 0;
  timer = 0;
  lastSfx: Record<string, number> = {};
  /** Intensité lissée (0..1), cible donnée par le jeu, couches actives (changées seulement en début de mesure). */
  intensity = 0;
  private target = 0;
  private lastUpd = 0;
  layers: Layers = { perc: false, arp: false };
  /** Changements de couches (débogage / audit/audio.mjs) : step % 8 doit valoir 0 (début de mesure). */
  layerLog: { t: number; step: number; perc: boolean; arp: boolean }[] = [];
  private crowd = 0;

  // Modules délégués
  private weatherAudio!: WeatherAudio;
  private ambienceAudio!: AmbienceAudio;
  private footstepsAudio!: FootstepsAudio;

  // Lecture musique fichier
  private musicSource: AudioBufferSourceNode | null = null;
  private musicGain: GainNode | null = null;
  private currentMusicFile: string | null = null;
  private musicReq: string | null = null; // dernier fichier demandé (protège des chargements concurrents)
  private wantTheme: { theme: string; mood: string } | null = null; // thème demandé avant la création du contexte
  private useFileMusic = true; // Basculer sur true quand fichiers disponibles
  /** Son suspendu par le jeu (pause) ou par un onglet masqué : aucun geste ne doit le relancer. */
  private userPaused = false;
  private hidden = false;
  private gesturesBound = false;

  /** Le contexte peut-il tourner ? (ni pause, ni onglet masqué) */
  private canRun() { return !this.userPaused && !this.hidden; }

  /** Relance le contexte s'il est arrêté (suspended / interrupted) et que rien ne l'interdit. */
  private tryResume() {
    const c = this.ctx; if (!c || !this.canRun() || c.state === "running" || c.state === "closed") return;
    c.resume?.().catch(() => {});
  }

  /** Écouteurs permanents : tout geste relance le son après une interruption (appel, autre onglet audio, iOS). */
  private bindGestures() {
    if (this.gesturesBound || typeof window === "undefined") return; this.gesturesBound = true;
    const h = () => this.tryResume();
    for (const ev of ["pointerup", "keydown", "touchend"]) window.addEventListener(ev, h, { capture: true, passive: true });
    this.ctx?.addEventListener?.("statechange", () => { if (this.ctx && this.ctx.state !== "running") this.tryResume(); });
  }

  start() {
    if (this.ctx) { this.tryResume(); return; }
    try {
      const C = window.AudioContext || (window as any).webkitAudioContext; this.ctx = new C();
    } catch { return; }
    this.bindGestures();
    const c = this.ctx!, g = () => c.createGain();

    // --- Création des groupes de gain ---
    this.master = g();
    this.musicG = g();
    this.duckG = g();
    this.sfxG = g();
    this.ambG = g();
    this.weatherG = g();
    this.crowdG = g();

    // Musique : base + perc + arp → duckG → master
    this.lBase = g(); this.lPerc = g(); this.lArp = g();
    this.lPerc.gain.value = 0; this.lArp.gain.value = 0;
    for (const l of [this.lBase, this.lPerc, this.lArp]) l.connect(this.musicG);
    this.musicG.connect(this.duckG).connect(this.master);

    // SFX direct → master
    this.sfxG.connect(this.master);

    // Météo → ambiance → master
    this.weatherG.connect(this.ambG);
    this.crowdG.connect(this.ambG);
    this.ambG.connect(this.master);

    this.master.connect(c.destination);

    // --- Analyseurs (débogage, audit) ---
    this.anM = c.createAnalyser(); this.anS = c.createAnalyser();
    this.anM.fftSize = this.anS.fftSize = 1024;
    const sink = g(); sink.gain.value = 0; sink.connect(c.destination);
    this.duckG.connect(this.anM).connect(sink);
    this.sfxG.connect(this.anS).connect(sink);

    // --- Bruit blanc pour synthèse (météo legacy, foule) ---
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // --- Murmure de salle (legacy crowd) ---
    const cs = c.createBufferSource(); cs.buffer = this.noise; cs.loop = true;
    const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = AUD.crowd.freq; bp.Q.value = 0.9;
    const wob = g(); wob.gain.value = 0.6; const lfo = c.createOscillator(); lfo.frequency.value = 0.8; const lg = g(); lg.gain.value = 0.4;
    lfo.connect(lg).connect(wob.gain); cs.connect(bp).connect(wob).connect(this.crowdG); cs.start(); lfo.start();

    // --- AudioLoader (avant les modules : météo, ambiance et pas chargent leurs fichiers par lui) ---
    try { audioLoader.init(c); } catch (e) { console.warn("[audio] loader init", e); }

    // --- Initialisation modules délégués ---
    try {
      this.weatherAudio = new WeatherAudio(this); this.weatherAudio.init(c, this.weatherG);
    } catch (e) { console.warn("[audio] WeatherAudio indisponible", e); (this as any).weatherAudio = undefined; }
    try {
      this.ambienceAudio = new AmbienceAudio(this); this.ambienceAudio.init(c, this.ambG);
    } catch (e) { console.warn("[audio] AmbienceAudio indisponible", e); (this as any).ambienceAudio = undefined; }
    try {
      this.footstepsAudio = new FootstepsAudio(this); this.footstepsAudio.init(c);
    } catch (e) { console.warn("[audio] FootstepsAudio indisponible", e); (this as any).footstepsAudio = undefined; }

    // --- AudioLoader ---
    try {
      this.registerCriticalAssets();
      audioLoader.preloadAll().catch(() => {}); // Non bloquant
    } catch (e) { console.warn("[audio] loader", e); }

    // --- Volumes ---
    this.setVolumes(this.vol.master, this.vol.music, this.vol.sfx, this.vol.amb, this.vol.weather);
    this.nextT = c.currentTime + 0.2; this.lastUpd = c.currentTime; this.timer = window.setInterval(() => this.schedule(), 120);

    // Météo initiale
    // Météo initiale. La zone d'ambiance est choisie par le jeu (audio.zone) : aucune au menu.
    try { this.weatherAudio?.setIndoorsDetector(() => this.indoor); this.weatherAudio?.setWeather("sun", 0); } catch (e) { console.warn("[audio] init météo/ambiance", e); }
    if (this.wantZone !== undefined) { const z = this.wantZone; this.wantZone = undefined; this.zone(z); }

    // Thème demandé avant le premier geste (menu au lancement) : on le lance maintenant
    if (this.wantTheme) { const w = this.wantTheme; this.wantTheme = null; this.music(w.theme, w.mood); }
    if (!this.canRun()) c.suspend().catch(() => {});
  }

  /** Enregistre les assets critiques pour préchargement immédiat */
  private registerCriticalAssets() {
    const critical: Array<{ path: string; priority: "critical" | "high"; category: string }> = [
      // UI
      { path: "sfx/ui/click.ogg", priority: "critical", category: "ui" },
      { path: "sfx/ui/hover.ogg", priority: "critical", category: "ui" },
      { path: "sfx/ui/back.ogg", priority: "critical", category: "ui" },
      { path: "sfx/ui/confirm.ogg", priority: "critical", category: "ui" },
      // Cuisine de base
      { path: "sfx/kitchen/chop_00.ogg", priority: "critical", category: "kitchen" },
      { path: "sfx/kitchen/sizzle_00.ogg", priority: "critical", category: "kitchen" },
      { path: "sfx/kitchen/fry_00.ogg", priority: "critical", category: "kitchen" },
      // Météo de base
      { path: "weather/rain_light.ogg", priority: "critical", category: "weather" },
      { path: "weather/wind_light.ogg", priority: "critical", category: "weather" },
      // Ambiance restaurant
      { path: "ambience/restaurant_murmur.ogg", priority: "critical", category: "ambience" },
      { path: "ambience/cutlery_clink.ogg", priority: "critical", category: "ambience" },
      // Musique menu
      { path: "music/menu.ogg", priority: "critical", category: "music" },
    ];
    audioLoader.registerMany(critical.map(a => ({ ...a, preferCompressed: true })));
  }

  setVolumes(m: number, mu: number, s: number, a: number, w: number = 0.5) {
    const f = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
    m = f(m, 0.8); mu = f(mu, 0.5); s = f(s, 0.9); a = f(a, 0.6); w = f(w, 0.5);
    this.vol = { master: m, music: mu, sfx: s, amb: a, weather: w };
    if (!this.ctx || !this.master || !this.weatherG) return;
    this.master.gain.value = m;
    this.musicG.gain.value = mu * 0.28;
    this.sfxG.gain.value = s * 0.9;
    this.ambG.gain.value = a;
    this.weatherG.gain.value = w;
  }

  /** Pause du jeu : suspend le son ; seule la reprise (suspend(false)) le relance, pas un clic quelconque. */
  suspend(on: boolean) {
    this.userPaused = on;
    if (!this.ctx) return;
    if (on) this.ctx.suspend().catch(() => {}); else this.tryResume();
  }

  /** Onglet masqué / visible : suspend le son sur tous les écrans. */
  setHidden(h: boolean) {
    this.hidden = h;
    if (!this.ctx) return;
    if (h) this.ctx.suspend().catch(() => {}); else this.tryResume();
  }

  /** Change le thème musical (fichier ou procédural) */
  music(theme: string, mood: string) {
    this.mood = mood;
    if (!this.ctx) { this.wantTheme = { theme, mood }; return; } // relancé par start()
    if (this.useFileMusic && MUSIC_FILES[theme]) {
      this.playMusicFile(MUSIC_FILES[theme]);
    } else {
      this.theme = THEMES[theme] ? theme : "act1";
      this.stopMusicFile();
    }
  }

  /** Fondu de sortie puis arrêt d'une source donnée (références locales : jamais la nouvelle piste). */
  private fadeOutMusic(src: AudioBufferSourceNode, gain: GainNode, tc = 0.35) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.setTargetAtTime(0, now, tc);
    try { src.stop(now + tc * 5); } catch {}
    src.onended = () => { try { gain.disconnect(); } catch {} };
  }

  /** Joue une boucle musicale depuis fichier (seamless loop), en fondu enchaîné avec la piste précédente. */
  private async playMusicFile(fileName: string) {
    if (!this.ctx || this.musicReq === fileName) return;
    this.musicReq = fileName;

    // Fondu de sortie de la piste en cours
    if (this.musicSource && this.musicGain) this.fadeOutMusic(this.musicSource, this.musicGain);
    this.musicSource = null; this.musicGain = null; this.currentMusicFile = null;

    const buffer = await audioLoader.load(fileName, true);
    if (this.musicReq !== fileName || !this.ctx) return; // une autre piste a été demandée entre-temps
    if (!buffer) {
      console.warn(`[AudioEngine] Music file not found: ${fileName}, fallback procedural`);
      this.theme = "act1";
      this.useFileMusic = false;
      this.musicReq = null;
      return;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    // Gain de piste à 1 (fondu d'entrée) ; le volume vient de musicG (curseur Musique) puis duckG.
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.setTargetAtTime(1, now, 0.3);

    src.connect(gain).connect(this.musicG);
    src.start(0);

    this.musicSource = src; this.musicGain = gain;
    this.currentMusicFile = fileName;
    this.useFileMusic = true;
  }

  private stopMusicFile() {
    if (this.musicSource) {
      try { this.musicSource.stop(); } catch {}
      this.musicSource = null;
    }
    if (this.musicGain) {
      this.musicGain.disconnect();
      this.musicGain = null;
    }
    this.currentMusicFile = null;
    this.musicReq = null;
  }

  /** Intensité cible du service (0..1), lissée ensuite côté audio. */
  setIntensity(v: number) { this.target = Math.max(0, Math.min(1, v)); }

  /** Nombre de clients présents : murmure de salle et tintements de couverts. */
  setCrowd(n: number) {
    this.crowd = Math.max(0, n); if (!this.ctx) return;
    this.crowdG.gain.setTargetAtTime(Math.min(1, this.crowd / AUD.crowd.full) * AUD.crowd.level, this.ctx.currentTime, AUD.crowd.ramp);
  }

  /** Ducking : la musique baisse de `db` (négatif) pendant `hold` s, puis remonte en douceur. */
  duck(db: number, hold = AUD.duck.hold) {
    if (!this.ctx || db >= 0) return;
    const now = this.ctx.currentTime, gn = this.duckG.gain;
    gn.cancelScheduledValues(now); gn.setValueAtTime(gn.value, now);
    gn.setTargetAtTime(Math.min(gn.value, dbToGain(db)), now, AUD.duck.attack);
    gn.setTargetAtTime(1, now + hold, AUD.duck.release);
  }

  /** Grand moment : un court silence musical (anticipation), puis le son. */
  fanfare(name: string) {
    const s = (AUD.silenceBefore as Record<string, number>)[name] ?? 0;
    if (!this.ctx || !s) { this.sfx(name); return; }
    this.duck(AUD.duck.silenceDb, s + 0.1);
    window.setTimeout(() => this.sfx(name), s * 1000);
  }

  /** Niveaux RMS en dB (musique après ducking, effets) — débogage et audit. */
  levels() {
    const rms = (a: AnalyserNode) => { a.getFloatTimeDomainData(this.buf); let s = 0; for (let i = 0; i < this.buf.length; i++) s += this.buf[i] * this.buf[i]; const r = Math.sqrt(s / this.buf.length); return r > 1e-6 ? 20 * Math.log10(r) : -120; };
    return this.ctx ? { music: +rms(this.anM).toFixed(1), sfx: +rms(this.anS).toFixed(1) } : null;
  }

  /** État courant (débogage, audit/audio.mjs). */
  snapshot() {
    const c = this.ctx; if (!c) return null;
    return {
      state: c.state,
      intensity: +this.intensity.toFixed(3),
      target: this.target,
      layers: { ...this.layers },
      perc: +this.lPerc.gain.value.toFixed(3),
      arp: +this.lArp.gain.value.toFixed(3),
      duckDb: +(20 * Math.log10(Math.max(1e-6, this.duckG.gain.value))).toFixed(2),
      crowd: +this.crowdG.gain.value.toFixed(3),
      musicFile: this.currentMusicFile,
      paused: this.userPaused, hidden: this.hidden,
      weather: this.weatherAudio.getState(),
      ambience: this.ambienceAudio.getCurrentZone(),
    };
  }

  // --- SFX Synthétiques (fallback / sons non couverts par fichiers) ---
  private tone(freq: number, t: number, dur: number, type: OscillatorType, vol: number, dest: GainNode, glide = 0) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * glide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  private burst(t: number, dur: number, vol: number, freq: number, q: number, type: BiquadFilterType, dest: GainNode) {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  /** Variation de hauteur (±5 %) : 5 crans, jamais deux fois le même de suite pour un même son. */
  private lastVar: Record<string, number> = {};
  private vary(name: string) {
    const steps = [0.95, 0.975, 1, 1.025, 1.05], prev = this.lastVar[name] ?? -1;
    let i = Math.floor(Math.random() * steps.length); if (i === prev) i = (i + 1 + Math.floor(Math.random() * (steps.length - 1))) % steps.length;
    this.lastVar[name] = i; return steps[i];
  }
  /** Journal des derniers sons demandés (débogage, tests navigateur) ; `v` = variation jouée, `skip` = ignoré (anti-répétition). */
  log: LogEntry[] = [];

  /**
   * Effets sonores. Palette « ronde, boisée, métal doux ». `opt.i` = rang (gamme d'assemblage, cadence de découpe),
   * `opt.n` = quantité (pièces), `opt.fast` = cadence rapide. Les sons importants baissent la musique (ducking).
   * Essaie d'abord de jouer depuis fichier, fallback synthèse.
   */
  async sfx(name: string, opt?: SfxOpt) {
    const e: LogEntry = { name, opt, t: performance.now() }; this.log.push(e); if (this.log.length > 60) this.log.shift();
    if (!this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime; if (now - (this.lastSfx[name] ?? 0) < 0.04) { e.skip = true; return; } this.lastSfx[name] = now;
    const v = this.vary(name), i = opt?.i ?? 0; e.v = v;

    // Mapping nom → fichier audio
    const fileMap: Record<string, string | string[]> = {
      pop: "sfx/ui/click.ogg",
      place: "sfx/plates/plate_set_00.ogg",
      land: "sfx/plates/plate_set_00.ogg",
      chop: [ "sfx/kitchen/chop_00.ogg", "sfx/kitchen/chop_01.ogg", "sfx/kitchen/chop_02.ogg", "sfx/kitchen/chop_03.ogg", "sfx/kitchen/chop_04.ogg", "sfx/kitchen/chop_05.ogg", "sfx/kitchen/chop_06.ogg", "sfx/kitchen/chop_07.ogg" ],
      chopped: "sfx/kitchen/chop_00.ogg", // réutilise chop
      sizzle: [ "sfx/kitchen/sizzle_00.ogg", "sfx/kitchen/sizzle_01.ogg", "sfx/kitchen/sizzle_02.ogg", "sfx/kitchen/sizzle_03.ogg" ],
      ding: "sfx/kitchen/oven_ding.ogg",
      worry: "sfx/ui/error.ogg",
      // Lot 20 (ElevenLabs) : avant, ces sons étaient synthétisés (ondes triangle). « note » garde sa gamme montante :
      // hauteur = +1 demi-ton par ingrédient (opt.i). « blip » (voix des personnages) et « step » restent synthétisés.
      note: "sfx/game/note.ogg",
      chord: "sfx/game/chord.ogg",
      combo: "sfx/game/combo.ogg",
      perfect: "sfx/game/perfect.ogg",
      jingle: "sfx/game/jingle.ogg",
      flowEnter: "sfx/game/flow_enter.ogg",
      bell: "sfx/money/register_open.ogg",
      stamp: "sfx/ui/notification.ogg",
      happy: "sfx/game/happy.ogg",
      coin: [ "sfx/money/coin_00.ogg", "sfx/money/coin_01.ogg", "sfx/money/coin_02.ogg", "sfx/money/coin_03.ogg" ],
      trash: "sfx/plates/dirty_plate_00.ogg",
      door: ["sfx/doors/door_open_00.ogg", "sfx/doors/door_open_01.ogg", "sfx/doors/door_open_02.ogg"],
      doorClose: ["sfx/doors/door_close_00.ogg", "sfx/doors/door_close_01.ogg"],
      splash: "sfx/kitchen/pour_00.ogg",
      collect: "sfx/ui/notification.ogg",
      event: "sfx/ui/notification.ogg",
    };

    const fileOrFiles = fileMap[name];
    if (fileOrFiles) {
      const files = Array.isArray(fileOrFiles) ? fileOrFiles : [fileOrFiles];
      const file = files[Math.floor(Math.random() * files.length)];
      let buffer: AudioBuffer | undefined;
      try { buffer = await audioLoader.load(file, true); } catch { buffer = undefined; }
      if (buffer && this.ctx) {
        this.playBuffer(buffer, this.sfxG, name === "note" ? Math.pow(2, Math.min(12, i) / 12) : v);
        const d = duckDb(name); if (d) this.duck(d);
        return;
      }
    }

    // Fallback synthèse (code original)
    this.playSynthSfx(name, now, v, i, opt);
    const d = duckDb(name); if (d) this.duck(d);
  }

  /** Joue un buffer audio via un gain donné */
  private playBuffer(buffer: AudioBuffer, dest: GainNode, pitchVar = 1) {
    if (!this.ctx) return;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = pitchVar;
    source.connect(dest);
    source.start(0);
  }

  /** Synthèse procédurale (fallback) */
  private playSynthSfx(name: string, now: number, v: number, i: number, opt?: SfxOpt) {
    const o = this.sfxG;
    switch (name) {
      case "pop": this.tone(420 * v, now, 0.07, "triangle", 0.4, o, 1.5); this.tone(210 * v, now, 0.05, "sine", 0.25, o); break;
      case "place": case "land": this.burst(now, 0.05, 0.35, 320 * v, 0.9, "lowpass", o); this.tone(150 * v, now, 0.08, "triangle", 0.4, o, 0.7); break;
      case "chop": { const p = v * (1 + Math.min(i, 6) * 0.06) * (opt?.fast ? 1.06 : 1); this.burst(now, 0.06, 0.55, 1900 * p, 1.4, "bandpass", o); this.tone(260 * p, now, 0.04, "triangle", 0.25, o, 0.6); break; }
      case "chopped": this.tone(660 * v, now, 0.08, "triangle", 0.3, o); this.tone(990 * v, now + 0.06, 0.12, "sine", 0.25, o); break;
      case "sizzle": this.burst(now, 0.8, 0.2, 4200 * v, 0.7, "highpass", o); this.burst(now, 0.25, 0.12, 900 * v, 0.6, "bandpass", o); break;
      case "ding": this.tone(988 * v, now, 0.3, "sine", 0.35, o); this.tone(1480 * v, now + 0.07, 0.35, "sine", 0.25, o); break;
      case "perfect": [79, 84, 88, 91].forEach((m, k) => this.tone(mtof(m) * v, now + k * 0.055, 0.35 + k * 0.05, "sine", 0.3 - k * 0.04, o)); this.tone(mtof(96) * v, now + 0.24, 0.6, "triangle", 0.08, o); break;
      case "worry": this.tone(mtof(76) * v, now, 0.16, "triangle", 0.22, o, 0.97); this.tone(mtof(72) * v, now + 0.17, 0.26, "triangle", 0.2, o, 0.96); break;
      case "note": this.tone(mtof(67 + Math.min(i, 12)), now, 0.16, "triangle", 0.32, o); this.tone(mtof(79 + Math.min(i, 12)), now, 0.1, "sine", 0.1, o); break;
      case "chord": { const r = 67 + Math.min(i, 12); [0, 4, 7, 12].forEach((d, k) => this.tone(mtof(r + d), now + k * 0.03, 0.6, k === 3 ? "sine" : "triangle", 0.2, o)); break; }
      case "bell": this.tone(1320 * v, now, 1.4, "sine", 0.4, o); this.tone(1990 * v, now, 0.9, "sine", 0.18, o); this.tone(2640 * v, now + 0.01, 0.5, "sine", 0.06, o); break;
      case "stamp": this.burst(now, 0.08, 0.5, 220, 0.8, "lowpass", o); this.tone(110, now, 0.09, "sine", 0.4, o, 0.6); break;
      case "happy": this.tone(700 * v, now, 0.07, "sine", 0.22, o, 1.3); this.tone(940 * v, now + 0.08, 0.1, "sine", 0.2, o, 1.2); break;
      case "coin": { const n = Math.max(1, Math.min(6, opt?.n ?? 2)), sc = [0, 2, 4, 7, 9, 12]; for (let k = 0; k < n; k++) this.tone(mtof(84 + sc[k]) * v, now + k * 0.06, 0.16, "triangle", 0.2, o); break; }
      case "combo": [72, 74, 76, 79, 84].forEach((m, k) => this.tone(mtof(m + Math.min(i, 5)), now + k * 0.045, 0.22, "triangle", 0.22, o)); break;
      case "trash": this.burst(now, 0.18, 0.4, 500 * v, 0.8, "lowpass", o); break;
      case "step": this.burst(now, 0.05, 0.12, 380 * v, 0.6, "lowpass", o); break;
      case "splash": this.burst(now, 0.2, 0.3, 2400 * v, 0.5, "bandpass", o); break;
      case "collect": [72, 76, 79, 84].forEach((m, k) => this.tone(mtof(m), now + k * 0.08, 0.25, "triangle", 0.35, o)); break;
      case "event": [67, 71, 74].forEach((m, k) => this.tone(mtof(m), now + k * 0.1, 0.22, "triangle", 0.25, o)); break;
      case "jingle": [60, 64, 67, 72, 76].forEach((m, k) => this.tone(mtof(m), now + k * 0.11, 0.4, "triangle", 0.3, o)); break;
      case "blip": {
        if (!opt?.voice) { this.tone(880 * v, now, 0.03, "triangle", 0.15, o); this.tone(1320 * v, now + 0.02, 0.02, "sine", 0.08, o); break; }
        // Voix d'espèce : la syllabe suit la lettre (stable pour une même réplique), légère variation aléatoire en plus
        const vo = VOICES[opt.voice] ?? DEFAULT_VOICE, f = mtof(vo.root + vo.scale[Math.abs(i) % vo.scale.length]) * (0.985 + (v - 1) * 0.3);
        this.tone(f, now, vo.dur, vo.wave, vo.vol, o, vo.glide);
        break;
      }
    }
  }

  private indoor = true;
  private lastWeather = "sun";
  private wantZone: ZoneType | null | undefined = undefined;
  /**
   * Ambiance de lieu (boucles + sons ponctuels) et état intérieur/extérieur pour la météo (pluie étouffée dedans).
   * `null` = aucune ambiance (menu). Appelé avant le premier geste : mémorisé et appliqué dans start().
   */
  zone(z: ZoneType | null) {
    if (!this.ctx) { this.wantZone = z; return; }
    this.indoor = z === null ? true : AmbienceAudio.isIndoorZone(z);
    try { this.ambienceAudio?.setZone(z); this.ambienceAudio?.setIndoorFilter(false); } catch (e) { console.warn("[audio] zone", e); }
    this.ambience(this.lastWeather);
  }

  /** Méthode legacy ambience() — redirige vers WeatherAudio */
  ambience(weather: string) {
    const map: Record<string, import("./weather").WeatherType> = {
      sun: "sun", cloud: "cloud", rain: "rain", snow: "snow", storm: "storm"
    };
    this.lastWeather = weather;
    if (!this.ctx || !this.weatherAudio) return; // appelé avant start() (menu) : rien à faire
    try { this.weatherAudio.setWeather(map[weather] || "sun", 0.5); } catch (e) { console.warn("[audio] météo", e); }
  }

  // --- Musique procédurale (inchangée, fallback) ---
  /** Début de mesure : seul moment où les couches changent (transitions quantifiées), avec un fondu. */
  private barStart(t: number) {
    const want = this.mood === "day" ? layersFor(this.intensity, this.layers) : { perc: false, arp: false };
    if (want.perc !== this.layers.perc || want.arp !== this.layers.arp) {
      this.layers = want; this.layerLog.push({ t, step: this.step, ...want }); if (this.layerLog.length > 40) this.layerLog.shift();
    }
    const L = AUD.layers, tc = L.fade / 3;
    this.lPerc.gain.setTargetAtTime(want.perc ? L.perc.level : 0, t, tc);
    this.lArp.gain.setTargetAtTime(want.arp ? L.arp.level : 0, t, tc);
  }

  private schedule() {
    const c = this.ctx; if (!c || c.state !== "running") return;
    const now = c.currentTime;
    this.intensity = smoothIntensity(this.intensity, this.target, now - this.lastUpd); this.lastUpd = now;
    const th = THEMES[this.theme], dur = 60 / th.bpm / 2 * (this.mood === "calm" ? 1.2 : 1);
    // Une musique-fichier est en cours (ou en chargement) : on garde l'horloge, l'intensité et les couches,
    // mais aucune note synthétisée (sinon deux musiques se superposent).
    const file = !!(this.musicSource || this.musicReq);
    if (file) {
      while (this.nextT < now + 0.4) {
        const s = this.step % 8, t = this.nextT;
        if (s === 0) this.barStart(t);
        if (this.crowd > 0 && Math.random() < Math.min(1, this.crowd / AUD.crowd.full) * AUD.crowd.clinkRate * dur) this.tone(2400 + Math.random() * 1600, t + Math.random() * dur, 0.05, "sine", 0.15, this.crowdG);
        this.nextT += dur; this.step++;
      }
      return;
    }
    while (this.nextT < now + 0.4) {
      const bar = Math.floor(this.step / 8) % th.roots.length, s = this.step % 8, root = th.roots[bar] - 12, minor = th.minor[bar], third = minor ? 3 : 4;
      const t = this.nextT, B = this.lBase;
      if (s === 0) this.barStart(t);
      // couche de base : basse, accords, mélodie (toujours là)
      if (s === 0 || s === 4) this.tone(mtof(root), t, dur * 3.5, "triangle", 0.7, B);
      if (s % 2 === 0) this.tone(mtof(root + 12 + [0, third, 7, third][(s / 2) % 4]), t, dur * 1.6, "triangle", 0.16, B);
      const rnd = Math.sin(this.step * 12.9898 + bar * 4.1) * 43758.5453; const r = rnd - Math.floor(rnd);
      if (this.mood !== "mystery" ? r > 0.45 : r > 0.75) this.tone(mtof(root + 24 + th.scale[Math.floor(r * 31) % th.scale.length]), t, dur * 1.4, this.mood === "mystery" ? "sine" : "triangle", this.mood === "mystery" ? 0.22 : 0.14, B);
      // couche percussions (rush) : grosse caisse douce, charleston, caisse claire feutrée
      if (this.layers.perc || this.lPerc.gain.value > 0.01) {
        const P = this.lPerc;
        if (s % 4 === 0) this.tone(110, t, 0.14, "sine", 0.55, P, 0.45);
        if (s % 2 === 1) this.burst(t, 0.04, 0.06, 7000, 1, "highpass", P);
        if (s === 4) this.burst(t, 0.09, 0.14, 1800, 0.8, "bandpass", P);
      }
      // couche arpège (pic d'intensité)
      if (this.layers.arp || this.lArp.gain.value > 0.01) this.tone(mtof(root + 24 + [0, third, 7, 12][s % 4]), t, dur * 0.9, "sine", 0.16, this.lArp);
      // tintements de couverts, proportionnels à la salle
      if (this.crowd > 0 && Math.random() < Math.min(1, this.crowd / AUD.crowd.full) * AUD.crowd.clinkRate * dur) this.tone(2400 + Math.random() * 1600, t + Math.random() * dur, 0.05, "sine", 0.15, this.crowdG);
      this.nextT += dur; this.step++;
    }
  }

  /** Nettoyage complet */
  dispose() {
    if (this.timer) clearInterval(this.timer);
    this.weatherAudio?.dispose();
    this.ambienceAudio?.dispose();
    this.footstepsAudio?.dispose();
    audioLoader.dispose();
    this.stopMusicFile();
    if (this.ctx) this.ctx.close();
  }
}

export const audio = new AudioEngine();