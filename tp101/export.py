"""Build the files the website reads: content.json, skeleton.json and motion clips."""

from __future__ import annotations

import json
import shutil
from pathlib import Path

from . import DATA_DIR, WEB_PUBLIC
from .motion import Skeleton
from .schema import load_content
from .standin import FEATURES, build_standin

SKELETON_PATH = DATA_DIR / "skeleton" / "smpl22.json"


def motion_filename(trick: str, gear: str, feature: str) -> str:
    return f"{trick}__{gear}__{feature}.json"


def export_all(out_dir: Path = WEB_PUBLIC) -> list[Path]:
    content = load_content(DATA_DIR)
    skel = Skeleton.load(SKELETON_PATH)
    (out_dir / "motion").mkdir(parents=True, exist_ok=True)
    written: list[Path] = []

    motions = {}
    for trick in content.tricks:
        for gear in trick.gear:
            for feature in trick.features:
                if feature not in FEATURES:
                    continue
                name = motion_filename(trick.id, gear, feature)
                path = out_dir / "motion" / name
                motion = build_standin(skel, gear, feature)
                path.write_text(json.dumps(motion.to_json(), separators=(",", ":")))
                motions[f"{trick.id}/{gear}/{feature}"] = {
                    "file": f"motion/{name}", "source": motion.meta["source"]["kind"],
                }
                written.append(path)

    payload = content.model_dump(mode="json")
    payload["motions"] = motions
    content_path = out_dir / "content.json"
    content_path.write_text(json.dumps(payload, indent=1, ensure_ascii=False))
    shutil.copy(SKELETON_PATH, out_dir / "skeleton.json")
    return [content_path, out_dir / "skeleton.json", *written]
