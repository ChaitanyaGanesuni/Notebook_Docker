"""Procedurally model two Indian zebu cows in Blender (bpy) and export GLBs for three.js.

Usage: python3 scripts/blender/build_cows.py
Output: public/3d/opt/cow_white.glb, public/3d/opt/cow_brown.glb
Each GLB has three nodes: "body" (torso, hump, legs, udder), "head" (pivot at the neck joint) and
"tail" (pivot at the tail root), so the renderer can animate grazing/chewing and tail swishes.
Blender is Z-up; the glTF exporter converts to Y-up. The cow faces -Y in Blender (= +Z... after export, it faces -Z/forward).
"""
import math
import os

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "3d", "opt")
os.makedirs(OUT, exist_ok=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, rough=0.8, sheen=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    return m


def metaball_object(name, elements, resolution=0.045):
    mb = bpy.data.metaballs.new(name)
    mb.resolution = resolution
    mb.render_resolution = resolution
    ob = bpy.data.objects.new(name, mb)
    bpy.context.collection.objects.link(ob)
    for e in elements:
        el = mb.elements.new(type=e.get("type", "BALL"))
        el.co = Vector(e["co"])
        el.radius = e.get("r", 0.2)
        el.stiffness = e.get("stiff", 2.0)
        if "size" in e:
            el.size_x, el.size_y, el.size_z = e["size"]
        if "rot" in e:
            from mathutils import Euler

            el.rotation = Euler(e["rot"]).to_quaternion()
    return ob


def to_mesh(ob, smooth_iter=1):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.convert(target="MESH")
    me = bpy.context.view_layer.objects.active
    mod = me.modifiers.new("smooth", "SMOOTH")
    mod.iterations = smooth_iter
    mod.factor = 0.5
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.shade_smooth()
    return me


def color_by_region(me, mats, rule):
    """Assign material slots per face using rule(center)->index."""
    for m in mats:
        me.data.materials.append(m)
    for p in me.data.polygons:
        c = me.matrix_world @ p.center
        p.material_index = rule(c)


def fuse(ob, voxel, smooth):
    """Voxel-remesh into one watertight skin (removes skin-modifier seams), then relax it."""
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    r = ob.modifiers.new("remesh", "REMESH")
    r.mode = "VOXEL"
    r.voxel_size = voxel
    bpy.ops.object.modifier_apply(modifier=r.name)
    sm = ob.modifiers.new("relax", "SMOOTH")
    sm.iterations = smooth
    sm.factor = 0.5
    bpy.ops.object.modifier_apply(modifier=sm.name)
    d = ob.modifiers.new("dec", "DECIMATE")
    d.ratio = 0.5
    bpy.ops.object.modifier_apply(modifier=d.name)
    bpy.ops.object.shade_smooth()


def set_origin(ob, point):
    cur = bpy.context.scene.cursor.location.copy()
    bpy.context.scene.cursor.location = point
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    bpy.context.scene.cursor.location = cur


def horn(name, base, direction, length=0.22, r=0.035):
    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=r, radius2=0.004, depth=length, location=base)
    h = bpy.context.active_object
    h.name = name
    d = Vector(direction).normalized()
    h.rotation_mode = "QUATERNION"
    h.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d)
    h.location = Vector(base) + d * length / 2
    bpy.ops.object.shade_smooth()
    return h


def build(variant, coat, shade, out):
    reset()
    coat_m = material("coat", coat, 0.85)
    shade_m = material("coat_shade", shade, 0.85)
    hoof_m = material("hoof", (0.06, 0.05, 0.04), 0.5)
    pink_m = material("pink", (0.85, 0.55, 0.52), 0.6)
    horn_m = material("horn", (0.82, 0.76, 0.62), 0.45)
    eye_m = material("eye", (0.02, 0.02, 0.02), 0.15)

    # ---------- body: a skeleton graph wrapped by the Skin modifier + subdivision (organic, connected limbs)
    verts, edges, radii = [], [], []

    def v(co, r):
        verts.append(co)
        radii.append(r)
        return len(verts) - 1

    rump = v((0, 0.72, 1.12), (0.26, 0.3))
    hip = v((0, 0.5, 1.06), (0.33, 0.37))
    mid = v((0, 0.0, 0.98), (0.37, 0.44))
    chest = v((0, -0.48, 1.04), (0.33, 0.43))
    wither = v((0, -0.62, 1.28), (0.24, 0.26))
    hump = v((0, -0.62, 1.48), (0.13, 0.12))
    neck = v((0, -0.88, 1.16), (0.17, 0.25))
    edges += [(rump, hip), (hip, mid), (mid, chest), (chest, wither), (wither, hump), (chest, neck)]
    for sx in (-1, 1):
        # hind leg: thigh -> hock -> fetlock -> hoof
        a = v((sx * 0.19, 0.56, 0.9), (0.15, 0.2))
        b = v((sx * 0.19, 0.66, 0.5), (0.075, 0.085))
        c = v((sx * 0.19, 0.6, 0.14), (0.05, 0.055))
        d = v((sx * 0.19, 0.58, 0.02), (0.06, 0.065))
        edges += [(hip, a), (a, b), (b, c), (c, d)]
        # fore leg: shoulder -> knee -> fetlock -> hoof
        a = v((sx * 0.2, -0.5, 0.86), (0.13, 0.17))
        b = v((sx * 0.19, -0.52, 0.45), (0.07, 0.08))
        c = v((sx * 0.19, -0.54, 0.14), (0.05, 0.055))
        d = v((sx * 0.19, -0.55, 0.02), (0.06, 0.065))
        edges += [(chest, a), (a, b), (b, c), (c, d)]
    me = bpy.data.meshes.new("body")
    me.from_pydata(verts, edges, [])
    body = bpy.data.objects.new("body", me)
    bpy.context.collection.objects.link(body)
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    skin = body.modifiers.new("skin", "SKIN")
    skin.branch_smoothing = 0.6
    for i, r in enumerate(radii):
        me.skin_vertices[0].data[i].radius = r
    me.skin_vertices[0].data[mid].use_root = True
    sub = body.modifiers.new("sub", "SUBSURF")
    sub.levels = 3
    sub.render_levels = 3
    bpy.ops.object.modifier_apply(modifier="skin")
    bpy.ops.object.modifier_apply(modifier="sub")
    sm = body.modifiers.new("smooth", "SMOOTH")
    sm.iterations = 4
    sm.factor = 0.6
    bpy.ops.object.modifier_apply(modifier="smooth")
    bpy.ops.object.shade_smooth()

    # dewlap + udder as soft extra lobes, joined into the body
    extras = []
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1, location=(0, -0.76, 0.9))
    o = bpy.context.active_object
    o.scale = (0.05, 0.17, 0.17)
    extras.append(o)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1, location=(0, 0.32, 0.66))
    o = bpy.context.active_object
    o.scale = (0.13, 0.15, 0.1)
    extras.append(o)
    for o in extras:
        bpy.ops.object.shade_smooth()
    bpy.ops.object.select_all(action="DESELECT")
    for o in (body, *extras):
        o.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.join()
    body.name = "body"
    fuse(body, 0.02, 10)

    def body_rule(c):
        if c.z < 0.1:
            return 2  # hoof
        if c.z < 0.76 and abs(c.y - 0.32) < 0.17 and abs(c.x) < 0.15:
            return 3  # udder
        if variant == "white":
            return 1 if (c.z > 1.32 and c.y < -0.45) or c.z < 0.42 else 0  # grey hump & socks
        return 1 if c.z < 0.4 or (c.z > 1.36 and c.y < -0.45) else 0

    color_by_region(body, [coat_m, shade_m, hoof_m, pink_m], body_rule)

    # ---------- head (+ upper neck) via skin, pivot at the neck joint
    hv, he, hr_ = [], [], []

    def w(co, r):
        hv.append(co)
        hr_.append(r)
        return len(hv) - 1

    n0 = w((0, -0.86, 1.18), (0.16, 0.22))
    n1 = w((0, -1.08, 1.3), (0.14, 0.17))
    poll = w((0, -1.24, 1.36), (0.13, 0.12))
    face = w((0, -1.42, 1.22), (0.1, 0.1))
    muz = w((0, -1.56, 1.08), (0.085, 0.08))
    he += [(n0, n1), (n1, poll), (poll, face), (face, muz)]
    hme = bpy.data.meshes.new("head")
    hme.from_pydata(hv, he, [])
    head = bpy.data.objects.new("head", hme)
    bpy.context.collection.objects.link(head)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = head
    head.select_set(True)
    hs = head.modifiers.new("skin", "SKIN")
    for i, r in enumerate(hr_):
        hme.skin_vertices[0].data[i].radius = r
    hme.skin_vertices[0].data[n0].use_root = True
    hsub = head.modifiers.new("sub", "SUBSURF")
    hsub.levels = 3
    bpy.ops.object.modifier_apply(modifier="skin")
    bpy.ops.object.modifier_apply(modifier="sub")
    hsm = head.modifiers.new("smooth", "SMOOTH")
    hsm.iterations = 3
    hsm.factor = 0.5
    bpy.ops.object.modifier_apply(modifier="smooth")
    fuse(head, 0.014, 6)
    color_by_region(head, [coat_m, shade_m, pink_m], lambda c: 2 if c.y < -1.6 and c.z < 1.12 else (1 if c.y < -1.47 else 0))
    parts = []
    for sx in (1, -1):  # drooping zebu ears
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=1, location=(sx * 0.17, -1.22, 1.3))
        e = bpy.context.active_object
        e.scale = (0.12, 0.05, 0.045)
        e.rotation_euler = (0, sx * math.radians(28), sx * math.radians(-20))
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        bpy.ops.object.shade_smooth()
        e.data.materials.append(coat_m)
        parts.append(e)
    hl = horn("hornL", (0.08, -1.2, 1.44), (0.5, 0.2, 1.0))
    hr = horn("hornR", (-0.08, -1.2, 1.44), (-0.5, 0.2, 1.0))
    for o in (hl, hr):
        o.data.materials.append(horn_m)
    for sx in (1, -1):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.026, location=(sx * 0.105, -1.36, 1.3))
        e = bpy.context.active_object
        bpy.ops.object.shade_smooth()
        e.data.materials.append(eye_m)
        parts.append(e)
    bpy.ops.object.select_all(action="DESELECT")
    for o in (head, hl, hr, *parts):
        o.select_set(True)
    bpy.context.view_layer.objects.active = head
    bpy.ops.object.join()
    set_origin(head, (0, -0.85, 1.15))

    # ---------- tail, pivot at root
    tail = metaball_object(
        "tail",
        [
            {"type": "CAPSULE", "co": (0, 0.99, 0.82), "r": 0.03, "size": (0.3, 0, 0), "rot": (0, math.pi / 2, 0), "stiff": 3},
            {"type": "ELLIPSOID", "co": (0, 1.0, 0.44), "r": 0.055, "size": (0.8, 0.8, 1.8), "stiff": 2},
        ],
        resolution=0.02,
    )
    tail = to_mesh(tail, 1)
    tail.name = "tail"
    color_by_region(tail, [coat_m, hoof_m], lambda c: 1 if c.z < 0.56 else 0)
    set_origin(tail, (0, 0.98, 1.12))

    for o in (body, head, tail):
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=False, export_apply=True, export_yup=True)
    print("wrote", out)


build("white", (0.42, 0.4, 0.37), (0.24, 0.235, 0.23), os.path.join(OUT, "cow_white.glb"))
build("brown", (0.26, 0.12, 0.055), (0.1, 0.055, 0.035), os.path.join(OUT, "cow_brown.glb"))
