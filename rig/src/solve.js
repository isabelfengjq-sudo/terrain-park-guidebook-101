// Solves a trick frame by frame and carries every frame into the site's world frame.
// A frame holds, in the world frame: each bone's rotation (R, quaternion x y z w) and joint position (P), the gear
// (skis or board, as boxes: centre c, axis ax, normal n, side, length L, width W) and the ski poles.
const fifty = require('./fifty');

const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qaxis = (ax, ang) => { const s = Math.sin(ang / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)]; };
const qrot = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// the rig faces +z; skis travel the way the rider faces, a board (regular: left foot forward) travels toward the left foot (+x)
const toWorld = gear => (gear === 'board' ? [0, 0, 0, 1] : qaxis([0, 1, 0], Math.PI / 2));

function solveFrame(H, sk, gear, pose) {
  const M = H.Motion, kind = gear === 'board' ? 'board' : 'ski';
  if (kind === 'board') M.bind(sk, pose, pose.__reach || null); else M.parallel(sk, pose);
  const p = M.ground(sk, pose, 0, kind);
  return { pose: p, xf: H.Skeleton.pose(sk, p) };
}

// a rotation that lays the gear flat and points it along +x (from the gear's mean axis and normal)
function levelling(gb, Rv) {
  let A = [0, 0, 0], N = [0, 0, 0];
  for (const g of gb) { const a = qrot(Rv, g.ax), n = qrot(Rv, g.n); for (let k = 0; k < 3; k++) { A[k] += a[k]; N[k] += n[k]; } }
  const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]); return v.map(x => x / l); };
  A = nrm(A); const d = A[0] * N[0] + A[1] * N[1] + A[2] * N[2]; N = nrm([N[0] - A[0] * d, N[1] - A[1] * d, N[2] - A[2] * d]);
  const S = [A[1] * N[2] - A[2] * N[1], A[2] * N[0] - A[0] * N[2], A[0] * N[1] - A[1] * N[0]];
  // rows of the matrix that sends A to x, N to y, S to z
  const m = [A, N, S];
  const tr = m[0][0] + m[1][1] + m[2][2]; let q;
  if (tr > 0) { const s2 = Math.sqrt(tr + 1) * 2; q = [(m[2][1] - m[1][2]) / s2, (m[0][2] - m[2][0]) / s2, (m[1][0] - m[0][1]) / s2, 0.25 * s2]; }
  else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) { const s2 = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2; q = [0.25 * s2, (m[0][1] + m[1][0]) / s2, (m[0][2] + m[2][0]) / s2, (m[2][1] - m[1][2]) / s2]; }
  else if (m[1][1] > m[2][2]) { const s2 = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2; q = [(m[0][1] + m[1][0]) / s2, 0.25 * s2, (m[1][2] + m[2][1]) / s2, (m[0][2] - m[2][0]) / s2]; }
  else { const s2 = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2; q = [(m[0][2] + m[2][0]) / s2, (m[1][2] + m[2][1]) / s2, 0.25 * s2, (m[1][0] - m[0][1]) / s2]; }
  return q;
}

// carry a rig-frame frame into the world: turn (rig to site), level the gear (Qc), tilt along travel about the gear's
// middle, then put the gear's lowest point at (x, lift, 0)
function place(H, sk, gear, xf, x, lift, pitch, opt = {}) {
  const M = H.Motion, kind = gear === 'board' ? 'board' : 'ski';
  const gb = M.gear(sk, xf, kind), poles = kind === 'ski' ? M.poles(sk, xf) : [];
  const Rv = toWorld(gear), Qc = opt.level || [0, 0, 0, 1], Qp = qaxis([0, 0, 1], pitch), Q0 = qmul(Qc, Rv), Q = qmul(Qp, Q0);
  const mid = gb.reduce((a, g) => [a[0] + g.c[0] / gb.length, a[1] + g.c[1] / gb.length, a[2] + g.c[2] / gb.length], [0, 0, 0]);
  const pv = qrot(Q0, mid);
  let lo = Infinity;
  for (const g of gb) for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) for (const c of [-0.5, 0.5]) {
    const v = [0, 1, 2].map(k => g.c[k] + g.ax[k] * g.L * a + g.side[k] * g.W * b + g.n[k] * (g.T || 0.014) * c);
    lo = Math.min(lo, qrot(Q0, v)[1] - pv[1]); }
  const base = opt.flying ? -pv[1] - (opt.floor || 0) : lo;                  // in the air the rig's own flight height stays
  const P = v => { const r = qrot(Q0, v); const d = qrot(Qp, [r[0] - pv[0], r[1] - pv[1] - base, r[2] - pv[2]]); return [d[0] + x, d[1] + lift, d[2]]; };
  const V = v => qrot(Q, v);
  const box = g => Object.assign({}, g, { c: P(g.c), ax: V(g.ax), n: V(g.n), side: V(g.side) });
  return { R: xf.R.map(r => qmul(Q, r)), P: xf.P.map(P), gear: gb.map(box), poles: poles.map(box), level: levelling(gb, Rv) };
}

// The 50-50 on a feature: every frame at `fps`, solved and placed. variant: one of fifty.VARIANTS.
function fiftyFifty(H, sk, gear, geo, opt = {}) {
  const fps = opt.fps || 30, P = fifty.plan(geo, gear, opt), frames = [];
  const n = Math.round(P.tEnd * fps) + 1;
  for (let i = 0; i < n; i++) {
    const t = i / fps, kind = gear === 'board' ? 'board' : 'ski';
    // the gear is laid flat along the feature; for a caught edge the clean pose sets that correction, so the edge shows
    const xf = solveFrame(H, sk, gear, fifty.poseAt(H, sk, gear, P, t, opt.variant || 'clean', opt.tune || {}).pose).xf;
    const ref = opt.variant === 'edge' ? solveFrame(H, sk, gear, fifty.poseAt(H, sk, gear, P, t, 'clean', opt.tune || {}).pose).xf : xf;
    const level = levelling(H.Motion.gear(sk, ref, kind), toWorld(gear));
    frames.push(Object.assign({ t }, place(H, sk, gear, xf, P.xAt(t), P.liftAt(t), P.pitchAt(t), { level })));
  }
  return { fps, plan: P, frames };
}

// A move from the rig's own library (an air trick) on flat snow at speed: its flight comes from the rig.
function airMove(H, sk, gear, moveId, opt = {}) {
  const M = H.Motion, kind = gear === 'board' ? 'board' : 'ski', fps = opt.fps || 30, v = opt.speed || 3.0;
  const move = JSON.parse(JSON.stringify(H.Moves.LIB[kind].find(m => m.id === moveId))); move.id += '_tp101';
  if (opt.tuck) move.keys.forEach(k => { if (k.grab) k.tuck = opt.tuck; });
  const L = H.Moves.timeline(move, undefined, kind), clip = H.Moves.clip(move, kind), frames = [];
  // the rig grounds to its own floor: read it off the first frame (standing on the snow) and take it away from every frame
  const floor = (() => { const xf = H.Skeleton.pose(sk, M.sample(sk, clip, 0)); const gb = M.gear(sk, xf, kind); let lo = Infinity;
    for (const g of gb) for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) for (const c of [-0.5, 0.5]) lo = Math.min(lo, g.c[1] + g.ax[1] * g.L * a + g.side[1] * g.W * b + g.n[1] * (g.T || 0.014) * c); return lo; })();
  const n = Math.round(L.dur * fps) + 1;
  for (let i = 0; i < n; i++) {
    const t = i / fps, pose = M.sample(sk, clip, t), xf = H.Skeleton.pose(sk, pose);
    // sample() grounds the gear and adds the flight; keep its height, and lay the travel along x
    frames.push(Object.assign({ t }, place(H, sk, gear, xf, -2 + v * t, 0, 0, { flying: true, floor })));
  }
  return { fps, frames, phases: [{ id: 'approach', start: 0, end: L.to }, { id: 'takeoff', start: L.to, end: L.ld }, { id: 'exit', start: L.ld, end: L.dur }] };
}

module.exports = { fiftyFifty, airMove, place, solveFrame, levelling, toWorld, qmul, qrot, qaxis };
