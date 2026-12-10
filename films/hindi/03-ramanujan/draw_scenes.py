#!/usr/bin/env python3
"""Srinivasa Ramanujan: thirteen animated stick-figure scenes, drawn fresh for every frame by toon_short.py.

    python3 draw_scenes.py            # a quick still of every scene (art/NN.png)

India is on the LEFT, England on the RIGHT: the letter flies right, the ship sails right. Formulas are drawn
in DejaVu Sans (it has the maths signs); every formula on screen is a real one.

  1  hook          on the step with his notebook; formulas float up on "maths".
  2  Madras clerk  at the office desk, the gopuram through the window; looks up on his name. -> whip right, date
  3  no degree     exam papers: maths ticked, the rest crossed; the degree scroll crossed. -> whip right
  4  the slate     chalk sums on a slate; his arm sweeps them off on "elbow".          -> push
  5  the letter    he seals it; it flies away right over the sea.                      -> whip right
  6  Hardy         Hardy reads; formulas pile up round him; surprised on "hundred".     -> whip right
  7  1914          the steamship sails right; Cambridge rises on the horizon.          -> whip right, date
  8  alone         a cold room, snow at the window; he writes by the lamp.             -> dissolve
  9  FRS           the Royal Society certificate shines; he holds it, wrapped in a shawl.-> flash, date
  10 1729          the sickroom: Hardy walks in and talks; the cab passes the window.   -> whip right
  11 the answer    he sits up, finger raised: 1729 = 1³ + 12³ = 9³ + 10³.               -> push
  12 32 years      his empty chair; formulas still rise from the notebook.             -> dissolve, date
  13 today         a classroom: 22.12 and 1729 on the board, hands up.                 -> whip right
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
SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
CHALK = (244, 242, 228)
FORMULAS = ["π", "∞", "√2", "1 + 2 + 3 + …", "∑ 1/n²", "p(n)", "e^π√163", "θ(q)", "1/π", "n!", "∫ dx", "q-series"]


def animated(i):
    return i in SCENES


def lerp(a, b, k):
    return a + (b - a) * k


def window(A, a, b, edge=0.2):
    return A.ramp(a - edge, a) * (1 - A.ramp(b, b + edge))


def room(cv, wall=(226, 206, 170), floor=(150, 110, 76), y=1700):
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 0, 1440, y), lin(0, 0, 0, y, [light(wall, 0.05), dark(wall, 0.08)]))
    cv.c.drawRect(skia.Rect.MakeLTRB(0, y, 1440, 2560), lin(0, y, 0, 2560, [floor, dark(floor, 0.3)]))
    cv.c.drawLine(0, y, 1440, y, paint(INK, 1, stroke=6))


def desk(cv, x, y, w, rgb=(120, 80, 50)):
    cv.c.drawRect(skia.Rect.MakeLTRB(x - w / 2, y, x + w / 2, y + 34), paint(rgb))
    cv.c.drawRect(skia.Rect.MakeLTRB(x - w / 2, y, x + w / 2, y + 34), paint(INK, 1, stroke=6))
    for ex in (-0.45, 0.45):
        cv.c.drawRect(skia.Rect.MakeLTRB(x + ex * w - 14, y + 34, x + ex * w + 14, 1700), paint(dark(rgb, 0.2)))


def float_up(cv, A, x, y, t0, n=8, seed=1, size=70, spread=520, rise=700, rgb=(255, 236, 160), every=0.35):
    """Formulas drifting up from (x, y), one every `every` seconds from t0."""
    rnd = random.Random(seed)
    for i in range(n * 3):
        ts = t0 + i * every
        k = (A.t - ts) / 3.0
        if k <= 0 or k >= 1:
            continue
        s = FORMULAS[(i + seed) % len(FORMULAS)]
        dx = rnd.uniform(-spread / 2, spread / 2)
        a = math.sin(math.pi * k)
        glow(cv, x + dx * k, y - rise * k - 20, size * 0.9, rgb, 0.25 * a)
        text(cv, x + dx * k, y - rise * k, s, size, rgb, SERIF, a=a)


def ram(cv, x, ground, h, pose="stand", kind="ramanujan", **kw):
    return Figure(cv, x=x, ground=ground, h=h, kind=kind, pose=pose, **kw).draw()


# ------------------------------------------------------------------ 1. hook
def s01(cv, A):
    t = A.t
    room(cv, wall=(120, 90, 80), floor=(150, 100, 70))
    for x in (160, 1280):   # veranda pillars, evening outside
        cv.c.drawRect(skia.Rect.MakeLTRB(x - 40, 0, x + 40, 1700), paint((200, 170, 130)))
        cv.c.drawRect(skia.Rect.MakeLTRB(x - 40, 0, x + 40, 1700), paint(INK, 1, stroke=6))
    cv.c.drawRect(skia.Rect.MakeLTRB(200, 600, 1240, 1500), lin(0, 600, 0, 1500, [(50, 50, 90), (200, 120, 90)]))
    gopuram(cv, 1000, 1500, 260, 520, rgb=(150, 100, 90))
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1560, 1440, 1700), paint((170, 120, 84)))
    th = A.w("गणित")
    float_up(cv, A, 760, 1360, th - 0.4, seed=1, size=74)
    lamp(cv, 1080, 1500, 40)
    ram(cv, 640, 1720, 900, pose="hold_paper", hold="paper", dir=1, face=0.4 - 0.4 * A.ramp(th + 0.4, th + 1.0),
        look_up=0.4 * window(A, th - 0.2, th + 0.6), expr="happy" if t > th else "neutral", blink=A.blink(0.5))


# ------------------------------------------------------------------ 2. the clerk
def s02(cv, A):
    t = A.t
    room(cv, wall=(222, 206, 170))
    win = skia.Rect.MakeLTRB(860, 420, 1300, 1180)
    cv.c.drawRect(win, lin(0, 420, 0, 1180, [(150, 196, 230), (236, 230, 200)]))
    gopuram(cv, 1080, 1180, 300, 660)
    cv.c.drawRect(win, paint((110, 76, 50), 1, stroke=26))
    cv.c.drawLine(1080, 420, 1080, 1180, paint((110, 76, 50), 1, stroke=14))
    desk(cv, 500, 1380, 720)
    book_stack(cv, 270, 1380, 200, 4, seed=3)
    th = A.w("रामानुजन")
    look = A.ramp(th - 0.4, th)
    write = (1 - look) * 0.02 * math.sin(t * 14)
    ram(cv, 560, 1720, 940, pose=dict(POSES["hands_counter"], h2=(0.14 + write, 0.2)), dir=1, face=0.55 - 0.5 * look,
        look_up=-0.3 * (1 - look), expr="neutral", blink=A.blink(1.0))
    paper(cv, 650, 1360, 150, ang=-4, lines=6)


# ------------------------------------------------------------------ 3. no degree
def mark(cv, x, y, s, ok, a):
    if ok:
        cv.c.drawPath(path([(x - s, y), (x - s * 0.3, y + s * 0.7), (x + s, y - s * 0.8)], close=False), paint((40, 150, 70), a, stroke=s * 0.3))
    else:
        cv.c.drawLine(x - s, y - s, x + s, y + s, paint((200, 40, 40), a, stroke=s * 0.3))
        cv.c.drawLine(x - s, y + s, x + s, y - s, paint((200, 40, 40), a, stroke=s * 0.3))


def s03(cv, A):
    t = A.t
    room(cv, wall=(206, 196, 176))
    desk(cv, 720, 1420, 1200)
    subj = ["∑", "A", "B", "C"]
    for i, s in enumerate(subj):
        tp = 0.2 + i * 0.45
        a = A.ramp(tp, tp + 0.25)
        x = 300 + i * 280
        paper(cv, x, 1120 + 60 * (1 - a), 220, ang=(-4 + 3 * i), lines=4)
        text(cv, x, 1060, s, 80, (40, 40, 60), SERIF, a=a)
        mark(cv, x + 50, 1190, 40, i == 0, A.ramp(tp + 0.25, tp + 0.4))
    th = A.w("डिग्री")
    k = A.ramp(th - 0.5, th - 0.1)
    if k > 0:
        cv.c.drawRoundRect(skia.Rect.MakeLTRB(470, 560, 970, 820), 30, 30, paint((246, 236, 206), k))
        cv.c.drawRoundRect(skia.Rect.MakeLTRB(470, 560, 970, 820), 30, 30, paint(INK, k, stroke=6))
        cv.c.drawRect(skia.Rect.MakeLTRB(700, 560, 740, 820), paint((180, 40, 50), k))
        mark(cv, 720, 690, 120 * (1 + 0.3 * (1 - A.ramp(th, th + 0.2))), False, A.ramp(th - 0.05, th + 0.1))


# ------------------------------------------------------------------ 4. the slate
def s04(cv, A):
    t = A.t
    room(cv, wall=(214, 190, 150), floor=(160, 112, 76))
    cx, cy, w = 900, 1180, 700
    slate(cv, cx, cy, w)
    lines = ["1 + 3 = 2²", "1 + 3 + 5 = 3²", "1+3+5+7 = 4²"]
    ts = A.w("स्लेट")
    te = A.w("कोहनी")
    wipe = A.ramp(te - 0.2, te + 0.7)
    wx = lerp(cx - w / 2 - 40, cx + w / 2 + 40, wipe)
    for i, s in enumerate(lines):
        a = A.ramp(ts - 0.6 + i * 0.5, ts - 0.2 + i * 0.5)
        if a <= 0:
            continue
        cv.c.save()
        cv.c.clipRect(skia.Rect.MakeLTRB(wx if wipe > 0 else 0, 0, 1440, 2560))
        text(cv, cx, cy - 110 + i * 110, s, 74, CHALK, SERIF, a=a * 0.95)
        cv.c.restore()
    if 0 < wipe < 1:
        cv.c.drawRect(skia.Rect.MakeLTRB(cx - w / 2 + 30, cy - w * 0.3, wx, cy + w * 0.3), paint((220, 220, 210), 0.12))
    writing = 0 if wipe > 0 else math.sin(t * 12) * 20
    gx = wx if 0 < wipe < 1 else cx - 200 + 160 * ((t * 0.7) % 1) + writing
    gy = cy - 60 + (40 * math.sin(t * 3) if wipe == 0 else 0)
    ram(cv, 380, 1720, 960, pose="stand", dir=1, grab=(gx, gy), face=0.6, expr="neutral", blink=A.blink(0.5))


# ------------------------------------------------------------------ 5. the letter
def s05(cv, A):
    t = A.t
    sky(cv, [(150, 196, 230), (220, 230, 230)], y1=1300)
    sea(cv, 1300, 1700, t=t)
    sand(cv, 1690, 2560)
    foam(cv, 1700, t=t)
    th = A.w("चिट्ठी")
    fly = A.ramp(th, A.dur + 0.4)
    held = fly <= 0
    ram(cv, 420, 1740, 940, pose="hold_paper" if held else dict(POSES["reach"], h2=(0.25, -0.12)), dir=1, hold="letter" if held else None,
        face=0.55, expr="happy" if not held else "neutral", blink=A.blink(0.3))
    if not held:
        x = lerp(560, 1700, fly)
        y = 1160 - 520 * math.sin(math.pi * fly * 0.8)
        envelope(cv, x, y, 140, ang=-10 + 30 * fly)
        for k in range(1, 6):
            u = max(0, fly - k * 0.03)
            cv.c.drawCircle(lerp(560, 1700, u), 1160 - 520 * math.sin(math.pi * u * 0.8), 8 - k, paint((255, 255, 255), 0.6))


# ------------------------------------------------------------------ 6. Hardy reads
def shelves(cv):
    for row in range(4):
        y = 520 + row * 260
        books(cv, 60, y, 1380, 200, seed=60 + row)
        cv.c.drawRect(skia.Rect.MakeLTRB(40, y, 1400, y + 24), paint((100, 66, 44)))


def s06(cv, A):
    t = A.t
    room(cv, wall=(150, 120, 96))
    shelves(cv)
    desk(cv, 720, 1450, 900)
    th = A.w("सौ")
    rnd = random.Random(6)
    n = int(lerp(0, 40, A.ramp(0.5, th + 0.8)))
    for i in range(n):
        x, y = rnd.uniform(140, 1300), rnd.uniform(560, 1300)
        paper(cv, x, y, 120, ang=rnd.uniform(-20, 20), lines=3)
        text(cv, x, y + 15, FORMULAS[i % len(FORMULAS)], 34, (40, 40, 60), SERIF)
    sur = A.ramp(th - 0.2, th + 0.1)
    Figure(cv, x=720, ground=1720, h=900, kind="hardy", pose="read", hold="paper", dir=1, face=0.3 - 0.3 * sur,
           expr="surprised" if sur > 0.5 else "neutral", tilt=-4 * sur, blink=A.blink(0.8)).draw()


# ------------------------------------------------------------------ 7. the ship
def s07(cv, A):
    t = A.t
    sky(cv, [(120, 150, 190), (200, 210, 220)], y1=1400)
    th = A.w("इंग्लैंड")
    land = A.ramp(th - 0.4, th + 0.6)
    spires(cv, 1400 - 260 * land + 200, x0=lerp(1500, 800, land), x1=1600, rgb=(110, 104, 110))
    sea(cv, 1380, 2560, top=(80, 120, 150), bottom=(40, 70, 100), t=t)
    x = lerp(160, 860, A.ramp(-0.4, A.dur + 0.3))
    steamship(cv, x, 1500 + 10 * A.osc(2.5), 700, t=t)
    foam(cv, 1520, amp=10, seed=71, w=7, t=t)


# ------------------------------------------------------------------ 8. alone in the cold
def s08(cv, A):
    t = A.t
    room(cv, wall=(110, 110, 124), floor=(80, 70, 66))
    win = skia.Rect.MakeLTRB(820, 420, 1320, 1220)
    cv.c.save()
    cv.c.clipRect(win)
    cv.c.drawRect(win, lin(0, 420, 0, 1220, [(70, 80, 110), (140, 150, 170)]))
    spires(cv, 1050, x0=780, x1=1400, rgb=(60, 64, 80))
    snow(cv, n=200, t=t, y1=1300)
    cv.c.restore()
    cv.c.drawRect(win, paint((90, 70, 56), 1, stroke=26))
    cv.c.drawLine(1070, 420, 1070, 1220, paint((90, 70, 56), 1, stroke=14))
    desk(cv, 500, 1400, 700)
    glow(cv, 300, 1300, 420, (255, 200, 120), 0.45 + 0.05 * A.osc(1.7))
    lamp(cv, 300, 1330, 40)
    paper(cv, 560, 1380, 150, ang=-5, lines=6)
    shiver = 4 * math.sin(t * 40) * window(A, A.w("ठंड") - 0.1, A.w("ठंड") + 0.8)
    ram(cv, 600 + shiver, 1720, 940, kind="ramanujan_uk", pose=dict(POSES["hands_counter"], h2=(0.13 + 0.02 * math.sin(t * 12), 0.2)),
        dir=1, face=0.4, look_up=-0.3, expr="sad" if A.t < A.w("फिर") else "neutral", blink=A.blink(0.4))


# ------------------------------------------------------------------ 9. FRS
def s09(cv, A):
    t = A.t
    room(cv, wall=(70, 50, 70), floor=(60, 44, 50))
    th = A.w("रॉयल")
    k = A.ramp(th - 0.5, th)
    shine = window(A, th, th + 0.9, 0.25)
    glow(cv, 980, 1000, 520, (255, 230, 150), 0.25 + 0.35 * shine)
    if k > 0:
        r = skia.Rect.MakeLTRB(760, 740, 1240, 1300)
        cv.c.drawRect(r, paint((248, 240, 214), k))
        cv.c.drawRect(r.makeInset(20, 20), paint((180, 140, 60), k, stroke=6))
        text(cv, 1000, 900, "ROYAL", 64, (60, 40, 30), SERIF, a=k)
        text(cv, 1000, 980, "SOCIETY", 64, (60, 40, 30), SERIF, a=k)
        text(cv, 1000, 1110, "F.R.S.", 92, (150, 40, 40), SERIF, a=k)
        cv.c.drawCircle(1150, 1230, 40, paint((190, 40, 40), k))
    shawl = dict(torso=(150, 90, 70))
    ram(cv, 470, 1720, 900, kind="ramanujan_uk", pose="hold_out", dir=1, face=0.5 - 0.4 * shine, look_up=0.2,
        expr="happy" if t > th else "sad", blink=A.blink(0.7), **shawl)


# ------------------------------------------------------------------ 10, 11. the sickroom
def sickroom(cv, A, cab=0.0):
    room(cv, wall=(220, 222, 214), floor=(170, 160, 146))
    win = skia.Rect.MakeLTRB(760, 460, 1340, 1060)
    cv.c.save()
    cv.c.clipRect(win)
    cv.c.drawRect(win, lin(0, 460, 0, 1060, [(170, 190, 210), (220, 220, 214)]))
    cv.c.drawRect(skia.Rect.MakeLTRB(760, 960, 1340, 1060), paint((120, 116, 110)))
    if cab > 0:
        taxi(cv, lerp(600, 1500, cab), 1040, 380, wheel_ang=cab * 30)
    cv.c.restore()
    cv.c.drawRect(win, paint((150, 150, 150), 1, stroke=22))
    bed(cv, 960, 1700, 760)


def s10(cv, A):
    t = A.t
    tn = A.w("1729")
    cab = A.ramp(tn - 1.4, tn + 1.4)
    sickroom(cv, A, cab)
    if window(A, tn - 0.1, tn + 0.8) > 0:
        glow(cv, lerp(600, 1500, cab) + 150, 980, 140, (255, 240, 160), 0.6 * window(A, tn - 0.1, tn + 0.8))
    ram(cv, 1040, 1440, 620, kind="ramanujan", pose="sit", dir=-1, face=-0.4, expr="neutral", blink=A.blink(0.5))
    x, pose = walker(A, -220, 420, -0.3, A.w("मिलने"), 920)
    Figure(cv, x=x, ground=1720, h=920, kind="hardy", pose=pose, dir=1, face=0.5, talk=A.talk(A.w("मेरी") - 0.1, A.dur),
           expr="neutral", blink=A.blink(0.2)).draw()


def s11(cv, A):
    t = A.t
    sickroom(cv, A)
    tn, tc = A.w("नहीं"), A.w("छोटी")
    up = A.ramp(tn - 0.3, tn)
    pose = blend("sit", dict(POSES["sit"], h2=(0.1, -0.3), b2=1), up)
    ram(cv, 1040, 1440, 620, kind="ramanujan", pose=pose, dir=-1, face=-0.4, look_up=0.2 * up, expr="happy" if up > 0.5 else "neutral",
        talk=A.talk(tn - 0.2, A.dur - 0.3), blink=A.blink(0.5))
    Figure(cv, x=420, ground=1720, h=920, kind="hardy", pose="stand", dir=1, face=0.5,
           expr="surprised" if t > tc else "neutral", blink=A.blink(0.2)).draw()
    for i, (s, tt) in enumerate((("1729", tn - 0.2), ("= 1³ + 12³", A.w("जोड़")), ("= 9³ + 10³", A.w("तरीक़ों")))):
        a = A.ramp(tt, tt + 0.3)
        if a > 0:
            glow(cv, 520, 400 + i * 130, 200, (255, 236, 160), 0.2 * a)
            text(cv, 520, 440 + i * 130, s, 96, (40, 40, 70), SERIF, a=a)
    if window(A, tc - 0.1, tc + 0.7) > 0:
        glow(cv, 520, 560, 380, (255, 230, 150), 0.35 * window(A, tc - 0.1, tc + 0.7))


# ------------------------------------------------------------------ 12. 32 years
def s12(cv, A):
    t = A.t
    room(cv, wall=(90, 70, 70), floor=(70, 52, 48))
    desk(cv, 720, 1420, 760)
    glow(cv, 520, 1330, 420, (255, 200, 120), 0.4 + 0.05 * A.osc(2.1))
    lamp(cv, 520, 1360, 40)
    cv.c.drawRect(skia.Rect.MakeLTRB(760, 1336, 1000, 1420), paint((90, 60, 40)))
    cv.c.drawRect(skia.Rect.MakeLTRB(764, 1330, 996, 1350), paint((246, 238, 214)))
    float_up(cv, A, 880, 1300, -2.5, seed=12, size=60, every=0.45, rise=800)
    cv.c.drawRect(skia.Rect.MakeLTRB(1080, 1240, 1110, 1700), paint((110, 74, 48)))   # the empty chair
    cv.c.drawRect(skia.Rect.MakeLTRB(1080, 1480, 1260, 1510), paint((110, 74, 48)))
    cv.c.drawRect(skia.Rect.MakeLTRB(1230, 1500, 1260, 1700), paint((110, 74, 48)))


# ------------------------------------------------------------------ 13. today
def s13(cv, A):
    t = A.t
    room(cv, wall=(226, 214, 186), floor=(170, 130, 96))
    b = skia.Rect.MakeLTRB(160, 520, 1280, 1160)
    cv.c.drawRect(b, paint((44, 70, 60)))
    cv.c.drawRect(b, paint((120, 84, 50), 1, stroke=26))
    th = A.w("22")
    text(cv, 720, 760, "22.12", 170, CHALK, SERIF, a=A.ramp(th - 0.3, th + 0.1))
    tg = A.w("गणित")
    text(cv, 720, 990, "1729 = 1³ + 12³", 84, CHALK, SERIF, a=A.ramp(tg - 0.6, tg))
    if window(A, tg - 0.1, tg + 0.8) > 0:
        glow(cv, 720, 840, 500, (255, 240, 180), 0.3 * window(A, tg - 0.1, tg + 0.8))
    for i, (x, kind) in enumerate(((280, "student"), (560, "student2"), (860, "student"), (1150, "student2"))):
        hand = A.ramp(0.5 + i * 0.35, 0.8 + i * 0.35) * (0.6 + 0.4 * (i % 2 == 0 or t > tg))
        pose = blend("stand", "point_up", hand)
        Figure(cv, x=x, ground=1730, h=900, kind=kind, pose=pose, dir=-1 if i % 2 else 1, face=0.0, back=True).draw()


SCENES = {i: globals()[f"s{i:02d}"] for i in range(1, 14)}
TINT = {1: ((255, 190, 130), 0.1), 8: ((140, 150, 200), 0.12), 12: ((200, 140, 120), 0.12)}


def draw(i, A=None, scale=1.0):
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
