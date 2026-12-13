import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

OUT = sys.argv[sys.argv.index("--") + 1]


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, rough=0.7):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    r, g, b = (int(color[i : i + 2], 16) / 255 for i in (1, 3, 5))
    bsdf.inputs["Base Color"].default_value = (r**2.2, g**2.2, b**2.2, 1)
    bsdf.inputs["Roughness"].default_value = rough
    return m


def finish(obj, mat, subdiv=1, smooth=True):
    obj.data.materials.append(mat)
    if subdiv:
        mod = obj.modifiers.new("sub", "SUBSURF")
        mod.levels = subdiv
        mod.render_levels = subdiv
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    return obj


def mesh(name, build):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    build(bm)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    return obj


def lathe(name, profile, segments=32):
    def build(bm):
        rings = []
        for i in range(segments):
            a = 2 * math.pi * i / segments
            rings.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for r, z in profile])
        for i in range(segments):
            a, b = rings[i], rings[(i + 1) % segments]
            for k in range(len(profile) - 1):
                bm.faces.new((a[k], b[k], b[k + 1], a[k + 1]))

    return mesh(name, build)


def torus(name, major, minor, segments=32, sides=10, arc=1.0):
    def build(bm):
        count = segments if arc >= 1 else segments + 1
        rings = []
        for i in range(count):
            a = 2 * math.pi * arc * i / segments
            c = Vector((math.cos(a), math.sin(a), 0))
            rings.append([bm.verts.new(c * (major + minor * math.cos(2 * math.pi * j / sides)) + Vector((0, 0, minor * math.sin(2 * math.pi * j / sides)))) for j in range(sides)])
        for i in range(count - (0 if arc >= 1 else 1)):
            a, b = rings[i], rings[(i + 1) % count]
            for j in range(sides):
                bm.faces.new((a[j], b[j], b[(j + 1) % sides], a[(j + 1) % sides]))

    return mesh(name, build)


def blob(name, radius, scale=(1, 1, 1), at=(0, 0, 0)):
    def build(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=radius)

    obj = mesh(name, build)
    obj.scale = scale
    obj.location = at
    return obj


def export(name, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    for o in objects:
        bpy.context.view_layer.objects.active = o
        for mod in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
        o.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    path = os.path.join(OUT, f"{name}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_yup=True, use_selection=True, export_apply=True)
    tris = sum(len(p.vertices) - 2 for p in objects[0].data.polygons)
    print("exported", path, tris)


def caping():
    reset()
    straw = material("caping", "#d8b66e")
    band = material("caping-tali", "#8a5a2b")
    profile = [(0.0, 0.2), (0.06, 0.17), (0.16, 0.11), (0.28, 0.05), (0.38, 0.01), (0.4, 0.0), (0.38, -0.005), (0.28, 0.035), (0.16, 0.095), (0.06, 0.15), (0.0, 0.18)]
    hat = finish(lathe("caping", profile, 40), straw, 1)
    rings = [finish(torus(f"anyaman{i}", r, 0.006, 48, 6), band, 0) for i, r in enumerate((0.17, 0.3))]
    rings[0].location.z = 0.105
    rings[1].location.z = 0.045
    tip = finish(blob("pucuk", 0.025, at=(0, 0, 0.2)), band, 0)
    export("caping", [hat, *rings, tip])


def straw_hat():
    reset()
    straw = material("topi-jerami", "#e6cd8f")
    ribbon = material("pita", "#c8452f", 0.6)
    profile = [(0.0, 0.17), (0.12, 0.165), (0.19, 0.13), (0.215, 0.06), (0.22, 0.0), (0.3, -0.01), (0.37, -0.035), (0.38, -0.045), (0.36, -0.045), (0.29, -0.022), (0.21, -0.012), (0.2, 0.06), (0.18, 0.12), (0.11, 0.15), (0.0, 0.155)]
    hat = finish(lathe("topi-jerami", profile, 40), straw, 1)
    band = finish(lathe("pita", [(0.222, 0.0), (0.225, 0.02), (0.222, 0.045), (0.214, 0.045), (0.214, 0.0)], 40), ribbon, 0)
    export("topi-jerami", [hat, band])


def cap():
    reset()
    cloth = material("topi-pet", "#3f6fa8", 0.8)
    accent = material("topi-pet-kancing", "#f1ead8", 0.6)
    profile = [(0.0, 0.12), (0.08, 0.115), (0.16, 0.085), (0.21, 0.04), (0.225, 0.0), (0.215, 0.0), (0.2, 0.035), (0.15, 0.075), (0.075, 0.105), (0.0, 0.11)]
    crown = finish(lathe("topi-pet", profile, 36), cloth, 1)

    def visor(bm):
        n = 14
        outer, inner = [], []
        for i in range(n + 1):
            a = math.pi * (1.1 + 0.8 * i / n)
            outer.append(bm.verts.new((0.4 * math.cos(a) * 0.7, 0.4 * math.sin(a), -0.012 + 0.012 * math.sin(math.pi * i / n))))
            inner.append(bm.verts.new((0.2 * math.cos(a), 0.2 * math.sin(a), 0.0)))
        for i in range(n):
            bm.faces.new((inner[i], inner[i + 1], outer[i + 1], outer[i]))
        geom = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces))
        bmesh.ops.translate(bm, vec=(0, 0, -0.012), verts=[v for v in geom["geom"] if isinstance(v, bmesh.types.BMVert)])

    brim = finish(mesh("visor", visor), cloth, 0)
    button = finish(blob("kancing", 0.022, (1, 1, 0.5), (0, 0, 0.12)), accent, 0)
    export("topi-pet", [crown, brim, button])


def glasses():
    reset()
    frame = material("kacamata", "#2a2422", 0.4)
    objs = []
    for s in (-1, 1):
        rim = finish(torus(f"lensa{s}", 0.05, 0.007, 32, 8), frame, 0)
        rim.rotation_euler = (math.pi / 2, 0, 0)
        rim.location = (0.065 * s, 0, 0)
        objs.append(rim)
        arm = finish(blob(f"gagang{s}", 0.008, (1, 16, 1), (0.115 * s, 0.13, 0.0)), frame, 0)
        objs.append(arm)
    bridge = finish(torus("jembatan", 0.018, 0.006, 16, 6, 0.5), frame, 0)
    bridge.rotation_euler = (math.pi / 2, 0, 0)
    bridge.location = (0, 0, 0.012)
    objs.append(bridge)
    export("kacamata", objs)


def headband():
    reset()
    cloth = material("bando", "#e07a96", 0.6)
    band = finish(torus("bando", 0.235, 0.016, 40, 8, 0.5), cloth, 1)
    band.rotation_euler = (math.pi / 2, 0, 0)
    band.scale = (1, 0.85, 1.25)
    export("bando", [band])


def flower_clip():
    reset()
    petal = material("bunga", "#fbf4f0", 0.6)
    core = material("bunga-putik", "#f0b43a", 0.6)
    objs = []
    for i in range(5):
        a = 2 * math.pi * i / 5
        p = finish(blob(f"kelopak{i}", 0.032, (1.25, 0.7, 0.35), (0.035 * math.cos(a), 0.035 * math.sin(a), 0)), petal, 0)
        p.rotation_euler = (0, 0, a)
        objs.append(p)
    objs.append(finish(blob("putik", 0.022, (1, 1, 0.7), (0, 0, 0.01)), core, 0))
    export("jepit-bunga", objs)


os.makedirs(OUT, exist_ok=True)
for build in (caping, straw_hat, cap, glasses, headband, flower_clip):
    build()
