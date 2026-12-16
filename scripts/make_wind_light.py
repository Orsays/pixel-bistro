"""Génère weather/wind_light.wav : vent léger audible sur petits haut-parleurs.

L'ancien fichier avait 99 % de son énergie sous 60 Hz (inaudible sur portable / téléphone).
Ici : bruit façonné par FFT (donc périodique : la boucle raccorde sans clic), deux bandes
(souffle 200-700 Hz, sifflement 600-1500 Hz) modulées par des rafales lentes dont les périodes
divisent exactement la durée de la boucle. Niveau aligné sur wind_gusts.wav moins 4 dB.

Usage : python scripts/make_wind_light.py   (l'ancien fichier est copié dans audit/listen/wind_light_old.wav)
"""
import pathlib, shutil
import numpy as np
import soundfile as sf

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "public/audio/weather/wind_light.wav"
REF = ROOT / "public/audio/weather/wind_gusts.wav"
SR, DUR = 44100, 27.6
N = int(SR * DUR)
rng = np.random.default_rng(7)


def band_noise(lo, hi, tilt=-0.5):
    """Bruit périodique de longueur N, spectre plat-incliné entre lo et hi (flancs doux)."""
    f = np.fft.rfftfreq(N, 1 / SR)
    mag = np.zeros_like(f)
    ok = f > 0
    mag[ok] = f[ok] ** tilt
    # flancs en cosinus surélevé sur une demi-octave
    def edge(x, a, b):
        return np.clip((np.log2(x / a)) / np.log2(b / a), 0, 1)
    w = np.ones_like(f)
    w[ok] = np.sin(0.5 * np.pi * edge(f[ok], lo / 1.41, lo)) ** 2 * np.cos(0.5 * np.pi * edge(f[ok], hi, hi * 1.41)) ** 2
    w[f >= hi * 1.41] = 0; w[f <= lo / 1.41] = 0
    spec = mag * w * np.exp(2j * np.pi * rng.random(len(f)))
    x = np.fft.irfft(spec, N)
    return x / (np.sqrt(np.mean(x ** 2)) + 1e-12)


def lfo(cycles, phase):
    """Modulation lente périodique sur la boucle : 'cycles' entiers -> raccord parfait."""
    t = np.arange(N) / N
    return np.sin(2 * np.pi * cycles * t + phase)


body = band_noise(200, 700, -0.6)
whistle = band_noise(600, 1500, -0.3)

gust = 0.55 + 0.25 * lfo(3, 0.3) + 0.12 * lfo(7, 1.9) + 0.08 * lfo(13, 4.2)   # rafales (≈ 9 s, 4 s, 2 s)
gust = np.clip(gust, 0.15, None)
swirl = 0.5 + 0.5 * (0.6 * lfo(5, 2.4) + 0.4 * lfo(11, 0.7))           # sifflement qui va et vient
swirl = np.clip(swirl, 0, 1) ** 1.5

y = gust * (0.85 * body + 0.35 * swirl * whistle)

# niveau : référence wind_gusts moins 4 dB, crête max -3 dBFS
ref, _ = sf.read(REF, dtype="float32")
if ref.ndim > 1: ref = ref.mean(axis=1)
target = np.sqrt(np.mean(ref ** 2)) * 10 ** (-4 / 20)
y *= target / np.sqrt(np.mean(y ** 2))
peak = np.max(np.abs(y)); lim = 10 ** (-3 / 20)
if peak > lim: y *= lim / peak

old = ROOT / "audit/listen/wind_light_old.wav"
old.parent.mkdir(parents=True, exist_ok=True)
if not old.exists(): shutil.copy2(OUT, old)
sf.write(OUT, y.astype(np.float32), SR, subtype="PCM_16")

# contrôle rapide
f = np.fft.rfftfreq(N, 1 / SR); P = np.abs(np.fft.rfft(y)) ** 2
share = lambda a, b: P[(f >= a) & (f < b)].sum() / P.sum() * 100
print(f"écrit {OUT.name}: {DUR}s, RMS {20*np.log10(np.sqrt(np.mean(y**2))):.1f} dBFS, crête {20*np.log10(np.max(np.abs(y))):.1f} dBFS")
print(f"énergie <60 Hz {share(0,60):.1f} %, 200-1500 Hz {share(200,1500):.1f} %, >2 kHz {share(2000,SR/2):.1f} %")
print(f"raccord de boucle : écart |y[-1]-y[0]| = {abs(y[-1]-y[0]):.4f}")
