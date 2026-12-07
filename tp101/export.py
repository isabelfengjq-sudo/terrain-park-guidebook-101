"""Build the files the website reads: content.json, skeleton.json and motion clips.

For each trick, gear and feature the site plays the best motion available: the rig
reference in data/motion/rig/ (built on the body rig and tuned against the riders' video),
else the average of the recovered rider takes in data/motion/ when there are two or more,
the single take when there is one, and the hand-posed stand-in otherwise.

The rig reference comes with the trick's common mistakes, each a clip of its own, which are
exported beside it. When rider takes exist too, the reference is scored against their
average: the gap, in units of take-to-take variation, goes into its quality report.
"""

from __future__ import annotations

import json
import shutil
from collections import defaultdict
from pathlib import Path

from . import DATA_DIR, WEB_PUBLIC
from .motion import Motion, Skeleton
from .quality import quality_report
from .schema import load_content
from .standin import FEATURES, build_standin
from .technique import overlay, rider_ranges
from .template import build_template, gap_score, template_spread

SKELETON_PATH = DATA_DIR / "skeleton" / "smpl22.json"
RECOVERED_DIR = DATA_DIR / "motion"
RIG_DIR = RECOVERED_DIR / "rig"


def motion_filename(trick: str, gear: str, feature: str) -> str:
    return f"{trick}__{gear}__{feature}.json"


def load_takes(recovered_dir: Path = RECOVERED_DIR) -> dict[tuple[str, str, str], list[Motion]]:
    """Recovered rider takes, grouped by (trick, gear, feature)."""
    takes: dict[tuple[str, str, str], list[Motion]] = defaultdict(list)
    for path in sorted(recovered_dir.glob("*.json")):
        m = Motion.from_json(json.loads(path.read_text()))
        takes[(m.meta["trick"], m.meta["gear"], m.meta["feature"])].append(m)
    return takes


def load_rig(rig_dir: Path = RIG_DIR) -> dict[tuple[str, str, str], dict[str, Motion]]:
    """Rig reference clips, grouped by (trick, gear, feature), then by variant ("clean" or a mistake)."""
    rig: dict[tuple[str, str, str], dict[str, Motion]] = defaultdict(dict)
    for path in sorted(rig_dir.glob("*.json")):
        m = Motion.from_json(json.loads(path.read_text()))
        rig[(m.meta["trick"], m.meta["gear"], m.meta["feature"])][m.meta["variant"]] = m
    return rig


def best_motion(skel: Skeleton, takes: list[Motion], gear: str, feature: str,
                rig: dict[str, Motion] | None = None) -> Motion:
    if rig and "clean" in rig:
        return rig["clean"]
    if len(takes) >= 2:
        return build_template(skel, takes)
    if len(takes) == 1:
        return takes[0]
    return build_standin(skel, gear, feature)


def score_against_riders(skel: Skeleton, motion: Motion, takes: list[Motion], gear: str) -> dict:
    """The quality report, plus the gap to the riders' takes when there are two or more."""
    report: dict = quality_report(skel, motion, gear)
    if len(takes) >= 2 and motion.meta["source"]["kind"] == "rig_reference":
        report["gap_to_riders"] = gap_score(skel, motion, template_spread(skel, takes, gear), gear)["overall"]
    return report


def export_all(out_dir: Path = WEB_PUBLIC, recovered_dir: Path = RECOVERED_DIR,
               rig_dir: Path = RIG_DIR) -> list[Path]:
    content = load_content(DATA_DIR)
    skel = Skeleton.load(SKELETON_PATH)
    takes = load_takes(recovered_dir)
    rig = load_rig(rig_dir)
    (out_dir / "motion").mkdir(parents=True, exist_ok=True)
    written: list[Path] = []

    motions = {}
    for trick in content.tricks:
        for gear in trick.gear:
            for feature in trick.features:
                if feature not in FEATURES:
                    continue
                group = takes.get((trick.id, gear, feature), [])
                variants = rig.get((trick.id, gear, feature), {})
                motion = best_motion(skel, group, gear, feature, variants)
                motion.meta["quality"] = score_against_riders(skel, motion, group, gear)
                motion.meta["technique"] = overlay(skel, motion, gear)
                if group:
                    motion.meta["technique"]["riders"] = rider_ranges(skel, group, gear)
                name = motion_filename(trick.id, gear, feature)
                path = out_dir / "motion" / name
                path.write_text(json.dumps(motion.to_json(), separators=(",", ":")))
                entry: dict = {"file": f"motion/{name}", "source": motion.meta["source"]["kind"],
                               "takes": len(group)}
                written.append(path)
                if motion.meta["source"]["kind"] == "rig_reference":
                    entry["figure_clip"] = motion.meta["figure_clip"]
                    entry["mistakes"] = {}
                    for variant, m in variants.items():
                        if variant == "clean":
                            continue
                        m.meta["quality"] = quality_report(skel, m, gear)
                        m.meta["technique"] = overlay(skel, m, gear)
                        vname = motion_filename(trick.id, gear, feature).replace(".json", f"__{variant}.json")
                        vpath = out_dir / "motion" / vname
                        vpath.write_text(json.dumps(m.to_json(), separators=(",", ":")))
                        entry["mistakes"][variant] = {"file": f"motion/{vname}", "cue": m.meta["cue"],
                                                      "figure_clip": m.meta["figure_clip"]}
                        written.append(vpath)
                motions[f"{trick.id}/{gear}/{feature}"] = entry

    payload = content.model_dump(mode="json")
    payload["motions"] = motions
    content_path = out_dir / "content.json"
    content_path.write_text(json.dumps(payload, indent=1, ensure_ascii=False))
    shutil.copy(SKELETON_PATH, out_dir / "skeleton.json")
    return [content_path, out_dir / "skeleton.json", *written]
