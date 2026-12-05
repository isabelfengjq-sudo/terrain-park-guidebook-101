"""GPU job: recover 3D body motion from a rider clip with GVHMR, on Modal.

Run from the repository root, after annotating the clip in data/clips/<id>.yaml:

    modal run pipeline/gvhmr_modal.py --video ~/clips/my_clip.mp4 --clip data/clips/<id>.yaml
    python -m tp101 recover pipeline/out/<id>.npz data/clips/<id>.yaml

The video goes to the job, is cut to the clip's segment there, and is deleted when the job
ends. Only the recovered SMPL-X parameters come back, to pipeline/out/<id>.npz, which is
not committed: the repository keeps the converted motion and its credits, never video.

GVHMR needs the SMPL-X body model, which is licence-gated. The job downloads it with the
login in a Modal secret named `smplx` (SMPLX_USER and SMPLX_PW, an account at
https://smpl-x.is.tue.mpg.de). Model weights are cached in a Modal volume after the first
run. GVHMR (Shen et al., SIGGRAPH Asia 2024) is licensed for non-commercial use only.
"""

from __future__ import annotations

from pathlib import Path

import modal

GPU = "L4"
GVHMR = "gvhmr[preproc,cu124]==1.6.1"  # packaged fork of zju3dv/GVHMR, same released model

app = modal.App("tp101-gvhmr")
image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg", "libgl1", "libglib2.0-0", "git")
    .pip_install(GVHMR)
    .env({"HF_HOME": "/cache/hf", "XDG_CACHE_HOME": "/cache/xdg", "TORCH_HOME": "/cache/torch"})
)
cache = modal.Volume.from_name("tp101-gvhmr-cache", create_if_missing=True)


def _np(x):
    """Tensor or array to a float32 numpy array."""
    import numpy as np

    if hasattr(x, "detach"):
        x = x.detach().cpu().numpy()
    return np.asarray(x, dtype=np.float32)


@app.function(image=image, gpu=GPU, volumes={"/cache": cache}, timeout=30 * 60,
              secrets=[modal.Secret.from_name("smplx")])
def recover(video: bytes, suffix: str, start: float, end: float, static_camera: bool) -> bytes:
    import io
    import subprocess
    import tempfile

    import cv2
    import gvhmr
    import numpy as np

    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / f"source{suffix}"
        src.write_bytes(video)
        clip = Path(tmp) / "clip.mp4"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-ss", str(start), "-to", str(end),
                        "-i", str(src), "-an", "-c:v", "libx264", "-crf", "16", str(clip)],
                       check=True)
        src.unlink()
        cap = cv2.VideoCapture(str(clip))
        fps, n_frames = cap.get(cv2.CAP_PROP_FPS), int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        cap.release()
        print(f"segment {start}-{end} s: {n_frames} frames at {fps:.2f} fps")

        pipe = gvhmr.pipeline("human-motion-recovery", device="cuda")
        result = pipe(str(clip), static_camera=static_camera, flip_test=True)
        params = {k: _np(v) for k, v in dict(result.smpl_params_world).items()}
        joints = _np(result.joints_world)
    cache.commit()

    print({k: v.shape for k, v in params.items()}, "joints", joints.shape)
    buf = io.BytesIO()
    np.savez_compressed(buf, fps=np.float32(fps), joints=joints, **params)
    return buf.getvalue()


@app.local_entrypoint()
def main(video: str, clip: str, out_dir: str = "pipeline/out"):
    import yaml

    c = yaml.safe_load(Path(clip).read_text(encoding="utf-8"))
    seg = c["segment"]
    data = recover.remote(Path(video).expanduser().read_bytes(), Path(video).suffix,
                          seg["start"], seg["end"], c["camera"] == "static")
    out = Path(out_dir) / f"{c['id']}.npz"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)
    print(f"wrote {out}")
    print(f"next: python -m tp101 recover {out} {clip}")
