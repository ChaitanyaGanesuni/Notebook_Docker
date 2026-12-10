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


# ------------------------------------------------------------------ 1. hook: 21 against 10,000
def wall_scene(cv, A, dusk=False, hit="भागने"):
    """Ishar Singh on the parapet, the crowd on the hills (the loop shot, at sunset)."""
    t = A.t
    sky(cv, SKY_DUSK if dusk else SKY_DAY, [0, 0.45, 0.6])
    sx, sy = (1150, 760) if dusk else (1150, 420)
    sun(cv, sx, sy, 80, (255, 220, 160) if dusk else (255, 246, 220), halo=5, a=0.5)
    with layer(cv, A, 0.0):
        ridge(cv, 1060, 140, (178, 118, 104) if dusk else (204, 180, 146), seed=2, wl=900)
    haze(cv, 950, 1150, (250, 170, 130) if dusk else (240, 226, 200), 0.3)
    with layer(cv, A, 0.4):
        ridge(cv, 1180, 110, (150, 104, 84) if dusk else (176, 140, 98), seed=3, wl=700)
        crowd(cv, -40, 760, 1090, 150, 46, rgb=(70, 46, 40) if dusk else (92, 66, 52), seed=11, t=t, slope=0.12)
        crowd(cv, -40, 520, 1200, 90, 60, rgb=(60, 40, 36) if dusk else (84, 58, 46), seed=12, t=t + 1, slope=0.05)
    haze(cv, 1150, 1400, (250, 180, 140) if dusk else (236, 214, 176), 0.25)
    dust(cv, t, rgb=(246, 200, 150) if dusk else (230, 210, 170))
    with layer(cv, A, 1.0):
        backlight(cv, 860, 1250, 560, (255, 190, 120) if dusk else (255, 236, 200), 0.55)
        wall_top(cv, 1760, rgb=(150, 104, 80) if dusk else (190, 160, 118))
        cast_shadow(cv, 860, 1760, 930, length=0.7)
        th = A.w(hit)
        plant = A.ramp(th - 0.25, th)
        shake = window(A, th + 0.1, th + 1.3, 0.15) * math.sin((t - th) * 16)
        pose = blend("hold_upright", dict(POSES["hold_upright"], h2=(0.13, 0.06)), plant)
        ishar(cv, A, 860, 1760 - 30 * (1 - plant) * (t < th) * A.ramp(th - 0.5, th - 0.25), 930, pose=pose, dir=-1,
              rifle="upright", face=-0.55 + 0.35 * shake + 0.4 * A.ramp(th + 1.4, th + 2.0),
              expr="stern", blink=A.blink(0.4))
    sunlight(cv, sx, sy, (255, 190, 130) if dusk else (255, 236, 190), a=0.4, t=t)
    grade(cv, (255, 110, 70) if dusk else (255, 200, 140), 0.3)
    vignette_dark(cv, 0.5)
    return th


def s01(cv, A):
    """21 in a line at the bottom; the crowd fills the screen above them while the count races to 10,000."""
    t = A.t
    sky(cv, [(206, 176, 140), (236, 214, 176)], [0, 0.5])
    fill = A.ramp(0.0, 1.7)
    for j in range(6):   # rows of the crowd, filling down the screen
        y = 900 + j * 105
        n = int(lerp(10, 150, fill) * (0.6 + 0.08 * j))
        crowd(cv, -60, 1500, y, n, 58 + 10 * j, rgb=(96 - 8 * j, 68 - 5 * j, 54 - 4 * j), seed=60 + j, t=t + j)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1530, 1440, 2560), lin(0, 1530, 0, 2560, [(196, 166, 124), (150, 120, 88)]))
    cv.c.drawLine(0, 1530, 1440, 1530, paint(INK, 1, stroke=6))
    th = A.w("भागने")
    plant = A.ramp(th - 0.25, th)
    for i in range(20):   # the 21: twenty in a line, Ishar Singh in front
        x = 90 + i * 66 + (130 if i >= 10 else 0)
        Figure(cv, x=x, ground=1700, h=250, kind="sikh", pose="hold_upright", dir=-1, rifle="upright",
               face=-0.5 + 0.2 * math.sin(t * 0.7 + i)).draw()
    shake = window(A, th + 0.1, th + 1.3, 0.15) * math.sin((t - th) * 16)
    Figure(cv, x=760, ground=1720, h=560, kind="sikh", dir=-1, rifle="upright",
           pose=blend("hold_upright", dict(POSES["hold_upright"], h2=(0.13, 0.06)), plant),
           face=-0.45 + 0.35 * shake + 0.45 * A.ramp(th + 1.4, th + 2.0), expr="stern", blink=A.blink(0.4)).draw()
    n = int(10000 * A.ramp(0.15, 1.7) ** 0.7 / 10) * 10
    pop = 1 + 0.18 * window(A, 1.7, 1.9, 0.08)
    box = skia.Rect.MakeXYWH(720 - 260 * pop, 960 - 70 * pop, 520 * pop, 150 * pop)
    cv.c.drawRoundRect(box, 18, 18, paint((246, 196, 40), 0.96))
    text(cv, 720, 960 + 46 * pop, f"{n:,}", int(130 * pop), (20, 18, 16), FONT)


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


# ------------------------------------------------------------------ 3. the post (close, quick)
def s03(cv, A):
    t = A.t
    sky(cv, SKY_DAY, [0, 0.45, 0.6])
    ridge(cv, 1450, 120, (180, 146, 108), seed=32, wl=800)
    th = A.w("सारागढ़ी")
    lit = A.ramp(th - 0.1, th + 0.3)
    glow(cv, 720, 1150, 520, (255, 236, 170), 0.5 * lit)
    fort(cv, 720, 1600, 820, 300, tower=380, seed=35)
    on = (math.sin(t * 9) > 0.1) * A.ramp(0.2, 0.5)
    heliograph(cv, 950, 920, 130, glint=on * 0.8, dir=-1)
    for sx in (-1, 1):   # the two forts it links, off each side
        for k in range(6):
            u = ((k / 6) + t * 0.6) % 1
            cv.c.drawCircle(720 + sx * lerp(260, 760, u), lerp(1000, 940, u), 8, paint((255, 250, 220), 0.85 * on + 0.15))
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
def stamp_no(cv, A, tw, y=1150):
    """A red NAHIN stamp that slams in on the word."""
    k = A.ramp(tw - 0.02, tw + 0.1)
    if k <= 0:
        return
    z = 1.7 - 0.7 * k
    htext(cv, 720, y, "नहीं", 330, HINDI, (206, 34, 34), a=min(1.0, k * 1.5), angle=-8, zoom=z, stroke=12, stroke_rgb=(255, 255, 255))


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
    on, sent = morse(max(0.0, t - 0.4))
    gurmukh(cv, 560, 1700, dict(POSES["reach"], h2=(0.30, -0.10)), dir=1, face=0.6, expr="neutral", blink=A.blink(0.2))
    heliograph(cv, 1010, 1700, 300, glint=0.7 * on, dir=1)
    if on:
        cv.c.drawLine(1030, 1335, 1320, 1180, paint((255, 252, 220), 0.6, stroke=14, blur=8))
    morse_row(cv, sent)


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
    stop = A.w("सिग्नल")
    tl = t + 3.0                                 # the signal carries on from the last shot, slowing to a stop
    rate = 1.0 - 0.55 * A.ramp(0.0, stop)
    on, sent = morse(tl * rate, 1.0, t_stop=(stop + 3.0) * rate)
    on = on and t < stop
    heliograph(cv, 1010, 1700, 300, glint=0.7 * on, dir=1)
    morse_row(cv, sent, a=1 - A.ramp(stop + 0.3, stop + 0.9))
    th = A.w("राइफ़ल")
    go = A.w("छोड़कर") + 0.15                       # a beat of stillness, then he goes for the rifle
    rifle_up = A.ramp(th - 0.15, th + 0.15)
    if rifle_up < 0.5:
        rifle(cv, (330, 1700), (420, 1080), 1000, sling=True)   # leaning on the parapet
    x, pose = walker(A, 640, 440, go, th - 0.2, 920, settle="hold_upright")
    if t < go:
        pose = blend(dict(POSES["reach"], h2=(0.30, -0.10)), "stand", A.ramp(stop - 0.1, stop + 0.3))
    talking = A.talk(0.1, A.w("माँगता") + 0.3)
    turned = A.ramp(go - 0.2, go)
    gurmukh(cv, x, 1700, pose, dir=-1 if turned > 0.5 else 1, rifle="upright" if rifle_up >= 0.5 else None,
            face=(0.6 * (1 - turned) - 0.55 * turned) + 0.5 * A.ramp(th + 0.2, th + 0.8), talk=talking,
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


# ------------------------------------------------------------------ 11. the honour: the 21 names
NAMES = ["नायक लाल सिंह", "लांस नायक चंदा सिंह", "सुंदर सिंह", "राम सिंह", "उत्तम सिंह", "साहिब सिंह", "हीरा सिंह",
         "दया सिंह", "जीवन सिंह", "भोला सिंह", "नारायण सिंह", "गुरमुख सिंह", "जीवन सिंह", "गुरमुख सिंह", "राम सिंह",
         "भगवान सिंह", "भगवान सिंह", "बूटा सिंह", "जीवन सिंह", "नंद सिंह"]


def s11(cv, A):
    t = A.t
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 0, 1440, 2560), rad(720, 1200, 1300, [(60, 40, 70), (24, 18, 30)]))
    rnd = random.Random(110)
    for i in range(21):
        x, y = rnd.uniform(60, 1380), rnd.uniform(200, 640)
        star(cv.c, x, y, 12, (255, 240, 190))
    th = A.w("सम्मान")
    shine = window(A, th - 0.1, th + 0.8, 0.2)
    glow(cv, 720, 760, 260, (255, 230, 160), 0.3 + 0.4 * shine)
    medal(cv, 720, 800, 90 * (1 + 0.12 * shine))
    k0 = A.ramp(0.0, 0.3)
    htext(cv, 720, 1000, "हवलदार ईशर सिंह", 66, HINDI, (255, 214, 120), a=k0)
    t1 = A.dur - 0.6
    for i, nm in enumerate(NAMES):
        tf = lerp(0.25, t1, i / 19)
        a = A.ramp(tf, tf + 0.25)
        if a <= 0:
            continue
        col, row = divmod(i, 10)
        htext(cv, 400 + col * 640, 1090 + row * 58, nm, 42, HINDI, (240, 234, 220), a=a)


# ------------------------------------------------------------------ 12. no
def s12(cv, A):
    th = wall_scene(cv, A, dusk=True, hit="नहीं")
    stamp_no(cv, A, th, y=1100)


SCENES = {i: globals()[f"s{i:02d}"] for i in range(1, 13)}
LIGHTS = {12: (0.6, -0.8), 1: (0.6, -0.8)}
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
