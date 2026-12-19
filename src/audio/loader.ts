// Préchargement intelligent et cache audio — Phase 7
// Priorités : critique > haute > normale > faible
// Gestion mémoire : déchargement automatique des assets inutilisés

export type LoadPriority = "critical" | "high" | "normal" | "low";

export interface AudioAsset {
  /** Chemin relatif depuis /audio/ */
  path: string;
  /** Priorité de chargement */
  priority: LoadPriority;
  /** Catégorie pour le déchargement groupé */
  category: string;
  /** Si true, essayer de charger en OGG d'abord, fallback MP3, puis WAV */
  preferCompressed: boolean;
}

export interface LoadProgress {
  total: number;
  loaded: number;
  failed: number;
  current?: string;
}

type ProgressCallback = (progress: LoadProgress) => void;

const PRIORITY_ORDER: Record<LoadPriority, number> = {
  critical: 0,
  high: 1,
  normal: 2,
  low: 3,
};

export class AudioLoader {
  private ctx: AudioContext | null = null;
  private assets: AudioAsset[] = [];
  private buffers: Map<string, AudioBuffer> = new Map();
  private loading: Map<string, Promise<AudioBuffer | undefined>> = new Map();
  private progressCallbacks: Set<ProgressCallback> = new Set();
  private loadStats: Map<string, { loads: number; lastUsed: number }> = new Map();

  // Limites mémoire
  private maxBuffers = 200;

  constructor() {}

  /** Initialise le contexte audio */
  init(ctx: AudioContext) {
    this.ctx = ctx;
  }

  /** Enregistre un asset à précharger */
  register(asset: AudioAsset) {
    this.assets.push(asset);
  }

  /** Enregistre plusieurs assets */
  registerMany(assets: AudioAsset[]) {
    this.assets.push(...assets);
  }

  /** Trie les assets par priorité */
  private getSortedAssets(): AudioAsset[] {
    return [...this.assets].sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
  }

  /** Génère les URLs à essayer (OGG -> MP3 -> WAV) */
  private getUrls(path: string, preferCompressed: boolean): string[] {
    const base = path.replace(/\.(wav|ogg|mp3)$/i, "");
    // Musique (lot 16) : livrée en OGG Vorbis (scripts/gen_music_bistro.py). Le reste : WAV. Le bon format d'abord,
    // pour ne pas provoquer une requête 404 (erreur console) à chaque chargement.
    void preferCompressed;
    return base.startsWith("music/") ? [`/audio/${base}.ogg`, `/audio/${base}.wav`] : [`/audio/${base}.wav`, `/audio/${base}.ogg`];
  }

  /** Charge un fichier audio avec fallback de format */
  async load(path: string, preferCompressed = true): Promise<AudioBuffer | undefined> {
    if (!this.ctx) return undefined;

    // Déjà en cache
    const cached = this.buffers.get(path);
    if (cached) {
      this.touch(path);
      return cached;
    }

    // Déjà en cours de chargement
    const loading = this.loading.get(path);
    if (loading) return loading;

    const urls = this.getUrls(path, preferCompressed);

    const promise = this.loadWithFallback(urls, path);
    this.loading.set(path, promise);

    try {
      const buffer = await promise;
      this.loading.delete(path);
      if (buffer) {
        this.buffers.set(path, buffer);
        this.touch(path);
        this.enforceMemoryLimits();
      }
      return buffer;
    } catch (e) {
      this.loading.delete(path);
      throw e;
    }
  }

  /** Essaie plusieurs URLs jusqu'à ce qu'une fonctionne */
  private async loadWithFallback(urls: string[], originalPath: string): Promise<AudioBuffer | undefined> {
    if (!this.ctx) return undefined;

    let lastError: Error | null = null;

    for (const url of urls) {
      try {
        const response = await fetch(url);
        if (!response.ok) continue;
        // Vite renvoie index.html (200) pour un fichier absent : ne pas tenter de le décoder.
        if ((response.headers.get("content-type") ?? "").includes("text/html")) continue;
        const arrayBuffer = await response.arrayBuffer();
        const buffer = await this.ctx.decodeAudioData(arrayBuffer);
        return buffer;
      } catch (e) {
        lastError = e as Error;
        continue;
      }
    }

    console.warn(`[AudioLoader] Failed to load ${originalPath} (tried: ${urls.join(", ")})`, lastError);
    return undefined;
  }

  /** Précharge tous les assets enregistrés */
  async preloadAll(onProgress?: ProgressCallback): Promise<{ loaded: number; failed: number }> {
    if (!this.ctx) return { loaded: 0, failed: 0 };

    const sorted = this.getSortedAssets();
    let loaded = 0;
    let failed = 0;

    // D'abord les critiques en parallèle (max 4 en même temps)
    const critical = sorted.filter(a => a.priority === "critical");
    await this.loadBatch(critical, 4, onProgress, () => { loaded++; }, () => { failed++; });

    // Puis les high
    const high = sorted.filter(a => a.priority === "high");
    await this.loadBatch(high, 3, onProgress, () => { loaded++; }, () => { failed++; });

    // Puis normal et low en arrière-plan (sans bloquer)
    const normal = sorted.filter(a => a.priority === "normal");
    const low = sorted.filter(a => a.priority === "low");
    this.loadBatch(normal, 2, onProgress, () => { loaded++; }, () => { failed++; });
    this.loadBatch(low, 1, onProgress, () => { loaded++; }, () => { failed++; });

    return { loaded, failed };
  }

  /** Charge un lot d'assets avec limite de concurrence */
  private async loadBatch(
    assets: AudioAsset[],
    concurrency: number,
    _onProgress?: ProgressCallback,
    onLoaded?: (asset: AudioAsset) => void,
    onFailed?: (asset: AudioAsset) => void
  ): Promise<void> {
    if (!this.ctx || assets.length === 0) return;

    const queue = [...assets];
    const running: Promise<void>[] = [];

    const startNext = async () => {
      if (queue.length === 0) return;
      const asset = queue.shift()!;

      const promise = this.load(asset.path, asset.preferCompressed)
        .then(buffer => {
          if (buffer) onLoaded?.(asset);
          else onFailed?.(asset);
        })
        .catch(() => onFailed?.(asset))
        .finally(() => {
          running.splice(running.indexOf(promise), 1);
          this.reportProgress({ loaded: 0, failed: 0, total: 0 }); // Trigger progress
          startNext();
        });

      running.push(promise);
      await promise;
    };

    // Démarrer les premiers
    const initial = Math.min(concurrency, queue.length);
    for (let i = 0; i < initial; i++) {
      startNext();
    }

    // Attendre la fin
    while (running.length > 0) {
      await Promise.race(running);
    }
  }

  /** Signale la progression */
  private reportProgress(partial: Partial<LoadProgress>) {
    const total = this.assets.length;
    const loaded = this.buffers.size;
    const failed = this.assets.length - loaded - this.loading.size;

    const progress: LoadProgress = {
      total,
      loaded,
      failed,
      ...partial,
    };

    for (const cb of this.progressCallbacks) {
      try { cb(progress); } catch {}
    }
  }

  /** S'abonner à la progression */
  onProgress(cb: ProgressCallback): () => void {
    this.progressCallbacks.add(cb);
    return () => this.progressCallbacks.delete(cb);
  }

  /** Marque un asset comme utilisé récemment */
  touch(path: string) {
    this.loadStats.set(path, {
      loads: (this.loadStats.get(path)?.loads ?? 0) + 1,
      lastUsed: Date.now(),
    });
  }

  /** Applique les limites mémoire (LRU) */
  private enforceMemoryLimits() {
    if (this.buffers.size <= this.maxBuffers) return;

    // Trier par dernière utilisation (LRU)
    const entries = Array.from(this.loadStats.entries())
      .sort((a, b) => a[1].lastUsed - b[1].lastUsed);

    const toRemove = entries.slice(0, this.buffers.size - this.maxBuffers);
    for (const [path] of toRemove) {
      this.buffers.delete(path);
      this.loadStats.delete(path);
    }
  }

  /** Estime la mémoire utilisée (approximatif) */
  estimateMemoryMB(): number {
    let bytes = 0;
    for (const buffer of this.buffers.values()) {
      bytes += buffer.length * buffer.numberOfChannels * 2; // 16-bit = 2 bytes
    }
    return bytes / (1024 * 1024);
  }

  /** Récupère un buffer du cache (sans le charger s'il n'y est pas) */
  getBuffer(path: string): AudioBuffer | undefined {
    const buffer = this.buffers.get(path);
    if (buffer) this.touch(path);
    return buffer;
  }

  /** Vérifie si un asset est en cache */
  hasBuffer(path: string): boolean {
    return this.buffers.has(path);
  }

  /** Précharge un asset spécifique (priorité haute) */
  async preload(path: string, preferCompressed = true): Promise<AudioBuffer | undefined> {
    return this.load(path, preferCompressed);
  }

  /** Décharge un asset du cache */
  unload(path: string): boolean {
    this.loadStats.delete(path);
    return this.buffers.delete(path);
  }

  /** Décharge tous les assets d'une catégorie */
  unloadCategory(category: string): number {
    let count = 0;
    for (const asset of this.assets) {
      if (asset.category === category) {
        if (this.unload(asset.path)) count++;
      }
    }
    return count;
  }

  /** Vide tout le cache */
  clear() {
    this.buffers.clear();
    this.loadStats.clear();
    this.loading.clear();
  }

  /** Nettoyage */
  dispose() {
    this.clear();
    this.progressCallbacks.clear();
  }
}

// Instance singleton
export const audioLoader = new AudioLoader();