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

ART = HERE / "art"
ANIMATED = True
FONT = HERE / "fonts" / "cond.ttf"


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


# ------------------------------------------------------------------ 1. hook
def s01(cv, A, dusk=False, hit="भागने"):
    t = A.t
    sky(cv, SKY_DUSK if dusk else SKY_DAY, [0, 0.45, 0.6])
    sun(cv, 1150, 760 if dusk else 420, 80, (255, 220, 160) if dusk else (255, 246, 220), halo=5, a=0.5)
    hills(cv, 1180, seed=2, near=(150, 110, 84) if dusk else (176, 140, 98), far=(170, 120, 100) if dusk else (196, 170, 136))
    crowd(cv, -40, 760, 1090, 150, 46, rgb=(70, 46, 40) if dusk else (92, 66, 52), seed=11, t=t, slope=0.12)
    crowd(cv, -40, 520, 1200, 90, 60, rgb=(60, 40, 36) if dusk else (84, 58, 46), seed=12, t=t + 1, slope=0.05)
    dust(cv, t, rgb=(246, 200, 150) if dusk else (230, 210, 170))
    wall_top(cv, 1760, rgb=(170, 130, 100) if dusk else (190, 160, 118))
    th = A.w(hit)
    plant = A.ramp(th - 0.25, th)
    shake = window(A, th + 0.1, th + 1.3, 0.15) * math.sin((t - th) * 16)
    pose = blend("hold_upright", dict(POSES["hold_upright"], h2=(0.13, 0.06)), plant)
    ishar(cv, A, 860, 1760 - 30 * (1 - plant) * (t < th) * A.ramp(th - 0.5, th - 0.25), 930, pose=pose, dir=-1,
          rifle="upright", face=-0.55 + 0.35 * shake + 0.4 * A.ramp(th + 1.4, th + 2.0),
          expr="stern", blink=A.blink(0.4))


# ------------------------------------------------------------------ 2. Ishar Singh
def s02(cv, A):
    t = A.t
    sky(cv, SKY_DAY, [0, 0.4, 0.55])
    hills(cv, 1300, seed=21)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1690, 1440, 2560), lin(0, 1690, 0, 2560, [(206, 176, 130), (170, 138, 100)]))
    pole = (1120, 1700)
    cv.c.drawLine(pole[0], pole[1], pole[0], 820, paint((90, 70, 50), 1, stroke=14))
    wave = A.osc(1.3)
    fl = path([(pole[0], 830), (pole[0] + 220, 860 + 20 * wave), (pole[0] + 230, 960 + 10 * wave), (pole[0], 980)])
    cv.c.drawPath(fl, paint((200, 60, 50)))
    cv.c.drawPath(fl, paint(INK, 1, stroke=6))
    dust(cv, t, n=30)
    th = A.w("ईशर")
    x, pose = walker(A, -200, 640, -0.4, th - 0.5, 960)
    sal = A.ramp(th - 0.3, th + 0.05) * (1 - A.ramp(A.dur - 0.8, A.dur - 0.4))
    pose = blend(pose, "salute", sal)
    ishar(cv, A, x, 1720, 960, pose=pose, dir=1, face=0.55 - 0.45 * A.ramp(th - 0.4, th), rifle="slung",
          expr="stern", blink=A.blink(1.1))


# ------------------------------------------------------------------ 3. the post between two forts
def s03(cv, A):
    t = A.t
    sky(cv, SKY_DAY, [0, 0.45, 0.6])
    ridge(cv, 1250, 220, (190, 160, 124), seed=31, wl=1300)
    ridge(cv, 1420, 90, (172, 138, 100), seed=32, wl=800)
    fort(cv, 170, 1150, 300, 120, tower=90, seed=33)
    fort(cv, 1290, 1130, 300, 120, tower=90, seed=34)
    th = A.w("सारागढ़ी")
    lit = A.ramp(th - 0.1, th + 0.4)
    glow(cv, 720, 1240, 380, (255, 236, 170), 0.55 * lit)
    fort(cv, 720, 1330, 260, 120, tower=170, seed=35)
    for x0, x1 in ((320, 600), (850, 1140)):   # the signal line, passing through the post
        for k in range(10):
            u = ((k / 10) + t * 0.5) % 1
            x = lerp(x0, x1, u)
            cv.c.drawCircle(x, lerp(1100, 1130, u) if x0 < 700 else lerp(1110, 1080, u), 7, paint((255, 250, 220), 0.8))
    dust(cv, t, n=25, a=0.25)


# ------------------------------------------------------------------ 4. thousands come down the hills
def s04(cv, A):
    t, dur = A.t, A.dur
    rise = A.ramp(-0.5, A.w("हज़ारों"))
    sky(cv, [mix((90, 90, 130), (150, 190, 222), rise), mix((200, 130, 100), (230, 220, 200), rise), (246, 210, 160)], [0, 0.5, 0.65])
    sun(cv, 1200, 1050 - 300 * rise, 90, (255, 230, 180), halo=6, a=0.6)
    ridge(cv, 900, 260, (168, 132, 100), seed=41, wl=1100)
    ridge(cv, 1250, 160, (182, 146, 106), seed=42, wl=900)
    k = A.ramp(0.0, dur + 0.5)
    for j, (n, hgt, sd) in enumerate(((140, 40, 1), (110, 55, 2), (80, 72, 3))):
        dx, dy = 520 * k * (1 + j * 0.3), 300 * k * (1 + j * 0.2)
        crowd(cv, -500 + dx - j * 120, 260 + dx, 820 + j * 160 + dy, n, hgt, rgb=(84 - j * 10, 58, 46), seed=40 + sd, t=t + j, slope=0.3)
    fort(cv, 1280, 1700, 260, 140, tower=150, seed=43)
    dust(cv, t, n=90, a=0.4, wind=260)


# ------------------------------------------------------------------ 5. alone
def s05(cv, A):
    t = A.t
    sky(cv, SKY_DAY, [0, 0.45, 0.6])
    ridge(cv, 1120, 120, (196, 170, 136), seed=51, wl=900)
    fort(cv, 1290, 1080, 200, 80, tower=60, seed=52)
    cut = A.ramp(A.w("नहीं") - 0.2, A.w("सकती"))
    for k in range(9):   # the line to the fort, going dark
        x = lerp(820, 1200, k / 9)
        cv.c.drawCircle(x, lerp(1180, 1060, k / 9), 8, paint((255, 250, 220), 0.85 * (1 - cut) * (0.6 + 0.4 * math.sin(t * 6 + k))))
    wall_top(cv, 1700)
    th = A.w("अकेले")
    turn = A.ramp(th - 0.5, th)
    Figure(cv, x=640, ground=1700, h=940, kind="sikh", pose="hold_upright", dir=1, rifle="upright",
           face=0.6 - 0.6 * turn, look_up=0.1 * (1 - turn), expr="neutral" if turn < 0.5 else "stern", blink=A.blink(0.8)).draw()


# ------------------------------------------------------------------ 6. the answer: no
def s06(cv, A):
    t = A.t
    sky(cv, [(206, 190, 160), (236, 214, 170)])
    ridge(cv, 1500, 120, (190, 160, 124), seed=61)
    th = A.w("नहीं")
    flag_in = A.ramp(0.2, 1.4) * (1 - A.ramp(th + 0.6, th + 1.4))
    fx = lerp(-260, 220, flag_in)
    cv.c.drawLine(fx - 120, 1650, fx + 40, 860, paint((110, 84, 56), 1, stroke=16))
    w = A.osc(0.9)
    fl = path([(fx + 40, 870), (fx + 250, 900 + 25 * w), (fx + 240, 1010 + 15 * w), (fx + 20, 990)])
    cv.c.drawPath(fl, paint((246, 244, 236)))
    cv.c.drawPath(fl, paint(INK, 1, stroke=6))
    shake = window(A, th - 0.05, th + 1.1, 0.12) * math.sin((t - th) * 15)
    Figure(cv, x=900, ground=2550, h=1700, kind="sikh", pose="attention", dir=-1, face=-0.3 + 0.45 * shake,
           expr="stern" if t > th - 0.6 else "neutral", talk=A.talk(A.w("तुम्हारा"), th + 0.3), blink=A.blink(0.6)).draw()


# ------------------------------------------------------------------ 7. the heliograph
def tower_roof(cv, y):
    cv.c.drawRect(skia.Rect.MakeLTRB(-20, y, 1460, 2600), lin(0, y, 0, 2600, [(196, 166, 124), (150, 120, 88)]))
    fort(cv, 720, y + 40, 1700, 60, door=False, seed=71, rgb=(190, 160, 118))


def gurmukh(cv, x, ground, pose, **kw):
    return Figure(cv, x=x, ground=ground, h=920, kind="sikh_signal", pose=pose, **kw).draw()


def s07(cv, A):
    t = A.t
    sky(cv, SKY_DAY, [0, 0.5, 0.65])
    ridge(cv, 1300, 100, (196, 170, 136), seed=72)
    fort(cv, 1320, 1270, 180, 70, tower=55, seed=73)
    tower_roof(cv, 1700)
    th = A.w("चमक")
    on = A.ramp(th - 0.3, th) * (0.5 + 0.5 * (math.sin(t * 9) > -0.3)) * (A.t > 0.6)
    gurmukh(cv, 560, 1700, dict(POSES["reach"], h2=(0.30, -0.10)), dir=1, face=0.6, expr="neutral", blink=A.blink(0.2))
    heliograph(cv, 1010, 1700, 300, glint=on * 0.7, dir=1)
    if on > 0.05:
        cv.c.drawLine(1030, 1335, 1320, 1180, paint((255, 252, 220), 0.6 * on, stroke=14, blur=8))


# ------------------------------------------------------------------ 8. hours: the sun crosses
def s08(cv, A):
    t, dur = A.t, A.dur
    k = A.ramp(-0.3, dur + 0.3)
    sky(cv, [mix((150, 190, 222), (120, 110, 150), k), mix((214, 222, 214), (230, 160, 110), k), (236, 220, 180)], [0, 0.5, 0.62])
    a = math.radians(200 + 140 * k)
    sun(cv, 720 + 640 * math.cos(a), 1250 + 700 * math.sin(a), 70, (255, 240, 200), halo=5, a=0.5)
    ridge(cv, 1350, 120, (180, 146, 108), seed=81)
    fort(cv, 720, 1560, 900, 260, tower=240, seed=82)
    xs = [x for x in range(300, 1160, 52) if not 800 < x < 1140][:21]
    xs += [820 + 50 * j for j in range(21 - len(xs))]
    for i, x in enumerate(xs):   # 21 on the wall
        ground = 1300 if x < 800 else 1060
        Figure(cv, x=x, ground=ground, h=150, kind="sikh", pose="hold_upright", dir=-1, rifle="upright",
               face=-0.6 + 0.25 * math.sin(t * 0.8 + i)).draw()
    dust(cv, t, n=30, a=0.25)


# ------------------------------------------------------------------ 9. the rifle
def s09(cv, A):
    t, dur = A.t, A.dur
    sky(cv, [(214, 170, 120), (236, 200, 150)])
    ridge(cv, 1300, 100, (186, 150, 112), seed=91)
    tower_roof(cv, 1700)
    th = A.w("राइफ़ल")
    flashing = 1 - A.ramp(A.w("सिग्नल") - 0.2, A.w("सिग्नल") + 0.2)
    heliograph(cv, 1100, 1700, 300, glint=flashing * (math.sin(t * 9) > 0.2), dir=1)
    rifle_up = A.ramp(th - 0.2, th + 0.2)
    if rifle_up < 0.5:
        rifle(cv, (330, 1700), (420, 1080), 1000, sling=True)   # leaning on the parapet
    x, pose = walker(A, 900, 420, A.w("सिग्नल") - 0.1, th - 0.25, 920, settle="hold_upright")
    talking = A.talk(0.1, A.w("माँगता") + 0.3)
    gurmukh(cv, x, 1700, pose, dir=-1 if t > A.w("सिग्नल") - 0.2 else 1, rifle="upright" if rifle_up >= 0.5 else None,
            face=(0.0 if t < A.w("सिग्नल") - 0.2 else -0.55) + 0.5 * A.ramp(th + 0.2, th + 0.8), talk=talking,
            expr="stern", blink=A.blink(0.9))


# ------------------------------------------------------------------ 10. the fall
def s10(cv, A):
    t = A.t
    sky(cv, [(36, 34, 66), (120, 70, 80), (210, 120, 80)], [0, 0.5, 0.65])
    th = A.w("पीछे")
    t0 = 0.6
    for i in range(21):   # the stars come out
        rnd = random.Random(100 + i)
        tf = lerp(t0, th, i / 20)
        a = A.ramp(tf, tf + 0.3)
        if a > 0:
            x, y = rnd.uniform(140, 1300), rnd.uniform(620, 1060)
            star(cv.c, x, y, 16 + 6 * a, (255, 240, 190))
            glow(cv, x, y, 50, (255, 236, 180), 0.4 * a)
    ridge(cv, 1450, 110, (70, 50, 52), seed=101)
    fort(cv, 720, 1560, 480, 170, tower=160, rgb=(96, 70, 64), seed=102)
    smoke(cv, 600, 1350, 600, rgb=(150, 130, 130), a=0.55, seed=103, t=t)
    smoke(cv, 860, 1300, 700, rgb=(170, 150, 150), a=0.5, seed=104, t=t + 2)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1600, 1440, 2560), paint((52, 40, 42)))


# ------------------------------------------------------------------ 11. the honour
def s11(cv, A):
    t = A.t
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 0, 1440, 2560), rad(720, 1200, 1300, [(60, 40, 70), (24, 18, 30)]))
    th = A.w("सम्मान")
    shine = window(A, th - 0.1, th + 0.8, 0.2)
    for i in range(21):
        r, cidx = divmod(i, 7)
        x, y = 210 + cidx * 170, 880 + r * 290
        tf = lerp(0.2, th - 0.3, i / 20)
        a = A.ramp(tf, tf + 0.2)
        if a <= 0:
            continue
        s = 62 * (0.6 + 0.4 * a) * (1 + 0.15 * shine)
        medal(cv, x, y + 30 * (1 - a), s, a=a)
        if shine > 0:
            glow(cv, x, y, 90, (255, 230, 160), 0.35 * shine)


# ------------------------------------------------------------------ 12. no
def s12(cv, A):
    s01(cv, A, dusk=True, hit="नहीं")


SCENES = {i: globals()[f"s{i:02d}"] for i in range(1, 13)}
TINT = {1: ((240, 220, 180), 0.08), 10: ((120, 90, 140), 0.12), 12: ((255, 170, 120), 0.12)}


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
