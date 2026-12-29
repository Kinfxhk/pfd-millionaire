import bpy, math, os

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items else 'BLENDER_EEVEE'
scene.render.resolution_x = 1280
scene.render.resolution_y = 720
_PROJ = os.environ.get("PFD_MILLIONAIRE_ROOT", os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
scene.render.filepath = os.path.join(_PROJ, "assets_raw/3d/qc_stage.png")

# World dark studio
w = bpy.data.worlds.new("Studio")
w.use_nodes = True
bg = w.node_tree.nodes.get("Background")
if bg:
    bg.inputs[0].default_value = (0.04, 0.05, 0.08, 1.0)
    bg.inputs[1].default_value = 0.7
scene.world = w

# Lights
l1 = bpy.data.lights.new("Key", 'SUN')
l1.energy = 3.2
o1 = bpy.data.objects.new("Key", l1)
o1.rotation_euler = (math.radians(45), 0, math.radians(-30))
scene.collection.objects.link(o1)

l2 = bpy.data.lights.new("Fill", 'AREA')
l2.energy = 400
l2.size = 6
o2 = bpy.data.objects.new("Fill", l2)
o2.location = (0, -5, 4)
o2.rotation_euler = (math.radians(60), 0, 0)
scene.collection.objects.link(o2)

# Ground
bpy.ops.mesh.primitive_cylinder_add(radius=5.5, depth=0.2, location=(0, 0, -0.1))

def load_norm(path, target_h, loc, rot_z_deg, frame=20):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    added = list(set(bpy.context.scene.objects) - before)
    root = bpy.data.objects.new(os.path.basename(path), None)
    scene.collection.objects.link(root)
    for o in added:
        if o.parent is None:
            o.parent = root
    bpy.context.view_layer.update()
    # Measure meshes in world space
    import mathutils
    mins = [1e9, 1e9, 1e9]; maxs = [-1e9, -1e9, -1e9]
    for o in added:
        if o.type == 'MESH':
            for v in o.bound_box:
                p = o.matrix_world @ mathutils.Vector(v)
                for i in range(3):
                    mins[i] = min(mins[i], p[i]); maxs[i] = max(maxs[i], p[i])
    h = maxs[2] - mins[2]
    if h > 0.01:
        s = target_h / h
        root.scale = (s, s, s)
        bpy.context.view_layer.update()
        # re-measure z min
        zmin = 1e9
        for o in added:
            if o.type == 'MESH':
                for v in o.bound_box:
                    p = o.matrix_world @ mathutils.Vector(v)
                    zmin = min(zmin, p[2])
        root.location = (loc[0], loc[1], loc[2] - zmin)
    else:
        root.location = loc
    root.rotation_euler = (0, 0, math.radians(rot_z_deg))
    print(f"LOADED {os.path.basename(path)}: orig_h={h:.3f}, placed={tuple(round(x,2) for x in root.location)}")
    return root

M = os.path.join(_PROJ, "public/models")
# Note: in Blender, +Y is into screen (away from camera at -Y), +Z is up!
# glTF +Z (forward) imports to Blender -Y (facing camera at -Y)!
load_norm(f"{M}/host.glb", 1.82, (-1.65, 0.0, 0.0), 40)
load_norm(f"{M}/chair.glb", 1.22, (-1.85, 0.15, 0.0), 40)
load_norm(f"{M}/contestant.glb", 1.78, (1.65, 0.0, 0.0), -40)
load_norm(f"{M}/chair.glb", 1.22, (1.85, 0.15, 0.0), -40)
load_norm(f"{M}/desk.glb", 0.96, (0.0, -0.35, 0.0), 0)
load_norm(f"{M}/trophy.glb", 0.92, (0.0, 1.8, 0.6), 0)

scene.frame_set(25)
cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 38
cam = bpy.data.objects.new("Cam", cam_data)
cam.location = (0, -6.2, 2.2)
direction = (-cam.location[0], -cam.location[1], 1.15 - cam.location[2])
import mathutils
cam.rotation_euler = mathutils.Vector(direction).to_track_quat('-Z', 'Y').to_euler()
scene.collection.objects.link(cam)
scene.camera = cam

bpy.ops.render.render(write_still=True)
print("QC RENDER DONE")
