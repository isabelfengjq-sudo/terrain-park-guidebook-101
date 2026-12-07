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
// middle, lean into a turn (opt.roll, about the travel) and head along the line (opt.yaw, about the vertical), then put the
// gear's lowest point at (x, lift, opt.z). On edge, each piece of gear's low edge is what touches.
function place(H, sk, gear, xf, x, lift, pitch, opt = {}) {
  const M = H.Motion, kind = gear === 'board' ? 'board' : 'ski';
  const gb = M.gear(sk, xf, kind), poles = kind === 'ski' ? M.poles(sk, xf) : [];
  const Rv = toWorld(gear), Qc = opt.level || [0, 0, 0, 1], Q0 = qmul(Qc, Rv);
  const Qt = qmul(qaxis([0, 1, 0], -(opt.yaw || 0)), qaxis([1, 0, 0], opt.roll || 0));
  const Qp = qmul(Qt, qaxis([0, 0, 1], pitch)), Q = qmul(Qp, Q0);
  const mid = gb.reduce((a, g) => [a[0] + g.c[0] / gb.length, a[1] + g.c[1] / gb.length, a[2] + g.c[2] / gb.length], [0, 0, 0]);
  const pv = qrot(Q0, mid);
  let lo = Infinity;
  for (const g of gb) for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) for (const c of [-0.5, 0.5]) {
    const v = [0, 1, 2].map(k => g.c[k] + g.ax[k] * g.L * a + g.side[k] * g.W * b + g.n[k] * (g.T || 0.014) * c);
    lo = Math.min(lo, qrot(Q0, v)[1] - pv[1]); }
  const base = opt.flying ? -pv[1] - (opt.floor || 0) : lo;                  // in the air the rig's own flight height stays
  const Dq = q => v => { const r = qrot(Q0, v); return qrot(q, [r[0] - pv[0], r[1] - pv[1] - base, r[2] - pv[2]]); };
  const D = Dq(Qp);
  // leaning into a turn tips the gear about its middle: lift it so each piece's low edge is back on the surface (skis: on average)
  let edgeLift = 0;
  if (opt.roll && !opt.flying) {
    const low = (Dx, g) => { let m = Infinity; for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) for (const c of [-0.5, 0.5])
      m = Math.min(m, Dx([0, 1, 2].map(k => g.c[k] + g.ax[k] * g.L * a + g.side[k] * g.W * b + g.n[k] * (g.T || 0.014) * c))[1]); return m; };
    const D0 = Dq(qaxis([0, 0, 1], pitch));
    edgeLift = gb.reduce((acc, g) => acc + low(D0, g) - low(D, g), 0) / gb.length;
  }
  const z = opt.z || 0;
  const P = v => { const d = D(v); return [d[0] + x, d[1] + lift + edgeLift, d[2] + z]; };
  const V = v => qrot(Q, v);
  const box = g => Object.assign({}, g, { c: P(g.c), ax: V(g.ax), n: V(g.n), side: V(g.side) });
  return { R: xf.R.map(r => qmul(Q, r)), P: xf.P.map(P), gear: gb.map(box), poles: poles.map(box), level: levelling(gb, Rv) };
}

// Where the centre of mass sits over the gear in a solved (rig-frame) pose, in metres: [along, across]. Along: board, from
// the midpoint of the bindings, + toward the front (left) foot; ski, ahead of the ankles, + toward the tips. Across: from
// the gear's centre line (a board's; skis are symmetric).
function massOffset(H, sk, gear, xf) {
  const M = H.Motion, kind = gear === 'board' ? 'board' : 'ski', gb = M.gear(sk, xf, kind), g = gb[0], c = M.com(sk, xf);
  const tal = s => H.Skeleton.apply(xf, sk, sk.idx['talus_' + s], sk.bones[sk.idx['talus_' + s]].J);
  const L = tal('L'), R = tal('R'), mid = [0, 1, 2].map(k => (L[k] + R[k]) / 2), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let ax = g.ax;
  if (kind === 'board' && dot([L[0] - R[0], L[1] - R[1], L[2] - R[2]], ax) < 0) ax = ax.map(v => -v);
  const centre = gb.reduce((a, b) => [a[0] + b.c[0] / gb.length, a[1] + b.c[1] / gb.length, a[2] + b.c[2] / gb.length], [0, 0, 0]);
  return [dot([c[0] - mid[0], c[1] - mid[1], c[2] - mid[2]], ax), dot([c[0] - centre[0], c[1] - centre[1], c[2] - centre[2]], g.side)];
}

// The balance knobs (fifty.poseAt's tune.balance and, on a board, tune.balanceSide) for every frame, so the centre of mass
// sits where TECHNIQUE.balance says while the rider rides steadily: on the approach before loading the pop, on the feature
// once landed and before the exit pop, and once the landing is absorbed. The pop, the airs and the landings keep the moves
// as written (an ollie loads the tail on purpose); the knobs are eased across them. Measured on the clean pose, so every
// mistake starts from the same balance. Each sampled frame takes one Newton step on a numeric Jacobian.
const balanceCache = new WeakMap();
function balanceTrack(H, sk, gear, geo, P, fps, tune) {
  const key = `${gear}|${JSON.stringify(geo)}|${fps}|${JSON.stringify(tune || {})}|${P.tTake.toFixed(5)}|${P.tEnd.toFixed(5)}`;   // (a late line's timing differs a little)
  if (!balanceCache.has(sk)) balanceCache.set(sk, new Map());
  const cache = balanceCache.get(sk);
  if (cache.has(key)) return cache.get(key);
  const board = gear === 'board', n = Math.round(P.tEnd * fps) + 1, h = 4;
  const target = [fifty.TECHNIQUE.balance[board ? 'board' : 'ski'], 0];
  const steady = t => t < P.tTake - 0.5 || (t > P.tOn + 0.2 && t < P.tOff - 0.45) || t > P.tLand + 0.6;
  const meas = (t, b) => massOffset(H, sk, gear, solveFrame(H, sk, gear,
    fifty.poseAt(H, sk, gear, P, t, 'clean', Object.assign({}, tune, { balance: b[0], balanceSide: b[1] })).pose).xf);
  const known = [];
  for (let i = 0; i < n; i += 2) {
    const t = i / fps; if (!steady(t)) continue;
    const f0 = meas(t, [0, 0]), e = [target[0] - f0[0], target[1] - f0[1]], ja = meas(t, [h, 0]).map((v, k) => (v - f0[k]) / h);
    if (!board) { known.push([i, [Math.abs(ja[0]) < 1e-5 ? 0 : clamp(e[0] / ja[0], -25, 25), 0]]); continue; }
    const jb = meas(t, [0, h]).map((v, k) => (v - f0[k]) / h), det = ja[0] * jb[1] - jb[0] * ja[1];
    if (Math.abs(det) < 1e-8) { known.push([i, [0, 0]]); continue; }
    known.push([i, [clamp((e[0] * jb[1] - jb[0] * e[1]) / det, -25, 25), clamp((ja[0] * e[1] - e[0] * ja[1]) / det, -25, 25)]]);
  }
  const at = (i, c) => {
    let k = 0; while (k < known.length - 1 && known[k + 1][0] <= i) k++;
    const a = known[k], b = known[Math.min(k + 1, known.length - 1)];
    return i <= a[0] || a === b ? a[1][c] : a[1][c] + (b[1][c] - a[1][c]) * (i - a[0]) / (b[0] - a[0]);
  };
  const raw = [0, 1].map(c => Array.from({ length: n }, (_, i) => at(i, c)));
  const w = Math.round(0.15 * fps), sm = r => r.map((_, i) => { let s = 0; for (let j = i - w; j <= i + w; j++) s += r[clamp(j, 0, n - 1)]; return s / (2 * w + 1); });
  const d = sm(raw[0]), ds = sm(raw[1]), out = d.map((v, i) => [v, ds[i]]);
  cache.set(key, out);
  return out;
}
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// The 50-50 on a feature: every frame at `fps`, solved and placed. variant: one of fifty.VARIANTS.
// opt.balance = false leaves the centre of mass where the pose puts it.
function fiftyFifty(H, sk, gear, geo, opt = {}) {
  const fps = opt.fps || 30, P = fifty.plan(geo, gear, opt), frames = [], tune0 = opt.tune || {};
  const n = Math.round(P.tEnd * fps) + 1;
  const bal = opt.balance === false ? null : balanceTrack(H, sk, gear, geo, P, fps, tune0);
  for (let i = 0; i < n; i++) {
    const t = i / fps, kind = gear === 'board' ? 'board' : 'ski', tune = bal ? Object.assign({}, tune0, { balance: bal[i][0], balanceSide: bal[i][1] }) : tune0;
    // the gear is laid flat along the feature; for a caught edge the clean pose sets that correction, so the edge shows
    const xf = solveFrame(H, sk, gear, fifty.poseAt(H, sk, gear, P, t, opt.variant || 'clean', tune).pose).xf;
    const ref = opt.variant === 'edge' ? solveFrame(H, sk, gear, fifty.poseAt(H, sk, gear, P, t, 'clean', tune).pose).xf : xf;
    const level = levelling(H.Motion.gear(sk, ref, kind), toWorld(gear));
    frames.push(Object.assign({ t }, place(H, sk, gear, xf, P.xAt(t), P.liftAt(t), P.pitchAt(t),
      { level, z: P.zAt(t), yaw: P.yawAt(t), roll: P.rollAt(t) })));
  }
  return { fps, plan: P, frames, balance: bal };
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

module.exports = { fiftyFifty, airMove, massOffset, balanceTrack, place, solveFrame, levelling, toWorld, qmul, qrot, qaxis };
