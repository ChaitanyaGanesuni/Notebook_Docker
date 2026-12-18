"""Synthesize original music + SFX for the Abhimanyu motion comic and mix with narration."""
import numpy as np, wave, sys
from scipy.signal import butter, sosfilt, fftconvolve

SR = 44100
T = 50.0
N = int(SR * T)
rng = np.random.default_rng(7)
S = sys.argv[1]

def t_(d): return np.arange(int(SR * d)) / SR
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x)
def add(buf, sig, at, g=1.0):
    i = int(at * SR); j = min(N, i + len(sig))
    if i < N: buf[:, i:j] += g * sig[..., : j - i]
def st(x, pan=0.0):  # mono -> stereo
    return np.vstack([x * (1 - pan) ** 0.5 * 0.9 + 0.1 * x, x * (1 + pan) ** 0.5 * 0.9 + 0.1 * x]) / 1.2
def read_wav(p):
    with wave.open(p) as w:
        sr = w.getframerate(); a = np.frombuffer(w.readframes(w.getnframes()), np.int16) / 32768.0
    if sr != SR:
        a = np.interp(np.arange(0, len(a), sr / SR), np.arange(len(a)), a)
    return a

# Shot timeline (seconds): part 1 then part 2
shots = [0, 4, 9, 14, 20, 25, 30, 35, 40, 46, 50]

# ---------- intensity curve for music ----------
keys = [(0, .35), (4, .4), (9, .6), (14, .75), (19.5, .9), (20, 1.0), (25, .8), (29.8, .9),
        (30.2, .3), (35, .7), (40, 1.0), (46, .5), (50, 0.0)]
tt = np.arange(N) / SR
inten = np.interp(tt, [k[0] for k in keys], [k[1] for k in keys])

music = np.zeros((2, N)); sfx = np.zeros((2, N))

# ---------- drone / strings (D Bhairav-ish: D Eb F# G A Bb C#) ----------
def saw(f, d):
    x = t_(d); s = np.zeros_like(x)
    for det in (-0.12, 0, 0.12):
        ph = (x * f * (1 + det / 100)) % 1.0
        s += 2 * ph - 1
    return s / 3
D2 = 73.42
drone = lp(saw(D2, T) + 0.6 * saw(D2 * 1.5, T) + 0.4 * saw(D2 * 2, T), 600, 4)
drone *= 0.18 * (0.5 + 0.5 * inten)
music += st(drone)
# tanpura-like shimmer
x = t_(T)
tan = sum(np.sin(2 * np.pi * D2 * 2 * k * x) / k for k in range(1, 8)) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.6 * x))
music += st(0.025 * tan, 0.3)

# string swells on chord changes (Dm -> Bb -> C# dim feel -> D)
chords = [(0, [146.8, 220.0, 293.7]), (9, [116.5, 174.6, 233.1]), (14, [146.8, 185.0, 220.0]),
          (20, [146.8, 220.0, 293.7]), (25, [155.6, 233.1, 311.1]), (30, [116.5, 146.8, 174.6]),
          (35, [138.6, 196.0, 277.2]), (40, [146.8, 220.0, 293.7]), (46, [146.8, 220.0, 293.7])]
for i, (at, fs) in enumerate(chords):
    d = (chords[i + 1][0] if i + 1 < len(chords) else T) - at
    env = np.minimum(1, t_(d) / 1.2) * np.minimum(1, (d - t_(d)) / 0.8)
    s = sum(saw(f, d) for f in fs) / len(fs)
    s = lp(s, 1800, 2) * env
    music[:, int(at * SR):int(at * SR) + len(s)] += st(0.16 * s * (0.4 + 0.6 * inten[int(at * SR):int(at * SR) + len(s)]), 0.2 * (-1) ** i)

# ---------- drums ----------
def drum(f0, f1, dec, noise=0.3, d=0.6):
    x = t_(d); f = f1 + (f0 - f1) * np.exp(-x * 25)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-x / dec) + noise * lp(rng.standard_normal(len(x)), 2500) * np.exp(-x / 0.03)
    return s
boom = drum(110, 45, 0.35, 0.4, 1.2)      # taiko / dhol bass
dhol_hi = drum(320, 200, 0.08, 0.6, 0.3)  # dhol treble side
tick = hp(rng.standard_normal(int(0.05 * SR)), 3000) * np.exp(-t_(0.05) / 0.01)
bpm = 100; beat = 60 / bpm
for b in range(int(T / beat * 2)):
    at = b * beat / 2
    if at >= 46.5: break
    k = inten[int(at * SR)]
    step = b % 8
    if 30.0 <= at < 31.5: continue  # silence after the bow breaks
    if step in (0, 3, 6): add(music, st(boom), at, 0.55 * k)
    if k > 0.55 and step in (2, 5, 7): add(music, st(dhol_hi, 0.4), at, 0.35 * k)
    if k > 0.7: add(music, st(tick, -0.5), at, 0.15 * k)
# big accent hits
big = drum(90, 35, 0.9, 0.8, 2.5)
for at in (0.0, 4.0, 9.0, 14.0, 20.0, 25.0, 35.0, 40.0, 46.0):
    add(music, st(big), at, 0.8)

# ---------- bansuri-like flute melody ----------
def flute(f, d):
    x = t_(d); vib = 1 + 0.006 * np.sin(2 * np.pi * 5.2 * x) * np.minimum(1, x / 0.4)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    tone = np.sin(ph) + 0.25 * np.sin(2 * ph) + 0.08 * np.sin(3 * ph)
    breath = bp(rng.standard_normal(len(x)), f * 0.9, f * 3) * 0.15
    env = np.minimum(1, x / 0.12) * np.minimum(1, (d - x) / 0.25)
    return (tone + breath) * env
D5 = 587.3; sc = {'S': 1, 'r': 16/15, 'G': 5/4, 'm': 4/3, 'P': 3/2, 'd': 8/5, 'N': 15/8, 'S2': 2}
mel1 = [('P', .8), ('d', .4), ('P', .8), ('m', .4), ('G', 1.2), ('r', .6), ('S', 1.8)]
mel2 = [('S', .6), ('r', .6), ('G', .6), ('m', .9), ('P', 1.5), ('d', .6), ('N', .6), ('S2', 2.4)]
mel3 = [('S2', 1.0), ('N', .5), ('d', .5), ('P', 1.2), ('m', .6), ('G', .6), ('r', .8), ('S', 3.0)]
def play(m, at, g, oct=1.0):
    for n, d in m:
        add(music, st(flute(D5 * sc[n] * oct / 2, d + 0.1), 0.25), at, g); at += d
play(mel1, 0.6, 0.10)
play(mel2, 9.2, 0.08)
play(mel1, 25.5, 0.07)
play(mel3, 40.5, 0.11)
play(mel3, 46.0 - 0.2, 0.0)  # (placeholder; keep length)
play([('P', 1.0), ('m', .5), ('G', .5), ('r', .8), ('S', 1.8)], 46.0, 0.10)

# brass swell (low saws, bright) on peaks
for at, d in ((18.5, 6.0), (38.5, 7.0)):
    x = t_(d); env = np.minimum(1, x / 1.5) * np.minimum(1, (d - x) / 1.0)
    raw = saw(146.8, d) + saw(220, d) + 0.5 * saw(293.7, d)
    m = np.minimum(1, x / 2)
    s = (lp(raw, 1200, 2) * (1 - m) + lp(raw, 2700, 2) * m) * env
    add(music, st(s / 2.5), at, 0.22)

# ---------- SFX ----------
wind = lp(rng.standard_normal(N), 500) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.13 * tt))
sfx += st(0.06 * wind / np.abs(wind).max() * 3, 0.0)

def conch(at, d=2.8):
    x = t_(d); env = np.minimum(1, x / 0.6) * np.minimum(1, (d - x) / 0.8)
    f = 233 * (1 + 0.01 * np.sin(2 * np.pi * 4 * x))
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = sum(np.sin(k * ph) / k ** 1.2 for k in range(1, 9)) + 0.2 * bp(rng.standard_normal(len(x)), 300, 2000)
    add(sfx, st(lp(s, 2500) * env, -0.3), at, 0.12)
conch(0.3); conch(25.2)

hoof = lp(rng.standard_normal(int(0.07 * SR)), 900) * np.exp(-t_(0.07) / 0.015)
def gallop(a, b, g):
    at = a
    while at < b:
        for off in (0, 0.09, 0.17):
            add(sfx, st(hoof, 0.2), at + off, g * (0.8 + 0.4 * rng.random()))
        at += 0.42
gallop(0.0, 4.0, 0.35); gallop(9.0, 14.0, 0.55); gallop(14.0, 20.0, 0.2); gallop(20.0, 25.0, 0.5)
# wheel rumble
rum = lp(rng.standard_normal(int(5 * SR)), 120) * 2
add(sfx, st(rum * np.minimum(1, t_(5) / 1)), 9.0, 0.25)

def whoosh(at, d=0.6, g=0.5, pan=0.6):
    x = t_(d); n = rng.standard_normal(len(x))
    out = np.zeros_like(x); seg = 512
    for i in range(0, len(x), seg):
        fc = 400 + 5000 * (i / len(x))
        out[i:i+seg] = bp(n[i:i+seg+0], fc * 0.6, min(fc * 1.6, 18000))[:len(out[i:i+seg])]
    env = np.sin(np.pi * x / d) ** 2
    add(sfx, st(out * env * 3, pan), at, g)
def crackle(at, d, g):
    x = t_(d); s = np.zeros_like(x)
    for i in rng.integers(0, len(x), int(d * 120)): s[i] = rng.uniform(-1, 1)
    add(sfx, st(hp(s, 2000) * 4, 0.3), at, g)
def creak(at, d=1.2, g=0.18):
    x = t_(d); f = 90 + 40 * x / d
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sign(np.sin(ph)) * (0.5 + 0.5 * np.sin(2 * np.pi * 23 * x))
    add(sfx, st(bp(s, 300, 2500) * np.minimum(1, (d - x) / 0.2), -0.2), at, g)
def explosion(at, g=0.9, d=2.5):
    x = t_(d); s = lp(rng.standard_normal(len(x)), 900) * np.exp(-x / 0.6) * 2
    s += np.sin(2 * np.pi * (60 - 20 * x) * x) * np.exp(-x / 0.5)
    add(sfx, st(s), at, g); crackle(at + 0.1, 1.5, 0.25)
def snap(at, g=0.8):
    x = t_(0.25); s = hp(rng.standard_normal(len(x)), 1500) * np.exp(-x / 0.02) * 2
    s += lp(rng.standard_normal(len(x)), 600) * np.exp(-x / 0.06)
    add(sfx, st(s), at, g)
def thud(at, g=0.6):
    x = t_(0.8); s = np.sin(2 * np.pi * 55 * x) * np.exp(-x / 0.15) + lp(rng.standard_normal(len(x)), 400) * np.exp(-x / 0.1)
    add(sfx, st(s), at, g)

creak(14.6); crackle(15.8, 3.5, 0.15)              # draw + arrowheads igniting
for o in (0, 0.07, 0.14): whoosh(19.3 + o, 0.7, 0.45)  # release of 3 arrows
explosion(20.0, 1.0); explosion(20.4, 0.6)        # first ring breaks
for k in range(9): whoosh(25.3 + k * 0.5, 0.45, 0.3, (-1) ** k * 0.7)  # rapid fire inside
for k in range(6): crackle(25.6 + k * 0.7, 0.3, 0.2)
whoosh(29.5, 0.5, 0.5); snap(30.0, 1.0)            # bow breaks
thud(35.2, 0.7); creak(35.8, 1.5, 0.2); thud(37.2, 0.5)  # wreck + wheel heave
explosion(40.0, 0.45, 2.0)                          # hero accent
# wind swell at the end
sw = lp(rng.standard_normal(int(4.5 * SR)), 700) * np.sin(np.pi * t_(4.5) / 4.5)
add(sfx, st(sw * 1.5, 0), 45.5, 0.25)

# ---------- narration ----------
vo = np.zeros(N)
starts = [0.6, 4.3, 9.3, 14.4, 20.6, 25.4, 30.6, 35.4, 40.6]
for i, at in enumerate(starts, 1):
    a = read_wav(f"{S}/vo/l{i}.wav")
    i0 = int(at * SR); vo[i0:i0 + len(a)] += a[: N - i0]
# slight warmth + room reverb
vo = lp(vo, 7000) + 0.25 * lp(vo, 300)
ir = rng.standard_normal(int(1.2 * SR)) * np.exp(-t_(1.2) / 0.25) * 0.02
vo = vo + 0.35 * fftconvolve(vo, ir)[:N]
vo = vo / np.abs(vo).max() * 0.9

# ducking: music down under the voice
envv = np.convolve(np.abs(vo), np.ones(4410) / 4410, 'same')
duck = 1 - 0.5 * np.clip(envv / (envv.max() * 0.3), 0, 1)
music *= duck
music = music / np.abs(music).max() * 0.6
sfx = sfx / np.abs(sfx).max() * 0.55

mix = music + sfx + st(vo) * 1.15
# master: fade in/out + soft clip
fade = np.minimum(1, tt / 0.3) * np.minimum(1, (T - tt) / 2.5)
mix = np.tanh(mix * fade * 1.1)
mix = mix / np.abs(mix).max() * 0.95
pcm = (mix.T * 32767).astype(np.int16)
with wave.open(f"{S}/soundtrack.wav", 'w') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print("ok")
