"""Short #5 v2 (liver / sugar) sound: line/word alignment, effect cues, a code-made music bed, and the mix at -14 LUFS.

    VENV/bin/python build_audio.py      # after ../../insideyou/tools/prosody_voice.py . voice.json and words_json.py .

Writes audio/align.json (each line's start/end and its words with real times: the picture reads this),
sfx_cues.json, audio/sfx.wav, audio/bed.wav, audio/mix_final.m4a.
"""
import json, pathlib, re, subprocess, sys
import numpy as np, soundfile as sf

P = pathlib.Path(__file__).resolve().parent
SK = P.parents[2] / ".claude" / "skills" / "cinematic-film" / "scripts"
S = json.load(open(P / "script.json")); LINES = S["takes"][0]["lines"]
T = json.load(open(P / "audio" / "timing.json")); SEG = {s["id"]: s for s in T["segments"]}
TOTAL = T["total_duration"]
W = json.load(open(P / "audio" / "words.json"))["words"]

# ---------- alignment: whisper words inside each line's time span ----------
align = []
WW = [dict(w=w["text"].strip(" ,.?!:").lower(), start=w["start"], end=w["end"]) for w in W]
starts = []   # index of each line's first spoken word: the first word of the script line, searched near the line's start
for l in LINES:
    first = re.findall(r"[a-z']+", l["spoken"].lower())[0]; sg = SEG[l["id"]]
    cand = [i for i, w in enumerate(WW) if w["w"].startswith(first) and abs(w["start"] - sg["start"]) < 0.6 and (not starts or i > starts[-1])]
    if not cand: sys.exit(f"line {l['id']}: first word {first!r} not found near {sg['start']}")
    starts.append(min(cand, key=lambda i: abs(WW[i]["start"] - sg["start"])))
for i, l in enumerate(LINES):
    sg = SEG[l["id"]]; ws = WW[starts[i]: starts[i + 1] if i + 1 < len(LINES) else len(WW)]
    align.append({"id": l["id"], "start": sg["start"], "end": sg["end"], "text": l["text"], "words": ws})
json.dump({"total": TOTAL, "lines": align}, open(P / "audio" / "align.json", "w"), indent=1)
A = {a["id"]: a for a in align}
def at(line, word, which="start", nth=0):
    hits = [x for x in A[line]["words"] if x["w"].startswith(word)]
    if len(hits) <= nth: sys.exit(f"cue word {word!r} not in line {line}: {[x['w'] for x in A[line]['words']]}")
    return hits[nth][which]
L0 = {i: A[i]["start"] for i in A}

# ---------- cues (the picture uses the same word times) ----------
cues = [
    {"type": "boom", "t": 0.0, "gain": 0.55}, {"type": "shimmer", "t": 0.02, "gain": 0.3},            # frame 0: the liver
    {"type": "whoosh", "t": 0.85, "gain": 0.3},                                                          # pull back to the torso
    {"type": "pop", "t": at(1, "inside"), "gain": 0.35},
    {"type": "whoosh", "t": L0[2] - 0.15, "gain": 0.35}, {"type": "pop", "t": at(2, "cola"), "gain": 0.3},
    {"type": "ticks", "t": at(2, "sugary"), "gain": 0.3},                                                # sugar cubes
    {"type": "tick", "t": L0[3], "gain": 0.5}, {"type": "heartbeat", "t": at(3, "cravings"), "gain": 0.35},
    {"type": "riser", "t": L0[4] - 0.5, "dur": 0.55, "gain": 0.35}, {"type": "boom", "t": L0[4] - 0.02, "gain": 0.5}, {"type": "shimmer", "t": L0[4], "gain": 0.3},
    {"type": "pop", "t": at(5, "forty"), "gain": 0.45}, {"type": "slide", "t": at(5, "swapped"), "gain": 0.3},
    {"type": "whoosh", "t": L0[6] - 0.15, "gain": 0.3}, {"type": "stamp", "t": at(6, "nine"), "gain": 0.5},
    {"type": "shimmer", "t": at(6, "dropped"), "gain": 0.4},
    {"type": "whoosh", "t": L0[7] - 0.15, "gain": 0.35}, {"type": "clock", "t": L0[7], "dur": max(0.5, at(7, "thirty") - L0[7]), "gain": 0.3},
    {"type": "impact", "t": at(7, "thirty"), "gain": 0.55}, {"type": "boom", "t": at(7, "thirty"), "gain": 0.45},
    {"type": "pop", "t": at(7, "less"), "gain": 0.35},
    {"type": "whoosh", "t": L0[8] - 0.15, "gain": 0.25}, {"type": "pop", "t": at(8, "comment"), "gain": 0.4},
    {"type": "riser", "t": TOTAL - 0.75, "dur": 0.7, "gain": 0.3},                                       # the dive back into his liver (loop)
]
json.dump({"duration": TOTAL, "cues": cues}, open(P / "sfx_cues.json", "w"), indent=1)
subprocess.run([sys.executable, SK / "build_sfx.py", "--project", P], check=True)

# ---------- effects the library doesn't have: can open, fizz, a medical scan hum ----------
SR = 44100
fx, fsr = sf.read(P / "audio" / "sfx.wav"); fx = fx if fx.ndim == 2 else np.stack([fx, fx], 1)
rng = np.random.default_rng(3)
from scipy.signal import butter, sosfilt
def place(sig, t, gain):
    i = int(t * SR); j = min(len(fx), i + len(sig)); fx[i:j] += (sig[: j - i, None] * gain)
def psst():          # can opening: a click, then a bright hiss
    n = int(0.45 * SR); tt = np.arange(n) / SR; x = sosfilt(butter(2, [3000, 11000], "band", fs=SR, output="sos"), rng.standard_normal(n))
    x *= np.exp(-tt * 9) * np.minimum(1, tt / 0.004); x[:200] += np.hanning(200) * 1.5; return x * 0.6
def fizz(dur):       # carbonation: tiny random bubble pops over soft noise
    n = int(dur * SR); tt = np.arange(n) / SR; x = sosfilt(butter(2, [2500, 9000], "band", fs=SR, output="sos"), rng.standard_normal(n)) * 0.08
    for _ in range(int(dur * 90)):
        i = rng.integers(0, n - 400); f = rng.uniform(2500, 6000); k = np.arange(400) / SR; x[i:i + 400] += np.sin(2 * np.pi * f * k) * np.exp(-k * 900) * rng.uniform(0.1, 0.35)
    return x * np.minimum(1, tt / 0.1) * np.minimum(1, (dur - tt) / 0.4)
def scan(dur):       # a low medical hum with a slow sweep
    n = int(dur * SR); tt = np.arange(n) / SR; f = 95 + 40 * tt / dur
    x = 0.6 * np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.25 * np.sin(2 * np.pi * np.cumsum(f * 2.01) / SR) + 0.1 * np.sin(2 * np.pi * np.cumsum(f * 3.0) / SR)
    x *= 0.7 + 0.3 * np.sin(2 * np.pi * 3 * tt); return x * np.minimum(1, tt / 0.2) * np.minimum(1, (dur - tt) / 0.4)
place(psst(), L0[2] + 0.05, 0.35)
place(fizz(2.4), L0[2] + 0.25, 0.4)
place(scan(L0[7] - L0[4] - 0.1), L0[4], 0.16)
place(scan(2.6), 0.0, 0.12)
sf.write(P / "audio" / "sfx.wav", fx, SR)

# ---------- the bed: "Inspiration" (FreePD, CC0). Build: filtered and quieter on Day 1, opening up toward Day 27;
# a dropout before the reveal; the reveal slams back in full with extra low end ----------
from scipy.signal import butter, sosfilt
day30 = at(7, "thirty")
MUS = P.parent / "music" / "Inspiration.mp3"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", MUS, "-ar", str(SR), "-ac", "2", P / "audio" / "bed_raw.wav"], check=True)
m, _ = sf.read(P / "audio" / "bed_raw.wav"); m = m[int(2.0 * SR):]                    # start on the beat
n = int((TOTAL + 0.05) * SR); A1 = m[:n].copy(); B1 = m[int(40 * SR): int(40 * SR) + n].copy()   # the drop: a later bar
lp = sosfilt(butter(2, 900, "low", fs=SR, output="sos"), A1, axis=0)
tt = np.arange(n) / SR; k = np.clip((tt - 2.0) / max(1, day30 - 2.5), 0, 1) ** 1.2        # tension: filtered and low, opening up through the study
build = (lp * (1 - k)[:, None] + A1 * k[:, None]) * (0.5 + 0.75 * k)[:, None]
bass = sosfilt(butter(2, 140, "low", fs=SR, output="sos"), B1, axis=0)
dropm = B1 * 1.35 + bass * 1.0
gap0, gap1 = day30 - 0.5, day30 - 0.02
bed = np.where((tt < gap0)[:, None], build, 0.0)
fadein = np.clip((tt - gap1) / 0.01, 0, 1)
bed = bed + dropm * fadein[:, None]
bed[(tt >= gap0) & (tt < gap1)] = 0.0
bed[-int(0.03 * SR):] *= np.linspace(1, 0, int(0.03 * SR))[:, None]
sf.write(P / "audio" / "bed.wav", np.clip(bed, -1, 1) * 0.9, SR)
# ---------- mix ----------
MUSIC_DB = sys.argv[1] if len(sys.argv) > 1 else "-3"
subprocess.run([sys.executable, SK / "mix_soundtrack.py", "--project", P, "--voice", "audio/narration.m4a", "--sfx", "audio/sfx.wav",
                "--music", "audio/bed.wav", "--out", "audio/mix.m4a", "--music-db", MUSIC_DB, "--sfx-db", "-4", "--duck-ratio", "2",
                "--duck-threshold", "0.03", "--music-level", "0.10", "--music-eq-dip", "4", "--fade-in", "0.0", "--fade-out", "0.0", "--stems",
                "--lufs", "-14"], check=True, stdout=subprocess.DEVNULL)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", P / "audio" / "mix.m4a", "-af",
                "alimiter=limit=0.82:attack=2:release=60:level=disabled:asc=1", "-c:a", "aac", "-b:a", "256k",
                P / "audio" / "mix_final.m4a"], check=True)
r = subprocess.run(["ffmpeg", "-hide_banner", "-i", P / "audio" / "mix_final.m4a", "-af", "ebur128=peak=true", "-f", "null", "-"],
                   capture_output=True, text=True).stderr
I = re.findall(r"I:\s+(-?[\d.]+) LUFS", r)[-1]; TP = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", r)[-1]
print(f"mix_final.m4a: {I} LUFS integrated, true peak {TP} dBTP, {len(cues)} cues, {TOTAL:.2f} s")

r = subprocess.run(["ffmpeg", "-hide_banner", "-i", P / "audio" / "mix_music.wav", "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
print("music stem after ducking:", re.findall(r"I:\s+(-?[\d.]+) LUFS", r)[-1], "LUFS")
