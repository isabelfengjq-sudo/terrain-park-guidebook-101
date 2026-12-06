# The rider rig

Video gives real motion, but only for the clips someone filmed. The rig builds a trick from its cues instead, on a full body with a skeleton, skin and gear, so any trick can be shown on any feature, by any rider, and with any common mistake. The riders' video then tunes it: the rig's 50-50 is scored against the average of the filmed takes, in units of take-to-take variation.

It makes two things:

| Output | What it is | Who reads it |
| --- | --- | --- |
| `web/public/riders/<look>.glb` | A dressed rider model (glTF 2.0): skinned body, gear anchors, and every clip as an animation | The site's 3D viewer, which ships `neon` and `dusk` |
| `data/motion/rig/*.json` | The same clips on the site's SMPL skeleton (`tp101-motion/1`) | `python -m tp101 export`, the metrics, the quality scores and the clip coach |

## The riders

Five retro looks, each a body preset, an outfit and its gear (`looks.js`):

| Look | Gear | Era | Air trick |
| --- | --- | --- | --- |
| `racer` Racing two-tone | ski | early '80s | spread eagle |
| `neon` Neon one-piece | ski | late '80s | daffy |
| `newschool` Newschool baggy | ski | late '90s | iron cross |
| `dusk` Dusk session | snowboard | mid '80s | method |
| `halfpipe` Neon halfpipe | snowboard | early '90s | indy |

The outfit is a distance field over the body (`src/outfits.js`): a one-piece, a racing suit or baggy layers, with collars, belts, piping, cuffs, hair or a helmet, goggles or shades. It is meshed in the bind pose, skinned to the skeleton, coloured per material (seams softened, hair streaked) and simplified to 21,000 to 24,000 vertices with meshoptimizer, keeping colour seams. Each leg's cloth is clipped short of the midline below the crotch, so the legs never web together on a split.

What keeps the figure from tearing or clipping through itself:

- **One continuous field.** How far the cloth stands off the skin is blended over the body parts near each point (trunk, neck, arms, legs), and every cut fades in over a few centimetres. Where the offset used to jump (the nearest part changing at a shoulder or a hip, the inner-thigh thinning above the knee, the hem of a one-piece), the mesh tore there.
- **A mesher that follows the surface** (`src/mesh.js`). The rig's own mesher samples only the blocks a coarse test keeps, and where the cloth's field is steep it skipped blocks and dropped every face on their border: small square holes at the knees, collar and cuffs. This one samples every block the surface runs into, so the figure is closed.
- **Pants that end in the boot.** The cuff bells over the boot's top and tucks in below it, measured from each boot's own height (a soft board boot is 4 cm lower than a ski boot), so no gap opens between them.
- **A jacket skirt that hangs from the pelvis** (`hangSkirt` in `src/figure.js`). The body's weights gave each half of the skirt to the thigh under it, split sharply at the middle, so a wide stance tore it open and a crouch pushed the thighs out through the hem. Now the pelvis carries it, the front follows the thighs more and more toward the hem (all the way at the hem, as a jacket rests on the thighs in a crouch), and the share passes from one thigh to the other over 12 cm across the middle.
- **Dual-quaternion skinning on the site** (`web/src/scene/dualQuaternionSkin.ts`). three.js blends the bones' matrices, which pinches a bent knee or hip; the site blends their rigid motions instead (Kavan et al. 2008), so every bend keeps its volume.

A model is about 2 MB and holds:

- the skinned mesh (positions, normals, 8-bit vertex colours, 4 joint weights per vertex) and the skeleton's 59 bones;
- gear anchors: `board`, or `ski_L` and `ski_R` with `pole_L` and `pole_R`, each with its `length` and `width`. Each anchor's frame is x across the gear, y out of its top and z along it, toward the nose or tip. The site draws the gear on them from the look's graphics, which are kept in the scene's `look` extras (our own wordmarks, no real brands);
- the clips: `fifty_fifty/<feature>/<variant>` for both features and all five variants, plus `air/<move>`. Each clip has bone rotations (16-bit), root and moving bone translations, gear tracks, and extras with the phases, events, feature geometry and the cue a mistake breaks.

## How a trick is built

A trick is written as **key moments**, and the rig solves every frame (`src/fifty.js`, `src/solve.js`):

1. **Plan** from the feature and the approach speed (3 m/s): the line in (走线), and where the rider pops, lands on the feature, leaves it and lands, with real ballistics for the two short airs. The rider drops in 0.9 m off the feature's centre line, 7.5 m before the ramp, and makes one smooth turn (a smootherstep in x, so no jolt at either end) that is straight and centred 2.5 m before the ramp, about 4 m before the pop. The line is ridden at a steady speed (timed by distance along it, not along x), and through the turn the gear leans as its speed and curvature need, atan(v²κ/g), with each piece's low edge on the snow.
2. **Pose** at each moment: how deep the rider sinks (one number, 0 tall to 1 deepest, eased between moments), arms out for balance on a board, eyes to the end of the feature, shoulders closed over the board. Each landing, on the feature and on the snow, is soaked up by the legs: the gear stops dead, but the hips keep falling at the speed they came down with (up to 1.6 m/s; the rest is lost in the impact) and the knees fold under them in one critically damped swing, then rise again. Before, the hips stopped in a single frame.
3. **Solve**: the legs have one owner. The pose says how deep, the solver puts each boot in its binding (or keeps the skis parallel), and grounding comes last.
4. **Balance**: while the gear rides steadily (the approach before loading the pop, the feature between landing and the exit pop, the run-out once the landing is absorbed), each frame's centre of mass is moved to where `TECHNIQUE.balance` says, by one Newton step on a numeric Jacobian (`balanceTrack` in `src/solve.js`). Board: an even 50/50 between the bindings, over the board's centre line; the knobs are the two knees (one bends, one opens) and the hips sitting back or forward. Ski: 12 cm ahead of the ankles, over the balls of the feet; the knob is mostly the trunk and a little of the shins. The pop, the airs and the landings keep the moves as written, since an ollie loads the tail on purpose, and the knobs are eased across them.
5. **Place** in the site's frame (travel along +x, y up): the gear is laid flat and along the feature, and its lowest corner is set on the snow, the ramp or the feature's top.

Each common mistake is the clean 50-50 with one change, faded in over the approach and out on the exit:

| Variant | Cue it breaks | What changes |
| --- | --- | --- |
| `lean_back` | `dont_lean_back` | Weight on the tail: back knee folds, front leg straightens, trunk falls back (ski: hips behind the boots) |
| `eyes_down` | `eyes_to_the_end` | Head drops to look at the feet |
| `edge` | `flat_base` | The gear rides on an edge, tilted 9° across the feature |
| `shoulders_open` | `shoulders_aligned_board` / `_ski` | Shoulders twist 32° off the gear |
| `late_line` | `straight_approach` | The turn onto the feature starts 4 m before the ramp and is still going up the ramp to the lip: the gear is on edge at the takeoff |

## Retargeting to the site's skeleton

The rig's world rotations are measured from a T-pose facing +z, the same rest pose as SMPL's, so each SMPL joint takes the rotation of the rig bone it maps to (`src/retarget.js`). Where the two skeletons' bones point a little differently, a small swing turns the SMPL bone onto the rig's direction and keeps the twist. The root is then placed so the ankles sit where the rig's are and the boot soles rest on the gear. The motion clips use one body (the rig's default build), so the reference does not change with the figure on screen; the figures use their own bodies, on the same plan and time line.

## Scores

Every clip, clean and mistaken, on both features and both gears (20 clips), is held to the same quality scores as motion recovered from video (`tests/test_rig_motion.py`):

| Score | Rig reference |
| --- | --- |
| Jolts per minute | 0 |
| Sole gap on the feature | 0 cm, never sunk, never floating |
| Knee hyperextension | 0% |
| Line offset (ankles) | 0 cm on skis, 4 cm on a board: a snowboarder's ankles sit toward the heel edge |

Against the three filmed snowboard takes on the flat box, the clean 50-50 scores a **gap of 0.88** (1.09 before the balance step): about as different from their average as two filmed takes are from each other. On the box itself the knees (140° against the riders' 142°), eyes (19° head pitch against 21°) and shoulders (16° off the board against 14°) all sit within the riders' own variation. Each mistake moves the metric of the cue it breaks: leaning back shifts the hips 0.2 leg lengths behind the feet, eyes down adds 10° (board) to 32° (skis) of head pitch, open shoulders add about 30°. The caught edge does not show in body metrics, since edge angle needs the gear; the figure shows it.

## Technique overlays

`tp101/technique.py` measures what joint angles alone don't show, the same way on the rig reference and on filmed takes, and the export writes it into each motion file (`meta.technique`) for the viewer to draw:

- **Centre of mass**: a segment model of the body (de Leva 1996) on the SMPL skeleton.
- **Where the weight is**: the centre of pressure is the zero-moment point of the centre of mass (straight below it at a steady speed, shifted by braking, pops and landings; across the gear, the turn's acceleration is taken from the feet). Board: share on the front foot, and heel edge to toe edge. Ski: heel to toe of the boots, and left ski to right ski. It is an estimate from body position, not a pressure measurement.
- **The line**: the feet's path on the snow, and how far before the pop it is straight (within 3°) and centred (within 15 cm).

| Slide, flat box | Front foot (board) / heel-to-toe (ski) | Line straight before the pop |
| --- | --- | --- |
| Board reference | 0.54 | 4.1 m |
| Board, leaning back | 0.28 | 4.1 m |
| Three filmed board takes | 0.36 to 0.52 | (the clips start too close to the box to tell) |
| Ski reference | 0.77, over the balls of the feet | 4.0 m |
| Late line | as clean | 0.1 m |

The viewer draws the line with its marks (drop in, straight from here, pop), the centre of mass with a plumb line to the surface, the base of support under the boots, the centre of pressure on it, and two weight bars. The Technique pill turns them off.

## Run it

```bash
cd rig && npm install
node bake.js neon dusk    # the two rider models the site ships (about a minute each); no names bakes all five
node motion.js            # the reference clips, in the site's format (about 45 s)
cd .. && python -m tp101 export && pytest -q
```

`CELL=0.0065 RATIO=0.4 node bake.js` meshes finer and keeps more triangles.

`vendor/human.js` is the body rig itself: skeleton, body measures, meshing, skinning, the ski and board solvers and a library of air tricks. It is generated elsewhere; do not edit it here.

## Adding to it

- **A look**: add an entry to `looks.js` (body preset, cut, head, eyes, parts, colours, gear graphics) and bake it. To show it on the site, point `FIGURE` in `web/src/scene/FigureRider.tsx` at it for its gear.
- **A trick**: write its plan and key moments like `src/fifty.js`, add a solver entry like `fiftyFifty` in `src/solve.js`, then bake its clips and write its motion in `bake.js` and `motion.js`.
- **A feature**: add its geometry to `features.json`. The plan works from its height, ramp and length.
