#!/usr/bin/env node
// Bakes the riders: each look becomes web/public/riders/<id>.glb, a skinned figure with its gear anchors and every clip
// (the 50-50 on the box and the tube, clean and with each common mistake, and the figure's own air trick).
//   node rig/bake.js            all looks
//   node rig/bake.js dusk neon  some of them
//   CELL=0.0065 RATIO=0.4 node rig/bake.js   finer meshing (default 7.5 mm) and more triangles kept (default 30%)
const fs = require('fs');
const path = require('path');
const loadHuman = require('./src/load');
const { buildFigure, init } = require('./src/figure');
const { fiftyFifty, airMove } = require('./src/solve');
const { VARIANTS, cueFor } = require('./src/fifty');
const { writeGLB } = require('./src/glb');
const LOOKS = require('./looks');
const FEATURES = require('./features.json');

const OUT = path.join(__dirname, '..', 'web', 'public', 'riders');

function bakeLook(H, look, cell, ratio) {
  const t0 = Date.now(), lap = s => console.log(`${look.id}: ${s} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  const fig = buildFigure(H, look, { cell, ratio }); lap(`figure, ${fig.mesh.nv} vertices`);
  const gear = look.gear, clips = [];
  for (const [feature, geo] of Object.entries(FEATURES)) for (const variant of Object.keys(VARIANTS)) {
    const r = fiftyFifty(H, fig.sk, gear, geo, { variant });
    clips.push({ name: `fifty_fifty/${feature}/${variant}`, frames: r.frames,
      extras: { trick: 'fifty_fifty', feature, variant, cue: cueFor(variant, gear), fps: r.fps, phases: r.plan.phases, events: r.plan.events, feature_geometry: geo } });
  }
  lap(`${clips.length} 50-50 clips`);
  const air = airMove(H, fig.sk, gear, look.move, { tuck: look.tuck });
  clips.push({ name: `air/${look.move}`, frames: air.frames, extras: { trick: look.move, fps: air.fps, phases: air.phases } });
  const glb = writeGLB(fig, clips, { look: { id: look.id, title: look.title, era: look.era, gear: look.gear, move: look.move, ski: look.ski, pole: look.pole, board: look.board } });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${look.id}.glb`), glb);
  lap(`wrote riders/${look.id}.glb, ${(glb.length / 1e6).toFixed(2)} MB`);
}

if (require.main === module) (async () => {
  await init();
  const H = loadHuman(), ids = process.argv.slice(2), cell = +(process.env.CELL || 0.0075), ratio = +(process.env.RATIO || 0.3);
  for (const look of LOOKS.filter(l => !ids.length || ids.includes(l.id))) bakeLook(H, look, cell, ratio);
})();
module.exports = { bakeLook };
