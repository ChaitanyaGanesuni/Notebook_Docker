#!/usr/bin/env python3
"""Draw the 15 Onoda scenes as stick-figure cartoons: art/NN.png (1440x2560).

    python3 draw_scenes.py            # all scenes
    python3 draw_scenes.py 1 5 9      # some scenes

Layout for every scene: year tag top-left, hook text 15-29% down on scene 1, captions at 68%,
so the action sits between about 27% and 66% of the height, inside the middle 80% of the width.
"""
import pathlib
import random
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / ".claude" / "skills" / "toon-short" / "scripts"))
from stickdraw import *  # noqa: E402,F403

ART = HERE / "art"
JD, JM, JL = (26, 54, 38), (44, 92, 56), (92, 146, 76)
GROUND = 1660


def jungle_back(cv, top, mid, seed=1, y=1150):
    canopy(cv, y - 260, dark(top, 0.1), seed=seed, r=120, hi=light(top, 0.2))
    trunks(cv, [180, 470, 990, 1260], y - 200, y + 300, dark(top, 0.45), w=36)
    canopy(cv, y, mid, seed=seed + 1, r=130, hi=light(mid, 0.25))


def s01(cv):
    sky(cv, [(186, 206, 160), (232, 224, 172), (214, 214, 160)], [0, 0.42, 0.6])
    shafts(cv, 1300, -120, [208, 220, 232], 2300, 110, a=0.2)
    ridge(cv, 1040, 60, (150, 172, 138), seed=3)
    hut(cv, 330, 1080, 120, lit=False)
    smoke(cv, 345, 1000, 330)
    ridge(cv, 1150, 45, (118, 150, 108), seed=4)
    canopy(cv, 1300, (62, 112, 68), seed=5, r=120, hi=(126, 172, 92))
    vines(cv, 5, (40, 86, 50), seed=6, y1=700)
    leaf_fan(cv, -60, 160, 5, 520, 40, 70, (42, 96, 54), seed=7)
    leaf_fan(cv, 1500, 120, 5, 520, 140, 70, (42, 96, 54), seed=8)
    canopy(cv, 1590, (34, 74, 46), seed=9, r=150, hi=(70, 120, 70))
    Figure(cv, x=880, ground=1650, h=1000, kind="soldier_old", pose="kneel_aim", dir=-1, rifle="aim", expr="squint", tilt=8).draw()
    leaf_fan(cv, 1180, 2250, 6, 900, -105, 70, (30, 70, 42), seed=10)
    leaf_fan(cv, -80, 2100, 6, 900, -55, 70, (30, 70, 42), seed=11)
    leaf_fan(cv, -80, 1480, 3, 560, -10, 40, (38, 84, 50), seed=12)


def s02(cv):
    sky(cv, [(108, 176, 228), (176, 216, 240), (214, 236, 244)], [0, 0.3, 0.4])
    sun(cv, 1120, 330, 70, halo=4.5, a=0.45)
    ridge(cv, 990, 150, (86, 148, 112), seed=21, wl=900, x0=560, x1=1500)
    ridge(cv, 1000, 40, (110, 168, 128), seed=22, x0=380, x1=900)
    sea(cv, 1000, 1470)
    sand(cv, 1460, 2560)
    foam(cv, 1470)
    palm(cv, 330, 1520, 820, lean=0.18)
    palm(cv, 140, 1760, 1180, lean=0.26)
    boat(cv, 1120, 1510, 640, dir=-1)
    foam(cv, 1545, amp=8, seed=23, w=7)
    rnd = random.Random(2)
    for k in range(6):
        x, y = 1000 - k * 55, 1620 + k * 14
        cv.c.drawOval(skia.Rect.MakeXYWH(x, y, 26, 14), paint((196, 164, 108), 0.8))
    Figure(cv, x=720, ground=1700, h=960, kind="soldier", pose="walk", dir=-1, face=-0.3, rifle="slung", sword=True, expr="neutral").draw()


def s03(cv):
    sky(cv, [(126, 112, 76), (96, 84, 58)])
    for x in range(-600, 2100, 240):
        cv.c.drawLine(720, -300, x, 1500, paint((80, 70, 48), 0.7, stroke=10))
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1480, 1440, 2560), lin(0, 1480, 0, 2560, [(92, 78, 54), (62, 52, 38)]))
    cv.c.drawLine(720, -10, 720, 1490, paint((70, 52, 34), 1, stroke=40))
    lamp(cv, 720, 470, 40)
    cv.c.drawRect(skia.Rect.MakeLTRB(1040, 1300, 1420, 1330), paint((110, 80, 52)))
    cv.c.drawLine(1080, 1330, 1080, 1560, paint((90, 64, 42), 1, stroke=22))
    cv.c.drawLine(1380, 1330, 1380, 1560, paint((90, 64, 42), 1, stroke=22))
    cv.c.drawRect(skia.Rect.MakeLTRB(1100, 1270, 1330, 1300), paint((226, 214, 180)))
    Figure(cv, x=420, ground=1660, h=930, kind="soldier", pose="salute", dir=1, expr="stern", sword=True).draw()
    off = Figure(cv, x=1000, ground=1660, h=930, kind="officer", pose="reach", dir=-1, expr="stern", grab=(760, 1250)).draw()
    paper(cv, off.pt["hand2"][0] - 30, off.pt["hand2"][1] - 20, 110, ang=-12, lines=3)
    off.hand(off.pt["hand2"])


def s04(cv):
    sky(cv, [(64, 52, 104), (196, 96, 92), (246, 150, 80), (255, 204, 120)], [0, 0.22, 0.38, 0.46])
    sun(cv, 940, 1150, 110, (255, 214, 140), halo=3.5, a=0.5)
    sea(cv, 1160, 2560, top=(214, 120, 86), bottom=(66, 48, 80), waves=False)
    rnd = random.Random(4)
    for k in range(70):
        y = rnd.uniform(1170, 1600)
        w = rnd.uniform(30, 160) * (1 - (y - 1170) / 700)
        cv.c.drawLine(940 - w, y, 940 + w, y, paint((255, 210, 150), 0.6, stroke=5))
    ridge(cv, 1160, 30, (90, 60, 90), seed=41, x0=0, x1=520)
    boat(cv, 1130, 1420, 460, rgb=(80, 52, 46), dir=-1)
    cv.c.drawPath(path([(150, 2560), (1290, 2560), (840, 1250), (600, 1250)]), lin(0, 1250, 0, 2560, [(120, 74, 56), (150, 96, 64)]))
    for k in range(40):
        t = (k / 40) ** 1.6
        y = 1250 + t * 1310
        xl, xr = 600 + (150 - 600) * t, 840 + (1290 - 840) * t
        cv.c.drawLine(xl, y, xr, y, paint((80, 46, 36), 0.7, stroke=2 + 6 * t))
    for side in (0, 1):
        for k in range(6):
            t = (k / 6) ** 1.6
            y = 1250 + t * 1310
            x = (600 + (150 - 600) * t) if side == 0 else (840 + (1290 - 840) * t)
            cv.c.drawLine(x, y - 30 - 90 * t, x, y + 40, paint((70, 40, 30), 1, stroke=8 + 26 * t))
    on = Figure(cv, x=560, ground=1700, h=950, kind="soldier", pose="attention", dir=1, expr="neutral", sword=True).draw()
    sx, sy = on.pt["s2"]
    Figure(cv, x=900, ground=1700, h=950, kind="officer", pose="reach", dir=-1, expr="neutral", grab=(sx + 10, sy - 6)).draw()


def s05(cv):
    sky(cv, [(96, 160, 222), (186, 220, 240)], [0, 0.55])
    plane(cv, 1040, 400, 120, dir=-1)
    rnd = random.Random(5)
    for _ in range(70):
        leaflet(cv, rnd.uniform(60, 1380), rnd.uniform(330, 1350), rnd.uniform(26, 60), rnd.uniform(-60, 60))
    canopy(cv, 1260, (74, 124, 72), seed=51, r=120, hi=(130, 180, 100))
    canopy(cv, 1430, (52, 102, 60), seed=52, r=130, hi=(100, 150, 80))
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1560, 1440, 2560), lin(0, 1560, 0, 2560, [(140, 150, 84), (104, 112, 64)]))
    grass(cv, 1560, 2560, (90, 110, 56), n=500, seed=53)
    for x, g, e, fc, po in ((360, 1650, "surprised", -0.2, "stand"), (560, 1630, "up", 0.1, "stand"), (900, 1640, "surprised", 0.2, "stand"),
                            (1110, 1660, "up", -0.1, "point_up")):
        Figure(cv, x=x, ground=g, h=560, kind="soldier", pose=po, dir=1 if x < 720 else -1, face=fc, look_up=1.0, tilt=-14 if x < 720 else 14, expr=e).draw()
    Figure(cv, x=730, ground=1720, h=640, kind="soldier", pose="stand", dir=1, face=0.0, look_up=1.0, expr="stern", sword=True).draw()
    for x, y in ((180, 760), (1270, 880), (420, 560), (1000, 690), (140, 1350), (1320, 1420), (620, 880)):
        leaflet(cv, x + rnd.uniform(-30, 30), y + rnd.uniform(-30, 30), rnd.uniform(80, 120), rnd.uniform(-50, 50))


def s06(cv):
    sky(cv, [(70, 120, 74), (40, 82, 52)])
    rnd = random.Random(6)
    for _ in range(26):
        cv.c.drawCircle(rnd.uniform(0, 1440), rnd.uniform(0, 1800), rnd.uniform(80, 220),
                        paint(rnd.choice([(96, 150, 86), (36, 70, 44), (140, 180, 110)]), 0.45, blur=60))
    Figure(cv, x=210, ground=2720, h=1750, kind="soldier", pose="stand", dir=1, face=0.3, expr="worried", lean=0).draw()
    Figure(cv, x=1240, ground=2680, h=1750, kind="soldier", pose="stand", dir=-1, face=-0.3, expr="surprised").draw()
    Figure(cv, x=1020, ground=2330, h=1350, kind="soldier", pose="stand", dir=-1, face=-0.5, expr="worried", tilt=8).draw()
    Figure(cv, x=700, ground=2860, h=2250, kind="soldier", pose="hold_paper", dir=1, face=0.05, expr="suspicious", hold="leaflet").draw()


def s07(cv):
    sky(cv, [(112, 122, 168), (236, 168, 140), (255, 214, 164)], [0, 0.26, 0.37])
    sun(cv, 760, 930, 80, (255, 236, 190), halo=5, a=0.5)
    ridge(cv, 930, 70, (150, 136, 160), seed=71)
    ridge(cv, 1010, 50, (128, 128, 146), seed=72)
    terraces(cv, 1080, 1560, [(150, 176, 110), (128, 164, 96), (150, 180, 104), (116, 152, 86), (140, 170, 96), (108, 144, 80)])
    for x, y, s in ((860, 1250, 80), (980, 1270, 90), (760, 1300, 70), (1080, 1310, 70)):
        hut(cv, x, y, s, wall=(186, 150, 100), roof=(150, 116, 66))
    band(cv, 1060, 1260, (255, 236, 226), a=0.55)
    band(cv, 1330, 1500, (255, 240, 230), a=0.45)
    ridge(cv, 1660, 30, (30, 48, 36), seed=73)
    canopy(cv, 1560, (30, 54, 38), seed=74, r=120, x0=-100, x1=260)
    canopy(cv, 1540, (30, 54, 38), seed=75, r=120, x0=1220, x1=1560)
    for x, g, sl in ((440, 1690, True), (620, 1680, False), (830, 1690, True), (1020, 1700, False)):
        Figure(cv, x=x, ground=g, h=700, kind="soldier", pose="stand", dir=1, back=True, rifle="slung" if sl else None).draw()
    leaf_fan(cv, -60, 2300, 5, 800, -60, 60, (24, 44, 32), seed=76)
    leaf_fan(cv, 1500, 2300, 5, 800, -120, 60, (24, 44, 32), seed=77)


def s08(cv):
    sky(cv, [(14, 16, 38), (40, 34, 66), (70, 46, 70)], [0, 0.35, 0.5])
    stars(cv, 140, 1000)
    moon(cv, 1040, 520, 120)
    ridge(cv, 1000, 130, (22, 26, 34), seed=81, wl=1100)
    ridge(cv, 1240, 50, (30, 32, 44), seed=82)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1480, 1440, 2560), lin(0, 1480, 0, 2560, [(44, 40, 52), (28, 26, 34)]))
    hut(cv, 190, 1500, 330, wall=(96, 80, 64), roof=(76, 64, 48), lit=True)
    hut(cv, 1260, 1470, 300, wall=(96, 80, 64), roof=(76, 64, 48), lit=True)
    people = [(420, 1700, (170, 70, 60), "lantern", 0.4), (575, 1660, (70, 110, 140), "stand", 0.6), (730, 1690, (200, 170, 90), "stand", 0.8),
              (880, 1665, (110, 80, 120), "lantern", 0.6), (1030, 1705, (90, 130, 90), "stand", 0.5)]
    for x, g, col, pose, fc in people:
        Figure(cv, x=x, ground=g, h=600, kind="villager", pose=pose, dir=1, face=fc, look_up=0.8, expr="worried", torso=col,
               hold="lantern" if pose == "lantern" else None, tilt=-10).draw()
    Figure(cv, x=650, ground=1720, h=420, kind="villager", pose="stand", dir=1, face=0.6, look_up=0.8, expr="worried", torso=(220, 120, 60), tilt=-10).draw()


def s09(cv):
    sky(cv, [(12, 20, 26), (22, 34, 34)])
    canopy(cv, 820, (18, 32, 28), seed=91, r=140)
    canopy(cv, 1150, (24, 40, 32), seed=92, r=130)
    rain(cv, 1100, (150, 170, 190), a=0.3, seed=93)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1560, 1440, 2560), lin(0, 1560, 0, 2560, [(36, 40, 34), (22, 24, 22)]))
    for k in range(8):
        y = 1800 + k * 90
        cv.c.drawOval(skia.Rect.MakeXYWH(100 + (k * 377) % 1100, y, 220, 26), paint((120, 120, 110), 0.18))
    for x, top in ((260, 1040), (1180, 1140)):
        cv.c.drawLine(x, top, x, 1700, paint((60, 44, 30), 1, stroke=26))
    roof = path([(160, 1000), (1300, 1120), (1300, 1180), (160, 1070)])
    cv.c.drawPath(roof, paint((70, 84, 50)))
    for k in range(26):
        t = k / 25
        x, y = 160 + t * 1140, 1000 + t * 120
        leaf(cv, x, y + 30, 170, 100 - t * 10, (64 + 20 * (k % 2), 82, 48), wid=0.22, vein=False)
    fire(cv, 960, 1700, 105)
    f = Figure(cv, x=560, ground=1700, h=900, kind="soldier_old", pose="sit", dir=1, rifle="knees", expr="sad")
    hx, hy = f.pt["hip"]
    cv.c.drawRoundRect(skia.Rect.MakeLTRB(hx - 200, hy + 10, hx + 150, 1705), 30, 30, paint((84, 60, 40)))
    cv.c.drawRoundRect(skia.Rect.MakeLTRB(hx - 200, hy + 10, hx + 150, 1705), 30, 30, paint(INK, 1, stroke=9))
    cv.c.drawOval(skia.Rect.MakeLTRB(hx - 225, hy + 10, hx - 160, 1705), paint((150, 112, 74)))
    f.draw()
    rain(cv, 220, (170, 190, 210), a=0.35, seed=94, L=(90, 180))


def s10(cv):
    sky(cv, [(214, 236, 206), (170, 210, 170)])
    shafts(cv, 300, -100, [150, 160, 170], 2300, 120, a=0.18)
    jungle_back(cv, (70, 132, 78), (60, 118, 70), seed=101, y=1230)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1500, 1440, 2560), paint((70, 120, 66)))
    trail = path([(240, 2560), (980, 2560), (800, 1700), (1020, 1450), (940, 1440), (590, 1690)])
    cv.c.drawPath(trail, lin(0, 1440, 0, 2560, [(196, 168, 120), (170, 138, 92)]))
    grass(cv, 1500, 2560, (54, 104, 58), n=380, seed=102)
    for x, y in ((180, 1520), (1240, 1560), (320, 1600)):
        for k in range(5):
            cv.c.drawCircle(x + k * 26 - 50, y - (k % 2) * 20, 16, paint((226, 80, 96)))
    branch(cv, 980, 640, 1460, 600)
    parrot(cv, 1140, 545, 96, dir=-1)
    parrot(cv, 1320, 545, 84, body=(40, 160, 80), wing=(230, 190, 60), dir=-1)
    parrot(cv, 470, 580, 80, dir=1)
    Figure(cv, x=700, ground=1650, h=960, kind="traveller", pose="wave", dir=1, expr="happy", hold="camera_strap").draw()


def s11(cv):
    sky(cv, [(232, 196, 140), (190, 170, 120)])
    jungle_back(cv, (66, 104, 64), (52, 88, 56), seed=111, y=1200)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1500, 1440, 2560), lin(0, 1500, 0, 2560, [(132, 122, 78), (96, 88, 56)]))
    grass(cv, 1500, 2560, (80, 96, 52), n=300, seed=112)
    fire(cv, 735, 1650, 80)
    Figure(cv, x=420, ground=1660, h=930, kind="soldier_old", pose="hold_upright", dir=1, rifle="upright", expr="stern", shake=True).draw()
    Figure(cv, x=1060, ground=1660, h=930, kind="traveller", pose="camera_up", dir=-1, expr="happy", hold="camera").draw()


def s12(cv):
    sky(cv, [(176, 138, 94), (150, 112, 74)])
    for k in range(5):
        y = 420 + k * 230
        cv.c.drawRect(skia.Rect.MakeLTRB(0, y, 990, y + 22), paint((110, 74, 46)))
        books(cv, 20, y, 970, 200, seed=120 + k)
    cv.c.drawLine(990, 300, 990, 1700, paint((100, 66, 40), 1, stroke=40))
    cv.c.drawRect(skia.Rect.MakeLTRB(1030, 480, 1400, 1700), lin(0, 480, 0, 1700, [(255, 250, 230), (214, 232, 236)]))
    cv.c.drawRect(skia.Rect.MakeLTRB(1030, 480, 1400, 1700), paint((96, 62, 38), 1, stroke=30))
    glow(cv, 1210, 1100, 520, (255, 246, 220), 0.35)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1700, 1440, 2560), lin(0, 1700, 0, 2560, [(118, 84, 58), (86, 60, 42)]))
    lamp(cv, 520, 300, 34)
    Figure(cv, x=470, ground=1700, h=940, kind="suit", pose="hands_counter", dir=1, expr="surprised").draw()
    cv.c.drawRect(skia.Rect.MakeLTRB(60, 1390, 950, 1430), paint((150, 104, 62)))
    cv.c.drawRect(skia.Rect.MakeLTRB(80, 1430, 930, 1780), lin(0, 1430, 0, 1780, [(132, 88, 52), (104, 68, 42)]))
    for x in (200, 500, 800):
        cv.c.drawRect(skia.Rect.MakeLTRB(x - 110, 1480, x + 110, 1720), paint((96, 62, 38), 1, stroke=8))
    book_stack(cv, 180, 1392, 150, 5, seed=121)
    book_stack(cv, 830, 1392, 170, 4, seed=122)
    Figure(cv, x=1200, ground=1690, h=900, kind="traveller", pose="hold_photo", dir=-1, expr="happy", hold="photo").draw()


def s13(cv):
    sky(cv, [(210, 230, 190), (160, 196, 150)])
    shafts(cv, 720, -150, [170, 180, 190], 2300, 140, a=0.18)
    jungle_back(cv, (60, 118, 70), (50, 102, 62), seed=131, y=1200)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1480, 1440, 2560), lin(0, 1480, 0, 2560, [(120, 136, 76), (90, 104, 58)]))
    grass(cv, 1480, 2560, (76, 100, 50), n=320, seed=132)
    Figure(cv, x=215, ground=1460, h=540, kind="traveller", pose="stand", dir=1, face=0.5, expr="neutral", hold="camera_strap").draw()
    Figure(cv, x=430, ground=1680, h=930, kind="soldier_old", pose="salute", dir=1, expr="stern").draw()
    Figure(cv, x=950, ground=1680, h=930, kind="suit", pose="read", dir=-1, expr="speak", hold="paper").draw()


def s14(cv):
    sky(cv, [(236, 228, 208), (220, 210, 188)])
    for x in (170, 900):
        cv.c.drawRect(skia.Rect.MakeLTRB(x, 330, x + 370, 1050), lin(0, 330, 0, 1050, [(200, 228, 246), (240, 248, 250)]))
        cv.c.drawRect(skia.Rect.MakeLTRB(x, 330, x + 370, 1050), paint((150, 130, 104), 1, stroke=22))
        cv.c.drawLine(x + 185, 330, x + 185, 1050, paint((150, 130, 104), 1, stroke=14))
        cv.c.drawLine(x, 690, x + 370, 690, paint((150, 130, 104), 1, stroke=14))
        glow(cv, x + 185, 700, 520, (255, 255, 240), 0.35)
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1500, 1440, 2560), lin(0, 1500, 0, 2560, [(186, 164, 130), (150, 128, 98)]))
    Figure(cv, x=270, ground=1720, h=900, kind="official", pose="attention", dir=1, face=0.6, expr="neutral").draw()
    Figure(cv, x=1170, ground=1720, h=900, kind="official", pose="attention", dir=-1, face=-0.6, expr="neutral", torso=(60, 70, 96), legs=(52, 60, 84)).draw()
    Figure(cv, x=720, ground=1720, h=960, kind="soldier_old", pose="hold_out", dir=1, face=0.0, sword="held", expr="neutral").draw()
    cv.c.drawRect(skia.Rect.MakeLTRB(110, 1450, 1330, 1490), paint((246, 242, 232)))
    cv.c.drawRect(skia.Rect.MakeLTRB(130, 1490, 1310, 1800), lin(0, 1490, 0, 1800, [(240, 236, 226), (214, 208, 196)]))
    for x in range(180, 1300, 110):
        cv.c.drawLine(x, 1500, x, 1790, paint((200, 194, 180), 0.8, stroke=4))
    rifle(cv, (240, 1440), (1040, 1430), 1250, sling=True)
    for x in (1110, 1250):
        ammo_box(cv, x, 1452, 130)
    ammo_box(cv, 1180, 1380, 120)


def s15(cv):
    sky(cv, [(255, 244, 214), (250, 232, 190)], y1=1250)
    sun(cv, 1280, 760, 90, (255, 250, 228), halo=6, a=0.6)
    sea(cv, 1250, 1500, top=(150, 210, 230), bottom=(110, 190, 220))
    sand(cv, 1490, 2560, top=(246, 226, 178), bottom=(226, 200, 148))
    foam(cv, 1500)
    shafts(cv, 1500, 700, [262, 272, 282], 1700, 160, a=0.22)
    rnd = random.Random(150)
    cv.c.drawRect(skia.Rect.MakeLTRB(-10, -10, 300, 2560), paint((22, 46, 32)))
    for y in range(-100, 2700, 90):
        r = rnd.uniform(90, 170)
        cv.c.drawCircle(300 + rnd.uniform(-40, 70), y, r, paint((22, 46, 32)))
        cv.c.drawCircle(300 + rnd.uniform(-60, 40) - r * 0.2, y - r * 0.3, r * 0.5, paint((40, 74, 48), 0.6))
    leaf_fan(cv, 300, 600, 6, 420, 10, 80, (30, 60, 40), seed=153)
    leaf_fan(cv, 320, 1300, 6, 460, -5, 90, (28, 58, 38), seed=154)
    leaf_fan(cv, 280, 1900, 6, 420, 5, 90, (26, 52, 36), seed=155)
    trunks(cv, [120, 260], 0, 2560, (16, 30, 22), w=60)
    for k in range(7):
        x, y = 380 + k * 52, 1700 + (k % 2) * 20
        cv.c.drawOval(skia.Rect.MakeXYWH(x, y, 28, 14), paint((196, 170, 120), 0.9))
    cv.c.drawOval(skia.Rect.MakeXYWH(680, 1690, 360, 50), paint((150, 130, 90), 0.35, blur=12))
    Figure(cv, x=830, ground=1700, h=950, kind="soldier_old", pose="walk", dir=1, face=-0.75, expr="sad").draw()


SCENES = {i: globals()[f"s{i:02d}"] for i in range(1, 16)}
TINT = {1: ((240, 236, 200), 0.1), 3: ((255, 200, 140), 0.16), 4: ((255, 170, 110), 0.2), 8: ((150, 160, 220), 0.18),
        9: ((160, 190, 220), 0.12), 12: ((255, 210, 160), 0.1)}

if __name__ == "__main__":
    want = [int(a) for a in sys.argv[1:]] or list(SCENES)
    ART.mkdir(exist_ok=True)
    for i in want:
        cv = Canvas()
        SCENES[i](cv)
        tint, amt = TINT.get(i, (None, 0.0))
        cv.save(ART / f"{i:02d}.png", tint=tint, tint_amt=amt, seed=i)
        print(f"art/{i:02d}.png")
