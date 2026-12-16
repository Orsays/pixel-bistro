#!/usr/bin/env python3
"""
Générateur de musique procédurale pour Pixel Bistro — Phase 5
Crée 7 boucles musicales seamless : menu, morning, service_normal, service_intense,
afternoon, closing, finale

Style : piano, guitare fingerpicking, jazz léger, lo-fi — chaleureux et cosy
Toutes les boucles sont seamlessly loopables (crossfade fin->début)
"""

import numpy as np
import wave
import os

SR = 44100

def t_axis(seconds):
    return np.linspace(0, seconds, int(SR * seconds), endpoint=False)

def bandpass(x, lo, hi):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1.0 / SR)
    g = 1.0 / (1.0 + (lo / np.maximum(f, 1.0)) ** 4) / (1.0 + (f / hi) ** 4)
    return np.fft.irfft(X * g, len(x))

def norm(x, peak=0.85):
    return x * (peak / (np.max(np.abs(x)) + 1e-9))

def fade(x, ms_in=50, ms_out=200):
    a, b = int(SR * ms_in / 1000), int(SR * ms_out / 1000)
    x = np.copy(x)
    if a: x[:a] *= np.linspace(0, 1, a)
    if b: x[-b:] *= np.linspace(1, 0, b)
    return x

def make_seamless(y, xfade_sec=2.0):
    """Rend un loop seamless par crossfade fin->début"""
    n = int(SR * xfade_sec)
    if len(y) > n * 2:
        y[:n] = y[:n] * np.linspace(0, 1, n) + y[-n:] * np.linspace(1, 0, n)
        return y[:-n]
    return y

def write_wav(path, x):
    pcm = (np.clip(x, -1.0, 1.0) * 32767).astype('<i2').tobytes()
    with wave.open(path, 'wb') as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes(pcm)

def mtof(midi):
    return 440 * 2 ** ((midi - 69) / 12)

# ============================================================
# SYNTHÈSES D'INSTRUMENTS
# ============================================================

def piano_note(freq, duration, velocity=0.7, t=None):
    """Note de piano : attaque percussive + corps harmonique + release"""
    if t is None:
        t = t_axis(duration)
    # Attaque : bruit filtré + harmoniques
    attack = np.exp(-t * 30)
    # Corps : fondamentale + harmoniques décroissantes
    body = np.zeros_like(t)
    for h, amp in [(1, 1.0), (2, 0.5), (3, 0.25), (4, 0.12), (5, 0.06), (6, 0.03)]:
        body += amp * np.sin(2 * np.pi * freq * h * t)
    # Release exponentielle
    release = np.exp(-t * 1.5)
    # Enveloppe globale
    env = attack * 0.3 + body * 0.5 * (1 - np.exp(-t * 5)) + body * 0.2 * release
    return norm(env * velocity)

def guitar_note(freq, duration, velocity=0.6, t=None):
    """Note de guitare fingerpicking : attaque plus douce, harmoniques riches"""
    if t is None:
        t = t_axis(duration)
    # Attaque : pic initial + corps
    pluck = np.exp(-t * 50) * np.sin(2 * np.pi * freq * t * 1.001)  # légère désaccord
    body = np.zeros_like(t)
    for h, amp in [(1, 1.0), (2, 0.6), (3, 0.3), (4, 0.15), (5, 0.08), (6, 0.04)]:
        body += amp * np.sin(2 * np.pi * freq * h * t)
    release = np.exp(-t * 1.2)
    env = pluck * 0.2 + body * 0.6 * (1 - np.exp(-t * 3)) * release
    return norm(env * velocity)

def bass_note(freq, duration, velocity=0.8, t=None):
    """Note de contrebasse/basse : fondamentale forte, peu d'harmoniques"""
    if t is None:
        t = t_axis(duration)
    # Attaque douce
    attack = 1 - np.exp(-t * 20)
    # Fondamentale + 2ème harmonique
    body = np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(2 * np.pi * freq * 2 * t)
    release = np.exp(-t * 0.8)
    env = attack * body * release
    return norm(env * velocity)

def rhodes_note(freq, duration, velocity=0.5, t=None):
    """Rhodes/piano électrique : son doux, cloche"""
    if t is None:
        t = t_axis(duration)
    attack = np.exp(-t * 25)
    body = np.zeros_like(t)
    for h, amp in [(1, 1.0), (2, 0.4), (3, 0.2), (4, 0.1)]:
        body += amp * np.sin(2 * np.pi * freq * h * t)
    # Modulation légère type trémolo
    tremolo = 1 + 0.1 * np.sin(2 * np.pi * 5 * t)
    release = np.exp(-t * 1.0)
    env = attack * body * release * tremolo
    return norm(env * velocity)

def pad_chord(freqs, duration, velocity=0.3, t=None):
    """Pad d'accords : attaque très lente, sostenuto"""
    if t is None:
        t = t_axis(duration)
    attack = 1 - np.exp(-t * 2)
    body = np.zeros_like(t)
    for f in freqs:
        body += np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 2 * t)
    release = np.exp(-t * 0.3)
    env = attack * body * release
    return norm(env * velocity)

def brush_sweep(duration, t=None):
    """Balayage brosse sur caisse claire / charleston"""
    if t is None:
        t = t_axis(duration)
    # Bruit filtré avec modulation
    noise = np.random.normal(0, 1, len(t))
    noise = bandpass(noise, 2000, 8000)
    env = 0.5 + 0.5 * np.sin(2 * np.pi * 2 * t)  # pattern 2Hz
    return norm(noise * env * np.exp(-t * 0.5))

def soft_kick(duration, t=None):
    """Grosse caisse douce (jazz)"""
    if t is None:
        t = t_axis(duration)
    freq = 60 * np.exp(-t * 15)  # pitch drop
    phase = 2 * np.pi * np.cumsum(freq) / SR
    y = np.sin(phase) * np.exp(-t * 8)
    return norm(y)

def shaker(duration, t=None):
    """Shaker / œuf"""
    if t is None:
        t = t_axis(duration)
    clicks = np.zeros_like(t)
    for i in range(int(duration * 8)):  # 8Hz
        ti = i / 8
        idx = int(ti * SR)
        if idx < len(t):
            clicks[idx:idx+int(0.01*SR)] += np.exp(-np.arange(int(0.01*SR)) * 200)
    noise = bandpass(np.random.normal(0, 0.5, len(t)), 4000, 12000)
    return norm((clicks + noise * 0.3) * np.exp(-t * 0.2))

# ============================================================
# GÉNÉRATION DES 7 BOUCLES
# ============================================================

out_dir = 'public/audio/music/'
os.makedirs(out_dir, exist_ok=True)

# ---- 1. MENU (90s) - Accueillante, nostalgique ----
# Piano solo + pad doux, tempo 76 BPM
print("Génération: menu...")
duration = 90
t = t_axis(duration)
bpm = 76
beat_dur = 60 / bpm
bars = int(duration / (beat_dur * 4))

# Progression: I - vi - IV - V (do - la - fa - sol)
roots = [60, 57, 53, 55]  # MIDI
chord_types = ['maj', 'min', 'maj', 'maj']

y = np.zeros(len(t))
rng = np.random.default_rng(100)

for bar in range(bars):
    root = roots[bar % 4]
    chord = chord_types[bar % 4]
    bar_start = int(bar * beat_dur * 4 * SR)
    bar_samples = int(beat_dur * 4 * SR)
    bar_t = t_axis(beat_dur * 4)

    # Accord
    if chord == 'maj':
        freqs = [mtof(root), mtof(root + 4), mtof(root + 7)]
    else:
        freqs = [mtof(root), mtof(root + 3), mtof(root + 7)]

    # Pad d'accord (tout le temps)
    pad = pad_chord(freqs, beat_dur * 4, 0.15, bar_t)
    y[bar_start:bar_start+bar_samples] += pad[:bar_samples]

    # Piano: notes sur temps 1 et 3
    for beat in [0, 2]:
        note_start = bar_start + int(beat * beat_dur * SR)
        note_t = t_axis(beat_dur * 1.5)
        note = piano_note(freqs[0], beat_dur * 1.5, 0.4, note_t)
        end = min(note_start + len(note), len(y))
        y[note_start:end] += note[:end-note_start]

        # Note d'accord sur temps 2.5
        if beat == 2:
            chord_start = bar_start + int(2.5 * beat_dur * SR)
            chord_note = piano_note(freqs[1], beat_dur, 0.3, t_axis(beat_dur))
            end = min(chord_start + len(chord_note), len(y))
            y[chord_start:end] += chord_note[:end-chord_start]

y = make_seamless(y, 2.0)
write_wav(os.path.join(out_dir, 'menu.wav'), norm(fade(y, 100, 500)))

# ---- 2. MORNING (120s) - Fraîche, optimiste ----
# Guitare fingerpicking + piano léger, tempo 88 BPM
print("Génération: morning...")
duration = 120
t = t_axis(duration)
bpm = 88
beat_dur = 60 / bpm
bars = int(duration / (beat_dur * 4))

roots = [60, 55, 57, 53]  # C - G - A - F
y = np.zeros(len(t))
rng = np.random.default_rng(200)

for bar in range(bars):
    root = roots[bar % 4]
    bar_start = int(bar * beat_dur * 4 * SR)
    bar_samples = int(beat_dur * 4 * SR)
    bar_t = t_axis(beat_dur * 4)

    freqs = [mtof(root), mtof(root + 4), mtof(root + 7), mtof(root + 11)]  # maj7

    # Pad doux
    pad = pad_chord(freqs, beat_dur * 4, 0.1, bar_t)
    y[bar_start:bar_start+bar_samples] += pad[:bar_samples]

    # Guitare fingerpicking: pattern 16th notes
    for i in range(16):
        if i % 4 == 0:  # temps forts: basse
            note_start = bar_start + int(i * beat_dur * SR / 4)
            note = guitar_note(freqs[0], beat_dur / 2, 0.5, t_axis(beat_dur / 2))
            end = min(note_start + len(note), len(y))
            y[note_start:end] += note[:end-note_start]
        elif i % 2 == 0:  # temps moyens: accords
            note_start = bar_start + int(i * beat_dur * SR / 4)
            for f in freqs[1:]:
                note = guitar_note(f, beat_dur / 3, 0.2, t_axis(beat_dur / 3))
                end = min(note_start + len(note), len(y))
                y[note_start:end] += note[:end-note_start]

    # Piano léger sur temps 1 et 3
    for beat in [0, 2]:
        note_start = bar_start + int(beat * beat_dur * SR)
        note = piano_note(freqs[2], beat_dur, 0.25, t_axis(beat_dur))
        end = min(note_start + len(note), len(y))
        y[note_start:end] += note[:end-note_start]

y = make_seamless(y, 2.0)
write_wav(os.path.join(out_dir, 'morning.wav'), norm(fade(y, 100, 500)))

# ---- 3. SERVICE_NORMAL (180s) - Chaleureuse, rythmée ----
# Piano jazz + contrebasse + brushes, tempo 92 BPM
print("Génération: service_normal...")
duration = 180
t = t_axis(duration)
bpm = 92
beat_dur = 60 / bpm
bars = int(duration / (beat_dur * 4))

roots = [60, 57, 53, 55]  # C - A - F - G
y = np.zeros(len(t))
rng = np.random.default_rng(300)

for bar in range(bars):
    root = roots[bar % 4]
    bar_start = int(bar * beat_dur * 4 * SR)
    bar_samples = int(beat_dur * 4 * SR)
    bar_t = t_axis(beat_dur * 4)

    # Accords avec 7th
    freqs = [mtof(root), mtof(root + 3), mtof(root + 7), mtof(root + 10)]  # min7

    # Pad
    pad = pad_chord(freqs, beat_dur * 4, 0.12, bar_t)
    y[bar_start:bar_start+bar_samples] += pad[:bar_samples]

    # Contrebasse: walking bass (noires)
    for beat in range(4):
        bass_start = bar_start + int(beat * beat_dur * SR)
        bass_freq = freqs[beat % 4]
        note = bass_note(bass_freq, beat_dur * 0.9, 0.6, t_axis(beat_dur * 0.9))
        end = min(bass_start + len(note), len(y))
        y[bass_start:end] += note[:end-bass_start]

    # Piano: comping sur temps 2 et 4 (syncopé)
    for beat in [1, 3]:
        note_start = bar_start + int(beat * beat_dur * SR)
        note = piano_note(freqs[1], beat_dur * 0.7, 0.35, t_axis(beat_dur * 0.7))
        end = min(note_start + len(note), len(y))
        y[note_start:end] += note[:end-note_start]

    # Brushes: temps 2 et 4
    for beat in [1, 3]:
        brush_start = bar_start + int(beat * beat_dur * SR)
        brush = brush_sweep(beat_dur * 0.5, t_axis(beat_dur * 0.5))
        end = min(brush_start + len(brush), len(y))
        y[brush_start:end] += brush[:end-brush_start] * 0.4

    # Kick doux: temps 1 et 3
    for beat in [0, 2]:
        kick_start = bar_start + int(beat * beat_dur * SR)
        kick = soft_kick(beat_dur * 0.5, t_axis(beat_dur * 0.5))
        end = min(kick_start + len(kick), len(y))
        y[kick_start:end] += kick[:end-kick_start] * 0.5

y = make_seamless(y, 2.0)
write_wav(os.path.join(out_dir, 'service_normal.wav'), norm(fade(y, 100, 500)))

# ---- 4. SERVICE_INTENSE (120s) - Énergique, dense ----
# + percussions légères + mélodie plus active, tempo 108 BPM
print("Génération: service_intense...")
duration = 120
t = t_axis(duration)
bpm = 108
beat_dur = 60 / bpm
bars = int(duration / (beat_dur * 4))

roots = [62, 59, 55, 57]  # D - B - F - G
y = np.zeros(len(t))
rng = np.random.default_rng(400)

for bar in range(bars):
    root = roots[bar % 4]
    bar_start = int(bar * beat_dur * 4 * SR)
    bar_samples = int(beat_dur * 4 * SR)
    bar_t = t_axis(beat_dur * 4)

    freqs = [mtof(root), mtof(root + 4), mtof(root + 7), mtof(root + 11)]  # maj7

    # Pad plus présent
    pad = pad_chord(freqs, beat_dur * 4, 0.15, bar_t)
    y[bar_start:bar_start+bar_samples] += pad[:bar_samples]

    # Contrebasse: walking plus rapide
    for beat in range(4):
        bass_start = bar_start + int(beat * beat_dur * SR)
        bass_freq = freqs[beat % 4]
        note = bass_note(bass_freq, beat_dur * 0.85, 0.7, t_axis(beat_dur * 0.85))
        end = min(bass_start + len(note), len(y))
        y[bass_start:end] += note[:end-bass_start]

    # Piano: plus actif (temps 1, 2.5, 3.5)
    for beat in [0, 1, 2, 3]:
        if beat in [0, 2] or rng.random() < 0.5:
            note_start = bar_start + int(beat * beat_dur * SR)
            note = piano_note(freqs[beat % 4], beat_dur * 0.6, 0.4, t_axis(beat_dur * 0.6))
            end = min(note_start + len(note), len(y))
            y[note_start:end] += note[:end-note_start]

    # Brushes: tous les temps
    for beat in range(4):
        brush_start = bar_start + int(beat * beat_dur * SR)
        brush = brush_sweep(beat_dur * 0.4, t_axis(beat_dur * 0.4))
        end = min(brush_start + len(brush), len(y))
        y[brush_start:end] += brush[:end-brush_start] * 0.5

    # Kick: temps 1 et 3
    for beat in [0, 2]:
        kick_start = bar_start + int(beat * beat_dur * SR)
        kick = soft_kick(beat_dur * 0.4, t_axis(beat_dur * 0.4))
        end = min(kick_start + len(kick), len(y))
        y[kick_start:end] += kick[:end-kick_start] * 0.6

    # Shaker: 8th notes
    for i in range(8):
        shaker_start = bar_start + int(i * beat_dur * SR / 2)
        shak = shaker(beat_dur / 2, t_axis(beat_dur / 2))
        end = min(shaker_start + len(shak), len(y))
        y[shaker_start:end] += shak[:end-shaker_start] * 0.3

y = make_seamless(y, 2.0)
write_wav(os.path.join(out_dir, 'service_intense.wav'), norm(fade(y, 100, 500)))

# ---- 5. AFTERNOON (120s) - Apaisée, légère ----
# Piano solo + pads, tempo 76 BPM
print("Génération: afternoon...")
duration = 120
t = t_axis(duration)
bpm = 76
beat_dur = 60 / bpm
bars = int(duration / (beat_dur * 4))

roots = [57, 53, 60, 55]  # A - F - C - G
y = np.zeros(len(t))
rng = np.random.default_rng(500)

for bar in range(bars):
    root = roots[bar % 4]
    bar_start = int(bar * beat_dur * 4 * SR)
    bar_samples = int(beat_dur * 4 * SR)
    bar_t = t_axis(beat_dur * 4)

    freqs = [mtof(root), mtof(root + 3), mtof(root + 7), mtof(root + 10)]  # min7

    # Pad lent
    pad = pad_chord(freqs, beat_dur * 4, 0.18, bar_t)
    y[bar_start:bar_start+bar_samples] += pad[:bar_samples]

    # Piano: mélodie épurée (temps 1, puis 3)
    for beat in [0, 2]:
        note_start = bar_start + int(beat * beat_dur * SR)
        note = piano_note(freqs[2], beat_dur * 1.5, 0.35, t_axis(beat_dur * 1.5))
        end = min(note_start + len(note), len(y))
        y[note_start:end] += note[:end-note_start]

    # Rhodes discret sur temps 2.5
    rhodes_start = bar_start + int(2.5 * beat_dur * SR)
    rhodes = rhodes_note(freqs[1], beat_dur * 0.8, 0.2, t_axis(beat_dur * 0.8))
    end = min(rhodes_start + len(rhodes), len(y))
    y[rhodes_start:end] += rhodes[:end-rhodes_start]

    # Brush très léger temps 2 et 4
    for beat in [1, 3]:
        brush_start = bar_start + int(beat * beat_dur * SR)
        brush = brush_sweep(beat_dur * 0.6, t_axis(beat_dur * 0.6))
        end = min(brush_start + len(brush), len(y))
        y[brush_start:end] += brush[:end-brush_start] * 0.25

y = make_seamless(y, 2.0)
write_wav(os.path.join(out_dir, 'afternoon.wav'), norm(fade(y, 100, 500)))

# ---- 6. CLOSING (90s) - Tendre, finale ----
# Piano + cordes, ralentit, tempo 68 BPM
print("Génération: closing...")
duration = 90
t = t_axis(duration)
bpm = 68
beat_dur = 60 / bpm
bars = int(duration / (beat_dur * 4))

roots = [60, 55, 57, 53]  # C - G - A - F
y = np.zeros(len(t))
rng = np.random.default_rng(600)

for bar in range(bars):
    root = roots[bar % 4]
    bar_start = int(bar * beat_dur * 4 * SR)
    bar_samples = int(beat_dur * 4 * SR)
    bar_t = t_axis(beat_dur * 4)

    freqs = [mtof(root), mtof(root + 4), mtof(root + 7), mtof(root + 9)]  # add9

    # Pad final (plus fort vers la fin)
    prog = bar / bars
    pad = pad_chord(freqs, beat_dur * 4, 0.2 * (0.5 + prog * 0.5), bar_t)
    y[bar_start:bar_start+bar_samples] += pad[:bar_samples]

    # Piano: arpèges descendants
    for i, f in enumerate([freqs[2], freqs[1], freqs[0], freqs[3]]):
        note_start = bar_start + int(i * beat_dur * SR)
        note = piano_note(f, beat_dur * 1.2, 0.3, t_axis(beat_dur * 1.2))
        end = min(note_start + len(note), len(y))
        y[note_start:end] += note[:end-note_start]

    # Cordes (simulées par pad lent) sur temps 1 et 3
    for beat in [0, 2]:
        note_start = bar_start + int(beat * beat_dur * SR)
        note = pad_chord([f/2 for f in freqs], beat_dur * 2, 0.15 * (1 + prog), t_axis(beat_dur * 2))
        end = min(note_start + len(note), len(y))
        y[note_start:end] += note[:end-note_start]

y = make_seamless(y, 3.0)
write_wav(os.path.join(out_dir, 'closing.wav'), norm(fade(y, 100, 1000)))

# ---- 7. FINALE (180s) - Émotionnelle, thème complet ----
# Thème principal avec tous les instruments, tempo 104 BPM
print("Génération: finale...")
duration = 180
t = t_axis(duration)
bpm = 104
beat_dur = 60 / bpm
bars = int(duration / (beat_dur * 4))

# Structure AABA sur 16 mesures
section_roots = {
    'A': [60, 57, 53, 55],      # C - A - F - G
    'B': [57, 60, 55, 53],      # A - C - G - F
}
y = np.zeros(len(t))
rng = np.random.default_rng(700)

for bar in range(bars):
    # Structure: A A B A (4 mesures chacune) = 16 mesures
    section_idx = (bar // 4) % 4
    if section_idx < 3:
        root = section_roots['A'][bar % 4]
    else:
        root = section_roots['B'][bar % 4]

    bar_start = int(bar * beat_dur * 4 * SR)
    bar_samples = int(beat_dur * 4 * SR)
    bar_t = t_axis(beat_dur * 4)

    freqs = [mtof(root), mtof(root + 4), mtof(root + 7), mtof(root + 11)]

    # Pad riche
    pad = pad_chord(freqs, beat_dur * 4, 0.2, bar_t)
    y[bar_start:bar_start+bar_samples] += pad[:bar_samples]

    # Piano thème principal
    for beat in [0, 2]:
        note_start = bar_start + int(beat * beat_dur * SR)
        note = piano_note(freqs[0], beat_dur * 1.5, 0.5, t_axis(beat_dur * 1.5))
        end = min(note_start + len(note), len(y))
        y[note_start:end] += note[:end-note_start]

    # Contrebasse walking
    for beat in range(4):
        bass_start = bar_start + int(beat * beat_dur * SR)
        bass_freq = freqs[beat % 4]
        note = bass_note(bass_freq, beat_dur * 0.9, 0.6, t_axis(beat_dur * 0.9))
        end = min(bass_start + len(note), len(y))
        y[bass_start:end] += note[:end-bass_start]

    # Rhodes section B
    if section_idx >= 3:
        for beat in [1, 3]:
            rhodes_start = bar_start + int(beat * beat_dur * SR)
            note = rhodes_note(freqs[2], beat_dur * 0.7, 0.3, t_axis(beat_dur * 0.7))
            end = min(rhodes_start + len(note), len(y))
            y[rhodes_start:end] += note[:end-rhodes_start]

    # Batterie complète (kick + brush + shaker)
    for beat in [0, 2]:
        kick_start = bar_start + int(beat * beat_dur * SR)
        kick = soft_kick(beat_dur * 0.5, t_axis(beat_dur * 0.5))
        end = min(kick_start + len(kick), len(y))
        y[kick_start:end] += kick[:end-kick_start] * 0.5

    for beat in [1, 3]:
        brush_start = bar_start + int(beat * beat_dur * SR)
        brush = brush_sweep(beat_dur * 0.5, t_axis(beat_dur * 0.5))
        end = min(brush_start + len(brush), len(y))
        y[brush_start:end] += brush[:end-brush_start] * 0.4

    for i in range(8):
        shaker_start = bar_start + int(i * beat_dur * SR / 2)
        shak = shaker(beat_dur / 2, t_axis(beat_dur / 2))
        end = min(shaker_start + len(shak), len(y))
        y[shaker_start:end] += shak[:end-shaker_start] * 0.25

y = make_seamless(y, 3.0)
write_wav(os.path.join(out_dir, 'finale.wav'), norm(fade(y, 100, 1000)))

print('Toutes les musiques générées !')