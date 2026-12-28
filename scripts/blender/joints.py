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
k = height / 1.11

TEMPLATE = {
    "hips": 0.36,
    "spine": 0.43,
    "chest": 0.51,
    "neck": 0.643,
    "head": 0.683,
    "leg": 0.34,
    "knee": 0.205,
    "ankle": 0.12,
    "shoulder": 0.525,
}

bpy.ops.wm.read_factory_settings(use_empty=True)
obj = import_normalized(source, height)
pts = [v.co.copy() for v in obj.data.vertices]


def band(z0, z1, xmax=9.0):
    return [p for p in pts if z0 * k <= p.z < z1 * k and abs(p.x) <= xmax * k]


def width(z0, z1, xmax):
    b = band(z0, z1, xmax)
    return (max(p.x for p in b) - min(p.x for p in b)) if b else 0.0


torso = band(0.4, 0.55, 0.06)
body_y = statistics.median(p.y for p in torso)
front = min(p.y for p in torso)
back = max(p.y for p in torso)
thighs = [p for p in band(0.2, 0.3) if p.x > 0.02 * k]
centre_y = (min(p.y for p in thighs) + max(p.y for p in thighs)) / 2

feet = [p for p in pts if p.z < 0.05 * k and p.x > 0]
leg_x = statistics.median(p.x for p in feet) - 0.01 * k
toe_y = min(p.y for p in feet)
heel_y = max(p.y for p in feet)
foot_y = heel_y - (heel_y - toe_y) * 0.3

neck_z = TEMPLATE["neck"]

right = max(pts, key=lambda p: p.x)
tip = Vector((right.x - 0.01 * k, right.y, right.z))
chest_half = statistics.quantiles([abs(p.x) for p in band(0.47, 0.5, 0.2)], n=20)[16]
shoulder = Vector((min(chest_half, 0.13 * k) - 0.02 * k, centre_y - 0.005 * k, TEMPLATE["shoulder"] * k))
wrist = shoulder.lerp(tip, 0.8)
elbow = shoulder.lerp(wrist, 0.52)


def at(name):
    return TEMPLATE[name] * k


joints = {
    "hips": [0, centre_y, at("hips")],
    "spine": [0, centre_y, at("spine")],
    "chest": [0, centre_y, at("chest")],
    "neck": [0, centre_y + 0.01 * k, neck_z * k],
    "head": [0, centre_y + 0.015 * k, (neck_z + 0.04) * k],
    "headTop": [0, centre_y + 0.015 * k, height],
    "leftUpperLeg": [leg_x - 0.035 * k, centre_y + 0.01 * k, at("leg")],
    "leftLowerLeg": [leg_x - 0.015 * k, centre_y + 0.01 * k, at("knee")],
    "leftFoot": [leg_x, foot_y, at("ankle")],
    "leftToes": [leg_x, toe_y + 0.01 * k, 0.03 * k],
    "leftUpperArm": list(shoulder),
    "leftLowerArm": list(elbow),
    "leftHand": list(wrist),
    "leftHandTip": list(tip),
}
joints = {n: [round(float(c), 4) for c in v] for n, v in joints.items()}
json.dump({"neck": neck_z, "front": front, "back": back, "joints": joints}, open(out, "w"), indent=2)
print("joints", out)
