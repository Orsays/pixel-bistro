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

# ============================================================
# PLATES (assiettes)
# ============================================================
out_dir = 'public/audio/sfx/plates/'
os.makedirs(out_dir, exist_ok=True)

# plate_set variants (6) - pose assiette sur table/passe-plat
for i in range(6):
    t = t_axis(0.3)
    rng = np.random.default_rng(i + 1000)
    # Ceramic impact + ring
    impact = np.exp(-t * 50) * np.sin(2 * np.pi * (1200 + rng.normal(0, 100)) * t)
    ring = np.sin(2 * np.pi * (2200 + rng.normal(0, 50)) * t) * np.exp(-t * 3)
    y = norm(impact * 0.7 + ring * 0.3)
    y = fade(y, 1, 50)
    write_wav(os.path.join(out_dir, f'plate_set_{i:02d}.wav'), y)

# plate_stack (empilement)
t = t_axis(0.4)
rng = np.random.default_rng(2000)
impacts = np.zeros_like(t)
for k in range(3):
    ik = 0.08 + k * 0.1
    impacts += np.exp(-((t - ik) / 0.03) ** 2) * np.sin(2 * np.pi * (1500 + k * 200) * t)
ring = np.sin(2 * np.pi * 2500 * t) * np.exp(-t * 2)
y = norm(impacts * 0.6 + ring * 0.4)
y = fade(y, 1, 80)
write_wav(os.path.join(out_dir, 'plate_stack.wav'), y)

# plate_slide (glissement)
t = t_axis(0.5)
rng = np.random.default_rng(2100)
slide = bandpass(rng.normal(0, 0.5, len(t)), 200, 2000) * np.exp(-t * 2)
y = norm(slide)
y = fade(y, 10, 100)
write_wav(os.path.join(out_dir, 'plate_slide.wav'), y)

# dirty_plate (vaisselle sale dans évier)
for i in range(3):
    t = t_axis(0.4)
    rng = np.random.default_rng(i + 2200)
    splash = bandpass(rng.normal(0, 1, len(t)), 500, 4000) * np.exp(-t * 8)
    y = norm(splash)
    y = fade(y, 1, 50)
    write_wav(os.path.join(out_dir, f'dirty_plate_{i:02d}.wav'), y)

# ============================================================
# DOORS (portes)
# ============================================================
out_dir = 'public/audio/sfx/doors/'
os.makedirs(out_dir, exist_ok=True)

# door_open variants (4)
for i in range(4):
    t = t_axis(0.8)
    rng = np.random.default_rng(i + 3000)
    # Handle turn + swing + latch
    handle = np.exp(-t * 30) * np.sin(2 * np.pi * 800 * t)
    swing = bandpass(rng.normal(0, 0.3, len(t)), 100, 800) * (1 - np.exp(-t * 5))
    latch = np.exp(-((t - 0.6) / 0.02) ** 2) * np.sin(2 * np.pi * 1500 * t)
    y = norm(handle * 0.3 + swing * 0.5 + latch * 0.2)
    y = fade(y, 2, 100)
    write_wav(os.path.join(out_dir, f'door_open_{i:02d}.wav'), y)

# door_close variants (4)
for i in range(4):
    t = t_axis(0.7)
    rng = np.random.default_rng(i + 3100)
    swing = bandpass(rng.normal(0, 0.4, len(t)), 100, 600) * np.exp(-t * 3)
    thud = np.exp(-((t - 0.5) / 0.03) ** 2) * np.sin(2 * np.pi * 120 * t)
    latch = np.exp(-((t - 0.55) / 0.015) ** 2) * np.sin(2 * np.pi * 1800 * t)
    y = norm(swing * 0.5 + thud * 0.4 + latch * 0.1)
    y = fade(y, 2, 80)
    write_wav(os.path.join(out_dir, f'door_close_{i:02d}.wav'), y)

# door_creak (grincement)
for i in range(3):
    t = t_axis(1.0)
    rng = np.random.default_rng(i + 3200)
    creak = np.sin(2 * np.pi * (200 + 100 * np.sin(2 * np.pi * 0.5 * t)) * t) * np.exp(-t * 1.5)
    y = norm(bandpass(creak, 150, 1000))
    y = fade(y, 50, 200)
    write_wav(os.path.join(out_dir, f'door_creak_{i:02d}.wav'), y)

# door_locked (verrouillée)
for i in range(2):
    t = t_axis(0.3)
    rng = np.random.default_rng(i + 3300)
    rattle = np.exp(-t * 40) * np.sin(2 * np.pi * (1800 + rng.normal(0, 200)) * t)
    y = norm(rattle)
    y = fade(y, 1, 30)
    write_wav(os.path.join(out_dir, f'door_locked_{i:02d}.wav'), y)

# ============================================================
# FOOTSTEPS (pas par surface)
# ============================================================
surfaces = {
    'wood': {'freq': (200, 400), 'body': (100, 800), 'decay': 25},
    'tile': {'freq': (800, 1500), 'body': (300, 2000), 'decay': 15},
    'cobble': {'freq': (150, 300), 'body': (80, 600), 'decay': 30},
    'grass': {'freq': (100, 250), 'body': (50, 500), 'decay': 40},
    'carpet': {'freq': (80, 200), 'body': (40, 400), 'decay': 50},
}

for surface, params in surfaces.items():
    out_dir = f'public/audio/sfx/footsteps/{surface}/'
    os.makedirs(out_dir, exist_ok=True)
    surface_seed = abs(hash(surface)) % (2**32)
    for i in range(8):
        t = t_axis(0.25)
        rng = np.random.default_rng(surface_seed + i * 100)
        # Transient
        click = np.exp(-t * params['decay']) * np.sin(2 * np.pi * (rng.uniform(*params['freq'])) * t)
        # Body
        body = bandpass(rng.normal(0, 0.4, len(t)), *params['body']) * np.exp(-t * params['decay'] * 0.5)
        y = norm(click * 0.6 + body * 0.4)
        y = fade(y, 1, 40)
        write_wav(os.path.join(out_dir, f'step_{surface}_{i:02d}.wav'), y)

# ============================================================
# CUSTOMERS (clients)
# ============================================================
out_dir = 'public/audio/sfx/customers/'
os.makedirs(out_dir, exist_ok=True)

# customer_arrive variants (3)
for i in range(3):
    t = t_axis(0.5)
    rng = np.random.default_rng(i + 4000)
    # Footsteps approaching + door
    steps = np.zeros_like(t)
    for k in range(4):
        sk = 0.05 + k * 0.1
        steps += np.exp(-((t - sk) / 0.02) ** 2) * np.sin(2 * np.pi * 250 * t)
    door = np.exp(-((t - 0.4) / 0.03) ** 2) * np.sin(2 * np.pi * 1500 * t)
    y = norm(steps * 0.4 + door * 0.6)
    y = fade(y, 2, 80)
    write_wav(os.path.join(out_dir, f'customer_arrive_{i:02d}.wav'), y)

# customer_wait variants (2) - murmures, toux, chaise
for i in range(2):
    t = t_axis(3.0)
    rng = np.random.default_rng(i + 4100)
    murmur = bandpass(rng.normal(0, 0.3, len(t)), 200, 1000) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.3 * t))
    # Occasional cough/chair
    events = np.zeros_like(t)
    for _ in range(5):
        et = rng.random() * 2.5
        ew = 0.1 + rng.random() * 0.2
        events += np.exp(-((t - et) / ew) ** 2) * np.sin(2 * np.pi * rng.uniform(300, 800) * t)
    y = norm(murmur * 0.7 + events * 0.3)
    y = fade(y, 100, 300)
    write_wav(os.path.join(out_dir, f'customer_wait_{i:02d}.wav'), y)

# customer_leave
t = t_axis(0.5)
rng = np.random.default_rng(4200)
steps = np.zeros_like(t)
for k in range(4):
    sk = 0.05 + k * 0.1
    steps += np.exp(-((t - sk) / 0.02) ** 2) * np.sin(2 * np.pi * 250 * t)
door = np.exp(-((t - 0.4) / 0.03) ** 2) * np.sin(2 * np.pi * 1500 * t)
y = norm(steps * 0.4 + door * 0.6)
y = fade(y, 2, 80)
write_wav(os.path.join(out_dir, 'customer_leave.wav'), y)

# customer_upset (mécontent)
t = t_axis(0.4)
rng = np.random.default_rng(4300)
grumble = bandpass(rng.normal(0, 0.5, len(t)), 100, 600) * np.exp(-t * 5)
y = norm(grumble)
y = fade(y, 5, 80)
write_wav(os.path.join(out_dir, 'customer_upset.wav'), y)

# ============================================================
# MONEY (caisse/monnaie)
# ============================================================
out_dir = 'public/audio/sfx/money/'
os.makedirs(out_dir, exist_ok=True)

# coin variants (4) - pièces
for i in range(4):
    t = t_axis(0.4)
    rng = np.random.default_rng(i + 5000)
    # Metal impact + ring
    impact = np.exp(-t * 60) * np.sin(2 * np.pi * (2500 + rng.normal(0, 200)) * t)
    ring = np.sin(2 * np.pi * (3500 + rng.normal(0, 100)) * t) * np.exp(-t * 2)
    y = norm(impact * 0.5 + ring * 0.5)
    y = fade(y, 1, 80)
    write_wav(os.path.join(out_dir, f'coin_{i:02d}.wav'), y)

# bill (billet)
t = t_axis(0.2)
rng = np.random.default_rng(5100)
rustle = bandpass(rng.normal(0, 1, len(t)), 2000, 8000) * np.exp(-t * 20)
y = norm(rustle)
y = fade(y, 1, 30)
write_wav(os.path.join(out_dir, 'bill.wav'), y)

# register_open (tiroir caisse)
t = t_axis(0.5)
rng = np.random.default_rng(5200)
mech = np.exp(-t * 15) * np.sin(2 * np.pi * 180 * t)
coins = np.zeros_like(t)
for k in range(5):
    ck = 0.15 + k * 0.06
    coins += np.exp(-((t - ck) / 0.015) ** 2) * np.sin(2 * np.pi * 3000 * t)
y = norm(mech * 0.4 + coins * 0.6)
y = fade(y, 2, 50)
write_wav(os.path.join(out_dir, 'register_open.wav'), y)

# ============================================================
# UI (interface)
# ============================================================
out_dir = 'public/audio/sfx/ui/'
os.makedirs(out_dir, exist_ok=True)

# click (clic bouton)
t = t_axis(0.08)
y = np.exp(-t * 80) * np.sin(2 * np.pi * 1200 * t) + 0.5 * np.exp(-t * 40) * np.sin(2 * np.pi * 800 * t)
write_wav(os.path.join(out_dir, 'click.wav'), norm(fade(y, 1, 20)))

# hover (survol)
t = t_axis(0.05)
y = np.sin(2 * np.pi * 1800 * t) * np.exp(-t * 30)
write_wav(os.path.join(out_dir, 'hover.wav'), norm(fade(y, 1, 15)))

# back (retour)
t = t_axis(0.07)
y = np.sin(2 * np.pi * 1500 * t) * np.exp(-t * 25) + 0.3 * np.sin(2 * np.pi * 1000 * t) * np.exp(-t * 20)
write_wav(os.path.join(out_dir, 'back.wav'), norm(fade(y, 1, 20)))

# confirm (confirmation)
t = t_axis(0.15)
y = np.sin(2 * np.pi * 880 * t) * np.exp(-t * 4) + 0.5 * np.sin(2 * np.pi * 1320 * t) * np.exp(-t * 6)
write_wav(os.path.join(out_dir, 'confirm.wav'), norm(fade(y, 2, 50)))

# error (erreur)
t = t_axis(0.2)
y = np.sin(2 * np.pi * 300 * t) * np.exp(-t * 8) + 0.5 * np.sin(2 * np.pi * 200 * t) * np.exp(-t * 6)
write_wav(os.path.join(out_dir, 'error.wav'), norm(fade(y, 2, 60)))

# notification
t = t_axis(0.3)
y = np.sin(2 * np.pi * 660 * t) * np.exp(-t * 3) + 0.5 * np.sin(2 * np.pi * 990 * t) * np.exp(-t * 5)
write_wav(os.path.join(out_dir, 'notification.wav'), norm(fade(y, 2, 80)))

# ============================================================
# WEATHER (météo) - loops seamless
# ============================================================
out_dir = 'public/audio/weather/'
os.makedirs(out_dir, exist_ok=True)

def make_seamless_loop(y, xfade_sec=1.0):
    """Rend un loop seamless par crossfade fin->début"""
    n = int(SR * xfade_sec)
    if len(y) > n * 2:
        y[:n] = y[:n] * np.linspace(0, 1, n) + y[-n:] * np.linspace(1, 0, n)
        return y[:-n]
    return y

# rain_light (pluie légère) - 30s
t = t_axis(30.0)
rng = np.random.default_rng(6000)
# Fine rain = high freq noise with micro-variations
rain = bandpass(rng.normal(0, 1, len(t)), 2000, 12000)
# Modulation naturelle
mod = 0.4 + 0.6 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.15 * t))
# Drops occasionnels plus gros
drops = np.zeros_like(t)
for _ in range(200):
    dt = rng.random() * 29.5
    drops += np.exp(-((t - dt) / 0.01) ** 2) * np.sin(2 * np.pi * rng.uniform(800, 2000) * t)
y = norm((rain * mod + drops * 0.3) * 0.6)
y = make_seamless_loop(y, 1.5)
write_wav(os.path.join(out_dir, 'rain_light.wav'), y)

# rain_heavy (pluie forte) - 30s
t = t_axis(30.0)
rng = np.random.default_rng(6100)
rain = bandpass(rng.normal(0, 1, len(t)), 500, 15000)
mod = 0.6 + 0.4 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.2 * t))
drops = np.zeros_like(t)
for _ in range(500):
    dt = rng.random() * 29.5
    drops += np.exp(-((t - dt) / 0.008) ** 2) * np.sin(2 * np.pi * rng.uniform(600, 3000) * t)
y = norm((rain * mod + drops * 0.4) * 0.8)
y = make_seamless_loop(y, 1.5)
write_wav(os.path.join(out_dir, 'rain_heavy.wav'), y)

# rain_on_roof (pluie sur toit) - 30s
t = t_axis(30.0)
rng = np.random.default_rng(6200)
# Plus grave, résonnant
roof = bandpass(rng.normal(0, 1, len(t)), 200, 3000)
mod = 0.5 + 0.5 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.1 * t))
impacts = np.zeros_like(t)
for _ in range(100):
    dt = rng.random() * 29.5
    impacts += np.exp(-((t - dt) / 0.02) ** 2) * np.sin(2 * np.pi * rng.uniform(150, 400) * t)
y = norm((roof * mod + impacts * 0.3) * 0.7)
y = make_seamless_loop(y, 2.0)
write_wav(os.path.join(out_dir, 'rain_on_roof.wav'), y)

# rain_on_windows (pluie sur vitres) - 20s
t = t_axis(20.0)
rng = np.random.default_rng(6300)
# Aigus, tapotements
window = bandpass(rng.normal(0, 1, len(t)), 3000, 15000)
taps = np.zeros_like(t)
for _ in range(300):
    dt = rng.random() * 19.5
    taps += np.exp(-((t - dt) / 0.005) ** 2) * np.sin(2 * np.pi * rng.uniform(4000, 8000) * t)
y = norm((window * 0.4 + taps * 0.6) * 0.5)
y = make_seamless_loop(y, 1.0)
write_wav(os.path.join(out_dir, 'rain_on_windows.wav'), y)

# runoff (ruissellement) - 30s
t = t_axis(30.0)
rng = np.random.default_rng(6400)
flow = bandpass(rng.normal(0, 1, len(t)), 100, 2000)
mod = 0.6 + 0.4 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.05 * t))
y = norm(flow * mod * 0.5)
y = make_seamless_loop(y, 2.0)
write_wav(os.path.join(out_dir, 'runoff.wav'), y)

# wind_light (vent léger) - 30s
t = t_axis(30.0)
rng = np.random.default_rng(6500)
wind = bandpass(rng.normal(0, 1, len(t)), 50, 800)
mod = 0.3 + 0.7 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.08 * t))
gusts = np.zeros_like(t)
for _ in range(30):
    gt = rng.random() * 29.5
    gw = 1.0 + rng.random() * 2.0
    gusts += np.exp(-((t - gt) / gw) ** 2) * 0.5
y = norm((wind * mod + gusts) * 0.6)
y = make_seamless_loop(y, 2.0)
write_wav(os.path.join(out_dir, 'wind_light.wav'), y)

# wind_gusts (rafales) - 30s
t = t_axis(30.0)
rng = np.random.default_rng(6600)
wind = bandpass(rng.normal(0, 1, len(t)), 30, 1000)
gusts = np.zeros_like(t)
for _ in range(50):
    gt = rng.random() * 29.5
    gw = 0.5 + rng.random() * 1.5
    gusts += np.exp(-((t - gt) / gw) ** 2) * np.sin(2 * np.pi * rng.uniform(80, 300) * t)
y = norm((wind * 0.4 + gusts * 0.6) * 0.8)
y = make_seamless_loop(y, 2.0)
write_wav(os.path.join(out_dir, 'wind_gusts.wav'), y)

# wind_winter (vent hivernal) - 30s
t = t_axis(30.0)
rng = np.random.default_rng(6700)
wind = bandpass(rng.normal(0, 1, len(t)), 20, 600)
mod = 0.4 + 0.6 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.06 * t))
howl = np.sin(2 * np.pi * 50 * t) * 0.1 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.04 * t))
y = norm((wind * mod + howl) * 0.7)
y = make_seamless_loop(y, 2.0)
write_wav(os.path.join(out_dir, 'wind_winter.wav'), y)

# thunder_distant (tonnerre lointain) - one-shots, pas loop
for i in range(4):
    t = t_axis(8.0)
    rng = np.random.default_rng(6800 + i)
    # Low rumble
    rumble = bandpass(rng.normal(0, 1, len(t)), 10, 200) * np.exp(-t * 0.5)
    # Initial crack (très atténué)
    crack = np.exp(-t * 10) * np.sin(2 * np.pi * 1500 * t) * 0.1
    y = norm(rumble + crack)
    y = fade(y, 100, 1000)
    write_wav(os.path.join(out_dir, f'thunder_distant_{i:02d}.wav'), y)

# thunder_close (tonnerre proche) - one-shots
for i in range(4):
    t = t_axis(6.0)
    rng = np.random.default_rng(6900 + i)
    # Sharp crack
    crack = np.exp(-t * 30) * np.sin(2 * np.pi * 800 * t)
    # Rumble suivant
    rumble = bandpass(rng.normal(0, 1, len(t)), 20, 300) * np.exp(-t * 0.8)
    y = norm(crack * 0.6 + rumble * 0.4)
    y = fade(y, 2, 800)
    write_wav(os.path.join(out_dir, f'thunder_close_{i:02d}.wav'), y)

# snow_wind (vent neige) - 30s
t = t_axis(30.0)
rng = np.random.default_rng(7000)
wind = bandpass(rng.normal(0, 1, len(t)), 30, 800)
mod = 0.5 + 0.5 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.07 * t))
y = norm(wind * mod * 0.6)
y = make_seamless_loop(y, 2.0)
write_wav(os.path.join(out_dir, 'snow_wind.wav'), y)

# birds (oiseaux) - 30s
t = t_axis(30.0)
rng = np.random.default_rng(7100)
birds = np.zeros_like(t)
for _ in range(80):
    bt = rng.random() * 29.5
    bw = 0.1 + rng.random() * 0.3
    freq = rng.uniform(1500, 4000)
    birds += np.exp(-((t - bt) / bw) ** 2) * np.sin(2 * np.pi * freq * t) * (1 + 0.5 * np.sin(2 * np.pi * 30 * t))
y = norm(bandpass(birds, 1000, 6000) * 0.4)
y = make_seamless_loop(y, 2.0)
write_wav(os.path.join(out_dir, 'birds.wav'), y)

# street_life (ambiance rue) - 30s
t = t_axis(30.0)
rng = np.random.default_rng(7200)
# Distant city hum
hum = bandpass(rng.normal(0, 1, len(t)), 80, 400) * 0.3
# Occasional distant sounds
events = np.zeros_like(t)
for _ in range(20):
    et = rng.random() * 29.5
    ew = 0.5 + rng.random() * 1.5
    events += np.exp(-((t - et) / ew) ** 2) * np.sin(2 * np.pi * rng.uniform(200, 800) * t) * 0.2
y = norm(hum + events)
y = make_seamless_loop(y, 2.0)
write_wav(os.path.join(out_dir, 'street_life.wav'), y)

# ============================================================
# AMBIENCE (ambiances intérieures)
# ============================================================
out_dir = 'public/audio/ambience/'
os.makedirs(out_dir, exist_ok=True)

# restaurant_murmur (murmures restaurant) - 60s loop
t = t_axis(60.0)
rng = np.random.default_rng(8000)
# Base murmur - bandpass vocal range
murmur = bandpass(rng.normal(0, 1, len(t)), 200, 1200)
mod = 0.4 + 0.6 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.05 * t))
# Occasional laughter, clink
events = np.zeros_like(t)
for _ in range(100):
    et = rng.random() * 59.5
    ew = 0.2 + rng.random() * 0.5
    events += np.exp(-((t - et) / ew) ** 2) * np.sin(2 * np.pi * rng.uniform(300, 1000) * t) * 0.15
y = norm((murmur * mod + events) * 0.5)
y = make_seamless_loop(y, 3.0)
write_wav(os.path.join(out_dir, 'restaurant_murmur.wav'), y)

# cutlery_clink (tintements couverts) - 30s
t = t_axis(30.0)
rng = np.random.default_rng(8100)
clinks = np.zeros_like(t)
for _ in range(200):
    ct = rng.random() * 29.5
    freq = rng.uniform(2000, 4000)
    clinks += np.exp(-((t - ct) / 0.02) ** 2) * np.sin(2 * np.pi * freq * t)
y = norm(bandpass(clinks, 1500, 6000) * 0.4)
y = make_seamless_loop(y, 1.5)
write_wav(os.path.join(out_dir, 'cutlery_clink.wav'), y)

# kitchen_hum (bruit cuisine fond) - 60s
t = t_axis(60.0)
rng = np.random.default_rng(8200)
hum = 0.3 * np.sin(2 * np.pi * 60 * t) + 0.1 * np.sin(2 * np.pi * 120 * t)
air = bandpass(rng.normal(0, 0.3, len(t)), 200, 2000) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.1 * t))
y = norm(hum + air)
y = make_seamless_loop(y, 2.0)
write_wav(os.path.join(out_dir, 'kitchen_hum.wav'), y)

print('Tous les SFX générés !')