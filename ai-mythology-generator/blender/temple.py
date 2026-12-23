"""A low-poly stone temple with a Shivling, brass lamps and a moonlit doorway. Runs inside Blender."""

import math
import random

import bpy
from characters import link, mesh_object, paint, rock
from mathutils import Matrix, Vector

STONE = (0.300, 0.195, 0.150)
DARK_STONE = (0.215, 0.150, 0.165)
WARM = (1.0, 0.47, 0.13)
MOON = (0.26, 0.47, 1.0)
GOLDEN = (1.0, 0.60, 0.26)
DOOR_X = 3.1  # the doorway is in the right-hand wall


def lathe(name, profile, sides, material, centre=(0, 0, 0), seed=1, turn=0.0, flute=0.0):
    """A shape turned on a potter's wheel, from (radius, height) points."""
    vertices, faces = [], []
    for radius, z in profile:
        for k in range(sides):
            a = 2 * math.pi * k / sides + turn
            r = radius * (1 - flute * (k % 2))
            vertices.append(Vector((r * math.cos(a), r * math.sin(a), z)) + Vector(centre))
    for i in range(len(profile) - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces.append(tuple(reversed(range(sides))))
    faces.append(tuple(range(len(vertices) - sides, len(vertices))))
    return mesh_object(name, vertices, faces, material, seed)


def block(name, size, centre, material, seed=1, jitter=0.0):
    rng = random.Random(seed)
    corners = [(x, y, z) for x in (-0.5, 0.5) for y in (-0.5, 0.5) for z in (-0.5, 0.5)]
    vertices = [Vector((x * size[0], y * size[1], z * size[2])) + Vector(centre) + Vector([rng.uniform(-jitter, jitter) for _ in range(3)])
                for x, y, z in corners]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return mesh_object(name, vertices, faces, material, seed)


def merge(objects, name):
    """One mesh instead of hundreds: the renderer handles it much faster."""
    target = objects[0]
    with bpy.context.temp_override(active_object=target, selected_editable_objects=objects):
        bpy.ops.object.join()
    target.name = name
    return target


def wall(name, origin, along, width, height, material, seed, opening=None):
    """Courses of stone blocks. `opening` = (from, to, top) leaves a doorway."""
    rng = random.Random(seed)
    along = Vector(along)
    out = Vector((-along.y, along.x, 0))
    parts, z, row = [], 0.0, 0
    lintel = 0.0  # where the first row above the opening starts
    while z < height:
        tall = rng.uniform(0.42, 0.56)
        x = -rng.uniform(0, 0.6)
        while x < width:
            wide = rng.uniform(0.75, 1.25)
            left, right = max(0, x), min(width, x + wide)
            x += wide
            if opening and z < opening[2]:
                if left >= opening[0] and right <= opening[1]:
                    continue
                if left < opening[0] < right:
                    right = opening[0]
                elif left < opening[1] < right:
                    left = opening[1]
            if right - left < 0.05:
                continue
            centre = Vector(origin) + along * (left + right) / 2 + out * rng.uniform(-0.025, 0.025) + Vector((0, 0, z + tall / 2))
            size = (right - left - 0.014, 0.4, tall - 0.014)
            part = block(f"{name}_{row}_{len(parts)}", size, (0, 0, 0), material, rng.randrange(9999), 0.007)
            part.data.transform(Matrix.Translation(centre) @ Matrix.Rotation(math.atan2(along.y, along.x), 4, "Z"))
            parts.append(part)
        z += tall
        row += 1
        if opening and z >= opening[2] and not lintel:
            lintel = z
    # Mortar behind the joints, or the sky shines through them.
    spans = [(0, opening[0], 0), (opening[1], width, 0), (opening[0], opening[1], lintel)] if opening else [(0, width, 0)]
    for i, (left, right, base) in enumerate(spans):
        centre = Vector(origin) + along * (left + right) / 2 + Vector((0, 0, (base + 0.01 + z) / 2))
        part = block(f"{name}_mortar_{i}", (right - left - 0.03, 0.24, z - base - 0.03), (0, 0, 0), material, seed + i, 0.0)
        part.data.transform(Matrix.Translation(centre) @ Matrix.Rotation(math.atan2(along.y, along.x), 4, "Z"))
        parts.append(part)
    return merge(parts, name)


def pillar(name, x, y, material, height=4.4, seed=1):
    parts = [block(f"{name}_foot", (0.86, 0.86, 0.22), (x, y, 0.11), material, seed), block(f"{name}_plinth", (0.70, 0.70, 0.20), (x, y, 0.32), material, seed + 1)]
    parts.append(lathe(f"{name}_shaft", [(0.40, 0.42), (0.40, 0.95), (0.31, 1.05), (0.31, 1.12), (0.36, 1.18), (0.36, 1.26), (0.29, 1.34), (0.27, 2.55), (0.33, 2.62),
                                         (0.33, 2.72), (0.27, 2.80), (0.27, 2.95), (0.38, 3.08), (0.44, 3.20), (0.38, 3.30)], 8, material, (x, y, 0), seed + 2, math.pi / 8))
    parts.append(block(f"{name}_capital", (0.95, 0.95, 0.20), (x, y, 3.42), material, seed + 3))
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):  # brackets
        parts.append(lathe(f"{name}_b{dx}{dy}", [(0.04, 3.05), (0.12, 3.22), (0.17, 3.34)], 6, material, (x + dx * 0.40, y + dy * 0.40, 0), seed + 5))
    for k in range(8):  # a carved ring of petals
        a = math.pi / 4 * k
        parts.append(rock(f"{name}_petal{k}", (x + 0.40 * math.cos(a), y + 0.40 * math.sin(a), 0.70), (0.055, 0.055, 0.12), material, 1, seed + k))
    parts.append(block(f"{name}_beam", (1.15, 1.15, height - 3.52), (x, y, (height + 3.52) / 2), material, seed + 9))
    return merge(parts, name)


def flame(name, at, size=1.0, light=9.0, colour=WARM, radius=0.05):
    """A teardrop of light. Returns (mesh, lamp) so that the shot can make it flicker."""
    outer = paint("flame_outer", (1.0, 0.34, 0.03), glow=7.0, variation=0.0)
    inner = paint("flame_inner", (1.0, 0.80, 0.32), glow=16.0, variation=0.0)
    profile = [(0.004, 0.0), (0.016, 0.012), (0.021, 0.032), (0.015, 0.062), (0.007, 0.090), (0.0006, 0.115)]
    a = lathe(f"{name}_outer", [(r * size, z * size) for r, z in profile], 7, outer)
    b = lathe(f"{name}_inner", [(r * size * 0.55, z * size * 0.62 + 0.004 * size) for r, z in profile], 6, inner)
    b.location.y = -0.012 * size
    holder = link(bpy.data.objects.new(name, None))
    holder.location = at
    a.parent = b.parent = holder
    for part in (a, b):
        part.visible_shadow = False
    data = bpy.data.lights.new(f"{name}_light", "POINT")
    data.energy, data.color, data.shadow_soft_size = light, colour, radius
    lamp = link(bpy.data.objects.new(f"{name}_light", data), holder)
    lamp.location = (0, 0, 0.09 * size)
    return holder, lamp


def standing_lamp(name, x, y, height=1.05, light=26.0):
    brass = paint("brass", (0.62, 0.33, 0.055), rough=0.32, variation=0.14, metal=0.75)
    h = height
    lathe(name, [(0.17, 0.0), (0.18, 0.03), (0.11, 0.08), (0.045, 0.13), (0.030, 0.22), (0.052, 0.27), (0.028, 0.32), (0.024, h * 0.55), (0.046, h * 0.59), (0.024, h * 0.63),
                 (0.024, h * 0.86), (0.055, h * 0.91), (0.15, h * 0.955), (0.165, h), (0.135, h), (0.10, h - 0.02), (0.01, h - 0.025)], 12, brass, (x, y, 0), 4)
    return flame(f"{name}_flame", (x, y - 0.06, h - 0.01), 1.55, light)


def small_lamp(name, x, y, z, light=3.0, size=0.85):
    clay = paint("clay", (0.36, 0.12, 0.045), rough=0.8, variation=0.15)
    lathe(name, [(0.030, 0.0), (0.052, 0.016), (0.062, 0.036), (0.052, 0.036), (0.030, 0.022), (0.004, 0.020)], 9, clay, (x, y, z), 3)
    return flame(f"{name}_flame", (x, y - 0.03, z + 0.026), size, light, radius=0.03)


def shivling(at=(0, 0, 0)):
    base = paint("base_stone", (0.36, 0.225, 0.165), variation=0.13)
    dark = paint("lingam", (0.165, 0.115, 0.135), rough=0.42, variation=0.10, scale=5)
    steps = lathe("platform", [(1.02, 0.0), (1.02, 0.07), (0.97, 0.09), (0.97, 0.15), (1.0, 0.17), (1.0, 0.20)], 16, base, at, 6)
    stand = [lathe("stand", [(0.36, 0.20), (0.38, 0.24), (0.30, 0.27), (0.30, 0.33), (0.37, 0.38), (0.40, 0.43), (0.40, 0.47), (0.35, 0.47), (0.33, 0.45), (0.22, 0.45)], 16, base, at, 7)]
    for k in range(16):
        a = 2 * math.pi * (k + 0.5) / 16
        stand.append(rock(f"bud_{k}", (at[0] + 0.315 * math.cos(a), at[1] + 0.315 * math.sin(a), 0.30), (0.045, 0.045, 0.037), base, 1, k))
    stand.append(block("spout", (0.17, 0.40, 0.06), (at[0], at[1] + 0.52, 0.44), base, 3, 0.01))
    merge(stand, "stand")
    r = 0.225
    top = 1.10
    stone = lathe("shivling", [(r * 1.02, 0.43), (r * 1.02, top)] + [(r * 1.02 * math.cos(t), top + r * 1.05 * math.sin(t)) for t in (0.35, 0.7, 1.05, 1.35, 1.52)], 16, dark, at, 8)
    ash = paint("ash", (0.85, 0.80, 0.74), variation=0.05)
    marks = []
    for i in range(3):  # wrap round the side facing the camera
        z = 1.00 + i * 0.045
        ring, faces = [], []
        for k in range(9):
            a = -math.pi / 2 + (k - 4) * 0.17
            for dz in (0, 0.026):
                ring.append((at[0] + (r * 1.045) * math.cos(a), at[1] + (r * 1.045) * math.sin(a), z + dz))
        for k in range(8):
            faces.append((2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1))
        marks.append(mesh_object(f"mark_{i}", ring, faces, ash))
    marks.append(rock("mark_red", (at[0], at[1] - r * 1.07, 1.058), (0.020, 0.010, 0.048), paint("red_mark", (0.52, 0.035, 0.015)), 1))
    return steps, stone, marks


def area(name, at, look, energy, colour, size, size_y=None):
    data = bpy.data.lights.new(name, "AREA")
    data.energy, data.color, data.size = energy, colour, size
    if size_y:
        data.shape, data.size_y = "RECTANGLE", size_y
    lamp = link(bpy.data.objects.new(name, data))
    lamp.location = at
    lamp.rotation_euler = (Vector(look) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    lamp.visible_camera = False
    return lamp


def build_temple(seed=3):
    """Returns the lamps by name, so a shot can brighten, dim or flicker them."""
    rng = random.Random(seed)
    stone, dark = paint("stone", STONE, variation=0.13, scale=2.2), paint("dark_stone", DARK_STONE, variation=0.12, scale=2.2)
    tiles = []
    for i in range(-6, 7):
        for j in range(-7, 7):
            tiles.append(block(f"tile_{i}_{j}", (0.985, 0.985, 0.2), (i + 0.5 * (j % 2), j, -0.1 + rng.uniform(-0.007, 0.007)), dark, rng.randrange(9999), 0.004))
    merge(tiles, "floor")
    wall("back_wall", (-4.6, 3.3, 0), (1, 0, 0), 8.2, 5.0, stone, 11)
    wall("right_wall", (DOOR_X + 0.4, -6.2, 0), (0, 1, 0), 10.0, 5.0, dark, 12, opening=(5.4, 7.6, 3.45))
    wall("left_wall", (-4.2, 3.4, 0), (0, -1, 0), 9.6, 5.0, stone, 13)
    frame = [block("jamb_a", (0.62, 0.24, 3.6), (DOOR_X + 0.38, -0.88, 1.8), stone, 21), block("jamb_b", (0.62, 0.24, 3.6), (DOOR_X + 0.38, 1.48, 1.8), stone, 22),
             block("lintel", (0.70, 2.85, 0.32), (DOOR_X + 0.38, 0.30, 3.62), stone, 23), block("lintel_2", (0.80, 3.1, 0.16), (DOOR_X + 0.38, 0.30, 3.86), stone, 24)]
    merge(frame, "doorway")
    for i, (x, y) in enumerate(((-2.0, 2.0), (1.75, 2.0), (-3.1, -0.4), (-3.0, -3.0), (1.95, -3.2))):
        pillar(f"pillar_{i}", x, y, stone if x < 0 else dark, seed=30 + i * 11)
    niche = [block("niche_l", (0.14, 0.12, 1.5), (-0.62, 3.06, 1.55), stone, 41), block("niche_r", (0.14, 0.12, 1.5), (0.62, 3.06, 1.55), stone, 42)]
    for k in range(9):
        a = math.pi * k / 8
        niche.append(rock(f"arch_{k}", (0.62 * math.cos(a), 3.06, 2.30 + 0.55 * math.sin(a)), (0.115, 0.08, 0.115), stone, 1, k))
    merge(niche, "niche")
    for i, y in enumerate((-4.2, -1.4, 1.4)):
        block(f"beam_{i}", (8.4, 0.5, 0.45), (-0.4, y, 4.6), dark, 50 + i)
    ceiling = block("ceiling", (9.5, 11, 0.3), (0, -1.2, 5.0), dark, 57)
    ceiling.visible_shadow = False
    shivling()

    sky = paint("night_sky", (0.13, 0.33, 0.95), glow=0.95, variation=0.0)
    for link_ in list(sky.node_tree.links):  # only its own glow, no lamplight on the sky
        if link_.to_socket.name == "Base Color":
            sky.node_tree.links.remove(link_)
    sky.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0, 0, 0, 1)
    panel = mesh_object("night_sky", [(DOOR_X + 2.4, -4, -0.5), (DOOR_X + 2.4, 5, -0.5), (DOOR_X + 2.4, 5, 5), (DOOR_X + 2.4, -4, 5)], [(0, 1, 2, 3)], sky)
    panel.visible_shadow = False
    for attribute in ("visible_diffuse", "visible_glossy"):
        setattr(panel, attribute, False)
    block("step_out", (2.6, 9, 0.2), (DOOR_X + 1.7, 0.4, -0.1), dark, 61)

    flames = {"tall": standing_lamp("lamp_tall", -0.95, 0.62, 1.12, 30), "tall_2": standing_lamp("lamp_tall_2", 1.05, 1.55, 1.0, 13)}
    for i, (x, y) in enumerate(((-0.80, -0.42), (-0.40, -0.80), (0.42, -0.84), (0.90, -0.35))):
        flames[f"small_{i}"] = small_lamp(f"diya_{i}", x, y, 0.20, 2.2)
    for i, (x, y) in enumerate(((-2.0, 1.52), (1.75, 1.52))):
        flames[f"wall_{i}"] = small_lamp(f"wall_{i}", x, y, 1.42, 9, 1.0)
        block(f"wall_shelf_{i}", (0.24, 0.24, 0.05), (x, y, 1.395), stone, 70 + i)
    lights = {
        "moon": area("moon", (DOOR_X + 1.9, 0.3, 3.0), (0.2, 0.1, 0.4), 420, MOON, 1.9, 2.6),
        "warm_fill": area("warm_fill", (-2.2, -2.7, 2.3), (0, 0, 0.9), 60, WARM, 1.2),
        "cool_fill": area("cool_fill", (2.4, -3.6, 2.6), (0.2, 0.3, 0.9), 16, MOON, 2.4),
        "divine": area("divine", (0, 2.2, 2.4), (0, 0, 1.2), 0, GOLDEN, 2.0),
    }
    world = bpy.data.worlds.new("night")
    bpy.context.scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.045, 0.055, 0.14, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.75
    return flames, lights


def halo(name, at, look, radius, colour=GOLDEN, strength=6.0):
    """A soft round glow that faces `look`. Returns (object, set_strength)."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.cycles.emission_sampling = "NONE"
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    out, add = nodes.new("ShaderNodeOutputMaterial"), nodes.new("ShaderNodeAddShader")
    clear, light = nodes.new("ShaderNodeBsdfTransparent"), nodes.new("ShaderNodeEmission")
    coords, spread, gradient, falloff, power = (nodes.new(f"ShaderNode{n}") for n in ("TexCoord", "Mapping", "TexGradient", "Math", "Math"))
    gradient.gradient_type = "SPHERICAL"
    falloff.operation, falloff.inputs[1].default_value = "POWER", 2.2
    power.operation, power.inputs[1].default_value = "MULTIPLY", strength
    light.inputs["Color"].default_value = (*colour, 1)
    spread.inputs["Scale"].default_value = (1 / radius,) * 3
    links.new(coords.outputs["Object"], spread.inputs[0])
    links.new(spread.outputs[0], gradient.inputs[0])
    links.new(gradient.outputs["Fac"], falloff.inputs[0])
    links.new(falloff.outputs[0], power.inputs[0])
    links.new(power.outputs[0], light.inputs["Strength"])
    links.new(clear.outputs[0], add.inputs[0])
    links.new(light.outputs[0], add.inputs[1])
    links.new(add.outputs[0], out.inputs["Surface"])
    r = radius
    disc = mesh_object(name, [(-r, -r, 0), (r, -r, 0), (r, r, 0), (-r, r, 0)], [(0, 1, 2, 3)], material)
    disc.location = at
    disc.rotation_euler = (Vector(look) - Vector(at)).to_track_quat("Z", "Y").to_euler()
    disc.visible_shadow = disc.visible_diffuse = disc.visible_glossy = False

    def level(value):
        power.inputs[1].default_value = strength * value
    return disc, level
