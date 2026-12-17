"""Short #1 sound: line/word alignment, effect cues, a code-made music bed, and the mix at -14 LUFS.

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
    {"type": "riser", "t": 0.0, "dur": 1.2, "gain": 0.25},
    {"type": "ticks", "t": 0.6, "gain": 0.35},                       # calendar counting 1 -> 30
    {"type": "pop", "t": at(1, "thirty"), "gain": 0.5},
    {"type": "click", "t": at(2, "shoulders"), "gain": 0.55},        # check
    {"type": "click", "t": at(2, "straight"), "gain": 0.55},
    {"type": "stamp", "t": at(3, "sagging"), "gain": 0.6},           # cross
    {"type": "tick", "t": L0[4], "gain": 0.5}, {"type": "pop", "t": at(4, "ten"), "gain": 0.4},
    {"type": "click", "t": at(5, "knees"), "gain": 0.55},
    {"type": "shimmer", "t": at(6, "chest"), "gain": 0.3},           # X-ray on
    {"type": "pop", "t": at(6, "triceps"), "gain": 0.45},
    {"type": "heartbeat", "t": L0[7], "gain": 0.0},
    {"type": "tick", "t": L0[8], "gain": 0.5},
    {"type": "stamp", "t": at(9, "won't"), "gain": 0.65},
    {"type": "tick", "t": L0[10], "gain": 0.5},
    {"type": "riser", "t": at(10, "firmer") - 0.4, "dur": L0[11] - at(10, "firmer") + 0.6, "gain": 0.4},
    {"type": "impact", "t": at(11, "thirty"), "gain": 0.6}, {"type": "boom", "t": at(11, "thirty"), "gain": 0.5},
    {"type": "pop", "t": at(12, "flex"), "gain": 0.5},
    {"type": "heartbeat", "t": at(13, "heart") - 0.3, "gain": 0.4},
    {"type": "stamp", "t": at(13, "ninety"), "gain": 0.7},
    {"type": "click", "t": at(14, "proof"), "gain": 0.4},
    {"type": "shimmer", "t": at(15, "club"), "gain": 0.3},
]
cues = [c for c in cues if c["gain"] > 0]
for i in range(2, 16):  # a soft whoosh on every cut
    cues.append({"type": "whoosh", "t": max(0, L0[i] - 0.18), "gain": 0.22})
json.dump({"duration": TOTAL, "cues": cues}, open(P / "sfx_cues.json", "w"), indent=1)
subprocess.run([sys.executable, SK / "build_sfx.py", "--project", P], check=True)

# ---------- the bed: code-made, 100 BPM, A minor -> F -> C -> G, light and bright ----------
SR = 44100; BPM = 100; beat = 60 / BPM; n = int((TOTAL + 0.5) * SR); t = np.arange(n) / SR
rng = np.random.default_rng(7)
bed = np.zeros(n)
def env_exp(x, d): return np.exp(-x / d)
def place(sig, at_s, g=1.0):
    i = int(at_s * SR); m = min(len(sig), n - i)
    if m > 0: bed[i:i + m] += sig[:m] * g
kick_t = np.arange(int(0.35 * SR)) / SR
kick = np.sin(2 * np.pi * (50 + 90 * env_exp(kick_t, 0.03)) * kick_t) * env_exp(kick_t, 0.12)
hat_n = rng.normal(0, 1, int(0.06 * SR)); hat_n = np.diff(np.concatenate([[0], hat_n])) * env_exp(np.arange(len(hat_n)) / SR, 0.012)
clap = rng.normal(0, 1, int(0.2 * SR)) * env_exp(np.arange(int(0.2 * SR)) / SR, 0.05); clap = np.convolve(clap, np.ones(6) / 6, 'same')
CH = [(57, [57, 60, 64]), (53, [53, 57, 60]), (48, [48, 52, 55]), (55, [55, 59, 62])]   # Am F C G (midi)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
bars = int(TOTAL / (4 * beat)) + 2
day30 = at(11, "thirty")                                  # the drop: the beat stops for the payoff, then comes back fuller
for b in range(bars):
    root, chord = CH[b % 4]; b0 = b * 4 * beat
    full = b0 > day30
    for k in range(4):
        tb = b0 + k * beat
        if abs(tb - day30) < 2 * beat and tb > day30 - 2 * beat and tb < day30 + 0.3: continue
        place(kick, tb, 0.55)
        if k in (1, 3): place(clap, tb, 0.16)
        for h in range(2): place(hat_n, tb + h * beat / 2, 0.10 if h else 0.06)
        # plucky bass on 8ths
        for h in range(2):
            d = int(beat / 2 * SR); x = np.arange(d) / SR
            f = hz(root - 24)
            place((np.sin(2 * np.pi * f * x) + 0.3 * np.sin(4 * np.pi * f * x)) * env_exp(x, 0.12), tb + h * beat / 2, 0.22)
    # pad: soft saw-ish chord over the bar
    d = int(4 * beat * SR); x = np.arange(d) / SR
    pad = sum(sum(np.sin(2 * np.pi * hz(m) * k * x + rng.uniform(0, 6)) / k for k in (1, 2, 3)) for m in chord)
    pad *= np.minimum(1, x / 0.3) * np.minimum(1, (4 * beat - x) / 0.4)
    place(pad, b0, 0.035 if not full else 0.045)
    # a bell arpeggio on the brighter half
    for k, m in enumerate(chord + [chord[0] + 12]):
        x2 = np.arange(int(0.5 * SR)) / SR
        place(np.sin(2 * np.pi * hz(m + 12) * x2) * env_exp(x2, 0.2), b0 + (2 + k * 0.5) * beat, 0.05 if full else 0.035)
bed = np.tanh(bed * 1.2) * 0.7
bed *= np.minimum(1, t / 0.05)
sf.write(P / "audio" / "bed.wav", np.stack([bed, bed], 1).astype(np.float32), SR)

# ---------- mix ----------
subprocess.run([sys.executable, SK / "mix_soundtrack.py", "--project", P, "--voice", "audio/narration.m4a", "--sfx", "audio/sfx.wav",
                "--music", "audio/bed.wav", "--out", "audio/mix.m4a", "--music-db", "-3", "--sfx-db", "-4", "--duck-ratio", "3",
                "--duck-threshold", "0.03", "--music-level", "0.10", "--music-eq-dip", "4", "--fade-in", "0.0", "--fade-out", "0.3",
                "--lufs", "-14"], check=True, stdout=subprocess.DEVNULL)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", P / "audio" / "mix.m4a", "-af",
                "alimiter=limit=0.82:attack=2:release=60:level=disabled:asc=1", "-c:a", "aac", "-b:a", "256k",
                P / "audio" / "mix_final.m4a"], check=True)
r = subprocess.run(["ffmpeg", "-hide_banner", "-i", P / "audio" / "mix_final.m4a", "-af", "ebur128=peak=true", "-f", "null", "-"],
                   capture_output=True, text=True).stderr
I = re.findall(r"I:\s+(-?[\d.]+) LUFS", r)[-1]; TP = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", r)[-1]
print(f"mix_final.m4a: {I} LUFS integrated, true peak {TP} dBTP, {len(cues)} cues, {TOTAL:.2f} s")
