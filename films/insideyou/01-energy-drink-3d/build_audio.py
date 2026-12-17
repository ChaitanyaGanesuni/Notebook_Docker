"""Short #1 (3D) sound: word alignment, effect cues (decisions_r2 §6), a code-made crack + fizz, the ACE-Step bed, the mix.

    VENV/bin/python build_audio.py        # after ../tools/prosody_voice.py and ../tools/words_json.py

Writes audio/align.json (every caption word of every line with its real start/end: the picture and captions read
this), sfx_cues.json, audio/sfx.wav, audio/bed.wav and audio/mix_final.m4a (-14 LUFS, true peak under -1.3 dBTP).
"""
import json, pathlib, re, subprocess, sys
import numpy as np, soundfile as sf

P = pathlib.Path(__file__).resolve().parent
SK = P.parents[2] / ".claude" / "skills" / "cinematic-film" / "scripts"
S = json.load(open(P / "script.json"))
LINES = S["takes"][0]["lines"]
T = json.load(open(P / "audio" / "timing.json"))
SEG = {s["id"]: s for s in T["segments"]}
TOTAL = T["total_duration"]
W = [w for w in json.load(open(P / "audio" / "words.json"))["words"] if re.search(r"[A-Za-z0-9]", w["text"])]
W = [w for w in W if w["start"] <= max(x["end"] for x in T["segments"]) + 0.05]   # drop Whisper's made-up words in the silent tail

# ---------- alignment: display words (captions) -> spoken tokens -> whisper times ----------
def n_spoken(disp):
    d = disp.strip('".,?!:…').upper()
    if d in ("AM",): return 2                       # "A M"
    if re.fullmatch(r"\d+:\d+", d): return 2         # 12:20 -> "twelve twenty"
    return 1
align, wi = [], 0
for l in LINES:
    disp = l["text"].replace('"', "").split()
    out = []
    for d in disp:
        n = n_spoken(d)
        chunk = W[wi:wi + n]
        if not chunk:
            sys.exit(f"line {l['id']}: ran out of spoken words at {d!r}")
        out.append({"w": d, "start": chunk[0]["start"], "end": chunk[-1]["end"]})
        wi += n
    if not (SEG[l["id"]]["start"] - 0.3 <= out[0]["start"] and out[-1]["end"] <= SEG[l["id"]]["end"] + 0.3):
        sys.exit(f"line {l['id']}: words drift outside the line ({out[0]['start']}-{out[-1]['end']} vs {SEG[l['id']]})")
    align.append({"id": l["id"], "start": SEG[l["id"]]["start"], "end": SEG[l["id"]]["end"], "clock": l["clock"], "words": out})
if wi != len(W): sys.exit(f'{len(W) - wi} spoken words left over')
json.dump({"total": TOTAL, "lines": align}, open(P / "audio" / "align.json", "w"), indent=1)

def at(line, word, which="start"):
    for x in align[line - 1]["words"]:
        if x["w"].strip('".,?!:…').lower() == word: return x[which]
    sys.exit(f"cue word {word!r} not in line {line}")
L0 = {a["id"]: a["start"] for a in align}

# ---------- cues ----------
cues = [
    {"type": "heartbeat", "t": 0.45, "gain": 0.28},
    {"type": "stamp", "t": at(1, "half"), "gain": 0.7},
    {"type": "pop", "t": at(2, "liver"), "gain": 0.5},
    {"type": "click", "t": at(2, "pays"), "gain": 0.6},
    {"type": "tick", "t": L0[3] - 0.02, "gain": 0.5},
    {"type": "pop", "t": at(3, "tired"), "gain": 0.45},
    {"type": "stamp", "t": at(3, "blocked"), "gain": 0.7},
    {"type": "pop", "t": at(3, "read"), "gain": 0.45},
    {"type": "tick", "t": L0[4] - 0.02, "gain": 0.5},
    {"type": "shimmer", "t": at(4, "scrolling"), "gain": 0.25},
    {"type": "impact", "t": at(4, "breaking"), "gain": 0.45},
    {"type": "snip", "t": at(4, "down"), "gain": 0.5},
    {"type": "riser", "t": at(4, "down"), "dur": L0[5] + 0.3 - at(4, "down"), "gain": 0.5},
    {"type": "drop", "t": at(5, "dose"), "gain": 0.6},
    {"type": "ticks", "t": at(5, "6"), "gain": 0.45},
    {"type": "stamp", "t": at(5, "cut"), "gain": 0.75},
    {"type": "stamp", "t": at(6, "notice") + 0.12, "gain": 0.8},
    {"type": "boom", "t": at(6, "notice") + 0.12, "gain": 0.7},
    {"type": "tick", "t": L0[7] - 0.02, "gain": 0.5},
    {"type": "clock", "t": at(7, "alarm"), "dur": 1.5, "gain": 0.4},
    {"type": "tick", "t": L0[8] - 0.02, "gain": 0.5},
    {"type": "riser", "t": at(8, "reach"), "dur": TOTAL - at(8, "reach"), "gain": 0.5},
]
for i in (3, 4, 7, 8):          # whooshes only on the whip cuts; lines 2, 5, 6 are hard cuts (no whoosh)
    cues.append({"type": "whoosh", "t": L0[i] - 0.2, "gain": 0.3})
json.dump({"duration": TOTAL, "cues": cues}, open(P / "sfx_cues.json", "w"), indent=1)
subprocess.run([sys.executable, SK / "build_sfx.py", "--project", P], check=True)

# ---------- crack + fizz at frame 0 (code-made) ----------
sfx, SR = sf.read(P / "audio" / "sfx.wav", dtype="float32")
rng = np.random.default_rng(3)
def bandpass(x, lo, hi):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X[(f < lo) | (f > hi)] = 0; return np.fft.irfft(X, len(x))
n = int(1.6 * SR); t = np.arange(n) / SR
crack = bandpass(rng.normal(0, 1, n), 1500, 9000) * np.exp(-t / 0.012) * 1.4
pssh = bandpass(rng.normal(0, 1, n), 2500, 11000) * np.exp(-t / 0.28) * (1 - np.exp(-t / 0.01)) * 0.45
bub = np.zeros(n)
for k in np.where(rng.random(n) < 900 / SR * np.exp(-t / 0.6))[0]:
    m = min(n - k, int(0.004 * SR)); bub[k:k + m] += rng.normal(0, 1, m) * np.exp(-np.arange(m) / (0.0008 * SR)) * rng.uniform(0.2, 0.7)
fizz = bandpass(bub, 3000, 12000) * 0.8
cf = (crack + pssh + fizz).astype(np.float32); cf /= np.abs(cf).max() / 0.8
if sfx.ndim == 2: cf = np.stack([cf, cf], 1)
sfx[:n] += cf[:len(sfx)] * 0.85
sf.write(P / "audio" / "sfx.wav", sfx, SR)

# ---------- the bed: ACE-Step, cut out under all of line 6, back on line 7's first beat ----------
off, on = align[5]["start"] - 0.06, align[6]["start"]
bed = P / "audio" / "bed.wav"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", P.parent / "music" / "acestep_bed_01.flac", "-af",
                f"atrim=0:{TOTAL},afade=t=in:d=0.08,volume='if(between(t,{off},{on}),0.0,1)':eval=frame,"
                f"afade=t=out:st={max(0, TOTAL - 0.6)}:d=0.6", "-ar", "44100", bed], check=True)
# ---------- mix ----------
subprocess.run([sys.executable, SK / "mix_soundtrack.py", "--project", P, "--voice", "audio/narration.m4a", "--sfx", "audio/sfx.wav",
                "--music", "audio/bed.wav", "--out", "audio/mix.m4a", "--music-db", "-2.8", "--sfx-db", "-4", "--duck-ratio", "4",
                "--duck-threshold", "0.03", "--music-level", "0.09", "--music-eq-dip", "4", "--fade-in", "0.0", "--fade-out", "0.05",
                "--lufs", "-14"], check=True, stdout=subprocess.DEVNULL)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", P / "audio" / "mix.m4a", "-af",
                "alimiter=limit=0.80:attack=2:release=60:level=disabled:asc=1", "-c:a", "aac", "-b:a", "256k",
                P / "audio" / "mix_final.m4a"], check=True)
r = subprocess.run(["ffmpeg", "-hide_banner", "-i", P / "audio" / "mix_final.m4a", "-af", "ebur128=peak=true", "-f", "null", "-"],
                   capture_output=True, text=True).stderr
I = re.findall(r"I:\s+(-?[\d.]+) LUFS", r)[-1]; TP = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", r)[-1]
print(f"mix_final.m4a: {I} LUFS integrated, true peak {TP} dBTP, {len(cues)} cues + crack/fizz, {TOTAL:.2f} s")

# ---------- mouth envelope: narration loudness per video frame (30 fps), 0..1 ----------
v, vsr = sf.read(P / "audio" / "narration.wav", dtype="float32")
if v.ndim == 2: v = v.mean(1)
hop = vsr // 30
rms = np.array([np.sqrt(np.mean(v[i * hop:(i + 1) * hop] ** 2) + 1e-12) for i in range(int(len(v) / hop) + 1)])
db = 20 * np.log10(rms + 1e-9); env = np.clip((db + 42) / 26, 0, 1)
json.dump({"fps": 30, "env": [round(float(x), 3) for x in env]}, open(P / "audio" / "env.json", "w"))
print("env.json:", len(env), "frames")
