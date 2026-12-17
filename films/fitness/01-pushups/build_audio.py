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
    {"type": "impact", "t": 0.0, "gain": 0.35},                      # frame 0: the Day 30 tease
    {"type": "whoosh", "t": 0.3, "gain": 0.45}, {"type": "tick", "t": 0.42, "gain": 0.5},   # the rewind to Day 1
    {"type": "ticks", "t": 0.7, "gain": 0.35},                       # calendar counting 1 -> 30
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
    {"type": "ticks", "t": L0[13] + 0.1, "gain": 0.35},             # the rep counter
    {"type": "whoosh", "t": at(13, "had") - 0.25, "gain": 0.25}, {"type": "whoosh", "t": at(13, "than") - 0.25, "gain": 0.25},
    {"type": "heartbeat", "t": at(13, "had"), "gain": 0.45},
    {"type": "stamp", "t": at(13, "ninety"), "gain": 0.7},
    {"type": "click", "t": at(14, "proof"), "gain": 0.4},
    {"type": "shimmer", "t": at(15, "club"), "gain": 0.3},
]
cues = [c for c in cues if c["gain"] > 0]
for i in range(3, 16, 2):  # a soft whoosh on every other cut (seeds vary the pitch)
    cues.append({"type": "whoosh", "t": max(0, L0[i] - 0.18), "gain": 0.22})
json.dump({"duration": TOTAL, "cues": cues}, open(P / "sfx_cues.json", "w"), indent=1)
subprocess.run([sys.executable, SK / "build_sfx.py", "--project", P], check=True)

# ---------- the bed: "Inspiration" (FreePD, public domain / CC0), 117 BPM ----------
# a short dip before the Day 30 reveal (the beat drops out, then slams back with the impact); no fade at the end so
# the loop back to the hook has no dead air
day30 = at(11, "thirty")
MUS = P.parent / "music" / "Inspiration.mp3"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", MUS, "-af",
                f"atrim=0:{TOTAL + 0.05},asetpts=N/SR/TB,volume='if(between(t,{day30 - 0.55},{day30 - 0.02}),0.18,1)':eval=frame,"
                f"afade=t=out:st={TOTAL - 0.03}:d=0.03", "-ar", "44100", "-ac", "2", P / "audio" / "bed.wav"], check=True)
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
