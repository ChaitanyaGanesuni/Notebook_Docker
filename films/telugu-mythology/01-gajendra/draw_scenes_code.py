#!/usr/bin/env python3
"""Gajendra Moksham: animated scenes drawn in code (the free route), first the hook.

    python3 draw_scenes_code.py 1 2 3   # a still of each scene (art/NN.png). The free fallback; draw_scenes.py uses it
                                        # for any scene that has no AI picture in art/ai/.

Gajendra always faces RIGHT; the crocodile holds his rear (left) leg from the water. Night and moonlight for
the struggle, gold for Trikuta. No blood and no wounds: the fight is water, strain and splashes.

  1  hook        night lake: the elephant strains, trunk up; jaws on his rear leg; splashes on "మొసలితో".
  2  Trikuta     three golden peaks in a milky sea; Gajendra leads his herd along the shore.   -> whip right
  3  the lake    he drinks among lotuses; a dark shape rises; the jaws close on "పట్టుకుంది".
"""
import math
import pathlib
import random
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2] / ".claude" / "skills" / "toon-short" / "scripts"))
import stickdraw  # noqa: E402
from stickdraw import *  # noqa: E402,F403

ART = HERE / "art"
ANIMATED = True

GREY = (124, 126, 140)
NIGHT = [(14, 18, 44), (30, 46, 86), (58, 84, 118)]
GOLD = [(70, 60, 110), (220, 140, 90), (250, 206, 130)]
WATER_N = ((40, 70, 96), (12, 24, 40))
WATER_D = ((96, 170, 178), (30, 84, 104))


def animated(i):
    return i in SCENES


def lerp(a, b, k):
    return a + (b - a) * k


# ------------------------------------------------------------------ characters
def elephant(cv, x, ground, h, dir=1, trunk_up=0.0, sway=0.0, ear=0.0, body=GREY, crown=True, eye_close=0.0,
             drink=0.0, step=None):
    """A shaded side-view elephant. h = shoulder height. trunk_up 0 (hanging) .. 1 (raised high);
    drink 0..1 curls the trunk down to the water; step = walk phase (radians) or None."""
    c = cv.c
    c.save()
    c.translate(x, ground)
    c.scale(dir, 1)
    c.rotate(sway * 4)
    u = h
    lx, ly = -0.6, -0.8                                   # light from top-left
    dk, lt = dark(body, 0.35), light(body, 0.18)

    def leg(px, far, ph):
        lift = 0.0 if step is None else max(0.0, math.sin(step + ph)) * 0.08 * u
        sw = 0.0 if step is None else math.sin(step + ph) * 0.06 * u
        col = dark(body, 0.22) if far else body
        r = skia.RRect.MakeRectXY(skia.Rect.MakeLTRB(px * u - 0.1 * u + sw, -0.5 * u, px * u + 0.1 * u + sw, -lift),
                                  0.07 * u, 0.07 * u)
        c.drawRRect(r, lin(px * u - 0.1 * u, 0, px * u + 0.1 * u, 0, [lt if not far else col, dark(col, 0.25)]))
        for k in range(3):                                 # toenails
            c.drawCircle(px * u - 0.055 * u + k * 0.055 * u + sw, -lift - 0.02 * u, 0.022 * u, paint((226, 220, 200), 0.9))

    leg(-0.34, True, 0.0); leg(0.30, True, math.pi)
    # body
    bp = paint(); bp.setShader(skia.GradientShader.MakeRadial(skia.Point(-0.2 * u, -0.95 * u), 1.0 * u,
                                                              [color(lt), color(body), color(dk)], [0.0, 0.5, 1.0]))
    c.drawOval(skia.Rect.MakeLTRB(-0.66 * u, -1.12 * u, 0.6 * u, -0.38 * u), bp)
    # tail
    c.drawPath(path([(-0.62 * u, -0.9 * u), (-0.74 * u, -0.6 * u + sway * 20), (-0.72 * u, -0.5 * u)], close=False),
               paint(dk, stroke=0.03 * u))
    leg(-0.48, False, math.pi); leg(0.16, False, 0.0)
    # royal cloth on the back
    if crown:
        cl = path([(-0.25 * u, -1.1 * u), (0.25 * u, -1.1 * u), (0.3 * u, -0.72 * u), (-0.3 * u, -0.72 * u)])
        c.drawPath(cl, lin(0, -1.1 * u, 0, -0.72 * u, [(190, 40, 52), (128, 20, 36)]))
        c.drawPath(path([(-0.3 * u, -0.72 * u), (0.3 * u, -0.72 * u)], close=False), paint((240, 196, 90), stroke=0.025 * u))
        for k in range(7):
            c.drawCircle(-0.27 * u + k * 0.09 * u, -0.69 * u, 0.018 * u, paint((246, 206, 100)))
    # head
    hx, hy = 0.62 * u, -0.98 * u
    hp = paint(); hp.setShader(skia.GradientShader.MakeRadial(skia.Point(hx - 0.1 * u, hy - 0.12 * u), 0.42 * u,
                                                              [color(lt), color(body), color(dk)], [0.0, 0.55, 1.0]))
    c.drawCircle(hx, hy, 0.3 * u, hp)
    # tusk: one curved, tapering ivory horn from the mouth, forward and slightly up at the tip
    for k in range(10):
        t0, t1 = k / 10, (k + 1) / 10
        def tq(t):
            a0, a1, a2 = (hx + 0.14 * u, hy + 0.17 * u), (hx + 0.3 * u, hy + 0.36 * u), (hx + 0.44 * u, hy + 0.24 * u)
            return ((1 - t) ** 2 * a0[0] + 2 * (1 - t) * t * a1[0] + t * t * a2[0],
                    (1 - t) ** 2 * a0[1] + 2 * (1 - t) * t * a1[1] + t * t * a2[1])
        c.drawLine(*tq(t0), *tq(t1), paint(lerp_col((236, 226, 200), (252, 248, 236), t0), stroke=(0.05 - 0.035 * t0) * u))
    # trunk: a tapered curve; raised trumpets up, hanging falls to the ground, drink curls to the water
    root = (hx + 0.2 * u, hy + 0.1 * u)
    if drink:
        tip = (lerp(hx + 0.42 * u, hx + 0.3 * u, drink), lerp(-0.25 * u, 0.02 * u, drink))
        mid = (hx + 0.48 * u, lerp(hy + 0.4 * u, hy + 0.5 * u, drink))
    else:
        tip = (lerp(hx + 0.36 * u, hx + 0.3 * u, trunk_up), lerp(-0.12 * u, hy - 0.72 * u, trunk_up))
        mid = (lerp(hx + 0.42 * u, hx + 0.62 * u, trunk_up), lerp(hy + 0.45 * u, hy - 0.05 * u, trunk_up))
    n = 16
    for k in range(n):
        t0, t1 = k / n, (k + 1) / n
        def q(t):
            return ((1 - t) ** 2 * root[0] + 2 * (1 - t) * t * mid[0] + t * t * tip[0],
                    (1 - t) ** 2 * root[1] + 2 * (1 - t) * t * mid[1] + t * t * tip[1])
        a, b = q(t0), q(t1)
        wdt = (0.15 - 0.1 * t0) * u
        c.drawLine(*a, *b, paint(lerp_col(body, dk, t0 * 0.5), stroke=wdt))
        if k % 2 == 0 and k > 2:                       # wrinkles
            c.drawLine(a[0] - wdt * 0.35, a[1], a[0] + wdt * 0.35, a[1], paint(dk, 0.45, stroke=0.008 * u))
    # tusk

    # ear (flaps with `ear`)
    ew = 0.24 * u * (1 + 0.12 * ear)
    c.drawOval(skia.Rect.MakeLTRB(hx - 0.28 * u - ew * 0.3, hy - 0.22 * u, hx - 0.28 * u + ew, hy + 0.3 * u),
               lin(hx - 0.3 * u, 0, hx, 0, [dark(body, 0.3), lerp_col(body, (200, 140, 140), 0.25)]))
    # forehead ornament (a king)
    if crown:
        c.drawPath(path([(hx - 0.06 * u, hy - 0.29 * u), (hx + 0.18 * u, hy - 0.24 * u), (hx + 0.22 * u, hy - 0.02 * u),
                         (hx + 0.06 * u, hy + 0.04 * u)]), lin(hx, hy - 0.3 * u, hx, hy, [(250, 214, 110), (200, 140, 40)]))
        c.drawCircle(hx + 0.1 * u, hy - 0.13 * u, 0.035 * u, paint((210, 40, 60)))
    # eye
    ey = hy - 0.02 * u
    c.drawOval(skia.Rect.MakeLTRB(hx + 0.08 * u, ey - 0.03 * u, hx + 0.15 * u, ey + 0.03 * u), paint((248, 244, 236)))
    c.drawCircle(hx + 0.12 * u, ey, 0.022 * u, paint(INK))
    c.drawCircle(hx + 0.125 * u, ey - 0.008 * u, 0.007 * u, paint((255, 255, 255)))
    if eye_close:
        c.drawRect(skia.Rect.MakeLTRB(hx + 0.07 * u, ey - 0.04 * u, hx + 0.16 * u, ey - 0.04 * u + 0.08 * u * eye_close),
                   paint(body))
    c.drawLine(hx + 0.07 * u, ey - 0.045 * u, hx + 0.16 * u, ey - 0.03 * u, paint(dk, stroke=0.012 * u))
    c.restore()


def lerp_col(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def crocodile(cv, x, y, s, dir=1, open_=0.0, a=1.0):
    """Crocodile head breaking the surface at (x, y), snout pointing `dir`. open_ 0..1 opens the jaws."""
    c = cv.c
    c.save(); c.translate(x, y); c.scale(dir * s, s * 1.35)
    G, D = (66, 96, 64), (34, 52, 36)
    ang = -0.45 * open_
    # lower jaw
    c.save(); c.rotate(math.degrees(-ang) * 0.4)
    c.drawPath(path([(-60, 0), (320, 10), (330, 30), (-60, 40)]), lin(0, 0, 0, 40, [(200, 190, 140), D], alphas=[a, a]))
    for k in range(9):
        c.drawPath(path([(10 + k * 34, 4), (24 + k * 34, -14), (34 + k * 34, 6)]), paint((246, 240, 220), a))
    c.restore()
    # upper jaw
    c.save(); c.rotate(math.degrees(ang))
    c.drawPath(path([(-80, -70), (40, -64), (330, -10), (330, 6), (-80, 10)]), lin(0, -70, 0, 6, [G, D], alphas=[a, a]))
    for k in range(9):
        c.drawPath(path([(14 + k * 34, 0), (26 + k * 34, 16), (36 + k * 34, 0)]), paint((246, 240, 220), a))
    for k in range(6):
        c.drawCircle(60 + k * 40, -40 + k * 5, 7, paint(D, a))        # scales
    c.drawCircle(-30, -78, 22, paint(G, a)); c.drawCircle(-24, -82, 9, paint((230, 200, 60), a))  # eye bump, eye
    c.drawCircle(-22, -82, 4, paint(INK, a))
    c.drawCircle(316, -16, 8, paint(D, a))                             # nostril
    c.restore()
    c.restore()


def lotus(cv, x, y, s, open_=1.0, rgb=(240, 140, 170)):
    c = cv.c
    for k in range(-3, 4):
        ang = k * (0.32 + 0.12 * open_)
        L = s * (1.0 - 0.12 * abs(k))
        px, py = x + math.sin(ang) * L * 0.55, y - math.cos(ang) * L * 0.55
        c.save(); c.translate(px, py); c.rotate(math.degrees(ang))
        c.drawOval(skia.Rect.MakeLTRB(-s * 0.16, -L * 0.5, s * 0.16, L * 0.5),
                   lin(0, -L * 0.5, 0, L * 0.5, [light(rgb, 0.5), rgb, dark(rgb, 0.2)]))
        c.restore()
    c.drawCircle(x, y - s * 0.15, s * 0.12, paint((250, 210, 90)))


def pad(cv, x, y, r, rgb=(48, 104, 62)):
    c = cv.c
    c.drawOval(skia.Rect.MakeLTRB(x - r, y - r * 0.3, x + r, y + r * 0.3), paint(rgb))
    c.drawPath(path([(x, y), (x + r, y - r * 0.08), (x + r, y + r * 0.08)]), paint(dark(rgb, 0.3)))


def lake(cv, y0, y1, cols, t=0.0, a=1.0, seed=3):
    cv.c.drawRect(skia.Rect.MakeLTRB(0, y0, cv.w, y1), lin(0, y0, 0, y1, list(cols), alphas=[a, min(1.0, a + 0.1)]))
    rnd = random.Random(seed)
    for _ in range(70):
        yy = rnd.uniform(y0 + 10, y1); k = (yy - y0) / (y1 - y0)
        xx = (rnd.uniform(0, cv.w) + 40 * math.sin(t * 0.8 + yy * 0.01)) % cv.w
        cv.c.drawLine(xx, yy, xx + 30 + 120 * k, yy, paint((255, 255, 255), 0.08 + 0.12 * k, stroke=2 + 3 * k))


def splash(cv, x, y, s, t, seed=1, a=1.0):
    """Drops thrown up and falling back (t = seconds since the splash)."""
    if t < 0 or t > 1.2:
        return
    rnd = random.Random(seed)
    for _ in range(26):
        vx, vy = rnd.uniform(-1, 1) * 420, rnd.uniform(-1.4, -0.5) * 900
        px, py = x + vx * t * s, y + (vy * t + 1300 * t * t) * s
        if py < y + 20:
            cv.c.drawCircle(px, py, rnd.uniform(6, 16) * s, paint((220, 236, 246), a * (1 - t / 1.2)))


def ring(cv, x, y, r, a):
    cv.c.drawOval(skia.Rect.MakeLTRB(x - r, y - r * 0.22, x + r, y + r * 0.22), paint((220, 236, 246), a, stroke=6))


def trikuta(cv, y, cols=((120, 96, 120), (200, 150, 110)), glow_=0.0, forest=None, seed=11):
    """Three ragged peaks (Trikuta), the middle one tallest, with an optional forest on the lower slopes."""
    c = cv.c
    rnd = random.Random(seed)
    for px, ph, pw in [(300, 700, 560), (1140, 640, 540), (740, 940, 640)]:
        pts = [(px - pw, y)]
        n = 24
        for k in range(1, n):
            u = k / n
            xx = px - pw + 2 * pw * u
            prof = (1 - abs(2 * u - 1)) ** 0.8 * (0.85 + 0.15 * math.sin(u * 9 + seed))                      # a rounded, not straight, slope
            yy = y - ph * prof + rnd.uniform(-1, 1) * 30 * prof
            pts.append((xx, yy))
        pts.append((px + pw, y))
        c.drawPath(path(pts), lin(0, y - ph, 0, y, [light(cols[1], 0.12 + glow_ * 0.25), cols[0]]))
        shade = [pts[len(pts) // 2]] + pts[len(pts) // 2 + 1:] + [(px + pw * 0.15, y)]
        c.drawPath(path(shade), paint(dark(cols[0], 0.3), 0.4))
    if forest:
        canopy(cv, y - 40, forest, seed=seed, r=70, x0=-40, x1=cv.w + 40)


# ------------------------------------------------------------------ scenes
def s01(cv, A):
    """Hook: night lake, the struggle. Splash and trumpet on the hit word."""
    sky(cv, NIGHT)
    stars(cv, n=140, y1=900, t=A.t)
    moon(cv, 1100, 420, 110, rgb=(236, 232, 214), halo=3.0)
    trikuta(cv, 1380, cols=((30, 38, 66), (66, 78, 116)), forest=(20, 34, 40))
    lake(cv, 1340, 2560, WATER_N, t=A.t, a=1.0)
    hit = A.w("మొసలితో")
    pull = 0.5 + 0.5 * A.osc(1.6)                       # tug of war
    x = 760 + 30 * pull
    elephant(cv, x, 1760, 560, trunk_up=0.6 + 0.4 * A.ramp(hit - 0.3, hit), sway=-0.6 + 0.5 * pull,
             ear=A.osc(0.9), eye_close=0.4)
    crocodile(cv, x - 259 - 560, 1575, 1.75, dir=1, open_=0.12)
    lake(cv, 1560, 2560, WATER_N, t=A.t, a=0.78, seed=9)  # water in front, over the legs
    for k, (px, py) in enumerate([(220, 1900), (1240, 2000), (420, 2240)]):
        pad(cv, px, py, 90); lotus(cv, px + 30, py - 10, 90)
    splash(cv, x - 260, 1580, 1.0, A.t - hit, seed=2)
    splash(cv, x + 200, 1590, 0.8, A.t - hit - 0.1, seed=5)
    for k in range(3):
        r = ((A.t * 140 + k * 160) % 480)
        ring(cv, x - 180, 1590, 120 + r, 0.4 * (1 - r / 480))


def s02(cv, A):
    """Trikuta in gold; Gajendra leads his herd along the shore, walking right."""
    sky(cv, GOLD)
    sun(cv, 1150, 820, 110, rgb=(255, 228, 170), halo=5.0)
    trikuta(cv, 1500, cols=((150, 108, 96), (240, 186, 120)), glow_=0.6, forest=(86, 112, 60))
    lake(cv, 1640, 2560, ((240, 222, 196), (150, 186, 196)), t=A.t)   # the milky sea in evening light
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 1480, 1440, 1660), lin(0, 1480, 0, 1660, [(150, 150, 90), (190, 170, 120)]))
    walk = A.t * 2.6
    for k, (dx, hh) in enumerate([(-520, 360), (-880, 330), (-1180, 300)]):
        elephant(cv, 760 + dx * 0.8 + 40 * A.t, 1640, hh * 0.85, crown=False, step=walk + k, trunk_up=0.1, body=(132, 130, 140))
    ramp = A.ramp(A.w("గజేంద్రుడివి") - 0.2, A.w("గజేంద్రుడివి") + 0.3)
    elephant(cv, 720 + 40 * A.t, 1660, 440, step=walk, trunk_up=0.2 + 0.6 * ramp, ear=A.osc(1.2))


def s03(cv, A):
    """He drinks among the lotuses; a shadow rises; the jaws close on 'పట్టుకుంది'."""
    sky(cv, [(90, 120, 150), (150, 170, 170), (200, 190, 160)])
    trikuta(cv, 1300, cols=((84, 100, 104), (150, 160, 150)), forest=(50, 84, 66))
    lake(cv, 1250, 2560, WATER_D, t=A.t)
    hit = A.w("పట్టుకుంది")
    rise = A.ramp(hit - 2.2, hit)
    # the shadow under the water, moving toward the leg
    sx = lerp(150, 420, rise)
    cv.c.drawOval(skia.Rect.MakeLTRB(sx - 300, 1900 - 60, sx + 300, 1900 + 60), paint((10, 30, 40), 0.55 * rise, blur=30))
    snap = A.ramp(hit - 0.15, hit + 0.05)
    elephant(cv, 760, 1780, 560, drink=1.0 - snap, trunk_up=0.9 * snap, sway=-0.4 * snap, eye_close=0.0)
    if snap > 0:
        crocodile(cv, 501 - 560, 1615, 1.75, open_=0.6 * (1 - snap) + 0.1, a=snap)
    lake(cv, 1640, 2560, WATER_D, t=A.t, a=0.72, seed=7)
    for px, py in [(1180, 1760), (240, 2150), (1100, 2300)]:
        pad(cv, px, py, 80); lotus(cv, px + 20, py - 8, 80, open_=0.8)
    splash(cv, 500, 1600, 1.1, A.t - hit, seed=3)


SCENES = {1: s01, 2: s02, 3: s03}
TINT = {1: ((150, 170, 230), 0.12)}


def draw(i, A=None, scale=1.0):
    cv = Canvas(scale=scale)
    A = A or Anim()
    stickdraw.ANIM_T = A.t
    SCENES[i](cv, A)
    tint, amt = TINT.get(i, (None, 0.0))
    return cv.finish(tint, amt, paper=4.0, seed=7)


if __name__ == "__main__":
    from PIL import Image
    want = [int(a) for a in sys.argv[1:]] or list(SCENES)
    ART.mkdir(exist_ok=True)
    for i in want:
        Image.fromarray(draw(i)).save(ART / f"{i:02d}.png", optimize=True)
        print(f"art/{i:02d}.png")
