"""Mesh and material helpers shared by the scene modules."""
import math

import bpy
import numpy as np

MAT: dict = {}
HAZE = {"color": (0.2, 0.3, 0.46), "dist": 9000.0}


# ------------------------------------------------------------------- objects

def collection(sc, name):
    c = bpy.data.collections.new(name)
    sc.collection.children.link(c)
    return c


def mesh_from(name, verts, faces, smooth=False):
    verts = np.asarray(verts, dtype=np.float32).reshape(-1, 3)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(verts))
    me.vertices.foreach_set("co", verts.ravel())
    if isinstance(faces, np.ndarray):
        nf, k = faces.shape
        flat = faces.ravel()
        starts = np.arange(nf, dtype=np.int64) * k
    else:
        flat = np.concatenate([np.asarray(f, dtype=np.int64) for f in faces])
        sizes = np.array([len(f) for f in faces])
        starts = np.concatenate([[0], np.cumsum(sizes)[:-1]])
        nf = len(faces)
    me.loops.add(len(flat))
    me.loops.foreach_set("vertex_index", flat.astype(np.int32))
    me.polygons.add(nf)
    me.polygons.foreach_set("loop_start", starts.astype(np.int32))
    me.update(calc_edges=True)
    me.validate()
    if smooth:
        me.shade_smooth()
    return me, flat


def add_object(coll, me_or_obj, mat=None, name=None):
    if isinstance(me_or_obj, bpy.types.Object):
        ob = me_or_obj
    else:
        ob = bpy.data.objects.new(name or me_or_obj.name, me_or_obj)
    if mat is not None and ob.data is not None and len(ob.data.materials) == 0:
        ob.data.materials.append(mat)
    coll.objects.link(ob)
    return ob


def grid_mesh(name, X, Y, Z, mask=None, uv=None):
    ny, nx = X.shape
    verts = np.stack([X, Y, Z], axis=-1).reshape(-1, 3)
    idx = np.arange(ny * nx).reshape(ny, nx)
    q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], axis=-1).reshape(-1, 4)
    me, flat = mesh_from(name, verts, q, smooth=True)
    if mask is not None:
        a = me.color_attributes.new("mask", "FLOAT_COLOR", "POINT")
        a.data.foreach_set("color", mask.reshape(-1, 4).astype(np.float32).ravel())
    if uv is not None:
        u = me.uv_layers.new(name="UVMap")
        per_loop = uv.reshape(-1, 2)[flat]
        u.data.foreach_set("uv", per_loop.astype(np.float32).ravel())
    return bpy.data.objects.new(name, me)


def box(name, x0, x1, y0, y1, z0, z1, mat=None, coll=None, bevel=0.0, segs=2):
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
         (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    f = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
    me, _ = mesh_from(name, v, f)
    ob = bpy.data.objects.new(name, me)
    if mat is not None:
        me.materials.append(mat)
    if bevel > 0:
        m = ob.modifiers.new("bevel", "BEVEL")
        m.width = bevel
        m.segments = segs
        m.limit_method = "ANGLE"
        me.shade_smooth()
        ob.modifiers.new("ws", "WEIGHTED_NORMAL") if segs > 1 else None
    if coll is not None:
        coll.objects.link(ob)
    return ob


def prism(name, profile, y0, y1, mat=None, coll=None):
    """Extrude a closed (x, z) profile from y0 to y1."""
    n = len(profile)
    v = [(x, y0, z) for x, z in profile] + [(x, y1, z) for x, z in profile]
    f = [list(range(n))[::-1], list(range(n, 2 * n))]
    f += [[k, (k + 1) % n, n + (k + 1) % n, n + k] for k in range(n)]
    me, _ = mesh_from(name, v, f)
    ob = bpy.data.objects.new(name, me)
    if mat is not None:
        me.materials.append(mat)
    if coll is not None:
        coll.objects.link(ob)
    return ob


def tube(name, pts, radius, sides=8, cap=True):
    pts = [np.asarray(p, dtype=np.float64) for p in pts]
    V, F = [], []
    n = len(pts)
    for i, p in enumerate(pts):
        t = pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]
        t /= np.linalg.norm(t)
        a = np.array([0, 0, 1.0]) if abs(t[2]) < 0.9 else np.array([1.0, 0, 0])
        u = np.cross(t, a)
        u /= np.linalg.norm(u)
        w = np.cross(t, u)
        r = radius[i] if hasattr(radius, "__len__") else radius
        for k in range(sides):
            ang = 2 * math.pi * k / sides
            V.append(p + r * (math.cos(ang) * u + math.sin(ang) * w))
    for i in range(n - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            F.append([a, b, b + sides, a + sides])
    if cap:
        F.append(list(range(sides))[::-1])
        F.append([(n - 1) * sides + k for k in range(sides)])
    me, _ = mesh_from(name, V, F, smooth=True)
    return me


def blob(name, c, r, seed=0, rough=0.18, flat=True, res=(24, 14)):
    """A lumpy ellipsoid of snow; flattened underneath so it sits on the ground."""
    from noise import Noise

    nz = Noise(abs(int(seed)))
    nu, nv = res
    V = []
    for j in range(nv + 1):
        th = math.pi * j / nv
        for i in range(nu):
            ph = 2 * math.pi * i / nu
            x, y, z = math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th)
            k = 1 + rough * float(nz.fbm(x * 1.7 + 3, y * 1.7 + z * 1.3, 3))
            if flat and z < 0:
                z *= 0.15
            V.append((c[0] + r[0] * x * k, c[1] + r[1] * y * k, c[2] + r[2] * z * k))
    F = []
    for j in range(nv):
        for i in range(nu):
            a, b = j * nu + i, j * nu + (i + 1) % nu
            F.append([a, a + nu, b + nu, b])
    me, _ = mesh_from(name, V, F, smooth=True)
    return me


def rounded_snow(*a, **k):
    return blob(*a, **k)


# ----------------------------------------------------------------- materials

def _sock(nt, nd, key):
    return nd.inputs[key]


def N(nt, kind, ins=None, **attrs):
    nd = nt.nodes.new(kind)
    for k, v in attrs.items():
        setattr(nd, k, v)
    for k, v in (ins or {}).items():
        s = nd.inputs[k]
        if isinstance(v, bpy.types.NodeSocket):
            nt.links.new(v, s)
        else:
            if s.type == "RGBA" and len(v) == 3:
                v = (*v, 1.0)
            s.default_value = v
    return nd


def math_(nt, op, a, b=0.0, clamp=False):
    return N(nt, "ShaderNodeMath", {0: a, 1: b}, operation=op, use_clamp=clamp).outputs[0]


def mixc(nt, f, a, b):
    nd = nt.nodes.new("ShaderNodeMix")
    nd.data_type = "RGBA"
    for i, v in ((0, f), (6, a), (7, b)):
        s = nd.inputs[i]
        if isinstance(v, bpy.types.NodeSocket):
            nt.links.new(v, s)
        else:
            s.default_value = (*v, 1.0) if (i != 0 and len(v) == 3) else v
    return nd.outputs[2]


def ramp(nt, v, a, b):
    return N(nt, "ShaderNodeMapRange", {"Value": v, "From Min": a, "From Max": b}, interpolation_type="SMOOTHSTEP").outputs["Result"]


def noise(nt, vec, scale, detail=3.0, rough=0.55, out="Fac"):
    ins = {"Scale": scale, "Detail": detail, "Roughness": rough}
    if vec is not None:
        ins["Vector"] = vec
    return N(nt, "ShaderNodeTexNoise", ins).outputs[out]


def new_mat(name):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    for nd in list(nt.nodes):
        nt.nodes.remove(nd)
    MAT[name] = m
    return m, nt


def finish(nt, shader, haze=True):
    """Aerial perspective: fade toward the horizon sky with distance."""
    out = N(nt, "ShaderNodeOutputMaterial")
    if not haze:
        nt.links.new(shader, out.inputs["Surface"])
        return
    cam = N(nt, "ShaderNodeCameraData")
    d = math_(nt, "DIVIDE", cam.outputs["View Distance"], -HAZE["dist"])
    f = math_(nt, "SUBTRACT", 1.0, math_(nt, "EXPONENT", d))
    lp = N(nt, "ShaderNodeLightPath")
    f = math_(nt, "MULTIPLY", f, lp.outputs["Is Camera Ray"])
    em = N(nt, "ShaderNodeEmission", {"Color": HAZE["color"], "Strength": 1.0})
    mix = N(nt, "ShaderNodeMixShader", {0: f, 1: shader, 2: em.outputs[0]})
    nt.links.new(mix.outputs[0], out.inputs["Surface"])


def principled(nt, col, rough=0.5, **extra):
    ins = {"Base Color": col, "Roughness": rough}
    ins.update(extra)
    return N(nt, "ShaderNodeBsdfPrincipled", ins)


def simple(name, col, rough=0.5, haze=True, **extra):
    m, nt = new_mat(name)
    finish(nt, principled(nt, col, rough, **extra).outputs[0], haze)
    return m


SNOW = (0.86, 0.885, 0.93)


def make_materials():
    # ---- ground: snow, trodden path, rock and far forest from the mask
    m, nt = new_mat("ground")
    geo = N(nt, "ShaderNodeNewGeometry")
    pos = geo.outputs["Position"]
    att = N(nt, "ShaderNodeAttribute", attribute_name="mask")
    sep = N(nt, "ShaderNodeSeparateColor", {"Color": att.outputs["Color"]})
    rockm = ramp(nt, math_(nt, "ADD", sep.outputs["Red"], math_(nt, "MULTIPLY", math_(nt, "SUBTRACT", noise(nt, pos, 0.012, 5, 0.55), 0.5), 0.7)), 0.45, 0.6)
    forestm = ramp(nt, math_(nt, "ADD", sep.outputs["Green"], math_(nt, "MULTIPLY", math_(nt, "SUBTRACT", noise(nt, pos, 0.02, 5, 0.6), 0.5), 0.8)), 0.45, 0.62)
    pathm = sep.outputs["Blue"]
    snowcol = mixc(nt, noise(nt, pos, 0.05, 2), SNOW, (0.83, 0.86, 0.91))
    rockcol = mixc(nt, noise(nt, pos, 0.4, 6, 0.7), (0.05, 0.045, 0.04), (0.2, 0.185, 0.17))
    rockcol = mixc(nt, ramp(nt, noise(nt, pos, 0.05, 4), 0.56, 0.64), rockcol, (0.72, 0.74, 0.8))
    forestcol = mixc(nt, ramp(nt, noise(nt, pos, 0.25, 3), 0.45, 0.75), (0.16, 0.19, 0.2), (0.6, 0.63, 0.67))
    uv = N(nt, "ShaderNodeUVMap", uv_map="UVMap").outputs["UV"]
    uvs = N(nt, "ShaderNodeSeparateXYZ", {"Vector": uv})
    u = uvs.outputs["X"]
    # ski tracks and boot prints along the path
    groove = None
    for c in (-0.42, -0.27, 0.18, 0.33, -0.05):
        g = math_(nt, "SUBTRACT", 1.0, ramp(nt, math_(nt, "ABSOLUTE", math_(nt, "SUBTRACT", u, c)), 0.0, 0.05))
        groove = g if groove is None else math_(nt, "MAXIMUM", groove, g)
    vor = N(nt, "ShaderNodeTexVoronoi", {"Vector": N(nt, "ShaderNodeVectorMath", {0: uv, 1: (3.2, 1.6, 1.0)}, operation="MULTIPLY").outputs[0], "Randomness": 0.9})
    prints = math_(nt, "SUBTRACT", 1.0, ramp(nt, vor.outputs["Distance"], 0.12, 0.32))
    trod = math_(nt, "ADD", math_(nt, "MULTIPLY", groove, -0.6), math_(nt, "MULTIPLY", prints, -0.45))
    trod = math_(nt, "ADD", trod, math_(nt, "MULTIPLY", noise(nt, uv, 6.0, 4), 0.6))
    ripple_v = N(nt, "ShaderNodeVectorMath", {0: pos, 1: (0.5, 2.2, 1.0)}, operation="MULTIPLY").outputs[0]
    ripples = noise(nt, ripple_v, 1.1, 5, 0.6)
    snowh = math_(nt, "ADD", math_(nt, "MULTIPLY", noise(nt, pos, 0.9, 4, 0.5), 0.35), math_(nt, "MULTIPLY", ripples, 0.3))
    hgt = math_(nt, "ADD", math_(nt, "MULTIPLY", trod, pathm), snowh)
    bump = N(nt, "ShaderNodeBump", {"Height": hgt, "Distance": 0.02, "Strength": 0.6})
    pathcol = mixc(nt, groove, (0.8, 0.82, 0.86), (0.7, 0.72, 0.77))
    col = mixc(nt, pathm, snowcol, pathcol)
    col = mixc(nt, forestm, col, forestcol)
    col = mixc(nt, rockm, col, rockcol)
    rough = math_(nt, "ADD", 0.5, math_(nt, "MULTIPLY", rockm, 0.35))
    b = principled(nt, col, 0.5, **{"Specular IOR Level": 0.35})
    nt.links.new(rough, b.inputs["Roughness"])
    nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    finish(nt, b.outputs[0])

    # ---- snow on objects
    m, nt = new_mat("snow")
    geo = N(nt, "ShaderNodeNewGeometry")
    col = mixc(nt, noise(nt, geo.outputs["Position"], 3.0, 2), SNOW, (0.82, 0.85, 0.9))
    b = principled(nt, col, 0.5, **{"Specular IOR Level": 0.35})
    bump = N(nt, "ShaderNodeBump", {"Height": noise(nt, geo.outputs["Position"], 9.0, 4), "Distance": 0.01, "Strength": 0.4})
    nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    finish(nt, b.outputs[0])

    # ---- spruce needles: dark, a little sheen
    m, nt = new_mat("needles")
    geo = N(nt, "ShaderNodeNewGeometry")
    col = mixc(nt, noise(nt, geo.outputs["Position"], 4.0, 3), (0.012, 0.03, 0.018), (0.03, 0.05, 0.028))
    b = principled(nt, col, 0.75)
    finish(nt, b.outputs[0])

    simple("bark", (0.05, 0.03, 0.02), 0.9)
    simple("steel_dark", (0.03, 0.032, 0.035), 0.45, **{"Metallic": 0.6})
    simple("steel", (0.32, 0.33, 0.35), 0.35, **{"Metallic": 1.0})
    simple("cabin_red", (0.66, 0.09, 0.02), 0.3, **{"Coat Weight": 0.7})
    simple("cabin_white", (0.62, 0.63, 0.64), 0.3, **{"Metallic": 0.5})
    simple("paint_white", (0.74, 0.72, 0.66), 0.55)
    simple("paint_red", (0.36, 0.02, 0.015), 0.55)
    simple("paint_green", (0.06, 0.16, 0.09), 0.55)
    simple("black", (0.02, 0.02, 0.022), 0.6)
    simple("brass", (0.6, 0.42, 0.16), 0.3, **{"Metallic": 1.0})
    simple("banner_red", (0.6, 0.012, 0.015), 0.8)
    simple("banner_white", (0.78, 0.76, 0.7), 0.8)

    # glass: dark, reflective, a hint of a warm room behind
    m, nt = new_mat("glass")
    b = principled(nt, (0.015, 0.018, 0.022), 0.04, **{"Specular IOR Level": 0.7, "Emission Color": (1.0, 0.62, 0.32), "Emission Strength": 0.06})
    finish(nt, b.outputs[0])

    # thin window glass you can see through, with a Fresnel sheen
    m, nt = new_mat("glass_thin")
    tr = N(nt, "ShaderNodeBsdfTransparent", {"Color": (0.72, 0.76, 0.78)})
    gl = N(nt, "ShaderNodeBsdfGlossy", {"Color": (1, 1, 1), "Roughness": 0.03})
    fr = N(nt, "ShaderNodeLayerWeight", {"Blend": 0.25})
    mix = N(nt, "ShaderNodeMixShader", {0: fr.outputs["Fresnel"], 1: tr.outputs[0], 2: gl.outputs[0]})
    finish(nt, mix.outputs[0])

    # ---- wood: vertical boards, per-board tone, grain, dark gaps
    for name, base, var, scale in (
        ("wood_wall", (0.115, 0.058, 0.03), 0.35, 5.0),
        ("wood_trim", (0.2, 0.11, 0.05), 0.3, 6.0),
        ("wood_door", (0.3, 0.16, 0.07), 0.25, 9.0),
    ):
        m, nt = new_mat(name)
        tc = N(nt, "ShaderNodeTexCoord").outputs["Object"]
        xyz = N(nt, "ShaderNodeSeparateXYZ", {"Vector": tc})
        board = math_(nt, "FLOOR", math_(nt, "MULTIPLY", math_(nt, "ADD", xyz.outputs["X"], xyz.outputs["Y"]), scale))
        tone = N(nt, "ShaderNodeTexWhiteNoise", {"W": board}, noise_dimensions="1D").outputs["Value"]
        grain_vec = N(nt, "ShaderNodeVectorMath", {0: tc, 1: (scale * 6, scale * 6, 0.6)}, operation="MULTIPLY").outputs[0]
        grain = noise(nt, grain_vec, 1.0, 8, 0.7)
        dark = tuple(c * (1 - var) for c in base)
        light = tuple(min(1, c * (1 + var)) for c in base)
        col = mixc(nt, tone, dark, light)
        col = mixc(nt, math_(nt, "MULTIPLY", grain, 0.6), col, tuple(c * 0.55 for c in base))
        frac = math_(nt, "FRACT", math_(nt, "MULTIPLY", math_(nt, "ADD", xyz.outputs["X"], xyz.outputs["Y"]), scale))
        gap = ramp(nt, math_(nt, "ABSOLUTE", math_(nt, "SUBTRACT", frac, 0.5)), 0.47, 0.5)
        col = mixc(nt, math_(nt, "MULTIPLY", gap, 0.8), col, (0.01, 0.006, 0.004))
        hgt = math_(nt, "SUBTRACT", math_(nt, "MULTIPLY", grain, 0.3), gap)
        bump = N(nt, "ShaderNodeBump", {"Height": hgt, "Distance": 0.004, "Strength": 0.7})
        b = principled(nt, col, 0.78)
        nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
        finish(nt, b.outputs[0])

    # ---- weathered rack timber: silvered, streaky, no board joints
    m, nt = new_mat("wood_rack")
    tc = N(nt, "ShaderNodeTexCoord").outputs["Object"]
    streak = noise(nt, N(nt, "ShaderNodeVectorMath", {0: tc, 1: (9.0, 9.0, 0.8)}, operation="MULTIPLY").outputs[0], 3.0, 8, 0.65)
    blot = noise(nt, tc, 4.0, 4, 0.6)
    col = mixc(nt, streak, (0.16, 0.12, 0.085), (0.36, 0.3, 0.23))
    col = mixc(nt, ramp(nt, blot, 0.45, 0.7), col, (0.42, 0.4, 0.37))
    b = principled(nt, col, 0.85)
    bump = N(nt, "ShaderNodeBump", {"Height": streak, "Distance": 0.003, "Strength": 0.8})
    nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    finish(nt, b.outputs[0])

    # ---- stone footing
    m, nt = new_mat("stone")
    tc = N(nt, "ShaderNodeTexCoord").outputs["Object"]
    v = N(nt, "ShaderNodeTexVoronoi", {"Vector": tc, "Scale": 3.2, "Randomness": 0.85}, feature="DISTANCE_TO_EDGE")
    mortar = math_(nt, "SUBTRACT", 1.0, ramp(nt, v.outputs["Distance"], 0.0, 0.03))
    cell = N(nt, "ShaderNodeTexVoronoi", {"Vector": tc, "Scale": 3.2, "Randomness": 0.85})
    col = mixc(nt, cell.outputs["Color"], (0.16, 0.15, 0.14), (0.3, 0.28, 0.25))
    col = mixc(nt, mortar, col, (0.45, 0.44, 0.42))
    b = principled(nt, col, 0.85)
    bump = N(nt, "ShaderNodeBump", {"Height": math_(nt, "SUBTRACT", noise(nt, tc, 9.0, 4), mortar), "Distance": 0.02})
    nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    finish(nt, b.outputs[0])

    # red-and-white striped pole
    m, nt = new_mat("pole_stripes")
    tc = N(nt, "ShaderNodeTexCoord").outputs["Object"]
    z = N(nt, "ShaderNodeSeparateXYZ", {"Vector": tc}).outputs["Z"]
    s = math_(nt, "GREATER_THAN", math_(nt, "FRACT", math_(nt, "MULTIPLY", z, 1.6)), 0.5)
    b = principled(nt, mixc(nt, s, (0.72, 0.7, 0.66), (0.5, 0.035, 0.03)), 0.45)
    finish(nt, b.outputs[0])

    # shadow catcher ground for the rack cut-outs
    simple("catcher", SNOW, 0.5, haze=False)


def textured(name, image_path, rough=0.3, coat=0.7, haze=False):
    m, nt = new_mat(name)
    img = bpy.data.images.load(image_path)
    tex = N(nt, "ShaderNodeTexImage", {"Vector": N(nt, "ShaderNodeUVMap", uv_map="UVMap").outputs["UV"]})
    tex.image = img
    tex.interpolation = "Cubic"
    b = principled(nt, tex.outputs["Color"], rough, **{"Coat Weight": coat, "Coat Roughness": 0.08})
    finish(nt, b.outputs[0], haze)
    return m
