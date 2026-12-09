"""YOU WALKED TO THE SOUTH POLE: Scott's race to the Pole, 1911-12, told in the second person. About 2:51.

One camera loops around one wall, the same way the journey went: a polar map in the middle (Cape Evans
on the left, the Pole on the right), the cold open and the end out on the cork to the left, the race and
the journey south along the top, the Pole on the right, the march home along the bottom, back to a tent
eleven miles short of a depot. Every time comes from the voiceover (doc.L / doc.E / doc.W).

World units are 4K pixels at zoom 1. The map is a south-polar azimuthal projection (make_polar.py).
"""
import math
import os

import skia

from engine import (HILITE, INK, WHITE, BigText, Counter, Film, GeoMap, Item, PaperDoc, PenMark, Print, Route,
                    Stamp, StringLine, XMarker, draw_text, ease_out_cubic, paint, ramp)

K = 42000                                   # world px per radian of arc from the Pole
ORIGIN = (0.115 * K, 0.044 * K)             # puts the map sheet's centre at world (0, 0)
CX = -13600                                 # cold open (and the end), out on the cork left of the map
RED = (176, 30, 24)                         # Scott's route
NOR = (52, 56, 70)                          # Amundsen's route

# a polar map: pale ice on a grey sea, the ice shelves a shade bluer, thin brown coast
POLAR = dict(sheet=(226, 220, 204), water=(98, 114, 124), land=(226, 224, 217), border=(96, 88, 78), relief=0.3,
             neighbor=(198, 208, 214), neighbor_line=(198, 208, 214), dark=(198, 208, 214), dark_line=(198, 208, 214),
             frame=(90, 80, 70))
DATE = dict(rgb=(30, 26, 22), bar=HILITE, bar_h=0.92, shadow=False, type_on=0.5)
MAPMK = dict(label_rgb=INK, shadow=False)   # markers on the light map: dark labels, no shadow
BIG = dict(size=2.0, label_size=140, **MAPMK)


class Graticule(Item):
    """Dashed latitude circles round the Pole, clipped to the map sheet: reads as a polar chart."""
    z = 0.5

    def __init__(self, m, pole, K, lats=(80, 85)):
        super().__init__(-1)
        self.m, (self.px, self.py), self.K, self.lats = m, pole, K, lats

    def bounds(self, res):
        return self.m.sheet()

    def draw(self, c, res, t):
        inner = self.m.sheet().makeInset(70, 70)
        c.save(); c.clipRect(inner, skia.ClipOp.kIntersect, True)
        p = paint(INK, 0.26, stroke=7)
        p.setPathEffect(skia.DashPathEffect.Make([70, 50], 0))
        for lat in self.lats:
            r = math.radians(90 - lat) * self.K
            c.drawCircle(self.px, self.py, r, p)
            a = math.radians(-128)
            draw_text(c, res, f"{lat}°S", self.px + r * math.cos(a) + 40, self.py + r * math.sin(a) - 30, 120, "labelm", INK, 0.5)
        c.restore()


# Scott's last entry (P18): the two handwritten lines, as fractions of the image [x0, x1, y]
LAST_LINES = [(0.18, 0.95, 0.815), (0.20, 0.76, 0.893)]  # measured on the facsimile (assets/prep/photos/P18.jpg)


class MapText(Item):
    """Letter-spaced place names printed on the chart (the sea, the shelf, the plateau)."""
    z = 0.6

    def __init__(self, m, labels):
        super().__init__(-1)
        self.m, self.labels = m, labels

    def bounds(self, res):
        return self.m.sheet()

    def draw(self, c, res, t):
        for text, x, y, size, a in self.labels:
            draw_text(c, res, text, x, y, size, "labelm", INK, a, 0.32, "center")


def lerp(a, b, u):
    return (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u)


# 9:16 Shorts: SP_PORTRAIT=1.75 render.py --size 1080x1920 ... The engine scales the world to the frame WIDTH, so a
# portrait frame would show the landscape width at a smaller size; multiplying every zoom by F crops the centre
# of each shot instead (F=1.75 keeps 57% of the width and shows more board above and below, which the spotlight
# dims). PORTRAIT_FIX re-frames the shots whose hero is wider than that.
PORTRAIT = float(os.environ.get("SP_PORTRAIT", "0") or 0)


def portrait(film, F, fixes):
    """fixes: [(t0, t1, factor, dx, dy)]: camera and spotlight keys inside [t0, t1] use that zoom factor and offset."""
    def adj(t):
        for t0, t1, f, dx, dy in fixes:
            if t0 <= t <= t1:
                return f, dx, dy
        return F, 0, 0
    cams = []
    for (t, x, y, z, r) in film.cam_keys:
        f, dx, dy = adj(t)
        cams.append((t, x + dx, y + dy, z * f, r))
    focs = []
    for (t, x, y, rad, st) in film.focus_keys:
        f, dx, dy = adj(t)
        focs.append((t, x + dx, y + dy, rad, st))
    film.cam_keys, film.focus_keys, film._cam = cams, focs, None


class Slot(Item):
    """An empty frame on the end card, where YouTube's end-screen element goes: a 16:9 video, or the round
    subscribe button. Dark so the element sits on it cleanly; labelled so the card still reads without one."""
    z = 60

    def __init__(self, x, y, w, h, t_in, label, round_=False):
        super().__init__(t_in)
        self.x, self.y, self.w, self.h, self.label, self.round = x, y, w, h, label, round_

    def bounds(self, res):
        return skia.Rect.MakeLTRB(self.x - self.w, self.y - self.h, self.x + self.w, self.y + self.h + 600)

    def draw(self, c, res, t):
        a = ramp(t, self.t_in, 0.6) * self.fade(t)
        if a <= 0:
            return
        u = ease_out_cubic(ramp(t, self.t_in, 0.7))
        w, h = self.w * (0.94 + 0.06 * u), self.h * (0.94 + 0.06 * u)
        r = skia.Rect.MakeXYWH(self.x - w / 2, self.y - h / 2, w, h)
        if self.round:
            c.drawCircle(self.x, self.y, w / 2, paint((14, 12, 10), 0.88 * a))
            c.drawCircle(self.x, self.y, w / 2, paint((236, 230, 218), 0.85 * a, stroke=12))
        else:
            c.drawRect(r, paint((14, 12, 10), 0.88 * a))
            c.drawRect(r, paint((236, 230, 218), 0.85 * a, stroke=12))
        draw_text(c, res, self.label, self.x, self.y + self.h / 2 + 260, 150, "cond", (240, 236, 228), a, 0.14, "center")


def build_film(doc):
    L, E, W = doc.L, doc.E, doc.W
    res = doc.res()
    film = Film(doc.duration, fps=30, look="wall")
    cam, foc, shot, cue = film.cam, film.focus, film.shot, film.cue

    ant = film.add(GeoMap(doc.map("antarctica"), K, ORIGIN, look=POLAR))
    C, D, T = ant.place("Cape Evans"), ant.place("One Ton Depot"), ant.place("Final camp")
    G1, G2, LS, P = ant.place("Beardmore foot"), ant.place("Beardmore head"), ant.place("Last support"), ant.place("South Pole")
    F, AH = ant.place("Framheim"), ant.place("Axel Heiberg")
    film.add(Graticule(ant, P, K))
    film.add(MapText(ant, [("ROSS  SEA", -5600, -3300, 190, 0.5), ("ROSS  ICE  SHELF", -1700, -350, 170, 0.42),
                           ("POLAR  PLATEAU", 5000, -1900, 170, 0.42), ("VICTORIA  LAND", -4300, 3700, 150, 0.4)]))
    TD = lerp(T, D, 0.5)                                   # the gap: tent to depot, 11 miles

    # ============================================================ HOOK (0): open on the real photograph
    # A second print of the Polar Party photo, above the cold open; it leaves as the camera drops to MARCH 1912.
    HX, HY = CX, -6600
    hookp = film.add(Print("P16", HX, HY, 3000, rot=-1.0, t_in=-1, t_out=L(1) + 0.6, label="THE SOUTH POLE · JAN 18, 1912",
                           label_t=W(0, "photo") - 0.1))
    hookp.dim = lambda t, t0=W(0, "dead"): 0.5 * min(1.0, max(0.0, (t - t0) / 0.9))
    sx, sy = doc.on(hookp, 0.555, 0.205)                   # Scott: standing, centre
    film.add(PenMark("ellipse", sx, sy, 470, 560, t_in=W(0, "You") + 0.25, dur=0.6, width=16, seed=4, rot=-4, t_out=L(1) + 0.6))
    cue("impact", W(0, "dead") + 0.45, 0.3)

    shot(0.0, HX, HY + 100, 0.62, -0.6, strength=0.35)
    shot(W(0, "photo") + 0.3, HX + 120, HY + 330, 0.8, -0.3, strength=0.4)
    shot(W(0, "dead") + 0.2, sx - 150, sy + 250, 1.12, 0.2, strength=0.45)
    shot(E(0) + 0.15, sx - 160, sy + 270, 1.16, 0.3, strength=0.45)

    # ============================================================ COLD OPEN (1-4)
    cold_out = L(5) if PORTRAIT else None       # a 9:16 frame is tall enough to catch these again at line 32
    film.add(BigText("MARCH 1912", CX, -2700, 640, L(1) - 0.2, t_out=cold_out, **DATE))
    film.add(BigText("ROSS ICE SHELF", CX, -1850, 330, W(1, "blizzard") - 0.2, t_out=cold_out, rgb=WHITE, rules=True))
    film.add(XMarker(*T, "YOUR TENT", t_in=W(1, "tent"), t_out=L(3) - 0.3, side="right", **BIG))
    film.add(StringLine((CX + 1500, -1950), T, t_in=W(1, "tent") + 0.05, dur=0.8, sag=0.04, width=16))
    film.add(BigText("FUEL: NONE", CX, -450, 440, W(2, "fuel") - 0.1, t_out=cold_out, rgb=WHITE, hit=0.3))
    film.add(BigText("FOOD: 1-2 DAYS", CX, 450, 440, W(2, "food") - 0.1, t_out=cold_out, rgb=WHITE, hit=0.3))
    # 3: the close-up on the gap; it leaves with the flashback (off screen) and comes back for the bookend at line 30
    gap_out = L(5) + 0.4
    film.add(XMarker(*T, "YOU", t_in=L(3) + 0.1, t_out=gap_out, side="right", size=0.6, label_size=95, **MAPMK))
    film.add(XMarker(*D, "ONE TON DEPOT", t_in=W(3, "depot"), t_out=gap_out, side="left", size=0.6, label_size=95, **MAPMK))
    film.add(PenMark("arrow", TD[0], TD[1] - 20, 120, 34, t_in=W(3, "eleven") - 0.2, dur=0.45, width=7, seed=2, t_out=gap_out,
                     rot=math.degrees(math.atan2(D[1] - T[1], D[0] - T[0])) + 180))
    film.add(Counter(TD[0], TD[1] + 470, 300, 11, W(3, "eleven") - 0.05, dur=0.6, caption="MILES", rgb=INK, t_out=gap_out))
    title_t = E(4) + 0.35
    film.add(BigText("YOU WALKED TO THE SOUTH POLE", 0, -6300, 880, title_t, t_out=L(6), rgb=(244, 240, 232)))
    film.add(BigText("SOMEONE GOT THERE FIRST", 0, -5350, 380, title_t + 0.8, t_out=L(6), **DATE))
    cue("boom", title_t, 0.6)

    shot(L(1) - 0.25, CX, -2500, 1.05, -1.0, strength=0.5)
    shot(W(1, "blizzard"), CX - 200, -2250, 0.86, -0.6, strength=0.5)
    shot(W(1, "tent") + 0.5, -7200, -300, 0.3, 0.0, radius=6500, strength=0.25)   # the string runs to the tent
    shot(E(1), -4200, 700, 0.42, 0.3, radius=4200, strength=0.3)
    shot(L(2) + 0.3, CX, -200, 0.66, -0.4)
    shot(E(2), CX + 100, 0, 0.7, -0.2)
    shot(L(3) + 0.35, TD[0], TD[1] + 150, 1.6, 0.4, radius=900, strength=0.45)  # tiny on the map: 11 miles
    shot(E(3), TD[0], TD[1] + 200, 2.0, 0.6, radius=750, strength=0.5)
    shot(E(4) - 0.1, TD[0], TD[1] + 200, 2.2, 0.7, radius=600, strength=0.6)
    shot(title_t + 0.5, 0, -4500, 0.3, 0.0, radius=5500, strength=0.35)
    shot(L(5) + 0.5, -100, -4650, 0.31, -0.2, radius=5500, strength=0.35)

    # ============================================================ THE RACE (5-10)
    cue("riser", L(5) - 1.2, 0.45, dur=1.1)
    film.add(BigText("OCTOBER 1910 · MELBOURNE", -12600, -12250, 380, W(5, "Seventeen") + 0.2, **DATE))
    tele = film.add(PaperDoc(-12600, -10000, 2700, 2050, rot=-1.5, t_in=W(5, "telegram") - 0.15, rows=5, row_start=0.4,
                             header=(("TELEGRAM", 170, "serif"), ("MELBOURNE  ·  OCTOBER 1910", 70, "mono")),
                             sentence="FRAM PROCEEDING ANTARCTIC", sentence_row=1, sentence_size=150))
    for k, ((hx, hy), hw) in enumerate(tele.phrase_spans(res, "FRAM PROCEEDING ANTARCTIC")):
        film.add(PenMark("highlight", hx, hy - 30, hw + 60, 0, t_in=W(5, "Melbourne") - 0.2 + 0.3 * k, dur=0.4, width=150, rot=-1.5, seed=3 + k))
    amu = film.add(Print("P02", -9300, -10250, 1650, rot=1.8, t_in=W(6, "Norwegian") - 0.1, label="ROALD AMUNDSEN", label_t=W(6, "Roald")))
    sco = film.add(Print("P01", -5700, -10300, 2500, rot=-1.2, t_in=W(7, "Captain") - 0.2,
                         label="CAPT. ROBERT FALCON SCOTT", label_t=W(7, "Robert")))
    film.add(StringLine(doc.on(amu, 0.5, 0.02), doc.on(sco, 0.5, 0.02), t_in=W(7, "race") - 0.25, dur=0.6, sag=0.12, width=14))
    hut = film.add(Print("P03", -4300, -6950, 2300, rot=1.4, t_in=W(8, "hut") - 0.15, label="CAPE EVANS, ROSS ISLAND", label_t=W(8, "Ross")))
    film.add(XMarker(*C, "CAPE EVANS", t_in=W(8, "Ross"), side="left", **BIG))
    film.add(StringLine(doc.on(hut, 0.5, 1.0), C, t_in=W(8, "Ross") + 0.1, dur=0.7, sag=0.03, width=16))
    film.add(BigText("NOVEMBER 1, 1911", -5700, -1750, 330, W(9, "November") - 0.1, t_out=L(11), **DATE))
    film.add(XMarker(*P, "SOUTH POLE", t_in=W(9, "South"), side="right", **BIG))
    film.add(Route(C, D, W(9, "set") - 0.1, dur=1.0, bend=0.1, width=34, rgb=RED))
    film.add(Counter(2700, 3650, 800, 900, W(10, "nine") - 0.15, dur=1.0, caption="MILES TO THE POLE", rgb=INK, t_out=L(12)))

    shot(W(5, "telegram") + 0.2, -12600, -11000, 0.55, -0.8)
    shot(W(5, "Melbourne"), -12600, -10150, 0.85, -1.0)
    shot(E(5), -12500, -10050, 0.92, -1.2)
    shot(W(6, "Norwegian") + 0.25, -9300, -10050, 0.72, 0.2)
    shot(E(6), -9300, -9950, 0.78, 0.4)
    shot(W(7, "Captain") + 0.2, -5750, -10100, 0.88, -0.4)
    shot(W(7, "race") - 0.3, -7500, -10150, 0.45, 0.0, radius=3800, strength=0.4)
    shot(E(7) + 0.1, -7400, -10050, 0.47, 0.2, radius=3800, strength=0.4)
    shot(W(8, "hut") + 0.2, -4300, -6750, 0.8, 0.6)
    shot(W(8, "edge") - 0.1, -3600, 700, 0.42, 0.1, radius=5000, strength=0.3)
    shot(W(9, "November") + 0.2, -4500, 100, 0.42, -0.2, radius=5000, strength=0.3)
    shot(W(9, "South") + 0.25, 500, 1000, 0.28, 0.0, radius=9000, strength=0.2)
    shot(W(10, "nine") + 0.3, 1300, 1700, 0.3, 0.2, radius=7000, strength=0.25)
    shot(E(10) + 0.4, 1400, 1800, 0.31, 0.3, radius=7000, strength=0.25)

    # ============================================================ SOUTH (11-15)
    sled = film.add(Print("P04", -300, -7700, 2400, rot=-1.5, t_in=W(11, "motor") - 0.15))
    film.add(Stamp("BROKE DOWN", -300, -7550, 290, rot=-8, t_in=W(11, "break")))
    pon = film.add(Print("P05", 3000, -7750, 2400, rot=1.2, t_in=W(11, "ponies") - 0.15))
    pon.dim = lambda t, t0=W(11, "shot"): 0.5 * min(1.0, max(0.0, (t - t0) / 0.8))
    dogs = film.add(Print("P06", 6300, -7650, 2400, rot=-1.0, t_in=W(12, "dog") - 0.15, t_out=W(12, "turn") + 0.15))
    dogs.exit_vec = (-600, -900)
    film.add(Route(D, G1, W(12, "From") - 0.2, dur=2.2, bend=0.06, width=34, rgb=RED))
    film.add(Route(G1, G2, W(13, "Up") - 0.1, dur=1.5, bend=0.12, width=34, rgb=RED))
    gla = film.add(Print("P07", 9900, -7450, 2600, rot=1.5, t_in=W(13, "glacier") - 0.15, label="BEARDMORE GLACIER", label_t=W(13, "hundred")))
    film.add(StringLine(doc.on(gla, 0.15, 0.95), G1, t_in=W(13, "hundred"), dur=0.7, sag=0.03, width=14))
    film.add(Counter(9900, -5650, 560, 10000, W(13, "two") - 0.2, dur=0.9, suffix=" FT", caption="THE POLAR PLATEAU"))
    film.add(BigText("JANUARY 4, 1912", 3100, 450, 330, W(14, "January") - 0.1, t_out=L(16), **DATE))
    film.add(Route(G2, LS, W(14, "last") - 0.1, dur=1.0, bend=0.1, width=34, rgb=RED))
    film.add(XMarker(*LS, None, t_in=W(14, "turns") - 0.1, size=1.4, **MAPMK))
    names = [("P09", "WILSON", "Wilson"), ("P10", "BOWERS", "Bowers"), ("P11", "OATES", "Oates"), ("P12", "EVANS", "Evans"),
             ("P13", "YOU", "you")]
    row = {}
    for k, (key, label, word) in enumerate(names):
        x = 11000 + 2100 * k
        row[label] = film.add(Print(key, x, -1050, 1750, rot=(-1.6, 1.2, -0.8, 1.5, -1.0)[k], t_in=W(15, word) - 0.12,
                                    label=label, label_t=W(15, word) + 0.1))

    shot(L(11) + 0.3, 1300, -7300, 0.5, -0.3)
    shot(W(11, "break") + 0.2, -300, -7400, 0.78, -0.6)
    shot(W(11, "ponies") + 0.4, 3000, -7600, 0.8, 0.3)
    shot(E(11) + 0.2, 3100, -7600, 0.82, 0.5)
    shot(W(12, "dog") + 0.2, 5800, -7400, 0.7, -0.3)
    shot(W(12, "From") + 0.1, -1000, 1000, 0.36, 0.0, radius=6500, strength=0.25)   # the route crosses the ice shelf
    shot(E(12), 0, 1300, 0.4, 0.2, radius=5500, strength=0.25)
    shot(W(13, "glacier") + 0.1, 900, 1500, 0.6, 0.3, radius=3000, strength=0.35)
    shot(W(13, "hundred") + 0.3, 9800, -7050, 0.64, 0.0)
    shot(W(13, "two") + 0.1, 9900, -6750, 0.57, 0.4)
    shot(E(13) + 0.1, 9900, -6800, 0.56, 0.5)
    shot(L(14) + 0.35, 3300, 1300, 0.46, 0.0, radius=4200, strength=0.3)
    shot(W(14, "last") + 0.3, 3500, 1350, 0.45, 0.1, radius=4200, strength=0.3)
    shot(E(14) + 0.15, 3600, 1300, 0.46, 0.2, radius=4200, strength=0.3)
    shot(L(15) + 0.2, 11300, -900, 0.7, -0.2)
    shot(W(15, "Bowers") + 0.15, 13200, -900, 0.7, 0.0)
    shot(W(15, "Oates") + 0.15, 15250, -880, 0.7, 0.1)
    shot(W(15, "Evans") + 0.15, 17250, -860, 0.7, 0.3)
    shot(W(15, "you") + 0.25, 19200, -800, 0.7, 0.6)
    shot(E(15) + 0.5, 19200, -750, 0.74, 0.7)

    # ============================================================ THE POLE (16-23)
    cue("riser", L(16) - 1.0, 0.4, dur=0.95)
    film.add(BigText("JANUARY 16, 1912", 15200, 1900, 380, W(16, "January") - 0.1, **DATE))
    film.add(PenMark("ellipse", 13100, -900, 2300, 3100, t_in=W(16, "Bowers") - 0.1, dur=0.6, width=22, seed=6, rot=4))
    film.add(XMarker(*F, "FRAMHEIM", t_in=L(17) + 0.1, t_out=L(24), side="left", label_rgb=NOR, shadow=False, size=1.6, label_size=130))
    film.add(Route(F, AH, W(17, "Sledge") - 0.1, dur=1.2, bend=-0.1, width=30, rgb=NOR, t_out=L(24)))
    film.add(Route(AH, P, W(17, "Ski") - 0.1, dur=1.0, bend=-0.08, width=30, rgb=NOR, t_out=L(24)))
    nor = film.add(Print("P14", 12000, 5200, 3000, rot=-1.2, t_in=W(17, "paw") - 0.2, label="AMUNDSEN'S TEAM · DEC 1911", label_t=W(17, "dogs")))
    film.add(Counter(16300, 4700, 900, 34, W(18, "thirty") - 0.15, dur=0.8, caption="DAYS"))
    film.add(Stamp("SECOND", 16300, 5900, 330, rot=-7, t_in=W(18, "days") + 0.1))
    cue("boom", E(18) + 0.05, 0.45)          # after "days", not on top of it
    diary = film.add(PaperDoc(19700, 5200, 2500, 3100, rot=1.4, t_in=W(19, "write") - 0.25, rows=14, row_start=0.3,
                              header=(("JOURNAL", 130, "serif"), ("WEDNESDAY, JANUARY 17, 1912", 62, "mono")),
                              sentence="Great God! this is an awful place and terrible enough for us to have laboured to it "
                                       "without the reward of priority.", sentence_row=2, sentence_size=96))
    gspans = diary.phrase_spans(res, "Great God! this is an awful place")
    for k, ((hx, hy), hw) in enumerate(gspans):
        film.add(PenMark("highlight", hx, hy - 26, hw + 50, 0, t_in=W(19, "Great") - 0.3 + 0.3 * k, dur=0.4, width=105, rot=1.4, seed=9 + k))
    tent = film.add(Print("P15", 12300, 9300, 2700, rot=1.2, t_in=W(20, "tent") - 0.2, label="AMUNDSEN'S TENT · JAN 18, 1912", label_t=W(20, "Inside")))
    film.add(Stamp("PROOF", 12300, 9100, 400, rot=-10, t_in=W(21, "Proof") - 0.05))
    party = film.add(Print("P16", 16700, 9500, 3000, rot=-1.0, t_in=W(22, "pose") - 0.15, label="THE POLAR PARTY · JAN 18, 1912", label_t=W(22, "photograph")))
    film.add(Route(P, LS, W(23, "turn") - 0.1, dur=0.9, bend=-0.16, width=34, rgb=RED))
    film.add(Route(LS, G2, W(23, "turn") + 0.8, dur=0.9, bend=-0.16, width=34, rgb=RED))
    film.add(Counter(2700, 3650, 800, 900, W(23, "nine") - 0.15, dur=1.0, caption="MILES TO GO", rgb=INK, t_out=L(25)))

    shot(L(16) + 0.3, 14600, 300, 0.5, -0.2)
    shot(W(16, "Bowers") + 0.2, 13200, -700, 0.72, 0.3)
    shot(E(16) - 0.2, 13200, -600, 0.76, 0.5)
    shot(L(17) + 0.4, 1500, -300, 0.3, 0.0, radius=8000, strength=0.2)          # tracks: Amundsen's route got there first
    shot(W(17, "Ski") + 0.4, 2200, 0, 0.32, 0.2, radius=7000, strength=0.2)
    shot(W(17, "paw") + 0.3, 12000, 5500, 0.72, -0.4)
    shot(E(17), 12000, 5600, 0.76, -0.6)
    shot(W(18, "thirty") + 0.1, 13800, 5250, 0.5, 0.2)
    shot(E(18) + 0.1, 13900, 5300, 0.48, 0.3)
    shot(W(19, "write") + 0.2, 19600, 5000, 0.8, 0.8)
    (gx, gy), _ = gspans[0]
    shot(W(19, "Great") + 0.1, gx + 250, gy + 150, 1.15, 1.2)
    shot(E(19) + 0.1, gx + 300, gy + 200, 1.2, 1.3)
    shot(W(20, "tent") + 0.25, 12300, 9550, 0.72, 0.6)
    shot(E(20), 12300, 9650, 0.76, 0.8)
    shot(W(21, "Proof") + 0.2, 12300, 9300, 0.85, 0.4)
    shot(E(21), 12350, 9350, 0.88, 0.3)
    shot(W(22, "pose") + 0.2, 16700, 9750, 0.66, -0.3)
    shot(W(22, "Nobody"), 16700, 9300, 1.0, -0.6)
    shot(E(22), 16700, 9300, 1.05, -0.7)
    shot(W(23, "turn") + 0.2, 2600, 1800, 0.36, 0.0, radius=6000, strength=0.25)
    shot(E(23) + 0.3, 2300, 2200, 0.36, -0.2, radius=6000, strength=0.25)

    # ============================================================ THE MARCH HOME (24-29)
    cue("riser", L(24) - 0.95, 0.35, dur=0.9)
    BY = 8800                                              # the bottom row, under the map
    film.add(BigText("FEBRUARY 17, 1912", 4300, 5800, 380, W(24, "February") - 0.1, **DATE))
    film.add(Route(G2, G1, L(24) + 0.2, dur=1.0, bend=-0.16, width=34, rgb=RED))
    film.add(XMarker(*G1, None, t_in=W(24, "foot") - 0.1, size=1.4, **MAPMK))
    eva = film.add(Print("P12", 900, BY - 100, 1700, rot=-1.5, t_in=W(24, "Edgar") - 0.15, label="P.O. EDGAR EVANS", label_t=W(24, "Evans")))
    eva.dim = lambda t, t0=W(24, "dies"): 0.55 * min(1.0, max(0.0, (t - t0) / 0.9))
    row["EVANS"].dim = eva.dim
    film.add(StringLine(G1, doc.on(eva, 0.5, 0.0), t_in=W(24, "foot") + 0.1, dur=0.6, sag=0.03, width=14))
    M1, M2 = lerp(G1, T, 0.4), lerp(G1, T, 0.82)
    paper1 = film.add(Print("P17", -2600, BY + 100, 2600, rot=1.6, paper=True, t_in=W(25, "Tasmania") - 0.1))
    for k, (fx0, fx1, fy, word) in enumerate([(0.675, 0.89, 0.197, "world"), (0.70, 0.955, 0.239, "won")]):
        hx, hy = doc.on(paper1, (fx0 + fx1) / 2, fy)
        film.add(PenMark("highlight", hx, hy, (fx1 - fx0) * 2600, 0, t_in=W(25, word) - 0.3, dur=0.4, width=72, rot=1.6, seed=31 + k))
    film.add(Route(G1, M1, W(25, "walking") - 0.3, dur=1.3, bend=-0.08, width=34, rgb=RED))
    film.add(Counter(-6100, BY - 700, 900, -40, W(26, "minus") - 0.15, dur=0.7, suffix="°", caption="ON THE ICE SHELF", t_out=L(27) + 0.2))
    film.add(Route(M1, M2, L(26) + 0.1, dur=1.6, bend=-0.08, width=34, rgb=RED))
    oat = film.add(Print("P11", -9400, BY - 100, 1800, rot=1.5, t_in=W(27, "Oates") - 0.15, label="CAPT. LAWRENCE OATES", label_t=W(27, "feet"),
                         t_out=W(29, "walks") + 0.1))
    oat.exit_vec = (-900, 1300)
    row["OATES"].dim = lambda t, t0=W(29, "walks"): 0.55 * min(1.0, max(0.0, (t - t0) / 0.9))
    odoc = film.add(PaperDoc(-12900, BY + 100, 2600, 3200, rot=-1.2, t_in=W(28, "says") - 0.3, rows=14, row_start=0.3,
                             header=(("JOURNAL", 130, "serif"), ("FRIDAY, MARCH 16 OR SATURDAY 17, 1912", 56, "mono")),
                             sentence="He said, ‘I am just going outside and may be some time.’ He went out into the "
                                      "blizzard and we have not seen him since.", sentence_row=2, sentence_size=92))
    ospans = odoc.phrase_spans(res, "I am just going outside and may be some time.")
    for k, ((hx, hy), hw) in enumerate(ospans):
        film.add(PenMark("highlight", hx, hy - 26, hw + 50, 0, t_in=W(28, "going") - 0.35 + 0.4 * k, dur=0.45, width=105, rot=-1.2, seed=13 + k))
    for k in range(4):
        cue("heartbeat", W(28, "I am") + 0.2 + k * 0.95, 0.5)

    shot(L(24) + 0.3, 2000, 3800, 0.42, 0.0, radius=5000, strength=0.25)
    shot(W(24, "Edgar") + 0.3, 1300, BY - 1200, 0.62, -0.3)
    shot(W(24, "dies") + 0.1, 900, BY, 0.76, -0.5)
    shot(E(24) + 0.2, 900, BY + 100, 0.8, -0.6)
    shot(W(25, "Tasmania") + 0.2, -2600, BY + 100, 0.72, 0.5)
    nx, ny = doc.on(paper1, 0.81, 0.24)
    shot(W(25, "world") - 0.1, nx, ny, 1.3, 1.0)
    shot(W(25, "still") - 0.1, nx, ny + 20, 1.36, 1.1)
    shot(W(25, "walking") + 0.15, -1700, 4300, 0.32, 0.0, radius=8000, strength=0.2)   # pull back: the paper, then the route
    shot(L(26) + 0.4, -1800, 2100, 0.45, -0.2, radius=4500, strength=0.25)
    shot(W(26, "falls"), -2000, 2200, 0.46, -0.2, radius=4500, strength=0.25)
    shot(W(26, "minus") + 0.3, -6100, BY - 1100, 0.62, -0.3)
    shot(E(26), -6100, BY - 1000, 0.66, -0.4)
    shot(W(27, "Oates") + 0.25, -9400, BY + 100, 0.7, 0.4)
    shot(E(27), -9400, BY + 200, 0.74, 0.5)
    shot(W(28, "says") + 0.1, -12800, BY, 0.72, -0.5)
    (ox, oy), _ = ospans[0]
    shot(W(28, "going"), ox + 400, oy + 200, 1.05, -1.0)
    shot(E(28), ox + 500, oy + 250, 1.1, -1.1)
    shot(W(29, "walks") - 0.1, -11100, BY - 50, 0.58, 0.0)
    shot(E(29) + 0.3, -11300, BY, 0.55, 0.2)          # the diary, and the empty place where he stood

    # ============================================================ ELEVEN MILES (30-33)
    film.add(Route(M2, T, L(30) + 0.3, dur=1.1, bend=-0.08, width=26, rgb=RED))
    film.add(XMarker(*T, "YOU", t_in=L(30) + 0.9, side="right", size=0.6, label_size=95, **MAPMK))
    film.add(XMarker(*D, "ONE TON DEPOT", t_in=W(30, "depot") - 0.2, side="left", size=0.6, label_size=95, **MAPMK))
    film.add(Counter(TD[0], TD[1] + 470, 300, 11, W(30, "eleven") - 0.05, dur=0.6, caption="MILES", rgb=INK))
    film.add(PenMark("ellipse", TD[0], TD[1] + 10, 520, 300, t_in=W(30, "eleven") - 0.15, dur=0.6, width=11, seed=17, rot=-8))
    film.add(BigText("MARCH 29, 1912", CX, 2050, 460, W(32, "March") - 0.1, t_out=L(34), **DATE))
    last = film.add(Print("P18", CX, 4850, 2000, rot=-1.0, t_in=W(32, "last") - 0.25))
    for k, (fx0, fx1, fy) in enumerate(LAST_LINES):
        (lx, ly) = doc.on(last, (fx0 + fx1) / 2, fy)
        film.add(PenMark("highlight", lx, ly, (fx1 - fx0) * 2000, 0, t_in=(W(33, "God"), W(33, "after"))[k] - 0.35, dur=0.45,
                         width=150, rot=-1.0, seed=19 + k))
    film.room_tone = [[0.0, E(33) + 0.2], [L(34) - 0.4, film.duration]]

    shot(L(30) + 0.3, -1500, 1900, 0.5, 0.0, radius=3600, strength=0.3)
    shot(W(30, "eleven") - 0.1, TD[0], TD[1] + 200, 1.3, 0.4, radius=1000, strength=0.5)
    shot(E(30) + 0.2, TD[0], TD[1] + 200, 1.45, 0.5, radius=900, strength=0.55)
    shot(E(31) - 0.4, TD[0] - 40, TD[1] + 150, 1.8, 0.8, radius=480, strength=0.82)   # the storm closes in
    shot(W(32, "March") + 0.3, CX, 2500, 0.7, -0.3)
    shot(W(32, "last") + 0.3, CX, 4300, 0.6, -0.4)
    shot(E(32) + 0.1, CX, 4500, 0.64, -0.5)
    lx, ly = doc.on(last, 0.42, (LAST_LINES[0][2] + LAST_LINES[1][2]) / 2)
    shot(L(33) + 0.2, lx, ly, 0.95, -0.9)
    shot(E(33) + 1.2, lx, ly - 30, 1.02, -1.0)

    # ============================================================ CLOSE (34-37)
    cue("riser", L(34) - 1.1, 0.3, dur=1.0)
    cairn = film.add(Print("P19", CX - 4400, -1500, 2700, rot=1.2, t_in=W(34, "search") - 0.2, label="NOVEMBER 12, 1912", label_t=W(34, "finds")))
    paper2 = film.add(Print("P20", CX - 4400, 3800, 2600, rot=-1.4, paper=True, t_in=W(35, "February") - 0.1))
    for k, (fx0, fx1, word) in enumerate([(0.005, 0.47, "world"), (0.47, 0.96, "happened")]):
        hx, hy = doc.on(paper2, (fx0 + fx1) / 2, 0.214)
        film.add(PenMark("highlight", hx, hy, (fx1 - fx0) * 2600, 0, t_in=W(35, word) - 0.3, dur=0.45, width=120, rot=-1.4, seed=41 + k))
    film.add(Counter(-700, -1300, 1000, 1400, W(36, "fourteen") - 0.2, dur=1.1, suffix="+", caption="MILES WALKED", rgb=INK))
    film.add(PenMark("ellipse", TD[0], TD[1] + 20, 1500, 900, t_in=W(37, "eleven") - 0.2, dur=0.7, width=34, seed=23, rot=-6))
    cue("impact", W(37, "eleven"), 0.5)

    shot(W(34, "search") + 0.2, CX - 4400, -1250, 0.72, 0.5)
    shot(E(34), CX - 4400, -1200, 0.76, 0.6)
    shot(W(35, "February") + 0.3, CX - 4400, 3800, 0.7, -0.6)
    nx, ny = doc.on(paper2, 0.48, 0.27)
    shot(W(35, "world") - 0.1, nx, ny, 1.0, -1.0)
    shot(E(35), nx + 40, ny + 30, 1.05, -1.1)
    shot(W(36, "fourteen") + 0.1, 350, 0, 0.245, 0.0, radius=9000, strength=0.2)
    shot(E(36), 300, 100, 0.25, 0.0, radius=9000, strength=0.2)
    shot(W(37, "eleven") + 0.1, TD[0] + 500, TD[1] - 1100, 0.4, 0.0, radius=3400, strength=0.35)
    shot(E(37) + 1.0, -1500, 0, 0.24, 0.0, radius=9000, strength=0.25)
    shot(E(37) + 3.0, 700, -800, 0.095, 0.0, radius=30000, strength=0.05)     # the whole wall
    shot(E(37) + 3.5, 700, -700, 0.093, 0.0, radius=30000, strength=0.05)

    # ============================================================ END CARD (38): below the wall
    # Two dark frames for YouTube's end-screen elements (a video on the left, subscribe on the right).
    ECX, ECY = 700, 17600
    end_t = E(37) + 3.7
    film.add(BigText("NEXT TIME, YOU'LL BE SOMEONE ELSE", ECX, ECY - 1500, 400, end_t + 0.3, **DATE))
    film.add(Slot(ECX - 1900, ECY + 250, 3600, 2025, end_t + 0.6, "WATCH NEXT"))
    film.add(Slot(ECX + 2650, ECY + 250, 1500, 1500, end_t + 0.9, "SUBSCRIBE", round_=True))
    film.add(BigText("SECOND PERSON STORIES", ECX, ECY + 2300, 210, end_t + 1.2, rgb=(236, 230, 218), rules=True, shadow=False))
    shot(end_t + 0.8, ECX, ECY + 300, 0.42, 0.0, radius=7000, strength=0.15)
    shot(film.duration, ECX, ECY + 300, 0.425, 0.0, radius=7000, strength=0.15)

    film.fade_in, film.fade_out = 0.9, 2.4
    if PORTRAIT:
        portrait(film, PORTRAIT, [
            (0.0, 0.1, 1.65, 0, 0),                                  # the whole photograph...
            (0.2, W(0, "photo") + 0.6, 1.35, 0, 0),                  # ...its label, then the push on Scott
            (W(0, "dead"), E(0) + 0.2, 1.35, 0, 0),
            (L(1) - 0.3, E(1) + 0.1, 1.3, 0, -400),                  # MARCH 1912 whole
            (L(2) + 0.2, E(2) + 0.2, 1.35, 0, -700),                 # FUEL / FOOD under the date
            (L(3) + 0.2, E(4) + 0.2, 1.15, 0, 0),                    # ONE TON DEPOT and YOU both in
            (title_t + 0.4, L(5) + 0.6, 1.15, 0, -900),              # the title
            (W(5, "telegram"), E(5) + 0.1, 1.2, 0, -300),            # the telegram and its date line
            (W(7, "race") - 0.4, E(7) + 0.2, 1.15, 0, 0),            # Amundsen and Scott on one string
            (W(8, "edge") - 0.2, E(10) + 0.5, 1.25, 0, 0),           # the map: Cape Evans to the Pole
            (L(14) + 0.3, E(14) + 0.2, 1.3, 0, 0),
            (L(17) + 0.3, W(17, "Ski") + 0.5, 1.15, 0, 0),           # Amundsen's route
            (W(18, "thirty"), E(18) + 0.2, 1.4, 1500, 0),            # 34 DAYS and SECOND
            (L(30) + 0.2, E(31), 1.2, 0, 0),
            (W(35, "February"), E(35) + 0.05, 1.3, 0, 0),            # the 1913 headline
        ])
    return film
