"""Quality scores for a motion clip: numbers that catch what looks wrong.

A clip can pass every coaching metric and still look broken: a hand that snaps between
two frames, boots sunk into the box, a knee bending the wrong way. These scores make
those problems measurable, so a change to the pipeline is judged by numbers and not
only by eye:

- jolts per minute: frames where some joint accelerates relative to the pelvis faster
  than a body plausibly does, counted as separate events
- sole gap on the feature: how far the boots float above or sink into the box or tube
  during the slide (gear thickness included), and how often it is off by a lot
- line offset: how far the feet drift off the feature's centre line during the slide
- knee hyperextension: share of frames where a knee bends backwards
"""

from __future__ import annotations

import numpy as np
from scipy.spatial.transform import Rotation as R

from .motion import Motion, Skeleton, feet_midpoint, forward_kinematics, lowest_sole
from .standin import GEAR_THICKNESS

JOLT_ACCEL = 60.0  # m/s^2 relative to the pelvis: about 6 g, a snap no limb makes on its own
SINK_LIMIT = 0.02  # m below the surface counts as sunk in
FLOAT_LIMIT = 0.04  # m above the surface counts as floating
HYPEREXTENSION = np.radians(10)


def relative_acceleration(skel: Skeleton, motion: Motion) -> np.ndarray:
    """Largest joint acceleration (T,) relative to the pelvis, by central differences."""
    pos, _ = forward_kinematics(skel, motion.root_pos, motion.quats)
    rel = pos - pos[:, :1]
    acc = np.zeros(len(rel))
    acc[1:-1] = np.linalg.norm(rel[2:] - 2 * rel[1:-1] + rel[:-2], axis=-1).max(axis=1)
    return acc * motion.fps**2


def jolts_per_minute(skel: Skeleton, motion: Motion, threshold: float = JOLT_ACCEL) -> float:
    over = relative_acceleration(skel, motion) > threshold
    events = int(over[0]) + int(np.sum(over[1:] & ~over[:-1]))
    return events / (motion.n_frames / motion.fps / 60)


def quality_report(skel: Skeleton, motion: Motion, gear: str) -> dict[str, float]:
    pos, _ = forward_kinematics(skel, motion.root_pos, motion.quats)
    slide = motion.phase_mask("slide")
    top = motion.meta["feature_geometry"]["top"]
    gap = lowest_sole(skel, pos)[slide] - top - GEAR_THICKNESS[gear]
    line = np.abs(feet_midpoint(skel, pos)[slide, 2])

    knees = [skel.idx("left_knee"), skel.idx("right_knee")]
    bend = np.stack([R.from_quat(motion.quats[:, k]).as_rotvec()[:, 0] for k in knees], axis=1)

    return {
        "jolts_per_min": round(jolts_per_minute(skel, motion), 1),
        "slide_sole_gap_cm": round(float(np.mean(np.abs(gap))) * 100, 1),
        "slide_sunk_pct": round(float(np.mean(gap < -SINK_LIMIT)) * 100, 1),
        "slide_floating_pct": round(float(np.mean(gap > FLOAT_LIMIT)) * 100, 1),
        "slide_line_offset_cm": round(float(line.mean()) * 100, 1),
        "knee_hyperextension_pct": round(float(np.mean(bend < -HYPEREXTENSION)) * 100, 1),
    }
