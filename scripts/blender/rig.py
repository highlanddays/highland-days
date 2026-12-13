import json
import math
import os
import sys

import bpy
from mathutils import Quaternion, Vector

sys.path.append(os.path.dirname(__file__))
from studio import import_normalized, render_views

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
argv = sys.argv[sys.argv.index("--") + 1 :]
spec_path, out = argv[0], argv[1]
preview = argv[2] if len(argv) > 2 else None
spec = json.load(open(spec_path, encoding="utf-8"))

BONES = [
    ("hips", "hips", "spine", None),
    ("spine", "spine", "chest", "hips"),
    ("chest", "chest", "neck", "spine"),
    ("neck", "neck", "head", "chest"),
    ("head", "head", "headTop", "neck"),
]
for side in ("left", "right"):
    BONES += [
        (f"{side}UpperLeg", "UpperLeg", "LowerLeg", "hips"),
        (f"{side}LowerLeg", "LowerLeg", "Foot", f"{side}UpperLeg"),
        (f"{side}Foot", "Foot", "Toes", f"{side}LowerLeg"),
        (f"{side}UpperArm", "UpperArm", "LowerArm", "chest"),
        (f"{side}LowerArm", "LowerArm", "Hand", f"{side}UpperArm"),
        (f"{side}Hand", "Hand", "HandTip", f"{side}LowerArm"),
    ]


def joint(name, side=None):
    if side is None:
        return Vector(spec["joints"][name])
    p = Vector(spec["joints"][f"left{name}"])
    return p if side == "left" else Vector((-p.x, p.y, p.z))


def ends(name, head, tail):
    side = "left" if name.startswith("left") else "right" if name.startswith("right") else None
    return joint(head, side), joint(tail, side)


bpy.ops.wm.read_factory_settings(use_empty=True)
base = import_normalized(os.path.join(ROOT, spec["source"]), spec.get("height", 1.11))
bpy.ops.object.select_all(action="DESELECT")
base.select_set(True)
bpy.context.view_layer.objects.active = base
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.mesh.remove_doubles(threshold=0.0001)
bpy.ops.object.mode_set(mode="OBJECT")
decimate = base.modifiers.new("decimate", "DECIMATE")
decimate.ratio = min(1.0, spec["faces"] / len(base.data.polygons))
bpy.ops.object.modifier_apply(modifier="decimate")
print("faces", len(base.data.polygons))


def build_armature():
    data = bpy.data.armatures.new("Armature")
    obj = bpy.data.objects.new("Armature", data)
    bpy.context.scene.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    for name, head, tail, parent in BONES:
        bone = data.edit_bones.new(name)
        h, t = ends(name, head, tail)
        bone.head, bone.tail = h, t
        bone.roll = 0
        if parent:
            bone.parent = data.edit_bones[parent]
            bone.use_connect = False
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj


armature = build_armature()
arm_data = armature.data
def weighted_proxy(size):
    proxy = base.copy()
    proxy.data = base.data.copy()
    proxy.name = "proxy"
    bpy.context.scene.collection.objects.link(proxy)
    remesh = proxy.modifiers.new("remesh", "REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = size
    bpy.ops.object.select_all(action="DESELECT")
    proxy.select_set(True)
    bpy.context.view_layer.objects.active = proxy
    bpy.ops.object.modifier_apply(modifier="remesh")
    armature.select_set(True)
    bpy.context.view_layer.objects.active = armature
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    proxy.parent = None
    proxy.modifiers.clear()
    proxy.matrix_world = proxy.matrix_world.__class__.Identity(4)
    done = sum(1 for v in proxy.data.vertices if any(g.weight > 0 for g in v.groups))
    print("proxy", size, len(proxy.data.polygons), "weighted", done, len(proxy.data.vertices))
    if done >= 0.99 * len(proxy.data.vertices):
        return proxy
    bpy.data.objects.remove(proxy)
    return None


proxy = None
for size in spec.get("voxels", [0.012, 0.013, 0.011, 0.014, 0.01, 0.015, 0.016]):
    proxy = weighted_proxy(size)
    if proxy:
        break
if proxy is None:
    raise SystemExit("heat weighting failed for every voxel size")
for name, _, _, _ in BONES:
    base.vertex_groups.new(name=name)
transfer = base.modifiers.new("transfer", "DATA_TRANSFER")
transfer.object = proxy
transfer.use_vert_data = True
transfer.data_types_verts = {"VGROUP_WEIGHTS"}
transfer.vert_mapping = "POLYINTERP_NEAREST"
transfer.layers_vgroup_select_src = "ALL"
transfer.layers_vgroup_select_dst = "NAME"
bpy.ops.object.select_all(action="DESELECT")
base.select_set(True)
bpy.context.view_layer.objects.active = base
bpy.ops.object.modifier_apply(modifier="transfer")
bpy.data.objects.remove(proxy)
base.modifiers.new("Armature", "ARMATURE").object = armature
weighted = sum(1 for v in base.data.vertices if any(g.weight > 0 for g in v.groups))
print("weighted", weighted, "of", len(base.data.vertices))

def move(v, sources, target, amount):
    take = 0.0
    for g in list(v.groups):
        group = base.vertex_groups[g.group]
        if group.name in sources and g.weight > 0:
            share = g.weight * amount
            take += share
            if share >= g.weight:
                group.remove([v.index])
            else:
                group.add([v.index], g.weight - share, "REPLACE")
    if take > 0:
        target.add([v.index], take, "ADD")
    return take > 0


def smoothstep(lo, hi, t):
    k = min(1.0, max(0.0, (t - lo) / (hi - lo)))
    return k * k * (3 - 2 * k)


for fix in spec.get("reassign", []):
    target = base.vertex_groups[fix["to"]]
    lo, hi = Vector(fix["min"]), Vector(fix["max"])
    moved = sum(1 for v in base.data.vertices if all(lo[i] <= v.co[i] <= hi[i] for i in range(3)) and move(v, fix["from"], target, fix.get("amount", 1.0)))
    print("reassign", fix["to"], moved)

for fix in spec.get("capsules", []):
    for side in ("left", "right"):
        bone = arm_data.bones[side + fix["bone"]]
        a, b = bone.head_local, bone.tail_local
        axis = b - a
        reach = fix.get("extend", 0.0)
        target = base.vertex_groups[bone.name]
        moved = 0
        for v in base.data.vertices:
            t = (v.co - a).dot(axis) / axis.length_squared
            if t < fix["ramp"][0] or t > 1 + reach:
                continue
            if (v.co - (a + axis * min(1.0, t))).length > fix["radius"]:
                continue
            if move(v, fix["from"], target, smoothstep(fix["ramp"][0], fix["ramp"][1], t)):
                moved += 1
        print("capsule", bone.name, moved)

body = base
body.name = "Body"
body.parent = armature

bpy.ops.object.select_all(action="DESELECT")
body.select_set(True)
armature.select_set(True)
bpy.context.view_layer.objects.active = armature
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, use_selection=True, export_skins=True, export_animations=False)
print("exported", out, len(body.data.polygons))


def pose(rotations):
    for pb in armature.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = Quaternion()
    for name, (x, y, z) in rotations.items():
        pb = armature.pose.bones[name]
        b = pb.bone.matrix_local.to_quaternion()
        world = Quaternion((0, 0, 1), z) @ Quaternion((0, 1, 0), y) @ Quaternion((1, 0, 0), x)
        pb.rotation_quaternion = b.inverted() @ world @ b
    bpy.context.view_layer.update()


if preview:
    a = spec.get("apose", 0.9)
    poses = {
        "rest": {},
        "tpose": {"leftUpperArm": (0, -a, 0), "rightUpperArm": (0, a, 0)},
        "walk": {
            "leftUpperLeg": (-0.5, 0, 0),
            "leftLowerLeg": (0.35, 0, 0),
            "rightUpperLeg": (0.45, 0, 0),
            "rightLowerLeg": (0.7, 0, 0),
            "leftUpperArm": (0.45, 0, 0),
            "rightUpperArm": (-0.45, 0, 0),
            "leftLowerArm": (-0.3, 0, 0),
            "rightLowerArm": (-0.3, 0, 0),
            "head": (0, 0, 0.35),
            "chest": (0, 0, -0.08),
        },
    }
    for label, rot in poses.items():
        pose(rot)
        render_views(f"{preview}-{label}", {k: v for k, v in (("front", (0, -4, 0.6)), ("side", (-4, 0, 0.6)), ("three", (2.6, -3.0, 0.6)))})
    pose({})
    with open(f"{preview}-joints.json", "w") as f:
        json.dump({b.name: [list(b.head_local), list(b.tail_local)] for b in arm_data.bones}, f)
