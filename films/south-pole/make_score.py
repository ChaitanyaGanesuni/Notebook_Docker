#!/usr/bin/env python3
"""A sparse score for this film, synthesised in numpy (nothing to license): held string-like chords per
section in D minor, a slow low pulse while the party walks, a thin high tone at the Pole, and a wind
bed that rises for the blizzards (the cold open, Oates, the last camp). It breathes out before each
section change so the narration's sections land in near silence.

  python3 make_score.py          (from the project folder; reads audio/timing.json, writes audio/score.wav)
"""
import json
import pathlib

import numpy as np
from scipy import signal

SR = 48000
HERE = pathlib.Path(__file__).resolve().parent
tim = json.loads((HERE / "audio" / "timing.json").read_text())
seg = {s["id"]: s for s in tim["segments"]}
TOTAL = tim["total_duration"]
N = int(TOTAL * SR)
t_all = np.arange(N) / SR
L = lambda i: seg[i]["start"]
E = lambda i: seg[i]["end"]


def hz(note):
    names = {"C": 0, "C#": 1, "Db": 1, "D": 2, "Eb": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "Ab": 8, "A": 9, "Bb": 10, "B": 11}
    n, o = note[:-1], int(note[-1])
    return 440.0 * 2 ** ((names[n] + 12 * (o + 1) - 69) / 12)


def env(a, b, att, rel, peak=1.0):
    """Gain envelope: 0 before a, rises over att, holds, falls over rel ending at b."""
    g = np.zeros(N)
    ia, ib = int(a * SR), min(int(b * SR), N)
    if ib <= ia:
        return g
    x = np.arange(ib - ia) / SR
    up = np.clip(x / att, 0, 1); dn = np.clip((b - a - x) / rel, 0, 1)
    g[ia:ib] = peak * np.minimum(up, dn) ** 1.6
    return g


def pad(freq, a, b, att=3.0, rel=3.0, gain=1.0, seed=0, bright=0.5):
    """A bowed-string-ish voice: three detuned saw-like stacks, slow vibrato, soft top."""
    rng = np.random.default_rng(seed)
    ia, ib = int(a * SR), min(int(b * SR), N)
    t = t_all[ia:ib]
    out = np.zeros(ib - ia)
    for d in (-0.07, 0.0, 0.06):
        f = freq * 2 ** (d / 12)
        vib = 1 + 0.0025 * np.sin(2 * np.pi * (4.6 + rng.uniform(-.4, .4)) * t + rng.uniform(0, 6))
        ph = 2 * np.pi * np.cumsum(f * vib) / SR
        for h in range(1, 7):
            if f * h > 3500:
                break
            out += (bright ** (h - 1)) / h * np.sin(h * ph + rng.uniform(0, 6))
    g = env(a, b, att, rel, gain)[ia:ib]
    res = np.zeros(N); res[ia:ib] = out * g / 3
    return res


def chord(notes, a, b, gain=1.0, att=3.0, rel=3.0, seed=0, bright=0.5):
    return sum(pad(hz(n), a, b, att, rel, gain / len(notes) ** 0.5, seed + i, bright) for i, n in enumerate(notes))


def pulse(a, b, period, freq=hz("D2"), gain=1.0):
    """Soft low heartbeat-like pulse (sine thump with a short decay), one every `period` seconds."""
    out = np.zeros(N); n = int(1.2 * SR); x = np.arange(n) / SR
    thump = np.sin(2 * np.pi * freq * x * (1 + 0.6 * np.exp(-x * 30))) * np.exp(-x / 0.32) * (1 - np.exp(-x * 400))
    t = a
    while t < b - 0.5:
        i = int(t * SR); j = min(i + n, N)
        out[i:j] += thump[:j - i] * gain
        t += period
    return out


def wind(gains, seed=5):
    """Wind: noise through a slowly wandering band-pass, gusting; `gains` is a [(t, g)] envelope."""
    rng = np.random.default_rng(seed)
    noise = rng.standard_normal(N)
    out = np.zeros(N)
    # three overlapping bands whose levels wander: reads as moving air, not hiss
    for k, (lo, hi, rate) in enumerate(((180, 520, 0.07), (420, 1100, 0.11), (900, 2400, 0.17))):
        sos = signal.butter(2, [lo, hi], btype="band", fs=SR, output="sos")
        b = signal.sosfilt(sos, noise if k == 0 else np.roll(noise, 9973 * k))
        lfo = 0.55 + 0.45 * np.sin(2 * np.pi * rate * t_all + rng.uniform(0, 6)) * np.sin(2 * np.pi * rate * 0.37 * t_all + rng.uniform(0, 6))
        out += b * lfo * (0.9, 0.6, 0.3)[k]
    out /= np.max(np.abs(out)) + 1e-9
    ts, gs = zip(*gains)
    return out * np.interp(t_all, ts, gs)


m = np.zeros(N)
# cold open: low D minor, open and bare
m += chord(["D2", "A2", "D3", "F3"], 0.0, L(5) - 0.6, gain=0.55, att=2.5, rel=1.6, seed=1)
m += chord(["D4"], E(4), L(5) - 0.6, gain=0.18, att=0.4, rel=1.4, seed=7, bright=0.3)      # the title tone
# the race: Bb then F, a slow pulse enters on "you are in a race"
m += chord(["Bb1", "F2", "D3", "F3"], L(5) + 0.3, L(8), gain=0.5, att=3.0, rel=2.0, seed=11)
m += chord(["F2", "C3", "A3", "C4"], L(8) - 1.0, L(11) - 0.4, gain=0.5, att=2.5, rel=1.5, seed=21)
m += pulse(seg[7]["start"] + 2.6, L(16) - 1.4, 1.5, gain=0.55)
# south: G minor climbing to Bb (the glacier), then back to D minor as five go on
m += chord(["G2", "D3", "Bb3"], L(11) - 0.2, L(13) + 0.6, gain=0.5, att=2.0, rel=2.0, seed=31)
m += chord(["Bb2", "F3", "D4"], L(13) - 0.2, L(14) + 0.8, gain=0.48, att=2.0, rel=2.0, seed=41, bright=0.55)
m += chord(["D2", "A2", "F3", "A3"], L(14) - 0.2, L(16) - 1.0, gain=0.5, att=2.0, rel=1.2, seed=51)
# the Pole: a cold cluster and a thin high tone that does not resolve
m += chord(["D2", "A2", "E3", "F3"], L(16) + 0.2, L(19) + 0.5, gain=0.5, att=3.0, rel=2.5, seed=61)
m += chord(["E5"], L(17), L(19), gain=0.08, att=2.0, rel=2.5, seed=67, bright=0.2)
m += chord(["Bb1", "F2", "D3"], L(19) - 0.5, L(22), gain=0.45, att=2.5, rel=2.0, seed=71)
m += chord(["G1", "D2", "Bb2", "D3"], L(22) - 0.5, L(24) - 0.6, gain=0.48, att=2.0, rel=1.4, seed=81)
# the march home: low G minor, the pulse slower now
m += chord(["G1", "D2", "Bb2"], L(24) + 0.2, L(27), gain=0.45, att=3.0, rel=2.5, seed=91)
m += pulse(L(24) + 1.0, L(28), 2.2, freq=hz("G1") * 2, gain=0.45)
m += chord(["Eb2", "Bb2", "G3"], L(27) - 0.6, L(30) - 0.5, gain=0.45, att=2.5, rel=2.0, seed=101)
# eleven miles: only an open fifth, then nothing under the last words
m += chord(["D2", "A2"], L(30) + 0.2, L(33) - 0.2, gain=0.42, att=2.5, rel=1.6, seed=111)
# the close: Bb, then a D minor that opens and fades with the picture
m += chord(["Bb1", "F2", "D3", "F3"], L(34) - 0.2, L(36), gain=0.46, att=3.0, rel=2.0, seed=121)
m += chord(["D2", "A2", "D3", "F3", "A3"], L(36) - 0.4, TOTAL, gain=0.5, att=2.0, rel=3.4, seed=131)
m += chord(["A4"], L(37), TOTAL, gain=0.07, att=1.5, rel=3.0, seed=137, bright=0.2)

# gentle low-pass on the whole pad bed: warm, out of the voice's way
m = signal.sosfilt(signal.butter(2, 2200, fs=SR, output="sos"), m)
m /= np.max(np.abs(m)) + 1e-9

w = wind([(0, 0.0), (0.6, 0.3), (L(1) - 0.6, 0.3), (L(1) + 0.4, 0.75), (E(4), 0.6), (L(5) - 0.4, 0.35), (L(5) + 1.5, 0.08), (L(29) - 0.6, 0.08), (L(29) + 0.5, 0.55),
          (E(29) + 0.4, 0.25), (L(30), 0.1), (L(31) - 0.2, 0.15), (L(31) + 0.8, 0.8), (E(31), 0.65), (L(32) + 0.8, 0.25),
          (L(33), 0.12), (E(33) + 0.3, 0.0), (L(34) + 1.0, 0.0), (L(34) + 3.0, 0.06), (TOTAL - 3, 0.1), (TOTAL, 0.0)])

# stereo: pad slightly widened by a short delay, wind decorrelated
left = 0.8 * m + 0.55 * w
right = 0.8 * np.roll(m, int(0.011 * SR)) + 0.55 * np.roll(w, int(0.37 * SR))
st = np.stack([left, right], 1)
st *= 0.89 / (np.max(np.abs(st)) + 1e-9)
fade = int(0.05 * SR); st[:fade] *= np.linspace(0, 1, fade)[:, None]; st[-fade:] *= np.linspace(1, 0, fade)[:, None]

from scipy.io import wavfile  # noqa: E402
out = HERE / "audio" / "score.wav"
wavfile.write(out, SR, (st * 32767).astype(np.int16))
print(f"score: {out} ({TOTAL:.1f}s)")
