// The 50-50, written as key moments and solved by the rig, frame by frame.
//
// World frame (the site's): travel runs along +x, y is up, z is across the feature. The feature runs from x = 0 to
// `length` at height `top`; a snow ramp rises from (ramp_start, 0) to (ramp_end, top). The rig works in its own frame
// (y up, the rider faces +z); each solved frame is turned and carried into the world at the end.
//
// The legs have one owner: the pose sets how deep the rider sinks, the solver puts each boot in its binding (or each
// ski parallel to the other), and grounding puts the gear on the surface last.

const G = 9.81;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const copy = o => JSON.parse(JSON.stringify(o));
const lerp = (a, b, t) => a + (b - a) * t;

// Variants: the clean trick and four common mistakes, each the cue it breaks (see data/tricks/fifty_fifty.yaml).
const VARIANTS = {
  clean: { cue: null },
  lean_back: { cue: 'dont_lean_back' },
  eyes_down: { cue: 'eyes_to_the_end' },
  edge: { cue: 'flat_base' },
  shoulders_open: { cue: 'shoulders_aligned' },
};
// the cue id in the trick's data: the shoulders cue is written separately for each gear
const cueFor = (variant, gear) => { const c = VARIANTS[variant].cue; return c === 'shoulders_aligned' ? `${c}_${gear === 'ski' ? 'ski' : 'board'}` : c; };

// Where and when everything happens, from the feature and the approach speed.
function plan(geo, gear, opt = {}) {
  const v = opt.speed || 3.0, vBox = v * 0.94;
  const x0 = geo.ramp_start - 3.0;
  const rampH = x => (x <= geo.ramp_start ? 0 : x >= geo.ramp_end ? geo.top : geo.top * (x - geo.ramp_start) / (geo.ramp_end - geo.ramp_start));
  const slope = Math.atan2(geo.top, geo.ramp_end - geo.ramp_start);
  const xTake = geo.ramp_end - 0.04, tTake = (xTake - x0) / v;
  const gap = -geo.ramp_end;                                    // open air between the lip and the feature
  const hop = gap > 0.2 ? 0.12 : 0.06, vy1 = Math.sqrt(2 * G * hop), T1 = 2 * vy1 / G;
  const tOn = tTake + T1, xOn = xTake + v * T1;
  const xOff = geo.length - 0.08, tOff = tOn + (xOff - xOn) / vBox;
  const vy2 = 0.9, T2 = (vy2 + Math.sqrt(vy2 * vy2 + 2 * G * geo.top)) / G;
  const tLand = tOff + T2, xLand = xOff + vBox * T2;
  const dropH = geo.top + vy2 * vy2 / (2 * G);
  const board = gear === 'board';
  const landC = clamp(0.08 + 0.55 * Math.pow(dropH, 0.7), 0.15, 0.97);
  const tEnd = tLand + 1.4;
  const xAt = t => (t <= tOn ? x0 + v * t : t <= tOff ? xOn + vBox * (t - tOn) : xOff + vBox * (t - tOff) - 0.25 * Math.max(0, t - tLand) ** 2);
  const liftAt = t => {
    if (t < tTake) return rampH(xAt(t));
    if (t < tOn) { const s = t - tTake; return Math.max(geo.top, rampH(xTake) + vy1 * s - G * s * s / 2 + (geo.top - rampH(xTake)) * (s / T1)); }
    if (t < tOff) return geo.top;
    if (t < tLand) { const s = t - tOff; return Math.max(0, geo.top + vy2 * s - G * s * s / 2); }
    return 0;
  };
  const pitchAt = t => {                                        // the gear's tilt along its travel (on the ramp)
    const x = xAt(t);
    if (t < tTake) return x > geo.ramp_start ? slope * sm((x - geo.ramp_start) / 0.5) : 0;    // the nose climbs onto the ramp over half a board
    if (t < tOn) return slope * (1 - sm((t - tTake) / (T1 * 0.7)));
    if (t < tLand && t > tOff) return -0.12 * sm((t - tOff) / T2) * (1 - sm((t - tOff - T2 * 0.6) / (T2 * 0.4)));   // nose eases down to meet the snow
    return 0;
  };
  const vOn = -vy1 + (geo.top - rampH(xTake)) / T1, vLand = vy2 - G * T2;          // how fast the gear comes down onto the feature and the snow
  return { v, vBox, x0, xTake, tTake, tOn, xOn, xOff, tOff, tLand, xLand, tEnd, T1, T2, landC, hop, vOn, vLand, xAt, liftAt, pitchAt,
    phases: [
      { id: 'approach', start: 0, end: tTake - 0.12 },
      { id: 'takeoff', start: tTake - 0.12, end: tOn },
      { id: 'slide', start: tOn, end: tOff },
      { id: 'exit', start: tOff, end: tEnd },
    ],
    events: { pop: tTake - 0.12, on_feature: tOn, off_feature: tOff, landed: tLand } };
}

// How deep the rider sits, 0 tall .. 1 deepest (as the rig's own moves count it). ride = 0.15.
function crouch(P, t, gear, tune = {}) {
  const board = gear === 'board', ride = tune.ride ?? (board ? 0.06 : 0.15), pre = 0.15 + (board ? -0.55 : -0.4);   // board: rides taller (video: knees about 130 deg)
  const slide = board ? (tune.slide ?? -0.38) : (tune.slide ?? 0.02);                          // on the feature: taller than riding (video average: knees about 140 deg)
  const load1 = 0.32, load2 = 0.36, popT = 0.12, popOff = 0.16;
  if (t < P.tTake - popT - 0.35) return ride + 0.02 * Math.sin(t * 2.4);
  if (t < P.tTake - popT) return lerp(ride, load1, sm((t - (P.tTake - popT - 0.35)) / 0.35));
  if (t < P.tTake) return lerp(load1, pre, sm((t - (P.tTake - popT)) / popT));
  if (t < P.tOn) return lerp(pre, 0.12, sm((t - P.tTake) / P.T1));
  const settle = 0.4, absorb = 0.1;
  if (t < P.tOff - 0.4) return lerp(0.12, slide, sm((t - P.tOn) / (absorb + settle))) + soak(P.vOn, t - P.tOn, 14, board);
  if (t < P.tOff - popOff) return lerp(slide, load2, sm((t - (P.tOff - 0.4)) / (0.4 - popOff)));
  if (t < P.tOff) return lerp(load2, pre, sm((t - (P.tOff - popOff)) / popOff));
  if (t < P.tLand) return lerp(pre, 0.12, sm((t - P.tOff) / (P.T2 * 0.8)));
  return lerp(0.12, ride, sm((t - P.tLand) / 0.9)) + soak(P.vLand, t - P.tLand, 10, board);
}

// A landing, soaked up by the legs. The gear stops dead on the feature or the snow, but the body does not: it keeps falling at the speed it
// came down with and the knees fold under it, then it rises back over a few tenths of a second. (Before, the crouch began at its own pace
// whatever the drop, so the hips stopped in one frame, a jolt of about 6 g on every landing.) One critically damped swing: s seconds after
// touching down, starting at the speed the hips need to keep falling (most of it, but at most 1.6 m/s: the rest is lost in the impact, shared
// between the hips and the boots, so neither changes speed by more than about 50 m/s^2 in a frame, under the quality score's 6 g), peaking about 1/w
// seconds in and never overshooting. K: how far the hips drop per unit of crouch (m), measured on the rig; a ski stance is capped
// shallower, since past mid crouch the rig pitches the trunk forward instead of lowering the hips.
function soak(vy, s, w, board) {
  if (!(s > 0)) return 0;
  const K = board ? 0.2 : 0.17, v0 = Math.min(0.85 * Math.abs(vy), 1.6) / K, cap = board ? 0.8 : 0.4;
  const om = Math.max(w, v0 / (Math.E * cap));
  return v0 * s * Math.exp(-om * s);
}

// The written pose at time t (before the solver), the reach of a grab, and how high the gear rides.
function poseAt(H, sk, gear, P, t, variant = 'clean', tune = {}) {
  const M = H.Motion, s = M.signs(sk), board = gear === 'board';
  const p = board ? copy(M.sbOf(sk).P.ride) : copy(M.SKI);
  const c = crouch(P, t, gear, tune), dc = c - 0.15;
  for (const sd of ['L', 'R']) { const g = p['leg_' + sd];
    g.flex += (board ? 48 : 58) * dc; g.knee += (board ? 52 : 72) * dc; g.ankle -= (board ? 8 : 12) * Math.max(0, dc); g.ankle += 10 * Math.max(0, -dc); }
  p.root.rot[0] += (board ? 6 : 9) * dc; p.spine.flex += 12 * dc;

  // on the feature: arms out and quiet for balance (board), hands forward (ski); eyes on the end of the feature
  const on = sm((t - (P.tTake - 0.3)) / 0.3) * (1 - sm((t - P.tLand) / 0.5));
  if (board) { const bal = { elev: 52, plane: 40, elbow: 35 };
    for (const sd of ['L', 'R']) { const A = p['arm_' + sd]; for (const k in bal) A[k] = lerp(A[k], bal[k], on * 0.8); } }
  const look = (tune.neck ?? (board ? 34 : 0));
  p.spine.twist += tune.twist ?? (board ? -7 : 0);                                       // shoulders closed over the board the whole way
  p.neck.flex += look * on + (tune.approachLook ?? (board ? 20 : 14)) * (1 - on);         // off the feature: eyes a few metres ahead

  // the mistake, faded in over the last of the approach and out on the exit
  const w = sm((t - (P.tTake - 0.8)) / 0.4) * (1 - sm((t - P.tOff - 0.05) / 0.25));
  if (variant === 'lean_back') {
    if (board) {
      // weight on the tail (the back foot, R for a regular rider): back knee folds, front leg straightens, the trunk falls back over the tail
      // (the legs change only on the feature: at a pop the legs are already reaching, and straightening the front one more snaps it)
      const wl = sm((t - P.tOn) / 0.25) * (1 - sm((t - (P.tOff - 0.45)) / 0.25));
      p.root.rot[2] += s.roll * (tune.backRoll ?? 18) * w;
      p.leg_R.knee += (tune.backKnee ?? 28) * wl; p.leg_R.flex += (tune.backFlex ?? 20) * wl;
      p.leg_L.knee -= (tune.frontKnee ?? 18) * wl; p.leg_L.flex -= (tune.frontFlex ?? 12) * wl;
    } else {
      p.root.rot[0] -= 15 * w;
      for (const sd of ['L', 'R']) { const g = p['leg_' + sd]; g.knee -= 14 * w; g.flex -= 10 * w; }
    }
    p.spine.flex -= 6 * w;
  }
  if (variant === 'eyes_down') p.neck.flex += (board ? 42 : 32) * w;
  if (variant === 'edge') { if (board) p.root.rot[0] -= 9 * w; else p.root.rot[2] += 9 * w; }
  if (variant === 'shoulders_open') { p.spine.twist += (board ? -1 : 1) * s.twist * 32 * w; p.neck.yaw += (board ? -1 : 1) * s.neck * 10 * w; }
  return { pose: p, c };
}

module.exports = { VARIANTS, cueFor, plan, crouch, poseAt };
