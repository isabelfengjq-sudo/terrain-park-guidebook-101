"""The chalet, its yard, the lift pylons and the gondola cabins."""
import math

import bpy
import numpy as np

from kit import blob, box, mesh_from, prism, tube

FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


class Place:
    """Builds parts in lodge coordinates (front wall on y=0, facing -y)."""

    def __init__(self, coll, origin):
        self.c = coll
        self.o = np.asarray(origin, dtype=np.float64)

    def box(self, name, x0, x1, y0, y1, z0, z1, mat, bevel=0.0, segs=2):
        ox, oy, oz = self.o
        return box(name, x0 + ox, x1 + ox, y0 + oy, y1 + oy, z0 + oz, z1 + oz, mat, self.c, bevel, segs)

    def prism(self, name, prof, y0, y1, mat, bevel=0.0, segs=3):
        ox, oy, oz = self.o
        ob = prism(name, [(x + ox, z + oz) for x, z in prof], y0 + oy, y1 + oy, mat, self.c)
        if bevel:
            m = ob.modifiers.new("bevel", "BEVEL")
            m.width = bevel
            m.segments = segs
            m.limit_method = "ANGLE"
            ob.data.shade_smooth()
        return ob

    def tube(self, name, pts, r, mat, sides=8):
        me = tube(name, [np.asarray(p) + self.o for p in pts], r, sides)
        me.materials.append(mat)
        ob = bpy.data.objects.new(name, me)
        self.c.objects.link(ob)
        return ob

    def blob(self, name, c, r, mat, seed=0, rough=0.18):
        me = blob(name, np.asarray(c) + self.o, r, seed, rough)
        me.materials.append(mat)
        ob = bpy.data.objects.new(name, me)
        self.c.objects.link(ob)
        return ob

    def text(self, name, body, x, y, z, size, mat, extrude=0.01):
        cu = bpy.data.curves.new(name, "FONT")
        cu.body = body
        cu.font = bpy.data.fonts.load(FONT)
        cu.size = size
        cu.extrude = extrude
        cu.align_x = "CENTER"
        cu.align_y = "CENTER"
        cu.space_character = 1.05
        ob = bpy.data.objects.new(name, cu)
        ob.data.materials.append(mat)
        ob.location = (x + self.o[0], y + self.o[1], z + self.o[2])
        ob.rotation_euler = (math.radians(90), 0, 0)
        self.c.objects.link(ob)
        return ob


W, D = 7.0, 11.0
BASE = 0.9
EAVE = 6.5
PITCH = math.radians(38)
RIDGE = EAVE + W * math.tan(PITCH)


def roof_z(x):
    return RIDGE - abs(x) * math.tan(PITCH)


def window(P, M, cx, z0, w, h, cols=2, rows=3, sill_snow=True, tag="w"):
    t = 0.08
    y0, y1 = -0.08, 0.0
    P.box(f"{tag}glass", cx - w / 2, cx + w / 2, -0.02, 0.0, z0, z0 + h, M["glass"])
    P.box(f"{tag}top", cx - w / 2 - t, cx + w / 2 + t, y0, y1, z0 + h, z0 + h + t, M["paint_white"])
    P.box(f"{tag}bot", cx - w / 2 - t, cx + w / 2 + t, y0, y1, z0 - t, z0, M["paint_white"])
    P.box(f"{tag}l", cx - w / 2 - t, cx - w / 2, y0, y1, z0, z0 + h, M["paint_white"])
    P.box(f"{tag}r", cx + w / 2, cx + w / 2 + t, y0, y1, z0, z0 + h, M["paint_white"])
    for i in range(1, cols):
        x = cx - w / 2 + w * i / cols
        P.box(f"{tag}mc", x - 0.025, x + 0.025, -0.05, 0.0, z0, z0 + h, M["paint_white"])
    for j in range(1, rows):
        z = z0 + h * j / rows
        P.box(f"{tag}mr", cx - w / 2, cx + w / 2, -0.05, 0.0, z - 0.025, z + 0.025, M["paint_white"])
    # sill and a cap of snow on it
    P.box(f"{tag}sill", cx - w / 2 - 0.16, cx + w / 2 + 0.16, -0.2, 0.0, z0 - t - 0.07, z0 - t, M["paint_white"])
    if sill_snow:
        P.box(f"{tag}sn", cx - w / 2 - 0.12, cx + w / 2 + 0.12, -0.21, 0.0, z0 - t, z0 - t + 0.09, M["snow"], bevel=0.04, segs=3)
    # trim board above, a chalet habit
    P.box(f"{tag}hd", cx - w / 2 - 0.2, cx + w / 2 + 0.2, -0.1, 0.0, z0 + h + t, z0 + h + t + 0.12, M["wood_trim"])


def build(coll, origin, M, height):
    P = Place(coll, origin)
    t = math.tan(PITCH)

    # footing, walls, corner posts
    P.box("footing", -W - 0.15, W + 0.15, -0.15, D + 0.15, -0.8, BASE, M["stone"])
    P.prism("walls", [(-W, BASE), (W, BASE), (W, EAVE), (0, RIDGE), (-W, EAVE)], 0.0, D, M["wood_wall"])
    for x in (-W, W):
        P.box("corner", x - 0.14, x + 0.14, -0.14, 0.14, BASE, EAVE, M["wood_trim"])
    P.box("belt", -W - 0.05, W + 0.05, -0.08, 0.0, 3.55, 3.75, M["wood_trim"])
    P.box("gablebelt", -W - 0.05, W + 0.05, -0.1, 0.0, EAVE - 0.1, EAVE + 0.12, M["wood_trim"])

    # roof slabs, purlin ends and bargeboards
    over_x, front, back = 1.35, -1.7, D + 1.1
    th = 0.3 / math.cos(PITCH)
    ex = W + over_x
    for s in (-1, 1):
        prof = [(0, RIDGE + 0.02), (s * ex, RIDGE - ex * t), (s * ex, RIDGE - ex * t - th), (0, RIDGE - th)]
        if s > 0:
            prof = prof[::-1]
        P.prism("roof", prof, front, back, M["wood_trim"])
        # snow: thick, rounded, hanging a little past the eave
        sx = ex + 0.2
        sprof = [(0, RIDGE + 0.62), (s * sx, RIDGE - sx * t + 0.38), (s * sx, RIDGE - sx * t - 0.12), (0, RIDGE - 0.02)]
        if s > 0:
            sprof = sprof[::-1]
        P.prism("roofsnow", sprof, front - 0.18, back + 0.15, M["snow"], bevel=0.22, segs=4)
        # bargeboard along the front edge
        bprof = [(0, RIDGE - th + 0.02), (s * ex, RIDGE - ex * t - th + 0.02), (s * ex, RIDGE - ex * t - th - 0.32), (0, RIDGE - th - 0.32)]
        if s > 0:
            bprof = bprof[::-1]
        P.prism("barge", bprof, front - 0.06, front + 0.06, M["wood_door"])
        # icicles under the eave
        r = np.random.default_rng(3 + s)
        for k in range(26):
            y = front + 0.4 + (back - front - 0.8) * r.random()
            x = s * (ex - 0.05)
            zt = RIDGE - ex * t - th
            ln = 0.15 + 0.45 * r.random() ** 2
            P.tube("icicle", [(x, y, zt), (x, y, zt - ln)], [0.035, 0.004], M["snow"], 5)
    for x in (0.0, -3.4, 3.4, -6.4, 6.4):
        z = roof_z(x) - th - 0.25
        P.box("purlin", x - 0.13, x + 0.13, front + 0.12, 0.0, z - 0.26, z, M["wood_trim"])

    # balcony: brackets, floor, cut-board balusters, rails with snow
    bz, by = 3.78, -1.35
    P.box("bfloor", -6.25, 6.25, by, 0.0, bz, bz + 0.18, M["wood_trim"])
    for x in (-5.8, -2.0, 2.0, 5.8):
        P.box("bracket", x - 0.11, x + 0.11, by + 0.1, 0.0, bz - 0.55, bz, M["wood_trim"])
    rail = bz + 1.05
    P.box("toprail", -6.3, 6.3, by - 0.05, by + 0.1, rail, rail + 0.1, M["wood_trim"])
    P.box("botrail", -6.3, 6.3, by - 0.03, by + 0.08, bz + 0.2, bz + 0.28, M["wood_trim"])
    P.box("railsnow", -6.3, 6.3, by - 0.09, by + 0.14, rail + 0.1, rail + 0.2, M["snow"], bevel=0.05, segs=3)
    x = -6.2
    k = 0
    while x < 6.2:
        P.box("baluster", x, x + 0.115, by - 0.02, by + 0.01, bz + 0.18, rail, M["wood_door"] if k % 2 else M["wood_trim"])
        x += 0.165
        k += 1
    for sx in (-6.25, 6.25):
        P.box("siderail", sx - 0.06, sx + 0.06, by, 0.0, rail, rail + 0.1, M["wood_trim"])
        yy = by
        while yy < -0.05:
            P.box("sbal", sx - 0.015, sx + 0.015, yy, yy + 0.11, bz + 0.18, rail, M["wood_trim"])
            yy += 0.165

    # name board on the balcony
    P.box("signboard", -2.75, 2.75, by - 0.09, by - 0.03, bz + 0.33, bz + 0.92, M["paint_red"])
    P.box("signframe", -2.82, 2.82, by - 0.08, by - 0.04, bz + 0.29, bz + 0.96, M["paint_white"])
    P.text("signtext", "TERRAIN PARK 101", 0.0, by - 0.1, bz + 0.62, 0.42, M["paint_white"])

    # windows
    for x in (-5.0, -2.6, 2.6, 5.0):
        window(P, M, x, 1.55, 1.1, 1.4, tag=f"g{x}")
    for x in (-4.8, -2.4, 2.4, 4.8):
        window(P, M, x, 4.3, 1.05, 1.45, sill_snow=False, tag=f"u{x}")
    window(P, M, 0.0, bz + 0.2, 1.2, 2.0, rows=4, sill_snow=False, tag="bd")
    for x in (-1.75, 1.75):
        window(P, M, x, 7.25, 0.8, 1.05, rows=2, tag=f"t{x}")

    # gable clock
    cz = 9.35
    for i, (r, y0, y1, m) in enumerate(((0.86, -0.12, 0.0, "wood_door"), (0.78, -0.16, -0.12, "paint_white"))):
        n = 48
        prof = [(r * math.cos(2 * math.pi * k / n), cz + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
        P.prism(f"clock{i}", prof, y0, y1, M[m])
    for h in range(12):
        a = 2 * math.pi * h / 12
        ln = 0.14 if h % 3 == 0 else 0.08
        r0 = 0.66
        cx, cz2 = math.sin(a), math.cos(a)
        P.tube("tick", [(r0 * cx, -0.17, cz + r0 * cz2), ((r0 - ln) * cx, -0.17, cz + (r0 - ln) * cz2)], 0.022, M["black"], 4)
    for ang, ln, w in ((math.radians(-60), 0.42, 0.035), (math.radians(60), 0.6, 0.025)):
        P.tube("hand", [(0, -0.18, cz), (ln * math.sin(ang), -0.18, cz + ln * math.cos(ang))], w, M["black"], 4)

    # door, steps, lamps
    P.box("doorframe", -1.12, 1.12, -0.1, 0.0, BASE, BASE + 2.45, M["wood_trim"])
    for s in (-1, 1):
        P.box("door", min(0, s * 0.98) + (0.02 if s > 0 else 0), max(0, s * 0.98) - (0.02 if s < 0 else 0), -0.14, -0.08, BASE, BASE + 2.3, M["wood_door"])
        P.box("doorpane", s * 0.55 - 0.28, s * 0.55 + 0.28, -0.155, -0.13, BASE + 1.45, BASE + 2.05, M["glass"])
        P.box("handle", s * 0.12 - 0.02, s * 0.12 + 0.02, -0.2, -0.14, BASE + 1.0, BASE + 1.3, M["brass"])
    for i, z in enumerate((BASE - 0.3, BASE - 0.6)):
        P.box("step", -1.6 - 0.2 * i, 1.6 + 0.2 * i, -0.45 - 0.45 * i, 0.0, z - 0.3, z, M["stone"])
        P.box("stepsnow", -1.6 - 0.2 * i, 1.6 + 0.2 * i, -0.45 - 0.45 * i, -0.45 * i - 0.25, z, z + 0.05, M["snow"], bevel=0.02)

    # chimney
    cx, cy = 3.3, 6.0
    P.box("chimney", cx - 0.5, cx + 0.5, cy - 0.5, cy + 0.5, roof_z(cx) - 1.0, RIDGE + 0.8, M["stone"])
    P.box("chimcap", cx - 0.62, cx + 0.62, cy - 0.62, cy + 0.62, RIDGE + 0.8, RIDGE + 0.95, M["black"])
    P.box("chimsnow", cx - 0.6, cx + 0.6, cy - 0.6, cy + 0.6, RIDGE + 0.95, RIDGE + 1.15, M["snow"], bevel=0.08, segs=3)

    # snow banked against the walls: long, low, overlapping drifts
    r = np.random.default_rng(12)
    for k, x in enumerate(np.linspace(-6.8, 6.8, 14)):
        if abs(x) < 1.9:
            continue
        P.blob("drift", (x + r.normal(0, 0.15), -0.25 - 0.2 * r.random(), -0.15), (1.0 + 0.4 * r.random(), 1.1, 0.75 + 0.2 * r.random()), M["snow"], seed=40 + k, rough=0.28)
    for sx in (-1, 1):
        for k, y in enumerate(np.linspace(0.2, D - 0.2, 7)):
            P.blob("sdrift", (sx * (W + 0.1), y, -0.15), (1.2, 1.2, 0.8 + 0.3 * r.random()), M["snow"], seed=80 + k + 10 * sx, rough=0.28)
        P.blob("corner", (sx * (W + 0.3), -0.4, -0.2), (1.9, 1.6, 1.05), M["snow"], seed=5 + sx, rough=0.3)

    # skis stuck in the snow by the door, a board against the wall
    ski_cols = [(0.6, 0.05, 0.02), (0.04, 0.25, 0.55), (0.75, 0.55, 0.02)]
    for i, x in enumerate((-1.55, -1.78, 1.62, 1.85)):
        col = ski_cols[i % 3]
        mat = bpy.data.materials.get(f"ski_plain{i}") or _plain(f"ski_plain{i}", col)
        P.tube("doorski", [(x, -0.85, -0.2), (x + 0.03 * (i - 1.5), -0.32, 1.85)], 0.04, mat, 4)
    # banner poles left of the lodge, like the ones at old ski schools
    for i, (bx, by2) in enumerate(((-10.6, -3.0), (-12.9, -6.5))):
        P.tube("pole", [(bx, by2, -0.4), (bx, by2, 7.4)], 0.07, M["pole_stripes"], 10)
        P.tube("arm", [(bx, by2, 7.2), (bx + 1.1, by2, 7.2)], 0.03, M["steel"], 6)
        _banner(P, M, bx + 0.08, by2, 7.15, 1.0, 3.6, red=(i == 0), seed=i)
    # path marker poles
    for y, s in ((17.0, -1), (22.0, 1), (27.0, -1), (32.0, 1)):
        x = s * 2.6
        P.tube("marker", [(x, -origin[1] + y, -0.5), (x, -origin[1] + y, 1.5)], 0.025, M["pole_stripes"], 6)

    # huts out in the snowfield
    for hx, hy, s in ((36.0, 105.0, 0.9), (-46.0, 150.0, 1.0)):
        hz = float(height(hx, hy))
        H = Place(coll, (hx, hy, hz))
        hw, hd, he = 2.4 * s, 3.2 * s, 2.3 * s
        hr = he + hw * 0.85
        H.prism("hut", [(-hw, -0.4), (hw, -0.4), (hw, he), (0, hr), (-hw, he)], 0, hd, M["wood_wall"])
        for sgn in (-1, 1):
            p = [(0, hr + 0.45), (sgn * (hw + 0.45), he - 0.1), (sgn * (hw + 0.45), he - 0.45), (0, hr + 0.1)]
            if sgn > 0:
                p = p[::-1]
            H.prism("hutroof", p, -0.5, hd + 0.4, M["snow"], bevel=0.12)
        H.box("hutwin", -0.45, 0.45, -0.03, 0.0, 1.0, 1.6, M["glass"])
        H.blob("hutdrift", (0, -0.2, 0), (hw + 0.8, 1.0, 0.6), M["snow"], seed=int(hx))


def _plain(name, col):
    from kit import simple

    return simple(name, col, 0.3, **{"Coat Weight": 0.6})


def _banner(P, M, x, y, ztop, w, h, red=True, seed=0):
    nu, nv = 6, 16
    r = np.random.default_rng(seed)
    V = []
    for j in range(nv + 1):
        z = ztop - h * j / nv
        for i in range(nu + 1):
            u = i / nu
            sway = 0.06 * math.sin(j / nv * 2.6 + seed) * (j / nv)
            V.append((x + w * u + sway, y + 0.05 * math.sin(u * math.pi * 1.5 + j * 0.4) + 0.02 * r.random(), z))
    F = [[j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i] for j in range(nv) for i in range(nu)]
    me, _ = mesh_from("banner", np.asarray(V) + P.o, F, smooth=True)
    me.materials.append(M["banner_red"] if red else M["banner_white"])
    me.materials.append(M["banner_white"] if red else M["banner_red"])
    # a stripe down the middle in the other colour
    mi = [1 if 2 <= (k % nu) <= 3 else 0 for k in range(len(F))]
    me.polygons.foreach_set("material_index", mi)
    ob = bpy.data.objects.new("banner", me)
    P.c.objects.link(ob)


# ---------------------------------------------------------------- lift parts

def pylon(coll, top, clear, side, M):
    """A steel lattice tower whose crossarm carries both cables."""
    side = np.asarray(side, dtype=np.float64)
    fwd = np.array([-side[1], side[0], 0.0])
    zt = top[2] - 0.4
    zb = top[2] - clear - 1.5
    base = np.array([top[0], top[1], zb])
    hb, ht = 1.6 + clear * 0.03, 0.55
    legs = []
    for a, b in ((1, 1), (1, -1), (-1, -1), (-1, 1)):
        p0 = base + a * hb * side + b * hb * fwd
        p1 = np.array([top[0], top[1], zt]) + a * ht * side + b * ht * fwd
        legs.append((p0, p1))
        me = tube("leg", [p0, p1], 0.13, 6)
        me.materials.append(M["steel_dark"])
        coll.objects.link(bpy.data.objects.new("leg", me))
    n = max(2, int(clear / 3.2))
    for k in range(n):
        f0, f1 = k / n, (k + 1) / n
        for i in range(4):
            a0 = legs[i][0] + (legs[i][1] - legs[i][0]) * f0
            b1 = legs[(i + 1) % 4][0] + (legs[(i + 1) % 4][1] - legs[(i + 1) % 4][0]) * f1
            me = tube("brace", [a0, b1], 0.05, 4)
            me.materials.append(M["steel_dark"])
            coll.objects.link(bpy.data.objects.new("brace", me))
    c = np.array([top[0], top[1], zt + 0.2])
    me = tube("arm", [c - side * 4.0, c + side * 4.0], 0.16, 6)
    me.materials.append(M["steel_dark"])
    coll.objects.link(bpy.data.objects.new("arm", me))
    for s in (-3.2, 3.2):
        p = c + side * s
        ob = box("sheaves", p[0] - 0.25, p[0] + 0.25, p[1] - 1.4, p[1] + 1.4, p[2] + 0.1, p[2] + 0.45, M["steel"], coll)
        ob.rotation_mode = "XYZ"


def cabin(coll, p, d, M, seed=0):
    """An orange-red gondola cabin hanging from its grip at p."""
    yaw = math.atan2(d[1], d[0])
    e = bpy.data.objects.new("cabin", None)
    e.location = tuple(p)
    e.rotation_euler = (0, 0, yaw)
    coll.objects.link(e)

    def part(ob):
        ob.parent = e
        return ob

    hang = 2.9
    z1 = -hang
    W2, D2 = 1.2, 1.05
    part(box("cab_low", -W2, W2, -D2, D2, z1 - 2.45, z1 - 1.3, M["cabin_red"], coll, bevel=0.38, segs=5))
    part(box("cab_glass", -W2 + 0.03, W2 - 0.03, -D2 + 0.03, D2 - 0.03, z1 - 1.36, z1 - 0.34, M["glass_thin"], coll, bevel=0.12, segs=3))
    for sx in (-1, 1):
        for sy in (-1, 1):
            part(box("cab_post", sx * (W2 - 0.04) - 0.07, sx * (W2 - 0.04) + 0.07, sy * (D2 - 0.04) - 0.07, sy * (D2 - 0.04) + 0.07, z1 - 1.36, z1 - 0.34, M["cabin_red"], coll, bevel=0.03))
        part(box("cab_mull", sx * 0.0 - 0.04, sx * 0.0 + 0.04, sx * (D2 - 0.02) - 0.03, sx * (D2 - 0.02) + 0.03, z1 - 1.36, z1 - 0.34, M["cabin_red"], coll))
    part(box("cab_seat", -W2 + 0.2, W2 - 0.2, -D2 + 0.2, D2 - 0.2, z1 - 1.75, z1 - 1.3, M["black"], coll))
    part(box("cab_roof", -W2 - 0.02, W2 + 0.02, -D2 - 0.02, D2 + 0.02, z1 - 0.38, z1 - 0.08, M["cabin_red"], coll, bevel=0.18, segs=4))
    part(box("cab_cap", -0.55, 0.55, -0.45, 0.45, z1 - 0.12, z1 + 0.05, M["cabin_white"], coll, bevel=0.08, segs=3))
    me = tube("hanger", [(0, 0, z1), (0.0, 0.0, -1.0), (0.45, 0.0, -0.35), (0.45, 0.0, 0.0)], 0.07, 6)
    me.materials.append(M["cabin_white"])
    part(add := bpy.data.objects.new("hanger", me))
    coll.objects.link(add)
    part(box("grip", 0.1, 0.6, -0.12, 0.12, -0.15, 0.12, M["steel_dark"], coll))
