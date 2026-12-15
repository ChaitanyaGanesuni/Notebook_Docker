"""Inside You #1, "Energy drink at midnight": 8 animated soft-3D scenes, drawn fresh for every frame by toon_short.py.

    python3 draw_scenes.py        # a quick still of every scene (art/NN.png)

  1  12:00 AM  a can drops in; the liver jumps (arms up), then turns to you on "liver".   -> flash forward
  2  5:00 AM   flash-forward: the liver is wrecked; a "50%" stamp lands on "half".         -> whip left (rewind)
  3  12:20 AM  lime caffeine orbs stream through a vessel; the brain's "TIRED" signal is crossed out on "stops".
  4  1:00 AM   the liver grabs orbs off the stream and breaks them down, sweating.
  5  3:00 AM   a caffeine gauge drains from full to half on "half".
  6  the turn  a hush, then "-1 HOUR OF SLEEP" stamps on "hour", with the source line.
  7  5:00 AM   the alarm clock rings; the liver is half asleep; "2 HRS" on "alarm".
  8  12:00 AM  the same night framing as scene 1; on "another" the can appears at the top: the loop.

Layout: clock badge top-left, series badge top-right, hook text on scene 1 at 13-23% of the height,
captions at 68%: the action sits between about 27% and 66%.
"""
import math
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from organs import *  # noqa: E402,F401
from organs import ease, out_back  # noqa: E402

ANIMATED = True
ART = HERE / "art"
LX, LY, LS = 690, 1330, 1.22      # the liver's home position and size


def animated(i):
    return i in SCENES


def talking(A):
    return A.talk(0.05, A.dur - 0.25, rate=6.0)


def s01(cv, A):
    body_bg(cv, A.t, night=0.85)
    # the can drops from above the frame and lands on the right
    k = out_back(ease((A.t + 0.25) / 0.55), 1.2)
    cy = -400 + (900 + 400) * k
    can(cv, 1090, cy, 1.0, ang=14 - 8 * k + 2 * A.osc(2.0), open_=True)
    if A.t > 0.25:      # a puff of caffeine orbs from the impact
        u = A.t - 0.25
        for j in range(7):
            a = -2.6 + j * 0.45
            orb(cv, 1090 + math.cos(a) * (120 + 260 * min(1, u)), 760 + math.sin(a) * (110 + 200 * min(1, u)) + 160 * u * u,
                28, a=max(0.0, 1 - u / 1.6))
    turn = A.ramp(A.w("liver") - 0.3, A.w("liver"))
    expr = "shock" if turn < 0.5 else "smug"
    arms = ("up", "up") if turn < 0.5 else ("hips", "wave")
    jump = -60 * math.exp(-((A.t - 0.35) / 0.18) ** 2)
    liver(cv, LX, LY + jump, LS, t=A.t, expr=expr, talk=talking(A), blink=A.blink(1.1),
          look=(0.9 * (1 - turn), -0.6 * (1 - turn)), arms=arms, sq=1 + 0.05 * math.sin(A.t * 9) * math.exp(-A.t))


def s02(cv, A):
    body_bg(cv, A.t, night=0.35, seed=5)
    clock_prop(cv, 1110, 820, 140, 5, 0, ring=0.6, t=A.t)
    liver(cv, LX, LY + 40, LS, t=A.t, expr="tired", talk=talking(A), blink=A.blink(0.4, 2.2), arms=("down", "down"),
          sweat=1.0, tilt=-3 + 1.5 * A.osc(3.0), sq=0.97)
    h = A.w("half")
    if A.t > h - 0.05:
        k = out_back(ease((A.t - h + 0.05) / 0.25), 2.2)
        cv.c.save()
        cv.c.translate(560, 820)
        cv.c.scale(0.3 + 0.7 * k, 0.3 + 0.7 * k)
        stamp(cv, 0, 0, 1.0, "50%", "STILL IN YOU", ang=-7, size=230)
        cv.c.restore()


def s03(cv, A):
    body_bg(cv, A.t, night=0.6, seed=7, drift=-A.t * 40)
    vessel(cv, 900, 300, A.t, speed=420, n=12)
    # the brain's sleepiness signal, top right, gets crossed out on "stops"
    st = A.w("stops")
    x, y = 960, 1180
    cv.c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x - 290, y - 130, 580, 230), 40, 40), paint((250, 246, 255), 0.96))
    text(cv, x, y + 60, "I'M TIRED", 140, rgb=(60, 40, 90), font=FONT)
    text(cv, x, y - 70, "SIGNAL TO YOUR BRAIN", 46, rgb=(140, 110, 170), font=FONT)
    if A.t > st:
        k = ease((A.t - st) / 0.2)
        cv.c.drawLine(x - 270, y - 110, x - 270 + 540 * k, y - 110 + 190 * k, paint((230, 40, 60), 1, stroke=32))
        cv.c.drawLine(x + 270, y - 110, x + 270 - 540 * k, y - 110 + 190 * k, paint((230, 40, 60), 1, stroke=32))
    liver(cv, 520, 1520, 0.85, t=A.t, expr="worried", talk=talking(A), blink=A.blink(2.3),
          look=(0.5 + 0.4 * A.ramp(st - 0.4, st), -0.9), arms=("down", "down"), shadow=False)


def s04(cv, A):
    body_bg(cv, A.t, night=0.65, seed=9)
    vessel(cv, 840, 260, A.t, speed=360, n=10)
    liver(cv, LX, LY + 40, LS, t=A.t, expr="busy", talk=talking(A), blink=A.blink(3.1), arms=("hold", "hold"), sweat=0.6,
          look=(0.4 * A.osc(0.9), 0.2))
    # orbs pulled down from the stream into the liver's hands, shrinking as they are broken down
    for j in range(4):
        ph = (A.t * 0.9 + j * 0.25) % 1.0
        x = 1180 - 120 * ph
        y = 900 + 500 * ease(ph)
        orb(cv, x, y, 46 * (1 - 0.8 * ph), a=1 - ph ** 3)


def s05(cv, A):
    body_bg(cv, A.t, night=0.75, seed=11)
    liver(cv, 560, LY + 60, 1.05, t=A.t, expr="tired", talk=talking(A), blink=A.blink(0.7, 2.6), arms=("down", "point"),
          sweat=0.5, look=(0.8, -0.2))
    # the caffeine gauge drains to half by the hit word
    h = A.w("half")
    lvl = 1.0 - 0.5 * ease(A.t / max(0.5, h))
    x, y0, y1, w = 1140, 820, 1500, 190
    cv.c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeLTRB(x - w / 2 - 14, y0 - 14, x + w / 2 + 14, y1 + 14), 50, 50), paint((30, 14, 30), 0.8))
    top = y1 - (y1 - y0) * lvl
    cv.c.save()
    cv.c.clipRRect(skia.RRect.MakeRectXY(skia.Rect.MakeLTRB(x - w / 2, y0, x + w / 2, y1), 40, 40), doAntiAlias=True)
    cv.c.drawRect(skia.Rect.MakeLTRB(x - w / 2, top, x + w / 2, y1), lin(x - w / 2, 0, x + w / 2, 0, [(110, 200, 40), (190, 255, 110), (90, 170, 30)]))
    cv.c.drawRect(skia.Rect.MakeLTRB(x - w / 2, top - 6 + 6 * math.sin(A.t * 6), x + w / 2, top + 10), paint((230, 255, 190), 0.8))
    cv.c.restore()
    text(cv, x, y1 + 90, "CAFFEINE", 66, rgb=(255, 255, 255), font=FONT)
    text(cv, x, top - 30, f"{round(lvl * 100)}%", 74, rgb=(255, 255, 255), font=FONT)


def s06(cv, A):
    body_bg(cv, A.t, night=0.95, seed=13)
    h = A.w("hour")
    liver(cv, LX, LY + 80, 1.1, t=A.t, expr="shock" if A.t > h - 0.1 else "worried", talk=talking(A), blink=A.blink(1.9),
          arms=("up", "up") if A.t > h - 0.1 else ("down", "down"), look=(0, -0.9))
    if A.t > h - 0.08:
        k = out_back(ease((A.t - h + 0.08) / 0.22), 2.4)
        cv.c.save()
        cv.c.translate(720, 860)
        cv.c.scale(0.2 + 0.8 * k, 0.2 + 0.8 * k)
        stamp(cv, 0, 0, 1.0, "-1 HOUR", "OF SLEEP", rgb=(255, 80, 90), ink=(255, 255, 255), ang=-5, size=220)
        cv.c.restore()
    source_line(cv, "Drake et al., J Clin Sleep Med, 2013", a=A.ramp(0.3, 0.7), y=1700)


def s07(cv, A):
    body_bg(cv, A.t, night=0.3, seed=15)
    al = A.w("alarm")
    ring = A.ramp(al - 0.2, al)
    clock_prop(cv, 1080, 860, 160, 5, 0, ring=ring, t=A.t)
    liver(cv, 600, LY + 60, 1.12, t=A.t, expr="dead", talk=talking(A), blink=A.blink(0.3, 1.8), arms=("down", "down"),
          sweat=0.8, tilt=-6 + 2 * A.osc(2.6), sq=0.95)
    if A.t > al:
        k = out_back(ease((A.t - al) / 0.22), 2.2)
        cv.c.save()
        cv.c.translate(1080, 1150)
        cv.c.scale(0.3 + 0.7 * k, 0.3 + 0.7 * k)
        stamp(cv, 0, 0, 0.8, "2 HRS", "TILL THE ALARM", ang=6, size=200)
        cv.c.restore()


def s08(cv, A):
    body_bg(cv, A.t, night=0.85)
    an = A.w("another")
    # the can sinks into view at the top on "another", ending where scene 1's can starts
    k = ease((A.t - an + 0.2) / 0.8)
    can(cv, 1090, -400 + 160 * k, 1.0, ang=14, open_=True)
    look_up = A.ramp(an - 0.4, an)
    liver(cv, LX, LY, LS, t=A.t, expr="tired" if look_up < 0.5 else "shock", talk=talking(A), blink=A.blink(0.9),
          look=(0.9 * look_up, -0.7 * look_up), arms=("down", "down") if look_up < 0.5 else ("up", "up"))


SCENES = {i: globals()[f"s{i:02d}"] for i in range(1, 9)}


def draw(i, A=None, scale=1.0):
    cv = Canvas(scale=scale)
    SCENES[i](cv, A or Anim())
    return cv.finish(paper=0)


if __name__ == "__main__":
    from PIL import Image
    want = [int(a) for a in sys.argv[1:]] or list(SCENES)
    ART.mkdir(exist_ok=True)
    for i in want:
        Image.fromarray(draw(i, Anim(t=1.6, dur=4.0, hit=1.4))).save(ART / f"{i:02d}.png", optimize=True)
        print(f"art/{i:02d}.png")
