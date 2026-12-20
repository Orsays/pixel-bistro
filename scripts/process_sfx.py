#!/usr/bin/env python3
# Indentation par TABULATIONS (l'outil d'écriture du développement abîmait les indentations en espaces).
"""
Traitement des sons ElevenLabs (lot 20) : audio_src/elevenlabs/*.mp3 -> public/audio/<chemin>.ogg

- Sons ponctuels : silence de début et de fin retiré, fondus courts, mono.
- Séries (« huit pas », « huit coups de couteau », « quatre pièces ») : attaques détectées sur l'enveloppe, une tranche
  par attaque ; s'il en manque, variantes par hauteur des tranches trouvées (signalé dans le rapport).
- Variantes par hauteur (orage, portes) : rééchantillonnage ±4 à 10 %.
- Boucles d'ambiance : gain seulement (aucune coupe : le raccord fait par ElevenLabs est gardé), stéréo.
- Niveau : même RMS « actif » que l'ancien fichier remplacé (le mixage du jeu a été réglé sur ces niveaux) ; crête
  limitée à -1 dBFS. Sons nouveaux (avant synthétisés) : niveau de l'ancienne notification.
- Écriture OGG Vorbis par blocs (l'écriture en un bloc fait planter l'encodeur de libsndfile).
Rapport : docs/AUDIO_SOURCES.md (source, texte de consigne, mesures, licence).
Usage : python scripts/process_sfx.py
"""
import json
import os
import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

SR = 44100
SRC = "audio_src/elevenlabs"
OUT = "public/audio"
OLD = "audio_backup"  # anciens WAV (référence de niveau) ; à défaut, ceux de public/ avant remplacement
PEAK = 10 ** (-1 / 20)


def load(id_):
	y, sr = sf.read(f"{SRC}/{id_}.mp3", always_2d=True)
	if sr != SR:
		y = resample_poly(y, SR, sr, axis=0)
	return y


def mono(y):
	return y.mean(axis=1)


def db(x):
	return 20 * np.log10(max(float(x), 1e-12))


def active_rms(m):
	"""RMS des trames de 20 ms au-dessus de -40 dB sous la crête (ignore les silences)."""
	m = m if m.ndim == 1 else m.mean(axis=1)
	n = 882
	fr = [m[i:i + n] for i in range(0, max(1, len(m) - n), n)] or [m]
	r = np.array([np.sqrt(np.mean(f ** 2)) for f in fr])
	if not len(r) or r.max() <= 0:
		return 1e-9
	keep = r[r > r.max() * 0.01]
	return float(np.sqrt(np.mean(keep ** 2)))


def old_level(path):
	for base in (OLD, OUT):
		p = f"{base}/{path}.wav"
		if os.path.exists(p):
			y, _ = sf.read(p, always_2d=True)
			return active_rms(y)
	return None


def trim(m, lead_db=-45, tail_db=-55):
	a = np.abs(m)
	pk = a.max() + 1e-12
	idx = np.where(a > pk * 10 ** (lead_db / 20))[0]
	if not len(idx):
		return m
	s = max(0, idx[0] - int(0.004 * SR))
	tail = np.where(a > pk * 10 ** (tail_db / 20))[0]
	e = min(len(m), tail[-1] + int(0.02 * SR))
	return m[s:e]


def fades(m, fin=0.002, fout=0.02):
	m = m.copy()
	a, b = min(len(m), int(fin * SR)), min(len(m), int(fout * SR))
	if a:
		m[:a] *= np.linspace(0, 1, a)
	if b:
		m[-b:] *= np.linspace(1, 0, b) ** 2
	return m


def pitch(m, f):
	"""Hauteur et durée multipliées par f (rééchantillonnage)."""
	up, down = int(round(1000 / f)), 1000
	return resample_poly(m, up, down, axis=0)


def onsets(m, n, min_gap=0.18):
	"""Les n attaques les plus fortes, séparées d'au moins min_gap s (enveloppe 10 ms, flux d'énergie positif)."""
	hop = 441
	env = np.array([np.sqrt(np.mean(m[i:i + hop] ** 2)) for i in range(0, len(m) - hop, hop)])
	flux = np.maximum(0, np.diff(env, prepend=env[0]))
	order = np.argsort(flux)[::-1]
	picked = []
	gap = int(min_gap * SR / hop)
	for i in order:
		if flux[i] <= flux.max() * 0.08:
			break
		if all(abs(i - j) >= gap for j in picked):
			picked.append(i)
		if len(picked) == n:
			break
	return sorted(int(i * hop) for i in picked)


def slices(m, n, max_len, min_gap=0.18):
	ons = onsets(m, n, min_gap)
	out = []
	for k, s in enumerate(ons):
		s0 = max(0, s - int(0.01 * SR))
		e = ons[k + 1] - int(0.01 * SR) if k + 1 < len(ons) else len(m)
		e = min(e, s0 + int(max_len * SR))
		out.append(fades(m[s0:e], 0.002, 0.04))
	return out


def level(y, path, ref=None):
	target = old_level(path) if ref is None else ref
	cur = active_rms(y)
	if target:
		y = y * (target / cur)
	pk = np.max(np.abs(y))
	if pk > PEAK:
		y = y * (PEAK / pk)
	return y


def write(path, y):
	full = f"{OUT}/{path}.ogg"
	os.makedirs(os.path.dirname(full), exist_ok=True)
	y = np.asarray(y, dtype=np.float32)
	ch = 1 if y.ndim == 1 else y.shape[1]
	with sf.SoundFile(full, "w", SR, ch, format="OGG", subtype="VORBIS") as f:
		for k in range(0, len(y), SR):
			f.write(y[k:k + SR])
	return full


REPORT = []


def emit(path, y, src, note="", ref=None):
	y = level(y, path, ref)
	write(path, y)
	m = y if y.ndim == 1 else y.mean(axis=1)
	REPORT.append({"path": path, "src": src, "dur": round(len(m) / SR, 2), "rms": round(db(active_rms(m)), 1), "peak": round(db(np.max(np.abs(m))), 1), "note": note})


def one(id_, path, ref=None, note=""):
	m = fades(trim(mono(load(id_))))
	emit(path, m, id_, note, ref)
	return m


def series(id_, n, paths, max_len, min_gap=0.18):
	m = mono(load(id_))
	sl = slices(m, n, max_len, min_gap)
	found = len(sl)
	base = list(sl)
	k = 0
	while len(sl) < n and base:
		sl.append(fades(pitch(base[k % len(base)], [0.95, 1.05, 0.92, 1.08][k % 4])))
		k += 1
	for p, s in zip(paths, sl):
		emit(p, s, id_, f"tranche ({found}/{n} attaques trouvées)")
	return found


def main():
	notif = old_level("sfx/ui/notification")
	# Interface
	for id_, p in (("ui_click", "click"), ("ui_hover", "hover"), ("ui_back", "back"), ("ui_confirm", "confirm"), ("ui_error", "error"), ("ui_notification", "notification")):
		one(id_, f"sfx/ui/{p}")
	# Moments de jeu (nouveaux fichiers ; avant : synthèse)
	for id_ in ("perfect", "note", "chord", "combo", "flow_enter", "happy"):
		one(id_, f"sfx/game/{id_}", ref=notif)
	jingle = trim(load("jingle"))
	emit("sfx/game/jingle", np.stack([fades(jingle[:, 0]), fades(jingle[:, 1])], axis=1), "jingle", "stéréo", ref=notif)
	one("happy", "sfx/customers/customer_arrive_00")
	# Portes : prise + variantes par hauteur
	d = fades(trim(mono(load("door_open"))))
	for k, f in enumerate((1.0, 0.96, 1.04)):
		emit(f"sfx/doors/door_open_0{k}", fades(pitch(d, f)) if f != 1 else d, "door_open", f"hauteur ×{f}")
	d = fades(trim(mono(load("door_close"))))
	for k, f in enumerate((1.0, 0.95)):
		emit(f"sfx/doors/door_close_0{k}", fades(pitch(d, f)) if f != 1 else d, "door_close", f"hauteur ×{f}")
	# Argent, vaisselle, cuisine
	# Pièces : « coins_x4 » était une cascade (mesuré) ; une pièce seule + 3 variantes de hauteur.
	c = fades(trim(mono(load("coin_single"))))
	for k, f in enumerate((1.0, 1.06, 0.94, 1.12)):
		emit(f"sfx/money/coin_0{k}", fades(pitch(c, f)) if f != 1 else c, "coin_single", f"hauteur ×{f}")
	one("register_open", "sfx/money/register_open")
	one("dirty_plate", "sfx/plates/dirty_plate_00")
	one("plate_set", "sfx/plates/plate_set_00")
	series("chop_x8", 8, [f"sfx/kitchen/chop_0{k}" for k in range(8)], 0.4, 0.2)
	one("fry", "sfx/kitchen/fry_00")
	one("oven_ding", "sfx/kitchen/oven_ding")
	one("pour", "sfx/kitchen/pour_00")
	s = mono(load("sizzle"))
	for k in range(4):
		seg = s[int((0.2 + k * 0.95) * SR): int((0.2 + k * 0.95 + 0.9) * SR)]
		emit(f"sfx/kitchen/sizzle_0{k}", fades(seg, 0.03, 0.15), "sizzle", f"segment {k + 1}/4")
	# Pas : 5 sols x 8
	steps = {}
	for surf in ("wood", "carpet", "tile", "cobble", "grass"):
		steps[surf] = series(f"steps_{surf}", 8, [f"sfx/footsteps/{surf}/step_{surf}_0{k}" for k in range(8)], 0.35, 0.3)
	# Orage : variantes par hauteur
	for kind in ("close", "distant"):
		t = trim(mono(load(f"thunder_{kind}")), -50, -60)
		for k, f in enumerate((1.0, 0.92, 1.07, 0.86)):
			emit(f"weather/thunder_{kind}_0{k}", fades(pitch(t, f) if f != 1 else t, 0.005, 0.3), f"thunder_{kind}", f"hauteur ×{f}")
	# Boucles d'ambiance : gain seulement, stéréo
	for id_, p in (("restaurant_murmur", "ambience/restaurant_murmur"), ("kitchen_hum", "ambience/kitchen_hum"), ("cutlery_clink", "ambience/cutlery_clink"),
			("street_life", "weather/street_life"), ("birds", "weather/birds"), ("rain_light", "weather/rain_light"), ("rain_heavy", "weather/rain_heavy"),
			("rain_on_roof", "weather/rain_on_roof"), ("rain_on_windows", "weather/rain_on_windows"), ("runoff", "weather/runoff"),
			("wind_light", "weather/wind_light"), ("wind_gusts", "weather/wind_gusts"), ("wind_winter", "weather/wind_winter"), ("snow_wind", "weather/snow_wind")):
		y = load(id_)
		m = y.mean(axis=1)
		seam = abs(m[0] - m[-1]) / (np.percentile(np.abs(np.diff(m)), 99) + 1e-12)
		emit(p, y, id_, f"boucle, raccord {seam:.2f}")
	# Rapport
	ledger = json.load(open(f"{SRC}/ledger.json", encoding="utf-8"))
	with open("docs/AUDIO_SOURCES.md", "w", encoding="utf-8") as f:
		f.write("# Sons du jeu : sources (lot 20)\n\n")
		f.write("Effets sonores et ambiances générés par **ElevenLabs Sound Effects** (modèle `eleven_text_to_sound_v3`) avec "
			"`scripts/gen_sfx_elevenlabs.mjs`, traités par `scripts/process_sfx.py`. Sources brutes : `audio_src/elevenlabs/`.\n\n")
		f.write("**Licence : générés avec l'offre GRATUITE d'ElevenLabs, donc pour un usage NON commercial.** Pour vendre ou "
			"publier commercialement le jeu, il faut les regénérer (ou les avoir générés) avec une offre payante.\n\n")
		f.write(f"Crédits dépensés (estimation, 40 par seconde) : {ledger['spent']}.\n\n")
		f.write("Les voix « blip » des personnages restent synthétisées dans le navigateur (hauteur propre à chaque espèce). "
			"La musique n'a pas pu être générée : l'API musique d'ElevenLabs est réservée aux offres payantes.\n\n")
		f.write("| Fichier | Source | Durée | RMS actif | Crête | Note |\n|---|---|---|---|---|---|\n")
		for r in REPORT:
			f.write(f"| `{r['path']}.ogg` | {r['src']} | {r['dur']} s | {r['rms']} dB | {r['peak']} dB | {r['note']} |\n")
		f.write("\n## Textes de consigne\n\n| Source | Durée demandée | Boucle | Consigne |\n|---|---|---|---|\n")
		for k, v in ledger["items"].items():
			f.write(f"| {k} | {v['dur']} s | {'oui' if v['loop'] else 'non'} | {v['text']} |\n")
	print(f"{len(REPORT)} fichiers écrits ; séries : pas {steps}")


if __name__ == "__main__":
	main()
