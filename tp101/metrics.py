"""Pose metrics that turn coaching cues into numbers.

World axes: +X runs along the feature (direction of travel), +Y is up, Z is across the
feature. Measuring in this feature frame, rather than in the rider's body frame, makes
each metric mean the same thing for a skier (who faces down the feature) and a
snowboarder (who stands sideways). Definitions match data/metrics.yaml.
"""

from __future__ import annotations

import numpy as np

from .motion import Motion, Skeleton, forward_kinematics

Gear = str


def _angle_deg(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    cos = np.sum(a * b, axis=-1) / (np.linalg.norm(a, axis=-1) * np.linalg.norm(b, axis=-1))
    return np.degrees(np.arccos(np.clip(cos, -1.0, 1.0)))


def compute_metrics(skel: Skeleton, motion: Motion, gear: Gear) -> dict[str, np.ndarray]:
    """Per-frame metric values, keyed by metric id."""
    pos, rot = forward_kinematics(skel, motion.root_pos, motion.quats)
    j = {n: pos[:, skel.idx(n)] for n in skel.names}
    leg = skel.leg_length
    feet_mid = (j["left_ankle"] + j["right_ankle"]) / 2

    out: dict[str, np.ndarray] = {}
    out["fore_aft_balance"] = (j["pelvis"][:, 0] - feet_mid[:, 0]) / leg
    out["lateral_balance"] = (j["pelvis"][:, 2] - feet_mid[:, 2]) / leg

    def knee_angle(side: str) -> np.ndarray:
        return _angle_deg(j[f"{side}_hip"] - j[f"{side}_knee"], j[f"{side}_ankle"] - j[f"{side}_knee"])

    out["knee_flexion"] = (knee_angle("left") + knee_angle("right")) / 2

    torso = j["neck"] - j["pelvis"]
    out["torso_pitch"] = np.degrees(np.arctan2(torso[:, 0], torso[:, 1]))

    head_fwd = rot[skel.idx("head")].apply([0.0, 0.0, 1.0])
    out["head_pitch"] = np.degrees(np.arcsin(np.clip(-head_fwd[:, 1], -1, 1)))

    shoulders = j["left_shoulder"] - j["right_shoulder"]
    shoulders[:, 1] = 0
    if gear == "snowboard":
        expected = j["left_ankle"] - j["right_ankle"]  # board axis, from the feet
    else:
        ski_dir = (j["left_foot"] - j["left_ankle"]) + (j["right_foot"] - j["right_ankle"])
        expected = np.stack([ski_dir[:, 2], np.zeros(len(ski_dir)), -ski_dir[:, 0]], axis=1)
    expected[:, 1] = 0
    ang = _angle_deg(shoulders, expected)
    out["shoulder_alignment"] = np.minimum(ang, 180 - ang)
    return out


def approach_speed_change(motion: Motion, window_s: float = 1.0) -> float:
    """Percent change in pelvis speed along the feature over the last second before takeoff."""
    takeoff = next(p for p in motion.phases if p["id"] == "takeoff")["start"]
    t = motion.times
    vx = np.gradient(motion.root_pos[:, 0], t)
    before = (t >= takeoff - window_s) & (t < takeoff)
    v = vx[before]
    third = max(1, len(v) // 3)
    v0, v1 = v[:third].mean(), v[-third:].mean()
    return float((v1 - v0) / v0 * 100)


def summarize_by_phase(skel: Skeleton, motion: Motion, gear: Gear) -> dict[str, dict[str, float]]:
    """Mean of each metric within each phase."""
    per_frame = compute_metrics(skel, motion, gear)
    return {
        p["id"]: {k: float(v[motion.phase_mask(p["id"])].mean()) for k, v in per_frame.items()}
        for p in motion.phases
    }
