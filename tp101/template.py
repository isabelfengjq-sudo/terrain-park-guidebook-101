"""Average several takes of a trick into one reference, and score a take against it.

Takes differ in speed and in how long each phase lasts, so frames are matched by phase,
not by clock time: each phase of each take is stretched to the template's mean phase
length (a piecewise-linear time warp anchored on the marked events). At each template
frame, joint rotations are averaged as quaternions and positions as vectors, and the
result is grounded on the feature again.

The spread between takes is kept too. It says how much riders naturally vary at each
moment of the trick, so a rider's gap from the template can be read in units of that
variation: a gap score of 1 means "as different as two good takes are from each other".
"""

from __future__ import annotations

import numpy as np

from .metrics import compute_metrics
from .motion import Motion, Skeleton
from .recover import FPS, ground_on_feature, phases_from_events, resample
from .schema import PHASE_ORDER

GRID = {"approach": 30, "takeoff": 12, "slide": 40, "exit": 30}  # samples per phase
METRIC_FLOOR = {  # smallest spread used when dividing, in each metric's unit
    "fore_aft_balance": 0.02, "lateral_balance": 0.02, "knee_flexion": 3.0,
    "torso_pitch": 2.0, "head_pitch": 3.0, "shoulder_alignment": 3.0,
}


def _bounds(m: Motion) -> list[tuple[float, float]]:
    by_id = {p["id"]: p for p in m.phases}
    return [(by_id[p]["start"], by_id[p]["end"]) for p in PHASE_ORDER]


def warp(m: Motion, phase_idx: np.ndarray, frac: np.ndarray) -> np.ndarray:
    """Clock times in take `m` for positions given as (phase index, fraction of phase)."""
    b = np.array(_bounds(m))
    return b[phase_idx, 0] + frac * (b[phase_idx, 1] - b[phase_idx, 0])


def grid_positions(grid: dict[str, int] = GRID):
    idx = np.concatenate([np.full(grid[p], i) for i, p in enumerate(PHASE_ORDER)])
    frac = np.concatenate([np.arange(grid[p]) / grid[p] for p in PHASE_ORDER])
    return idx, frac


def _sample(m: Motion, t: np.ndarray):
    t = np.clip(t, 0, m.times[-1])
    return resample(m.times, m.root_pos, m.quats, t)


def metrics_on_grid(skel: Skeleton, m: Motion, gear: str, grid=GRID) -> dict[str, np.ndarray]:
    per_frame = compute_metrics(skel, m, gear)
    t = warp(m, *grid_positions(grid))
    return {k: np.interp(t, m.times, v) for k, v in per_frame.items()}


def _mean_quat(q: np.ndarray) -> np.ndarray:
    """Average quaternions (N, ..., 4) over the first axis, after aligning their signs."""
    sign = np.where(np.sum(q * q[:1], axis=-1, keepdims=True) < 0, -1.0, 1.0)
    s = (q * sign).sum(axis=0)
    return s / np.linalg.norm(s, axis=-1, keepdims=True)


def build_template(skel: Skeleton, takes: list[Motion]) -> Motion:
    if not takes:
        raise ValueError("no takes to average")
    first = takes[0].meta
    key = (first["trick"], first["gear"], first["feature"])
    if any((t.meta["trick"], t.meta["gear"], t.meta["feature"]) != key for t in takes):
        raise ValueError("takes must share trick, gear and feature")
    gear, feature = key[1], key[2]

    durations = np.array([[e - s for s, e in _bounds(t)] for t in takes]).mean(axis=0)
    starts = np.concatenate([[0.0], np.cumsum(durations)])
    times = np.arange(0, starts[-1], 1 / FPS)
    idx = np.clip(np.searchsorted(starts, times, side="right") - 1, 0, len(PHASE_ORDER) - 1)
    frac = (times - starts[idx]) / durations[idx]

    sampled = [_sample(t, warp(t, idx, frac)) for t in takes]
    root = np.mean([s[0] for s in sampled], axis=0)
    quats = _mean_quat(np.stack([s[1] for s in sampled]))

    # Events in template time: each take's event, by its position inside its phase.
    def event_time(name: str, phase: int) -> float:
        fr = []
        for t in takes:
            s, e = _bounds(t)[phase]
            fr.append((t.meta["events"][name] - s) / (e - s))
        return float(starts[phase] + np.mean(fr) * durations[phase])

    ev = {"pop": float(starts[1]), "on_feature": float(starts[2]) - 0.15,
          "off_feature": float(starts[3]), "landed": event_time("landed", 3)}
    root, geo = ground_on_feature(skel, gear, feature, times, root, quats, ev)

    credits = [c for t in takes for c in t.meta["source"].get("credits", [])]
    meta = {
        "trick": key[0], "gear": gear, "feature": feature, "stance": first["stance"],
        "source": {
            "kind": "rider_template",
            "note": f"Average of {len(takes)} takes, matched phase by phase.",
            "credits": list({c["credit"]: c for c in credits}.values()),
        },
        "feature_geometry": {"top": geo.top, "ramp_start": geo.ramp_start,
                             "ramp_end": geo.ramp_end, "length": geo.length},
        "events": {k: round(v, 3) for k, v in ev.items()},
        "template": {"takes": [t.meta.get("recovery", {}).get("clip", "stand_in") for t in takes],
                     "spread": template_spread(skel, takes, gear)},
    }
    end = float(times[-1] + 1 / FPS)
    return Motion(FPS, list(skel.names), root, quats, phases_from_events(ev, end), meta)


def template_spread(skel: Skeleton, takes: list[Motion], gear: str, grid=GRID) -> dict:
    """Mean and spread of each metric across takes, on the phase grid."""
    per_take = [metrics_on_grid(skel, t, gear, grid) for t in takes]
    out = {"grid": grid, "metrics": {}}
    for k in per_take[0]:
        v = np.stack([p[k] for p in per_take])
        std = v.std(axis=0, ddof=1) if len(takes) > 1 else np.zeros(v.shape[1])
        out["metrics"][k] = {"mean": np.round(v.mean(axis=0), 4).tolist(),
                             "std": np.round(std, 4).tolist()}
    return out


def gap_score(skel: Skeleton, take: Motion, spread: dict, gear: str) -> dict:
    """How far a take is from the template, in units of take-to-take variation.

    Returns the overall score and the score per phase and metric. 1 is about as different
    as two template takes are from each other; much more than 1 is worth a look.
    """
    grid = spread["grid"]
    vals = metrics_on_grid(skel, take, gear, grid)
    idx, _ = grid_positions(grid)
    by_phase: dict[str, dict[str, float]] = {p: {} for p in PHASE_ORDER}
    for k, stats in spread["metrics"].items():
        mean, std = np.array(stats["mean"]), np.array(stats["std"])
        z = np.abs(vals[k] - mean) / np.maximum(std, METRIC_FLOOR.get(k, 1e-3))
        for i, p in enumerate(PHASE_ORDER):
            by_phase[p][k] = round(float(z[idx == i].mean()), 2)
    overall = float(np.mean([v for d in by_phase.values() for v in d.values()]))
    return {"overall": round(overall, 2), "by_phase": by_phase}
