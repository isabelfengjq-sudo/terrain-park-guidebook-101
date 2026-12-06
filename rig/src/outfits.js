// Retro outfits as a distance field over the rig's body: a variant of the rig's ski clothes with a look spec.
// look.cut   { onepiece, baggy (0..1), skirt }
// look.head  { kind: 'helmet' | 'hair' | 'beanie', headband, longHair, spiky }
// look.eyes  { kind: 'goggles' | 'shades' }
// look.parts { sleeveFull, band, yoke, piping, belt, pantStripe, kneePanel }
module.exports = function install(Human) {
  const B = Human.Body, smooth = Human.smooth;
  const MAT = ['skin', 'jacket', 'sleeve', 'band', 'pants', 'glove', 'boot', 'hat', 'goggle', 'lens', 'belt', 'pipe', 'yoke', 'panel', 'headband', 'cuff', 'hair'];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(a[0], a[1], a[2]);
  const rbox = (p, c, h, r) => { const q = [Math.abs(p[0] - c[0]) - h[0] + r, Math.abs(p[1] - c[1]) - h[1] + r, Math.abs(p[2] - c[2]) - h[2] + r];
    return len([Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)]) + Math.min(Math.max(q[0], q[1], q[2]), 0) - r; };
  const ell = (p, c, r) => { const ex = (p[0] - c[0]) / r[0], ey = (p[1] - c[1]) / r[1], ez = (p[2] - c[2]) / r[2], k0 = Math.hypot(ex, ey, ez), k1 = Math.hypot(ex / r[0], ey / r[1], ez / r[2]); return k1 < 1e-9 ? -Math.min(...r) : k0 * (k0 - 1) / k1; };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);

  function prepare(body, sk, xf, cB, look) {
    const I = sk.idx, J = n => Human.Skeleton.apply(xf, sk, I[n], sk.bones[I[n]].J);
    const c = { cB, out: {}, J: {}, pc: cB.pc, body: cB.body, look };
    for (const n of ['pelvis', 'thigh_L', 'thigh_R', 'shin_L', 'shin_R', 'talus_L', 'talus_R', 'upperarm_L', 'upperarm_R', 'forearm_L', 'forearm_R', 'hand_L', 'hand_R', 'neck_hi', 'head', 'eye_L', 'eye_R'])
      c.J[n] = J(n);
    c.hip = (c.J.thigh_L[1] + c.J.thigh_R[1]) / 2; c.hem = c.hip - 0.12;
    const far = (dir, y) => { let lo = 0, hi = 0.4; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2, q = [c.J.pelvis[0] + dir[0] * m, y, c.J.pelvis[2] + dir[1] * m]; if (B.dist(cB, q[0], q[1], q[2], 0) < 0) lo = m; else hi = m; } return lo; };
    const ys = [c.hip - 0.02, c.hip - 0.06, c.hip - 0.10];
    c.sk = { x: Math.max(...ys.map(y => far([1, 0], y))), zf: Math.max(...ys.map(y => far([0, 1], y))), zb: Math.max(...ys.map(y => far([0, -1], y))), cx: c.J.pelvis[0], cz: c.J.pelvis[2] };
    const e = c.J.eye_L, hd = c.J.head; c.eyeY = e[1]; c.eyeZ = e[2];
    c.hc = [0, e[1] + 0.018, (hd[2] + e[2]) / 2 - 0.012];
    c.chestY = (c.J.neck_hi[1] + c.hip) / 2 + 0.11;
    c.waistY = c.hip + 0.085;
    c.bootTop = look.gear === 'board' ? 0.24 : 0.28;
    return c;
  }
  function armAt(c, p, sd) { const a = c.J['upperarm_' + sd], w = c.J['hand_' + sd], ax = sub(w, a), L = len(ax), t = dot(sub(p, a), ax) / (L * L); return { t, s: (t - 1) * L, el: dot(sub(p, c.J['forearm_' + sd]), ax) / L, L }; }
  // where p sits round a leg: the axis from the hip joint to the ankle at p's height, and how far round to the outside p is (1 straight out, -1 inside)
  function legAt(c, p, sd) {
    const a = c.J['thigh_' + sd], k = c.J['shin_' + sd], b = c.J['talus_' + sd];
    const seg = p[1] > k[1] ? [a, k] : [k, b], t = Math.max(0, Math.min(1, (p[1] - seg[0][1]) / (seg[1][1] - seg[0][1] || 1e-6)));
    const ax = [seg[0][0] + (seg[1][0] - seg[0][0]) * t, p[1], seg[0][2] + (seg[1][2] - seg[0][2]) * t];
    const dx = p[0] - ax[0], dz = p[2] - ax[2], r = Math.hypot(dx, dz) || 1e-6, out = Math.sign(a[0] - c.J.pelvis[0]) || (sd === 'L' ? 1 : -1);
    return { outward: dx * out / r, front: dz / r, knee: k[1] };
  }
  function region(c, p, g) {
    const L = c.look, cut = L.cut || {}, P = L.parts || {}, bag = cut.baggy || 0, y = p[1];
    if (g === 1) { const up = cut.collarUp || 0, k = smooth(c.J.neck_hi[1] - 0.005 + up, c.J.neck_hi[1] + 0.012 + up, y); return { off: (0.028 + 0.01 * bag + 0.2 * up) * (1 - k), mat: k > 0.5 ? 'skin' : (P.collar || 'jacket') }; }
    if (g === 2 || g === 3) {
      const sd = g === 2 ? 'L' : 'R', A = armAt(c, p, sd);
      const fold = (0.0022 + 0.004 * bag) * Math.sin(A.el / 0.024 * 2 * Math.PI + 3 * p[1]) * smooth(-0.06, -0.025, A.el) * (1 - smooth(0.0, 0.035, A.el));
      const sleeve = (0.030 + 0.02 * bag) + ((0.025 + 0.018 * bag) - (0.030 + 0.02 * bag)) * smooth(0, 0.35, A.t) + fold, gaunt = 0.032 + 0.006 * bag, hand = 0.010;
      const gw = smooth(-0.052, -0.044, A.s), hw = smooth(0.022, 0.032, A.s);
      const off = sleeve + (gaunt - sleeve) * gw + (hand - gaunt) * hw;
      const sh = A.t * A.L;
      let mat = gw > 0.5 ? 'glove' : P.sleeveFull ? 'sleeve' : A.el > 0.045 ? 'sleeve' : (P.band && Math.abs(sh - 0.16) < 0.0125) ? 'band' : 'jacket';
      if (mat !== 'glove' && P.cuff && A.s > -0.09 && A.s < -0.052) mat = 'band';
      return { off, mat };
    }
    // (a one-piece has no hem: the suit runs from the trunk's fullness into the legs' over a hand's width, not in a step)
    const jw = cut.onepiece ? smooth(c.hem - 0.05, c.hem + 0.12, y) : smooth(c.hem - 0.006, c.hem + 0.006, y), back = p[2] < c.J.pelvis[2] - 0.06 ? 0.004 * smooth(c.hem, c.hem + 0.25, y) : 0;
    let pants = 0.022 + 0.026 * bag, mat = jw > 0.5 ? 'jacket' : 'pants';
    if (g === 4 || g === 5) {
      const sd = g === 4 ? 'L' : 'R', k = c.J['shin_' + sd];
      pants += (0.005 + 0.01 * bag) * Math.exp(-(((y - k[1]) / 0.07) ** 2)) + (p[2] < k[2] ? (0.0012 + 0.004 * bag) * Math.sin((y - k[1]) / 0.026 * 2 * Math.PI) * Math.exp(-(((y - k[1] + 0.01) / 0.04) ** 2)) : 0);
      // belled over the boot's cuff, then inside the boot it is the boot (heights from the boot's top: a soft board boot is 4 cm lower than a ski boot)
      const cuff = c.bootTop - 0.28;
      pants += (0.008 + 0.02 * bag) * smooth(0.385 + cuff, 0.33 + cuff, y) * smooth(0.27 + cuff, 0.30 + cuff, y) - (0.04 + 0.03 * bag) * smooth(0.28 + cuff, 0.24 + cuff, y);
      // thin on the inner thigh: two inflated legs must not fuse at the crotch, or a split stretches a web between them (faded in above the
      // knee: a sudden change of thickness tears the surface)
      { const lg0 = legAt(c, p, sd), up = smooth(lg0.knee + 0.03, lg0.knee + 0.12, y); pants *= 1 - up * 0.7 * (1 - smooth(-0.75, -0.05, lg0.outward)); }
      if (jw <= 0.5) { const lg = legAt(c, p, sd);
        if (P.pantStripe && lg.outward > 0.93) mat = 'pipe';
        else if (P.kneePanel && lg.outward > -0.2 && lg.front > -0.3 && y > lg.knee - 0.07 && y < lg.knee + 0.2) mat = 'panel';
        else if (P.thighPanel && lg.front > 0.2 && y > lg.knee + 0.08 && y < c.hip - 0.02) mat = 'panel'; }
    }
    if (jw > 0.5) {
      const front = p[2] > c.J.pelvis[2];
      if (P.belt && Math.abs(y - c.waistY) < 0.024) mat = 'belt';
      else if (P.yoke && y > c.chestY) mat = 'yoke';
      else if (P.piping && ((front && Math.abs(p[0] - 0.012) < 0.005 && y > c.waistY + 0.03) || Math.abs(y - c.chestY) < 0.006)) mat = 'pipe';
      else if (P.sidePanel && Math.abs(p[0] - c.J.pelvis[0]) > c.sk.x * 0.82 && y > c.waistY && y < c.chestY) mat = 'panel';
    }
    const jacketOff = 0.031 + 0.03 * bag;
    return { off: pants + (jacketOff + back - pants) * jw, mat };
  }
  // how far the cloth stands off the skin, blended over the body parts near the point (trunk, neck, arms, legs): each part cuts its cloth its
  // own way, and taking only the nearest part's cut makes a step where the nearest part changes, which the mesh shows as a tear or a hole
  function blended(c, p, o) {
    const gd = o.gd, r0 = region(c, p, o.g); if (!gd) return r0;
    let m = 1e9; for (let g = 0; g < 6; g++) if (gd[g] < m) m = gd[g];
    let sw = 0, off = 0;
    for (let g = 0; g < 6; g++) { const e = (gd[g] - m) / 0.03; if (!(e < 1)) continue; const w = (1 - e) * (1 - e); sw += w; off += w * (g === o.g ? r0.off : region(c, p, g).off); }
    return { off: off / sw, mat: r0.mat };
  }
  function skirt(c, p) {
    const k = c.sk, bag = (c.look.cut || {}).baggy || 0, w = 0.03 + 0.03 * bag, dx = (p[0] - k.cx) / (k.x + w), dz = (p[2] - k.cz) / ((p[2] > k.cz ? k.zf : k.zb) + w), n = 3, r = Math.pow(Math.pow(Math.abs(dx), n) + Math.pow(Math.abs(dz), n), 1 / n);
    return smax(Math.max((r - 1) * (k.x + w), p[1] - c.hip - 0.02), c.hem - 0.04 * bag - p[1], 0.012);      // (the hem's edge rounded, not a cut)
  }
  function boot(c, p, sd) {
    const t = c.J['talus_' + sd], ax = t[0], az = t[2] + 0.006 + 0.05 * Math.max(0, p[1] - 0.08), soft = c.look.gear === 'board';
    const dx = (p[0] - ax) / (soft ? 0.058 : 0.062), dz = (p[2] - az) / (p[2] > az ? 0.08 : 0.068), rr = Math.hypot(dx, dz), rad = (rr - 1) * 0.065;
    const top = (soft ? 0.24 : 0.28) + 0.02 * Math.max(0, Math.min(1, (p[2] - az) / 0.08));
    const shaft = smax(Math.max(rad, 0.03 - p[1]), p[1] - top, 0.008);
    const z0 = t[2] + 0.05, hw = 0.056 - 0.016 * smooth(z0 + 0.06, z0 + 0.17, p[2]), q = [ax + (p[0] - ax) * 0.056 / hw, p[1], p[2]];
    const shell = rbox(q, [ax, 0.06, z0], [0.056, 0.06 - 0.012 * smooth(z0 + 0.08, z0 + 0.17, p[2]), soft ? 0.15 : 0.16], soft ? 0.04 : 0.028);
    const sole = rbox(p, [ax, 0.012, z0], [0.05, 0.012, soft ? 0.158 : 0.168], 0.008);
    return Math.max(smin(smin(shaft, shell, 0.04), sole, 0.01), -0.002 - p[1]);
  }
  // the head: a helmet, hair (with a headband) or a beanie, and what hangs below it
  function head(c, p) {
    const H = c.look.head || { kind: 'helmet' };
    if (H.kind === 'helmet') { const h = ell(p, c.hc, [0.103, 0.115, 0.123]), cut = c.eyeY + 0.03 + (c.J.head[1] - 0.012 - c.eyeY - 0.03) * smooth(0.06, -0.02, p[2] - c.hc[2]); return { d: smax(h, cut - p[1], 0.008), m: 'hat' }; }
    let best = { d: 1e9, m: 'hair' };
    const take = (d, m, k) => { if (d < best.d) best = { d: smin(best.d, d, k), m }; else best.d = smin(best.d, d, k); };
    if (H.kind === 'hair') {
      let h = ell(p, [c.hc[0], c.hc[1] + 0.008, c.hc[2] - 0.008], [0.098, 0.114, 0.12]);
      const front = c.eyeY + 0.045, nape = c.J.head[1] - (H.longHair ? 0.05 : 0.02), cut = front + (nape - front) * smooth(0.05, -0.03, p[2] - c.hc[2]);
      if (H.spiky) h -= 0.012 * Math.max(0, Math.sin(p[0] * 95) * Math.sin(p[2] * 95 + 1.3)) * smooth(c.hc[1] + 0.02, c.hc[1] + 0.09, p[1]);
      if (H.volume) h -= H.volume * smooth(c.eyeY, c.hc[1] + 0.06, p[1]);
      take(smax(h, cut - p[1], 0.01), 'hair', 0.005);
      if (H.headband) { const bb = ell(p, [c.hc[0], c.hc[1] + 0.004, c.hc[2] - 0.002], [0.104, 0.118, 0.126]), by = c.eyeY + 0.062 - 0.03 * smooth(0.04, -0.06, p[2] - c.hc[2]); take(smax(bb, Math.abs(p[1] - by) - 0.014, 0.003), 'headband', 0.002); }
    } else if (H.kind === 'beanie') {
      const cen = [c.hc[0], c.hc[1] + 0.022, c.hc[2] - 0.006];
      const h = ell(p, cen, [0.101, 0.128, 0.12]), cut = c.eyeY + 0.042 + (c.J.head[1] - 0.005 - c.eyeY - 0.042) * smooth(0.05, -0.04, p[2] - c.hc[2]);
      const shell = smax(h, cut - p[1], 0.006);
      const cuff = smax(ell(p, cen, [0.106, 0.133, 0.125]), Math.max(cut - p[1], p[1] - cut - 0.032), 0.004);
      take(shell, 'hat', 0.003); take(cuff, H.cuff ? 'cuff' : 'hat', 0.003);
      if (H.pom) take(ell(p, [cen[0], cen[1] + 0.13, cen[2] - 0.01], [0.032, 0.03, 0.032]), 'cuff', 0.01);
    }
    if (H.longHair) {
      const hb = ell(p, [c.hc[0], c.J.neck_hi[1] + 0.0, c.hc[2] - 0.06], [0.1, 0.15, 0.055]);
      take(smax(hb, Math.max(p[2] - (c.hc[2] - 0.01), c.J.neck_hi[1] - 0.13 - p[1]), 0.01), 'hair', 0.012);
      const side = ell(p, [c.hc[0], c.eyeY - 0.03, c.hc[2] - 0.035], [0.1, 0.07, 0.06]);
      take(smax(side, Math.max(p[2] - (c.hc[2] + 0.0), c.eyeY - 0.1 - p[1]), 0.01), 'hair', 0.01);
    }
    return best;
  }
  function eyes(c, p) {
    const E = c.look.eyes || { kind: 'goggles' }, gy = c.eyeY + 0.003;
    if (E.kind === 'shades') {
      const e = ell(p, c.hc, [0.094, 0.106, 0.116]);
      const d = smax(smax(e, Math.abs(p[1] - gy + 0.004) - 0.019, 0.004), c.hc[2] + 0.085 - p[2], 0.01);
      return { d, m: Math.abs(p[0]) > 0.009 && p[2] > c.hc[2] + 0.09 ? 'lens' : 'goggle' };
    }
    const big = E.big ? 0.006 : 0, e = ell(p, c.hc, [0.096 + big * 0.5, 0.108, 0.118 + big]);
    const d = smax(smax(e, Math.abs(p[1] - gy) - (0.027 + big), 0.006), c.hc[2] + 0.025 - p[2], 0.01);
    return { d, m: (p[2] > c.hc[2] + 0.07 && Math.abs(p[1] - gy) < 0.021 + big) ? 'lens' : 'goggle' };
  }
  function dist(c, x, y, z, mask, out) {
    const p = [x, y, z], o = c.out, d0 = B.dist(c.cB, x, y, z, mask, o);
    if (d0 > 0.2 && !out) return d0 - 0.07;
    const r = blended(c, p, o), db = d0 - r.off;
    let d = db, m = r.mat;
    const cut = c.look.cut || {};
    // each leg's cloth stops short of the middle below the crotch, so the two legs never fuse (a fused pair stretches into a web when they part)
    // (cut on both sides of the midline whichever part is nearest, and faded in from the crotch down: cut only where a leg was nearest, the
    // field stepped where the nearest part changed, and the mesh tore there)
    if (y < c.hip - 0.02) { const w = -0.03 + 0.037 * smooth(c.hip - 0.03, c.hip - 0.08, y); d = smax(d, w - Math.abs(x - c.J.pelvis[0]), 0.004); }
    // the jacket's skirt over hips and seat, joined softly to the jacket above the hem and only just rounded into the pants below it (the joint's softness
    // eased over 2 cm: switched at the hem, the field stepped there and the hem's edge came out ragged)
    if (!cut.onepiece) { const sk = skirt(c, p), k = 0.008 + 0.032 * smooth(c.hem - 0.01, c.hem + 0.01, y), j = smin(d, sk, k);
      if (j < d - 1e-7) m = r.mat === 'pants' || r.mat === 'pipe' ? 'jacket' : r.mat; d = j; }
    for (const sd of ['L', 'R']) { const b = boot(c, p, sd); if (b < d) m = 'boot'; d = smin(d, b, 0.006); }
    const hd = head(c, p); if (hd.d < d) m = hd.m; d = smin(d, hd.d, 0.006);
    const gg = eyes(c, p); if (gg.d < d) m = gg.m; d = smin(d, gg.d, 0.004);
    if (out) { out.mat = m; out.g = o.g; out.part = o.part; }
    return d;
  }
  function grad(c, x, y, z, mask, h = 0.0015) {
    const a = dist(c, x + h, y - h, z - h, mask), b = dist(c, x - h, y - h, z + h, mask), d = dist(c, x - h, y + h, z - h, mask), e = dist(c, x + h, y + h, z + h, mask);
    return [a - b - d + e, -a - b + d + e, -a + b - d + e].map(v => v / (4 * h));
  }
  function materials(c, mesh) {
    const nv = mesh.nv, mat = new Uint8Array(nv), o = {};
    for (let v = 0; v < nv; v++) { dist(c, mesh.pos[v * 3], mesh.pos[v * 3 + 1], mesh.pos[v * 3 + 2], 0, o); mat[v] = MAT.indexOf(o.mat); }
    return mat;
  }
  function stiffBoots(sk, W, mat) {
    const I = sk.idx, to = { L: I.foot_L, R: I.foot_R }, from = {};
    for (const sd of ['L', 'R']) for (const n of ['midfoot', 'toe_hallux', 'toes_lesser']) from[I[n + '_' + sd]] = to[sd];
    const k = MAT.indexOf('boot');
    for (let v = 0; v < mat.length; v++) if (mat[v] === k) for (let j = 0; j < 4; j++) { const b = W.bi[v * 4 + j]; if (from[b] != null) W.bi[v * 4 + j] = from[b]; }
  }
  Human.Retro = { MAT, prepare, dist, grad, materials, stiffBoots };
};
