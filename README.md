# Terrain Park 101

A pocket guidebook for terrain park tricks, built for riders who switch between skis and a snowboard.

Pick your gear, the feature and the trick. Watch a 3D reference motion you can rotate to any angle, read the key cues for each phase (approach, takeoff, slide, exit) and check your own memo before you drop in. After the run, upload a clip a friend filmed and see where your form differed from the reference.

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

Work in progress. Phase 1 (the trick guide site with stand-in motion) is under way.

## Sourcing

The repository stores only extracted motion data with credits, never source video or frames.
