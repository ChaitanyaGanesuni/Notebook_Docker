#!/usr/bin/env python3
"""Measure pacing / look / audio metrics of a Short and save a keyframe grid.

Usage: python3 scripts/analyze_visuals.py OUT.json video1.mp4 [video2.mp4 ...]
Per video:
  cuts (hard scene changes), cuts_per_10s, avg_shot_sec, max_static_sec
  visual_changes_per_10s (cuts + big motion/content changes)
  first3s: luma (0-255), saturation (0-255), contrast (luma std), motion (mean optical-flow px/frame @270w)
  whole: luma, saturation, contrast, motion
  audio: integrated LUFS, leading_silence_sec, silence gaps (>=0.35 s below -35 dB), mean volume
  keyframe grid -> data/keyframes/<name>.jpg (0,1,2,3,10,25,end-2 s)
"""
import json, os, re, subprocess, sys
import cv2
import numpy as np

SAMPLE_FPS = 10
W = 270


def probe_duration(p):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p],
                         capture_output=True, text=True).stdout.strip()
    return float(out or 0)


def frames(p):
    cap = cv2.VideoCapture(p)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    step = max(1, round(fps / SAMPLE_FPS))
    i = 0
    while True:
        ok, f = cap.read()
        if not ok:
            break
        if i % step == 0:
            h = int(f.shape[0] * W / f.shape[1])
            yield i / fps, cv2.resize(f, (W, h), interpolation=cv2.INTER_AREA)
        i += 1
    cap.release()


def visual(p):
    rows, f1 = [], []
    prev_g = prev_hist = None
    for t, f in frames(p):
        hsv = cv2.cvtColor(f, cv2.COLOR_BGR2HSV)
        g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
        hist = cv2.calcHist([hsv], [0, 1], None, [32, 16], [0, 180, 0, 256])
        cv2.normalize(hist, hist)
        corr, motion, diff = 1.0, 0.0, 0.0
        if prev_g is not None:
            corr = cv2.compareHist(prev_hist, hist, cv2.HISTCMP_CORREL)
            flow = cv2.calcOpticalFlowFarneback(prev_g, g, None, 0.5, 3, 15, 3, 5, 1.2, 0)
            motion = float(np.linalg.norm(flow, axis=2).mean())
            diff = float(cv2.absdiff(prev_g, g).mean())
        rows.append(dict(t=t, luma=float(g.mean()), sat=float(hsv[..., 1].mean()), contrast=float(g.std()),
                         corr=float(corr), motion=motion, diff=diff))
        if not f1 or t - f1[-1][0] >= 0.999:
            f1.append((t, g))
        prev_g, prev_hist = g, hist
    return rows, f1


def novelty(rows):
    """Seconds (of 1-s windows) in which the view changes a lot vs 1 s earlier.
    Catches the continuous 'chase camera' style that never hard-cuts."""
    by = {}
    for r in rows:
        by.setdefault(int(r["t"]), r)
    return by


def summarize(rows, dur, frames_1s=None):
    def agg(rs):
        if not rs:
            return {}
        return {k: round(float(np.mean([r[k] for r in rs])), 2) for k in ("luma", "sat", "contrast", "motion")}

    # hard cut: colour histogram decorrelates sharply AND pixels jump
    cuts = [r["t"] for r in rows[1:] if r["corr"] < 0.55 and r["diff"] > 18]
    # merge cuts closer than 0.3 s (fades)
    merged = []
    for c in cuts:
        if not merged or c - merged[-1] > 0.3:
            merged.append(c)
    # visual change event: cut, or a strong content/motion change, at most one per 0.5 s
    ev = []
    for r in rows[1:]:
        if (r["corr"] < 0.8 and r["diff"] > 10) or r["motion"] > 6 or r["t"] in merged:
            if not ev or r["t"] - ev[-1] >= 0.5:
                ev.append(r["t"])
    bounds = [0.0] + merged + [dur]
    shots = [b - a for a, b in zip(bounds, bounds[1:]) if b > a]
    # longest stretch with no visual change event
    eb = [0.0] + ev + [dur]
    max_static = max(b - a for a, b in zip(eb, eb[1:]))
    # novelty: compare each 1-s sample with the previous one (grey thumbnails)
    nov = []
    if frames_1s:
        for (t0, a), (t1, b) in zip(frames_1s, frames_1s[1:]):
            ha = cv2.calcHist([a], [0], None, [32], [0, 256]); hb = cv2.calcHist([b], [0], None, [32], [0, 256])
            cv2.normalize(ha, ha); cv2.normalize(hb, hb)
            d = float(cv2.absdiff(a, b).mean())
            if d > 22 or cv2.compareHist(ha, hb, cv2.HISTCMP_CORREL) < 0.7:
                nov.append(t1)
    nb = [0.0] + nov + [dur]
    return dict(
        new_view_per_10s=round(len(nov) / dur * 10, 2) if dur else 0,
        max_same_view_sec=round(max(b - a for a, b in zip(nb, nb[1:])), 1),
        cuts=len(merged), cut_times=[round(c, 2) for c in merged],
        cuts_per_10s=round(len(merged) / dur * 10, 2) if dur else 0,
        avg_shot_sec=round(float(np.mean(shots)), 2) if shots else dur,
        visual_changes_per_10s=round(len(ev) / dur * 10, 2) if dur else 0,
        max_static_sec=round(max_static, 2),
        first3s=agg([r for r in rows if r["t"] < 3]),
        whole=agg(rows),
        first_frame=agg(rows[:1]),
    )


def audio(p):
    r = subprocess.run(["ffmpeg", "-nostats", "-i", p, "-af", "ebur128,silencedetect=n=-35dB:d=0.35,volumedetect",
                        "-f", "null", "-"], capture_output=True, text=True).stderr
    if "Stream #0:1" not in r and "Audio:" not in r:
        return {"has_audio": False}
    lufs = re.findall(r"I:\s+(-?[\d.]+) LUFS", r)
    starts = [float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", r)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", r)]
    gaps = list(zip(starts, ends + [None] * (len(starts) - len(ends))))
    lead = next((e for s, e in gaps if s <= 0.05 and e is not None), 0.0)
    mean_vol = re.findall(r"mean_volume: (-?[\d.]+) dB", r)
    return dict(has_audio=True, lufs=float(lufs[-1]) if lufs else None, leading_silence_sec=round(lead, 2),
                silence_gaps=len([g for g in gaps if g[0] > 0.05]),
                silence_total_sec=round(sum((e or 0) - s for s, e in gaps if e), 2),
                mean_volume_db=float(mean_vol[0]) if mean_vol else None)


def keyframes(p, dur, name, outdir="data/keyframes"):
    os.makedirs(outdir, exist_ok=True)
    ts = [t for t in (0, 1, 2, 3, 10, 25) if t < dur - 0.5] + [max(0, dur - 2)]
    tiles = []
    for t in ts:
        raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t), "-i", p, "-frames:v", "1", "-vf",
                              "scale=240:-2", "-f", "image2pipe", "-vcodec", "png", "-"], capture_output=True).stdout
        img = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR) if raw else None
        if img is None:
            continue
        cv2.putText(img, f"{t:.0f}s", (6, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2)
        tiles.append(img)
    if tiles:
        h = min(t.shape[0] for t in tiles)
        grid = np.hstack([t[:h] for t in tiles])
        out = os.path.join(outdir, name + ".jpg")
        cv2.imwrite(out, grid, [cv2.IMWRITE_JPEG_QUALITY, 85])
        return out


def main():
    out, vids = sys.argv[1], sys.argv[2:]
    res = json.load(open(out)) if os.path.exists(out) else {}
    for p in vids:
        name = os.path.splitext(os.path.basename(p))[0]
        if name in res:
            continue
        dur = probe_duration(p)
        rows, f1 = visual(p)
        s = summarize(rows, dur, f1)
        s.update(duration_sec=round(dur, 2), audio=audio(p), keyframe_grid=keyframes(p, dur, name))
        res[name] = s
        json.dump(res, open(out, "w"), indent=1)
        print(name, dur, s["cuts_per_10s"], s["max_static_sec"], s["first3s"], s["audio"].get("lufs"))


if __name__ == "__main__":
    main()
