"""Technique the eye can't read from a skeleton: where the body's mass is, and where the
feet take its weight.

Coaches read three things off a rider that joint angles alone don't show:

* the line (走线): the path the feet draw on the snow before the takeoff, and how far out the
  rider is straight and on the feature's centre line;
* the centre of mass over the feature (在道具上的重心): whether the body's mass sits above
  the feet and above the middle of the feature;
* how the weight splits between the feet: front and back foot on a board, heel and toe of the
  boots on skis, and left and right (one ski against the other, or toe edge against heel edge).

All of it comes from the same skeleton that video recovery and the rig both write, so a
filmed take and the rig's reference are measured the same way.

Centre of mass: a segment model (de Leva 1996, the standard adjustment of Zatsiorsky's
cadaver data): each body segment's share of total mass, placed along the segment.

Weight split: the feet push on the gear wherever the centre of pressure is. When the rider
moves at a steady speed it sits straight below the centre of mass; when the rider brakes,
speeds up or turns it shifts (the zero-moment point: x_p = x_c - h * a_x / (g + a_y)).
The split is where that point falls between the two feet. It is an estimate from body
position, not a pressure measurement: what a coach reads from video, with numbers on it.

World axes as everywhere: +X along the feature (direction of travel), +Y up, Z across.
"""

from __future__ import annotations

import numpy as np
from scipy.ndimage import gaussian_filter1d

from .motion import SOLE_BELOW_ANKLE, Motion, Skeleton, forward_kinematics

G = 9.81

# (segment, proximal joint, distal joint, share of body mass, centre of mass from proximal end)
# de Leva (1996), averaged over the male and female tables.
SEGMENTS: list[tuple[str, str, str, float, float]] = [
    ("thigh_l", "left_hip", "left_knee", 0.1478 * 0.5 + 0.1416 * 0.5, 0.40),
    ("thigh_r", "right_hip", "right_knee", 0.1478 * 0.5 + 0.1416 * 0.5, 0.40),
    ("shank_l", "left_knee", "left_ankle", 0.0481 * 0.5 + 0.0433 * 0.5, 0.44),
    ("shank_r", "right_knee", "right_ankle", 0.0481 * 0.5 + 0.0433 * 0.5, 0.44),
    ("foot_l", "left_ankle", "left_foot", 0.0129 * 0.5 + 0.0137 * 0.5, 0.44),
    ("foot_r", "right_ankle", "right_foot", 0.0129 * 0.5 + 0.0137 * 0.5, 0.44),
    ("upper_arm_l", "left_shoulder", "left_elbow", 0.0255 * 0.5 + 0.0271 * 0.5, 0.57),
    ("upper_arm_r", "right_shoulder", "right_elbow", 0.0255 * 0.5 + 0.0271 * 0.5, 0.57),
    ("forearm_l", "left_elbow", "left_wrist", 0.0138 * 0.5 + 0.0162 * 0.5, 0.45),
    ("forearm_r", "right_elbow", "right_wrist", 0.0138 * 0.5 + 0.0162 * 0.5, 0.45),
]
HAND = 0.0056 * 0.5 + 0.0061 * 0.5          # each hand, a little past the wrist
HEAD = 0.0668 * 0.5 + 0.0694 * 0.5          # head and neck
TRUNK = 1.0 - sum(s[3] for s in SEGMENTS) - 2 * HAND - HEAD
TRUNK_FROM_NECK = 0.45                      # the trunk's centre, from the neck toward the hips

BOOT_HEEL = 0.07   # heel of the boot sole behind the ankle joint, metres
BOOT_TOE = 0.07    # toe of the boot sole past the foot (toe) joint
BOARD_TOE_SHIFT = 0.04  # a board's centre line sits this far toward the toes of the ankles
BOARD_HALF_WIDTH = 0.125
CONTACT_GAP = 0.05  # the soles within this of the surface below count as standing on it


def center_of_mass(skel: Skeleton, pos: np.ndarray) -> np.ndarray:
    """Whole-body centre of mass (T, 3) from joint positions (T, J, 3)."""
    j = lambda n: pos[:, skel.idx(n)]
    com = np.zeros(pos[:, 0].shape)
    for _, a, b, mass, at in SEGMENTS:
        com += mass * (j(a) + at * (j(b) - j(a)))
    for side in ("left", "right"):
        hand = j(f"{side}_wrist") + 0.35 * (j(f"{side}_wrist") - j(f"{side}_elbow"))
        com += HAND * hand
    head = j("head") + 0.3 * (j("head") - j("neck"))
    com += HEAD * head
    hips = (j("left_hip") + j("right_hip")) / 2
    com += TRUNK * (j("neck") + TRUNK_FROM_NECK * (hips - j("neck")))
    return com


def surface_height(geo: dict, x: np.ndarray, z: np.ndarray | None = None) -> np.ndarray:
    """Height of what the rider stands on at x: snow, the takeoff ramp or the feature's top."""
    x = np.asarray(x, float)
    ramp = np.clip((x - geo["ramp_start"]) / (geo["ramp_end"] - geo["ramp_start"]), 0, 1) * geo["top"]
    on = (x >= geo["ramp_end"]) & (x <= geo["length"])
    return np.where(on, geo["top"], np.where(x < geo["ramp_end"], ramp, 0.0))


def _unit(v: np.ndarray) -> np.ndarray:
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def boot_soles(skel: Skeleton, pos: np.ndarray) -> dict[str, np.ndarray]:
    """Heel and toe (T, 3) of each boot sole, on the soles' plane."""
    out = {}
    for side, s in (("left", "l"), ("right", "r")):
        ankle, toe = pos[:, skel.idx(f"{side}_ankle")], pos[:, skel.idx(f"{side}_foot")]
        d = toe - ankle
        d[:, 1] = 0
        d = _unit(d)
        sole_y = ankle[:, 1] - SOLE_BELOW_ANKLE
        heel, tip = ankle - BOOT_HEEL * d, toe + BOOT_TOE * d
        heel[:, 1] = tip[:, 1] = sole_y
        out[f"heel_{s}"], out[f"toe_{s}"] = heel, tip
    return out


def in_contact(motion: Motion, pos: np.ndarray, skel: Skeleton) -> np.ndarray:
    """(T,) True while the gear is on the snow, the ramp or the feature (not in the air)."""
    t = motion.times
    ev = motion.meta.get("events") or {}
    if {"pop", "on_feature", "off_feature", "landed"} <= ev.keys():
        # the pop is the last push: the gear leaves a beat after it
        air = ((t > ev["pop"] + 0.1) & (t < ev["on_feature"])) | ((t > ev["off_feature"]) & (t < ev["landed"]))
        return ~air
    geo = motion.meta["feature_geometry"]
    mid = (pos[:, skel.idx("left_ankle")] + pos[:, skel.idx("right_ankle")]) / 2
    sole = mid[:, 1] - SOLE_BELOW_ANKLE
    return sole - surface_height(geo, mid[:, 0]) < CONTACT_GAP


def _accel(x: np.ndarray, fps: float, smooth_s: float) -> np.ndarray:
    """Second derivative (T, 3) of x smoothed over `smooth_s`, carried on past both ends at its own velocity
    (so the clip's ends don't read as braking)."""
    sig = max(smooth_s * fps, 0.5)
    pad = min(int(4 * sig) + 2, len(x) - 1)
    head = 2 * x[0] - x[1:pad + 1][::-1]
    tail = 2 * x[-1] - x[-pad - 1:-1][::-1]
    c = gaussian_filter1d(np.concatenate([head, x, tail]), sig, axis=0, mode="nearest")
    return np.gradient(np.gradient(c, 1 / fps, axis=0), 1 / fps, axis=0)[pad:-pad]


def pressure_point(com: np.ndarray, fps: float, surface_y: np.ndarray, smooth_s: float = 0.12,
                   base: np.ndarray | None = None) -> np.ndarray:
    """Centre of pressure (T, 3) on the surface: the zero-moment point of the centre of mass.

    Accelerations come from the centre of mass smoothed over `smooth_s` (video jitter would
    otherwise swamp them). With no acceleration it is the point straight below the centre of mass.

    `base`: the feet's path. When given, the sideways acceleration (square to the direction of
    travel, on the snow's plane) is the feet's, not the centre of mass's: in a turn the body leans
    as the turn needs (quasi-statically), so a rider leaning just right for the turn presses the
    middle of the base, and leaning too far in or out shows. (Taken from the centre of mass, the
    lean's own quick changes would swamp it.) Along the travel and vertically it stays the centre
    of mass's, where pops, landings and braking live.
    """
    a = _accel(com, fps, smooth_s)
    if base is not None:
        sig = max(smooth_s * fps, 0.5)
        vel = np.gradient(gaussian_filter1d(base, sig, axis=0, mode="nearest"), 1 / fps, axis=0)
        travel = _unit(vel * [1, 0, 1])
        side = np.stack([-travel[:, 2], np.zeros(len(travel)), travel[:, 0]], axis=1)
        a_base = _accel(base, fps, smooth_s)
        a += (np.sum(a_base * side, axis=1) - np.sum(a * side, axis=1))[:, None] * side
    h = com[:, 1] - surface_y
    denom = np.maximum(G + a[:, 1], 0.2 * G)
    p = com.copy()
    p[:, 0] = com[:, 0] - h * a[:, 0] / denom
    p[:, 2] = com[:, 2] - h * a[:, 2] / denom
    p[:, 1] = surface_y
    return p


def _share(p: np.ndarray, back: np.ndarray, front: np.ndarray) -> np.ndarray:
    """Where p falls on the back-to-front segment, on the snow's plane: 0 at back, 1 at front."""
    d = (front - back)[:, [0, 2]]
    r = (p - back)[:, [0, 2]]
    return np.sum(r * d, axis=1) / np.maximum(np.sum(d * d, axis=1), 1e-9)


def technique_tracks(skel: Skeleton, motion: Motion, gear: str) -> dict[str, np.ndarray]:
    """Per-frame technique values. Splits are NaN while the rider is in the air.

    com          (T, 3) centre of mass
    cop          (T, 3) centre of pressure on the surface
    path         (T, 3) midpoint of the feet on the surface: the line drawn on the snow
    support      (T, 4, 3) corners of the base of support (the boots' soles)
    contact      (T,) the gear is on a surface
    fore_aft     (T,) board: share on the front foot. Skis: heel (0) to toe (1) of the boots
    side         (T,) board: heel edge (0) to toe edge (1). Skis: share on the right ski
    com_offset   (T,) the centre of mass across the feature from its centre line, metres
    """
    pos, _ = forward_kinematics(skel, motion.root_pos, motion.quats)
    geo = motion.meta["feature_geometry"]
    com = center_of_mass(skel, pos)
    soles = boot_soles(skel, pos)
    path = (soles["heel_l"] + soles["toe_l"] + soles["heel_r"] + soles["toe_r"]) / 4
    contact = in_contact(motion, pos, skel)
    surf = np.where(contact, path[:, 1], surface_height(geo, com[:, 0]))
    cop = pressure_point(com, motion.fps, surf, base=path)

    al, ar = pos[:, skel.idx("left_ankle")], pos[:, skel.idx("right_ankle")]
    if gear == "snowboard":
        regular = (motion.meta.get("stance") or "regular") != "goofy"
        front, back = (al, ar) if regular else (ar, al)
        fore_aft = _share(cop, back, front)
        axis = _unit((front - back) * [1, 0, 1])
        # the toe edge is the side the rider faces: square to the board, on the side the hips face
        hips = pos[:, skel.idx("left_hip")] - pos[:, skel.idx("right_hip")]
        facing = np.cross(hips, [0.0, 1.0, 0.0]) * [1, 0, 1]
        toes = _unit(np.cross([0.0, 1.0, 0.0], axis))
        toes *= np.sign(np.sum(toes * facing, axis=1, keepdims=True) + 1e-9)
        centre = (al + ar) / 2 + BOARD_TOE_SHIFT * toes
        side = 0.5 + np.sum((cop - centre) * toes, axis=1) / (2 * BOARD_HALF_WIDTH)
        support = np.stack([soles["heel_r"], soles["toe_r"], soles["toe_l"], soles["heel_l"]], axis=1)
    else:
        heel = (soles["heel_l"] + soles["heel_r"]) / 2
        toe = (soles["toe_l"] + soles["toe_r"]) / 2
        fore_aft = _share(cop, heel, toe)
        side = _share(cop, (soles["heel_l"] + soles["toe_l"]) / 2, (soles["heel_r"] + soles["toe_r"]) / 2)
        support = np.stack([soles["heel_l"], soles["toe_l"], soles["toe_r"], soles["heel_r"]], axis=1)

    fore_aft = np.where(contact, np.clip(fore_aft, 0, 1), np.nan)
    side = np.where(contact, np.clip(side, 0, 1), np.nan)
    path = path.copy()
    path[:, 1] = surface_height(geo, path[:, 0])
    return {"com": com, "cop": cop, "path": path, "support": support, "contact": contact,
            "fore_aft": fore_aft, "side": side, "com_offset": com[:, 2]}


def line_report(motion: Motion, path: np.ndarray, straight_deg: float = 3.0, centred_m: float = 0.15) -> dict:
    """The approach line: from how far before the takeoff the rider is straight and centred.

    Heading is the direction the feet travel on the snow; straight means within `straight_deg`
    of the feature's axis and within `centred_m` of its centre line, all the way to the pop.
    """
    t = motion.times
    pop = (motion.meta.get("events") or {}).get("pop")
    if pop is None:
        pop = next(p for p in motion.phases if p["id"] == "takeoff")["start"]
    sm = gaussian_filter1d(path, max(0.1 * motion.fps, 0.5), axis=0, mode="nearest")
    v = np.gradient(sm, 1 / motion.fps, axis=0)
    heading = np.degrees(np.arctan2(v[:, 2], np.maximum(v[:, 0], 1e-6)))
    ipop = int(np.searchsorted(t, pop))
    ok = (np.abs(heading) <= straight_deg) & (np.abs(sm[:, 2]) <= centred_m)
    i = ipop
    while i > 0 and ok[i - 1]:
        i -= 1
    x_pop = float(sm[ipop, 0])
    return {
        "lined_up_m_before_pop": round(x_pop - float(sm[i, 0]), 2),
        "lined_up_x": round(float(sm[i, 0]), 3),
        "pop_x": round(x_pop, 3),
        "heading_at_pop_deg": round(float(heading[ipop]), 1),
        "offset_at_pop_cm": round(float(sm[ipop, 2]) * 100, 1),
        "max_heading_deg": round(float(np.max(np.abs(heading[:ipop + 1]))), 1),
    }


def phase_summary(motion: Motion, tracks: dict[str, np.ndarray]) -> dict[str, dict[str, float | None]]:
    """Mean and spread of the splits and the centre-of-mass offset in each phase."""
    out: dict[str, dict[str, float | None]] = {}
    for p in motion.phases:
        m = motion.phase_mask(p["id"])
        row: dict[str, float | None] = {}
        for k in ("fore_aft", "side", "com_offset"):
            v = tracks[k][m]
            v = v[~np.isnan(v)]
            row[k] = round(float(v.mean()), 3) if len(v) else None
            row[f"{k}_sd"] = round(float(v.std()), 3) if len(v) else None
        out[p["id"]] = row
    return out


def overlay(skel: Skeleton, motion: Motion, gear: str) -> dict:
    """What the site draws: compact per-frame tracks, plus the line's marks."""
    tr = technique_tracks(skel, motion, gear)
    line = line_report(motion, tr["path"])
    r = lambda a, d=3: np.round(a, d).tolist()
    nan_none = lambda a: [None if np.isnan(x) else round(float(x), 3) for x in a]
    path = tr["path"]
    start = path[0]
    marks = {
        "start": r(start),
        "lined_up": r(path[int(np.argmin(np.abs(path[:, 0] - line["lined_up_x"])))]),
        "pop": r(path[int(np.argmin(np.abs(path[:, 0] - line["pop_x"])))]),
    }
    return {
        "com": r(tr["com"]),
        "cop": r(tr["cop"]),
        "path": r(path),
        "support": r(tr["support"]),
        "fore_aft": nan_none(tr["fore_aft"]),
        "side": nan_none(tr["side"]),
        "marks": marks,
        "line": line,
        "by_phase": phase_summary(motion, tr),
    }


def rider_ranges(skel: Skeleton, takes: list[Motion], gear: str) -> dict:
    """The filmed riders' own spread: lowest and highest take mean of each split, per phase.

    The rig reference is held to this range; one take alone gives a single value.
    """
    rows = [phase_summary(m, technique_tracks(skel, m, gear)) for m in takes]
    out: dict = {"takes": len(takes)}
    for phase in rows[0]:
        out[phase] = {}
        for k in ("fore_aft", "side", "com_offset"):
            v = [r[phase][k] for r in rows if r.get(phase, {}).get(k) is not None]
            out[phase][k] = [round(min(v), 3), round(max(v), 3)] if v else None
    return out
