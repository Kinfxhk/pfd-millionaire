import bpy, mathutils, os

M = os.path.join(os.environ.get("PFD_MILLIONAIRE_ROOT", os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "public/models")

def inspect_glb(name, target_h=None, clip_hint=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f"{M}/{name}")
    deps = bpy.context.evaluated_depsgraph_get()
    # Find armature & actions
    arms = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE']
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if clip_hint and arms:
        arm = arms[0]
        for act in bpy.data.actions:
            if clip_hint.lower() in act.name.lower():
                arm.animation_data_create()
                arm.animation_data.action = act
                break
    bpy.context.scene.frame_set(25)
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()

    # Compute evaluated deformed vertex bounds in Blender coords (X right, Y depth, Z up)
    # Note: glTF (X, Y_up, Z_fwd) -> Blender (X, -Z_fwd, Y_up), so:
    #   glTF_X = B_X
    #   glTF_Y = B_Z (height up!)
    #   glTF_Z = -B_Y (forward toward camera!)
    xs, ys, zs = [], [], []
    verts_gltf = []
    for m in meshes:
        ev = m.evaluated_get(deps)
        me = ev.to_mesh()
        mat = ev.matrix_world
        for v in me.vertices:
            p = mat @ v.co
            gx, gy, gz = p.x, p.z, -p.y
            xs.append(gx); ys.append(gy); zs.append(gz)
            verts_gltf.append((gx, gy, gz))
        ev.to_mesh_clear()

    orig_h = max(ys) - min(ys)
    scale = (target_h / orig_h) if target_h else 1.0
    ymin = min(ys)
    # Apply same grounding transform as loadStaticProp if target_h else keep y as-is
    shift_y = (-ymin * scale) if target_h else 0.0
    v_scaled = [(x*scale, y*scale + shift_y, z*scale) for (x,y,z) in verts_gltf]

    gxs = [p[0] for p in v_scaled]
    gys = [p[1] for p in v_scaled]
    gzs = [p[2] for p in v_scaled]
    print(f"\n=== {name} (clip={clip_hint}, scale={scale:.3f}) in glTF coords (X=right, Y=up, Z=fwd) ===")
    print(f"  BBOX X: [{min(gxs):.3f}, {max(gxs):.3f}] (width={max(gxs)-min(gxs):.3f})")
    print(f"  BBOX Y: [{min(gys):.3f}, {max(gys):.3f}] (height={max(gys)-min(gys):.3f})")
    print(f"  BBOX Z: [{min(gzs):.3f}, {max(gzs):.3f}] (depth={max(gzs)-min(gzs):.3f})")

    if arms:
        arm = arms[0]
        ev_arm = arm.evaluated_get(deps)
        for bname in ("Hips", "Spine", "Head", "LeftFoot", "RightFoot", "LeftUpLeg", "LeftLeg"):
            pb = ev_arm.pose.bones.get(bname)
            if pb:
                p = ev_arm.matrix_world @ pb.head
                print(f"  Bone {bname:10}: glTF=({p.x:.3f}, {p.z:.3f}, {-p.y:.3f})")
    else:
        # For chair: find seat cushion top Y near center (|x|<0.18, z in [-0.1, 0.25]) and backrest front Z
        center_pts = [p for p in v_scaled if abs(p[0]) < 0.16 and p[2] > -0.05 and p[2] < 0.25 and p[1] > 0.2 and p[1] < 0.7]
        if center_pts:
            print(f"  Chair center seat Y range: [{min(p[1] for p in center_pts):.3f}, {max(p[1] for p in center_pts):.3f}]")
        back_pts = [p for p in v_scaled if abs(p[0]) < 0.16 and p[1] > 0.65 and p[1] < 0.95]
        if back_pts:
            print(f"  Chair backrest Z range (at y=0.65..0.95): [{min(p[2] for p in back_pts):.3f}, {max(p[2] for p in back_pts):.3f}]")
        arm_pts = [p for p in v_scaled if p[1] > 0.55 and p[1] < 0.72 and p[2] > -0.1 and p[2] < 0.25]
        if arm_pts:
            pos_x = [p[0] for p in arm_pts if p[0] > 0.15]
            neg_x = [p[0] for p in arm_pts if p[0] < -0.15]
            if pos_x and neg_x:
                print(f"  Chair inner armrest X: left={max(neg_x):.3f}, right={min(pos_x):.3f} | outer: [{min(neg_x):.3f}, {max(pos_x):.3f}]")

inspect_glb("host.glb", None, "ChairSitIdle")
inspect_glb("contestant.glb", None, "ChairSitIdle")
inspect_glb("audience.glb", None, "ChairSitIdle")
inspect_glb("chair.glb", 1.12, None)
inspect_glb("chair.glb", 1.24, None)
inspect_glb("desk.glb", 0.86, None)
