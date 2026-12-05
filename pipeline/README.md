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

### From a locked-down network

Some machines (cloud sandboxes, some company networks) can reach Modal's HTTPS endpoints
but not its gRPC API, which `modal run` needs. For those, the app serves a small web
endpoint. The "GPU job" workflow deploys it on every push that changes the job, using the
repository secrets `MODAL_TOKEN_ID` and `MODAL_TOKEN_SECRET`, and prints its URL. Then:

```bash
export TP101_GVHMR_URL=https://<workspace>--tp101-gvhmr-web.modal.run
python pipeline/gvhmr_remote.py --video ~/clips/clip.mov --clip data/clips/<id>.yaml
```

Requests are signed with a key derived from the Modal token secret, so only the account
owner can submit jobs.

## What one camera can and can't give

The pose (every joint's rotation) comes through well, and the preview script
(`pipeline/preview.py`) draws it over the video to check by eye. Travel is weaker: GVHMR
learned how far a body moves from its steps, so a rider gliding on a board barely moves
in its world frame, especially with a panning camera. `tp101 recover` notices travel that
is too slow to be real (under 1 m/s on the feature), keeps the pose and sideways sway, and
rebuilds travel along the feature as a steady glide at the clip's `speed` (2.5 m/s if not
given). The heading comes from the body: a snowboarder's lead foot, or a skier's hips.
The motion file records which way it went (`meta.recovery.travel`).

## Credits and licences

GVHMR: Shen et al., *World-Grounded Human Motion Recovery via Gravity-View Coordinates*,
SIGGRAPH Asia 2024 ([code](https://github.com/zju3dv/GVHMR)), via the packaged fork
[`gvhmr`](https://pypi.org/project/gvhmr/). Non-commercial use only. SMPL-X: Pavlakos et al.,
CVPR 2019, under its own licence; the body model files are never committed.
