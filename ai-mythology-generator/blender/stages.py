"""Every 3D shot of the story: who stands where, what they do and where the camera is. Runs inside Blender.

A stage is a function that prepares the shot and returns `play(t, p)`, called for every frame with the time in
seconds and the progress from 0 to 1.
"""

import math

import bpy
from acting import Actor, Flames, Motes, Rope, blinks, ease, mix, ramp, talking
from cast import CAST
from characters import link
from mathutils import Vector
from temple import build_temple

STAGES = {}
SIZES = {"markandeya": 0.86, "shiva": 1.06, "yama": 1.09}


def stage(function):
    STAGES[function.__name__] = function
    return function


class Set:
    """The temple, the camera and the actors of one shot."""

    def __init__(self, base, mouth=None, mouth_fps=30, who=None):
        self.base, self.mouth, self.mouth_fps, self.who = base, mouth, mouth_fps, who
        self.flames, self.lights = build_temple()
        self.fire = Flames(self.flames)
        data = bpy.data.cameras.new("camera")
        data.sensor_fit, data.sensor_width = "HORIZONTAL", 24
        self.camera = link(bpy.data.objects.new("camera", data))
        bpy.context.scene.camera = self.camera

    def actor(self, name, at, facing=0.0):
        return Actor(CAST[name](self.base), at, facing, SIZES[name])

    def shoot(self, at, look, lens=35.0, shake=0.0, t=0.0, roll=0.0):
        at, look = Vector(at), Vector(look)
        if shake:
            at = at + Vector((math.sin(t * 31), math.sin(t * 27 + 1), math.sin(t * 37 + 2))) * shake
        self.camera.location = at
        self.camera.rotation_euler = (look - at).to_track_quat("-Z", "Y").to_euler()
        self.camera.rotation_euler.rotate_axis("Z", math.radians(roll))
        self.camera.data.lens = lens

    def talk(self, t):
        """How far the mouth is open: from the recording when there is one ([] keeps it shut)."""
        if self.mouth is None:
            return talking(t)
        index = int(t * self.mouth_fps)
        return self.mouth[index] if index < len(self.mouth) else 0.0

    def hide(self, *names):
        for item in bpy.context.scene.objects:
            if item.name.startswith(names):
                item.hide_render = True
                for child in item.children_recursive:
                    child.hide_render = True

    def light(self, **levels):
        for name, energy in levels.items():
            self.lights[name].data.energy = energy


def kneel(actor, floor, lean=0.0, sit=0.0):
    """Down on both knees. sit = 1 rests on the heels."""
    thigh = 0.40
    hip_height = 0.89
    drop = hip_height - (thigh * mix(1.0, 0.62, sit) + 0.065)
    actor.offset = Vector((0, 0.03 + 0.24 * sit, -drop))
    root = actor.world
    for side, sign in (("L", 1), ("R", -1)):
        knee_y = -0.02 - 0.05 * sit
        ankle = root @ Vector((sign * 0.10, knee_y + 0.40, 0.075))
        knee = root @ Vector((sign * 0.13, knee_y - 0.6, -0.3))
        actor.reach("thigh", side, ankle, knee, direction=root.to_3x3() @ Vector((0, 1, -0.10)), normal=root.to_3x3() @ Vector((0, 0.1, 1)))
    actor.turn("spine", lean * 0.5)
    actor.turn("chest", lean * 0.5)


def around(centre, radius, angle, z):
    a = math.radians(angle)
    return Vector((centre[0] + radius * math.cos(a), centre[1] + radius * math.sin(a), z))


def hug(actor, breath=0.0, tight=0.0):
    """Markandeya on his knees with both arms round the Shivling, his cheek on the stone."""
    kneel(actor, 0.2, lean=15 + 1.5 * breath)
    actor.turn("neck", 8, 6, -26)
    actor.turn("head", 2 + breath, 10, -48)
    # He kneels on the left (-x) and faces +x, so his left arm goes round the back and his right arm round the front.
    for side, sign in (("R", -1), ("L", 1)):
        a = sign * math.radians(103 - 3 * tight)
        out, along = Vector((math.cos(a), math.sin(a), 0)), Vector((math.sin(a), -math.cos(a), 0)) * sign
        wrist = out * 0.268 + Vector((0, 0, 0.90 if sign < 0 else 0.99))
        actor.reach("arm", side, wrist, (-0.35, sign * 0.75, 0.55), direction=along + out * 0.04 + Vector((0, 0, 0.10)), normal=-out, curl=20 + 7 * tight)


DUST = (1.0, 0.62, 0.25)


def warm_dust(count=26, box=((-1.4, -1.0, 0.6), (1.3, 1.6, 2.2))):
    return Motes("dust", count, box, 0.0045, DUST, 2.0, 0.03)


def noose(centre, radius, z, hand, slack=0.0, tilt=0.06, turn=-60.0, drop=0.0):
    """A loop round something, with the end running to a hand."""
    points = [around(centre, radius, turn + 360 * k / 10, z + tilt * math.sin(math.radians(turn + 36 * k)) + 0.012 * k / 10) for k in range(11)]
    end, start = Vector(hand), points[-1]
    middle = (start + end) / 2 + Vector((0, 0, -slack))
    return [*points, start.lerp(middle, 0.35) + Vector((0, 0, -slack * 0.25)), middle, middle.lerp(end, 0.6) + Vector((0, 0, slack * 0.2)), end]


def coil(centre, radius, z, loops=3, height=0.02):
    return [around(centre, radius * (1 - 0.08 * k / 10), 36 * k, z + height * k / 10) for k in range(int(loops * 10))]


def stand(actor, breath=0.0, chest=0.0):
    actor.turn("spine", 1 + chest * 0.4 + 0.6 * breath)
    actor.turn("chest", -2 + chest * 0.6 + 0.8 * breath)
    for side, sign in (("L", 1), ("R", -1)):
        actor.turn(f"clavicle.{side}", 0, -sign * (1.5 * breath), 0)
        actor.turn(f"arm.{side}", 4, sign * 14, 0)
        actor.turn(f"forearm.{side}", -16, sign * 4, 0)


def walk(actor, t, pace=1.5, stride=0.30, ground=0.0):
    """A slow heavy walk on the spot; the caller moves the actor forward."""
    phase = t * pace * math.pi
    root = actor.world
    actor.offset = Vector((0, 0, -0.035 - 0.018 * abs(math.sin(phase))))
    for side, sign, shift in (("L", 1, 0.0), ("R", -1, math.pi)):
        swing = math.sin(phase + shift)
        lift = max(0.0, math.cos(phase + shift))
        ankle = root @ Vector((sign * 0.105, 0.03 - stride * swing, 0.085 + 0.12 * lift))
        knee = root @ Vector((sign * 0.12, -1.2, 0.6))
        toe = Vector((sign * 0.05, -1, -0.38 - 0.35 * lift * (1 if swing < 0 else -0.4)))
        actor.reach("thigh", side, ankle, knee, direction=root.to_3x3() @ toe, normal=root.to_3x3() @ Vector((0, -0.3, -1)))
        actor.turn(f"arm.{side}", 6 + 14 * swing, sign * 16, 0)
        actor.turn(f"forearm.{side}", -18, sign * 4, 0)
    actor.turn("spine", 3, 1.5 * math.sin(phase), 4 * math.sin(phase))
    actor.turn("chest", 0, 0, -6 * math.sin(phase))


def boy_at_shivling(s, tight=0.0):
    return s.actor("markandeya", (-0.47, -0.04, 0.2), 90)


@stage
def portrait(s):
    """One character standing in lamplight, for the Character Library."""
    actor = s.actor(s.who, (0.0, -0.6, 0.0), -8)
    s.hide("shivling", "mark_", "stand", "spout", "bud", "platform", "diya", "small")
    s.light(warm_fill=110, moon=420, cool_fill=34)
    height = actor.scale

    def play(t, p):
        actor.reset()
        stand(actor, math.sin(t * 2))
        actor.apply()
        actor.face(frown=0.6 if s.who == "yama" else 0.0, smile=0.0 if s.who == "yama" else 0.4)
        s.fire.update(t, 0.1)
        s.shoot((-0.55, -3.9, 1.25 * height), (0, -0.6, 1.0 * height), 35)
    return play


# --- the last night ----------------------------------------------------------------------------------------------

@stage
def vigil(s):
    """Wide: a tiny boy before the Shivling in a vast dark temple."""
    boy = s.actor("markandeya", (0.0, -0.86, 0.0), 180)
    s.light(warm_fill=105, moon=640, cool_fill=26)
    dust = warm_dust(40, ((-2.2, -3.2, 0.3), (2.6, 1.8, 3.4)))

    def play(t, p):
        breath = math.sin(t * 2)
        boy.reset()
        kneel(boy, 0, lean=6 + breath, sit=0.9)
        boy.turn("head", -6 + breath)
        for side, sign in (("L", 1), ("R", -1)):  # palms together in front of the chest
            boy.reach("arm", side, (-sign * 0.022, -0.56, 0.80), (-sign * 0.6, -0.8, 0.3), direction=(sign * 0.05, 0.25, 1), normal=(sign, 0, 0))
        boy.apply()
        s.fire.update(t, 0.35 * ramp(t, 0.6, 1.3))
        dust.update(t)
        k = ease(p)
        s.shoot((mix(-0.55, -0.35, k), mix(-5.4, -4.3, k), mix(1.15, 1.10, k)), (0.10, 0, mix(1.45, 1.25, k)), 27)
    return play


@stage
def boy_eyes(s):
    """Extreme close-up: frightened eyes that look aside."""
    boy = s.actor("markandeya", (0.0, -0.9, 0.2), -20)
    s.light(warm_fill=70, moon=620, cool_fill=26)

    def play(t, p):
        boy.reset()
        boy.turn("head", 2, 2, mix(0, 8, ramp(t, 0.5, 1.0)))
        boy.apply()
        gaze = ramp(t, 0.45, 0.62)
        boy.face(look=(mix(-14, 24, gaze) + 0.6 * math.sin(t * 17), mix(0, 3, gaze)), blink=blinks(t, (0.35,)), mouth=0.10, brows=0.9, frown=-0.7, sad=0.6)
        s.fire.update(t, 0.3)
        eyes = boy.point("head", (0, -0.13, 1.628))
        s.shoot(eyes + Vector((mix(-0.30, -0.27, p), mix(-0.60, -0.52, p), 0.02)), eyes - Vector((0, 0, 0.012)), 74, 0.0012, t)
    return play


@stage
def lamp(s):
    """Close: the tall brass lamp, its flame bending in the wind."""
    dust = warm_dust(20, ((-1.6, -0.2, 0.7), (-0.3, 1.2, 1.8)))

    def play(t, p):
        s.fire.update(t, 0.9 * ramp(t, 0.35, 0.8))
        dust.update(t * 3)
        s.shoot((mix(-1.32, -1.22, p), mix(-0.62, -0.52, p), 1.30), (-0.95, 0.6, 1.16), 38)
    return play


@stage
def prayer(s):
    """Markandeya holds the Shivling and prays with closed eyes."""
    boy, dust = boy_at_shivling(s), warm_dust()
    s.light(warm_fill=100)

    def play(t, p):
        breath = math.sin(t * 2.4)
        boy.reset()
        hug(boy, breath)
        boy.apply()
        boy.face(blink=1.0, mouth=0.8 * s.talk(t), sad=0.6, brows=0.4, frown=-0.75)
        s.fire.update(t, 0.12)
        dust.update(t)
        k = ease(p)
        s.shoot((mix(-0.42, -0.36, k), mix(-1.62, -1.32, k), 1.22), (mix(-0.14, -0.20, k), 0, mix(1.12, 1.17, k)), 38)
    return play


@stage
def hands_on_stone(s):
    """Extreme close-up: his hand on the dark stone."""
    boy = boy_at_shivling(s)
    s.light(warm_fill=105)

    def play(t, p):
        shiver = 0.4 * math.sin(t * 34) + 0.3 * math.sin(t * 47)
        boy.reset()
        hug(boy, 0.3 * shiver, 0.5 + 0.5 * math.sin(t * 3))
        boy.apply()
        boy.face(blink=1.0)
        s.fire.update(t, 0.1)
        hand = boy.point("hand.R", (-0.415, -0.02, 0.86))
        s.shoot(hand + Vector((mix(-0.10, 0.08, p), -0.46, 0.13)), hand + Vector((mix(-0.05, 0.0, p), 0, -0.005)), 52)
    return play


@stage
def tear(s):
    """Extreme close-up: a tear runs down his cheek."""
    from characters import paint, rock
    boy = boy_at_shivling(s)
    drop = rock("tear", (0, 0, 0), (0.0030, 0.0026, 0.0052), paint("tear", (0.75, 0.88, 1.0), rough=0.05, glow=0.55, variation=0), 2)
    s.light(warm_fill=100, cool_fill=34)
    from characters import surface
    cheek = [surface(boy.who.source, x, z, 0.0015) for x, z in ((0.034, 1.600), (0.037, 1.585), (0.041, 1.568), (0.044, 1.550), (0.044, 1.532), (0.041, 1.515))]

    def play(t, p):
        boy.reset()
        hug(boy, math.sin(t * 2.4))
        boy.apply()
        boy.face(blink=1.0, mouth=0.12, sad=1.0, brows=0.6, frown=-0.9)
        s.fire.update(t, 0.1)
        way = ramp(t, 0.25, 1.7) * (len(cheek) - 1.001)
        i = int(way)
        drop.location = boy.point("head", Vector(cheek[i]).lerp(Vector(cheek[i + 1]), way - i))
        drop.hide_render = t < 0.2
        face = boy.point("head", (0.012, -0.13, 1.590))
        out = boy.done["head"].to_quaternion() @ Vector((0.16, -1, 0.04))
        out = (boy.world.to_3x3() @ out).normalized()
        s.shoot(face + out * mix(0.62, 0.54, p), face, 48)
    return play


# --- Yama comes ---------------------------------------------------------------------------------------------------

@stage
def arrival(s):
    """Yama's dark shape in the tall moonlit doorway."""
    yama = s.actor("yama", (4.4, 0.3, 0.0), -90)
    s.light(moon=900, warm_fill=8, cool_fill=5)
    rope = Rope(steps=90)
    mist = Motes("mist", 34, ((1.6, -1.4, 0.05), (4.8, 1.8, 2.6)), 0.006, (0.45, 0.62, 1.0), 1.4, 0.05)

    def play(t, p):
        yama.place((4.9 - 0.42 * t, 0.3, 0.0))
        yama.reset()
        walk(yama, t, 1.25)
        yama.apply()
        yama.face(frown=1.0)
        hand = yama.point("tips.R", (-0.428, -0.03, 0.77))
        rope.follow([hand, hand + Vector((0.05, 0.02, -0.25)), Vector((hand.x + 0.15, hand.y + 0.05, 0.12)), Vector((hand.x + 0.5, hand.y + 0.1, 0.03)), Vector((hand.x + 0.9, hand.y - 0.05, 0.03))])
        s.fire.update(t, 0.6, 0.55)
        mist.update(t)
        s.shoot((mix(-0.9, -0.55, p), mix(-1.05, -0.85, p), mix(0.42, 0.52, p)), (3.3, 0.34, mix(1.30, 1.42, p)), 44)
    return play


@stage
def steps(s):
    """Close: heavy feet on the stone floor, a rope dragging behind."""
    yama = s.actor("yama", (2.6, -0.6, 0.0), -90)
    s.light(moon=900, warm_fill=20, cool_fill=14)
    rope = Rope(steps=80)
    grit = Motes("grit", 26, ((0.6, -1.2, 0.0), (2.6, 0.2, 0.5)), 0.006, (0.55, 0.60, 0.8), 0.6, 0.25)

    def play(t, p):
        yama.place((2.45 - 0.62 * t, -0.6, 0.0))
        yama.reset()
        walk(yama, t + 0.35, 1.5)
        yama.apply()
        x = yama.world.translation.x
        rope.follow([(x + 0.05, -0.92, 0.75), (x + 0.12, -0.95, 0.30), (x + 0.28, -0.98, 0.03), (x + 0.7, -0.90, 0.022), (x + 1.1, -1.02, 0.022), (x + 1.6, -0.9, 0.022)])
        s.fire.update(t, 0.7, 0.8)
        grit.update(t)
        thud = 0.010 * max(0.0, 1 - ((t + 0.35) * 1.5 % 1.0) * 5)
        s.shoot((mix(0.85, 0.60, p), -1.75, 0.20), (mix(1.95, 1.35, p), -0.6, 0.24), 40, thud, t)
    return play


@stage
def lamps_tremble(s):
    """Close: the small lamps round the Shivling shiver, almost going out."""
    dust = Motes("grit", 24, ((-0.9, -1.4, 0.2), (0.9, 0.2, 1.2)), 0.005, (0.75, 0.6, 0.5), 0.8, -0.35)

    def play(t, p):
        s.fire.update(t, 1.0, 1 - 0.65 * ramp(t, 0.3, 1.1) * (0.7 + 0.3 * math.sin(t * 16)))
        dust.update(t + 3)
        s.shoot((mix(-1.15, -0.95, p), -2.0, 0.62), (0.05, -0.55, 0.42), 36, 0.004 * ramp(t, 0.2, 0.5), t)
    return play


@stage
def demand(s):
    """Low angle: Yama stands over us and speaks."""
    yama = s.actor("yama", (1.55, -0.15, 0.0), -62)
    s.light(moon=760, warm_fill=78, cool_fill=20)
    rope = Rope(steps=150)
    mist = Motes("mist", 30, ((0.6, -1.0, 0.2), (3.0, 1.6, 3.0)), 0.006, (0.45, 0.62, 1.0), 1.4, 0.05)

    def play(t, p):
        breath = math.sin(t * 1.6)
        yama.reset()
        stand(yama, breath, -3)
        yama.turn("head", 9 + breath, 0, 10)
        root = yama.world
        for side, sign in (("R", -1), ("L", 1)):
            yama.reach("arm", side, root @ Vector((sign * 0.17, -0.34, 1.06 + 0.012 * breath)), root @ Vector((sign * 0.9, 0.3, 0.6)),
                       direction=root.to_3x3() @ Vector((-sign * 0.75, -0.45, -0.12)), normal=root.to_3x3() @ Vector((0, 0.35, 1)), curl=62)
        yama.apply()
        yama.face(look=(6, -10), blink=blinks(t, (1.9,)), mouth=0.95 * s.talk(t), frown=1.0, brows=-0.2)
        a, b = yama.point("fingers.R", (-0.418, -0.035, 0.83)), yama.point("fingers.L", (0.418, -0.035, 0.83))
        sway = 0.03 * math.sin(t * 2)
        rope.follow([a + Vector((0.05, 0.1, -0.75 + sway)), a + Vector((0.03, 0.06, -0.4)), a, a.lerp(b, 0.5) + Vector((0, 0, -0.05)), b,
                     b + Vector((-0.03, 0.02, -0.35)), b + Vector((0.08 + sway, 0.0, -0.75)), b + Vector((0.25, 0.02, -0.40)), b + Vector((0.12, 0.0, -0.05))])
        s.fire.update(t, 0.35)
        mist.update(t)
        k = ease(p)
        s.shoot((mix(-0.05, 0.10, k), mix(-1.75, -1.55, k), mix(0.72, 0.90, k)), (1.50, -0.15, mix(1.45, 1.62, k)), 36)
    return play


@stage
def yama_face(s):
    """Extreme close-up: Yama's burning eyes, half blue and half orange."""
    yama = s.actor("yama", (1.4, -0.4, 0.0), -30)
    s.light(moon=900, warm_fill=60, cool_fill=16)

    def play(t, p):
        yama.reset()
        yama.turn("head", mix(14, 5, ramp(t, 0.1, 0.9)), 0, -6)
        yama.apply()
        yama.face(look=(-4, 5), blink=blinks(t, (0.15,)), frown=mix(0.6, 1.2, ramp(t, 0.4, 0.8)), mouth=0.05)
        s.fire.update(t, 0.3)
        face = yama.point("head", (0, -0.13, 1.625))
        s.shoot(face + Vector((-0.52, mix(-0.78, -0.66, p), -0.10)), face, 48)
    return play


@stage
def noose_in_hand(s):
    """Close: strong hands pull the thick rope tight."""
    yama = s.actor("yama", (1.3, -0.4, 0.0), -40)
    s.light(moon=760, warm_fill=86, cool_fill=24)
    rope = Rope(steps=150, radius=0.022)

    def play(t, p):
        pull = ramp(t, 0.5, 0.85) + 0.04 * math.sin(t * 40) * ramp(t, 0.8, 0.9)
        yama.reset()
        stand(yama, 0)
        root = yama.world
        for side, sign in (("R", -1), ("L", 1)):
            yama.reach("arm", side, root @ Vector((sign * mix(0.14, 0.23, pull), -0.36, 1.10)), root @ Vector((sign * 0.9, 0.3, 0.6)),
                       direction=root.to_3x3() @ Vector((-sign * 0.75, -0.45, -0.12)), normal=root.to_3x3() @ Vector((0, 0.35, 1)), curl=66)
        yama.apply()
        yama.face(frown=1.0)
        a, b = yama.point("fingers.R", (-0.418, -0.035, 0.83)), yama.point("fingers.L", (0.418, -0.035, 0.83))
        rope.follow([a + Vector((0.05, 0.1, -0.6)), a + Vector((0.02, 0.05, -0.25)), a, a.lerp(b, 0.5) + Vector((0, 0, mix(-0.13, 0.0, min(1, pull)))), b,
                     b + Vector((-0.02, 0.03, -0.25)), b + Vector((0.05, 0.05, -0.6))])
        s.fire.update(t, 0.3)
        middle = a.lerp(b, 0.5)
        s.shoot(middle + Vector((mix(-0.42, -0.34, p), -0.82, 0.16)), middle + Vector((0, 0, 0.0)), 40)
    return play


# --- the noose ----------------------------------------------------------------------------------------------------------

@stage
def noose_falls(s):
    """The rope tightens round the Shivling and the boy together."""
    boy = boy_at_shivling(s)
    yama = s.actor("yama", (2.0, 0.55, 0.0), -80)
    s.light(moon=760, warm_fill=100, cool_fill=16)
    rope = Rope(steps=220)
    grit = Motes("grit", 40, ((-1.2, -1.4, 0.2), (1.6, 0.8, 2.6)), 0.006, (0.85, 0.65, 0.45), 0.9, -0.5)

    def play(t, p):
        pull = ramp(t, 0.35, 0.7)
        strain = math.sin(t * 29) * 0.5 * pull
        boy.reset()
        hug(boy, strain, pull)
        boy.apply()
        boy.face(look=(-6, 4), blink=0.15 + 0.85 * blinks(t, (0.45, 1.6)), mouth=0.45 * pull, sad=1.0, brows=0.9, frown=-0.9)
        yama.reset()
        stand(yama, 0, -8 * pull)
        root = yama.world
        for side, sign, near in (("R", -1, -0.42), ("L", 1, -0.24)):
            yama.reach("arm", side, root @ Vector((sign * 0.10, near + 0.10 * pull, 1.12)), root @ Vector((sign * 0.9, 0.4, 0.7)),
                       direction=root.to_3x3() @ Vector((-sign * 0.8, -0.35, -0.1)), normal=root.to_3x3() @ Vector((0, 0.35, 1)), curl=66)
        yama.apply()
        yama.face(frown=1.2, look=(6, -12), mouth=0.2 * pull)
        hand = yama.point("fingers.R", (-0.418, -0.035, 0.83))
        rope.follow(noose((-0.18, 0.0), mix(0.62, 0.475, pull), mix(1.02, 0.93, pull), hand, slack=mix(0.30, 0.01, pull), turn=20))
        s.fire.update(t, 0.8 * pull, 1 - 0.3 * pull)
        grit.update(t + 2)
        k = ease(p)
        s.shoot((mix(-0.52, -0.40, k), mix(-2.15, -1.80, k), 1.20), (mix(-0.02, -0.12, k), 0, 1.04), 33, 0.006 * pull, t)
    return play


@stage
def noose_flies(s):
    """The loop spins through the dark air."""
    s.light(moon=760, warm_fill=70, cool_fill=40)
    rope = Rope(steps=200)
    sparks = Motes("sparks", 30, ((-0.8, -1.4, 0.8), (1.8, 0.6, 2.4)), 0.006, (0.6, 0.75, 1.0), 2.0, 0.1)

    def play(t, p):
        k = min(1.0, t / 1.25)
        centre = Vector((mix(2.1, 0.0, k), mix(0.2, -0.05, k), 1.35 + 1.0 * math.sin(math.pi * min(1, k * 0.9 + 0.1)) - 0.25 * k))
        spin, size = -t * 13, 0.36 + 0.05 * math.sin(t * 9)
        tilt = 1.25 - 0.60 * k
        loop = []
        for i in range(11):
            a = spin + 2 * math.pi * i / 10
            loop.append(centre + Vector((size * math.cos(a), size * math.sin(a) * math.cos(tilt), size * math.sin(a) * math.sin(tilt) + 0.03 * math.sin(3 * a))))
        end = Vector((2.7, 0.35, 1.25))
        tail = [loop[-1].lerp(end, q) + Vector((0, 0.10 * math.sin(q * 9 - t * 12), 0.14 * math.sin(q * 7 - t * 10))) * (1 - q) for q in (0.25, 0.5, 0.75)]
        rope.follow([*loop, *tail, end])
        s.fire.update(t, 0.5)
        sparks.update(t)
        s.shoot((centre.x * 0.55 - 0.45, -1.9, 1.10), (centre.x + 0.10, 0.0, centre.z - 0.12), 34)
    return play


@stage
def light_breaks(s):
    """Golden light bursts out of the Shivling."""
    from temple import halo
    rope = Rope(steps=120)
    _, glow = halo("burst", (0, 0.32, 1.05), (-0.25, -2.6, 0.95), 1.7, strength=2.6)
    embers = Motes("embers", 60, ((-1.0, -0.8, 0.3), (1.0, 0.8, 2.6)), 0.008, (1.0, 0.55, 0.14), 7.0, 0.55, 0.10)
    s.light(warm_fill=30)

    def play(t, p):
        burst = ramp(t, 0.25, 0.75) + 0.5 * ramp(t, 0.8, 1.6)
        rope.follow(noose((0, 0), mix(0.262, 0.50, ramp(t, 0.5, 0.9)), mix(0.90, 0.80, ramp(t, 0.5, 1.2)), (2.2, 0.4, 1.0), slack=0.5 * ramp(t, 0.5, 0.9), turn=20))
        glow(burst * (1 + 0.08 * math.sin(t * 30)))
        s.light(divine=520 * burst, moon=mix(420, 120, min(1, burst)))
        s.fire.update(t, 1.2 * min(1, burst))
        embers.update(t, min(1, burst))
        s.shoot((mix(-0.30, -0.18, p), mix(-2.7, -2.25, p), 0.92), (0, 0, 1.02), 38, 0.012 * min(1, burst) * (1 - p), t)
    return play


# --- Shiva ---------------------------------------------------------------------------------------------------------------------

def trident(height=2.25):
    from characters import gold_metal, join, tube
    parts = [tube("shaft", [(0, 0, 0), (0, 0, height * 0.5), (0, 0, height * 0.86)], [0.017] * 3, gold_metal(), 7)]
    top = height * 0.86
    parts.append(tube("mid", [(0, 0, top - 0.02), (0, 0, top + 0.10), (0, 0, top + 0.22), (0, 0, top + 0.34)], [0.020, 0.016, 0.026, 0.001], gold_metal(), 5))
    for sign in (1, -1):
        parts.append(tube(f"prong{sign}", [(0, 0, top), (sign * 0.08, 0, top + 0.02), (sign * 0.125, 0, top + 0.10), (sign * 0.110, 0, top + 0.19), (sign * 0.135, 0, top + 0.29)],
                          [0.016, 0.016, 0.017, 0.020, 0.001], gold_metal(), 5))
    return join(parts, "trident")


def divine(s, at, look, radius=2.3, strength=1.9, energy=420, count=60):
    from temple import halo
    _, glow = halo("halo", at, look, radius, strength=strength)
    embers = Motes("embers", count, ((-1.8, -1.6, 0.1), (1.8, 1.4, 3.2)), 0.0075, (1.0, 0.55, 0.14), 7.0, 0.22, 0.10)

    def update(t, level=1.0):
        glow(level * (1 + 0.05 * math.sin(t * 7)))
        s.light(divine=energy * level)
        embers.update(t, min(1, level))
    return update


@stage
def shiva_appears(s):
    """Low angle: Shiva in golden light, trident in hand, speaks."""
    shiva = s.actor("shiva", (0.0, 0.15, 0.55), 0)
    s.hide("shivling", "mark_", "stand", "spout", "bud")
    camera_end = (-0.35, -2.5, 0.85)
    shine = divine(s, (0, 1.0, 2.05), camera_end, 2.6)
    s.lights["divine"].location = (0.4, 1.6, 3.2)
    s.light(moon=160, warm_fill=110, cool_fill=26)
    staff = trident()

    def play(t, p):
        breath = math.sin(t * 1.7)
        rise = ramp(t, 0.0, 0.9)
        shiva.place((0, 0.15, mix(0.30, 0.42, rise)))
        shiva.reset()
        stand(shiva, breath, -4)
        shiva.turn("head", mix(12, 3, rise) + 0.6 * breath, 0, -4)
        root = shiva.world
        grip = root @ Vector((-0.40, -0.20, 1.16))
        shiva.reach("arm", "R", grip + Vector((0.03, 0.045, -0.02)), root @ Vector((-0.9, 0.5, 0.4)), direction=(-0.55, -0.80, 0.1), normal=(0.80, -0.55, 0), curl=58)
        palm = ramp(t, 0.35, 0.8)
        shiva.reach("arm", "L", root @ Vector((mix(0.34, 0.27, palm), mix(-0.05, -0.36, palm), mix(0.95, 1.26, palm))), root @ Vector((0.8, 0.3, 0.6)),
                    direction=(0.05, mix(-0.7, -0.12, palm), mix(-0.6, 1, palm)), normal=(0, -1, -0.1), curl=6)
        shiva.apply()
        shiva.face(look=(-4, -8), blink=blinks(t, (0.2, 2.1)), mouth=0.9 * s.talk(t), frown=0.55)
        fist = shiva.point("fingers.R", (-0.405, -0.045, 0.83))
        staff.location = fist - Vector((-0.02, 0.012, 1.18))
        staff.rotation_euler = (0.03, -0.05, 0)
        shine(t, 0.25 + 0.75 * rise)
        s.fire.update(t, 0.4)
        k = ease(p)
        s.shoot((mix(-0.65, -0.35, k), mix(-2.55, -2.05, k), mix(0.85, 1.10, k)), (-0.03, 0.1, mix(1.66, 1.90, k)), 39)
    return play


@stage
def shiva_face(s):
    """Extreme close-up: Shiva opens his eyes."""
    shiva = s.actor("shiva", (0.0, 0.0, 0.2), 10)
    s.hide("shivling", "mark_", "stand", "spout", "bud")
    shine = divine(s, (0, 1.2, 2.0), (-0.3, -1.2, 1.9), 1.6, 1.15, 320, 40)
    s.lights["divine"].location = (0.9, 0.9, 2.7)
    s.light(moon=200, warm_fill=92, cool_fill=40)

    def play(t, p):
        shiva.reset()
        shiva.turn("head", mix(8, 1, ramp(t, 0.2, 1.0)), 2)
        shiva.apply()
        shiva.face(look=(-12, 1), blink=1 - ramp(t, 0.35, 0.65) + blinks(t, (2.0,)), frown=0.25, smile=0.35)
        shine(t, 1)
        s.fire.update(t, 0.2)
        face = shiva.point("head", (0, -0.13, 1.645))
        s.shoot(face + Vector((-0.20, mix(-0.95, -0.76, p), -0.05)), face, 46)
    return play


@stage
def yama_steps_back(s):
    """Yama lowers his head and steps back from the light."""
    yama = s.actor("yama", (1.25, -0.1, 0.0), -70)
    s.lights["divine"].location = (-1.6, -0.6, 2.3)
    s.lights["divine"].rotation_euler = (Vector((1.3, -0.1, 1.4)) - Vector((-1.6, -0.6, 2.3))).to_track_quat("-Z", "Y").to_euler()
    s.light(moon=480, warm_fill=50, cool_fill=14, divine=330)
    embers = Motes("embers", 34, ((0.0, -1.2, 0.3), (2.2, 0.8, 2.6)), 0.007, (1.0, 0.55, 0.14), 7.0, 0.2, 0.08)
    rope = Rope(steps=90)

    def play(t, p):
        back = ramp(t, 0.3, 1.5)
        yama.place((1.15 + 0.35 * back, -0.1 + 0.05 * back, 0))
        yama.reset()
        stand(yama, math.sin(t * 2), 9 * back)
        yama.turn("head", mix(-4, 24, back), 0, 6)
        yama.apply()
        yama.face(look=(0, mix(6, -14, back)), blink=max(blinks(t, (0.5,)), 0.35 * back), frown=mix(0.4, -0.7, back), brows=mix(0.9, 0.3, back), mouth=0.25 * (1 - back), sad=0.6 * back)
        hand = yama.point("tips.R", (-0.428, -0.03, 0.77))
        rope.follow([hand, hand + Vector((0, 0, -0.25)), Vector((hand.x - 0.05, hand.y, 0.10)), Vector((hand.x - 0.35, hand.y - 0.15, 0.025)), Vector((hand.x - 0.8, hand.y, 0.025))])
        s.fire.update(t, 0.2)
        embers.update(t)
        s.shoot((mix(-0.15, -0.35, p), mix(-1.75, -1.95, p), 1.25), (1.35, -0.1, 1.42), 38)
    return play


@stage
def yama_bows(s):
    """Yama kneels with folded hands in golden light."""
    yama = s.actor("yama", (0.75, -1.25, 0.0), 150)
    boy = s.actor("markandeya", (-0.80, -0.35, 0.2), 60)
    shine = divine(s, (0, 1.2, 1.3), (-0.6, -4.0, 2.2), 2.4, 1.5, 360, 50)
    s.light(moon=160, warm_fill=95, cool_fill=20)
    rope = Rope(steps=160)
    rope.follow([*coil((-0.25, -1.75), 0.24, 0.022, 2.4), Vector((0.2, -2.0, 0.022)), Vector((0.6, -2.15, 0.022))])

    def play(t, p):
        down = ramp(t, 0.1, 1.2)
        yama.reset()
        kneel(yama, 0, lean=mix(4, 24, down), sit=mix(0.2, 0.9, down))
        yama.turn("head", mix(0, 26, down))
        yama.apply()
        root, chest = yama.world, yama.point("chest", (0, -0.30, 1.22))
        for side, sign in (("L", 1), ("R", -1)):
            across = root.to_3x3() @ Vector((sign, 0, 0))
            yama.reach("arm", side, chest + across * 0.024 + Vector((0, 0, -0.08)), chest + across * 0.7 + Vector((0, 0, -0.5)), direction=root.to_3x3() @ Vector((0, -0.45, 1)), normal=-across)
        yama.apply()
        yama.face(blink=down, frown=-0.5, brows=0.2)
        boy.reset()
        kneel(boy, 0.2, lean=2, sit=0.8)
        boy.turn("head", -2, 0, -10)
        boy.apply()
        boy.face(look=(-8, 0), brows=0.8, frown=-0.4, smile=0.3, blink=blinks(t, (0.9,)))
        shine(t, 0.8)
        s.fire.update(t, 0.1)
        k = ease(p)
        s.shoot((mix(-0.50, -0.70, k), mix(-3.3, -3.8, k), mix(1.75, 2.05, k)), (0.12, -0.6, 0.72), 32)
    return play


@stage
def rope_on_floor(s):
    """Close: the noose lies harmless on the stone."""
    s.light(moon=160, warm_fill=105, cool_fill=18)
    rope = Rope(steps=200)
    embers = Motes("embers", 26, ((-0.9, -2.6, 0.0), (0.9, -1.0, 0.9)), 0.005, (1.0, 0.55, 0.14), 7.0, 0.2, 0.05)

    def play(t, p):
        settle = 0.10 * max(0, 1 - t / 0.35) ** 2
        rope.follow([*coil((0.0, -1.75), 0.25, 0.024 + settle, 2.6, 0.03), Vector((0.42, -1.95, 0.024)), Vector((0.75, -1.7, 0.024)), Vector((1.2, -1.85, 0.024))])
        s.fire.update(t, 0.1)
        embers.update(t)
        s.shoot((mix(-0.42, -0.30, p), mix(-2.75, -2.62, p), mix(0.62, 0.56, p)), (0.08, -1.72, 0.04), 38)
    return play


@stage
def lamps_light_up(s):
    """The small lamps catch fire again one after another."""
    s.light(moon=220, warm_fill=40, cool_fill=16)
    order = ["small_0", "small_1", "small_2", "small_3", "tall", "tall_2"]
    embers = Motes("embers", 30, ((-1.0, -1.4, 0.2), (1.0, 0.4, 1.8)), 0.005, (1.0, 0.55, 0.14), 7.0, 0.2, 0.05)

    def play(t, p):
        s.fire.update(t, 0.05, 1.0, {name: max(0.02, 1.25 * ramp(t, 0.15 + 0.22 * i, 0.35 + 0.22 * i)) for i, name in enumerate(order)})
        s.light(warm_fill=mix(16, 95, ramp(t, 0.2, 1.6)))
        embers.update(t, ramp(t, 0.4, 1.4))
        s.shoot((mix(-0.95, -0.55, p), -2.35, 0.72), (0.0, -0.3, 0.62), 34)
    return play


@stage
def blessing(s):
    """Shiva rests his hand on the boy's head."""
    shiva = s.actor("shiva", (0.20, 0.10, 0.0), -72)
    boy = s.actor("markandeya", (-0.42, -0.10, 0.0), 80)
    s.hide("shivling", "mark_", "stand", "spout", "bud", "platform", "diya", "small")
    shine = divine(s, (0.1, 1.5, 1.6), (-0.2, -2.8, 1.3), 2.5, 1.5, 380, 60)
    s.light(moon=200, warm_fill=88, cool_fill=22)

    def play(t, p):
        breath = math.sin(t * 1.7)
        boy.reset()
        kneel(boy, 0, lean=3 + breath, sit=0.05)
        boy.turn("neck", -8)
        boy.turn("head", -20, 0, -14)
        boy.apply()
        chest = boy.point("chest", (0, -0.24, 1.22))
        for side, sign in (("L", 1), ("R", -1)):
            across = boy.world.to_3x3() @ Vector((sign, 0, 0))
            boy.reach("arm", side, chest + across * 0.020, chest + across * 0.7 + Vector((0, 0, -0.5)), direction=boy.world.to_3x3() @ Vector((0, -0.3, 1)), normal=-across)
        boy.apply()
        boy.face(look=(4, 16), blink=blinks(t, (1.1,)), smile=1.0, brows=0.8, frown=-0.4, mouth=0.12)
        shiva.reset()
        stand(shiva, breath, 8)
        shiva.turn("head", 24 + breath, 0, 8)
        touch = ramp(t, 0.15, 0.8)
        crown = boy.point("head", (0.0, 0.0, 1.85))
        shiva.reach("arm", "R", crown + Vector((mix(0.30, 0.15, touch), 0.0, mix(0.20, 0.045, touch))), crown + Vector((0.6, -0.7, -0.2)), direction=(-1, 0.02, -0.22), normal=(-0.1, 0, -1), curl=14)
        shiva.apply()
        shiva.face(look=(0, -22), blink=max(0.25, blinks(t, (1.7,))), smile=0.9, mouth=0.6 * s.talk(t))
        shine(t, 0.9)
        s.fire.update(t, 0.1)
        k = ease(p)
        s.shoot((mix(-0.15, -0.05, k), mix(-2.45, -2.95, k), mix(1.12, 1.25, k)), (0.0, 0, mix(1.22, 1.28, k)), 33)
    return play


@stage
def boy_smiles(s):
    """Close: Markandeya smiles through his tears."""
    boy = s.actor("markandeya", (-0.2, -0.5, 0.0), 18)
    s.hide("shivling", "mark_", "stand", "spout", "bud", "platform", "diya", "small")
    shine = divine(s, (0.2, 1.4, 1.7), (-0.2, -1.8, 1.4), 1.7, 1.1, 320, 44)
    s.lights["divine"].location = (0.9, 0.4, 2.4)
    s.light(moon=200, warm_fill=96, cool_fill=26)

    def play(t, p):
        happy = ramp(t, 0.3, 0.9)
        boy.reset()
        boy.turn("neck", -4)
        boy.turn("head", mix(4, -8, happy), 3, 4)
        boy.apply()
        boy.face(look=(-2, mix(-4, 14, happy)), blink=blinks(t, (0.25, 1.5)), smile=1.3 * happy, brows=0.5 + 0.4 * happy, frown=-0.5, mouth=0.18 * happy)
        shine(t, 1)
        s.fire.update(t, 0.1)
        face = boy.point("head", (0, -0.13, 1.61))
        s.shoot(face + Vector((-0.16, mix(-1.05, -0.88, p), -0.05)), face + Vector((0, 0, 0.0)), 42)
    return play


@stage
def hand_on_shoulder(s):
    """Close: a large blue hand settles on the boy's shoulder."""
    boy = s.actor("markandeya", (-0.25, -0.4, 0.0), 0)
    shiva = s.actor("shiva", (0.02, 0.16, 0.0), -8)
    s.hide("shivling", "mark_", "stand", "spout", "bud", "platform", "diya", "small")
    shine = divine(s, (0.2, 1.6, 1.6), (-0.3, -2.0, 1.4), 1.8, 1.1, 320, 44)
    s.light(moon=220, warm_fill=96, cool_fill=30)

    def play(t, p):
        settle = ramp(t, 0.1, 0.7)
        boy.reset()
        stand(boy, math.sin(t * 2))
        boy.turn("head", 2, -4, 16)
        boy.apply()
        boy.face(look=(12, 4), smile=0.9, blink=blinks(t, (1.0,)), brows=0.5)
        top = boy.point("arm.L", (0.150, -0.01, 1.42))
        shiva.reset()
        stand(shiva, 0, 6)
        shiva.reach("arm", "L", top + Vector((0.05, 0.13, mix(0.14, 0.045, settle))), top + Vector((0.6, 0.5, -0.3)), direction=(-0.30, -0.95, -0.18), normal=(0.0, 0.1, -1), curl=mix(6, 26, settle))
        shiva.apply()
        shiva.face(smile=0.7, look=(-4, -14))
        shine(t, 1)
        s.fire.update(t, 0.1)
        s.shoot(top + Vector((mix(0.10, 0.02, p), -0.92, 0.14)), top + Vector((-0.03, 0, 0.03)), 40)
    return play
