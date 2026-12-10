"""Stick-figure cartoon kit: characters, poses, props and painted backgrounds, all drawn in code with skia.

Use it when a Short needs pictures and no AI image service is wanted or available. Everything is vector,
so scenes render at any size; the default canvas is 1440x2560 (9:16), enough room for toon_short.py's
camera moves. A project's scenes file imports this module and writes art/NN.png:

    from stickdraw import *
    cv = Canvas()
    sky(cv, [(250, 214, 150), (120, 170, 190)])
    Figure(cv, x=720, ground=1640, h=900, kind="soldier", pose="salute", dir=1, expr="stern").draw()
    cv.save("art/03.png", tint=(255, 200, 140), tint_amt=0.12)

Figures: a round head with dot eyes and brows for the expression, a coloured torso, thin limbs, round
hands. Kinds set the outfit (soldier, soldier_old, officer, traveller, suit, villager, official). Poses
are written as hand and foot targets, so they read the same at any size; dir=1 faces right, -1 left.
"""
import math
import unicodedata
import random

import numpy as np
import skia
from PIL import Image

W, H = 1440, 2560
INK = (26, 23, 21)
SKIN = (250, 238, 214)
STYLE = 1            # 2: the rounder, shaded look (bigger heads, eyes with whites, tapered limbs, light and shadow)
LIGHT = (-0.6, -0.8)  # where the light comes from (unit vector, screen axes): top-left by default
ANIM_T = 0.0         # the shot time, set by a scene's draw(): drives breathing and cloth sway in STYLE 2


# ------------------------------------------------------------------ basics
def color(rgb, a=1.0):
    return skia.Color(int(rgb[0]), int(rgb[1]), int(rgb[2]), int(255 * max(0.0, min(1.0, a))))


def paint(rgb=INK, a=1.0, stroke=None, blur=None, cap="round", blend=None):
    p = skia.Paint(AntiAlias=True, Color=color(rgb, a))
    if stroke is not None:
        p.setStyle(skia.Paint.kStroke_Style)
        p.setStrokeWidth(stroke)
        p.setStrokeCap(skia.Paint.kRound_Cap if cap == "round" else skia.Paint.kButt_Cap)
        p.setStrokeJoin(skia.Paint.kRound_Join)
    if blur:
        p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, blur))
    if blend == "screen":
        p.setBlendMode(skia.BlendMode.kScreen)
    elif blend == "multiply":
        p.setBlendMode(skia.BlendMode.kMultiply)
    elif blend == "overlay":
        p.setBlendMode(skia.BlendMode.kOverlay)
    elif blend == "soft":
        p.setBlendMode(skia.BlendMode.kSoftLight)
    return p


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def light(c, t):
    return mix(c, (255, 255, 255), t)


def dark(c, t):
    return mix(c, (0, 0, 0), t)


def path(points, close=True):
    p = skia.Path()
    p.moveTo(*points[0])
    for q in points[1:]:
        p.lineTo(*q)
    if close:
        p.close()
    return p


def lin(x0, y0, x1, y1, cols, pos=None, alphas=None):
    alphas = alphas or [1.0] * len(cols)
    sh = skia.GradientShader.MakeLinear([skia.Point(x0, y0), skia.Point(x1, y1)],
                                        [color(c, a) for c, a in zip(cols, alphas)], pos)
    p = skia.Paint(AntiAlias=True)
    p.setShader(sh)
    return p


def rad(x, y, r, cols, pos=None, alphas=None, blend=None):
    alphas = alphas or [1.0] * len(cols)
    sh = skia.GradientShader.MakeRadial(skia.Point(x, y), max(1.0, r), [color(c, a) for c, a in zip(cols, alphas)], pos)
    p = skia.Paint(AntiAlias=True)
    p.setShader(sh)
    if blend == "screen":
        p.setBlendMode(skia.BlendMode.kScreen)
    return p


_TEX = {}


def paper_texture(w, h, amount=5.0, seed=7):
    """Soft blotchy paper texture (int16, h x w), cached: the same for every frame of a scene."""
    key = (w, h, amount, seed)
    if key not in _TEX:
        rnd = np.random.default_rng(seed)
        small = rnd.normal(0, 1, (h // 40 + 2, w // 40 + 2)).astype(np.float32)
        tex = np.asarray(Image.fromarray(small).resize((w, h), Image.BICUBIC), np.float32) * amount
        _TEX[key] = np.round(tex).astype(np.int16)
    return _TEX[key]


class Canvas:
    """A 1440x2560 drawing space. scale < 1 renders it smaller (drafts) with the same coordinates."""

    def __init__(self, w=W, h=H, scale=1.0):
        self.w, self.h, self.scale = w, h, scale
        self.pw, self.ph = int(round(w * scale)), int(round(h * scale))
        self.surface = skia.Surface(self.pw, self.ph)
        self.c = self.surface.getCanvas()
        self.c.clear(color((0, 0, 0)))
        self.c.scale(scale, scale)

    def array(self):
        return self.surface.makeImageSnapshot().toarray(colorType=skia.ColorType.kRGBA_8888_ColorType)[..., :3]

    def finish(self, tint=None, tint_amt=0.0, paper=5.0, seed=7):
        """The finished frame as uint8 RGB: colour tint (multiply) and the paper texture."""
        if tint is not None and tint_amt:
            m = [255 * ((1 - tint_amt) + tint_amt * c / 255.0) for c in tint]
            self.c.drawRect(skia.Rect.MakeLTRB(0, 0, self.w, self.h), paint(m, blend="multiply"))
        a = self.array()
        if paper:
            a = np.clip(a.astype(np.int16) + paper_texture(self.pw, self.ph, paper, seed)[..., None], 0, 255).astype(np.uint8)
        return a

    def save(self, out, tint=None, tint_amt=0.0, grain=3.0, paper=5.0, seed=7):
        a = self.finish(tint, tint_amt, paper, seed).astype(np.float32)
        if grain:
            a += np.random.default_rng(seed).normal(0, grain, a.shape[:2]).astype(np.float32)[..., None]
        Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(out, optimize=True)


# ------------------------------------------------------------------ backgrounds
def sky(cv, cols, pos=None, y0=0, y1=None):
    cv.c.drawRect(skia.Rect.MakeLTRB(0, y0, cv.w, y1 or cv.h), lin(0, y0, 0, y1 or cv.h, cols, pos))


def glow(cv, x, y, r, rgb, a=0.6):
    cv.c.drawCircle(x, y, r, rad(x, y, r, [rgb, rgb, rgb], [0, 0.25, 1], [a, a * 0.45, 0], blend="screen"))


def sun(cv, x, y, r, rgb=(255, 240, 200), halo=4.0, a=0.55):
    glow(cv, x, y, r * halo, rgb, a)
    cv.c.drawCircle(x, y, r, paint(rgb))


def moon(cv, x, y, r, rgb=(214, 74, 52), halo=3.2):
    glow(cv, x, y, r * halo, rgb, 0.45)
    cv.c.drawCircle(x, y, r, paint(rgb))
    rnd = random.Random(3)
    for _ in range(6):
        cv.c.drawCircle(x + rnd.uniform(-0.55, 0.55) * r, y + rnd.uniform(-0.55, 0.55) * r, r * rnd.uniform(0.06, 0.16), paint(dark(rgb, 0.18), 0.6))


def stars(cv, n=120, y1=900, seed=5, t=0.0):
    rnd = random.Random(seed)
    for _ in range(n):
        x, y, r, a, ph = rnd.uniform(0, cv.w), rnd.uniform(0, y1), rnd.uniform(1.5, 4.0), rnd.uniform(0.3, 0.9), rnd.uniform(0, 6.3)
        cv.c.drawCircle(x, y, r, paint((255, 250, 230), a * (0.75 + 0.25 * math.sin(t * 3.0 + ph))))


def ridge(cv, y, amp, rgb, seed=1, wl=700, a=1.0, x0=0, x1=None, sharp=0.0):
    """A hill line from x0 to x1, filled to the bottom of the frame."""
    rnd = random.Random(seed)
    x1 = cv.w if x1 is None else x1
    comps = [(rnd.uniform(0.6, 1.4) * 2 * math.pi / (wl * f), rnd.uniform(0, 6.28), amp / f) for f in (1, 2.1, 4.3)]
    pts = [(x0, cv.h)]
    for x in range(int(x0), int(x1) + 21, 20):
        yy = y - sum(A * (math.sin(k * x + ph) + sharp * abs(math.sin(k * x * 0.5 + ph))) for k, ph, A in comps)
        pts.append((x, yy))
    pts.append((x1, cv.h))
    cv.c.drawPath(path(pts), paint(rgb, a))


def band(cv, y0, y1, rgb, a=0.5):
    """Soft horizontal band (mist, haze): fades in and out vertically."""
    cv.c.drawRect(skia.Rect.MakeLTRB(0, y0, cv.w, y1), lin(0, y0, 0, y1, [rgb, rgb, rgb], [0, 0.5, 1], [0, a, 0]))


def canopy(cv, y, rgb, seed=1, r=110, jitter=0.6, hi=None, a=1.0, x0=None, x1=None):
    """A row of round tree crowns at height y, solid below. hi = highlight colour on the crowns."""
    rnd = random.Random(seed)
    x0 = -r if x0 is None else x0
    x1 = cv.w + r if x1 is None else x1
    p = skia.Path()
    p.addRect(skia.Rect.MakeLTRB(x0, y, x1, cv.h))
    blobs, x = [], x0
    while x < x1:
        rr = r * rnd.uniform(0.7, 1.25)
        yy = y - rnd.uniform(0.0, jitter * r)
        p.addCircle(x, yy, rr)
        blobs.append((x, yy, rr))
        x += rr * rnd.uniform(0.8, 1.3)
    cv.c.drawPath(p, paint(rgb, a))
    if hi:
        cv.c.save()
        cv.c.clipPath(p, skia.ClipOp.kIntersect, True)
        for bx, by, br in blobs:
            cv.c.drawCircle(bx - br * 0.28, by - br * 0.34, br * 0.6, paint(hi, 0.32 * a, blur=br * 0.15))
        cv.c.restore()


def trunks(cv, xs, y0, y1, rgb, w=34):
    for x in xs:
        cv.c.drawLine(x, y0, x + w * 0.3, y1, paint(rgb, 1.0, stroke=w))


def vines(cv, n, rgb, seed=2, y1=900, w=8):
    rnd = random.Random(seed)
    for _ in range(n):
        x = rnd.uniform(0, cv.w)
        L = rnd.uniform(0.4, 1.0) * y1
        p = skia.Path()
        p.moveTo(x, -10)
        p.cubicTo(x + rnd.uniform(-60, 60), L * 0.3, x + rnd.uniform(-80, 80), L * 0.7, x + rnd.uniform(-40, 40), L)
        cv.c.drawPath(p, paint(rgb, 0.9, stroke=w))
        for k in range(int(L // 90)):
            t = (k + 0.5) / (L / 90)
            yy = t * L
            leaf(cv, x + rnd.uniform(-30, 30), yy, rnd.uniform(40, 70), rnd.choice([30, 150]) + rnd.uniform(-20, 20), rgb, wid=0.38, vein=False)


def leaf(cv, x, y, L, ang, rgb, wid=0.34, vein=True, a=1.0, outline=None):
    """A leaf from (x, y) pointing at angle ang (degrees, 0 = right, clockwise)."""
    c = cv.c
    c.save()
    c.translate(x, y)
    c.rotate(ang)
    p = skia.Path()
    p.moveTo(0, 0)
    p.cubicTo(L * 0.25, -L * wid, L * 0.75, -L * wid * 0.85, L, 0)
    p.cubicTo(L * 0.75, L * wid * 0.85, L * 0.25, L * wid, 0, 0)
    p.close()
    c.drawPath(p, paint(rgb, a))
    if outline:
        c.drawPath(p, paint(outline, a, stroke=max(2, L * 0.012)))
    if vein:
        vp = paint(dark(rgb, 0.25), 0.8 * a, stroke=max(2, L * 0.018))
        c.drawLine(0, 0, L * 0.92, 0, vp)
        for k in range(1, 6):
            t = k / 6.5
            c.drawLine(L * t, 0, L * (t + 0.1), -L * wid * 0.55, vp)
            c.drawLine(L * t, 0, L * (t + 0.1), L * wid * 0.55, vp)
    c.restore()


def leaf_fan(cv, x, y, n, L, ang, spread, rgb, seed=1, wid=0.3, shade=0.18):
    """A clump of big leaves fanning out from one point: jungle foreground framing."""
    rnd = random.Random(seed)
    for k in range(n):
        t = k / max(1, n - 1) - 0.5
        col = dark(rgb, rnd.uniform(0, shade)) if rnd.random() < 0.6 else light(rgb, rnd.uniform(0, shade * 0.6))
        leaf(cv, x, y, L * rnd.uniform(0.75, 1.1), ang + t * spread + rnd.uniform(-6, 6), col, wid=wid)


def frond(cv, x, y, L, ang, rgb, droop=0.35, w=10):
    c = cv.c
    c.save()
    c.translate(x, y)
    c.rotate(ang)
    sp = skia.Path()
    sp.moveTo(0, 0)
    sp.quadTo(L * 0.5, -L * 0.12, L, L * droop)
    c.drawPath(sp, paint(dark(rgb, 0.2), 1, stroke=w))
    for k in range(1, 16):
        t = k / 16
        px = L * (2 * (1 - t) * t * 0.5 + t * t)
        py = 2 * (1 - t) * t * (-L * 0.12) + t * t * L * droop
        ln = L * 0.28 * (1 - t * 0.7)
        for s in (-1, 1):
            c.drawLine(px, py, px + ln * 0.35, py + s * ln * 0.55 + ln * 0.5, paint(rgb, 1, stroke=w * 1.1))
    c.restore()


def palm(cv, x, y, h, lean=0.15, trunk=(126, 98, 66), leaves=(58, 128, 62), scale=1.0, sway=0.0):
    c = cv.c
    top = (x + lean * h, y - h)
    p = skia.Path()
    p.moveTo(x, y)
    p.quadTo(x + lean * h * 0.1, y - h * 0.55, *top)
    c.drawPath(p, paint(trunk, 1, stroke=h * 0.055))
    for k in range(1, 9):
        t = k / 9
        bx = (1 - t) ** 2 * x + 2 * (1 - t) * t * (x + lean * h * 0.1) + t * t * top[0]
        by = (1 - t) ** 2 * y + 2 * (1 - t) * t * (y - h * 0.55) + t * t * top[1]
        c.drawLine(bx - h * 0.025, by, bx + h * 0.025, by - h * 0.01, paint(dark(trunk, 0.3), 0.8, stroke=h * 0.008))
    L = h * 0.48 * scale
    for ang, d in ((200, 0.5), (230, 0.35), (265, 0.3), (300, 0.3), (335, 0.4), (-5, 0.55), (170, 0.6), (20, 0.7)):
        frond(cv, top[0], top[1], L, ang + sway * (1 if 90 < ang < 270 else -1), leaves, droop=d, w=h * 0.012)
    c.drawCircle(top[0], top[1] + h * 0.02, h * 0.03, paint((96, 70, 40)))


def hut(cv, x, y, s, wall=(196, 160, 104), roof=(170, 132, 70), lit=False, stilts=True):
    """A thatched stilt hut, base centre at (x, y), width s."""
    c = cv.c
    w, hh = s, s * 0.55
    fy = y - (s * 0.28 if stilts else 0)
    if stilts:
        for k in (-0.42, -0.14, 0.14, 0.42):
            c.drawLine(x + k * w, fy, x + k * w, y, paint(dark(wall, 0.45), 1, stroke=s * 0.04))
    c.drawRect(skia.Rect.MakeLTRB(x - w / 2, fy - hh, x + w / 2, fy), paint(wall))
    for k in range(1, 8):
        xx = x - w / 2 + k * w / 8
        c.drawLine(xx, fy - hh, xx, fy, paint(dark(wall, 0.2), 0.6, stroke=s * 0.01))
    dc = (255, 200, 110) if lit else dark(wall, 0.55)
    c.drawRect(skia.Rect.MakeLTRB(x - w * 0.1, fy - hh * 0.75, x + w * 0.1, fy), paint(dc))
    if lit:
        glow(cv, x, fy - hh * 0.4, s * 0.6, (255, 180, 90), 0.35)
    c.drawPath(path([(x - w * 0.68, fy - hh * 0.9), (x, fy - hh * 1.95), (x + w * 0.68, fy - hh * 0.9)]), paint(roof))
    for k in range(9):
        t = k / 8
        c.drawLine(x - w * 0.68 + t * w * 1.36, fy - hh * 0.9, x, fy - hh * 1.9, paint(dark(roof, 0.22), 0.5, stroke=s * 0.012))
    c.drawLine(x - w * 0.68, fy - hh * 0.9, x + w * 0.68, fy - hh * 0.9, paint(dark(roof, 0.35), 1, stroke=s * 0.03))


def smoke(cv, x, y, h, rgb=(225, 225, 220), a=0.45, seed=3, t=0.0):
    for k in range(12):
        f = ((k / 12) + t * 0.08) % 1.0
        cv.c.drawCircle(x + math.sin(f * 5 + t * 0.7) * h * 0.08 + f * h * 0.18, y - f * h, h * (0.05 + 0.08 * f),
                        paint(rgb, a * (1 - f) * min(1.0, f * 6), blur=h * 0.03))


def shafts(cv, x, y, angs, length, width, rgb=(255, 246, 210), a=0.16):
    for ang in angs:
        r = math.radians(ang)
        dx, dy = math.sin(r), math.cos(r)
        px, py = -dy, dx
        ex, ey = x + dx * length, y + dy * length
        p = path([(x + px * width * 0.15, y + py * width * 0.15), (ex + px * width, ey + py * width),
                  (ex - px * width, ey - py * width), (x - px * width * 0.15, y - py * width * 0.15)])
        pp = lin(x, y, ex, ey, [rgb, rgb], None, [a, 0])
        pp.setBlendMode(skia.BlendMode.kScreen)
        cv.c.drawPath(p, pp)


def rain(cv, n=900, rgb=(190, 205, 225), a=0.35, slant=0.18, seed=9, L=(60, 140), w=3, t=0.0, speed=2200):
    rnd = random.Random(seed)
    span = cv.h + 300
    for _ in range(n):
        x, y, l = rnd.uniform(-200, cv.w + 50), rnd.uniform(0, span), rnd.uniform(*L)
        sp = speed * rnd.uniform(0.85, 1.15)
        y = (y + t * sp) % span - 200
        x += slant * (t * sp % span)
        x = (x + 200) % (cv.w + 400) - 200
        cv.c.drawLine(x, y, x + slant * l, y + l, paint(rgb, a * rnd.uniform(0.5, 1.0), stroke=w))


def sea(cv, y0, y1, top=(96, 186, 214), bottom=(40, 120, 170), waves=True, seed=4, t=0.0):
    cv.c.drawRect(skia.Rect.MakeLTRB(0, y0, cv.w, y1), lin(0, y0, 0, y1, [top, bottom]))
    if waves:
        rnd = random.Random(seed + int(t * 4))       # the glints change four times a second
        for _ in range(int((y1 - y0) / 6)):
            yy = rnd.uniform(y0 + 8, y1)
            t = (yy - y0) / max(1, y1 - y0)
            xx, L = rnd.uniform(0, cv.w), 20 + 90 * t
            cv.c.drawLine(xx, yy, xx + L, yy, paint((255, 255, 255), 0.25 + 0.2 * t, stroke=2 + 4 * t))


def sand(cv, y0, y1, top=(238, 214, 160), bottom=(214, 184, 126), seed=6):
    cv.c.drawRect(skia.Rect.MakeLTRB(0, y0, cv.w, y1), lin(0, y0, 0, y1, [top, bottom]))
    rnd = random.Random(seed)
    for _ in range(260):
        cv.c.drawCircle(rnd.uniform(0, cv.w), rnd.uniform(y0, y1), rnd.uniform(2, 5), paint(dark(bottom, 0.15), 0.5))


def foam(cv, y, amp=14, seed=8, w=10, t=0.0):
    rnd = random.Random(seed)
    y = y + amp * 0.8 * math.sin(t * 1.6)                # the waterline washes in and out
    pts = [(x, y + amp * math.sin(x / 70 + t * 1.3 + rnd.uniform(0, 0.4))) for x in range(-20, cv.w + 40, 30)]
    cv.c.drawPath(path(pts, close=False), paint((255, 255, 255), 0.85, stroke=w))
    cv.c.drawPath(path([(x, yy + 26) for x, yy in pts], close=False), paint((255, 255, 255), 0.35, stroke=w * 0.6))


def grass(cv, y0, y1, rgb, n=400, seed=11, L=40, w=6):
    rnd = random.Random(seed)
    for _ in range(n):
        x, y = rnd.uniform(0, cv.w), rnd.uniform(y0, y1)
        l = L * rnd.uniform(0.5, 1.2) * (0.6 + 0.6 * (y - y0) / max(1, y1 - y0))
        cv.c.drawLine(x, y, x + rnd.uniform(-0.4, 0.4) * l, y - l, paint(rgb, 0.8, stroke=w))


def terraces(cv, y0, y1, cols, seed=12):
    """Rice paddies stepping down a valley: curved bands with bright water edges."""
    rnd = random.Random(seed)
    n = len(cols)
    for k in range(n):
        ya = y0 + (y1 - y0) * k / n
        ph = rnd.uniform(0, 6)
        pts = [(x, ya + 26 * math.sin(x / 260 + ph)) for x in range(-20, cv.w + 40, 30)]
        cv.c.drawPath(path(pts + [(cv.w + 40, cv.h), (-20, cv.h)]), paint(cols[k]))
        cv.c.drawPath(path(pts, close=False), paint(light(cols[k], 0.45), 0.8, stroke=5))


def fire(cv, x, y, s, a=1.0, t=0.0):
    c = cv.c
    fl = 1 + 0.06 * math.sin(t * 13.0) + 0.04 * math.sin(t * 23.0 + 1.0)
    glow(cv, x, y - s * 0.4, s * 3.2 * fl, (255, 150, 60), 0.5 * a * fl)
    for ang in (-18, 18, 90):
        c.save()
        c.translate(x, y)
        c.rotate(ang if ang != 90 else 0)
        c.drawRoundRect(skia.Rect.MakeLTRB(-s * 0.7, -s * 0.07, s * 0.7, s * 0.07), s * 0.06, s * 0.06, paint((92, 60, 36), a))
        c.restore()
    for k, (col, sc) in enumerate((((226, 82, 40), 1.0), ((250, 150, 50), 0.72), ((255, 226, 120), 0.42))):
        p = skia.Path()
        hh = s * 1.25 * sc * (1 + 0.12 * math.sin(t * (11 + 4 * k) + k * 2.1) + 0.06 * math.sin(t * (27 + 3 * k)))
        ww = s * 0.5 * sc
        p.moveTo(x - ww, y - s * 0.05)
        p.cubicTo(x - ww * 1.2, y - hh * 0.5, x - ww * 0.1, y - hh * 0.6, x, y - hh)
        p.cubicTo(x + ww * 0.3, y - hh * 0.55, x + ww * 1.2, y - hh * 0.45, x + ww, y - s * 0.05)
        p.close()
        c.drawPath(p, paint(col, a))


def plane(cv, x, y, s, rgb=(96, 104, 92), dir=1):
    c = cv.c
    c.save()
    c.translate(x, y)
    c.scale(dir, 1)
    body = skia.Path()
    body.moveTo(-s, 0)
    body.cubicTo(-s * 0.6, -s * 0.16, s * 0.6, -s * 0.2, s, -s * 0.04)
    body.cubicTo(s * 0.95, s * 0.1, -s * 0.5, s * 0.12, -s, 0)
    c.drawPath(body, paint(rgb))
    c.drawPath(path([(-s * 0.9, -s * 0.02), (-s * 1.05, -s * 0.34), (-s * 0.82, -s * 0.32), (-s * 0.66, -s * 0.06)]), paint(dark(rgb, 0.1)))
    c.drawPath(path([(-s * 0.1, -s * 0.02), (s * 0.25, -s * 0.03), (s * 0.05, s * 0.36), (-s * 0.28, s * 0.36)]), paint(dark(rgb, 0.2)))
    c.drawCircle(s * 0.55, -s * 0.12, s * 0.07, paint((180, 210, 230)))
    c.drawLine(s * 1.02, -s * 0.3, s * 1.02, s * 0.22, paint((60, 60, 60), 0.5, stroke=s * 0.03))
    c.restore()


def leaflet(cv, x, y, s, ang, rgb=(250, 248, 238)):
    c = cv.c
    c.save()
    c.translate(x, y)
    c.rotate(ang)
    c.drawRect(skia.Rect.MakeXYWH(-s * 0.5 + s * 0.06, -s * 0.36 + s * 0.06, s, s * 0.72), paint((0, 0, 0), 0.18, blur=s * 0.05))
    c.drawRect(skia.Rect.MakeXYWH(-s * 0.5, -s * 0.36, s, s * 0.72), paint(rgb))
    for k in range(4):
        yy = -s * 0.22 + k * s * 0.13
        c.drawLine(-s * 0.36, yy, s * (0.36 if k % 2 == 0 else 0.15), yy, paint((150, 145, 135), 0.9, stroke=max(2, s * 0.045)))
    c.drawRect(skia.Rect.MakeXYWH(-s * 0.5, -s * 0.36, s, s * 0.72), paint(dark(rgb, 0.3), 0.8, stroke=max(1.5, s * 0.02)))
    c.restore()


def boat(cv, x, y, w, rgb=(140, 92, 54), dir=1):
    c = cv.c
    c.save()
    c.translate(x, y)
    c.scale(dir, 1)
    p = skia.Path()
    p.moveTo(-w * 0.5, -w * 0.12)
    p.lineTo(w * 0.5, -w * 0.18)
    p.cubicTo(w * 0.42, w * 0.02, w * 0.25, w * 0.08, 0, w * 0.08)
    p.cubicTo(-w * 0.3, w * 0.08, -w * 0.45, w * 0.04, -w * 0.5, -w * 0.12)
    p.close()
    c.drawPath(p, paint(rgb))
    c.drawPath(p, paint(INK, 1, stroke=w * 0.012))
    c.drawLine(-w * 0.48, -w * 0.06, w * 0.46, -w * 0.11, paint(dark(rgb, 0.3), 1, stroke=w * 0.012))
    c.drawLine(-w * 0.5, -w * 0.12, w * 0.5, -w * 0.18, paint(dark(rgb, 0.4), 1, stroke=w * 0.025))
    c.restore()


def lamp(cv, x, y, s, rgb=(255, 196, 110)):
    glow(cv, x, y, s * 9, rgb, 0.5)
    cv.c.drawLine(x, y - s * 3, x, -10, paint(INK, 1, stroke=s * 0.12))
    cv.c.drawRoundRect(skia.Rect.MakeLTRB(x - s * 0.5, y - s * 0.7, x + s * 0.5, y + s * 0.7), s * 0.2, s * 0.2, paint(light(rgb, 0.4)))
    cv.c.drawRect(skia.Rect.MakeLTRB(x - s * 0.6, y - s * 0.9, x + s * 0.6, y - s * 0.7), paint(INK))
    cv.c.drawRect(skia.Rect.MakeLTRB(x - s * 0.6, y + s * 0.7, x + s * 0.6, y + s * 0.85), paint(INK))


def lantern(cv, x, y, s, rgb=(255, 190, 90)):
    glow(cv, x, y + s, s * 5, rgb, 0.55)
    cv.c.drawLine(x, y, x, y + s * 0.4, paint(INK, 1, stroke=s * 0.1))
    cv.c.drawRoundRect(skia.Rect.MakeLTRB(x - s * 0.4, y + s * 0.4, x + s * 0.4, y + s * 1.5), s * 0.15, s * 0.15, paint(light(rgb, 0.35)))
    cv.c.drawRoundRect(skia.Rect.MakeLTRB(x - s * 0.4, y + s * 0.4, x + s * 0.4, y + s * 1.5), s * 0.15, s * 0.15, paint(INK, 1, stroke=s * 0.08))


def parrot(cv, x, y, s, body=(214, 52, 44), wing=(40, 120, 200), dir=1, flap=None):
    """flap: None for a perched bird, else the wing angle in degrees (animate it for flight)."""
    c = cv.c
    c.save()
    c.translate(x, y)
    c.scale(dir, 1)
    c.drawPath(path([(-s * 0.1, s * 0.3), (-s * 0.35, s * 1.3), (s * 0.05, s * 0.4)]), paint(wing))
    c.drawOval(skia.Rect.MakeLTRB(-s * 0.32, -s * 0.2, s * 0.32, s * 0.55), paint(body))
    if flap is None:
        c.drawOval(skia.Rect.MakeLTRB(-s * 0.3, s * 0.0, s * 0.12, s * 0.5), paint(wing))
    else:
        c.save()
        c.translate(-s * 0.05, s * 0.1)
        c.rotate(-flap)
        c.drawOval(skia.Rect.MakeLTRB(-s * 0.9, -s * 0.18, s * 0.05, s * 0.18), paint(wing))
        c.restore()
    c.drawCircle(s * 0.1, -s * 0.3, s * 0.24, paint(body))
    c.drawPath(path([(s * 0.3, -s * 0.38), (s * 0.5, -s * 0.25), (s * 0.3, -s * 0.18)]), paint((240, 200, 70)))
    c.drawCircle(s * 0.16, -s * 0.36, s * 0.05, paint(INK))
    c.restore()


def flash(cv, x, y, r, a=1.0):
    """A camera flash: a white burst with four rays."""
    if a <= 0:
        return
    glow(cv, x, y, r * 3, (255, 255, 250), 0.8 * a)
    for ang in (0, 90, 45, 135):
        rr = r * (2.2 if ang % 90 == 0 else 1.3)
        dx, dy = math.cos(math.radians(ang)) * rr, math.sin(math.radians(ang)) * rr
        cv.c.drawLine(x - dx, y - dy, x + dx, y + dy, paint((255, 255, 255), a, stroke=r * 0.12))
    cv.c.drawCircle(x, y, r * 0.45, paint((255, 255, 255), a))


def branch(cv, x0, y0, x1, y1, w=26, rgb=(92, 68, 44)):
    p = skia.Path()
    p.moveTo(x0, y0)
    p.quadTo((x0 + x1) / 2, (y0 + y1) / 2 + 40, x1, y1)
    cv.c.drawPath(p, paint(rgb, 1, stroke=w))


def books(cv, x0, y0, x1, h, seed=1, lean=True):
    """A shelf row of book spines from x0 to x1 standing on y0, up to height h."""
    rnd = random.Random(seed)
    cols = [(164, 52, 44), (52, 86, 132), (196, 156, 72), (62, 112, 84), (122, 72, 110), (214, 196, 160), (92, 60, 40), (36, 52, 70)]
    x = x0
    while x < x1 - 20:
        w = rnd.uniform(0.09, 0.2) * h
        bh = h * rnd.uniform(0.7, 1.0)
        col = rnd.choice(cols)
        if lean and rnd.random() < 0.08 and x + bh * 0.7 < x1:
            cv.c.save()
            cv.c.translate(x, y0)
            cv.c.rotate(-24)
            cv.c.drawRect(skia.Rect.MakeLTRB(0, -bh, w, 0), paint(col))
            cv.c.restore()
            x += bh * 0.45 + w
            continue
        cv.c.drawRect(skia.Rect.MakeLTRB(x, y0 - bh, x + w, y0), paint(col))
        cv.c.drawLine(x + w * 0.2, y0 - bh * 0.85, x + w * 0.8, y0 - bh * 0.85, paint(light(col, 0.45), 0.8, stroke=max(2, w * 0.08)))
        cv.c.drawLine(x + w * 0.2, y0 - bh * 0.2, x + w * 0.8, y0 - bh * 0.2, paint(light(col, 0.45), 0.8, stroke=max(2, w * 0.08)))
        x += w + rnd.uniform(0, 3)


def book_stack(cv, x, y, w, n, seed=2):
    rnd = random.Random(seed)
    cols = [(164, 52, 44), (52, 86, 132), (196, 156, 72), (62, 112, 84), (214, 196, 160)]
    for k in range(n):
        ww = w * rnd.uniform(0.8, 1.0)
        hh = w * rnd.uniform(0.12, 0.2)
        dx = rnd.uniform(-0.08, 0.08) * w
        cv.c.drawRect(skia.Rect.MakeLTRB(x - ww / 2 + dx, y - hh, x + ww / 2 + dx, y), paint(rnd.choice(cols)))
        cv.c.drawRect(skia.Rect.MakeLTRB(x - ww / 2 + dx + 4, y - hh + 4, x + ww / 2 + dx - 4, y - hh * 0.35), paint((244, 236, 216)))
        y -= hh


def ammo_box(cv, x, y, w, rgb=(98, 104, 66)):
    h = w * 0.55
    cv.c.drawRect(skia.Rect.MakeLTRB(x - w / 2, y - h, x + w / 2, y), paint(rgb))
    cv.c.drawRect(skia.Rect.MakeLTRB(x - w / 2, y - h, x + w / 2, y - h * 0.78), paint(dark(rgb, 0.25)))
    cv.c.drawRect(skia.Rect.MakeLTRB(x - w / 2, y - h, x + w / 2, y), paint(INK, 1, stroke=w * 0.02))
    cv.c.drawLine(x - w * 0.15, y - h * 0.5, x + w * 0.15, y - h * 0.5, paint(light(rgb, 0.25), 1, stroke=w * 0.05))


# ------------------------------------------------------------------ props held by figures
def rifle(cv, butt, muzzle, s, sling=True):
    """An Arisaka-style rifle from butt to muzzle; s is the figure height (sets the thickness)."""
    c = cv.c
    (bx, by), (mx, my) = butt, muzzle
    L = math.hypot(mx - bx, my - by)
    ang = math.degrees(math.atan2(my - by, mx - bx))
    c.save()
    c.translate(bx, by)
    c.rotate(ang)
    wood, metal = (150, 96, 52), (44, 44, 46)
    flip = 1 if math.cos(math.radians(ang)) >= 0 else -1
    if flip < 0:
        c.scale(1, -1)
    if sling:
        sp = skia.Path()
        sp.moveTo(L * 0.18, s * 0.02)
        sp.quadTo(L * 0.45, s * 0.12, L * 0.72, s * 0.015)
        c.drawPath(sp, paint((86, 62, 40), 1, stroke=s * 0.008))
    c.drawLine(L * 0.4, 0, L, 0, paint(metal, 1, stroke=s * 0.016))
    stock = path([(0, -s * 0.028), (L * 0.2, -s * 0.012), (L * 0.84, -s * 0.011), (L * 0.84, s * 0.011),
                  (L * 0.32, s * 0.012), (L * 0.27, s * 0.026), (L * 0.2, s * 0.016), (0, s * 0.05)])
    c.drawPath(stock, paint(wood))
    c.drawPath(stock, paint(INK, 1, stroke=s * 0.006))
    c.drawLine(0, -s * 0.028, 0, s * 0.05, paint(INK, 1, stroke=s * 0.012))
    c.drawLine(L * 0.34, -s * 0.004, L * 0.34, s * 0.03, paint(metal, 1, stroke=s * 0.008))
    c.drawCircle(L * 0.34, s * 0.032, s * 0.008, paint(metal))
    c.drawLine(L * 0.985, 0, L * 0.985, -s * 0.014, paint(metal, 1, stroke=s * 0.006))
    c.restore()


def katana(cv, hilt, ang, L, w=None, lacquer=(64, 30, 28)):
    """A sword in its scabbard: the hilt end at `hilt`, the scabbard pointing at angle ang (degrees), length L."""
    c = cv.c
    w = w or L * 0.06
    c.save()
    c.translate(*hilt)
    c.rotate(ang)
    p = skia.Path()
    p.moveTo(0, 0)
    p.quadTo(L * 0.6, -L * 0.035, L, -L * 0.09)
    c.drawPath(p, paint(INK, 1, stroke=w * 1.45))
    c.drawPath(p, paint(lacquer, 1, stroke=w))
    c.drawLine(L * 0.15, -w * 0.15, L * 0.75, -L * 0.04, paint(light(lacquer, 0.35), 0.7, stroke=w * 0.18))
    c.drawLine(-L * 0.32, 0, -w * 0.3, 0, paint(INK, 1, stroke=w * 1.35))
    c.drawLine(-L * 0.32, 0, -w * 0.3, 0, paint((40, 36, 40), 1, stroke=w * 0.95))
    for k in range(5):
        xx = -L * 0.3 + k * L * 0.055
        c.drawLine(xx, -w * 0.4, xx + L * 0.028, w * 0.4, paint((236, 230, 214), 1, stroke=w * 0.22))
    c.drawOval(skia.Rect.MakeLTRB(-w * 0.55, -w * 1.15, w * 0.15, w * 1.15), paint((206, 168, 70)))
    c.drawOval(skia.Rect.MakeLTRB(-w * 0.55, -w * 1.15, w * 0.15, w * 1.15), paint(INK, 1, stroke=w * 0.15))
    c.restore()


def paper(cv, x, y, w, ang=0, rgb=(250, 247, 236), lines=5, photo=False):
    c = cv.c
    h = w * 1.3
    c.save()
    c.translate(x, y)
    c.rotate(ang)
    c.drawRect(skia.Rect.MakeLTRB(-w / 2 + w * 0.05, -h / 2 + w * 0.05, w / 2 + w * 0.05, h / 2 + w * 0.05), paint((0, 0, 0), 0.2, blur=w * 0.04))
    c.drawRect(skia.Rect.MakeLTRB(-w / 2, -h / 2, w / 2, h / 2), paint(rgb))
    if photo:
        c.drawRect(skia.Rect.MakeLTRB(-w * 0.4, -h * 0.4, w * 0.4, h * 0.25), paint((92, 120, 84)))
        c.drawCircle(0, -h * 0.12, w * 0.09, paint((230, 220, 200)))
        c.drawLine(0, -h * 0.03, 0, h * 0.2, paint((120, 104, 70), 1, stroke=w * 0.09))
    else:
        for k in range(lines):
            yy = -h * 0.34 + k * h * 0.14
            c.drawLine(-w * 0.34, yy, w * (0.34 if k % 3 else 0.1), yy, paint((140, 135, 125), 0.9, stroke=max(2, w * 0.035)))
    c.drawRect(skia.Rect.MakeLTRB(-w / 2, -h / 2, w / 2, h / 2), paint(dark(rgb, 0.35), 1, stroke=max(1.5, w * 0.015)))
    c.restore()


def camera(cv, x, y, s, ang=0):
    c = cv.c
    c.save()
    c.translate(x, y)
    c.rotate(ang)
    c.drawRoundRect(skia.Rect.MakeLTRB(-s, -s * 0.62, s, s * 0.62), s * 0.15, s * 0.15, paint((36, 36, 38)))
    c.drawRect(skia.Rect.MakeLTRB(-s, -s * 0.25, s, s * 0.2), paint((150, 150, 150)))
    c.drawCircle(0, 0, s * 0.45, paint((20, 20, 22)))
    c.drawCircle(0, 0, s * 0.3, paint((70, 90, 120)))
    c.drawCircle(-s * 0.1, -s * 0.1, s * 0.08, paint((230, 240, 255)))
    c.restore()


def shake_marks(cv, x, y, r, w):
    for side in (-1, 1):
        for k in (0, 1):
            rr = r * (1.25 + 0.22 * k)
            oval = skia.Rect.MakeLTRB(x - rr, y - rr, x + rr, y + rr)
            p = skia.Path()
            p.addArc(oval, (180 if side < 0 else 0) - 22, 44)
            cv.c.drawPath(p, paint(INK, 0.85, stroke=w))


# ------------------------------------------------------------------ figures
KINDS = {
    "soldier": dict(torso=(178, 160, 108), legs=(150, 134, 90), boots=(84, 58, 38), cap="field", belt=True, pockets=True),
    "soldier_old": dict(torso=(190, 178, 140), legs=(160, 148, 112), boots=(84, 62, 44), cap="field_old", belt=True,
                        pockets=True, patches=True, stubble=True, gaunt=True),
    "officer": dict(torso=(112, 112, 80), legs=(98, 98, 70), boots=(40, 32, 28), cap="peaked", belt=True, moustache=True,
                    tabs=True, scale=1.06),
    "traveller": dict(torso=(246, 244, 236), stripes=[(206, 58, 50), (36, 64, 120)], legs=(64, 96, 150), boots=(230, 230, 230),
                      hair="shaggy", glasses=True, backpack=(236, 128, 40)),
    "suit": dict(torso=(120, 124, 130), legs=(104, 108, 114), boots=(30, 28, 28), hair="grey", glasses=True, tie=(170, 40, 44),
                 shirt=True),
    "villager": dict(torso=(206, 120, 80), legs=(90, 80, 70), boots=(80, 60, 44), hair="dark"),
    # India: skin tones and dress for the Hindi history Shorts
    "sikh": dict(torso=(176, 150, 100), legs=(160, 136, 92), boots=(70, 50, 36), cap="turban", turban=(170, 150, 104),
                 beard=(34, 30, 28), skin=(196, 140, 98), belt=True, pockets=True, sash=None, turra=True),
    "sikh_signal": dict(torso=(176, 150, 100), legs=(160, 136, 92), boots=(70, 50, 36), cap="turban", turban=(196, 70, 54),
                        beard=(40, 34, 30), skin=(186, 132, 92), belt=True, pockets=True),
    "manjhi": dict(torso=(232, 226, 210), legs=(240, 236, 224), boots=(110, 80, 56), cap="gamchha", cloth=(226, 214, 186),
                   beard=(70, 64, 60), skin=(150, 100, 68), long=True),
    "manjhi_old": dict(torso=(222, 216, 200), legs=(236, 232, 220), boots=(110, 80, 56), cap="gamchha", cloth=(236, 230, 214),
                       beard=(200, 198, 192), skin=(146, 98, 66), long=True, gaunt=True),
    "falguni": dict(torso=(200, 60, 70), legs=(150, 100, 68), boots=(150, 100, 68), hair="bun", skin=(160, 108, 74),
                    sari=(226, 120, 50), pallu=(236, 140, 60), border=(190, 40, 60)),
    "dehati": dict(torso=(120, 150, 170), legs=(236, 232, 220), boots=(110, 80, 56), hair="dark", skin=(158, 108, 72), long=True),
    "dehati2": dict(torso=(196, 150, 90), legs=(236, 232, 220), boots=(110, 80, 56), cap="gamchha", cloth=(210, 90, 70),
                    cloth_line=(240, 220, 200), skin=(140, 94, 62), moustache=True),
    "ramanujan": dict(torso=(244, 242, 234), legs=(244, 240, 228), boots=(120, 84, 56), hair="dark", skin=(170, 116, 80), long=True,
                      part=True, tilak=True),
    "ramanujan_uk": dict(torso=(52, 56, 66), legs=(48, 50, 58), boots=(26, 24, 24), hair="dark", skin=(170, 116, 80), shirt=True,
                         tie=(120, 40, 50), part=True, tilak=True),
    "hardy": dict(torso=(112, 104, 92), legs=(96, 90, 80), boots=(36, 30, 28), hair="dark", hair_col=(120, 96, 70), shirt=True,
                  tie=(40, 60, 110)),
    "student": dict(torso=(246, 246, 244), legs=(60, 80, 130), boots=(40, 36, 34), hair="dark", skin=(176, 122, 86), scale=0.72),
    "student2": dict(torso=(246, 246, 244), legs=(60, 80, 130), boots=(40, 36, 34), hair="bun", skin=(164, 112, 78), scale=0.7),
    "official": dict(torso=(70, 84, 72), legs=(60, 72, 62), boots=(30, 28, 28), cap="peaked_plain", belt=True, tabs=False,
                     hair="dark"),
}

# Poses, authored facing right (dir=1); mirrored for dir=-1. Units are figure heights.
# h1/h2: hand targets from the near (left) / far (right) shoulder; f1/f2: foot targets from the hip.
# b*, k*: which way the elbow or knee bends (+1 or -1, see ik()).
POSES = {
    "stand": dict(h1=(-0.05, 0.30), b1=1, h2=(0.05, 0.30), b2=-1, f1=(-0.07, 0.43), f2=(0.07, 0.43), k1=-1, k2=-1),
    "attention": dict(h1=(-0.012, 0.32), b1=1, h2=(0.012, 0.32), b2=-1, f1=(-0.03, 0.437), f2=(0.03, 0.437), k1=-1, k2=-1),
    "walk": dict(lean=4, h1=(-0.11, 0.27), b1=1, h2=(0.12, 0.26), b2=1, f1=(-0.13, 0.41), f2=(0.15, 0.405), k1=-1, k2=-1),
    "salute": dict(h1=(-0.012, 0.32), b1=1, h2=(0.03, -0.19), b2=1, f1=(-0.03, 0.437), f2=(0.03, 0.437), k1=-1, k2=-1),
    "kneel_aim": dict(lean=16, h1=(0.07, -0.02), b1=1, h2=(0.26, -0.035), b2=1, f1=(-0.2, 0.22), f2=(0.19, 0.22), k1=-1, k2=-1),
    "sit": dict(lean=-6, h1=(0.15, 0.17), b1=1, h2=(0.2, 0.15), b2=1, f1=(0.30, 0.07), f2=(0.27, 0.08), k1=-1, k2=-1),
    "wave": dict(lean=3, h1=(0.02, 0.13), b1=1, h2=(0.13, -0.25), b2=1, f1=(-0.12, 0.415), f2=(0.14, 0.41), k1=-1, k2=-1),
    "point_up": dict(h1=(-0.05, 0.30), b1=1, h2=(0.07, -0.32), b2=1, f1=(-0.07, 0.43), f2=(0.07, 0.43), k1=-1, k2=-1),
    "hold_out": dict(h1=(-0.06, 0.15), b1=1, h2=(0.06, 0.15), b2=-1, f1=(-0.06, 0.433), f2=(0.06, 0.433), k1=-1, k2=-1),
    "read": dict(h1=(0.09, 0.13), b1=1, h2=(0.15, 0.10), b2=1, f1=(-0.06, 0.433), f2=(0.06, 0.433), k1=-1, k2=-1),
    "camera_up": dict(h1=(0.10, -0.02), b1=1, h2=(0.14, -0.05), b2=1, f1=(-0.08, 0.43), f2=(0.09, 0.43), k1=-1, k2=-1),
    "hold_upright": dict(h1=(-0.03, 0.31), b1=1, h2=(0.11, 0.12), b2=1, f1=(-0.06, 0.433), f2=(0.06, 0.433), k1=-1, k2=-1),
    "reach": dict(h1=(-0.03, 0.31), b1=1, h2=(0.28, 0.0), b2=1, f1=(-0.07, 0.43), f2=(0.08, 0.43), k1=-1, k2=-1),
    "lantern": dict(h1=(-0.03, 0.30), b1=1, h2=(0.12, 0.13), b2=1, f1=(-0.06, 0.433), f2=(0.06, 0.433), k1=-1, k2=-1),
    "hold_paper": dict(h1=(0.05, 0.13), b1=1, h2=(0.12, 0.12), b2=1, f1=(-0.07, 0.43), f2=(0.07, 0.43), k1=-1, k2=-1),
    "hold_photo": dict(lean=2, h1=(-0.06, 0.29), b1=1, h2=(0.15, -0.06), b2=1, f1=(-0.1, 0.42), f2=(0.12, 0.415), k1=-1, k2=-1),
    "hands_counter": dict(h1=(0.03, 0.2), b1=1, h2=(0.12, 0.2), b2=1, f1=(-0.06, 0.433), f2=(0.06, 0.433), k1=-1, k2=-1),
}


def ik(root, target, l1, l2, bend):
    """Two-bone reach: the joint position and the (clamped) end. bend=+1 turns the joint clockwise on screen."""
    dx, dy = target[0] - root[0], target[1] - root[1]
    d = max(abs(l1 - l2) + 1e-4, min(math.hypot(dx, dy), l1 + l2 - 1e-4))
    a = math.atan2(dy, dx)
    b = math.acos(max(-1.0, min(1.0, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))))
    j = a + bend * b
    return (root[0] + l1 * math.cos(j), root[1] + l1 * math.sin(j)), (root[0] + d * math.cos(a), root[1] + d * math.sin(a))


class Figure:
    """One character. Call .draw(); after that .pt holds the joints in canvas pixels (hands, head, ...)."""

    def __init__(self, cv, x, ground, h, kind="soldier", pose="stand", dir=1, face=None, expr="neutral", tilt=0.0,
                 back=False, look_up=0.0, rifle=None, sword=False, hold=None, grab=None, shake=False, blink=False, talk=False,
                 **over):
        self.cv, self.x, self.ground, self.kind = cv, x, ground, kind
        self.k = dict(KINDS[kind], **over)
        self.h = h * self.k.get("scale", 1.0)
        self.pose = dict(POSES[pose]) if isinstance(pose, str) else dict(pose)
        self.dir, self.face = dir, (0.55 * dir if face is None else face)
        self.expr, self.tilt, self.back, self.look_up = expr, tilt, back, look_up
        self.rifle, self.sword, self.hold, self.grab, self.shake = rifle, sword, hold, grab, shake
        self.blink, self.talk = blink, talk
        self.skin = self.k.get("skin", SKIN)
        self._solve()

    def _solve(self):
        h, d, P = self.h, self.dir, self.pose
        lean = math.radians(P.get("lean", 0) * d)
        T, R = 0.30, (0.13 if STYLE == 2 else 0.105)
        neck = (math.sin(lean) * T, -math.cos(lean) * T)

        def rot(v):
            return (v[0] * math.cos(lean) - v[1] * math.sin(lean), v[0] * math.sin(lean) + v[1] * math.cos(lean))

        s1, s2 = rot((-0.048, 0.04)), rot((0.048, 0.04))
        s1, s2 = (neck[0] + s1[0], neck[1] + s1[1]), (neck[0] + s2[0], neck[1] + s2[1])
        hc = rot((0, -(R + 0.012)))
        head = (neck[0] + hc[0], neck[1] + hc[1])
        hip1, hip2 = (-0.03, 0.0), (0.03, 0.0)

        def m(v):
            return (v[0] * d, v[1])

        # the arm nearer the facing direction is the "far" arm h2 in the authored pose
        sa, sb = (s1, s2) if d > 0 else (s2, s1)
        ha, hb = (hip1, hip2) if d > 0 else (hip2, hip1)
        e1, hand1 = ik(sa, (sa[0] + m(P["h1"])[0], sa[1] + P["h1"][1]), 0.17, 0.16, P["b1"] * d)
        e2, hand2 = ik(sb, (sb[0] + m(P["h2"])[0], sb[1] + P["h2"][1]), 0.17, 0.16, P["b2"] * d)
        k1, foot1 = ik(ha, (ha[0] + m(P["f1"])[0], P["f1"][1]), 0.22, 0.22, P["k1"] * d)
        k2, foot2 = ik(hb, (hb[0] + m(P["f2"])[0], P["f2"][1]), 0.22, 0.22, P["k2"] * d)
        low = max(foot1[1], foot2[1], k1[1], k2[1])
        ox, oy = self.x, self.ground - low * h

        def px(v):
            return (ox + v[0] * h, oy + v[1] * h)

        self.pt = dict(hip=px((0, 0)), neck=px(neck), head=px(head), s1=px(sa), s2=px(sb), e1=px(e1), e2=px(e2),
                       hand1=px(hand1), hand2=px(hand2), hip1=px(ha), hip2=px(hb), k1=px(k1), k2=px(k2),
                       foot1=px(foot1), foot2=px(foot2))
        self.lean_deg = math.degrees(lean)
        self.R = R * h
        if self.grab:  # re-solve the far arm to an absolute canvas point
            gx, gy = self.grab
            root = ((self.pt["s2"][0] - ox) / h, (self.pt["s2"][1] - oy) / h)
            e, hand = ik(root, ((gx - ox) / h, (gy - oy) / h), 0.17, 0.16, P["b2"] * d)
            self.pt["e2"], self.pt["hand2"] = px(e), px(hand)

    # -------------------------------------------------------------- parts
    def limb(self, a, b, c_, col, w, taper=(1.15, 0.95, 0.78)):
        if STYLE == 2:
            return self.limb2(a, b, c_, col, w, taper)
        o = self.h * 0.0105
        p = skia.Path()
        p.moveTo(*a)
        p.lineTo(*b)
        p.lineTo(*c_)
        self.cv.c.drawPath(p, paint(INK, 1, stroke=w + 2 * o))
        self.cv.c.drawPath(p, paint(col, 1, stroke=w))

    def limb2(self, a, b, c_, col, w, taper):
        """A tapered, shaded limb: thick at the shoulder or hip, thin at the wrist or ankle."""
        c, o = self.cv.c, self.h * 0.0095
        ws = [w * t for t in taper]
        parts = []
        for (p, q, wa, wb) in ((a, b, ws[0], ws[1]), (b, c_, ws[1], ws[2])):
            dx, dy = q[0] - p[0], q[1] - p[1]
            n = math.hypot(dx, dy) or 1
            nx, ny = -dy / n, dx / n
            parts.append(skia.Path().addPoly([(p[0] + nx * wa / 2, p[1] + ny * wa / 2), (q[0] + nx * wb / 2, q[1] + ny * wb / 2),
                                              (q[0] - nx * wb / 2, q[1] - ny * wb / 2), (p[0] - nx * wa / 2, p[1] - ny * wa / 2)], True))
        for (p, r) in ((a, ws[0]), (b, ws[1]), (c_, ws[2])):
            parts.append(skia.Path().addCircle(p[0], p[1], r / 2))
        pth = parts[0]
        for q_ in parts[1:]:   # one outline: union the pieces so no seams show inside
            pth = skia.Op(pth, q_, skia.PathOp.kUnion_PathOp) or pth
        c.drawPath(pth, paint(INK, 1, stroke=2 * o))
        c.drawPath(pth, paint(dark(col, 0.24)))
        c.save()
        c.clipPath(pth, skia.ClipOp.kIntersect, True)
        c.translate(LIGHT[0] * w * 0.3, LIGHT[1] * w * 0.3)
        c.drawPath(pth, paint(col))
        c.restore()

    def boot(self, knee, foot):
        h, c = self.h, self.cv.c
        if STYLE == 2:
            dx = self.dir if abs(self.face) > 0.15 or self.back else (1 if foot[0] >= self.pt["hip"][0] else -1)
            L = h * 0.085
            sh = skia.Path()
            sh.moveTo(foot[0] - dx * L * 0.35, foot[1] + h * 0.006)
            sh.lineTo(foot[0] - dx * L * 0.35, foot[1] - h * 0.03)
            sh.quadTo(foot[0] + dx * L * 0.2, foot[1] - h * 0.04, foot[0] + dx * L * 0.62, foot[1] - h * 0.012)
            sh.quadTo(foot[0] + dx * L * 0.72, foot[1] + h * 0.006, foot[0] + dx * L * 0.5, foot[1] + h * 0.006)
            sh.close()
            c.drawPath(sh, paint(self.k["boots"]))
            c.drawLine(foot[0] - dx * L * 0.35, foot[1] + h * 0.002, foot[0] + dx * L * 0.55, foot[1] + h * 0.002, paint(dark(self.k["boots"], 0.4), 1, stroke=h * 0.008))
            c.drawPath(sh, paint(INK, 1, stroke=h * 0.008))
            return
        dx = self.dir if abs(self.face) > 0.15 or self.back else (1 if foot[0] >= self.pt["hip"][0] else -1)
        L = h * 0.07
        r = skia.Rect.MakeLTRB(foot[0] - L * 0.45 + dx * L * 0.25, foot[1] - h * 0.035, foot[0] + L * 0.45 + dx * L * 0.25, foot[1] + h * 0.005)
        c.drawRoundRect(r, h * 0.016, h * 0.016, paint(self.k["boots"]))
        c.drawRoundRect(r, h * 0.016, h * 0.016, paint(INK, 1, stroke=h * 0.009))

    def torso(self):
        h, c, k = self.h, self.cv.c, self.k
        hip = self.pt["hip"]
        tw = h * (0.135 if STYLE == 2 else 0.125)
        top = -h * 0.315
        c.save()
        c.translate(*hip)
        c.rotate(self.lean_deg)
        if k.get("sari"):   # skirt to the ankles, drawn under the blouse
            sk = path([(-tw * 0.5, -h * 0.02), (tw * 0.5, -h * 0.02), (tw * 0.95, h * 0.41), (-tw * 0.95, h * 0.41)])
            c.drawPath(sk, paint(k["sari"]))
            for i in range(1, 4):
                c.drawLine(-tw * 0.3 + i * tw * 0.15, h * 0.05, -tw * 0.5 + i * tw * 0.25, h * 0.4, paint(dark(k["sari"], 0.18), 1, stroke=h * 0.004))
            c.drawRect(skia.Rect.MakeLTRB(-tw * 0.95, h * 0.38, tw * 0.95, h * 0.41), paint(k.get("border", (220, 170, 60))))
            c.drawPath(sk, paint(INK, 1, stroke=h * 0.0105))
        bot = h * (0.2 if k.get("long") else 0.035)
        rr = skia.RRect.MakeRectXY(skia.Rect.MakeLTRB(-tw / 2 - (h * 0.012 if k.get("long") else 0), top, tw / 2 + (h * 0.012 if k.get("long") else 0), bot), tw * 0.42, tw * 0.42)
        c.drawRRect(rr, paint(k["torso"]))
        c.save()
        c.clipRRect(rr, skia.ClipOp.kIntersect, True)
        if STYLE == 2:   # shadow on the side away from the light, a rim of light on the other
            c.drawRect(skia.Rect.MakeLTRB(tw * 0.15 if LIGHT[0] < 0 else -tw, top - h, tw if LIGHT[0] < 0 else -tw * 0.15, h), paint(dark(k["torso"], 0.3), 0.55))
            c.drawRect(skia.Rect.MakeLTRB(-tw / 2, top - h, -tw / 2 + h * 0.012, h) if LIGHT[0] < 0 else skia.Rect.MakeLTRB(tw / 2 - h * 0.012, top - h, tw / 2, h),
                       paint(light(k["torso"], 0.35), 0.8))
            c.drawRect(skia.Rect.MakeLTRB(-tw, top, tw, top + h * 0.03), paint(dark(k["torso"], 0.2), 0.5))
        if k.get("stripes"):
            for i in range(14):
                y = top + i * h * 0.028
                c.drawRect(skia.Rect.MakeLTRB(-tw, y, tw, y + h * 0.012), paint(k["stripes"][i % 2]))
        if k.get("shirt") and not self.back:
            c.drawPath(path([(-tw * 0.22, top), (tw * 0.22, top), (0, top + h * 0.12)]), paint((244, 242, 236)))
            c.drawPath(path([(-tw * 0.06, top + h * 0.015), (tw * 0.06, top + h * 0.015), (tw * 0.04, top + h * 0.15), (0, top + h * 0.17),
                             (-tw * 0.04, top + h * 0.15)]), paint(k["tie"]))
            c.drawLine(0, top + h * 0.12, 0, h * 0.03, paint(dark(k["torso"], 0.3), 1, stroke=h * 0.004))
        if k.get("patches"):
            c.drawRect(skia.Rect.MakeLTRB(-tw * 0.4, top + h * 0.17, -tw * 0.05, top + h * 0.23), paint(dark(k["torso"], 0.2)))
            c.drawRect(skia.Rect.MakeLTRB(tw * 0.1, top + h * 0.06, tw * 0.42, top + h * 0.1), paint(light(k["torso"], 0.15)))
        if k.get("pockets") and not self.back:
            for sx in (-1, 1):
                c.drawRect(skia.Rect.MakeLTRB(sx * tw * 0.33 - tw * 0.13, top + h * 0.05, sx * tw * 0.33 + tw * 0.13, top + h * 0.1),
                           paint(dark(k["torso"], 0.25), 1, stroke=h * 0.004))
            for i in range(4):
                c.drawCircle(0, top + h * (0.04 + i * 0.055), h * 0.0055, paint(dark(k["torso"], 0.45)))
        if k.get("belt"):
            c.drawRect(skia.Rect.MakeLTRB(-tw, -h * 0.03, tw, -h * 0.005), paint((86, 60, 40)))
            if not self.back:
                c.drawRect(skia.Rect.MakeLTRB(-h * 0.012, -h * 0.03, h * 0.012, -h * 0.005), paint((200, 170, 90)))
        if k.get("pallu"):   # the sari end over one shoulder
            c.drawPath(path([(-tw * 0.6, top), (-tw * 0.1, top), (tw * 0.7, -h * 0.02), (tw * 0.2, -h * 0.02)]), paint(k["pallu"]))
        if k.get("long") and not self.back:
            c.drawLine(0, top + h * 0.01, 0, top + h * 0.09, paint(dark(k["torso"], 0.3), 1, stroke=h * 0.004))
        if k.get("sash"):
            c.drawPath(path([(-tw * 0.6, top + h * 0.02), (-tw * 0.3, top), (tw * 0.6, -h * 0.05), (tw * 0.3, -h * 0.02)]), paint(k["sash"]))
        if k.get("tabs") and not self.back:
            for sx in (-1, 1):
                c.drawRect(skia.Rect.MakeLTRB(sx * tw * 0.3 - tw * 0.12, top + h * 0.005, sx * tw * 0.3 + tw * 0.12, top + h * 0.03), paint((190, 50, 44)))
        c.restore()
        c.drawRRect(rr, paint(INK, 1, stroke=h * 0.0105))
        c.restore()

    def backpack(self, front):
        k, h, c = self.k, self.h, self.cv.c
        if not k.get("backpack"):
            return
        hip, neck = self.pt["hip"], self.pt["neck"]
        if not front:
            off = -self.dir * h * 0.06 if abs(self.face) > 0.15 else 0
            r = skia.Rect.MakeLTRB(neck[0] - h * 0.1 + off, neck[1] - h * 0.04, neck[0] + h * 0.1 + off, hip[1] - h * 0.02)
            c.drawRoundRect(r, h * 0.04, h * 0.04, paint(k["backpack"]))
            c.drawRoundRect(r, h * 0.04, h * 0.04, paint(INK, 1, stroke=h * 0.0105))
            c.drawRoundRect(skia.Rect.MakeLTRB(r.left() + h * 0.02, r.top() - h * 0.04, r.right() - h * 0.02, r.top() + h * 0.03), h * 0.03, h * 0.03,
                            paint(dark(k["backpack"], 0.15)))
        else:
            for sx in (-1, 1):
                c.drawLine(neck[0] + sx * h * 0.035, neck[1] + h * 0.01, neck[0] + sx * h * 0.045, neck[1] + h * 0.16, paint((70, 50, 40), 1, stroke=h * 0.014))

    def head(self):
        h, c, k, R = self.h, self.cv.c, self.k, self.R
        hx, hy = self.pt["head"]
        c.save()
        c.translate(hx, hy)
        c.rotate(self.tilt * self.dir + self.lean_deg * 0.5)
        f = 0.0 if self.back else self.face
        cap = k.get("cap")
        if cap in ("field", "field_old"):
            capc = k["torso"] if cap == "field" else light(k["torso"], 0.05)
            fl = dark(capc, 0.06)
            if self.back:
                pass
            else:
                for side in (-1, 1):
                    if f * side > 0.35:
                        continue
                    sx = side
                    c.drawPath(path([(sx * R * 0.95, -R * 0.3), (sx * R * 1.14, R * 0.8), (sx * R * 0.5, R * 0.88), (sx * R * 0.45, 0)]), paint(fl))
                    c.drawPath(path([(sx * R * 0.95, -R * 0.3), (sx * R * 1.14, R * 0.8), (sx * R * 0.5, R * 0.88)], close=False),
                               paint(INK, 1, stroke=h * 0.009))
                    c.drawLine(sx * R * 1.0, R * 0.1, sx * R * 1.04, R * 0.78, paint(dark(fl, 0.25), 1, stroke=h * 0.004))
        if k.get("hair") == "shaggy":
            c.drawCircle(0, 0, R * 1.08, paint((24, 22, 22)))
        if k.get("hair") == "bun":
            bx = (-0.95 if f >= 0 else 0.95) * R if abs(f) > 0.15 else 0
            c.drawCircle(bx, -R * (0.35 if abs(f) > 0.15 else 0.95), R * 0.42, paint(k.get("hair_col", (30, 26, 24))))
        if STYLE == 2:
            for sx in (-1, 1):   # ears
                if f * sx < 0.4:
                    c.drawCircle(sx * R * 0.97 - f * R * 0.3, R * 0.05, R * 0.17, paint(dark(self.skin, 0.1)))
                    c.drawCircle(sx * R * 0.97 - f * R * 0.3, R * 0.05, R * 0.17, paint(INK, 1, stroke=h * 0.008))
            c.drawCircle(0, 0, R, paint(dark(self.skin, 0.2)))
            c.save()
            c.clipPath(skia.Path().addCircle(0, 0, R), skia.ClipOp.kIntersect, True)
            c.drawCircle(LIGHT[0] * R * 0.22, LIGHT[1] * R * 0.22, R * 0.98, paint(self.skin))
            c.restore()
        else:
            c.drawCircle(0, 0, R, paint(self.skin))
        c.drawCircle(0, 0, R, paint(INK, 1, stroke=h * 0.0105))
        if not self.back:
            self.face_features(f)
        hair = k.get("hair")
        if hair == "shaggy":
            pts = [(R * 1.08 * math.cos(math.radians(a)), R * 1.08 * math.sin(math.radians(a))) for a in range(170, 371, 10)]
            fr = [(R * x, R * (-0.32 + (0.14 if i % 2 else 0))) for i, x in enumerate([0.95, 0.75, 0.55, 0.35, 0.15, -0.05, -0.25, -0.45, -0.65, -0.85, -0.98])]
            hp = path(pts + fr)
            c.drawPath(hp, paint((24, 22, 22)))
        elif hair == "bun":
            hc = k.get("hair_col", (30, 26, 24))
            p = skia.Path()
            p.addArc(skia.Rect.MakeLTRB(-R * 0.95, -R * 0.95, R * 0.95, R * 0.95), 190, 160)
            c.drawPath(p, paint(hc, 1, stroke=R * 0.34, cap="butt"))
            c.drawLine(f * R * 0.3, -R * 1.0, f * R * 0.3, -R * 0.75, paint((200, 40, 40), 1, stroke=R * 0.07))
            if self.back:
                c.drawCircle(0, 0, R * 0.93, paint(hc))
        elif hair == "grey" or hair == "dark":
            hc = (196, 196, 196) if hair == "grey" else k.get("hair_col", (30, 28, 26))
            p = skia.Path()
            p.addArc(skia.Rect.MakeLTRB(-R * 0.98, -R * 0.98, R * 0.98, R * 0.98), 195, 150)
            c.drawPath(p, paint(hc, 1, stroke=R * 0.3, cap="butt"))
            if self.back:
                c.drawCircle(0, 0, R * 0.93, paint(hc))
        if cap in ("field", "field_old"):
            capc = k["torso"] if cap == "field" else light(k["torso"], 0.05)
            if self.back:
                c.drawPath(path([(-R * 1.02, -R * 0.3), (-R * 1.15, R * 0.95), (R * 1.15, R * 0.95), (R * 1.02, -R * 0.3)]), paint(dark(capc, 0.06)))
                c.drawPath(path([(-R * 1.02, -R * 0.3), (-R * 1.15, R * 0.95), (R * 1.15, R * 0.95), (R * 1.02, -R * 0.3)]), paint(INK, 1, stroke=h * 0.009))
            dome = skia.Path()
            dome.moveTo(-R * 1.05, -R * 0.22)
            dome.cubicTo(-R * 1.05, -R * 1.42, R * 1.05, -R * 1.42, R * 1.05, -R * 0.22)
            dome.quadTo(0, -R * 0.36, -R * 1.05, -R * 0.22)
            dome.close()
            c.drawPath(dome, paint(capc))
            c.drawPath(dome, paint(INK, 1, stroke=h * 0.0105))
            if cap == "field_old":
                c.drawRect(skia.Rect.MakeLTRB(-R * 0.6, -R * 0.95, -R * 0.25, -R * 0.62), paint(dark(capc, 0.18)))
            if not self.back:
                vis = skia.Rect.MakeLTRB(f * R * 0.55 - R * 0.62, -R * 0.36, f * R * 0.55 + R * 0.62, -R * 0.1)
                c.drawOval(vis, paint(dark(capc, 0.3)))
                c.drawOval(vis, paint(INK, 1, stroke=h * 0.008))
                star(c, f * R * 0.5, -R * 0.66, R * 0.14, (236, 200, 70))
        elif cap == "turban":
            tc = k.get("turban", (60, 60, 120))
            t = skia.Path()
            t.moveTo(-R * 1.1, -R * 0.12)
            t.cubicTo(-R * 1.35, -R * 1.25, -R * 0.4, -R * 1.75, R * 0.15, -R * 1.62)
            t.cubicTo(R * 0.9, -R * 1.55, R * 1.35, -R * 1.05, R * 1.1, -R * 0.12)
            t.quadTo(f * R * 0.4, -R * 0.55, -R * 1.1, -R * 0.12)
            t.close()
            c.drawPath(t, paint(tc))
            c.save()
            c.clipPath(t, skia.ClipOp.kIntersect, True)
            for i in range(4):   # the wraps
                y = -R * (0.42 + i * 0.3)
                c.drawLine(-R * 1.3, y + R * 0.25, R * 1.3, y - R * 0.12, paint(dark(tc, 0.22), 1, stroke=h * 0.006))
            c.restore()
            if not self.back:
                c.drawPath(path([(f * R * 0.45 - R * 0.6, -R * 1.05), (f * R * 0.45, -R * 0.42), (f * R * 0.45 + R * 0.6, -R * 1.05)], close=False),
                           paint(dark(tc, 0.35), 1, stroke=h * 0.008))
            c.drawPath(t, paint(INK, 1, stroke=h * 0.0105))
        elif cap == "gamchha":
            gc = k.get("cloth", (236, 230, 214))
            band = skia.Path()
            band.moveTo(-R * 1.08, -R * 0.2)
            band.cubicTo(-R * 1.2, -R * 1.3, R * 1.2, -R * 1.3, R * 1.08, -R * 0.2)
            band.quadTo(0, -R * 0.55, -R * 1.08, -R * 0.2)
            band.close()
            c.drawPath(band, paint(gc))
            c.drawLine(-R * 1.0, -R * 0.5, R * 1.0, -R * 0.62, paint(k.get("cloth_line", (200, 70, 60)), 1, stroke=h * 0.008))
            tail = -1 if f >= 0 else 1
            c.drawPath(path([(tail * R * 0.9, -R * 0.5), (tail * R * 1.45, -R * 0.1), (tail * R * 1.3, R * 0.15), (tail * R * 0.95, -R * 0.15)]), paint(gc))
            c.drawPath(band, paint(INK, 1, stroke=h * 0.0095))
        elif cap in ("peaked", "peaked_plain"):
            capc = k["torso"]
            crown = path([(-R * 0.95, -R * 0.4), (-R * 1.25, -R * 1.12), (R * 1.25, -R * 1.12), (R * 0.95, -R * 0.4)])
            c.drawPath(crown, paint(capc))
            c.drawPath(crown, paint(INK, 1, stroke=h * 0.0105))
            if cap == "peaked":
                c.drawRect(skia.Rect.MakeLTRB(-R * 1.0, -R * 0.62, R * 1.0, -R * 0.42), paint((176, 46, 40)))
            if not self.back:
                vis = skia.Rect.MakeLTRB(f * R * 0.5 - R * 0.75, -R * 0.5, f * R * 0.5 + R * 0.75, -R * 0.2)
                c.drawOval(vis, paint((22, 20, 20)))
                star(c, f * R * 0.45, -R * 0.83, R * 0.13, (236, 200, 70))
        if k.get("turra") and cap == "turban" and not self.back:   # the starched fan on top of the pagri
            tc = k.get("turban", (60, 60, 120))
            cx, cy = -f * R * 0.15, -R * 1.5
            sway = math.sin(ANIM_T * 2.2) * 4
            fan = path([(cx, cy + R * 0.1)] + [(cx + R * 0.55 * math.cos(math.radians(a + sway)), cy - R * 0.55 * math.sin(math.radians(a + sway)) * 1.1)
                                               for a in range(40, 141, 20)])
            c.drawPath(fan, paint(light(tc, 0.15)))
            for a in range(50, 140, 20):
                c.drawLine(cx, cy + R * 0.1, cx + R * 0.5 * math.cos(math.radians(a + sway)), cy - R * 0.55 * math.sin(math.radians(a + sway)),
                           paint(dark(tc, 0.3), 1, stroke=h * 0.004))
            c.drawPath(fan, paint(INK, 1, stroke=h * 0.008))
        if k.get("part") and not self.back:   # a side parting
            c.drawLine(-f * R * 0.1 - R * 0.35, -R * 0.98, -f * R * 0.1 - R * 0.2, -R * 0.72, paint(light(k.get("hair_col", (30, 28, 26)), 0.35), 1, stroke=h * 0.006))
        if k.get("tilak") and not self.back:
            tx = f * R * 0.42
            c.drawLine(tx, -R * 0.62, tx, -R * 0.36, paint((236, 232, 220), 1, stroke=h * 0.009))
            c.drawLine(tx, -R * 0.58, tx, -R * 0.4, paint((200, 50, 40), 1, stroke=h * 0.004))
        c.restore()
        if self.shake:
            shake_marks(self.cv, hx, hy, R, h * 0.009)

    def face_features(self, f):
        h, c, R, e = self.h, self.cv.c, self.R, self.expr
        k = self.k
        up = self.look_up
        cx = f * R * 0.38
        sp = R * 0.34 * (1 - 0.35 * abs(f))
        ey = -R * 0.02 - up * R * 0.25
        eyes = [(cx - sp, ey), (cx + sp, ey)]
        lw = h * 0.008
        if STYLE == 2:
            self.eyes2(eyes, f, up, lw)
            eyes_done = True
        else:
            eyes_done = False
        for i, (x, y) in enumerate(eyes):
            if eyes_done:
                break
            if e == "squint" or self.blink:
                c.drawLine(x - R * 0.11, y, x + R * 0.11, y, paint(INK, 1, stroke=lw * 1.3))
            else:
                c.drawCircle(x, y, R * (0.12 if e == "surprised" else 0.1), paint(INK))
                c.drawCircle(x + R * 0.03, y - R * 0.04, R * 0.03, paint((255, 255, 255)))
        by = ey - R * 0.27 - (0.1 * R if e in ("surprised",) else 0)
        for i, (x, y) in enumerate(eyes):
            s = -1 if i == 0 else 1  # outer side
            if e in ("stern", "squint", "angry"):
                a, b = (x - s * R * 0.04, by + R * 0.1), (x + s * R * 0.16, by - R * 0.02)
            elif e in ("worried", "sad"):
                a, b = (x - s * R * 0.04, by - R * 0.06), (x + s * R * 0.16, by + R * 0.06)
            elif e == "suspicious":
                a, b = ((x - R * 0.14, by - R * 0.12), (x + R * 0.14, by - R * 0.18)) if i == 1 else ((x - R * 0.14, by + R * 0.08), (x + R * 0.14, by + R * 0.08))
            elif e in ("surprised", "happy", "up"):
                a, b = (x - R * 0.13, by - R * 0.02), (x + R * 0.13, by - R * 0.06)
            else:
                a, b = (x - R * 0.13, by), (x + R * 0.13, by)
            c.drawLine(*a, *b, paint(k.get("hair_col", INK) if STYLE == 2 else INK, 1, stroke=lw * (2.4 if STYLE == 2 else 1.2)))
        mx, my = f * R * 0.42, R * 0.46 - up * R * 0.2
        if STYLE == 2:   # a nose, and the mouth a touch lower
            c.drawPath(path([(f * R * 0.5 + f * R * 0.08, R * 0.06), (f * R * 0.5 + f * R * 0.22 + R * 0.04 * (1 if f >= 0 else -1), R * 0.24),
                             (f * R * 0.5, R * 0.27)], close=False), paint(dark(self.skin, 0.35), 1, stroke=lw * 0.9))
            my += R * 0.06
        mw = R * 0.24
        if self.talk:
            c.drawOval(skia.Rect.MakeLTRB(mx - R * 0.1, my - R * 0.07, mx + R * 0.1, my + R * 0.13), paint(INK))
        elif e in ("happy",):
            p = skia.Path()
            p.moveTo(mx - mw, my - R * 0.04)
            p.quadTo(mx, my + R * 0.2, mx + mw, my - R * 0.04)
            c.drawPath(p, paint(INK, 1, stroke=lw))
        elif e in ("sad", "worried"):
            p = skia.Path()
            p.moveTo(mx - mw * 0.8, my + R * 0.06)
            p.quadTo(mx, my - R * 0.1, mx + mw * 0.8, my + R * 0.06)
            c.drawPath(p, paint(INK, 1, stroke=lw))
        elif e in ("surprised", "speak"):
            c.drawOval(skia.Rect.MakeLTRB(mx - R * 0.09, my - R * 0.08, mx + R * 0.09, my + R * 0.12), paint(INK))
        elif e == "suspicious":
            p = skia.Path()
            p.moveTo(mx - mw * 0.7, my + R * 0.02)
            p.quadTo(mx, my - R * 0.03, mx + mw * 0.7, my - R * 0.06)
            c.drawPath(p, paint(INK, 1, stroke=lw))
        else:
            c.drawLine(mx - mw * 0.6, my, mx + mw * 0.6, my, paint(INK, 1, stroke=lw))
        if k.get("gaunt"):
            for s in (-1, 1):
                c.drawLine(cx + s * sp * 1.25, ey + R * 0.25, cx + s * sp * 1.05, ey + R * 0.42, paint(dark(self.skin, 0.3), 1, stroke=lw * 0.7))
        if k.get("stubble"):
            rnd = random.Random(4)
            for _ in range(22):
                a = math.radians(rnd.uniform(35, 145))
                r = R * rnd.uniform(0.62, 0.9)
                c.drawCircle(r * math.cos(a) + f * R * 0.15, r * math.sin(a), R * 0.022, paint((90, 80, 70), 0.8))
        if k.get("beard"):
            bc = k["beard"]
            beard = [(R * 0.97, R * 0.2), (R * 0.88 + f * R * 0.1, R * 0.75), (f * R * 0.38 + R * 0.38, R * 1.22), (f * R * 0.38, R * 1.38),
                     (f * R * 0.38 - R * 0.38, R * 1.22), (-R * 0.88 + f * R * 0.1, R * 0.75), (-R * 0.97, R * 0.2),
                     (-R * 0.55 + f * R * 0.35, R * 0.62), (f * R * 0.42, R * 0.68), (R * 0.55 + f * R * 0.35, R * 0.62)]
            c.drawPath(path(beard), paint(bc))
            c.drawPath(path(beard), paint(INK, 1, stroke=lw * 0.9))
            c.drawPath(path([(mx - R * 0.34, my - R * 0.02), (mx - R * 0.1, my - R * 0.16), (mx, my - R * 0.1), (mx + R * 0.1, my - R * 0.16),
                             (mx + R * 0.34, my - R * 0.02), (mx, my - R * 0.06)]), paint(dark(bc, 0.2)))
            if self.talk:
                c.drawOval(skia.Rect.MakeLTRB(mx - R * 0.1, my - R * 0.02, mx + R * 0.1, my + R * 0.13), paint((60, 30, 30)))
        if k.get("moustache"):
            c.drawPath(path([(mx - R * 0.26, my - R * 0.06), (mx, my - R * 0.17), (mx + R * 0.26, my - R * 0.06), (mx, my - R * 0.1)]), paint((40, 34, 30)))
        if k.get("glasses"):
            for x, y in eyes:
                c.drawCircle(x, y, R * 0.22, paint(INK, 1, stroke=lw * 0.9))
            c.drawLine(eyes[0][0] + R * 0.22, ey, eyes[1][0] - R * 0.22, ey, paint(INK, 1, stroke=lw * 0.8))

    def eyes2(self, eyes, f, up, lw):
        """Eyes with whites, pupils that look where the face turns, and lids for the mood."""
        c, R, e = self.cv.c, self.R, self.expr
        for i, (x, y) in enumerate(eyes):
            rx, ry = R * 0.15, R * 0.19
            if self.blink or e == "squint":
                c.drawLine(x - rx, y + ry * 0.2, x + rx, y + ry * 0.2, paint(INK, 1, stroke=lw * 1.4))
                continue
            if e == "happy":
                p = skia.Path()
                p.moveTo(x - rx, y + ry * 0.3)
                p.quadTo(x, y - ry * 0.9, x + rx, y + ry * 0.3)
                c.drawPath(p, paint(INK, 1, stroke=lw * 1.4))
                continue
            ov = skia.Rect.MakeLTRB(x - rx, y - ry, x + rx, y + ry)
            c.drawOval(ov, paint((252, 250, 246)))
            px_, py_ = x + f * rx * 0.45, y - up * ry * 0.4
            c.save()
            c.clipPath(skia.Path().addOval(ov), skia.ClipOp.kIntersect, True)
            c.drawCircle(px_, py_ + ry * 0.1, rx * 0.72, paint((60, 40, 30)))
            c.drawCircle(px_, py_ + ry * 0.1, rx * 0.4, paint((12, 10, 10)))
            c.drawCircle(px_ - rx * 0.25, py_ - ry * 0.15, rx * 0.2, paint((255, 255, 255)))
            lid = {"stern": 0.42, "angry": 0.5, "sad": 0.4, "worried": 0.3, "suspicious": 0.5}.get(e, 0.12)
            if lid > 0:   # the upper lid, slanted for the mood
                s_ = -1 if i == 0 else 1
                tilt = {"stern": 1, "angry": 1, "sad": -1, "worried": -1}.get(e, 0) * ry * 0.35
                c.drawPath(path([(x - rx * 1.2, y - ry * 1.3), (x + rx * 1.2, y - ry * 1.3),
                                 (x + rx * 1.2, y - ry + 2 * ry * lid + s_ * tilt), (x - rx * 1.2, y - ry + 2 * ry * lid - s_ * tilt)]),
                           paint(dark(self.skin, 0.12)))
            c.restore()
            c.drawOval(ov, paint(INK, 1, stroke=lw * 0.9))

    def hand(self, p):
        if STYLE == 2:
            c, r = self.cv.c, self.h * 0.027
            c.drawCircle(p[0] + self.dir * r * 0.75, p[1] - r * 0.45, r * 0.42, paint(self.skin))
            c.drawCircle(p[0] + self.dir * r * 0.75, p[1] - r * 0.45, r * 0.42, paint(INK, 1, stroke=self.h * 0.007))
            c.drawCircle(*p, r, paint(dark(self.skin, 0.18)))
            c.drawCircle(p[0] + LIGHT[0] * r * 0.25, p[1] + LIGHT[1] * r * 0.25, r * 0.8, paint(self.skin))
            c.drawCircle(*p, r, paint(INK, 1, stroke=self.h * 0.008))
            return
        self.cv.c.drawCircle(*p, self.h * 0.024, paint(self.skin))
        self.cv.c.drawCircle(*p, self.h * 0.024, paint(INK, 1, stroke=self.h * 0.0085))

    # -------------------------------------------------------------- draw
    def draw(self):
        h, P, k = self.h, self.pt, self.k
        lw = h * (0.042 if STYLE == 2 else 0.036)
        if STYLE == 2 and self.k.get("shadow", True):   # a soft shadow on the ground, cast away from the light
            fx = (P["foot1"][0] + P["foot2"][0]) / 2 - LIGHT[0] * h * 0.12
            self.cv.c.drawOval(skia.Rect.MakeLTRB(fx - h * 0.22, self.ground - h * 0.025, fx + h * 0.22, self.ground + h * 0.03),
                               paint((30, 20, 10), 0.28, blur=h * 0.015))
        slung = self.rifle == "slung"
        if slung and not self.back:
            hip, neck = P["hip"], P["neck"]
            rifle(self.cv, (hip[0] - self.dir * h * 0.16, hip[1] + h * 0.06), (neck[0] + self.dir * h * 0.12, neck[1] - h * 0.3), h)
        self.backpack(front=False)
        if self.sword and self.sword != "held":
            hip = P["hip"]
            katana(self.cv, (hip[0] + self.dir * h * 0.08, hip[1] - h * 0.06), 90 + self.dir * 62, h * 0.36, h * 0.022)
        self.limb(P["hip1"], P["k1"], P["foot1"], k["legs"], lw)
        self.limb(P["hip2"], P["k2"], P["foot2"], k["legs"], lw)
        self.boot(P["k1"], P["foot1"])
        self.boot(P["k2"], P["foot2"])
        self.torso()
        self.backpack(front=True)
        if k.get("backpack") and not self.back:
            pass
        if self.hold == "camera_strap":
            n = P["neck"]
            self.cv.c.drawLine(n[0] - h * 0.04, n[1], n[0], n[1] + h * 0.13, paint(INK, 1, stroke=h * 0.006))
            self.cv.c.drawLine(n[0] + h * 0.04, n[1], n[0], n[1] + h * 0.13, paint(INK, 1, stroke=h * 0.006))
            camera(self.cv, n[0], n[1] + h * 0.15, h * 0.04)
        if self.back:
            self.head()
            if slung:
                hip, neck = P["hip"], P["neck"]
                rifle(self.cv, (hip[0] - h * 0.13, hip[1] + h * 0.05), (neck[0] + h * 0.14, neck[1] - h * 0.3), h)
        self.limb(P["s1"], P["e1"], P["hand1"], k["torso"], lw)
        self.limb(P["s2"], P["e2"], P["hand2"], k["torso"], lw)
        self.held()
        self.hand(P["hand1"])
        self.hand(P["hand2"])
        if not self.back:
            self.head()
        return self

    def held(self):
        h, P, cv = self.h, self.pt, self.cv
        a, b = P["hand1"], P["hand2"]
        if self.rifle == "aim":
            ux, uy = b[0] - a[0], b[1] - a[1]
            n = math.hypot(ux, uy) or 1
            ux, uy = ux / n, uy / n
            butt = (a[0] - ux * h * 0.12, a[1] - uy * h * 0.12)
            rifle(cv, butt, (butt[0] + ux * h * 0.64, butt[1] + uy * h * 0.64), h)
        elif self.rifle == "upright":
            x = b[0] + self.dir * h * 0.005
            rifle(cv, (x, self.ground), (x, self.ground - h * 0.64), h, sling=False)
        elif self.rifle == "knees":
            y = (a[1] + b[1]) / 2
            rifle(cv, (a[0] - self.dir * h * 0.25, y + h * 0.01), (a[0] + self.dir * h * 0.42, y - h * 0.02), h)
        if self.sword == "held":
            y = (a[1] + b[1]) / 2
            x0 = min(a[0], b[0]) - h * 0.06
            katana(cv, (x0, y), -4, h * 0.56, h * 0.034)
        if self.hold == "paper":
            paper(cv, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - h * 0.05, h * 0.13, ang=-6 * self.dir)
        elif self.hold == "leaflet":
            leaflet(cv, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - h * 0.04, h * 0.16, -8 * self.dir)
        elif self.hold == "photo":
            paper(cv, b[0], b[1] - h * 0.06, h * 0.09, ang=8 * self.dir, photo=True)
        elif self.hold == "camera":
            camera(cv, (a[0] + b[0]) / 2 + self.dir * h * 0.02, (a[1] + b[1]) / 2 - h * 0.02, h * 0.05)
        elif self.hold == "lantern":
            lantern(cv, b[0], b[1], h * 0.06)
        if self.hold in ("hammer", "hammer_chisel"):
            e = P["e2"]
            ux, uy = b[0] - e[0], b[1] - e[1]
            n = math.hypot(ux, uy) or 1
            ux, uy = ux / n, uy / n
            tip = (b[0] + ux * h * 0.16, b[1] + uy * h * 0.16)
            hammer(cv, (b[0] - ux * h * 0.03, b[1] - uy * h * 0.03), tip, h)
        if self.hold in ("chisel", "hammer_chisel"):
            d = self.dir
            cv.c.drawLine(a[0] - d * h * 0.01, a[1] + h * 0.01, a[0] + d * h * 0.09, a[1] + h * 0.03, paint(INK, 1, stroke=h * 0.022))
            cv.c.drawLine(a[0] - d * h * 0.01, a[1] + h * 0.01, a[0] + d * h * 0.09, a[1] + h * 0.03, paint((150, 150, 156), 1, stroke=h * 0.012))
        elif self.hold == "slate":
            slate(cv, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - h * 0.04, h * 0.3)
        elif self.hold == "letter":
            envelope(cv, b[0], b[1] - h * 0.03, h * 0.12, ang=-10 * self.dir)
        elif self.hold == "pot":
            matka(cv, b[0], b[1] - h * 0.02, h * 0.09)
        elif self.hold == "pot_head":
            hx, hy = P["head"]
            matka(cv, hx, hy - self.R * 1.75, h * 0.09)


def hammer(cv, grip, tip, h):
    """A hammer: handle from grip to tip, iron head across the tip."""
    c = cv.c
    c.drawLine(*grip, *tip, paint(INK, 1, stroke=h * 0.026))
    c.drawLine(*grip, *tip, paint((150, 108, 64), 1, stroke=h * 0.016))
    ux, uy = tip[0] - grip[0], tip[1] - grip[1]
    n = math.hypot(ux, uy) or 1
    px_, py_ = -uy / n, ux / n
    L = h * 0.06
    hp = path([(tip[0] + px_ * L - ux / n * L * 0.45, tip[1] + py_ * L - uy / n * L * 0.45), (tip[0] + px_ * L + ux / n * L * 0.3, tip[1] + py_ * L + uy / n * L * 0.3),
               (tip[0] - px_ * L * 0.8 + ux / n * L * 0.3, tip[1] - py_ * L * 0.8 + uy / n * L * 0.3), (tip[0] - px_ * L * 0.8 - ux / n * L * 0.45, tip[1] - py_ * L * 0.8 - uy / n * L * 0.45)])
    c.drawPath(hp, paint((96, 98, 104)))
    c.drawPath(hp, paint(INK, 1, stroke=h * 0.008))


def slate(cv, x, y, w, ang=0, rgb=(52, 58, 56)):
    c = cv.c
    c.save()
    c.translate(x, y)
    c.rotate(ang)
    r = skia.Rect.MakeLTRB(-w / 2, -w * 0.33, w / 2, w * 0.33)
    c.drawRoundRect(r, w * 0.03, w * 0.03, paint((150, 104, 60)))
    c.drawRect(r.makeInset(w * 0.04, w * 0.04), paint(rgb))
    c.drawRoundRect(r, w * 0.03, w * 0.03, paint(INK, 1, stroke=w * 0.02))
    c.restore()


def envelope(cv, x, y, w, ang=0, rgb=(246, 240, 222)):
    c = cv.c
    c.save()
    c.translate(x, y)
    c.rotate(ang)
    hh = w * 0.62
    r = skia.Rect.MakeLTRB(-w / 2, -hh / 2, w / 2, hh / 2)
    c.drawRect(r, paint(rgb))
    c.drawPath(path([(-w / 2, -hh / 2), (0, hh * 0.08), (w / 2, -hh / 2)], close=False), paint(INK, 1, stroke=w * 0.025))
    c.drawRect(skia.Rect.MakeLTRB(w * 0.28, -hh * 0.42, w * 0.44, -hh * 0.18), paint((200, 60, 50)))
    c.drawRect(r, paint(INK, 1, stroke=w * 0.03))
    c.restore()


def matka(cv, x, y, s, rgb=(190, 96, 54)):
    """A clay water pot, centred at (x, y)."""
    c = cv.c
    c.drawCircle(x, y, s * 0.55, paint(rgb))
    c.drawCircle(x, y, s * 0.55, paint(INK, 1, stroke=s * 0.08))
    c.drawRect(skia.Rect.MakeLTRB(x - s * 0.22, y - s * 0.72, x + s * 0.22, y - s * 0.45), paint(rgb))
    c.drawRect(skia.Rect.MakeLTRB(x - s * 0.22, y - s * 0.72, x + s * 0.22, y - s * 0.45), paint(INK, 1, stroke=s * 0.07))
    c.drawLine(x - s * 0.5, y - s * 0.05, x + s * 0.5, y - s * 0.05, paint(light(rgb, 0.3), 1, stroke=s * 0.06))


_FONTS = {}


def text(cv, x, y, s, size, rgb=(255, 255, 255), font=None, align="center", a=1.0, sup=None):
    """Latin text and digits (no shaping: keep Devanagari for the captions). sup: a superscript after s."""
    font = font or "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
    if (font, size) not in _FONTS:
        _FONTS[(font, size)] = skia.Font(skia.Typeface.MakeFromFile(str(font)), size)
    f = _FONTS[(font, size)]
    w = f.measureText(s)
    x0 = x - w / 2 if align == "center" else (x - w if align == "right" else x)
    cv.c.drawString(s, x0, y, f, paint(rgb, a))
    if sup:
        text(cv, x0 + w + size * 0.04, y - size * 0.42, sup, int(size * 0.55), rgb, font, "left", a)
    return w


_HTEXT = {}


def htext(cv, x, y, s, size, font, rgb=(255, 255, 255), a=1.0, angle=0.0, zoom=1.0, stroke=0, stroke_rgb=(0, 0, 0)):
    """Shaped text (Devanagari or any script) centred on (x, y), drawn through PIL with raqm. font: a .ttf path."""
    from PIL import Image, ImageDraw, ImageFont
    import numpy as np
    k = (s, size, str(font), rgb, stroke, stroke_rgb, round(cv.scale, 3))
    if k not in _HTEXT:
        px = max(4, int(size * cv.scale))
        f = ImageFont.truetype(str(font), px, layout_engine=ImageFont.Layout.RAQM)
        st = max(0, int(stroke * cv.scale))
        l, t, r, b = ImageDraw.Draw(Image.new("L", (4, 4))).textbbox((0, 0), s, font=f, stroke_width=st)
        im = Image.new("RGBA", (r - l + 8, b - t + 8), (0, 0, 0, 0))
        ImageDraw.Draw(im).text((4 - l, 4 - t), s, font=f, fill=rgb + (255,), stroke_width=st, stroke_fill=stroke_rgb + (255,))
        _HTEXT[k] = skia.Image.fromarray(np.ascontiguousarray(np.array(im)), colorType=skia.ColorType.kRGBA_8888_ColorType)
    img = _HTEXT[k]
    w, h = img.width() / cv.scale, img.height() / cv.scale
    c = cv.c
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.scale(zoom, zoom)
    p = skia.Paint(Alphaf=max(0.0, min(1.0, a)), AntiAlias=True)
    c.drawImageRect(img, skia.Rect.MakeXYWH(-w / 2, -h / 2, w, h), skia.SamplingOptions(skia.FilterMode.kLinear), p)
    c.restore()
    return w


def fort(cv, x, y, w, hgt, rgb=(196, 170, 128), tower=0.0, seed=3, door=True):
    """A stone post: wall from (x - w/2, y - hgt) to (x + w/2, y), with merlons; tower > 0 adds a taller block."""
    c = cv.c
    rnd = random.Random(seed)
    m = w / 11

    def block(x0, x1, top):
        p = [(x0, y), (x0, top)]
        n = max(2, int((x1 - x0) / m))
        step = (x1 - x0) / n
        for i in range(n):
            xa = x0 + i * step
            if i % 2 == 0:
                p += [(xa, top - m * 0.7), (xa + step, top - m * 0.7)]
            else:
                p += [(xa, top), (xa + step, top)]
        p += [(x1, top), (x1, y)]
        sh = path(p)
        c.drawPath(sh, paint(rgb))
        c.save()
        c.clipPath(sh, skia.ClipOp.kIntersect, True)
        for r in range(int((y - top) / (m * 0.6)) + 1):
            yy = y - r * m * 0.6
            c.drawLine(x0, yy, x1, yy, paint(dark(rgb, 0.18), 1, stroke=max(1.5, m * 0.04)))
            off = (r % 2) * m * 0.5
            for xx in range(int(x0 + off), int(x1), int(m)):
                c.drawLine(xx, yy, xx, yy - m * 0.6, paint(dark(rgb, 0.18), 1, stroke=max(1.5, m * 0.04)))
        if STYLE == 2 and LIGHT[0] < 0:   # the shaded side faces away from the light
            c.drawRect(skia.Rect.MakeLTRB(x1 - (x1 - x0) * 0.22, top - m, x1, y), paint(dark(rgb, 0.3), 0.4))
        else:
            c.drawRect(skia.Rect.MakeLTRB(x0, top - (m if STYLE == 2 else 0), x0 + (x1 - x0) * 0.18, y), paint(dark(rgb, 0.2), 0.35))
        c.restore()
        c.drawPath(sh, paint(INK, 1, stroke=max(2.5, m * 0.08)))

    block(x - w / 2, x + w / 2, y - hgt)
    if tower > 0:
        block(x + w * 0.1, x + w * 0.45, y - hgt - tower)
        c.drawRect(skia.Rect.MakeLTRB(x + w * 0.22, y - hgt - tower * 0.7, x + w * 0.3, y - hgt - tower * 0.45), paint((40, 34, 30)))
    if door:
        c.drawRoundRect(skia.Rect.MakeLTRB(x - w * 0.12, y - hgt * 0.42, x + w * 0.02, y), m * 0.4, m * 0.4, paint((70, 50, 36)))


def crowd(cv, x0, x1, y, n, h, rgb=(70, 52, 44), seed=4, t=0.0, slope=0.0, a=1.0):
    """Distant people as silhouettes along a line (y at x0, rising by slope per pixel); they sway a little."""
    rnd = random.Random(seed)
    for i in range(n):
        x = rnd.uniform(x0, x1)
        yy = y + (x - x0) * slope + rnd.uniform(-h * 0.6, h * 0.6)
        s = h * rnd.uniform(0.8, 1.15)
        bob = math.sin(t * 5 + i) * s * 0.03
        col = mix(rgb, (0, 0, 0), rnd.uniform(0, 0.25))
        cv.c.drawRoundRect(skia.Rect.MakeLTRB(x - s * 0.17, yy - s * 0.8 + bob, x + s * 0.17, yy), s * 0.12, s * 0.12, paint(col, a))
        cv.c.drawCircle(x, yy - s * 0.92 + bob, s * 0.15, paint(col, a))


def crowd2(cv, x0, x1, y, n, h, rgb=(70, 52, 44), seed=4, t=0.0, slope=0.0, a=1.0, rim=None, banners=0.04, march=0.0):
    """Distant tribesmen as silhouettes: headcloth with a trailing end, long shirt, legs; a few carry banners.
    rim: a light colour traced on the side toward stickdraw.LIGHT (backlit crowds). No weapons."""
    c = cv.c
    rnd = random.Random(seed)
    side = 1 if LIGHT[0] > 0 else -1
    people = []
    for i in range(n):
        x = rnd.uniform(x0, x1)
        yy = y + (x - x0) * slope + rnd.uniform(-h * 0.6, h * 0.6)
        people.append((yy, x, i, rnd.uniform(0.8, 1.15), rnd.uniform(0, 0.25), rnd.random(), rnd.random()))
    people.sort()
    for yy, x, i, k, dk, r1, r2 in people:
        s = h * k
        ph = t * 6 * (1 + march) + i
        bob = math.sin(ph) * s * 0.03
        col = mix(rgb, (0, 0, 0), dk)
        p = paint(col, a)
        st = s * 0.07 * (1 + 0.5 * march * math.sin(ph))
        c.drawLine(x - s * 0.06, yy - s * 0.3, x - s * 0.07 - st, yy, paint(col, a, stroke=s * 0.07))
        c.drawLine(x + s * 0.06, yy - s * 0.3, x + s * 0.07 + st, yy, paint(col, a, stroke=s * 0.07))
        top = yy - s * 0.78 + bob
        shirt = path([(x - s * 0.15, top), (x + s * 0.15, top), (x + s * 0.21, yy - s * 0.26), (x - s * 0.21, yy - s * 0.26)])
        c.drawPath(shirt, p)
        hx, hy = x, top - s * 0.13
        c.drawCircle(hx, hy, s * 0.13, p)
        c.drawOval(skia.Rect.MakeLTRB(hx - s * 0.17, hy - s * 0.2, hx + s * 0.17, hy - s * 0.02), p)   # the headcloth
        tail = -side if r2 < 0.6 else side
        c.drawPath(path([(hx + tail * s * 0.1, hy - s * 0.05), (hx + tail * s * (0.3 + 0.04 * math.sin(ph * 0.7)), hy + s * 0.22),
                         (hx + tail * s * 0.2, hy + s * 0.25)]), p)
        if rim and a > 0.05:
            rp = paint(rim, 0.8 * a, stroke=max(1.5, s * 0.03))
            c.drawLine(x + side * s * 0.16, top + s * 0.02, x + side * s * 0.21, yy - s * 0.28, rp)
            arc = skia.Path()
            arc.addArc(skia.Rect.MakeLTRB(hx - s * 0.17, hy - s * 0.2, hx + s * 0.17, hy - s * 0.02), -90 + side * 10, side * 90)
            c.drawPath(arc, rp)
        if r1 < banners:   # a banner on a pole, waving
            px, py = x + s * 0.2, yy - s * 1.6
            c.drawLine(x + s * 0.2, yy - s * 0.2, px, py, paint(dark(col, 0.2), a, stroke=s * 0.04))
            w = math.sin(t * 4 + i) * s * 0.06
            bcol = [(160, 40, 40), (40, 110, 60), (230, 220, 200)][i % 3]
            c.drawPath(path([(px, py), (px + s * 0.55, py + s * 0.1 + w), (px + s * 0.5, py + s * 0.3 + w), (px, py + s * 0.35)]),
                       paint(mix(bcol, col, 0.45), a))


def dustcloud(cv, x0, x1, y, h, rgb=(220, 190, 150), a=0.5, t=0.0, seed=7, n=18, wind=60):
    """A rolling bank of dust along y (its base), h tall."""
    rnd = random.Random(seed)
    for i in range(n):
        u = (rnd.random() + t * wind / max(1, x1 - x0)) % 1
        x = x0 + (x1 - x0) * u
        r = h * rnd.uniform(0.35, 0.7) * (1 + 0.08 * math.sin(t * 0.8 + i))
        cy = y - r * rnd.uniform(0.4, 0.9)
        cv.c.drawCircle(x, cy, r, paint(mix(rgb, (255, 255, 255), rnd.uniform(0, 0.15)), a * rnd.uniform(0.5, 1.0), blur=r * 0.35))


def post(cv, x, y, w, hgt, rgb=(190, 160, 118), tower=None, seed=3, door=True, bags=True, mast=True):
    """The Saragarhi post: a stone blockhouse with loopholes, a taller signal tower, sandbags along the foot
    and a signal mast. (x, y) is the middle of the foot."""
    c = cv.c
    tower = hgt * 1.25 if tower is None else tower
    fort(cv, x, y, w, hgt, rgb=rgb, tower=tower, seed=seed, door=door)
    m = w / 11
    slit = paint((34, 26, 22))
    for k in range(5):   # loopholes along the wall
        sx = x - w * 0.42 + k * w * 0.105
        c.drawRect(skia.Rect.MakeXYWH(sx, y - hgt * 0.72, m * 0.16, m * 0.55), slit)
    for row in range(2):   # and up the tower
        for k in range(2):
            sx = x + w * 0.16 + k * w * 0.18
            c.drawRect(skia.Rect.MakeXYWH(sx, y - hgt - tower * (0.25 + 0.35 * row), m * 0.16, m * 0.55), slit)
    if mast:
        mx, top = x + w * 0.4, y - hgt - tower - m * 0.7
        c.drawLine(mx, top, mx, top - tower * 0.9, paint(INK, 1, stroke=max(3, m * 0.12)))
        c.drawLine(mx, top - tower * 0.7, mx + m * 1.2, top - tower * 0.7, paint(INK, 1, stroke=max(2, m * 0.08)))
    if bags:
        rnd = random.Random(seed + 5)
        bw, bh = m * 0.9, m * 0.42
        for row in range(2):
            xx = x - w / 2 - m * 0.6 + row * bw * 0.5
            while xx < x + w / 2 + m * 0.3:
                if not (door and x - w * 0.14 < xx < x + w * 0.04):
                    r = skia.Rect.MakeXYWH(xx, y - bh * (row + 1), bw, bh)
                    col = mix((176, 156, 116), rgb, 0.3) if (rnd.random() > 0.3) else (160, 140, 104)
                    c.drawRoundRect(r, bh * 0.45, bh * 0.45, paint(col))
                    c.drawRoundRect(r, bh * 0.45, bh * 0.45, paint(INK, 1, stroke=max(1.5, m * 0.05)))
                xx += bw


def scrub(cv, y0, y1, n=30, rgb=(112, 104, 60), seed=5, x0=-40, x1=1480, stones=True):
    """Dry hill scrub and stones scattered between y0 and y1; nearer (lower) ones are bigger."""
    rnd = random.Random(seed)
    items = sorted(((rnd.uniform(y0, y1), rnd.uniform(x0, x1), rnd.random(), rnd.random()) for _ in range(n)))
    for y, x, r1, r2 in items:
        k = 0.5 + 1.2 * (y - y0) / max(1, y1 - y0)
        if stones and r1 < 0.35:
            col = mix((150, 130, 104), (90, 76, 62), r2)
            rr = skia.Rect.MakeLTRB(x - 26 * k, y - 18 * k, x + 26 * k, y + 4 * k)
            cv.c.drawOval(rr, paint(col))
            cv.c.drawOval(skia.Rect.MakeLTRB(x - 18 * k, y - 16 * k, x + 8 * k, y - 8 * k), paint(light(col, 0.25), 0.7))
            cv.c.drawOval(rr, paint(INK, 0.6, stroke=2.5 * k))
        else:
            col = mix(rgb, (60, 56, 34), r2 * 0.6)
            for j in range(4):
                bx, by = x + (j - 1.5) * 16 * k, y - (8 + 10 * (j % 2)) * k
                cv.c.drawCircle(bx, by, 17 * k, paint(col))
            for j in range(3):
                cv.c.drawCircle(x + (j - 1) * 16 * k - 4 * k, y - 22 * k, 9 * k, paint(light(col, 0.25), 0.8))


def lens_flare(cv, x, y, a=1.0, rgb=(255, 244, 210)):
    """A camera flare from a bright point: glow, a horizontal streak and rings toward the frame centre."""
    if a <= 0.01:
        return
    glow(cv, x, y, 160, rgb, 0.6 * a)
    cv.c.drawLine(x - 520, y, x + 520, y, paint(rgb, 0.5 * a, stroke=10, blur=6, blend="screen"))
    cv.c.drawLine(x, y - 160, x, y + 160, paint(rgb, 0.35 * a, stroke=6, blur=4, blend="screen"))
    vx, vy = 720 - x, 1280 - y
    for f, r, col in ((0.5, 40, (160, 220, 255)), (0.9, 70, (255, 200, 140)), (1.3, 26, (200, 255, 200)), (1.7, 110, (180, 160, 255))):
        cv.c.drawCircle(x + vx * f, y + vy * f, r, paint(col, 0.16 * a, blur=r * 0.15, blend="screen"))


def heliograph(cv, x, y, s, glint=0.0, dir=1):
    """A signal mirror on a tripod; (x, y) is the foot. glint 0..1 lights the mirror."""
    c = cv.c
    top = (x, y - s)
    for dx in (-0.35, 0.0, 0.35):
        c.drawLine(*top, x + dx * s, y, paint(INK, 1, stroke=s * 0.05))
        c.drawLine(*top, x + dx * s, y, paint((120, 90, 60), 1, stroke=s * 0.025))
    mx, my = x, y - s * 1.22
    c.save()
    c.translate(mx, my)
    c.rotate(-20 * dir)
    c.drawOval(skia.Rect.MakeLTRB(-s * 0.08, -s * 0.22, s * 0.08, s * 0.22), paint((210, 220, 228)))
    c.drawOval(skia.Rect.MakeLTRB(-s * 0.08, -s * 0.22, s * 0.08, s * 0.22), paint(INK, 1, stroke=s * 0.035))
    c.restore()
    c.drawLine(x, y - s, mx, my + s * 0.1, paint(INK, 1, stroke=s * 0.05))
    if glint > 0.01:
        glow(cv, mx, my, s * 1.4, (255, 250, 220), 0.8 * glint)
        flash(cv, mx, my, s * 0.6, glint)


def medal(cv, x, y, s, rgb=(226, 182, 70), ribbon=((40, 70, 140), (200, 50, 50)), a=1.0):
    c = cv.c
    if a < 0.99:
        c.saveLayerAlpha(None, int(255 * max(0, a)))
    rib = path([(x - s * 0.35, y - s * 1.3), (x + s * 0.35, y - s * 1.3), (x + s * 0.22, y - s * 0.6), (x - s * 0.22, y - s * 0.6)])
    c.drawPath(rib, paint(ribbon[0]))
    c.drawRect(skia.Rect.MakeLTRB(x - s * 0.08, y - s * 1.3, x + s * 0.08, y - s * 0.6), paint(ribbon[1]))
    c.drawPath(rib, paint(INK, 1, stroke=s * 0.06))
    star(c, x, y, s * 0.62, rgb)
    c.drawCircle(x, y, s * 0.32, paint(light(rgb, 0.2)))
    c.drawCircle(x, y, s * 0.32, paint(INK, 1, stroke=s * 0.05))
    if a < 0.99:
        c.restore()


def rockface(cv, x0, x1, ytop, ybot, rgb=(150, 128, 104), seed=5, cut=None):
    """A rocky hill between x0 and x1. cut=(cx, width, depth 0..1) carves a channel down from the top."""
    c = cv.c
    rnd = random.Random(seed)
    n = 14
    pts = [(x0, ybot)]
    for i in range(n + 1):
        u = i / n
        x = x0 + (x1 - x0) * u
        hump = math.sin(math.pi * u) ** 0.7
        pts.append((x, ybot - (ybot - ytop) * hump * rnd.uniform(0.88, 1.0)))
    pts.append((x1, ybot))
    hill = path(pts)
    c.drawPath(hill, lin(0, ytop, 0, ybot, [light(rgb, 0.12), dark(rgb, 0.15)]))
    c.save()
    c.clipPath(hill, skia.ClipOp.kIntersect, True)
    for i in range(26):   # cracks and ledges
        x = rnd.uniform(x0, x1)
        y = rnd.uniform(ytop, ybot)
        L = rnd.uniform(60, 220)
        c.drawLine(x, y, x + L, y + rnd.uniform(-30, 30), paint(dark(rgb, 0.3), 0.7, stroke=5))
        c.drawLine(x, y + 6, x + L * 0.8, y + 6 + rnd.uniform(-20, 20), paint(light(rgb, 0.2), 0.6, stroke=3))
    for i in range(10):
        x, y, r = rnd.uniform(x0, x1), rnd.uniform(ytop + 100, ybot), rnd.uniform(40, 110)
        c.drawCircle(x, y, r, paint(dark(rgb, 0.12), 0.35))
    if STYLE == 2:   # lit on the side the light comes from, in shadow on the other
        lx = x0 if LIGHT[0] < 0 else x1
        c.drawRect(skia.Rect.MakeLTRB(x0, ytop - 50, x1, ybot), lin(lx, 0, x0 + x1 - lx, 0, [(255, 236, 190), (30, 16, 8)], alphas=[0.22, 0.45]))
    c.restore()
    c.drawPath(hill, paint(INK, 1, stroke=7))
    if cut:
        cx, wd, dep = cut
        if dep > 0.005:
            yb = ytop + (ybot - ytop) * dep + 60
            ch = path([(cx - wd * 0.7, ytop - 200), (cx + wd * 0.7, ytop - 200), (cx + wd / 2, yb), (cx - wd / 2, yb)])
            c.save()
            c.clipPath(hill, skia.ClipOp.kIntersect, True)
            c.drawPath(ch, paint(dark(rgb, 0.45)))
            c.drawLine(cx - wd / 2, ytop - 200, cx - wd / 2, yb, paint(light(rgb, 0.25), 1, stroke=10))
            c.restore()


def chips(cv, x, y, k, s=1.0, seed=2, dir=1):
    """Stone chips and a spark flying from (x, y); k is time since the blow (seconds)."""
    if k < 0 or k > 0.6:
        return
    rnd = random.Random(seed)
    for i in range(9):
        a = math.radians(rnd.uniform(-160, -20))
        v = rnd.uniform(500, 1100) * s
        px_ = x + math.cos(a) * v * k * dir
        py_ = y + math.sin(a) * v * k + 1600 * k * k
        r = rnd.uniform(5, 11) * s
        cv.c.drawRect(skia.Rect.MakeXYWH(px_, py_, r, r * 0.8), paint((170, 150, 126), 1 - k / 0.6))
    if k < 0.12:
        flash(cv, x, y, 70 * s, 1 - k / 0.12)


def steamship(cv, x, y, w, rgb=(48, 52, 60), t=0.0):
    c = cv.c
    hull = path([(x - w * 0.5, y - w * 0.12), (x + w * 0.5, y - w * 0.12), (x + w * 0.42, y + w * 0.03), (x - w * 0.44, y + w * 0.03)])
    c.drawRect(skia.Rect.MakeLTRB(x - w * 0.3, y - w * 0.2, x + w * 0.25, y - w * 0.12), paint((236, 232, 222)))
    c.drawRect(skia.Rect.MakeLTRB(x - w * 0.3, y - w * 0.2, x + w * 0.25, y - w * 0.12), paint(INK, 1, stroke=w * 0.006))
    for i in range(7):
        c.drawCircle(x - w * 0.25 + i * w * 0.07, y - w * 0.16, w * 0.012, paint((60, 70, 90)))
    for fx in (-0.12, 0.08):
        r = skia.Rect.MakeLTRB(x + fx * w - w * 0.035, y - w * 0.34, x + fx * w + w * 0.035, y - w * 0.2)
        c.drawRect(r, paint((190, 60, 48)))
        c.drawRect(skia.Rect.MakeLTRB(r.left(), r.top(), r.right(), r.top() + w * 0.03), paint((30, 28, 28)))
        c.drawRect(r, paint(INK, 1, stroke=w * 0.006))
        smoke(cv, x + fx * w - w * 0.02, y - w * 0.36, w * 0.4, rgb=(200, 200, 205), a=0.4, seed=int(fx * 100) + 3, t=t)
    c.drawPath(hull, paint(rgb))
    c.drawRect(skia.Rect.MakeLTRB(x - w * 0.47, y - w * 0.03, x + w * 0.44, y), paint((150, 50, 44)))
    c.drawPath(hull, paint(INK, 1, stroke=w * 0.008))


def taxi(cv, x, y, w, plate="1729", rgb=(40, 44, 50), wheel_ang=0.0):
    """An early motor cab facing right; (x, y) is the middle of the road line under it."""
    c = cv.c
    body = path([(x - w * 0.5, y - w * 0.12), (x - w * 0.5, y - w * 0.3), (x - w * 0.15, y - w * 0.3), (x - w * 0.12, y - w * 0.52),
                 (x + w * 0.22, y - w * 0.52), (x + w * 0.24, y - w * 0.3), (x + w * 0.5, y - w * 0.27), (x + w * 0.5, y - w * 0.12)])
    c.drawPath(body, paint(rgb))
    c.drawRect(skia.Rect.MakeLTRB(x - w * 0.08, y - w * 0.47, x + w * 0.18, y - w * 0.32), paint((200, 220, 230)))
    c.drawPath(body, paint(INK, 1, stroke=w * 0.012))
    for wx in (-0.32, 0.32):
        c.drawCircle(x + wx * w, y - w * 0.1, w * 0.1, paint((24, 22, 22)))
        c.drawCircle(x + wx * w, y - w * 0.1, w * 0.045, paint((180, 180, 180)))
        for k in range(4):
            a = wheel_ang + k * math.pi / 2
            c.drawLine(x + wx * w, y - w * 0.1, x + wx * w + math.cos(a) * w * 0.085, y - w * 0.1 + math.sin(a) * w * 0.085, paint((180, 180, 180), 1, stroke=w * 0.008))
    pr = skia.Rect.MakeLTRB(x + w * 0.3, y - w * 0.26, x + w * 0.5, y - w * 0.15)
    c.drawRect(pr, paint((248, 246, 236)))
    c.drawRect(pr, paint(INK, 1, stroke=w * 0.006))
    text(cv, x + w * 0.4, y - w * 0.168, plate, int(w * 0.085), (20, 20, 20))
    lamp_ = (x + w * 0.5, y - w * 0.24)
    c.drawCircle(*lamp_, w * 0.03, paint((255, 236, 170)))


def bed(cv, x, y, w, sheet=(246, 246, 240)):
    """An iron hospital bed; (x, y) is the floor at its middle."""
    c = cv.c
    for ex, hh in ((-0.5, 0.55), (0.5, 0.4)):
        c.drawLine(x + ex * w, y, x + ex * w, y - w * hh, paint((60, 64, 70), 1, stroke=w * 0.02))
    c.drawLine(x - w * 0.5, y - w * 0.5, x - w * 0.5 + w * 0.0, y - w * 0.5, paint((60, 64, 70), 1, stroke=w * 0.02))
    c.drawRect(skia.Rect.MakeLTRB(x - w * 0.5, y - w * 0.3, x + w * 0.5, y - w * 0.22), paint((80, 84, 90)))
    c.drawRoundRect(skia.Rect.MakeLTRB(x - w * 0.5, y - w * 0.36, x + w * 0.52, y - w * 0.2), w * 0.03, w * 0.03, paint(sheet))
    c.drawRoundRect(skia.Rect.MakeLTRB(x - w * 0.5, y - w * 0.36, x + w * 0.52, y - w * 0.2), w * 0.03, w * 0.03, paint(INK, 1, stroke=w * 0.006))


def gopuram(cv, x, y, w, hgt, rgb=(214, 176, 120), tiers=7):
    """A temple gateway tower: stacked, narrowing tiers; (x, y) is the middle of its base."""
    c = cv.c
    th = hgt / (tiers + 0.6)
    for i in range(tiers):
        k = i / tiers
        w0 = w * (1 - 0.62 * k)
        w1 = w * (1 - 0.62 * (i + 1) / tiers)
        y0 = y - i * th
        tier = path([(x - w0 / 2, y0), (x + w0 / 2, y0), (x + w1 / 2, y0 - th), (x - w1 / 2, y0 - th)])
        col = mix(rgb, light(rgb, 0.2), (i % 2) * 0.6)
        c.drawPath(tier, paint(col))
        for j in range(5):
            xx = x - w0 * 0.35 + j * w0 * 0.175
            c.drawRect(skia.Rect.MakeLTRB(xx - w0 * 0.03, y0 - th * 0.8, xx + w0 * 0.03, y0 - th * 0.2), paint(dark(rgb, 0.2)))
        c.drawPath(tier, paint(INK, 1, stroke=max(2.0, w * 0.008)))
    top = y - tiers * th
    wt = w * 0.38
    r = skia.Rect.MakeLTRB(x - wt / 2, top - th * 0.6, x + wt / 2, top + th * 0.05)
    c.drawRoundRect(r, th * 0.3, th * 0.3, paint(light(rgb, 0.1)))
    c.drawRoundRect(r, th * 0.3, th * 0.3, paint(INK, 1, stroke=max(2.0, w * 0.008)))
    for j in range(3):
        c.drawCircle(x - wt * 0.3 + j * wt * 0.3, top - th * 0.75, th * 0.12, paint((220, 170, 60)))


def spires(cv, y, x0=0, x1=1440, rgb=(120, 110, 100), seed=6):
    """A gothic college skyline along y."""
    c = cv.c
    rnd = random.Random(seed)
    x = x0
    while x < x1:
        w = rnd.uniform(140, 260)
        hh = rnd.uniform(160, 300)
        c.drawRect(skia.Rect.MakeLTRB(x, y - hh, x + w, y + 400), paint(rgb))
        for px_ in (x + 10, x + w - 10):
            c.drawPath(path([(px_ - 14, y - hh), (px_ + 14, y - hh), (px_, y - hh - rnd.uniform(90, 160))]), paint(rgb))
            c.drawRect(skia.Rect.MakeLTRB(px_ - 14, y - hh - 10, px_ + 14, y + 400), paint(rgb))
        for wx in range(int(x + 30), int(x + w - 30), 46):
            c.drawRoundRect(skia.Rect.MakeLTRB(wx, y - hh + 50, wx + 22, y - hh + 130), 11, 11, paint(dark(rgb, 0.3)))
        x += w + rnd.uniform(0, 30)


def snow(cv, n=300, seed=8, t=0.0, a=0.8, y1=2560):
    rnd = random.Random(seed)
    for _ in range(n):
        x0, y0, r, v = rnd.uniform(0, 1440), rnd.uniform(0, y1), rnd.uniform(3, 9), rnd.uniform(80, 180)
        y = (y0 + v * t) % y1
        x = x0 + 30 * math.sin(t * 0.8 + y0)
        cv.c.drawCircle(x, y, r, paint((250, 250, 255), a))


# ------------------------------------------------------------------ depth, light and colour (STYLE 2 scenes)
def drift(A, depth, amount=70):
    """Sideways parallax offset for a layer: depth 0 = far (still), 1 = characters, 2 = foreground (fast)."""
    u = (A.t / max(0.1, A.dur)) - 0.5
    return (depth - 1.0) * amount * u


class layer:
    """with layer(cv, A, depth): ...  draws everything inside shifted by its parallax."""

    def __init__(self, cv, A, depth, amount=70):
        self.cv, self.dx = cv, drift(A, depth, amount)

    def __enter__(self):
        self.cv.c.save()
        self.cv.c.translate(self.dx, 0)

    def __exit__(self, *a):
        self.cv.c.restore()


def haze(cv, y0, y1, rgb=(240, 226, 200), a=0.45):
    """Air between the layers: a band that fades from clear at y0 to `a` at y1."""
    cv.c.drawRect(skia.Rect.MakeLTRB(-200, y0, 1640, y1), lin(0, y0, 0, y1, [rgb, rgb], alphas=[0.0, a]))


def sunlight(cv, x, y, rgb=(255, 214, 150), a=0.5, r=1500, rays=True, t=0.0):
    """A warm key light: a big soft glow, screen-blended, and faint rays."""
    cv.c.drawRect(skia.Rect.MakeLTRB(-200, -200, 1640, 2760), rad(x, y, r, [rgb, rgb], alphas=[a, 0.0], blend="screen"))
    if rays:
        for k in range(7):
            ang = math.radians(30 + k * 20 + 3 * math.sin(t * 0.5 + k))
            cv.c.drawPath(path([(x, y), (x + 2600 * math.cos(ang - 0.04), y + 2600 * math.sin(ang - 0.04)),
                                (x + 2600 * math.cos(ang + 0.04), y + 2600 * math.sin(ang + 0.04))]),
                          paint(rgb, 0.06 * a / 0.5, blend="screen", blur=30))


def grade(cv, rgb, a=0.35, mode="soft"):
    """Colour grade the whole frame (soft light by default): the scene's mood colour."""
    cv.c.drawRect(skia.Rect.MakeLTRB(-200, -200, 1640, 2760), paint(rgb, a, blend=mode))


def fg_rocks(cv, y, rgb=(60, 44, 34), seed=3, side="both", blur=3):
    """Dark boulders and grass tufts in the bottom corners, partly out of frame: a foreground for depth."""
    rnd = random.Random(seed)
    spots = ([(-60, 1.0), (170, 0.7), (330, 0.45)] if side in ("both", "left") else []) + \
            ([(1500, 1.0), (1270, 0.7), (1110, 0.45)] if side in ("both", "right") else [])
    for x, k in spots:
        r = 230 * k
        cy = y + r * 0.35
        pts = []
        for i in range(11):
            ang = math.pi * 2 * i / 11
            rr = r * rnd.uniform(0.82, 1.08)
            pts.append((x + rr * math.cos(ang) * 1.2, cy + rr * math.sin(ang) * 0.8))
        col = mix(rgb, (0, 0, 0), rnd.uniform(0, 0.2))
        cv.c.drawPath(path(pts), paint(col, 1, blur=blur))
        top = [q for q in pts if q[1] < cy]
        cv.c.drawPath(path(sorted(top), close=False), paint(light(col, 0.3), 0.7, stroke=10, blur=blur))
        for i in range(10):
            gx = x + rnd.uniform(-r, r)
            L = rnd.uniform(70, 150)
            ang = math.radians(rnd.uniform(65, 115))
            base = cy - r * 0.55
            cv.c.drawLine(gx, base, gx + L * math.cos(ang), base - L * math.sin(ang), paint(mix(rgb, (120, 104, 44), 0.55), 1, stroke=8))


def backlight(cv, x, y, r, rgb=(255, 200, 140), a=0.5):
    """A warm glow behind a character, so the outline separates from the background."""
    glow(cv, x, y, r, rgb, a)


def cast_shadow(cv, x, ground, h, length=0.9, a=0.35):
    """A long shadow on the ground, falling away from the light (stickdraw.LIGHT)."""
    dx = -LIGHT[0]
    pts = [(x - h * 0.08, ground), (x + h * 0.08, ground), (x + dx * h * length + h * 0.12, ground + h * 0.12), (x + dx * h * length - h * 0.05, ground + h * 0.14)]
    cv.c.drawPath(path(pts), paint((30, 16, 10), a, blur=h * 0.02))


def vignette_dark(cv, a=0.45, rgb=(20, 10, 20)):
    cv.c.drawRect(skia.Rect.MakeLTRB(-200, -200, 1640, 2760), rad(720, 1250, 1500, [rgb, rgb], pos=[0.55, 1.0], alphas=[0.0, a]))


def star(c, x, y, r, rgb):
    pts = []
    for i in range(10):
        a = math.radians(-90 + i * 36)
        rr = r if i % 2 == 0 else r * 0.45
        pts.append((x + rr * math.cos(a), y + rr * math.sin(a)))
    c.drawPath(path(pts), paint(rgb))


# ------------------------------------------------------------------ animation
class Anim:
    """Time inside one shot, handed to a scene's draw function for every frame.

    t: seconds since the shot started; dur: shot length; hit: when the hit word is spoken (seconds into the
    shot); words: {word: seconds into the shot}. A still (art/NN.png) uses the default, a moment just after the hit.
    """

    def __init__(self, t=None, dur=5.0, hit=None, words=None):
        self.dur = dur
        self.hit = dur * 0.5 if hit is None else hit
        self.t = self.hit + 0.15 if t is None else t
        self.words = words or {}

    def ramp(self, a, b):
        """0 before a, 1 after b, smooth between (seconds into the shot)."""
        x = max(0.0, min(1.0, (self.t - a) / max(1e-6, b - a)))
        return x * x * (3 - 2 * x)

    def osc(self, period, phase=0.0):
        return math.sin(2 * math.pi * self.t / period + phase)

    def blink(self, seed=0.0, every=3.4):
        return (self.t + seed * 1.37) % (every + seed * 0.3) < 0.12

    def w(self, word, default=None):
        key = "".join(ch for ch in word.lower() if ch.isalnum() or unicodedata.category(ch).startswith("M"))
        for k, v in self.words.items():
            if k.startswith(key):
                return v
        return self.hit if default is None else default

    def talk(self, t0=0.0, t1=1e9, rate=6.5, seed=0.0):
        return t0 <= self.t <= t1 and math.sin(2 * math.pi * rate * self.t + seed) > -0.2


def blend(p, q, k):
    """Mix two poses: k=0 gives p, k=1 gives q. Elbow and knee directions switch halfway."""
    k = max(0.0, min(1.0, k))
    p = dict(POSES[p]) if isinstance(p, str) else dict(p)
    q = dict(POSES[q]) if isinstance(q, str) else dict(q)
    out = {}
    for key in set(p) | set(q):
        a, b = p.get(key, q.get(key)), q.get(key, p.get(key))
        if isinstance(a, tuple):
            out[key] = (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)
        elif key.startswith(("b", "k")):
            out[key] = a if k < 0.5 else b
        else:
            out[key] = a + (b - a) * k
    return out


def walk_pose(phase, stride=0.12, lift=0.06, swing=0.11, lean=4, arms=True):
    """One frame of a walk cycle (phase in cycles, facing right). Use with walker() to keep feet on the ground."""
    th = 2 * math.pi * phase
    sn, cs = math.sin(th), math.cos(th)
    pose = dict(lean=lean,
                f1=(stride * sn, 0.43 - lift * max(0.0, cs)), k1=-1,
                f2=(-stride * sn, 0.43 - lift * max(0.0, -cs)), k2=-1)
    if arms:
        pose.update(h1=(-swing * sn, 0.27), b1=1, h2=(swing * sn, 0.27), b2=1)
    return pose


def walker(A, x0, x1, t0, t1, h, stride=0.12, settle="stand"):
    """Walk from x0 to x1 between t0 and t1 (seconds into the shot). Returns (x, pose).

    The cycle is driven by the distance covered, so the feet do not slide. Before t0 and after t1 the
    figure stands in `settle`.
    """
    k = max(0.0, min(1.0, (A.t - t0) / max(1e-6, t1 - t0)))
    x = x0 + (x1 - x0) * k
    phase = abs(x - x0) / (4 * stride * h)
    walking = 0.0 < k < 1.0
    pose = walk_pose(phase, stride)
    if not walking:
        edge = min(abs(A.t - t0), abs(A.t - t1))
        pose = blend(pose, settle, min(1.0, edge / 0.25))
    return x, pose
