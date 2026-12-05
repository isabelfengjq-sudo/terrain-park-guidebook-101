"""Builds the feature-page scene: looking down a terrain park from its top.

A groomed run drops away between pines, with a line of table-top jumps and
red rails and boxes, and mountains across the valley. The two features you
can pick, a flat box and a tube, are rendered as separate cut-outs.

    python park_scene.py sky   --res 2560
    python park_scene.py plate --res 2560 --samples 96
    python park_scene.py box   --res 1600 --samples 128   (also box-glow, tube, tube-glow)
"""
import argparse
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
import lodge_scene as L  # noqa: E402
from kit import MAT, N, SNOW, blob, collection, finish, grid_mesh, make_materials, math_, mesh_from, mixc, new_mat, noise, principled, ramp, simple, tube  # noqa: E402
from noise import Noise, smoothstep  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out", "park")
N1, N2, N3 = Noise(5), Noise(6), Noise(7)

CAM_H = 8.0  # on the start deck at the top of the park
PITCH = -12.0
SUN_DIR = Vector((0.88, 0.47, 0.0)).normalized()
SUN_ELEV = 34.0
RED = (0.42, 0.028, 0.02)  # retro red, linear

PEAKS = [
    (-2400, 4300, 560, 1500, 1000),
    (-700, 5200, 520, 1500, 1100),
    (1300, 4600, 620, 1400, 1000),
    (3100, 5400, 660, 1700, 1300),
    (-4600, 5000, 560, 1900, 1400),
    (300, 8500, 600, 2600, 1500),
]

# fall line profile: (distance down the run, height)
PROFILE_Y = [-200, 0, 260, 600, 1100, 1700, 2300]
PROFILE_Z = [40, 0, -54, -104, -150, -170, -166]

JUMPS = [(0.0, 50.0), (0.5, 92.0), (-0.5, 136.0)]
# decorative features: kind, x, start y, length, height of top above snow
DECOR = [
    ("box", -9.5, 27.0, 7.0, 0.5),
    ("rail", 9.5, 30.0, 8.0, 0.65),
    ("rail", -11.0, 40.0, 9.0, 0.7),
    ("box", 11.5, 48.0, 9.0, 0.55),
    ("aframe", -10.0, 74.0, 10.0, 0.8),
    ("kink", 10.5, 88.0, 12.0, 0.75),
    ("box", -11.0, 112.0, 8.0, 0.55),
    ("rail", 11.0, 126.0, 9.0, 0.7),
]
# the two you can pick: kind, x, start y, length, height
PICK = {"box": (-2.6, 15.0, 5.2, 0.6), "tube": (2.6, 15.0, 5.2, 0.62)}
PICK_CAM = (2.6, 3.6, 2.7)  # metres back from the start, to the side, up


def fall(y):
    z = np.zeros_like(np.asarray(y, dtype=np.float64))
    for k in (-24, -12, 0, 12, 24):
        z = z + np.interp(np.asarray(y) + k, PROFILE_Y, PROFILE_Z)
    return z / 5


def jump_shape(x, y):
    h = np.zeros_like(x)
    for xj, yj in JUMPS:
        t = y - yj
        p = np.where(t < -9, 0.0, 0.0)
        p = np.where((t >= -9) & (t < 0), 2.3 * (np.clip(t + 9, 0, 9) / 9) ** 1.7, p)
        p = np.where((t >= 0) & (t < 11), 2.3 - 0.25 * smoothstep(0, 1.5, t), p)
        p = np.where(t >= 11, 2.05 * (1 - smoothstep(11, 26, t)), p)
        w = 1 - smoothstep(3.4, 5.4, np.abs(x - xj))
        h = h + p * w
    return h


def takeoffs(x, y):
    """Snow ramps up to each decorative feature, and a soft pad after it."""
    h = np.zeros_like(x)
    for kind, xf, ys, ln, top in DECOR:
        lat = 1 - smoothstep(0.45, 1.15, np.abs(x - xf))
        up = (top - 0.05) * smoothstep(ys - 4.0, ys + 0.1, y) ** 1.4 * (1 - smoothstep(ys + 0.1, ys + 0.7, y))
        h = h + up * lat
    return h


def height(x, y):
    x = np.asarray(x, dtype=np.float64)
    y = np.asarray(y, dtype=np.float64)
    ax = np.abs(x)
    z = fall(y)
    z = z + 5 * smoothstep(22, 80, ax) * smoothstep(-40, 20, y) + 0.08 * np.maximum(ax - 60, 0) * smoothstep(-40, 60, y)
    z = z + 0.12 * N1.fbm(x / 6, y / 6, 3) + 1.4 * N2.fbm(x / 60, y / 60, 3) * smoothstep(18, 60, ax)
    z = z + (6 * N3.fbm(x / 200, y / 200, 3)) * smoothstep(150, 400, y)
    z = z + jump_shape(x, y) + takeoffs(x, y)
    z = z + L.mountains(x, y, PEAKS) * smoothstep(1500, 2600, y)
    return z


# ------------------------------------------------------------------ materials

def groomed_material():
    """Corduroy left by the groomer, fading out with distance."""
    m, nt = new_mat("groomed")
    geo = N(nt, "ShaderNodeNewGeometry")
    pos = geo.outputs["Position"]
    xyz = N(nt, "ShaderNodeSeparateXYZ", {"Vector": pos})
    x = xyz.outputs["X"]
    cam = N(nt, "ShaderNodeCameraData").outputs["View Distance"]
    near = math_(nt, "SUBTRACT", 1.0, ramp(nt, cam, 6.0, 26.0))
    cord = math_(nt, "SINE", math_(nt, "MULTIPLY", x, 2 * math.pi / 0.032))
    lane = math_(nt, "SUBTRACT", 1.0, ramp(nt, math_(nt, "ABSOLUTE", math_(nt, "SUBTRACT", math_(nt, "FRACT", math_(nt, "DIVIDE", x, 4.6)), 0.5)), 0.44, 0.5))
    hgt = math_(nt, "ADD", math_(nt, "MULTIPLY", math_(nt, "MULTIPLY", cord, near), 0.25), math_(nt, "MULTIPLY", lane, 0.6))
    hgt = math_(nt, "ADD", hgt, math_(nt, "MULTIPLY", noise(nt, pos, 1.2, 4, 0.5), 0.5))
    bump = N(nt, "ShaderNodeBump", {"Height": hgt, "Distance": 0.012, "Strength": 0.55})
    col = mixc(nt, noise(nt, pos, 0.08, 2), SNOW, (0.83, 0.86, 0.91))
    b = principled(nt, col, 0.55, **{"Specular IOR Level": 0.35})
    nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    finish(nt, b.outputs[0])

    # retro red paint, scuffed to bare steel where boards and skis slide
    m, nt = new_mat("park_red")
    geo = N(nt, "ShaderNodeNewGeometry")
    nz = N(nt, "ShaderNodeSeparateXYZ", {"Vector": geo.outputs["Normal"]}).outputs["Z"]
    tc = N(nt, "ShaderNodeTexCoord").outputs["Object"]
    streak_v = N(nt, "ShaderNodeVectorMath", {0: tc, 1: (30.0, 1.5, 30.0)}, operation="MULTIPLY").outputs[0]
    scuff = math_(nt, "MULTIPLY", ramp(nt, nz, 0.8, 0.97), ramp(nt, noise(nt, streak_v, 1.0, 6, 0.65), 0.42, 0.6))
    red = mixc(nt, noise(nt, tc, 6.0, 3), RED, (0.36, 0.022, 0.018))
    col = mixc(nt, scuff, red, (0.42, 0.41, 0.4))
    rough = math_(nt, "ADD", 0.36, math_(nt, "MULTIPLY", scuff, -0.12))
    metal = math_(nt, "MULTIPLY", scuff, 0.9)
    b = principled(nt, col, 0.36, **{"Coat Weight": 0.25})
    nt.links.new(rough, b.inputs["Roughness"])
    nt.links.new(metal, b.inputs["Metallic"])
    finish(nt, b.outputs[0])

    # slick plastic top of a box, worn grey along the middle
    m, nt = new_mat("hdpe")
    tc = N(nt, "ShaderNodeTexCoord").outputs["Object"]
    streak_v = N(nt, "ShaderNodeVectorMath", {0: tc, 1: (40.0, 1.0, 40.0)}, operation="MULTIPLY").outputs[0]
    col = mixc(nt, ramp(nt, noise(nt, streak_v, 1.0, 6, 0.6), 0.4, 0.65), (0.78, 0.78, 0.75), (0.5, 0.5, 0.49))
    b = principled(nt, col, 0.3)
    finish(nt, b.outputs[0])

    simple("coping", (0.5, 0.5, 0.52), 0.28, **{"Metallic": 1.0})
    simple("rope", (0.75, 0.25, 0.04), 0.7)
    simple("bamboo", (0.55, 0.42, 0.2), 0.6)


# ------------------------------------------------------------------- features

def frame_on_slope(xf, ys, ln):
    """Origin at the feature's start on the snow; z along the fall line."""
    y0, y1 = ys, ys + ln
    z0 = float(fall(y0))
    z1 = float(fall(y1))
    along = np.array([0.0, y1 - y0, z1 - z0])
    along /= np.linalg.norm(along)
    up = np.array([0.0, -along[2], along[1]])
    return np.array([xf, y0, z0]), along, up


def place(o, along, up, pts):
    side = np.cross(along, up)
    p = np.asarray(pts, float).reshape(-1, 3)
    return o + p[:, :1] * side + p[:, 1:2] * along + p[:, 2:3] * up


def solid(coll, name, verts, faces, mat, smooth=False, bevel=0.0):
    me, _ = mesh_from(name, verts, faces, smooth=smooth)
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    if bevel:
        m = ob.modifiers.new("bevel", "BEVEL")
        m.width = bevel
        m.segments = 2
        m.limit_method = "ANGLE"
        me.shade_smooth()
    return ob


def slab(coll, name, o, along, up, x0, x1, s0, s1, z0, z1, mat, bevel=0.0, flare=0.0):
    """A box in feature space: x across, s along, z up; flare widens the base."""
    v = [(x0 - flare, s0, z0), (x1 + flare, s0, z0), (x1 + flare, s1, z0), (x0 - flare, s1, z0),
         (x0, s0, z1), (x1, s0, z1), (x1, s1, z1), (x0, s1, z1)]
    f = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
    return solid(coll, name, place(o, along, up, v), f, mat, bevel=bevel)


def flat_box(coll, xf, ys, ln, top, M):
    o, a, u = frame_on_slope(xf, ys, ln)
    hw = 0.3
    slab(coll, "box_skirt", o, a, u, -hw + 0.02, hw - 0.02, 0.0, ln, -0.35, top - 0.04, M["park_red"], bevel=0.01, flare=0.08)
    slab(coll, "box_top", o, a, u, -hw, hw, -0.02, ln + 0.02, top - 0.04, top, M["hdpe"], bevel=0.008)
    for sx in (-1, 1):
        slab(coll, "coping", o, a, u, sx * hw - 0.018, sx * hw + 0.018, -0.02, ln + 0.02, top - 0.07, top + 0.004, M["coping"], bevel=0.004)


def round_rail(coll, xf, ys, ln, top, M, r=0.25, legs=(0.82,), name="tube", kink=None):
    o, a, u = frame_on_slope(xf, ys, ln)
    zc = top - r
    pts = []
    n = 24
    for i in range(n + 1):
        s = ln * i / n
        z = zc
        if kink is not None:
            # level in the world first (so it rises off the slope), then down
            ks, rise = kink
            z = zc + rise * min(s, ks)
        pts.append(place(o, a, u, [(0, s, z)])[0])
    me = tube(name, pts, r, 28)
    me.materials.append(M["park_red"])
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    # end caps, a shade darker, and the legs
    for f in legs:
        s = ln * f
        p_top = place(o, a, u, [(0, s, zc - r * 0.6)])[0]
        p_bot = place(o, a, u, [(0, s, -0.4)])[0]
        me = tube("leg", [p_top, p_bot], r * 0.32, 12)
        me.materials.append(M["park_red"])
        coll.objects.link(bpy.data.objects.new("leg", me))
        foot = place(o, a, u, [(0, s, -0.02)])[0]
        me = tube("foot", [foot + u * 0.0, foot - u * 0.3], r * 0.9, 16)
        me.materials.append(M["park_red"])
        coll.objects.link(bpy.data.objects.new("foot", me))


def aframe_box(coll, xf, ys, ln, top, M):
    """Up, flat, down: an A-frame box like the ones in most parks."""
    o, a, u = frame_on_slope(xf, ys, ln)
    hw = 0.3
    prof = [(0.0, 0.25), (ln * 0.3, top), (ln * 0.7, top), (ln, 0.25)]
    for i in range(3):
        (s0, z0), (s1, z1) = prof[i], prof[i + 1]
        base = -0.35
        v = [(-hw - 0.06, s0, base), (hw + 0.06, s0, base), (hw + 0.06, s1, base), (-hw - 0.06, s1, base),
             (-hw, s0, z0 - 0.04), (hw, s0, z0 - 0.04), (hw, s1, z1 - 0.04), (-hw, s1, z1 - 0.04)]
        f = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
        solid(coll, "af_skirt", place(o, a, u, v), f, M["park_red"])
        vt = [(-hw, s0, z0 - 0.04), (hw, s0, z0 - 0.04), (hw, s1, z1 - 0.04), (-hw, s1, z1 - 0.04),
              (-hw, s0, z0), (hw, s0, z0), (hw, s1, z1), (-hw, s1, z1)]
        solid(coll, "af_top", place(o, a, u, vt), f, M["hdpe"])


def boundary(coll, M):
    """Bamboo poles and rope down both sides of the park."""
    for sx in (-1, 1):
        pts = []
        for k, y in enumerate(np.arange(8, 200, 7.0)):
            x = sx * (17.5 + 0.03 * y + 0.6 * math.sin(y / 17))
            z = float(height(x, y))
            me = tube("bamboo", [(x, y, z - 0.3), (x, y, z + 1.35)], 0.022, 6)
            me.materials.append(M["bamboo"])
            coll.objects.link(bpy.data.objects.new("bamboo", me))
            pts.append((x, y, z + 1.05))
        for i in range(len(pts) - 1):
            a, b = np.array(pts[i]), np.array(pts[i + 1])
            mid = (a + b) / 2 - np.array([0, 0, 0.18])
            me = tube("rope", [a, mid, b], 0.012, 5, cap=False)
            me.materials.append(M["rope"])
            coll.objects.link(bpy.data.objects.new("rope", me))


def decor(coll, M):
    for kind, xf, ys, ln, top in DECOR:
        if kind == "box":
            flat_box(coll, xf, ys, ln, top, M)
        elif kind == "rail":
            round_rail(coll, xf, ys, ln, top, M, r=0.06, legs=(0.15, 0.85), name="rail")
        elif kind == "kink":
            round_rail(coll, xf, ys, ln, top, M, r=0.06, legs=(0.15, 0.45, 0.85), name="kink", kink=(ln * 0.45, 0.17))
        elif kind == "aframe":
            aframe_box(coll, xf, ys, ln, top, M)


# ---------------------------------------------------------------------- trees

def trees(coll):
    variants = []
    for i in range(6):
        c = bpy.data.collections.new(f"spruce{i}")
        c.objects.link(L.spruce(f"spruce{i}", 300 + i, snowy=0.45 + 0.08 * i))
        variants.append(c)
    r = np.random.default_rng(21)

    def plant(x, y, h):
        e = bpy.data.objects.new("tree", None)
        e.instance_type = "COLLECTION"
        e.instance_collection = variants[int(r.integers(0, len(variants)))]
        e.location = (x, y, float(height(x, y)) - 0.3)
        wid = 0.85 + 0.35 * r.random()
        e.scale = (h * wid, h * wid, h)
        e.rotation_euler = (r.normal(0, 0.02), r.normal(0, 0.02), r.random() * math.tau)
        coll.objects.link(e)

    n = 0
    # the forest edges either side of the run
    for _ in range(26000):
        y = -10 + 700 * r.random() ** 1.4
        x = (r.random() * 2 - 1) * (0.75 * y + 40)
        edge = 24 + 4 * N1.fbm(np.array([y / 30]), np.array([0.3]), 2)[0] + 0.06 * y
        if abs(x) < edge:
            continue
        if N3.fbm(np.array([x / 90]), np.array([y / 90]), 3)[0] < -0.12:
            continue
        plant(x, y, 7 + 12 * r.random() ** 1.2)
        n += 1
    # a few lone pines on the run's margins, like the cluster in a park map
    for _ in range(12):
        y = 60 + 140 * r.random()
        x = (1 if r.random() < 0.5 else -1) * (19 + 0.05 * y + 4 * r.random())
        plant(x, y, 6 + 6 * r.random())
        n += 1
    # forest on the far side of the valley
    far = 70000
    ys = 900 + 2200 * r.random(far)
    xs = (r.random(far) * 2 - 1) * (0.72 * ys + 200)
    zs = height(xs, ys)
    patch = N3.fbm(xs / 300, ys / 300, 4) + 0.25 * N2.fbm(xs / 60, ys / 60, 2)
    line = -40 + 220 * N1.fbm(xs / 900, ys / 900, 3)
    for x, y, z, pt, tl in zip(xs, ys, zs, patch, line):
        if pt < -0.05 or z > tl:
            continue
        h = 9 + 12 * r.random()
        e = bpy.data.objects.new("tree", None)
        e.instance_type = "COLLECTION"
        e.instance_collection = variants[int(r.integers(0, len(variants)))]
        e.location = (x, y, z - 0.5)
        e.scale = (h, h, h)
        e.rotation_euler = (0, 0, r.random() * math.tau)
        coll.objects.link(e)
        n += 1
    print("trees", n)


# --------------------------------------------------------------------- ground

def build_ground(coll):
    patches = [
        ("ground_near", -6.0, 220.0, 820, 760, 0.8, 8.0, 2.0, "groomed"),
        ("ground_mid", 200.0, 1800.0, 520, 640, 0.8, 80.0, 1.5, "ground"),
        ("ground_far", 1600.0, 16000.0, 620, 1000, 0.8, 600.0, 1.5, "ground"),
    ]
    for name, y0, y1, ny, nx, k, pad, pw, mat in patches:
        X, Y = L.trapezoid_grid(y0, y1, ny, nx, k, pad, pw)
        Z = height(X, Y)
        if name != "ground_near":
            Z = Z - 0.08
        dzdx = np.gradient(Z, axis=1) / np.maximum(np.gradient(X, axis=1), 1e-6)
        dzdy = np.gradient(Z, axis=0) / np.maximum(np.gradient(Y, axis=0), 1e-6)
        slope = np.sqrt(dzdx**2 + dzdy**2)
        rock = smoothstep(0.85, 1.25, slope + 0.35 * N2.fbm(X / 260, Y / 260, 3)) * smoothstep(1500, 2500, Y)
        mask = np.stack([rock, np.zeros_like(rock), np.zeros_like(rock), np.ones_like(rock)], axis=-1)
        uv = np.stack([X, Y], axis=-1)
        obj = grid_mesh(name, X, Y, Z, mask=mask, uv=uv)
        obj.data.materials.append(MAT[mat])
        coll.objects.link(obj)


# ----------------------------------------------------------------- the picks

def ramp_material():
    """Groomed snow that fades out toward the patch edges, so the cut-out
    melts into the snow of whatever photo it sits on."""
    if "ramp_snow" in MAT:
        return MAT["ramp_snow"]
    m, nt = new_mat("ramp_snow")
    uv = N(nt, "ShaderNodeUVMap", uv_map="UVMap").outputs["UV"]
    sep = N(nt, "ShaderNodeSeparateXYZ", {"Vector": uv})
    u, v = sep.outputs["X"], sep.outputs["Y"]
    eu = math_(nt, "MINIMUM", u, math_(nt, "SUBTRACT", 1.0, u))
    ev = math_(nt, "MINIMUM", v, math_(nt, "SUBTRACT", 1.0, v))
    a = math_(nt, "MULTIPLY", ramp(nt, eu, 0.0, 0.32), ramp(nt, ev, 0.0, 0.3))
    geo = N(nt, "ShaderNodeNewGeometry")
    col = mixc(nt, noise(nt, geo.outputs["Position"], 0.08, 2), SNOW, (0.83, 0.86, 0.91))
    b = principled(nt, col, 0.55, **{"Specular IOR Level": 0.35})
    bump = N(nt, "ShaderNodeBump", {"Height": noise(nt, geo.outputs["Position"], 1.2, 4, 0.5), "Distance": 0.012, "Strength": 0.5})
    nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    tr = N(nt, "ShaderNodeBsdfTransparent")
    mix = N(nt, "ShaderNodeMixShader", {0: a, 1: tr.outputs[0], 2: b.outputs[0]})
    finish(nt, mix.outputs[0], haze=False)
    return m


def ramp_patch(coll, kind, M, holdout=False):
    """The snow takeoff in front of a pickable feature, blended into the slope."""
    xf, ys, ln, top = PICK[kind]
    nx, ny = 70, 90
    xs = np.linspace(xf - 2.1, xf + 2.1, nx)
    ysr = np.linspace(ys - 3.0, ys + ln + 0.8, ny)
    X, Y = np.meshgrid(xs, ysr)
    lat = 1 - smoothstep(0.4, 1.3, np.abs(X - xf))
    up = (top + 0.02) * smoothstep(ys - 2.5, ys + 0.1, Y) ** 1.4
    fade = 1 - smoothstep(ys + 0.3, ys + 1.0, Y)
    # a low shoulder of snow along the feature's sides
    shoulder = 0.12 * (1 - smoothstep(0.32, 0.75, np.abs(X - xf))) * smoothstep(ys, ys + 1.0, Y) * (1 - smoothstep(ys + ln - 0.8, ys + ln, Y))
    Z = fall(Y) + up * lat * fade + shoulder + 0.02 * N1.fbm(X * 3, Y * 3, 2) * lat - 0.005
    U = (X - xs[0]) / (xs[-1] - xs[0])
    V = (Y - ysr[0]) / (ysr[-1] - ysr[0])
    ob = grid_mesh(f"ramp_{kind}", X, Y, Z, uv=np.stack([U, V], axis=-1))
    ob.data.materials.append(ramp_material())
    coll.objects.link(ob)
    if holdout:
        ob.is_holdout = True


def build_pick(coll, kind, M, glow=False):
    xf, ys, ln, top = PICK[kind]
    if kind == "box":
        flat_box(coll, xf, ys, ln, top, M)
    else:
        round_rail(coll, xf, ys, ln, top, M, r=0.28, legs=(0.84,), name="tube")
        # a darker cap on the near end
        o, a, u = frame_on_slope(xf, ys, ln)
        c = place(o, a, u, [(0, -0.005, top - 0.28)])[0]
        me = tube("cap", [c, c + a * 0.012], 0.282, 28)
        me.materials.append(M["black"])
        coll.objects.link(bpy.data.objects.new("cap", me))
    ramp_patch(coll, kind, M, holdout=glow)
    # A holdout just under the slope: it hides whatever of the feature sits
    # below the snow where the patch fades out. The feature's shadow lands on
    # the patch itself, so it is lit like the snow in the photo and fades
    # with it, instead of a shadow catcher's flat grey shape.
    X, Y = np.meshgrid(np.linspace(xf - 4.0, xf + 4.0, 9), np.linspace(ys - 5.0, ys + ln + 4.0, 30))
    Z = fall(Y) - 0.015
    g = grid_mesh(f"catcher_{kind}", X, Y, Z)
    g.data.materials.append(M["catcher"])
    coll.objects.link(g)
    g.is_holdout = True


# ----------------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("layer", choices=["plate", "sky", "box", "tube", "box-glow", "tube-glow"])
    ap.add_argument("--res", type=int, default=1280)
    ap.add_argument("--samples", type=int, default=64)
    ap.add_argument("--out", default=None)
    args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])

    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    make_materials()
    groomed_material()
    L.world_and_sun(sc, sun_dir=SUN_DIR, sun_elev=SUN_ELEV)
    os.makedirs(OUT, exist_ok=True)
    cam_loc = Vector((0.0, 0.0, float(height(0.0, 0.0)) + CAM_H))

    if args.layer in ("sky", "plate"):
        L.camera(sc, loc=cam_loc, pitch=PITCH)
        L.render_settings(sc, args.res, args.samples if args.layer == "plate" else 4, transparent=args.layer == "plate")
        sc.render.resolution_x = args.res
        sc.render.resolution_y = round(args.res / L.ASPECT)
        if args.layer == "plate":
            plate = collection(sc, "plate")
            build_ground(plate)
            decor(plate, MAT)
            boundary(plate, MAT)
            trees(plate)
        else:
            sc.cycles.use_denoising = False
        out = args.out or os.path.join(OUT, f"{args.layer}.png")
    else:
        kind = args.layer.split("-")[0]
        glow = args.layer.endswith("glow")
        over = 1.6
        # a lower, closer camera than the deck's, so the feature reads like
        # the sketches: from the approach, a little above
        xf, ys, ln, top = PICK[kind]
        side = 1.0 if xf < 0 else -1.0  # stand to the inside of the feature
        back, off, hgt = PICK_CAM
        loc = Vector((xf + side * off, ys - back, float(fall(ys - back)) + hgt))
        target = Vector((xf, ys + ln * 0.45, float(fall(ys + ln * 0.45)) + top * 0.5))
        co = L.camera(sc, overscan=over, loc=loc)
        co.rotation_euler = (target - loc).to_track_quat("-Z", "Y").to_euler()
        L.render_settings(sc, args.res, args.samples, transparent=True)
        sc.render.resolution_x = round(args.res * over)
        sc.render.resolution_y = round(args.res * over / L.ASPECT)
        pc = collection(sc, "pick")
        build_pick(pc, kind, MAT, glow=glow)
        from bpy_extras.object_utils import world_to_camera_view

        bpy.context.view_layer.update()
        xs, ys = [], []
        for ob in pc.objects:
            if ob.type != "MESH" or ob.name.startswith("catcher"):
                continue
            for v in ob.data.vertices:
                p = world_to_camera_view(sc, sc.camera, ob.matrix_world @ v.co)
                if p.z > 0:
                    xs.append(p.x)
                    ys.append(p.y)
        m = 0.015
        sc.render.use_border = True
        sc.render.use_crop_to_border = True
        sc.render.border_min_x = max(0.0, min(xs) - m)
        sc.render.border_max_x = min(1.0, max(xs) + m)
        sc.render.border_min_y = max(0.0, min(ys) - m)
        sc.render.border_max_y = min(1.0, max(ys) + m)
        print("border", sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y)
        out = args.out or os.path.join(OUT, f"{args.layer}.png")

    sc.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print("wrote", out)


if __name__ == "__main__":
    main()
