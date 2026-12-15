"""Inside You #1, "Energy drink at midnight": 8 animated soft-3D scenes, drawn fresh for every frame by toon_short.py.

    python3 draw_scenes.py        # a quick still of every scene (art/NN.png)

  1  12:00 AM  midnight navy. A can drops onto the liver (squash on impact, t = 0); "YOUR LIVER" tag; it turns to you, smug.
  2  5:00 AM   flash-forward, dawn orange, a close-up face punch: the liver is wrecked; "50%" lands on "half".
  3  12:20 AM  night blue. Lime caffeine orbs stream through a vessel; the sleepy brain's "I'M TIRED" bubble is crossed out on "stops".
  4  1:00 AM   indigo. One hand plucks orbs out of the vessel, tosses them over, the other hand crushes them into sparkles.
  5  3:00 AM   violet. A caffeine gauge on the left drains toward its "5 AM = half" mark; the liver taps it.
  6  the turn  grey-blue spotlight: "-1 HOUR OF SLEEP" stamps on "hour"; "DIDN'T NOTICE" if the line says "notice".
  7  5:00 AM   sunrise gold. The liver is flattened; a phone alarm (7:00, snooze) buzzes on "alarm"; "2 HRS".
  8  12:00 AM  midnight navy again: tired, then on "another" a can comes down and lands exactly as at scene 1's frame 0.

Words are only read through A.w("word") (default: the line's hit word), so a rewritten line still plays.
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
from organs import ease, out_back, lerp_arms  # noqa: E402

ANIMATED = True
ART = HERE / "art"
LX, LY, LS = 650, 1290, 1.2       # the liver's home position and size


def animated(i):
    return i in SCENES


def talking(A):
    return A.talk(0.05, A.dur - 0.25, rate=6.0)


def has_word(A, word):
    key = word.lower()
    return any(k.startswith(key) for k in A.words)


def U(x, y, s=LS, ox=LX, oy=LY):
    """Screen point -> the liver's unscaled offsets (for hands that must reach a prop)."""
    return ((x - ox) / s, (y - oy) / s)


# ------------------------------------------------------------------ scene 1 / scene 8: the loop frame
CAN = (1000, 862, 0.85, 10)        # where the can lands on the liver's back: x, y, scale, angle
CAN_HOVER = 330                    # where it hangs before the last drop
FALL = 0.8                         # the drop takes this long and ends at scene 1's t = 0


def can_fall_y(tt, y0=CAN_HOVER):
    """The can's height for tt <= 0 (seconds before landing): accelerating down to the landing spot."""
    u = max(0.0, min(1.0, 1 + tt / FALL))       # 0 when the drop starts, 1 on landing
    return y0 + (CAN[1] - y0) * u * u


def impact_sq(tt):
    """Squash on the can's impact: exactly 1 at tt = 0, a quick squash, an overshoot, settled by 1 s."""
    if tt <= 0:
        return 1.0
    return 1 - 0.13 * math.sin(2 * math.pi * tt / 0.36) * math.exp(-tt / 0.25)


def loop_pose(tt, turn):
    """The liver at scene 1's time tt (tt <= 0 is the can falling). turn 0..1: turning to the viewer."""
    can_hand = U(CAN[0] + 120, CAN[1] + 40)
    shock_arms = ((-400, -300), can_hand + (False, False))
    smug_arms = ("hips", can_hand + (False, False))
    arms = lerp_arms(shock_arms, smug_arms, ease(turn))
    look = (0.85 * (1 - turn), -0.75 * (1 - turn))
    expr = "shock" if turn < 0.5 else "smug"
    return dict(expr=expr, arms=arms, look=look, sq=impact_sq(tt))


def midnight_frame(cv, tt, can_y, pose, talk=False, blink=False, tag_a=1.0, puff=True):
    """Everything in scene 1, as a function of scene 1's time tt: shared with the end of scene 8."""
    body_bg(cv, tt, grade="midnight", seed=3)
    cx, _, cs, ca = CAN
    landed = can_y >= CAN[1] - 1
    # the can sits on the liver's back, so it squashes down with it
    dip = (1 - pose["sq"]) * 300 * LS if landed else 0.0
    # drawn first: the can rests behind the liver's top edge, and the hand that steadies it is in front
    can(cv, cx, can_y + dip, cs, ang=ca + (0 if landed else -8 * (1 - can_y / CAN[1])), open_=True)
    liver(cv, LX, LY, LS, t=tt, expr=pose["expr"], talk=talk, blink=blink, look=pose["look"], arms=pose["arms"],
          sq=pose["sq"])
    if puff and tt > 0:       # caffeine orbs puffing out of the can on impact
        u = tt
        for j in range(7):
            a = -2.7 + j * 0.42
            orb(cv, cx + math.cos(a) * (110 + 240 * min(1, u * 1.4)), CAN[1] - 170 + math.sin(a) * (100 + 170 * min(1, u * 1.4)) + 150 * u * u,
                26, a=max(0.0, 1 - u / 1.4))
    if tag_a > 0:
        tag(cv, 420, 800, "YOUR LIVER", to=(430, 975), a=tag_a)


def s01(cv, A):
    tt = A.t
    turn = A.ramp(A.w("liver") - 0.3, A.w("liver"))
    pose = loop_pose(tt, turn)
    y = can_fall_y(tt) if tt < 0 else CAN[1]
    midnight_frame(cv, tt, y, pose, talk=talking(A), blink=A.blink(1.1) and tt > 0.4,
                   tag_a=1.0 if tt >= 0 else ease(1 + tt / 0.5))


def s08(cv, A):
    tt = A.t - A.dur                   # scene 1's clock: 0 at the last frame
    an = min(A.w("another"), A.dur - 0.2)
    t_fall = A.dur - FALL
    # the can comes down on "another", hangs, then drops; it lands on the last frame
    if A.t < an:
        y_h = -420
    else:
        y_h = -420 + (CAN_HOVER + 420) * ease((A.t - an) / max(0.3, t_fall - an))
    if A.t >= t_fall:
        y0 = -420 + (CAN_HOVER + 420) * ease((t_fall - an) / max(0.3, t_fall - an)) if t_fall > an else -420
        y = can_fall_y(min(0.0, tt), y0)
    else:
        y = y_h
    # the pose: tired and droopy, eyes up on "another", then the shock pose of scene 1's frame 0
    k = A.ramp(t_fall - 0.25, A.dur - 0.05) if A.t < A.dur - 0.05 else 1.0
    end = loop_pose(min(0.0, tt), 0.0)
    look_up = A.ramp(an - 0.3, an)
    tired = dict(expr="tired" if look_up < 0.5 else "worried", arms=("down", "down"),
                 look=(0.6 * look_up, -0.7 * look_up), sq=0.97)
    pose = dict(expr=end["expr"] if k > 0.3 else tired["expr"],
                arms=lerp_arms(tired["arms"], end["arms"], ease(k)),
                look=tuple(a + (b - a) * k for a, b in zip(tired["look"], end["look"])),
                sq=tired["sq"] + (end["sq"] - tired["sq"]) * k)
    midnight_frame(cv, tt, y, pose, talk=talking(A), blink=A.blink(0.9) and tt < -0.6,
                   tag_a=ease(1 + tt / 0.5) if tt > -0.5 else 0.0)


# ------------------------------------------------------------------ 2: the flash-forward
def s02(cv, A):
    body_bg(cv, A.t, grade="dawn", seed=5)
    clock_prop(cv, 1085, 770, 125, 5, 0, ring=0.6, t=A.t)
    h = A.w("half")
    # a close-up: the face fills the frame, the body runs off the left and right edges
    push = 1 + 0.03 * A.ramp(0, A.dur)
    liver(cv, 860, 1300, 1.55 * push, t=A.t, expr="tired", talk=talking(A), blink=A.blink(0.4, 2.2), arms=((-330, 240), (260, 300)),
          sweat=1.0, tilt=-3 + 1.5 * A.osc(3.0), sq=0.96 + 0.02 * A.osc(2.0), look=(-0.3, 0.1))
    if A.t > h - 0.05:
        k = out_back(ease((A.t - h + 0.05) / 0.25), 2.2)
        cv.c.save()
        cv.c.translate(450, 790)
        cv.c.scale(0.3 + 0.7 * k, 0.3 + 0.7 * k)
        stamp(cv, 0, 0, 1.0, "50%", "STILL IN YOU", ang=-7, size=230)
        cv.c.restore()


# ------------------------------------------------------------------ 3: in your blood; the tired signal is blocked
def speech(cv, x, y, w, h, tail_to, rgb=(250, 246, 255), a=1.0):
    c = cv.c
    r = skia.Rect.MakeXYWH(x - w / 2, y - h / 2, w, h)
    p = skia.Path()
    p.moveTo(x - w * 0.32, y + h * 0.3)
    p.lineTo(*tail_to)
    p.lineTo(x - w * 0.12, y + h * 0.42)
    p.close()
    c.drawRRect(skia.RRect.MakeRectXY(r.makeOffset(8, 14), h / 2.4, h / 2.4), blurred((0, 0, 20), 0.4 * a, 14))
    c.drawPath(p, paint(rgb, a))
    c.drawRRect(skia.RRect.MakeRectXY(r, h / 2.4, h / 2.4), paint(rgb, a))


def s03(cv, A):
    body_bg(cv, A.t, grade="12:20", seed=7, drift=-A.t * 40)
    vessel(cv, 790, 230, A.t, speed=420, n=12)
    st = A.w("stops")
    # the brain (small, sleepy) on the left says "I'M TIRED"; on "stops" the message is crossed out
    blocked = A.ramp(st, st + 0.2)
    brain(cv, 300, 1130, 0.56, t=A.t, expr="tired" if blocked < 0.5 else "worried", blink=A.blink(1.7), zzz=1 - blocked,
          look=(0.6, -0.3), shadow=False)
    bx, by = 860, 1030
    speech(cv, bx, by, 560, 180, (520, 1080))
    text(cv, bx, by + 50, "I'M TIRED", 150, rgb=(60, 40, 110), font=FONT)
    if A.t > st:
        k = ease((A.t - st) / 0.2)
        x0, y0, x1, y1 = bx - 260, by - 80, bx + 260, by + 80
        cv.c.drawLine(x0, y0, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, paint((235, 40, 60), 1, stroke=34))
        cv.c.drawLine(x1, y0, x1 - (x1 - x0) * k, y0 + (y1 - y0) * k, paint((235, 40, 60), 1, stroke=34))
    # a caffeine orb sits on the signal, like a plug
    orb(cv, 540 + 6 * A.osc(1.3), 1090, 40)
    liver(cv, 790, 1450, 1.1, t=A.t, expr="worried", talk=talking(A), blink=A.blink(2.3),
          look=(-0.7, -0.8), arms=("down", "down"), shadow=True)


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


def s04(cv, A):
    body_bg(cv, A.t, grade="1am", seed=9)
    vessel(cv, 790, 250, A.t, speed=360, n=10)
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
    liver(cv, LX, LY + 40, LS, t=A.t, expr=expr, talk=talking(A), blink=A.blink(3.1), sweat=0.6,
          arms=(lh + (False, grip), rh_j + (True, rgrip)), look=(0.5, -0.5) if ph < 0.45 else (0.7, 0.0), sq=sq)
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


# ------------------------------------------------------------------ 5: still going at 3 AM
def s05(cv, A):
    body_bg(cv, A.t, grade="3am", seed=11)
    h = A.w("half")
    # caffeine left at 3 AM with a ~5 h half-life: about two thirds. Drains from full to that by "half".
    lvl = 1.0 - 0.34 * ease(A.t / max(0.5, h))
    x, y0, y1, w = 262, 820, 1470, 170
    c = cv.c
    c.drawRRect(skia.RRect.MakeRectXY(skia.Rect.MakeLTRB(x - w / 2 - 16, y0 - 16, x + w / 2 + 16, y1 + 16), 54, 54), paint((24, 6, 30), 0.85))
    top = y1 - (y1 - y0) * lvl
    c.save()
    c.clipRRect(skia.RRect.MakeRectXY(skia.Rect.MakeLTRB(x - w / 2, y0, x + w / 2, y1), 44, 44), doAntiAlias=True)
    c.drawRect(skia.Rect.MakeLTRB(x - w / 2, top, x + w / 2, y1), lin(x - w / 2, 0, x + w / 2, 0, [(110, 200, 40), (200, 255, 120), (80, 160, 30)]))
    c.drawRect(skia.Rect.MakeLTRB(x - w / 2, top - 6 + 6 * math.sin(A.t * 6), x + w / 2, top + 10), paint((230, 255, 190), 0.8))
    for j in range(5):               # bubbles of caffeine rising in the fluid
        by_ = y1 - ((A.t * 120 + j * 150) % max(1, (y1 - top)))
        c.drawCircle(x - 40 + j * 20, by_, 9, paint((240, 255, 210), 0.6))
    c.drawRect(skia.Rect.MakeXYWH(x - w / 2 + 18, y0, 18, y1 - y0), blurred((255, 255, 255), 0.35, 6))
    c.restore()
    # the half mark: where it will be at 5 AM
    hy = (y0 + y1) / 2
    pulse = 1 + 0.12 * math.exp(-((A.t - h) / 0.25) ** 2) if A.t > h - 0.6 else 1.0
    for k in range(6):
        c.drawLine(x - w / 2 + 6 + k * 28, hy, x - w / 2 + 20 + k * 28, hy, paint((255, 255, 255), 0.9, stroke=8))
    c.save()
    c.translate(x, hy)
    c.scale(pulse, pulse)
    text(cv, 0, -22, "HALF", 58, rgb=(255, 255, 255), font=FONT)
    tag(cv, 0, 52, "5 AM", s=0.6, rgb=(255, 222, 60), ink=(30, 20, 10))
    c.restore()
    tag(cv, x, max(y0 + 40, top - 50), "3 AM", s=0.6, rgb=(255, 255, 255), ink=(60, 20, 70))
    text(cv, x, y1 + 92, "CAFFEINE", 64, rgb=(255, 255, 255), font=FONT)
    liver(cv, 800, 1330, 1.12, t=A.t, expr="tired", talk=talking(A), blink=A.blink(0.7, 2.6),
          arms=((-384, -420 + 14 * abs(math.sin(A.t * 7))), "down"), sweat=0.5, look=(-0.9, -0.2))


# ------------------------------------------------------------------ 6: the turn
def s06(cv, A):
    body_bg(cv, A.t, grade="turn", seed=13)
    h = A.w("hour")
    hit = A.t > h - 0.1
    k_in = A.ramp(h - 0.1, h + 0.1)
    liver(cv, 690, 1230, 1.05, t=A.t, expr="shock" if hit else "worried", talk=talking(A), blink=A.blink(1.9) and abs(A.t - h) > 0.4,
          arms=lerp_arms(("down", "down"), ("fright", "fright"), k_in), look=(0, -0.9) if hit else (0.3, 0.2),
          sq=1 + 0.08 * math.exp(-((A.t - h) / 0.12) ** 2) if hit else 0.98)
    if A.t > h - 0.08:
        k = out_back(ease((A.t - h + 0.08) / 0.22), 2.4)
        cv.c.save()
        cv.c.translate(720, 770)
        cv.c.scale(0.2 + 0.8 * k, 0.2 + 0.8 * k)
        stamp(cv, 0, 0, 1.0, "-1 HOUR", "OF SLEEP", rgb=(255, 80, 90), ink=(255, 255, 255), ang=-5, size=220)
        cv.c.restore()
    if has_word(A, "notic"):
        n = A.w("notic")
        if A.t > n - 0.05:
            k = out_back(ease((A.t - n + 0.05) / 0.2), 2.2)
            cv.c.save()
            cv.c.translate(990, 990)
            cv.c.scale(0.2 + 0.8 * k, 0.2 + 0.8 * k)
            stamp(cv, 0, 0, 1.0, "DIDN'T NOTICE", rgb=(255, 255, 255), ink=(30, 30, 40), ang=6, size=100)
            cv.c.restore()
    source_line(cv, "Drake et al., J Clin Sleep Med, 2013", a=A.ramp(0.3, 0.7), y=1565)


# ------------------------------------------------------------------ 7: sunrise, the alarm
def s07(cv, A):
    body_bg(cv, A.t, grade="sunrise", seed=15)
    al = A.w("alarm")
    ring = A.ramp(al - 0.2, al)
    liver(cv, 600, 1390, 1.2, t=A.t, expr="dead", talk=talking(A), blink=A.blink(0.3, 1.8), arms=((-370, 175), (440, 60)),
          sweat=0.8, tilt=-7 + 1.5 * A.osc(2.6), sq=0.84 + 0.015 * A.osc(3.0) - 0.04 * ring * abs(math.sin(A.t * 30)),
          look=(0.7, -0.4) if ring > 0.5 else (0, 0.3))
    phone(cv, 1010, 900, 0.82, "7:00", "ALARM", t=A.t, ring=ring, ang=8)
    if A.t > al:
        k = out_back(ease((A.t - al) / 0.22), 2.2)
        cv.c.save()
        cv.c.translate(430, 820)
        cv.c.scale(0.3 + 0.7 * k, 0.3 + 0.7 * k)
        stamp(cv, 0, 0, 0.85, "2 HRS", "TILL THE ALARM", rgb=(255, 222, 60), ang=-6, size=200)
        cv.c.restore()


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
