"""Inside You #1, "Energy drink at midnight" (v3 script): 8 animated soft-3D scenes, drawn fresh for every frame by toon_short.py.

    python3 draw_scenes.py        # a quick still of every scene (art/NN.png)

  1  12:00 AM  "Midnight energy drink? ... half ... in your blood."  The liver holds a can; frame 0 the tab cracks (fizz in
               its face); "~50%" slams onto the can on "half". "YOUR LIVER" tag. Close-up (cover frame: just after "half").
  2  12:00 AM  "I'm your liver. But what did it cost you?"  Mid shot; a receipt unrolls to the floor on "cost".
  3  12:20 AM  "It blocks the signal that says 'I'm tired.'"  The "I'M TIRED" bubble flies at the brain; on "blocks" two
               caffeine orbs cover its ears; the bubble greys out and bounces off (it stays readable: no red cross).
  4  1:00 AM   "...night shift, breaking it down."  Hard hat on "shift"; plucks orbs from the vessel and crushes them;
               the "you" inset: awake in bed, phone glow.
  5  the turn  "One sleep study ... cut over an hour of sleep."  Grey-blue spotlight; reads a clipboard; jaw drops on "cut";
               a bedside clock loses an hour-wedge; "-1 HOUR" stamps on "hour". Source line from here.
  6  the turn  "And people didn't even notice."  The "you" inset sleeps; the liver points at it; "DIDN'T NOTICE" on "notice".
  7  5:00 AM   "Alarm in 2 hours. I'm still on it."  Sunrise; phone alarm 7:00 buzzes on "alarm"; "2 HRS" on "hours";
               still crushing an orb on "still".
  8  12:00 AM  "Tonight you're wiped. Didn't notice? So you reach for another..."  Slumped; on "reach" a can slides into
               its hand from off-frame and the last frame is scene 1's frame 0, pixel for pixel.

Words are read only through A.w("word") (default: the line's hit word), so a retimed line still plays.
Layout: clock badge top-left, series badge top-right, hook text on scene 1 at 13-23% of the height,
captions at 68-78%: the action sits between about 27% and 66% (y 690-1690), inside x 144-1296,
and nothing that carries information sits right of x 1260 below y 1280 (the like/comment rail).
"""
import math
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from organs import *  # noqa: E402,F401
from organs import ease, out_back, lerp_arms, hand  # noqa: E402

ANIMATED = True
ART = HERE / "art"
LX, LY, LS = 650, 1290, 1.2       # the liver's home position and size
TOP_UNTIL = 2.0                   # script.json top_until: the hook text owns 13-31% until then, so the tag waits
SRC = "Drake et al., J Clin Sleep Med, 2013"
SRC_Y = 1518                      # the source line's baseline: after the camera zoom its box sits at 59-62% of the height


def animated(i):
    return i in SCENES


def talking(A):
    return A.talk(0.05, A.dur - 0.25, rate=6.0)


def has_word(A, word):
    key = word.lower()
    return any(k.startswith(key) for k in A.words)


def wt(A, word, default=None):
    """The time of `word`: an exact match first (so "hour" is not "hours"), then A.w's prefix match."""
    k = word.lower()
    if k in A.words:
        return A.words[k]
    return A.w(word, default)


def U(x, y, s=LS, ox=LX, oy=LY):
    """Screen point -> the liver's unscaled offsets (for hands that must reach a prop)."""
    return ((x - ox) / s, (y - oy) / s)


def stamp_in(cv, A, t_hit, x, y, label, sub=None, k_scale=1.0, **kw):
    """A stamp that slams in on t_hit (overshoot), drawn from then on."""
    if A.t <= t_hit - 0.06:
        return
    k = out_back(ease((A.t - t_hit + 0.06) / 0.22), 2.3)
    cv.c.save()
    cv.c.translate(x, y)
    cv.c.scale((0.25 + 0.75 * k) * k_scale, (0.25 + 0.75 * k) * k_scale)
    stamp(cv, 0, 0, 1.0, label, sub, **kw)
    cv.c.restore()


# ------------------------------------------------------------------ scene 1 / scene 8: the loop frame
NX, NY, NS = 700, 1300, 1.3       # the close-up liver of scenes 1 and 8 (face about 44% of the width: the cover)
CAN_U = (262, -235)               # the can, in the liver's units (it moves and squashes with the body)
CAN_S = 1.0
GRIP_U = (CAN_U[0] + 72, CAN_U[1] + 40, True, True, 340, -40)   # right hand on the can's far side, arm from the right edge


def crack_sq(tt):
    """The flinch when the tab cracks at tt = 0: exactly 1 at 0, a squash, an overshoot, settled by 1 s."""
    if tt <= 0:
        return 1.0
    return 1 - 0.1 * math.sin(2 * math.pi * tt / 0.36) * math.exp(-tt / 0.25)


def loop_pose(tt, settle=0.0, half=0.0):
    """The liver at scene 1's time tt. settle 0..1: from the frame-0 shock to talking smugly; half 0..1: the "half" flinch."""
    shock_arms = ((-400, -300), GRIP_U)
    talk_arms = ("hips", GRIP_U)
    fright_arms = ((-470, -170), GRIP_U)
    arms = lerp_arms(shock_arms, talk_arms, ease(settle))
    if half > 0:
        arms = lerp_arms(arms, fright_arms, ease(half))
    look = (0.85 * (1 - settle), -0.55 * (1 - settle))
    if half > 0:
        look = (look[0] + (0.6 - look[0]) * half, look[1] + (-0.4 - look[1]) * half)
    expr = "shock" if (settle < 0.5 or half > 0.3) else "smug"
    sq = crack_sq(tt)
    return dict(expr=expr, arms=arms, look=look, sq=sq)


def midnight_frame(cv, tt, pose, talk=False, blink=False, can_dx=0.0, tag_a=1.0):
    """Scene 1 as a function of scene 1's time tt (tt <= 0: before the crack). Shared with the end of scene 8."""
    body_bg(cv, tt, grade="midnight", seed=3)
    tab = ease(tt / 0.08) if tt > 0 else 0.0
    fizz = (ease(tt / 0.1) * (1 - ease((tt - 0.4) / 0.6))) if tt > 0 else 0.0

    def hold_can(cv_, x_, y_, s_, t_):
        can(cv_, x_ + CAN_U[0] * s_ + can_dx, y_ + CAN_U[1] * s_, CAN_S * s_ / NS, ang=8, tab=tab, fizz=fizz, t=tt)
    liver(cv, NX, NY, NS, t=tt, expr=pose["expr"], talk=talk, blink=blink, look=pose["look"], arms=pose["arms"],
          sq=pose["sq"], extra=hold_can)
    if tag_a > 0:
        tag(cv, 420, 800, "YOUR LIVER", to=(455, 955), a=tag_a)


def s01(cv, A):
    tt = A.t
    h = wt(A, "half")
    settle = A.ramp(0.6, 1.1)
    half = A.ramp(h - 0.08, h + 0.05)
    pose = loop_pose(tt, settle, half)
    if half > 0:   # the flinch on "half"
        pose["sq"] *= 1 - 0.08 * math.sin(math.pi * min(1, max(0, (A.t - h + 0.08) / 0.3)))
    midnight_frame(cv, tt, pose, talk=talking(A) and tt > 0.25, blink=A.blink(1.1) and 0.5 < tt < h - 0.3,
                   tag_a=A.ramp(TOP_UNTIL, TOP_UNTIL + 0.25))
    stamp_in(cv, A, h, NX + CAN_U[0] * NS - 10, 1060, "~50%", ang=-8, size=150)


def s08(cv, A):
    tt = A.t - A.dur                   # scene 1's clock: 0 on the last frame
    rc = min(wt(A, "reach"), A.dur - 0.7)
    # the can slides in from off-frame right on "reach" and stops in the hand on the last frame
    k_can = ease((A.t - rc) / max(0.3, A.dur - rc)) if A.t < A.dur else 1.0
    can_dx = (1 - k_can) * 900
    # tired and slumped, a yawn on "wiped", a shrug on "notice", reaching on "reach", then scene 1's frame-0 pose
    yawn = A.ramp(wt(A, "wiped") - 0.3, wt(A, "wiped")) * (1 - A.ramp(wt(A, "wiped") + 0.5, wt(A, "wiped") + 0.8))
    shrug = A.ramp(wt(A, "notic") - 0.2, wt(A, "notic")) * (1 - A.ramp(wt(A, "notic") + 0.4, wt(A, "notic") + 0.6))
    reach = A.ramp(rc - 0.2, rc + 0.2)
    end = loop_pose(min(0.0, tt))
    k = A.ramp(A.dur - 0.45, A.dur - 0.03) if A.t < A.dur - 0.03 else 1.0
    tired_arms = lerp_arms(("down", "down"), ("shrug", "shrug"), shrug)
    tired_arms = lerp_arms(tired_arms, (tired_arms[0][:2], (560, -150, True, False, 340, -40)), reach)
    arms = lerp_arms(tired_arms, end["arms"], ease(k))
    expr = "shock" if k > 0.3 else ("drowsy" if yawn < 0.5 else "tired")
    look = tuple(a + (b - a) * k for a, b in zip((0.7 * reach, -0.2 * reach), end["look"]))
    pose = dict(expr=expr, arms=arms, look=look, sq=(0.95 + 0.06 * yawn) * (1 - k) + end["sq"] * k)
    if yawn > 0.5 and k < 0.3:
        pose["expr"] = "shock"         # the yawn: mouth wide, eyes squeezed
    midnight_frame(cv, tt, pose, talk=talking(A) and yawn < 0.5, blink=(A.blink(0.9) or yawn > 0.5) and tt < -0.5,
                   can_dx=can_dx, tag_a=0.0)


# ------------------------------------------------------------------ 2: "what did it cost you?"
def receipt(cv, x, y, w, L, t=0.0, a=1.0):
    """A shop receipt unrolling down from (x, y) to length L, zigzag tear at the end, grey item lines, a '???' total."""
    c = cv.c
    if L < 8:
        return
    sway = 14 * math.sin(t * 3)
    p = skia.Path()
    p.moveTo(x - w / 2, y)
    p.cubicTo(x - w / 2 + sway, y + L * 0.4, x - w / 2 - sway, y + L * 0.7, x - w / 2 + sway * 0.5, y + L)
    n = 8
    for i in range(n):
        p.lineTo(x - w / 2 + sway * 0.5 + (i + 0.5) * w / n, y + L + (12 if i % 2 == 0 else 0))
    p.lineTo(x + w / 2 + sway * 0.5, y + L)
    p.cubicTo(x + w / 2 - sway, y + L * 0.7, x + w / 2 + sway, y + L * 0.4, x + w / 2, y)
    p.close()
    c.drawPath(p.makeOffset(10, 14) if hasattr(p, "makeOffset") else p, blurred((0, 0, 10), 0.35 * a, 12))
    c.drawPath(p, lin(x - w / 2, 0, x + w / 2, 0, [(236, 236, 228), (255, 255, 250), (220, 220, 212)], alphas=[a] * 3))
    c.save()
    c.clipPath(p, doAntiAlias=True)
    yy = y + 40
    k = 0
    while yy < y + L - 70:
        ww = w * (0.5 + 0.35 * ((k * 0.37) % 1.0))
        c.drawRect(skia.Rect.MakeXYWH(x - w / 2 + 22, yy, ww - 70, 12), paint((150, 150, 150), a))
        c.drawRect(skia.Rect.MakeXYWH(x + w / 2 - 70, yy, 48, 12), paint((150, 150, 150), a))
        yy += 34
        k += 1
    if L > 160:
        text(cv, x, y + L - 22, "???", 64, rgb=(200, 30, 40), font=FONT, a=a)
    c.restore()


def s02(cv, A):
    body_bg(cv, A.t, grade="midnight", seed=19, drift=60)
    co = wt(A, "cost")
    unroll = ease((A.t - co + 0.15) / 0.45)
    squint = A.ramp(co - 0.1, co + 0.1)
    x, y, s = 560, 1290, 1.18
    hx, hy = 1010, 1010                      # the right hand, holding the receipt's top
    wave = A.ramp(0.0, 0.25) * (1 - A.ramp(0.7, 0.95))
    right = lerp_arms(("hips", (480, -330 + 40 * math.sin(A.t * 12))), ("hips", U(hx, hy, s, x, y)), 1 - wave)[1]
    left = "hips"
    liver(cv, x, y, s, t=A.t, expr="smug" if squint < 0.5 else "worried", talk=talking(A), blink=A.blink(2.2),
          look=(0, 0) if squint < 0.5 else (0.8, 0.5), arms=(left, right))
    if unroll > 0:
        receipt(cv, hx, hy + 30, 190, 620 * unroll, t=A.t)
        hand(cv, hx, hy, s, -90, grip=True)


# ------------------------------------------------------------------ 3: it blocks the "I'm tired" signal
def bubble(cv, x, y, w, h, label, size, grey=0.0, ang=0.0, a=1.0):
    c = cv.c
    c.save()
    c.rotate(ang, x, y)
    r = skia.Rect.MakeXYWH(x - w / 2, y - h / 2, w, h)
    tail = skia.Path()
    tail.moveTo(x - w * 0.36, y + h * 0.1)
    tail.lineTo(x - w * 0.62, y + h * 0.15)
    tail.lineTo(x - w * 0.3, y + h * 0.38)
    tail.close()
    fill = mix((250, 246, 255), (150, 150, 160), grey)
    ink = mix((60, 40, 110), (90, 90, 100), grey)
    c.drawRRect(skia.RRect.MakeRectXY(r.makeOffset(8, 14), h / 2.4, h / 2.4), blurred((0, 0, 20), 0.4 * a, 14))
    c.drawPath(tail, paint(fill, a))
    c.drawRRect(skia.RRect.MakeRectXY(r, h / 2.4, h / 2.4), paint(fill, a))
    text(cv, x, y + size * 0.34, label, size, rgb=ink, font=FONT, a=a)
    c.restore()


def s03(cv, A):
    body_bg(cv, A.t, grade="12:20", seed=7, drift=-A.t * 40)
    vessel(cv, 790, 230, A.t, speed=420, n=12)
    bl = wt(A, "blocks")
    bx0, by0 = 450, 1160                   # the brain
    bs = 0.62
    muff = ease((A.t - bl + 0.12) / 0.22)  # two orbs fly from the vessel onto its ears
    hit_t = bl + 0.12
    brain(cv, bx0, by0, bs, t=A.t, expr="drowsy" if A.t < hit_t else "worried", blink=A.blink(1.7), zzz=0.0,
          look=(0.8, -0.1), shadow=False, arms=("down", "down"))
    for side, sx0 in ((-1, 300), (1, 820)):
        ex, ey = bx0 + side * 318 * bs, by0 + 10 * bs
        ox, oy = sx0 + (ex - sx0) * muff, 790 + (ey - 790) * muff - 120 * math.sin(math.pi * muff)
        if A.t > bl - 0.3:
            orb(cv, ox, oy, 58 if muff >= 1 else 46)
    if muff >= 1:   # the band over the top: earmuffs
        p = skia.Path()
        p.moveTo(bx0 - 318 * bs, by0 - 20 * bs)
        p.cubicTo(bx0 - 300 * bs, by0 - 420 * bs, bx0 + 300 * bs, by0 - 420 * bs, bx0 + 318 * bs, by0 - 20 * bs)
        cv.c.drawPath(p, paint((60, 120, 20), 1, stroke=24))
        cv.c.drawPath(p, paint((150, 255, 70), 1, stroke=14))
    # the "I'M TIRED" bubble flies left at the brain, then bounces off and greys out (it stays readable)
    u = A.t / max(0.4, hit_t)
    if A.t < hit_t:
        x = 1000 - 170 * ease(u)
        grey, ang = 0.0, 0.0
    else:
        v = A.t - hit_t
        x = 830 + 150 * (1 - math.exp(-v / 0.25)) + 30 * math.sin(v * 18) * math.exp(-v / 0.3)
        grey, ang = min(0.75, v / 0.3), 8 * math.sin(v * 16) * math.exp(-v / 0.35) + 6 * min(1, v / 0.3)
    bubble(cv, x, 1040, 400, 150, "I'M TIRED", 116, grey, ang)
    liver(cv, 890, 1465, 0.92, t=A.t, expr="worried", talk=talking(A), blink=A.blink(2.3),
          look=(-0.8, -0.8), arms=("hips", "hips"), shadow=True)


# ------------------------------------------------------------------ 4: the liver at work
def sparkle(cv, x, y, r, a=1.0, rgb=(240, 255, 170)):
    p = skia.Path()
    for k in range(8):
        ang = k * math.pi / 4
        rr = r if k % 2 == 0 else r * 0.3
        px, py = x + math.cos(ang) * rr, y + math.sin(ang) * rr
        p.moveTo(px, py) if k == 0 else p.lineTo(px, py)
    p.close()
    cv.c.drawPath(p, paint(rgb, a))
    cv.c.drawCircle(x, y, r * 0.9, blurred(rgb, 0.4 * a, r * 0.5, blend="screen"))


def hard_hat(cv, x, y, s, ang=0.0):
    """A yellow hard hat (the night shift), its brim at (x, y)."""
    c = cv.c
    c.save()
    c.rotate(ang, x, y)
    dome = skia.Path()
    dome.moveTo(x - 190 * s, y)
    dome.cubicTo(x - 190 * s, y - 210 * s, x + 190 * s, y - 210 * s, x + 190 * s, y)
    dome.close()
    c.drawPath(dome, rad(x - 70 * s, y - 120 * s, 260 * s, [(255, 246, 150), (250, 200, 30), (180, 120, 10)], [0, 0.5, 1]))
    c.drawRect(skia.Rect.MakeXYWH(x - 26 * s, y - 158 * s, 52 * s, 158 * s), paint((235, 170, 20)))
    c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x - 250 * s, y - 22 * s, 500 * s, 44 * s), 22 * s, 22 * s),
                lin(0, y - 22 * s, 0, y + 22 * s, [(255, 230, 90), (200, 140, 10)]))
    c.drawPath(dome, paint((120, 80, 0), 0.8, stroke=5 * s))
    c.drawOval(skia.Rect.MakeXYWH(x - 120 * s, y - 150 * s, 90 * s, 40 * s), blurred((255, 255, 255), 0.7, 8 * s))
    c.restore()


def s04(cv, A):
    body_bg(cv, A.t, grade="1am", seed=9)
    vessel(cv, 790, 250, A.t, speed=360, n=10)
    you_inset(cv, 1060, 585, 118, t=A.t, awake=True, a=A.ramp(0.2, 0.5))
    P = 1.4
    ph = (A.t / P) % 1.0
    # left hand: reach up into the vessel, grab an orb, pull it down, toss it over the head to the right hand
    rest, reach = (-345, -300), (-235, -455)
    if ph < 0.3:
        k = ease(ph / 0.3)
        lh, grip, held = (rest[0] + (reach[0] - rest[0]) * k, rest[1] + (reach[1] - rest[1]) * k), False, False
    elif ph < 0.4:
        lh, grip, held = reach, True, True
    elif ph < 0.6:
        k = ease((ph - 0.4) / 0.2)
        lh, grip, held = (reach[0] + (rest[0] - reach[0]) * k, reach[1] + (rest[1] - reach[1]) * k), True, True
    else:
        lh, grip, held = rest, False, False
    # right hand (in front, at chest height, away from the mouth): catch, squeeze, burst
    rh = (380, -40)
    cr = (ph - 0.75) % 1.0           # 0 = the orb arrives in the right hand
    squeeze = ease(cr / 0.35) if cr < 0.35 else 0.0
    rgrip = cr < 0.35
    rh_j = (rh[0] + 6 * math.sin(A.t * 70) * squeeze, rh[1])
    expr = "strain" if rgrip else "busy"
    sq = 1 - 0.04 * squeeze + (0.03 * math.exp(-((cr - 0.37) / 0.05) ** 2))
    hat_k = out_back(ease((A.t - wt(A, "shift") + 0.25) / 0.3), 2.0)

    def hat(cv_, x_, y_, s_, t_):
        if hat_k > 0:
            hard_hat(cv_, x_ - 120 * s_, y_ - 262 * s_ - 120 * s_ * (1 - hat_k), s_ * max(0.01, hat_k), ang=-8)
    liver(cv, LX, LY + 40, LS, t=A.t, expr=expr, talk=talking(A), blink=A.blink(3.1), sweat=0.6,
          arms=(lh + (False, grip), rh_j + (True, rgrip)), look=(0.5, -0.5) if ph < 0.45 else (0.7, 0.0), sq=sq, extra=hat)
    X = lambda u: (LX + u[0] * LS, LY + 40 + u[1] * LS)
    if held:
        hx, hy = X(lh)
        orb(cv, hx + 10, hy - 40, 40)
    if 0.6 <= ph < 0.75:             # the toss: an arc over the liver's head
        k = (ph - 0.6) / 0.15
        a, b, c_ = X(rest), X((40, -620)), X(rh)
        ox = (1 - k) ** 2 * a[0] + 2 * (1 - k) * k * b[0] + k * k * c_[0]
        oy = (1 - k) ** 2 * a[1] + 2 * (1 - k) * k * b[1] + k * k * c_[1]
        orb(cv, ox, oy - 40, 40)
    hx, hy = X(rh)
    if cr < 0.35:                    # squashed in the fist
        cv.c.save()
        cv.c.translate(hx, hy - 52)
        cv.c.scale(1 + 0.5 * squeeze, 1 - 0.45 * squeeze)
        orb(cv, 0, 0, 50)
        cv.c.restore()
    elif cr < 0.75:                  # burst into sparkles and harmless bits
        u = (cr - 0.35) / 0.4
        for j in range(9):
            ang = j * 2 * math.pi / 9 + 0.4
            d = 60 + 190 * ease(u)
            sparkle(cv, hx + math.cos(ang) * d, hy - 50 + math.sin(ang) * d * 0.8, 40 * (1 - u) + 6, a=1 - u)
        for j in range(6):
            ang = j * 1.05 + 1.0
            d = 40 + 120 * u
            cv.c.drawCircle(hx + math.cos(ang) * d, hy - 50 + math.sin(ang) * d + 120 * u * u, 10, paint((200, 210, 190), 1 - u))
        if u < 0.5:
            cv.c.drawCircle(hx, hy - 50, 90 * (0.5 + u), blurred((240, 255, 180), 0.6 * (1 - 2 * u), 30, blend="screen"))


# ------------------------------------------------------------------ 5: the turn, the sleep study
def clipboard(cv, x, y, w, h, ang=0.0):
    c = cv.c
    c.save()
    c.rotate(ang, x, y)
    r = skia.Rect.MakeXYWH(x - w / 2, y - h / 2, w, h)
    c.drawRRect(skia.RRect.MakeRectXY(r.makeOffset(8, 12), 18, 18), blurred((0, 0, 10), 0.45, 12))
    c.drawRRect(skia.RRect.MakeRectXY(r, 18, 18), paint((176, 128, 80)))
    pr = r.makeInset(16, 30)
    c.drawRect(pr, paint((252, 252, 246)))
    text(cv, x, pr.top() + 52, "SLEEP", 46, rgb=(40, 40, 60), font=FONT)
    text(cv, x, pr.top() + 96, "STUDY", 46, rgb=(40, 40, 60), font=FONT)
    yy = pr.top() + 130
    while yy < pr.bottom() - 16:
        c.drawRect(skia.Rect.MakeXYWH(pr.left() + 14, yy, pr.width() - 28 - 30 * ((yy // 30) % 2), 8), paint((170, 170, 180)))
        yy += 26
    c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeXYWH(x - 50, r.top() - 14, 100, 40), 10, 10), paint((200, 204, 214)))
    c.restore()


def s05(cv, A):
    body_bg(cv, A.t, grade="turn", seed=13)
    cu = wt(A, "cut")
    hr = wt(A, "hour")
    drop = A.ramp(cu - 0.1, cu + 0.12)
    x, y, s = 620, 1230, 1.05
    cb = (950, 1190 + 40 * drop)
    liver(cv, x, y, s, t=A.t, expr="shock" if drop > 0.5 else "busy", talk=talking(A) and drop < 0.5, blink=A.blink(1.9) and drop < 0.1,
          arms=("down", U(cb[0] - 40, cb[1] + 90, s, x, y) + (True, True)), look=(0.9, 0.5) if drop < 0.5 else (0, -0.2),
          sq=1 + 0.07 * math.exp(-((A.t - cu) / 0.12) ** 2) if drop > 0 else 0.99)
    clipboard(cv, cb[0], cb[1], 230, 300, ang=-12 + 10 * drop)
    hand(cv, cb[0] - 40, cb[1] + 90, s, -60, grip=True)
    wedge = ease((A.t - cu) / 0.9) if A.t > cu else 0.0
    clock_prop(cv, 1110, 965, 100, 11, 0, t=A.t, wedge=wedge)
    stamp_in(cv, A, hr, 720, 760, "-1 HOUR", "OF SLEEP", rgb=(255, 80, 90), ink=(255, 255, 255), ang=-5, size=210)
    source_line(cv, SRC, a=A.ramp(0.3, 0.7), y=SRC_Y)


# ------------------------------------------------------------------ 6: and people didn't even notice
def s06(cv, A):
    body_bg(cv, A.t, grade="turn", seed=13)
    no = wt(A, "notice")
    point = A.ramp(0.15, 0.55)
    x, y, s = 560, 1230, 1.05
    you_inset(cv, 1065, 960, 165, t=A.t, awake=False)
    liver(cv, x, y, s, t=A.t, expr="worried" if A.t < no - 0.1 else "neutral", talk=talking(A), blink=A.blink(2.9),
          arms=lerp_arms(("down", "down"), ("down", (330, -250)), point),
          look=(0.9, -0.5) if A.t < no - 0.3 else (0, 0.1))
    stamp_in(cv, A, no, 720, 740, "DIDN'T NOTICE", rgb=(255, 255, 255), ink=(30, 30, 40), ang=-4, size=150)
    source_line(cv, SRC, y=SRC_Y)


# ------------------------------------------------------------------ 7: 5 AM, the alarm in 2 hours
def s07(cv, A):
    body_bg(cv, A.t, grade="sunrise", seed=15)
    al = wt(A, "alarm")
    hrs = wt(A, "hours", al + 0.6)
    st = wt(A, "still", hrs + 0.6)
    ring = A.ramp(al - 0.2, al)
    x, y, s = 610, 1330, 1.15
    tap = abs(math.sin(A.t * 9)) * A.ramp(al, al + 0.2)
    crush = A.ramp(st - 0.1, st + 0.2)
    liver(cv, x, y, s, t=A.t, expr="dead" if crush < 0.5 else "strain", talk=talking(A), blink=A.blink(0.3, 1.8),
          arms=((-370, 175 - 260 * crush, False, crush > 0.5), (300 + 20 * tap, -150 - 30 * tap)),
          sweat=0.8, tilt=-7 + 1.5 * A.osc(2.6), sq=0.84 + 0.015 * A.osc(3.0) - 0.04 * ring * abs(math.sin(A.t * 30)),
          look=(0.7, -0.4) if ring > 0.5 else (0, 0.3))
    phone(cv, 1010, 900, 0.82, "7:00", "ALARM", t=A.t, ring=ring, ang=8)
    if crush > 0:     # "I'm still on it": an orb squeezed in the raised fist, sparkling
        hx, hy = x - 370 * s / math.sqrt(0.84) + 40, y - 85 * s * crush - 120 * crush
        u = (A.t - st) % 0.8 / 0.8
        orb(cv, hx + 10, hy - 50, 44 * (1 - 0.4 * u))
        for j in range(6):
            ang = j * 1.05 + 0.3
            sparkle(cv, hx + 10 + math.cos(ang) * (60 + 90 * u), hy - 50 + math.sin(ang) * (60 + 90 * u), 22 * (1 - u) + 4, a=1 - u)
    stamp_in(cv, A, hrs, 430, 820, "2 HRS", "TILL THE ALARM", k_scale=0.85, rgb=(255, 222, 60), ang=-6, size=200)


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
