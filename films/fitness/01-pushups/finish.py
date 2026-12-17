"""Mux the picture with the mix, then write the preview, captions, contact sheet and loop-seam check.

    python3 finish.py /path/to/pic.mp4
"""
import json, pathlib, subprocess, sys
P = pathlib.Path(__file__).resolve().parent
pic = sys.argv[1]; out = P / "out"; out.mkdir(exist_ok=True)
run = lambda *a: subprocess.run([str(x) for x in a], check=True)
AL = json.load(open(P / "audio" / "align.json"))
# master: picture as is, AAC 256k from the -14 LUFS mix
run("ffmpeg", "-v", "error", "-y", "-i", pic, "-i", P / "audio" / "mix_final.m4a", "-map", "0:v", "-map", "1:a",
    "-c:v", "libx264", "-crf", "21", "-preset", "slow", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "256k",
    "-shortest", "-movflags", "+faststart", out / "short.mp4")
# preview: same picture at a lower bitrate (target well under 30 MB)
run("ffmpeg", "-v", "error", "-y", "-i", out / "short.mp4", "-c:v", "libx264", "-b:v", "3.2M", "-maxrate", "4M", "-bufsize", "8M",
    "-preset", "slow", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out / "preview.mp4")
# captions
def ts(x): h, r = divmod(x, 3600); m, s = divmod(r, 60); return f"{int(h):02d}:{int(m):02d}:{int(s):02d},{int(round((s % 1) * 1000)):03d}"
# captions: one cue per sentence-ish chunk of at most ~42 characters, timed on Whisper's word times
cues = []
for l in AL["lines"]:
    words = l["text"].split(); ws = l["words"]; n = len(words)
    chunks, cur = [], []
    for w in words:
        if cur and len(" ".join(cur + [w])) > 42: chunks.append(cur); cur = []
        cur.append(w)
        if w.endswith((".", "?", ":")) and len(" ".join(cur)) > 14: chunks.append(cur); cur = []
    if cur: chunks.append(cur)
    k = 0
    for c in chunks:   # map display words to time proportionally across the line
        a = l["start"] + (l["end"] - l["start"]) * k / n; k += len(c); b = l["start"] + (l["end"] - l["start"]) * k / n
        cues.append((a, b, " ".join(c)))
with open(out / "captions.srt", "w") as f:
    for i, (a, b, t) in enumerate(cues, 1): f.write(f"{i}\n{ts(a)} --> {ts(b)}\n{t}\n\n")
# contact sheet: one frame every 2 s, 6 across
run("ffmpeg", "-v", "error", "-y", "-i", out / "short.mp4", "-vf", "fps=0.5,scale=270:-1,tile=6x4", "-frames:v", "1", "-q:v", "3", out / "stills.jpg")
# loop seam: the last frame next to the first
run("ffmpeg", "-v", "error", "-y", "-sseof", "-0.05", "-i", out / "short.mp4", "-frames:v", "1", "-vf", "scale=360:-1", "/tmp/last.png")
run("ffmpeg", "-v", "error", "-y", "-i", out / "short.mp4", "-frames:v", "1", "-vf", "scale=360:-1", "/tmp/first.png")
run("ffmpeg", "-v", "error", "-y", "-i", "/tmp/last.png", "-i", "/tmp/first.png", "-filter_complex", "hstack", out / "loop_seam.jpg")
for f in ("short.mp4", "preview.mp4"):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration,size", "-of", "csv=p=0", out / f], capture_output=True, text=True).stdout.strip()
    print(f, r)
r = subprocess.run(["ffmpeg", "-hide_banner", "-i", out / "short.mp4", "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
import re; print("loudness", re.findall(r"I:\s+(-?[\d.]+) LUFS", r)[-1], "LUFS, true peak", re.findall(r"Peak:\s+(-?[\d.]+) dBFS", r)[-1])
