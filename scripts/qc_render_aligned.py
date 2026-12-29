import bpy, math, os, mathutils

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items else 'BLENDER_EEVEE'
scene.render.resolution_x = 1280
scene.render.resolution_y = 720
_PROJ = os.environ.get("PFD_MILLIONAIRE_ROOT", os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
scene.render.filepath = os.path.join(_PROJ, "assets_raw/3d/qc_aligned.png")

w = bpy.data.worlds.new("Studio")
w.use_nodes = True
bg = w.node_tree.nodes.get("Background")
if bg:
    bg.inputs[0].default_value = (0.03, 0.04, 0.06, 1.0)
    bg.inputs[1].default_value = 0.8
scene.world = w

l1 = bpy.data.lights.new("Key", 'SUN'); l1.energy = 3.5
o1 = bpy.data.objects.new("Key", l1); o1.rotation_euler = (math.radians(42), 0, math.radians(-25))
scene.collection.objects.link(o1)
l2 = bpy.data.lights.new("Fill", 'AREA'); l2.energy = 380; l2.size = 6
o2 = bpy.data.objects.new("Fill", l2); o2.location = (0, -5, 3.8); o2.rotation_euler = (math.radians(62), 0, 0)
scene.collection.objects.link(o2)

bpy.ops.mesh.primitive_cylinder_add(radius=4.5, depth=0.2, location=(0, 0, -0.1))

def load_static_prop(path, target_h, loc, rot_z_deg):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    added = list(set(bpy.context.scene.objects) - before)
    root = bpy.data.objects.new(os.path.basename(path), None)
    scene.collection.objects.link(root)
    for o in added:
        if o.parent is None: o.parent = root
    bpy.context.view_layer.update()
    mins = [1e9]*3; maxs = [-1e9]*3
    for o in added:
        if o.type == 'MESH':
            for v in o.bound_box:
                p = o.matrix_world @ mathutils.Vector(v)
                for i in range(3): mins[i] = min(mins[i], p[i]); maxs[i] = max(maxs[i], p[i])
    s = target_h / max(0.01, maxs[2] - mins[2])
    root.scale = (s, s, s)
    bpy.context.view_layer.update()
    zmin = min((o.matrix_world @ mathutils.Vector(v)).z for o in added if o.type == 'MESH' for v in o.bound_box)
    root.location = (loc[0], loc[1], loc[2] - zmin)
    root.rotation_euler = (0, 0, math.radians(rot_z_deg))
    return root

def load_rigged(path, loc, rot_z_deg):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    added = list(set(bpy.context.scene.objects) - before)
    root = bpy.data.objects.new(os.path.basename(path), None)
    scene.collection.objects.link(root)
    for o in added:
        if o.parent is None: o.parent = root
    # Characters are ALREADY height-normalized (1.82m / 1.78m) with floor at Z=0!
    root.location = loc
    root.rotation_euler = (0, 0, math.radians(rot_z_deg))
    return root

M = os.path.join(_PROJ, "public/models")
# Host on left (-1.75), facing inward-right (+35 deg); Contestant on right (+1.75), facing inward-left (-35 deg)
load_static_prop(f"{M}/chair.glb", 1.12, (-1.80, 0.14, 0.0), 35)
load_rigged(f"{M}/host.glb", (-1.70, -0.02, 0.0), 35)

load_static_prop(f"{M}/chair.glb", 1.12, (1.80, 0.14, 0.0), -35)
load_rigged(f"{M}/contestant.glb", (1.70, -0.02, 0.0), -35)

load_static_prop(f"{M}/desk.glb", 0.90, (0.0, -0.55, 0.0), 0)
load_static_prop(f"{M}/trophy.glb", 0.88, (0.0, 1.4, 0.72), 0)

scene.frame_set(25)
cam_data = bpy.data.cameras.new("Cam"); cam_data.lens = 40
cam = bpy.data.objects.new("Cam", cam_data)
cam.location = (0, -5.6, 1.85)
direction = mathutils.Vector((0, 0, 1.05)) - cam.location
cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
scene.collection.objects.link(cam)
scene.camera = cam

bpy.ops.render.render(write_still=True)
