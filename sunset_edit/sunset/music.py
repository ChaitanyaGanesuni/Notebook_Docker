"""Original score and sound design.

The piece was written for this edit: 72 BPM, D major, one harmony per bar. 72 BPM is chosen so that one
beat is exactly 25 frames at 30 fps, which puts every cut on a beat to the frame.

Sources, all free to use commercially:
  * piano   - Salamander Grand Piano V3 by Alexander Holm (CC BY 3.0), real recorded samples
  * strings - MuseScore General SoundFont (MIT), played by FluidSynth
  * pad and ocean - synthesised here
  * shore ambience - grains from the few voice-free seconds of the original clip
"""
from __future__ import annotations
import logging, subprocess
from pathlib import Path
import mido
import numpy as np
import soundfile as sf
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt, sosfiltfilt

log = logging.getLogger("sunset.music")
SR, BPM = 48000, 72.0
BEAT = 60 / BPM
BAR = 4 * BEAT
NOTE = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}


def midi(name: str) -> int:
    return NOTE[name[:-1]] + 12 * (int(name[-1]) + 1)


# bar -> (bass, left-hand figure in eighths, melody [(beat, length, note)], string voicing, intensity 0..1)
SCORE = {
    1:  ("D2",  ["D3", None, "A3", None, "E4", None, "A3", None], [(0, 1.5, "F#5"), (1.5, .5, "E5"), (2, 2, "D5")], ["D3", "A3", "F#4"], .16),
    2:  ("C#2", ["C#3", None, "A3", None, "E4", None, "A3", None], [(0, 1.5, "E5"), (1.5, .5, "D5"), (2, 1, "C#5"), (3, 1, "A4")], ["C#3", "A3", "E4"], .20),
    3:  ("B1",  ["B2", "F#3", "D4", "F#3", "A3", "F#3", "D4", "F#3"], [(0, 1.5, "D5"), (1.5, .5, "C#5"), (2, 1, "B4"), (3, 1, "F#5")], ["B2", "F#3", "D4", "A4"], .30),
    4:  ("G1",  ["G2", "D3", "B3", "D3", "F#3", "D3", "B3", "D3"], [(0, 2, "A5"), (2, 1, "F#5"), (3, 1, "D5")], ["G2", "D3", "B3", "F#4"], .36),
    5:  ("F#1", ["F#2", "D3", "A3", "D3", "F#3", "A3", "D4", "A3"], [(0, 1.5, "F#5"), (1.5, .5, "A5"), (2, 2, "D6")], ["F#2", "D3", "A3", "F#4"], .46),
    6:  ("E1",  ["E2", "B2", "G3", "B3", "A2", "E3", "C#4", "E4"], [(0, 1, "B5"), (1, 1, "G5"), (2, 1, "E5"), (3, .5, "A5"), (3.5, .5, "B5")], ["E2", "B2", "G3", "E4"], .58),
    7:  ("G1",  ["G2", "D3", "B3", "D4", "G4", "D4", "B3", "D3"], [(0, 1.5, "D6"), (1.5, .5, "B5"), (2, 1, "A5"), (3, 1, "B5")], ["G2", "D3", "B3", "G4", "D5"], .82),
    8:  ("A1",  ["A2", "E3", "C#4", "E4", "A4", "E4", "C#4", "E3"], [(0, 1.5, "C#6"), (1.5, .5, "A5"), (2, 2, "E6")], ["A2", "E3", "C#4", "A4", "E5"], .92),
    9:  ("B1",  ["B2", "F#3", "D4", "F#4", "B4", "F#4", "D4", "F#3"], [(0, 1.5, "F#6"), (1.5, .5, "E6"), (2, 1, "D6"), (3, .5, "C#6"), (3.5, .5, "D6")], ["B2", "F#3", "D4", "B4", "F#5"], 1.0),
    10: ("G1",  ["G2", "D3", "B3", "D4", "F#2", "D3", "A3", "D4"], [(0, 2, "B5"), (2, 1, "A5"), (3, 1, "F#5")], ["G2", "D3", "B3", "G4", "D5"], .80),
    11: ("E1",  ["E2", "B2", "G3", "B3", "F#4", "B3", "G3", "B2"], [(0, 1.5, "G5"), (1.5, .5, "F#5"), (2, 1, "E5"), (3, 1, "D5")], ["E2", "B2", "G3", "D4"], .50),
    12: ("A1",  ["A2", None, "E3", None, "D4", None, "C#4", None], [(0, 2, "E5"), (2, 1, "D5"), (3, 1, "C#5")], ["A2", "E3", "D4"], .32),
    13: ("D2",  ["D3", None, "A3", None, "E4", None, "F#4", None], [(0, 2, "D5"), (2, 2, "A5")], ["D3", "A3", "F#4"], .22),
    14: ("D2",  ["D3", None, None, None, None, None, None, None], [(0, 4, "F#5")], ["D3", "A3", "D4"], .12),
}
SECOND_HALF = {6: ["A2", "E3", "C#4", "E4"], 10: ["F#2", "D3", "A3", "F#4", "D5"], 12: ["A2", "E3", "C#4"]}


class Piano:
    """Sample player: nearest recorded note, resampled by at most a semitone and a half."""
    def __init__(self, root: Path):
        self.cache, self.files = {}, {}
        for layer in (4, 7, 10):
            d = next(Path(root).glob(f"audio-samples-piano-velocity{layer}-*/package/audio"))
            self.files[layer] = {midi(f.stem.split("v")[0]): f for f in d.glob("*.ogg")}

    def note(self, m: int, vel: float) -> np.ndarray:
        layer = 4 if vel < .42 else 7 if vel < .74 else 10
        if (m, layer) not in self.cache:
            base = min(self.files[layer], key=lambda k: abs(k - m))
            x, sr = sf.read(self.files[layer][base], always_2d=True)
            ratio = 2 ** ((m - base) / 12)
            n = int(len(x) / ratio * SR / sr)
            t = np.linspace(0, len(x) - 1, n)
            y = np.stack([np.interp(t, np.arange(len(x)), x[:, c]) for c in (0, -1)], 1)
            on = int(np.argmax(np.abs(y).max(1) > .02 * np.abs(y).max()))        # trim leading silence so attacks sit on the beat
            y = y[max(0, on - 48):]
            self.cache[m, layer] = y / (np.sqrt((y[: SR // 2] ** 2).mean()) + 1e-9)
        return self.cache[m, layer]


def _piano(bars, gain_of, piano, n, rng):
    out = np.zeros((n, 2))
    lp = lambda fc: butter(1, fc, "low", fs=SR, output="sos")

    def play(t, m, vel, end):
        x = piano.note(m, vel)
        a = max(0, int((t + rng.normal(0, .005)) * SR))
        e = min(len(x), int((end - t + .5) * SR), n - a)
        if e <= 0:
            return
        y = x[:e].copy()
        rel = min(e, int(.5 * SR))
        y[-rel:] *= np.cos(np.linspace(0, np.pi / 2, rel))[:, None] ** 2          # damper falls with the pedal change
        y = sosfilt(lp(1500 + 7000 * vel), y, axis=0)                              # soft notes are felt-dark
        pan = np.clip((m - 64) / 90, -.3, .3)
        out[a:a + e] += y * (.10 * vel ** 1.25) * np.array([1 - pan, 1 + pan])

    for i, b in enumerate(bars):
        bass, left, mel, _, _ = SCORE[b]
        k, t0 = gain_of(i, b), i * BAR
        end = t0 + BAR + (.06 if i + 1 < len(bars) else 5.0)
        play(t0, midi(bass) + (12 if k < .3 else 0), .34 + .40 * k, end)
        if k > .7:
            play(t0, midi(bass) + 12, .30 + .34 * k, end)
        for j, name in enumerate(left):
            if name and not (j == 0 and k < .3):
                play(t0 + j * BEAT / 2, midi(name), (.24 + .30 * k) * (1.08 if j % 4 == 0 else .94) * rng.uniform(.94, 1.06), end)
        for bt, ln, name in mel:
            v = (.50 + .32 * k) * (1.05 if bt == 0 else .95) * rng.uniform(.96, 1.04)
            last = t0 + (bt + ln) * BEAT
            play(t0 + bt * BEAT, midi(name), v, max(end, last))
            if k > .7:
                play(t0 + bt * BEAT + .012, midi(name) - 12, v * .72, max(end, last))
    return out


def _strings(bars, gain_of, sf2: Path, n, tmp: Path):
    """String ensemble with expression swells, rendered by FluidSynth from a generated MIDI file."""
    mf = mido.MidiFile(ticks_per_beat=480)
    tr = mido.MidiTrack()
    mf.tracks.append(tr)
    tr.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(BPM)))
    ev = []
    for ch, prog in ((0, 49), (1, 48)):                                            # slow strings + ensemble
        ev.append((0, 0, mido.Message("program_change", channel=ch, program=prog)))
    levels = [gain_of(i, b) for i, b in enumerate(bars)] + [0.0]
    for i, b in enumerate(bars):
        k, v0 = levels[i], i * 1920
        for s in range(32):                                                       # CC11 follows a line through the bar intensities
            x = k + (levels[i + 1] - k) * s / 32
            cc = int(np.clip(18 + 104 * x ** .8, 0, 122))
            for ch in (0, 1):
                ev.append((v0 + s * 60, 1, mido.Message("control_change", channel=ch, control=11, value=cc)))
        if k < .18 and i == 0:
            continue
        halves = [(0, 1920, SCORE[b][3])] if b not in SECOND_HALF else [(0, 960, SCORE[b][3]), (960, 1920, SECOND_HALF[b])]
        for a, z, chord in halves:
            for q, name in enumerate(chord):
                ch = 1 if (k > .7 and q >= len(chord) - 2) else 0
                ev.append((v0 + a, 2, mido.Message("note_on", channel=ch, note=midi(name), velocity=int(52 + 44 * k))))
                ev.append((v0 + z + 50, 0, mido.Message("note_off", channel=ch, note=midi(name), velocity=0)))
    ev.sort(key=lambda e: (e[0], e[1]))
    now = 0
    for t, _, m in ev:
        tr.append(m.copy(time=t - now))
        now = t
    mid, wav = tmp / "strings.mid", tmp / "strings.wav"
    mf.save(mid)
    subprocess.run(["fluidsynth", "-ni", "-R", "0", "-C", "0", "-g", "0.5", "-r", str(SR), "-F", str(wav), str(sf2), str(mid)],
                   check=True, capture_output=True)
    x, sr = sf.read(wav, always_2d=True)
    assert sr == SR
    y = np.zeros((n, 2))
    m = min(n, len(x))
    y[:m] = x[:m]
    return sosfiltfilt(butter(1, 5200, "low", fs=SR, output="sos"), y, axis=0)


def _pad(bars, gain_of, n, rng):
    """Slow detuned sine pad an octave around the harmony: the 'air' behind the piano."""
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    for i, b in enumerate(bars):
        a = max(0, i * BAR - .9)
        z = min(n / SR, (i + 1) * BAR + 1.4 + (3 if i == len(bars) - 1 else 0))
        sl = slice(int(a * SR), int(z * SR))
        tt = t[sl]
        env = np.sin(np.clip((tt - a) / 1.8, 0, 1) * np.pi / 2) ** 2 * np.sin(np.clip((z - tt) / 2.3, 0, 1) * np.pi / 2) ** 2
        for name in SCORE[b][3][:4]:
            f = 440 * 2 ** ((midi(name) + 12 - 69) / 12)
            for c in (0, 1):
                for d in (-1.6, 1.3):
                    ph = rng.uniform(0, 2 * np.pi)
                    w = 2 * np.pi * f * (1 + d * (1 if c else -1) * 6e-4) * tt + ph + .25 * np.sin(2 * np.pi * .21 * tt + ph)
                    out[sl, c] += env * (np.sin(w) + .22 * np.sin(2 * w + 1) + .07 * np.sin(3 * w)) * (.5 + .5 * gain_of(i, b))
    return out


def _reverb(x, rng, rt=3.4, pre=.028):
    n = int(rt * 1.15 * SR)
    t = np.arange(n) / SR
    wet = np.zeros((n, 2))
    edges = (120, 400, 1200, 3500, 9000)
    for lo, hi, r in zip(edges, edges[1:], (1.0, 1.0, .72, .42)):                   # highs die first, as in a real hall
        band = sosfilt(butter(2, [lo, hi], "band", fs=SR, output="sos"), rng.normal(size=(n, 2)), axis=0)
        wet += band * np.exp(-6.9 * t / (rt * r))[:, None]
    wet *= (1 - np.exp(-t / .012))[:, None]
    wet /= np.sqrt((wet ** 2).sum(0))
    ir = np.vstack([np.zeros((int(pre * SR), 2)), wet])
    return np.stack([fftconvolve(x[:, c], ir[:, c])[: len(x)] for c in (0, 1)], 1)


def _ocean(n, rng):
    """Synthesised surf: overlapping swells, each a dark roll that brightens into a receding hiss."""
    pink = np.cumsum(rng.normal(size=(n, 2)), 0)
    pink = sosfiltfilt(butter(1, 60, "high", fs=SR, output="sos"), pink, axis=0)
    pink /= pink.std()
    white = rng.normal(size=(n, 2))
    roll = sosfilt(butter(2, [90, 520], "band", fs=SR, output="sos"), pink, axis=0)
    wash = sosfilt(butter(2, [500, 2600], "band", fs=SR, output="sos"), white, axis=0)
    foam = sosfilt(butter(2, [2600, 8500], "band", fs=SR, output="sos"), white, axis=0)
    for b in (roll, wash, foam):
        b /= b.std()
    t = np.arange(n) / SR
    er, ew, ef = (np.full((n, 2), v) for v in (.30, .10, .04))
    at = -3.0
    while at < n / SR:
        size, rise, fall, pan = rng.uniform(.6, 1.0), rng.uniform(1.8, 2.8), rng.uniform(2.6, 4.2), rng.uniform(-.35, .35)
        u = t - at
        for env, delay, k, f in ((er, 0, .8, .8), (ew, .5, .75, 1.0), (ef, 1.0, .5, 1.25)):
            s = np.where(u < rise + delay, np.exp(-((u - rise - delay) / (rise * .45)) ** 2), np.exp(-np.clip(u - rise - delay, 0, None) / (fall * f * .5)))
            env += (k * size * s)[:, None] * np.array([1 - pan, 1 + pan])
        at += rng.uniform(4.6, 7.2)
    return .5 * roll * er + .30 * wash * ew + .12 * foam * ef


def _shore(source: Path, windows, n, rng):
    """Granular bed from the voice-free seconds of the original recording (wind rumble filtered out)."""
    if not source or not Path(source).exists():
        log.warning("source has no audio; using synthesised ocean only")
        return np.zeros((n, 2))
    x, sr = sf.read(source, always_2d=True)
    x = sosfiltfilt(butter(4, [260, 9000], "band", fs=sr, output="sos"), x[:, [0, -1]], axis=0)
    g = int(.9 * SR)
    win = np.hanning(g)[:, None]
    out = np.zeros((n + g, 2))
    for a in range(0, n, g // 3):
        lo, hi = windows[rng.integers(len(windows))]
        s = int(rng.uniform(lo, hi - .9) * SR)
        seg = x[s:s + g]
        if len(seg) == g:
            out[a:a + g] += seg[:, ::rng.choice([-1, 1])] * win / (np.sqrt((seg ** 2).mean()) + 1e-9)
    return out[:n] / 1.3


def compose(bars, out: Path, assets: dict, source_wav: Path | None, windows, lufs: float,
            intensity: dict | None = None, loop: bool = False, tail: float = 0.0, seed: int = 7):
    """Render one arrangement. `bars` is a list of bar numbers from SCORE."""
    tmp = out.parent / (out.stem + "_stems")
    tmp.mkdir(parents=True, exist_ok=True)
    intensity = intensity or {}
    gain_of = lambda i, b: intensity.get(i, SCORE[b][4])
    dur = len(bars) * BAR + tail
    n = int(round((dur + (6.0 if loop else 0)) * SR))
    R = lambda k: np.random.default_rng(seed + k)
    norm = lambda x: x / (np.abs(x).max() + 1e-9)
    piano = _piano(bars, gain_of, Piano(assets["piano"]), n, R(1))
    strings = _strings(bars, gain_of, Path(assets["sf2"]), n, tmp)
    pad = _pad(bars, gain_of, n, R(2))
    music = norm(piano) * .62 + norm(strings) * .40 + norm(pad) * .11
    send = norm(piano) * .30 + norm(strings) * .30 + norm(pad) * .08
    music += _reverb(sosfilt(butter(1, 180, "high", fs=SR, output="sos"), send, axis=0), R(3)) * .55
    sea = _ocean(n, R(4)) * .075 + _shore(source_wav, windows, n, R(5)) * .012
    lev = np.array([gain_of(i, b) for i, b in enumerate(bars)] + [0.0])
    duck = np.interp(np.arange(n) / SR, np.arange(len(lev)) * BAR, 1.15 - .55 * lev)   # sea steps back as the strings arrive
    ride = 10 ** (np.interp(np.arange(n) / SR, np.arange(len(lev)) * BAR, np.interp(lev, [0, .2, .9], [4.5, 4.0, 0])) / 20)   # fader ride: quiet bars stay audible on a phone
    db = lambda v: 20 * np.log10(np.sqrt((v ** 2).mean()) + 1e-9)
    for q in {0, int(np.argmax(lev)), len(bars) - 2}:
        k = slice(int(q * BAR * SR), int((q + 1) * BAR * SR))
        log.info("  bar %2d: music %.1f dB, ocean %.1f dB", q + 1, db(music[k]), db((sea * duck[:, None])[k]))
    mix = (music + sea * duck[:, None]) * ride[:, None]
    mid = mix.mean(1, keepdims=True)
    mix = mid + .62 * (mix - mid)                                                       # keep it wide on headphones, solid in mono
    if loop:
        m = int(round(dur * SR))
        mix[: n - m] += mix[m:n] * np.linspace(1, 0, n - m)[:, None] ** .5              # fold the ring-out into the start
        mix = mix[:m]
    else:
        k = int(.25 * SR)
        mix[:k] *= np.linspace(.0, 1, k)[:, None] ** .4
        k = int((tail + BAR * .75) * SR)
        mix[-k:] *= np.cos(np.linspace(0, np.pi / 2, k))[:, None] ** 1.3
    raw = tmp / "mix.wav"
    sf.write(raw, norm(mix) * .7, SR, subtype="FLOAT")
    master(raw, out, lufs)
    for name, x in (("piano", piano), ("strings", strings), ("pad", pad), ("sea", sea)):
        sf.write(tmp / f"{name}.wav", norm(x) * .7, SR, subtype="PCM_16")
    log.info("score: %d bars, %.2f s -> %s", len(bars), dur, out.name)
    return out


def master(src: Path, out: Path, lufs: float, tp: float = -1.5):
    """Gentle bus EQ, then level to target loudness with a true-peak limiter (two-pass, constant gain)."""
    import re
    eq = "highpass=f=28,equalizer=f=320:t=q:w=1.0:g=-1.5,highshelf=f=7000:g=1.5"
    measure = lambda p, f: float(re.findall(r"I:\s+(-?[\d.]+) LUFS", subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", str(p), "-af", f"{f}ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr)[-1])
    gain = lufs - measure(src, eq + ",")
    for _ in range(3):
        af = f"{eq},volume={gain:.2f}dB,aresample=192000,alimiter=limit={10 ** (tp / 20):.4f}:attack=4:release=120:level=false,aresample=48000"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-af", af, "-c:a", "pcm_s24le", str(out)], check=True)
        err = lufs - measure(out, "")
        if abs(err) < .2:
            break
        gain += err
