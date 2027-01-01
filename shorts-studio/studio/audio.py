"""An original score and sound effects, synthesised from scratch, so there is no music licence to clear.

The score follows the story's beats: a bare tanpura drone, a bansuri phrase that thins out to almost
nothing at the low point, then strings and a temple bell when the miracle lands.
"""
from __future__ import annotations

import json
import subprocess
import wave
from pathlib import Path

import numpy as np

from . import story as st
from . import voice

SR = voice.SR
SA = 146.83                                    # D3 is "Sa", the home note
RATIO = dict(S=1, R=9 / 8, G=5 / 4, M=4 / 3, P=3 / 2, D=5 / 3, N=15 / 8)
rng = np.random.default_rng(11)
T = lambda d: np.arange(int(d * SR)) / SR


def hz(note: str) -> float:
    """'S', 'P', "S'" (octave up), 'P.' (octave down)."""
    return SA * RATIO[note[0]] * 2 ** (note.count("'") - note.count("."))


def band(x: np.ndarray, lo: float, hi: float) -> np.ndarray:
    n = 1 << (len(x) - 1).bit_length()             # powers of two keep the transform fast
    f = np.fft.rfftfreq(n, 1 / SR)
    return np.fft.irfft(np.fft.rfft(x, n) * np.exp(-(lo / np.maximum(f, 1)) ** 4) * np.exp(-(f / hi) ** 4), n)[:len(x)]


def smooth(x: np.ndarray, k: int) -> np.ndarray:
    """Moving average by running sum: instant even for half-second windows."""
    c = np.cumsum(np.concatenate([[0.0], np.pad(x, (k // 2, k - k // 2 - 1), "edge")]))
    return (c[k:] - c[:-k]) / k


def pluck(f: float, d: float = 5.0) -> np.ndarray:
    t, y = T(d), 0
    for k in range(1, 22):
        if f * k < 9000:
            bloom = 1 - np.exp(-t * (14 / k + 3))        # upper partials open late: the tanpura's buzz
            y = y + np.sin(2 * np.pi * f * k * t + rng.uniform(0, 6)) * k ** -.8 * bloom * np.exp(-t * (.45 + .07 * k))
    return y * .16


def flute(notes: list[tuple[str, float]], breath: float = .05) -> np.ndarray:
    """Bansuri line: glide between notes, late vibrato, breath noise."""
    f = np.concatenate([np.full(int(d * SR), hz(n)) for n, d in notes])
    k = int(.09 * SR)
    f = smooth(f, k)
    t = np.arange(len(f)) / SR
    env = np.concatenate([np.minimum(1, T(d) / .12) * np.minimum(1, (d - T(d)) / .18) * .55 + .45 for _, d in notes]) * np.minimum(1, t / .2) * np.minimum(1, (t[-1] - t) / .5)
    vib = 1 + .006 * np.sin(2 * np.pi * 5.1 * t) * np.minimum(1, t / 1.2)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    tone = np.sin(ph) + .28 * np.sin(2 * ph) + .1 * np.sin(3 * ph) + .03 * np.sin(4 * ph)
    return (tone * .32 + band(rng.standard_normal(len(f)), 900, 5000) * breath) * env


def strings(notes: list[str], d: float, swell: float = 1.5) -> np.ndarray:
    t, y = T(d), 0
    for n in notes:
        for det in (-.004, -.0015, .002, .0045):
            f = hz(n) * (1 + det)
            y = y + sum(np.sin(2 * np.pi * f * k * t + rng.uniform(0, 6)) / k ** 1.5 for k in range(1, 8))
    return y / len(notes) * .07 * np.minimum(1, t / swell) * np.minimum(1, (d - t) / 1.2)


def bell(f: float = 523.0, d: float = 5.0) -> np.ndarray:
    t = T(d)
    return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * q) for r, a, q in ((.5, .3, .5), (1, .5, .8), (1.19, .28, 1.1), (1.56, .2, 1.5), (2.0, .3, 1.7), (2.74, .16, 2.6), (3.76, .1, 4))) * .5


def noise(d, lo, hi, env):
    return band(rng.standard_normal(int(d * SR)), lo, hi) * env(T(d))


def drip(d=.5):
    t = T(d)
    return np.sin(2 * np.pi * (900 * t + 900 * t ** 2)) * np.exp(-t * 26) * .5 + noise(d, 2000, 9000, lambda t: np.exp(-t * 120)) * .4


SFX = {                                        # name: (sound, loudness, how much reverb)
    "drip": (drip, .5, .5), "drop lands": (lambda: np.pad(drip(1.2), (0, SR)) + np.pad(bell(1046, 2.2), (0, 0))[: int(2.2 * SR)] * .35, .8, .8),
    "drop falls": (lambda: np.sin(2 * np.pi * (1500 * T(.5) - 900 * T(.5) ** 2)) * np.exp(-T(.5) * 5) * .22, .8, .6),
    "steps": (lambda: np.concatenate([noise(.42, 80, 900, lambda t: np.exp(-t * 34)) for _ in range(4)]), .5, .15),
    "stumble": (lambda: noise(.7, 60, 1600, lambda t: np.exp(-t * 12)) * 1.3, .6, .2),
    "wind": (lambda: noise(3.2, 160, 900, lambda t: .6 * np.sin(np.pi * t / 3.2) ** 2 * (1 + .4 * np.sin(5 * t))), .5, .2),
    "breath": (lambda: noise(1.1, 500, 3800, lambda t: np.sin(np.pi * t / 1.1) ** 3), .16, .1),
    "clay": (lambda: noise(.5, 300, 3500, lambda t: np.exp(-t * 30)) + np.sin(2 * np.pi * 330 * T(.5)) * np.exp(-T(.5) * 22) * .4, .5, .4),
    "bell": (bell, .45, .6), "small bell": (lambda: bell(1174, 2.5), .16, .6),
    "heartbeat": (lambda: np.concatenate([np.sin(2 * np.pi * 52 * T(.28)) * np.exp(-T(.28) * 15), np.zeros(int(.02 * SR)), np.sin(2 * np.pi * 46 * T(.7)) * np.exp(-T(.7) * 11)]) * 1.1, .7, 0),
    "water": (lambda: noise(1.8, 700, 5200, lambda t: np.sin(np.pi * t / 1.8) ** .7 * (1 + .5 * np.sin(31 * t) * np.sin(13 * t))), .3, .5),
    "shimmer": (lambda: sum(np.roll(np.pad(np.sin(2 * np.pi * hz(n) * 4 * T(1.6)) * np.exp(-T(1.6) * 3), (0, SR)), int(i * .11 * SR)) for i, n in enumerate("SGPDS")) * .16, .6, .9),
    "low boom": (lambda: np.sin(2 * np.pi * (58 * T(2) - 7 * T(2) ** 2)) * np.exp(-T(2) * 2) * 1.0, .7, .3),
}
SCORE = {                                      # beat: (drone level, flute phrase, string chord)
    "hook": (1.0, [("P", .6), ("S'", 1.1)], ["S.", "P."]), "want": (.6, [("S'", .9), ("R'", .5), ("G'", 1.3)], None), "struggle": (.75, [("G'", .7), ("R'", .5), ("S'", .9), ("D", 1.2)], ["S.", "P."]),
    "low point": (.1, None, None), "turn": (.15, None, None),
    "miracle": (.9, [("P", .5), ("D", .5), ("S'", .8), ("R'", .6), ("G'", 1.6)], ["S.", "P.", "S", "G"]),
    "meaning": (.85, [("P'", 1.0), ("G'", .7), ("R'", .7), ("S'", 1.8)], ["S.", "P.", "G"]), "close": (.5, [("S'", 1.4)], ["S.", "P."]),
}


def reverb(x: np.ndarray, seconds: float = 2.4) -> np.ndarray:
    t = T(seconds)
    n = 1 << (len(x) + len(t)).bit_length()
    X, out = np.fft.rfft(x, n), []
    for _ in range(2):
        ir = band(rng.standard_normal(len(t)), 150, 6500) * np.exp(-t * 6.9 / seconds)
        out.append(np.fft.irfft(X * np.fft.rfft(ir / np.sqrt((ir ** 2).sum()), n), n)[: len(x)])
    return np.stack(out)


def _put(buf, x, at, g=1.0):
    i = int(max(0, at) * SR)
    n = min(len(x), len(buf) - i)
    if n > 0:
        buf[i:i + n] += x[:n] * g


def compose(story: dict, project: Path, native: np.ndarray | None = None) -> tuple[np.ndarray, list[dict]]:
    """Mix score, effects, speech and (optionally) the generated clip's own sound."""
    total = st.duration(story)
    n = int(total * SR)
    music, dry, wet, speech = (np.zeros(n) for _ in range(4))
    shots, level = st.timeline(story), np.zeros(n)
    beats = []                                                       # merge neighbouring shots with the same beat
    for s in shots:
        if beats and beats[-1]["beat"] == s["beat"]:
            beats[-1]["end"] = s["end"]
        else:
            beats.append(dict(beat=s["beat"], start=s["start"], end=s["end"]))
    for b in beats:
        drone, phrase, chord = SCORE[b["beat"]]
        level[int(b["start"] * SR):int(b["end"] * SR)] = drone
        d = b["end"] - b["start"]
        if phrase:
            k = min(1.35, max(.6, (d + .3) / sum(x for _, x in phrase)))
            _put(music, flute([(a, x * k) for a, x in phrase]), b["start"] + .05, .5)
        if chord:
            _put(music, strings(chord, d + 1.2), b["start"], 1.3 if b["beat"] == "miracle" else .8)
    k = int(.6 * SR)
    level = smooth(level, k)
    bed = np.zeros(n)
    for i, t in enumerate(np.arange(0, total, .78)):
        _put(bed, pluck(hz(["P.", "S", "S", "S."][i % 4])), t)
    music += bed * level * .55
    for s in shots:
        for j, name in enumerate(s.get("sfx", [])):
            make, g, w = SFX[name]
            x = make()
            _put(dry, x, s["start"] + j * .12, g * (1 - w * .5))
            _put(wet, x, s["start"] + j * .12, g * w)
    used = []
    if native is None:
        for ln in st.lines(story):
            a, src = voice.line_audio(project, ln, story["cast"])
            if a is not None:
                a = voice.even_out(a)
                a = a / max(1e-6, np.abs(a).max()) * (story["cast"][ln["who"]].get("gain", 1.0))
                _put(speech, a, ln["start"], .72)
                _put(wet, a, ln["start"], .1)
            used.append(dict(**ln, source=src, spoken=0 if a is None else round(len(a) / SR, 2),
                             runs_over=0 if a is None else round(max(0, ln["start"] + len(a) / SR - ln["end"]), 2)))
    else:
        _put(speech, native, 0, 1.0)
    k = int(.25 * SR)                                                # music steps back while someone speaks
    talk = smooth(np.abs(speech), k)
    music *= 1 - .6 * np.clip(talk / .03, 0, 1)
    room = reverb(music * .5 + wet)
    mix = np.stack([music, music]) * .6 + room * .55 + dry + speech
    fade = np.minimum(1, np.arange(n)[::-1] / (.25 * SR))
    return np.clip(np.tanh(mix * fade * .9), -1, 1), used


def save(x: np.ndarray, path: Path) -> None:
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x.T * 32767).astype("<i2").tobytes())


def master(src: Path, out: Path, lufs: float = -14, peak: float = -1.5) -> None:
    """Two-pass loudness normalisation to the level the reference videos were delivered at."""
    base = f"loudnorm=I={lufs}:TP={peak}:LRA=11"
    err = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(src), "-af", base + ":print_format=json", "-f", "null", "-"], capture_output=True, text=True, check=True).stderr
    m = json.loads(err[err.rindex("{"):err.rindex("}") + 1])
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-af",
                    f"{base}:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true",
                    "-ar", str(SR), str(out)], check=True)
