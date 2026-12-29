"""The characters of the 3D stories. Runs inside Blender."""

import math
import random
from dataclasses import dataclass, field

import bpy
from characters import (
    add_expressions,
    beard,
    build_body,
    build_brows,
    build_eyes,
    build_mouth,
    build_rig,
    follow_body,
    follow_bone,
    hair_cap,
    lock,
    paint,
    ribbon,
    rock,
    shell,
    smooth,
    striped,
    surface,
    tube,
)
from mathutils import Vector

GOLD = (0.72, 0.40, 0.08)
WHITE = (0.80, 0.74, 0.64)
BROWN_BEAD = (0.20, 0.055, 0.02)


@dataclass
class Character:
    name: str
    body: bpy.types.Object
    rig: bpy.types.Object
    eyes: dict
    brows: dict
    mouth: bpy.types.Object
    source: bpy.types.Mesh  # the smooth body, for finding points on the skin
    brow_rest: dict = field(default_factory=dict)
    jaw: list = field(default_factory=list)  # hair that moves with the mouth

    def __post_init__(self):
        self.brow_rest = {k: (b.location.copy(), b.rotation_euler.copy()) for k, b in self.brows.items()}


def dhoti(name, source, colour, bottom, loose=0.030, seed=1, ratio=0.10, top=0.99, material=None):
    """Draped cloth from the waist down: the legs' own surface, pushed out in pleats."""
    def keep(co):
        return bottom < co.z < top and abs(co.x) < 0.24

    def push(co, normal):
        angle = math.atan2(co.y, co.x)
        fall = smooth(top, 0.62, co.z)
        pleats = 0.5 + 0.5 * math.sin(angle * 11 + co.z * 5)
        out = Vector((normal.x, normal.y, 0))
        return out * (0.012 + loose * (0.35 + fall) * (0.55 + 0.6 * pleats)) + Vector((0, 0, -0.01 * pleats * fall))

    return shell(f"dhoti_{name}", source, keep, push, ratio, material or paint(f"dhoti_{name}", colour, variation=0.14), seed)


def drape(name, source, colour, width=0.062, seed=2, over="L", ratio=0.14):
    """A cloth band from one shoulder to the opposite hip, front and back."""
    sign = 1 if over == "L" else -1

    def keep(co):
        x = co.x * sign
        if not 0.93 < co.z < 1.43 or abs(co.x) > 0.19:
            return False
        middle = 0.095 - (1.40 - co.z) * 0.44
        return abs(x - middle) < width * (1.15 if co.z > 1.3 else 1.0)

    def push(co, normal):
        return normal * (0.012 + 0.006 * math.sin(co.z * 70 + co.x * 60))

    return shell(f"drape_{name}", source, keep, push, ratio, paint(f"drape_{name}", colour, variation=0.12), seed)


def waistband(name, source, colour, z=0.975, height=0.03):
    def keep(co):
        return abs(co.z - z) < height and abs(co.x) < 0.2

    return shell(f"waist_{name}", source, keep, lambda co, n: Vector((n.x, n.y, 0)) * 0.034, 0.25, paint(f"waist_{name}", colour, variation=0.1), 4)


def beads(name, source, lowest, width, size, colour=BROWN_BEAD, count=40):
    """A necklace that lies on the chest and goes round the neck."""
    material = paint(f"beads_{name}_{lowest}", colour, rough=0.45, variation=0.25)
    parts, top = [], 1.425
    for i in range(count):
        angle = 2 * math.pi * i / count
        x, along = width * math.sin(angle), math.cos(angle)
        if along > 0:  # front, hanging down in a curve
            z = top - (top - lowest) * along ** 0.75
            point = surface(source, x * (0.72 + 0.28 * (1 - along)), z, size * 0.8)
        else:
            z = top + 0.012 * -along
            point = surface(source, x * 0.85, z, size * 0.8, back=True)
        if point is None:
            continue
        parts.append(rock(f"bead_{name}_{i}", point, (size,) * 3, material, seed=i, rough=0.15))
    return parts


def ash_marks(name, source, colour=(0.85, 0.80, 0.74)):
    material = paint("ash", colour, variation=0.05)
    points = [x / 100 for x in (-4.6, -3.1, -1.6, 0, 1.6, 3.1, 4.6)]
    return [ribbon(f"ash_{name}_{i}", source, [(x, z) for x in points], 0.0085, material) for i, z in enumerate((1.700, 1.7135, 1.727))]


def attach(rig, bone, objects):
    for obj in objects:
        follow_bone(obj, rig, bone)


def assemble(name, base, skin, iris, brow_colour, face, build, brow=None, glow=0.0):
    body, source = build_body(base, name, skin, face, build, glow=glow)
    add_expressions(body)
    eyes = build_eyes(name, iris)
    brows = build_brows(name, source, brow_colour, **(brow or {}))
    mouth = build_mouth(name, source)
    rig = build_rig(name, body)
    attach(rig, "head", [*eyes.values(), *brows.values(), mouth])
    return source, Character(name, body, rig, eyes, brows, mouth, source)


def markandeya(base):
    source, who = assemble("markandeya", base, (0.50, 0.20, 0.085), (0.16, 0.065, 0.025), (0.018, 0.012, 0.012),
                           {"nose": 0.017, "jaw": -0.07, "chin": 0.002}, {"chest": -0.10, "waist": -0.05, "arms": -0.10}, {"thick": 0.015})
    rig, black = who.rig, (0.020, 0.016, 0.020)
    hair = paint("hair_markandeya", black, rough=0.5, variation=0.3)
    parts = [hair_cap("markandeya", source, black, 0.026, 1.0, 4)]
    rng = random.Random(5)
    for i in range(9):  # a swept-back fringe
        x = -0.08 + i * 0.02
        parts.append(lock(f"fringe_{i}", (x, -0.128 + abs(x) * 0.45, 1.742), (x * 1.12 + 0.012, -0.035, 1.835 - abs(x) * 0.35), (0.004, -0.020, 0.018),
                          0.022 + rng.random() * 0.005, hair, i))
    for i in range(8):  # curls at the nape
        a = math.pi * (0.10 + 0.80 * i / 7)
        start = Vector((0.098 * math.cos(a), 0.035 + 0.055 * math.sin(a), 1.60))
        parts.append(lock(f"nape_{i}", start, start + Vector((0.012 * math.cos(a), 0.030, -0.125)), (0.02 * math.cos(a), 0.022, 0), 0.026, hair, 20 + i))
    parts.append(rock("bun", (0, 0.135, 1.735), (0.052, 0.046, 0.050), hair, 1, 3, 0.35))
    parts.append(tube("bun_cloth", [(0.050 * math.cos(t), 0.104 + 0.008 * math.sin(t), 1.728 + 0.050 * math.sin(t)) for t in [2 * math.pi * k / 10 for k in range(11)]],
                      [0.010] * 11, paint("saffron", (0.78, 0.27, 0.035)), 5))
    attach(rig, "head", parts)
    for cloth in (dhoti("markandeya", source, (0.76, 0.27, 0.04), 0.17, seed=3), waistband("markandeya", source, (0.55, 0.10, 0.03)),
                  drape("markandeya", source, WHITE, 0.046)):
        follow_body(cloth, who.body, rig)
    attach(rig, "chest", beads("markandeya", source, 1.30, 0.082, 0.0085))
    wrist = paint("beads_wrist", BROWN_BEAD, rough=0.45, variation=0.25)
    attach(rig, "forearm.R", [rock(f"wrist_bead_{k}", Vector((-0.378, -0.002, 0.968)) + Vector((-0.030 * math.cos(t), 0.031 * math.sin(t), -0.010 * math.cos(t))), (0.0085,) * 3, wrist, seed=k)
                              for k, t in enumerate(2 * math.pi * j / 11 for j in range(11))])
    return who


def shiva(base):
    source, who = assemble("shiva", base, (0.125, 0.225, 0.78), (0.20, 0.08, 0.025), (0.012, 0.012, 0.025),
                           {"nose": 0.022, "jaw": 0.06, "chin": 0.007}, {"chest": 0.13, "waist": -0.05, "arms": 0.20}, {"thick": 0.013, "angle": 0.10},
                           glow=0.09)  # a hint of his own light, or orange lamps would turn blue skin grey
    rig, black = who.rig, (0.016, 0.018, 0.034)
    hair = paint("hair_shiva", black, rough=0.5, variation=0.3)
    parts = [hair_cap("shiva", source, black, 0.018, 1.2, 9)]
    for i in range(9):  # hair drawn up into the knot
        x = -0.088 + i * 0.022
        parts.append(lock(f"up_{i}", (x, -0.125 + abs(x) * 0.5, 1.735), (x * 0.25, 0.012, 1.862), (x * 0.25, -0.026, 0.014), 0.021, hair, i))
    for i, (z, r) in enumerate(((1.850, 0.056), (1.898, 0.050), (1.942, 0.040), (1.978, 0.027))):
        parts.append(rock(f"jata_{i}", (0.006 * (-1) ** i, 0.018, z), (r, r, 0.031), hair, 1, i + 3, 0.30))
    for i in range(12):  # long locks over the back and shoulders
        a = math.pi * (0.0 + i / 11)
        start = Vector((0.100 * math.cos(a), 0.022 + 0.066 * math.sin(a), 1.64))
        reach = 0.44 + 0.07 * math.sin(i * 2.3)
        end = start + Vector((0.075 * math.cos(a), 0.060 + 0.045 * math.sin(a), -reach))
        parts.append(lock(f"long_{i}", start, end, (0.055 * math.cos(a), 0.040, 0), 0.031, hair, 40 + i))
    moon_white = paint("moon", (0.95, 0.90, 0.72), glow=1.6, variation=0.03)
    arc = [math.radians(d) for d in range(-160, 21, 20)]
    parts.append(tube("crescent", [(0.040 + 0.034 * math.cos(t), -0.052, 1.905 + 0.034 * math.sin(t)) for t in arc],
                      [0.0015, 0.0055, 0.0085, 0.0105, 0.0115, 0.0115, 0.0105, 0.0085, 0.0055, 0.0015], moon_white, 6))
    parts += ash_marks("shiva", source)
    eye = surface(source, 0, 1.7135, 0.006)
    parts.append(rock("third_eye", eye, (0.0065, 0.004, 0.019), paint("third_eye", (0.55, 0.045, 0.02), glow=0.5), 1, 2))
    gold = paint("gold", GOLD, rough=0.35, variation=0.12, metal=0.6)
    for sign in (1, -1):
        parts.append(tube(f"ear_ring_{sign}", [(sign * 0.122, -0.012 + 0.017 * math.cos(t), 1.560 + 0.017 * math.sin(t)) for t in [2 * math.pi * k / 8 for k in range(9)]],
                          [0.0045] * 9, gold, 5))
    attach(rig, "head", parts)
    skin = striped("tiger", (0.70, 0.29, 0.05), (0.035, 0.018, 0.012))
    for cloth in (dhoti("shiva", source, None, 0.52, 0.026, 7, 0.10, 1.0, skin), waistband("shiva", source, (0.45, 0.16, 0.03))):
        follow_body(cloth, who.body, rig)
    chest = [*beads("shiva", source, 1.245, 0.088, 0.0125, count=38), *beads("shiva2", source, 1.135, 0.100, 0.0125, count=48)]
    snake = paint("snake", (0.045, 0.060, 0.050), rough=0.4, variation=0.5)
    ring = [(0.100 * math.cos(t), -0.004 + 0.086 * math.sin(t), 1.428 + 0.016 * math.sin(t * 1.5) + 0.010 * (t / 6)) for t in [math.radians(d) for d in range(-70, 471, 20)]]
    end = Vector(ring[-1])
    neck = [end + Vector(d) for d in ((0.012, -0.040, 0.020), (0.030, -0.066, 0.060), (0.036, -0.074, 0.105), (0.036, -0.092, 0.135), (0.034, -0.122, 0.138))]
    chest.append(tube("snake", [*ring, *neck], [0.006 + 0.011 * min(1, k / 6) for k in range(len(ring))] + [0.017, 0.024, 0.030, 0.019, 0.007], snake, 6))
    attach(rig, "chest", chest)
    for side, sign in (("L", 1), ("R", -1)):
        attach(rig, f"arm.{side}", [tube(f"armlet_{side}", [Vector((sign * 0.222, 0.022, 1.262)) + Vector((sign * 0.045 * math.cos(t) * 0.8, 0.052 * math.sin(t), 0.036 * math.cos(t)))
                                                            for t in [2 * math.pi * k / 10 for k in range(11)]], [0.009] * 11, gold, 5)])
    return who


def yama(base):
    source, who = assemble("yama", base, (0.155, 0.080, 0.105), (0.75, 0.30, 0.03), (0.010, 0.008, 0.012),
                           {"nose": 0.020, "jaw": 0.13, "chin": 0.009}, {"chest": 0.20, "waist": 0.08, "arms": 0.28}, {"thick": 0.020, "angle": 0.22})
    rig, black = who.rig, (0.012, 0.010, 0.014)
    hair = paint("hair_yama", black, rough=0.5, variation=0.3)
    parts = [hair_cap("yama", source, black, 0.016, 1.1, 14)]
    for i in range(10):
        a = math.pi * i / 9
        start = Vector((0.100 * math.cos(a), 0.022 + 0.066 * math.sin(a), 1.64))
        parts.append(lock(f"yama_long_{i}", start, start + Vector((0.055 * math.cos(a), 0.055, -0.33)), (0.045 * math.cos(a), 0.03, 0), 0.034, hair, 70 + i))
    for sign in (1, -1):  # curled moustache
        base_point = surface(source, sign * 0.006, 1.5505, 0.006)
        parts.append(tube(f"moustache_{sign}", [base_point, base_point + Vector((sign * 0.024, -0.001, -0.004)), base_point + Vector((sign * 0.046, 0.012, -0.001)),
                                                base_point + Vector((sign * 0.062, 0.026, 0.016)), base_point + Vector((sign * 0.060, 0.030, 0.030))],
                          [0.0095, 0.0105, 0.0085, 0.0055, 0.0015], hair, 5))
    gold = paint("gold", GOLD, rough=0.35, variation=0.12, metal=0.6)
    band = [(0.113 * math.cos(t), -0.018 + 0.128 * math.sin(t), 1.752 + 0.012 * max(0, -math.sin(t))) for t in [2 * math.pi * k / 14 for k in range(15)]]
    parts.append(tube("crown_band", band, [0.018] * 15, gold, 5))
    for i in range(9):  # points of the crown
        t = math.radians(-160 + i * 17.5)
        foot = Vector((0.110 * math.cos(t), -0.018 + 0.124 * math.sin(t), 1.765))
        height = 0.105 if i == 4 else 0.070 - 0.004 * abs(i - 4)
        parts.append(tube(f"crown_{i}", [foot, foot + Vector((0, 0, height * 0.55)), foot + Vector((0, 0, height))], [0.022, 0.017, 0.001], gold, 4, i))
    parts.append(rock("crown_gem", (0, -0.158, 1.782), (0.013, 0.008, 0.018), paint("ruby", (0.55, 0.02, 0.03), rough=0.2, glow=0.6), 1))
    horn = paint("horn", (0.055, 0.045, 0.05), rough=0.4, variation=0.2)
    for sign in (1, -1):
        path = [(sign * 0.085, 0.0, 1.775), (sign * 0.150, 0.0, 1.800), (sign * 0.198, -0.005, 1.860), (sign * 0.200, -0.015, 1.930), (sign * 0.170, -0.025, 1.985)]
        parts.append(tube(f"horn_{sign}", path, [0.030, 0.027, 0.021, 0.013, 0.002], horn, 6))
    attach(rig, "head", parts)
    for cloth in (dhoti("yama", source, (0.30, 0.018, 0.028), 0.09, 0.050, 11, 0.09, 1.0), waistband("yama", source, GOLD, 0.98, 0.035),
                  drape("yama", source, (0.36, 0.022, 0.034), 0.085, over="R")):
        follow_body(cloth, who.body, rig)
    attach(rig, "chest", beads("yama", source, 1.29, 0.092, 0.016, GOLD, 26))
    for side, sign in (("L", 1), ("R", -1)):
        attach(rig, f"forearm.{side}", [tube(f"bracelet_{side}_{k}", [Vector((sign * (0.372 - 0.006 * k), 0.002, 0.985 + 0.018 * k)) + Vector((sign * 0.034 * math.cos(t), 0.036 * math.sin(t), 0.012 * math.cos(t)))
                                                                    for t in [2 * math.pi * j / 10 for j in range(11)]], [0.008] * 11, gold, 5) for k in range(3)])
    return who


def nandanar(base):
    source, who = assemble("nandanar", base, (0.42, 0.155, 0.065), (0.14, 0.055, 0.020), (0.014, 0.010, 0.010),
                           {"nose": 0.020, "jaw": 0.05, "chin": 0.006}, {"chest": 0.02, "waist": -0.06, "arms": 0.04}, {"thick": 0.016, "angle": -0.05})
    rig, black = who.rig, (0.017, 0.013, 0.015)
    hair = paint("hair_nandanar", black, rough=0.5, variation=0.3)
    parts = [hair_cap("nandanar", source, black, 0.024, 1.1, 21)]
    for i in range(8):  # combed back
        x = -0.077 + i * 0.022
        parts.append(lock(f"back_{i}", (x, -0.125 + abs(x) * 0.45, 1.740), (x * 1.05, 0.045, 1.832 - abs(x) * 0.4), (0, -0.030, 0.020), 0.024, hair, i))
    for i in range(7):  # tied low at the neck
        a = math.pi * (0.12 + 0.76 * i / 6)
        start = Vector((0.096 * math.cos(a), 0.040 + 0.050 * math.sin(a), 1.60))
        parts.append(lock(f"tail_{i}", start, (0.020 * math.cos(a), 0.125, 1.49), (0, 0.018, 0), 0.026, hair, 20 + i))
    parts.append(rock("tail_knot", (0, 0.135, 1.485), (0.034, 0.032, 0.040), hair, 1, 3, 0.35))
    chin = beard("nandanar", source, black, 0.030, 5)
    who.jaw.append(chin)
    parts.append(chin)
    for sign in (1, -1):  # moustache
        base_point = surface(source, sign * 0.005, 1.5520, 0.005)
        parts.append(tube(f"moustache_{sign}", [base_point, base_point + Vector((sign * 0.020, 0.000, -0.003)), base_point + Vector((sign * 0.036, 0.009, -0.013)),
                                                base_point + Vector((sign * 0.046, 0.018, -0.028))], [0.0085, 0.0100, 0.0085, 0.0030], hair, 5))
    parts += ash_marks("nandanar", source)
    attach(rig, "head", parts)
    for cloth in (dhoti("nandanar", source, (0.34, 0.085, 0.055), 0.33, 0.034, 17), waistband("nandanar", source, (0.50, 0.30, 0.13)),
                  drape("nandanar", source, (0.60, 0.40, 0.22), 0.050, 6, "R")):
        follow_body(cloth, who.body, rig)
    attach(rig, "chest", beads("nandanar", source, 1.27, 0.082, 0.0095))
    return who


CAST = {"markandeya": markandeya, "shiva": shiva, "yama": yama, "nandanar": nandanar}
