// Rig frames -> the site's motion format (tp101-motion/1): one local rotation per SMPL body joint and the root position,
// so the metrics, the quality scores and the clip coach read rig motion exactly as they read motion recovered from video.
//
// The rig's world rotations are measured from a T-pose that faces +z, the same rest pose as SMPL's, so each SMPL joint
// takes the rotation of the rig bone it maps to. Where the two skeletons' bones point a little differently (other
// proportions, a joint the rig splits in two), a small swing turns the SMPL bone onto the rig's, keeping the twist.
// The root is then shifted so the ankles sit where the rig's are and the boot soles rest on the gear.
const { qmul } = require('./solve');

const qconj = q => [-q[0], -q[1], -q[2], q[3]];
const qnorm = q => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return q.map(v => v / l); };
const qrot = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// shortest rotation taking unit vector a onto unit vector b
function swing(a, b) {
  const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (d < -0.999999) return [1, 0, 0, 0];
  return qnorm([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0], 1 + d]);
}

// SMPL joint -> rig bone, and the SMPL child whose direction the swing matches (none: take the rig bone's rotation as is)
const MAP = {
  pelvis: ['pelvis'], spine1: ['lumbar_hi', 'spine2'], spine2: ['thorax_lo', 'spine3'], spine3: ['thorax_hi', 'neck'],
  neck: ['neck_lo', 'head'], head: ['head'],
};
for (const [s, r] of [['left', 'L'], ['right', 'R']]) Object.assign(MAP, {
  [`${s}_hip`]: [`thigh_${r}`, `${s}_knee`], [`${s}_knee`]: [`shin_${r}`, `${s}_ankle`], [`${s}_ankle`]: [`talus_${r}`, `${s}_foot`],
  [`${s}_foot`]: [`toe_hallux_${r}`],
  [`${s}_collar`]: [`clavicle_${r}`, `${s}_shoulder`], [`${s}_shoulder`]: [`upperarm_${r}`, `${s}_elbow`],
  [`${s}_elbow`]: [`forearm_${r}`, `${s}_wrist`], [`${s}_wrist`]: [`hand_${r}`],
});

const SOLE_BELOW_FOOT = 0.025, SOLE_BELOW_ANKLE = 0.085; // as in tp101/motion.py
const GEAR_THICKNESS = 0.03;                             // as in tp101/standin.py: base to boot sole

function skeletonSpec(spec) {
  const names = spec.joints.map(j => j.name), index = Object.fromEntries(names.map((n, i) => [n, i]));
  return { names, parents: spec.joints.map(j => (j.parent == null ? -1 : index[j.parent])), offsets: spec.joints.map(j => j.offset), index };
}

// global positions of the SMPL joints from world rotations W and the root position
function fk(S, W, root) {
  const pos = [];
  S.names.forEach((n, j) => { const p = S.parents[j]; pos.push(p < 0 ? root.slice() : (a => [pos[p][0] + a[0], pos[p][1] + a[1], pos[p][2] + a[2]])(qrot(W[p], S.offsets[j]))); });
  return pos;
}

// lowest corner of the gear (its base) in a solved frame
function gearBase(f) {
  let lo = Infinity;
  for (const g of f.gear) for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) for (const c of [-0.5, 0.5])
    lo = Math.min(lo, g.c[1] + g.ax[1] * g.L * a + g.side[1] * g.W * b + g.n[1] * (g.T || 0.014) * c);
  return lo;
}

// One solved frame -> { root, quats } for the SMPL skeleton S.
function retargetFrame(sk, S, f) {
  const I = sk.idx, W = [];
  for (const n of S.names) {
    const [bone, child] = MAP[n], Rr = f.R[I[bone]];
    if (!child) { W.push(qnorm(Rr)); continue; }
    const restDir = unit(S.offsets[S.index[child]]), cur = unit(sub(f.P[I[MAP[child][0]]], f.P[I[bone]]));
    W.push(qnorm(qmul(swing(unit(qrot(Rr, restDir)), cur), Rr)));
  }
  // root: ankles midway between the rig's ankles across and along the feature, soles on the gear
  const p0 = fk(S, W, [0, 0, 0]), la = S.index.left_ankle, ra = S.index.right_ankle;
  const rigMid = [0, 2].map(k => (f.P[I.talus_L][k] + f.P[I.talus_R][k]) / 2), smplMid = [0, 2].map(k => (p0[la][k] + p0[ra][k]) / 2);
  const sole = Math.min(p0[S.index.left_foot][1] - SOLE_BELOW_FOOT, p0[S.index.right_foot][1] - SOLE_BELOW_FOOT,
    p0[la][1] - SOLE_BELOW_ANKLE, p0[ra][1] - SOLE_BELOW_ANKLE);
  const root = [rigMid[0] - smplMid[0], gearBase(f) + GEAR_THICKNESS - sole, rigMid[1] - smplMid[1]];
  const quats = W.map((q, j) => { const p = S.parents[j]; const l = qnorm(p < 0 ? q : qmul(qconj(W[p]), q)); return l[3] < 0 ? l.map(v => -v) : l; });
  return { root, quats };
}

// keep each joint's quaternion on the same side as the previous frame's, so interpolation never goes the long way
function continuous(frames) {
  for (let i = 1; i < frames.length; i++) frames[i].quats = frames[i].quats.map((q, j) => {
    const p = frames[i - 1].quats[j]; return p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3] < 0 ? q.map(v => -v) : q; });
  return frames;
}

const r4 = v => Math.round(v * 1e4) / 1e4;

// A solved clip -> a tp101-motion/1 object. meta: trick, gear ('ski' | 'snowboard'), feature, variant, cue, ...
function toMotion(sk, skelSpec, clip, meta) {
  const S = skeletonSpec(skelSpec), frames = continuous(clip.frames.map(f => retargetFrame(sk, S, f)));
  return {
    format: 'tp101-motion/1', fps: clip.fps, joints: S.names,
    phases: clip.phases.map(p => ({ id: p.id, start: r4(p.start), end: r4(p.end) })),
    meta,
    root_pos: frames.map(f => f.root.map(r4)),
    quats: frames.map(f => f.quats.flat().map(r4)),
  };
}

module.exports = { toMotion, retargetFrame, skeletonSpec, fk, MAP };
