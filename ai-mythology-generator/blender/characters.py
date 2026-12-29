"""Low-poly characters built from Blender Studio's CC0 human base mesh. Runs inside Blender."""

import math
import random

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector, noise

BASE = "human_base_mesh"
EYES = {"L": Vector((0.0407, -0.0843, 1.63)), "R": Vector((-0.0407, -0.0843, 1.63))}

# Joint positions on the base mesh, left side. The right side is mirrored.
JOINTS = {
    "hips": (0, 0.0, 0.93), "spine": (0, -0.02, 1.06), "chest": (0, -0.01, 1.20), "neck": (0, 0.02, 1.415), "head": (0, 0.0, 1.50),
    "top": (0, 0.0, 1.80), "clavicle": (0.03, -0.01, 1.375), "shoulder": (0.155, 0.012, 1.345), "elbow": (0.302, 0.032, 1.155),
    "wrist": (0.385, -0.005, 0.945), "knuckle": (0.418, -0.022, 0.855), "middle": (0.426, -0.027, 0.795), "tip": (0.432, -0.03, 0.735),
    "hip": (0.082, 0.0, 0.89), "knee": (0.098, 0.0, 0.49), "ankle": (0.108, 0.03, 0.085), "toe": (0.128, -0.14, 0.015),
}
BONES = [  # name, start, end, parent
    ("hips", "hips", "spine", None), ("spine", "spine", "chest", "hips"), ("chest", "chest", "neck", "spine"),
    ("neck", "neck", "head", "chest"), ("head", "head", "top", "neck"),
    ("clavicle.L", "clavicle", "shoulder", "chest"), ("arm.L", "shoulder", "elbow", "clavicle.L"),
    ("forearm.L", "elbow", "wrist", "arm.L"), ("hand.L", "wrist", "knuckle", "forearm.L"), ("fingers.L", "knuckle", "middle", "hand.L"),
    ("tips.L", "middle", "tip", "fingers.L"),
    ("thigh.L", "hip", "knee", "hips"), ("shin.L", "knee", "ankle", "thigh.L"), ("foot.L", "ankle", "toe", "shin.L"),
]


# --- materials ------------------------------------------------------------------------------------------

def paint(name, colour, rough=0.75, variation=0.10, glow=0.0, scale=9.0, metal=0.0):
    """A flat colour with a slightly different tone on every facet and broad brush marks, like a hand-painted model."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Specular IOR Level"].default_value = 0.25
    tint = nodes.new("ShaderNodeAttribute")
    tint.attribute_name = "tint"
    coords = nodes.new("ShaderNodeTexCoord")
    stretch = nodes.new("ShaderNodeMapping")
    stretch.inputs["Scale"].default_value = (1.0, 1.0, 0.35)
    brush = nodes.new("ShaderNodeTexNoise")
    brush.inputs["Scale"].default_value = scale
    brush.inputs["Detail"].default_value = 1.0
    links.new(coords.outputs["Object"], stretch.inputs[0])
    links.new(stretch.outputs[0], brush.inputs["Vector"])
    mix = nodes.new("ShaderNodeMath")
    mix.operation = "MULTIPLY_ADD"  # value = tint * variation + brush
    mix.inputs[1].default_value = variation
    spread = nodes.new("ShaderNodeMapRange")
    spread.inputs["To Min"].default_value, spread.inputs["To Max"].default_value = 1 - variation, 1 + variation
    links.new(brush.outputs["Fac"], spread.inputs["Value"])
    links.new(tint.outputs["Fac"], mix.inputs[0])
    links.new(spread.outputs[0], mix.inputs[2])
    hue = nodes.new("ShaderNodeHueSaturation")
    hue.inputs["Color"].default_value = (*colour, 1)
    links.new(mix.outputs[0], hue.inputs["Value"])
    links.new(hue.outputs[0], shader.inputs["Base Color"])
    if glow:
        shader.inputs["Emission Color"].default_value = (*colour, 1)
        shader.inputs["Emission Strength"].default_value = glow
        mat.cycles.emission_sampling = "NONE"  # lamps do the lighting; this only has to look bright
    return mat


def gold_metal():
    return paint("gold", (0.72, 0.40, 0.08), rough=0.35, variation=0.12, metal=0.6)


def striped(name, colour, dark):
    """Tiger skin."""
    mat = paint(name, colour)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    if "stripes" in nodes:
        return mat
    wave = nodes.new("ShaderNodeTexWave")
    wave.name, wave.wave_type, wave.bands_direction = "stripes", "BANDS", "Z"
    wave.inputs["Scale"].default_value, wave.inputs["Distortion"].default_value = 7.0, 7.0
    wave.inputs["Detail Scale"].default_value = 1.4
    step = nodes.new("ShaderNodeMath")
    step.operation = "GREATER_THAN"
    step.inputs[1].default_value = 0.72
    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    coords = next(n for n in nodes if n.type == "TEX_COORD")
    links.new(coords.outputs["Object"], wave.inputs["Vector"])
    links.new(wave.outputs["Fac"], step.inputs[0])
    links.new(step.outputs[0], mix.inputs["Factor"])
    links.new(next(n for n in nodes if n.type == "HUE_SAT").outputs[0], mix.inputs["A"])
    mix.inputs["B"].default_value = (*dark, 1)
    links.new(mix.outputs["Result"], nodes["Principled BSDF"].inputs["Base Color"])
    return mat


def tint_faces(mesh, seed=1):
    rng = random.Random(seed)
    layer = mesh.attributes.get("tint") or mesh.attributes.new("tint", "FLOAT", "FACE")
    for item in layer.data:
        item.value = rng.uniform(-1, 1)
    for polygon in mesh.polygons:
        polygon.use_smooth = False


# --- mesh helpers ----------------------------------------------------------------------------------------

def link(obj, parent=None):
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def mesh_object(name, vertices, faces, material, seed=1):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in vertices], [], faces)
    mesh.validate()
    mesh.materials.append(material)
    tint_faces(mesh, seed)
    return link(bpy.data.objects.new(name, mesh))


def tube(name, path, radii, material, sides=6, seed=1, twist=0.0):
    """A closed faceted tube along a list of points."""
    path = [Vector(p) for p in path]
    vertices, faces = [], []
    up = Vector((0, 0.3, 1)).normalized()
    for i, point in enumerate(path):
        along = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        side = along.cross(up)
        side = side.normalized() if side.length > 1e-3 else Vector((1, 0, 0))
        other = along.cross(side).normalized()
        for k in range(sides):
            angle = 2 * math.pi * k / sides + twist * i
            vertices.append(point + (side * math.cos(angle) + other * math.sin(angle)) * radii[i])
    for i in range(len(path) - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces.append(tuple(reversed(range(sides))))
    faces.append(tuple(range(len(vertices) - sides, len(vertices))))
    return mesh_object(name, vertices, faces, material, seed)


def rock(name, centre, scale, material, detail=1, seed=1, rough=0.0):
    """A faceted ball."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1)
    mesh = bpy.data.meshes.new(name)
    for v in bm.verts:
        v.co *= 1 + rough * noise.noise(v.co * 1.7 + Vector((seed, 0, 0)))
        v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2])) + Vector(centre)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material)
    tint_faces(mesh, seed)
    return link(bpy.data.objects.new(name, mesh))


def decimate(obj, ratio, weight=None):
    """Turn a smooth mesh into facets. `weight(co)` from 0 to 1 says how strongly each place is simplified."""
    bpy.context.view_layer.objects.active = obj
    modifier = obj.modifiers.new("facets", "DECIMATE")
    modifier.ratio = ratio
    if weight:
        group = obj.vertex_groups.new(name="simplify")
        for v in obj.data.vertices:
            group.add([v.index], max(0.0, min(1.0, weight(v.co))), "REPLACE")
        modifier.vertex_group = "simplify"
    bpy.ops.object.modifier_apply(modifier="facets")
    if weight:
        obj.vertex_groups.remove(obj.vertex_groups["simplify"])


def join(objects, name):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    objects[0].name = name
    return objects[0]


def smooth(low, high, value):
    t = max(0.0, min(1.0, (value - low) / (high - low)))
    return t * t * (3 - 2 * t)


def bump(value, centre, width):
    return math.exp(-((value - centre) / width) ** 2)


# --- the body ----------------------------------------------------------------------------------------------

def load_base(path):
    with bpy.data.libraries.load(str(path)) as (_, wanted):
        wanted.objects = [BASE]
    body = link(wanted.objects[0])
    bpy.context.view_layer.update()
    return body


def shape_face(co, face):
    """Warp the generic head into a more angular one. `face` holds the amounts."""
    x, y, z = co
    side = math.copysign(1, x)
    front = smooth(-0.06, -0.13, y)
    if z > 1.45:
        # A long straight nose with a defined tip.
        on_nose = bump(x, 0, 0.022) * smooth(1.553, 1.578, z) * smooth(1.70, 1.60, z) * front
        y -= face["nose"] * on_nose * (0.35 + 0.65 * smooth(1.67, 1.59, z))
        z -= 0.010 * bump(x, 0, 0.02) * bump(z, 1.578, 0.016) * front
        # Thinner, calmer lips.
        lips = bump(z, 1.530, 0.020) * bump(x, 0, 0.034) * front
        y += 0.009 * lips
        z += (1.530 - z) * 0.30 * lips
        # Cheekbones out, hollow below them, strong jaw and chin.
        x += side * 0.007 * bump(z, 1.592, 0.018) * bump(abs(x), 0.085, 0.03) * smooth(0.02, -0.06, y)
        x -= side * 0.008 * bump(z, 1.545, 0.022) * bump(abs(x), 0.07, 0.025) * smooth(0.0, -0.05, y)
        x *= 1 + face["jaw"] * smooth(1.575, 1.50, z) * smooth(1.42, 1.47, z) * smooth(0.06, 0.0, y)
        chin = bump(x, 0, 0.032) * smooth(1.515, 1.487, z) * front
        y -= face["chin"] * chin
        z -= face["chin"] * 0.8 * chin
        # Smaller ears.
        if abs(x) > 0.104 and 1.55 < z < 1.70:
            x = side * (0.104 + (abs(x) - 0.104) * 0.62)
            z = 1.62 + (z - 1.62) * 0.82
        # Brow ridge.
        y -= 0.006 * bump(z, 1.668, 0.012) * bump(abs(x), 0.045, 0.035) * front
    return Vector((x, y, z))


def shape_body(co, build):
    x, y, z = co
    if z < 1.42 and abs(x) < 0.2:
        x *= 1 + build["chest"] * bump(z, 1.27, 0.12)
        x *= 1 + build["waist"] * bump(z, 1.02, 0.10)
        y *= 1 + build["chest"] * 0.5 * bump(z, 1.26, 0.1)
    arm = smooth(0.165, 0.21, abs(x))
    if arm and z > 0.7:
        a, b, c = (Vector(JOINTS[n]) for n in ("shoulder", "elbow", "wrist"))
        point = Vector((abs(x), y, z))
        start, end = (a, b) if z > b.z else (b, c)
        if z > c.z:
            axis = (end - start).normalized()
            centre = start + axis * (point - start).dot(axis)
            point = centre + (point - centre) * (1 + build["arms"] * arm)
            x, y, z = math.copysign(point.x, x), point.y, point.z
    return Vector((x, y, z))


FACE = {"nose": 0.020, "jaw": 0.0, "chin": 0.004}
BUILD = {"chest": 0.0, "waist": 0.0, "arms": 0.0}


def build_body(base_path, name, skin, face, build, ratio=0.15, glow=0.0):
    body = load_base(base_path)
    body.name = name
    for v in body.data.vertices:
        v.co = shape_body(shape_face(v.co, {**FACE, **face}), {**BUILD, **build})
    source = body.data.copy()  # the smooth version, for hair and clothes

    def simplify(co):
        if co.z > 1.46:
            eye = min((co - e).length for e in EYES.values())
            mouth = Vector((co.x * 0.6, 0, co.z)) - Vector((0, 0, 1.53))
            if eye < 0.055:
                return 0.45
            if mouth.length < 0.035 and co.y < -0.1:
                return 0.45
            return 0.93 if co.y < -0.02 and co.z < 1.72 else 1.0
        return 0.42 if co.z < 0.96 and abs(co.x) > 0.34 else 0.985

    decimate(body, ratio, simplify)
    body.data.materials.clear()
    body.data.materials.append(paint(f"skin_{name}", skin, variation=0.07, scale=14, glow=glow))
    tint_faces(body.data, 3)
    return body, source


# --- eyes, brows and marks -----------------------------------------------------------------------------------

def build_eyes(name, iris):
    white = paint("eye_white", (0.86, 0.82, 0.76), rough=0.35, variation=0.0)
    colour = paint(f"iris_{name}", iris, rough=0.25, variation=0.05)
    black = paint("pupil", (0.01, 0.008, 0.008), rough=0.15, variation=0.0)
    shine = paint("shine", (1, 1, 1), glow=2.5, variation=0.0)
    eyes = {}
    for side, centre in EYES.items():
        radius = 0.0375
        vertices, faces, kinds = [], [], []
        rings = [0.0, 0.20, 0.23, 0.50, 0.53, 0.9, 1.4, 2.0, 2.6, math.pi]  # angle from the front
        sides = 20
        for ring in rings:
            for k in range(sides):
                a = 2 * math.pi * k / sides
                vertices.append((radius * math.sin(ring) * math.cos(a), -radius * math.cos(ring), radius * math.sin(ring) * math.sin(a)))
        for i in range(len(rings) - 1):
            for k in range(sides):
                a, b = i * sides + k, i * sides + (k + 1) % sides
                faces.append((a, a + sides, b + sides, b))
                kinds.append(2 if i < 2 else 1 if i < 4 else 0)
        mesh = bpy.data.meshes.new(f"eye_{name}_{side}")
        mesh.from_pydata(vertices, [], faces)
        for m in (white, colour, black):
            mesh.materials.append(m)
        for polygon, kind in zip(mesh.polygons, kinds, strict=True):
            polygon.material_index = kind
            polygon.use_smooth = True
        eye = link(bpy.data.objects.new(f"eye_{name}_{side}", mesh))
        eye.location = centre
        glint = rock(f"glint_{name}_{side}", (0.009, -radius - 0.0004, 0.010), (0.0042, 0.0012, 0.0050), shine)
        glint.parent = eye
        eyes[side] = eye
    return eyes


def surface(source, x, z, lift=0.002, back=False):
    """The point on the front (or back) of the smooth body at this x and z."""
    best = None
    for v in source.vertices:
        d = (v.co.x - x) ** 2 + (v.co.z - z) ** 2
        if d < 0.0004:
            y = v.co.y
            if best is None or ((y > best) if back else (y < best)):
                best = y
    if best is None:
        return None
    near = [(v.co, (v.co.x - x) ** 2 + (v.co.z - z) ** 2) for v in source.vertices
            if (v.co.x - x) ** 2 + (v.co.z - z) ** 2 < 0.0004 and abs(v.co.y - best) < 0.02]
    total = sum(1 / (d + 1e-6) for _, d in near)
    y = sum(co.y / (d + 1e-6) for co, d in near) / total
    return Vector((x, y + (lift if back else -lift), z))


def ribbon(name, source, points, width, material, lift=0.003):
    """A flat strip that follows the face, given as (x, z) points."""
    vertices, faces = [], []
    for x, z in points:
        for dz in (-width / 2, width / 2):
            vertices.append(surface(source, x, z + dz, lift))
    for i in range(len(points) - 1):
        faces.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
    return mesh_object(name, vertices, faces, material)


def build_brows(name, source, colour, thick=0.015, angle=0.0):
    material = paint(f"brow_{name}", colour, variation=0.15)
    brows = {}
    for side, sign in (("L", 1), ("R", -1)):
        vertices, faces = [], []
        steps = [(0.016, 0.85), (0.036, 1.0), (0.058, 0.85), (0.080, 0.18)]
        for x, share in steps:
            z = 1.673 + 0.012 * math.sin((x - 0.012) * 26) + angle * (x - 0.045)
            on = surface(source, sign * x, z, 0.0)
            for dy, dz in ((0.004, -thick / 2), (-0.007, -thick / 2), (-0.008, thick / 2), (0.004, thick / 2)):
                vertices.append(on + Vector((0, dy, dz * share)))
        for i in range(len(steps) - 1):
            for k in range(4):
                a, b = 4 * i + k, 4 * i + (k + 1) % 4
                faces.append((a, b, b + 4, a + 4))
        faces += [(3, 2, 1, 0), (12, 13, 14, 15)]
        brow = mesh_object(f"brow_{name}_{side}", vertices, faces, material)
        centre = Vector((sign * 0.045, surface(source, sign * 0.045, 1.675, 0).y, 1.675))
        for v in brow.data.vertices:
            v.co -= centre
        brow.location = centre
        brows[side] = brow
    return brows


# --- hair and clothes, cut from the smooth body ---------------------------------------------------------------

def shell(name, source, keep, push, ratio, material, seed=1):
    """Copy part of the body's surface, push it outwards and cut it into facets."""
    mesh = source.copy()
    obj = link(bpy.data.objects.new(name, mesh))
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.normal_update()
    doomed = [f for f in bm.faces if not keep(f.calc_center_median())]
    moved = [push(v.co.copy(), v.normal.copy()) for v in bm.verts]
    for v, step in zip(bm.verts, moved, strict=True):
        v.co += step
    bmesh.ops.delete(bm, geom=doomed, context="FACES")
    bm.to_mesh(mesh)
    bm.free()
    decimate(obj, ratio)
    thickness = obj.modifiers.new("thickness", "SOLIDIFY")
    thickness.thickness, thickness.offset = 0.006, -1
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="thickness")
    mesh.materials.clear()
    mesh.materials.append(material)
    tint_faces(mesh, seed)
    return obj


def hairline(co):
    """True where hair grows."""
    if abs(co.x) > 0.1045 and co.z < 1.685:  # ears
        return False
    knots = [(-0.17, 1.738), (-0.10, 1.722), (-0.055, 1.700), (-0.035, 1.640), (0.0, 1.605), (0.04, 1.545), (0.07, 1.500), (0.12, 1.480)]
    for (y0, z0), (y1, z1) in zip(knots, knots[1:], strict=False):
        if y0 <= co.y <= y1:
            return co.z > z0 + (z1 - z0) * (co.y - y0) / (y1 - y0)
    return co.z > 1.735 if co.y < -0.17 else False


def hair_cap(name, source, colour, volume, chunk, seed, ratio=0.10):
    def push(co, normal):
        flow = Vector((co.x * 9, co.y * 6, co.z * 4))
        height = 0.5 + 0.5 * noise.noise(flow * chunk + Vector((seed, 0, 0)))
        top = smooth(1.66, 1.78, co.z)
        edge = 0.45 + 0.55 * top
        return normal * volume * edge * (0.55 + 0.9 * height) + Vector((0, 0.10, 0.12)) * volume * top

    return shell(f"hair_{name}", source, hairline, push, ratio, paint(f"hair_{name}", colour, rough=0.55, variation=0.28), seed)


def beard(name, source, colour, length=0.030, seed=1):
    """A full beard that moves with the jaw."""
    def keep(co):
        if co.y > -0.005 or not 1.462 < co.z < 1.655 or abs(co.x) > 0.103:
            return False
        if abs(co.x) < 0.040 and 1.512 < co.z < 1.560 or abs(co.x) < 0.052 and co.z > 1.556:  # mouth and nose
            return False
        return co.z < 1.545 + 0.42 * max(0.0, abs(co.x) - 0.052) ** 0.8

    def push(co, normal):
        low = smooth(1.545, 1.480, co.z) * smooth(0.075, 0.0, abs(co.x))
        tuft = 0.6 + 0.8 * noise.noise(co * 38 + Vector((seed, 0, 0)))
        return normal * (0.007 + 0.010 * tuft * smooth(1.60, 1.52, co.z)) + Vector((0, -0.45, -1)) * length * low * (0.7 + 0.6 * tuft)

    hair = paint(f"hair_{name}", colour, rough=0.55, variation=0.28)
    obj = shell(f"beard_{name}", source, keep, push, 0.16, hair, seed)
    obj.shape_key_add(name="Basis")
    drop = obj.shape_key_add(name="open")
    for i, v in enumerate(obj.data.vertices):
        share = smooth(1.545, 1.520, v.co.z) * smooth(-0.01, -0.06, v.co.y)
        drop.data[i].co = open_jaw(v.co, share)
    return obj


def lock(name, start, end, bend, width, material, seed):
    """One tapering clump of hair."""
    start, end, bend = Vector(start), Vector(end), Vector(bend)
    path = [start.lerp(end, t) + bend * math.sin(math.pi * t) for t in (0, 0.25, 0.5, 0.75, 1)]
    return tube(name, path, [width * r for r in (0.8, 1.0, 0.85, 0.55, 0.08)], material, sides=5, seed=seed, twist=0.25)


# --- skeleton ----------------------------------------------------------------------------------------------------

def build_rig(name, body):
    data = bpy.data.armatures.new(f"rig_{name}")
    rig = link(bpy.data.objects.new(f"rig_{name}", data))
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for bone_name, start, end, parent in BONES:
        for side in ((".L", 1), (".R", -1)) if bone_name.endswith(".L") else (("", 1),):
            this = bone_name[:-2] + side[0] if side[0] else bone_name
            bone = data.edit_bones.new(this)
            bone.head = Vector(JOINTS[start]) * Vector((side[1], 1, 1))
            bone.tail = Vector(JOINTS[end]) * Vector((side[1], 1, 1))
            if parent:
                bone.parent = data.edit_bones[parent[:-2] + side[0] if parent.endswith(".L") else parent]
            bone.roll = 0
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    # The head, brows and eyes must move as one rigid piece above the jaw line.
    head = body.vertex_groups["head"]
    for v in body.data.vertices:
        share = smooth(1.465, 1.50, v.co.z + 0.35 * max(0, -0.03 - v.co.y))
        if share > 0:
            for g in list(v.groups):
                body.vertex_groups[g.group].add([v.index], g.weight * (1 - share), "REPLACE")
            old = next((g.weight for g in v.groups if g.group == head.index), 0)
            head.add([v.index], old + share, "REPLACE")
    for bone in rig.pose.bones:
        bone.rotation_mode = "XYZ"
    return rig


def follow_bone(obj, rig, bone):
    """Attach a rigid object to a bone without moving it."""
    world = obj.matrix_world.copy() if obj.parent is None else obj.matrix_basis.copy()
    obj.parent, obj.parent_type, obj.parent_bone = rig, "BONE", bone
    rest = rig.data.bones[bone]
    obj.matrix_parent_inverse = (rest.matrix_local @ Matrix.Translation((0, rest.length, 0))).inverted()
    obj.matrix_basis = world


def follow_body(obj, body, rig):
    """Give clothes the same bone weights as the skin beneath them."""
    for group in body.vertex_groups:
        if group.name not in obj.vertex_groups:
            obj.vertex_groups.new(name=group.name)
    transfer = obj.modifiers.new("weights", "DATA_TRANSFER")
    transfer.object = body
    transfer.use_vert_data, transfer.data_types_verts = True, {"VGROUP_WEIGHTS"}
    transfer.vert_mapping = "POLYINTERP_NEAREST"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="weights")
    obj.parent = rig
    obj.modifiers.new("rig", "ARMATURE").object = rig


# --- expressions -----------------------------------------------------------------------------------------------------

def open_jaw(co, share=None):
    """Swing a point below the lips down with the jaw. The corners of the mouth stay together."""
    if share is None:
        share = smooth(1.5315, 1.527, co.z) * smooth(1.44, 1.475, co.z) * smooth(-0.03, -0.09, co.y)
        share *= 1 - 0.8 * smooth(0.014, 0.040, abs(co.x)) * bump(co.z, 1.527, 0.014)
    hinge = Vector((0, -0.02, 1.575))
    return co.lerp(Euler((math.radians(13), 0, 0)).to_matrix() @ (co - hinge) + hinge, share)


def build_mouth(name, source):
    """The dark inside of the mouth and the upper teeth, flat until the shape key "open" spreads them."""
    steps = [x / 1000 for x in (-31, -24, -15, -5, 5, 15, 24, 31)]
    upper = [surface(source, x, 1.5312, 0.0025) for x in steps]
    lower = [open_jaw(surface(source, x, 1.5268, 0.0025), 1 - (abs(x) / 0.0325) ** 2.5) for x in steps]
    teeth = [a.lerp(b, 0.30) + Vector((0, -0.0012, 0)) for a, b in zip(upper, lower, strict=True)]
    front = [a + Vector((0, -0.0012, 0)) for a in upper]
    n = len(steps)
    faces = [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)] + [(2 * n + i, 2 * n + i + 1, 3 * n + i + 1, 3 * n + i) for i in range(1, n - 2)]
    obj = mesh_object(f"mouth_{name}", [*upper, *upper, *front, *front], faces, paint("mouth_inside", (0.055, 0.010, 0.012), rough=0.8, variation=0.0))
    obj.data.materials.append(paint("teeth", (0.80, 0.74, 0.66), rough=0.4, variation=0.02))
    for polygon in obj.data.polygons:
        polygon.material_index = 1 if polygon.index >= n - 1 else 0
    obj.shape_key_add(name="Basis")
    spread = obj.shape_key_add(name="open")
    for i, co in enumerate([*upper, *lower, *front, *teeth]):
        spread.data[i].co = co
    return obj


def add_expressions(body):
    """Shape keys: mouth open, blink, sad and smiling mouth corners."""
    body.shape_key_add(name="Basis")
    rest = [v.co.copy() for v in body.data.vertices]

    def key(name, move):
        block = body.shape_key_add(name=name)
        for i, co in enumerate(rest):
            block.data[i].co = move(co.copy())
        block.value = 0

    def blink(co):
        for eye in EYES.values():
            dx, dz = (co.x - eye.x) / 0.044, (co.z - eye.z) / 0.030
            if dx * dx + dz * dz < 1.35 and co.y < -0.08:
                shut = max(0.0, 1 - dx * dx * 0.8)
                goal = eye.z - 0.010
                if co.z > goal:
                    z = co.z + (goal - co.z) * 0.92 * shut * smooth(1.35, 0.7, dx * dx + max(0, dz) ** 2 * 0.55)
                    r2 = 0.0395 ** 2 - (co.x - eye.x) ** 2 - (z - eye.z) ** 2
                    y = eye.y - math.sqrt(r2) if r2 > 0 else co.y
                    return Vector((co.x, min(co.y, y), z))
        return co

    def corners(amount):
        def move(co):
            share = bump(abs(co.x), 0.036, 0.016) * bump(co.z, 1.53, 0.018) * smooth(-0.08, -0.11, co.y)
            return co + Vector((math.copysign(0.004, co.x) * share * (1 if amount > 0 else 0), 0, amount * share))
        return move

    key("open", open_jaw)
    key("blink", blink)
    key("sad", corners(-0.010))
    key("smile", corners(0.009))
