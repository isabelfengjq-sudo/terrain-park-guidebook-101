"""Builds the gear-page scene (the lodge) in Blender and renders its layers.

The page shows one still "photograph": a plate (mountains, gondola, lodge, snow
path) and two racks rendered as separate cut-outs, so the racks can sit in the
bottom corners at any screen shape and react to the pointer.

    python lodge_scene.py sky    --res 2560
    python lodge_scene.py plate  --res 2560 --samples 96
    python lodge_scene.py ski    --res 1600 --samples 128   (also ski-glow, board, board-glow)

Needs the `bpy` module (pip install bpy) and numpy. Renders land in out/lodge.
"""
import argparse
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from noise import Noise, smoothstep  # noqa: E402
import gear  # noqa: E402
import lodge  # noqa: E402
from kit import (  # noqa: E402
    MAT,
    add_object,
    collection,
    grid_mesh,
    make_materials,
    rounded_snow,
    tube,
)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out", "lodge")

N1, N2, N3, N4 = Noise(11), Noise(23), Noise(37), Noise(41)

CAM = Vector((0.0, 0.0, 1.62))
CAM_PITCH = 3.0  # degrees up
LENS = 32.0
SENSOR = 36.0
ASPECT = 1.6  # 16:10 plate
LODGE_Y = 40.0

# Sun behind the camera, over the left shoulder.
SUN_ELEV = 27.0
SUN_DIR = Vector((0.75, 0.66, 0.0)).normalized()  # horizontal travel of light


# --------------------------------------------------------------------- terrain

def path_centre(y):
    y = np.asarray(y, dtype=np.float64)
    return 0.6 * np.sin(y / 8.5) * smoothstep(3, 12, y) * (1 - smoothstep(22, 34, y))


def path_half(y):
    y = np.asarray(y, dtype=np.float64)
    return 1.25 + 0.012 * y


PEAKS = [
    # x, y, height, rx, ry
    (-1150, 3300, 1080, 1300, 1000),
    (-2700, 4600, 1350, 1600, 1300),
    (1450, 4100, 1250, 1300, 1100),
    (3100, 5400, 1500, 1800, 1500),
    (300, 7600, 650, 2300, 1400),
    (5600, 4300, 900, 1800, 1500),
    (-5600, 4200, 800, 2000, 1500),
]


def mountains(x, y, peaks=None):
    env = np.zeros_like(x)
    for px, py, hh, rx, ry in (PEAKS if peaks is None else peaks):
        d = np.sqrt(((x - px) / rx) ** 2 + ((y - py) / ry) ** 2)
        env = env + hh * (0.5 * np.exp(-d * d) + 0.5 * np.exp(-1.6 * d))
    wx = x / 1300 + 0.5 * N2.fbm(x / 2600, y / 2600, 3)
    wy = y / 1300 + 0.5 * N3.fbm(x / 2600 + 4.1, y / 2600 - 2.3, 3)
    r = N1.ridged(wx, wy, 7)
    fine = N4.fbm(x / 160, y / 160, 3)
    h = env * (0.62 + 0.5 * r) + 10 * fine * smoothstep(200, 900, env)
    return h * smoothstep(800, 2200, y)


def hills(x, y):
    ax = np.abs(x)
    rise = 16 * smoothstep(52, 240, y) + 170 * smoothstep(220, 1800, y) ** 1.25
    side = 30 * smoothstep(60, 400, ax) * smoothstep(20, 200, y)
    und = (26 * N3.fbm(x / 230, y / 230, 4) + 7 * N1.fbm(x / 70, y / 70, 3)) * smoothstep(55, 220, y)
    return rise + side + und


def near(x, y):
    """Lumpy snow, the trodden path to the door and its berms."""
    lump = 0.3 * N1.fbm(x / 6, y / 6, 3) + 0.7 * N2.fbm(x / 24, y / 24, 3) * smoothstep(4, 30, np.abs(x) + 0.3 * y)
    plaza = np.exp(-((x / 13) ** 2 + ((y - 37) / 8) ** 2))
    lump = lump * (1 - 0.85 * plaza)
    d = np.abs(x - path_centre(y))
    hw = path_half(y)
    inside = (1 - smoothstep(hw - 0.25, hw + 0.3, d)) * (1 - smoothstep(37, 40, y))
    berm = 0.2 * np.exp(-(((d - hw - 0.6) / 0.75) ** 2)) * (1 - smoothstep(32, 39, y))
    trodden = 0.025 * N4.fbm(x * 1.7, y * 1.7, 2) - 0.08
    h = lump * (1 - inside) + trodden * inside + berm
    return h * (1 - smoothstep(60, 140, y))


def height(x, y):
    x = np.asarray(x, dtype=np.float64)
    y = np.asarray(y, dtype=np.float64)
    return near(x, y) + hills(x, y) + mountains(x, y)


def trapezoid_grid(y0, y1, ny, nx, k, pad, power=1.6):
    t = np.linspace(0, 1, ny) ** power
    ys = y0 + (y1 - y0) * t
    us = np.linspace(-1, 1, nx)
    Y, U = np.meshgrid(ys, us, indexing="ij")
    X = U * (k * Y + pad)
    return X, Y


def build_terrain(coll):
    patches = [
        # name, y0, y1, ny, nx, k, pad, power
        ("ground_near", -1.0, 150.0, 760, 760, 0.72, 7.0, 2.0),
        ("ground_mid", 135.0, 1900.0, 520, 640, 0.74, 60.0, 1.6),
        ("ground_far", 1700.0, 17000.0, 640, 1100, 0.78, 500.0, 1.5),
    ]
    for name, y0, y1, ny, nx, k, pad, pw in patches:
        X, Y = trapezoid_grid(y0, y1, ny, nx, k, pad, pw)
        Z = height(X, Y)
        if name != "ground_near":
            Z = Z - 0.05  # tuck seams under the nearer patch
        # masks for the shader: R rock, G forest paint, B trodden path
        dzdx = np.gradient(Z, axis=1) / np.maximum(np.gradient(X, axis=1), 1e-6)
        dzdy = np.gradient(Z, axis=0) / np.maximum(np.gradient(Y, axis=0), 1e-6)
        slope = np.sqrt(dzdx**2 + dzdy**2)
        rock = smoothstep(0.85, 1.25, slope + 0.35 * N2.fbm(X / 260, Y / 260, 3))
        alt = Z - (hills(X, Y) * 0.0)
        tree_line = 700 + 220 * N4.fbm(X / 900, Y / 900, 3)
        forest = smoothstep(-0.05, 0.12, N3.fbm(X / 420, Y / 420, 4) + 0.05)
        forest = forest * (1 - smoothstep(tree_line - 160, tree_line + 40, alt))
        forest = forest * (1 - smoothstep(0.7, 0.95, slope)) * smoothstep(1500, 2600, Y)
        d = np.abs(X - path_centre(Y))
        path = (1 - smoothstep(path_half(Y) - 0.2, path_half(Y) + 0.25, d)) * (1 - smoothstep(36, 39.5, Y))
        if name != "ground_near":
            path = path * 0
        mask = np.stack([rock, forest, path, np.ones_like(rock)], axis=-1)
        uv = np.stack([X - path_centre(Y), Y], axis=-1)
        obj = grid_mesh(name, X, Y, Z, mask=mask, uv=uv)
        obj.data.materials.append(MAT["ground"])
        coll.objects.link(obj)


# ---------------------------------------------------------------------- trees

def spruce(name, seed, snowy=0.6):
    r = np.random.default_rng(seed)
    V, F, M = [], [], []

    def add(vs, fs, m):
        b = len(V)
        V.extend(vs)
        F.extend([[b + i for i in f] for f in fs])
        M.extend([m] * len(fs))

    # trunk
    n = 7
    ring = lambda z, rad: [(rad * math.cos(2 * math.pi * k / n), rad * math.sin(2 * math.pi * k / n), z) for k in range(n)]
    add(ring(-0.2, 0.025) + ring(0.35, 0.018), [[k, (k + 1) % n, n + (k + 1) % n, n + k] for k in range(n)], 2)
    tiers = 24
    z0 = 0.08
    for i in range(tiers):
        t = i / (tiers - 1)
        z = z0 + (0.97 - z0) * t**0.9
        R = 0.26 * (1 - t) ** 0.95 * (0.85 + 0.3 * r.random()) + 0.015
        for layer in range(2):
            rim, snow = [], []
            k = 15 + int(r.integers(0, 6))
            a0 = r.random() * math.tau
            lz = z + layer * 0.018
            lr = R * (1.0 - 0.18 * layer)
            apex = (r.normal(0, 0.004), r.normal(0, 0.004), lz + 0.08 * (1 - t) + 0.035)
            for j in range(k):
                a = a0 + math.tau * j / k + r.normal(0, 0.09)
                rr = lr * (0.6 + 0.6 * r.random()) * (1.0 if j % 2 == 0 else 0.62)
                zz = lz - rr * (0.28 + 0.3 * r.random())
                p = (rr * math.cos(a), rr * math.sin(a), zz)
                rim.append(p)
                f = 0.4 + 0.45 * r.random() if r.random() < snowy else 0.12
                snow.append((
                    apex[0] + (p[0] - apex[0]) * f,
                    apex[1] + (p[1] - apex[1]) * f,
                    apex[2] + (p[2] - apex[2]) * f + 0.01 + 0.006 * r.random(),
                ))
            add([apex] + rim, [[0, 1 + j, 1 + (j + 1) % k] for j in range(k)], 0)
            under = (0, 0, lz - 0.03)
            add([under] + rim, [[0, 1 + (j + 1) % k, 1 + j] for j in range(k)], 0)
            if layer == 1:
                sapex = (apex[0], apex[1], apex[2] + 0.01)
                add([sapex] + snow, [[0, 1 + j, 1 + (j + 1) % k] for j in range(k)], 1)
    me = bpy.data.meshes.new(name)
    me.from_pydata(V, [], F)
    me.materials.append(MAT["needles"])
    me.materials.append(MAT["snow"])
    me.materials.append(MAT["bark"])
    me.polygons.foreach_set("material_index", M)
    me.update()
    return bpy.data.objects.new(name, me)


def tree_ok(x, y):
    """Where trees may stand."""
    if y < 26:
        return False
    if abs(x) < 15 and y < 64:  # lodge, plaza, path
        return False
    if abs(x - path_centre(y)) < 5 and y < 40:
        return False
    # an open ski run up the hill to the right of the lodge
    run_x = 60 + 0.28 * (y - 60)
    if 70 < y < 1200 and abs(x - run_x) < 16 + 0.02 * y:
        return False
    return True


def build_trees(coll, gondola_line):
    protos = bpy.data.collections.new("tree_protos")
    variants = []
    for i in range(6):
        c = bpy.data.collections.new(f"spruce{i}")
        o = spruce(f"spruce{i}", 100 + i, snowy=0.45 + 0.08 * i)
        c.objects.link(o)
        variants.append(c)
    r = np.random.default_rng(5)
    placed = 0
    cand = 30000
    ys = 50 + (900 - 50) * r.random(cand) ** 1.5
    xs = (r.random(cand) * 2 - 1) * (0.74 * ys + 20)
    dens = N3.fbm(xs / 140, ys / 140, 3) + 0.35 * N1.fbm(xs / 40, ys / 40, 2)
    gx0, gy0, gx1, gy1 = gondola_line
    for x, y, dn in zip(xs, ys, dens):
        if not tree_ok(x, y):
            continue
        # clumps with open snow between them, thinning toward the camera
        need = 0.06 + 0.12 * (1 - smoothstep(60, 220, y))
        if dn < need:
            continue
        if y < 120 and abs(x) < 0.32 * y + 14:
            continue
        t = ((x - gx0) * (gx1 - gx0) + (y - gy0) * (gy1 - gy0)) / ((gx1 - gx0) ** 2 + (gy1 - gy0) ** 2)
        if 0 <= t <= 1:
            px, py = gx0 + t * (gx1 - gx0), gy0 + t * (gy1 - gy0)
            if math.hypot(x - px, y - py) < 14:
                continue
        z = float(height(x, y)) - 0.3
        h = 6 + 12 * r.random() ** 1.3
        e = bpy.data.objects.new("tree", None)
        e.instance_type = "COLLECTION"
        e.instance_collection = variants[int(r.integers(0, len(variants)))]
        e.location = (x, y, z)
        wid = 0.85 + 0.35 * r.random()
        e.scale = (h * wid, h * wid, h)
        e.rotation_euler = (r.normal(0, 0.02), r.normal(0, 0.02), r.random() * math.tau)
        coll.objects.link(e)
        placed += 1
    # distant forest on the lower slopes, a few pixels per tree
    far = 60000
    ys = 700 + (2600 - 700) * r.random(far) ** 1.2
    xs = (r.random(far) * 2 - 1) * (0.7 * ys + 100)
    zs = height(xs, ys)
    patch = N3.fbm(xs / 300, ys / 300, 4) + 0.25 * N2.fbm(xs / 60, ys / 60, 2)
    line = 520 + 200 * N4.fbm(xs / 900, ys / 900, 3)
    for x, y, z, pt, tl in zip(xs, ys, zs, patch, line):
        if pt < 0.0 or z > tl or not tree_ok(x, y):
            continue
        h = 9 + 12 * r.random()
        e = bpy.data.objects.new("tree", None)
        e.instance_type = "COLLECTION"
        e.instance_collection = variants[int(r.integers(0, len(variants)))]
        e.location = (x, y, z - 0.5)
        e.scale = (h, h, h)
        e.rotation_euler = (0, 0, r.random() * math.tau)
        coll.objects.link(e)
        placed += 1
    print("trees", placed)


# -------------------------------------------------------------------- gondola

def build_gondola(coll):
    """Two cables from a valley station off the left edge up the right massif."""
    tx = math.tan(math.atan(SENSOR / 2 / LENS))

    def on_screen(xn, elev, depth):
        return np.array([xn * tx * depth, depth, CAM.z + depth * math.tan(math.radians(elev))])

    P1 = on_screen(-1.0, 7.5, 82.0)  # enters at the left edge
    P2 = on_screen(0.62, 23.0, 520.0)  # leaves through the top, right of centre
    u = (P2 - P1) / np.linalg.norm(P2 - P1)
    A = P1.copy()
    while A[2] - float(height(A[0], A[1])) > 9 and A[1] > 20:
        A -= u * 2.0
    B = P2 + u * 300.0
    d = B - A
    side = np.array([-d[1], d[0], 0.0])
    side /= np.linalg.norm(side)
    cables = [(A + side * 3.2, B + side * 3.2), (A - side * 3.2, B - side * 3.2)]
    for i, (a, b) in enumerate(cables):
        add_object(coll, tube(f"cable{i}", [a, b], 0.045, 6), MAT["steel_dark"])
    # towers where the cable is 12-30 m up
    ts = np.linspace(0.0, 1.0, 2000)
    P = A[None, :] + ts[:, None] * d[None, :]
    clear = P[:, 2] - height(P[:, 0], P[:, 1])
    last = -1e9
    for t, p, c in zip(ts, P, clear):
        along = t * np.linalg.norm(d[:2])
        if along - last < 230 or c > 42 or c < 10 or t < 0.03:
            continue
        last = along
        lodge.pylon(coll, p, c, side, MAT)
    # cabins
    L = np.linalg.norm(d)
    for ci, (a, b) in enumerate(cables):
        off = 0.0 if ci == 0 else 31.0
        s = 18.0 + off
        while s < L * 0.75:
            p = a + (b - a) * (s / L)
            lodge.cabin(coll, p, d, MAT, seed=int(s))
            s += 58.0
    return (A[0], A[1], P2[0], P2[1])


# ---------------------------------------------------------------- world & cam

def world_and_sun(sc, strength=0.13, sun=4.2, sun_dir=None, sun_elev=None):
    w = bpy.data.worlds.new("sky")
    sc.world = w
    nt = w.node_tree
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "MULTIPLE_SCATTERING"
    sky.sun_disc = False
    SD = SUN_DIR if sun_dir is None else sun_dir
    SE = SUN_ELEV if sun_elev is None else sun_elev
    sky.sun_elevation = math.radians(SE)
    # sky convention: rotation 0 puts the sun toward +Y
    to_sun = -SD
    sky.sun_rotation = math.atan2(-to_sun.x, to_sun.y)
    sky.air_density = 1.0
    sky.aerosol_density = 0.7
    sky.ozone_density = 1.2
    bg = nt.nodes["Background"]
    bg.inputs["Strength"].default_value = strength
    nt.links.new(sky.outputs[0], bg.inputs[0])

    ld = bpy.data.lights.new("sun", "SUN")
    ld.energy = sun
    ld.angle = math.radians(0.6)
    ld.color = (1.0, 0.96, 0.9)
    so = bpy.data.objects.new("sun", ld)
    sc.collection.objects.link(so)
    el = math.radians(SE)
    travel = Vector((SD.x * math.cos(el), SD.y * math.cos(el), -math.sin(el)))
    so.rotation_euler = travel.to_track_quat("-Z", "Y").to_euler()


def camera(sc, overscan=1.0, loc=None, pitch=None):
    cd = bpy.data.cameras.new("cam")
    cd.lens = LENS
    cd.sensor_fit = "HORIZONTAL"
    cd.sensor_width = SENSOR * overscan
    co = bpy.data.objects.new("cam", cd)
    sc.collection.objects.link(co)
    cd.clip_start = 0.05
    cd.clip_end = 60000
    co.location = CAM if loc is None else loc
    co.rotation_euler = (math.radians(90 + (CAM_PITCH if pitch is None else pitch)), 0, 0)
    sc.camera = co
    return co


def render_settings(sc, res, samples, transparent=False):
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.02
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = "OPENIMAGEDENOISE"
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 3
    sc.cycles.glossy_bounces = 3
    sc.cycles.transparent_max_bounces = 10
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.cycles.sample_clamp_indirect = 6.0
    sc.view_settings.view_transform = "Khronos PBR Neutral"
    sc.view_settings.look = "None"
    sc.view_settings.exposure = 0.1
    sc.render.film_transparent = transparent
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    sc.render.image_settings.color_depth = "16"
    sc.render.use_persistent_data = False


# ----------------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("layer", choices=["plate", "sky", "ski", "board", "ski-glow", "board-glow"])
    ap.add_argument("--res", type=int, default=1280)
    ap.add_argument("--samples", type=int, default=64)
    ap.add_argument("--out", default=None)
    args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])

    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    make_materials()
    world_and_sun(sc)
    os.makedirs(OUT, exist_ok=True)

    if args.layer == "sky":
        camera(sc)
        render_settings(sc, args.res, 4)
        sc.cycles.use_denoising = False
        sc.render.resolution_x = args.res
        sc.render.resolution_y = round(args.res / ASPECT)
        out = args.out or os.path.join(OUT, "sky.png")
    elif args.layer == "plate":
        camera(sc)
        render_settings(sc, args.res, args.samples, transparent=True)
        sc.render.resolution_x = args.res
        sc.render.resolution_y = round(args.res / ASPECT)
        plate = collection(sc, "plate")
        build_terrain(plate)
        line = build_gondola(plate)
        build_trees(plate, line)
        lodge.build(plate, (0.0, LODGE_Y, float(height(0.0, LODGE_Y))), MAT, height)
        out = args.out or os.path.join(OUT, "plate.png")
    else:
        side = "ski" if args.layer.startswith("ski") else "board"
        glow = args.layer.endswith("glow")
        over = 2.4
        camera(sc, overscan=over)
        render_settings(sc, args.res, args.samples, transparent=True)
        sc.render.resolution_x = round(args.res * over)
        sc.render.resolution_y = round(args.res * over / ASPECT)
        rc = collection(sc, "rack")
        gear.build_rack(rc, side, height, MAT, glow=glow)
        # render only the part of the frame the rack occupies
        from bpy_extras.object_utils import world_to_camera_view
        bpy.context.view_layer.update()
        xs, ys = [], []
        for ob in rc.objects:
            if ob.type != "MESH" or ob.name.startswith("catcher"):
                continue
            for v in ob.data.vertices:
                p = world_to_camera_view(sc, sc.camera, ob.matrix_world @ v.co)
                xs.append(p.x)
                ys.append(p.y)
        m = 0.02
        sc.render.use_border = True
        sc.render.use_crop_to_border = True
        sc.render.border_min_x = max(0.0, min(xs) - m)
        sc.render.border_max_x = min(1.0, max(xs) + m)
        sc.render.border_min_y = max(0.0, min(ys) - m * 3)
        sc.render.border_max_y = min(1.0, max(ys) + m)
        print("border", sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y)
        out = args.out or os.path.join(OUT, f"{args.layer}.png")

    sc.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print("wrote", out)


if __name__ == "__main__":
    main()
