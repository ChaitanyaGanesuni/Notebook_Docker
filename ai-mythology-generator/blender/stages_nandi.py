"""The shots of Nandanar's story: a devotee outside a temple at night, and the great Nandi before the gate. Runs inside Blender."""

import math

from acting import Motes, blinks, ease, mix, ramp
from characters import paint, rock, surface
from hall import NANDI_Y, build_hall, light_path, nandi
from mathutils import Vector
from stages import PLACES, fold_hands, kneel, stand, walk
from stages import stage as any_stage
from temple import halo

SPOT = Vector((0.0, -13.2, 0.0))  # where the devotee stands
ASIDE = 2.55  # how far Nandi moves
DUST = (0.95, 0.62, 0.34)


def stage(function):
    PLACES[function.__name__] = build_hall
    return any_stage(function)


def face_light(s, at=(1.5, 1.7, 1.9), energy=46, cool=70):
    """Lamplight from the temple on the devotee's face, moonlight on his back."""
    s.aim("warm_fill", SPOT + Vector(at), SPOT + Vector((0, 0, 1.4)), energy)
    s.aim("cool_fill", SPOT + Vector((-2.2, -1.6, 2.4)), SPOT + Vector((0, 0, 1.4)), cool)


def open_way(s, path, share):
    """The way to the Shivling opens: glow on the floor and light on whoever stands there."""
    path(share)
    s.lights["beam"].data.energy = 95 * share


def puffs(count, spread, y, radius=0.55):
    """Clouds of dust low over the floor."""
    return [(halo(f"puff_{k}", (0, 0, 0), (0, -1, 0.1), radius, DUST, 0.32), (k / max(1, count - 1) * 2 - 1) * spread, y + 0.25 * math.sin(k * 2.4), k) for k in range(count)]


def blow(clouds, x, t, amount):
    for (disc, level), dx, y, k in clouds:
        grow = 0.6 + 0.5 * ((t * 0.5 + k * 0.37) % 1.0)
        disc.location = (x + dx + 0.12 * math.sin(t * 1.3 + k), y, 0.16 + 0.26 * grow)
        disc.scale = (grow * 1.3, grow, grow)
        level(amount * (0.55 + 0.45 * math.sin(t * 2.1 + k * 1.7)))


@stage
def temple_night(s):
    """Wide: a small figure walks across the dark court towards the glowing temple."""
    man = s.actor("nandanar", SPOT, 180)
    nandi((0, NANDI_Y, 0))

    def play(t, p):
        man.place((0.55, -17.2 + 0.62 * t, 0))
        man.reset()
        walk(man, t, 1.6, 0.26)
        man.apply()
        s.fire.update(t, 0.15)
        k = ease(p)
        s.shoot((mix(-0.7, -0.4, k), mix(-22.6, -21.4, k), mix(2.3, 1.9, k)), (0.05, -8, mix(3.0, 2.75, k)), 27)
    return play


@stage
def devotee_waits(s):
    """From behind: he stands with folded hands, and Nandi hides the shrine."""
    man = s.actor("nandanar", SPOT + Vector((0.42, 0, 0)), 176)
    nandi((0, NANDI_Y, 0))

    def play(t, p):
        man.reset()
        stand(man, math.sin(t * 2))
        man.turn("head", 3, 0, 4)
        man.apply()
        fold_hands(man)
        man.face()
        s.fire.update(t, 0.12)
        k = ease(p)
        s.shoot((mix(-0.75, -0.55, k), mix(-16.5, -15.9, k), 1.25), (mix(0.10, 0.06, k), -10, 1.45), 32)
    return play


@stage
def nandi_blocks(s):
    """Over his shoulder: he leans left and right, but the statue is in the way."""
    man = s.actor("nandanar", SPOT + Vector((0, 0.9, 0)), 180)
    nandi((0, NANDI_Y, 0))
    s.light(cool_fill=120)

    def play(t, p):
        lean = math.sin(min(1.0, p * 1.05) * 2 * math.pi)
        man.reset()
        stand(man, math.sin(t * 2))
        man.turn("spine", 4, 11 * lean)
        man.turn("chest", 2, 9 * lean)
        man.turn("head", -2, 9 * lean, 8 * lean)
        man.apply()
        s.fire.update(t, 0.12)
        s.shoot((0.42, mix(-14.35, -14.15, p), 1.80), (0.02, -9.3, 1.38), 32)
    return play


@stage
def devotee_face(s):
    """Close-up: hope and longing on his face, the night behind him."""
    man = s.actor("nandanar", SPOT, 180)
    face_light(s)

    def play(t, p):
        search = math.sin(t * 1.7)
        man.reset()
        stand(man, math.sin(t * 2))
        man.turn("head", -2, 3 * search, 9 * search)
        man.apply()
        man.face(look=(9 * search, 3), blink=blinks(t, (0.9, 2.6)), brows=0.9, frown=-1.3, sad=0.5, mouth=0.8 * s.talk(t) if s.mouth else 0.12)
        s.fire.update(t, 0.1)
        face = man.point("head", (0, -0.13, 1.600))
        s.shoot(face + Vector((mix(0.30, 0.22, p), mix(1.10, 0.95, p), -0.04)), face, 42)
    return play


@stage
def nandi_side(s):
    """The great stone bull, garlanded, in the lamplight of the gate."""
    nandi((0, NANDI_Y, 0))
    s.aim("warm_fill", (-3.0, -7.4, 2.9), (0, NANDI_Y, 1.2), 120)
    s.aim("cool_fill", (-2.0, -13.5, 3.4), (0, NANDI_Y, 1.2), 170)
    dust = Motes("dust", 26, ((-2.6, -10.5, 0.4), (0.8, -7.0, 2.8)), 0.006, (1.0, 0.62, 0.25), 2.0, 0.03)

    def play(t, p):
        s.fire.update(t, 0.12)
        dust.update(t)
        k = ease(p)
        s.shoot((mix(-3.3, -2.75, k), mix(-8.0, -7.6, k), mix(0.55, 0.75, k)), (mix(0.10, 0.05, k), mix(-8.95, -8.60, k), mix(1.42, 1.60, k)), 30)
    return play


@stage
def nandi_eye(s):
    """Extreme close-up: the calm stone eye."""
    nandi((0, NANDI_Y, 0))
    s.aim("warm_fill", (-1.8, -6.7, 2.7), (-0.2, -8.1, 1.85), 75)

    def play(t, p):
        s.fire.update(t, 0.1)
        eye = Vector((-0.19, NANDI_Y + 1.20, 1.85))
        s.shoot(eye + Vector((mix(-0.80, -0.62, p), mix(0.62, 0.52, p), 0.06)), eye + Vector((0, mix(0.10, 0.03, p), 0)), 44)
    return play


@stage
def devotee_tear(s):
    """Extreme close-up: a tear runs into his beard."""
    man = s.actor("nandanar", SPOT, 180)
    face_light(s, energy=42)
    drop = rock("tear", (0, 0, 0), (0.0030, 0.0026, 0.0052), paint("tear", (0.75, 0.88, 1.0), rough=0.05, glow=0.55, variation=0), 2)
    cheek = [surface(man.who.source, x, z, 0.0015) for x, z in ((-0.036, 1.600), (-0.040, 1.588), (-0.045, 1.576), (-0.049, 1.565), (-0.052, 1.556))]

    def play(t, p):
        man.reset()
        stand(man, math.sin(t * 2))
        man.turn("head", -3, -3, -6)
        man.apply()
        man.face(look=(-4, 5), blink=blinks(t, (0.25,)), brows=1.1, frown=-1.7, sad=1.2, mouth=0.10 + 0.05 * math.sin(t * 7))
        s.fire.update(t, 0.1)
        way = ramp(t, 0.3, 1.6) * (len(cheek) - 1.001)
        i = int(way)
        drop.location = man.point("head", Vector(cheek[i]).lerp(Vector(cheek[i + 1]), way - i))
        drop.hide_render = t < 0.25
        face = man.point("head", (0, -0.13, 1.606))
        s.shoot(face + Vector((mix(0.20, 0.16, p), mix(0.74, 0.62, p), 0.0)), face, 44)
    return play


@stage
def devotee_prays(s):
    """He kneels on the cold stone and asks for one glimpse."""
    man = s.actor("nandanar", SPOT, 180)
    nandi((0, NANDI_Y, 0))
    face_light(s, (1.9, 1.9, 2.0), 80, 110)

    def play(t, p):
        breath = math.sin(t * 2)
        man.reset()
        kneel(man, 0, lean=3 + breath, sit=0.7)
        man.turn("neck", -3)
        man.turn("head", -8 + 1.5 * breath, 0, 4)
        man.apply()
        fold_hands(man, 0.05)
        man.face(look=(2, 6), blink=blinks(t, (0.7, 2.4)), brows=0.9, frown=-1.4, sad=0.5, mouth=0.9 * s.talk(t))
        s.fire.update(t, 0.12)
        k = ease(p)
        s.shoot((mix(1.35, 1.05, k), mix(-11.35, -11.60, k), 0.95), (0.02, -13.25, mix(1.02, 1.08, k)), 36)
    return play


def shiva_by_the_stone(s, breath, t, turn=0.0, nod=0.0):
    shiva = s.shiva
    shiva.reset()
    stand(shiva, breath, -2)
    shiva.turn("head", 4 + nod, 2, turn)
    shiva.reach("arm", "R", (0.27, -0.10, 1.63), (0.45, 0.8, 1.2), direction=(-0.85, -0.35, 0.10), normal=(-0.25, 0.1, -1), curl=22)
    shiva.apply()


@stage
def shiva_listens(s):
    """In the shrine Shiva stands by the Shivling, his hand on the stone, and speaks to Nandi."""
    s.shiva = s.actor("shiva", (0.78, 0.12, 0.25), -10)
    s.aim("warm_fill", (-1.7, -2.4, 2.3), (0.5, 0, 1.6), 70)
    s.aim("cool_fill", (2.4, -2.2, 3.0), (0.7, 0, 1.6), 34)
    s.light(hall=110)

    def play(t, p):
        shiva_by_the_stone(s, math.sin(t * 1.8), t, mix(-6, 6, ramp(t, 0.1, 0.8)))
        s.shiva.face(look=(-2, -2), blink=blinks(t, (0.5, 2.3)), smile=0.7, brows=0.3, mouth=0.9 * s.talk(t))
        s.fire.update(t, 0.08)
        k = ease(p)
        s.shoot((mix(-0.45, -0.25, k), mix(-3.35, -2.75, k), mix(1.35, 1.50, k)), (0.40, 0, mix(1.34, 1.48, k)), 33)
    return play


@stage
def shiva_smiles(s):
    """Close-up: Shiva's gentle smile beside the dark stone."""
    s.shiva = s.actor("shiva", (0.78, 0.12, 0.25), -14)
    s.aim("warm_fill", (-1.3, -2.0, 2.4), (0.7, 0, 1.95), 58)
    s.aim("cool_fill", (2.3, -1.4, 2.9), (0.7, 0, 1.9), 36)
    s.light(hall=90)

    def play(t, p):
        warm = ramp(t, 0.2, 0.9)
        shiva_by_the_stone(s, math.sin(t * 1.8), t, 6, -3 * warm)
        s.shiva.face(look=(3, -3), blink=blinks(t, (0.35, 1.9)), smile=0.4 + 0.9 * warm, brows=0.35, mouth=0.8 * s.talk(t) if s.mouth else 0.0)
        s.fire.update(t, 0.08)
        face = s.shiva.point("head", (0, -0.13, 1.62))
        s.shoot(face + Vector((mix(-0.38, -0.32, p), mix(-1.05, -0.90, p), -0.05)), face + Vector((-0.10, 0, 0.0)), 38)
    return play


@stage
def stone_trembles(s):
    """Close: the heavy base shakes, dust jumps, a small lamp slides."""
    statue = nandi((0, NANDI_Y, 0))
    s.aim("warm_fill", (-2.4, -11.9, 1.5), (-0.6, -10.6, 0.3), 60)
    from temple import small_lamp
    s.fire.flames["floor"] = small_lamp("floor_lamp", -1.12, -11.05, 0.0, 5, 1.3)
    s.fire.energy["floor"] = 5
    clouds = puffs(6, 0.9, -11.05, 0.42)
    grit = Motes("grit", 46, ((-1.4, -11.5, 0.0), (0.9, -10.6, 0.7)), 0.010, (0.62, 0.45, 0.32), 0.5, 0.5, 0.05)

    def play(t, p):
        power = ramp(t, 0.15, 0.6)
        shiver = 0.012 * power * math.sin(t * 57)
        statue.location = (shiver + 0.28 * ramp(p, 0.45, 1.0), NANDI_Y + 0.4 * shiver, 0.006 * power * abs(math.sin(t * 43)))
        s.fire.update(t, 0.5 * power)
        blow(clouds, -0.1, t, power)
        grit.update(t * 1.6, power)
        s.shoot((mix(-1.95, -1.80, p), -12.35, 0.34), (-0.55, -10.8, 0.52), 36, 0.006 * power, t)
    return play


@stage
def nandi_moves(s):
    """The great statue slides aside by itself and the light reaches the kneeling man."""
    man = s.actor("nandanar", SPOT + Vector((0, 0.2, 0)), 180)
    statue, path = nandi((0, NANDI_Y, 0)), light_path()
    clouds = puffs(7, 1.2, NANDI_Y - 1.75)

    def play(t, p):
        slide = ramp(p, 0.10, 0.90)
        moving = min(1.0, 6 * slide * (1 - slide) + 0.15 * (0.05 < p < 0.95))
        x = ASIDE * slide
        statue.location = (x + 0.006 * moving * math.sin(t * 61), NANDI_Y, 0.004 * moving * abs(math.sin(t * 47)))
        man.reset()
        kneel(man, 0, lean=2, sit=mix(0.7, 0.3, slide))
        man.turn("head", mix(8, -8, slide), 0, -10 * moving)
        man.apply()
        fold_hands(man, 0.05)
        open_way(s, path, ramp(slide, 0.25, 0.95))
        blow(clouds, x, t, moving)
        s.fire.update(t, 0.15 + 0.4 * moving)
        k = ease(p)
        s.shoot((mix(-0.85, -0.55, k), mix(-17.2, -16.6, k), mix(1.55, 1.75, k)), (mix(0.10, 0.28, k), -9.5, 1.25), 30, 0.004 * moving, t)
    return play


@stage
def nandi_turns(s):
    """From the gate: stone grinds over stone and dust rises round the bull."""
    statue, path = nandi((0, NANDI_Y, 0)), light_path()
    s.aim("warm_fill", (-2.2, -6.9, 2.6), (0.6, NANDI_Y, 1.1), 120)
    clouds = puffs(8, 1.5, -7.55, 0.6)

    def play(t, p):
        slide = ramp(p, -0.15, 1.1)
        x = mix(0.0, 1.9, slide)
        statue.location = (x + 0.006 * math.sin(t * 61), NANDI_Y, 0.005 * abs(math.sin(t * 47)))
        open_way(s, path, slide)
        blow(clouds, x, t, 1.0)
        s.fire.update(t, 0.5)
        s.shoot((mix(-1.15, -0.85, p), -5.0, 0.90), (mix(0.20, 1.0, p), -8.6, 1.35), 30, 0.005, t)
    return play


@stage
def path_of_light(s):
    """Through his eyes: folded hands, a path of light, and the Shivling at its end."""
    man = s.actor("nandanar", SPOT + Vector((0, 0.4, 0)), 180)
    nandi((ASIDE, NANDI_Y, 0))
    path = light_path()
    dust = Motes("dust", 36, ((-1.2, -12.0, 0.2), (1.2, -2.0, 2.4)), 0.007, (1.0, 0.62, 0.25), 2.6, 0.05)

    def play(t, p):
        rise = ramp(t, 0.1, 0.9)
        man.reset()
        kneel(man, 0, lean=2, sit=0.2)
        man.turn("head", -4)
        man.apply()
        fold_hands(man, mix(0.14, 0.20, rise), 0.26, 0.026)
        open_way(s, path, 0.75 + 0.25 * rise)
        s.fire.update(t, 0.1)
        dust.update(t)
        k = ease(p)
        eyes = man.point("head", (0, -0.20, 1.66))
        s.shoot(eyes + Vector((0, 0.04 * k, 0.03)), (0, -3.0, mix(0.86, 0.98, k)), mix(27, 30, k))
    return play


@stage
def devotee_joy(s):
    """Close-up: golden light on his face, joy through tears."""
    man = s.actor("nandanar", SPOT, 180)
    face_light(s, (0.5, 2.2, 1.5), 70, 60)

    def play(t, p):
        happy = ramp(t, 0.15, 0.9)
        man.reset()
        stand(man, math.sin(t * 2))
        man.turn("head", mix(4, -6, happy), 2, 3)
        man.apply()
        man.face(look=(0, 4), blink=blinks(t, (0.3, 1.8)), brows=0.6 + 0.4 * happy, frown=-1.0, smile=1.4 * happy, mouth=0.30 * happy + 0.05)
        s.light(warm_fill=mix(24, 78, happy))
        s.fire.update(t, 0.1)
        face = man.point("head", (0, -0.13, 1.600))
        s.shoot(face + Vector((mix(-0.26, -0.20, p), mix(1.05, 0.88, p), -0.06)), face, 42)
    return play


@stage
def arms_raised(s):
    """Wide, rising: he kneels in the path of light with raised arms, Nandi sits to the side."""
    man = s.actor("nandanar", SPOT + Vector((0, 0.3, 0)), 180)
    nandi((ASIDE, NANDI_Y, 0))
    path = light_path()
    dust = Motes("dust", 40, ((-2.2, -15.0, 0.2), (2.2, -7.0, 3.4)), 0.009, (1.0, 0.62, 0.25), 2.6, 0.06)

    def play(t, p):
        up = ramp(t, 0.1, 1.2)
        man.reset()
        kneel(man, 0, lean=-2, sit=0.05)
        man.turn("head", -12 * up)
        root = man.world
        for side, sign in (("L", 1), ("R", -1)):
            man.reach("arm", side, root @ Vector((sign * mix(0.16, 0.30, up), mix(-0.30, -0.12, up), mix(0.80, 1.36, up))), root @ Vector((sign * 0.9, -0.1, 0.8)),
                      direction=root.to_3x3() @ Vector((sign * 0.15, -0.1, 1)), normal=root.to_3x3() @ Vector((-sign * 0.5, -0.8, 0)), curl=6)
        man.apply()
        open_way(s, path, 1.0)
        s.fire.update(t, 0.1)
        dust.update(t)
        k = ease(p)
        s.shoot((mix(-0.35, -0.6, k), mix(-16.8, -19.8, k), mix(1.5, 3.0, k)), (mix(0.18, 0.15, k), mix(-9, -8, k), mix(1.4, 2.05, k)), 28)
    return play


@stage
def hall_lamp(s):
    """Close: a clay lamp on a pillar flickers in the night wind."""
    nandi((0, NANDI_Y, 0))
    s.light(gate=60)

    def play(t, p):
        s.fire.update(t, 0.8 * ramp(t, 0.3, 0.8))
        s.shoot((mix(-1.10, -1.18, p), mix(-7.75, -7.60, p), mix(1.80, 1.76, p)), (-1.56, -6.85, 1.70), 34)
    return play


@stage
def shivling_glow(s):
    """Close: the Shivling in the glow of the lamps, seen at last."""
    dust = Motes("dust", 30, ((-1.1, -1.4, 0.4), (1.1, 1.2, 2.4)), 0.006, (1.0, 0.62, 0.25), 2.6, 0.05)
    s.aim("warm_fill", (-1.8, -2.8, 2.4), (0, 0, 1.2), 75)

    def play(t, p):
        s.fire.update(t, 0.08)
        dust.update(t)
        k = ease(p)
        s.shoot((mix(-0.55, -0.30, k), mix(-3.9, -2.9, k), mix(1.10, 1.22, k)), (0, 0, mix(1.05, 1.15, k)), 36)
    return play


@stage
def nandi_at_rest(s):
    """Nandi sits to one side, and the way to the Shivling stays open."""
    nandi((ASIDE, NANDI_Y, 0))
    path = light_path()
    s.aim("warm_fill", (-1.0, -12.0, 2.6), (ASIDE, NANDI_Y, 1.2), 90)
    dust = Motes("dust", 34, ((-1.6, -13.0, 0.2), (2.4, -6.8, 2.8)), 0.007, (1.0, 0.62, 0.25), 2.6, 0.05)

    def play(t, p):
        open_way(s, path, 1.0)
        s.fire.update(t, 0.1)
        dust.update(t)
        k = ease(p)
        s.shoot((mix(-0.9, -0.5, k), mix(-14.6, -15.6, k), mix(1.0, 1.35, k)), (mix(1.15, 0.95, k), -8.6, mix(1.35, 1.55, k)), 27)
    return play
