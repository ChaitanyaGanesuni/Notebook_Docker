"""Decimate the Poly Haven glTF models in Blender and re-export compact GLBs for software WebGL.

Usage: python3 scripts/blender/optimize_models.py [budget_tris=30000]
Input : public/3d/models/<name>/<name>.gltf
Output: public/3d/opt/<name>.glb   (textures embedded, geometry collapsed to the triangle budget)
"""
import glob
import os
import sys

import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "public", "3d", "models")
OUT = os.path.join(ROOT, "public", "3d", "opt")
os.makedirs(OUT, exist_ok=True)
BUDGET = int(sys.argv[1]) if len(sys.argv) > 1 else 30000
# foliage keeps more detail (silhouette matters), small props less
BUDGETS = {"jacaranda_tree": 60000, "island_tree_01": 45000, "island_tree_02": 45000, "tree_small_02": 40000, "grass_medium_01": 6000}


def tris(objs):
    n = 0
    for o in objs:
        if o.type == "MESH":
            for p in o.data.polygons:
                n += len(p.vertices) - 2
    return n


for path in sorted(glob.glob(os.path.join(SRC, "*", "*.gltf"))):
    name = os.path.splitext(os.path.basename(path))[0]
    dst = os.path.join(OUT, f"{name}.glb")
    if os.path.exists(dst):
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    before = tris(meshes)
    budget = BUDGETS.get(name, BUDGET)
    if before > budget:
        ratio = max(0.004, budget / before)
        for o in meshes:
            m = o.modifiers.new("dec", "DECIMATE")
            m.decimate_type = "COLLAPSE"
            m.ratio = ratio
            m.use_collapse_triangulate = True
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.select_all(action="DESELECT")
            o.select_set(True)
            bpy.ops.object.modifier_apply(modifier=m.name)
    after = tris(meshes)
    bpy.ops.export_scene.gltf(filepath=dst, export_format="GLB", export_image_format="JPEG", export_jpeg_quality=88)
    print(f"{name}: {before} -> {after} tris  ({os.path.getsize(dst) // 1024} KB)", flush=True)
