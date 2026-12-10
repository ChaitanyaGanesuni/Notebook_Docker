#!/usr/bin/env python3
"""Gajendra Moksham, version 2: new 3D-look art (art/v2/NN.png, one per line, kept on-model with
art/v2/character_sheet.png) and an image-to-video clip of every line (art/clips/raw/v2_NN.mp4, Kling 2.5 Turbo,
5 s, started from that picture). Code adds light on top: the flash on the hit words, drifting dust, glints.

    python3 draw_scenes.py 1 5 12      # a still of each scene at its hit word (art/NN.png)

Effect helpers (mist, motes, glints, glow, flashwash ...) come from draw_scenes_v1.py, the first version.
A line with no clip plays its picture with a slow breathing push; a line with neither falls back to version 1.
"""
import importlib.util
import math
import pathlib
import subprocess
import sys

import numpy as np
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location("draw_scenes_v1", HERE / "draw_scenes_v1.py")
v1 = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(v1)
# Everything version 1 defines (stickdraw's W, H, skia, Canvas, Anim, paint, and the effect helpers);
# the definitions below then replace picture, clip_frame, animated, FX and draw.
globals().update({k: getattr(v1, k) for k in dir(v1) if not k.startswith("_")})

ART = HERE / "art"
V2 = ART / "v2"
CLIPS = ART / "clips"
ANIMATED = True

# Seconds of each clip to use (start, end). Kling's first frames repeat the still, so most lines skip a little.
# Line 3: the bite lands at clip 2.5 s, set to meet 'పట్టుకుంది' (shot +2.7 s); after 3.4 s the crocodile swims off.
# Line 10: only the rush (0-2.7 s), in slow motion; later the camera drifts to the throne and the discus melts.
# Line 12: the discus hits the water at clip 3.2 s, set to meet 'మెరిసింది' (shot +4.3 s).
SPAN = {1: (0.3, 5.0), 2: (0.2, 5.0), 3: (0.2, 3.37), 4: (0.2, 5.0), 5: (0.3, 5.0), 6: (0.0, 5.0), 7: (0.0, 5.0),
        8: (0.2, 5.0), 9: (0.0, 5.0), 10: (0.0, 2.7), 11: (0.2, 5.0), 12: (0.0, 4.26), 13: (0.0, 5.0), 14: (0.0, 5.0)}

_img, _cap = {}, {}


def _to_skia(im):
    s = max(W / im.width, H / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x0, y0 = (im.width - W) // 2, (im.height - H) // 2
    im = im.crop((x0, y0, x0 + W, y0 + H))
    a = np.dstack([np.asarray(im), np.full((H, W, 1), 255, np.uint8)])
    return skia.Image.fromarray(a, colorType=skia.ColorType.kRGBA_8888_ColorType)


def picture(i):
    if i not in _img:
        f = V2 / f"{i:02d}.png"
        _img[i] = _to_skia(Image.open(f).convert("RGB")) if f.exists() else None
    return _img[i]


def clip_path(i):
    f = CLIPS / "raw" / f"v2_{i:02d}.mp4"
    return f if f.exists() else None


def clip_frame(i, A):
    """Line i's clip at the moment matching A.t, fitted to the shot (0.4x to 2x speed), or None.

    Frames are read from art/clips/frames/v2_NN/NNNN.jpg, extracted once: a video decoder inside the
    renderer's forked workers can hang, reading files is safe."""
    f = clip_path(i)
    if f is None:
        return None
    fdir = CLIPS / "frames" / f.stem
    if i not in _cap:
        if not fdir.exists():
            fdir.mkdir(parents=True)
            subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-q:v", "2", str(fdir / "%04d.jpg")], check=True)
        r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate",
                            "-of", "csv=p=0", str(f)], capture_output=True, text=True).stdout.strip()
        num, den = (r.split("/") + ["1"])[:2]
        _cap[i] = (float(num) / float(den or 1), len(list(fdir.glob("*.jpg"))), {})
    fps, n, cache = _cap[i]
    t0, t1 = SPAN.get(i, (0.0, n / fps))
    t1 = min(t1, n / fps)
    rate = max(0.4, min(2.0, (t1 - t0) / max(0.1, A.dur)))
    tc = min(t1 - 1.0 / fps, t0 + max(0.0, A.t) * rate)
    k = int(max(0, min(n - 1, tc * fps)))
    if k not in cache:
        if len(cache) > 6:
            cache.clear()
        cache[k] = _to_skia(Image.open(fdir / f"{k + 1:04d}.jpg").convert("RGB"))
    return cache[k]


def animated(i):
    return clip_path(i) is not None or picture(i) is not None or v1.animated(i)


def hitflash(cv, A, word, peak=0.55, decay=4.0, rgb=(255, 250, 235)):
    t = A.w(word)
    if A.t >= t:
        flashwash(cv, peak * math.exp(-(A.t - t) * decay), rgb)


# ------------------------------------------------------------------ light on top of each line's clip
def fx01(cv, A):        # moonlit struggle
    glints(cv, A, 0.55, 0.8, n=50, rgb=(225, 235, 255), a=0.35)
    hitflash(cv, A, "మొసలితో", 0.18, 6, (200, 220, 255))


def fx02(cv, A):        # golden Trikuta
    motes(cv, A, n=30, rgb=(255, 228, 160), a=0.45, rise=20, y0=0.2, y1=0.85)


def fx03(cv, A):        # the snap
    hitflash(cv, A, "పట్టుకుంది", 0.35, 7)


def fx04(cv, A):        # the herd pulls
    motes(cv, A, n=25, rgb=(255, 210, 150), a=0.35, rise=10, y0=0.4, y1=0.9)


def fx05(cv, A):        # strength draining
    mist(cv, A, 0.7, a=0.14, speed=8)


def fx06(cv, A):        # a thousand years
    twinkle(cv, A, n=25, y1=0.2)


def fx07(cv, A):        # stillness
    mist(cv, A, 0.66, a=0.12, speed=5)


def fx08(cv, A):        # the call
    motes(cv, A, n=40, rgb=(255, 230, 160), a=0.6, rise=60, y0=0.15, y1=0.85)
    hitflash(cv, A, "రావే", 0.28, 3, (255, 236, 190))


def fx09(cv, A):        # Vishnu hears
    t = A.w("విన్నాడు")
    glow(cv, 0.5, 0.3, 700, (255, 230, 170), 0.3 * A.ramp(t - 0.3, t + 0.4))


def fx10(cv, A):        # the rush
    motes(cv, A, n=30, rgb=(255, 230, 170), a=0.45, rise=0, sway=0, y0=0.1, y1=0.9)


def fx11(cv, A):        # the run
    motes(cv, A, n=30, rgb=(255, 236, 190), a=0.4, rise=0, sway=0, y0=0.1, y1=0.9)


def fx12(cv, A):        # the discus
    hitflash(cv, A, "మెరిసింది", 0.7, 3.5)


def fx13(cv, A):        # release
    motes(cv, A, n=50, rgb=(255, 240, 200), a=0.6, rise=80, y0=0.2, y1=0.9)
    hitflash(cv, A, "విముక్తి", 0.45, 4)


def fx14(cv, A):        # peace
    motes(cv, A, n=20, rgb=(255, 224, 170), a=0.35, rise=15, y0=0.3, y1=0.7)


FX = {i: globals()[f"fx{i:02d}"] for i in range(1, 15)}
GRADE = {5: ((150, 160, 200), 0.06), 7: ((140, 150, 210), 0.06)}


def draw(i, A=None, scale=1.0):
    A = A or Anim()
    clip, img = clip_frame(i, A), picture(i)
    if clip is None and img is None:
        return v1.draw(i, A, scale)
    cv = Canvas(scale=scale)
    stickdraw.ANIM_T = A.t
    if clip is not None:
        cv.c.drawImageRect(clip, skia.Rect.MakeWH(W, H), skia.SamplingOptions(skia.FilterMode.kLinear))
    else:
        breathe(cv, img, A, amp=0.03, period=9.0)
    FX[i](cv, A)
    tint, amt = GRADE.get(i, (None, 0.0))
    return cv.finish(tint, amt, paper=0.0, seed=7)


if __name__ == "__main__":
    want = [int(a) for a in sys.argv[1:]] or list(FX)
    for i in want:
        Image.fromarray(draw(i)).save(ART / f"{i:02d}.png", optimize=True)
        print(f"art/{i:02d}.png")
