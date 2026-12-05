"""Typed schema for the trick database, plus cross-reference checks.

Every page of the site is generated from these files, so a broken reference here
would become a broken page. `load_content` fails loudly instead.
"""

from __future__ import annotations

from pathlib import Path
from typing import Literal

import yaml
from pydantic import BaseModel, ConfigDict, Field, field_validator

Gear = Literal["ski", "snowboard"]
PhaseId = Literal["approach", "takeoff", "slide", "exit"]
PHASE_ORDER: tuple[PhaseId, ...] = ("approach", "takeoff", "slide", "exit")


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Feature(Strict):
    id: str
    name: str
    family: Literal["box", "rail", "jump"]
    profile: Literal["flat", "down", "flat_down", "down_flat_down", "kinked", "rainbow"]
    cross_section: Literal["wide_flat", "round", "narrow_flat"]
    diameter_in: list[float] | None = None
    surface: str
    entry: list[Literal["ride_on", "gap_on"]]
    typical_difficulty: int = Field(ge=1, le=5)
    why_it_matters: str
    rider_checks: list[str]
    sources: list[str]


class Metric(Strict):
    id: str
    name: str
    definition: str
    unit: str
    confidence: Literal["high", "medium", "low", "not_measurable_yet"]


class Source(Strict):
    title: str
    url: str | None


class Phase(Strict):
    id: PhaseId
    goal: str


class Cue(Strict):
    id: str
    text: str
    phase: list[PhaseId]
    scope: Literal["both", "ski", "snowboard"]
    feature: str
    metric: str | None = None
    sources: list[str]

    @field_validator("phase", mode="before")
    @classmethod
    def _phase_as_list(cls, v):
        return [v] if isinstance(v, str) else v

    def applies_to(self, gear: Gear, feature: str) -> bool:
        return self.scope in ("both", gear) and self.feature in ("all", feature)


class Mistake(Strict):
    mistake: str
    likely_cause: str
    fix: str
    cues: list[str]


class SwitchRow(Strict):
    topic: str
    ski: str
    snowboard: str


class SwitchMode(Strict):
    same_on_both: list[str]
    what_changes: list[SwitchRow]


class Safety(Strict):
    park_smart: list[str]
    notes: list[str]
    sources: list[str]


class Memo(Strict):
    rider: str
    notes: list[str]


class Trick(Strict):
    schema_version: int
    id: str
    name: str
    family: str
    rotation_deg: int
    difficulty: int = Field(ge=1, le=5)
    gear: list[Gear]
    features: list[str]
    prerequisites: list[str]
    next_tricks: list[str]
    phases: list[Phase]
    cues: list[Cue]
    common_mistakes: list[Mistake]
    switch_mode: SwitchMode
    safety: Safety
    memo_example: Memo | None = None


class Content(Strict):
    features: list[Feature]
    metrics: list[Metric]
    sources: dict[str, Source]
    tricks: list[Trick]


class ContentError(ValueError):
    """Raised when the data files reference something that does not exist."""


def _read(path: Path) -> dict:
    with path.open(encoding="utf-8") as f:
        return yaml.safe_load(f)


def load_content(data_dir: Path) -> Content:
    content = Content(
        features=_read(data_dir / "features.yaml")["features"],
        metrics=_read(data_dir / "metrics.yaml")["metrics"],
        sources=_read(data_dir / "sources.yaml")["sources"],
        tricks=[_read(p) for p in sorted((data_dir / "tricks").glob("*.yaml"))],
    )
    errors = check_references(content)
    if errors:
        raise ContentError("Data reference errors:\n  " + "\n  ".join(errors))
    return content


def _dupes(ids: list[str]) -> set[str]:
    return {i for i in ids if ids.count(i) > 1}


def check_references(c: Content) -> list[str]:
    """Return every broken or duplicated reference in the content."""
    errors: list[str] = []
    feature_ids = {f.id for f in c.features}
    metric_ids = {m.id for m in c.metrics}
    source_ids = set(c.sources)

    for label, ids in [
        ("feature", [f.id for f in c.features]),
        ("metric", [m.id for m in c.metrics]),
        ("trick", [t.id for t in c.tricks]),
    ]:
        for d in _dupes(ids):
            errors.append(f"duplicate {label} id '{d}'")

    for f in c.features:
        errors += [f"feature {f.id}: unknown source '{s}'" for s in f.sources if s not in source_ids]

    for t in c.tricks:
        where = f"trick {t.id}"
        errors += [f"{where}: unknown feature '{f}'" for f in t.features if f not in feature_ids]
        errors += [f"{where}: duplicate cue id '{d}'" for d in _dupes([q.id for q in t.cues])]
        if [p.id for p in t.phases] != list(PHASE_ORDER):
            errors.append(f"{where}: phases must be {', '.join(PHASE_ORDER)} in order")
        cue_ids = {q.id for q in t.cues}
        for q in t.cues:
            if q.feature != "all" and q.feature not in t.features:
                errors.append(f"{where}: cue {q.id} names feature '{q.feature}' the trick lacks")
            if q.scope != "both" and q.scope not in t.gear:
                errors.append(f"{where}: cue {q.id} is for gear '{q.scope}' the trick lacks")
            if q.metric and q.metric not in metric_ids:
                errors.append(f"{where}: cue {q.id} has unknown metric '{q.metric}'")
            errors += [f"{where}: cue {q.id} has unknown source '{s}'"
                       for s in q.sources if s not in source_ids]
        for m in t.common_mistakes:
            errors += [f"{where}: mistake '{m.mistake}' names unknown cue '{x}'"
                       for x in m.cues if x not in cue_ids]
        errors += [f"{where}: safety has unknown source '{s}'"
                   for s in t.safety.sources if s not in source_ids]
        # Every gear x feature x phase combination must have at least one cue to show.
        for gear in t.gear:
            for feat in t.features:
                for phase in PHASE_ORDER:
                    if not any(q.applies_to(gear, feat) and phase in q.phase for q in t.cues):
                        errors.append(f"{where}: no cue for {gear} / {feat} / {phase}")
    return errors
