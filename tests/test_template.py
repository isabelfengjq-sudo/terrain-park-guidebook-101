"""Averaging takes into a template, and scoring a take against it."""

import numpy as np
import pytest
from scipy.spatial.transform import Rotation as R

from tp101 import DATA_DIR
from tp101.metrics import summarize_by_phase
from tp101.motion import Motion, Skeleton
from tp101.quality import quality_report
from tp101.template import build_template, gap_score, template_spread

SKEL = Skeleton.load(DATA_DIR / "skeleton" / "smpl22.json")


def take(knee_deg=0.0, speed=1.0, gear="ski", feature="flat_box") -> Motion:
    """A stand-in take with its knees bent a little more or less, played faster or slower."""
    from tp101.standin import build_standin

    m = build_standin(SKEL, gear, feature)
    q = m.quats.copy()
    for side in ("left", "right"):
        k = SKEL.idx(f"{side}_knee")
        q[:, k] = (R.from_quat(q[:, k]) * R.from_euler("X", knee_deg, degrees=True)).as_quat()
    phases = [{**p, "start": p["start"] / speed, "end": p["end"] / speed} for p in m.phases]
    meta = {**m.meta, "events": {k: v / speed for k, v in m.meta["events"].items()}}
    root = m.root_pos.copy()
    return Motion(m.fps * speed, m.joints, root, q, phases, meta)


@pytest.fixture(scope="module")
def takes():
    return [take(-6, 0.9), take(0, 1.0), take(6, 1.1)]


def test_template_of_one_take_is_that_take():
    one = take()
    t = build_template(SKEL, [one])
    a = summarize_by_phase(SKEL, one, "ski")["slide"]
    b = summarize_by_phase(SKEL, t, "ski")["slide"]
    assert abs(a["knee_flexion"] - b["knee_flexion"]) < 1.0
    assert abs(a["fore_aft_balance"] - b["fore_aft_balance"]) < 0.01


def test_template_averages_timing_and_pose(takes):
    t = build_template(SKEL, takes)
    durations = [[p["end"] - p["start"] for p in m.phases] for m in takes]
    got = [p["end"] - p["start"] for p in t.phases]
    assert np.allclose(got, np.mean(durations, axis=0), atol=0.05)
    knees = [summarize_by_phase(SKEL, m, "ski")["slide"]["knee_flexion"] for m in takes]
    avg = summarize_by_phase(SKEL, t, "ski")["slide"]["knee_flexion"]
    assert abs(avg - knees[1]) < 1.5  # the -6 and +6 degree takes cancel out
    q = quality_report(SKEL, t, "ski")
    assert q["slide_sole_gap_cm"] < 1.0
    assert t.meta["source"]["kind"] == "rider_template"


def test_gap_score_is_about_one_for_a_typical_take(takes):
    spread = template_spread(SKEL, takes, "ski")
    typical = gap_score(SKEL, take(3, 1.05), spread, "ski")
    assert typical["overall"] < 1.5


def test_gap_score_flags_leaning_back(takes):
    """Shins swinging forward while the hips stay back, only on the slide."""
    spread = template_spread(SKEL, takes, "ski")
    leaned = take()
    slide = leaned.phase_mask("slide")
    for side in ("left", "right"):
        k = SKEL.idx(f"{side}_knee")
        extra = R.from_euler("X", -25, degrees=True)
        leaned.quats[slide, k] = (R.from_quat(leaned.quats[slide, k]) * extra).as_quat()
    score = gap_score(SKEL, leaned, spread, "ski")
    assert score["by_phase"]["slide"]["fore_aft_balance"] > 3
    assert score["by_phase"]["approach"]["fore_aft_balance"] < 1.5


def test_takes_must_match():
    with pytest.raises(ValueError, match="share"):
        build_template(SKEL, [take(), take(gear="snowboard")])
