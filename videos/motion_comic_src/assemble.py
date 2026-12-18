"""Assemble the 10 Colab clips (s01.mp4 ... s10.mp4) into the final 50 s film.

Usage: python3 assemble.py <clips_dir> <soundtrack.wav> <output.mp4>

Each clip is upscaled to 1920x1080, fitted to its slot in the soundtrack timeline, joined with moving
transitions (whip pans, zoom, impact flashes, a dip to black at the part break), then letterboxed, graded
with a vignette and film grain, and muxed with the narration/music/SFX soundtrack.
"""
import subprocess, sys, os

clips_dir, soundtrack, out = sys.argv[1:4]
# slot length of each shot in the soundtrack timeline (seconds), total 50
SLOTS = [4, 5, 5, 6, 5, 5, 5, 5, 6, 4]
# transition into the next shot: (xfade type, duration)
TRANS = [("zoomin", .4),      # aerial -> close-up
         ("smoothleft", .3),  # whip into the charge
         ("smoothleft", .3),  # whip into the draw
         ("fadewhite", .25),  # release -> explosion
         ("fadeblack", .6),   # part break
         ("fadewhite", .25),  # bow snaps
         ("smoothright", .3), # whip to the wreck
         ("circleopen", .4),  # rising to the hero shot
         ("fade", .8)]        # into the sunset silhouette
FPS = 24

inputs, chains = [], []
for i, slot in enumerate(SLOTS):
    path = os.path.join(clips_dir, f"s{i + 1:02d}.mp4")
    inputs += ["-i", path]
    # pad each clip so the overlap of the following transition does not eat its slot
    pad = TRANS[i][1] if i < len(TRANS) else 0
    chains.append(f"[{i}:v]fps={FPS},scale=1920:1080:flags=lanczos,setsar=1,"
                  f"tpad=stop_mode=clone:stop_duration={slot},trim=duration={slot + pad},"
                  f"setpts=PTS-STARTPTS,format=yuv420p[v{i}]")
# chain the xfades
prev, t = "v0", 0.0
for i, (kind, d) in enumerate(TRANS):
    t += SLOTS[i]
    lab = f"x{i}"
    chains.append(f"[{prev}][v{i + 1}]xfade=transition={kind}:duration={d}:offset={t:.3f}[{lab}]")
    prev = lab
total = sum(SLOTS)
chains.append(f"[{prev}]trim=duration={total},vignette=PI/5,noise=alls=10:allf=t,"
              f"drawbox=x=0:y=0:w=iw:h=70:color=black:t=fill,drawbox=x=0:y=ih-70:w=iw:h=70:color=black:t=fill,"
              f"fade=t=in:d=0.6,fade=t=out:st={total - 2}:d=2,format=yuv420p[vout]")

cmd = ["ffmpeg", "-v", "error", "-y", *inputs, "-i", soundtrack,
       "-filter_complex", ";".join(chains), "-map", "[vout]", "-map", f"{len(SLOTS)}:a",
       "-c:v", "libx264", "-preset", "slow", "-crf", "21", "-r", "30",
       "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out]
subprocess.run(cmd, check=True)
print("wrote", out)
