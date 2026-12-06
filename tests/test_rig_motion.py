"""The rig reference: the 50-50 built on the body rig (rig/), as the site plays it.

These tests read the clips the rig wrote to data/motion/rig/ (`node rig/motion.js`) and hold
them to the same scores as motion recovered from video: nothing snaps, the gear stays on
the feature, the clean clip sits close to the riders' own takes, and each common mistake
shows up in the metric of the cue it breaks.
"""

import json

import pytest

from tp101 import DATA_DIR
from tp101.export import RIG_DIR, export_all, load_rig, load_takes
from tp101.metrics import summarize_by_phase
from tp101.motion import Skeleton
from tp101.quality import quality_report
from tp101.schema import PHASE_ORDER, load_content
from tp101.template import gap_score, template_spread

SKEL = Skeleton.load(DATA_DIR / "skeleton" / "smpl22.json")
RIG = load_rig()
VARIANTS = ("clean", "lean_back", "eyes_down", "edge", "shoulders_open", "late_line")
CASES = [(g, f) for g in ("ski", "snowboard") for f in ("flat_box", "tube")]


def slide(gear, feature, variant):
    return summarize_by_phase(SKEL, RIG[("fifty_fifty", gear, feature)][variant], gear)["slide"]


def test_every_gear_feature_and_mistake_is_there():
    for gear, feature in CASES:
        assert set(RIG[("fifty_fifty", gear, feature)]) == set(VARIANTS)


@pytest.mark.parametrize("gear,feature", CASES)
def test_clips_are_in_the_site_format(gear, feature):
    for m in RIG[("fifty_fifty", gear, feature)].values():
        assert m.joints == SKEL.names and m.fps == 30
        assert [p["id"] for p in m.phases] == list(PHASE_ORDER)
        assert m.meta["source"]["kind"] == "rig_reference"
        assert m.meta["figure_clip"] == f"fifty_fifty/{feature}/{m.meta['variant']}"


@pytest.mark.parametrize("gear,feature", CASES)
@pytest.mark.parametrize("variant", VARIANTS)
def test_nothing_snaps_and_the_gear_stays_on(gear, feature, variant):
    q = quality_report(SKEL, RIG[("fifty_fifty", gear, feature)][variant], gear)
    assert q["jolts_per_min"] == 0
    assert q["slide_sole_gap_cm"] < 1 and q["slide_sunk_pct"] == 0 and q["slide_floating_pct"] == 0
    assert q["knee_hyperextension_pct"] == 0
    assert q["slide_line_offset_cm"] < 6  # ankles, not the gear: a board's sits a few cm toward the heels


def test_board_box_reference_is_close_to_the_riders():
    takes = load_takes()[("fifty_fifty", "snowboard", "flat_box")]
    spread = template_spread(SKEL, takes, "snowboard")
    clean = gap_score(SKEL, RIG[("fifty_fifty", "snowboard", "flat_box")]["clean"], spread, "snowboard")
    assert clean["overall"] < 1.25
    # on the box itself the knees, eyes and shoulders match the riders within their own variation (about 2 at most)
    assert all(clean["by_phase"]["slide"][k] < 2 for k in ("knee_flexion", "head_pitch", "shoulder_alignment"))


@pytest.mark.parametrize("gear,feature", CASES)
def test_each_mistake_breaks_its_cue(gear, feature):
    clean = slide(gear, feature, "clean")
    assert slide(gear, feature, "lean_back")["fore_aft_balance"] < clean["fore_aft_balance"] - 0.15
    assert slide(gear, feature, "eyes_down")["head_pitch"] > clean["head_pitch"] + 8
    assert slide(gear, feature, "shoulders_open")["shoulder_alignment"] > clean["shoulder_alignment"] + 15
    # edge_angle is not measurable from the body; the caught edge shows on the figure's gear instead


def test_mistakes_name_cues_the_trick_has():
    trick = next(t for t in load_content(DATA_DIR).tricks if t.id == "fifty_fifty")
    cues = {c.id for c in trick.cues}
    for clips in RIG.values():
        for variant, m in clips.items():
            assert (m.meta["cue"] is None) == (variant == "clean")
            assert variant == "clean" or m.meta["cue"] in cues


def test_export_plays_the_rig_reference_and_its_mistakes(tmp_path):
    export_all(tmp_path, rig_dir=RIG_DIR)
    motions = json.loads((tmp_path / "content.json").read_text())["motions"]
    for gear, feature in CASES:
        entry = motions[f"fifty_fifty/{gear}/{feature}"]
        assert entry["source"] == "rig_reference"
        assert set(entry["mistakes"]) == set(VARIANTS) - {"clean"}
        for m in entry["mistakes"].values():
            assert (tmp_path / m["file"]).exists()
    board = json.loads((tmp_path / motions["fifty_fifty/snowboard/flat_box"]["file"]).read_text())
    assert board["meta"]["quality"]["gap_to_riders"] < 1.25


def test_export_falls_back_without_the_rig(tmp_path):
    export_all(tmp_path, rig_dir=tmp_path / "no_rig")
    motions = json.loads((tmp_path / "content.json").read_text())["motions"]
    assert motions["fifty_fifty/snowboard/flat_box"]["source"] == "rider_template"
    assert motions["fifty_fifty/ski/tube"]["source"] == "stand_in"
    assert "mistakes" not in motions["fifty_fifty/ski/tube"]
