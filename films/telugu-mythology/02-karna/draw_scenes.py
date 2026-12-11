#!/usr/bin/env python3
"""Karna's secret (Katha Sagaram #2): Canva pictures (art/canva/NN.png, full size, one per line) brought to life in
code: a slow breathing push, light rays, embers, river glints, flickering lamps, the shattering vision, the arrow.
The renderer's camera moves, punch-ins and shakes run on top.

    python3 draw_scenes.py 1 9 11     # a still of each scene at its hit word (art/NN.png)

Effect helpers come from Short #1 (../01-gajendra/draw_scenes_v1.py). Positions are fractions of the frame.
"""
import importlib.util
import math
import pathlib
import random
import sys

import numpy as np
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location("gaj_v1", HERE.parent / "01-gajendra" / "draw_scenes_v1.py")
v1 = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(v1)
globals().update({k: getattr(v1, k) for k in dir(v1) if not k.startswith("_")})
HERE = pathlib.Path(__file__).resolve().parent         # v1 brought its own HERE; put ours back

ART = HERE / "art"
PICS = ART / "canva"
ANIMATED = True
_img = {}


def picture(i):
    if i not in _img:
        f = PICS / f"{i:02d}.png"
        if not f.exists():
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


def animated(i):
    return picture(i) is not None


def hitflash(cv, A, word, peak=0.5, decay=4.0, rgb=(255, 248, 230)):
    t = A.w(word)
    if A.t >= t:
        flashwash(cv, peak * math.exp(-(A.t - t) * decay), rgb)


def embers(cv, A, n=60, seed=11):
    motes(cv, A, n=n, rgb=(255, 150, 60), a=0.85, rise=70, y0=0.35, y1=1.0, size=(2, 6), seed=seed, sway=40)


def flicker(cv, A, x, y, r, amt=1.0, seed=0):
    f = 0.75 + 0.25 * math.sin(A.t * 9.0 + seed) * math.sin(A.t * 13.7 + 2 * seed)
    glow(cv, x, y, r, (255, 190, 90), 0.35 * f * amt)


def shards(cv, A, n=26, seed=5):
    """Golden splinters drifting outward from the centre: the vision breaking."""
    rnd = random.Random(seed)
    for k in range(n):
        ang = rnd.uniform(0, 2 * math.pi)
        sp = rnd.uniform(60, 220)
        d = 120 + sp * A.t
        x, y = W / 2 + math.cos(ang) * d, H * 0.45 + math.sin(ang) * d
        s = rnd.uniform(10, 26)
        cv.c.save(); cv.c.translate(x, y); cv.c.rotate(math.degrees(ang) + A.t * rnd.uniform(-90, 90))
        cv.c.drawRect(skia.Rect.MakeXYWH(-s, -s / 3, 2 * s, s / 1.5), paint((255, 225, 150), 0.55, blur=2, blend="screen"))
        cv.c.restore()


def arrow(cv, A, t_hit, x0, y0, x1, y1):
    """A streak of light flying from (x0, y0) to (x1, y1), arriving at t_hit."""
    u = A.ramp(t_hit - 0.45, t_hit)
    if u <= 0 or A.t > t_hit + 0.25:
        return
    X0, Y0, X1, Y1 = x0 * W, y0 * H, x1 * W, y1 * H
    hx, hy = X0 + (X1 - X0) * u, Y0 + (Y1 - Y0) * u
    tx, ty = X0 + (X1 - X0) * max(0.0, u - 0.35), Y0 + (Y1 - Y0) * max(0.0, u - 0.35)
    cv.c.drawLine(tx, ty, hx, hy, paint((255, 230, 150), 0.9, stroke=14, blur=6, blend="screen"))
    cv.c.drawCircle(hx, hy, 40, paint((255, 245, 210), 0.9, blur=14, blend="screen"))


def fx01(cv, A):        # night camp: embers, torch flicker, stars
    embers(cv, A)
    flicker(cv, A, 0.04, 0.62, 260, seed=1); flicker(cv, A, 0.05, 0.42, 200, seed=2)
    twinkle(cv, A, n=30, y1=0.3)
    hitflash(cv, A, "తమ్ముడు", 0.25, 5, (255, 200, 150))


def fx02(cv, A):        # sunset gate: dust in the light
    motes(cv, A, n=40, rgb=(255, 220, 160), a=0.5, rise=15, y0=0.1, y1=0.8)
    glow(cv, 0.94, 0.16, 420, (255, 200, 120), 0.25 + 0.05 * math.sin(A.t * 1.5))


def fx03(cv, A):        # the golden vision
    rays(cv, A, 0.5, -0.05, [70, 80, 90, 100, 110], a=0.12)
    motes(cv, A, n=60, rgb=(255, 236, 180), a=0.6, rise=30, y0=0.1, y1=0.95)


def fx04(cv, A):        # Arjuna at the reins: light streaming past
    rays(cv, A, 0.8, 0.0, [95, 110, 125], a=0.12)
    motes(cv, A, n=40, rgb=(255, 236, 190), a=0.5, rise=0, sway=0, y0=0.1, y1=0.9)
    hitflash(cv, A, "నడుపుతాడు", 0.3, 5)


def fx05(cv, A):        # the vision shatters
    shards(cv, A)
    glow(cv, 0.66, 0.64, 320, (255, 210, 120), 0.25 + 0.15 * A.ramp(A.w("వద్దు") - 0.2, A.w("వద్దు") + 0.3))
    hitflash(cv, A, "వద్దు", 0.35, 4)


def fx06(cv, A):        # the river and the baby
    glints(cv, A, 0.38, 0.62, n=60, rgb=(255, 230, 200), a=0.45)
    mist(cv, A, 0.36, a=0.18, rgb=(255, 228, 220), speed=7)
    glow(cv, 0.6, 0.66, 160, (255, 220, 140), 0.3 + 0.1 * math.sin(A.t * 2.2))


def fx07(cv, A):        # dusk on the chariot
    motes(cv, A, n=30, rgb=(255, 210, 150), a=0.45, rise=10, y0=0.1, y1=0.6)


def fx08(cv, A):        # the Ganga at dawn
    rays(cv, A, 0.93, 0.37, [175, 190, 205, 220], a=0.1)
    glints(cv, A, 0.6, 0.86, n=70, rgb=(255, 236, 190), a=0.5)
    mist(cv, A, 0.6, a=0.15, rgb=(255, 236, 210), speed=6)


def fx09(cv, A):        # the Sun speaks
    rays(cv, A, 0.47, 0.06, [60, 75, 90, 105, 120], a=0.14)
    glow(cv, 0.47, 0.06, 500, (255, 240, 200), 0.3 + 0.25 * A.ramp(A.w("నిజం") - 0.6, A.w("నిజం")))
    hitflash(cv, A, "నిజం", 0.45, 3)


def fx10(cv, A):        # five lamps, the middle one flickering
    for k, x in enumerate((0.105, 0.265, 0.475, 0.665, 0.84)):
        flicker(cv, A, x, 0.885, 120, amt=1.6 if k == 2 else 0.8, seed=k)
    glints(cv, A, 0.82, 0.98, n=40, rgb=(255, 200, 120), a=0.4)


def fx11(cv, A):        # day 17: dust, the arrow
    motes(cv, A, n=60, rgb=(230, 190, 140), a=0.5, rise=-10, sway=60, y0=0.4, y1=1.0, size=(2, 7))
    t = A.w("కూల్చింది")
    arrow(cv, A, t, 0.97, 0.245, 0.56, 0.33)
    hitflash(cv, A, "కూల్చింది", 0.6, 3.5)


def fx12(cv, A):        # the water rites
    mist(cv, A, 0.4, a=0.2, rgb=(230, 220, 210), speed=5)
    glints(cv, A, 0.7, 0.95, n=40, rgb=(255, 210, 160), a=0.35)


def fx13(cv, A):        # Karna alone at sunrise
    rays(cv, A, 0.83, 0.54, [170, 185, 200, 215, 230], a=0.1)
    glints(cv, A, 0.62, 0.9, n=70, rgb=(255, 230, 170), a=0.5)
    motes(cv, A, n=20, rgb=(255, 224, 170), a=0.35, rise=15, y0=0.3, y1=0.7)


FX = {i: globals()[f"fx{i:02d}"] for i in range(1, 14)}
GRADE = {12: ((200, 190, 220), 0.06)}


def draw(i, A=None, scale=1.0):
    A = A or Anim()
    img = picture(i)
    cv = Canvas(scale=scale)
    stickdraw.ANIM_T = A.t
    if img is not None:
        breathe(cv, img, A, amp=0.025, period=8.0)
    FX[i](cv, A)
    tint, amt = GRADE.get(i, (None, 0.0))
    return cv.finish(tint, amt, paper=0.0, seed=7)


if __name__ == "__main__":
    want = [int(a) for a in sys.argv[1:]] or list(FX)
    for i in want:
        if animated(i):
            Image.fromarray(draw(i)).save(ART / f"{i:02d}.png", optimize=True)
            print(f"art/{i:02d}.png")
