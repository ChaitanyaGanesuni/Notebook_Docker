"""Inside You: soft-3D organ characters drawn in code (skia), for toon-short animated scenes.

The look: a glossy, gradient-shaded body with a rim light, a specular highlight, an ambient-occlusion
contact shadow, big eyes with catchlights, and a talking mouth. It reads like a 3D render at feed size,
and every part can move from frame to frame (blink, talk, squash, sweat, arms).

    from organs import *
    body_bg(cv, A.t, grade="midnight")       # grades: midnight, 12:20, 1am, 3am, turn, dawn, sunrise
    liver(cv, 720, 1250, 1.0, t=A.t, expr="shock", talk=A.talk(), blink=A.blink(1), arms=("up", "up"), sq=0.95)
    knuckle(cv, ...); brain(cv, ...)            # the same parameters, for Shorts #2 and #3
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


# ------------------------------------------------------------------ colour grades
# One grade per clock time, so every scene reads differently at 1/4 size and the night is told by colour:
# midnight navy -> 12:20 blue -> 1 AM indigo -> 3 AM violet -> the turn (grey-blue spotlight) -> 5 AM dawn -> sunrise.
# body_bg(cv, grade=...) stores the grade on the canvas; the characters read it for their rim and bounce light.
GRADES = {
    "midnight": dict(top=(6, 10, 40), mid=(26, 38, 108), bot=(4, 6, 24), cell=(110, 150, 255), fold=(8, 10, 40),
                     rim=(120, 190, 255), bounce=(60, 90, 230), halo=(50, 100, 255), lamp=(0.06, 0.40, (120, 170, 255))),
    "12:20":    dict(top=(6, 20, 56), mid=(24, 78, 150), bot=(4, 12, 34), cell=(100, 210, 255), fold=(6, 18, 46),
                     rim=(130, 230, 255), bounce=(40, 140, 220), halo=(40, 160, 255), lamp=(0.1, 0.35, (110, 220, 255))),
    "1am":      dict(top=(18, 10, 58), mid=(68, 46, 158), bot=(10, 4, 32), cell=(160, 140, 255), fold=(16, 8, 48),
                     rim=(190, 170, 255), bounce=(110, 80, 230), halo=(120, 90, 255), lamp=(0.9, 0.36, (170, 150, 255))),
    "3am":      dict(top=(40, 6, 56), mid=(126, 36, 136), bot=(20, 2, 30), cell=(255, 130, 235), fold=(34, 4, 44),
                     rim=(255, 170, 245), bounce=(200, 70, 200), halo=(220, 80, 255), lamp=(0.1, 0.42, (255, 140, 240))),
    "turn":     dict(top=(10, 12, 18), mid=(46, 56, 72), bot=(4, 6, 10), cell=(160, 180, 210), fold=(8, 10, 14),
                     rim=(225, 235, 255), bounce=(90, 100, 130), halo=(200, 215, 255), spot=True),
    "dawn":     dict(top=(60, 22, 70), mid=(232, 104, 86), bot=(96, 26, 50), cell=(255, 190, 140), fold=(70, 18, 44),
                     rim=(255, 215, 140), bounce=(255, 120, 80), halo=(255, 150, 90), sun=(0.86, 0.30, (255, 200, 120))),
    "sunrise":  dict(top=(250, 150, 80), mid=(255, 196, 120), bot=(214, 92, 70), cell=(255, 245, 200), fold=(200, 90, 60),
                     rim=(255, 250, 200), bounce=(255, 170, 90), halo=(255, 230, 150), sun=(0.80, 0.24, (255, 250, 210)),
                     shafts=True),
}
DEFAULT_GRADE = dict(GRADES["3am"], top=(122, 26, 54), mid=(196, 64, 82), bot=(92, 14, 40), cell=(255, 160, 160),
                     fold=(80, 12, 36), rim=(255, 210, 200), bounce=(255, 150, 120), halo=(255, 120, 120), lamp=None)


def grade_of(cv):
    return getattr(cv, "_grade", DEFAULT_GRADE)


def glossy(cv, pth, base, x, y, size, rim=None, gloss=0.85, spec=None, outline=True, sss=None):
    """Fill pth like a lit 3D surface. (x, y, size): the body's centre and radius, for the gradients.
    Key light top-left, a strong core (form) shadow bottom-right, a rim light in the grade's colour,
    bounce light from below, ambient occlusion on the edge, a broad sheen and a sharp specular."""
    c = cv.c
    g = grade_of(cv)
    rim = rim or g["rim"]
    dk = dark
    if sss:       # subsurface: shadows on skin go warm red instead of grey (tint, amount)
        dk = lambda c_, k: mix(dark(c_, k), dark(sss[0], k * 0.5), sss[1])  # noqa: E731
    c.drawPath(pth, rad(x - size * 0.4, y - size * 0.5, size * 1.75,
                         [light(base, 0.34), light(base, 0.08), dk(base, 0.38), dk(base, 0.62)], [0.0, 0.38, 0.78, 1.0]))
    c.save()
    c.clipPath(pth, doAntiAlias=True)
    # core shadow: the terminator band that makes the form turn away from the light
    c.drawCircle(x + size * 0.75, y + size * 0.95, size * 1.05, blurred(dk(base, 0.72), 0.55, size * 0.3))
    c.drawCircle(x + size * 0.9, y + size * 1.15, size * 0.8, blurred(dk(base, 0.85), 0.4, size * 0.2))
    # bounce light from below, in the grade's colour
    c.drawCircle(x - size * 0.15, y + size * 1.3, size * 0.75, blurred(g["bounce"], 0.32, size * 0.25, blend="screen"))
    # rim light: the edge outline, blurred, pushed down-right (back light) and up-left (key)
    c.save()
    c.translate(size * 0.03, size * 0.035)
    c.drawPath(pth, blurred(rim, 0.75, size * 0.035, blend="screen", stroke=size * 0.06))
    c.restore()
    c.save()
    c.translate(-size * 0.02, -size * 0.025)
    c.drawPath(pth, blurred(light(base, 0.6), 0.35, size * 0.04, blend="screen", stroke=size * 0.05))
    c.restore()
    # inner edge darkening (ambient occlusion on the silhouette)
    c.drawPath(pth, blurred(dk(base, 0.75), 0.4, size * 0.05, stroke=size * 0.045))
    c.restore()
    # specular: a broad soft sheen and a sharp hot spot, plus a small second catch
    sx, sy, sr = spec or (x - size * 0.42, y - size * 0.42, size * 0.2)
    c.save()
    c.clipPath(pth, doAntiAlias=True)
    c.drawOval(skia.Rect.MakeXYWH(sx - sr * 1.8, sy - sr * 0.9, sr * 3.6, sr * 1.8), blurred((255, 255, 255), 0.42 * gloss, sr * 0.45))
    c.drawOval(skia.Rect.MakeXYWH(sx - sr * 0.55, sy - sr * 0.26, sr * 1.1, sr * 0.52), blurred((255, 255, 255), 0.95 * gloss, sr * 0.07))
    c.drawCircle(sx + sr * 0.95, sy + sr * 0.05, sr * 0.14, blurred((255, 255, 255), 0.8 * gloss, sr * 0.04))
    c.restore()
    if outline:     # a thin dark contour: keeps the silhouette at phone size
        c.drawPath(pth, paint(dk(base, 0.72), 0.85, stroke=max(2.0, size * 0.014)))


def floor_shadow(cv, x, y, w, a=0.45):
    cv.c.drawOval(skia.Rect.MakeXYWH(x - w / 2, y - w * 0.07, w, w * 0.14), blurred((0, 0, 8), a, w * 0.06))


# ------------------------------------------------------------------ faces
def eye(cv, x, y, r, look=(0.0, 0.0), lid=0.0, lid_angle=0.0, iris=(70, 150, 230), low=0.0, pupil=1.0):
    """One big cartoon eye. lid 0 open .. 1 shut (upper lid); low raises the lower lid (squint/smile)."""
    c = cv.c
    rect = skia.Rect.MakeXYWH(x - r * 0.86, y - r, r * 1.72, r * 2)
    c.drawOval(skia.Rect.MakeXYWH(x - r * 0.98, y - r * 1.04, r * 1.96, r * 2.2), blurred((30, 0, 10), 0.55, r * 0.14))
    c.drawOval(rect, rad(x - r * 0.3, y - r * 0.45, r * 1.7, [(255, 255, 255), (238, 234, 242), (186, 176, 200)], [0, 0.6, 1]))
    c.save()
    c.clipPath(skia.Path().addOval(rect), doAntiAlias=True)
    ix, iy = x + look[0] * r * 0.32, y + look[1] * r * 0.3 + r * 0.05
    ir = r * 0.62
    c.drawCircle(ix, iy, ir, rad(ix, iy - ir * 0.35, ir * 1.25, [light(iris, 0.45), iris, dark(iris, 0.5)], [0, 0.5, 1]))
    c.drawCircle(ix, iy, ir, paint(dark(iris, 0.6), 0.8, stroke=ir * 0.08))
    c.drawCircle(ix, iy, ir * 0.52 * pupil, paint((14, 10, 20)))
    c.drawCircle(ix - ir * 0.34, iy - ir * 0.4, ir * 0.3, paint((255, 255, 255)))
    c.drawCircle(ix + ir * 0.32, iy + ir * 0.32, ir * 0.12, paint((255, 255, 255), 0.85))
    # the shadow the upper lid casts on the eyeball
    c.drawOval(skia.Rect.MakeXYWH(x - r, y - r * 1.25, r * 2, r * 0.8), blurred((60, 40, 80), 0.25, r * 0.15))
    lc = getattr(cv, "_lid", (190, 70, 60))
    if lid > 0.01:
        h = r * 2 * min(1.0, lid)
        c.save()
        c.rotate(lid_angle, x, y - r)
        c.drawRect(skia.Rect.MakeLTRB(x - r * 1.2, y - r * 1.3, x + r * 1.2, y - r + h), lin(0, y - r, 0, y - r + h + 1, [light(lc, 0.12), lc]))
        c.drawLine(x - r * 1.2, y - r + h, x + r * 1.2, y - r + h, paint(dark(lc, 0.55), 1, stroke=r * 0.1))
        c.restore()
    if low > 0.01:
        top = y + r - r * 2 * low
        c.drawOval(skia.Rect.MakeLTRB(x - r * 1.3, top, x + r * 1.3, y + r * 2.2), paint(lc))
    c.restore()
    c.drawOval(rect, paint((50, 8, 20), 0.95, stroke=r * 0.065))


def brow(cv, x, y, r, ang, lift=0.0, rgb=(80, 20, 20)):
    c = cv.c
    c.save()
    c.translate(x, y - r * (1.32 + lift))
    c.rotate(ang)
    p = skia.Path()
    p.moveTo(-r * 0.78, r * 0.08)
    p.quadTo(0, -r * 0.28, r * 0.78, r * 0.08)
    c.drawPath(p, paint(rgb, 1, stroke=r * 0.24))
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
    c.drawPath(p, paint(dark(rgb, 0.3), 1, stroke=w * 0.035))
    if abs(smile) > 0.3 and open_ < 0.3:       # dimples at the corners
        for sd in (-1, 1):
            c.drawLine(x + sd * w * 0.5, y + corner, x + sd * w * 0.56, y + corner - smile * w * 0.05,
                       paint(dark(rgb, 0.2), 1, stroke=w * 0.03))


EXPR = {   # (lid, lid_angle, low, brow_angle, brow_lift, mouth_open, smile)
    "neutral":  (0.18, 0, 0.0, 0, 0.0, 0.15, 0.2),
    "smug":     (0.42, -6, 0.18, -10, -0.05, 0.08, 0.75),
    "shock":    (0.0, 0, 0.0, 12, 0.42, 0.9, -0.2),
    "worried":  (0.12, 12, 0.0, 18, 0.25, 0.3, -0.55),
    "tired":    (0.55, 6, 0.12, 10, -0.1, 0.12, -0.35),
    "dead":     (0.74, 4, 0.22, 12, -0.15, 0.3, -0.65),
    "angry":    (0.3, -14, 0.1, -22, -0.1, 0.4, -0.5),
    "happy":    (0.08, 0, 0.38, 6, 0.12, 0.5, 0.95),
    "busy":     (0.22, -6, 0.08, -14, 0.0, 0.42, 0.25),
    "strain":   (0.34, -10, 0.25, -20, -0.05, 0.55, 0.45),
    "drowsy":   (0.66, 2, 0.05, 4, -0.05, 0.08, -0.1),
}


def face(cv, x, y, s, expr="neutral", talk=False, blink=False, look=(0, 0), lidc=(190, 70, 60), t=0.0,
         iris=(70, 150, 230), gap=118, mouth_dy=150, mouth_w=165):
    """Two big eyes, brows, a talking mouth and cheeks. The whole face slides a little toward `look`,
    as if the head turned, which sells the 3D."""
    lid, la, low, ba, bl, mo, sm = EXPR[expr]
    if blink:
        lid = 1.0
    cv._lid = lidc
    x += look[0] * 14 * s
    y += look[1] * 10 * s
    r = 80 * s
    # eye sockets: a soft dark pool the eyes sit in (depth)
    cv.c.drawOval(skia.Rect.MakeXYWH(x - (gap + 105) * s, y - 115 * s, (gap + 105) * 2 * s, 225 * s),
                  blurred(dark(lidc, 0.45), 0.35 if sum(lidc) < 450 else 0.18, 30 * s))
    for side in (-1, 1):
        ex = x + side * gap * s
        eye(cv, ex, y, r, look, lid, la * side, low=low, iris=iris, pupil=1.2 if expr == "shock" else 1.0)
        brow(cv, ex, y, r, ba * side, bl, rgb=dark(lidc, 0.6))
    m_open = mo
    if talk:
        m_open = mo * 0.3 + 0.55 * (0.5 + 0.5 * math.sin(t * 40))
    mouth(cv, x, y + mouth_dy * s, mouth_w * s, m_open, sm, rgb=dark(lidc, 0.72))
    for side in (-1, 1):
        cv.c.drawCircle(x + side * (gap + 52) * s, y + 95 * s, 38 * s, blurred((255, 110, 140), 0.42, 15 * s))


# ------------------------------------------------------------------ arms and hands
def hand(cv, x, y, s, ang=0.0, grip=False, glove=(250, 246, 240)):
    """A mitten glove at (x, y); ang: the direction the forearm points (degrees). grip: a closed fist."""
    c = cv.c
    r = (46 if grip else 54) * s
    a = math.radians(ang)
    ux, uy = math.cos(a), math.sin(a)
    c.drawCircle(x + 4 * s, y + 7 * s, r * 1.05, blurred((20, 0, 20), 0.4, 9 * s))
    # thumb, on the side of the hand
    tx, ty = x - uy * r * 0.78 - ux * r * 0.05, y + ux * r * 0.78 - uy * r * 0.05
    tr = r * (0.36 if grip else 0.42)
    c.drawCircle(tx, ty, tr, rad(tx - tr * 0.3, ty - tr * 0.3, tr * 1.4, [(255, 255, 255), glove, (190, 184, 194)], [0, 0.5, 1]))
    c.drawCircle(tx, ty, tr, paint((70, 50, 64), 0.85, stroke=3.5 * s))
    c.drawCircle(x, y, r, rad(x - r * 0.35, y - r * 0.4, r * 1.35, [(255, 255, 255), glove, (182, 176, 188)], [0, 0.5, 1]))
    c.drawCircle(x, y, r, paint((70, 50, 64), 0.85, stroke=4 * s))
    if grip:     # finger creases across the fist
        for k in (-1, 0, 1):
            px, py = x + ux * r * 0.35 - uy * k * r * 0.34, y + uy * r * 0.35 + ux * k * r * 0.34
            c.drawLine(px - ux * r * 0.3, py - uy * r * 0.3, px + ux * r * 0.12, py + uy * r * 0.12,
                       paint((150, 140, 156), 0.9, stroke=3.5 * s))
    else:        # a cuff ring at the wrist
        cx, cy = x - ux * r * 0.92, y - uy * r * 0.92
        c.drawLine(cx - uy * r * 0.5, cy + ux * r * 0.5, cx + uy * r * 0.5, cy - ux * r * 0.5, paint(glove, 1, stroke=14 * s))
        c.drawLine(cx - uy * r * 0.5, cy + ux * r * 0.5, cx + uy * r * 0.5, cy - ux * r * 0.5, paint((150, 140, 156), 0.6, stroke=3 * s))


def arm(cv, sx, sy, hx, hy, s, rgb, bend=0.25, glove=(250, 246, 240), grip=False, socket=False):
    """A tapered, shaded tube from shoulder (sx, sy) to hand (hx, hy), then a mitten. socket: draw the
    shoulder joint where an arm comes out in front of the body (a shaded ball and a contact shadow)."""
    c = cv.c
    mx, my = (sx + hx) / 2, (sy + hy) / 2
    nx, ny = -(hy - sy), (hx - sx)
    L = math.hypot(nx, ny) or 1
    ex, ey = mx + nx / L * bend * L * 0.5, my + ny / L * bend * L * 0.5
    n = 26
    pts = []
    for k in range(n + 1):
        u = k / n
        px = (1 - u) ** 2 * sx + 2 * (1 - u) * u * ex + u * u * hx
        py = (1 - u) ** 2 * sy + 2 * (1 - u) * u * ey + u * u * hy
        pts.append((px, py, (34 - 12 * u) * s))
    if socket:
        c.drawCircle(sx + 6 * s, sy + 12 * s, 44 * s, blurred((20, 0, 10), 0.3, 14 * s))
    for px, py, r in pts:
        c.drawCircle(px, py, r + 4.5 * s, paint(dark(rgb, 0.55)))
    for px, py, r in pts:
        c.drawCircle(px, py, r, paint(rgb))
    for px, py, r in pts:          # underside shade
        c.drawCircle(px + r * 0.22, py + r * 0.3, r * 0.6, blurred(dark(rgb, 0.3), 0.35, r * 0.3))
    p = skia.Path()
    p.moveTo(pts[0][0] - pts[0][2] * 0.35, pts[0][1] - pts[0][2] * 0.4)
    for px, py, r in pts[1::2]:
        p.lineTo(px - r * 0.35, py - r * 0.4)
    c.drawPath(p, blurred(light(rgb, 0.55), 0.8, 4 * s, stroke=9 * s))
    if socket:
        c.drawCircle(sx, sy, 36 * s, rad(sx - 12 * s, sy - 14 * s, 50 * s, [light(rgb, 0.3), rgb, dark(rgb, 0.2)], [0, 0.6, 1]))
    ang = math.degrees(math.atan2(hy - pts[-3][1], hx - pts[-3][0]))
    hand(cv, hx, hy, s, ang, grip, glove)


ARM_POSES = {   # hand offsets (left hand, right hand) from the body centre, in unscaled units
    "down": ((-420, 250), (420, 190)), "up": ((-470, -330), (480, -380)), "hips": ((-400, 120), (420, 40)),
    "point": ((-420, 250), (590, -130)), "shrug": ((-500, -90), (500, -150)), "fright": ((-470, -170), (480, -230)),
    "hold": ((150, 160), (330, 90)), "front": ((150, 160), (330, 90)), "flop": ((-450, 300), (450, 260)),
}
FRONT_POSES = ("hold", "front")


def _wave(t):
    return (500, -330 + 40 * math.sin(t * 12))


def _hand_spec(a, side, t):
    """An arm entry: a pose name, 'wave', or (hx, hy[, front[, grip[, sx, sy]]]) offsets; (sx, sy) overrides the
    shoulder. Returns (hx, hy, front, grip, shoulder or None)."""
    if isinstance(a, str):
        if a == "wave":
            hx, hy = _wave(t) if side else (-500, -330 - 40 * math.sin(t * 12))
            return hx, hy, False, False, None
        hx, hy = ARM_POSES[a][side]
        return hx, hy, a in FRONT_POSES, a in ("hold",), None
    sh = (a[4], a[5]) if len(a) >= 6 else None
    a = tuple(a[:4]) + (False, False)
    return a[0], a[1], bool(a[2]), bool(a[3]), sh


def lerp_arms(a, b, k, t=0.0):
    """Blend two arm settings (pose names or offsets) for a smooth move between poses."""
    out = []
    for side in (0, 1):
        p, q = _hand_spec(a[side], side, t), _hand_spec(b[side], side, t)
        o_ = (p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, (p if k < 0.5 else q)[2], (p if k < 0.5 else q)[3])
        sp, sq_ = p[4], q[4]
        if sp or sq_:
            sp = sp or sq_
            sq_ = sq_ or sp
            o_ = o_ + (sp[0] + (sq_[0] - sp[0]) * k, sp[1] + (sq_[1] - sp[1]) * k)
        out.append(o_)
    return tuple(out)


# ------------------------------------------------------------------ the shared character rig
def toon(cv, spec, x, y, s=1.0, t=0.0, expr="neutral", talk=False, blink=False, look=(0, 0), sq=None,
         arms=("down", "down"), sweat=0.0, tilt=0.0, hands=None, shadow=True, bob=True, extra=None):
    """Draw one organ character from a spec (body path, colour, face place, shoulders...).
    sq: squash/stretch, anchored at the feet (1 rest, <1 squashed wide, >1 stretched tall)."""
    c = cv.c
    g = grade_of(cv)
    base = spec["rgb"]
    lift = 10 * s * math.sin(t * 2.6) if bob else 0.0
    by = y - abs(lift) * 0.6 + lift * 0.4
    sq = sq if sq is not None else 1 + 0.022 * math.sin(t * 2.6 + 0.6)
    foot = by + spec["foot"] * s
    if shadow:
        floor_shadow(cv, x + spec.get("cx", 0) * s, y + (spec["foot"] + 40) * s, spec["width"] * s, 0.5)
    c.save()
    c.rotate(tilt, x, foot)
    c.translate(x, foot)
    c.scale(1 / math.sqrt(sq), sq)
    c.translate(-x, -foot)
    # a soft glow behind the body in the grade's light colour: separates it from the background
    hx0 = x + spec.get("cx", 0) * s
    c.drawCircle(hx0, by, spec["width"] * 0.62 * s, blurred(g["halo"], 0.22, 120 * s, blend="screen"))
    hs = hands or arms
    specs = [_hand_spec(hs[i], i, t) for i in (0, 1)]
    sh, fsh = spec["shoulders"], spec["front_shoulders"]
    arm_rgb = spec.get("arm_rgb", dark(base, 0.05))
    for i, (hxo, hyo, front, grip, so) in enumerate(specs):
        if not front:
            so = so or sh[i]
            arm(cv, x + so[0] * s, by + so[1] * s, x + hxo * s, by + hyo * s, s, arm_rgb, (-0.3, 0.3)[i], grip=grip)
    if spec.get("under"):
        spec["under"](cv, x, by, s, t)
    pth = spec["path"](x, by, s, t)
    c.drawPath(pth, blurred((10, 0, 10), 0.4, 30 * s))
    cx, cy, cr = spec["light"]
    sx, sy, sr = spec["spec"]
    glossy(cv, pth, base, x + cx * s, by + cy * s, cr * s, spec=(x + sx * s, by + sy * s, sr * s), sss=spec.get("sss"))
    if spec.get("detail"):
        spec["detail"](cv, x, by, s, t, pth)
    if extra:
        extra(cv, x, by, s, t)
    fx, fy, fs = spec["face"]
    face(cv, x + fx * s, by + fy * s, s * fs, expr, talk, blink, look, lidc=base, t=t, iris=spec.get("iris", (70, 150, 230)),
         gap=spec.get("gap", 118), mouth_dy=spec.get("mouth_dy", 150), mouth_w=spec.get("mouth_w", 165))
    for i, (hxo, hyo, front, grip, so) in enumerate(specs):
        if front:
            so = so or fsh[i]
            arm(cv, x + so[0] * s, by + so[1] * s, x + hxo * s, by + hyo * s, s, light(base, 0.06),
                (-0.18, 0.18)[i], grip=grip, socket=True)
    if sweat > 0:
        for k, (dx, dy) in enumerate(spec["sweat"]):
            ph = (t * 1.3 + k * 0.37) % 1.0
            drop(cv, x + dx * s, by + dy * s + ph * 140 * s, 28 * s * sweat, a=min(1, (1 - ph) * 2))
    c.restore()


# ------------------------------------------------------------------ the liver
LIVER = (180, 56, 50)


def liver_path(x, y, s, sq=1.0, t=0.0):
    """Liver silhouette (front view): a big rounded right lobe (viewer's left) tapering to an upturned
    left lobe, with a notch underneath where the gallbladder peeks out."""
    wob = 1 + 0.01 * math.sin(t * 2.2)
    pts = [(-370, -10), (-345, -175), (-240, -262), (-80, -282), (90, -262), (240, -222), (370, -178), (455, -150),
           (468, -100), (410, -45), (300, 25), (175, 100), (70, 160), (20, 182), (-30, 196), (-160, 236), (-290, 205),
           (-362, 120)]
    return smooth_path([(x + px * s * wob / sq ** 0.5, y + py * s * sq) for px, py in pts])


def _gallbladder(cv, x, y, s, t):
    c = cv.c
    gx, gy = x + 30 * s, y + 200 * s
    p = skia.Path().addOval(skia.Rect.MakeXYWH(gx - 50 * s, gy - 70 * s, 100 * s, 120 * s))
    c.drawPath(p, rad(gx - 20 * s, gy - 20 * s, 90 * s, [(200, 230, 120), (120, 170, 60), (60, 100, 30)], [0, 0.5, 1]))
    c.drawPath(p, paint((40, 60, 20), 0.8, stroke=4 * s))
    c.drawOval(skia.Rect.MakeXYWH(gx - 30 * s, gy - 10 * s, 26 * s, 16 * s), blurred((255, 255, 255), 0.7, 3 * s))


def _liver_detail(cv, x, y, s, t, pth):
    c = cv.c
    c.save()
    c.clipPath(pth, doAntiAlias=True)
    # the falciform groove between the lobes: a shadow line with a lit lip
    groove = smooth_path([(x + 150 * s, y - 270 * s), (x + 105 * s, y - 120 * s), (x + 125 * s, y + 40 * s), (x + 95 * s, y + 140 * s)], close=False)
    c.drawPath(groove, blurred(dark(LIVER, 0.6), 0.55, 7 * s, stroke=16 * s))
    c.save()
    c.translate(-9 * s, -4 * s)
    c.drawPath(groove, blurred(light(LIVER, 0.4), 0.35, 5 * s, stroke=7 * s, blend="screen"))
    c.restore()
    # a faint mottled texture so it is not plastic
    rnd = np.random.default_rng(21)
    for _ in range(18):
        px, py = rnd.uniform(-330, 440), rnd.uniform(-240, 200)
        c.drawCircle(x + px * s, y + py * s, rnd.uniform(14, 34) * s, blurred(dark(LIVER, 0.25), 0.12, 10 * s))
    c.restore()


LIVER_SPEC = dict(rgb=LIVER, path=lambda x, y, s, t: liver_path(x, y, s, 1.0, t), foot=230, width=820, cx=40,
                  light=(-60, -40, 360), spec=(-215, -175, 80), face=(-115, -55, 1.22), gap=118,
                  shoulders=((-330, 70), (330, -60)), front_shoulders=((-230, 140), (170, 120)),
                  sweat=((-360, -190), (250, -235), (400, -170)), under=_gallbladder, detail=_liver_detail)


def liver(cv, x, y, s=1.0, t=0.0, expr="neutral", talk=False, blink=False, look=(0, 0), sq=None,
          arms=("down", "down"), sweat=0.0, tilt=0.0, hands=None, shadow=True, bob=True, extra=None):
    """The liver narrator. sq: squash/stretch (1 = rest, anchored at its base); arms: per side a pose name
    ('down', 'up', 'wave', 'hips', 'point', 'shrug', 'fright', 'hold', 'flop') or (hx, hy[, front[, grip]])
    offsets from the body centre in unscaled units; hands= is the same, kept for old calls."""
    toon(cv, LIVER_SPEC, x, y, s, t, expr, talk, blink, look, sq, arms, sweat, tilt, hands, shadow, bob, extra)


# ------------------------------------------------------------------ the knuckle (Short #2)
FINGER = (252, 198, 168)
BONE = (238, 222, 192)


def knuckle_path(x, y, s, t=0.0):
    """A bent finger seen from the side (an upside-down V): the knuckle is the peak, the hand side runs
    down-left, the fingertip down-right."""
    wob = 1 + 0.01 * math.sin(t * 2.4)
    pts = [(-430, 250), (-400, 90), (-300, -90), (-170, -235), (-20, -300), (130, -260), (265, -130), (370, 40),
           (430, 200), (420, 285), (340, 318), (250, 280), (180, 150), (90, 40), (0, 10), (-100, 50), (-200, 160),
           (-270, 300), (-350, 318)]
    return smooth_path([(x + px * s * wob, y + py * s) for px, py in pts])


def _knuckle_detail(cv, x, y, s, t, pth):
    c = cv.c
    c.save()
    c.clipPath(pth, doAntiAlias=True)
    # the fingernail on the fingertip (down-right end)
    c.save()
    c.translate(x + 395 * s, y + 175 * s)
    c.rotate(70)
    nail = skia.Rect.MakeXYWH(-90 * s, -48 * s, 180 * s, 70 * s)
    c.drawRRect(skia.RRect.MakeRectXY(nail, 34 * s, 34 * s), lin(0, -48 * s, 0, 22 * s, [(255, 240, 236), (240, 190, 184)]))
    c.drawRRect(skia.RRect.MakeRectXY(nail, 34 * s, 34 * s), paint(dark(FINGER, 0.35), 0.8, stroke=5 * s))
    c.drawOval(skia.Rect.MakeXYWH(-60 * s, -40 * s, 70 * s, 18 * s), blurred((255, 255, 255), 0.9, 4 * s))
    c.restore()
    # knuckle creases over the top of the bend (its forehead wrinkles)
    for k, (dy, w) in enumerate(((-282, 70), (-262, 105), (-240, 80))):
        p = skia.Path()
        p.moveTo(x - w * s, y + (dy + 10) * s)
        p.quadTo(x, y + (dy - 12) * s, x + w * s, y + (dy + 10) * s)
        c.drawPath(p, blurred(dark(FINGER, 0.42), 0.7, 2.5 * s, stroke=7 * s))
    c.restore()


def joint_window(cv, x, y, r, bubble=0.0, pop=0.0):
    """A round cutaway into the joint: two ivory bone ends meeting, with the fluid gap where the gas pocket forms."""
    c = cv.c
    p = skia.Path().addCircle(x, y, r)
    c.drawCircle(x + r * 0.06, y + r * 0.1, r * 1.04, blurred((60, 10, 20), 0.5, r * 0.08))
    c.drawPath(p, rad(x, y, r, [(250, 200, 200), (200, 110, 120)]))
    c.save()
    c.clipPath(p, doAntiAlias=True)
    gap = r * (0.12 + 0.1 * bubble)
    for side in (-1, 1):
        bx = x + side * (gap / 2 + r * 0.55)
        c.drawOval(skia.Rect.MakeXYWH(bx - r * 0.55, y - r * 0.5, r * 1.1, r * 1.0),
                   rad(bx - r * 0.2, y - r * 0.25, r * 0.8, [(255, 250, 236), BONE, dark(BONE, 0.3)], [0, 0.5, 1]))
        c.drawRect(skia.Rect.MakeXYWH(bx - r * 0.55 if side > 0 else bx, y - r * 0.32, r * 0.6, r * 0.64),
                   paint(BONE))
    c.drawRect(skia.Rect.MakeXYWH(x - gap / 2, y - r, gap, r * 2), paint((170, 215, 250), 0.55))
    c.restore()
    c.drawPath(p, paint((90, 30, 40), 0.9, stroke=max(2, r * 0.06)))
    if bubble > 0 or pop > 0:
        joint_bubble(cv, x, y, r * 0.3 * max(bubble, 0.3), pop)


KNUCKLE_SPEC = dict(rgb=FINGER, path=knuckle_path, foot=318, width=860, cx=0, light=(-80, -120, 470), spec=(-150, -230, 60),
                    face=(-20, -165, 0.92), gap=100, mouth_dy=128, mouth_w=140, iris=(80, 170, 120),
                    shoulders=((-370, 120), (370, 120)), front_shoulders=((-280, 150), (280, 150)),
                    sweat=((-260, -250), (220, -270), (360, -40)), arm_rgb=dark(FINGER, 0.08), detail=_knuckle_detail,
                    sss=((230, 70, 70), 0.6))


def knuckle(cv, x, y, s=1.0, t=0.0, expr="neutral", talk=False, blink=False, look=(0, 0), sq=None,
            arms=("down", "down"), sweat=0.0, tilt=0.0, hands=None, shadow=True, bob=True, bubble=0.0, pop=0.0,
            window=True):
    """A finger-joint character (Short #2, knuckle cracking): a bent finger seen from the side, the face on the
    knuckle, the nail on the fingertip. Same parameters as liver(); window shows a cutaway of the joint (two bone
    ends and the fluid gap), bubble 0..1 grows the gas pocket in that gap, pop 0..1 bursts it."""
    def extra(cv_, x_, y_, s_, t_):
        if window or bubble > 0 or pop > 0:
            joint_window(cv_, x_ + 250 * s_, y_ - 60 * s_, 95 * s_, bubble, pop)
    toon(cv, KNUCKLE_SPEC, x, y, s, t, expr, talk, blink, look, sq, arms, sweat, tilt, hands, shadow, bob, extra)


def joint_bubble(cv, x, y, r, pop=0.0):
    """A glossy gas bubble in the joint fluid; pop 0..1 bursts it into a ring and specks."""
    c = cv.c
    if pop <= 0:
        c.drawCircle(x, y, r, rad(x - r * 0.3, y - r * 0.3, r * 1.3, [(255, 255, 255), (200, 235, 255), (120, 180, 240)],
                                  [0, 0.4, 1], alphas=[0.5, 0.35, 0.75]))
        c.drawCircle(x, y, r, paint((90, 140, 210), 0.9, stroke=max(2, r * 0.07)))
        c.drawOval(skia.Rect.MakeXYWH(x - r * 0.55, y - r * 0.6, r * 0.5, r * 0.3), blurred((255, 255, 255), 0.95, r * 0.05))
    else:
        R = r * (1 + 2.2 * pop)
        c.drawCircle(x, y, R, paint((220, 240, 255), 0.9 * (1 - pop), stroke=max(2, r * 0.18 * (1 - pop) + 2)))
        for k in range(8):
            a = k * math.pi / 4 + 0.3
            c.drawCircle(x + math.cos(a) * R * 1.15, y + math.sin(a) * R * 1.15, r * 0.14 * (1 - pop) + 2,
                         paint((230, 245, 255), 1 - pop))


# ------------------------------------------------------------------ the brain (Short #3)
BRAIN = (238, 146, 168)


def brain_path(x, y, s, t=0.0):
    wob = 1 + 0.012 * math.sin(t * 2.0)
    pts = [(-330, 10), (-318, -130), (-235, -240), (-110, -292), (30, -296), (165, -268), (270, -195), (330, -80),
           (326, 40), (270, 120), (170, 165), (40, 178), (-100, 182), (-230, 160), (-305, 100)]
    return smooth_path([(x + px * s * wob, y + py * s) for px, py in pts])


def _brain_under(cv, x, y, s, t):
    c = cv.c
    # the cerebellum, tucked behind the lower back (no brain stem: it read as a tongue)
    cb = skia.Rect.MakeXYWH(x + 120 * s, y + 70 * s, 200 * s, 125 * s)
    c.drawOval(cb, rad(x + 190 * s, y + 130 * s, 140 * s, [light(BRAIN, 0.1), dark(BRAIN, 0.2), dark(BRAIN, 0.5)], [0, 0.6, 1]))
    c.save()
    c.clipPath(skia.Path().addOval(cb), doAntiAlias=True)
    for k in range(6):
        yy = y + (100 + k * 24) * s
        c.drawLine(x + 110 * s, yy, x + 340 * s, yy + 10 * s, paint(dark(BRAIN, 0.55), 0.6, stroke=5 * s))
    c.restore()
    c.drawOval(cb, paint(dark(BRAIN, 0.6), 0.8, stroke=4 * s))


def _brain_detail(cv, x, y, s, t, pth):
    """Gyri: wiggly folds over the top and the back, leaving the face area smooth."""
    c = cv.c
    c.save()
    c.clipPath(pth, doAntiAlias=True)
    rnd = np.random.default_rng(41)
    folds = []
    for row, (y0, x0, x1) in enumerate(((-250, -230, 230), (-190, -300, 300), (-125, -330, 330))):
        pts = []
        xx = x0
        k = 0
        while xx <= x1:
            pts.append((xx, y0 + (28 if k % 2 else -28) + rnd.uniform(-10, 10)))
            xx += rnd.uniform(48, 70)
            k += 1
        folds.append(pts)
    for side in (-1, 1):   # vertical folds down the sides and the back
        for j in range(2):
            pts = []
            yy = -90
            k = 0
            while yy < 150:
                pts.append((side * (285 - j * 50) + (22 if k % 2 else -22), yy))
                yy += rnd.uniform(50, 66)
                k += 1
            folds.append(pts)
    for pts in folds:
        p = smooth_path([(x + px * s, y + py * s) for px, py in pts], close=False, k=0.8)
        c.drawPath(p, blurred(dark(BRAIN, 0.5), 0.7, 4 * s, stroke=14 * s))
        c.save()
        c.translate(-7 * s, -8 * s)
        c.drawPath(p, blurred(light(BRAIN, 0.55), 0.55, 4 * s, stroke=7 * s, blend="screen"))
        c.restore()
    # the central groove between the two halves, seen from slightly above
    c.drawPath(smooth_path([(x - 20 * s, y - 300 * s), (x - 5 * s, y - 250 * s), (x - 25 * s, y - 205 * s)], close=False),
               blurred(dark(BRAIN, 0.6), 0.7, 4 * s, stroke=14 * s))
    c.restore()


BRAIN_SPEC = dict(rgb=BRAIN, path=brain_path, foot=185, width=700, cx=0, light=(-60, -80, 340), spec=(-190, -200, 70),
                  face=(-20, 10, 1.05), gap=112, iris=(110, 110, 220), shoulders=((-290, 60), (290, 60)),
                  front_shoulders=((-220, 120), (220, 120)), sweat=((-330, -150), (250, -230), (330, -60)),
                  under=_brain_under, detail=_brain_detail, sss=((220, 60, 110), 0.4))


def brain(cv, x, y, s=1.0, t=0.0, expr="neutral", talk=False, blink=False, look=(0, 0), sq=None,
          arms=("down", "down"), sweat=0.0, tilt=0.0, hands=None, shadow=True, bob=True, zzz=0.0):
    """The brain (Short #3, no sleep; also the 'I'm tired' signal in Short #1). Same parameters as liver();
    zzz 0..1 floats sleepy Z's off the top right."""
    def extra(cv_, x_, y_, s_, t_):
        pass
    toon(cv, BRAIN_SPEC, x, y, s, t, expr, talk, blink, look, sq, arms, sweat, tilt, hands, shadow, bob, extra)
    if zzz > 0:
        zs(cv, x + 260 * s, y - 280 * s, s, t, zzz)


def zs(cv, x, y, s, t, a=1.0):
    """Three floating Z's (sleepiness)."""
    for k in range(3):
        ph = (t * 0.6 + k / 3) % 1.0
        size = int((70 + 50 * k) * s)
        text(cv, x + k * 70 * s + 30 * s * math.sin(ph * 6), y - k * 90 * s - ph * 60 * s, "Z", max(8, size),
             rgb=(255, 255, 255), font=FONT, a=a * min(1, 2.5 * (1 - ph)) * min(1, ph * 4))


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


def can(cv, x, y, s=1.0, ang=0.0, rgb=(120, 230, 60), accent=(26, 30, 40), open_=False, fizz=0.0, t=0.0, tab=None):
    """A generic energy-drink can (no brand), drawn as a drink, not a battery: tall (0.42 w/h), a tapered neck
    and lip on top only, a dark rolled rim at the bottom, a wave-striped label, condensation, a pull tab.
    tab 0..1 lifts the tab (open_ = 1); fizz 0..1 sprays foam and droplets from the opening."""
    c = cv.c
    w, h = 200 * s, 470 * s
    top, bot = y - h / 2, y + h / 2
    neck = 34 * s
    tab = (1.0 if open_ else 0.0) if tab is None else tab
    c.save()
    c.rotate(ang, x, y)
    c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x - w / 2 + 12 * s, top + 20 * s, w, h), 30 * s, 30 * s),
                blurred((0, 0, 10), 0.4, 18 * s))
    body = skia.Path()
    body.moveTo(x - w / 2 + 14 * s, top + 4 * s)
    body.lineTo(x + w / 2 - 14 * s, top + 4 * s)
    body.quadTo(x + w / 2, top + neck * 0.6, x + w / 2, top + neck * 1.4)
    body.lineTo(x + w / 2, bot - 22 * s)
    body.quadTo(x + w / 2, bot, x + w / 2 - 22 * s, bot)
    body.lineTo(x - w / 2 + 22 * s, bot)
    body.quadTo(x - w / 2, bot, x - w / 2, bot - 22 * s)
    body.lineTo(x - w / 2, top + neck * 1.4)
    body.quadTo(x - w / 2, top + neck * 0.6, x - w / 2 + 14 * s, top + 4 * s)
    body.close()
    shade = [dark(rgb, 0.4), light(rgb, 0.45), rgb, dark(rgb, 0.55)]
    c.drawPath(body, lin(x - w / 2, 0, x + w / 2, 0, shade, [0, 0.28, 0.6, 1]))
    c.save()
    c.clipPath(body, doAntiAlias=True)
    # the label: a dark wave band across the bright can, with a white splash inside it (no battery bolt)
    band = skia.Path()
    y0, y1 = y - h * 0.16, y + h * 0.2
    band.moveTo(x - w, y0 + 30 * s)
    band.cubicTo(x - w * 0.3, y0 - 50 * s, x + w * 0.2, y0 + 60 * s, x + w, y0 - 20 * s)
    band.lineTo(x + w, y1 - 30 * s)
    band.cubicTo(x + w * 0.2, y1 + 30 * s, x - w * 0.3, y1 - 70 * s, x - w, y1 + 10 * s)
    band.close()
    c.drawPath(band, lin(x - w / 2, 0, x + w / 2, 0, [dark(accent, 0.3), light(accent, 0.3), accent, dark(accent, 0.6)], [0, 0.3, 0.6, 1]))
    for k, (bx, by_, br) in enumerate(((-0.12, -0.02, 34), (0.14, 0.06, 22), (0.02, 0.12, 14), (0.2, -0.08, 12))):
        c.drawCircle(x + bx * w, y + by_ * h, br * s, paint((255, 255, 255), 0.95))
        c.drawCircle(x + bx * w + br * 0.3 * s, y + by_ * h + br * 0.3 * s, br * 0.55 * s, paint(light(rgb, 0.3), 0.9))
    # thin dark pinstripes above and below
    for yy in (y - h * 0.3, y + h * 0.33):
        c.drawLine(x - w, yy, x + w, yy - 10 * s, paint(accent, 0.85, stroke=8 * s))
    # the bottom: a dark rolled rim (not a metal band)
    c.drawRect(skia.Rect.MakeLTRB(x - w, bot - 26 * s, x + w, bot), lin(0, bot - 26 * s, 0, bot, [dark(rgb, 0.5), dark(rgb, 0.8)]))
    # the neck: brushed aluminium, only on top
    c.drawRect(skia.Rect.MakeLTRB(x - w, top, x + w, top + neck * 1.25),
               lin(x - w / 2, 0, x + w / 2, 0, [(120, 124, 132), (236, 238, 244), (168, 172, 180), (88, 92, 100)], [0, 0.3, 0.6, 1]))
    # condensation
    rnd = np.random.default_rng(5)
    for _ in range(22):
        dx, dy = rnd.uniform(-0.42, 0.42) * w, rnd.uniform(-0.3, 0.45) * h
        r = rnd.uniform(3, 8) * s
        c.drawCircle(x + dx, y + dy, r, paint((255, 255, 255), 0.55))
        c.drawCircle(x + dx + r * 0.3, y + dy + r * 0.35, r * 0.7, paint(dark(rgb, 0.4), 0.35))
    c.drawRect(skia.Rect.MakeXYWH(x - w * 0.3, top + neck, w * 0.09, h - neck - 30 * s), blurred((255, 255, 255), 0.45, 5 * s))
    c.restore()
    c.drawPath(body, paint(dark(rgb, 0.7), 0.9, stroke=4 * s))
    # the lid: lip ellipse, recess, and the pull tab
    lid = skia.Rect.MakeXYWH(x - w / 2 + 12 * s, top - 14 * s, w - 24 * s, 32 * s)
    c.drawOval(lid, paint((214, 218, 226)))
    c.drawOval(lid.makeInset(10 * s, 6 * s), paint((160, 164, 172)))
    if tab > 0.3:
        c.drawOval(skia.Rect.MakeXYWH(x + 6 * s, top - 6 * s, 44 * s, 14 * s), paint((18, 18, 22)))
    c.save()
    c.rotate(-50 * tab, x - 10 * s, top + 1 * s)
    c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x - 30 * s, top - 6 * s, 64 * s, 16 * s), 8 * s, 8 * s),
                paint((236, 238, 244)))
    c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x - 30 * s, top - 6 * s, 64 * s, 16 * s), 8 * s, 8 * s),
                paint((120, 124, 132), 1, stroke=2.5 * s))
    c.restore()
    if fizz > 0:     # foam and droplets spraying from the opening
        ox, oy = x + 28 * s, top - 8 * s
        for k in range(16):
            a = math.radians(-215 + k * 3.5 + 5 * math.sin(k * 3.1))    # sprays sideways, toward the drinker
            d = (40 + 200 * ((k * 0.37) % 1.0)) * s * (0.4 + 0.8 * fizz)
            r = (8 + 10 * ((k * 0.61) % 1.0)) * s
            c.drawCircle(ox + math.cos(a) * d, oy + math.sin(a) * d * 0.9 + 60 * s * (1 - fizz) * 0, r,
                         paint((240, 255, 220), min(1.0, 1.3 * fizz)))
        c.drawCircle(ox, oy - 10 * s, 34 * s * fizz, blurred((235, 255, 210), 0.8 * fizz, 8 * s))
    c.restore()


def clock_prop(cv, x, y, r, hour, minute, ring=0.0, t=0.0, wedge=0.0):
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
    if wedge > 0:      # one hour (30 degrees) of the face breaks off and flies away
        oval = skia.Rect.MakeXYWH(x - r * 0.88, y - r * 0.88, r * 1.76, r * 1.76)
        hole = skia.Path()
        hole.moveTo(x, y)
        hole.arcTo(oval, -90 + 60, 30, False)
        hole.close()
        c.drawPath(hole, paint((30, 12, 30)))
        c.save()
        c.translate(r * 1.6 * wedge, -r * 0.4 * wedge + r * 1.2 * wedge * wedge)
        c.rotate(80 * wedge, x, y)
        c.drawPath(hole, paint((250, 250, 252), max(0.0, 1 - wedge * 0.6)))
        c.drawPath(hole, paint((220, 40, 50), max(0.0, 1 - wedge * 0.6), stroke=r * 0.05))
        c.restore()
    if ring:
        for side in (-1, 1):
            for k in range(3):
                a = -0.5 + k * 0.5
                L0, L1 = r * 1.35, r * 1.6
                c.drawLine(x + side * math.cos(a) * L0, y + math.sin(a) * L0, x + side * math.cos(a) * L1, y + math.sin(a) * L1,
                           paint((255, 240, 120), ring, stroke=r * 0.07))
    c.restore()


# ------------------------------------------------------------------ world
def _night_grade(night):
    """The old night= dial (0..1), mapped onto the grades, for older calls."""
    if night is None or night <= 0:
        return None
    return "midnight" if night >= 0.8 else "3am" if night >= 0.7 else "1am" if night >= 0.5 else "dawn"


def body_bg(cv, t=0.0, night=0.0, seed=3, drift=0.0, grade=None):
    """Inside the body: a soft cave with out-of-focus cells drifting and tissue folds framing the centre.
    grade: a GRADES key (or a dict) that sets the colour for the clock time; it is stored on the canvas
    so the characters pick up its rim and bounce light. night= is the old dial, mapped to a grade."""
    c = cv.c
    g = grade if isinstance(grade, dict) else GRADES.get(grade or _night_grade(night), DEFAULT_GRADE)
    cv._grade = g
    top, mid, bot = g["top"], g["mid"], g["bot"]
    c.drawRect(skia.Rect.MakeLTRB(-300, -300, W + 300, H + 300), lin(0, 0, 0, H, [top, mid, bot], [0, 0.5, 1]))
    # the light source of the hour: a phone glow from the side at night, the sun at dawn
    if g.get("lamp"):
        lx, ly, lc = g["lamp"]
        c.drawCircle(lx * W, ly * H, 900, rad(lx * W, ly * H, 900, [lc, mid], alphas=[0.55, 0.0], blend="screen"))
    if g.get("sun"):
        sx, sy, sc = g["sun"]
        c.drawCircle(sx * W, sy * H, 1100, rad(sx * W, sy * H, 1100, [sc, mid], alphas=[0.75, 0.0], blend="screen"))
        c.drawCircle(sx * W, sy * H, 150, blurred((255, 255, 240), 0.55, 60, blend="screen"))
    if g.get("shafts"):
        sx, sy, _ = g["sun"]
        for k in range(6):
            a = math.radians(112 + k * 13 + 2 * math.sin(t * 0.5 + k))
            p = skia.Path()
            p.moveTo(sx * W, sy * H)
            L = 3200
            for da in (-0.035, 0.035):
                p.lineTo(sx * W + math.cos(a + da) * L, sy * H + math.sin(a + da) * L)
            p.close()
            c.drawPath(p, blurred((255, 250, 220), 0.12, 30, blend="screen"))
    rnd = np.random.default_rng(seed)
    for k in range(26):
        depth = rnd.uniform(0.2, 1.0)
        x0 = rnd.uniform(-200, W + 200)
        y0 = rnd.uniform(0, H)
        r = rnd.uniform(40, 170) * (0.5 + depth)
        x = (x0 + t * 22 * depth + drift * depth) % (W + 400) - 200
        y = y0 + 40 * math.sin(t * 0.6 + k)
        col = mix(g["cell"], (255, 255, 255), rnd.uniform() * 0.35)
        c.drawCircle(x, y, r, blurred(col, 0.08 + 0.10 * depth, r * (0.5 - 0.3 * depth)))
        c.drawCircle(x, y, r * 0.86, blurred(col, 0.05 + 0.05 * depth, r * 0.12, stroke=r * 0.1))
    # tissue folds left and right, framing the centre
    for side in (-1, 1):
        xs = 0 if side < 0 else W
        p = skia.Path()
        p.moveTo(xs, -100)
        for k in range(9):
            y = -100 + k * 360
            p.quadTo(xs - side * (150 + 60 * math.sin(k * 1.7 + t * 0.4)), y + 180, xs - side * (80 + 36 * math.cos(k)), y + 360)
        p.lineTo(xs + side * 300, H + 200)
        p.lineTo(xs + side * 300, -100)
        p.close()
        c.drawPath(p, lin(xs, 0, xs - side * 220, 0, [g["fold"], mix(mid, bot, 0.5)], alphas=[0.9, 0.55]))
        c.drawPath(p, blurred(g["rim"], 0.16, 16, stroke=10, blend="screen"))
    if g.get("spot"):        # the turn: everything falls dark except a cone of light on the centre
        c.drawRect(skia.Rect.MakeLTRB(-300, -300, W + 300, H + 300), paint((0, 0, 0), 0.35))
        p = skia.Path()
        p.moveTo(W * 0.42, -50)
        p.lineTo(W * 0.58, -50)
        p.lineTo(W * 1.02, H * 0.66)
        p.lineTo(-W * 0.02, H * 0.66)
        p.close()
        c.drawPath(p, blurred((210, 225, 255), 0.2, 40, blend="screen"))
        c.drawOval(skia.Rect.MakeXYWH(W * 0.08, H * 0.56, W * 0.84, H * 0.1), blurred((210, 225, 255), 0.25, 50, blend="screen"))
    vignette(cv)


def vignette(cv, a=0.5):
    cv.c.drawRect(skia.Rect.MakeLTRB(0, 0, W, H), rad(W / 2, H * 0.46, H * 0.75, [(0, 0, 0), (0, 0, 0), (0, 0, 0)], [0, 0.55, 1],
                                                     alphas=[0.0, 0.0, a]))


def tag(cv, x, y, label, to=None, s=1.0, rgb=(255, 255, 255), ink=(20, 16, 40), a=1.0, size=78):
    """A name tag (a rounded pill) with a little pointer toward `to` (x, y), e.g. 'YOUR LIVER'."""
    c = cv.c
    f = skia.Font(skia.Typeface.MakeFromFile(FONT), size * s)
    w = f.measureText(label)
    pad, h = 34 * s, size * s * 1.25
    rect = skia.Rect.MakeXYWH(x - w / 2 - pad, y - h / 2, w + pad * 2, h)
    if to:
        tx, ty = to
        p = skia.Path()
        bx = max(rect.left() + 40 * s, min(rect.right() - 40 * s, tx))
        by = rect.bottom() if ty > y else rect.top()
        p.moveTo(bx - 26 * s, by)
        p.lineTo(tx, ty)
        p.lineTo(bx + 26 * s, by)
        p.close()
        c.drawPath(p, paint(rgb, a))
    c.drawRRect(skia.RRect.MakeRectXY(rect.makeOffset(6 * s, 10 * s), h / 2, h / 2), blurred((0, 0, 10), 0.45 * a, 12 * s))
    c.drawRRect(skia.RRect.MakeRectXY(rect, h / 2, h / 2), paint(rgb, a))
    c.drawString(label, x - w / 2, y + size * s * 0.36, f, paint(ink, a))


def phone(cv, x, y, s=1.0, time_="7:00", sub="ALARM", t=0.0, ring=0.0, snooze=True, ang=0.0):
    """A generic phone (no brand) showing an alarm screen; ring > 0 buzzes it."""
    c = cv.c
    w, h = 380 * s, 720 * s
    jig = ring * 4 * math.sin(t * 70)
    c.save()
    c.rotate(ang + jig, x, y)
    c.translate(ring * 6 * s * math.sin(t * 90), 0)
    r = skia.Rect.MakeXYWH(x - w / 2, y - h / 2, w, h)
    c.drawRRect(skia.RRect.MakeRectXY(r.makeOffset(14 * s, 22 * s), 60 * s, 60 * s), blurred((20, 0, 0), 0.45, 26 * s))
    c.drawRRect(skia.RRect.MakeRectXY(r, 60 * s, 60 * s), lin(x - w / 2, 0, x + w / 2, 0, [(70, 74, 90), (30, 32, 42), (14, 14, 20)], [0, 0.4, 1]))
    sc = r.makeInset(18 * s, 18 * s)
    c.drawRRect(skia.RRect.MakeRectXY(sc, 44 * s, 44 * s), lin(0, sc.top(), 0, sc.bottom(), [(40, 46, 90), (230, 120, 90), (255, 190, 120)]))
    c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x - 50 * s, sc.top() + 14 * s, 100 * s, 26 * s), 13 * s, 13 * s), paint((10, 10, 14)))
    text(cv, x, y - 150 * s, sub, int(56 * s), rgb=(255, 255, 255), font=FONT, a=0.9)
    text(cv, x, y + 10 * s, time_, int(170 * s), rgb=(255, 255, 255), font=FONT)
    text(cv, x, y + 80 * s, "AM", int(60 * s), rgb=(255, 255, 255), font=FONT, a=0.9)
    if snooze:
        b = skia.Rect.MakeXYWH(x - 130 * s, y + 160 * s, 260 * s, 92 * s)
        c.drawRRect(skia.RRect.MakeRectXY(b, 46 * s, 46 * s), paint((255, 190, 60)))
        text(cv, x, y + 225 * s, "SNOOZE", int(58 * s), rgb=(40, 24, 10), font=FONT)
    c.drawRRect(skia.RRect.MakeRectXY(r, 60 * s, 60 * s), paint((140, 146, 170), 0.9, stroke=5 * s))
    c.drawRect(skia.Rect.MakeXYWH(x - w * 0.36, y - h * 0.46, w * 0.07, h * 0.9), blurred((255, 255, 255), 0.18, 8 * s))
    c.restore()
    if ring:
        for side in (-1, 1):
            for k in range(3):
                yy = y - 120 * s + k * 120 * s
                L0 = w / 2 + 40 * s
                c.drawLine(x + side * L0, yy, x + side * (L0 + 60 * s), yy - 30 * s * (k - 1),
                           paint((255, 246, 160), ring, stroke=14 * s))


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


def you_inset(cv, x, y, r, t=0.0, awake=True, a=1.0):
    """'You': a round inset with a faceless silhouette in bed (duvet, pillow, hands). awake: the phone is
    lit and held up; asleep: the phone is down and Z's float up."""
    c = cv.c
    c.save()
    p = skia.Path().addCircle(x, y, r)
    c.drawCircle(x + 8, y + 14, r * 1.04, blurred((0, 0, 10), 0.5 * a, 16))
    c.drawPath(p, rad(x, y - r * 0.3, r * 1.3, [(46, 52, 96), (16, 18, 40)], alphas=[a, a]))
    c.clipPath(p, doAntiAlias=True)
    hx, hy = x - r * 0.38, y - r * 0.02
    c.drawOval(skia.Rect.MakeXYWH(x - r * 0.95, y - r * 0.2, r * 0.9, r * 0.42), paint((210, 214, 236), a))      # pillow
    c.drawCircle(hx, hy, r * 0.22, paint((14, 14, 26), a))                                                         # head
    duvet = skia.Path()
    duvet.moveTo(x - r * 1.1, y + r * 0.2)
    duvet.cubicTo(x - r * 0.3, y + r * 0.02, x + r * 0.4, y + r * 0.0, x + r * 1.1, y + r * 0.25)
    duvet.lineTo(x + r * 1.1, y + r * 1.1)
    duvet.lineTo(x - r * 1.1, y + r * 1.1)
    duvet.close()
    c.drawPath(duvet, lin(0, y, 0, y + r, [(120, 140, 220), (60, 70, 150)], alphas=[a, a]))
    if awake:
        px, py = x + r * 0.05, y - r * 0.32
        c.drawCircle(px, py, r * 0.75, blurred((170, 210, 255), 0.35 * a, r * 0.3, blend="screen"))
        c.drawCircle(hx + r * 0.1, hy - r * 0.05, r * 0.24, blurred((150, 200, 255), 0.4 * a, r * 0.06, blend="screen"))
        c.save()
        c.rotate(-20, px, py)
        c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(px - r * 0.12, py - r * 0.2, r * 0.24, r * 0.4), r * 0.05, r * 0.05),
                    paint((20, 22, 30), a))
        c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(px - r * 0.1, py - r * 0.18, r * 0.2, r * 0.36), r * 0.04, r * 0.04),
                    paint((200, 230, 255), a))
        c.restore()
        for side in (-1, 1):
            c.drawCircle(px + side * r * 0.14, py + r * 0.18, r * 0.07, paint((14, 14, 26), a))               # hands
    else:
        for k in range(3):
            ph = (t * 0.6 + k / 3) % 1.0
            text(cv, hx + r * 0.3 + k * r * 0.16, hy - r * 0.3 - k * r * 0.18 - ph * r * 0.1, "Z", int(r * (0.22 + 0.06 * k)),
                 rgb=(255, 255, 255), font=FONT, a=a * min(1, 3 * (1 - ph)))
    c.restore()
    c.drawCircle(x, y, r, paint((255, 255, 255), 0.9 * a, stroke=10))


def source_line(cv, s, a=1.0, y=1560):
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
