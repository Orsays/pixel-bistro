# Mastering des sons générés (après contrôle par scripts/audio_check.py) :
#   - décalage DC retiré ;
#   - bruitages : attaque douce (1,5 à 3 ms, supprime le « tic » sans perdre le mordant) et fin en fondu ;
#   - boucles (musiques, ambiances, météo, *_loop) : raccord continu par fondu enchaîné fin -> début ;
#   - niveaux par catégorie (RMS cible), pics plafonnés sans saturation.
# Les originaux sont copiés une seule fois dans audio_backup/ (hors de public/, non livrés) ; relancer repart des originaux.
# Usage : python scripts/fix_audio.py
import glob
import os
import shutil
import wave

import numpy as np

SRC = "public/audio"
BAK = "audio_backup"

# (préfixe, RMS cible dBFS, attaque ms, fondu de fin ms, boucle ?)
RULES = [
    ("sfx/footsteps", -27, 1.5, 25, False),
    ("sfx/kitchen/chop", -21, 1.5, 30, False),
    ("sfx/kitchen/sizzle", -24, 20, 120, False),
    ("sfx/kitchen/fry", -24, 20, 120, False),
    ("sfx/kitchen/oven_hum", -28, 40, 200, False),
    ("sfx/kitchen/pour", -24, 10, 80, False),
    ("sfx/kitchen", -21, 2, 40, False),
    ("sfx/plates", -21, 1.5, 40, False),
    ("sfx/doors", -22, 3, 60, False),
    ("sfx/money", -19, 1.5, 40, False),
    ("sfx/customers", -21, 5, 60, False),
    ("sfx/ui/hover", -24, 1.5, 15, False),
    ("sfx/ui", -19, 1.5, 25, False),
    ("synthesized/alarm_loop", -24, 0, 0, True),
    ("synthesized/drone_loop", -26, 0, 0, True),
    ("synthesized", -20, 2, 40, False),
    ("weather/thunder_close", -16, 3, 300, False),
    ("weather/thunder_distant", -21, 30, 400, False),
    ("weather", -25, 0, 0, True),
    ("ambience", -24, 0, 0, True),
    ("music", -18, 0, 0, True),
]
PEAK = 0.89
XFADE_MS = 400  # raccord des boucles


def rule_for(rel):
    for r in RULES:
        if rel.startswith(r[0]):
            return r
    return None


def read(path):
    w = wave.open(path)
    ch, sr, n = w.getnchannels(), w.getframerate(), w.getnframes()
    data = np.frombuffer(w.readframes(n), dtype="<i2").astype(np.float64) / 32768.0
    w.close()
    return data.reshape(-1, ch), sr


def write(path, x, sr):
    y = np.clip(np.round(x * 32767.0), -32768, 32767).astype("<i2")
    w = wave.open(path, "wb")
    w.setnchannels(x.shape[1]); w.setsampwidth(2); w.setframerate(sr)
    w.writeframes(y.tobytes())
    w.close()


def ramp(n):
    return 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, n))  # demi-cosinus 0 -> 1


def process(x, sr, rule):
    _, target, att_ms, rel_ms, loop = rule
    x = x - x.mean(axis=0)  # décalage DC
    n = len(x)
    if loop:
        k = min(int(sr * XFADE_MS / 1000), n // 4)
        if k > 16:
            r = ramp(k)[:, None]
            head = x[:k] * r + x[n - k:] * (1 - r)  # la fin se fond dans le début : boucle sans couture
            x = np.concatenate([head, x[k:n - k]])
    else:
        a = max(2, int(sr * att_ms / 1000))
        b = max(2, min(int(sr * rel_ms / 1000), n // 3))
        x = x.copy()
        x[:a] *= ramp(a)[:, None]
        x[n - b:] *= ramp(b)[::-1][:, None]
    # Niveau : RMS sur la partie audible (les silences ne comptent pas)
    env = np.sqrt(np.mean(x ** 2, axis=1))
    loud = env > max(1e-4, env.max() * 0.05)
    rms = np.sqrt(np.mean(x[loud] ** 2)) if loud.any() else 1e-9
    x = x * (10 ** (target / 20) / max(rms, 1e-9))
    peak = np.abs(x).max()
    if peak > PEAK:
        x = x * (PEAK / peak)  # plafond de crête (pas d'écrêtage)
    return x


def main():
    files = sorted(glob.glob(f"{SRC}/**/*.wav", recursive=True))
    done = 0
    for path in files:
        rel = os.path.relpath(path, SRC).replace("\\", "/")
        rule = rule_for(rel)
        if not rule:
            continue
        bak = os.path.join(BAK, rel)
        if not os.path.exists(bak):
            os.makedirs(os.path.dirname(bak), exist_ok=True)
            shutil.copy2(path, bak)
        x, sr = read(bak)  # toujours depuis l'original
        write(path, process(x, sr, rule), sr)
        done += 1
    print(f"{done} fichiers traités (originaux dans {BAK}/)")


if __name__ == "__main__":
    main()
