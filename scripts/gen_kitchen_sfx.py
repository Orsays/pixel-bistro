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

def fade(x, ms_in=2, ms_out=60):
    a, b = int(SR * ms_in / 1000), int(SR * ms_out / 1000)
    x = np.copy(x)
    if a: x[:a] *= np.linspace(0, 1, a)
    if b: x[-b:] *= np.linspace(1, 0, b)
    return x

def write_wav(path, x):
    pcm = (np.clip(x, -1.0, 1.0) * 32767).astype('<i2').tobytes()
    with wave.open(path, 'wb') as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes(pcm)

out_dir = 'public/audio/sfx/kitchen/'
os.makedirs(out_dir, exist_ok=True)

# 1. Chop variants (8)
for i in range(8):
    t = t_axis(0.15)
    rng = np.random.default_rng(i + 42)
    click = np.exp(-t * 80) * np.sin(2 * np.pi * (800 + rng.normal(0, 50)) * t)
    body = bandpass(rng.normal(0, 0.3, len(t)), 200, 2000) * np.exp(-t * 15)
    y = norm(click * 0.6 + body * 0.4)
    y = fade(y, 1, 20)
    write_wav(os.path.join(out_dir, f'chop_{i:02d}.wav'), y)

# 2. Sizzle variants (4)
for i in range(4):
    t = t_axis(2.0)
    rng = np.random.default_rng(i + 100)
    noise = bandpass(rng.normal(0, 1, len(t)), 800, 6000)
    mod = 0.3 + 0.7 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.5 * t + i))
    y = norm(noise * mod * np.exp(-t * 0.1))
    write_wav(os.path.join(out_dir, f'sizzle_{i:02d}.wav'), y)

# 3. Fry variants (4)
for i in range(4):
    t = t_axis(3.0)
    rng = np.random.default_rng(i + 200)
    bubbles = np.zeros_like(t)
    for _ in range(30):
        bt = rng.random() * 2.5
        bw = 0.05 + rng.random() * 0.1
        bubbles += np.exp(-((t - bt) / bw) ** 2) * np.sin(2 * np.pi * (200 + rng.normal(0, 30)) * t)
    fry_noise = bandpass(rng.normal(0, 0.5, len(t)), 100, 3000)
    y = norm(bubbles * 0.4 + fry_noise * 0.6)
    y = fade(y, 5, 100)
    write_wav(os.path.join(out_dir, f'fry_{i:02d}.wav'), y)

# 4. Oven hum (loop)
t = t_axis(10.0)
hum = 0.3 * np.sin(2 * np.pi * 60 * t) + 0.1 * np.sin(2 * np.pi * 120 * t)
rng = np.random.default_rng(300)
air = bandpass(rng.normal(0, 0.1, len(t)), 200, 800)
y = norm(hum + air)
n = int(SR * 0.5)
y[:n] = y[:n] * np.linspace(0, 1, n) + y[-n:] * np.linspace(1, 0, n)
write_wav(os.path.join(out_dir, 'oven_hum.wav'), norm(y[:-n]))

# 5. Oven ding
t = t_axis(1.5)
y = np.sin(2 * np.pi * 880 * t) * np.exp(-t * 2) + 0.5 * np.sin(2 * np.pi * 1320 * t) * np.exp(-t * 3)
write_wav(os.path.join(out_dir, 'oven_ding.wav'), norm(fade(y, 2, 200)))

# 6. Pour drink variants (3)
for i in range(3):
    t = t_axis(0.8)
    rng = np.random.default_rng(i + 400)
    pour = bandpass(rng.normal(0, 1, len(t)), 2000, 8000) * np.exp(-t * 3)
    glugs = np.zeros_like(t)
    for g in range(3):
        gt = 0.15 + g * 0.2 + rng.normal(0, 0.02)
        gw = 0.03
        glugs += np.exp(-((t - gt) / gw) ** 2) * np.sin(2 * np.pi * 150 * t)
    y = norm(pour * 0.7 + glugs * 0.3)
    write_wav(os.path.join(out_dir, f'pour_{i:02d}.wav'), y)

# 7. Blender
t = t_axis(2.0)
rng = np.random.default_rng(500)
motor = 0.4 * np.sin(2 * np.pi * 180 * t) + 0.2 * np.sin(2 * np.pi * 360 * t)
blend = bandpass(rng.normal(0, 0.6, len(t)), 500, 4000) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.8 * t))
y = norm(motor + blend)
write_wav(os.path.join(out_dir, 'blender.wav'), fade(y, 50, 100))

print('Sons cuisine générés')