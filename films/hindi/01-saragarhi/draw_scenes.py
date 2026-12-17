#!/usr/bin/env python3
"""Saragarhi, 12 September 1897: twelve animated stick-figure scenes, drawn fresh for every frame by toon_short.py.

    python3 draw_scenes.py            # a quick still of every scene (art/NN.png)
    python3 draw_scenes.py 1 5 9      # some scenes

Every scene is a function of the shot's time (A.t), so motion runs through the cuts. The post faces the hills
on the LEFT all film long; help (Fort Lockhart) is off to the RIGHT. Nothing violent is shown: the attack is a
crowd on the hills, the fall is smoke at dusk.

  1  hook          Ishar Singh on the wall, the crowd on the hills; on "run" he plants his rifle and shakes his head.
  2  Ishar Singh   walks in from the left and salutes on his name.                     -> whip right, date flash
  3  the post      wide: two forts and the little post between them; it lights up.     -> whip right
  4  thousands     the crowd pours down the hills as the sun comes up.                 -> tilt up
  5  alone         the signal line to the fort fades; the sentry turns to us.          -> whip right
  6  the answer    close: a white flag waves in from the left; he shakes his head.     -> push
  7  the mirror    Gurmukh Singh flashes the heliograph to the fort on the right.      -> whip right
  8  hours         the sun crosses the sky over the post; 21 small figures hold it.    -> dissolve
  9  the rifle     Gurmukh asks, leaves the mirror and takes up his rifle.             -> whip right
  10 the fall      dusk: smoke over the post, 21 stars come out one by one.            -> dissolve
  11 the honour    21 medals, one by one; they shine together.                         -> flash
  12 the answer    the wall again at sunset: he plants the rifle on "no".             -> push
"""
import math
import pathlib
import random
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2] / ".claude" / "skills" / "toon-short" / "scripts"))
from stickdraw import *  # noqa: E402,F403
import stickdraw  # noqa: E402

stickdraw.STYLE = 2

ART = HERE / "art"
ANIMATED = True
FONT = HERE / "fonts" / "cond.ttf"
HINDI = HERE / "fonts" / "hindi.ttf"


def animated(i):
    return i in SCENES


def lerp(a, b, k):
    return a + (b - a) * k


def faded(cv, alpha, fn):
    if alpha <= 0.01:
        return
    if alpha >= 0.99:
        fn()
        return
    cv.c.saveLayerAlpha(None, int(255 * alpha))
    fn()
    cv.c.restore()


def window(A, a, b, edge=0.2):
    return A.ramp(a - edge, a) * (1 - A.ramp(b, b + edge))


def dust(cv, t, n=60, seed=3, rgb=(230, 210, 170), a=0.35, y0=600, y1=2000, wind=140):
    rnd = random.Random(seed)
    for _ in range(n):
        x0, y, r, v = rnd.uniform(-200, 1640), rnd.uniform(y0, y1), rnd.uniform(3, 8), rnd.uniform(0.6, 1.4)
        x = (x0 + wind * v * t) % 1640 - 100
        cv.c.drawCircle(x, y + 20 * math.sin(t + x0), r, paint(rgb, a))


SKY_DAY = [(150, 190, 222), (214, 222, 214), (236, 220, 180)]
SKY_DUSK = [(70, 60, 100), (200, 110, 80), (246, 180, 110)]


def hills(cv, y=1260, seed=1, near=(176, 140, 98), far=(196, 170, 136)):
    ridge(cv, y - 120, 140, far, seed=seed, wl=900)
    ridge(cv, y, 110, near, seed=seed + 1, wl=700)


def wall_top(cv, y, rgb=(190, 160, 118)):
    """The post's parapet across the bottom of the frame, top edge at y."""
    fort(cv, 720, 2700, 1700, 2700 - y, rgb=rgb, door=False, seed=9)


def ishar(cv, A, x, ground, h, pose="attention", dir=-1, **kw):
    return Figure(cv, x=x, ground=ground, h=h, kind="sikh", pose=pose, dir=dir, **kw).draw()


class cam:
    """with cam(cv, zoom, cx, cy, dx, dy): zoom about (cx, cy), then shift by (dx, dy)."""

    def __init__(self, cv, z=1.0, cx=720, cy=1280, dx=0.0, dy=0.0):
        self.cv, self.z, self.cx, self.cy, self.dx, self.dy = cv, z, cx, cy, dx, dy

    def __enter__(self):
        c = self.cv.c
        c.save()
        c.translate(self.cx + self.dx, self.cy + self.dy)
        c.scale(self.z, self.z)
        c.translate(-self.cx, -self.cy)

    def __exit__(self, *a):
        self.cv.c.restore()


def ease(k):
    return k * k * (3 - 2 * k)


def slam(A, t0, dur=0.45, amp=22):
    """Screen shake after a hit at t0: (dx, dy)."""
    k = window(A, t0, t0 + dur, 0.03) * (1 - A.ramp(t0, t0 + dur))
    return amp * k * math.sin(A.t * 70), amp * 0.6 * k * math.cos(A.t * 53)


PAINTED = HERE / "art" / "painted"
_PLATES = {}


def plate(cv, A, name, zoom=(1.04, 1.1), pan=(0, 0), grade_rgb=None, grade_a=0.0):
    """A painted background (art/painted/NAME.png, 1440x2560) with a slow push-in and pan.
    Returns False when the file is missing, so the scene falls back to its code-drawn sky."""
    f = PAINTED / f"{name}.png"
    if not f.exists():
        return False
    if name not in _PLATES:
        _PLATES[name] = skia.Image.open(str(f))
    img = _PLATES[name]
    k = ease(A.ramp(0, A.dur))
    z = lerp(zoom[0], zoom[1], k)
    with cam(cv, z, 720, 1280, dx=pan[0] * (k - 0.5), dy=pan[1] * (k - 0.5)):
        cv.c.drawImageRect(img, skia.Rect.MakeWH(img.width(), img.height()), skia.Rect.MakeWH(1440, 2560),
                           skia.SamplingOptions(skia.FilterMode.kLinear), None)
    if grade_rgb:
        grade(cv, grade_rgb, grade_a)
    return True


# ------------------------------------------------------------------ 1 and 12: the 21 against the hills (the loop shot)
DAWN = [(96, 104, 150), (230, 160, 124), (252, 220, 168)]
DUSK = [(52, 42, 86), (190, 92, 84), (250, 170, 100)]


def hook_scene(cv, A, dusk=False, hit="भागने", fill=1.0, shake=(0, 0)):
    """Twenty men on the parapet, Ishar Singh in front; the hills behind them fill with the crowd.
    Dawn for the opening, dusk for the last line, same framing so the Short loops."""
    t = A.t
    sx, sy = (1110, 930) if dusk else (330, 930)
    sunc = (255, 196, 130) if dusk else (255, 226, 170)
    th = A.w(hit)
    painted = plate(cv, A, "bg1_dawn_ridge", zoom=(1.0, 1.05), pan=(-30, 0),
                    grade_rgb=(170, 60, 110) if dusk else None, grade_a=0.45)
    if not painted:
        sky(cv, DUSK if dusk else DAWN, [0, 0.42, 0.6])
        sun(cv, sx, sy, 95, sunc, halo=6, a=0.7)
    with cam(cv, 1.0, dx=shake[0], dy=shake[1]):
        if not painted:
            with layer(cv, A, 0.0):
                ridge(cv, 1000, 150, (150, 96, 104) if dusk else (176, 140, 140), seed=2, wl=900)
        haze(cv, 880, 1080, sunc, 0.2 if painted else 0.35)
        rim = light(sunc, 0.2)
        with layer(cv, A, 0.4):
            for j in range(6):   # rows of the crowd, filling down the hillside
                y = 960 + j * 100
                dustcloud(cv, -100, 1540, y - 10, 90 + 15 * j, rgb=mix(sunc, (200, 160, 130), 0.5), a=0.28, t=t, seed=70 + j)
                n = int(lerp(10, 150, fill) * (0.6 + 0.08 * j))
                crowd2(cv, -60, 1500, y, n, 54 + 10 * j, rgb=mix((80, 56, 50), (40, 26, 30), 0.3 * dusk + 0.08 * j),
                       seed=60 + j, t=t + j, rim=rim, banners=0.05)
        haze(cv, 1280, 1560, mix(sunc, (230, 200, 170), 0.5), 0.3)
        dust(cv, t, rgb=light(sunc, 0.1), a=0.3)
        with layer(cv, A, 1.0):
            cv.c.drawRect(skia.Rect.MakeLTRB(-100, 1560, 1540, 2700),
                          lin(0, 1560, 0, 2560, [(150, 104, 84), (84, 56, 50)] if dusk else [(196, 164, 122), (140, 110, 82)]))
            for i in range(20):   # the 21: twenty in a line behind the parapet, Ishar Singh in front
                x = 70 + i * 68 + (150 if i >= 10 else 0)
                Figure(cv, x=x, ground=1700, h=280, kind="sikh_signal" if i == 13 else "sikh", pose="hold_upright", dir=-1,
                       rifle="upright", face=-0.5 + 0.2 * math.sin(t * 0.7 + i)).draw()
            fort(cv, 720, 2100, 1700, 2100 - 1650, rgb=(132, 92, 74) if dusk else (176, 146, 108), door=False, seed=9)
            backlight(cv, 760, 1380, 520, sunc, 0.4)
            cast_shadow(cv, 760, 1780, 620, length=0.6)
            plant = A.ramp(th - 0.25, th)
            nod = window(A, th + 0.1, th + 1.3, 0.15) * math.sin((t - th) * 16)
            pose = blend("hold_upright", dict(POSES["hold_upright"], h2=(0.13, 0.06)), plant)
            ishar(cv, A, 760, 1780 - 30 * (1 - plant) * (t < th) * A.ramp(th - 0.5, th - 0.25), 620, pose=pose, dir=-1,
                  rifle="upright", face=-0.5 + 0.35 * nod + 0.45 * A.ramp(th + 1.4, th + 2.0), expr="stern", blink=A.blink(0.4))
    sunlight(cv, sx, sy, sunc, a=0.45, t=t)
    grade(cv, (255, 110, 80) if dusk else (255, 196, 150), 0.3)
    vignette_dark(cv, 0.5)
    return th


def s01(cv, A):
    """The hills are already full on the first frame; the count races to 10,000 and slams."""
    hit = 0.9
    shake = slam(A, hit)
    hook_scene(cv, A, dusk=False, hit="भागने", fill=1.0, shake=shake)
    n = int(10000 * A.ramp(0.0, hit) ** 0.6 / 10) * 10
    pop = 1 + 0.25 * window(A, hit, hit + 0.15, 0.05)
    with cam(cv, 1.0, dx=shake[0], dy=shake[1]):
        box = skia.Rect.MakeXYWH(720 - 270 * pop, 960 - 75 * pop, 540 * pop, 160 * pop)
        cv.c.drawRoundRect(box.makeOffset(8, 10), 20, 20, paint((0, 0, 0), 0.35, blur=10))
        cv.c.drawRoundRect(box, 20, 20, paint((246, 196, 40), 0.97))
        cv.c.drawRoundRect(box, 20, 20, paint(INK, 1, stroke=6))
        text(cv, 720, 960 + 48 * pop, f"{n:,}", int(134 * pop), (20, 18, 16), FONT)


# ------------------------------------------------------------------ 2. Ishar Singh, with his name card
def name_card(cv, A, t0):
    k = ease(A.ramp(t0, t0 + 0.35))
    if k <= 0:
        return
    out = A.ramp(A.dur - 0.5, A.dur - 0.15)
    x0 = lerp(1500, 700, k) + 900 * out
    r = skia.Rect.MakeLTRB(x0, 1190, x0 + 720, 1430)
    cv.c.drawRect(r.makeOffset(10, 12), paint((0, 0, 0), 0.35, blur=12))
    cv.c.drawRect(r, paint((28, 22, 20), 0.92))
    cv.c.drawRect(skia.Rect.MakeLTRB(x0, 1190, x0 + 18, 1430), paint((240, 150, 40)))
    htext(cv, x0 + 360, 1280, "हवलदार ईशर सिंह", 64, HINDI, (255, 255, 255))
    htext(cv, x0 + 360, 1372, "36वीं सिख रेजिमेंट · 1897", 44, HINDI, (246, 196, 90))


def s02(cv, A):
    t = A.t
    painted = plate(cv, A, "bg1_dawn_ridge", zoom=(1.08, 1.0), pan=(60, 0))
    if painted:
        with layer(cv, A, 0.4):
            post(cv, 1170, 1420, 300, 120, tower=150, seed=23, door=False)
    else:
        sky(cv, [(130, 160, 200), (238, 196, 150), (250, 226, 180)], [0, 0.45, 0.6])
        sun(cv, 240, 1000, 80, (255, 230, 180), halo=5, a=0.5)
        with layer(cv, A, 0.0):
            ridge(cv, 1150, 140, (186, 150, 130), seed=21, wl=900)
        haze(cv, 1000, 1250, (250, 214, 170), 0.35)
        with layer(cv, A, 0.4):
            ridge(cv, 1330, 110, (176, 140, 98), seed=22, wl=700)
            post(cv, 1170, 1350, 360, 140, tower=170, seed=23, door=False)
    if not painted:
        cv.c.drawRect(skia.Rect.MakeLTRB(-100, 1690, 1540, 2700), lin(0, 1690, 0, 2560, [(206, 176, 130), (160, 128, 92)]))
        scrub(cv, 1700, 1760, n=10, seed=24)
    dust(cv, t, n=30)
    th = A.w("ईशर")
    x, pose = walker(A, -200, 470, -0.4, th - 0.5, 960)
    sal = A.ramp(th - 0.3, th + 0.05) * (1 - A.ramp(A.dur - 0.8, A.dur - 0.4))
    pose = blend(pose, "salute", sal)
    freeze = window(A, th, th + 0.5, 0.05)
    backlight(cv, x, 1250, 480, (255, 236, 190), 0.3 + 0.15 * freeze)
    cast_shadow(cv, x, 1720, 960, length=0.5)
    ishar(cv, A, x, 1720, 960, pose=pose, dir=1, face=0.55 - 0.45 * A.ramp(th - 0.4, th), rifle="slung",
          expr="stern", blink=A.blink(1.1))
    sunlight(cv, 240, 1000, (255, 220, 160), a=0.35, t=t)
    grade(cv, (255, 200, 150), 0.25)
    vignette_dark(cv, 0.4)
    cv.c.drawRect(skia.Rect.MakeLTRB(-100, -100, 1540, 2700), paint((255, 255, 255), 0.5 * window(A, th, th + 0.08, 0.03)))
    name_card(cv, A, th + 0.05)


# ------------------------------------------------------------------ 3. the post on its ridge, with a map
def minimap(cv, A, k, on):
    if k <= 0:
        return
    x0, y0, x1, y1 = 50, 1470, 700, 1690
    cv.c.saveLayerAlpha(None, int(255 * k))
    r = skia.Rect.MakeLTRB(x0, y0, x1, y1)
    cv.c.drawRoundRect(r.makeOffset(6, 8), 18, 18, paint((0, 0, 0), 0.3, blur=8))
    cv.c.drawRoundRect(r, 18, 18, paint((244, 232, 204), 0.95))
    cv.c.drawRoundRect(r, 18, 18, paint(INK, 1, stroke=5))
    ridge_p = path([(x0 + 20, y0 + 120), (x0 + 160, y0 + 92), (x0 + 330, y0 + 104), (x0 + 480, y0 + 86), (x1 - 20, y0 + 112)], close=False)
    cv.c.drawPath(ridge_p, paint((170, 140, 100), 0.6, stroke=26))
    pts = [(x0 + 100, y0 + 105, "गुलिस्तान"), (x0 + 325, y0 + 100, "सारागढ़ी"), (x0 + 550, y0 + 98, "लॉकहार्ट")]
    for a, b in ((pts[1], pts[0]), (pts[1], pts[2])):
        L = 22
        for j in range(L):
            u0, u1 = j / L, (j + 0.5) / L
            if j % 2 == 0:
                cv.c.drawLine(lerp(a[0], b[0], u0), lerp(a[1], b[1], u0), lerp(a[0], b[0], u1), lerp(a[1], b[1], u1),
                              paint((200, 60, 40), 0.8, stroke=5))
        u = (A.t * 0.9) % 1
        cv.c.drawCircle(lerp(a[0], b[0], u), lerp(a[1], b[1], u), 9, paint((255, 214, 80), 0.3 + 0.7 * on))
    for i, (x, y, nm) in enumerate(pts):
        big = i == 1
        if big:
            glow(cv, x, y, 50, (255, 120, 80), 0.4 + 0.3 * math.sin(A.t * 6))
        cv.c.drawRect(skia.Rect.MakeXYWH(x - (14 if big else 18), y - (14 if big else 18), (28 if big else 36), (28 if big else 36)),
                      paint((200, 50, 40) if big else (90, 70, 50)))
        htext(cv, x, y + 66, nm, 34 if big else 30, HINDI, (200, 50, 40) if big else INK)
    cv.c.restore()


def s03(cv, A):
    t = A.t
    sky(cv, [(110, 140, 196), (246, 196, 140), (255, 224, 168)], [0, 0.5, 0.65])
    sun(cv, 230, 1080, 90, (255, 226, 160), halo=6, a=0.6)
    with layer(cv, A, 0.0):
        ridge(cv, 1250, 160, (170, 130, 120), seed=31, wl=1000)
    haze(cv, 1100, 1350, (255, 210, 160), 0.35)
    with layer(cv, A, 0.6):
        peak = path([(-100, 1800), (-100, 1560), (300, 1470), (620, 1400), (820, 1400), (1140, 1470), (1540, 1580), (1540, 1800)])
        cv.c.drawPath(peak, lin(0, 1400, 0, 1800, [(196, 150, 104), (150, 112, 80)]))
        cv.c.drawPath(peak, paint(INK, 1, stroke=6))
        scrub(cv, 1440, 1700, n=22, seed=33)
        th = A.w("सारागढ़ी")
        lit = A.ramp(th - 0.1, th + 0.3)
        glow(cv, 720, 1150, 500, (255, 236, 170), 0.45 * lit)
        post(cv, 720, 1410, 560, 210, tower=270, seed=35)
        on = (math.sin(t * 9) > 0.1) * A.ramp(0.2, 0.5)
        hx, hy = 880, 930
        heliograph(cv, hx, hy, 80, glint=on * 0.8, dir=-1)
        for sx in (-1, 1):   # the two forts it links, off each side
            for k in range(7):
                u = ((k / 7) + t * 0.6) % 1
                cv.c.drawCircle(hx + sx * lerp(60, 900, u), lerp(hy - 100, hy - 200, u), 8, paint((255, 250, 220), 0.85 * on + 0.15))
        cast_shadow(cv, 720, 1410, 300, length=1.2, a=0.25)
    sunlight(cv, 230, 1080, (255, 214, 150), a=0.45, t=t)
    grade(cv, (255, 190, 120), 0.3)
    vignette_dark(cv, 0.4)
    minimap(cv, A, A.ramp(th - 0.2, th + 0.2), on)


# ------------------------------------------------------------------ 4. thousands come down the hills
def s04(cv, A):
    t, dur = A.t, A.dur
    rise = A.ramp(-0.5, A.w("हज़ारों"))
    sky(cv, [mix((70, 70, 120), (140, 170, 210), rise), mix((200, 120, 100), (246, 190, 150), rise), (252, 214, 160)], [0, 0.5, 0.65])
    sx, sy = 330, 1000 - 250 * rise
    if plate(cv, A, "bg1_dawn_ridge", zoom=(1.15, 1.05), pan=(0, -60), grade_rgb=(90, 80, 150), grade_a=0.4 * (1 - rise)):
        pass
    else:
        sun(cv, sx, sy, 100, (255, 226, 170), halo=7, a=0.75)
        ridge(cv, 900, 260, (150, 112, 104), seed=41, wl=1100)
        haze(cv, 800, 1100, (255, 210, 160), 0.35)
        ridge(cv, 1250, 160, (172, 134, 100), seed=42, wl=900)
    k = A.ramp(0.0, dur + 0.5)
    for j, (n, hgt, sd) in enumerate(((150, 40, 1), (120, 55, 2), (90, 74, 3))):
        dx, dy = 520 * k * (1 + j * 0.3), 300 * k * (1 + j * 0.2)
        y0 = 820 + j * 160 + dy
        dustcloud(cv, -600 + dx, 400 + dx, y0 + 20, 130 + 40 * j, rgb=(236, 196, 150), a=0.22, t=t, seed=44 + j, wind=120)
        crowd2(cv, -500 + dx - j * 120, 260 + dx, y0, n, hgt, rgb=(60 - j * 10, 40, 36), seed=40 + sd, t=t + j, slope=0.3,
               rim=(255, 220, 160), banners=0.06, march=1.0)
    haze(cv, 1300, 1700, (240, 200, 160), 0.06)
    post(cv, 1270, 1700, 300, 120, tower=150, seed=43, door=False)
    scrub(cv, 1650, 1720, n=12, seed=45, x0=900)
    dust(cv, t, n=90, a=0.4, wind=260)
    sunlight(cv, sx, sy, (255, 214, 150), a=0.5, t=t)
    grade(cv, (255, 180, 120), 0.3)
    vignette_dark(cv, 0.45)


# ------------------------------------------------------------------ 5. alone: the wide shot
def s05(cv, A):
    t, dur = A.t, A.dur
    z = lerp(1.2, 0.92, ease(A.ramp(0, dur)))
    sky(cv, [(120, 160, 210), (220, 214, 196), (240, 220, 180)], [0, 0.55, 0.7])
    sun(cv, 1060, 520, 70, (255, 248, 220), halo=5, a=0.45)
    with cam(cv, z, 560, 1340):
        ridge(cv, 1120, 120, (190, 168, 150), seed=51, wl=900)
        haze(cv, 1000, 1250, (240, 226, 200), 0.4)
        ridge(cv, 1260, 100, (196, 170, 136), seed=53, wl=700)
        post(cv, 1300, 1160, 120, 40, tower=30, seed=52, door=False, bags=False, mast=False)   # the far fort
        ridge(cv, 1400, 80, (184, 152, 112), seed=54, wl=600)
        post(cv, 560, 1380, 150, 60, tower=70, seed=55, door=False)
        Figure(cv, x=520, ground=1320, h=60, kind="sikh", pose="hold_upright", dir=1, rifle="upright", face=0.6).draw()
        snap = A.w("नहीं")
        cut = A.ramp(snap - 0.1, A.w("सकती"))
        mx, my = 620, 1180
        for kk in range(14):   # the signal line to the fort; it snaps in the middle and dies
            u = kk / 14
            x, y = lerp(mx, 1290, u), lerp(my, 1110, u)
            gap = abs(u - 0.5) * 2
            a = 0.85 * (0.6 + 0.4 * math.sin(t * 6 + kk)) * (1 - A.ramp(snap + gap * 0.3, snap + 0.3 + gap * 0.6))
            if a > 0.02:
                cv.c.drawCircle(x, y, 6, paint((255, 250, 220), a))
        if 0 < cut < 1:
            flash(cv, lerp(mx, 1290, 0.5), lerp(my, 1110, 0.5), 50, 1 - cut)
        cv.c.drawRect(skia.Rect.MakeLTRB(-400, 1500, 1840, 3200), lin(0, 1500, 0, 2400, [(190, 158, 116), (150, 118, 84)]))
        cv.c.drawPath(path([(-400, 1500), (300, 1450), (900, 1480), (1840, 1440), (1840, 1520), (-400, 1520)]), paint((190, 158, 116)))
        scrub(cv, 1500, 1700, n=26, seed=56, x0=-300, x1=1740)
    alone = A.ramp(A.w("अकेले") - 0.3, A.w("अकेले") + 0.5)
    cv.c.drawRect(skia.Rect.MakeLTRB(-100, -100, 1540, 2700), rad(720, 1300, 1300, [(20, 14, 20), (20, 14, 20)], pos=[0.3, 1.0], alphas=[0, 0.4 * alone]))
    fg_rocks(cv, 1820, rgb=(90, 70, 52), seed=57, blur=8)
    grade(cv, (255, 226, 170), 0.2)
    vignette_dark(cv, 0.35)


# ------------------------------------------------------------------ 6. the answer: no
def stamp_no(cv, A, tw, y=1150):
    """A red NAHIN stamp that slams in on the word."""
    k = A.ramp(tw - 0.02, tw + 0.1)
    if k <= 0:
        return
    z = 1.7 - 0.7 * k
    htext(cv, 720, y, "नहीं", 330, HINDI, (206, 34, 34), a=min(1.0, k * 1.5), angle=-8, zoom=z, stroke=12, stroke_rgb=(255, 255, 255))


def s06(cv, A):
    t = A.t
    th = A.w("नहीं")
    sh = slam(A, th, 0.4, 26)
    sky(cv, [(150, 170, 200), (240, 214, 170), (250, 230, 190)], [0, 0.5, 0.7])
    sun(cv, 1060, 720, 110, (255, 248, 220), halo=6, a=0.8)
    ridge(cv, 1560, 140, (190, 160, 124), seed=61)
    haze(cv, 1300, 1700, (250, 230, 200), 0.4)
    with cam(cv, 1.0, dx=sh[0], dy=sh[1]):
        flag_in = A.ramp(0.2, 1.4) * (1 - A.ramp(th + 0.6, th + 1.4))
        fx = lerp(-260, 200, flag_in)
        cv.c.drawLine(fx - 120, 1700, fx + 40, 880, paint((110, 84, 56), 1, stroke=16))
        w = A.osc(0.9)
        fl = path([(fx + 40, 890), (fx + 250, 920 + 25 * w), (fx + 240, 1030 + 15 * w), (fx + 20, 1010)])
        cv.c.drawPath(fl, paint((246, 244, 236)))
        cv.c.drawPath(fl, paint(INK, 1, stroke=6))
        backlight(cv, 980, 900, 620, (255, 240, 200), 0.55)
        nod = window(A, th - 0.05, th + 1.1, 0.12) * math.sin((t - th) * 15)
        expr = "neutral" if t < th - 1.2 else ("suspicious" if t < th else "stern")
        Figure(cv, x=940, ground=2800, h=2050, kind="sikh", pose="attention", dir=-1, face=-0.3 + 0.45 * nod, look_up=0.12,
               expr=expr, talk=A.talk(A.w("तुम्हारा"), th + 0.3), blink=A.blink(0.6) if t < th - 1.2 else 0).draw()
    sunlight(cv, 1060, 720, (255, 236, 200), a=0.4, rays=True, t=t)
    grade(cv, (255, 200, 150), 0.25)
    vignette_dark(cv, 0.5)
    stamp_no(cv, A, th, y=1180)


# ------------------------------------------------------------------ 7. the heliograph
MORSE = "-.-. .- --- -.. ..-. -- .-. -.- -.- .-.. .--. .-. -.-- ... .- -.-. --.. .-"


def morse(t, rate=1.0, t_stop=1e9):
    """Is the mirror lit at time t, and the symbols sent so far. rate < 1 slows the signal down."""
    unit = 0.12 / rate
    seq = []
    for ch in MORSE:
        seq += [(1, 1)] if ch == "." else ([(1, 3)] if ch == "-" else [(0, 2)])
        seq.append((0, 1))
    tt, sent = 0.0, []
    for k, (on, n) in enumerate(seq):
        d = n * unit
        if t < tt + d:
            return (bool(on) and t < t_stop), sent
        if on and tt + d <= t_stop:
            sent.append("." if n == 1 else "-")
        tt += d
    return False, sent


def morse_row(cv, sent, y=860, a=1.0):
    x = 720 - min(len(sent), 14) * 28
    for s_ in sent[-14:]:
        if s_ == ".":
            cv.c.drawCircle(x + 14, y, 13, paint((255, 248, 210), a))
        else:
            cv.c.drawRoundRect(skia.Rect.MakeXYWH(x - 4, y - 12, 44, 24), 12, 12, paint((255, 248, 210), a))
        x += 56 if s_ == "-" else 40


def tower_roof(cv, y, rgb=(196, 166, 124)):
    cv.c.drawRect(skia.Rect.MakeLTRB(-400, y, 1840, 3000), lin(0, y, 0, 2600, [rgb, dark(rgb, 0.25)]))
    fort(cv, 720, y + 40, 1700, 60, door=False, seed=71, rgb=light(rgb, 0.0))


def gurmukh(cv, x, ground, pose, **kw):
    return Figure(cv, x=x, ground=ground, h=920, kind="sikh_signal", pose=pose, **kw).draw()


def s07(cv, A):
    t = A.t
    sky(cv, [(120, 160, 210), (230, 220, 196), (246, 226, 180)], [0, 0.5, 0.65])
    sun(cv, 160, 520, 90, (255, 250, 226), halo=6, a=0.7)
    ridge(cv, 1300, 110, (190, 166, 136), seed=72)
    haze(cv, 1150, 1400, (246, 230, 200), 0.35)
    post(cv, 1320, 1270, 160, 60, tower=60, seed=73, door=False, bags=False, mast=False)
    tower_roof(cv, 1700)
    mx, my = 1010, 1700 - 300 * 1.22
    shafts(cv, 160, 520, [180 - math.degrees(math.atan2(mx - 160, my - 520))], 1400, 60, a=0.35)
    on, sent = morse(max(0.0, t - 0.4))
    cast_shadow(cv, 560, 1700, 920, length=0.5)
    gurmukh(cv, 560, 1700, dict(POSES["reach"], h2=(0.30, -0.10)), dir=1, face=0.6, expr="neutral", blink=A.blink(0.2))
    heliograph(cv, 1010, 1700, 300, glint=0.45 * on, dir=1)
    if on:
        glow(cv, 640, 860, 160, (255, 240, 200), 0.25)   # the mirror lights his face
        cv.c.drawLine(mx + 20, my, 1320, 1180, paint((255, 252, 220), 0.6, stroke=14, blur=8))
    sunlight(cv, 160, 520, (255, 236, 190), a=0.35, t=t)
    grade(cv, (255, 214, 160), 0.2)
    lens_flare(cv, mx, my, 0.4 * on)
    vignette_dark(cv, 0.4)
    morse_row(cv, sent)


# ------------------------------------------------------------------ 8. hours: a time-lapse over the post
def s08(cv, A):
    t, dur = A.t, A.dur
    k = A.ramp(-0.3, dur + 0.3)
    a = math.radians(200 + 140 * k)
    sxn, syn = math.cos(a), math.sin(a)
    stickdraw.LIGHT = (sxn, -0.8)
    sky(cv, [mix((130, 170, 214), (90, 80, 130), k), mix((214, 222, 214), (236, 150, 100), k), mix((236, 220, 180), (250, 190, 130), k)],
        [0, 0.5, 0.62])
    sx, sy = 720 + 640 * sxn, 1250 + 700 * syn
    sun(cv, sx, sy, 70, mix((255, 246, 220), (255, 190, 120), k), halo=5, a=0.6)
    for i in range(5):   # clouds racing over: the time-lapse
        rnd = random.Random(80 + i)
        cx = (rnd.uniform(0, 1800) + t * rnd.uniform(500, 800)) % 2200 - 400
        cy = rnd.uniform(560, 900)
        for j in range(4):
            cv.c.drawOval(skia.Rect.MakeXYWH(cx + j * 70, cy - 30 * (j % 2), 200, 70), paint(mix((255, 255, 255), (255, 200, 170), k), 0.55, blur=10))
    ridge(cv, 1350, 120, mix((180, 146, 108), (150, 100, 90), k), seed=81)
    haze(cv, 1200, 1450, mix((240, 226, 200), (250, 180, 140), k), 0.3)
    for j in range(2):
        smoke(cv, 300 + 700 * j, 1400, 500 + 200 * k, rgb=(150, 140, 130), a=0.15 + 0.3 * k, seed=84 + j, t=t * 3)
    gx, gy, gw, gh, tw = 720, 1560, 900, 260, 240
    cv.c.drawRect(skia.Rect.MakeLTRB(-100, gy, 1540, 2700), lin(0, gy, 0, 2560, [mix((200, 170, 128), (170, 120, 96), k), (130, 100, 76)]))
    L = -sxn
    sh = path([(gx - gw / 2, gy), (gx + gw / 2, gy), (gx + gw / 2 + L * 380, gy + 140), (gx - gw / 2 + L * 380, gy + 140)])
    cv.c.drawPath(sh, paint((40, 24, 20), 0.35, blur=6))   # the post's shadow sweeps across the ground
    post(cv, gx, gy, gw, gh, tower=tw, seed=82)
    cv.c.save()
    cv.c.clipRect(skia.Rect.MakeLTRB(gx - gw / 2, gy - gh - tw - 80, gx + gw / 2, gy))
    band_h = 40 + 120 * abs(sxn)
    cv.c.drawRect(skia.Rect.MakeLTRB(gx - gw / 2, gy - gh, gx + gw / 2, gy - gh + band_h), paint((40, 24, 20), 0.25))
    cv.c.restore()
    xs = [x for x in range(300, 1160, 52) if not 800 < x < 1140][:21]
    xs += [820 + 50 * j for j in range(21 - len(xs))]
    step = math.floor(t * 2.2)
    for i, x in enumerate(xs):   # 21 on the wall, shifting between frames of the time-lapse
        ground = 1300 if x < 800 else 1060
        jx = 10 * math.sin(step * 1.7 + i * 2.3)
        Figure(cv, x=x + jx, ground=ground, h=150, kind="sikh_signal" if i == 18 else "sikh", pose="hold_upright",
               dir=-1 if math.sin(step + i) > -0.6 else 1, rifle="upright", face=-0.6 + 0.25 * math.sin(step + i)).draw()
    dust(cv, t, n=30, a=0.25)
    grade(cv, mix((255, 230, 180), (255, 140, 90), k), 0.25)
    vignette_dark(cv, 0.4)


# ------------------------------------------------------------------ 9. the rifle: close on Gurmukh
def s09(cv, A):
    t, dur = A.t, A.dur
    stop = A.w("सिग्नल")
    th = A.w("राइफ़ल")
    go = A.w("छोड़कर") + 0.15                       # a beat of stillness, then he goes for the rifle
    zk = 1 - ease(A.ramp(go - 0.2, go + 0.5))
    z = 1 + 0.85 * zk
    sky(cv, [(150, 150, 190), (240, 176, 120), (250, 200, 150)], [0, 0.5, 0.7])
    with cam(cv, z, 600, 880, dx=120 * zk, dy=260 * zk):
        sun(cv, 1240, 1000, 80, (255, 220, 160), halo=5, a=0.5)
        ridge(cv, 1300, 100, (186, 140, 112), seed=91)
        haze(cv, 1150, 1400, (255, 200, 150), 0.35)
        tower_roof(cv, 1700, rgb=(200, 160, 118))
        tl = t + 3.0                                 # the signal carries on from the last shot, slowing to a stop
        rate = 1.0 - 0.55 * A.ramp(0.0, stop)
        on, sent = morse(tl * rate, 1.0, t_stop=(stop + 3.0) * rate)
        on = on and t < stop
        heliograph(cv, 1010, 1700, 300, glint=0.7 * on, dir=1)
        rifle_up = A.ramp(th - 0.15, th + 0.15)
        if rifle_up < 0.5:
            rifle(cv, (330, 1700), (420, 1080), 1000, sling=True)   # leaning on the parapet
        x, pose = walker(A, 640, 440, go, th - 0.2, 920, settle="hold_upright")
        if t < go:
            pose = blend(dict(POSES["reach"], h2=(0.30, -0.10)), "stand", A.ramp(stop - 0.1, stop + 0.3))
        talking = A.talk(0.1, A.w("माँगता") + 0.3)
        turned = A.ramp(go - 0.2, go)
        cast_shadow(cv, x, 1700, 920, length=0.5)
        gurmukh(cv, x, 1700, pose, dir=-1 if turned > 0.5 else 1, rifle="upright" if rifle_up >= 0.5 else None,
                face=(0.6 * (1 - turned) - 0.55 * turned) + 0.5 * A.ramp(th + 0.2, th + 0.8), talk=talking,
                expr="stern", blink=A.blink(0.9))
        glow(cv, 700, 880, 150, (255, 240, 200), 0.3 * on)   # the mirror on his face, until it goes dark
    sunlight(cv, 1240, 1000, (255, 200, 140), a=0.4, t=t)
    grade(cv, (255, 160, 100), 0.28)
    vignette_dark(cv, 0.5)
    morse_row(cv, sent, y=760, a=1 - A.ramp(stop + 0.3, stop + 0.9))


# ------------------------------------------------------------------ 10. the fall: the post against the sunset
def s10(cv, A):
    t = A.t
    sky(cv, [(30, 28, 62), (110, 62, 96), (236, 120, 80), (255, 190, 110)], [0, 0.4, 0.62, 0.72])
    th = A.w("पीछे")
    sun(cv, 760, 1520, 170, (255, 170, 90), halo=4, a=0.8)
    t0 = 0.6
    for i in range(21):   # the stars come out
        rnd = random.Random(100 + i)
        tf = lerp(t0, th, i / 20)
        a = A.ramp(tf, tf + 0.3)
        if a > 0:
            x, y = rnd.uniform(140, 1300), rnd.uniform(620, 1000)
            star(cv.c, x, y, 16 + 6 * a, (255, 240, 190))
            glow(cv, x, y, 50, (255, 236, 180), 0.4 * a)
    ridge(cv, 1470, 110, (84, 52, 66), seed=101)
    smoke(cv, 600, 1380, 640, rgb=(110, 80, 90), a=0.5, seed=103, t=t)
    smoke(cv, 880, 1330, 720, rgb=(130, 96, 100), a=0.45, seed=104, t=t + 2)
    sil = (36, 24, 34)
    cv.c.drawPath(path([(-100, 1900), (-100, 1640), (400, 1580), (720, 1560), (1100, 1590), (1540, 1660), (1540, 1900)]), paint(sil))
    cv.c.drawRect(skia.Rect.MakeLTRB(-100, 1700, 1540, 2700), paint(sil))
    post(cv, 720, 1580, 520, 180, tower=200, rgb=(48, 32, 42), seed=102, door=False, bags=False)
    last = 1 - A.ramp(1.0, th)
    hx, hy = 720 + 520 * 0.28, 1580 - 180 - 200 - 30
    heliograph(cv, hx, hy, 70, glint=0.9 * last * (0.6 + 0.4 * math.sin(t * 3)), dir=-1)
    lens_flare(cv, hx, hy - 85, 0.5 * last, rgb=(255, 210, 150))
    grade(cv, (160, 90, 150), 0.2)
    vignette_dark(cv, 0.55)


# ------------------------------------------------------------------ 11. the honour: the 21 names
NAMES = ["नायक लाल सिंह", "लांस नायक चंदा सिंह", "सुंदर सिंह", "राम सिंह", "उत्तम सिंह", "साहिब सिंह", "हीरा सिंह",
         "दया सिंह", "जीवन सिंह", "भोला सिंह", "नारायण सिंह", "गुरमुख सिंह", "जीवन सिंह", "गुरमुख सिंह", "राम सिंह",
         "भगवान सिंह", "भगवान सिंह", "बूटा सिंह", "जीवन सिंह", "नंद सिंह"]


def s11(cv, A):
    t = A.t
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 0, 1440, 2560), rad(720, 1100, 1400, [(70, 46, 70), (22, 16, 28)]))
    rnd = random.Random(110)
    for i in range(21):
        x, y = rnd.uniform(60, 1380), rnd.uniform(200, 600)
        star(cv.c, x, y, 12, (255, 240, 190))
    cv.c.saveLayerAlpha(None, int(255 * 0.13))   # the post, faint behind the names
    post(cv, 720, 1720, 1100, 380, tower=420, rgb=(200, 170, 130), seed=111, door=False)
    cv.c.restore()
    th = A.w("सम्मान")
    shine = window(A, th - 0.1, th + 0.8, 0.2)
    glow(cv, 720, 800, 340, (255, 230, 160), 0.35 + 0.4 * shine)
    sunlight(cv, 720, 800, (255, 220, 150), a=0.2 + 0.3 * shine, r=900, t=t)
    medal(cv, 720, 830, 130 * (1 + 0.1 * shine))
    k0 = A.ramp(0.0, 0.3)
    htext(cv, 720, 1020, "हवलदार ईशर सिंह", 70, HINDI, (255, 214, 120), a=k0)
    t1 = A.dur - 0.6
    for i, nm in enumerate(NAMES):
        tf = lerp(0.25, t1, i / 19)
        a = A.ramp(tf, tf + 0.25)
        if a <= 0:
            continue
        col, row = divmod(i, 10)
        x, y = 400 + col * 640, 1110 + row * 58
        hot = 1 - A.ramp(tf + 0.25, tf + 0.9)
        if hot > 0:
            glow(cv, x, y - 14, 160, (255, 210, 120), 0.35 * hot)
        htext(cv, x, y, nm, 42, HINDI, tuple(int(v) for v in mix((240, 234, 220), (255, 210, 110), hot)), a=a)
    vignette_dark(cv, 0.4)


# ------------------------------------------------------------------ 12. no: the loop shot at dusk
def s12(cv, A):
    th = A.w("नहीं")
    hook_scene(cv, A, dusk=True, hit="नहीं", shake=slam(A, th, 0.4, 24))
    stamp_no(cv, A, th, y=1100)
    ask(cv, A, A.dur - 1.0)


def ask(cv, A, t0):
    """The comment prompt in the last second: would you have stayed?"""
    k = ease(A.ramp(t0, t0 + 0.15))
    if k <= 0:
        return
    y = 800 + 40 * (1 - k)
    r = skia.Rect.MakeLTRB(330, y - 80, 1110, y + 60)
    cv.c.saveLayerAlpha(None, int(255 * k))
    cv.c.drawRoundRect(r.makeOffset(8, 10), 24, 24, paint((0, 0, 0), 0.4, blur=10))
    cv.c.drawRoundRect(r, 24, 24, paint((246, 196, 40)))
    cv.c.drawRoundRect(r, 24, 24, paint(INK, 1, stroke=6))
    htext(cv, 690, y - 6, "क्या तुम रुकते?", 72, HINDI, INK)
    ax, ay = 1040, y - 10 + 10 * math.sin(A.t * 12)   # a bouncing arrow down to the comments
    cv.c.drawPath(path([(ax - 26, ay - 30), (ax + 26, ay - 30), (ax + 26, ay), (ax + 44, ay), (ax, ay + 44), (ax - 44, ay), (ax - 26, ay)]), paint((200, 40, 36)))
    cv.c.restore()


SCENES = {i: globals()[f"s{i:02d}"] for i in range(1, 13)}
# where the light comes from, scene by scene: sunrise on the left, the sun overhead, then low on the right by dusk
LIGHTS = {5: (0.3, -0.95), 6: (0.5, -0.85), 9: (0.6, -0.8), 10: (0.6, -0.8), 12: (0.6, -0.8)}
TINT = {1: ((240, 220, 180), 0.08), 10: ((120, 90, 140), 0.12), 12: ((255, 170, 120), 0.12)}


def draw(i, A=None, scale=1.0):
    """Scene i at animation time A, as a uint8 RGB array (1440x2560 at scale 1)."""
    cv = Canvas(scale=scale)
    A = A or Anim()
    stickdraw.ANIM_T = A.t
    stickdraw.LIGHT = LIGHTS.get(i, (-0.6, -0.8))
    SCENES[i](cv, A)
    tint, amt = TINT.get(i, (None, 0.0))
    return cv.finish(tint, amt, paper=5.0, seed=7)


if __name__ == "__main__":
    from PIL import Image
    want = [int(a) for a in sys.argv[1:]] or list(SCENES)
    ART.mkdir(exist_ok=True)
    for i in want:
        Image.fromarray(draw(i)).save(ART / f"{i:02d}.png", optimize=True)
        print(f"art/{i:02d}.png")
