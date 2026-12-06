const { mesh: surfaceNets } = require('./mesh');

// One dressed figure: the body built to a preset, the outfit meshed over it in the bind pose, skin weights, colours.
function buildFigure(H, look, opt = {}) {
  const cell = opt.cell || 0.009;
  const M = H.measure(H.PRESETS[look.preset] || H.DEFAULTS), sk = H.Skeleton.build(M), body = H.Measure.calibrate(sk);
  const bind = H.Skeleton.pose(sk, H.bindPose()), cB = H.Body.prepare(body, bind);
  const c = H.Retro.prepare(body, sk, bind, cB, look);
  const mesh = surfaceNets(c, cell, { dist: H.Retro.dist, grad: H.Retro.grad, pad: 0.08 });
  const W = H.Skin.weights(body, mesh, cB);
  const mat = H.Retro.materials(c, mesh); H.Retro.stiffBoots(sk, W, mat);
  if (!(look.cut || {}).onepiece) hangSkirt(H, sk, c, mesh, W, mat);
  const nrm = H.Mesh.normals(mesh.pos, mesh.idx);

  // colours: sRGB hex to linear, hair streaked along the strands, softened over two rings at every seam
  const lin = h => { const v = parseInt(h.slice(1), 16), f = x => { x /= 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return [f(v >> 16), f((v >> 8) & 255), f(v & 255)]; };
  const nv = mesh.nv, col = new Float32Array(nv * 3), hairK = H.Retro.MAT.indexOf('hair');
  for (let v = 0; v < nv; v++) { const name = H.Retro.MAT[mat[v]]; col.set(lin(look.col[name] || '#ff00ff'), v * 3);
    if (mat[v] === hairK) { const x = mesh.pos[v * 3], y = mesh.pos[v * 3 + 1], z = mesh.pos[v * 3 + 2];
      const st = 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(x * 260 + Math.sin(z * 90) * 3)) * (0.6 + 0.4 * Math.sin(z * 210 + y * 40));
      for (let ch = 0; ch < 3; ch++) col[v * 3 + ch] *= st; } }
  const adj = H.Mesh.adjacency(nv, mesh.idx), tmp = new Float32Array(col.length);
  for (let it = 0; it < 2; it++) { tmp.set(col);
    for (let v = 0; v < nv; v++) { const a0 = adj.off[v], a1 = adj.off[v + 1]; let mixd = false; for (let k = a0; k < a1; k++) if (mat[adj.nb[k]] !== mat[v]) { mixd = true; break; }
      if (!mixd) continue; for (let ch = 0; ch < 3; ch++) { let s = tmp[v * 3 + ch]; for (let k = a0; k < a1; k++) s += tmp[adj.nb[k] * 3 + ch]; col[v * 3 + ch] = s / (a1 - a0 + 1); } } }
  const fig = { look, sk, bind, mesh, W, nrm, col, mat };
  return opt.ratio && opt.ratio < 1 ? simplifyFigure(H, fig, opt.ratio) : fig;
}

// The jacket's skirt (from the waist down to the hem) hangs from the pelvis, not from the legs under it. The body's own weights gave each half
// of it to the nearest thigh, split sharply at the middle: a stance with the legs apart tore the skirt open there and stretched a web between
// the legs, and a deep crouch pushed the thighs out through the hem. Here the pelvis carries the skirt; toward the hem the front follows the
// thighs more and more, all the way at the hem (a jacket's front rests on the thighs in a crouch; held back at all, the hem let a thigh up
// through it in a grab), the back less, and the share passes from one thigh to the other
// across the middle over 12 cm, so the skirt stretches evenly instead of tearing. Faded in over the top 6 cm so the trunk's weights join it.
function hangSkirt(H, sk, c, mesh, W, mat) {
  const I = sk.idx, pel = I.pelvis, thL = I.thigh_L, thR = I.thigh_R, smooth = H.smooth;
  const jacketish = new Set(['jacket', 'belt', 'panel', 'pipe', 'yoke'].map(n => H.Retro.MAT.indexOf(n)));
  const px = c.J.pelvis[0], pz = c.J.pelvis[2], top = c.hip + 0.06;
  for (let v = 0; v < mesh.nv; v++) {
    if (!jacketish.has(mat[v])) continue;
    const x = mesh.pos[v * 3], y = mesh.pos[v * 3 + 1], z = mesh.pos[v * 3 + 2];
    if (y > top) continue;
    const zone = smooth(top, c.hip, y), down = smooth(c.hip + 0.02, c.hem, y), front = smooth(pz - 0.04, pz + 0.07, z), left = smooth(px - 0.06, px + 0.06, x);
    const legs = Math.pow(down, 0.8) * (0.3 + 0.7 * front);
    const want = new Map([[pel, 1 - legs], [thL, legs * left], [thR, legs * (1 - left)]]), mix = new Map();
    for (let k = 0; k < 4; k++) { const w = W.bw[v * 4 + k]; if (w > 0) mix.set(W.bi[v * 4 + k], (mix.get(W.bi[v * 4 + k]) || 0) + w * (1 - zone)); }
    for (const [b, w] of want) if (w > 0) mix.set(b, (mix.get(b) || 0) + w * zone);
    const best = [...mix].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = best.reduce((a, t) => a + t[1], 0) || 1;
    for (let k = 0; k < 4; k++) { W.bi[v * 4 + k] = best[k] ? best[k][0] : 0; W.bw[v * 4 + k] = best[k] ? best[k][1] / sum : 0; }
  }
}

// Fewer triangles for the web: simplify while keeping colour seams (piping, lenses) and the outline, then drop unused vertices.
async function ready() { const { MeshoptSimplifier } = require('meshoptimizer'); await MeshoptSimplifier.ready; MeshoptSimplifier.useExperimentalFeatures = true; return MeshoptSimplifier; }
let SIMP = null;
function simplifyFigure(H, fig, ratio) {
  if (!SIMP) throw new Error('call figure.init() first');
  const { mesh, col, W } = fig, nv = mesh.nv;
  const idx = new Uint32Array(mesh.idx), pos = new Float32Array(mesh.pos), attr = new Float32Array(col);
  const target = Math.floor((idx.length * ratio) / 3) * 3;
  const [out] = SIMP.simplifyWithAttributes(idx, pos, 3, attr, 3, [0.6, 0.6, 0.6], null, target, 0.01, []);
  const remap = new Int32Array(nv).fill(-1); let n = 0;
  for (const v of out) if (remap[v] < 0) remap[v] = n++;
  const P2 = new Float32Array(n * 3), C2 = new Float32Array(n * 3), bi = new Uint8Array(n * 4), bw = new Float32Array(n * 4), M2 = new Uint8Array(n);
  for (let v = 0; v < nv; v++) { const k = remap[v]; if (k < 0) continue;
    for (let c = 0; c < 3; c++) { P2[k * 3 + c] = pos[v * 3 + c]; C2[k * 3 + c] = col[v * 3 + c]; }
    for (let c = 0; c < 4; c++) { bi[k * 4 + c] = W.bi[v * 4 + c]; bw[k * 4 + c] = W.bw[v * 4 + c]; }
    M2[k] = fig.mat[v]; }
  const I2 = Array.from(out, v => remap[v]);
  const m2 = { nv: n, pos: P2, idx: I2 };
  return Object.assign({}, fig, { mesh: m2, col: C2, W: { bi, bw }, mat: M2, nrm: H.Mesh.normals(P2, I2) });
}
async function init() { SIMP = await ready(); }

module.exports = { buildFigure, init };
