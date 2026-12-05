"""Turn body motion recovered from video into a tp101 motion clip on the feature.

The GPU job (pipeline/gvhmr_modal.py) runs GVHMR on a rider clip and saves SMPL-X
parameters in a gravity-aligned world frame: a root orientation and 21 body joint
rotations per frame (axis-angle), plus world joint positions. SMPL-X's first 22 joints
are the same joints, in the same order and rest pose, as data/skeleton/smpl22.json, so
rotations carry over one to one. What the model cannot know is where the feature is, so
this module puts the motion on it:

1. Rotate the world so that up is +Y (found from the body, not assumed).
2. Mirror goofy snowboarders to regular, so every take leads with the left foot.
3. Turn the clip so the direction of travel on the feature is +X, the feature frame.
4. Resample to 30 fps and smooth lightly (one camera makes small frame-to-frame jitter).
5. Ground it: soles on the surface whenever the gear touches snow or the feature, and
   feet over the feature's centre line during the slide. Air time keeps its recovered
   shape. Skis and boards slide, so the feet are not locked along the feature.

The clip's annotation (data/clips/<id>.yaml) says who to credit and when four events
happen: pop, gear on the feature, gear off the feature, and landing. A person marks
these once per clip by scrubbing the video.
"""

from __future__ import annotations

from itertools import pairwise
from pathlib import Path
from typing import Literal

import numpy as np
import yaml
from pydantic import BaseModel, ConfigDict, Field, model_validator
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.transform import Rotation as R
from scipy.spatial.transform import Slerp

from .motion import Motion, Skeleton, feet_midpoint, forward_kinematics, lowest_sole
from .standin import FEATURES, GEAR_THICKNESS, FeatureGeometry

FPS = 30
N_BODY = 22  # pelvis + 21 body joints, as in SMPL and SMPL-X
ON_FEATURE_X = 0.25  # where the feet are when the gear lands on the feature (m from its start)
APPROACH_KEEP = 2.5  # seconds kept before the pop
EXIT_KEEP = 1.5  # seconds kept after landing
MIN_SLIDE_SPEED = 1.0  # m/s: slower recovered travel on the feature is not believable
DEFAULT_SLIDE_SPEED = 2.5  # m/s, a relaxed 50-50 on a park box


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ClipSource(Strict):
    """Who made the clip, and on what terms its motion is used."""

    credit: str  # shown on the site, e.g. "Rider: Jane Doe · Video: The Bag o' Tricks"
    creator: str
    rider: str | None = None
    url: str | None = None  # None for a friend's clip that isn't online
    terms: str  # e.g. "Motion data used with the creator's permission (2026-12-08)"


class Segment(Strict):
    start: float = Field(ge=0)  # seconds in the source video
    end: float


class Events(Strict):
    """Seconds from the start of the segment the GPU job processed."""

    pop: float
    on_feature: float
    off_feature: float
    landed: float

    @model_validator(mode="after")
    def _ordered(self) -> Events:
        t = [self.pop, self.on_feature, self.off_feature, self.landed]
        if any(b <= a for a, b in pairwise(t)):
            raise ValueError("events must be in order: pop < on_feature < off_feature < landed")
        return self


class Clip(Strict):
    schema_version: int
    id: str
    trick: str
    gear: Literal["ski", "snowboard"]
    feature: str
    stance: Literal["regular", "goofy"] | None = None  # snowboard only
    camera: Literal["static", "moving"]
    crop: str | None = None  # ffmpeg crop "w:h:x:y", e.g. to drop the black bars of a phone edit
    speed: float | None = Field(default=None, gt=0)  # m/s, used when travel isn't recovered
    source: ClipSource
    segment: Segment
    events: Events

    @model_validator(mode="after")
    def _stance(self) -> Clip:
        if (self.gear == "snowboard") != (self.stance is not None):
            raise ValueError("stance is required for snowboard clips and must be empty for skis")
        return self


def load_clip(path: Path) -> Clip:
    return Clip.model_validate(yaml.safe_load(path.read_text(encoding="utf-8")))


# --------------------------------------------------------------------------- recovered input


def load_recovered(path: Path) -> dict[str, np.ndarray]:
    """Read the GPU job's output (.npz) into fps, root_rot (T,3), body_rot (T,21,3), transl."""
    with np.load(path) as z:
        d = {k: z[k] for k in z.files}
    out = {
        "fps": float(np.asarray(d["fps"])),
        "root_rot": np.asarray(d["global_orient"], float).reshape(-1, 3),
        "body_rot": np.asarray(d["body_pose"], float).reshape(len(d["global_orient"]), -1, 3)[:, :21],
        "transl": np.asarray(d["transl"], float).reshape(-1, 3),
    }
    if "joints" in d:
        out["pelvis"] = np.asarray(d["joints"], float)[:, 0]
    return out


def _local_quats(root_rot: np.ndarray, body_rot: np.ndarray) -> np.ndarray:
    """Axis-angle (T,3) + (T,21,3) to local quaternions (T, 22, 4), xyzw."""
    aa = np.concatenate([root_rot[:, None], body_rot], axis=1)
    return R.from_rotvec(aa.reshape(-1, 3)).as_quat().reshape(len(aa), N_BODY, 4)


# --------------------------------------------------------------------------- world frame


def _up_rotation(skel: Skeleton, quats: np.ndarray) -> R:
    """Rotation that takes the world's up direction to +Y.

    Up is found from the body: averaged over a clip of someone riding, the pelvis-to-head
    direction points up, whatever convention the model's world frame used.
    """
    pos, _ = forward_kinematics(skel, np.zeros((len(quats), 3)), quats)
    up = (pos[:, skel.idx("head")] - pos[:, skel.idx("pelvis")]).mean(axis=0)
    axis = int(np.argmax(np.abs(up)))
    v = np.zeros(3)
    v[axis] = np.sign(up[axis])
    if axis == 1 and v[1] > 0:
        return R.identity()
    rot, _ = R.align_vectors([[0.0, 1.0, 0.0]], [v])
    return rot


def travel_heading(skel: Skeleton, gear: str, root: np.ndarray, quats: np.ndarray,
                   slide: np.ndarray) -> np.ndarray:
    """Horizontal direction of travel during the slide, from the body's pose.

    A snowboarder rides sideways, lead foot first: after goofy takes are mirrored, the
    lead foot is the left one, so travel points from the right ankle to the left. A skier
    faces the way they travel. Averaged over the slide.
    """
    pos, _ = forward_kinematics(skel, root, quats)
    pos = pos[slide]
    if gear == "snowboard":
        d = pos[:, skel.idx("left_ankle")] - pos[:, skel.idx("right_ankle")]
    else:
        left = pos[:, skel.idx("left_hip")] - pos[:, skel.idx("right_hip")]
        d = np.cross(left, [0.0, 1.0, 0.0])  # rest pose: +X is the left, +Y up, +Z forward
    d = d.mean(axis=0)
    d[1] = 0.0
    return d / np.linalg.norm(d)


def mirror_left_right(names: list[str], root_pos: np.ndarray, quats: np.ndarray):
    """Mirror a motion across the world's YZ plane, swapping left and right joints.

    A reflection x -> -x turns a rotation quaternion (x, y, z, w) into (x, -y, -z, w), for
    the root's world rotation and for every local rotation, since the rest pose is itself
    left-right symmetric.
    """
    q = quats.copy()
    q[..., 1:3] *= -1
    swap = list(range(len(names)))
    for i, n in enumerate(names):
        if n.startswith("left_"):
            j = names.index("right_" + n[5:])
            swap[i], swap[j] = j, i
    p = root_pos.copy()
    p[:, 0] *= -1
    return p, q[:, swap]


def _apply_world(rot: R, root_pos: np.ndarray, quats: np.ndarray):
    q = quats.copy()
    q[:, 0] = (rot * R.from_quat(quats[:, 0])).as_quat()
    return rot.apply(root_pos), q


# --------------------------------------------------------------------------- resampling


def _continuous(q: np.ndarray) -> np.ndarray:
    """Flip quaternion signs along time (axis 0) so neighbours are on the same hemisphere."""
    q = q.copy()
    for t in range(1, len(q)):
        flip = np.sum(q[t] * q[t - 1], axis=-1) < 0
        q[t][flip] *= -1
    return q


def resample(times: np.ndarray, root_pos: np.ndarray, quats: np.ndarray, new_times: np.ndarray):
    out_q = np.empty((len(new_times), quats.shape[1], 4))
    for j in range(quats.shape[1]):
        out_q[:, j] = Slerp(times, R.from_quat(quats[:, j]))(new_times).as_quat()
    out_p = np.stack([np.interp(new_times, times, root_pos[:, k]) for k in range(3)], axis=1)
    return out_p, out_q


def smooth(root_pos: np.ndarray, quats: np.ndarray, sigma: float):
    """Gaussian smoothing along time: positions directly, rotations on sign-aligned quaternions."""
    if sigma <= 0:
        return root_pos, quats
    p = gaussian_filter1d(root_pos, sigma, axis=0, mode="nearest")
    q = gaussian_filter1d(_continuous(quats), sigma, axis=0, mode="nearest")
    return p, q / np.linalg.norm(q, axis=-1, keepdims=True)


# --------------------------------------------------------------------------- grounding


def _interp_over_gaps(values: np.ndarray, known: np.ndarray) -> np.ndarray:
    idx = np.arange(len(values))
    return np.interp(idx, idx[known], values[known])


def _contact_mask(times: np.ndarray, ev: dict[str, float]) -> np.ndarray:
    """Frames where the gear touches snow or the feature."""
    return (
        (times < ev["pop"])
        | ((times >= ev["on_feature"]) & (times <= ev["off_feature"]))
        | (times >= ev["landed"])
    )


def _ramp_weight(times: np.ndarray, a: float, b: float, blend: float = 0.25) -> np.ndarray:
    """1 inside [a, b], falling smoothly to 0 over `blend` seconds outside it."""
    w = np.clip(1 - np.maximum(a - times, times - b).clip(min=0) / blend, 0, 1)
    return w * w * (3 - 2 * w)


def ground_on_feature(skel: Skeleton, gear: str, feature: str, times: np.ndarray,
                      root_pos: np.ndarray, quats: np.ndarray, ev: dict[str, float]):
    """Place a feature-frame-aligned motion on the feature. Returns root_pos and geometry."""
    rel, _ = forward_kinematics(skel, np.zeros_like(root_pos), quats)
    feet_rel = feet_midpoint(skel, rel)
    sole_rel = lowest_sole(skel, rel)
    p = root_pos.copy()

    # Along the feature: the gear lands on the feature at x = ON_FEATURE_X.
    feet_x = p[:, 0] + feet_rel[:, 0]
    x_on = np.interp(ev["on_feature"], times, feet_x)
    x_off = np.interp(ev["off_feature"], times, feet_x)
    if x_off - x_on < 1.0:
        raise ValueError(f"the rider covers only {x_off - x_on:.2f} m on the feature: "
                         "check the on_feature and off_feature times")
    p[:, 0] += ON_FEATURE_X - x_on
    x_pop = np.interp(ev["pop"], times, p[:, 0] + feet_rel[:, 0])

    base = FEATURES[feature]
    ramp_len = base.ramp_end - base.ramp_start
    ramp_end = min(float(x_pop), -0.1)
    geo = FeatureGeometry(top=base.top, ramp_start=round(ramp_end - ramp_len, 2),
                          ramp_end=round(ramp_end, 2),
                          length=round(float(x_off - x_on) + 2 * ON_FEATURE_X, 2))

    # Up: soles on the surface (plus gear thickness) in contact, air shape kept between.
    contact = _contact_mask(times, ev)
    feet_x = p[:, 0] + feet_rel[:, 0]
    surface = geo.surface(feet_x)
    on = (times >= ev["on_feature"]) & (times <= ev["off_feature"])
    surface[on] = geo.top
    target = surface + GEAR_THICKNESS[gear] - sole_rel
    dy = np.where(contact, target - p[:, 1], 0.0)
    p[:, 1] += _interp_over_gaps(dy, contact)

    # Across: feet over the centre line during the slide, blending in and out around it.
    feet_z = p[:, 2] + feet_rel[:, 2]
    p[:, 2] -= feet_z[on].mean()
    resid = -(p[:, 2] + feet_rel[:, 2])
    resid = _interp_over_gaps(np.where(on, resid, 0.0), on)
    p[:, 2] += _ramp_weight(times, ev["on_feature"], ev["off_feature"]) * resid
    return p, geo


# --------------------------------------------------------------------------- whole pipeline


def phases_from_events(ev: dict[str, float], end: float) -> list[dict]:
    """Same phase boundaries as the stand-in clips: the slide starts once the rider settles."""
    def r(x: float) -> float:
        return round(float(x), 3)

    return [
        {"id": "approach", "start": 0.0, "end": r(ev["pop"])},
        {"id": "takeoff", "start": r(ev["pop"]), "end": r(ev["on_feature"] + 0.15)},
        {"id": "slide", "start": r(ev["on_feature"] + 0.15), "end": r(ev["off_feature"])},
        {"id": "exit", "start": r(ev["off_feature"]), "end": r(end)},
    ]


def recover_clip(skel: Skeleton, clip: Clip, rec: dict[str, np.ndarray],
                 sigma: float = 1.0) -> Motion:
    """Recovered SMPL-X parameters + the clip's annotation -> a grounded motion clip."""
    quats = _local_quats(rec["root_rot"], rec["body_rot"])
    root = rec.get("pelvis", rec["transl"])
    times = np.arange(len(quats)) / rec["fps"]
    ev = clip.events.model_dump()
    if ev["landed"] > times[-1]:
        raise ValueError(f"landing at {ev['landed']} s is past the end of the recovered "
                         f"motion ({times[-1]:.2f} s)")

    root, quats = _apply_world(_up_rotation(skel, quats), root, quats)
    mirrored = clip.stance == "goofy"
    if mirrored:
        root, quats = mirror_left_right(skel.names, root, quats)

    # Travel direction on the feature becomes +X. The heading comes from the body, which
    # one camera sees well, rather than from the recovered path, which it often doesn't.
    slide = (times >= ev["on_feature"]) & (times <= ev["off_feature"])
    d = travel_heading(skel, clip.gear, root, quats, slide)
    yaw = R.from_euler("y", np.arctan2(d[2], d[0]))
    root, quats = _apply_world(yaw, root, quats)

    # Video models learn travel from steps, so a rider gliding on a board barely moves in
    # their world frame. When the recovered travel is too slow to be real, keep the
    # recovered pose and sideways sway and replace travel along the feature with a steady
    # glide at the clip's speed.
    dur = ev["off_feature"] - ev["on_feature"]
    recovered_speed = float(root[slide][-1, 0] - root[slide][0, 0]) / dur
    synthesized = recovered_speed < MIN_SLIDE_SPEED
    speed = clip.speed or DEFAULT_SLIDE_SPEED
    if synthesized:
        root = root.copy()
        root[:, 0] = speed * (times - ev["on_feature"])
        slide_pitch = 0.0
    else:
        slide_pitch = float(np.degrees(np.arctan2(root[slide][-1, 1] - root[slide][0, 1],
                                                  root[slide][-1, 0] - root[slide][0, 0])))

    # Keep a window around the trick, resample, smooth.
    t0 = max(0.0, ev["pop"] - APPROACH_KEEP)
    t1 = min(float(times[-1]), ev["landed"] + EXIT_KEEP)
    new_t = np.arange(t0, t1, 1 / FPS)
    root, quats = resample(times, root, quats, new_t)
    root, quats = smooth(root, quats, sigma)
    new_t = new_t - t0
    ev = {k: round(v - t0, 3) for k, v in ev.items()}

    root, geo = ground_on_feature(skel, clip.gear, clip.feature, new_t, root, quats, ev)
    end = float(new_t[-1] + 1 / FPS)
    meta = {
        "trick": clip.trick, "gear": clip.gear, "feature": clip.feature,
        "stance": "regular" if clip.gear == "snowboard" else None,
        "source": {
            "kind": "rider_clip",
            "note": f"Motion recovered from video with GVHMR. {clip.source.terms}",
            "credits": [{"credit": clip.source.credit, "url": clip.source.url}],
        },
        "feature_geometry": {"top": geo.top, "ramp_start": geo.ramp_start,
                             "ramp_end": geo.ramp_end, "length": geo.length},
        "events": ev,
        "recovery": {
            "clip": clip.id, "model": "GVHMR", "camera": clip.camera,
            "fps_in": rec["fps"], "smoothing_sigma_frames": sigma,
            "mirrored_from_goofy": mirrored, "slide_pitch_deg": round(slide_pitch, 1),
            "recovered_slide_speed": round(recovered_speed, 2),
            "travel": "synthesized" if synthesized else "recovered",
            **({"synthesized_speed": speed} if synthesized else {}),
        },
    }
    return Motion(FPS, list(skel.names), root, quats, phases_from_events(ev, end), meta)
