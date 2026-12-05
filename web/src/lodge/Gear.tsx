// Skis, poles and snowboards for the lodge rack, drawn front-on with their
// tails on the rack floor. Local origin: bottom centre of the item, y up is negative.
import { useId } from "react";
import type { BoardSkin, Item, SkiSkin } from "./geometry";

const useClip = () => "tp" + useId().replace(/[^a-zA-Z0-9]/g, "");

/* ---------- skis ---------- */

export const SKI_L = 672; // 168 cm twin tip
const SKI = { tip: 50, waist: 40, tail: 48 };

function skiPath(L: number) {
  const t = SKI.tip / 2;
  const w = SKI.waist / 2;
  const b = SKI.tail / 2;
  const yTip = -L + 58;
  const yW = -L * 0.5;
  const yTail = -54;
  return [
    `M ${b} ${yTail}`,
    `C ${b - 1} ${yTail - 140} ${w} ${yW + 170} ${w} ${yW}`,
    `C ${w} ${yW - 170} ${t - 1} ${yTip + 150} ${t} ${yTip}`,
    `C ${t} ${yTip - 32} ${t * 0.55} ${-L} 0 ${-L}`,
    `C ${-t * 0.55} ${-L} ${-t} ${yTip - 32} ${-t} ${yTip}`,
    `C ${-t + 1} ${yTip + 150} ${-w} ${yW - 170} ${-w} ${yW}`,
    `C ${-w} ${yW + 170} ${-b + 1} ${yTail - 140} ${-b} ${yTail}`,
    `C ${-b} ${yTail + 30} ${-b * 0.55} 0 0 0`,
    `C ${b * 0.55} 0 ${b} ${yTail + 30} ${b} ${yTail}`,
    "Z",
  ].join(" ");
}

const SKI_SKINS: Record<SkiSkin, { top: string; edge: string; body: string; accent: string; dark: string }> = {
  navy: { top: "#22384f", edge: "#101b26", body: "#e6e9ec", accent: "#c8432f", dark: "#2a2d33" },
  cream: { top: "#ebe2cf", edge: "#5a5245", body: "#25282c", accent: "#2f6b57", dark: "#121315" },
  charcoal: { top: "#2a2a2f", edge: "#0d0d10", body: "#a3abb3", accent: "#d9783a", dark: "#2a2d33" },
};

function SkiGraphic({ skin, L }: { skin: SkiSkin; L: number }) {
  if (skin === "navy") {
    const chevron = (y: number) => `M -30 ${y + 16} L 0 ${y} L 30 ${y + 16} L 30 ${y + 27} L 0 ${y + 11} L -30 ${y + 27} Z`;
    return (
      <g>
        {[110, 140, 170].map((o) => (
          <path key={o} d={chevron(-L + o)} fill="#c8432f" />
        ))}
        <rect x={-1.5} y={-L + 215} width={3} height={L - 330} fill="#e9dcc4" opacity={0.75} />
        <rect x={-30} y={-122} width={60} height={14} fill="#c8432f" />
        <rect x={-30} y={-102} width={60} height={4} fill="#e9dcc4" opacity={0.8} />
      </g>
    );
  }
  if (skin === "cream") {
    const pine = (y: number, s: number) => (
      <g transform={`translate(0 ${y}) scale(${s})`}>
        <path d="M 0 -46 L 15 -18 L 8 -18 L 19 4 L -19 4 L -8 -18 L -15 -18 Z" fill="#1f3a33" />
        <rect x={-2.5} y={4} width={5} height={8} fill="#1f3a33" />
      </g>
    );
    return (
      <g>
        <circle cx={0} cy={-L + 150} r={12} fill="#d9783a" />
        <rect x={-30} y={-L + 176} width={60} height={3} fill="#1f3a33" opacity={0.8} />
        {pine(-230, 1)}
        {pine(-176, 0.85)}
        {pine(-130, 0.7)}
        <rect x={-30} y={-100} width={60} height={3} fill="#1f3a33" opacity={0.8} />
      </g>
    );
  }
  return (
    <g>
      <rect x={-30} y={-L} width={60} height={250} fill="url(#tp-fade-orange)" />
      <rect x={-30} y={-L + 252} width={60} height={3} fill="#d9783a" />
      {Array.from({ length: 13 }, (_, i) => (
        <rect key={i} x={i % 3 === 0 ? -9 : -5} y={-300 + i * 14} width={i % 3 === 0 ? 18 : 10} height={2} fill="#ece4d6" opacity={0.75} />
      ))}
    </g>
  );
}

function SkiBinding({ skin, y }: { skin: SkiSkin; y: number }) {
  const c = SKI_SKINS[skin];
  const toe = "M -16 -100 Q -17 -113 0 -114 Q 17 -113 16 -100 L 18 -64 Q 18 -55 8 -54 L -8 -54 Q -18 -55 -18 -64 Z";
  const heel = "M -18 58 L -19 124 Q -19 137 -8 139 L 8 139 Q 19 137 19 124 L 18 58 Q 17 49 0 47 Q -17 49 -18 58 Z";
  const brake = "M -18 98 L -27 102 L -27 124 L -23 124 L -23 106 L -18 104 Z";
  return (
    <g transform={`translate(0 ${y})`}>
      <rect x={-11} y={-48} width={22} height={100} rx={4} fill={c.dark} opacity={0.75} />
      <circle cx={0} cy={-30} r={2} fill="#9aa3ad" />
      <circle cx={0} cy={34} r={2} fill="#9aa3ad" />
      <path d={brake} fill={c.dark} />
      <path d={brake} fill={c.dark} transform="scale(-1 1)" />
      <path d={toe} fill={c.body} />
      <rect x={-8} y={-107} width={16} height={17} rx={3} fill={c.accent} />
      <rect x={-12} y={-60} width={24} height={7} rx={2} fill={c.dark} opacity={0.65} />
      <path d={toe} fill="url(#tp-plastic)" />
      <path d={heel} fill={c.body} />
      <path d="M -10 74 L -11 131 Q 0 137 11 131 L 10 74 Q 0 68 -10 74 Z" fill={c.dark} />
      <rect x={-7} y={53} width={14} height={12} rx={3} fill={c.accent} />
      <path d={heel} fill="url(#tp-plastic)" />
    </g>
  );
}

function Ski({ skin, L = SKI_L, dim = 0 }: { skin: SkiSkin; L?: number; dim?: number }) {
  const id = useClip();
  const c = SKI_SKINS[skin];
  const d = skiPath(L);
  return (
    <g>
      <clipPath id={id}>
        <path d={d} />
      </clipPath>
      <path d={d} fill={c.top} />
      <g clipPath={`url(#${id})`}>
        <SkiGraphic skin={skin} L={L} />
        <rect x={-30} y={-L} width={60} height={92} fill="url(#tp-tip)" />
        <rect x={-30} y={-92} width={60} height={92} fill="url(#tp-tail)" />
      </g>
      <path d={d} fill="url(#tp-gearround)" />
      <SkiBinding skin={skin} y={-L * 0.48} />
      <path d={d} fill="url(#tp-gearshade)" />
      <path d={d} fill="none" stroke={c.edge} strokeWidth={2.2} />
      {dim > 0 && <path d={d} fill="#0b0704" opacity={dim} />}
    </g>
  );
}

export function SkiPair({ skin }: { skin: SkiSkin }) {
  return (
    <g>
      <g transform="translate(15 -6)">
        <Ski skin={skin} dim={0.3} />
      </g>
      <g transform="translate(-10 0)">
        <Ski skin={skin} />
      </g>
    </g>
  );
}

export function Poles() {
  const pole = (x: number, lean: number, shade: number) => (
    <g transform={`translate(${x} 0) rotate(${lean})`}>
      <path d="M -3 -10 L 0 2 L 3 -10 Z" fill="#2a2d33" />
      <rect x={-3.5} y={-462} width={7} height={452} fill="url(#tp-metal)" />
      <ellipse cx={0} cy={-56} rx={21} ry={6} fill="#1b1d20" />
      <ellipse cx={0} cy={-57} rx={13} ry={3.5} fill="none" stroke="#3d4248" strokeWidth={2} />
      <path d="M -9 -466 Q -32 -486 -26 -430 Q -22 -404 -9 -418" fill="none" stroke="#c8432f" strokeWidth={4} strokeLinecap="round" />
      <rect x={-8.5} y={-478} width={17} height={74} rx={7.5} fill="#24272c" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect key={i} x={-8.5} y={-462 + i * 9} width={17} height={2} fill="#3a3e45" />
      ))}
      <rect x={-8.5} y={-478} width={17} height={74} rx={7.5} fill="url(#tp-plastic)" />
      <ellipse cx={0} cy={-477} rx={8} ry={3} fill="#c8432f" />
      {shade > 0 && <rect x={-9} y={-480} width={18} height={480} fill="#0b0704" opacity={shade} />}
    </g>
  );
  return (
    <g>
      {pole(12, 3.6, 0.28)}
      {pole(0, 2.4, 0)}
    </g>
  );
}

/* ---------- snowboards ---------- */

export const BOARD_L = 604; // 151 cm
const BOARD = { wide: 114, waist: 100, end: 84 };

function boardPath(L: number) {
  const a = BOARD.wide / 2;
  const w = BOARD.waist / 2;
  const e = BOARD.end;
  return [
    `M ${a} ${-e}`,
    `C ${a - 1} ${-L * 0.3} ${w} ${-L * 0.38} ${w} ${-L / 2}`,
    `C ${w} ${-L * 0.62} ${a - 1} ${-L * 0.7} ${a} ${-L + e}`,
    `C ${a} ${-L + e - 50} ${a * 0.6} ${-L} 0 ${-L}`,
    `C ${-a * 0.6} ${-L} ${-a} ${-L + e - 50} ${-a} ${-L + e}`,
    `C ${-a + 1} ${-L * 0.7} ${-w} ${-L * 0.62} ${-w} ${-L / 2}`,
    `C ${-w} ${-L * 0.38} ${-a + 1} ${-L * 0.3} ${-a} ${-e}`,
    `C ${-a} ${-e + 50} ${-a * 0.6} 0 0 0`,
    `C ${a * 0.6} 0 ${a} ${-e + 50} ${a} ${-e}`,
    "Z",
  ].join(" ");
}

const BOARD_SKINS: Record<BoardSkin, { top: string; edge: string; base: string; footbed: string; hb: string; strap: string; buckle: string }> = {
  forest: { top: "#1f3a33", edge: "#0c1512", base: "#1b1d20", footbed: "#34383d", hb: "#26292e", strap: "#2b2e33", buckle: "#c8432f" },
  sunrise: { top: "#efe6d5", edge: "#2a2622", base: "#e8e4dc", footbed: "#bdb6aa", hb: "#d9d3c8", strap: "#d9783a", buckle: "#2a2d33" },
  topo: { top: "#2f4f6f", edge: "#111c27", base: "#1b1d20", footbed: "#3a3f45", hb: "#23262a", strap: "#8e99a4", buckle: "#e9e2d6" },
};

function contour(cx: number, cy: number, r: number, seed: number) {
  const n = 40;
  const p: string[] = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2;
    const wob = 1 + 0.09 * Math.sin(3 * t + seed) + 0.06 * Math.sin(5 * t + seed * 1.7);
    p.push(`${(cx + Math.cos(t) * r * wob).toFixed(1)},${(cy + Math.sin(t) * r * 1.75 * wob).toFixed(1)}`);
  }
  return "M " + p.join(" L ") + " Z";
}

function BoardGraphic({ skin, L }: { skin: BoardSkin; L: number }) {
  if (skin === "forest") {
    const y1 = -L * 0.62;
    const y2 = -L * 0.5;
    return (
      <g>
        <path d={`M -70 ${y1} L 70 ${y2} L 70 ${y2 + 64} L -70 ${y1 + 64} Z`} fill="#c8432f" />
        <path d={`M -70 ${y1 - 14} L 70 ${y2 - 14}`} stroke="#ead9bd" strokeWidth={3} />
        <path d={`M -70 ${y1 + 80} L 70 ${y2 + 80}`} stroke="#ead9bd" strokeWidth={3} />
        <path d={`M -16 ${-L + 132} L 0 ${-L + 104} L 16 ${-L + 132} Z`} fill="#ead9bd" />
        <path d={`M -6 ${-L + 114} L 0 ${-L + 104} L 6 ${-L + 114} L 2 ${-L + 112} L 0 ${-L + 116} L -2 ${-L + 112} Z`} fill="#1f3a33" />
        <rect x={-70} y={-128} width={140} height={4} fill="#c8432f" />
      </g>
    );
  }
  if (skin === "sunrise") {
    return (
      <g>
        <circle cx={6} cy={-L + 160} r={36} fill="#d9783a" />
        <circle cx={6} cy={-L + 160} r={46} fill="none" stroke="#d9783a" strokeWidth={3} opacity={0.5} />
        <path d="M -70 -150 L -36 -214 L -14 -180 L 14 -242 L 44 -186 L 70 -206 L 70 0 L -70 0 Z" fill="#7f9bb0" />
        <path d="M -70 -110 L -40 -160 L -10 -122 L 22 -176 L 52 -128 L 70 -142 L 70 0 L -70 0 Z" fill="#2f4f6f" />
        <path d="M 14 -242 L 6 -226 L 14 -230 L 22 -224 Z" fill="#efe6d5" />
      </g>
    );
  }
  return (
    <g fill="none" stroke="#a9c7da" strokeWidth={2.2} opacity={0.6}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path key={`a${i}`} d={contour(8, -L * 0.6, 8 + i * 13, 1.3)} />
      ))}
      {[0, 1, 2, 3].map((i) => (
        <path key={`b${i}`} d={contour(-14, -L * 0.22, 7 + i * 12, 4.1)} />
      ))}
    </g>
  );
}

function BoardBinding({ skin, y, angle }: { skin: BoardSkin; y: number; angle: number }) {
  const c = BOARD_SKINS[skin];
  return (
    <g transform={`translate(0 ${y}) rotate(${angle})`}>
      <path d="M -48 -27 Q -66 -25 -67 0 Q -66 25 -48 27 L -45 19 Q -56 17 -57 0 Q -56 -17 -45 -19 Z" fill={c.hb} />
      <rect x={-52} y={-21} width={102} height={42} rx={16} fill={c.base} />
      <rect x={-45} y={-15} width={89} height={30} rx={11} fill={c.footbed} />
      <circle r={12} fill="#8d939a" />
      {[
        [-5, -5],
        [5, -5],
        [-5, 5],
        [5, 5],
      ].map(([a, b]) => (
        <circle key={`${a}${b}`} cx={a} cy={b} r={1.8} fill="#3a3e44" />
      ))}
      <path d="M -36 -28 Q -23 -32 -9 -28 L -8 28 Q -22 32 -35 28 Z" fill={c.strap} />
      <path d="M -35 -14 L -8 -14 M -35 0 L -8 0 M -35 14 L -8 14" stroke="#000" strokeOpacity={0.18} strokeWidth={1.5} />
      <path d="M 22 -25 Q 30 -28 38 -25 L 39 25 Q 31 28 23 25 Z" fill={c.strap} />
      <rect x={-31} y={18} width={17} height={9} rx={2} fill={c.buckle} />
      <rect x={25} y={17} width={12} height={7} rx={2} fill={c.buckle} />
      <rect x={-52} y={-21} width={102} height={42} rx={16} fill="url(#tp-plastic)" opacity={0.5} />
    </g>
  );
}

export function Snowboard({ skin, L = BOARD_L }: { skin: BoardSkin; L?: number }) {
  const id = useClip();
  const c = BOARD_SKINS[skin];
  const d = boardPath(L);
  return (
    <g>
      <clipPath id={id}>
        <path d={d} />
      </clipPath>
      <path d={d} fill={c.top} />
      <g clipPath={`url(#${id})`}>
        <BoardGraphic skin={skin} L={L} />
        <rect x={-60} y={-L} width={120} height={110} fill="url(#tp-tip)" />
        <rect x={-60} y={-110} width={120} height={110} fill="url(#tp-tail)" />
      </g>
      <path d={d} fill="url(#tp-gearround)" />
      <BoardBinding skin={skin} y={-L / 2 - 112} angle={-15} />
      <BoardBinding skin={skin} y={-L / 2 + 108} angle={6} />
      <path d={d} fill="url(#tp-gearshade)" />
      <path d={d} fill="none" stroke={c.edge} strokeWidth={3} />
    </g>
  );
}

/** Footprint half-width, used for the contact shadow on the rack floor. */
export const footprint = (item: Item) => (item.kind === "board" ? 60 : 46);
