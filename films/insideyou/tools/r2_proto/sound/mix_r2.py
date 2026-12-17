"""Round-2 mix prototype: word-snapped SFX, an edited ACE-Step bed with a drop at the turn, lighter ducking.

    python3 mix_r2.py PROJECT ASR.json ASR_KEY
Reads PROJECT/audio/timing.json and the Whisper word times (ASR.json[ASR_KEY]), writes
PROJECT/sfx_cues.json, audio/sfx.wav (build_sfx.py), audio/bed_r2.wav and audio/mix_final.m4a.
"""
import json, pathlib, re, subprocess, sys
SK = pathlib.Path("/home/user/Notebook_Docker/.claude/skills")
BED = "/home/user/Notebook_Docker/films/insideyou/music/acestep_bed_01.flac"
P = pathlib.Path(sys.argv[1]).resolve()
words = json.load(open(sys.argv[2]))[sys.argv[3]]
tm = json.load(open(P / "audio" / "timing.json"))
T = tm["total_duration"]; seg = {s["id"]: s for s in tm["segments"]}


def norm(w): return re.sub(r"[^a-z0-9]", "", w.lower())


def at(word, line, end=False):
    """Whisper time of the first `word` inside `line` (falls back to the line's middle)."""
    a, b = seg[line]["start"] - 0.15, seg[line]["end"] + 0.15
    for w in words:
        if a <= w["s"] <= b and norm(w["w"]).startswith(norm(word)):
            return w["e"] if end else w["s"]
    print(f"  !! '{word}' not found in line {line}"); return (a + b) / 2


L = lambda i: seg[i]["start"]
cues = [  # the sting on frame 0 (the bed also hits on its first sample)
    {"type": "heartbeat", "t": 0.0, "gain": 0.7}, {"type": "tick", "t": 0.0, "gain": 0.45},
    {"type": "stamp", "t": at("half", 1) - 0.02, "gain": 0.75},
    {"type": "pop", "t": at("liver", 2), "gain": 0.55}, {"type": "click", "t": at("cost", 2), "gain": 0.55},
    {"type": "ticks", "t": L(3), "gain": 0.4}, {"type": "click", "t": at("blocks", 3), "gain": 0.6},
    {"type": "pop", "t": at("shift", 4), "gain": 0.6}, {"type": "snip", "t": at("breaking", 4), "gain": 0.45},
    # the turn: a riser from "big" into the end of line 5, the bed drops out for line 6, one hit on "notice"
    {"type": "riser", "t": at("big", 5), "dur": round(seg[5]["end"] + 0.1 - at("big", 5), 2), "gain": 0.42},
    {"type": "stamp", "t": at("notice", 6) - 0.02, "gain": 0.8}, {"type": "boom", "t": at("notice", 6) - 0.02, "gain": 0.55},
    {"type": "ticks", "t": L(7), "gain": 0.35}, {"type": "clock", "t": at("alarm", 7), "dur": 1.5, "gain": 0.4},
    {"type": "pop", "t": at("notice", 8), "gain": 0.4},
    # the loop: a riser that peaks on the last sample, so the replay's frame-0 hit is its payoff
    {"type": "riser", "t": round(at("reach", 8), 2), "dur": round(T - at("reach", 8), 2), "gain": 0.5},
]
for i in range(2, 9):
    cues.append({"type": "whoosh", "t": L(i) - 0.18, "gain": 0.28})
cues.sort(key=lambda c: c["t"])
json.dump({"duration": T, "cues": cues}, open(P / "sfx_cues.json", "w"), indent=1)
subprocess.run([sys.executable, SK / "cinematic-film/scripts/build_sfx.py", "--project", P], check=True, capture_output=True)

# ---- the bed: source 0..drop, silence under the reveal line, back in on a strong downbeat for line 7 ----------
d0, d1 = seg[6]["start"] - 0.06, seg[7]["start"] - 0.04       # drop window
RE = 8.58                                                       # strong downbeat in the source
tail = T - d1
bed = P / "audio" / "bed_r2.wav"
f = (f"[0:a]atrim=0:{d0:.3f},afade=t=out:st={d0 - 0.05:.3f}:d=0.05[a];"
     f"anullsrc=r=48000:cl=stereo,atrim=0:{d1 - d0:.3f}[g];"
     f"[1:a]atrim={RE}:{RE + tail:.3f},asetpts=PTS-STARTPTS,afade=t=in:d=0.01,afade=t=out:st={tail - 0.03:.3f}:d=0.03[b];"
     "[a]aresample=48000,aformat=channel_layouts=stereo[a2];[b]aresample=48000,aformat=channel_layouts=stereo[b2];"
     "[a2][g][b2]concat=n=3:v=0:a=1")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", BED, "-i", BED, "-filter_complex", f, "-ar", "48000", str(bed)], check=True)

MUSIC_DB = float(sys.argv[4]) if len(sys.argv) > 4 else -6
graph = ("[0:a]aformat=sample_rates=48000:channel_layouts=stereo,asplit=2[v][vk];"
         "[1:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=-4dB[s];"
         f"[2:a]aformat=sample_rates=48000:channel_layouts=stereo,equalizer=f=2400:t=q:w=1.1:g=-3,volume={MUSIC_DB}dB[m];"
         "[m][vk]sidechaincompress=threshold=0.05:ratio=2.5:attack=20:release=300:makeup=1:knee=4[md];"
         "[v][s][md]amix=inputs=3:duration=first:normalize=0")
ins = ["-i", str(P / "audio/narration.m4a"), "-i", str(P / "audio/sfx.wav"), "-i", str(bed)]
r = subprocess.run(["ffmpeg", "-hide_banner", *ins, "-filter_complex", graph + ",loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json",
                    "-f", "null", "-"], capture_output=True, text=True)
m = json.loads(re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", r.stderr, re.S).group(0))
ln = (f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:"
      f"measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
out = P / "audio" / "mix_final.m4a"
subprocess.run(["ffmpeg", "-v", "error", "-y", *ins, "-filter_complex",
                graph + "," + ln + ",alimiter=limit=0.84:attack=3:release=60:level=disabled:asc=1,afade=t=out:st=%.3f:d=0.02" % (T - 0.02),
                "-c:a", "aac", "-b:a", "256k", str(out)], check=True)
# ducked bed stem for the voice-over-music check
subprocess.run(["ffmpeg", "-v", "error", "-y", *ins, "-filter_complex", graph.split("[v][s][md]")[0] + "[v]anullsink;[s]anullsink",
                "-map", "[md]", str(P / "audio/bed_ducked.wav")], check=True)
print(f"mix {out} (pre-norm {m['input_i']} LUFS), {len(cues)} cues, drop {d0:.2f}-{d1:.2f}s")
