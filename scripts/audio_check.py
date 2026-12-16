# Contrôle objectif des sons générés : saturation, silence, décalage DC, clic d'attaque, niveaux par catégorie.
# Usage : python scripts/audio_check.py
import glob, math, os, statistics, struct, wave


def analyse(path):
    w = wave.open(path)
    n, ch, sw, sr = w.getnframes(), w.getnchannels(), w.getsampwidth(), w.getframerate()
    raw = w.readframes(n)
    w.close()
    if sw != 2 or n == 0:
        return None
    s = struct.unpack("<%dh" % (len(raw) // 2), raw)
    peak = max(abs(x) for x in s) / 32768
    rms = math.sqrt(sum(x * x for x in s) / len(s)) / 32768
    clip = sum(1 for x in s if abs(x) >= 32700) / len(s)
    dc = sum(s) / len(s) / 32768
    # Discontinuités réelles : premier / dernier échantillon (un clic = saut brutal depuis le silence),
    # et pour les boucles l'écart entre la fin et le début (raccord).
    head = max(abs(x) for x in s[:ch]) / 32768
    tail = max(abs(x) for x in s[-ch:]) / 32768
    seam = max(abs(s[i] - s[len(s) - ch + i]) for i in range(ch)) / 32768
    return {
        "f": os.path.relpath(path, "public/audio").replace("\\", "/"),
 "dur": round(n / sr, 2), "sr": sr, "ch": ch, "peak": round(peak, 3),
        "rms": round(20 * math.log10(rms + 1e-9), 1), "clip": round(clip * 100, 3),
 "dc": round(dc, 4), "head": round(head, 3), "tail": round(tail, 3), "seam": round(seam, 3),
    }


rows = [r for r in (analyse(p) for p in sorted(glob.glob("public/audio/**/*.wav", recursive=True))) if r]
print("fichiers analysés :", len(rows))
cats = ["sfx/ui", "sfx/kitchen", "sfx/plates", "sfx/doors", "sfx/footsteps", "sfx/money", "sfx/customers", "music", "ambience", "weather"]
for c in cats:
    rr = [r for r in rows if r["f"].startswith(c)]
    if not rr:
        continue
    print(f"{c:15} n={len(rr):3}  RMS dB min/méd/max {min(r['rms'] for r in rr):6}/{statistics.median(r['rms'] for r in rr):6}/{max(r['rms'] for r in rr):6}"
   f"  pic max {max(r['peak'] for r in rr):.3f}  durée {min(r['dur'] for r in rr)}-{max(r['dur'] for r in rr)} s")
print("\nSuspects :")
def is_loop(f):
    if "thunder" in f:
        return False
    return f.startswith(("music", "ambience", "weather")) or f.endswith("_loop.wav")


for r in rows:
    why = []
    lp = is_loop(r["f"])
    if r["peak"] > 0.99 or r["clip"] > 0.05: why.append(f"saturation (pic {r['peak']}, {r['clip']} %)")
    if abs(r["dc"]) > 0.01: why.append(f"décalage DC {r['dc']}")
    if r["rms"] < -45: why.append(f"très faible ({r['rms']} dB)")
    if not lp and r["head"] > 0.02: why.append(f"clic d'attaque ({r['head']})")
    if not lp and r["tail"] > 0.02: why.append(f"coupure sèche en fin ({r['tail']})")
    if lp and r["seam"] > 0.05: why.append(f"raccord de boucle audible ({r['seam']})")
    if why:
        print(f"  {r['f']:48} {', '.join(why)}")
