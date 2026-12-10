#!/usr/bin/env python3
"""Dashrath Manjhi, the Mountain Man: thirteen animated stick-figure scenes, drawn fresh for every frame.

    python3 draw_scenes.py            # a quick still of every scene (art/NN.png)

The mountain is always on the RIGHT, the village on the LEFT; Manjhi faces right, into the rock. His wife's
fall is a slip and a broken pot, nothing more.

  1  hook          village, mountain, hospital beyond; on "hammer" he raises it.
  2  Gehlaur       he walks in from the left, hammer on his shoulder; turns on his name. -> whip right, date flash
  3  the detour    map: the long way round the mountain, a dot walking it.             -> whip right
  4  the fall      his wife with a pot on the mountain path slips; the pot breaks.       -> tilt up
  5  lost          dusk, he sits alone by the broken pot; the far light goes out.       -> dissolve
  6  the vow       he stands and looks up; a glowing line runs through the rock.        -> push
  7  alone         hammer and chisel on the rock, chips on every blow.                  -> whip right
  8  mad           villagers laugh and point; he keeps striking.                        -> whip left
  9  years         days and nights race; the cut deepens; his beard goes grey.          -> whip right
  10 1982          the rock opens; light pours through; he raises his arms.             -> flash
  11 55 -> 15      map: the long way fades, the short way through the gap.             -> whip right
  12 today         people walk through the gap past him.                                -> push
  13 one man       sunset silhouette: one last blow on "man".                           -> dissolve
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


def animated(i):
    return i in SCENES


def lerp(a, b, k):
    return a + (b - a) * k


def window(A, a, b, edge=0.2):
    return A.ramp(a - edge, a) * (1 - A.ramp(b, b + edge))


SKY = [(160, 196, 222), (226, 226, 206), (238, 222, 184)]
DUSK = [(60, 54, 90), (180, 100, 84), (236, 160, 100)]
ROCK = (150, 128, 104)
CHISEL = dict(lean=10, h1=(0.21, 0.05), b1=1, h2=(0.22, 0.04), b2=1, f1=(-0.13, 0.42), f2=(0.13, 0.42), k1=-1, k2=-1)
RAISED = dict(CHISEL, lean=0, h2=(0.02, -0.27), b2=1)


def blows(A, period=0.62, t0=0.0, t1=1e9, extra=()):
    """How far the hammer is raised (0 = on the chisel, 1 = up) and seconds since the last blow."""
    times = [w for w in extra]
    if t1 > t0:
        n = int((min(A.t, t1) - t0) / period) if A.t > t0 else -1
        times += [t0 + k * period for k in range(n + 1)]
    past = [x for x in times if x <= A.t]
    last = max(past) if past else -9
    nxt = min([x for x in times if x > A.t] + [last + period, 1e9])
    since = A.t - last
    up = 0.0
    if since < 0.12:
        up = 0.0
    else:
        span = max(0.2, nxt - last)
        u = (A.t - last) / span
        up = math.sin(min(1.0, u) * math.pi) ** 0.6 if nxt - A.t > 0.12 else max(0.0, (nxt - A.t) / 0.12)
        if A.t >= t1 and not [x for x in extra if x > A.t]:
            up = max(0.0, 1 - since / 0.4) * up
    return up, since


def manjhi(cv, A, x, ground, h, up, kind="manjhi", dir=1, **kw):
    pose = blend(CHISEL, RAISED, up)
    return Figure(cv, x=x, ground=ground, h=h, kind=kind, pose=pose, dir=dir, hold="hammer_chisel", face=kw.pop("face", 0.55 * dir),
                  expr=kw.pop("expr", "stern"), **kw).draw()


def hospital(cv, x, y, w, lit=1.0):
    c = cv.c
    r = skia.Rect.MakeLTRB(x - w / 2, y - w * 0.6, x + w / 2, y)
    c.drawRect(r, paint((236, 236, 228)))
    c.drawPath(path([(x - w * 0.56, y - w * 0.6), (x, y - w * 0.85), (x + w * 0.56, y - w * 0.6)]), paint((110, 140, 170)))
    for i in range(3):
        wr = skia.Rect.MakeXYWH(x - w * 0.38 + i * w * 0.28, y - w * 0.45, w * 0.18, w * 0.18)
        c.drawRect(wr, paint(mix((90, 100, 120), (255, 220, 140), lit)))
    c.drawRect(r, paint(INK, 1, stroke=max(3, w * 0.02)))
    if lit > 0.05:
        glow(cv, x, y - w * 0.36, w * 0.8, (255, 220, 140), 0.35 * lit)


def village(cv, y, x0=60, n=3, s=120):
    for i in range(n):
        hut(cv, x0 + i * s * 1.6, y, s, wall=(200, 160, 110), roof=(160, 120, 70), stilts=False)


# ------------------------------------------------------------------ 1. hook
def s01(cv, A):
    t = A.t
    sky(cv, SKY, [0, 0.45, 0.6])
    hospital(cv, 1290, 1180, 170)
    rockface(cv, 480, 1580, 640, 1760, ROCK, seed=11)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1700, 1440, 2560), lin(0, 1700, 0, 2560, [(200, 170, 120), (160, 130, 90)]))
    village(cv, 1700, x0=60, n=2, s=110)
    th = A.w("हथौड़ा")
    up = A.ramp(th - 0.5, th)
    pose = blend(dict(POSES["stand"], h2=(0.08, 0.28)), dict(POSES["point_up"], h2=(0.06, -0.3)), up)
    Figure(cv, x=470, ground=1730, h=900, kind="manjhi", pose=pose, dir=1, hold="hammer", face=0.55 - 0.4 * A.ramp(th + 0.3, th + 0.9),
           look_up=0.4 * (1 - up), expr="stern", blink=A.blink(0.5)).draw()


# ------------------------------------------------------------------ 2. Gehlaur
def s02(cv, A):
    t = A.t
    sky(cv, SKY, [0, 0.45, 0.6])
    ridge(cv, 1250, 160, (170, 146, 118), seed=21, wl=900)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1690, 1440, 2560), lin(0, 1690, 0, 2560, [(204, 176, 128), (166, 136, 96)]))
    village(cv, 1640, x0=760, n=3, s=150)
    palm(cv, 1300, 1700, 900, lean=-0.1, sway=2 * A.osc(4))
    th = A.w("मांझी")
    x, pose = walker(A, -220, 600, -0.4, th - 0.4, 960)
    pose = dict(pose, h2=(0.04, -0.06), b2=1)
    Figure(cv, x=x, ground=1720, h=960, kind="manjhi", pose=pose, dir=1, hold="hammer",
           face=0.55 - 0.5 * A.ramp(th - 0.4, th), expr="neutral", blink=A.blink(1.2)).draw()


# ------------------------------------------------------------------ 3 and 11. maps
def map_base(cv, A):
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 0, 1440, 2560), lin(0, 0, 0, 2560, [(232, 214, 170), (214, 192, 146)]))
    rnd = random.Random(31)
    for i in range(30):   # the mountain from above
        a = rnd.uniform(0, 2 * math.pi)
        r = rnd.uniform(0, 260)
        x, y = 720 + r * math.cos(a) * 1.1, 1180 + r * math.sin(a) * 0.8
        cv.c.drawCircle(x, y, rnd.uniform(70, 140), paint(mix(ROCK, (120, 100, 80), rnd.random())))
    for i in range(30):
        a = rnd.uniform(0, 2 * math.pi)
        r = rnd.uniform(0, 200)
        cv.c.drawCircle(720 + r * math.cos(a), 1180 + r * math.sin(a) * 0.7, rnd.uniform(20, 50), paint((176, 154, 128), 0.8))
    for i in range(3):
        hut(cv, 150 + i * 90, 1230 + (i % 2) * 40, 70, wall=(200, 160, 110), roof=(160, 120, 70), stilts=False)
    hospital(cv, 1260, 1250, 160)


def arc_pt(u):
    a = math.pi * (1 - u)
    return 720 + 520 * math.cos(a), 1290 + 420 * math.sin(a)


def s03(cv, A):
    t = A.t
    map_base(cv, A)
    th = A.w("चक्कर")
    pulse = 1 + 0.4 * window(A, th - 0.1, th + 0.6)
    for k in range(40):
        x, y = arc_pt(k / 39)
        cv.c.drawCircle(x, y, 9 * pulse, paint((170, 60, 50), 0.9))
    u = (A.ramp(0.0, A.dur + 0.4))
    x, y = arc_pt(u)
    cv.c.drawCircle(x, y - 30, 26, paint((150, 100, 68)))
    cv.c.drawCircle(x, y - 30, 26, paint(INK, 1, stroke=6))


def s11(cv, A):
    map_base(cv, A)
    t55, t15 = A.w("55"), A.w("15")
    old = 1 - 0.75 * A.ramp(t55 + 0.3, t55 + 1.0)
    for k in range(40):
        x, y = arc_pt(k / 39)
        cv.c.drawCircle(x, y, 9, paint((170, 60, 50), 0.9 * old))
    text(cv, 720, 1640, "55 km", 110, (150, 50, 44), FONT, a=old * A.ramp(t55 - 0.3, t55))
    if A.t > t55 + 0.6:
        k = A.ramp(t55 + 0.6, t55 + 1.0)
        cv.c.drawLine(560, 1610, lerp(560, 880, k), 1580, paint((150, 50, 44), 0.9, stroke=12))
    cv.c.drawRect(skia.Rect.MakeLTRB(690, 900, 750, 1460), paint((214, 192, 146)))   # the gap through the rock
    new = A.ramp(t15 - 1.2, t15)
    for k in range(18):
        x = lerp(380, 1180, k / 17)
        if k / 17 <= new:
            cv.c.drawCircle(x, 1210, 12, paint((40, 120, 60)))
    pop = A.ramp(t15 - 0.1, t15 + 0.15) * (1 + 0.25 * window(A, t15, t15 + 0.3, 0.1))
    if pop > 0:
        text(cv, 720, 1080, "15 km", int(140 * pop), (30, 110, 52), FONT)


# ------------------------------------------------------------------ 4. the fall
def s04(cv, A):
    t = A.t
    sky(cv, SKY, [0, 0.45, 0.6])
    rockface(cv, -200, 1700, 500, 2560, ROCK, seed=41)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1690, 1440, 1730), paint((120, 100, 80)))
    tf = A.w("गिरकर")
    walk_end = tf - 0.15
    x, pose = walker(A, -150, 720, -0.6, walk_end, 900, settle="walk")
    fall = A.ramp(tf - 0.15, tf + 0.25)
    sitp = A.ramp(tf + 0.25, tf + 0.9)
    pose = blend(blend(pose, dict(POSES["walk"], lean=-22, h1=(-0.2, 0.0), h2=(0.25, -0.05)), fall), "sit", sitp)
    Figure(cv, x=x + 40 * fall, ground=1700, h=900, kind="falguni", pose=pose, dir=1, hold="pot_head" if fall < 0.3 else None,
           face=0.55 - 0.3 * sitp, tilt=-14 * fall * (1 - sitp), expr="surprised" if 0.2 < fall and sitp < 0.6 else ("sad" if sitp > 0.5 else "neutral"),
           blink=A.blink(0.3)).draw()
    if fall >= 0.3:   # the pot: falls, breaks
        k = A.t - (tf - 0.02)
        py = min(1690, 1040 + 900 * k * k * 3)
        if py < 1690:
            matka(cv, x + 120 + 200 * k, py, 90)
        else:
            rnd = random.Random(4)
            for i in range(6):
                cv.c.drawPath(path([(x + 170 + i * 30, 1690), (x + 190 + i * 30, 1660 - rnd.uniform(0, 20)), (x + 205 + i * 30, 1690)]), paint((190, 96, 54)))
            k2 = A.t - tf - 0.3
            if 0 < k2 < 1.2:
                for i in range(8):
                    cv.c.drawCircle(x + 230 + i * 18 * k2 * 4, 1690 - 60 * math.sin(i) * k2, 8, paint((120, 170, 210), 1 - k2 / 1.2))


# ------------------------------------------------------------------ 5. lost
def s05(cv, A):
    t = A.t
    sky(cv, DUSK, [0, 0.5, 0.66])
    lit = 1 - A.ramp(A.w("खो") - 0.3, A.w("खो") + 0.4)
    hospital(cv, 1290, 1250, 130, lit=lit)
    rockface(cv, 520, 1600, 760, 1760, (100, 80, 70), seed=11)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1700, 1440, 2560), paint((90, 70, 58)))
    rnd = random.Random(5)
    for i in range(6):
        cv.c.drawPath(path([(560 + i * 30, 1700), (580 + i * 30, 1670 - rnd.uniform(0, 20)), (595 + i * 30, 1700)]), paint((150, 80, 50)))
    Figure(cv, x=360, ground=1720, h=880, kind="manjhi", pose="sit", dir=1, face=0.3, tilt=14 + 2 * A.osc(5),
           look_up=-0.4, expr="sad", blink=A.blink(0.9, every=2.6)).draw()


# ------------------------------------------------------------------ 6. the vow
def s06(cv, A):
    t = A.t
    sky(cv, [(120, 150, 190), (220, 190, 160), (240, 210, 170)], [0, 0.5, 0.62])
    rockface(cv, 360, 1700, 560, 1760, ROCK, seed=61)
    th = A.w("रास्ता")
    k = A.ramp(th - 0.3, th + 0.5)
    if k > 0:
        y1 = lerp(620, 1700, k)
        cv.c.drawLine(1000, 620, 1000, y1, paint((255, 230, 150), 0.9, stroke=26, blur=10))
        cv.c.drawLine(1000, 620, 1000, y1, paint((255, 250, 220), 1, stroke=8))
        glow(cv, 1000, (620 + y1) / 2, 260, (255, 220, 140), 0.4 * k)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1700, 1440, 2560), lin(0, 1700, 0, 2560, [(196, 166, 120), (150, 120, 84)]))
    rise = A.ramp(0.3, A.w("ठान"))
    pose = blend("sit", "stand", rise)
    Figure(cv, x=380, ground=1720, h=900, kind="manjhi", pose=pose, dir=1, face=0.6, look_up=0.5 * rise,
           expr="stern" if rise > 0.5 else "sad", blink=A.blink(0.4)).draw()


# ------------------------------------------------------------------ 7, 8, 9. the work
def work_scene(cv, A, cut, kind="manjhi", x=600, extra=(), period=0.62, t0=0.3, t1=1e9, sky_cols=SKY, h=900, lit=True):
    sky(cv, sky_cols, [0, 0.5, 0.62])
    with layer(cv, A, 0.0):
        ridge(cv, 1250, 160, (190, 170, 150), seed=73, wl=900)
    haze(cv, 1100, 1400, (244, 230, 206), 0.3)
    with layer(cv, A, 0.7):
        rockface(cv, 820, 2100, 420, 1760, ROCK, seed=71, cut=(1010, 150, cut))
    with layer(cv, A, 1.0):
        cv.c.drawRect(skia.Rect.MakeLTRB(-100, 1700, 1540, 2560), lin(0, 1700, 0, 2560, [(196, 166, 120), (150, 120, 84)]))
        rnd = random.Random(72)
        for i in range(int(30 * cut) + 4):
            cv.c.drawCircle(rnd.uniform(780, 1200), 1700 - rnd.uniform(0, 30), rnd.uniform(8, 22), paint((170, 150, 126)))
        up, since = blows(A, period, t0, t1, extra)
        cast_shadow(cv, x, 1720, h, length=0.8)
        f = manjhi(cv, A, x, 1720, h, up, kind=kind, blink=A.blink(0.6))
        tip = f.pt["hand1"]
        chips(cv, tip[0] + h * 0.1, tip[1] + h * 0.03, since, s=h / 900, seed=int(A.t / period))
        if since < 0.25:
            glow(cv, tip[0] + h * 0.1, tip[1] + h * 0.03, 160, (255, 210, 140), 0.5 * (1 - since / 0.25))
    with layer(cv, A, 2.0):
        fg_rocks(cv, 2250, (64, 46, 34), seed=74, side="left")
    if lit:
        sunlight(cv, 150, 250, (255, 226, 170), a=0.5, t=A.t)
        grade(cv, (240, 160, 80), 0.28)
        vignette_dark(cv, 0.4)
    return f


def s07(cv, A):
    work_scene(cv, A, 0.12, extra=(A.w("हथौड़ा"), A.w("छेनी")), t0=A.w("अकेले") - 0.3, period=0.55)


def s08(cv, A):
    t = A.t
    work_scene(cv, A, 0.2, x=760, h=820)
    tl = A.w("हँसता")
    for x, kind, seed in ((170, "dehati", 0.3), (390, "dehati2", 1.1)):
        laugh = window(A, tl - 0.2, A.dur + 1, 0.2)
        pose = blend("stand", dict(POSES["reach"], h2=(0.24, -0.05)), laugh if kind == "dehati2" else 0)
        Figure(cv, x=x, ground=1730, h=760, kind=kind, pose=pose, dir=1, expr="happy" if laugh > 0.5 else "neutral",
               talk=A.talk(tl, A.w("पागल") + 0.5, seed=seed), tilt=-6 * laugh * math.sin(t * 10 + seed), face=0.4, blink=A.blink(seed)).draw()


def s09(cv, A):
    t, dur = A.t, A.dur
    k = A.ramp(-0.3, dur + 0.2)
    day = 0.5 + 0.5 * math.cos(t * 2 * math.pi / 0.9)
    cols = [mix((30, 30, 60), (150, 190, 222), day), mix((60, 60, 90), (226, 226, 206), day), mix((90, 80, 90), (238, 222, 184), day)]
    old = A.ramp(A.w("बीस") - 0.6, A.w("बीस") + 0.3)
    work_scene(cv, A, lerp(0.25, 0.9, k), kind="manjhi_old" if old > 0.5 else "manjhi", sky_cols=cols, period=0.45)
    a = t * 2 * math.pi / 0.9
    sun(cv, 720 + 600 * math.sin(a), 500 - 200 * math.cos(a), 60, (255, 240, 200), halo=4, a=0.5 * day)


# ------------------------------------------------------------------ 10. 1982: through
def s10(cv, A):
    t = A.t
    th = A.w("रास्ता")
    open_ = A.ramp(A.w("चीरकर") - 0.1, A.w("चीरकर") + 0.3)
    sky(cv, [(150, 190, 230), (240, 230, 200), (250, 236, 190)], [0, 0.5, 0.62])
    rockface(cv, -100, 1540, 380, 1760, ROCK, seed=101)
    gap = lerp(80, 300, open_)
    cv.c.drawRect(skia.Rect.MakeLTRB(720 - gap / 2, 300, 720 + gap / 2, 1720), lin(0, 300, 0, 1720, [(200, 226, 244), (250, 236, 200)]))
    cv.c.drawLine(720 - gap / 2, 360, 720 - gap / 2, 1720, paint(INK, 1, stroke=8))
    cv.c.drawLine(720 + gap / 2, 360, 720 + gap / 2, 1720, paint(INK, 1, stroke=8))
    glow(cv, 720, 1300, 600, (255, 240, 190), 0.5 * open_)
    shafts(cv, 720, 400, [80, 90, 100], 1500, 120, a=0.2 * open_)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1700, 1440, 2560), lin(0, 1700, 0, 2560, [(204, 176, 128), (166, 136, 96)]))
    arms = A.ramp(th - 0.3, th + 0.1)
    Figure(cv, x=720, ground=1720, h=820, kind="manjhi_old", pose=blend("stand", dict(POSES["salute"], h1=(-0.2, -0.2), h2=(0.2, -0.2), b1=-1), arms),
           dir=1, face=0.0, look_up=0.2 * arms, expr="happy" if arms > 0.5 else "neutral", blink=A.blink(0.4), hold="hammer").draw()


# ------------------------------------------------------------------ 12. today
def s12(cv, A):
    t = A.t
    sky(cv, [(130, 180, 230), (220, 232, 236), (246, 236, 200)], [0, 0.5, 0.62])
    rockface(cv, -100, 1540, 420, 1760, ROCK, seed=121)
    cv.c.drawRect(skia.Rect.MakeLTRB(600, 340, 880, 1720), lin(0, 340, 0, 1720, [(200, 226, 244), (240, 226, 196)]))
    cv.c.drawLine(600, 400, 600, 1720, paint(INK, 1, stroke=8))
    cv.c.drawLine(880, 400, 880, 1720, paint(INK, 1, stroke=8))
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1700, 1440, 2560), lin(0, 1700, 0, 2560, [(204, 176, 128), (166, 136, 96)]))
    for i, (kind, sp, ph) in enumerate((("dehati", 1.0, 0.0), ("falguni", 0.8, 0.45), ("dehati2", 0.9, 0.75), ("student", 1.1, 0.2))):
        u = ((t * 0.12 * sp + ph) % 1.0)
        x = lerp(560, 920, u)
        hh = 360 if kind != "student" else 480
        Figure(cv, x=x, ground=1640, h=hh, kind=kind, pose=walk_pose(u * 9), dir=1, face=0.5).draw()
    th = A.w("माउंटेन")
    glow(cv, 1120, 1300, 420, (255, 230, 160), 0.4 * A.ramp(th - 0.2, th + 0.4))
    Figure(cv, x=1120, ground=1730, h=860, kind="manjhi_old", pose=dict(POSES["stand"], h2=(0.06, 0.28)), dir=-1, hold="hammer",
           face=-0.4 + 0.4 * A.ramp(th - 0.3, th + 0.2), expr="happy", blink=A.blink(0.7)).draw()


# ------------------------------------------------------------------ 13. one man
def s13(cv, A):
    t = A.t
    sky(cv, [(60, 40, 70), (210, 100, 70), (255, 190, 110)], [0, 0.5, 0.66])
    sun(cv, 1060, 1150, 160, (255, 220, 160), halo=4, a=0.6)
    th = A.w("आदमी")
    sil = (40, 26, 30)
    rockface(cv, 820, 2100, 520, 1760, sil, seed=131, cut=(1010, 150, 0.6))
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1700, 1440, 2560), paint(sil))
    up, since = blows(A, t0=1e9, extra=(A.w("एक") , A.w("हथौड़ा") + 0.2, th))
    f = Figure(cv, x=580, ground=1720, h=900, kind="manjhi_old", pose=blend(CHISEL, RAISED, up), dir=1, hold="hammer_chisel",
               skin=sil, torso=sil, legs=sil, boots=sil, cloth=sil, beard=sil, cloth_line=sil, face=0.6, expr="stern")
    f.draw()
    tip = f.pt["hand1"]
    chips(cv, tip[0] + 90, tip[1] + 30, since, seed=13)


SCENES = {i: globals()[f"s{i:02d}"] for i in range(1, 14)}
LIGHTS = {}
TINT = {5: ((140, 110, 160), 0.12), 13: ((255, 160, 110), 0.1)}


def draw(i, A=None, scale=1.0):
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
