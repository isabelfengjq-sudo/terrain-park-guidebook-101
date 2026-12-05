"""Check a recovered take by eye: the video with the recovered skeleton drawn on it, next to
the grounded 3D motion on the feature.

    python pipeline/preview.py --video ~/clips/clip.mov --clip data/clips/<id>.yaml \\
        --recovered pipeline/out/<id>.npz --out pipeline/out/<id>_preview.mp4

The preview contains video frames, so it is written to pipeline/out/, which is not committed.
"""

from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import yaml

ROOT = Path(__file__).resolve().parents[1]

# SMPL's 24 joints: parent of each, for drawing bones.
SMPL24_PARENTS = [-1, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 9, 12, 13, 14, 16, 17, 18, 19, 20, 21]
LEFT = {1, 4, 7, 10, 13, 16, 18, 20, 22}
RIGHT = {2, 5, 8, 11, 14, 17, 19, 21, 23}
COLOURS = {"left": "#2f80ed", "right": "#eb5757", "mid": "#f2c94c"}


def side(j: int) -> str:
    return "left" if j in LEFT else "right" if j in RIGHT else "mid"


def read_frames(video: Path, start: float, end: float, crop: str | None, width: int):
    vf = (f"crop={crop}," if crop else "") + f"fps=30,scale={width}:-2"
    cmd = ["ffmpeg", "-loglevel", "error", "-ss", str(start), "-to", str(end), "-i", str(video),
           "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                            "stream=width,height", "-of", "csv=p=0", str(video)],
                           capture_output=True, text=True, check=True).stdout
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    w0, h0 = (int(x) for x in probe.strip().split(",")[:2])
    if crop:
        w0, h0 = (int(x) for x in crop.split(":")[:2])
    h = round(h0 * width / w0 / 2) * 2
    return np.frombuffer(raw, np.uint8).reshape(-1, h, width, 3), width / w0


def motion_positions(motion_file: Path):
    from tp101.motion import Motion, Skeleton, forward_kinematics

    skel = Skeleton.load(ROOT / "data/skeleton/smpl22.json")
    m = Motion.from_json(json.loads(motion_file.read_text(encoding="utf-8")))
    pos, _ = forward_kinematics(skel, m.root_pos, m.quats)
    return pos, skel.parents, m


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--video", required=True)
    ap.add_argument("--clip", required=True)
    ap.add_argument("--recovered", required=True)
    ap.add_argument("--motion", help="data/motion/<id>.json (default: from the clip id)")
    ap.add_argument("--out", required=True)
    ap.add_argument("--width", type=int, default=480)
    a = ap.parse_args()

    clip = yaml.safe_load(Path(a.clip).read_text(encoding="utf-8"))
    seg = clip["segment"]
    frames, scale = read_frames(Path(a.video).expanduser(), seg["start"], seg["end"],
                                clip.get("crop"), a.width)
    with np.load(a.recovered) as z:
        jc, K = z["joints_cam"], z["intrinsics"]
    motion_file = Path(a.motion) if a.motion else ROOT / "data/motion" / f"{clip['id']}.json"
    pos, parents, m = motion_positions(motion_file)
    geo = m.meta["feature_geometry"]
    ev = m.meta["events"]

    n = min(len(frames), len(jc))
    h, w = frames.shape[1:3]
    dpi = 100
    fig = plt.figure(figsize=(2 * w / dpi, h / dpi), dpi=dpi)
    ax_v = fig.add_axes([0, 0, 0.5, 1])
    ax_3 = fig.add_axes([0.5, 0, 0.5, 1], projection="3d")
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    ff = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt",
                           "rgba", "-s", f"{2 * w}x{h}", "-r", "30", "-i", "-", "-pix_fmt",
                           "yuv420p", "-c:v", "libx264", "-crf", "20", str(out)],
                          stdin=subprocess.PIPE)
    lo = pos.reshape(-1, 3).min(0)
    for t in range(n):
        ax_v.clear()
        ax_v.imshow(frames[t])
        ax_v.set_axis_off()
        k = K[min(t, len(K) - 1)]
        uv = (jc[t, :, :2] / jc[t, :, 2:3]) * [k[0, 0], k[1, 1]] + [k[0, 2], k[1, 2]]
        uv *= scale
        for j, p in enumerate(SMPL24_PARENTS):
            if p >= 0:
                ax_v.plot(*uv[[p, j]].T, color=COLOURS[side(j)], lw=2.5)
        ax_v.scatter(*uv.T, s=8, c="white", zorder=3)
        ax_v.text(8, 22, "video + recovered skeleton", color="white", fontsize=10,
                  bbox={"facecolor": "black", "alpha": 0.5, "pad": 3})

        ax_3.clear()
        ti = min(t, len(pos) - 1)
        x0, x1, top = geo["ramp_end"], geo["length"], geo["top"]
        for zz in (-0.15, 0.15):  # the box: its top edges and ends
            ax_3.plot([0, x1], [zz, zz], [top, top], color="#56ccf2", lw=2)
        for xx in (0, x1):
            ax_3.plot([xx, xx], [-0.15, 0.15], [top, top], color="#56ccf2", lw=2)
            ax_3.plot([xx, xx], [0, 0], [0, top], color="#56ccf2", lw=1)
        ax_3.plot([lo[0] - 0.5, x0], [0, 0], [0, 0], color="#bbbbbb", lw=1)
        p3 = pos[ti]
        for j, p in enumerate(parents):
            if p >= 0:
                c = COLOURS[side(j)]
                ax_3.plot(*[[p3[p, d], p3[j, d]] for d in (0, 2, 1)], color=c, lw=2.5)
        cx = p3[0, 0]  # follow the rider with a 4 m window
        ax_3.set_xlim(cx - 2.0, cx + 2.0)
        ax_3.set_ylim(-1.0, 1.0)
        ax_3.set_zlim(0, 2.0)
        ax_3.set_box_aspect((4.0, 2.0, 2.0), zoom=1.15)
        ax_3.view_init(elev=12, azim=-80)
        ax_3.set_axis_off()
        tt = ti / 30
        phase = next((p["id"] for p in m.phases if p["start"] <= tt < p["end"]), "exit")
        ax_3.set_title(f"grounded 3D, mirrored to regular  ·  {tt:4.2f} s  ·  {phase}",
                       fontsize=10, y=0.95)
        fig.canvas.draw()
        ff.stdin.write(np.asarray(fig.canvas.buffer_rgba()).tobytes())
    ff.stdin.close()
    ff.wait()
    print(f"wrote {out} ({n} frames); events: {ev}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
