// Landing page: a ski lodge entrance with a gear rack. Skis hang on the left,
// snowboards on the right; picking one opens the trick guide for that gear.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Gear } from "../types";
import { LodgeDefs } from "./Defs";
import { COMPACT, WIDE, buildLayout } from "./geometry";
import { Rack } from "./Rack";
import "./lodge.css";

const WALL_BOARDS = ["#3a2a1e", "#34251a", "#3e2d20", "#302218", "#3b2a1e", "#36271c"];
const REPO = "https://github.com/isabelfengjq-sudo/terrain-park-guidebook-101";

/** Content-box size of the stage the rack has to fit in. */
function useSize(ref: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight * 0.6 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

function Wall() {
  const boards = useMemo(() => {
    const out: { y: number; color: string; off: number }[] = [];
    for (let i = 0, y = 64; y < 1000; i++, y += 56) out.push({ y, color: WALL_BOARDS[(i * 7) % WALL_BOARDS.length], off: (i * 397) % 1300 });
    return out;
  }, []);
  const lights = [250, 800, 1350];
  return (
    <svg className="lodge-wall" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
      {boards.map((b) => (
        <g key={b.y} transform={`translate(${-b.off} ${b.y})`}>
          <rect x={b.off} width={1600} height={56} fill={b.color} filter="url(#tp-grain-wall)" />
        </g>
      ))}
      {boards.map((b) => (
        <g key={`s${b.y}`}>
          <rect y={b.y - 1} width={1600} height={2.4} fill="#120b06" opacity={0.85} />
          <rect y={b.y + 1.4} width={1600} height={1.2} fill="#b48a5e" opacity={0.14} />
        </g>
      ))}
      {lights.map((x) => (
        <rect key={`g${x}`} x={x - 300} y={60} width={600} height={720} fill="url(#tp-pool)" opacity={0.55} />
      ))}
      <rect width={1600} height={66} fill="#160f0a" />
      <g transform="translate(0 46)">
        <rect width={1600} height={20} fill="#2c1f15" filter="url(#tp-grain-h)" />
      </g>
      <rect y={64} width={1600} height={3} fill="#0d0805" opacity={0.8} />
      {lights.map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={64} rx={22} ry={4.5} fill="#fff3da" />
          <ellipse cx={x} cy={70} rx={90} ry={26} fill="url(#tp-puck)" opacity={0.8} />
        </g>
      ))}
    </svg>
  );
}

const PINES: [number, number, number][] = [
  [40, 300, 0.9], [70, 312, 1.15], [104, 296, 0.8], [196, 306, 1], [230, 318, 1.25], [262, 300, 0.85], [150, 324, 0.7],
];
const FLAKES = Array.from({ length: 46 }, (_, i) => [((i * 61) % 256) + 22, ((i * 97) % 366) + 22, 0.9 + ((i * 7) % 5) * 0.32] as const);

/** A lodge window: the chairlift on one side, the terrain park (with the red tube) on the other. */
function Window({ park }: { park?: boolean }) {
  const id = park ? "tp-glass-r" : "tp-glass-l";
  const pine = (x: number, y: number, s: number, i: number) => (
    <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 -44 L13 -20 L7 -20 L17 0 L-17 0 L-7 -20 L-13 -20 Z" fill="#2a463d" />
      <path d="M0 -44 L5 -35 L1 -33 L-4 -36 Z M-7 -20 L-2 -24 L3 -21 L7 -20 Z" fill="#e9eff2" opacity="0.8" />
      <rect x={-2} y={0} width={4} height={6} fill="#3b2c22" />
    </g>
  );
  return (
    <svg viewBox="-16 0 332 440" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={id}>
          <rect x={22} y={22} width={256} height={366} />
        </clipPath>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8ea4b6" />
          <stop offset="0.55" stopColor="#d5dfe6" />
          <stop offset="1" stopColor="#e9eef1" />
        </linearGradient>
      </defs>
      <rect x={0} y={0} width={300} height={410} fill="#4a3424" filter="url(#tp-grain-v2)" />
      <g clipPath={`url(#${id})`}>
        <g>
          <rect x={0} y={0} width={300} height={410} fill={`url(#${id}-sky)`} />
          <path d="M22 210 L70 150 L98 176 L150 112 L196 168 L224 146 L278 196 L278 260 L22 260 Z" fill="#eef2f5" />
          <path d="M150 112 L132 160 L150 150 L162 188 L196 168 Z M70 150 L60 180 L84 170 Z M224 146 L214 176 L238 168 Z" fill="#b9c7d2" />
          {!park && <path d="M22 150 L278 112" stroke="#3a3f46" strokeWidth={1.3} />}
          {!park &&
            [80, 200].map((x) => {
              const y = 150 - (x - 22) * (38 / 256);
              return (
                <g key={x} transform={`translate(${x} ${y})`}>
                  <path d="M0 0 V16" stroke="#3a3f46" strokeWidth={1.2} />
                  <path d="M-8 16 H8 V19 H-8 Z M-8 10 V19" fill="#3a3f46" stroke="#3a3f46" strokeWidth={1} />
                </g>
              );
            })}
          <path d="M22 262 Q 120 236 278 252 L278 410 L22 410 Z" fill="#f3f6f8" />
          {(park ? PINES.filter(([x]) => x > 180 || x < 60) : PINES).map(([x, y, s2], i) => pine(x, y, s2, i))}
          <path d="M22 330 Q 150 310 278 326 L278 410 L22 410 Z" fill="#fbfcfd" />
          <path d="M22 344 Q 160 330 278 346" stroke="#d6e1e9" strokeWidth={3} fill="none" />
          {park && (
            <g>
              <path d="M58 352 L104 352 L104 336 Q 84 338 58 352 Z" fill="#ffffff" stroke="#d3dee6" strokeWidth={1.5} />
              <path d="M58 352 L104 352 L104 356 L58 356 Z" fill="#c9d6df" />
              <path d="M150 352 V368 M226 348 V364" stroke="#5b2a20" strokeWidth={4} />
              <path d="M132 352 L244 346" stroke="#b3402e" strokeWidth={9} strokeLinecap="round" />
              <path d="M132 349.5 L244 343.5" stroke="#e07a62" strokeWidth={2} strokeLinecap="round" opacity={0.7} />
              <ellipse cx={188} cy={372} rx={66} ry={4} fill="#c9d6df" opacity={0.7} />
            </g>
          )}
        </g>
        <g className="snow">
          {[0, -366].map((dy) =>
            FLAKES.map(([x, y, r], i) => <circle key={`${dy}${i}`} cx={x} cy={y + dy} r={r} fill="#fff" opacity={0.85} />),
          )}
        </g>
        <path d="M22 22 L120 22 L22 150 Z" fill="#fff" opacity={0.1} />
        <path d="M160 22 L200 22 L22 260 L22 208 Z" fill="#fff" opacity={0.07} />
        <rect x={22} y={22} width={256} height={366} fill="none" stroke="#000" strokeOpacity={0.35} strokeWidth={10} filter="url(#tp-soft)" />
      </g>
      <rect x={146} y={22} width={8} height={366} fill="#4a3424" />
      <rect x={22} y={200} width={256} height={8} fill="#4a3424" />
      <rect x={146} y={22} width={2} height={366} fill="#c49a6c" opacity={0.25} />
      <rect x={22} y={200} width={256} height={2} fill="#c49a6c" opacity={0.25} />
      <rect x={21} y={21} width={258} height={368} fill="none" stroke="#1b120b" strokeWidth={2} />
      <rect x={-14} y={402} width={328} height={22} fill="#5a412c" filter="url(#tp-grain-h)" />
      <rect x={-14} y={402} width={328} height={2} fill="#c49a6c" opacity={0.4} />
      <rect x={-6} y={424} width={312} height={12} fill="#000" opacity={0.45} filter="url(#tp-soft)" />
    </svg>
  );
}

function Floor() {
  const vp = -70;
  const xs = Array.from({ length: 13 }, (_, i) => -100 + i * 25);
  return (
    <div className="lodge-floor" aria-hidden="true">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        {xs.map((x) => {
          const top = 50 + (x - 50) * (-vp / (100 - vp));
          return <line key={x} x1={top} y1={0} x2={x} y2={100} stroke="#000" strokeOpacity={0.4} vectorEffect="non-scaling-stroke" />;
        })}
        {[16, 40, 76].map((y) => (
          <line key={y} x1={0} y1={y} x2={100} y2={y} stroke="#000" strokeOpacity={0.4} vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
    </div>
  );
}

export function Lodge({ onPick }: { onPick: (g: Gear) => void }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const size = useSize(stageRef);
  const narrow = size.w < 640;
  const layout = useMemo(() => buildLayout(...(narrow ? COMPACT : WIDE)), [narrow]);
  const rackWidth = Math.max(0, Math.min(size.w, size.h * (layout.vbW / layout.vbH), 1180));
  const rackHeight = rackWidth / (layout.vbW / layout.vbH);
  // Windows either side of the rack when there is room; they shrink to fit.
  const gap = Math.max(24, rackWidth * 0.05);
  const side = (size.w - rackWidth) / 2;
  const winW = Math.min(rackHeight * 0.44 * (332 / 440), side - gap - 12);
  const winH = winW * (440 / 332);
  const showWindows = winW >= 130;
  const [hot, setHot] = useState<Gear | null>(null);
  const [leaving, setLeaving] = useState<Gear | null>(null);

  const pick = (g: Gear) => {
    if (leaving) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return onPick(g);
    setHot(g);
    setLeaving(g);
    window.setTimeout(() => onPick(g), 560);
  };

  return (
    <div
      className={`lodge ${leaving ? `leaving leaving-${leaving}` : ""}`}
      style={{ "--excess": `${Math.max(0, size.h - rackHeight)}px` } as React.CSSProperties}
    >
      <LodgeDefs />
      <Wall />
      <header className="lodge-top">
        <div className="lodge-brand">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M3 27 16 5l13 22z" fill="currentColor" />
            <path d="M12 12.5 16 5l4 7.5-2 1-2-2-2 2z" fill="#2a1d13" />
          </svg>
          <span>Terrain Park 101</span>
        </div>
        <a className="lodge-link" href={REPO} target="_blank" rel="noreferrer">
          How it's built
        </a>
      </header>
      <div className="lodge-heading">
        <h1>Pick your gear</h1>
        <p>Skis on the left, snowboards on the right. Grab one and refresh your trick before you drop in.</p>
      </div>
      <main className="lodge-stage" ref={stageRef}>
        {showWindows &&
          [false, true].map((flip) => (
            <div
              key={String(flip)}
              className="lodge-window"
              style={{
                width: winW,
                height: winH,
                bottom: rackHeight * 0.36,
                left: flip ? `calc(50% + ${rackWidth / 2 + gap}px)` : `calc(50% - ${rackWidth / 2 + gap + winW}px)`,
              }}
            >
              <Window park={flip} />
            </div>
          ))}
        <Rack L={layout} width={rackWidth} hot={hot} onHot={leaving ? () => {} : setHot} onPick={pick} />
      </main>
      <Floor />
    </div>
  );
}
