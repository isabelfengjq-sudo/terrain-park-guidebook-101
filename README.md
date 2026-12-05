# Terrain Park 101

A pocket guidebook for terrain park tricks, built for riders who switch between skis and a snowboard.

![Terrain Park 101: a 90s film snapshot of a ski lodge under snowy peaks, with a gondola overhead and two wooden racks in the snow, neon skis on the left and snowboards on the right, under the title "Pick your gear"](docs/lodge.jpg)

Pick your gear off the rack, then the feature and the trick. Watch a 3D reference motion you can rotate to any angle, read the key cues for each phase (approach, takeoff, slide, exit) and check your own memo before you drop in. After the run, upload a clip a friend filmed and see where your form differed from the reference.

**First scope:** the 50-50 on a flat box and a tube, on skis and on a snowboard.

## Why it is a data project

| Part | What it involves |
| --- | --- |
| Trick database | Structured features, tricks, cues and sources, validated in CI |
| Reference motion | 3D body motion recovered from rider clips with pretrained models, aligned by phase and averaged into a template; tricks built on a body rig and scored against it |
| Pose metrics | Coaching cues ("don't lean back", "knees bent") turned into measurable quantities |
| Clip coach | A rider's clip compared with the template, phase by phase |
| Evaluation | Pose accuracy on snow, template stability, agreement with a human coach |

## Status

Work in progress. Phase 1, the trick guide site with hand-posed stand-in motion, is built. Phase 2, under way, brings real motion in two ways: motion recovered from rider clips (the pipeline is built, and the first snowboard takes on a flat box are in), and tricks built on a dressed body rig and tuned against those takes, which the site now plays.

## The site

The site opens on what looks like a 90s film snapshot of a ski lodge: a snow path runs up to a wooden chalet, a gondola climbs past the peaks behind it, and two A-frame racks stand in the snow, neon skis on the left and snowboards on the right. Pick one and the camera's aperture closes on it, and you pick your rider from a page printed like an '80s ski poster: cream paper, a striped sunset over the range, ski tracks in the snow, and one poster for each rider on that gear, with a night-flash portrait of the rider throwing a trick (a daffy, a layout backflip, a rodeo 540 mute, a Japan air or a McTwist). The portraits are rendered on the same body rig as the 3D riders, and the rider you pick is the one the guide's viewer plays. Then you are at the top of a terrain park, looking down a line of jumps, rails and boxes, with a red box on the left and a red tube on the right. Pick a feature and the guide opens for that gear, rider and feature. Neither picture is a photo: both are 3D scenes built in Python and rendered with Blender's Cycles, then graded like film (faded blacks, warm highlights, halation, a little lens softness); grain, a light leak and the date stamp are added live. The browser's back button, the logo and the "Change" buttons walk you back a step at a time. Motion switches off when the visitor prefers reduced motion. How the pictures are made is in [art/photo](art/photo).

![The rider page: "Pick your rider" in two-ink poster type over a striped sunset and a blue mountain range, with three posters of skiers, Neon throwing a daffy, Racer a layout backflip and Newschool a rodeo 540 mute, each shot at night with a flash](docs/riders.jpg)

![The feature page: the top of a terrain park in the same film look, a run of jumps between pine forests, with a red box on the left and a red tube on the right, under the title "Pick your feature"](docs/park.jpg)

![The trick guide: a snowboarder in a 50-50 on a flat box, with cues by phase and a personal memo](docs/screenshot.png)

Choose the feature and trick, then watch the 3D reference motion. Drag to orbit or use the side, 45°, back and front views; play at 0.25× to 1×; jump to a phase and its cues light up. The memo keeps your own notes per trick and gear on your device, and switch mode lines up what carries over between skis and a snowboard.

```bash
cd web && npm install && npm run dev
```

The site is built with React, TypeScript and three.js, and deploys to GitHub Pages from `main`.

## Reference motion built on a body rig

Video only gives the clips someone filmed. The rig builds a trick from its cues instead, on a full body with a skeleton, skin and gear, so any trick can be shown on any feature, by any of five retro riders, and with each common mistake (leaning back, eyes down, a caught edge, open shoulders). Every frame is solved with the gear laid flat on the feature, and the motion is written both as rider models for the viewer and as clips in the site's motion format, so the metrics and quality scores read it like video motion.

The riders' video tunes it: against the three filmed snowboard takes on the flat box, the clean 50-50 is about as different from their average as two filmed takes are from each other (gap 1.09), with no jolts, no sinking and no floating on any of its 20 clips. See [rig/README.md](rig/README.md).

## Reference motion from video

A pretrained model, [GVHMR](https://github.com/zju3dv/GVHMR), recovers a rider's 3D body motion from one camera, in a gravity-aligned world frame. It knows nothing about the feature, so `tp101 recover` puts the motion on it:

1. **Up axis** found from the body itself (pelvis to head, averaged over the clip), so any world convention works.
2. **Goofy riders mirrored** to regular, so every snowboard take leads with the left foot and takes can be averaged.
3. **Feature frame**: the clip is turned so travel along the feature is +X.
4. **30 fps and light smoothing** (Gaussian, on sign-aligned quaternions), which removes single-camera jitter.
5. **Grounding**: soles on the snow or the feature whenever the gear touches them, feet over the centre line during the slide, and the recovered air time kept in between. Skis and boards slide, so the feet are not locked along the feature.

A person marks four events per clip (pop, on the feature, off it, landed) in `data/clips/<id>.yaml`. They anchor the phases and the contact frames.

Several takes become one template by matching them **phase by phase** rather than by clock time (a piecewise-linear time warp on the marked events), then averaging joint rotations as quaternions. The spread between takes is kept, so a rider's clip can be scored against the template in units of natural take-to-take variation: a gap of 1 means "as different as two good takes are from each other".

There is no motion capture of a 50-50 to test against, so the tests build their own ground truth: a known clip is hidden the way a video model would return it (random heading, z-up, drifting downhill, 25 fps, goofy, with frame-to-frame jitter), and recovery must bring the original back, with its coaching metrics intact.

See [pipeline/README.md](pipeline/README.md) to run it.

## Quality scores

A clip can pass every coaching metric and still look broken. These scores make that measurable, so changes to the pipeline are judged by numbers as well as by eye.

| Score | What it catches | Stand-in clips | Rig reference |
| --- | --- | --- | --- |
| Jolts per minute | A joint accelerating faster than about 6 g relative to the pelvis: a visible snap | 10.6 (the keyframes show) | 0 |
| Sole gap on the feature | Boots floating above or sunk into the box or tube during the slide | 0 cm | 0 cm |
| Line offset | Feet drifting off the feature's centre line during the slide | 1 to 5 cm | 0 to 4 cm |
| Knee hyperextension | Knees bending backwards | 0% | 0% |

## Repository layout

```
data/        features, tricks, pose metrics and sources (YAML), plus the skeleton spec
data/clips/  one annotation per rider clip: credit, segment, marked events
data/motion/ recovered rider takes (motion data only); data/motion/rig/ the rig's reference clips
pipeline/    the GPU job that runs GVHMR on Modal
rig/         the body rig: dressed rider models and tricks built from their cues (Node)
tp101/       Python package: schema checks, motion format, stand-in motion, pose metrics,
             recovery, quality scores, templates
tests/       pytest suite
web/         the website (React, TypeScript, three.js); web/src/scenes holds the lodge and park pages,
             web/src/rider the rider posters
art/photo/   the 3D scenes and film grade behind those two pages (Blender as a Python module)
web/public/  generated files the website reads (content, skeleton, motion clips, rider models)
```

## Run it

```bash
python -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
python -m tp101 validate      # check every cue points to a real feature, metric and source
pytest -q                     # data checks, motion checks and metric tests
python -m tp101 export        # regenerate web/public from the data
python -m tp101 metrics web/public/motion/fifty_fifty__ski__tube.json --gear ski
python -m tp101 quality web/public/motion/fifty_fifty__ski__tube.json --gear ski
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

Edge angle (flat base) is not measurable yet from video, because body models do not track skis or boards. The rig's riders carry their gear, so the caught edge shows on the figure.

## Sourcing

The repository stores only extracted motion data with credits, never source video or frames. Each clip is used with its creator's permission or under a licence that allows it, and the site credits the rider and the creator next to the motion. GVHMR is licensed for non-commercial use, and the SMPL-X body model is downloaded by each user under its own licence and never committed.
