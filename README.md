# Terrain Park 101

A pocket guidebook for terrain park tricks, built for riders who switch between skis and a snowboard.

![Terrain Park 101: a lodge entrance with skis on the left of a wooden rack and snowboards on the right, under the title "Pick your gear"](docs/lodge.png)

Pick your gear off the rack, then the feature and the trick. Watch a 3D reference motion you can rotate to any angle, read the key cues for each phase (approach, takeoff, slide, exit) and check your own memo before you drop in. After the run, upload a clip a friend filmed and see where your form differed from the reference.

**First scope:** the 50-50 on a flat box and a tube, on skis and on a snowboard.

## Why it is a data project

| Part | What it involves |
| --- | --- |
| Trick database | Structured features, tricks, cues and sources, validated in CI |
| Reference motion | 3D body motion recovered from credited clips with pretrained models, aligned by phase and averaged into a template |
| Pose metrics | Coaching cues ("don't lean back", "knees bent") turned into measurable quantities |
| Clip coach | A rider's clip compared with the template, phase by phase |
| Evaluation | Pose accuracy on snow, template stability, agreement with a human coach |

## Status

Work in progress. Phase 1, the trick guide site with hand-posed stand-in motion, is built. Phase 2 replaces the stand-in with motion recovered from credited rider clips.

## The site

The site opens at a lodge entrance: skis hang on the left of the rack and snowboards on the right, and picking one takes you into the guide for that gear. "Change" next to the gear, or the logo, walks you back to the rack, and the browser's back button does the same.

![The trick guide: a snowboarder in a 50-50 on a flat box, with cues by phase and a personal memo](docs/screenshot.png)

Choose the feature and trick, then watch the 3D reference motion. Drag to orbit or use the side, 45°, back and front views; play at 0.25× to 1×; jump to a phase and its cues light up. The memo keeps your own notes per trick and gear on your device, and switch mode lines up what carries over between skis and a snowboard.

```bash
cd web && npm install && npm run dev
```

The site is built with React, TypeScript and three.js, and deploys to GitHub Pages from `main`.

## Repository layout

```
data/        features, tricks, pose metrics and sources (YAML), plus the skeleton spec
tp101/       Python package: schema checks, motion format, stand-in motion, pose metrics
tests/       pytest suite
web/         the website (React, TypeScript, three.js); web/src/lodge is the gear rack entrance
web/public/  generated files the website reads (content, skeleton, motion clips)
```

## Run it

```bash
python -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
python -m tp101 validate      # check every cue points to a real feature, metric and source
pytest -q                     # data checks, motion checks and metric tests
python -m tp101 export        # regenerate web/public from the data
python -m tp101 metrics web/public/motion/fifty_fifty__ski__tube.json --gear ski
```

## Pose metrics

All metrics are measured in the feature's frame (along it, across it, up), not the rider's body frame. That makes one metric mean the same thing on skis, where the rider faces down the feature, and on a snowboard, where they stand sideways.

| Metric | What it measures | Cue it checks |
| --- | --- | --- |
| Fore-aft balance | Hips ahead of or behind the midpoint of the feet, along the feature | Stay centered, don't lean back |
| Torso lean | Torso angle from vertical along the feature | Don't lean back |
| Knee bend | Hip-knee-ankle angle | Knees bent, absorb the exit |
| Lateral balance | Hips off the line of the feet, across the feature | Tube balance |
| Shoulder alignment | Shoulder line against the ski or board direction (estimated from the feet) | Shoulders square or lined up |
| Speed change | Change in speed in the last second before takeoff | Commit, don't slow down |
| Head pitch | How far the head points down (a proxy for gaze) | Eyes on the end |

Edge angle (flat base) is not measurable yet, because body models do not track skis or boards.

## Sourcing

The repository stores only extracted motion data with credits, never source video or frames.
