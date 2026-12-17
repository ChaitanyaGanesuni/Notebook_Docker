"""Mux picture + mix and run the decisions_r2 gate.   VENV/bin/python gate.py PICTURE.mp4

Checks: words.json passes (no wrong/missing word), "half" spoken by 3.0 s, length 27-31 s, loudness -14 LUFS and
true peak <= -1.3 dBTP, music 13-14 LU under the voice (reported), last frame matches frame 0 (reported as a difference).
The caption band is checked by eye on the contact sheet. Writes out/short.mp4, out/preview.mp4, out/frame0_vs_last.jpg.
"""
import json, pathlib, re, subprocess, sys
import numpy as np

P = pathlib.Path(__file__).resolve().parent
pic = pathlib.Path(sys.argv[1]).resolve()
out = P / "out"; out.mkdir(exist_ok=True)
run = lambda *c, **k: subprocess.run([str(x) for x in c], capture_output=True, text=True, **k)
res = []
def check(name, ok, info): res.append((name, ok, info)); print(f"[{'PASS' if ok else 'FAIL' if ok is False else 'INFO'}] {name}: {info}")

# 1. words
r = run(sys.executable, P.parent / "tools" / "words_json.py", P)
check("words.json: every scripted word heard", r.returncode == 0, (r.stdout.strip().splitlines() or ["?"])[-1])
# 2. half
A = json.load(open(P / "audio" / "align.json"))
half = next(w["start"] for w in A["lines"][0]["words"] if w["w"].lower().startswith("half"))
check('"half" by 3.0 s', half <= 3.0, f"{half:.2f} s")
# 3. mux + length
run("ffmpeg", "-v", "error", "-y", "-i", pic, "-i", P / "audio" / "mix_final.m4a", "-map", "0:v", "-map", "1:a", "-c:v", "copy",
    "-c:a", "copy", "-shortest", "-movflags", "+faststart", out / "short.mp4", check=True)
dur = float(run("ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out / "short.mp4").stdout)
check("finished length 27-31 s", 27 <= dur <= 31, f"{dur:.2f} s")
# 4. loudness
e = run("ffmpeg", "-hide_banner", "-i", out / "short.mp4", "-af", "ebur128=peak=true", "-f", "null", "-").stderr
I = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", e)[-1]); TP = float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", e)[-1])
check("loudness -14 LUFS", abs(I + 14) <= 0.5, f"{I} LUFS"); check("true peak <= -1.3 dBTP", TP <= -1.3, f"{TP} dBTP")
# 5. music under voice: ducked music stem vs voice, both with the mix's own gain
SK = P.parents[2] / ".claude" / "skills" / "cinematic-film" / "scripts"
r = run(sys.executable, SK / "mix_soundtrack.py", "--project", P, "--voice", "audio/narration.m4a", "--sfx", "audio/sfx.wav", "--music", "audio/bed.wav",
        "--out", "audio/_gate_mix.m4a", "--music-db", "-2.8", "--sfx-db", "-4", "--duck-ratio", "4", "--duck-threshold", "0.03", "--music-level", "0.09",
        "--music-eq-dip", "4", "--fade-in", "0.0", "--fade-out", "0.05", "--lufs", "-14", "--stems")
def lufs(f):
    s = run("ffmpeg", "-hide_banner", "-i", f, "-af", "ebur128", "-f", "null", "-").stderr; return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", s)[-1])
gap = lufs(P / "audio" / "narration.m4a") - lufs(P / "audio" / "_gate_mix_music.wav")
check("music under the voice (target 13-14 LU)", None, f"{gap:.1f} LU (both before the shared loudness gain)")
for f in ("_gate_mix.m4a", "_gate_mix_music.wav"): (P / "audio" / f).unlink(missing_ok=True)
# 6. loop: last frame vs frame 0
def frame(sel):
    raw = run("ffmpeg", "-v", "error", *sel, "-i", out / "short.mp4", "-frames:v", "1", "-vf", "scale=108:192", "-f", "rawvideo", "-pix_fmt", "rgb24", "-").stdout
    return raw
f0 = subprocess.run(["ffmpeg", "-v", "error", "-i", str(out / "short.mp4"), "-frames:v", "1", "-vf", "scale=108:192", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
fl = subprocess.run(["ffmpeg", "-v", "error", "-sseof", "-0.05", "-i", str(out / "short.mp4"), "-frames:v", "1", "-vf", "scale=108:192", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
a, b = np.frombuffer(f0, np.uint8).astype(float), np.frombuffer(fl, np.uint8).astype(float)
diff = float(np.abs(a - b).mean()) if len(a) == len(b) and len(a) else -1
check("last frame matches frame 0 (mean pixel difference, 0-255)", diff >= 0 and diff < 25, f"{diff:.1f}")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(out / "short.mp4"), "-sseof", "-0.05", "-i", str(out / "short.mp4"), "-filter_complex",
                "[0:v]trim=end_frame=1,scale=432:768[a];[1:v]trim=end_frame=1,scale=432:768[b];[a][b]hstack", "-frames:v", "1", str(out / "frame0_vs_last.jpg")])
# preview
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(out / "short.mp4"), "-c:v", "libx264", "-crf", "24", "-preset", "medium", "-c:a", "copy",
                "-movflags", "+faststart", str(out / "preview.mp4")], check=True)
mb = (out / "short.mp4").stat().st_size / 1e6, (out / "preview.mp4").stat().st_size / 1e6
check("sizes", None, f"short.mp4 {mb[0]:.1f} MB, preview.mp4 {mb[1]:.1f} MB")
sys.exit(1 if any(ok is False for _, ok, _ in res) else 0)
