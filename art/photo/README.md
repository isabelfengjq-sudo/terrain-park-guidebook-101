# The two photographs

The first two pages of the site are photographs that were never taken:

- **Lodge** (pick your gear): a 1990s snapshot of a ski lodge, with a rack of
  skis on the left and a rack of snowboards on the right.
- **Park** (pick your feature): the top of a terrain park seen from the start
  deck, with a red box on the left and a red tube on the right.

Both are 3D scenes built and rendered here, then graded to look like film.

| File | What it does |
| --- | --- |
| `lodge_scene.py` | Lodge scene: terrain, pines, gondola, camera and sun; one layer per run |
| `park_scene.py` | Park scene: the run, jumps, rails and boxes, rope lines, the two picks |
| `lodge.py` | The chalet, banner poles, huts, lift pylons and cabins |
| `gear.py` | The A-frame racks, skis, poles and snowboards, and their graphics |
| `kit.py` | Mesh and material helpers, aerial haze |
| `noise.py` | Gradient noise for terrain and masks |
| `grade.py` | Film grade, clouds, halation; writes `web/src/scenes/<scene>/img` and `photo.ts` |

The things you pick (racks, box, tube) are rendered as separate cut-outs, plus
a "glow" copy without the snow at their feet, so the page can keep them in the
bottom corners on any screen and light them up on hover. The racks cast their
shadows on a shadow catcher. The box and tube sit on a patch of snow that fades
out at its edges and takes their shadows, so those read as shaded snow rather
than a grey shape.

## Run it

Needs Python 3.13 with `bpy` (Blender as a module), numpy, Pillow, OpenCV and
fontTools.

```sh
python -m venv .venv && . .venv/bin/activate
pip install bpy==5.3.0 numpy pillow opencv-python-headless fonttools brotli
cd art/photo
python lodge_scene.py sky   --res 2560
python lodge_scene.py plate --res 2560 --samples 96
for l in ski ski-glow board board-glow; do python lodge_scene.py $l --res 1600 --samples 128; done
python grade.py lodge

python park_scene.py sky   --res 2560
python park_scene.py plate --res 2560 --samples 96
for l in box box-glow tube tube-glow; do python park_scene.py $l --res 1600 --samples 128; done
python grade.py park
```

Rendering runs on the CPU with Cycles: each plate takes about eight minutes on
four cores, each cut-out about a minute.

The ski and board graphics are original. Bungee and Shrikhand (in `fonts/`,
SIL Open Font License) are used only on the gear's top sheets.
