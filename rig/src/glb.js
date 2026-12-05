// A small glTF 2.0 binary (GLB) writer for one skinned figure, its gear anchors and its animation clips.
const { qmul } = require('./solve');

const qconj = q => [-q[0], -q[1], -q[2], q[3]];
const qrot = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
const qnorm = q => { const l = Math.hypot(...q) || 1; return q.map(v => v / l); };

// rotation whose columns are the given orthonormal axes (x, y, z)
function quatFromAxes(X, Y, Z) {
  const m = [[X[0], Y[0], Z[0]], [X[1], Y[1], Z[1]], [X[2], Y[2], Z[2]]], tr = m[0][0] + m[1][1] + m[2][2];
  let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, 0.25 * s]; }
  else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) { const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2; q = [0.25 * s, (m[0][1] + m[1][0]) / s, (m[0][2] + m[2][0]) / s, (m[2][1] - m[1][2]) / s]; }
  else if (m[1][1] > m[2][2]) { const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2; q = [(m[0][1] + m[1][0]) / s, 0.25 * s, (m[1][2] + m[2][1]) / s, (m[0][2] - m[2][0]) / s]; }
  else { const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2; q = [(m[0][2] + m[2][0]) / s, (m[1][2] + m[2][1]) / s, 0.25 * s, (m[1][0] - m[0][1]) / s]; }
  return qnorm(q);
}

// local transform of each bone from world rotations R and joint positions P
const parents = sk => sk.bones.map(b => (b.parent == null ? -1 : typeof b.parent === 'number' ? b.parent : sk.idx[b.parent]));

function locals(sk, R, P) {
  const par = parents(sk);
  return sk.bones.map((b, i) => {
    const pi = par[i];
    if (pi < 0) return { r: R[i], t: P[i] };
    const ic = qconj(R[pi]);
    return { r: qnorm(qmul(ic, R[i])), t: qrot(ic, [P[i][0] - P[pi][0], P[i][1] - P[pi][1], P[i][2] - P[pi][2]]) };
  });
}

class Bin {
  constructor() { this.parts = []; this.len = 0; this.views = []; this.accessors = []; }
  add(typed, target) {
    const pad = (4 - (this.len % 4)) % 4; if (pad) { this.parts.push(Buffer.alloc(pad)); this.len += pad; }
    const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    this.views.push(Object.assign({ buffer: 0, byteOffset: this.len, byteLength: buf.length }, target ? { target } : {}));
    this.parts.push(buf); this.len += buf.length; return this.views.length - 1;
  }
  accessor(typed, type, componentType, opt = {}) {
    const view = this.add(typed, opt.target), n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[type];
    const a = { bufferView: view, componentType, count: typed.length / n, type };
    if (opt.normalized) a.normalized = true;
    if (opt.minmax) { const mn = Array(n).fill(Infinity), mx = Array(n).fill(-Infinity);
      for (let i = 0; i < typed.length; i++) { const k = i % n; const v = opt.normalized ? typed[i] / (componentType === 5122 ? 32767 : 1) : typed[i]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
      a.min = mn; a.max = mx; }
    this.accessors.push(a); return this.accessors.length - 1;
  }
}

// figure: { sk, bind (xf), mesh {nv, pos, idx}, nrm, col (linear rgb floats), W {bi, bw} }
// clips: [{ name, fps, frames: [{ t, R, P, gear: [box], poles: [box] }], extras }]
function writeGLB(figure, clips, extras = {}) {
  const { sk, bind, mesh, nrm, col, W } = figure, nb = sk.bones.length, bin = new Bin();
  const nv = mesh.nv;
  // vertices
  const pos = new Float32Array(mesh.pos), nr = new Float32Array(nrm);
  const c8 = new Uint8Array(nv * 4), j8 = new Uint8Array(nv * 4), w8 = new Uint8Array(nv * 4);
  for (let v = 0; v < nv; v++) {
    for (let k = 0; k < 3; k++) c8[v * 4 + k] = Math.round(Math.max(0, Math.min(1, col[v * 3 + k])) * 255);
    c8[v * 4 + 3] = 255;
    let sum = 0, best = 0; const ws = [];
    for (let k = 0; k < 4; k++) { j8[v * 4 + k] = W.bi[v * 4 + k]; ws[k] = Math.round(W.bw[v * 4 + k] * 255); sum += ws[k]; if (ws[k] > ws[best]) best = k; }
    ws[best] += 255 - sum; for (let k = 0; k < 4; k++) w8[v * 4 + k] = ws[k];
  }
  const aPos = bin.accessor(pos, 'VEC3', 5126, { target: 34962, minmax: true });
  const aNrm = bin.accessor(nr, 'VEC3', 5126, { target: 34962 });
  const aCol = bin.accessor(c8, 'VEC4', 5121, { target: 34962, normalized: true });
  const aJ = bin.accessor(j8, 'VEC4', 5121, { target: 34962 });
  const aW = bin.accessor(w8, 'VEC4', 5121, { target: 34962, normalized: true });
  const idx = nv > 65535 ? new Uint32Array(mesh.idx) : new Uint16Array(mesh.idx);
  const aIdx = bin.accessor(idx, 'SCALAR', nv > 65535 ? 5125 : 5123, { target: 34963 });

  // skeleton nodes (bind pose) and inverse bind matrices
  const L0 = locals(sk, bind.R, bind.P);
  const nodes = sk.bones.map((b, i) => ({ name: b.name, rotation: L0[i].r, translation: L0[i].t }));
  const par = parents(sk);
  sk.bones.forEach((b, i) => { const ch = par.map((p, k) => (p === i ? k : -1)).filter(k => k >= 0); if (ch.length) nodes[i].children = ch; });
  const ibm = new Float32Array(nb * 16);
  for (let i = 0; i < nb; i++) {
    const r = qconj(bind.R[i]), t = qrot(r, bind.P[i]).map(v => -v);
    const X = qrot(r, [1, 0, 0]), Y = qrot(r, [0, 1, 0]), Z = qrot(r, [0, 0, 1]);
    ibm.set([X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, t[0], t[1], t[2], 1], i * 16);
  }
  const aIbm = bin.accessor(ibm, 'MAT4', 5126);
  const rootBones = par.map((p, i) => (p < 0 ? i : -1)).filter(i => i >= 0);

  // gear anchors: the gear of the first clip says how many
  const g0 = clips[0].frames[0], gearNames = g0.gear.length === 1 ? ['board'] : ['ski_L', 'ski_R'], poleNames = g0.poles.length ? ['pole_L', 'pole_R'] : [];
  const anchorStart = nodes.length;
  for (const n of [...gearNames, ...poleNames]) nodes.push({ name: n });
  const meshNode = nodes.length; nodes.push({ name: 'body', mesh: 0, skin: 0 });
  const boxTRS = g => ({ t: g.c, r: quatFromAxes(g.side, g.n, g.ax) });

  // animations
  const animations = [];
  for (const clip of clips) {
    const times = new Float32Array(clip.frames.map(f => f.t));
    const aT = bin.accessor(times, 'SCALAR', 5126, { minmax: true });
    const channels = [], samplers = [];
    const Ls = clip.frames.map(f => locals(sk, f.R, f.P));
    const track = (node, path, data, type, comp, opt) => { const a = bin.accessor(data, type, comp, opt); samplers.push({ input: aT, output: a, interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node, path } }); };
    for (let i = 0; i < nb; i++) {
      // rotations, kept continuous (no sign flips) and stored as normalized shorts; constant ones are left to the rest pose
      const q = Ls.map(L => L[i].r.slice());
      for (let k = 1; k < q.length; k++) if (q[k][0] * q[k - 1][0] + q[k][1] * q[k - 1][1] + q[k][2] * q[k - 1][2] + q[k][3] * q[k - 1][3] < 0) q[k] = q[k].map(v => -v);
      const r0 = L0[i].r, moved = q.some(r => Math.abs(r[0] * r0[0] + r[1] * r0[1] + r[2] * r0[2] + r[3] * r0[3]) < 0.99999);
      if (moved) track(i, 'rotation', Int16Array.from(q.flat().map(v => Math.round(v * 32767))), 'VEC4', 5122, { normalized: true });
      const t0 = L0[i].t, tm = Ls.some(L => Math.hypot(L[i].t[0] - t0[0], L[i].t[1] - t0[1], L[i].t[2] - t0[2]) > 5e-4);
      if (tm) track(i, 'translation', new Float32Array(Ls.flatMap(L => L[i].t)), 'VEC3', 5126);
    }
    [...gearNames, ...poleNames].forEach((n, k) => {
      const boxes = clip.frames.map(f => (k < gearNames.length ? f.gear[k] : f.poles[k - gearNames.length]));
      const trs = boxes.map(boxTRS);
      for (let j = 1; j < trs.length; j++) { const a = trs[j].r, b = trs[j - 1].r; if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0) trs[j].r = a.map(v => -v); }
      track(anchorStart + k, 'translation', new Float32Array(trs.flatMap(x => x.t)), 'VEC3', 5126);
      track(anchorStart + k, 'rotation', new Float32Array(trs.flatMap(x => x.r)), 'VEC4', 5126);
      nodes[anchorStart + k].extras = { length: boxes[0].L, width: boxes[0].W };
    });
    animations.push({ name: clip.name, channels, samplers, extras: clip.extras || {} });
  }
  // the anchors' rest place: the first clip's first frame
  [...gearNames, ...poleNames].forEach((n, k) => { const b = k < gearNames.length ? g0.gear[k] : g0.poles[k - gearNames.length], x = boxTRS(b); nodes[anchorStart + k].translation = x.t; nodes[anchorStart + k].rotation = x.r; });

  const gltf = {
    asset: { version: '2.0', generator: 'tp101 rig' },
    scene: 0,
    scenes: [{ nodes: [...rootBones, ...Array.from({ length: gearNames.length + poleNames.length }, (_, k) => anchorStart + k), meshNode], extras }],
    nodes,
    meshes: [{ name: 'body', primitives: [{ attributes: { POSITION: aPos, NORMAL: aNrm, COLOR_0: aCol, JOINTS_0: aJ, WEIGHTS_0: aW }, indices: aIdx, material: 0 }] }],
    materials: [{ name: 'cloth', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.62 } }],
    skins: [{ inverseBindMatrices: aIbm, joints: sk.bones.map((b, i) => i), skeleton: rootBones[0] }],
    animations,
    accessors: bin.accessors,
    bufferViews: bin.views,
    buffers: [{ byteLength: bin.len }],
  };
  const json = Buffer.from(JSON.stringify(gltf)); const jpad = Buffer.alloc((4 - (json.length % 4)) % 4, 0x20);
  const body = Buffer.concat(bin.parts); const bpad = Buffer.alloc((4 - (body.length % 4)) % 4);
  const total = 12 + 8 + json.length + jpad.length + 8 + body.length + bpad.length;
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(total, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(json.length + jpad.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(body.length + bpad.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, json, jpad, bh, body, bpad]);
}

module.exports = { writeGLB, locals, quatFromAxes };
