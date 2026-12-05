"""Recovering a clip puts it back on the feature, whatever frame the video model used.

There is no ground-truth motion capture of a 50-50 to test against, so these tests build
their own: a known stand-in clip is hidden the way a video model would return it (turned
to a random heading, z-up instead of y-up, drifting downhill, at 25 fps, goofy instead
of regular), and recovery must bring back the clip it started from.
"""

import numpy as np
import pytest
from scipy.spatial.transform import Rotation as R

from tp101 import DATA_DIR
from tp101.metrics import summarize_by_phase
from tp101.motion import Motion, Skeleton, forward_kinematics
from tp101.quality import quality_report
from tp101.recover import (
    Clip,
    _apply_world,
    load_recovered,
    mirror_left_right,
    recover_clip,
    resample,
)
from tp101.standin import FEATURES, build_standin

SKEL = Skeleton.load(DATA_DIR / "skeleton" / "smpl22.json")


def hide(m: Motion, *, yaw=37.0, z_up=True, goofy=False, fps=25.0, drift=(0.0, -0.8, 0.3)):
    """Return what a video model might give for motion `m`: world-frame SMPL parameters."""
    root, q = m.root_pos.copy(), m.quats.copy()
    if goofy:
        root, q = mirror_left_right(SKEL.names, root, q)
    root = root + np.outer(m.times / m.times[-1], drift)  # e.g. a downhill run-in
    world = R.from_euler("y", yaw, degrees=True)
    if z_up:
        world = R.from_euler("x", 90, degrees=True) * world  # +Y up becomes +Z up
    root, q = _apply_world(world, root, q)
    t = np.arange(0, m.times[-1], 1 / fps)
    root, q = resample(m.times, root, q, t)
    rv = R.from_quat(q.reshape(-1, 4)).as_rotvec().reshape(len(t), -1, 3)
    return {"fps": fps, "root_rot": rv[:, 0], "body_rot": rv[:, 1:], "transl": root,
            "pelvis": root}


def clip_for(m: Motion, goofy=False) -> Clip:
    gear = m.meta["gear"]
    return Clip.model_validate({
        "schema_version": 1, "id": f"test_{gear}", "trick": "fifty_fifty", "gear": gear,
        "feature": m.meta["feature"],
        "stance": ("goofy" if goofy else "regular") if gear == "snowboard" else None,
        "camera": "static",
        "source": {"credit": "Test rider", "creator": "Test", "url": "https://example.com",
                   "terms": "Synthetic test data."},
        "segment": {"start": 0, "end": 6},
        "events": m.meta["events"],
    })


CASES = [(g, f, goofy) for g in ("ski", "snowboard") for f in FEATURES
         for goofy in ((False, True) if g == "snowboard" else (False,))]


@pytest.fixture(scope="module", params=CASES, ids=lambda c: "-".join(map(str, c)))
def pair(request):
    gear, feature, goofy = request.param
    truth = build_standin(SKEL, gear, feature)
    got = recover_clip(SKEL, clip_for(truth, goofy), hide(truth, goofy=goofy))
    return gear, truth, got


def test_travel_is_along_plus_x(pair):
    _, _, got = pair
    slide = got.phase_mask("slide")
    assert np.all(np.diff(got.root_pos[slide, 0]) > 0)
    assert np.ptp(got.root_pos[slide, 2]) < 0.05


def test_gear_sits_on_the_feature(pair):
    gear, _, got = pair
    q = quality_report(SKEL, got, gear)
    assert q["slide_sole_gap_cm"] < 1.5
    assert q["slide_sunk_pct"] == 0
    assert q["slide_line_offset_cm"] < 6


def test_snowboard_comes_back_regular(pair):
    gear, _, got = pair
    if gear != "snowboard":
        pytest.skip("snowboard only")
    pos, _ = forward_kinematics(SKEL, got.root_pos, got.quats)
    lead = pos[:, SKEL.idx("left_ankle"), 0] - pos[:, SKEL.idx("right_ankle"), 0]
    assert np.all(lead > 0.3)
    assert got.meta["stance"] == "regular"


def test_coaching_metrics_survive(pair):
    gear, truth, got = pair
    a = summarize_by_phase(SKEL, truth, gear)["slide"]
    b = summarize_by_phase(SKEL, got, gear)["slide"]
    assert abs(a["fore_aft_balance"] - b["fore_aft_balance"]) < 0.03
    assert abs(a["knee_flexion"] - b["knee_flexion"]) < 3
    assert abs(a["torso_pitch"] - b["torso_pitch"]) < 3
    assert abs(a["lateral_balance"] - b["lateral_balance"]) < 0.03


def test_feature_length_is_measured(pair):
    _, truth, got = pair
    ev = truth.meta["events"]
    travel = 3.0 * (ev["off_feature"] - ev["on_feature"])  # stand-in speed is 3 m/s
    assert abs(got.meta["feature_geometry"]["length"] - (travel + 0.5)) < 0.3


def test_events_and_phases_line_up(pair):
    _, _, got = pair
    ev, ph = got.meta["events"], {p["id"]: p for p in got.phases}
    assert ph["takeoff"]["start"] == pytest.approx(ev["pop"], abs=1e-3)
    assert ph["exit"]["start"] == pytest.approx(ev["off_feature"], abs=1e-3)
    assert got.meta["source"]["credits"][0]["credit"] == "Test rider"


def test_up_axis_is_found_from_the_body():
    truth = build_standin(SKEL, "ski", "flat_box")
    a = recover_clip(SKEL, clip_for(truth), hide(truth, z_up=True))
    b = recover_clip(SKEL, clip_for(truth), hide(truth, z_up=False))
    assert np.allclose(a.root_pos, b.root_pos, atol=1e-3)


def test_mirroring_twice_is_identity():
    m = build_standin(SKEL, "snowboard", "tube")
    p, q = mirror_left_right(SKEL.names, *mirror_left_right(SKEL.names, m.root_pos, m.quats))
    assert np.allclose(p, m.root_pos)
    assert np.allclose(q, m.quats)


def test_reads_the_gpu_job_output(tmp_path):
    truth = build_standin(SKEL, "ski", "tube")
    h = hide(truth)
    n = len(h["root_rot"])
    path = tmp_path / "rec.npz"
    np.savez(path, fps=h["fps"], global_orient=h["root_rot"], body_pose=h["body_rot"].reshape(n, -1),
             transl=h["transl"] - 0.01, joints=np.repeat(h["pelvis"][:, None], 24, axis=1),
             betas=np.zeros((n, 10)))
    rec = load_recovered(path)
    assert rec["body_rot"].shape == (n, 21, 3)
    assert np.allclose(rec["pelvis"], h["pelvis"])
    got = recover_clip(SKEL, clip_for(truth), rec)
    assert got.n_frames > 100


@pytest.mark.parametrize("bad, message", [
    ({"events": {"pop": 2.0, "on_feature": 1.0, "off_feature": 3.0, "landed": 4.0}}, "in order"),
    ({"gear": "snowboard", "stance": None}, "stance"),
    ({"gear": "ski", "stance": "goofy"}, "stance"),
])
def test_clip_annotation_is_checked(bad, message):
    base = clip_for(build_standin(SKEL, "ski", "flat_box")).model_dump()
    with pytest.raises(ValueError, match=message):
        Clip.model_validate({**base, **bad})


def test_rejects_events_past_the_recovered_motion():
    truth = build_standin(SKEL, "ski", "flat_box")
    clip = clip_for(truth).model_dump()
    clip["events"]["landed"] = 60.0
    with pytest.raises(ValueError, match="past the end"):
        recover_clip(SKEL, Clip.model_validate(clip), hide(truth))


def jitter(h: dict, deg: float, cm: float, seed: int = 0) -> dict:
    """Frame-to-frame noise like a single-camera model's: small random joint and root shakes."""
    rng = np.random.default_rng(seed)
    out = dict(h)
    for k in ("root_rot", "body_rot"):
        noise = R.from_rotvec(rng.normal(0, np.radians(deg), h[k].reshape(-1, 3).shape))
        out[k] = (noise * R.from_rotvec(h[k].reshape(-1, 3))).as_rotvec().reshape(h[k].shape)
    out["pelvis"] = h["pelvis"] + rng.normal(0, cm / 100, h["pelvis"].shape)
    return out


def test_smoothing_removes_jitter_but_keeps_the_pose():
    truth = build_standin(SKEL, "snowboard", "tube")
    noisy = jitter(hide(truth), deg=1.5, cm=1.0)
    raw = recover_clip(SKEL, clip_for(truth), noisy, sigma=0)
    smooth = recover_clip(SKEL, clip_for(truth), noisy, sigma=1.5)
    j_raw = quality_report(SKEL, raw, "snowboard")["jolts_per_min"]
    j_smooth = quality_report(SKEL, smooth, "snowboard")["jolts_per_min"]
    assert j_raw > 100 and j_smooth < j_raw / 10
    a = summarize_by_phase(SKEL, truth, "snowboard")["slide"]
    b = summarize_by_phase(SKEL, smooth, "snowboard")["slide"]
    assert abs(a["knee_flexion"] - b["knee_flexion"]) < 3
    assert abs(a["fore_aft_balance"] - b["fore_aft_balance"]) < 0.03


@pytest.mark.parametrize("gear,goofy", [("snowboard", False), ("snowboard", True), ("ski", False)])
def test_glide_without_recovered_travel_is_rebuilt(gear, goofy):
    """Video models often return a gliding rider almost standing still. Recovery keeps the
    pose, finds the heading from the body, and rebuilds travel at the clip's speed."""
    truth = build_standin(SKEL, gear, "flat_box")
    hidden = hide(truth, goofy=goofy)
    still = hidden["pelvis"].copy()
    still[:, [0, 1]] = still[:1, [0, 1]]  # no travel left (z is up here, y is along the run)
    hidden["pelvis"] = hidden["transl"] = still
    clip = clip_for(truth, goofy).model_copy(update={"speed": 3.0})
    got = recover_clip(SKEL, clip, hidden)
    rec = got.meta["recovery"]
    assert rec["travel"] == "synthesized" and rec["synthesized_speed"] == 3.0
    slide = got.phase_mask("slide")
    speed = np.diff(got.root_pos[slide, 0]) * got.fps
    assert np.allclose(speed, 3.0, atol=0.05)  # along +X, at the clip's speed
    # The pose is the stand-in's, whatever heading the hidden take had.
    a = summarize_by_phase(SKEL, truth, gear)["slide"]
    b = summarize_by_phase(SKEL, got, gear)["slide"]
    assert abs(a["knee_flexion"] - b["knee_flexion"]) < 3
