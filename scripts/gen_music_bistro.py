#!/usr/bin/env python3
# Indentation par TABULATIONS : l'outil d'écriture utilisé pendant le développement abîmait les indentations en espaces.
"""
Musique de Pixel Bistro, v2 (phase 2 / lot 16) : remplace scripts/gen_music.py (orgue de sinus figés, mono, sans
réverbération ni swing, chaque note normalisée seule ; jugé « pas du tout adapté » par le joueur).

Direction : petit bistro français chaleureux. Valse musette (accordéon), swing manouche (guitare en « pompe »,
contrebasse qui marche, balais), bossa et ballade au piano électrique, célesta pour les moments doux.

Instruments (synthèse, aucun échantillon externe) :
- accordéon musette : 3 anches (juste, +9 et -9 cents), onde riche, souffle, attaque et relâche du soufflet ;
- guitare et contrebasse : corde pincée Karplus-Strong (blocs vectorisés), excitation filtrée selon le toucher ;
- piano électrique : FM 1:1 à indice décroissant + lame (tine) aiguë ;
- célesta : partiels de cloche à décroissance rapide ;
- balais, ride, grosse caisse feutrée : bruits filtrés et partiels inharmoniques.
Mixage : panoramique stéréo, réverbération de salle (réponse impulsionnelle synthétique), filtre doux, niveau RMS
aligné sur les anciennes pistes (-19 dBFS), crête limitée à -1 dBFS.
Boucles parfaites : la queue (notes tenues, réverbération) qui dépasse la fin est ajoutée au début.

Usage : python scripts/gen_music_bistro.py [nom ...]   (sans argument : toutes les pistes + docs/MUSIC.md)
Sortie : public/audio/music/<nom>.ogg (Vorbis, stéréo 44,1 kHz).
"""
import os
import sys
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt, lfilter, fftconvolve

SR = 44100
OUT = "public/audio/music"
TARGET_RMS_DB = -19.0
PEAK_DB = -1.0


def mtof(m):
	return 440.0 * 2.0 ** ((m - 69) / 12.0)


def tax(dur):
	return np.arange(int(SR * dur)) / SR


def onepole_lp(x, a):
	"""Passe-bas à un pôle (a proche de 1 = plus sombre)."""
	return lfilter([1 - a], [1, -a], x)


def release_env(n, rel):
	env = np.ones(n)
	r = min(n, int(SR * rel))
	if r > 0:
		env[-r:] *= np.linspace(1, 0, r) ** 2
	return env


# ------------------------------------------------------------------ instruments

def ks_string(freq, dur, rng, bright=0.5, t60=2.0, pick=0.0):
	"""Corde pincée (Karplus-Strong). bright 0..1 : toucher ; t60 : décroissance ; pick : position du pincement."""
	n = int(SR * dur)
	p0 = SR / freq
	N = int(p0)
	w = p0 - N
	if N < 2:
		return np.zeros(n)
	exc = rng.uniform(-1, 1, N + 1)
	exc = onepole_lp(exc, 0.9 - 0.8 * bright)
	if pick > 0:
		k = max(1, int(pick * N))
		exc[k:] = exc[k:] - exc[:-k]
	exc -= exc.mean()
	damp = 0.001 ** (1.0 / (freq * t60))
	buf = np.zeros(n + N + 2)
	buf[:N + 1] = exc
	i = N + 1
	while i < len(buf):
		j = min(i + N, len(buf))
		buf[i:j] = damp * ((1 - w) * buf[i - N:j - N] + w * buf[i - N - 1:j - N - 1])
		i = j
	y = buf[:n]
	return y / (np.max(np.abs(y)) + 1e-9) * release_env(n, 0.05)


def guitar(freq, dur, vel, rng, mute=False):
	y = ks_string(freq, dur, rng, bright=0.35 + 0.4 * vel, t60=0.35 if mute else 2.2, pick=0.18)
	if mute:
		t = tax(dur)[:len(y)]
		y = y * np.exp(-t * 9)
	return y * vel


def upright_bass(freq, dur, vel, rng):
	n = int(SR * dur)
	y = ks_string(freq, dur + 0.15, rng, bright=0.18, t60=1.1, pick=0.3)[:n]
	t = tax(dur)[:len(y)]
	body = np.sin(2 * np.pi * freq * t) * np.exp(-t * 2.2) * (1 - np.exp(-t * 120))
	thump = rng.uniform(-1, 1, len(y)) * np.exp(-t * 70) * 0.25
	y = 0.6 * y + 0.7 * body + thump
	return y * vel * release_env(len(y), 0.06)


def epiano(freq, dur, vel, rng=None):
	t = tax(dur + 0.25)
	idx = (0.6 + 1.8 * vel) * np.exp(-t * (2.5 + freq / 600))
	car = np.sin(2 * np.pi * freq * t + idx * np.sin(2 * np.pi * freq * t))
	tine = 0.12 * vel * np.sin(2 * np.pi * freq * 7.02 * t) * np.exp(-t * 14)
	env = (1 - np.exp(-t * 500)) * np.exp(-t * (0.7 + freq / 1100))
	hold = min(int(SR * dur), len(t) - 1)
	off = np.ones(len(t))
	off[hold:] = np.exp(-(t[hold:] - t[hold]) * 14)
	return (car + tine) * env * off * vel


def accordion(freq, dur, vel, rng=None):
	"""Musette : 3 anches désaccordées, harmoniques en 1/h, souffle, attaque et relâche du soufflet."""
	t = tax(dur + 0.12)
	y = np.zeros(len(t))
	for det, g in ((0.0, 1.0), (9.0, 0.75), (-9.0, 0.75)):
		f = freq * 2 ** (det / 1200)
		ph = np.random.default_rng(int(f * 10)).uniform(0, 2 * np.pi)
		for h in range(1, 12):
			if f * h > 9000:
				break
			amp = g / h ** 1.35 * (0.6 if h % 2 == 0 else 1.0)
			y += amp * np.sin(2 * np.pi * f * h * t + ph * h)
	hold = min(int(SR * dur), len(t) - 1)
	env = 1 - np.exp(-t * 28)
	env *= 1 + 0.04 * np.sin(2 * np.pi * 0.9 * t)
	env[hold:] *= np.exp(-(t[hold:] - t[hold]) * 30)
	breath = np.random.default_rng(int(freq)).uniform(-1, 1, len(t)) * 0.015
	return (y / 4.0 + breath) * env * vel


def celesta(freq, dur, vel, rng=None):
	t = tax(max(dur, 0.9) + 0.3)
	y = np.sin(2 * np.pi * freq * t) * np.exp(-t * 2.8)
	y += 0.35 * np.sin(2 * np.pi * freq * 2.0 * t) * np.exp(-t * 5)
	y += 0.18 * np.sin(2 * np.pi * freq * 4.07 * t) * np.exp(-t * 9)
	return y * (1 - np.exp(-t * 800)) * vel


def brush(dur, vel, rng, kind="swish"):
	t = tax(dur)
	n = rng.uniform(-1, 1, len(t))
	if kind == "swish":
		sos = butter(2, [700, 4200], btype="bandpass", fs=SR, output="sos")
		env = (1 - np.exp(-t * 60)) * np.exp(-t * 9)
	else:
		sos = butter(2, [1200, 5500], btype="bandpass", fs=SR, output="sos")
		env = np.exp(-t * 35)
	return sosfilt(sos, n) * env * vel


def ride(dur, vel, rng):
	t = tax(dur)
	y = np.zeros(len(t))
	for f in (3120, 4420, 5310, 6870, 8130):
		y += np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) / 5
	n = sosfilt(butter(2, 6000, btype="highpass", fs=SR, output="sos"), rng.uniform(-1, 1, len(t)))
	return (0.6 * y + 0.4 * n) * np.exp(-t * 7) * vel


def kick(dur, vel, rng):
	t = tax(dur)
	f = 48 + 40 * np.exp(-t * 30)
	return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9) * vel


INSTR = {"gtr": guitar, "bass": upright_bass, "ep": epiano, "acc": accordion, "cel": celesta}

# ------------------------------------------------------------------ harmonie

QUAL = {
	"maj6": [0, 4, 7, 9], "maj7": [0, 4, 7, 11], "m7": [0, 3, 7, 10], "7": [0, 4, 7, 10], "m6": [0, 3, 7, 9],
	"dim7": [0, 3, 6, 9], "maj": [0, 4, 7],
}
DEG = {
	"I": (0, "maj6"), "Imaj7": (0, "maj7"), "I7": (0, "7"), "ii7": (2, "m7"), "II7": (2, "7"), "iii7": (4, "m7"),
	"IV": (5, "maj7"), "iv6": (5, "m6"), "#iv": (6, "dim7"), "V7": (7, "7"), "vi7": (9, "m7"), "VI7": (9, "7"),
}
MAJOR = [0, 2, 4, 5, 7, 9, 11]


def chord_pcs(key, sym):
	off, q = DEG[sym]
	return [(key + off + i) % 12 for i in QUAL[q]], (key + off) % 12


def voicing(pcs, prev, lo=52, hi=67):
	"""Accord serré dans [lo, hi + 4], le plus proche du précédent (conduite des voix)."""
	best, bd = None, 1e9
	for base in range(lo, hi + 1):
		notes = sorted(base + ((pc - base) % 12) for pc in pcs)
		if notes[-1] > hi + 4:
			continue
		if prev:
			d = sum(abs(a - b) for a, b in zip(notes, prev))
		else:
			d = abs(np.mean(notes) - (lo + hi) / 2)
		if d < bd:
			best, bd = notes, d
	return best or sorted(60 + pc for pc in pcs)


def nearest(target, pcs, lo, hi):
	cands = [m for m in range(lo, hi + 1) if m % 12 in pcs]
	return min(cands, key=lambda m: (abs(m - target), m))


# ------------------------------------------------------------------ composition

class Song:
	def __init__(self, name, bpm, meter, key, swing, seed):
		self.name = name
		self.bpm = bpm
		self.meter = meter
		self.key = key
		self.swing = swing
		self.rng = np.random.default_rng(seed)
		self.ev = []

	def add(self, ins, midi, beat, dur, vel, pan=0.0):
		self.ev.append((ins, midi, beat, dur, vel, pan))

	def t_of(self, beat):
		"""Temps (s) d'un temps musical, avec swing sur les croches."""
		b = np.floor(beat)
		f = beat - b
		r = self.swing
		f2 = f / 0.5 * r if f < 0.5 else r + (f - 0.5) / 0.5 * (1 - r)
		return (b + f2) * 60.0 / self.bpm


def bars_of(form):
	out = []
	for sec in form:
		out += sec
	return out


def bass_note(pc):
	return nearest(40, [pc], 33, 47)


def comp_waltz(s, bars, vel=0.5):
	"""Valse : basse sur le 1 (fondamentale, puis quinte une mesure sur deux), accords étouffés sur 2 et 3."""
	prev = None
	for i, sym in enumerate(bars):
		b0 = i * 3
		pcs, root = chord_pcs(s.key, sym)
		v = voicing(pcs, prev, 55, 67)
		prev = v
		s.add("bass", bass_note(root if i % 2 == 0 else pcs[2]), b0, 1.0, 0.8, 0.0)
		for beat in (1, 2):
			for k, m in enumerate(v):
				s.add("gtr_m", m, b0 + beat + k * 0.012, 0.5, vel * (0.9 if beat == 1 else 0.75), -0.35)


def comp_pompe(s, bars, vel=0.5):
	"""Pompe manouche : 4 coups par mesure, 2 et 4 accentués et plus courts."""
	prev = None
	for i, sym in enumerate(bars):
		b0 = i * 4
		pcs, root = chord_pcs(s.key, sym)
		v = voicing(pcs, prev, 52, 64)
		prev = v
		for beat in range(4):
			acc = beat in (1, 3)
			for k, m in enumerate(v):
				s.add("gtr_m", m, b0 + beat + k * 0.01, 0.3 if acc else 0.45, vel * (1.0 if acc else 0.7), -0.4)


def walking_bass(s, bars, vel=0.8):
	"""Contrebasse qui marche : fondamentale, notes de l'accord, approche chromatique de l'accord suivant."""
	syms = bars + bars[:1]
	for i, sym in enumerate(bars):
		pcs, root = chord_pcs(s.key, sym)
		_, nroot = chord_pcs(s.key, syms[i + 1])
		r = bass_note(root)
		nxt = bass_note(nroot)
		third = nearest(r + 4, [pcs[1]], 33, 52)
		fifth = nearest(r + 7, [pcs[2]], 33, 52)
		two = third if s.rng.random() < 0.5 else fifth
		three = fifth if two == third else third
		four = nxt + (1 if s.rng.random() < 0.5 else -1)
		for beat, m in enumerate([r, two, three, four]):
			s.add("bass", m, i * 4 + beat, 0.95, vel * (1.0 if beat == 0 else 0.85), 0.05)


def two_feel_bass(s, bars, vel=0.8, meter=4):
	for i, sym in enumerate(bars):
		pcs, root = chord_pcs(s.key, sym)
		r = bass_note(root)
		s.add("bass", r, i * meter, meter / 2 - 0.1, vel, 0.05)
		s.add("bass", nearest(r + 7, [pcs[2]], 33, 52), i * meter + meter / 2, meter / 2 - 0.1, vel * 0.85, 0.05)


def ep_chords(s, bars, pattern, vel=0.4, lo=53, hi=65, meter=4):
	prev = None
	for i, sym in enumerate(bars):
		pcs, _ = chord_pcs(s.key, sym)
		v = voicing(pcs, prev, lo, hi)
		prev = v
		for (b, d) in pattern:
			for k, m in enumerate(v):
				s.add("ep", m, i * meter + b + k * 0.006, d, vel * (0.95 + 0.1 * s.rng.random()), 0.25 - 0.15 * k)


def drums(s, nbars, style, vel=0.5):
	m = s.meter
	for i in range(nbars):
		b0 = i * m
		if style == "brush":
			for beat in range(m):
				s.add("swish", None, b0 + beat, 0.5, vel * (0.9 if beat % 2 else 0.6), 0.2)
				if beat % 2 == 1:
					s.add("tap", None, b0 + beat + 0.5, 0.2, vel * 0.35, 0.3)
		elif style == "ride":
			for beat in range(m):
				s.add("ride", None, b0 + beat, 0.8, vel * 0.5, 0.35)
				if beat % 2 == 1:
					s.add("ride", None, b0 + beat + 0.5, 0.5, vel * 0.32, 0.35)
					s.add("swish", None, b0 + beat, 0.4, vel * 0.7, 0.2)
				else:
					s.add("kick", None, b0 + beat, 0.4, vel * 0.6, 0.0)
		elif style == "waltz":
			s.add("swish", None, b0, 0.6, vel * 0.5, 0.2)
			s.add("tap", None, b0 + 1, 0.2, vel * 0.35, 0.3)
			s.add("tap", None, b0 + 2, 0.2, vel * 0.35, 0.3)


RHY4 = [
	[(0, 1), (1, 0.5), (1.5, 0.5), (2, 1.5), (3.5, 0.5)], [(0, 1.5), (1.5, 0.5), (2, 2)],
	[(0, 0.5), (0.5, 0.5), (1, 0.5), (1.5, 0.5), (2, 1), (3, 1)], [(0, 3), (3, 0.5), (3.5, 0.5)],
	[(0.5, 0.5), (1, 1), (2, 0.5), (2.5, 1.5)], [(0, 2), (2, 1), (3, 1)],
]
RHY4_BUSY = [
	[(0, 0.5), (0.5, 0.5), (1, 0.5), (1.5, 0.5), (2, 0.5), (2.5, 0.5), (3, 1)],
	[(0, 1), (1, 0.5), (1.5, 0.5), (2, 0.5), (2.5, 0.5), (3, 0.5), (3.5, 0.5)],
] + RHY4[:3]
RHY3 = [[(0, 2), (2, 1)], [(0, 1), (1, 1), (2, 1)], [(0, 3)], [(0, 1.5), (1.5, 0.5), (2, 1)], [(0, 1), (1, 2)]]


def melody(s, bars, ins, lo, hi, rhythms, vel=0.6, pan=0.15, phrase=4, density=1.0):
	"""Mélodie à motifs : la 1re phrase de chaque bloc de 2 phrases est reprise (même rythme, mêmes intervalles)
	sur les accords suivants ; temps forts sur les notes de l'accord ; fin de bloc = note longue sur l'accord."""
	m = s.meter
	scale = [(s.key + d) % 12 for d in MAJOR]
	cur = (lo + hi) // 2
	motif = []
	for i, sym in enumerate(bars):
		pcs, root = chord_pcs(s.key, sym)
		pos = i % (2 * phrase)
		if pos == 0:
			motif = []
		if pos < phrase:
			if s.rng.random() < density:
				rh = rhythms[int(s.rng.integers(len(rhythms)))]
			else:
				rh = [(0, m)]
			steps = [int(s.rng.choice([-2, -1, -1, 1, 1, 2, 3, -3])) for _ in rh]
			motif.append((rh, steps))
		else:
			rh, steps = motif[pos - phrase]
		last_bar = (i + 1) % (2 * phrase) == 0 or i == len(bars) - 1
		if last_bar:
			rh, steps = [(0, m - 0.25)], [0]
		lift = np.sin(np.pi * ((pos % phrase) + 0.5) / phrase) * 3
		centre = (lo + hi) / 2
		for (b, d), st in zip(rh, steps):
			target = cur + st + (centre + lift - cur) * 0.2
			strong = (b % 2 == 0) if m == 4 else (b == 0)
			if last_bar:
				note = nearest(int(round(target)), [root, pcs[1]], lo, hi)
			elif strong:
				note = nearest(int(round(target)), pcs, lo, hi)
			else:
				note = nearest(int(round(target)), scale, lo, hi)
			cur = note
			v = vel * (1.0 if strong else 0.85) * (0.92 + 0.16 * s.rng.random())
			s.add(ins, note, i * m + b, d * 0.95, v, pan)


# ------------------------------------------------------------------ rendu

GAIN = {"acc": 0.5, "gtr": 0.55, "gtr_m": 0.42, "bass": 0.9, "ep": 0.32, "cel": 0.35, "swish": 0.22, "tap": 0.2, "ride": 0.12, "kick": 0.45}
SEND = {"acc": 0.22, "gtr": 0.2, "gtr_m": 0.12, "bass": 0.05, "ep": 0.25, "cel": 0.35, "swish": 0.1, "tap": 0.1, "ride": 0.15, "kick": 0.02}


def synth(s, ins, midi, dsec, v):
	if ins in ("swish", "tap"):
		return brush(0.5, v, s.rng, ins)
	if ins == "ride":
		return ride(0.9, v, s.rng)
	if ins == "kick":
		return kick(0.4, v, s.rng)
	if ins == "gtr_m":
		return guitar(mtof(midi), max(dsec, 0.25), v, s.rng, mute=True)
	return INSTR[ins](mtof(midi), dsec, v, s.rng)


def reverb_ir():
	"""Salle : bruit stéréo décroissant (RT 1,5 s), assombri, prédélai 18 ms, énergie normalisée."""
	rng = np.random.default_rng(7)
	n = int(SR * 2.2)
	t = np.arange(n) / SR
	ir = rng.normal(0, 1, (n, 2)) * np.exp(-t * 6.9 / 1.5)[:, None]
	ir = sosfilt(butter(1, 3500, btype="lowpass", fs=SR, output="sos"), ir, axis=0)
	ir = np.vstack([np.zeros((int(SR * 0.018), 2)), ir])
	return ir / np.sqrt(np.sum(ir ** 2, axis=0))


def render(s, nbars):
	loop_t = nbars * s.meter * 60.0 / s.bpm
	L = int(round(loop_t * SR))
	tail = int(SR * 4.0)
	dry = np.zeros((L + tail, 2))
	send = np.zeros((L + tail, 2))
	for (ins, midi, beat, dur, vel, pan) in s.ev:
		t0 = s.t_of(beat) + s.rng.normal(0, 0.004)
		i0 = max(0, int(t0 * SR))
		v = vel * (0.95 + 0.1 * s.rng.random())
		y = synth(s, ins, midi, dur * 60.0 / s.bpm, v)
		y = y[: L + tail - i0] * GAIN.get(ins, 0.4)
		gl = np.cos((pan + 1) * np.pi / 4)
		gr = np.sin((pan + 1) * np.pi / 4)
		j = i0 + len(y)
		dry[i0:j, 0] += y * gl
		dry[i0:j, 1] += y * gr
		send[i0:j, 0] += y * gl * SEND.get(ins, 0.15)
		send[i0:j, 1] += y * gr * SEND.get(ins, 0.15)
	ir = reverb_ir()
	wet = np.stack([fftconvolve(send[:, c], ir[:, c])[: L + tail] for c in range(2)], axis=1)
	mix = dry + wet * 1.6
	out = mix[:L].copy()
	out[:tail] += mix[L:L + tail]
	# Filtres appliqués sur la boucle doublée, seconde moitié gardée : état des filtres déjà « en régime » au début
	# (sinon un petit saut à chaque tour de boucle).
	sos = np.vstack([butter(2, 35, btype="highpass", fs=SR, output="sos"), butter(2, 7000, btype="lowpass", fs=SR, output="sos")])
	out = sosfilt(sos, np.vstack([out, out]), axis=0)[L:]
	rms = np.sqrt(np.mean(out ** 2))
	out *= 10 ** (TARGET_RMS_DB / 20) / (rms + 1e-12)
	peak = 10 ** (PEAK_DB / 20)
	knee = peak * 0.8
	a = np.abs(out)
	out = np.where(a > knee, np.sign(out) * (knee + (peak - knee) * np.tanh((a - knee) / (peak - knee))), out)
	return out


# ------------------------------------------------------------------ pistes

A_WALTZ = ["I", "I", "V7", "V7", "V7", "V7", "I", "I"]
B_WALTZ = ["IV", "IV", "I", "VI7", "ii7", "V7", "I", "I"]
A_SWING = ["I", "vi7", "ii7", "V7", "I", "VI7", "ii7", "V7"]
B_SWING = ["iii7", "VI7", "ii7", "V7", "I", "I7", "IV", "iv6"]
A_SWING_END = ["I", "vi7", "ii7", "V7", "ii7", "V7", "I", "I"]
A_BOSSA = ["Imaj7", "Imaj7", "ii7", "V7", "iii7", "VI7", "ii7", "V7"]
B_BOSSA = ["IV", "iv6", "iii7", "VI7", "ii7", "V7", "Imaj7", "Imaj7"]
RECAP = ["Imaj7", "IV", "iii7", "vi7", "ii7", "V7", "Imaj7", "Imaj7"]

STYLE = {
	"menu": "valse musette (accordéon, guitare, contrebasse, balais)",
	"morning": "bossa douce (piano électrique, guitare, balais)",
	"service_normal": "swing manouche (pompe, contrebasse, accordéon, balais)",
	"service_intense": "swing manouche rapide (ride, mélodie dense)",
	"afternoon": "valse jazz (piano électrique)",
	"closing": "ballade du soir (piano électrique, célesta), aussi la soirée en ville",
	"recap": "bilan de journée (piano électrique, célesta)",
	"finale": "grande valse (accordéon, célesta)",
}


def song(name):
	if name == "menu":
		s = Song(name, 112, 3, 0, 0.5, 11)
		bars = bars_of([A_WALTZ, B_WALTZ, A_WALTZ, B_WALTZ])
		comp_waltz(s, bars, 0.45)
		melody(s, bars, "acc", 69, 86, RHY3, 0.55, 0.15)
		drums(s, len(bars), "waltz", 0.35)
	elif name == "morning":
		s = Song(name, 92, 4, 5, 0.5, 12)
		bars = bars_of([A_BOSSA, B_BOSSA, A_BOSSA, B_BOSSA])
		ep_chords(s, bars, [(0, 1.4), (1.5, 0.9), (3, 0.9)], 0.38)
		two_feel_bass(s, bars, 0.75)
		melody(s, bars, "gtr", 64, 81, RHY4, 0.7, 0.2, density=0.8)
		drums(s, len(bars), "brush", 0.35)
	elif name == "service_normal":
		s = Song(name, 132, 4, 7, 0.62, 13)
		bars = bars_of([A_SWING, A_SWING, B_SWING, A_SWING_END])
		comp_pompe(s, bars, 0.5)
		walking_bass(s, bars, 0.8)
		melody(s, bars, "acc", 67, 84, RHY4, 0.5, 0.15)
		drums(s, len(bars), "brush", 0.45)
	elif name == "service_intense":
		s = Song(name, 152, 4, 7, 0.6, 14)
		bars = bars_of([A_SWING, B_SWING, A_SWING, A_SWING_END])
		comp_pompe(s, bars, 0.55)
		walking_bass(s, bars, 0.85)
		melody(s, bars, "acc", 67, 86, RHY4_BUSY, 0.52, 0.15)
		drums(s, len(bars), "ride", 0.5)
	elif name == "afternoon":
		s = Song(name, 126, 3, 3, 0.58, 15)
		bars = bars_of([A_BOSSA, B_BOSSA, A_BOSSA, B_BOSSA])
		ep_chords(s, bars, [(1, 0.8), (2, 0.8)], 0.36, meter=3)
		two_feel_bass(s, bars, 0.7, meter=3)
		melody(s, bars, "ep", 67, 84, RHY3, 0.55, -0.1)
		drums(s, len(bars), "waltz", 0.3)
	elif name == "closing":
		s = Song(name, 68, 4, 2, 0.55, 16)
		bars = bars_of([A_BOSSA, B_BOSSA])
		ep_chords(s, bars, [(0, 3.8)], 0.32)
		two_feel_bass(s, bars, 0.6)
		melody(s, bars, "cel", 74, 88, RHY4[:2] + RHY4[3:4], 0.45, 0.25, density=0.6)
	elif name == "recap":
		s = Song(name, 76, 4, 0, 0.55, 17)
		bars = bars_of([RECAP, RECAP])
		ep_chords(s, bars, [(0, 1.9), (2, 1.9)], 0.3)
		two_feel_bass(s, bars, 0.55)
		melody(s, bars, "cel", 72, 86, RHY4[:2] + RHY4[5:6], 0.4, 0.25, density=0.7)
	elif name == "finale":
		s = Song(name, 120, 3, 5, 0.5, 18)
		bars = bars_of([A_WALTZ, B_WALTZ, A_WALTZ, B_WALTZ, A_WALTZ, B_WALTZ])
		comp_waltz(s, bars, 0.5)
		melody(s, bars, "acc", 69, 86, RHY3, 0.55, 0.15)
		lead = Song(name, 120, 3, 5, 0.5, 19)
		melody(lead, bars[16:32], "cel", 81, 93, RHY3, 0.3, 0.35)
		for e in lead.ev:
			s.add(e[0], e[1], e[2] + 16 * 3, e[3], e[4], e[5])
		drums(s, len(bars), "waltz", 0.4)
	else:
		raise SystemExit("piste inconnue : " + name)
	return s, len(bars)


TRACKS = ["menu", "morning", "service_normal", "service_intense", "afternoon", "closing", "recap", "finale"]


def measure(y):
	mono = y.mean(axis=1)
	rms = 20 * np.log10(np.sqrt(np.mean(mono ** 2)) + 1e-12)
	peak = 20 * np.log10(np.max(np.abs(y)) + 1e-12)
	# Raccord : saut au point de bouclage comparé aux sauts naturels du morceau (99e centile) ; < 1 = noyé dans la musique.
	seam = abs(mono[0] - mono[-1]) / (np.percentile(np.abs(np.diff(mono)), 99) + 1e-12)
	seg = mono[: SR * 20]
	spec = np.abs(np.fft.rfft(seg))
	f = np.fft.rfftfreq(len(seg), 1 / SR)
	cent = float(np.sum(f * spec) / np.sum(spec))
	side = np.sqrt(np.mean((y[:, 0] - y[:, 1]) ** 2))
	mid = np.sqrt(np.mean((y[:, 0] + y[:, 1]) ** 2))
	return {"rms": round(rms, 1), "peak": round(peak, 1), "seam": round(float(seam), 2), "centroid": round(cent), "width": round(float(side / (mid + 1e-12)), 2)}


def main():
	names = sys.argv[1:] or TRACKS
	os.makedirs(OUT, exist_ok=True)
	rows = []
	for n in names:
		s, nb = song(n)
		y = render(s, nb)
		path = f"{OUT}/{n}.ogg"
		# Écriture par blocs d'une seconde : en un seul appel, l'encodeur Vorbis de libsndfile plante (fichier vide).
		with sf.SoundFile(path, "w", SR, 2, format="OGG", subtype="VORBIS") as fo:
			for k in range(0, len(y), SR):
				fo.write(y[k:k + SR].astype(np.float32))
		m = measure(y)
		size = os.path.getsize(path)
		rows.append((n, s, nb, len(y) / SR, size, m))
		print(f"{n:16s} {len(y) / SR:5.1f} s  {s.bpm} bpm {s.meter}/4  rms {m['rms']} dB  crête {m['peak']} dB  "
			f"raccord {m['seam']}  centre {m['centroid']} Hz  largeur {m['width']}  {size // 1024} Ko")
	if len(names) == len(TRACKS):
		with open("docs/MUSIC.md", "w", encoding="utf-8") as f:
			f.write("# Musique (lot 16)\n\nGénérée par `python scripts/gen_music_bistro.py` (synthèse, aucun échantillon externe).\n\n")
			f.write("Mesures automatiques : niveau RMS, crête, raccord de boucle (saut au point de bouclage divisé par le 99e centile "
				"des sauts entre deux échantillons du morceau : sous 1 = noyé dans la musique), centre spectral (plus bas = plus chaud), largeur "
				"stéréo (0 = mono).\n\n**Ces mesures ne disent pas si la musique est belle ni adaptée** : seule une écoute le dit.\n\n")
			f.write("| Piste | Style | Durée | Tempo | RMS | Crête | Raccord | Centre | Largeur | Taille |\n|---|---|---|---|---|---|---|---|---|---|\n")
			for n, s, nb, dur, size, m in rows:
				f.write(f"| {n} | {STYLE[n]} | {dur:.0f} s ({nb} mesures) | {s.bpm} bpm, {s.meter}/4 | {m['rms']} dB | {m['peak']} dB | {m['seam']} | {m['centroid']} Hz | {m['width']} | {size // 1024} Ko |\n")


if __name__ == "__main__":
	main()
