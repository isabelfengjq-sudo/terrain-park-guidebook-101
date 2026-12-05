"""Skeleton, motion clips and forward kinematics.

A motion clip stores, per frame, the root (pelvis) position and one local rotation per
joint as a quaternion (x, y, z, w). The joint list follows SMPL's body joints, so motion
recovered from video by SMPL-based models (phase 2) uses the same format as the
hand-posed stand-in clips (phase 1). The website plays these files directly.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation as R


@dataclass(frozen=True)
class Skeleton:
    names: list[str]
    parents: list[int]  # -1 for the root
    offsets: np.ndarray  # (J, 3) offset of each joint from its parent, rest pose
    rest_root_height: float

    @classmethod
    def load(cls, path: Path) -> Skeleton:
        spec = json.loads(path.read_text())
        names = [j["name"] for j in spec["joints"]]
        index = {n: i for i, n in enumerate(names)}
        parents = [-1 if j["parent"] is None else index[j["parent"]] for j in spec["joints"]]
        if any(p >= i for i, p in enumerate(parents)):
            raise ValueError("joints must be listed parent-first")
        offsets = np.array([j["offset"] for j in spec["joints"]], dtype=float)
        return cls(names, parents, offsets, spec["rest_root_height"])

    def idx(self, name: str) -> int:
        return self.names.index(name)

    @property
    def leg_length(self) -> float:
        chain = ["left_knee", "left_ankle"]  # hip to ankle
        return float(sum(np.linalg.norm(self.offsets[self.idx(n)]) for n in chain))


@dataclass
class Motion:
    fps: float
    joints: list[str]
    root_pos: np.ndarray  # (T, 3)
    quats: np.ndarray  # (T, J, 4) local rotations, xyzw
    phases: list[dict] = field(default_factory=list)  # [{"id", "start", "end"}] in seconds
    meta: dict = field(default_factory=dict)

    @property
    def n_frames(self) -> int:
        return self.root_pos.shape[0]

    @property
    def times(self) -> np.ndarray:
        return np.arange(self.n_frames) / self.fps

    def phase_mask(self, phase_id: str) -> np.ndarray:
        p = next(p for p in self.phases if p["id"] == phase_id)
        t = self.times
        return (t >= p["start"]) & (t < p["end"])

    def to_json(self, decimals: int = 4) -> dict:
        return {
            "format": "tp101-motion/1",
            "fps": self.fps,
            "joints": self.joints,
            "phases": self.phases,
            "meta": self.meta,
            "root_pos": np.round(self.root_pos, decimals).tolist(),
            "quats": np.round(self.quats, decimals).reshape(self.n_frames, -1).tolist(),
        }

    @classmethod
    def from_json(cls, d: dict) -> Motion:
        n_j = len(d["joints"])
        quats = np.asarray(d["quats"], dtype=float).reshape(-1, n_j, 4)
        quats /= np.linalg.norm(quats, axis=-1, keepdims=True)
        return cls(d["fps"], d["joints"], np.asarray(d["root_pos"], float), quats,
                   d["phases"], d.get("meta", {}))


SOLE_BELOW_FOOT = 0.025  # sole of the boot below the foot (toe) joint, metres
SOLE_BELOW_ANKLE = 0.085  # and below the ankle joint


def lowest_sole(skel: Skeleton, pos: np.ndarray) -> np.ndarray:
    """Height (T,) of the lowest point of either boot sole, from joint positions (T, J, 3)."""
    feet = [skel.idx("left_foot"), skel.idx("right_foot")]
    ankles = [skel.idx("left_ankle"), skel.idx("right_ankle")]
    return np.concatenate([
        pos[:, feet, 1] - SOLE_BELOW_FOOT, pos[:, ankles, 1] - SOLE_BELOW_ANKLE,
    ], axis=1).min(axis=1)


def feet_midpoint(skel: Skeleton, pos: np.ndarray) -> np.ndarray:
    """Midpoint (T, 3) of the two ankles."""
    return (pos[:, skel.idx("left_ankle")] + pos[:, skel.idx("right_ankle")]) / 2


def forward_kinematics(skel: Skeleton, root_pos: np.ndarray, quats: np.ndarray):
    """Global joint positions (T, J, 3) and rotations (list of J Rotation stacks)."""
    n_j = len(skel.names)
    glob_rot: list[R] = [None] * n_j  # type: ignore[list-item]
    pos = np.zeros((root_pos.shape[0], n_j, 3))
    for j in range(n_j):
        local = R.from_quat(quats[:, j])
        p = skel.parents[j]
        if p < 0:
            glob_rot[j] = local
            pos[:, j] = root_pos
        else:
            glob_rot[j] = glob_rot[p] * local
            pos[:, j] = pos[:, p] + glob_rot[p].apply(skel.offsets[j])
    return pos, glob_rot
