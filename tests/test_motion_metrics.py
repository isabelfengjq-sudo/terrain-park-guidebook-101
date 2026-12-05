"""Stand-in motion obeys its own cues, and the metrics catch a classic mistake."""

import json

import numpy as np
import pytest
from scipy.spatial.transform import Rotation as R

from tp101 import DATA_DIR
from tp101.metrics import approach_speed_change, compute_metrics, summarize_by_phase
from tp101.motion import Motion, Skeleton, forward_kinematics
from tp101.standin import FEATURES, build_standin

SKEL = Skeleton.load(DATA_DIR / "skeleton" / "smpl22.json")
CASES = [(g, f) for g in ("ski", "snowboard") for f in FEATURES]


@pytest.fixture(scope="module", params=CASES, ids=lambda c: f"{c[0]}-{c[1]}")
def case(request):
    gear, feature = request.param
    return gear, feature, build_standin(SKEL, gear, feature)


def test_json_round_trip(case):
    _, _, m = case
    back = Motion.from_json(json.loads(json.dumps(m.to_json())))
    assert back.n_frames == m.n_frames
    assert np.allclose(back.root_pos, m.root_pos, atol=1e-3)


def test_feet_rest_on_the_feature_during_slide(case):
    _, feature, m = case
    pos, _ = forward_kinematics(SKEL, m.root_pos, m.quats)
    soles = pos[:, [SKEL.idx("left_foot"), SKEL.idx("right_foot")], 1].min(axis=1) - 0.025
    slide = m.phase_mask("slide")
    gap = soles[slide] - FEATURES[feature].top
    assert np.all(np.abs(gap - 0.03) < 0.02)  # gear thickness, give or take


def test_snowboard_left_foot_leads(case):
    gear, _, m = case
    if gear != "snowboard":
        pytest.skip("snowboard only")
    pos, _ = forward_kinematics(SKEL, m.root_pos, m.quats)
    lead = pos[:, SKEL.idx("left_ankle"), 0] - pos[:, SKEL.idx("right_ankle"), 0]
    assert np.all(lead > 0.3)


def test_slide_obeys_cues(case):
    gear, _, m = case
    slide = summarize_by_phase(SKEL, m, gear)["slide"]
    assert abs(slide["fore_aft_balance"]) < 0.1  # stay centered, don't lean back
    assert 95 < slide["knee_flexion"] < 150  # knees bent, not locked or collapsed
    assert slide["head_pitch"] < 20  # not staring at the feet
    assert slide["shoulder_alignment"] < 15


def test_no_speed_check_on_approach(case):
    _, _, m = case
    assert abs(approach_speed_change(m)) < 5


def test_metric_flags_leaning_back():
    """Let the feet shoot out in front of the hips: fore-aft balance should go negative."""
    m = build_standin(SKEL, "ski", "flat_box")
    slide = m.phase_mask("slide")
    base = compute_metrics(SKEL, m, "ski")["fore_aft_balance"][slide].mean()

    leaned = Motion(m.fps, m.joints, m.root_pos.copy(), m.quats.copy(), m.phases, m.meta)
    for side in ("left", "right"):
        knee = SKEL.idx(f"{side}_knee")
        extra = R.from_euler("X", -25, degrees=True)  # shins swing forward, hips stay back
        leaned.quats[slide, knee] = (R.from_quat(leaned.quats[slide, knee]) * extra).as_quat()
    bad = compute_metrics(SKEL, leaned, "ski")["fore_aft_balance"][slide].mean()
    assert bad < base - 0.1
    assert bad < -0.1
