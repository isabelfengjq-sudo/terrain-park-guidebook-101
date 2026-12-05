"""GPU job: recover 3D body motion from a rider clip with GVHMR, on Modal.

Run from the repository root, after annotating the clip in data/clips/<id>.yaml:

    modal run pipeline/gvhmr_modal.py --video ~/clips/my_clip.mp4 --clip data/clips/<id>.yaml
    python -m tp101 recover pipeline/out/<id>.npz data/clips/<id>.yaml

The app also serves a small HTTPS endpoint, so a machine that can't open Modal's gRPC
connection (a locked-down network) can still submit clips: deploy once with
`modal deploy pipeline/gvhmr_modal.py` (the "GPU job" workflow does this on push), then use
pipeline/gvhmr_remote.py. The endpoint only accepts requests signed with a key derived from
the Modal token secret, so nobody else can run jobs on the account.

The video goes to the job, is cut to the clip's segment there, and is deleted when the job
ends. Only the recovered SMPL-X parameters come back, to pipeline/out/<id>.npz, which is
not committed: the repository keeps the converted motion and its credits, never video.

GVHMR needs the SMPL-X body model, which is licence-gated. The job downloads it with the
login in a Modal secret named `smplx` (SMPLX_USER and SMPLX_PW, an account at
https://smpl-x.is.tue.mpg.de). Model weights are cached in a Modal volume after the first
run. Modal runs GPU functions only once the account has a payment method; a few takes use
well under a dollar of the free monthly credit. GVHMR (Shen et al., SIGGRAPH Asia 2024) is
licensed for non-commercial use only.
"""

# No `from __future__ import annotations`: FastAPI must see the endpoint's real types.
import hashlib
import hmac
import os
from pathlib import Path

import modal

GPU = "L4"
GVHMR = "gvhmr[preproc,cu124]==1.6.1"  # packaged fork of zju3dv/GVHMR, same released model

app = modal.App("tp101-gvhmr")
image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg", "libgl1", "libglib2.0-0", "git")
    # chumpy's setup.py imports pip, which pip's isolated build environment doesn't have
    .pip_install("setuptools<81", "wheel", "numpy")
    .run_commands("pip install --no-build-isolation chumpy==0.70")
    .pip_install(GVHMR)
)
# Model downloads go to the volume, so later runs skip them. Set at run time, not with
# Image.env: build steps that run after it (pip's cache under XDG_CACHE_HOME) would write
# into the mount point, and Modal refuses to mount a volume on a non-empty folder.
CACHE_ENV = {"HF_HOME": "/vol/hf", "XDG_CACHE_HOME": "/vol/xdg", "TORCH_HOME": "/vol/torch",
             "GVHMR_CHECKPOINTS": "/vol/gvhmr/checkpoints",
             "GVHMR_BODY_MODELS": "/vol/gvhmr/body_models"}
cache = modal.Volume.from_name("tp101-gvhmr-cache", create_if_missing=True)
logs = modal.Dict.from_name("tp101-gvhmr-logs", create_if_missing=True)  # call id -> log tail
web_image = modal.Image.debian_slim(python_version="3.11").pip_install("fastapi[standard]")
KEY_CONTEXT = b"tp101-gvhmr-endpoint"


def endpoint_key(token_secret: str) -> str:
    """The endpoint's key: derived from the Modal token secret, so both ends know it."""
    return hmac.new(token_secret.encode(), KEY_CONTEXT, hashlib.sha256).hexdigest()


def _np(x):
    """Tensor or array to a float32 numpy array."""
    import numpy as np

    if hasattr(x, "detach"):
        x = x.detach().cpu().numpy()
    return np.asarray(x, dtype=np.float32)


# At most two GPUs at once, so a burst of submissions can't run up the bill.
@app.function(image=image, gpu=GPU, volumes={"/vol": cache}, timeout=30 * 60,
              secrets=[modal.Secret.from_name("smplx")], max_containers=2)
def recover(video: bytes, suffix: str, start: float, end: float, static_camera: bool,
            crop: str | None = None) -> bytes:
    """Run the job with its output mirrored to a Modal Dict, for the endpoint's /log route."""
    import sys
    import threading

    call_id = modal.current_function_call_id() or "local"
    log_path = Path(f"/tmp/{call_id}.log")
    log = log_path.open("w", buffering=1)
    os.dup2(log.fileno(), 1)  # fd level, so subprocesses and C extensions land here too
    os.dup2(log.fileno(), 2)
    sys.stdout = sys.stderr = log
    done = threading.Event()

    def ship() -> None:
        while not done.wait(10):
            logs[call_id] = log_path.read_text(errors="replace")[-20000:]

    threading.Thread(target=ship, daemon=True).start()
    try:
        return _recover(video, suffix, start, end, static_camera, crop)
    finally:
        done.set()
        log.flush()
        logs[call_id] = log_path.read_text(errors="replace")[-20000:]


def _recover(video: bytes, suffix: str, start: float, end: float, static_camera: bool,
             crop: str | None) -> bytes:
    import io
    import subprocess
    import tempfile

    os.environ.update(CACHE_ENV)  # before gvhmr is imported: it reads these at import time
    body_model = Path(CACHE_ENV["GVHMR_BODY_MODELS"]) / "smplx/SMPLX_NEUTRAL.npz"
    if not body_model.exists() and not (os.environ.get("SMPLX_USER") and (
            os.environ.get("SMPLX_PW") or os.environ.get("SMPLX_PASSWORD"))):
        names = sorted(k for k in os.environ if "SMPL" in k.upper())  # names only, never values
        raise RuntimeError("the Modal secret `smplx` needs SMPLX_USER and SMPLX_PW set; "
                           f"variables it gave: {names or 'none'}")
    import cv2
    import gvhmr
    import numpy as np

    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / f"source{suffix}"
        src.write_bytes(video)
        clip = Path(tmp) / "clip.mp4"
        vf = ["-vf", f"crop={crop}"] if crop else []  # e.g. drop the black bars of a phone edit
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-ss", str(start), "-to", str(end),
                        "-i", str(src), "-an", *vf, "-c:v", "libx264", "-crf", "16", str(clip)],
                       check=True)
        src.unlink()
        cap = cv2.VideoCapture(str(clip))
        fps, n_frames = cap.get(cv2.CAP_PROP_FPS), int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        cap.release()
        print(f"segment {start}-{end} s: {n_frames} frames at {fps:.2f} fps")

        pipe = gvhmr.pipeline("human-motion-recovery", device="cuda")
        # A fresh output folder: GVHMR reuses cached preprocessing per video name otherwise.
        result = pipe(str(clip), static_camera=static_camera, flip_test=True,
                      output_dir=str(Path(tmp) / "gvhmr"))
        params = {k: _np(v) for k, v in dict(result.smpl_params_world).items()}
        joints = _smpl24_joints(result.smpl_params_world)
        # Camera-frame joints and intrinsics: only to draw the skeleton over the video for a check.
        joints_cam = _smpl24_joints(result.smpl_params_camera)
        intrinsics = _np(result.intrinsics)
    cache.commit()

    print({k: v.shape for k, v in params.items()}, "joints", joints.shape)
    buf = io.BytesIO()
    np.savez_compressed(buf, fps=np.float32(fps), joints=joints, joints_cam=joints_cam,
                        intrinsics=intrinsics, **params)
    return buf.getvalue()


def _smpl24_joints(params):
    """The 24 SMPL joints, (T, 24, 3), from SMPL-X parameters.

    Same math as gvhmr's MotionResult.joints_world (SMPL-X surface mapped to SMPL, then the
    SMPL joint regressor) but without loading the SMPL model, which that property needs for
    its mesh faces. Only the SMPL-X model is required this way.
    """
    import torch
    from einops import einsum
    from gvhmr.inference._smpl import SMPL_J_REGRESSOR_PATH, SMPLX2SMPL_PATH
    from gvhmr.utils.smplx_utils import make_smplx

    smplx = make_smplx("supermotion").cuda()
    smplx2smpl = torch.load(SMPLX2SMPL_PATH, weights_only=False).cuda()
    j_reg = torch.load(SMPL_J_REGRESSOR_PATH, weights_only=False).cuda()
    with torch.no_grad():
        out = smplx(**{k: v.cuda() for k, v in dict(params).items()})
        verts = torch.stack([torch.matmul(smplx2smpl, v) for v in out.vertices])
        return _np(einsum(j_reg, verts, "j v, l v i -> l j i"))


# Deploy-time only: the key is read from the deploying machine's environment.
_endpoint_secrets = ([modal.Secret.from_local_environ(["TP101_ENDPOINT_KEY"])]
                     if os.environ.get("TP101_ENDPOINT_KEY") else [])


@app.function(image=web_image, secrets=_endpoint_secrets, timeout=5 * 60)
@modal.asgi_app()
def web():
    """POST /submit (video bytes) -> {"call_id"}; GET /result/<call_id> -> .npz, or 202 while running."""
    import traceback

    from fastapi import FastAPI, Header, HTTPException, Request, Response
    from fastapi.responses import PlainTextResponse

    api = FastAPI()

    def authorized(authorization: str | None) -> bool:
        key = os.environ.get("TP101_ENDPOINT_KEY", "")
        return bool(key) and hmac.compare_digest(authorization or "", f"Bearer {key}")

    def check(authorization: str | None) -> None:
        if not authorized(authorization):
            raise HTTPException(status_code=401, detail="bad key")

    @api.middleware("http")
    async def explain_errors(request: Request, call_next):
        """On a crash, show the traceback to the key holder only (logs need Modal's gRPC API)."""
        try:
            return await call_next(request)
        except Exception:
            if authorized(request.headers.get("authorization")):
                return PlainTextResponse(traceback.format_exc(), status_code=500)
            raise

    @api.get("/health")
    def health(authorization: str | None = Header(default=None)):
        check(authorization)  # a 200 here means the deploy and the key both work
        return {"ok": True}

    @api.post("/submit")
    async def submit(request: Request, start: float, end: float, static_camera: bool,
                     suffix: str = ".mp4", crop: str | None = None,
                     authorization: str | None = Header(default=None)):
        check(authorization)
        video = await request.body()
        call = await recover.spawn.aio(video, suffix, start, end, static_camera, crop)
        return {"call_id": call.object_id}

    @api.get("/log/{call_id}")
    async def log(call_id: str, authorization: str | None = Header(default=None)):
        check(authorization)
        text = await logs.get.aio(call_id, "")
        return PlainTextResponse(text or "(no log yet)")

    @api.post("/cancel/{call_id}")
    async def cancel(call_id: str, authorization: str | None = Header(default=None)):
        check(authorization)
        await modal.FunctionCall.from_id(call_id).cancel.aio()
        return {"cancelled": call_id}

    @api.get("/result/{call_id}")
    def result(call_id: str, authorization: str | None = Header(default=None)):
        check(authorization)
        try:
            data = modal.FunctionCall.from_id(call_id).get(timeout=0)
        except modal.exception.FunctionTimeoutError as e:
            raise HTTPException(status_code=500, detail=f"the job timed out: {e}") from e
        except TimeoutError:  # not finished yet
            return Response(status_code=202)
        except Exception as e:  # the job failed: pass its error back
            raise HTTPException(status_code=500, detail=f"{type(e).__name__}: {e}") from e
        return Response(content=data, media_type="application/octet-stream")

    return api


@app.local_entrypoint()
def main(video: str, clip: str, out_dir: str = "pipeline/out"):
    import yaml

    c = yaml.safe_load(Path(clip).read_text(encoding="utf-8"))
    seg = c["segment"]
    data = recover.remote(Path(video).expanduser().read_bytes(), Path(video).suffix,
                          seg["start"], seg["end"], c["camera"] == "static", c.get("crop"))
    out = Path(out_dir) / f"{c['id']}.npz"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)
    print(f"wrote {out}")
    print(f"next: python -m tp101 recover {out} {clip}")
