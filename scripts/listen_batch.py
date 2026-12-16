# Écoute en lot de tous les sons du jeu avec le skill listen-audio (analyse acoustique + spectrogrammes).
# Compare chaque fichier à son original (audio_backup/) pour vérifier que le mastering n'a rien abîmé.
# Usage : python scripts/listen_batch.py [--png]   (--png : spectrogramme pour chaque fichier)
# Sorties : audit/listen/report.md, audit/listen/report.json, audit/listen/png/*.png
import glob, json, os, statistics, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKILL = ROOT.parent / ".claude" / "skills" / "listen-audio" / "scripts"
sys.path.insert(0, str(SKILL))
import listen  # noqa: E402
import numpy as np  # noqa: E402
import librosa  # noqa: E402

# librosa.beat.beat_track plante (numba, ValueError) sur certains sons très courts : tempo 0 au lieu d'arrêter le lot.
_bt = librosa.beat.beat_track
def _safe_bt(*a, **k):
    try:
        return _bt(*a, **k)
    except Exception:
        return 0.0, np.array([], dtype=int)
librosa.beat.beat_track = _safe_bt

SR = 44100
OUT = ROOT / "audit" / "listen"
(OUT / "png").mkdir(parents=True, exist_ok=True)
PNG_ALL = "--png" in sys.argv


def cat_of(rel):
    p = rel.split("/")
    if p[0] == "sfx":
        return "sfx/" + p[1]
    return p[0]


def is_loop(rel):
    return (rel.startswith(("music", "ambience", "weather")) and "thunder" not in rel) or rel.endswith("_loop.wav")


def measure(path):
    y = listen.load_audio(Path(path), SR)
    if not len(y):
        return None, None
    a, extras = listen.analyze(y, SR, 0.0, 6)
    # attaque : temps avant d'atteindre -30 dB sous le pic (latence perçue d'un effet)
    peak = float(np.max(np.abs(y))) or 1e-9
    idx = int(np.argmax(np.abs(y) > peak * 0.0316))
    a["attack_ms"] = round(1000 * idx / SR, 1)
    # raccord de boucle : rapport RMS des 50 dernières ms / 50 premières ms
    n = int(0.05 * SR)
    if len(y) > 4 * n:
        h = float(np.sqrt(np.mean(y[:n] ** 2))) + 1e-9
        t = float(np.sqrt(np.mean(y[-n:] ** 2))) + 1e-9
        a["seam_db"] = round(20 * np.log10(t / h), 1)
    return a, (y, extras)


files = sorted(glob.glob(str(ROOT / "public" / "audio" / "**" / "*.wav"), recursive=True))
rows = []
for i, f in enumerate(files, 1):
    rel = os.path.relpath(f, ROOT / "public" / "audio").replace("\\", "/")
    print(f"[{i}/{len(files)}] {rel}", flush=True)
    a, raw = measure(f)
    if a is None:
        continue
    b = None
    bk = ROOT / "audio_backup" / rel
    if bk.exists():
        b, _ = measure(bk)
    r = {"f": rel, "cat": cat_of(rel), "loop": is_loop(rel), "a": a, "orig": b}
    rows.append(r)
    if PNG_ALL or r["cat"] in ("music", "ambience"):
        y, ex = raw
        try:
            listen.plot(y, SR, 0.0, ex, OUT / "png" / (rel.replace("/", "__")[:-4] + ".png"), rel)
        except Exception as e:  # pragma: no cover
            print("  plot:", e)

(OUT / "report.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1, default=float), encoding="utf-8")


# ---------- diagnostic ----------
def hi(a):
    e = a["timbre"]["energy_by_band_pct"]
    return e["high_mid 2k-6k"] + e["high >6k"]


def low(a):
    e = a["timbre"]["energy_by_band_pct"]
    return e["sub_bass <60Hz"]


issues = []
for r in rows:
    a, why = r["a"], []
    L = a["loudness"]
    if L["clipping_ratio"] > 0.001:
        why.append(f"saturation {100*L['clipping_ratio']:.2f} %")
    if r["cat"] == "music" and hi(a) < 2:
        why.append(f"étouffé : {hi(a):.1f} % d'énergie au-dessus de 2 kHz")
    if low(a) > 25:
        why.append(f"grondement : {low(a):.0f} % sous 60 Hz")
    if not r["loop"] and a.get("attack_ms", 0) > 40:
        why.append(f"démarre en retard ({a['attack_ms']} ms de blanc)")
    if r["loop"] and abs(a.get("seam_db", 0)) > 6:
        why.append(f"raccord de boucle : saut de {a['seam_db']} dB fin/début")
    if r["loop"] and a["silence"]["gaps_over_1s"]:
        why.append(f"trou dans la boucle {a['silence']['gaps_over_1s'][0]}")
    o = r["orig"]
    if o:
        dh = hi(a) - hi(o)
        if dh < -3:
            why.append(f"mastering : aigus perdus ({hi(o):.1f} → {hi(a):.1f} %)")
        dr = a["loudness"]["dynamic_range_db"] - o["loudness"]["dynamic_range_db"]
        if dr < -4:
            why.append(f"mastering : dynamique écrasée ({dr:+.1f} dB)")
    if why:
        issues.append((r["f"], why))

# cohérence des variantes (même dossier) : écart de niveau
groups = {}
for r in rows:
    groups.setdefault(os.path.dirname(r["f"]), []).append(r)
spread = []
for g, rr in sorted(groups.items()):
    if len(rr) < 3 or g.startswith(("music", "ambience", "weather", "synthesized")):
        continue
    v = [x["a"]["loudness"]["rms_dbfs"] for x in rr]
    spread.append((g, len(rr), min(v), statistics.median(v), max(v)))

md = ["# Écoute en lot (skill listen-audio)", "", f"{len(rows)} fichiers analysés.", ""]
md += ["## Par catégorie", "", "| catégorie | n | RMS méd. dBFS | pic max | centroïde méd. Hz | aigus >2 kHz méd. % | attaque méd. ms |", "|---|---|---|---|---|---|---|"]
for c in sorted({r["cat"] for r in rows}):
    rr = [r["a"] for r in rows if r["cat"] == c]
    md.append(f"| {c} | {len(rr)} | {statistics.median(x['loudness']['rms_dbfs'] for x in rr)} | "
           f"{max(x['loudness']['peak_dbfs'] for x in rr)} | {int(statistics.median(x['timbre']['spectral_centroid_hz'] for x in rr))} | "
           f"{statistics.median(hi(x) for x in rr):.1f} | {statistics.median(x.get('attack_ms', 0) for x in rr)} |")
md += ["", "## Musiques", "", "| fichier | durée s | RMS | tempo | tonalité | centroïde | aigus % | raccord dB |", "|---|---|---|---|---|---|---|---|"]
for r in rows:
    if r["cat"] == "music":
        a = r["a"]
        md.append(f"| {r['f']} | {a['duration_sec']} | {a['loudness']['rms_dbfs']} | {a['rhythm_tonality']['tempo_bpm']} | "
           f"{a['rhythm_tonality']['estimated_key']} | {a['timbre']['spectral_centroid_hz']} | {hi(a):.1f} | {a.get('seam_db')} |")
md += ["", "## Cohérence des variantes (RMS dBFS)", "", "| dossier | n | min | méd. | max | écart |", "|---|---|---|---|---|---|"]
for g, n, lo, me, hi_ in spread:
    flag = " ⚠" if hi_ - lo > 6 else ""
    md.append(f"| {g} | {n} | {lo} | {me} | {hi_} | {hi_-lo:.1f}{flag} |")
md += ["", f"## Points relevés ({len(issues)})", ""]
md += [f"- `{f}` : {'; '.join(w)}" for f, w in issues] or ["Aucun."]
(OUT / "report.md").write_text("\n".join(md), encoding="utf-8")
print("\n".join(md))
