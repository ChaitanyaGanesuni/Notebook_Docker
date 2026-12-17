#!/usr/bin/env python3
"""The Short's soundtrack, built for Shorts: a cold-open hook, a processed upfront voice, a real score that ducks
under the voice and drops out at the two hush points, and real sound effects on their words.

    python3 mix_viral.py            # writes audio/mix_final.m4a (and shifts the timeline once for the cold open)

Inputs (made in ElevenLabs, see audio/sfx/README.md): audio/music/score.mp3 and audio/sfx/*.mp3, plus the narration
and timing from `toon_short.py voice`. Run `toon_short.py render` afterwards; it uses audio/mix_final.m4a.

The cold open: the narration and every timing are pushed back by LEAD seconds (once; audio/timing.json records it),
so the video opens on a sub-bass boom and a conch blast with the hook text already on screen, and the whisper
starts under the elephant's trumpet.
"""
import importlib.util
import json
import pathlib
import subprocess
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
AUD = HERE / "audio"
SR = 48000
LEAD = 0.9


def load(path, sr=SR):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "2", "-ar", str(sr), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()


def db(x):
    return 10 ** (x / 20)


def shift_for_cold_open():
    """Push narration and timing back by LEAD seconds, once."""
    tp = AUD / "timing.json"
    tim = json.loads(tp.read_text())
    if tim.get("cold_open"):
        return
    for s in tim["segments"]:
        s["start"] = round(s["start"] + LEAD, 3)
        s["end"] = round(s["end"] + LEAD, 3)
    tim["total_duration"] = round(tim["total_duration"] + LEAD, 3)
    tim["cold_open"] = LEAD
    n = AUD / "narration.m4a"
    tmp = AUD / "narration_cold.m4a"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(n), "-af", f"adelay={int(LEAD * 1000)}:all=1",
                    "-c:a", "aac", "-b:a", "256k", str(tmp)], check=True)
    tmp.replace(n)
    tp.write_text(json.dumps(tim, ensure_ascii=False, indent=1))


def project():
    spec = importlib.util.spec_from_file_location("ts", HERE.parents[2] / ".claude/skills/toon-short/scripts/toon_short.py")
    ts = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(ts)
    return ts.Project(HERE)


def voice_chain():
    """Broadcast-style voice: rumble cut, warmth, presence, de-ess, compression, a small room."""
    out = AUD / "voice_processed.wav"
    chain = ("highpass=f=85,lowpass=f=13000,"
             "equalizer=f=180:t=q:w=1:g=2.0,equalizer=f=350:t=q:w=1.2:g=-2.0,"
             "equalizer=f=3200:t=q:w=1.0:g=3.0,equalizer=f=9000:t=q:w=1.5:g=1.5,"
             "deesser=i=0.35,"
             "acompressor=threshold=-22dB:ratio=3.5:attack=4:release=90:makeup=4dB,"
             "aecho=0.85:0.5:38|62:0.10|0.06")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(AUD / "narration.m4a"), "-af", chain,
                    "-ar", str(SR), "-ac", "2", str(out)], check=True)
    return load(out)


def envelope(x, win=0.05):
    m = np.abs(x).max(axis=1)
    n = int(win * SR)
    k = np.ones(n) / n
    return np.convolve(m, k, mode="same")


def smooth(g, t=0.12):
    """One-pole smoothing of a gain curve, both directions (no clicks)."""
    a = np.exp(-1.0 / (t * SR))
    y = np.empty_like(g)
    acc = g[0]
    for i in range(0, len(g), 64):                     # block-wise for speed
        acc = a ** 64 * acc + (1 - a ** 64) * g[i:i + 64].mean()
        y[i:i + 64] = acc
    return y


def place(bus, clip, t, gain_db=0.0, fade_out=0.0, max_len=None):
    i = int(t * SR)
    if i >= len(bus):
        return
    c = clip if max_len is None else clip[: int(max_len * SR)]
    c = c * db(gain_db)
    if fade_out:
        n = min(len(c), int(fade_out * SR))
        c = c.copy()
        c[-n:] *= np.linspace(1, 0, n)[:, None]
    j = min(len(bus), i + len(c))
    bus[i:j] += c[: j - i]


def main():
    shift_for_cold_open()
    p = project()
    L = {l["id"]: l for l in p.lines}
    W = lambda i, w: p.W(L[i], w)
    total = p.total
    N = int((total + 0.3) * SR)

    voice = voice_chain()[:N]
    voice = np.pad(voice, ((0, N - len(voice)), (0, 0)))

    sfx = {k: load(AUD / "sfx" / f"{k}.mp3") for k in
           ["conch", "boom", "trumpet", "splash", "snap", "whoosh", "discus", "bell", "shimmer", "riser", "lake"]}

    # --- music: score from 0, ducked under the voice, silent at the hush points
    music = load(AUD / "music" / "score.mp3")
    music = np.pad(music, ((0, max(0, N - len(music))), (0, 0)))[:N]
    venv = envelope(voice)
    talking = (venv > db(-38)).astype(np.float32)
    hold = int(0.4 * SR)                                                    # keep the duck down through a phrase,
    talking = (np.convolve(talking, np.ones(hold), mode="full")[:N] > 0).astype(np.float32)  # not between syllables
    gain = np.where(talking > 0, db(-20), db(-5)).astype(np.float32)        # duck hard under the voice, full between lines
    hushes = [(W(7, "సరిపోదు") - 0.6, W(7, "సరిపోదు") + 0.05), (W(12, "మెరిసింది") - 0.45, W(12, "మెరిసింది"))]
    for a, b in hushes:
        gain[int(a * SR):int(b * SR)] = db(-40)
    gain[: int(LEAD * SR)] = db(-2)                                         # cold open: music up front
    tail = int((total - 1.2) * SR)
    gain[tail:] *= np.linspace(1, 0.2, N - tail)
    music *= smooth(gain, 0.08)[:, None]

    # --- effects on their words
    fx = np.zeros((N, 2), np.float32)
    place(fx, sfx["boom"], 0.0, 0)                                          # cold open
    place(fx, sfx["conch"], 0.05, -3, fade_out=0.8, max_len=2.2)
    place(fx, sfx["trumpet"], LEAD - 0.25, -9, fade_out=0.6)
    place(fx, sfx["splash"], W(1, "మొసలితో") - 0.1, -6)
    place(fx, sfx["lake"], 0.0, -20)
    place(fx, sfx["lake"], 12.0, -20)
    for i in range(2, 15):                                                  # a whoosh on every cut
        if i not in (7,):
            place(fx, sfx["whoosh"], p.L(i) - 0.32, -10)
    place(fx, sfx["splash"], W(3, "పట్టుకుంది") - 0.15, -4)
    place(fx, sfx["snap"], W(3, "పట్టుకుంది") - 0.05, -2)
    place(fx, sfx["boom"], W(3, "పట్టుకుంది"), -8)
    place(fx, sfx["splash"], p.L(4) + 0.2, -10)
    place(fx, sfx["bell"], p.L(6), -12, fade_out=1.0, max_len=1.8)
    place(fx, sfx["boom"], W(7, "సరిపోదు"), -6)
    place(fx, sfx["riser"], W(8, "రావే") - 2.0, -8)
    place(fx, sfx["trumpet"], p.E(8) - 0.3, -8, fade_out=0.6)
    place(fx, sfx["bell"], W(9, "విన్నాడు") - 0.05, -6)
    place(fx, sfx["conch"], p.L(10) - 0.1, -12, fade_out=0.8, max_len=2.0)
    place(fx, sfx["riser"], W(12, "మెరిసింది") - 2.0, -7)
    place(fx, sfx["discus"], W(12, "మెరిసింది") - 1.2, -5)
    place(fx, sfx["boom"], W(12, "మెరిసింది"), 0)
    place(fx, sfx["splash"], W(12, "మెరిసింది") + 0.05, -6)
    place(fx, sfx["shimmer"], p.L(13), -8)
    place(fx, sfx["bell"], W(13, "విముక్తి") - 0.05, -8)
    place(fx, sfx["lake"], p.L(12), -22)
    place(fx, sfx["lake"], p.L(14) - 2, -20)
    place(fx, sfx["boom"], total - 0.45, -10)                               # the loop point hands back to the boom
    fx *= np.where(talking > 0, db(-11), db(0)).astype(np.float32)[:, None]  # effects step back under words

    mix = voice * db(3.0) + music + fx
    spk = talking > 0                                                         # how far the voice sits above the bed
    rms = lambda x: 20 * np.log10(np.sqrt((x[spk] ** 2).mean()) + 1e-9)
    print(f"while speaking: voice {rms(voice * db(3.0)):.1f} dB, music {rms(music):.1f} dB, effects {rms(fx):.1f} dB")
    raw = AUD / "mix_viral_raw.wav"
    import wave
    pcm = np.clip(mix, -1, 1)
    with wave.open(str(raw), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((pcm * 32767).astype("<i2").tobytes())
    out = AUD / "mix_final.m4a"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-af",
                    "loudnorm=I=-12.4:TP=-2.0:LRA=9,alimiter=limit=0.79:level=false", "-ar", "48000", "-c:a", "aac", "-b:a", "256k",
                    str(out)], check=True)
    print(f"mix: {out}  ({total:.2f}s incl. {LEAD}s cold open)")


if __name__ == "__main__":
    main()
