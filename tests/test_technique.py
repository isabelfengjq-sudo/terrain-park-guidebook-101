"""Technique from the centre of mass: the line, the centre of mass over the feature and the
weight split, measured the same way on the rig reference and on the filmed takes."""

import numpy as np
import pytest

from tp101 import DATA_DIR
from tp101.export import load_rig, load_takes
from tp101.motion import Motion, Skeleton, forward_kinematics
from tp101.technique import (
    center_of_mass,
    line_report,
    phase_summary,
    pressure_point,
    rider_ranges,
    technique_tracks,
)

SKEL = Skeleton.load(DATA_DIR / "skeleton" / "smpl22.json")
RIG = load_rig()
CASES = [(g, f) for g in ("ski", "snowboard") for f in ("flat_box", "tube")]


def rest_motion(n=30, speed=0.0):
    q = np.zeros((n, len(SKEL.names), 4))
    q[..., 3] = 1
    root = np.zeros((n, 3))
    root[:, 1] = SKEL.rest_root_height
    root[:, 0] = speed * np.arange(n) / 30
    return Motion(30, SKEL.names, root, q, [{"id": "approach", "start": 0, "end": 1}],
                  {"feature_geometry": {"top": 0.3, "ramp_start": -1.6, "ramp_end": -0.1, "length": 4.2}})


def slide(gear, feature, variant):
    m = RIG[("fifty_fifty", gear, feature)][variant]
    return phase_summary(m, technique_tracks(SKEL, m, gear))["slide"]


def test_centre_of_mass_of_a_standing_body_is_over_the_feet_at_hip_height():
    m = rest_motion()
    pos, _ = forward_kinematics(SKEL, m.root_pos, m.quats)
    com = center_of_mass(SKEL, pos)
    feet = (pos[:, SKEL.idx("left_ankle")] + pos[:, SKEL.idx("right_ankle")]) / 2
    assert np.allclose(com[:, [0, 2]], feet[:, [0, 2]], atol=0.04)
    height = pos[:, SKEL.idx("head"), 1] - feet[:, 1]
    assert np.all((com[:, 1] - feet[:, 1]) / height > 0.5) and np.all((com[:, 1] - feet[:, 1]) / height < 0.68)


def test_pressure_point_sits_under_the_centre_of_mass_at_a_steady_speed():
    t = np.arange(60) / 30
    com = np.stack([3.0 * t, np.full_like(t, 0.9), np.zeros_like(t)], axis=1)
    p = pressure_point(com, 30, np.zeros(60))
    assert np.allclose(p[:, 0], com[:, 0], atol=1e-6) and np.allclose(p[:, 1], 0)


def test_braking_moves_the_pressure_forward():
    t = np.arange(60) / 30
    com = np.stack([3.0 * t - 1.0 * t**2, np.full_like(t, 0.9), np.zeros_like(t)], axis=1)  # -2 m/s^2
    p = pressure_point(com, 30, np.zeros(60))
    assert np.all(p[10:-10, 0] - com[10:-10, 0] > 0.15)  # 0.9 m * 2 / 9.81 = 18 cm ahead


@pytest.mark.parametrize("gear,feature", CASES)
def test_the_clean_line_is_straight_well_before_the_pop_and_the_late_line_is_not(gear, feature):
    def line(v):
        m = RIG[("fifty_fifty", gear, feature)][v]
        return line_report(m, technique_tracks(SKEL, m, gear)["path"])
    clean, late = line("clean"), line("late_line")
    assert clean["lined_up_m_before_pop"] > 3.0 and abs(clean["offset_at_pop_cm"]) < 5
    assert late["lined_up_m_before_pop"] < 0.5


@pytest.mark.parametrize("gear,feature", CASES)
def test_reference_is_balanced_on_the_feature(gear, feature):
    s = slide(gear, feature, "clean")
    if gear == "snowboard":
        assert 0.42 < s["fore_aft"] < 0.58  # an even 50/50
    else:
        assert 0.6 < s["fore_aft"] < 0.85  # over the balls of the feet
    assert abs(s["com_offset"]) < 0.05  # over the middle of the feature


@pytest.mark.parametrize("gear,feature", CASES)
def test_leaning_back_moves_the_weight_back(gear, feature):
    assert slide(gear, feature, "lean_back")["fore_aft"] < slide(gear, feature, "clean")["fore_aft"] - 0.12


def test_board_reference_weight_sits_inside_the_riders_range():
    takes = load_takes()[("fifty_fifty", "snowboard", "flat_box")]
    lo, hi = rider_ranges(SKEL, takes, "snowboard")["slide"]["fore_aft"]
    assert lo - 0.05 <= slide("snowboard", "flat_box", "clean")["fore_aft"] <= hi + 0.05
