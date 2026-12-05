import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  TorusGeometry,
} from "three";

// The gear each figure carries, drawn from its look (rig/looks.js). Each piece is built in its anchor's frame, as the
// rider model stores it: x across the gear, y out of its top, z along it (a board's nose, a ski's tip, a pole's tip).

export interface SkiLook { length: number; width: number; top: string; mark: string; logo: "star" | "swirl"; twin: boolean }
export interface PoleLook { shaft: string; grip: string; basket: string }
export interface BoardLook {
  length: number; width: number; top: string; mark: string; word: string;
  style: "script" | "block"; band?: string; nose: "pointed" | "round";
}
export interface FigureLook {
  id: string; title: string; era: string; gear: "ski" | "board"; move: string;
  ski?: SkiLook; pole?: PoleLook; board?: BoardLook;
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!, w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  g.fillStyle = col;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.42 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}

export function skiMesh(S: SkiLook): Mesh {
  const L = S.length, Wd = S.width, T = 0.018, N = 90, P: number[] = [], UV: number[] = [], I: number[] = [];
  const prof = (u: number) => {
    const w = Wd * (1 + 0.22 * Math.pow(Math.abs(u - 0.5) * 2, 2));
    const tip = u > 0.9 ? Math.sqrt(Math.max(0.02, 1 - Math.pow((u - 0.9) / 0.1, 2))) : 1;
    const tail = S.twin ? (u < 0.1 ? Math.sqrt(Math.max(0.02, 1 - Math.pow((0.1 - u) / 0.1, 2))) : 1) : u < 0.012 ? 0.85 : 1;
    return w * tip * tail;
  };
  const lift = (u: number) =>
    (u > 0.84 ? 0.075 * Math.pow((u - 0.84) / 0.16, 2) : 0) + (S.twin && u < 0.16 ? 0.06 * Math.pow((0.16 - u) / 0.16, 2) : 0);
  for (let i = 0; i <= N; i++) {
    const u = i / N, z = (u - 0.5) * L, w = prof(u) / 2, y = lift(u);
    P.push(-w, y + T / 2, z, w, y + T / 2, z, -w, y - T / 2, z, w, y - T / 2, z);
    UV.push(0, u, 1, u, 0, u, 1, u);
  }
  for (let i = 0; i < N; i++) {
    const a = i * 4, c = a + 4;
    I.push(a, c, a + 1, a + 1, c, c + 1); // top
    I.push(a + 2, a + 3, c + 2, a + 3, c + 3, c + 2); // bottom
    I.push(a, a + 2, c, a + 2, c + 2, c); // left
    I.push(a + 1, c + 1, a + 3, a + 3, c + 1, c + 3); // right
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(P, 3));
  g.setAttribute("uv", new Float32BufferAttribute(UV, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  const tex = canvasTex(64, 1024, (c, w, h) => {
    c.fillStyle = S.top;
    c.fillRect(0, 0, w, h);
    // v runs tail (bottom row) to tip (top row)
    if (S.logo === "star") {
      star(c, w / 2, h * 0.17, 22, S.mark);
      c.fillStyle = S.mark;
      c.fillRect(0, h * 0.62, w, 10);
      c.fillRect(0, h * 0.655, w, 4);
    } else {
      for (const v of [0.22, 0.78]) {
        for (let r = 30; r > 2; r -= 8) {
          c.strokeStyle = (r / 8) % 2 < 1 ? S.mark : "#ffffff";
          c.lineWidth = 4;
          c.beginPath();
          c.ellipse(w / 2, h * v, r * 0.9, r * 2.4, 0, 0, Math.PI * 2);
          c.stroke();
        }
      }
      c.fillStyle = S.mark;
      c.fillRect(0, h * 0.47, w, 60);
    }
  });
  return new Mesh(g, new MeshPhysicalMaterial({ map: tex, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 }));
}

export function poleMesh(P: PoleLook, length: number): Group {
  const grp = new Group();
  const shaft = new CylinderGeometry(0.009, 0.007, length, 12).rotateX(Math.PI / 2);
  grp.add(new Mesh(shaft, new MeshStandardMaterial({ color: P.shaft, roughness: 0.3, metalness: 0.6 })));
  const grip = new CylinderGeometry(0.016, 0.014, 0.16, 12).rotateX(Math.PI / 2).translate(0, 0, -length / 2 + 0.08);
  grp.add(new Mesh(grip, new MeshStandardMaterial({ color: P.grip, roughness: 0.6 })));
  const basket = new Mesh(new TorusGeometry(0.045, 0.006, 6, 18), new MeshStandardMaterial({ color: P.basket, roughness: 0.6 }));
  basket.position.z = length / 2 - 0.09;
  grp.add(basket);
  return grp;
}

export function boardMesh(S: BoardLook): Group {
  const L = S.length, Wd = S.width, T = 0.016, hw = Wd / 2, hl = L / 2, nose = 0.2;
  // outline in (x across, y along: +y = nose)
  const sh = new Shape();
  sh.moveTo(-hw, -hl + 0.16);
  sh.bezierCurveTo(-hw, -hl + 0.02, -hw * 0.5, -hl, 0, -hl);
  sh.bezierCurveTo(hw * 0.5, -hl, hw, -hl + 0.02, hw, -hl + 0.16);
  sh.bezierCurveTo(hw * 0.9, -0.2, hw * 0.9, 0.2, hw, hl - nose);
  if (S.nose === "pointed") {
    sh.bezierCurveTo(hw, hl - 0.06, hw * 0.3, hl - 0.01, 0, hl);
    sh.bezierCurveTo(-hw * 0.3, hl - 0.01, -hw, hl - 0.06, -hw, hl - nose);
  } else {
    sh.bezierCurveTo(hw, hl - 0.02, hw * 0.5, hl, 0, hl);
    sh.bezierCurveTo(-hw * 0.5, hl, -hw, hl - 0.02, -hw, hl - nose);
  }
  sh.bezierCurveTo(-hw * 0.9, 0.2, -hw * 0.9, -0.2, -hw, -hl + 0.16);
  const kick = (geo: BufferGeometry) => {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const a = Math.abs(pos.getZ(i)) - (hl - 0.16);
      if (a > 0) pos.setY(i, pos.getY(i) + 0.05 * Math.pow(a / 0.16, 2));
    }
    pos.needsUpdate = true;
  };
  const tex = canvasTex(256, 1450, (c, w, h) => {
    c.fillStyle = S.top;
    c.fillRect(0, 0, w, h);
    c.save();
    c.translate(w / 2, h / 2);
    c.rotate(Math.PI / 2);
    if (S.band) {
      c.fillStyle = S.band;
      c.fillRect(h * 0.36, -w / 2, h * 0.14, w);
      c.fillRect(-h * 0.5, -w / 2, h * 0.12, w);
    }
    c.fillStyle = S.mark;
    c.textAlign = "center";
    c.textBaseline = "middle";
    if (S.style === "script") {
      c.font = 'italic 700 150px Georgia, "Times New Roman", serif';
      c.save();
      c.transform(1, 0, -0.25, 1, 0, 0);
      c.fillText(S.word, 0, 10);
      c.restore();
      c.strokeStyle = S.mark;
      c.lineWidth = 8;
      c.beginPath();
      c.moveTo(-h * 0.36, 70);
      c.bezierCurveTo(-h * 0.1, 95, h * 0.15, 60, h * 0.4, 30);
      c.stroke();
    } else {
      c.font = '900 170px "Arial Black", Inter, sans-serif';
      c.fillText(S.word, -h * 0.02, 6);
    }
    c.restore();
  });
  const face = (y: number, flipU: boolean) => {
    const geo = new ShapeGeometry(sh, 24).rotateX(-Math.PI / 2).translate(0, y, 0);
    // shape coordinates (x across, along) to 0..1; after the turn, along = -z
    const uv = geo.attributes.uv, pos = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      uv.setXY(i, flipU ? 1 - (x + hw) / Wd : (x + hw) / Wd, (-z + hl) / L);
    }
    kick(geo);
    geo.computeVertexNormals();
    return new Mesh(geo, new MeshPhysicalMaterial({ map: tex, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15, side: DoubleSide }));
  };
  const grp = new Group();
  grp.add(face(T / 2, true), face(-T / 2, false));
  const side = new ExtrudeGeometry(sh, { depth: T, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -T / 2).rotateX(-Math.PI / 2);
  kick(side);
  side.computeVertexNormals();
  grp.add(new Mesh(side, [new MeshBasicMaterial({ visible: false }), new MeshStandardMaterial({ color: "#2b2b2b", roughness: 0.5 })]));
  grp.rotateY(Math.PI); // the shape's nose (+y) became -z: turn it round to +z
  const binds = new MeshStandardMaterial({ color: "#1c1c1f", roughness: 0.6 });
  for (const s of [-1, 1]) {
    const b = new Mesh(new BoxGeometry(0.25, 0.035, 0.12), binds);
    b.position.set(0, T / 2 + 0.018, s * 0.27);
    b.rotation.y = s * 0.2;
    grp.add(b);
  }
  const outer = new Group();
  outer.add(grp);
  return outer;
}
