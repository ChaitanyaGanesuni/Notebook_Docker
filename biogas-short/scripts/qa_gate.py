#!/usr/bin/env python3
"""Pre-ship QA gate (VIRAL_RULES.md §8). Exit code 1 if any gate fails.

Usage:
  python3 scripts/qa_gate.py                 # pre-render checks only (placeholders, captions, storyboard)
  python3 scripts/qa_gate.py out/final_v2.mp4  # + analyzer gates on the rendered file
"""
import json, os, re, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
BOARD = os.environ.get("BOARD", "script/storyboard_3d.json")
CAPS = os.environ.get("CAPTIONS", "src/data3d/captions.json")
results = []


def gate(name, ok, detail):
    results.append((ok, name, detail))


# 1. placeholders
pat = re.compile(r"@yourhandle|\bTODO\b|lorem ipsum|\bXXX\b", re.I)
hits = []
# Style B (3D) sources; override with QA_PATHS="dir1:dir2:file"
paths = os.environ.get("QA_PATHS", f"src/data3d:src/hud3d:src/three:src/Main3D.tsx:{BOARD}").split(":")
files = []
for base in paths:
    if os.path.isfile(base):
        files.append(base)
    for dp, _, fs in os.walk(base):
        files += [os.path.join(dp, f) for f in fs if f.endswith((".ts", ".tsx", ".json"))]
for p in files:
    for i, line in enumerate(open(p, encoding="utf-8", errors="ignore"), 1):
        if pat.search(line):
            hits.append(f"{p}:{i}")
gate("no placeholders (@yourhandle/TODO/lorem/XXX)", not hits, ", ".join(hits[:5]) or "clean")

# 2. storyboard
b = json.load(open(BOARD))
tgt = b["meta"].get("targetDurationSec", [0, 999])
gate("storyboard target <= 50 s", max(tgt) <= 50, f"target {tgt}")

# 3. captions timing
w = json.load(open(CAPS))["words"]
fps = json.load(open(CAPS)).get("fps", 30)
gate("first word by frame 4", w[0]["startFrame"] <= 4, f"frame {w[0]['startFrame']}")
gaps = [round(w[i + 1]["start"] - w[i]["end"], 2) for i in range(len(w) - 1)]
gate("no narration gap >= 0.35 s", max(gaps) < 0.35, f"max gap {max(gaps)} s")
wpm = len(w) / (w[-1]["end"] - w[0]["start"]) * 60
gate("narration 155-190 WPM", 155 <= wpm <= 190, f"{wpm:.0f} WPM")

# 4. rendered-file gates
if len(sys.argv) > 1:
    vid = sys.argv[1]
    name = os.path.splitext(os.path.basename(vid))[0]
    tmp = os.path.join(tempfile.mkdtemp(), "m.json")
    subprocess.run([sys.executable, "scripts/analyze_visuals.py", tmp, vid], check=True, stdout=subprocess.DEVNULL)
    m = json.load(open(tmp))[name]
    a = m["audio"]
    dur = m["duration_sec"]
    tail = dur - w[-1]["end"]
    gate("duration <= 50 s", dur <= 50, f"{dur} s")
    gate("frame-0 luma >= 90", m["first_frame"]["luma"] >= 90, f"{m['first_frame']['luma']}")
    gate("first-3 s luma >= 100", m["first3s"]["luma"] >= 100, f"{m['first3s']['luma']}")
    gate("first-3 s motion >= 3.0", m["first3s"]["motion"] >= 3.0, f"{m['first3s']['motion']}")
    gate("whole-video luma >= 85", m["whole"]["luma"] >= 85, f"{m['whole']['luma']}")
    gate("max same view <= 3.0 s", m["max_same_view_sec"] <= 3.0, f"{m['max_same_view_sec']} s")
    gate("new views >= 7 per 10 s", m["new_view_per_10s"] >= 7, f"{m['new_view_per_10s']}")
    gate("no leading silence", a.get("leading_silence_sec", 1) == 0, f"{a.get('leading_silence_sec')} s")
    gate("tail after last word <= 0.2 s", tail <= 0.2, f"{tail:.2f} s")
    gate("no silence gaps >= 0.35 s", a.get("silence_gaps", 1) == 0, f"{a.get('silence_gaps')} gaps")
    gate("loudness -14 +/- 1 LUFS", a.get("lufs") is not None and abs(a["lufs"] + 14) <= 1, f"{a.get('lufs')} LUFS")
    print(f"keyframe grid: {m['keyframe_grid']}")

fails = 0
for ok, n, d in results:
    print(f"{'PASS' if ok else 'FAIL'}  {n:42} {d}")
    fails += not ok
print(f"\n{len(results) - fails}/{len(results)} gates passed")
sys.exit(1 if fails else 0)
