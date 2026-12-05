// The gear rack is drawn in a simple one-point perspective, as seen by someone
// standing in front of it. Units: 1 unit = 2.5 mm, so a 168 cm ski is 672 units.
// x runs left to right across the rack front, y runs down from the top of the
// header board, d is depth into the rack (0 = front edge, D = back wall).
import type { Gear } from "../types";

export const F = 1400; // viewer distance, about 3.5 m
export const D = 140; // rack depth, 35 cm
export const EYE_Y = 292; // eye height, about 1.6 m above the floor line
export const HEADER = 92; // header board height
export const FLOOR_IN = 878; // rack floor (and tray lip top) at the front
export const LIP_BOTTOM = 906;
export const BASE = 932; // where the rack meets the lodge floor
export const POST = 24;
export const DIV = 14;
export const CENTER = 26;
export const SLOT = 152;
export const GEAR_DEPTH = 118; // gear leans near the back wall
export const PAD_X = 40;
export const PAD_TOP = 16;

export const k = (d: number) => F / (F + d);

export type SkiSkin = "navy" | "cream" | "charcoal";
export type BoardSkin = "forest" | "sunrise" | "topo";
export type Item = { kind: "skis"; skin: SkiSkin; poles?: boolean } | { kind: "board"; skin: BoardSkin };

export interface Slot {
  side: Gear;
  x0: number;
  x1: number;
  cx: number;
  item: Item;
}

export interface Upright {
  x0: number;
  x1: number;
  kind: "post" | "div" | "center";
}

export interface Layout {
  W: number;
  cx: number;
  split: number;
  slots: Slot[];
  uprights: Upright[];
  vbW: number;
  vbH: number;
  viewBox: string;
  P: (x: number, y: number, d: number) => [number, number];
  /** Percent of the drawing box, for HTML laid over the SVG. */
  pctX: (x: number) => number;
  pctY: (y: number) => number;
}

export const WIDE: [Item[], Item[]] = [
  [
    { kind: "skis", skin: "navy" },
    { kind: "skis", skin: "cream", poles: true },
    { kind: "skis", skin: "charcoal" },
  ],
  [
    { kind: "board", skin: "forest" },
    { kind: "board", skin: "sunrise" },
    { kind: "board", skin: "topo" },
  ],
];

export const COMPACT: [Item[], Item[]] = [
  [
    { kind: "skis", skin: "navy" },
    { kind: "skis", skin: "cream", poles: true },
  ],
  [
    { kind: "board", skin: "forest" },
    { kind: "board", skin: "sunrise" },
  ],
];

export function buildLayout(left: Item[], right: Item[]): Layout {
  const slots: Slot[] = [];
  const uprights: Upright[] = [{ x0: 0, x1: POST, kind: "post" }];
  let x = POST;
  let split = 0;
  const place = (items: Item[], side: Gear, last: "center" | "post") => {
    items.forEach((item, i) => {
      slots.push({ side, x0: x, x1: x + SLOT, cx: x + SLOT / 2, item });
      x += SLOT;
      const isLast = i === items.length - 1;
      const w = isLast ? (last === "center" ? CENTER : POST) : DIV;
      uprights.push({ x0: x, x1: x + w, kind: isLast ? last : "div" });
      if (isLast && last === "center") split = x + w / 2;
      x += w;
    });
  };
  place(left, "ski", "center");
  place(right, "snowboard", "post");
  const W = x;
  const cx = W / 2;
  const vbW = W + PAD_X * 2;
  const vbH = BASE + PAD_TOP;
  const P = (px: number, py: number, d: number): [number, number] => {
    const s = k(d);
    return [cx + (px - cx) * s, EYE_Y + (py - EYE_Y) * s];
  };
  return {
    W,
    cx,
    split,
    slots,
    uprights,
    vbW,
    vbH,
    viewBox: `${-PAD_X} ${-PAD_TOP} ${vbW} ${vbH}`,
    P,
    pctX: (v) => ((v + PAD_X) / vbW) * 100,
    pctY: (v) => ((v + PAD_TOP) / vbH) * 100,
  };
}

export const pts = (list: [number, number][]) => list.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(" ");

/** Small seeded random generator so the wood looks the same on every visit. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
