"""Measure a reference video: cuts, camera movement, colour, loudness and how it opens and closes.

These are the parts a machine can measure. Story, emotion and symbolism still need someone to look
at the contact sheet, which `contact_sheet` writes next to the numbers.
"""
from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

import cv2
import numpy as np


def probe(path: Path) -> dict:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)], capture_output=True, text=True, check=True)
    d = json.loads(out.stdout)
    v = next(s for s in d["streams"] if s["codec_type"] == "video")
    a, b = map(int, v["r_frame_rate"].split("/"))
    return dict(width=v["width"], height=v["height"], fps=a / b, duration=float(d["format"]["duration"]),
                video_duration=float(v.get("duration") or d["format"]["duration"]), has_audio=any(s["codec_type"] == "audio" for s in d["streams"]))


def loudness(path: Path) -> dict:
    err = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-map", "0:a:0", "-af", "ebur128=peak=true", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    tail = err[err.rfind("Summary:"):]
    pick = lambda rx: float(m[1]) if (m := re.search(rx, tail)) else None
    return dict(lufs=pick(r"I:\s+(-?[\d.]+) LUFS"), range_lu=pick(r"LRA:\s+(-?[\d.]+) LU"), true_peak=pick(r"Peak:\s+(-?[\d.]+) dBFS"))


def shots(path: Path) -> list[dict]:
    """Split at hard cuts, and describe the camera inside each shot from tracked background points."""
    cap = cv2.VideoCapture(str(path))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    prev = prev_hist = None
    cur, out, n, start = [], [], 0, 0

    def close(end):
        if end <= start:
            return
        a = np.array(cur) if cur else np.array([[1, 0, 0, 0, 0, 0]], float)
        zoom, x, y = (np.prod(a[:, 0]) - 1) * 100, a[:, 1].sum(), a[:, 2].sum()
        move = "zoom in" if zoom > 6 else "zoom out" if zoom < -6 else "pan or tilt" if max(abs(x), abs(y)) > 6 else "locked"
        out.append(dict(start=round(start / fps, 2), length=round((end - start) / fps, 2), camera=move, zoom_pct=round(zoom, 1), pan_x_pct=round(x, 1),
                        pan_y_pct=round(y, 1), motion=round(a[:, 3].mean(), 1), warmth=round(a[:, 4].mean()), brightness=round(a[:, 5].mean())))

    while True:
        ok, f = cap.read()
        if not ok:
            break
        s = cv2.resize(f, (320, max(2, int(320 * f.shape[0] / f.shape[1]))))
        g = cv2.cvtColor(s, cv2.COLOR_BGR2GRAY)
        h = cv2.calcHist([cv2.cvtColor(s, cv2.COLOR_BGR2HSV)], [0, 2], None, [24, 16], [0, 180, 0, 256])
        cv2.normalize(h, h)
        if prev is not None:
            corr, diff = cv2.compareHist(prev_hist, h, cv2.HISTCMP_CORREL), cv2.absdiff(g, prev).mean()
            if (corr < .72 and diff > 10) or diff > 38:
                close(n)
                cur, start = [], n
            else:
                p = cv2.goodFeaturesToTrack(prev, 200, .01, 7)
                if p is not None and len(p) > 12:
                    q, st, _ = cv2.calcOpticalFlowPyrLK(prev, g, p, None)
                    a, b = p[st == 1], q[st == 1]
                    m = cv2.estimateAffinePartial2D(a, b, method=cv2.RANSAC, ransacReprojThreshold=1.5)[0] if len(a) > 10 else None
                    if m is not None:
                        c = np.array([160, g.shape[0] / 2])
                        d = m[:, :2] @ c + m[:, 2] - c
                        cur.append((np.hypot(m[0, 0], m[1, 0]), d[0] / 3.2, d[1] / g.shape[0] * 100, diff, s[:, :, 2].mean() - s[:, :, 0].mean(), g.mean()))
        prev, prev_hist, n = g, h, n + 1
    close(n)
    return out


def frame_at(path: Path, t: float) -> np.ndarray | None:
    cap = cv2.VideoCapture(str(path))
    cap.set(cv2.CAP_PROP_POS_MSEC, max(0, t) * 1000)
    ok, f = cap.read()
    return f if ok else None


def similarity(a: np.ndarray, b: np.ndarray) -> float:
    """1.0 = same picture. Used to judge whether the end flows back into the start."""
    k = lambda f: cv2.GaussianBlur(cv2.resize(f, (90, 160)), (0, 0), 2)
    if min(k(a).std(), k(b).std()) < 4:          # a black or flat frame matches anything
        return 0.0
    return round(float(cv2.matchTemplate(k(a), k(b), cv2.TM_CCOEFF_NORMED)[0, 0]), 2)


def contact_sheet(path: Path, out: Path, every: float = .5, cols: int = 10, width: int = 200) -> None:
    info = probe(path)
    fr = [cv2.resize(f, (width, int(width * f.shape[0] / f.shape[1]))) for t in np.arange(0, info["video_duration"] - .05, every) if (f := frame_at(path, t)) is not None]
    fr += [np.zeros_like(fr[0])] * (-len(fr) % cols)
    cv2.imwrite(str(out), np.vstack([np.hstack(fr[i:i + cols]) for i in range(0, len(fr), cols)]))


def analyse(path: Path) -> dict:
    info, s = probe(path), shots(path)
    lit = [x for x in s if x["brightness"] > 6] or s                     # skip black padding at either end
    first, last = frame_at(path, lit[0]["start"] + .05), frame_at(path, lit[-1]["start"] + lit[-1]["length"] - .15)
    return dict(file=Path(path).name, **info, **(loudness(path) if info["has_audio"] else {}), shots=s, shot_count=len(s),
                mean_shot=round(sum(x["length"] for x in s) / len(s), 2), longest_shot=max(x["length"] for x in s),
                locked_share=round(sum(x["length"] for x in s if x["camera"] == "locked") / sum(x["length"] for x in s), 2),
                loop_similarity=similarity(first, last) if first is not None and last is not None else None)
