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

import cv2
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
DEPTH = ART / "depth"
OVERSCAN = 1.07          # picture drawn a little larger than the frame so parallax never shows an edge


def _fit(im):
    """Cover-crop a PIL image to W x H (the 1440x2560 design space)."""
    s = max(W / im.width, H / im.height) * OVERSCAN
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x0, y0 = (im.width - W) // 2, (im.height - H) // 4      # keep more of the top: heads live there
    return im.crop((x0, y0, x0 + W, y0 + H))


def layers(i):
    """(rgb uint8 HxWx3, depth float32 HxW in 0..1, near = 1) for picture i, or None."""
    if i not in _img:
        n = i if isinstance(i, str) else f"{i:02d}"
        f = PICS.with_name("canva_hd") / f"{n}.png"          # Real-ESRGAN upscale (make_hd.py) if present
        f = f if f.exists() else PICS / f"{n}.png"
        if not f.exists():
            _img[i] = None
        else:
            rgb = np.asarray(_fit(Image.open(f).convert("RGB")))
            d = DEPTH / f"{n}.png"
            dep = (np.asarray(_fit(Image.open(d).convert("L")), np.float32) / 255) if d.exists() \
                else np.full(rgb.shape[:2], 0.5, np.float32)
            # grow the near layers a little so they slide over the background instead of tearing at their edges
            dep = cv2.dilate(dep, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31)))
            dep = cv2.GaussianBlur(dep, (0, 0), 6)
            _img[i] = (rgb, dep)
    return _img[i]


def picture(i):
    return layers(i)


_grid = {}


def parallax(cv, i, A, scale, dx=0.0, dy=0.0, zoom=0.0, pivot=0.35, cx=0.5, cy=0.45, base=1.0, sx=None, sy=None):
    """Draw picture i as a 2.5D scene: near layers (depth 1) move by dx/dy (fractions of the width) and grow by
    `zoom`, layers at depth `pivot` stay put, the far ones drift the other way. `base` scales the whole picture
    about (cx, cy) for punch-ins, and puts that point at (sx, sy) on screen (default: where it is). Backward warp with cv2.remap at the output resolution."""
    rgb, dep = layers(i)
    pw, ph = int(round(W * scale)), int(round(H * scale))
    key = (i, pw)
    if key not in _grid:
        r = cv2.resize(rgb, (pw, ph), interpolation=cv2.INTER_AREA)
        d = cv2.resize(dep, (pw, ph), interpolation=cv2.INTER_AREA)
        ys, xs = np.mgrid[0:ph, 0:pw].astype(np.float32)
        _grid[key] = (r, d, xs, ys)
    r, d, xs, ys = _grid[key]
    f = d - pivot
    k = base * (1.0 + zoom * f)
    X0, Y0 = cx * pw, cy * ph
    SX, SY = (cx if sx is None else sx) * pw, (cy if sy is None else sy) * ph
    mx = X0 + (xs - SX - dx * pw * f) / k
    my = Y0 + (ys - SY - dy * pw * f) / k
    out = cv2.remap(r, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    a = np.dstack([out, np.full((ph, pw, 1), 255, np.uint8)])
    img = skia.Image.fromarray(np.ascontiguousarray(a), colorType=skia.ColorType.kRGBA_8888_ColorType)
    cv.c.drawImageRect(img, skia.Rect.MakeWH(W, H), skia.SamplingOptions(skia.FilterMode.kLinear))


def vignette(cv, a=0.42, cy=0.42):
    """Darken the corners so the eye goes to the figures; a little depth for free."""
    sh = skia.GradientShader.MakeRadial(skia.Point(W / 2, H * cy), H * 0.62,
                                        [skia.Color4f(0, 0, 0, 0), skia.Color4f(0, 0, 0, 0), skia.Color4f(0, 0, 0, a)],
                                        [0.0, 0.55, 1.0])
    p = skia.Paint(Shader=sh)
    cv.c.drawRect(skia.Rect.MakeWH(W, H), p)


def ease(u):
    u = max(0.0, min(1.0, u))
    return u * u * (3 - 2 * u)


# Camera per scene: (dx start, dx end, dy start, dy end, zoom start, zoom end, cx, cy). dx/dy in fractions of the
# width for the nearest layer; zoom is the extra growth of near layers (a dolly). Eased over the shot.
CAM = {
    2: (0.03, -0.03, 0, 0, 0.00, 0.10, 0.5, 0.40),      # orbit across Krishna and Karna
    3: (0, 0, 0.02, -0.02, 0.00, 0.14, 0.5, 0.45),      # rise and push toward the throne
    4: (-0.035, 0.035, 0, 0, 0.02, 0.08, 0.5, 0.02),    # track along the chariot
    5: (0, 0, 0, 0, 0.00, 0.18, 0.5, 0.40),             # slow dolly into his face
    6: (0.03, -0.02, 0, 0, 0.02, 0.10, 0.5, 0.60),      # glide over the river
    7: (-0.03, 0.03, 0, 0, 0.00, 0.08, 0.5, 0.40),
    8: (0.03, -0.03, -0.01, 0.01, 0.00, 0.10, 0.5, 0.40),
    9: (0, 0, 0.025, -0.02, 0.00, 0.16, 0.5, 0.30),     # crane up toward the Sun
    10: (-0.03, 0.03, 0, 0, 0.00, 0.10, 0.5, 0.40),
    11: (0.04, -0.03, 0, 0, 0.00, 0.12, 0.5, 0.40),
    12: (0.03, -0.03, 0, 0, 0.00, 0.08, 0.5, 0.45),
    13: (-0.03, 0.03, 0.01, -0.01, 0.00, 0.12, 0.5, 0.15),
}


# Cut-ins: on a word, the long lines cut (with a flash) to a close-up of a face in the same picture.
# (word, face x, face y in the source picture's fractions, zoom). More cuts, more faces, more feeling.
INSERT = {
    7: ("తెలిస్తే", 0.37, 0.12, 2.0),       # Karna: "if he knows, he'll give the kingdom to me"
    8: ("ఉత్తరీయం", 0.17, 0.30, 2.2),       # Kunti waiting in the shade of his cloth
    10: ("అర్జునుడు", 0.52, 0.17, 2.2),     # Kunti's tears at "if Arjuna falls, I"
    12: ("ధర్మరాజు", 0.33, 0.43, 1.9),      # Yudhishthira breaks
}


def frame_xy(x, y):
    """Source-picture fractions -> design-frame fractions (cover crop with overscan, see _fit)."""
    return x * OVERSCAN - (OVERSCAN - 1) / 2, y * OVERSCAN - (OVERSCAN - 1) / 4


def closeup(cv, i, A, scale, x, y, k, t_in, drift=0.08):
    """A close-up of (x, y) at zoom k, clamped so the picture never runs out, slowly pushing in."""
    cx, cy = frame_xy(x, y)
    k = k * (1 + drift * ease((A.t - t_in) / 3.0))
    sx = min(cx * k, max(1 - (1 - cx) * k, 0.5))
    sy = min(cy * k, max(1 - (1 - cy) * k, 0.40))
    parallax(cv, i, A, scale, dx=0.01, zoom=0.05, base=k, cx=cx, cy=cy, sx=sx, sy=sy)
    if A.t >= t_in:
        flashwash(cv, 0.45 * math.exp(-(A.t - t_in) * 9), (255, 245, 225))


def teaser(cv, A, scale, t_in):
    """Line 13's last words, "next story: who took your armour?": cut to Indra, disguised, asking for it."""
    u = ease((A.t - t_in) / max(1.0, A.dur - t_in))
    parallax(cv, "13b", A, scale, dx=0.03 - 0.05 * u, zoom=0.04 + 0.10 * u, base=1.0 + 0.25 * u, cx=0.70, cy=0.52)
    glow(cv, 0.3, 0.68, 300, (255, 210, 120), 0.22 + 0.1 * math.sin(A.t * 3))     # the armour's glow
    glow(cv, 0.71, 0.48, 70, (190, 215, 255), 0.25 + 0.2 * max(0.0, math.sin(A.t * 7)))  # Indra's eyes
    motes(cv, A, n=30, rgb=(255, 224, 170), a=0.4, rise=15, y0=0.3, y1=0.8)
    flashwash(cv, 0.6 * math.exp(-(A.t - t_in) * 8), (255, 245, 225))


def camera(cv, i, A, scale):
    if i == 13 and layers("13b") is not None and A.t >= A.w("తర్వాతి"):
        teaser(cv, A, scale, A.w("తర్వాతి"))
        return
    if i in INSERT:
        word, x, y, k = INSERT[i]
        t_in = A.w(word)
        if A.t >= t_in:
            closeup(cv, i, A, scale, x, y, k, t_in)
            return
    dx0, dx1, dy0, dy1, z0, z1, cx, cy = CAM[i]
    u = ease(A.t / max(1.0, A.dur))
    parallax(cv, i, A, scale, dx0 + (dx1 - dx0) * u, dy0 + (dy1 - dy0) * u, z0 + (z1 - z0) * u, cx=cx, cy=cy)


# The cold open (line 1) is a fast montage. Cut times in seconds from the start of the film, measured on the
# narration (silences in audio/narration.m4a + the 0.9 s cold open): "ఒక్క", "అయినా", "ఎందుకు".
HOOK_CUTS = (4.20, 7.27, 8.42)


def hook(cv, A, scale):
    c1, c2, c3 = HOOK_CUTS
    t = A.t
    if t < c1:              # Karna in the night camp: snap out of an extreme close-up, then a slow dolly in
        e = 1 - ease(t / 0.6)                       # 1 -> 0: face close-up (face centred high) -> full figure
        parallax(cv, 1, A, scale, dx=0.02 * ease(t / c1), zoom=0.06 + 0.08 * ease(t / c1), base=1.0 + 0.9 * e,
                 cx=0.45, cy=0.075, sx=0.45 + 0.05 * e, sy=0.075 * (1.0 + 0.9 * e))  # never past the top edge
        embers(cv, A); twinkle(cv, A, n=30, y1=0.3)
        flicker(cv, A, 0.04, 0.62, 260, seed=1); flicker(cv, A, 0.05, 0.42, 200, seed=2)
        hitflash(cv, A, "తమ్ముడిని", 0.3, 5, (255, 200, 150))
    elif t < c2:            # the throne he was offered: push in
        u = ease((t - c1) / (c2 - c1))
        parallax(cv, 3, A, scale, dy=0.02 - 0.03 * u, zoom=0.04 + 0.12 * u, base=1.55 + 0.10 * u, cx=0.46, cy=0.36, sy=0.42)  # tight on him; line 3 is the wide reveal
        rays(cv, A, 0.5, -0.05, [70, 80, 90, 100, 110], a=0.14)
        motes(cv, A, n=50, rgb=(255, 236, 180), a=0.6, rise=30, y0=0.1, y1=0.95)
    else:                   # his face as he refuses; a hard punch-in on "why?"
        u = ease((t - c2) / 1.2)
        p = 0.22 * ease((t - c3) / 0.18) if t >= c3 else 0.0
        parallax(cv, 5, A, scale, zoom=0.05 + 0.10 * u, base=1.0 + p, cx=0.5, cy=0.33)
        shards(cv, A)
    for c in HOOK_CUTS:     # a white flash on every cut
        if t >= c:
            flashwash(cv, 0.55 * math.exp(-(t - c) * 9), (255, 245, 225))


def animated(i):
    return layers(i) is not None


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
    hitflash(cv, A, "తమ్ముడిని", 0.25, 5, (255, 200, 150))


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


def fx13(cv, A):        # Karna alone at sunrise (the teaser after "తర్వాతి" has its own effects)
    if layers("13b") is not None and A.t >= A.w("తర్వాతి"):
        return
    rays(cv, A, 0.83, 0.54, [170, 185, 200, 215, 230], a=0.1)
    glints(cv, A, 0.62, 0.9, n=70, rgb=(255, 230, 170), a=0.5)
    motes(cv, A, n=20, rgb=(255, 224, 170), a=0.35, rise=15, y0=0.3, y1=0.7)


FX = {i: globals()[f"fx{i:02d}"] for i in range(1, 14)}
GRADE = {12: ((200, 190, 220), 0.06)}


def draw(i, A=None, scale=1.0):
    A = A or Anim()
    cv = Canvas(scale=scale)
    stickdraw.ANIM_T = A.t
    if i == 1 and layers(1) is not None:
        hook(cv, A, scale)
        vignette(cv)
        return cv.finish(None, 0.0, paper=0.0, seed=7)
    if layers(i) is not None:
        camera(cv, i, A, scale)
    FX[i](cv, A)
    vignette(cv)
    tint, amt = GRADE.get(i, (None, 0.0))
    return cv.finish(tint, amt, paper=0.0, seed=7)


if __name__ == "__main__":
    want = [int(a) for a in sys.argv[1:]] or list(FX)
    for i in want:
        if animated(i):
            Image.fromarray(draw(i)).save(ART / f"{i:02d}.png", optimize=True)
            print(f"art/{i:02d}.png")
