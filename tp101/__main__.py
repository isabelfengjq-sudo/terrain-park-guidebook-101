"""Command line: python -m tp101 {validate,export,metrics}."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from . import DATA_DIR, WEB_PUBLIC


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="tp101")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("validate", help="check the trick database")
    sub.add_parser("export", help="write content, skeleton and motion files for the website")
    m = sub.add_parser("metrics", help="print per-phase pose metrics for a motion file")
    m.add_argument("motion_file")
    m.add_argument("--gear", choices=["ski", "snowboard"], required=True)
    args = parser.parse_args(argv)

    if args.cmd == "validate":
        from .schema import ContentError, load_content

        try:
            c = load_content(DATA_DIR)
        except ContentError as e:
            print(e, file=sys.stderr)
            return 1
        n_cues = sum(len(t.cues) for t in c.tricks)
        print(f"OK: {len(c.features)} features, {len(c.tricks)} tricks, {n_cues} cues, "
              f"{len(c.metrics)} metrics, {len(c.sources)} sources")
    elif args.cmd == "export":
        from .export import export_all

        for p in export_all(WEB_PUBLIC):
            print(f"wrote {p.relative_to(WEB_PUBLIC.parent.parent)}")
    elif args.cmd == "metrics":
        from .export import SKELETON_PATH
        from .metrics import summarize_by_phase
        from .motion import Motion, Skeleton

        motion = Motion.from_json(json.loads(Path(args.motion_file).read_text()))
        summary = summarize_by_phase(Skeleton.load(SKELETON_PATH), motion, args.gear)
        print(json.dumps({p: {k: round(v, 3) for k, v in d.items()} for p, d in summary.items()},
                         indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
