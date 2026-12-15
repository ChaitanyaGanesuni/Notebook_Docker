"""Inside You: soft-3D organ characters drawn in code (skia), for toon-short animated scenes.

The look: a glossy, gradient-shaded body with a rim light, a specular highlight, an ambient-occlusion
contact shadow, big eyes with catchlights, and a talking mouth. It reads like a 3D render at feed size,
and every part can move from frame to frame (blink, talk, squash, sweat, arms).

    from organs import *
    body_bg(cv, A.t)
    liver(cv, 720, 1250, 1.0, t=A.t, expr="shock", talk=A.talk(), blink=A.blink(1))
"""
import math
import os
import sys

import numpy as np
import skia

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", ".claude", "skills", "toon-short", "scripts"))
from stickdraw import (Canvas, Anim, color, paint, lin, rad, mix, light, dark, text, W, H)  # noqa: E402

FONT = os.path.join(os.path.dirname(__file__), "fonts", "cond.ttf")


# ------------------------------------------------------------------ shapes
def smooth_path(pts, close=True, k=0.5):
    """A Catmull-Rom curve through pts, as a skia path."""
    p = skia.Path()
    n = len(pts)
    p.moveTo(*pts[0])
    rng = range(n) if close else range(n - 1)
    for i in rng:
        p0, p1 = pts[(i - 1) % n], pts[i]
        p2, p3 = pts[(i + 1) % n], pts[(i + 2) % n]
        if not close:
            p0 = pts[max(0, i - 1)]
            p3 = pts[min(n - 1, i + 2)]
        c1 = (p1[0] + (p2[0] - p0[0]) * k / 3, p1[1] + (p2[1] - p0[1]) * k / 3)
        c2 = (p2[0] - (p3[0] - p1[0]) * k / 3, p2[1] - (p3[1] - p1[1]) * k / 3)
        p.cubicTo(*c1, *c2, *p2)
    if close:
        p.close()
    return p


def blurred(rgb, a, r, blend=None, stroke=None):
    q = paint(rgb, a, stroke=stroke, blend=blend)
    q.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, max(0.5, r)))
    return q


def glossy(cv, pth, base, x, y, size, rim=(255, 210, 200), gloss=0.85, spec=None):
    """Fill pth like a lit 3D surface. (x, y, size): the body's centre and radius, for the gradients."""
    c = cv.c
    # contact shadow is drawn by the caller (it sits on the floor, not on the body)
    c.drawPath(pth, rad(x - size * 0.35, y - size * 0.45, size * 1.7,
                         [light(base, 0.28), base, dark(base, 0.42)], [0.0, 0.45, 1.0]))
    c.save()
    c.clipPath(pth, doAntiAlias=True)
    # core shadow: a dark band toward the bottom right
    c.drawCircle(x + size * 0.55, y + size * 0.75, size * 0.95, blurred(dark(base, 0.6), 0.45, size * 0.28))
    # rim light: the edge outline, blurred, pushed up-left, screen-blended
    c.save()
    c.translate(-size * 0.025, -size * 0.03)
    c.drawPath(pth, blurred(rim, 0.55, size * 0.05, blend="screen", stroke=size * 0.07))
    c.restore()
    # bounce light from below (warm)
    c.drawCircle(x - size * 0.1, y + size * 1.25, size * 0.7, blurred((255, 150, 120), 0.22, size * 0.25, blend="screen"))
    # inner edge darkening (ambient occlusion on the silhouette)
    c.drawPath(pth, blurred(dark(base, 0.7), 0.35, size * 0.06, stroke=size * 0.05))
    c.restore()
    # specular highlight
    sx, sy, sr = spec or (x - size * 0.42, y - size * 0.42, size * 0.2)
    c.save()
    c.clipPath(pth, doAntiAlias=True)
    c.drawOval(skia.Rect.MakeXYWH(sx - sr * 1.4, sy - sr * 0.7, sr * 2.8, sr * 1.4), blurred((255, 255, 255), 0.55 * gloss, sr * 0.35))
    c.drawOval(skia.Rect.MakeXYWH(sx - sr * 0.45, sy - sr * 0.22, sr * 0.9, sr * 0.44), blurred((255, 255, 255), 0.9 * gloss, sr * 0.08))
    c.restore()


def floor_shadow(cv, x, y, w, a=0.45):
    cv.c.drawOval(skia.Rect.MakeXYWH(x - w / 2, y - w * 0.07, w, w * 0.14), blurred((40, 0, 10), a, w * 0.06))


# ------------------------------------------------------------------ faces
def eye(cv, x, y, r, look=(0.0, 0.0), lid=0.0, lid_angle=0.0, iris=(70, 150, 230), low=0.0):
    """One big cartoon eye. lid 0 open .. 1 shut (upper lid); low raises the lower lid (squint/smile)."""
    c = cv.c
    rect = skia.Rect.MakeXYWH(x - r * 0.86, y - r, r * 1.72, r * 2)
    c.drawOval(skia.Rect.MakeXYWH(x - r * 0.9, y - r * 0.98, r * 1.8, r * 2.08), blurred((60, 0, 10), 0.5, r * 0.12))
    c.drawOval(rect, rad(x - r * 0.3, y - r * 0.4, r * 1.6, [(255, 255, 255), (236, 232, 240), (196, 186, 206)], [0, 0.6, 1]))
    c.save()
    c.clipPath(skia.Path().addOval(rect), doAntiAlias=True)
    ix, iy = x + look[0] * r * 0.32, y + look[1] * r * 0.3 + r * 0.05
    ir = r * 0.6
    c.drawCircle(ix, iy, ir, rad(ix, iy - ir * 0.3, ir * 1.2, [light(iris, 0.35), iris, dark(iris, 0.45)], [0, 0.55, 1]))
    c.drawCircle(ix, iy, ir * 0.5, paint((18, 14, 24)))
    c.drawCircle(ix - ir * 0.32, iy - ir * 0.38, ir * 0.26, paint((255, 255, 255)))
    c.drawCircle(ix + ir * 0.3, iy + ir * 0.3, ir * 0.1, paint((255, 255, 255), 0.85))
    # lids, in the body colour supplied by the caller through cv._lid
    lc = getattr(cv, "_lid", (190, 70, 60))
    if lid > 0.01:
        h = r * 2 * min(1.0, lid)
        c.save()
        c.rotate(lid_angle, x, y - r)
        c.drawRect(skia.Rect.MakeLTRB(x - r * 1.2, y - r * 1.3, x + r * 1.2, y - r + h), lin(0, y - r, 0, y - r + h + 1, [light(lc, 0.15), lc]))
        c.drawLine(x - r * 1.2, y - r + h, x + r * 1.2, y - r + h, paint(dark(lc, 0.5), 1, stroke=r * 0.09))
        c.restore()
    if low > 0.01:
        top = y + r - r * 2 * low
        c.drawOval(skia.Rect.MakeLTRB(x - r * 1.3, top, x + r * 1.3, y + r * 2.2), paint(lc))
    c.restore()
    c.drawOval(rect, paint((60, 10, 20), 0.9, stroke=r * 0.06))


def brow(cv, x, y, r, ang, lift=0.0, rgb=(80, 20, 20)):
    c = cv.c
    c.save()
    c.translate(x, y - r * (1.35 + lift))
    c.rotate(ang)
    c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(-r * 0.8, -r * 0.13, r * 1.6, r * 0.26), r * 0.13, r * 0.13), paint(rgb))
    c.restore()


def mouth(cv, x, y, w, open_=0.3, smile=0.0, rgb=(70, 10, 20)):
    """open_ 0 shut .. 1 wide; smile -1 frown .. 1 grin."""
    c = cv.c
    h = w * (0.08 + 0.55 * open_)
    corner = -smile * w * 0.18
    top = [(x - w / 2, y + corner), (x, y - h * 0.15 + smile * w * 0.06), (x + w / 2, y + corner)]
    bot = (x, y + h + smile * w * 0.1)
    p = skia.Path()
    p.moveTo(*top[0])
    p.quadTo(top[1][0], top[1][1] - h * 0.2, *top[2])
    p.quadTo(bot[0] + w * 0.3, bot[1] + h * 0.3, bot[0], bot[1])
    p.quadTo(bot[0] - w * 0.3, bot[1] + h * 0.3, *top[0])
    p.close()
    c.drawPath(p, paint(rgb))
    if open_ > 0.15:
        c.save()
        c.clipPath(p, doAntiAlias=True)
        c.drawOval(skia.Rect.MakeXYWH(x - w * 0.28, bot[1] - h * 0.45, w * 0.56, h * 0.7), paint((236, 96, 120)))
        c.drawRect(skia.Rect.MakeXYWH(x - w * 0.3, y - h * 0.4, w * 0.6, h * 0.22), paint((250, 248, 244)))
        c.restore()
    c.drawPath(p, paint(dark(rgb, 0.3), 1, stroke=w * 0.03))


EXPR = {   # (lid, lid_angle, low, brow_angle, brow_lift, mouth_open, smile)
    "neutral":  (0.18, 0, 0.0, 0, 0.0, 0.15, 0.2),
    "smug":     (0.42, -6, 0.15, -8, -0.05, 0.1, 0.6),
    "shock":    (0.0, 0, 0.0, 10, 0.35, 0.85, -0.2),
    "worried":  (0.15, 10, 0.0, 16, 0.2, 0.3, -0.5),
    "tired":    (0.55, 6, 0.1, 10, -0.1, 0.12, -0.3),
    "dead":     (0.72, 4, 0.2, 12, -0.15, 0.25, -0.6),
    "angry":    (0.3, -14, 0.1, -20, -0.1, 0.4, -0.5),
    "happy":    (0.1, 0, 0.35, 6, 0.1, 0.45, 0.9),
    "busy":     (0.25, -4, 0.05, -10, 0.0, 0.35, 0.1),
}


def face(cv, x, y, s, expr="neutral", talk=False, blink=False, look=(0, 0), lidc=(190, 70, 60), t=0.0):
    lid, la, low, ba, bl, mo, sm = EXPR[expr]
    if blink:
        lid = 1.0
    cv._lid = lidc
    r = 80 * s
    for side in (-1, 1):
        ex = x + side * 112 * s
        eye(cv, ex, y, r, look, lid, la * side, low=low)
        brow(cv, ex, y, r, ba * side, bl, rgb=dark(lidc, 0.55))
    m_open = mo
    if talk:
        m_open = mo * 0.3 + 0.55 * (0.5 + 0.5 * math.sin(t * 40))
    mouth(cv, x, y + 150 * s, 150 * s, m_open, sm, rgb=dark(lidc, 0.7))
    # cheeks
    for side in (-1, 1):
        cv.c.drawCircle(x + side * 160 * s, y + 92 * s, 34 * s, blurred((255, 120, 140), 0.35, 14 * s))


# ------------------------------------------------------------------ arms
def arm(cv, sx, sy, hx, hy, s, rgb, bend=0.25, glove=(250, 246, 240)):
    """A soft tube from shoulder (sx, sy) to hand (hx, hy) with a round mitten hand."""
    c = cv.c
    mx, my = (sx + hx) / 2, (sy + hy) / 2
    nx, ny = -(hy - sy), (hx - sx)
    L = math.hypot(nx, ny) or 1
    ex, ey = mx + nx / L * bend * L * 0.5, my + ny / L * bend * L * 0.5
    p = skia.Path()
    p.moveTo(sx, sy)
    p.quadTo(ex, ey, hx, hy)
    c.drawPath(p, paint(dark(rgb, 0.45), 1, stroke=58 * s))
    c.drawPath(p, paint(rgb, 1, stroke=46 * s))
    c.drawPath(p, blurred(light(rgb, 0.45), 0.7, 5 * s, stroke=12 * s))
    c.drawCircle(hx + 3 * s, hy + 6 * s, 56 * s, blurred((40, 0, 10), 0.35, 8 * s))
    c.drawCircle(hx, hy, 54 * s, rad(hx - 16 * s, hy - 18 * s, 70 * s, [(255, 255, 255), glove, (196, 190, 196)], [0, 0.5, 1]))
    c.drawCircle(hx, hy, 54 * s, paint((80, 60, 70), 0.8, stroke=4 * s))


# ------------------------------------------------------------------ characters
LIVER = (176, 58, 52)


def liver_path(x, y, s, sq=1.0, t=0.0):
    """Liver silhouette (front view): a big rounded lobe on the viewer's left tapering to the right."""
    wob = 1 + 0.012 * math.sin(t * 2.2)
    pts = [(-330, -40), (-260, -170), (-110, -215), (40, -205), (190, -175), (330, -140), (430, -95),
           (410, -40), (300, 20), (160, 95), (20, 175), (-120, 215), (-250, 190), (-330, 110)]
    return smooth_path([(x + px * s * wob / sq ** 0.5, y + py * s * sq) for px, py in pts])


def liver(cv, x, y, s=1.0, t=0.0, expr="neutral", talk=False, blink=False, look=(0, 0), sq=None,
          arms=("down", "down"), sweat=0.0, tilt=0.0, hands=None, shadow=True, bob=True):
    """The liver narrator. sq: squash/stretch (1 = rest); arms: per side 'down', 'up', 'wave', 'hips', 'point'
    or hands=((lx, ly), (rx, ry)) as offsets from the body centre in unscaled units."""
    c = cv.c
    by = y + (8 * s * math.sin(t * 2.6) if bob else 0)
    sq = sq if sq is not None else 1 + 0.02 * math.sin(t * 2.6)
    if shadow:
        floor_shadow(cv, x, y + 250 * s, 760 * s, 0.4)
    c.save()
    c.rotate(tilt, x, by)
    # arms behind the body edge
    shoulders = ((-300, 40), (300, -60))
    poses = {"down": ((-420, 230), (420, 150)), "up": ((-470, -300), (480, -360)), "hips": ((-400, 120), (400, 60)),
             "wave": ((-430, 230), (500, -330 + 40 * math.sin(t * 12))), "point": ((-420, 230), (560, -120)),
             "shrug": ((-470, -60), (470, -120)), "hold": ((170, 150), (360, 90)), "front": ((170, 150), (360, 90))}
    hl = hands or (poses[arms[0]][0], poses[arms[1]][1])
    front = [a in ("hold", "front") for a in arms]
    for (sxo, syo), (hxo, hyo), bend, f in zip(shoulders, hl, (-0.3, 0.3), front):
        if not f:
            arm(cv, x + sxo * s, by + syo * s, x + hxo * s, by + hyo * s, s, dark(LIVER, 0.05), bend)
    pth = liver_path(x, by, s, sq, t)
    c.drawPath(pth, blurred((60, 0, 10), 0.35, 30 * s))
    glossy(cv, pth, LIVER, x - 60 * s, by - 20 * s, 330 * s, spec=(x - 200 * s, by - 130 * s, 70 * s))
    # gallbladder hint and the falciform groove
    c.drawPath(smooth_path([(x + 60 * s, by - 200 * s), (x + 30 * s, by - 60 * s), (x + 50 * s, by + 80 * s)], close=False),
               blurred(dark(LIVER, 0.5), 0.45, 6 * s, stroke=12 * s))
    face(cv, x - 70 * s, by - 40 * s, s * 0.95, expr, talk, blink, look, lidc=LIVER, t=t)
    for (sxo, syo), (hxo, hyo), bend, f in zip(shoulders, hl, (-0.3, 0.3), front):
        if f:
            arm(cv, x + sxo * s * 0.55, by + (syo + 110) * s, x + hxo * s, by + hyo * s, s, light(LIVER, 0.05), bend * 0.6)
    if sweat > 0:
        for k, (dx, dy) in enumerate(((-330, -170), (230, -190), (380, -120))):
            ph = (t * 1.3 + k * 0.37) % 1.0
            drop(cv, x + dx * s, by + dy * s + ph * 140 * s, 26 * s * sweat, a=min(1, (1 - ph) * 2))
    c.restore()


def drop(cv, x, y, r, a=1.0, rgb=(170, 220, 255)):
    p = skia.Path()
    p.moveTo(x, y - r * 1.9)
    p.cubicTo(x + r * 0.4, y - r * 1.0, x + r, y - r * 0.4, x + r, y + r * 0.2)
    p.cubicTo(x + r, y + r * 1.0, x - r, y + r * 1.0, x - r, y + r * 0.2)
    p.cubicTo(x - r, y - r * 0.4, x - r * 0.4, y - r * 1.0, x, y - r * 1.9)
    cv.c.drawPath(p, rad(x - r * 0.3, y - r * 0.2, r * 1.6, [(255, 255, 255), rgb, dark(rgb, 0.3)], [0, 0.4, 1], alphas=[a, a, a]))
    cv.c.drawCircle(x - r * 0.35, y - r * 0.1, r * 0.22, paint((255, 255, 255), 0.9 * a))


def orb(cv, x, y, r, rgb=(150, 255, 70), a=1.0, bolt=True):
    """A caffeine 'molecule': a glossy lime sphere with a lightning bolt."""
    c = cv.c
    c.drawCircle(x, y, r * 1.6, blurred(rgb, 0.25 * a, r * 0.6, blend="screen"))
    c.drawCircle(x, y, r, rad(x - r * 0.35, y - r * 0.4, r * 1.5, [light(rgb, 0.6), rgb, dark(rgb, 0.5)], [0, 0.45, 1], alphas=[a] * 3))
    if bolt:
        b = [(0.1, -0.6), (-0.35, 0.08), (-0.02, 0.08), (-0.12, 0.62), (0.36, -0.1), (0.04, -0.1)]
        p = skia.Path()
        p.moveTo(x + b[0][0] * r, y + b[0][1] * r)
        for bx, by_ in b[1:]:
            p.lineTo(x + bx * r, y + by_ * r)
        p.close()
        c.drawPath(p, paint((30, 60, 10), 0.8 * a))
    c.drawOval(skia.Rect.MakeXYWH(x - r * 0.62, y - r * 0.7, r * 0.6, r * 0.34), blurred((255, 255, 255), 0.8 * a, r * 0.06))


def can(cv, x, y, s=1.0, ang=0.0, rgb=(120, 230, 60), accent=(30, 34, 44), open_=False):
    """A generic energy drink can (no brand): dark body, lime lightning bolt, aluminium top."""
    c = cv.c
    w, h = 250 * s, 430 * s
    c.save()
    c.rotate(ang, x, y)
    c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x - w / 2, y - h / 2, w, h), 26 * s, 26 * s),
                lin(x - w / 2, 0, x + w / 2, 0, [dark(rgb, 0.5), light(rgb, 0.35), rgb, dark(rgb, 0.6)], [0, 0.28, 0.6, 1]))
    # bolt
    b = [(0.18, -0.34), (-0.26, 0.04), (-0.02, 0.04), (-0.16, 0.36), (0.28, -0.04), (0.04, -0.04)]
    p = skia.Path()
    p.moveTo(x + b[0][0] * w * 1.6, y + b[0][1] * h * 0.9)
    for bx, by_ in b[1:]:
        p.lineTo(x + bx * w * 1.6, y + by_ * h * 0.9)
    p.close()
    c.drawPath(p, paint((255, 255, 255), 1, stroke=16 * s))
    c.drawPath(p, lin(x, y - h * 0.3, x, y + h * 0.3, [light(accent, 0.2), accent]))
    # metal rims
    for yy, hh in ((y - h / 2, 34 * s), (y + h / 2 - 30 * s, 30 * s)):
        c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x - w / 2 + 4 * s, yy, w - 8 * s, hh), 12 * s, 12 * s),
                    lin(x - w / 2, 0, x + w / 2, 0, [(120, 124, 132), (240, 242, 246), (170, 174, 182), (90, 94, 102)], [0, 0.3, 0.6, 1]))
    c.drawOval(skia.Rect.MakeXYWH(x - w / 2 + 6 * s, y - h / 2 - 16 * s, w - 12 * s, 34 * s), paint((210, 214, 222)))
    c.drawOval(skia.Rect.MakeXYWH(x - w / 2 + 22 * s, y - h / 2 - 10 * s, w - 44 * s, 22 * s), paint((150, 154, 162)))
    c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x - 26 * s, y - h / 2 - 14 * s, 52 * s, 16 * s), 8 * s, 8 * s),
                paint((230, 232, 238)))
    if open_:
        c.drawOval(skia.Rect.MakeXYWH(x + 12 * s, y - h / 2 - 10 * s, 40 * s, 14 * s), paint((20, 20, 24)))
    # spec streak
    c.drawRect(skia.Rect.MakeXYWH(x - w * 0.3, y - h * 0.42, w * 0.08, h * 0.84), blurred((255, 255, 255), 0.35, 6 * s))
    c.restore()


def clock_prop(cv, x, y, r, hour, minute, ring=0.0, t=0.0):
    """A cartoon alarm clock showing hour:minute. ring > 0 shakes it."""
    c = cv.c
    jig = ring * 10 * math.sin(t * 60)
    c.save()
    c.rotate(jig, x, y)
    for side in (-1, 1):
        c.drawCircle(x + side * r * 0.62, y - r * 0.95, r * 0.3, rad(x + side * r * 0.62, y - r * 1.05, r * 0.4, [(255, 230, 120), (220, 160, 40)]))
    c.drawCircle(x, y, r * 1.08, rad(x - r * 0.4, y - r * 0.4, r * 1.6, [(255, 120, 110), (220, 40, 50), (130, 10, 30)], [0, 0.5, 1]))
    c.drawCircle(x, y, r * 0.88, rad(x - r * 0.3, y - r * 0.3, r, [(255, 255, 255), (232, 230, 236)]))
    for k in range(12):
        a = k * math.pi / 6
        c.drawLine(x + math.sin(a) * r * 0.72, y - math.cos(a) * r * 0.72, x + math.sin(a) * r * 0.8, y - math.cos(a) * r * 0.8,
                   paint((40, 30, 40), 1, stroke=r * 0.05))
    ha = (hour % 12 + minute / 60) * math.pi / 6
    ma = minute * math.pi / 30
    c.drawLine(x, y, x + math.sin(ha) * r * 0.45, y - math.cos(ha) * r * 0.45, paint((30, 24, 30), 1, stroke=r * 0.09))
    c.drawLine(x, y, x + math.sin(ma) * r * 0.68, y - math.cos(ma) * r * 0.68, paint((30, 24, 30), 1, stroke=r * 0.06))
    c.drawCircle(x, y, r * 0.07, paint((220, 40, 50)))
    if ring:
        for side in (-1, 1):
            for k in range(3):
                a = -0.5 + k * 0.5
                L0, L1 = r * 1.35, r * 1.6
                c.drawLine(x + side * math.cos(a) * L0, y + math.sin(a) * L0, x + side * math.cos(a) * L1, y + math.sin(a) * L1,
                           paint((255, 240, 120), ring, stroke=r * 0.07))
    c.restore()


# ------------------------------------------------------------------ world
def body_bg(cv, t=0.0, night=0.0, seed=3, drift=0.0):
    """Inside the body: a warm flesh-pink cave with soft out-of-focus cells drifting. night darkens it (0..1)."""
    c = cv.c
    top, mid, bot = (122, 26, 54), (196, 64, 82), (92, 14, 40)
    if night:
        top, mid, bot = mix(top, (30, 10, 46), night), mix(mid, (88, 30, 92), night), mix(bot, (20, 6, 30), night)
    c.drawRect(skia.Rect.MakeLTRB(-300, -300, W + 300, H + 300), lin(0, 0, 0, H, [top, mid, bot], [0, 0.55, 1]))
    rnd = np.random.default_rng(seed)
    for k in range(26):
        depth = rnd.uniform(0.2, 1.0)
        x0 = rnd.uniform(-200, W + 200)
        y0 = rnd.uniform(0, H)
        r = rnd.uniform(40, 170) * (0.5 + depth)
        x = (x0 + t * 22 * depth + drift * depth) % (W + 400) - 200
        y = y0 + 40 * math.sin(t * 0.6 + k)
        col = mix((255, 140, 150), (255, 210, 190), rnd.uniform())
        c.drawCircle(x, y, r, blurred(col, 0.10 + 0.12 * depth, r * (0.5 - 0.3 * depth)))
        c.drawCircle(x, y, r * 0.86, blurred(col, 0.06 + 0.06 * depth, r * 0.12, stroke=r * 0.1))
    # tissue folds left and right, framing the centre
    for side in (-1, 1):
        xs = 0 if side < 0 else W
        pts = [(xs + side * -40 * 0, y) for y in (0,)]  # placeholder for clarity
        p = skia.Path()
        p.moveTo(xs - side * 0, -100)
        for k in range(9):
            y = -100 + k * 360
            p.quadTo(xs - side * (160 + 70 * math.sin(k * 1.7 + t * 0.4)), y + 180, xs - side * (90 + 40 * math.cos(k)), y + 360)
        p.lineTo(xs + side * 300, H + 200)
        p.lineTo(xs + side * 300, -100)
        p.close()
        c.drawPath(p, lin(xs, 0, xs - side * 220, 0, [dark(bot, 0.2), mix(mid, bot, 0.5)], alphas=[0.85, 0.55]))
        c.drawPath(p, blurred((255, 160, 160), 0.18, 16, stroke=10, blend="screen"))


def vessel(cv, y, h, t=0.0, flow=None, rgb=(170, 30, 50), n=10, speed=260, seed=4, orb_rgb=(150, 255, 70)):
    """A horizontal blood vessel across the frame at y, height h, with orbs flowing through it."""
    c = cv.c
    c.drawRect(skia.Rect.MakeLTRB(-300, y - h / 2, W + 300, y + h / 2),
               lin(0, y - h / 2, 0, y + h / 2, [dark(rgb, 0.4), light(rgb, 0.25), rgb, dark(rgb, 0.55)], [0, 0.3, 0.6, 1]))
    c.drawRect(skia.Rect.MakeLTRB(-300, y - h * 0.34, W + 300, y - h * 0.28), blurred((255, 220, 220), 0.35, 8, blend="screen"))
    rnd = np.random.default_rng(seed)
    for k in range(n):
        x = (rnd.uniform(0, W + 400) + t * speed) % (W + 400) - 200
        yy = y + rnd.uniform(-0.28, 0.28) * h
        if flow is None or k < flow:
            orb(cv, x, yy, h * 0.16)
        else:
            c.drawOval(skia.Rect.MakeXYWH(x - h * 0.16, yy - h * 0.08, h * 0.32, h * 0.16), rad(x, yy, h * 0.2, [(240, 80, 90), (170, 20, 40)]))


def stamp(cv, x, y, s, label, sub=None, rgb=(255, 222, 60), ink=(26, 23, 21), ang=-6, a=1.0, size=200):
    """A big bold label on a tilted card (for numbers and the turn)."""
    c = cv.c
    f = skia.Font(skia.Typeface.MakeFromFile(FONT), size * s)
    w = f.measureText(label)
    pad = 40 * s
    c.save()
    c.rotate(ang, x, y)
    rect = skia.Rect.MakeXYWH(x - w / 2 - pad, y - size * s * 0.78, w + pad * 2, size * s * 1.0)
    c.drawRRect(skia.RRect.MakeRectXY(rect.makeOffset(10 * s, 14 * s), 22 * s, 22 * s), blurred((20, 0, 10), 0.5 * a, 14 * s))
    c.drawRRect(skia.RRect.MakeRectXY(rect, 22 * s, 22 * s), paint(rgb, a))
    c.drawString(label, x - w / 2, y + size * s * 0.02, f, paint(ink, a))
    if sub:
        f2 = skia.Font(skia.Typeface.MakeFromFile(FONT), 62 * s)
        w2 = f2.measureText(sub)
        c.drawString(sub, x - w2 / 2, y + size * s * 0.5, f2, paint((255, 255, 255), a))
    c.restore()


def source_line(cv, s, a=1.0, y=1640):
    """A small source credit in the picture, under the action and above the captions."""
    f = skia.Font(skia.Typeface.MakeFromFile(FONT), 50)
    w = f.measureText(s)
    cv.c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(W / 2 - w / 2 - 24, y - 50, w + 48, 70), 14, 14), paint((20, 10, 20), 0.6 * a))
    cv.c.drawString(s, W / 2 - w / 2, y, f, paint((255, 255, 255), 0.92 * a))


def ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def out_back(x, k=1.7):
    x = max(0.0, min(1.0, x)) - 1
    return 1 + x * x * ((k + 1) * x + k)
