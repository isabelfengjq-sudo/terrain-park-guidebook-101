"""Build the files the website reads: content.json, skeleton.json and motion clips.

For each trick, gear and feature the site plays the best motion available: the average
of the recovered rider takes in data/motion/ when there are two or more, the single take
when there is one, and the hand-posed stand-in otherwise.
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
from .template import build_template

SKELETON_PATH = DATA_DIR / "skeleton" / "smpl22.json"
RECOVERED_DIR = DATA_DIR / "motion"


def motion_filename(trick: str, gear: str, feature: str) -> str:
    return f"{trick}__{gear}__{feature}.json"


def load_takes(recovered_dir: Path = RECOVERED_DIR) -> dict[tuple[str, str, str], list[Motion]]:
    """Recovered rider takes, grouped by (trick, gear, feature)."""
    takes: dict[tuple[str, str, str], list[Motion]] = defaultdict(list)
    for path in sorted(recovered_dir.glob("*.json")):
        m = Motion.from_json(json.loads(path.read_text()))
        takes[(m.meta["trick"], m.meta["gear"], m.meta["feature"])].append(m)
    return takes


def best_motion(skel: Skeleton, takes: list[Motion], gear: str, feature: str) -> Motion:
    if len(takes) >= 2:
        return build_template(skel, takes)
    if len(takes) == 1:
        return takes[0]
    return build_standin(skel, gear, feature)


def export_all(out_dir: Path = WEB_PUBLIC, recovered_dir: Path = RECOVERED_DIR) -> list[Path]:
    content = load_content(DATA_DIR)
    skel = Skeleton.load(SKELETON_PATH)
    takes = load_takes(recovered_dir)
    (out_dir / "motion").mkdir(parents=True, exist_ok=True)
    written: list[Path] = []

    motions = {}
    for trick in content.tricks:
        for gear in trick.gear:
            for feature in trick.features:
                if feature not in FEATURES:
                    continue
                group = takes.get((trick.id, gear, feature), [])
                motion = best_motion(skel, group, gear, feature)
                motion.meta["quality"] = quality_report(skel, motion, gear)
                name = motion_filename(trick.id, gear, feature)
                path = out_dir / "motion" / name
                path.write_text(json.dumps(motion.to_json(), separators=(",", ":")))
                motions[f"{trick.id}/{gear}/{feature}"] = {
                    "file": f"motion/{name}", "source": motion.meta["source"]["kind"],
                    "takes": len(group),
                }
                written.append(path)

    payload = content.model_dump(mode="json")
    payload["motions"] = motions
    content_path = out_dir / "content.json"
    content_path.write_text(json.dumps(payload, indent=1, ensure_ascii=False))
    shutil.copy(SKELETON_PATH, out_dir / "skeleton.json")
    return [content_path, out_dir / "skeleton.json", *written]
