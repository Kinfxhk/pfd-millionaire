import bpy, math, os, mathutils

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items else 'BLENDER_EEVEE'
scene.render.resolution_x = 1280
scene.render.resolution_y = 720
_PROJ = os.environ.get("PFD_MILLIONAIRE_ROOT", os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
scene.render.filepath = os.path.join(_PROJ, "assets_raw/3d/qc_perfect_seat.png")

w = bpy.data.worlds.new("Studio"); w.use_nodes = True
bg = w.node_tree.nodes.get("Background")
if bg: bg.inputs[0].default_value = (0.04, 0.06, 0.09, 1.0); bg.inputs[1].default_value = 0.9
scene.world = w

l1 = bpy.data.lights.new("Key", 'SUN'); l1.energy = 3.5
o1 = bpy.data.objects.new("Key", l1); o1.rotation_euler = (math.radians(42), 0, math.radians(-20))
scene.collection.objects.link(o1)
l2 = bpy.data.lights.new("Fill", 'AREA'); l2.energy = 420; l2.size = 6
o2 = bpy.data.objects.new("Fill", l2); o2.location = (0, -5, 3.5); o2.rotation_euler = (math.radians(62), 0, 0)
scene.collection.objects.link(o2)

# Visible slate floor disc
bpy.ops.mesh.primitive_cylinder_add(radius=4.5, depth=0.2, location=(0, 0, -0.1))
fl = bpy.context.active_object
fmat = bpy.data.materials.new("Floor"); fmat.use_nodes = True
fmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.10, 0.14, 0.20, 1)
fl.data.materials.append(fmat)

def load_prop(path, target_h):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    added = list(set(bpy.context.scene.objects) - before)
    root = bpy.data.objects.new(os.path.basename(path), None)
    scene.collection.objects.link(root)
    for o in added:
        if o.parent is None: o.parent = root
    bpy.context.view_layer.update()
    zs = [(o.matrix_world @ mathutils.Vector(v)).z for o in added if o.type == 'MESH' for v in o.bound_box]
    s = target_h / max(0.01, max(zs) - min(zs))
    root.scale = (s, s, s)
    bpy.context.view_layer.update()
    zmin = min((o.matrix_world @ mathutils.Vector(v)).z for o in added if o.type == 'MESH' for v in o.bound_box)
    root.location.z -= zmin
    return root

def load_char(path, clip_name):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    added = list(set(bpy.context.scene.objects) - before)
    root = bpy.data.objects.new(os.path.basename(path), None)
    scene.collection.objects.link(root)
    for o in added:
        if o.parent is None: o.parent = root
        if o.type == 'ARMATURE' and o.animation_data:
            for tr in o.animation_data.nla_tracks:
                tr.mute = True
            for act in bpy.data.actions:
                if act.name == clip_name:
                    o.animation_data.action = act
                    break
    return root

M = os.path.join(_PROJ, "public/models")

# Host seat group on left (-1.62)
host_grp = bpy.data.objects.new("HostSeat", None); scene.collection.objects.link(host_grp)
host_grp.location = (-1.62, 0.08, 0.0); host_grp.rotation_euler = (0, 0, math.radians(28))
hc = load_prop(f"{M}/chair.glb", 1.12); hc.parent = host_grp; hc.location.y = 0.06 # Blender +Y = glTF -Z!
hm = load_char(f"{M}/host.glb", "ChairSitIdle"); hm.parent = host_grp

# Contestant seat group on right (+1.62)
cont_grp = bpy.data.objects.new("ContSeat", None); scene.collection.objects.link(cont_grp)
cont_grp.location = (1.62, 0.08, 0.0); cont_grp.rotation_euler = (0, 0, math.radians(-28))
cc = load_prop(f"{M}/chair.glb", 1.12); cc.parent = cont_grp; cc.location.y = 0.06
cm = load_char(f"{M}/contestant.glb", "ChairSitIdle"); cm.parent = cont_grp

# Desk & Trophy
desk = load_prop(f"{M}/desk.glb", 0.86); desk.location.y = -0.45
trophy = load_prop(f"{M}/trophy.glb", 0.64); trophy.location = (0, 1.5, 0.68)

scene.frame_set(25)
cam_d = bpy.data.cameras.new("Cam"); cam_d.lens = 40
cam = bpy.data.objects.new("Cam", cam_d)
cam.location = (0, -5.6, 1.85)
cam.rotation_euler = (mathutils.Vector((0, 0, 1.0)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
scene.collection.objects.link(cam); scene.camera = cam
bpy.ops.render.render(write_still=True)
