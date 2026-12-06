// Surface nets over a distance field, like the body rig's own mesher (vendor/human.js Human.Mesh.mesh), but hole-free.
// The rig's mesher samples only the blocks a coarse test says the surface passes through. Where the clothes' field is steeper than a true
// distance (a cuff pulled into a boot, a seam that changes its offset quickly) that test can miss a block next to one it kept, and every quad
// on their shared face is dropped: a small square hole. Here the surface is followed instead: any block whose face the surface crosses is
// sampled too, until no crossing leads out of the sampled blocks.
function mesh(c, h, opt = {}) {
  const D = opt.dist, GR = opt.grad, pad = opt.pad || 0;
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  c.pc.forEach((q, i) => { const p = c.body.parts[i]; if (p.kind === 'muscle') return; const r = Math.min(q.rad, 0.5); for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], q.cen[a] - r); hi[a] = Math.max(hi[a], q.cen[a] + r); } });
  lo = lo.map(v => v - 2 * h - pad); hi = hi.map(v => v + 2 * h + pad);
  const BS = 4, nx = Math.ceil((hi[0] - lo[0]) / h / BS) * BS, ny = Math.ceil((hi[1] - lo[1]) / h / BS) * BS, nz = Math.ceil((hi[2] - lo[2]) / h / BS) * BS;
  const cx = nx + 1, cy = ny + 1, G = new Float32Array(cx * cy * (nz + 1)).fill(NaN);
  const id = (i, j, k) => (k * cy + j) * cx + i;
  const f = (i, j, k) => { const o = id(i, j, k); let v = G[o]; if (v !== v) v = G[o] = D(c, lo[0] + i * h, lo[1] + j * h, lo[2] + k * h, 0); return v; };
  const bx = nx / BS, by = ny / BS, bz = nz / BS, bid = (i, j, k) => (k * by + j) * bx + i;
  const state = new Uint8Array(bx * by * bz), queue = [], half = Math.sqrt(3) * BS * h / 2;
  const push = (i, j, k) => { if (i < 0 || j < 0 || k < 0 || i >= bx || j >= by || k >= bz) return; const b = bid(i, j, k); if (!state[b]) { state[b] = 1; queue.push(b); } };
  for (let k = 0; k < bz; k++) for (let j = 0; j < by; j++) for (let i = 0; i < bx; i++) {
    const d = D(c, lo[0] + (i + 0.5) * BS * h, lo[1] + (j + 0.5) * BS * h, lo[2] + (k + 0.5) * BS * h, 0);
    if (Math.abs(d) < half * 1.2 + 0.004) push(i, j, k);
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), P = [];
  const cid = (i, j, k) => (k * ny + j) * nx + i;
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  let nblk = 0;
  while (queue.length) {
    const b = queue.pop(), Ii = b % bx, J = ((b / bx) | 0) % by, K = (b / (bx * by)) | 0; nblk++;
    for (let k = K * BS; k < K * BS + BS; k++) for (let j = J * BS; j < J * BS + BS; j++) for (let i = Ii * BS; i < Ii * BS + BS; i++) {
      let neg = 0;
      for (let q = 0; q < 8; q++) { cv[q] = f(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2 & 1)); if (cv[q] < 0) neg++; }
      if (neg === 0 || neg === 8) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (const [a, e] of E) { const va = cv[a], vb = cv[e]; if ((va < 0) === (vb < 0)) continue; const t = va / (va - vb);
        sx += (a & 1) + ((e & 1) - (a & 1)) * t; sy += (a >> 1 & 1) + ((e >> 1 & 1) - (a >> 1 & 1)) * t; sz += (a >> 2 & 1) + ((e >> 2 & 1) - (a >> 2 & 1)) * t; n++; }
      vid[cid(i, j, k)] = P.length / 3;
      P.push(lo[0] + (i + sx / n) * h, lo[1] + (j + sy / n) * h, lo[2] + (k + sz / n) * h);
      // a crossed cell on the block's edge: the surface goes on into the next block, which must be sampled too
      if (i === Ii * BS) push(Ii - 1, J, K); if (i === Ii * BS + BS - 1) push(Ii + 1, J, K);
      if (j === J * BS) push(Ii, J - 1, K); if (j === J * BS + BS - 1) push(Ii, J + 1, K);
      if (k === K * BS) push(Ii, J, K - 1); if (k === K * BS + BS - 1) push(Ii, J, K + 1);
    }
  }
  const T = [];
  const quad = (a, b, c2, d, flip) => { if (a < 0 || b < 0 || c2 < 0 || d < 0) return; if (!flip) T.push(a, c2, b, a, d, c2); else T.push(a, b, c2, a, c2, d); };
  for (let k = 1; k < nz; k++) for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) {
    const o = id(i, j, k), v0 = G[o]; if (v0 !== v0) continue;
    const vx = G[o + 1], vy = G[o + cx], vz = G[o + cx * cy];
    if (vx === vx && (v0 < 0) !== (vx < 0)) quad(vid[cid(i, j - 1, k - 1)], vid[cid(i, j, k - 1)], vid[cid(i, j, k)], vid[cid(i, j - 1, k)], v0 < 0);
    if (vy === vy && (v0 < 0) !== (vy < 0)) quad(vid[cid(i - 1, j, k - 1)], vid[cid(i - 1, j, k)], vid[cid(i, j, k)], vid[cid(i, j, k - 1)], v0 < 0);
    if (vz === vz && (v0 < 0) !== (vz < 0)) quad(vid[cid(i - 1, j - 1, k)], vid[cid(i, j - 1, k)], vid[cid(i, j, k)], vid[cid(i - 1, j, k)], v0 < 0);
  }
  const pos = new Float32Array(P), nv = pos.length / 3;
  for (let v = 0; v < nv; v++) for (let it = 0; it < 2; it++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], d = D(c, x, y, z, 0);
    if (Math.abs(d) < 1e-5) break;
    const g = GR(c, x, y, z, 0), gl = Math.sqrt(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]); if (gl < 1e-3) break;
    const s = Math.max(-h, Math.min(h, d / gl)) / gl;
    pos[v * 3] -= g[0] * s; pos[v * 3 + 1] -= g[1] * s; pos[v * 3 + 2] -= g[2] * s;
  }
  return { pos, idx: new Uint32Array(T), nv, h, blocks: nblk };
}

// Edges used by one triangle only: a closed surface has none, so this counts the holes' edges.
function openEdges(idx) {
  const m = new Map();
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = idx[t + e], b = idx[t + (e + 1) % 3], k = a < b ? a * 4194304 + b : b * 4194304 + a;
    m.set(k, (m.get(k) || 0) + 1);
  }
  let n = 0; for (const v of m.values()) if (v === 1) n++;
  return n;
}

module.exports = { mesh, openEdges };
