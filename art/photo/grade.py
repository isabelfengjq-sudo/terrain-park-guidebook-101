"""Turns the renders into a film photograph and writes the web images.

    python grade.py lodge      # reads out/lodge, writes web/src/scenes/lodge
    python grade.py park       # reads out/park,  writes web/src/scenes/park

The look: 90s colour negative printed a little warm. Lifted blacks, soft
highlights, a deep polariser-blue sky with a few high clouds, red halation
round bright edges, a touch of lens softness and colour fringing. Grain,
vignette and the date stamp are added live by the page so they stay crisp.
"""
import base64
import io
import os
import sys

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from noise import Noise, smoothstep  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SCENES = {
    # scene: [(render name, key the page uses), ...] left pick first
    "lodge": [("ski", "ski"), ("board", "snowboard")],
    "park": [("box", "flat_box"), ("tube", "tube")],
}
OUT = WEB = ""


def use(scene):
    global OUT, WEB
    OUT = os.path.join(HERE, "out", scene)
    WEB = os.path.join(HERE, "..", "..", "web", "src", "scenes", scene, "img")


def load(name):
    a = cv2.imread(os.path.join(OUT, name), cv2.IMREAD_UNCHANGED)
    a = a.astype(np.float32) / (65535.0 if a.dtype == np.uint16 else 255.0)
    if a.shape[2] == 4:
        a = a[..., [2, 1, 0, 3]]
    else:
        a = a[..., [2, 1, 0]]
    return a


def blur(img, sigma):
    return cv2.GaussianBlur(img, (0, 0), sigma)


def luma(rgb):
    return rgb[..., 0] * 0.2126 + rgb[..., 1] * 0.7152 + rgb[..., 2] * 0.0722


def clouds(h, w):
    """Thin cirrus streaks, stronger toward the top."""
    n = Noise(77)
    y, x = np.mgrid[0:h, 0:w].astype(np.float64)
    sx, sy = x / w, y / h
    warp = n.fbm(sx * 2.0, sy * 2.0, 3)
    streak = n.fbm(sx * 2.2 + warp * 0.6, sy * 14.0 + warp * 2.0, 6)
    body = n.fbm(sx * 3.0 + 10, sy * 5.0 - 3, 4)
    a = smoothstep(0.02, 0.4, streak * 0.9 + body * 0.6)
    a *= smoothstep(0.1, 0.55, body + 0.25)
    a *= 1 - smoothstep(0.18, 0.42, sy)  # high sky only
    return (a * 0.75).astype(np.float32)


def grade(rgb, sky_mask=None):
    """Colour and tone, shared by every layer so they match."""
    h, w = rgb.shape[:2]
    out = rgb.copy()
    if sky_mask is not None:
        # slide-film sky: deeper toward the zenith and pushed toward cyan
        yy = np.linspace(0, 1, h, dtype=np.float32)[:, None]
        deep = (1 - smoothstep(0.0, 0.6, yy)).astype(np.float32) * sky_mask
        out = out * (1 - 0.2 * deep[..., None])
        out = out * (1 - sky_mask[..., None] * np.array([0.12, -0.02, 0.0], np.float32))
    L = luma(out)[..., None]
    # keep reds rich, let everything else fade a little
    red = np.clip((out[..., 0:1] - np.maximum(out[..., 1:2], out[..., 2:3])) * 3.0, 0, 1)
    sat = 0.86 + 0.3 * red
    # cold shadows on snow lose some of their purple
    sat = sat - 0.22 * np.clip((out[..., 2:3] - out[..., 0:1]) * 2.5, 0, 1) * (1 - L) * (1 - sky_mask[..., None] if sky_mask is not None else 1)
    out = L + (out - L) * sat
    out = np.clip(out, 0, 1)
    # tone: gentle S, then a faded print: lifted blacks, creamy whites
    out = out + 0.22 * out * (1 - out) * (out - 0.42)
    out = 0.06 + 0.9 * out
    # split tone: warm highlights, teal shadows
    L = luma(out)[..., None]
    warm = np.array([1.055, 1.01, 0.9], np.float32)
    cool = np.array([0.9, 1.0, 1.04], np.float32)
    t = np.clip((L - 0.15) / 0.75, 0, 1)
    out = out * (cool + (warm - cool) * t)
    return np.clip(out, 0, 1)


def optics(rgb, alpha=None, halo=True):
    """Halation, bloom, lens softness, colour fringe."""
    h, w = rgb.shape[:2]
    out = rgb
    if halo:
        bright = np.clip((luma(out) - 0.78) / 0.22, 0, 1)
        if alpha is not None:
            bright = bright * alpha
        hal = blur(bright, max(2.0, w / 380))[..., None] * np.array([1.0, 0.36, 0.16], np.float32)
        out = 1 - (1 - out) * (1 - 0.34 * hal)
        bloom = blur(out * (luma(out)[..., None] > 0.82), w / 600)
        out = 1 - (1 - out) * (1 - 0.14 * bloom)
    out = blur(out, max(0.6, w / 2000))
    # lateral colour: red a hair larger than blue toward the corners
    k = 0.0007
    M = lambda s: np.float32([[s, 0, (1 - s) * w / 2], [0, s, (1 - s) * h / 2]])
    r = cv2.warpAffine(out[..., 0], M(1 + k), (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    b = cv2.warpAffine(out[..., 2], M(1 - k), (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    out = np.stack([r, out[..., 1], b], axis=-1)
    return np.clip(out, 0, 1)


def to_img(rgb, alpha=None):
    a = (np.clip(rgb, 0, 1) * 255 + 0.5).astype(np.uint8)
    if alpha is not None:
        al = (np.clip(alpha, 0, 1) * 255 + 0.5).astype(np.uint8)
        return Image.fromarray(np.dstack([a, al]), "RGBA")
    return Image.fromarray(a, "RGB")


def save_webp(img, name, width=None, q=82):
    if width and img.width > width:
        img = img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)
    path = os.path.join(WEB, name)
    img.save(path, "WEBP", quality=q, method=6)
    print(name, img.size, os.path.getsize(path) // 1024, "KB")
    return img


def plate():
    sky = load("sky.png")
    p = load("plate.png")
    a = p[..., 3]
    h, w = a.shape
    if sky.shape[:2] != (h, w):
        sky = cv2.resize(sky, (w, h), interpolation=cv2.INTER_AREA)
    c = clouds(h, w)[..., None]
    sky_rgb = sky * (1 - c) + np.array([0.97, 0.97, 0.96], np.float32) * c
    rgb = p[..., :3] * a[..., None] + sky_rgb * (1 - a[..., None])
    rgb = grade(rgb, sky_mask=(1 - a))
    rgb = optics(rgb)
    img = to_img(rgb)
    save_webp(img, "plate-2560.webp", 2560, q=80)
    save_webp(img, "plate-1440.webp", 1440, q=82)
    small = img.resize((32, 20), Image.LANCZOS)
    buf = io.BytesIO()
    small.save(buf, "WEBP", quality=60)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()


def pick(side):
    full = load(f"{side}.png")
    glow = load(f"{side}-glow.png")
    a = full[..., 3]
    # crop both layers to what the full layer covers
    ys, xs = np.where(a > 0.004)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    full, glow = full[y0:y1, x0:x1], glow[y0:y1, x0:x1]
    for layer, name in ((full, f"{side}.webp"), (glow, f"{side}-glow.webp")):
        al = layer[..., 3]
        rgb = grade(layer[..., :3])
        rgb = optics(rgb, alpha=al, halo=False)
        save_webp(to_img(rgb, al), name, 1400, q=86)
    return (int(x1 - x0), int(y1 - y0))


def main():
    scene = sys.argv[1] if len(sys.argv) > 1 else "lodge"
    use(scene)
    os.makedirs(WEB, exist_ok=True)
    lqip = plate()
    picks = SCENES[scene]
    sizes = {name: pick(name) for name, _ in picks}
    with open(os.path.join(WEB, "..", "photo.ts"), "w") as f:
        f.write(f"// Generated by art/photo/grade.py: the {scene} photo and its cut-outs.\n")
        f.write('import plate1440 from "./img/plate-1440.webp";\n')
        f.write('import plate2560 from "./img/plate-2560.webp";\n')
        for name, _ in picks:
            f.write(f'import {name} from "./img/{name}.webp";\n')
            f.write(f'import {name}Glow from "./img/{name}-glow.webp";\n')
        f.write("\nexport const PLATE = {\n")
        f.write("  src: plate2560,\n")
        f.write("  srcSet: `${plate1440} 1440w, ${plate2560} 2560w`,\n")
        f.write(f'  placeholder: "{lqip}",\n')
        f.write("};\n\n")
        f.write("export const PICKS = {\n")
        for name, key in picks:
            wd, ht = sizes[name]
            f.write(f"  {key}: {{ src: {name}, glow: {name}Glow, ratio: {wd / ht:.4f} }},\n")
        f.write("} as const;\n")
    print("wrote photo.ts", sizes)


if __name__ == "__main__":
    main()
