# Motion pipeline

From a rider clip to a reference motion on the site:

```
video ──► GVHMR on a GPU (Modal) ──► SMPL-X parameters, world frame (.npz, not committed)
                                          │  + clip annotation (data/clips/<id>.yaml)
                                          ▼
                       tp101 recover: up axis, goofy → regular, feature frame,
                       30 fps, smoothing, soles on the feature
                                          ▼
                       data/motion/<id>.json  (one take, credited)
                                          ▼
                       tp101 export: average of the takes, phase by phase ──► web/public/motion
```

## One-time setup

1. A [Modal](https://modal.com) account and token: `pip install -e ".[gpu]"`, then `modal setup`
   (or set `MODAL_TOKEN_ID` and `MODAL_TOKEN_SECRET`).
2. An account at [smpl-x.is.tue.mpg.de](https://smpl-x.is.tue.mpg.de), saved in Modal as a
   secret named `smplx` with `SMPLX_USER` and `SMPLX_PW`. The body model is licence-gated,
   so each user downloads it with their own login.

## Per clip

```bash
# 1. annotate: data/clips/<id>.yaml (see data/clips/README.md)
# 2. recover the 3D motion on a GPU (a few minutes on an L4 GPU)
modal run pipeline/gvhmr_modal.py --video ~/clips/clip.mp4 --clip data/clips/<id>.yaml
# 3. put it on the feature and check its quality scores
python -m tp101 recover pipeline/out/<id>.npz data/clips/<id>.yaml
# 4. rebuild the site's files
python -m tp101 export
```

## Credits and licences

GVHMR: Shen et al., *World-Grounded Human Motion Recovery via Gravity-View Coordinates*,
SIGGRAPH Asia 2024 ([code](https://github.com/zju3dv/GVHMR)), via the packaged fork
[`gvhmr`](https://pypi.org/project/gvhmr/). Non-commercial use only. SMPL-X: Pavlakos et al.,
CVPR 2019, under its own licence; the body model files are never committed.
