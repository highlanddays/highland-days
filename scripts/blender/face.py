import collections
import json
import os
import statistics
import sys

import bpy
from mathutils import Vector

sys.path.append(os.path.dirname(__file__))
from studio import import_normalized

argv = sys.argv[sys.argv.index("--") + 1 :]
source, out = argv[0], argv[1]
height = float(argv[2]) if len(argv) > 2 else 1.11
preview = argv[3] if len(argv) > 3 else None

SIZE = 600
SPAN = 0.6
LOW = 0.55 * height
DARK = 0.26
DROP = 0.55
LIPS = (0.175, 0.084)
REACH = 0.07
WIDEN = 1.1
LID = (0.87, 0.74)
RAISE = 0.1
CAP = 0.32
ERODE = 2
SPACING = (0.09, 0.22)
SHADE = 0.6
MOUTH = (0.35, 0.85)
FLAT = 0.6
KEEP = 0.35
TUCK = 0.45
BINS = 24

bpy.ops.wm.read_factory_settings(use_empty=True)
obj = import_normalized(source, height)
for mat in obj.data.materials:
    if not mat or not mat.use_nodes:
        continue
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
    output = next((n for n in nodes if n.type == "OUTPUT_MATERIAL"), None)
    if not bsdf or not output:
        continue
    emit = nodes.new("ShaderNodeEmission")
    base = bsdf.inputs["Base Color"]
    if base.is_linked:
        links.new(base.links[0].from_socket, emit.inputs["Color"])
    else:
        emit.inputs["Color"].default_value = base.default_value
    links.new(emit.outputs["Emission"], output.inputs["Surface"])

scene = bpy.context.scene
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
scene.collection.objects.link(cam)
scene.camera = cam
cam.data.type = "ORTHO"
cam.data.ortho_scale = SPAN
centre_z = LOW + SPAN / 2
cam.location = (0, -4, centre_z)
cam.rotation_euler = (Vector((0, 0, centre_z)) - Vector(cam.location)).to_track_quat("-Z", "Y").to_euler()
scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = SIZE
scene.render.resolution_y = SIZE
scene.render.film_transparent = True
scene.view_settings.view_transform = "Standard"
world = bpy.data.worlds.new("w")
scene.world = world
path = (preview or out) + "-front.png"
scene.render.filepath = path
bpy.ops.render.render(write_still=True)
image = bpy.data.images.load(path)
px = list(image.pixels)


def pixel(i, j):
    k = (j * SIZE + i) * 4
    return px[k : k + 4]


def to_world(i, j):
    return ((i + 0.5) / SIZE - 0.5) * SPAN, LOW + (j + 0.5) / SIZE * SPAN


def luma(c):
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


dark = [[False] * SIZE for _ in range(SIZE)]
for j in range(SIZE):
    for i in range(SIZE):
        c = pixel(i, j)
        dark[j][i] = c[3] > 0.5 and luma(c) < DARK


def erode(mask, radius):
    rows = [[all(mask[j][max(0, i - radius) : i + radius + 1]) for i in range(SIZE)] for j in range(SIZE)]
    return [[all(rows[y][i] for y in range(max(0, j - radius), min(SIZE, j + radius + 1))) for i in range(SIZE)] for j in range(SIZE)]


def components(mask, grow=0):
    seen = [[False] * SIZE for _ in range(SIZE)]
    found = []
    for j in range(SIZE):
        for i in range(SIZE):
            if not mask[j][i] or seen[j][i]:
                continue
            stack, cells = [(i, j)], []
            seen[j][i] = True
            while stack:
                a, b = stack.pop()
                cells.append((a, b))
                for da, db in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    x, y = a + da, b + db
                    if 0 <= x < SIZE and 0 <= y < SIZE and mask[y][x] and not seen[y][x]:
                        seen[y][x] = True
                        stack.append((x, y))
            if len(cells) < 12:
                continue
            xs = [c[0] for c in cells]
            ys = [c[1] for c in cells]
            cx, cz = to_world(sum(xs) / len(xs), sum(ys) / len(ys))
            w = (max(xs) - min(xs) + 1 + 2 * grow) / SIZE * SPAN
            h = (max(ys) - min(ys) + 1 + 2 * grow) / SIZE * SPAN
            found.append({"x": cx, "z": cz, "w": w, "h": h, "n": len(cells), "touch": min(ys) == 0 or max(ys) == SIZE - 1})
    return found


blobs = components(erode(dark, ERODE), ERODE)
best = None
for a in blobs:
    for b in blobs:
        if a["x"] >= -0.01 or b["x"] <= 0.01 or a["touch"] or b["touch"]:
            continue
        gap = b["x"] - a["x"]
        if not SPACING[0] <= gap <= SPACING[1] or abs(a["z"] - b["z"]) > 0.02:
            continue
        if abs(a["w"] - b["w"]) > 0.35 * max(a["w"], b["w"]) or abs(a["n"] - b["n"]) > 0.45 * max(a["n"], b["n"]):
            continue
        if min(a["h"] / a["w"], b["h"] / b["w"]) < 0.55 or max(a["w"], b["w"]) > 0.12:
            continue
        score = a["n"] + b["n"] - abs(a["x"] + b["x"]) * 4000
        if best is None or score > best[0]:
            best = (score, a, b)
if best is None:
    raise SystemExit("mata tidak ditemukan")
_, left, right = best
spacing = right["x"] - left["x"]
eye_z = (left["z"] + right["z"]) / 2
mouth_x = (left["x"] + right["x"]) / 2


def surface(x, z):
    hit, loc, _, _ = obj.ray_cast(Vector((x, -2, z)), Vector((0, 1, 0)))
    return loc.y if hit else None


eye_y = statistics.median(y for y in (surface(left["x"], eye_z), surface(right["x"], eye_z)) if y is not None)
cheeks = []
for j in range(SIZE):
    for i in range(SIZE):
        x, z = to_world(i, j)
        if abs(abs(x - mouth_x) - spacing * 0.5) < spacing * 0.08 and eye_z - spacing * 0.6 < z < eye_z - spacing * 0.32:
            c = pixel(i, j)
            if c[3] > 0.5 and not dark[j][i]:
                cheeks.append(c)
if not cheeks:
    raise SystemExit("kulit tidak ditemukan")
skin_luma = statistics.median(luma(c) for c in cheeks)
shade = [[pixel(i, j)[3] > 0.5 and luma(pixel(i, j)) < skin_luma * SHADE for i in range(SIZE)] for j in range(SIZE)]
expect = eye_z - DROP * spacing
mouths = [
    m
    for m in components(shade)
    if abs(m["x"] - mouth_x) < 0.12 * spacing
    and eye_z - MOUTH[1] * spacing < m["z"] < eye_z - MOUTH[0] * spacing
    and 0.14 * spacing < m["w"] < 0.9 * spacing
    and m["h"] < FLAT * m["w"]
]
mouth = min(mouths, key=lambda m: m["z"], default=None)


def is_dark(x, z):
    i = int((x / SPAN + 0.5) * SIZE)
    j = int((z - LOW) / SPAN * SIZE)
    return 0 <= i < SIZE and 0 <= j < SIZE and dark[j][i]


def dark_share(m):
    hits = [is_dark(m["x"] + m["w"] * (k / 20 - 0.5) * 0.8, m["z"] + m["h"] * (q / 4 - 0.5) * 0.6) for k in range(21) for q in range(5)]
    return sum(hits) / len(hits)


mustache = mouth is not None and dark_share(mouth) > 0.4
mouth_z = (mouth["z"] - mouth["h"] * TUCK if mustache else mouth["z"]) if mouth else expect


bridge = []
for j in range(SIZE):
    for i in range(SIZE):
        x, z = to_world(i, j)
        if abs(x - mouth_x) < spacing * 0.12 and abs(z - eye_z) < spacing * 0.12 and pixel(i, j)[3] > 0.5 and not dark[j][i]:
            bridge.append(pixel(i, j))
bins = collections.Counter(tuple(int(c[k] * BINS) for k in range(3)) for c in cheeks + bridge)
common = bins.most_common(1)[0][0]
bare = [c for c in cheeks + bridge if tuple(int(c[k] * BINS) for k in range(3)) == common]
skin = "#" + "".join(f"{round(max(0.0, min(1.0, statistics.median(c[k] for c in bare))) * 255):02x}" for k in range(3))
r = lambda v: round(float(v), 4)
lift = RAISE * max(left["h"], right["h"])
face = {
    "eyes": [r(mouth_x + (left["x"] - mouth_x) * WIDEN), r(left["z"] + lift), r(mouth_x + (right["x"] - mouth_x) * WIDEN), r(right["z"] + lift)],
    "eye": [r(min(max(left["w"], right["w"]) * LID[0], spacing * CAP)), r(min(max(left["h"], right["h"]) * LID[1], spacing * CAP))],
    "mouth": [r(mouth_x), r(mouth_z)],
    "lips": [r(spacing * LIPS[0]), r(spacing * LIPS[1])],
    "front": r(eye_y + REACH),
    **({"keep": KEEP} if mustache else {}),
    "skin": skin,
}
json.dump(face, open(out, "w"), indent=2)
print("face", json.dumps(face))

if preview:
    import math

    def mark(x, z, rx, rz, color):
        for t in range(720):
            a = t / 720 * 2 * math.pi
            i = int(((x + math.cos(a) * rx) / SPAN + 0.5) * SIZE)
            j = int(((z + math.sin(a) * rz) - LOW) / SPAN * SIZE)
            if 0 <= i < SIZE and 0 <= j < SIZE:
                k = (j * SIZE + i) * 4
                px[k : k + 4] = color

    for c in ((face["eyes"][0], face["eyes"][1]), (face["eyes"][2], face["eyes"][3])):
        mark(c[0], c[1], face["eye"][0], face["eye"][1], [1, 0, 0, 1])
    mark(face["mouth"][0], face["mouth"][1], face["lips"][0], face["lips"][1], [0, 1, 0, 1])
    image.pixels = px
    image.filepath_raw = preview + "-marks.png"
    image.file_format = "PNG"
    image.save()
