"""Clay render of a GLB in Blender (headless): blender -b --python preview_glb.py -- IN.glb OUT.png"""
import bpy, sys, mathutils
a = sys.argv[sys.argv.index('--') + 1:]; inp, out = a[0], a[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=inp)
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
clay = bpy.data.materials.new('clay'); clay.use_nodes = True; clay.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.75, 0.72, 0.68, 1)
for o in objs:
    if not o.data.materials: o.data.materials.append(clay)
pts = [o.matrix_world @ mathutils.Vector(c) for o in objs for c in o.bound_box]
mn = mathutils.Vector([min(p[i] for p in pts) for i in range(3)]); mx = mathutils.Vector([max(p[i] for p in pts) for i in range(3)])
c = (mn + mx) / 2; r = (mx - mn).length / 2
bpy.ops.object.camera_add(location=c + mathutils.Vector((r * 1.6, -r * 2.4, r * 0.9))); cam = bpy.context.object; bpy.context.scene.camera = cam
cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
bpy.ops.object.light_add(type='AREA', location=c + mathutils.Vector((r * 2, -r * 2, r * 3))); bpy.context.object.data.energy = 800 * r * r; bpy.context.object.data.size = r * 2
w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.4
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.render.resolution_x = sc.render.resolution_y = 640; sc.render.filepath = out
bpy.ops.render.render(write_still=True)
