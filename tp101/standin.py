"""Hand-posed stand-in motion for phase 1.

Until motion from credited riders is available (phase 2), the site plays clips built
here from a handful of key poses that follow the 50-50 cues. They use the same file
format as recovered motion, so swapping them out later changes no site code.

Conventions: joint rotations are local, in degrees, as (rx, ry, rz) applied in Y-X-Z
order. In a joint's rest frame +Z is the body's forward, +Y up and +X the body's left.
Positive rx bends a spine joint forward, positive knee rx bends the knee, negative hip
rx lifts the thigh forward.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy.spatial.transform import Rotation as R
from scipy.spatial.transform import Slerp

from .motion import Motion, Skeleton, forward_kinematics, lowest_sole

FPS = 30
SPEED = 3.0  # m/s along the feature
START_X, END_X = -7.0, 10.0
GEAR_THICKNESS = {"ski": 0.03, "snowboard": 0.03}

Pose = dict[str, tuple[float, float, float]]


@dataclass(frozen=True)
class FeatureGeometry:
    """Ride-on snow ramp, a gap, then a flat feature from x=0 to x=length."""

    top: float  # height of the riding surface (m)
    ramp_start: float
    ramp_end: float = -0.3
    length: float = 6.0

    def surface(self, x: np.ndarray) -> np.ndarray:
        x = np.asarray(x, float)
        ramp = np.clip((x - self.ramp_start) / (self.ramp_end - self.ramp_start), 0, 1)
        y = np.where(x < self.ramp_end, ramp * self.top, 0.0)
        return np.where((x >= 0) & (x <= self.length), self.top, y)


FEATURES = {
    "flat_box": FeatureGeometry(top=0.30, ramp_start=-1.8),
    "tube": FeatureGeometry(top=0.55, ramp_start=-2.1),
}


def _ski_arms(down: float, fwd: float, elbow: float) -> Pose:
    return {
        "left_shoulder": (0, -fwd, -down), "right_shoulder": (0, fwd, down),
        "left_elbow": (0, -elbow, 0), "right_elbow": (0, elbow, 0),
    }


def _ski(hip: float, knee: float, pelvis: float = 12, arms=(62, 35, 45), head=-10) -> Pose:
    return {
        "pelvis": (pelvis, 90, 0),
        "spine1": (5, 0, 0), "spine2": (4, 0, 0),
        "neck": (head, 0, 0), "head": (-6, 0, 0),
        "left_hip": (hip, 0, 4), "right_hip": (hip, 0, -4),
        "left_knee": (knee, 0, 0), "right_knee": (knee, 0, 0),
        **_ski_arms(*arms),
    }


def _board(front_hip: float, front_knee: float, back_hip: float, back_knee: float,
           pelvis: float = 8, front_arm: float = 48, back_arm: float = 58) -> Pose:
    # Regular stance: left foot leads toward +X, chest faces +Z, head turned to the nose.
    return {
        "pelvis": (pelvis, 0, 0),
        "spine1": (4, 2, 0), "spine2": (3, 3, 0),
        "neck": (-6, 35, 0), "head": (-4, 38, 0),
        "left_hip": (front_hip, 0, 15), "right_hip": (back_hip, 0, -15),
        "left_knee": (front_knee, 0, 0), "right_knee": (back_knee, 0, 0),
        "left_shoulder": (0, -12, -front_arm), "right_shoulder": (0, 12, back_arm),
        "left_elbow": (0, -25, 0), "right_elbow": (0, 30, 0),
    }


FOOT_YAW = {"ski": (90.0, 90.0), "snowboard": (15.0, -6.0)}  # (left, right) degrees

SKI_POSES: dict[str, Pose] = {
    "stance": _ski(-48, 68),
    "compress": _ski(-60, 88, pelvis=15),
    "pop": _ski(-24, 30, pelvis=8, arms=(55, 40, 40)),
    "air": _ski(-44, 62),
    "absorb_on": _ski(-56, 80, pelvis=14),
    "slide": _ski(-46, 64, arms=(55, 40, 40)),
    "slide_a": {**_ski(-46, 64), **_ski_arms(50, 40, 40),
                "right_shoulder": (0, 40, 60)},
    "slide_b": {**_ski(-46, 64), **_ski_arms(50, 40, 40),
                "left_shoulder": (0, -40, -60)},
    "exit_pop": _ski(-30, 40, pelvis=9),
    "land": _ski(-68, 98, pelvis=18),
}

BOARD_POSES: dict[str, Pose] = {
    "stance": _board(-38, 58, -38, 58),
    "compress": _board(-52, 82, -48, 78, pelvis=12),
    "pop": _board(-58, 88, -18, 28, pelvis=6),
    "air": _board(-46, 70, -44, 68),
    "absorb_on": _board(-50, 76, -50, 76, pelvis=10),
    "slide": _board(-38, 58, -38, 58, front_arm=44, back_arm=60),
    "slide_a": _board(-38, 58, -38, 58, front_arm=40, back_arm=66),
    "slide_b": _board(-38, 58, -38, 58, front_arm=50, back_arm=54),
    "exit_pop": _board(-30, 44, -26, 40, pelvis=6),
    "land": _board(-62, 96, -62, 96, pelvis=14),
}


def _x(t):
    return START_X + SPEED * np.asarray(t, float)


def _t(x: float) -> float:
    return (x - START_X) / SPEED


def build_standin(skel: Skeleton, gear: str, feature: str) -> Motion:
    geo = FEATURES[feature]
    poses = SKI_POSES if gear == "ski" else BOARD_POSES

    t_pop = _t(geo.ramp_end)
    t_on = _t(0.4)
    t_leave = _t(geo.length)
    t_ground = t_leave + np.sqrt(2 * geo.top / 9.81) + 0.12
    t_end = _t(END_X)

    keys = [
        (0.0, "stance"), (t_pop - 0.6, "stance"), (t_pop - 0.18, "compress"),
        (t_pop, "pop"), (t_pop + 0.1, "air"), (t_on, "absorb_on"), (t_on + 0.3, "slide"),
        (t_on + 0.75, "slide_a"), (t_on + 1.25, "slide_b"), (t_leave - 0.15, "slide"),
        (t_leave, "exit_pop"), (t_leave + 0.12, "air"), (t_ground, "land"),
        (t_ground + 0.45, "stance"), (t_end, "stance"),
    ]
    key_t = np.array([k[0] for k in keys])
    times = np.arange(0, t_end, 1 / FPS)
    n_j = len(skel.names)
    quats = np.zeros((len(times), n_j, 4))
    quats[..., 3] = 1.0

    for j, name in enumerate(skel.names):
        eulers = [poses[k].get(name, (0.0, 0.0, 0.0)) for _, k in keys]
        rots = R.from_euler("YXZ", [(e[1], e[0], e[2]) for e in eulers], degrees=True)
        quats[:, j] = Slerp(key_t, rots)(times).as_quat()

    # Keep each foot flat on its ski or board: solve the ankle from the knee's rotation.
    root0 = np.zeros((len(times), 3))
    _, rot = forward_kinematics(skel, root0, quats)
    for side, yaw in zip(("left", "right"), FOOT_YAW[gear]):
        knee = rot[skel.idx(f"{side}_knee")]
        target = R.from_euler("Y", np.full((len(times), 1), yaw), degrees=True)
        quats[:, skel.idx(f"{side}_ankle")] = (knee.inv() * target).as_quat()

    # Place the root so the lowest sole touches the surface, with arcs for the two airs.
    pos, _ = forward_kinematics(skel, root0, quats)
    soles = lowest_sole(skel, pos)
    lift = -soles + GEAR_THICKNESS[gear]  # root height that puts the gear on y=0
    x = _x(times)
    y = geo.surface(x) + lift
    for a, b, h in [(t_pop, t_on, 0.12), (t_leave, t_ground, 0.06)]:
        m = (times >= a) & (times <= b)
        ya = geo.surface(_x(a)) + np.interp(a, times, lift)
        yb = geo.surface(_x(b)) + np.interp(b, times, lift)
        s = (times[m] - a) / (b - a)
        y[m] = ya + (yb - ya) * s + 4 * h * s * (1 - s)

    z = np.zeros_like(times)
    on = (times > t_on) & (times < t_leave)
    z[on] = 0.012 * np.sin((times[on] - t_on) * 2 * np.pi / 1.1)  # small balance sway

    phases = [
        {"id": "approach", "start": 0.0, "end": round(float(t_pop), 3)},
        {"id": "takeoff", "start": round(float(t_pop), 3), "end": round(float(t_on + 0.15), 3)},
        {"id": "slide", "start": round(float(t_on + 0.15), 3), "end": round(float(t_leave), 3)},
        {"id": "exit", "start": round(float(t_leave), 3), "end": round(float(t_end), 3)},
    ]
    meta = {
        "trick": "fifty_fifty", "gear": gear, "feature": feature,
        "stance": "regular" if gear == "snowboard" else None,
        "source": {
            "kind": "stand_in",
            "note": "Hand-posed placeholder built from the cues. Replaced by motion "
                    "recovered from credited riders in phase 2.",
        },
        "feature_geometry": {"top": geo.top, "ramp_start": geo.ramp_start,
                             "ramp_end": geo.ramp_end, "length": geo.length},
        "events": {"pop": round(float(t_pop), 3), "on_feature": round(float(t_on), 3),
                   "off_feature": round(float(t_leave), 3), "landed": round(float(t_ground), 3)},
    }
    return Motion(FPS, list(skel.names), np.stack([x, y, z], axis=1), quats, phases, meta)
