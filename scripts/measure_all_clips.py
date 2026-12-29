import bpy
import os

M = os.path.join(os.environ.get("PFD_MILLIONAIRE_ROOT", os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "public/models")
for name in ("host.glb", "contestant.glb", "audience.glb"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f"{M}/{name}")
    arm = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE'][0]
    print(f"\n=== {name} ===")
    for act in bpy.data.actions:
        arm.animation_data_create()
        arm.animation_data.action = act
        bpy.context.scene.frame_set(20)
        bpy.context.view_layer.update()
        deps = bpy.context.evaluated_depsgraph_get()
        ev = arm.evaluated_get(deps)
        hips = ev.pose.bones.get("Hips")
        lfoot = ev.pose.bones.get("LeftFoot")
        head = ev.pose.bones.get("Head")
        if hips:
            hp = ev.matrix_world @ hips.head
            fp = (ev.matrix_world @ lfoot.head) if lfoot else None
            hd = (ev.matrix_world @ head.head) if head else None
            print(f"  {act.name:20} | Hips=({hp.x:+.3f}, {hp.z:+.3f}, {-hp.y:+.3f}) | FootY={fp.z if fp else 0:+.3f} | HeadY={hd.z if hd else 0:+.3f}")
