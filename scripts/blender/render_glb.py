import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.append(os.path.dirname(__file__))
from studio import render_views  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1 :]
source, prefix = argv[0], argv[1]
height = float(argv[2]) if len(argv) > 2 else 1.11
yaw = float(argv[3]) if len(argv) > 3 else 0.0

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
root = bpy.data.objects.new("root", None)
bpy.context.scene.collection.objects.link(root)
for o in bpy.context.scene.objects:
    if o.parent is None and o is not root:
        o.parent = root
root.rotation_euler = (0, 0, math.radians(yaw))
bpy.context.view_layer.update()
corners = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
lo = Vector([min(c[i] for c in corners) for i in range(3)])
hi = Vector([max(c[i] for c in corners) for i in range(3)])
k = height / (hi.z - lo.z)
root.scale = (k, k, k)
root.location = (-(lo.x + hi.x) / 2 * k, -(lo.y + hi.y) / 2 * k, -lo.z * k)
bpy.context.view_layer.update()
print("bounds", tuple(round(v, 3) for v in lo), tuple(round(v, 3) for v in hi), "faces", sum(len(o.data.polygons) for o in meshes))
render_views(prefix)
