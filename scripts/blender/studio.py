import math

import bpy
from mathutils import Vector

VIEWS = {"front": (0, -4, 0.6), "side": (-4, 0, 0.6), "back": (0, 4, 0.6), "three": (2.6, -3.0, 0.6)}


def srgb(hex_color):
    h = hex_color.lstrip("#")

    def lin(i):
        c = int(h[i : i + 2], 16) / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (lin(0), lin(2), lin(4))


def render_views(prefix, views=None):
    scene = bpy.context.scene
    rig = bpy.data.objects.new("rig", None)
    scene.collection.objects.link(rig)
    for loc, energy, size, color in (
        ((-1.6, -2.6, 2.4), 95, 2.4, "#fff4e6"),
        ((2.2, -1.8, 1.0), 30, 2.5, "#eef2ff"),
        ((0.6, 2.6, 2.2), 55, 1.5, "#ffffff"),
    ):
        light = bpy.data.objects.new("light", bpy.data.lights.new("light", "AREA"))
        scene.collection.objects.link(light)
        light.data.energy = energy
        light.data.size = size
        light.data.color = srgb(color)
        light.location = loc
        light.rotation_euler = (Vector((0, 0, 0.55)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        light.parent = rig
    bpy.ops.mesh.primitive_plane_add(size=12)
    floor = bpy.context.view_layer.objects.active
    mat = bpy.data.materials.new("floor")
    mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*srgb("#c9ccd1"), 1)
    mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1.0
    floor.data.materials.append(mat)
    scene.eevee.use_raytracing = True
    scene.eevee.use_shadows = True
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes["Background"]
    bg.inputs["Color"].default_value = (*srgb("#ddd6cc"), 1)
    bg.inputs["Strength"].default_value = 0.55
    shown = nt.nodes.new("ShaderNodeBackground")
    shown.inputs["Color"].default_value = (*srgb("#c9ccd1"), 1)
    path = nt.nodes.new("ShaderNodeLightPath")
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(path.outputs["Is Camera Ray"], mix.inputs["Fac"])
    nt.links.new(bg.outputs["Background"], mix.inputs[1])
    nt.links.new(shown.outputs["Background"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], nt.nodes["World Output"].inputs["Surface"])
    scene.world = world
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 1.45
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 560
    scene.render.resolution_y = 1000
    scene.view_settings.view_transform = "Standard"
    for name, pos in (views or VIEWS).items():
        cam.location = pos
        rig.rotation_euler = (0, 0, math.atan2(pos[0], -pos[1]))
        cam.rotation_euler = (Vector((0, 0, 0.6)) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = f"{prefix}-{name}.png"
        bpy.ops.render.render(write_still=True)
    for obj in (floor, cam, rig, *[c for c in rig.children]):
        bpy.data.objects.remove(obj)


def import_normalized(path, height, fit=(1.0, 1.0)):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    added = [o for o in bpy.context.scene.objects if o not in before]
    extra = [o.name for o in added if o.type != "MESH"]
    meshes = [o for o in added if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for name in extra:
        if name in bpy.data.objects:
            bpy.data.objects.remove(bpy.data.objects[name])
    corners = [Vector(c) for c in obj.bound_box]
    lo = Vector([min(c[i] for c in corners) for i in range(3)])
    hi = Vector([max(c[i] for c in corners) for i in range(3)])
    k = height / (hi.z - lo.z)
    obj.scale = (k * fit[0], k * fit[1], k)
    obj.location = (-(lo.x + hi.x) / 2 * k * fit[0], -(lo.y + hi.y) / 2 * k * fit[1], -lo.z * k)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return obj
