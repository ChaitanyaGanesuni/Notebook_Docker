#!/usr/bin/env python3
"""The 15 Onoda scenes as animated stick-figure cartoons, drawn fresh for every frame by toon_short.py.

    python3 draw_scenes.py            # a quick still of every scene (art/NN.png)
    python3 draw_scenes.py 1 5 9      # some scenes

For stills at the real narration times, run `toon_short.py stills --project .` (writes out/stills.jpg).

Every scene is a function of the shot's time (A.t, seconds; negative or past the end during a transition),
so motion runs straight through the cuts. Screen direction is kept across the whole story:

  1  1974           he aims left; on "stop" he turns to look at you.           -> whip left, date flash
  2  1944 Lubang    he steps off the boat, walks left, stops, walks on left.   -> whip left
  3  orders         he walks in from the right, salutes; the major reaches out.-> whip right
  4  promise        the hand lands on his shoulder; he looks up at the sky.    -> tilt up, date flash
  5  1945 leaflets  the plane drops leaflets; one falls toward him.            -> push in
  6  trick          it lands in his hands; on "trick" he tosses it left.       -> whip left
  7  hills          the group walks left along the ridge.                      -> whip left
  8  village        the villagers look up at the hills, then lower their heads.-> dissolve
  9  rain           one man walks out into the rain, two fade away: alone.     -> whip right, date flash
  10 1974 Suzuki    Suzuki walks right up the trail and waves on his name.     -> whip right
  11 meeting        Suzuki walks in from the left, raises his camera, flash.   -> camera flash
  12 bookshop       Suzuki walks in with the photo; the major looks up.        -> whip right, date flash
  13 the order      the major reads, he salutes, bows his head on "stop".      -> push in
  14 surrender      he holds out his sword; press flashes.                     -> whip right
  15 walk out       he walks right out of the jungle and turns to the light.

Layout for every scene: year tag top-left, hook text 15-29% down on scene 1, captions at 68%, so the action
sits between about 27% and 66% of the height, inside the middle 80% of the width.
"""
import math
import pathlib
import random
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / ".claude" / "skills" / "toon-short" / "scripts"))
from stickdraw import *  # noqa: E402,F403

ART = HERE / "art"
ANIMATED = True


def animated(i):
    return i in SCENES


def lerp(a, b, k):
    return a + (b - a) * k


def faded(cv, alpha, fn):
    """Draw fn() at an opacity (0..1)."""
    if alpha <= 0.01:
        return
    if alpha >= 0.99:
        fn()
        return
    cv.c.saveLayerAlpha(None, int(255 * alpha))
    fn()
    cv.c.restore()


def window(A, a, b, edge=0.2):
    """1 inside [a, b], easing in and out over `edge` seconds."""
    return A.ramp(a - edge, a) * (1 - A.ramp(b, b + edge))


def jungle_back(cv, top, mid, seed=1, y=1150):
    canopy(cv, y - 260, dark(top, 0.1), seed=seed, r=120, hi=light(top, 0.2))
    trunks(cv, [180, 470, 990, 1260], y - 200, y + 300, dark(top, 0.45), w=36)
    canopy(cv, y, mid, seed=seed + 1, r=130, hi=light(mid, 0.25))


def prints(cv, x0, x1, y, step=55, col=(196, 164, 108)):
    """Footprints in the sand from x0 to x1."""
    if x1 <= x0:
        return
    for k, x in enumerate(range(int(x0), int(x1), step)):
        cv.c.drawOval(skia.Rect.MakeXYWH(x, y + (k % 2) * 16, 26, 14), paint(col, 0.8))


# ------------------------------------------------------------------ 1. 1974: still fighting
def s01(cv, A):
    t = A.t
    sky(cv, [(186, 206, 160), (232, 224, 172), (214, 214, 160)], [0, 0.42, 0.6])
    shafts(cv, 1300, -120, [208, 220, 232], 2300, 110, a=0.17 + 0.04 * A.osc(5))
    ridge(cv, 1040, 60, (150, 172, 138), seed=3)
    hut(cv, 330, 1080, 120)
    smoke(cv, 345, 1000, 330, t=t)
    ridge(cv, 1150, 45, (118, 150, 108), seed=4)
    canopy(cv, 1300, (62, 112, 68), seed=5, r=120, hi=(126, 172, 92))
    vines(cv, 5, (40, 86, 50), seed=6, y1=700)
    leaf_fan(cv, -60, 160, 5, 520, 40 + 3 * A.osc(4.2), 70, (42, 96, 54), seed=7)
    leaf_fan(cv, 1500, 120, 5, 520, 140 + 3 * A.osc(4.6, 1), 70, (42, 96, 54), seed=8)
    canopy(cv, 1590, (34, 74, 46), seed=9, r=150, hi=(70, 120, 70))
    look = A.ramp(A.w("make") - 0.15, A.w("stop"))          # "...make you stop": he turns to you
    pose = dict(POSES["kneel_aim"], lean=16 + 1.2 * A.osc(3.3))
    Figure(cv, x=880 + 4 * A.osc(3.3), ground=1650, h=1000, kind="soldier_old", pose=pose, dir=-1, rifle="aim",
           expr="squint" if look < 0.5 else "stern", face=-0.55 + 0.55 * look, tilt=8 - 6 * look + A.osc(2.7),
           blink=look > 0.5 and A.blink(0.3)).draw()
    leaf_fan(cv, 1180, 2250, 6, 900, -105 + 2 * A.osc(5.1), 70, (30, 70, 42), seed=10)
    leaf_fan(cv, -80, 2100, 6, 900, -55 + 2 * A.osc(4.7, 2), 70, (30, 70, 42), seed=11)
    leaf_fan(cv, -80, 1480, 3, 560, -10 + 2 * A.osc(3.9), 40, (38, 84, 50), seed=12)


# ------------------------------------------------------------------ 2. December 1944: Lubang
def s02(cv, A):
    t, dur = A.t, A.dur
    sky(cv, [(108, 176, 228), (176, 216, 240), (214, 236, 244)], [0, 0.3, 0.4])
    sun(cv, 1120, 330, 70, halo=4.5, a=0.45)
    ridge(cv, 990, 150, (86, 148, 112), seed=21, wl=900, x0=560, x1=1500)
    ridge(cv, 1000, 40, (110, 168, 128), seed=22, x0=380, x1=900)
    sea(cv, 1000, 1470, t=t)
    sand(cv, 1460, 2560)
    foam(cv, 1470, t=t)
    palm(cv, 330, 1520, 820, lean=0.18, sway=3 * A.osc(3.7))
    palm(cv, 140, 1760, 1180, lean=0.26, sway=3 * A.osc(4.1, 1))
    boat(cv, 1120, 1510 + 6 * A.osc(2.8), 640, dir=-1)
    foam(cv, 1545, amp=8, seed=23, w=7, t=t + 1)
    if t < 3.4:   # off the boat and up the beach
        x, pose = walker(A, 1130, 700, -0.3, 2.9, 960)
    else:         # stands, then walks on, out to the left
        x, pose = walker(A, 700, 160, dur - 1.1, dur + 0.5, 960)
    prints(cv, x + 60, 1100, 1690)
    face = -0.45 + 0.85 * A.ramp(3.0, 3.6) - 0.45 * A.ramp(4.3, 4.8) - 0.4 * A.ramp(dur - 1.4, dur - 1.0)
    Figure(cv, x=x, ground=1700, h=960, kind="soldier", pose=pose, dir=-1, face=face, rifle="slung", sword=True,
           expr="neutral", blink=A.blink(1.1)).draw()


# ------------------------------------------------------------------ 3. the orders
def s03(cv, A):
    t, dur = A.t, A.dur
    sky(cv, [(126, 112, 76), (96, 84, 58)])
    for x in range(-600, 2100, 240):
        cv.c.drawLine(720, -300, x, 1500, paint((80, 70, 48), 0.7, stroke=10))
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1480, 1440, 2560), lin(0, 1480, 0, 2560, [(92, 78, 54), (62, 52, 38)]))
    cv.c.drawLine(720, -10, 720, 1490, paint((70, 52, 34), 1, stroke=40))
    lamp(cv, 720 + 14 * A.osc(2.6), 470, 40)
    cv.c.drawRect(skia.Rect.MakeLTRB(20, 1300, 400, 1330), paint((110, 80, 52)))
    for x in (60, 360):
        cv.c.drawLine(x, 1330, x, 1560, paint((90, 64, 42), 1, stroke=22))
    cv.c.drawRect(skia.Rect.MakeLTRB(90, 1270, 320, 1300), paint((226, 214, 180)))
    # he walks in from the right, comes to attention, salutes on "never"
    x, pose = walker(A, 1480, 1000, -0.4, 0.55, 930, settle="attention")
    sal = A.ramp(A.w("never") - 0.4, A.w("never") - 0.05) * (1 - A.ramp(dur - 0.9, dur - 0.5))
    pose = blend(pose, "salute", sal)
    on = Figure(cv, x=x, ground=1660, h=930, kind="soldier", pose=pose, dir=-1, expr="stern", sword=True,
                blink=A.blink(0.7))
    on.draw()
    # the major holds the order and gestures; at the end his hand goes for the shoulder (it lands in the next shot)
    sx, sy = on.pt["s2"]
    out = A.ramp(0.1, 0.6)
    k = A.ramp(dur - 0.95, dur + 0.25)
    g = (lerp(lerp(560, 740, out), sx - 70, k), lerp(lerp(1330, 1140, out), sy - 120, k))
    off = Figure(cv, x=430, ground=1660, h=930, kind="officer", pose=dict(POSES["reach"], h1=(0.06, 0.12)), dir=1,
                 expr="stern", grab=g, talk=A.talk(0.05, dur - 0.6), blink=A.blink(2.2)).draw()
    a = off.pt["hand1"]
    paper(cv, a[0] + 45, a[1] - 40, 120, ang=8, lines=3)
    off.hand(a)


# ------------------------------------------------------------------ 4. the promise
def s04(cv, A):
    t, dur = A.t, A.dur
    sky(cv, [(64, 52, 104), (196, 96, 92), (246, 150, 80), (255, 204, 120)], [0, 0.22, 0.38, 0.46])
    sun(cv, 940, 1150, 110, (255, 214, 140), halo=3.5, a=0.5)
    sea(cv, 1160, 2560, top=(214, 120, 86), bottom=(66, 48, 80), waves=False)
    rnd = random.Random(4 + int(t * 6))
    for k in range(70):
        y = rnd.uniform(1170, 1600)
        w = rnd.uniform(30, 160) * (1 - (y - 1170) / 700)
        cv.c.drawLine(940 - w, y, 940 + w, y, paint((255, 210, 150), 0.6, stroke=5))
    ridge(cv, 1160, 30, (90, 60, 90), seed=41, x0=0, x1=520)
    boat(cv, 1130, 1420 + 5 * A.osc(3.1), 460, rgb=(80, 52, 46), dir=-1)
    cv.c.drawPath(path([(150, 2560), (1290, 2560), (840, 1250), (600, 1250)]), lin(0, 1250, 0, 2560, [(120, 74, 56), (150, 96, 64)]))
    for k in range(40):
        tt = (k / 40) ** 1.6
        y = 1250 + tt * 1310
        cv.c.drawLine(600 + (150 - 600) * tt, y, 840 + (1290 - 840) * tt, y, paint((80, 46, 36), 0.7, stroke=2 + 6 * tt))
    for side in (0, 1):
        for k in range(6):
            tt = (k / 6) ** 1.6
            y = 1250 + tt * 1310
            x = (600 + (150 - 600) * tt) if side == 0 else (840 + (1290 - 840) * tt)
            cv.c.drawLine(x, y - 30 - 90 * tt, x, y + 40, paint((70, 40, 30), 1, stroke=8 + 26 * tt))
    up = A.ramp(dur - 0.9, dur - 0.2)                         # he looks up at the sky: the camera follows
    back = A.w("back")
    nod = -6 * max(0.0, math.sin(2 * math.pi * (t - back) / 0.5)) * window(A, back, back + 0.5, 0.1)
    on = Figure(cv, x=900, ground=1700, h=950, kind="soldier", pose="attention", dir=-1, expr="neutral", sword=True,
                look_up=up, tilt=nod + 12 * up, blink=A.blink(0.4))
    on.draw()
    sx, sy = on.pt["s2"]
    land = A.ramp(-0.25, 0.35)
    pat = 12 * max(0.0, math.sin(2 * math.pi * (t - 1.0) / 0.45)) * window(A, 1.0, 1.9, 0.05)
    g = (lerp(sx - 70, sx - 8, land), lerp(sy - 120, sy - 4, land) + pat)
    Figure(cv, x=560, ground=1700, h=950, kind="officer", pose="reach", dir=1, expr="neutral", grab=g,
           talk=A.talk(0.9, 3.1), blink=A.blink(1.9)).draw()


# ------------------------------------------------------------------ 5. August 1945: leaflets
def plane_at(t):
    return 1350 - 170 * t, 380 + 12 * math.sin(t * 2.1)


def s05(cv, A):
    t, dur = A.t, A.dur
    sky(cv, [(96, 160, 222), (186, 220, 240)], [0, 0.55])
    px, py = plane_at(t)
    plane(cv, px, py, 120, dir=-1)
    rnd = random.Random(5)
    for _ in range(80):        # dropped from the plane as it passes, drifting down behind the trees
        r, v, s, ph = rnd.uniform(1.6, 6.2), rnd.uniform(160, 300), rnd.uniform(26, 60), rnd.uniform(0, 6.3)
        x0 = plane_at(r)[0] + rnd.uniform(-60, 60)
        if t >= r:
            y = plane_at(r)[1] + 20 + v * (t - r)
            if y < 1500:
                leaflet(cv, x0 + 40 * math.sin(1.7 * (t - r) + ph), y, s, 40 * math.sin(2.2 * (t - r) + ph))
    canopy(cv, 1260, (74, 124, 72), seed=51, r=120, hi=(130, 180, 100))
    canopy(cv, 1430, (52, 102, 60), seed=52, r=130, hi=(100, 150, 80))
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1560, 1440, 2560), lin(0, 1560, 0, 2560, [(140, 150, 84), (104, 112, 64)]))
    grass(cv, 1560, 2560, (90, 110, 56), n=500, seed=53)
    up = A.ramp(1.8, 2.6)
    for k, (x, g, e, fc, po) in enumerate(((360, 1650, "surprised", -0.2, "stand"), (560, 1630, "up", 0.1, "stand"),
                                          (900, 1640, "surprised", 0.2, "stand"), (1110, 1660, "up", -0.1, "point_up"))):
        pose = blend("stand", po, A.ramp(3.0, 3.4))
        if po == "point_up":
            pose["h2"] = (pose["h2"][0] + 0.03 * A.osc(0.7), pose["h2"][1])
        Figure(cv, x=x, ground=g, h=560, kind="soldier", pose=pose, dir=1 if x < 720 else -1, face=fc, look_up=up,
               tilt=(-14 if x < 720 else 14) * up + 3 * A.osc(2.3 + k * 0.4), expr=e if up > 0.5 else "neutral",
               blink=A.blink(k * 0.9)).draw()
    catch = A.ramp(dur - 1.0, dur + 0.1)
    on = Figure(cv, x=730, ground=1720, h=640, kind="soldier", pose=blend("stand", "hold_paper", catch), dir=1, face=0.0,
                look_up=up * (1 - 0.5 * catch), expr="stern", sword=True, blink=A.blink(2.5)).draw()
    # the one that reaches him: it drifts down into his hands and lands there in the next shot
    r0 = dur - 2.6
    if t >= r0:
        a, b = on.pt["hand1"], on.pt["hand2"]
        hx, hy = plane_at(r0)
        k = A.ramp(r0, dur + 0.3)
        leaflet(cv, lerp(hx, (a[0] + b[0]) / 2, k) + 40 * math.sin(t * 2.4) * (1 - k), lerp(hy + 20, (a[1] + b[1]) / 2 - 30, k),
                80, 25 * math.sin(t * 2.6) * (1 - k))
    for _ in range(10):        # a few close to the camera, kept off the faces
        r, v, s = rnd.uniform(2.6, 6.6), rnd.uniform(520, 760), rnd.uniform(90, 130)
        x0 = rnd.choice([rnd.uniform(60, 400), rnd.uniform(1060, 1380)])
        ph = rnd.uniform(0, 6.3)
        if t >= r:
            y = -100 + v * (t - r)
            if y < 2700:
                leaflet(cv, x0 + 50 * math.sin(1.5 * (t - r) + ph), y, s, 50 * math.sin(2.0 * (t - r) + ph))


# ------------------------------------------------------------------ 6. "it's a trick"
def s06(cv, A):
    t = A.t
    sky(cv, [(70, 120, 74), (40, 82, 52)])
    rnd = random.Random(6)
    for _ in range(26):
        cv.c.drawCircle(rnd.uniform(0, 1440), rnd.uniform(0, 1800), rnd.uniform(80, 220),
                        paint(rnd.choice([(96, 150, 86), (36, 70, 44), (140, 180, 110)]), 0.45, blur=60))
    lean = 7 * A.ramp(0.0, 1.0)
    Figure(cv, x=210, ground=2720, h=1750, kind="soldier", pose=dict(POSES["stand"], lean=lean), dir=1, face=0.3,
           expr="worried", blink=A.blink(0.2)).draw()
    Figure(cv, x=1240, ground=2680, h=1750, kind="soldier", pose=dict(POSES["stand"], lean=lean), dir=-1, face=-0.3,
           expr="surprised", blink=A.blink(1.4)).draw()
    Figure(cv, x=1020, ground=2330, h=1350, kind="soldier", pose=dict(POSES["stand"], lean=lean * 0.6), dir=-1, face=-0.5,
           expr="worried", tilt=8, blink=A.blink(2.6)).draw()
    trick = A.w("trick")
    hold = A.ramp(-0.3, 0.15) * (1 - A.ramp(trick + 0.2, trick + 0.55))
    toss = A.ramp(trick + 0.15, trick + 0.9)
    read = 0.12 * math.sin(t * 9) * window(A, 0.25, trick - 0.2, 0.1)
    on = Figure(cv, x=700, ground=2860, h=2250, kind="soldier", pose=blend("stand", "hold_paper", hold), dir=1,
                face=0.05 + read - 0.65 * toss, expr="suspicious" if t > trick - 0.12 else "neutral",
                blink=A.blink(0.9) and t < trick - 0.3)
    on.draw()
    a, b = on.pt["hand1"], on.pt["hand2"]
    hx, hy = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 2250 * 0.04
    if t < 0.15:      # still falling into his hands
        k = A.ramp(-0.45, 0.15)
        leaflet(cv, lerp(740, hx, k), lerp(-200, hy, k), 360, lerp(25, -8, k))
    elif toss < 0.02:
        leaflet(cv, hx, hy, 360, -8)
        on.hand(a)
        on.hand(b)
    else:             # tossed away to the left: the camera whips after it
        leaflet(cv, hx - 1150 * toss, hy - 600 * toss + 700 * toss * toss, 360 * (1 - 0.3 * toss), -8 - 240 * toss)


# ------------------------------------------------------------------ 7. the hills
def s07(cv, A):
    t = A.t
    sky(cv, [(112, 122, 168), (236, 168, 140), (255, 214, 164)], [0, 0.26, 0.37])
    sun(cv, 760, 930 - 25 * (t + 0.3), 80, (255, 236, 190), halo=5, a=0.5)
    ridge(cv, 930, 70, (150, 136, 160), seed=71)
    ridge(cv, 1010, 50, (128, 128, 146), seed=72)
    terraces(cv, 1080, 1560, [(150, 176, 110), (128, 164, 96), (150, 180, 104), (116, 152, 86), (140, 170, 96), (108, 144, 80)])
    for x, y, s in ((860, 1250, 80), (980, 1270, 90), (760, 1300, 70), (1080, 1310, 70)):
        hut(cv, x, y, s, wall=(186, 150, 100), roof=(150, 116, 66))
    band(cv, 1060 + 12 * A.osc(5), 1260, (255, 236, 226), a=0.55)
    band(cv, 1330, 1500 + 12 * A.osc(6, 1), (255, 240, 230), a=0.45)
    for k in range(5):         # mist drifting across the valley
        x = (k * 330 + 60 * (t + 2)) % 1800 - 200
        cv.c.drawOval(skia.Rect.MakeXYWH(x, 1180 + k * 60, 420, 70), paint((255, 244, 236), 0.25, blur=30))
    ridge(cv, 1660, 30, (30, 48, 36), seed=73)
    canopy(cv, 1560, (30, 54, 38), seed=74, r=120, x0=-100, x1=260)
    canopy(cv, 1540, (30, 54, 38), seed=75, r=120, x0=1220, x1=1560)
    down = A.ramp(A.w("raids") - 0.3, A.w("raids") + 0.2)
    h, sp = 700, 150
    for k, x0 in enumerate((820, 1020, 1220, 1420)):
        d = sp * (t + 0.4)
        pose = walk_pose(d / (4 * 0.12 * h) + k * 0.27)
        Figure(cv, x=x0 - d, ground=1690 + (k % 2) * 8, h=h, kind="soldier", pose=pose, dir=-1, face=-0.55 + 0.3 * down,
               look_up=-0.6 * down, expr="stern", rifle="slung" if k % 2 == 0 else None, blink=A.blink(k * 0.8)).draw()
    leaf_fan(cv, -60, 2300, 5, 800, -60 + 2 * A.osc(4.4), 60, (24, 44, 32), seed=76)
    leaf_fan(cv, 1500, 2300, 5, 800, -120 + 2 * A.osc(4.9, 1), 60, (24, 44, 32), seed=77)


# ------------------------------------------------------------------ 8. the village
def s08(cv, A):
    t = A.t
    sky(cv, [(14, 16, 38), (40, 34, 66), (70, 46, 70)], [0, 0.35, 0.5])
    stars(cv, 140, 1000, t=t)
    moon(cv, 1040, 520, 120)
    ridge(cv, 1000, 130, (22, 26, 34), seed=81, wl=1100)
    ridge(cv, 1240, 50, (30, 32, 44), seed=82)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1480, 1440, 2560), lin(0, 1480, 0, 2560, [(44, 40, 52), (28, 26, 34)]))
    hut(cv, 190, 1500, 330, wall=(96, 80, 64), roof=(76, 64, 48), lit=True)
    hut(cv, 1260, 1470, 300, wall=(96, 80, 64), roof=(76, 64, 48), lit=True)
    sad = A.ramp(A.w("killed") - 0.1, A.w("killed") + 0.5)
    people = [(420, 1700, (170, 70, 60), "lantern", 0.4), (575, 1660, (70, 110, 140), "stand", 0.6), (730, 1690, (200, 170, 90), "stand", 0.8),
              (880, 1665, (110, 80, 120), "lantern", 0.6), (1030, 1705, (90, 130, 90), "stand", 0.5)]
    for k, (x, g, col, pose, fc) in enumerate(people):
        po = dict(POSES[pose])
        if pose == "lantern":
            po["h2"] = (po["h2"][0] + 0.015 * A.osc(1.6, k), po["h2"][1])
        Figure(cv, x=x + 4 * A.osc(3.0 + k * 0.3, k), ground=g, h=600, kind="villager", pose=po, dir=1, face=fc * (1 - 0.6 * sad),
               look_up=0.8 * (1 - sad) - 0.3 * sad, expr="sad" if sad > 0.5 else "worried", torso=col,
               hold="lantern" if pose == "lantern" else None, tilt=-10 * (1 - sad) + 6 * sad, blink=A.blink(k * 0.7)).draw()
    Figure(cv, x=650, ground=1720, h=420, kind="villager", pose="stand", dir=1, face=0.6 * (1 - sad), look_up=0.8 * (1 - sad),
           expr="worried", torso=(220, 120, 60), tilt=-10 * (1 - sad), blink=A.blink(3.1)).draw()


# ------------------------------------------------------------------ 9. the rain: alone
def s09(cv, A):
    t = A.t
    sky(cv, [(12, 20, 26), (22, 34, 34)])
    canopy(cv, 820, (18, 32, 28), seed=91, r=140)
    canopy(cv, 1150, (24, 40, 32), seed=92, r=130)
    rain(cv, 1100, (150, 170, 190), a=0.3, seed=93, t=t)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1560, 1440, 2560), lin(0, 1560, 0, 2560, [(36, 40, 34), (22, 24, 22)]))
    for k in range(8):
        y = 1800 + k * 90
        cv.c.drawOval(skia.Rect.MakeXYWH(100 + (k * 377) % 1100, y, 220, 26), paint((120, 120, 110), 0.14 + 0.06 * math.sin(t * 7 + k)))
    for x, top in ((260, 1040), (1180, 1140)):
        cv.c.drawLine(x, top, x, 1700, paint((60, 44, 30), 1, stroke=26))
    cv.c.drawPath(path([(160, 1000), (1300, 1120), (1300, 1180), (160, 1070)]), paint((70, 84, 50)))
    for k in range(26):
        tt = k / 25
        leaf(cv, 160 + tt * 1140, 1030 + tt * 120, 170, 100 - tt * 10, (64 + 20 * (k % 2), 82, 48), wid=0.22, vein=False)
    for k in range(6):         # drips off the roof edge
        x = 200 + k * 200
        y = 1100 + x * 0.1 + ((t * 900 + k * 170) % 600)
        cv.c.drawLine(x, y, x, y + 30, paint((180, 200, 220), 0.5, stroke=4))
    fire(cv, 960, 1700, 105, t=t)
    h = 900
    # "One man walks away": he walks out into the rain on the right
    x, pose = walker(A, 1150, 1700, A.w("walks") - 0.2, A.w("away") + 1.4, h)
    faded(cv, 1 - 0.7 * A.ramp(A.w("walks"), A.w("away") + 1.4), lambda: Figure(
        cv, x=x, ground=1690, h=h, kind="soldier_old", pose=pose, dir=1, expr="neutral", torso=(176, 166, 128),
        blink=A.blink(1.2)).draw())
    # "Two are shot dead": two of them fade away (nothing violent is shown)
    gone = A.ramp(A.w("shot") - 0.1, A.w("dead") + 0.5)
    faded(cv, 1 - gone, lambda: Figure(cv, x=300, ground=1690, h=h, kind="soldier_old", pose="stand", dir=1, expr="sad",
                                       torso=(184, 170, 132), blink=A.blink(0.5)).draw())
    alone = A.ramp(A.w("alone") - 0.5, A.w("alone"))
    f = Figure(cv, x=560, ground=1700, h=h, kind="soldier_old", pose=dict(POSES["sit"], lean=-6 + A.osc(3.5)), dir=1,
               rifle="knees", expr="sad", look_up=-0.5 * alone, tilt=12 * alone, blink=A.blink(0.9))
    hx, hy = f.pt["hip"]
    cv.c.drawRoundRect(skia.Rect.MakeLTRB(hx - 200, hy + 10, hx + 330, 1705), 30, 30, paint((84, 60, 40)))
    cv.c.drawRoundRect(skia.Rect.MakeLTRB(hx - 200, hy + 10, hx + 330, 1705), 30, 30, paint(INK, 1, stroke=9))
    cv.c.drawOval(skia.Rect.MakeLTRB(hx - 225, hy + 10, hx - 160, 1705), paint((150, 112, 74)))
    faded(cv, 1 - gone, lambda: Figure(cv, x=hx + 230, ground=1700, h=h, kind="soldier_old", pose="sit", dir=1, expr="sad",
                                       torso=(170, 160, 120), face=-0.3, blink=A.blink(2.0)).draw())
    f.draw()
    rain(cv, 220, (170, 190, 210), a=0.35, seed=94, L=(90, 180), t=t, speed=2600)


# ------------------------------------------------------------------ 10. February 1974: Suzuki
def trail_y(x):
    return 1740 - (x + 100) * (275 / 1640)


def s10(cv, A):
    t, dur = A.t, A.dur
    sky(cv, [(214, 236, 206), (170, 210, 170)])
    shafts(cv, 300, -100, [150, 160, 170], 2300, 120, a=0.16 + 0.04 * A.osc(4))
    jungle_back(cv, (70, 132, 78), (60, 118, 70), seed=101, y=1230)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1440, 1440, 2560), paint((70, 120, 66)))
    cv.c.drawPath(path([(-100, 1640), (1540, 1400), (1540, 1530), (-100, 1840)]), lin(0, 1400, 0, 1840, [(196, 168, 120), (170, 138, 92)]))
    grass(cv, 1760, 2560, (54, 104, 58), n=380, seed=102)
    for x, y in ((180, 1540), (1240, 1660), (320, 1980)):
        for k in range(5):
            cv.c.drawCircle(x + k * 26 - 50, y - (k % 2) * 20, 16, paint((226, 80, 96)))
    branch(cv, 980, 640, 1460, 600)
    parrot(cv, 1140, 545 + 5 * A.osc(1.3), 96, dir=-1)
    parrot(cv, 1320, 545 + 5 * A.osc(1.6, 1), 84, body=(40, 160, 80), wing=(230, 190, 60), dir=-1)
    parrot(cv, 100 + 260 * (t + 0.3), 420 + 30 * math.sin(t * 2), 80, dir=1, flap=45 * math.sin(t * 22))
    x, pose = walker(A, 240, 1500, -0.4, dur + 0.6, 1000, stride=0.11)
    h = 1000 - 120 * (x - 240) / 1260
    wave = window(A, A.w("suzuki") - 0.3, A.w("suzuki") + 1.0, 0.25)
    if wave > 0:
        pose = dict(pose)
        pose["h2"] = (lerp(pose["h2"][0], 0.13 + 0.05 * math.sin(t * 12), wave), lerp(pose["h2"][1], -0.25, wave))
        pose["b2"] = 1
    Figure(cv, x=x, ground=trail_y(x), h=h, kind="traveller", pose=pose, dir=1, face=0.55 - 0.45 * wave,
           expr="happy", hold="camera_strap", blink=A.blink(0.6)).draw()


# ------------------------------------------------------------------ 11. he finds you
def s11(cv, A):
    t, dur = A.t, A.dur
    sky(cv, [(232, 196, 140), (190, 170, 120)])
    jungle_back(cv, (66, 104, 64), (52, 88, 56), seed=111, y=1200)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1500, 1440, 2560), lin(0, 1500, 0, 2560, [(132, 122, 78), (96, 88, 56)]))
    grass(cv, 1500, 2560, (80, 96, 52), n=300, seed=112)
    fire(cv, 735, 1650, 80, t=t)
    x, pose = walker(A, -120, 420, -0.45, 0.75, 930, stride=0.11)
    cam = A.ramp(1.0, 1.4)
    su = Figure(cv, x=x, ground=1660, h=930, kind="traveller", pose=blend(pose, "camera_up", cam), dir=1, expr="happy",
                hold="camera" if cam > 0.5 else "camera_strap", blink=A.blink(1.3))
    su.draw()
    sh = window(A, A.w("won't") - 0.1, A.w("commander") + 0.5, 0.15)
    Figure(cv, x=1000, ground=1660, h=930, kind="soldier_old", pose="hold_upright", dir=-1, rifle="upright", expr="stern",
           tilt=10 * math.sin(2 * math.pi * 2.6 * t) * sh, shake=sh > 0.4, blink=A.blink(0.4)).draw()
    if cam > 0.5:      # the shutter: its flash becomes the cut
        a, b = su.pt["hand1"], su.pt["hand2"]
        flash(cv, (a[0] + b[0]) / 2 + 30, (a[1] + b[1]) / 2 - 50, 60, A.ramp(dur - 0.35, dur - 0.1))


# ------------------------------------------------------------------ 12. the bookshop
def s12(cv, A):
    t, dur = A.t, A.dur
    sky(cv, [(176, 138, 94), (150, 112, 74)])
    for k in range(5):
        y = 420 + k * 230
        cv.c.drawRect(skia.Rect.MakeLTRB(450, y, 1440, y + 22), paint((110, 74, 46)))
        books(cv, 470, y, 1430, 200, seed=120 + k)
    cv.c.drawLine(450, 300, 450, 1700, paint((100, 66, 40), 1, stroke=40))
    cv.c.drawRect(skia.Rect.MakeLTRB(40, 480, 410, 1700), lin(0, 480, 0, 1700, [(255, 250, 230), (214, 232, 236)]))
    cv.c.drawRect(skia.Rect.MakeLTRB(40, 480, 410, 1700), paint((96, 62, 38), 1, stroke=30))
    glow(cv, 225, 1100, 520, (255, 246, 220), 0.35)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1700, 1440, 2560), lin(0, 1700, 0, 2560, [(118, 84, 58), (86, 60, 42)]))
    lamp(cv, 920 + 10 * A.osc(3.0), 300, 34)
    up = A.ramp(0.45, 0.85)
    grab = A.ramp(dur - 0.8, dur - 0.1)
    ta = Figure(cv, x=1000, ground=1700, h=940, kind="suit", pose=blend("hands_counter", "read", grab), dir=-1,
                expr="surprised" if up > 0.5 else "neutral", look_up=-0.7 * (1 - up), tilt=12 * (1 - up),
                hold="paper" if grab > 0.6 else None, blink=A.blink(1.0))
    ta.draw()
    cv.c.drawRect(skia.Rect.MakeLTRB(520, 1390, 1420, 1430), paint((150, 104, 62)))
    cv.c.drawRect(skia.Rect.MakeLTRB(540, 1430, 1400, 1780), lin(0, 1430, 0, 1780, [(132, 88, 52), (104, 68, 42)]))
    for x in (680, 970, 1260):
        cv.c.drawRect(skia.Rect.MakeLTRB(x - 110, 1480, x + 110, 1720), paint((96, 62, 38), 1, stroke=8))
    book_stack(cv, 640, 1392, 150, 5, seed=121)
    book_stack(cv, 1300, 1392, 170, 4, seed=122)
    if grab <= 0.6:
        paper(cv, 1110, 1372, 70, ang=80, lines=3)
    cv.c.drawPath(path([(900, 1392), (990, 1370), (1080, 1392)]), paint((244, 238, 222)))
    x, pose = walker(A, 120, 400, -0.35, 0.9, 900, stride=0.1)
    pose = dict(pose, h2=POSES["hold_photo"]["h2"], b2=1)
    Figure(cv, x=x, ground=1700, h=900, kind="traveller", pose=pose, dir=1, expr="happy", hold="photo", blink=A.blink(2.1)).draw()


# ------------------------------------------------------------------ 13. the order to stop
def s13(cv, A):
    t, dur = A.t, A.dur
    sky(cv, [(210, 230, 190), (160, 196, 150)])
    shafts(cv, 720, -150, [170, 180, 190], 2300, 140, a=0.16 + 0.04 * A.osc(4.5))
    jungle_back(cv, (60, 118, 70), (50, 102, 62), seed=131, y=1200)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1480, 1440, 2560), lin(0, 1480, 0, 2560, [(120, 136, 76), (90, 104, 58)]))
    grass(cv, 1480, 2560, (76, 100, 50), n=320, seed=132)
    shoot = A.ramp(2.5, 2.8)
    su = Figure(cv, x=215, ground=1460, h=540, kind="traveller", pose=blend("stand", "camera_up", shoot), dir=1, face=0.5,
                expr="neutral", hold="camera" if shoot > 0.5 else "camera_strap", blink=A.blink(0.3))
    su.draw()
    if shoot > 0.5 and t > 2.95:
        a, b = su.pt["hand1"], su.pt["hand2"]
        flash(cv, (a[0] + b[0]) / 2 + 20, (a[1] + b[1]) / 2 - 30, 40, 1 - A.ramp(3.0, 3.3))
    stop = A.w("stop")
    sal = A.ramp(1.7, 2.1)
    end = A.ramp(dur - 0.5, dur + 0.2)          # lowers the salute and holds his hands out: the sword is next
    pose = blend(blend("attention", "salute", sal), "hold_out", end)
    bow = A.ramp(stop, stop + 0.35) * (1 - 0.5 * end)
    Figure(cv, x=430, ground=1680, h=930, kind="soldier_old", pose=pose, dir=1, expr="stern", tilt=10 * bow, look_up=-0.4 * bow,
           blink=(stop <= t <= stop + 0.6) or A.blink(0.8), sword=True).draw()
    Figure(cv, x=950, ground=1680, h=930, kind="suit", pose=blend("hands_counter", "read", A.ramp(-0.3, 0.3)), dir=-1,
           expr="neutral", hold="paper", talk=A.talk(2.3, 3.9), tilt=2 * A.osc(1.7), blink=A.blink(1.6)).draw()


# ------------------------------------------------------------------ 14. the surrender
def s14(cv, A):
    t, dur = A.t, A.dur
    sky(cv, [(236, 228, 208), (220, 210, 188)])
    for x in (170, 900):
        cv.c.drawRect(skia.Rect.MakeLTRB(x, 330, x + 370, 1050), lin(0, 330, 0, 1050, [(200, 228, 246), (240, 248, 250)]))
        cv.c.drawRect(skia.Rect.MakeLTRB(x, 330, x + 370, 1050), paint((150, 130, 104), 1, stroke=22))
        cv.c.drawLine(x + 185, 330, x + 185, 1050, paint((150, 130, 104), 1, stroke=14))
        cv.c.drawLine(x, 690, x + 370, 690, paint((150, 130, 104), 1, stroke=14))
        glow(cv, x + 185, 700, 520, (255, 255, 240), 0.35)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1500, 1440, 2560), lin(0, 1500, 0, 2560, [(186, 164, 130), (150, 128, 98)]))
    nod = 4 * math.sin(2 * math.pi * (t - 1.0) / 0.6) * window(A, 1.0, 1.6, 0.1)
    Figure(cv, x=270, ground=1720, h=900, kind="official", pose="attention", dir=1, face=0.6, expr="neutral", tilt=nod,
           blink=A.blink(0.6)).draw()
    Figure(cv, x=1170, ground=1720, h=900, kind="official", pose="attention", dir=-1, face=-0.6, expr="neutral",
           torso=(60, 70, 96), legs=(52, 60, 84), tilt=-nod, blink=A.blink(1.8)).draw()
    offer = A.ramp(A.w("sword") - 0.3, A.w("sword") + 0.1) * (1 - 0.5 * A.ramp(dur - 0.8, dur))
    pose = dict(POSES["hold_out"])
    pose["h1"] = (pose["h1"][0] + 0.02 * offer, pose["h1"][1] - 0.04 * offer)
    pose["h2"] = (pose["h2"][0] + 0.02 * offer, pose["h2"][1] - 0.04 * offer)
    glance = window(A, A.w("rifle") - 0.1, A.w("rounds") - 0.2, 0.2)
    turn = A.ramp(dur - 0.6, dur)
    Figure(cv, x=720, ground=1720, h=960, kind="soldier_old", pose=pose, dir=1, face=0.3 * glance + 0.6 * turn,
           look_up=-0.5 * glance, sword="held", expr="neutral", blink=A.blink(1.2)).draw()
    cv.c.drawRect(skia.Rect.MakeLTRB(110, 1450, 1330, 1490), paint((246, 242, 232)))
    cv.c.drawRect(skia.Rect.MakeLTRB(130, 1490, 1310, 1800), lin(0, 1490, 0, 1800, [(240, 236, 226), (214, 208, 196)]))
    for x in range(180, 1300, 110):
        cv.c.drawLine(x, 1500, x, 1790, paint((200, 194, 180), 0.8, stroke=4))
    rifle(cv, (240, 1440), (1040, 1430), 1250, sling=True)
    for x in (1110, 1250):
        ammo_box(cv, x, 1452, 130)
    ammo_box(cv, 1180, 1380, 120)
    for tf, fx, fy in ((1.2, 40, 520), (2.5, 1400, 420), (3.4, 60, 900)):   # press cameras off to the sides
        if t >= tf:
            flash(cv, fx, fy, 110, math.exp(-(t - tf) / 0.12))


# ------------------------------------------------------------------ 15. the walk out
def s15(cv, A):
    t = A.t
    sky(cv, [(255, 244, 214), (250, 232, 190)], y1=1250)
    sun(cv, 1280, 760, 90, (255, 250, 228), halo=6, a=0.6)
    sea(cv, 1250, 1500, top=(150, 210, 230), bottom=(110, 190, 220), t=t)
    sand(cv, 1490, 2560, top=(246, 226, 178), bottom=(226, 200, 148))
    foam(cv, 1500, t=t)
    shafts(cv, 1500, 700, [262, 272, 282], 1700, 160, a=0.2 + 0.05 * A.osc(4))
    x, pose = walker(A, 230, 960, -0.45, A.w("years") - 0.1, 950)
    prints(cv, 380, x - 40, 1700, step=52, col=(196, 170, 120))
    cv.c.drawOval(skia.Rect.MakeXYWH(x - 150, 1690, 360, 50), paint((150, 130, 90), 0.35, blur=12))
    turn = A.ramp(A.w("fought") - 0.3, A.w("years"))
    walker_fig = Figure(cv, x=x, ground=1700, h=950, kind="soldier_old", pose=pose, dir=1, face=-0.75 + 1.3 * turn,
                        look_up=0.25 * turn, expr="sad" if turn < 0.5 else "neutral", blink=A.blink(0.5))
    if x < 420:        # still in the trees: the jungle edge is in front of him
        walker_fig.draw()
    rnd = random.Random(150)
    cv.c.drawRect(skia.Rect.MakeLTRB(-10, -10, 300, 2560), paint((22, 46, 32)))
    for y in range(-100, 2700, 90):
        r = rnd.uniform(90, 170)
        cv.c.drawCircle(300 + rnd.uniform(-40, 70), y, r, paint((22, 46, 32)))
        cv.c.drawCircle(300 + rnd.uniform(-60, 40) - r * 0.2, y - r * 0.3, r * 0.5, paint((40, 74, 48), 0.6))
    leaf_fan(cv, 300, 600, 6, 420, 10 + 3 * A.osc(4.4), 80, (30, 60, 40), seed=153)
    leaf_fan(cv, 320, 1300, 6, 460, -5 + 3 * A.osc(5.0, 1), 90, (28, 58, 38), seed=154)
    leaf_fan(cv, 280, 1900, 6, 420, 5 + 3 * A.osc(4.7, 2), 90, (26, 52, 36), seed=155)
    trunks(cv, [120, 260], 0, 2560, (16, 30, 22), w=60)
    if x >= 420:       # out on the open beach
        walker_fig.draw()


SCENES = {i: globals()[f"s{i:02d}"] for i in range(1, 16)}
TINT = {1: ((240, 236, 200), 0.1), 3: ((255, 200, 140), 0.16), 4: ((255, 170, 110), 0.2), 8: ((150, 160, 220), 0.18),
        9: ((160, 190, 220), 0.12), 12: ((255, 210, 160), 0.1)}


def draw(i, A=None, scale=1.0):
    """Scene i at animation time A, as a uint8 RGB array (1440x2560 at scale 1)."""
    cv = Canvas(scale=scale)
    SCENES[i](cv, A or Anim())
    tint, amt = TINT.get(i, (None, 0.0))
    return cv.finish(tint, amt, paper=5.0, seed=7)


if __name__ == "__main__":
    from PIL import Image
    want = [int(a) for a in sys.argv[1:]] or list(SCENES)
    ART.mkdir(exist_ok=True)
    for i in want:
        Image.fromarray(draw(i)).save(ART / f"{i:02d}.png", optimize=True)
        print(f"art/{i:02d}.png")
