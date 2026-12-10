#!/usr/bin/env python3
"""Gajendra Moksham: 3D-look pictures (made in Canva, full size in art/ai/NN.png) brought to life in code.

    python3 draw_scenes.py 1 5 12      # a still of each scene at its hit word (art/NN.png)

Every scene is the picture plus effects drawn fresh for each frame: water glints, drifting mist, floating light,
fireflies, rain, god rays, ripples, the discus streak and the rising glow. The renderer's camera moves, punch-ins
and shakes run on top. A scene with no picture in art/ai/ falls back to the code-drawn version
(draw_scenes_code.py) or, if there is none, to the renderer's labelled placeholder.

Positions are fractions of the frame (x, y in 0..1), so they survive a re-generated picture.
"""
import importlib.util
import math
import pathlib
import random
import sys

import numpy as np
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2] / ".claude" / "skills" / "toon-short" / "scripts"))
import stickdraw  # noqa: E402
from stickdraw import *  # noqa: E402,F403

ART, AI, PREVIEW = HERE / "art", HERE / "art" / "ai", HERE / "art" / "ai_preview"
ANIMATED = True

_code = None
_img = {}


def code_scenes():
    global _code
    if _code is None:
        spec = importlib.util.spec_from_file_location("draw_scenes_code", HERE / "draw_scenes_code.py")
        _code = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(_code)
    return _code


def picture(i):
    """The scene's picture as a skia image covering 1440x2560 (cropped to 9:16), or None."""
    if i not in _img:
        f = next((d / f"{i:02d}.{e}" for d in (AI, PREVIEW) for e in ("png", "jpg", "jpeg", "webp")
                  if (d / f"{i:02d}.{e}").exists()), None)        # full size first, then Canva's small preview
        if f is None:
            _img[i] = None
        else:
            im = Image.open(f).convert("RGB")
            s = max(W / im.width, H / im.height)
            im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
            x0, y0 = (im.width - W) // 2, (im.height - H) // 2
            im = im.crop((x0, y0, x0 + W, y0 + H))
            a = np.dstack([np.asarray(im), np.full((H, W, 1), 255, np.uint8)])
            _img[i] = skia.Image.fromarray(a, colorType=skia.ColorType.kRGBA_8888_ColorType)
    return _img[i]


CLIPS = ART / "clips"
_cap = {}

# Which stretch of which animated clip each line plays: (file in art/clips/raw, start s, end s, flip).
# Canva made three clips of 5-second shots (A: scenes 1-5, B: 6-10, C: 11-14). Until clip C exists, lines 11-14
# re-use A and B footage in new ways: Vishnu's run slowed down (never mirrored: that swaps the hands holding
# the conch and discus), the moonlit struggle with the discus drawn in code,
# the still lake with two lights rising, the golden herd at peace.
SOURCES = {
    1: ("partA.mp4", 0, 5), 2: ("partA.mp4", 5, 10), 3: ("partA.mp4", 10, 15), 4: ("partA.mp4", 15, 20),
    5: ("partA.mp4", 20, 25),
    6: ("partB.mp4", 0, 5), 7: ("partB.mp4", 5, 10.3), 8: ("partB.mp4", 10.5, 15.2), 9: ("partB.mp4", 15.4, 20),
    10: ("partB.mp4", 20, 23), 11: ("partB.mp4", 23, 25),
    12: ("partA.mp4", 0.5, 5), 13: ("partB.mp4", 5, 10.3), 14: ("partA.mp4", 5, 10),
}
if (CLIPS / "raw" / "partC.mp4").exists():
    SOURCES.update({11: ("partC.mp4", 0, 5), 12: ("partC.mp4", 5, 10), 13: ("partC.mp4", 10, 15),
                    14: ("partC.mp4", 15, 20)})


def clip_frame(i, A):
    """Line i's stretch of animated footage at the moment matching A.t, as a 1440x2560 skia image, or None.

    The stretch fills the shot: shorter than the line, it plays in slow motion (down to 0.4x); longer, faster
    (up to 2x). Outside the shot (during transitions) it holds its first or last frame."""
    src = SOURCES.get(i)
    if src is None or not (CLIPS / "raw" / src[0]).exists():
        return None
    name, t0, t1 = src[:3]
    flip = len(src) > 3 and src[3]
    # Frames come from art/clips/frames/<clip>/NNNN.jpg (one file per frame, 24 fps), extracted once with
    #   ffmpeg -i art/clips/raw/partA.mp4 -q:v 2 art/clips/frames/partA/%04d.jpg
    # Reading files is safe in the renderer's forked worker processes; a video decoder there can hang.
    fdir = CLIPS / "frames" / name.rsplit(".", 1)[0]
    if name not in _cap:
        if not fdir.exists():
            fdir.mkdir(parents=True)
            import subprocess
            subprocess.run(["ffmpeg", "-v", "error", "-i", str(CLIPS / "raw" / name), "-q:v", "2",
                            str(fdir / "%04d.jpg")], check=True)
        _cap[name] = (24.0, len(list(fdir.glob("*.jpg"))), {})
    fps, n, cache = _cap[name]
    rate = max(0.4, min(2.0, (t1 - t0) / max(0.1, A.dur)))
    tc = min(t1 - 1.0 / fps, t0 + max(0.0, A.t) * rate)
    k = int(max(0, min(n - 1, tc * fps)))
    key = (k, flip)
    if key not in cache:
        im = Image.open(fdir / f"{k + 1:04d}.jpg").convert("RGB")
        if flip:
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        s = max(W / im.width, H / im.height)
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        x0, y0 = (im.width - W) // 2, (im.height - H) // 2
        im = im.crop((x0, y0, x0 + W, y0 + H))
        a = np.dstack([np.asarray(im), np.full((H, W, 1), 255, np.uint8)])
        if len(cache) > 6:
            cache.clear()
        cache[key] = skia.Image.fromarray(a, colorType=skia.ColorType.kRGBA_8888_ColorType)
    return cache[key]


def animated(i):
    src = SOURCES.get(i)
    return (src is not None and (CLIPS / "raw" / src[0]).exists()) or picture(i) is not None or i in code_scenes().SCENES


# ------------------------------------------------------------------ effects (x, y as fractions of the frame)
def breathe(cv, img, A, amp=0.012, period=7.0):
    """The picture with a slow breathing scale, so a held frame never goes dead."""
    k = 1.0 + amp * (0.5 + 0.5 * math.sin(2 * math.pi * A.t / period))
    c = cv.c
    c.save()
    c.translate(W / 2, H / 2); c.scale(k, k); c.translate(-W / 2, -H / 2)
    c.drawImageRect(img, skia.Rect.MakeWH(W, H), skia.SamplingOptions(skia.FilterMode.kLinear))
    c.restore()


def glints(cv, A, y0, y1, n=90, rgb=(255, 248, 225), a=0.5, seed=3):
    """Sparkles on water between heights y0 and y1, each flickering on its own rhythm."""
    rnd = random.Random(seed)
    for _ in range(n):
        x, y = rnd.uniform(0, 1) * W, rnd.uniform(y0, y1) * H
        ph, sp = rnd.uniform(0, 6.3), rnd.uniform(1.5, 3.5)
        f = max(0.0, math.sin(A.t * sp + ph)) ** 6
        L = rnd.uniform(14, 46) * (0.5 + (y / H - y0) / max(0.01, y1 - y0))
        if f > 0.02:
            cv.c.drawLine(x - L / 2, y, x + L / 2, y, paint(rgb, a * f, stroke=3, blur=1.5))


def mist(cv, A, y, h=0.08, a=0.22, rgb=(230, 236, 246), speed=18, seed=4):
    """Soft bands of mist drifting sideways at height y."""
    rnd = random.Random(seed)
    for k in range(5):
        x = (rnd.uniform(0, W) + speed * A.t * (1 + 0.3 * k)) % (W + 1000) - 500
        yy = (y + rnd.uniform(-h, h)) * H
        r = rnd.uniform(260, 520)
        cv.c.drawOval(skia.Rect.MakeLTRB(x - r, yy - r * 0.22, x + r, yy + r * 0.22), paint(rgb, a, blur=60))


def motes(cv, A, n=40, rgb=(255, 226, 150), a=0.7, rise=40, y0=0.2, y1=0.9, size=(3, 8), seed=5, sway=30):
    """Floating specks of light (fireflies, pollen, divine dust) drifting up and swaying."""
    rnd = random.Random(seed)
    for _ in range(n):
        x0, yy0 = rnd.uniform(0, W), rnd.uniform(y0, y1) * H
        sp, ph = rnd.uniform(0.6, 1.4), rnd.uniform(0, 6.3)
        y = yy0 - rise * sp * A.t
        span = (y1 - y0) * H
        y = y1 * H - ((y1 * H - y) % span)
        x = x0 + sway * math.sin(A.t * 0.7 * sp + ph)
        f = 0.5 + 0.5 * math.sin(A.t * 2.2 * sp + ph)
        r = rnd.uniform(*size)
        cv.c.drawCircle(x, y, r * 2.5, paint(rgb, a * 0.25 * f, blur=r * 2))
        cv.c.drawCircle(x, y, r, paint(light(rgb, 0.5), a * f))


def rays(cv, A, x, y, angs, length=2600, width=160, rgb=(255, 236, 180), a=0.14, period=5.0):
    """God rays from (x, y), gently pulsing."""
    k = 0.75 + 0.25 * math.sin(2 * math.pi * A.t / period)
    for j, ang in enumerate(angs):
        g = math.radians(ang)
        dx, dy = math.cos(g), math.sin(g)
        px, py = -dy, dx
        w0, w1 = width * 0.15, width * (1.0 + 0.2 * math.sin(A.t * 0.9 + j))
        X, Y = x * W, y * H
        pts = [(X + px * w0, Y + py * w0), (X + dx * length + px * w1, Y + dy * length + py * w1),
               (X + dx * length - px * w1, Y + dy * length - py * w1), (X - px * w0, Y - py * w0)]
        cv.c.drawPath(path(pts), paint(rgb, a * k, blur=30, blend="screen"))


def ripples(cv, A, x, y, n=3, period=2.4, r_max=360, a=0.35, squash=0.24):
    for k in range(n):
        u = ((A.t / period) + k / n) % 1.0
        r = 40 + u * r_max
        cv.c.drawOval(skia.Rect.MakeLTRB(x * W - r, y * H - r * squash, x * W + r, y * H + r * squash),
                      paint((235, 245, 250), a * (1 - u), stroke=5))


def glow(cv, x, y, r, rgb, a):
    cv.c.drawCircle(x * W, y * H, r, rad(x * W, y * H, r, [rgb, rgb], alphas=[a, 0.0], blend="screen"))


def flashwash(cv, a, rgb=(255, 250, 235)):
    if a > 0.01:
        cv.c.drawRect(skia.Rect.MakeWH(W, H), paint(rgb, min(1.0, a), blend="screen"))


def discus(cv, A, t_hit, x0, y0, x1, y1, r=70):
    """The Sudarshana discus streaking from (x0, y0) to (x1, y1), arriving on the hit word, then a flash."""
    u = A.ramp(t_hit - 0.55, t_hit)
    if 0 < u < 1 or (A.t >= t_hit and A.t < t_hit + 0.8):
        e = u * u
        x, y = (x0 + (x1 - x0) * e) * W, (y0 + (y1 - y0) * e) * H
        for k in range(8):                                   # trail
            ek = max(0.0, e - k * 0.04)
            tx, ty = (x0 + (x1 - x0) * ek) * W, (y0 + (y1 - y0) * ek) * H
            cv.c.drawCircle(tx, ty, r * (1 - k * 0.1), paint((255, 220, 120), 0.18 * (1 - k / 8), blur=20, blend="screen"))
        cv.c.save(); cv.c.translate(x, y); cv.c.rotate(A.t * 900)
        cv.c.drawCircle(0, 0, r * 1.8, paint((255, 214, 110), 0.45, blur=30, blend="screen"))
        cv.c.drawCircle(0, 0, r, paint((255, 236, 170), 0.95, stroke=14))
        for s in range(12):
            g = s * math.pi / 6
            cv.c.drawLine(r * 0.2 * math.cos(g), r * 0.2 * math.sin(g), r * math.cos(g), r * math.sin(g),
                          paint((255, 240, 190), 0.9, stroke=5))
        cv.c.restore()
    flashwash(cv, 0.9 * math.exp(-max(0.0, A.t - t_hit) * 5) if A.t >= t_hit else 0.0)


def twinkle(cv, A, n=60, y1=0.3, seed=8):
    rnd = random.Random(seed)
    for _ in range(n):
        x, y = rnd.uniform(0, W), rnd.uniform(0, y1) * H
        f = max(0.0, math.sin(A.t * rnd.uniform(1, 3) + rnd.uniform(0, 6.3))) ** 4
        cv.c.drawCircle(x, y, rnd.uniform(2, 4), paint((255, 255, 240), 0.8 * f))


def time_lapse(cv, A):
    """Scene 6: the sky's light cycles quickly (day, rain, night) over the held picture."""
    ph = (A.t / 1.2) % 1.0
    tint = [(255, 230, 170), (120, 140, 170), (40, 50, 110)][int(ph * 3) % 3]
    cv.c.drawRect(skia.Rect.MakeWH(W, H * 0.55), paint(tint, 0.18, blend="soft"))
    if int(ph * 3) % 3 == 1:
        rain(cv, n=500, a=0.3, t=A.t)


# ------------------------------------------------------------------ scenes (the picture, then what moves in it)
def fx01(cv, A):        # night struggle: splash glints, ripples, mist, twinkling stars
    twinkle(cv, A, y1=0.25)
    glints(cv, A, 0.62, 0.95, n=110, a=0.55)
    ripples(cv, A, 0.5, 0.72)
    mist(cv, A, 0.66, a=0.16)
    hit = A.w("మొసలితో")
    flashwash(cv, 0.35 * math.exp(-max(0.0, A.t - hit) * 6) if A.t >= hit else 0.0, rgb=(200, 220, 255))


def fx02(cv, A):        # golden Trikuta: pollen drifting, sea glints
    motes(cv, A, n=50, rgb=(255, 220, 140), a=0.6, rise=20, y0=0.25, y1=0.8)
    glints(cv, A, 0.7, 0.98, n=80, rgb=(255, 236, 190), a=0.5)


def fx03(cv, A):        # bright lake, then the snap
    glints(cv, A, 0.6, 0.98, n=100, a=0.6)
    ripples(cv, A, 0.45, 0.7, period=3.0, a=0.25)
    hit = A.w("పట్టుకుంది")
    flashwash(cv, 0.4 * math.exp(-max(0.0, A.t - hit) * 7) if A.t >= hit else 0.0)


def fx04(cv, A):        # the herd pulls: dust and splashes glinting
    motes(cv, A, n=30, rgb=(240, 210, 160), a=0.45, rise=10, y0=0.45, y1=0.75, sway=60)
    glints(cv, A, 0.65, 0.98, n=90, a=0.5)


def fx05(cv, A):        # tired eye: dark water, slow mist
    mist(cv, A, 0.7, a=0.2, rgb=(180, 190, 210), speed=10)
    glints(cv, A, 0.7, 0.98, n=50, a=0.3)


def fx06(cv, A):        # 1000 years: the sky cycles
    time_lapse(cv, A)
    glints(cv, A, 0.68, 0.98, n=60, a=0.4)


def fx07(cv, A):        # stillness: very little moves
    mist(cv, A, 0.68, a=0.18, speed=6)
    twinkle(cv, A, n=30, y1=0.2)


def fx08(cv, A):        # the call: rays from the parting clouds, rising light
    rays(cv, A, 0.5, 0.05, [70, 80, 90, 100, 110], a=0.16)
    motes(cv, A, n=45, rgb=(255, 230, 160), a=0.7, rise=60, y0=0.15, y1=0.85)


def fx09(cv, A):        # Vaikuntha: divine dust, soft halo pulse on 'విన్నాడు'
    motes(cv, A, n=60, rgb=(255, 236, 180), a=0.6, rise=25, y0=0.1, y1=0.9)
    hit = A.w("విన్నాడు")
    glow(cv, 0.5, 0.38, 700, (255, 230, 170), 0.35 * A.ramp(hit - 0.3, hit + 0.4))


def fx10(cv, A):        # the rush: streaking light
    motes(cv, A, n=50, rgb=(255, 230, 170), a=0.6, rise=0, sway=0, y0=0.1, y1=0.9)
    for k in range(10):
        y = (0.15 + 0.07 * k) * H
        x = ((A.t * 2400 + k * 377) % (W + 900)) - 450
        cv.c.drawLine(x, y, x + 420, y, paint((255, 245, 220), 0.12, stroke=6, blur=6, blend="screen"))


def fx11(cv, A):        # running through the sky: clouds of light streaming past
    fx10(cv, A)


def fx12(cv, A):        # the discus falls from the sky onto the struggle (footage: the moonlit lake)
    rays(cv, A, 0.7, 0.0, [95, 105, 115, 125], a=0.14)
    discus(cv, A, A.w("మెరిసింది"), 0.78, 0.02, 0.14, 0.64, r=90)


def soul(cv, A, x, t0, t1, seed):
    """A golden light rising out of the water, leaving sparkles: a freed soul."""
    u = A.ramp(t0, t1)
    if u <= 0:
        return
    y = 0.74 - 0.6 * u
    X, Y = x * W + 40 * math.sin(A.t * 1.3 + seed), y * H
    cv.c.drawCircle(X, Y, 260, rad(X, Y, 260, [(255, 230, 160), (255, 230, 160)], alphas=[0.55, 0.0], blend="screen"))
    cv.c.drawCircle(X, Y, 46, paint((255, 250, 225), 0.95, blur=10))
    rnd = random.Random(seed)
    for k in range(24):
        v = rnd.uniform(0, 1)
        ty = Y + v * 0.35 * H * u
        tx = X + rnd.uniform(-60, 60) * v
        cv.c.drawCircle(tx, ty, rnd.uniform(3, 7), paint((255, 236, 180), 0.8 * (1 - v), blur=2))


def fx13(cv, A):        # release: two lights rise from the still lake (the Gandharva and the king)
    soul(cv, A, 0.32, 0.2, A.dur, 3)
    soul(cv, A, 0.68, 0.6, A.dur + 0.3, 7)
    motes(cv, A, n=70, rgb=(255, 240, 200), a=0.8, rise=90, y0=0.2, y1=0.9)
    glow(cv, 0.5, 0.45, 650, (255, 240, 210), 0.25 + 0.1 * math.sin(A.t * 2))
    hit = A.w("విముక్తి")
    flashwash(cv, 0.5 * math.exp(-max(0.0, A.t - hit) * 4) if A.t >= hit else 0.0)


def fx14(cv, A):        # peace: golden light, pollen, calm glints
    mist(cv, A, 0.64, a=0.2, rgb=(255, 236, 210), speed=8)
    glints(cv, A, 0.62, 0.98, n=70, rgb=(255, 230, 190), a=0.45)
    motes(cv, A, n=25, rgb=(255, 224, 170), a=0.4, rise=15, y0=0.3, y1=0.7)


FX = {i: globals()[f"fx{i:02d}"] for i in range(1, 15)}
GRADE = {5: ((150, 160, 200), 0.1), 7: ((140, 150, 210), 0.12), 13: ((255, 210, 150), 0.16)}


def draw(i, A=None, scale=1.0):
    A = A or Anim()
    clip = clip_frame(i, A)
    img = picture(i)
    if clip is None and img is None:
        return code_scenes().draw(i, A, scale)
    cv = Canvas(scale=scale)
    stickdraw.ANIM_T = A.t
    if clip is not None:                       # real motion from the animated clip
        cv.c.drawImageRect(clip, skia.Rect.MakeWH(W, H), skia.SamplingOptions(skia.FilterMode.kLinear))
    else:
        breathe(cv, img, A)
    FX[i](cv, A)
    tint, amt = GRADE.get(i, (None, 0.0))
    return cv.finish(tint, amt, paper=0.0, seed=7)


if __name__ == "__main__":
    want = [int(a) for a in sys.argv[1:]] or list(FX)
    ART.mkdir(exist_ok=True)
    for i in want:
        if animated(i):
            Image.fromarray(draw(i)).save(ART / f"{i:02d}.png", optimize=True)
            print(f"art/{i:02d}.png")
