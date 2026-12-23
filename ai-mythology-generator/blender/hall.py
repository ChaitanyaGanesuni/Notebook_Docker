"""A pillared temple at night with a great stone Nandi before its gate. Runs inside Blender.

The Shivling stands at the origin, the gate is at y = GATE and the open court lies beyond it.
"""

import math
import random

import bmesh
import bpy
from characters import (
    bump,
    decimate,
    join,
    link,
    mesh_object,
    paint,
    rock,
    smooth,
    tint_faces,
    tube,
)
from mathutils import Vector
from temple import (
    DARK_STONE,
    MOON,
    STONE,
    WARM,
    area,
    block,
    flame,
    halo,
    lathe,
    merge,
    pillar,
    shivling,
    small_lamp,
    wall,
)

GATE = -6.4
NANDI_Y = -9.3
STONE_BIG = 1.25  # the Shivling here is larger than the one in the small temple


def nandi(at):
    """A resting bull carved from dark stone. Returns an empty that moves the whole statue."""
    dark = paint("nandi_stone", (0.070, 0.055, 0.064), rough=0.42, variation=0.16, scale=3)
    raw = paint("nandi_raw", (0.1, 0.1, 0.1))
    parts = [rock("belly", (0, 0.15, 0.93), (0.54, 1.05, 0.48), raw, 3), rock("rump", (0, 0.86, 0.90), (0.54, 0.50, 0.50), raw, 3),
             rock("chest", (0, -0.62, 0.98), (0.46, 0.46, 0.56), raw, 3), rock("hump", (0, -0.36, 1.50), (0.23, 0.30, 0.25), raw, 3),
             tube("neck", [(0, -0.55, 1.10), (0, -0.88, 1.42), (0, -1.04, 1.74)], [0.42, 0.33, 0.23], raw, 14),
             tube("skull", [(0, -0.90, 1.88), (0, -1.08, 1.88), (0, -1.28, 1.76), (0, -1.44, 1.63), (0, -1.56, 1.555), (0, -1.63, 1.53)], [0.13, 0.225, 0.190, 0.158, 0.165, 0.120], raw, 14),
             tube("dewlap", [(0, -1.02, 1.48), (0, -1.00, 1.15), (0, -0.96, 0.82)], [0.07, 0.10, 0.08], raw, 8)]
    for sign in (1, -1):
        parts += [rock(f"thigh_{sign}", (sign * 0.46, 0.66, 0.74), (0.24, 0.48, 0.38), raw, 3),
                  tube(f"hind_{sign}", [(sign * 0.54, 0.95, 0.47), (sign * 0.64, 0.45, 0.45), (sign * 0.62, 0.00, 0.44), (sign * 0.58, -0.16, 0.43)], [0.12, 0.115, 0.10, 0.10], raw, 10),
                  tube(f"fore_{sign}", [(sign * 0.36, -0.60, 0.80), (sign * 0.44, -1.00, 0.62), (sign * 0.44, -1.16, 0.50)], [0.20, 0.16, 0.13], raw, 10),
                  tube(f"shin_{sign}", [(sign * 0.44, -1.17, 0.49), (sign * 0.40, -0.80, 0.45), (sign * 0.36, -0.55, 0.45)], [0.115, 0.10, 0.11], raw, 10),
                  rock(f"brow_{sign}", (sign * 0.135, -1.17, 1.935), (0.055, 0.085, 0.045), raw, 2)]
    body = join(parts, "nandi_body")
    bpy.context.view_layer.objects.active = body
    remesh = body.modifiers.new("one_piece", "REMESH")
    remesh.mode, remesh.voxel_size = "VOXEL", 0.035
    soften = body.modifiers.new("soften", "SMOOTH")
    soften.factor, soften.iterations = 0.6, 9
    for modifier in ("one_piece", "soften"):
        bpy.ops.object.modifier_apply(modifier=modifier)

    # A saddle cloth carved over the back: a copy of the skin, a little larger.
    cloth_mesh = body.data.copy()
    cloth = link(bpy.data.objects.new("nandi_cloth", cloth_mesh))
    bm = bmesh.new()
    bm.from_mesh(cloth_mesh)
    bm.normal_update()
    doomed = [f for f in bm.faces if not (-0.18 < f.calc_center_median().y < 0.92 and f.calc_center_median().z > 0.86)]
    for v in bm.verts:
        v.co += v.normal * (0.030 + 0.016 * (1 - smooth(0.88, 0.98, v.co.z)) + 0.010 * bump(v.co.y, -0.15, 0.05) + 0.010 * bump(v.co.y, 0.88, 0.05))
    bmesh.ops.delete(bm, geom=doomed, context="FACES")
    bm.to_mesh(cloth_mesh)
    bm.free()
    decimate(cloth, 0.10)
    decimate(body, 0.16)
    for part, material in ((body, dark), (cloth, paint("nandi_cloth", (0.36, 0.030, 0.028), rough=0.8, variation=0.22, scale=6))):
        part.data.materials.clear()
        part.data.materials.append(material)
        tint_faces(part.data, 4)
    cloth.data.materials.append(paint("nandi_border", (0.62, 0.32, 0.05), rough=0.5, variation=0.2))
    for face in cloth.data.polygons:  # a golden hem
        x, y, z = face.center
        face.material_index = 1 if y < -0.07 or y > 0.80 or z < 0.96 else 0
    pieces = [body, cloth]

    carved = paint("nandi_carved", (0.115, 0.085, 0.080), rough=0.45, variation=0.18)
    for sign in (1, -1):
        pieces.append(tube(f"nandi_horn_{sign}", [(sign * 0.11, -1.00, 2.01), (sign * 0.24, -0.98, 2.07), (sign * 0.33, -1.00, 2.18), (sign * 0.32, -1.06, 2.32), (sign * 0.25, -1.11, 2.42)], [0.068, 0.064, 0.050, 0.030, 0.004], carved, 7))
        ear = rock(f"nandi_ear_{sign}", (0, 0, 0), (0.15, 0.030, 0.070), dark, 1, 3)
        ear.location, ear.rotation_euler = (sign * 0.29, -0.99, 1.86), (0.3, sign * 0.35, sign * 0.35)
        pieces.append(ear)
        pieces.append(rock(f"nandi_eye_{sign}", (sign * 0.182, -1.185, 1.845), (0.032, 0.056, 0.046), paint("nandi_eye", (0.030, 0.022, 0.024), rough=0.12, variation=0.0), 2))
        for k, (dz, wide) in enumerate(((0.050, 0.075), (-0.044, 0.070))):  # carved eyelids
            pieces.append(tube(f"nandi_lid_{sign}_{k}", [(sign * 0.164, -1.185 - wide, 1.835), (sign * 0.202, -1.225, 1.845 + dz * 0.85), (sign * 0.206, -1.185, 1.848 + dz), (sign * 0.196, -1.145, 1.850 + dz * 0.8), (sign * 0.174, -1.185 + wide, 1.850)],
                               [0.006, 0.013, 0.015, 0.013, 0.006], dark, 5))
        pieces.append(rock(f"nandi_nostril_{sign}", (sign * 0.075, -1.655, 1.575), (0.030, 0.016, 0.020), paint("nandi_eye", (0, 0, 0)), 1))
    pieces.append(rock("nandi_forehead", (0, -1.215, 2.005), (0.036, 0.020, 0.052), paint("red_mark", (0.52, 0.035, 0.015)), 1))
    pieces.append(tube("nandi_tail", [(0.20, 1.34, 1.05), (0.42, 1.30, 0.78), (0.62, 1.05, 0.50), (0.74, 0.80, 0.42)], [0.045, 0.040, 0.038, 0.060], dark, 6))
    flowers = paint("marigold", (0.86, 0.30, 0.020), rough=0.8, variation=0.35)
    for ring, (middle, size, tilt, count, bead, material) in enumerate((((0, -0.86, 1.27), (0.50, 0.60), 0.95, 40, 0.056, flowers), ((0, -0.99, 1.50), (0.37, 0.40), 0.80, 26, 0.036, carved))):
        for k in range(count):  # a garland of marigolds and a carved bead chain round the neck
            a = 2 * math.pi * k / count
            x, up = size[0] * math.sin(a), size[1] * math.cos(a)
            pieces.append(rock(f"garland_{ring}_{k}", (x, middle[1] - up * math.cos(tilt) * -0.55 - 0.02, middle[2] + up * math.sin(tilt) * 0.80), (bead,) * 3, material, 1, k, 0.35))
    bell = lathe("nandi_bell", [(0.02, 0.16), (0.055, 0.14), (0.065, 0.06), (0.095, 0.0), (0.05, 0.0)], 10, paint("brass", (0.62, 0.33, 0.055), rough=0.32, variation=0.14, metal=0.75), (0, -1.15, 0.86))
    pieces.append(bell)

    plinth = paint("plinth", (0.200, 0.150, 0.145), variation=0.15, scale=2.5)
    for row, (wide, long, low, high) in enumerate(((1.78, 3.30, 0.0, 0.17), (1.58, 3.08, 0.175, 0.335))):
        for k in range(4):
            y = 0.02 - long / 2 + long * (k + 0.5) / 4
            pieces.append(block(f"plinth_{row}_{k}", (wide, long / 4 - 0.012, high - low), (0, y, (high + low) / 2), plinth, 60 + 7 * row + k, 0.014))
    statue = link(bpy.data.objects.new("nandi", None))
    for piece in pieces:
        piece.parent = statue
    statue.location = at
    statue.rotation_euler.z = math.pi  # he looks at the Shivling
    return statue


def light_path(strength=0.60):
    """The glow from the shrine on the floor, from the gate to the court. Returns set_level(0..1)."""
    vertices, faces, glow = [], [], []
    columns, rows = 9, 14
    for i in range(rows):
        k = i / (rows - 1)
        y = -1.6 - 15.5 * k
        for j in range(columns):
            u = j / (columns - 1) * 2 - 1
            vertices.append((u * (0.62 + 0.75 * k), y, 0.012))
            glow.append(smooth(1.0, 0.35, abs(u)) * smooth(1.0, 0.55, k) * smooth(0.0, 0.10, k))
    for i in range(rows - 1):
        for j in range(columns - 1):
            a = i * columns + j
            faces.append((a, a + columns, a + columns + 1, a + 1))
    material = bpy.data.materials.new("light_path")
    material.use_nodes = True
    material.cycles.emission_sampling = "NONE"
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    out, add, clear, light, amount, scale = (nodes.new(n) for n in ("ShaderNodeOutputMaterial", "ShaderNodeAddShader", "ShaderNodeBsdfTransparent", "ShaderNodeEmission", "ShaderNodeAttribute", "ShaderNodeMath"))
    amount.attribute_name = "glow"
    scale.operation = "MULTIPLY"
    light.inputs["Color"].default_value = (1.0, 0.33, 0.045, 1)
    links.new(amount.outputs["Fac"], scale.inputs[0])
    links.new(scale.outputs[0], light.inputs["Strength"])
    links.new(clear.outputs[0], add.inputs[0])
    links.new(light.outputs[0], add.inputs[1])
    links.new(add.outputs[0], out.inputs["Surface"])
    mesh = bpy.data.meshes.new("light_path")
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(material)
    layer = mesh.attributes.new("glow", "FLOAT", "POINT")
    layer.data.foreach_set("value", glow)
    strip = link(bpy.data.objects.new("light_path", mesh))
    strip.visible_shadow = strip.visible_diffuse = strip.visible_glossy = False

    def level(value):
        scale.inputs[1].default_value = strength * value
        strip.hide_render = value <= 0
    level(0)
    return level


def sky(seed=4):
    """A deep blue dome with stars, and the dark shapes of trees."""
    rng = random.Random(seed)
    material = bpy.data.materials.new("night_dome")
    material.use_nodes = True
    material.cycles.emission_sampling = "NONE"
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    out, light, ramp, coords, split = (nodes.new(n) for n in ("ShaderNodeOutputMaterial", "ShaderNodeEmission", "ShaderNodeValToRGB", "ShaderNodeTexCoord", "ShaderNodeSeparateXYZ"))
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.0, (0.085, 0.175, 0.50, 1)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.36, (0.014, 0.034, 0.155, 1)
    links.new(coords.outputs["Generated"], split.inputs[0])
    links.new(split.outputs["Z"], ramp.inputs[0])
    links.new(ramp.outputs[0], light.inputs["Color"])
    links.new(light.outputs[0], out.inputs["Surface"])
    sides, radius, middle = 24, 34, Vector((0, -8, 0))
    ring = [(radius * math.cos(2 * math.pi * k / sides), radius * math.sin(2 * math.pi * k / sides)) for k in range(sides)]
    vertices = [Vector((x, y, -1)) + middle for x, y in ring] + [Vector((x, y, 60)) + middle for x, y in ring]
    dome = mesh_object("night_dome", vertices, [(k, (k + 1) % sides, sides + (k + 1) % sides, sides + k) for k in range(sides)], material)
    stars = paint("star", (0.75, 0.85, 1.0), glow=1.6, variation=0.0)
    lights = [rock(f"star_{k}", Vector((33 * math.cos(a), 33 * math.sin(a), rng.uniform(5, 27))) + middle, (rng.uniform(0.025, 0.065),) * 3, stars, 0)
              for k, a in enumerate(rng.uniform(0, 2 * math.pi) for _ in range(130))]
    for far in (dome, merge(lights, "stars")):
        far.visible_shadow = far.visible_diffuse = far.visible_glossy = False
    leaves = paint("night_leaves", (0.040, 0.075, 0.115), variation=0.25)
    trees = []
    for k in range(26):  # round crowns on short trunks
        a = math.radians(rng.uniform(15, 165) if k % 2 else rng.uniform(195, 345))
        far, size = rng.uniform(20, 27), rng.uniform(1.0, 1.7)
        foot = Vector((far * math.cos(a), far * math.sin(a), 0)) + middle
        for j in range(5):
            at = foot + Vector((rng.uniform(-1, 1) * size, rng.uniform(-1, 1) * size, size * rng.uniform(0.9, 2.1)))
            trees.append(rock(f"tree_{k}_{j}", at, (size * rng.uniform(0.7, 1.0),) * 3, leaves, 2, k * 5 + j, 0.6))
        trees.append(tube(f"trunk_{k}", [foot, foot + Vector((0, 0, size * 1.6))], [0.22, 0.15], leaves, 5))
    merge(trees, "trees")


def facade(stone, dark):
    """The front of the temple: carved piers, a stepped roof and a tower over the shrine."""
    y = GATE
    parts = []
    for sign in (1, -1):
        parts.append(pillar(f"gate_{sign}", sign * 1.62, y, stone, seed=300 + sign))
        parts.append(pillar(f"side_{sign}", sign * 3.35, y, stone, seed=310 + sign))
        for k in range(3):  # stepped piers left and right of the pillars
            parts.append(block(f"pier_{sign}_{k}", (1.5 - 0.16 * k, 1.1 - 0.14 * k, 4.1), (sign * (4.95 + 0.02 * k), y + 0.05, 2.05), stone, 330 + k + sign, 0.01))
        for z, wide in ((0.22, 1.95), (0.55, 1.75), (3.3, 1.75), (3.62, 1.9)):
            parts.append(block(f"pier_band_{sign}_{z}", (wide, wide * 0.75, 0.2), (sign * 4.95, y + 0.05, z), stone, 340 + sign, 0.012))
    for row, (wide, deep, high) in enumerate(((12.4, 1.55, 0.26), (12.0, 1.25, 0.34), (12.6, 1.75, 0.18), (11.6, 1.10, 0.42), (12.1, 1.40, 0.16))):
        z = 4.40 + sum((0.26, 0.34, 0.18, 0.42, 0.16)[:row]) + high / 2
        for k in range(9):
            parts.append(block(f"cornice_{row}_{k}", (wide / 9 - 0.012, deep, high), (-wide / 2 + wide * (k + 0.5) / 9, y, z), stone if row % 2 else dark, 360 + 11 * row + k, 0.012))
    for k in range(-3, 4):  # little shrines along the roof edge
        wide = 0.92 if k else 1.5
        for step in range(4 if k else 6):
            size = wide * (1 - (0.20 if k else 0.13) * step)
            parts.append(block(f"kuta_{k}_{step}", (size, size * 0.8, 0.30), (k * 1.72, y, 5.90 + 0.29 * step), stone, 420 + 9 * step + k, 0.012))
        top = 5.76 + 0.29 * (4 if k else 6)
        parts.append(lathe(f"finial_{k}", [(0.10, top), (0.17, top + 0.10), (0.13, top + 0.22), (0.05, top + 0.28), (0.07, top + 0.33), (0.01, top + 0.46)], 8, stone, (k * 1.72, y, 0), 5))
    merge(parts, "facade")


def build_hall(seed=5):
    """Returns the flames and the lights by name, like `build_temple`. `lights["path"]` sets the glow on the floor."""
    rng = random.Random(seed)
    stone, dark = paint("stone", STONE, variation=0.13, scale=2.2), paint("dark_stone", DARK_STONE, variation=0.12, scale=2.2)
    tiles = []
    for i in range(-8, 9):
        for j in range(-23, 4):
            if j > GATE - 1 and abs(i) > 5:
                continue
            tiles.append(block(f"tile_{i}_{j}", (0.985, 0.985, 0.2), (i + 0.5 * (j % 2), j, -0.1 + rng.uniform(-0.008, 0.008)), dark, rng.randrange(9999), 0.005))
    merge(tiles, "floor")
    wall("back_wall", (-4.0, 2.7, 0), (1, 0, 0), 8.0, 4.4, stone, 11)
    wall("right_wall", (3.75, GATE + 0.4, 0), (0, 1, 0), 9.0, 4.4, stone, 12)
    wall("left_wall", (-3.75, 2.7, 0), (0, -1, 0), 9.0, 4.4, stone, 13)
    flames, spots = {}, [(-1.62, -1.5), (1.62, -1.5), (-1.62, -3.95), (1.62, -3.95), (-1.62, GATE), (1.62, GATE), (-3.35, GATE), (3.35, GATE)]
    for i, (x, y) in enumerate(spots[:4]):
        pillar(f"hall_pillar_{i}", x, y, stone, seed=130 + 13 * i)
    for i, (x, y) in enumerate(spots):  # a lamp on a bracket on every pillar
        side = -1 if x > 0 else 1
        front = y - 0.46
        block(f"bracket_{i}", (0.26, 0.24, 0.05), (x + side * 0.10, front, 1.60), stone, 170 + i)
        flames[f"pillar_{i}"] = small_lamp(f"pillar_lamp_{i}", x + side * 0.10, front, 1.625, 11 if i > 3 else 6, 1.35)
    for i, y in enumerate((-0.2, -2.7, -5.2)):
        block(f"hall_beam_{i}", (7.6, 0.5, 0.42), (0, y, 4.15), dark, 180 + i)
    roof = block("roof", (8.2, 9.4, 0.3), (0, -1.9, 4.52), dark, 187)
    roof.visible_glossy = False
    facade(stone, dark)

    shrine = link(bpy.data.objects.new("shrine", None))
    before = set(bpy.context.scene.objects)
    shivling()
    for part in set(bpy.context.scene.objects) - before:
        part.parent = shrine
    shrine.scale = (STONE_BIG,) * 3
    for i, (x, y) in enumerate(((-0.95, -0.62), (-0.45, -1.02), (0.45, -1.02), (0.95, -0.62))):
        flames[f"small_{i}"] = small_lamp(f"diya_{i}", x, y, 0.25, 1.6)
    flames["shrine_l"] = small_lamp("shrine_l", -1.25, 0.5, 0.0, 10, 2.0)
    flames["shrine_r"] = small_lamp("shrine_r", 1.25, 0.5, 0.0, 10, 2.0)
    halo("shrine_glow", (0, 1.7, 1.45), (0, -14, 1.3), 1.9, (1.0, 0.50, 0.15), 1.5)[1](1.0)

    sky()
    lights = {
        "hall": area("hall", (0, -2.4, 3.6), (0, -2.8, 0), 150, WARM, 2.2, 4.4),
        "gate": area("gate", (0, GATE + 0.9, 2.9), (0, NANDI_Y - 2.5, 0.3), 90, WARM, 1.5),
        "warm_fill": area("warm_fill", (-2.6, -15.5, 2.0), (0, -12.5, 1.1), 26, WARM, 1.0),
        "cool_fill": area("cool_fill", (3.8, -17.5, 4.2), (0, -11.5, 0.8), 90, MOON, 2.6),
        "beam": area("beam", (0, GATE + 0.4, 1.9), (0, -13.4, 1.0), 0, (1.0, 0.46, 0.13), 0.9),
    }
    moon = bpy.data.lights.new("moon", "SUN")
    moon.energy, moon.color, moon.angle = 0.62, MOON, 0.05
    lights["moon"] = link(bpy.data.objects.new("moon", moon))
    lights["moon"].rotation_euler = (Vector((0, 0, 0)) - Vector((-0.75, -0.62, 1.0))).to_track_quat("-Z", "Y").to_euler()
    world = bpy.data.worlds.new("night")
    bpy.context.scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.045, 0.070, 0.18, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.62
    return flames, lights


__all__ = ["GATE", "NANDI_Y", "STONE_BIG", "build_hall", "flame", "light_path", "nandi"]
