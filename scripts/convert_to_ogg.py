#!/usr/bin/env python3
"""
Convertit tous les WAV en OGG Vorbis pour la distribution web
Utilise ffmpeg (doit être dans le PATH)
"""

import os
import subprocess
import sys

def convert_wav_to_ogg(input_dir, quality=3):
    """
    Convertit tous les .wav en .ogg avec ffmpeg
    quality: 0-10 (3 = ~96 kbps mono, bon compromis qualité/taille)
    """
    if not os.path.exists(input_dir):
        print(f"Dossier non trouvé: {input_dir}")
        return

    wav_files = []
    for root, dirs, files in os.walk(input_dir):
        for f in files:
            if f.lower().endswith('.wav'):
                wav_files.append(os.path.join(root, f))

    print(f"Trouvé {len(wav_files)} fichiers WAV à convertir")

    converted = 0
    failed = 0

    for wav_path in wav_files:
        ogg_path = wav_path[:-4] + '.ogg'

        # Vérifier si OGG existe déjà et est plus récent
        if os.path.exists(ogg_path) and os.path.getmtime(ogg_path) > os.path.getmtime(wav_path):
            continue

        try:
            # ffmpeg -i input.wav -c:a libvorbis -q:a 3 output.ogg
            cmd = [
                'ffmpeg', '-y', '-nostdin', '-hide_banner', '-loglevel', 'error',
                '-i', wav_path,
                '-c:a', 'libvorbis',
                '-q:a', str(quality),
                '-ac', '1',  # mono
                ogg_path
            ]
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
            if result.returncode == 0:
                wav_size = os.path.getsize(wav_path)
                ogg_size = os.path.getsize(ogg_path)
                ratio = (1 - ogg_size / wav_size) * 100
                print(f"  ✓ {os.path.relpath(wav_path, input_dir)} → {os.path.relpath(ogg_path, input_dir)} ({wav_size/1024:.0f}KB → {ogg_size/1024:.0f}KB, -{ratio:.0f}%)")
                converted += 1
            else:
                print(f"  ✗ {os.path.relpath(wav_path, input_dir)}: {result.stderr}")
                failed += 1
        except subprocess.TimeoutExpired:
            print(f"  ✗ {os.path.relpath(wav_path, input_dir)}: timeout")
            failed += 1
        except Exception as e:
            print(f"  ✗ {os.path.relpath(wav_path, input_dir)}: {e}")
            failed += 1

    print(f"\nTerminé: {convert} convertis, {failed} échoués")

if __name__ == '__main__':
    base_dir = sys.argv[1] if len(sys.argv) > 1 else 'public/audio'
    quality = int(sys.argv[2]) if len(sys.argv) > 2 else 3
    convert_wav_to_ogg(base_dir, quality)