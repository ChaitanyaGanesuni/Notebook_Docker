"""Short #3 (dead hang) sound: line/word alignment, effect cues, a code-made music bed, and the mix at -14 LUFS.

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

# ---------- cues (the picture uses the same times for its checks, crosses and flips) ----------
cues = [
    {"type": "whoosh", "t": 0.0, "gain": 0.35}, {"type": "impact", "t": 0.3, "gain": 0.5},     # the jump and the catch
    {"type": "clock", "t": 0.35, "dur": 1.0, "gain": 0.3},                                     # the hang timer starts
    {"type": "pop", "t": at(2, "lifespan"), "gain": 0.45}, {"type": "whoosh", "t": at(2, "watch") - 0.1, "gain": 0.3},
    {"type": "tick", "t": L0[3], "gain": 0.5}, {"type": "heartbeat", "t": at(3, "fifteen") - 0.6, "gain": 0.35},
    {"type": "impact", "t": at(3, "his") + 0.36, "gain": 0.35}, {"type": "whoosh", "t": SPLIT8 if False else at(8, "was") - 0.15, "gain": 0.3},
    {"type": "tick", "t": L0[4], "gain": 0.5}, {"type": "pop", "t": at(4, "three"), "gain": 0.45}, {"type": "pop", "t": at(4, "short"), "gain": 0.4}, {"type": "pop", "t": at(4, "hangs"), "gain": 0.4},
    {"type": "tick", "t": L0[5], "gain": 0.5}, {"type": "pop", "t": at(5, "down"), "gain": 0.55},
    {"type": "stamp", "t": at(6, "myth"), "gain": 0.5}, {"type": "slide", "t": at(6, "taller"), "gain": 0.4}, {"type": "drop", "t": at(6, "fades"), "gain": 0.4},
    {"type": "tick", "t": L0[7], "gain": 0.5}, {"type": "boom", "t": at(7, "forearms"), "gain": 0.45}, {"type": "shimmer", "t": at(7, "forearms"), "gain": 0.3},
    {"type": "stamp", "t": at(8, "sixteen"), "gain": 0.6},
    {"type": "riser", "t": at(8, "risk"), "dur": at(9, "thirty") - at(8, "risk"), "gain": 0.4},
    {"type": "whoosh", "t": at(9, "thirty") - 0.12, "gain": 0.5}, {"type": "impact", "t": at(9, "thirty"), "gain": 0.6}, {"type": "boom", "t": at(9, "thirty"), "gain": 0.5},
    {"type": "impact", "t": at(9, "fifteen") + 0.45, "gain": 0.25}, {"type": "impact", "t": at(9, "minute"), "gain": 0.6}, {"type": "pop", "t": at(9, "minute") + 0.05, "gain": 0.45},
    {"type": "pop", "t": at(10, "comment"), "gain": 0.45}, {"type": "shimmer", "t": at(10, "squats"), "gain": 0.3},
]
cues = [c for c in cues if c["gain"] > 0]
for i in (4, 6, 8):  # a soft whoosh on every other cut (seeds vary the pitch)
    cues.append({"type": "whoosh", "t": max(0, L0[i] - 0.18), "gain": 0.22})
json.dump({"duration": TOTAL, "cues": cues}, open(P / "sfx_cues.json", "w"), indent=1)
subprocess.run([sys.executable, SK / "build_sfx.py", "--project", P], check=True)

# ---------- two effects the library doesn't have: an X-ray scan hum and a "wrong" buzzer ----------
SR = 44100
fx, fsr = sf.read(P / "audio" / "sfx.wav"); fx = fx if fx.ndim == 2 else np.stack([fx, fx], 1)
def place(sig, t, gain):
    i = int(t * SR); j = min(len(fx), i + len(sig)); fx[i:j] += (sig[: j - i, None] * gain)
def scan(dur):     # a rising sci-fi hum with a slow sweep
    n = int(dur * SR); tt = np.arange(n) / SR; f = 110 + 60 * tt / dur
    x = 0.6 * np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.3 * np.sin(2 * np.pi * np.cumsum(f * 2.01) / SR) + 0.15 * np.sin(2 * np.pi * np.cumsum(f * 3.0) / SR)
    x *= 0.6 + 0.4 * np.sin(2 * np.pi * 6 * tt); env = np.minimum(1, tt / 0.15) * np.minimum(1, (dur - tt) / 0.4); return x * env
def buzzer(dur=0.32):  # two short square-ish blips, low
    n = int(dur * SR); tt = np.arange(n) / SR; x = np.tanh(4 * np.sin(2 * np.pi * 150 * tt)) * 0.5
    gate = ((tt < 0.13) | ((tt > 0.17) & (tt < 0.3))).astype(float); return x * gate * np.exp(-tt * 3)
place(scan(min(3.0, L0[8] - at(7, "forearms") + 0.2)), at(7, "forearms"), 0.22)
place(buzzer(), at(3, "his") + 0.08, 0.35); place(buzzer(), at(5, "shoulders"), 0.25); place(buzzer(), at(9, "fifteen") + 0.25, 0.3)
sf.write(P / "audio" / "sfx.wav", fx, SR)

# ---------- the bed: "Inspiration" (FreePD, CC0). Build: filtered and quieter on Day 1, opening up toward Day 27;
# a dropout before the reveal; the reveal slams back in full with extra low end ----------
from scipy.signal import butter, sosfilt
day30 = at(9, "thirty")
MUS = P.parent / "music" / "Inspiration.mp3"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", MUS, "-ar", str(SR), "-ac", "2", P / "audio" / "bed_raw.wav"], check=True)
m, _ = sf.read(P / "audio" / "bed_raw.wav"); m = m[int(2.0 * SR):]                    # start on the beat
n = int((TOTAL + 0.05) * SR); A1 = m[:n].copy(); B1 = m[int(40 * SR): int(40 * SR) + n].copy()   # the drop: a later bar
lp = sosfilt(butter(2, 900, "low", fs=SR, output="sos"), A1, axis=0)
tt = np.arange(n) / SR; k = np.clip((tt - 0.3) / max(1, day30 - 1.0), 0, 1) ** 1.3       # 0 -> 1 over Day 1..27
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
