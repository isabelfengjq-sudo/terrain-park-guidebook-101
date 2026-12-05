"""The trick database loads, and the checker catches broken references."""

import copy

import pytest

from tp101 import DATA_DIR
from tp101.schema import Content, check_references, load_content


@pytest.fixture(scope="module")
def content() -> Content:
    return load_content(DATA_DIR)


def test_loads_first_scope(content):
    assert {f.id for f in content.features} == {"flat_box", "tube"}
    trick = next(t for t in content.tricks if t.id == "fifty_fifty")
    assert set(trick.gear) == {"ski", "snowboard"}
    assert [p.id for p in trick.phases] == ["approach", "takeoff", "slide", "exit"]


def test_no_reference_errors(content):
    assert check_references(content) == []


def test_every_cue_has_a_source(content):
    for t in content.tricks:
        assert all(q.sources for q in t.cues)


def test_checker_catches_unknown_metric(content):
    broken = copy.deepcopy(content)
    broken.tricks[0].cues[0].metric = "vibes"
    assert any("unknown metric 'vibes'" in e for e in check_references(broken))


def test_checker_catches_phase_with_no_cue(content):
    broken = copy.deepcopy(content)
    t = broken.tricks[0]
    t.cues = [q for q in t.cues if "exit" not in q.phase]
    t.common_mistakes = []
    assert any("/ exit" in e for e in check_references(broken))
