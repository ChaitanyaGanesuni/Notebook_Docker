"""Measure our own Shorts from the repo: words, duration, words per minute, scene cuts per second (ffmpeg scene detection)."""
import json, pathlib, re, subprocess
ROOT = pathlib.Path(__file__).resolve().parents[1]
out = []
for d in ["01-pushups", "02-walking", "03-deadhang", "04-squats"]:
    p = ROOT / d
    try: S = json.load(open(p / "script.json"))
    except Exception: continue
    lines = S["takes"][0]["lines"]; words = sum(len(re.findall(r"[\w'%,.-]+", l["text"])) for l in lines)
    vid = p / "out" / "short.mp4"
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", vid], capture_output=True, text=True).stdout or 0)
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", vid, "-vf", "select='gt(scene,0.28)',showinfo", "-vsync", "vfr", "-f", "null", "-"], capture_output=True, text=True).stderr
    cuts = len(re.findall(r"pts_time:", r))
    first = lines[0]["text"]
    out.append(dict(short=d, words=words, duration_sec=round(dur, 1), wpm=round(words / dur * 60) if dur else None, cuts=cuts,
                    seconds_per_cut=round(dur / max(1, cuts), 1), first_line=first, first_line_words=len(first.split()), last_line=lines[-1]["text"]))
json.dump(out, open(pathlib.Path(__file__).parent / "data" / "ours_metrics.json", "w"), indent=1)
for o in out: print(o)
