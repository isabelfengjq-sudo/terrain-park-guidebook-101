"""The two A-frame racks with 90s skis, poles and snowboards.

Graphics are original: neon bases, bolts, stars, zigzags. No real brands.
Every part is built straight into world space, so nothing relies on object
transforms.
"""
import math
import os

import bpy
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from kit import blob, box, mesh_from, new_mat, finish, principled, N, tube

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, "out", "tex")
FONTS = os.path.join(HERE, "fonts")

# where each rack stands: centre (x, y), yaw of its long axis in degrees
RACKS = {"ski": ((-2.55, 4.7), 28.0), "board": ((2.55, 4.7), -28.0)}
RACK_BORDER = {"ski": (0.0, 0.55, 0.0, 0.62), "board": (0.45, 1.0, 0.0, 0.62)}

INK = "#241b36"


def lin(hexcol):
    h = hexcol.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c)


def plastic(name, hexcol, rough=0.32):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m, nt = new_mat(name)
    finish(nt, principled(nt, lin(hexcol), rough, **{"Coat Weight": 0.3}).outputs[0], haze=False)
    return m


def graphic_mat(name, path):
    m, nt = new_mat(name)
    img = bpy.data.images.load(path)
    uv = N(nt, "ShaderNodeUVMap", uv_map="UVMap").outputs["UV"]
    tex = N(nt, "ShaderNodeTexImage", {"Vector": uv})
    tex.image = img
    tex.interpolation = "Cubic"
    b = principled(nt, tex.outputs["Color"], 0.28, **{"Coat Weight": 0.8, "Coat Roughness": 0.06})
    finish(nt, b.outputs[0], haze=False)
    return m


# ------------------------------------------------------------------ textures

def _font(name, size):
    from fontTools.ttLib import TTFont

    os.makedirs(TEX, exist_ok=True)
    ttf = os.path.join(TEX, f"{name}.ttf")
    if not os.path.exists(ttf):
        src = os.path.join(FONTS, name.lower(), "files", f"{name.lower()}-latin-400-normal.woff2")
        f = TTFont(src)
        f.flavor = None
        f.save(ttf)
    return ImageFont.truetype(ttf, size)


def _rotated_text(img, text, font, centre, fill, stroke=None, sw=0):
    """Text running along the length of the item (bottom to top)."""
    d = ImageDraw.Draw(img)
    bb = d.textbbox((0, 0), text, font=font, stroke_width=sw)
    w, h = bb[2] - bb[0] + 20, bb[3] - bb[1] + 20
    t = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(t).text((10 - bb[0], 10 - bb[1]), text, font=font, fill=fill, stroke_width=sw, stroke_fill=stroke)
    t = t.rotate(90, expand=True, resample=Image.BICUBIC)
    img.alpha_composite(t, (int(centre[0] - t.width / 2), int(centre[1] - t.height / 2)))


def ski_texture(style):
    """Top sheet, tip at the top of the image; width maps to the ski's width."""
    Wd, H = 160, 2400
    base = {"flame": "#ff5a1f", "star": "#ff3d9a", "zigzag": "#00b3a7", "volt": "#5b2a86"}[style]
    img = Image.new("RGBA", (Wd, H), base)
    d = ImageDraw.Draw(img)
    y = lambda s: int(H * (1 - s))  # s: 0 tail .. 1 tip
    if style == "flame":
        d.rectangle([Wd * 0.39, 0, Wd * 0.61, H], fill="#ffd400")
        for x0 in (0.12, 0.8):
            d.rectangle([Wd * x0, 0, Wd * (x0 + 0.08), H], fill="#5b2a86")
        for i in range(3):
            s = 0.8 - i * 0.045
            d.polygon([(0, y(s)), (Wd, y(s + 0.03)), (Wd, y(s + 0.015)), (0, y(s - 0.015))], fill="#ffd400")
    elif style == "star":
        cx, cy, r = Wd / 2, y(0.8), Wd * 0.42
        pts = []
        for i in range(10):
            a = math.pi / 5 * i - math.pi / 2
            rr = r if i % 2 == 0 else r * 0.45
            pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr * 1.25))
        d.polygon(pts, fill="#2b2d6e")
        d.rectangle([Wd * 0.47, y(0.74), Wd * 0.53, y(0.16)], fill="#fff4f8")
        d.rectangle([0, y(0.12), Wd, y(0.1)], fill="#2b2d6e")
        d.rectangle([0, y(0.09), Wd, y(0.085)], fill="#ffd400")
    elif style == "zigzag":
        d.rectangle([0, 0, Wd, y(0.82)], fill="#ffd400")

        def zig(s, col, h=0.012):
            pts = [(0, y(s))]
            for i in range(9):
                pts.append((Wd * i / 8, y(s + (h if i % 2 else 0))))
            pts += [(Wd, y(s - h)), (0, y(s - h))]
            d.polygon(pts, fill=col)

        zig(0.82, "#00b3a7", 0.014)
        zig(0.34, INK)
        zig(0.315, "#ffffff")
        zig(0.29, INK)
    elif style == "volt":
        d.rectangle([0, 0, Wd, y(0.86)], fill="#ff3d9a")
        pts = [(Wd / 2, y(0.84))]
        for i, s in enumerate(np.linspace(0.78, 0.12, 8)):
            pts.append((Wd / 2 + (0.18 if i % 2 == 0 else -0.18) * Wd, y(s)))
        d.line(pts, fill="#c6e600", width=14, joint="curve")
    # factory gloss band and a small model name near the tail
    _rotated_text(img, "TP-101", _font("Bungee", 34), (Wd * 0.5, y(0.2)), (255, 255, 255, 200))
    path = os.path.join(TEX, f"ski_{style}.png")
    img.convert("RGB").save(path)
    return path


def board_texture(style):
    Wd, H = 400, 2400
    base = {"bolt": "#ff3b5c", "script": "#f4efe4", "block": "#e4e8ee", "memphis": "#5b2a86"}[style]
    img = Image.new("RGBA", (Wd, H), base)
    d = ImageDraw.Draw(img)
    y = lambda s: int(H * (1 - s))
    X = lambda f: int(Wd * (0.5 + f))
    if style == "bolt":
        pts = [(X(0.05), y(0.86)), (X(-0.33), y(0.5)), (X(0.03), y(0.5)), (X(-0.18), y(0.14)),
               (X(0.33), y(0.55)), (X(-0.02), y(0.55)), (X(0.25), y(0.86))]
        d.polygon(pts, fill="#ffd400", outline=INK, width=8)
    elif style == "script":
        d.line([(X(0.3), y(0.86)), (X(-0.3), y(0.62)), (X(0.3), y(0.4)), (X(-0.3), y(0.14))], fill="#d7263d", width=18, joint="curve")
        _rotated_text(img, "Park", _font("Shrikhand", 132), (X(0.04), y(0.505)), "#d7263d")
        d.ellipse([X(-0.07), y(0.9) - 28, X(0.07), y(0.9) + 28], fill="#2b2d6e")
    elif style == "block":
        d.rectangle([0, 0, Wd, y(0.86)], fill="#ffd400")
        d.rectangle([0, y(0.86), Wd, y(0.845)], fill="#6a2c91")
        _rotated_text(img, "101", _font("Bungee", 140), (X(0.03), y(0.505)), "#22305e", "#ffd400", 6)
    elif style == "memphis":
        r = np.random.default_rng(4)
        for s in np.linspace(0.12, 0.88, 7):
            cx, cy = X(r.uniform(-0.32, 0.32)), y(s)
            a = r.uniform(0, math.tau)
            tri = [(cx + 46 * math.cos(a + k * 2.094), cy + 46 * math.sin(a + k * 2.094)) for k in range(3)]
            d.polygon(tri, fill="#00b3a7")
        for s in (0.82, 0.6, 0.38, 0.18):
            pts = [(X(-0.4) + i * 22, y(s) + (16 if i % 2 else -16)) for i in range(15)]
            d.line(pts, fill="#ffd400", width=12, joint="curve")
        for i in range(16):
            cx, cy = X(((i * 0.23) % 0.8) - 0.4), y(0.1 + i * 0.05)
            d.ellipse([cx - 12, cy - 12, cx + 12, cy + 12], fill="#ff3d9a")
    path = os.path.join(TEX, f"board_{style}.png")
    img.convert("RGB").save(path)
    return path


# ------------------------------------------------------------------ geometry

def _frame(origin, along, top):
    """Matrix columns: x across, y = -top normal, z = along."""
    z = np.asarray(along, float)
    z /= np.linalg.norm(z)
    n = np.asarray(top, float)
    n = n - z * np.dot(n, z)
    n /= np.linalg.norm(n)
    x = np.cross(-n, z)
    x /= np.linalg.norm(x)
    return np.asarray(origin, float), x, -n, z


def _to_world(F, pts):
    o, x, y, z = F
    p = np.asarray(pts, float).reshape(-1, 3)
    return o + p[:, :1] * x + p[:, 1:2] * y + p[:, 2:3] * z


def _plank(F, L, width_fn, bend_fn, thick_fn, mats, name, coll, n=140):
    """A ski or board: top sheet (uv mapped), sidewalls, base."""
    s = np.linspace(0, 1, n)
    hw = width_fn(s) / 2
    bend = bend_fn(s)  # offset toward the top (-y)
    th = thick_fn(s)
    k = 5  # points across the top sheet
    V, UV = [], []
    for i in range(n):
        z = s[i] * L
        for j in range(k):
            f = j / (k - 1)
            xx = (f * 2 - 1) * hw[i]
            dome = 0.25 * th[i] * (1 - (f * 2 - 1) ** 2)
            V.append((xx, -bend[i] - th[i] - dome, z))
            UV.append((f, s[i]))
        V.append((hw[i], -bend[i], z))
        UV.append((1, s[i]))
        V.append((-hw[i], -bend[i], z))
        UV.append((0, s[i]))
    R = k + 2
    F_, M = [], []
    for i in range(n - 1):
        a, b = i * R, (i + 1) * R
        for j in range(k - 1):
            F_.append([a + j, a + j + 1, b + j + 1, b + j])
            M.append(0)
        F_.append([a + k - 1, a + k, b + k, b + k - 1])  # right wall
        M.append(1)
        F_.append([a + k, a + k + 1, b + k + 1, b + k])  # base
        M.append(2)
        F_.append([a + k + 1, a, b, b + k + 1])  # left wall
        M.append(1)
    F_.append([R * (n - 1) + j for j in range(R)][::-1])
    M.append(1)
    F_.append(list(range(R)))
    M.append(1)
    me, flat = mesh_from(name, _to_world(F, V), F_, smooth=True)
    uv = me.uv_layers.new(name="UVMap")
    uv.data.foreach_set("uv", np.asarray(UV, np.float32)[flat].ravel())
    for m in mats:
        me.materials.append(m)
    me.polygons.foreach_set("material_index", M)
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return ob


def _part(F, coll, name, x0, x1, y0, y1, z0, z1, mat, bevel=0.006):
    """A small rounded block in the item's own frame (y negative = above the top sheet)."""
    ob = box(name, x0, x1, y0, y1, z0, z1, mat, None, bevel=bevel, segs=2)
    me = ob.data
    co = np.zeros(len(me.vertices) * 3)
    me.vertices.foreach_get("co", co)
    me.vertices.foreach_set("co", _to_world(F, co.reshape(-1, 3)).ravel())
    me.update()
    coll.objects.link(ob)
    return ob


SKI_L = 1.95


def ski_width(s):
    tail, waist, shovel = 0.084, 0.066, 0.094
    w = np.interp(s, [0, 0.05, 0.48, 0.86, 0.93, 0.975, 1.0], [tail * 0.86, tail, waist, shovel, shovel * 0.9, shovel * 0.55, 0.012])
    return w


def ski_bend(s):
    return 0.075 * np.clip((s - 0.86) / 0.14, 0, 1) ** 2 + 0.012 * np.clip((0.04 - s) / 0.04, 0, 1) ** 2


def ski_thick(s):
    return 0.008 + 0.012 * np.sin(np.clip(s, 0, 1) * math.pi) ** 0.6


SKI_BINDING = {"flame": "#f4efe4", "star": "#2b2d6e", "zigzag": "#2a2a33", "volt": "#c6e600"}
SKI_ACCENT = {"flame": "#5b2a86", "star": "#ffd400", "zigzag": "#ffd400", "volt": "#ff3d9a"}


def ski(coll, style, F, name):
    top = graphic_mat(f"ski_{style}", ski_texture(style))
    wall = plastic("ski_wall", "#1b1b22")
    base = plastic("ptex", "#0c0c10", 0.4)
    _plank(F, SKI_L, ski_width, ski_bend, ski_thick, [top, wall, base], name, coll)
    # step-in binding: heel unit, toe unit, plate, brake arms
    bc = plastic(f"bind_{style}", SKI_BINDING[style], 0.3)
    ac = plastic(f"bacc_{style}", SKI_ACCENT[style], 0.3)
    dark = plastic("bind_dark", "#16161c", 0.45)
    mid = SKI_L * 0.46
    t = 0.02
    _part(F, coll, "plate", -0.028, 0.028, -t - 0.008, -t + 0.002, mid - 0.15, mid + 0.14, dark, 0.002)
    _part(F, coll, "toe", -0.033, 0.033, -t - 0.055, -t + 0.002, mid + 0.15, mid + 0.25, bc, 0.012)
    _part(F, coll, "toecap", -0.02, 0.02, -t - 0.062, -t - 0.05, mid + 0.17, mid + 0.22, ac, 0.005)
    _part(F, coll, "heel", -0.036, 0.036, -t - 0.075, -t + 0.002, mid - 0.32, mid - 0.17, bc, 0.014)
    _part(F, coll, "lever", -0.014, 0.014, -t - 0.11, -t - 0.06, mid - 0.36, mid - 0.24, dark, 0.006)
    _part(F, coll, "heelcap", -0.022, 0.022, -t - 0.08, -t - 0.07, mid - 0.3, mid - 0.2, ac, 0.004)
    for sx in (-1, 1):
        _part(F, coll, "brake", sx * 0.04 - 0.004, sx * 0.04 + 0.004, -t - 0.012, 0.012, mid - 0.2, mid - 0.13, dark, 0.002)


def poles(coll, foot, lean_dir, up, colour="#ffd400"):
    shaft = plastic("pole_shaft", colour, 0.25)
    grip = plastic("pole_grip", "#16161c", 0.6)
    cap = plastic("pole_cap", "#ff3d9a", 0.35)
    basket = plastic("pole_basket", "#ff3d9a", 0.4)
    strap = plastic("pole_strap", "#00b3a7", 0.6)
    for i, off in enumerate((-0.03, 0.035)):
        a = np.asarray(foot, float) + np.asarray(lean_dir, float) * off
        d = np.asarray(up, float)
        d = d / np.linalg.norm(d)
        b = a + d * 1.22
        for (p0, p1, r, m) in ((a, a + d * 1.04, 0.0095, shaft), (a + d * 1.04, b, 0.017, grip), (b, b + d * 0.012, 0.018, cap)):
            me = tube("pole", [p0, p1], r, 10)
            me.materials.append(m)
            coll.objects.link(bpy.data.objects.new("pole", me))
        me = tube("tip", [a - d * 0.02, a], [0.002, 0.008], 6)
        me.materials.append(grip)
        coll.objects.link(bpy.data.objects.new("tip", me))
        c = a + d * 0.1
        side = np.cross(d, [0, 0, 1.0])
        side /= np.linalg.norm(side)
        w = np.cross(d, side)
        ring = [c + 0.05 * (math.cos(k / 16 * math.tau) * side + math.sin(k / 16 * math.tau) * w) for k in range(17)]
        me = tube("basket", ring, 0.006, 6, cap=False)
        me.materials.append(basket)
        coll.objects.link(bpy.data.objects.new("basket", me))
        loop = [b - d * 0.02 + 0.03 * (math.sin(k / 12 * math.pi) * (side * (1 if i else -1)) - math.cos(k / 12 * math.pi) * d) - d * 0.03 for k in range(13)]
        me = tube("strap", loop, 0.006, 5, cap=False)
        me.materials.append(strap)
        coll.objects.link(bpy.data.objects.new("strap", me))


BOARD_L = 1.56


def board_width(s):
    return np.interp(s, [0, 0.015, 0.08, 0.5, 0.86, 0.94, 0.985, 1.0], [0.2, 0.25, 0.285, 0.245, 0.29, 0.27, 0.18, 0.06])


def board_bend(s):
    return 0.07 * np.clip((s - 0.86) / 0.14, 0, 1) ** 2 + 0.035 * np.clip((0.08 - s) / 0.08, 0, 1) ** 2


def board_thick(s):
    return 0.006 + 0.008 * np.sin(np.clip(s, 0, 1) * math.pi) ** 0.5


BOARD_COLS = {
    "bolt": ("#241b36", "#241b36", "#ffd400"),
    "script": ("#2b2d6e", "#2b2d6e", "#d7263d"),
    "block": ("#241b36", "#6a2c91", "#00b3a7"),
    "memphis": ("#241b36", "#00b3a7", "#ff3d9a"),
}


def board_binding(coll, F, s, angle, style):
    plate_c, high_c, strap_c = BOARD_COLS[style]
    plate = plastic(f"bplate_{style}", plate_c, 0.45)
    high = plastic(f"bhigh_{style}", high_c, 0.35)
    strap = plastic(f"bstrap_{style}", strap_c, 0.45)
    disc = plastic("bdisc", "#9aa3ad", 0.3)
    o, x, y, z = F
    c = o + z * (BOARD_L * s) + y * (-0.014)
    a = math.radians(angle)
    bx = x * math.cos(a) + z * math.sin(a)  # binding's own across axis
    bz = -x * math.sin(a) + z * math.cos(a)
    G = (c, bx, y, bz)
    _part(G, coll, "bdisc", -0.05, 0.05, -0.012, 0.0, -0.05, 0.05, disc, 0.01)
    _part(G, coll, "bbase", -0.13, 0.13, -0.02, -0.004, -0.06, 0.06, plate, 0.01)
    for sx in (-1, 1):
        _part(G, coll, "bwall", sx * 0.12 - 0.012, sx * 0.12 + 0.012, -0.06, -0.004, -0.07, 0.07, plate, 0.006)
    # highback, standing off the heel edge
    # highback: a curved plate standing off the heel edge
    V, Fh = [], []
    nk = 10
    for k in range(nk + 1):
        ang = math.radians(-75 + 150 * k / nk)
        for (rad, lift) in ((0.11, 0.0), (0.095, 0.19)):
            for th in (0.0, 0.012):
                p = G[0] + G[1] * ((rad + th) * math.sin(ang)) + G[3] * (-0.035 - (rad + th) * math.cos(ang)) + G[2] * (-0.02 - lift)
                V.append(p)
    for k in range(nk):
        a, b = 4 * k, 4 * (k + 1)
        Fh += [[a, b, b + 2, a + 2], [a + 1, a + 3, b + 3, b + 1], [a + 2, b + 2, b + 3, a + 3], [a, a + 1, b + 1, b]]
    Fh += [[0, 2, 3, 1], [4 * nk, 4 * nk + 1, 4 * nk + 3, 4 * nk + 2]]
    me, _ = mesh_from("highback", V, Fh, smooth=True)
    me.materials.append(high)
    coll.objects.link(bpy.data.objects.new("highback", me))
    # ankle strap and toe strap: arches across the binding
    for zoff, h, r in ((-0.0, 0.085, 0.022), (0.075, 0.06, 0.016)):
        arch = [G[0] + G[3] * zoff + G[1] * (0.12 * math.cos(math.pi * k / 10)) + G[2] * (-0.02 - h * math.sin(math.pi * k / 10)) for k in range(11)]
        me = tube("strap", arch, r, 8, cap=False)
        me.materials.append(strap)
        coll.objects.link(bpy.data.objects.new("strap", me))


def board(coll, style, F, name):
    top = graphic_mat(f"board_{style}", board_texture(style))
    wall = plastic("board_wall", "#1b1b22")
    base = plastic("ptex", "#0c0c10", 0.4)
    _plank(F, BOARD_L, board_width, board_bend, board_thick, [top, wall, base], name, coll)
    board_binding(coll, F, 0.66, -12, style)
    board_binding(coll, F, 0.35, 8, style)


# ---------------------------------------------------------------------- rack

def beam(coll, p0, p1, w, h, mat, name="beam", up=(0, 0, 1)):
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
    z = p1 - p0
    L = np.linalg.norm(z)
    z /= L
    u = np.asarray(up, float)
    if abs(np.dot(u, z)) > 0.95:
        u = np.array([1.0, 0, 0])
    x = np.cross(u, z)
    x /= np.linalg.norm(x)
    y = np.cross(z, x)
    F = (p0, x, y, z)
    return _part(F, coll, name, -w / 2, w / 2, -h / 2, h / 2, 0, L, mat, 0.008)


def build_rack(coll, side, height, M, glow=False):
    (cx, cy), yaw = RACKS[side]
    a = math.radians(yaw)
    ax = np.array([math.cos(a), math.sin(a), 0.0])  # along the rack
    fr = np.array([math.sin(a), -math.cos(a), 0.0])  # toward the front (camera side)
    up = np.array([0, 0, 1.0])
    gz = float(height(cx, cy))
    C = np.array([cx, cy, gz])
    P = lambda u, v, w: C + ax * u + fr * v + up * w  # rack coordinates
    wood = M["wood_rack"]
    half = 1.38
    top_z = 1.22
    leg_y = 0.56

    # A-frames, top rail, kick rail
    for u in (-half + 0.12, half - 0.12):
        for s in (-1, 1):
            beam(coll, P(u, s * leg_y, -0.25), P(u, s * 0.02, top_z), 0.085, 0.085, wood, "leg", up=ax)
        beam(coll, P(u, -leg_y * 0.62, 0.42), P(u, leg_y * 0.62, 0.42), 0.07, 0.05, wood, "brace", up=up)
    beam(coll, P(-half, 0, top_z), P(half, 0, top_z), 0.09, 0.12, wood, "toprail", up=up)
    beam(coll, P(-half + 0.05, 0.47, 0.12), P(half - 0.05, 0.47, 0.12), 0.06, 0.08, wood, "kickrail", up=up)
    beam(coll, P(-half + 0.05, -0.47, 0.12), P(half - 0.05, -0.47, 0.12), 0.06, 0.08, wood, "backrail", up=up)

    # gear leaning on the front of the top rail
    contact_y = 0.06
    foot_y = 0.62
    foot_z = -0.06
    if side == "ski":
        items = [(-1.02, "volt"), (-0.55, "star"), (-0.08, "zigzag"), (0.3, "poles"), (0.72, "flame")]
    else:
        items = [(-0.93, "memphis"), (-0.31, "block"), (0.31, "script"), (0.93, "bolt")]
    r = np.random.default_rng(7 if side == "ski" else 9)
    for k, (u, style) in enumerate(items):
        if style == "poles":
            foot = P(u, foot_y - 0.08, foot_z)
            topc = P(u + 0.04, contact_y, top_z + 0.06)
            poles(coll, foot, ax, topc - foot)
            continue
        if side == "ski":
            for j, du in enumerate((-0.052, 0.052)):
                du2 = du + r.normal(0, 0.006)
                foot = P(u + du2, foot_y - 0.01 * j, foot_z)
                topc = P(u + du2 * 1.25 + 0.015, contact_y, top_z + 0.065)
                F = _frame(foot, topc - foot, fr)
                ski(coll, style, F, f"ski_{style}_{j}")
        else:
            foot = P(u + r.normal(0, 0.01), foot_y + 0.02, foot_z)
            topc = P(u + r.normal(0, 0.02), contact_y + 0.01, top_z + 0.06)
            F = _frame(foot, topc - foot, fr)
            board(coll, style, F, f"board_{style}")

    # snow: cap on the top rail, drifts round the legs and along the front
    snow = M["snow"]
    rail_snow = box("railsnow", -half + 0.03, half - 0.03, -0.06, 0.06, top_z + 0.06, top_z + 0.12, snow, None, bevel=0.03, segs=3)
    me = rail_snow.data
    co = np.zeros(len(me.vertices) * 3)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    me.vertices.foreach_set("co", (C + co[:, :1] * ax + co[:, 1:2] * fr + co[:, 2:3] * up).ravel())
    me.update()
    coll.objects.link(rail_snow)
    drifts = []
    for k, (u, v, rx, ry, rz) in enumerate((
        (-half + 0.12, -0.55, 0.42, 0.3, 0.2), (-half + 0.12, 0.55, 0.4, 0.3, 0.16),
        (half - 0.12, -0.55, 0.42, 0.3, 0.2), (half - 0.12, 0.55, 0.4, 0.3, 0.16),
        (-0.7, 0.66, 0.55, 0.22, 0.12), (0.0, 0.68, 0.6, 0.22, 0.13), (0.7, 0.66, 0.55, 0.22, 0.12),
    )):
        p = P(u, v, -0.04)
        meb = blob("drift", p, (rx, ry, rz), seed=200 + k + (0 if side == "ski" else 50), rough=0.3)
        # orient the ellipsoid with the rack
        co = np.zeros(len(meb.vertices) * 3)
        meb.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3) - p
        rot = np.stack([ax, fr, up], axis=1)
        meb.vertices.foreach_set("co", (p + co @ rot.T).ravel())
        meb.update()
        meb.materials.append(snow)
        ob = bpy.data.objects.new("drift", meb)
        coll.objects.link(ob)
        drifts.append(ob)
        if glow:
            ob.is_holdout = True

    # ground that only catches shadows (or, for the glow copy, hides
    # whatever is below the snow line)
    g = box("catcher", -3.2, 3.2, -2.4, 2.2, -0.02, 0.0, M["catcher"], None)
    me = g.data
    co = np.zeros(len(me.vertices) * 3)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    me.vertices.foreach_set("co", (C + co[:, :1] * ax + co[:, 1:2] * fr + co[:, 2:3] * up).ravel())
    me.update()
    coll.objects.link(g)
    if glow:
        g.is_holdout = True
    else:
        g.is_shadow_catcher = True
