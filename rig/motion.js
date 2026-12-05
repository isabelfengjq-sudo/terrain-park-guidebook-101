#!/usr/bin/env node
// Writes the rig's 50-50 as the site's motion format (tp101-motion/1), one file per gear, feature and variant, to
// data/motion/rig/. The export (python -m tp101 export) plays the clean ones as the reference motion and keeps the
// mistakes beside them; the quality scores and the gap to the riders' video template are computed there, in Python.
//   node rig/motion.js                    every clip
//   node rig/motion.js snowboard flat_box  only clips whose name has all these words
// One body for every clip (the rig's default build), so the reference doesn't change with the figure on screen.
const fs = require('fs');
const path = require('path');
const loadHuman = require('./src/load');
const { fiftyFifty } = require('./src/solve');
const { VARIANTS, cueFor } = require('./src/fifty');
const { toMotion } = require('./src/retarget');
const FEATURES = require('./features.json');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'motion', 'rig');
const SKELETON = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'skeleton', 'smpl22.json'), 'utf8'));
const GEAR = { ski: 'ski', snowboard: 'board' };       // the site's gear name -> the rig's
const r3 = v => Math.round(v * 1e3) / 1e3;

function main() {
  const H = loadHuman(), sk = H.Skeleton.build(H.measure(H.DEFAULTS)), only = process.argv.slice(2);
  fs.mkdirSync(OUT, { recursive: true });
  for (const [gear, rigGear] of Object.entries(GEAR)) for (const [feature, geo] of Object.entries(FEATURES)) for (const variant of Object.keys(VARIANTS)) {
    const name = `fifty_fifty__${gear}__${feature}__${variant}.json`;
    if (!only.every(w => name.includes(w))) continue;
    const r = fiftyFifty(H, sk, rigGear, geo, { variant });
    const meta = {
      trick: 'fifty_fifty', gear, feature, stance: gear === 'snowboard' ? 'regular' : null, variant, cue: cueFor(variant, rigGear),
      source: { kind: 'rig_reference', note: variant === 'clean'
        ? 'Built on the body rig from the cues, and tuned against riders\' video.'
        : `Built on the body rig: the 50-50 with a common mistake (breaks the "${cueFor(variant, rigGear)}" cue).` },
      feature_geometry: geo,
      events: Object.fromEntries(Object.entries(r.plan.events).map(([k, t]) => [k, r3(t)])),
      figure_clip: `fifty_fifty/${feature}/${variant}`,
    };
    const m = toMotion(sk, SKELETON, { fps: r.fps, phases: r.plan.phases, frames: r.frames }, meta);
    fs.writeFileSync(path.join(OUT, name), JSON.stringify(m));
    console.log(`wrote data/motion/rig/${name} (${m.root_pos.length} frames)`);
  }
}

if (require.main === module) main();
