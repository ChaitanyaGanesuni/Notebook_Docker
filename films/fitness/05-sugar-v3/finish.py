"""Finish Short #5 v2: mux the picture with the -14 LUFS mix and write every deliverable into output/.

    python3 finish.py /path/to/pic.mp4 [cover_frame.png]

output/final_youtube_short.mp4   1080x1920, 30 fps, H.264 High, AAC 256k, faststart
output/cover_thumbnail.jpg       a caption-free X-ray frame + the title words
output/final_voiceover.wav       the narration alone (Kokoro, 24 kHz)
output/subtitles.srt             sentence cues on Whisper's word times
output/preview.mp4, stills.jpg, loop_seam.jpg   checks (smaller copy, contact sheet, last frame | first frame)
"""
import json, pathlib, re, shutil, subprocess, sys
P = pathlib.Path(__file__).resolve().parent
pic = sys.argv[1]; out = P / "output"; out.mkdir(exist_ok=True)
run = lambda *a: subprocess.run([str(x) for x in a], check=True)
FONT = P.parent / "fonts" / "cond.ttf"
# master
run("ffmpeg", "-v", "error", "-y", "-i", pic, "-i", P / "audio" / "mix_final.m4a", "-map", "0:v", "-map", "1:a",
    "-c:v", "libx264", "-profile:v", "high", "-crf", "21", "-preset", "slow", "-pix_fmt", "yuv420p", "-r", "30",
    "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-shortest", "-movflags", "+faststart", out / "final_youtube_short.mp4")
run("ffmpeg", "-v", "error", "-y", "-i", out / "final_youtube_short.mp4", "-c:v", "libx264", "-b:v", "3.2M", "-maxrate", "4M", "-bufsize", "8M",
    "-preset", "slow", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out / "preview.mp4")
shutil.copy(P / "audio" / "narration.wav", out / "final_voiceover.wav")
# subtitles: sentence cues from the words (display forms: digits kept)
WJ = json.load(open(P / "audio" / "words.json"))["words"]
def ts(x): h, r = divmod(x, 3600); m, s = divmod(r, 60); return f"{int(h):02d}:{int(m):02d}:{int(s):02d},{int(round((s % 1) * 1000)):03d}"
cues, cur = [], []
for w in WJ:
    cur.append(w)
    d = (w["disp"] or "").strip()
    if d.endswith((".", "?", ":")) or (d.endswith(",") and len(cur) >= 4):
        cues.append(cur); cur = []
if cur: cues.append(cur)
with open(out / "subtitles.srt", "w") as f:
    for i, c in enumerate(cues, 1):
        txt = " ".join(x["disp"] for x in c if x["disp"]).strip()
        f.write(f"{i}\n{ts(c[0]['start'])} --> {ts(c[-1]['end'] + 0.15)}\n{txt}\n\n")
# cover: frame 80 (2.67 s: the glass torso, the glowing liver, "30 DAYS. ZERO ADDED SUGAR.") rendered without captions
#   (three3d: node render.js scene_short5v2_cover.js - --stills /tmp/cov --list 80), plus the question at the bottom
src = sys.argv[2] if len(sys.argv) > 2 else "/tmp/cov/f0080.png"
shutil.copy(src, "/tmp/cover_src.png")
dt = lambda text, y, size, color, bw=10: f"drawtext=fontfile={FONT}:text='{text}':x=(w-text_w)/2:y={y}:fontsize={size}:fontcolor={color}:borderw={bw}:bordercolor=0x080a18"
vf = ",".join([dt("WHAT HAPPENS TO", 1170, 100, "white"), dt("YOUR LIVER?", 1285, 150, "0xffd23f", 14)])
run("ffmpeg", "-v", "error", "-y", "-i", "/tmp/cover_src.png", "-vf", vf, "-q:v", "2", out / "cover_thumbnail.jpg")
# checks
run("ffmpeg", "-v", "error", "-y", "-i", out / "final_youtube_short.mp4", "-vf", "fps=0.5,scale=270:-1,tile=7x2", "-frames:v", "1", "-q:v", "3", out / "stills.jpg")
run("ffmpeg", "-v", "error", "-y", "-sseof", "-0.04", "-i", out / "final_youtube_short.mp4", "-frames:v", "1", "-vf", "scale=360:-1", "/tmp/last.png")
run("ffmpeg", "-v", "error", "-y", "-i", out / "final_youtube_short.mp4", "-frames:v", "1", "-vf", "scale=360:-1", "/tmp/first.png")
run("ffmpeg", "-v", "error", "-y", "-i", "/tmp/last.png", "-i", "/tmp/first.png", "-filter_complex", "hstack", out / "loop_seam.jpg")
for f in ("final_youtube_short.mp4", "preview.mp4"):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration,size,bit_rate", "-of", "csv=p=0", out / f], capture_output=True, text=True).stdout.strip()
    print(f, r)
r = subprocess.run(["ffmpeg", "-hide_banner", "-i", out / "final_youtube_short.mp4", "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
print("loudness", re.findall(r"I:\s+(-?[\d.]+) LUFS", r)[-1], "LUFS, true peak", re.findall(r"Peak:\s+(-?[\d.]+) dBFS", r)[-1])
