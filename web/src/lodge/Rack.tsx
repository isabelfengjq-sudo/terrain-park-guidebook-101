// The gear rack: a back layer (wall, light, rack floor), one gear layer per side,
// and a front layer (uprights, header board, tray). Layers are separate SVGs on
// the same viewBox so hovering only moves or fades one composited layer, and the
// textured wood never has to repaint.
import type { CSSProperties, ReactNode } from "react";
import type { Gear } from "../types";
import { Poles, SkiPair, Snowboard, footprint } from "./Gear";
import { BASE, D, FLOOR_IN, GEAR_DEPTH, HEADER, LIP_BOTTOM, POST, k, pts, rng, type Layout, type Slot } from "./geometry";

const PLANK = ["#5d4530", "#634a33", "#57402c", "#6b5038", "#513b28", "#60472f"];
const WOOD = { side: "#3e2d1f", upright: "#6f533a", post: "#664b33", header: "#5a402c", lip: "#4b3625", plinth: "#1c140e" };

function Layer({ L, className, style, children }: { L: Layout; className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <svg className={`rack-layer ${className ?? ""}`} style={style} viewBox={L.viewBox} preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

function BackLayer({ L }: { L: Layout }) {
  const { W, P, cx } = L;
  const [bx0, by0] = P(POST, HEADER, D);
  const [bx1, by1] = P(W - POST, FLOOR_IN, D);
  const r = rng(42);
  const plankW = 76;
  const planks: { xa: number; xb: number; color: string; off: number; knot: null | { y: number; rx: number; ry: number; t: number } }[] = [];
  for (let x = POST; x < W - POST - 1; x += plankW) {
    const xa = P(x, 0, D)[0];
    const xb = P(Math.min(x + plankW, W - POST), 0, D)[0];
    planks.push({
      xa,
      xb,
      color: PLANK[Math.floor(r() * PLANK.length)],
      off: Math.floor(r() * 1400),
      knot: r() < 0.6 ? { y: by0 + 70 + r() * (by1 - by0 - 160), rx: 3.5 + r() * 4, ry: 9 + r() * 9, t: 0.25 + r() * 0.5 } : null,
    });
  }
  const underside = [P(POST, HEADER, 0), P(W - POST, HEADER, 0), P(W - POST, HEADER, D), P(POST, HEADER, D)];
  const floor = [P(POST, FLOOR_IN, 0), P(W - POST, FLOOR_IN, 0), P(W - POST, FLOOR_IN, D), P(POST, FLOOR_IN, D)];
  const side = (x: number) => [P(x, HEADER, 0), P(x, HEADER, D), P(x, FLOOR_IN, D), P(x, FLOOR_IN, 0)];
  return (
    <>
      <rect x={-24} y={BASE - 10} width={W + 48} height={30} rx={15} fill="#000" opacity={0.6} filter="url(#tp-soft)" />

      {planks.map((p, i) => (
        <g key={i} transform={`translate(${p.xa} ${by0 - p.off})`}>
          <rect y={p.off} width={p.xb - p.xa + 0.6} height={by1 - by0} fill={p.color} filter={i % 2 ? "url(#tp-grain-v)" : "url(#tp-grain-v2)"} />
        </g>
      ))}
      {planks.map((p, i) =>
        p.knot ? (
          <g key={`k${i}`} transform={`translate(${p.xa + (p.xb - p.xa) * p.knot.t} ${p.knot.y})`} opacity={0.75}>
            <ellipse rx={p.knot.rx * 2.2} ry={p.knot.ry * 2} fill="none" stroke="#2a1c11" strokeWidth={1} opacity={0.45} />
            <ellipse rx={p.knot.rx * 1.5} ry={p.knot.ry * 1.4} fill="none" stroke="#2a1c11" strokeWidth={1.2} opacity={0.6} />
            <ellipse rx={p.knot.rx} ry={p.knot.ry} fill="#2b1d12" />
            <ellipse rx={p.knot.rx * 0.45} ry={p.knot.ry * 0.5} fill="#1a110a" />
          </g>
        ) : null,
      )}
      {planks.slice(1).map((p, i) => (
        <g key={`s${i}`}>
          <rect x={p.xa - 1.4} y={by0} width={2.2} height={by1 - by0} fill="#140d07" opacity={0.85} />
          <rect x={p.xa + 0.8} y={by0} width={1.2} height={by1 - by0} fill="#c49a6c" opacity={0.18} />
        </g>
      ))}

      <clipPath id="tp-clip-back">
        <rect x={bx0} y={by0} width={bx1 - bx0} height={by1 - by0} />
      </clipPath>
      <g clipPath="url(#tp-clip-back)">
        {L.slots.map((s) => {
          const [lx] = P(s.cx, 0, D);
          return <rect key={`pool${s.cx}`} x={lx - 190} y={by0} width={380} height={(by1 - by0) * 1.5} fill="url(#tp-pool)" />;
        })}
      </g>
      <rect x={bx0} y={by0} width={bx1 - bx0} height={by1 - by0} fill="url(#tp-backshade)" />

      {L.uprights.map((u) => {
        const a = P(u.x0, 0, D)[0];
        const b = P(u.x1, 0, D)[0];
        return <rect key={`us${u.x0}`} x={a - 26} y={by0} width={b - a + 52} height={by1 - by0} fill="url(#tp-divshadow)" />;
      })}

      <polygon points={pts(underside)} fill="#24190f" />
      {L.slots.map((s) => {
        const [lx, ly] = P(s.cx, HEADER, D * 0.42);
        return (
          <g key={`puck${s.cx}`}>
            <ellipse cx={lx} cy={ly + 1} rx={16} ry={3.6} fill="#fff4dd" />
            <ellipse cx={lx} cy={ly + 6} rx={70} ry={34} fill="url(#tp-puck)" />
          </g>
        );
      })}

      <polygon points={pts(floor)} fill="url(#tp-mat)" />
      {[0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map((t) => {
        const [x0, y] = P(POST, FLOOR_IN, D * t);
        const [x1] = P(W - POST, FLOOR_IN, D * t);
        return <line key={t} x1={x0} y1={y} x2={x1} y2={y} stroke="#000" strokeOpacity={0.35} strokeWidth={1.2} />;
      })}
      {L.slots.map((s) => {
        const [fx, fy] = P(s.cx, FLOOR_IN, D * 0.55);
        return <ellipse key={`fp${s.cx}`} cx={fx} cy={fy} rx={88} ry={20} fill="url(#tp-floorpool)" />;
      })}

      {L.uprights.map((u) => {
        // Only the face turned towards the viewer's centre line is visible.
        if (u.x1 <= cx) {
          const poly = side(u.x1);
          return (
            <g key={`sf${u.x0}`}>
              <polygon points={pts(poly)} fill={WOOD.side} filter={u.kind === "post" ? "url(#tp-grain-v2)" : undefined} />
              <polygon points={pts(poly)} fill="url(#tp-side-l)" />
              <polygon points={pts(poly)} fill="url(#tp-sidefade)" />
            </g>
          );
        }
        if (u.x0 >= cx) {
          const poly = side(u.x0);
          return (
            <g key={`sf${u.x0}`}>
              <polygon points={pts(poly)} fill={WOOD.side} filter={u.kind === "post" ? "url(#tp-grain-v2)" : undefined} />
              <polygon points={pts(poly)} fill="url(#tp-side-r)" />
              <polygon points={pts(poly)} fill="url(#tp-sidefade)" />
            </g>
          );
        }
        return null;
      })}
    </>
  );
}

function ItemArt({ slot }: { slot: Slot }) {
  const it = slot.item;
  if (it.kind === "board") return <Snowboard skin={it.skin} />;
  return it.poles ? (
    <g>
      <g transform="translate(26 0)">
        <Poles />
      </g>
      <g transform="translate(-24 0)">
        <SkiPair skin={it.skin} />
      </g>
    </g>
  ) : (
    <g transform="translate(-3 0)">
      <SkiPair skin={it.skin} />
    </g>
  );
}

function GearLayer({ L, side }: { L: Layout; side: Gear }) {
  const s = k(GEAR_DEPTH);
  return (
    <>
      {L.slots
        .filter((sl) => sl.side === side)
        .map((sl) => {
          const [gx, gy] = L.P(sl.cx, FLOOR_IN, GEAR_DEPTH);
          return (
            <g key={sl.cx} transform={`translate(${gx.toFixed(1)} ${gy.toFixed(1)}) scale(${s.toFixed(4)})`}>
              <ellipse cx={0} cy={2} rx={footprint(sl.item) * 1.25} ry={10} fill="url(#tp-contact)" />
              <g filter="url(#tp-cast)" transform="translate(5 18)">
                <ItemArt slot={sl} />
              </g>
              <ItemArt slot={sl} />
            </g>
          );
        })}
    </>
  );
}

function GlowLayer({ L, side }: { L: Layout; side: Gear }) {
  const { P } = L;
  const [, by0] = P(POST, HEADER, D);
  const [, by1] = P(POST, FLOOR_IN, D);
  const id = `tp-clip-glow-${side}`;
  return (
    <>
      <clipPath id={id}>
        <rect x={POST} y={HEADER} width={L.W - 2 * POST} height={FLOOR_IN - HEADER} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        {L.slots
          .filter((s) => s.side === side)
          .map((s) => {
            const [lx] = P(s.cx, 0, D);
            return <rect key={s.cx} x={lx - 200} y={by0} width={400} height={(by1 - by0) * 1.7} fill="url(#tp-pool)" opacity={0.9} />;
          })}
      </g>
    </>
  );
}

function FrontLayer({ L }: { L: Layout }) {
  const { W } = L;
  return (
    <>
      <rect x={POST} y={FLOOR_IN} width={W - 2 * POST} height={LIP_BOTTOM - FLOOR_IN} fill={WOOD.lip} filter="url(#tp-grain-h)" />
      <rect x={POST} y={FLOOR_IN} width={W - 2 * POST} height={LIP_BOTTOM - FLOOR_IN} fill="url(#tp-front)" />
      <rect x={POST} y={FLOOR_IN} width={W - 2 * POST} height={2} fill="#a37d57" opacity={0.55} />
      <rect x={POST} y={LIP_BOTTOM} width={W - 2 * POST} height={BASE - LIP_BOTTOM} fill={WOOD.plinth} />
      <rect x={POST} y={LIP_BOTTOM} width={W - 2 * POST} height={5} fill="#000" opacity={0.45} />

      {L.uprights.map((u) => {
        const post = u.kind === "post";
        const y0 = HEADER;
        const y1 = post ? BASE : LIP_BOTTOM;
        const w = u.x1 - u.x0;
        return (
          <g key={u.x0}>
            <g transform={`translate(${u.x0} ${y0 - (u.x0 % 700)})`}>
              <rect y={u.x0 % 700} width={w} height={y1 - y0} fill={post ? WOOD.post : WOOD.upright} filter="url(#tp-grain-v)" />
            </g>
            <rect x={u.x0} y={y0} width={w} height={y1 - y0} fill="url(#tp-round)" />
            <rect x={u.x0} y={y0} width={w} height={y1 - y0} fill="url(#tp-front)" />
            <rect x={u.x0} y={y0} width={1.2} height={y1 - y0} fill="#e2bd92" opacity={0.25} />
          </g>
        );
      })}

      <rect x={-8} y={-14} width={W + 16} height={16} rx={2} fill="#3b2a1c" filter="url(#tp-grain-h)" />
      <rect x={-8} y={-14} width={W + 16} height={2} fill="#c49a6c" opacity={0.35} />
      <rect x={-2} y={0} width={W + 4} height={HEADER} fill={WOOD.header} filter="url(#tp-grain-h)" />
      <rect x={-2} y={0} width={W + 4} height={HEADER} fill="url(#tp-header)" />
      <rect x={18} y={HEADER - 16} width={W - 36} height={1.6} fill="#1a110a" opacity={0.7} />
      <rect x={18} y={HEADER - 14.4} width={W - 36} height={1} fill="#c49a6c" opacity={0.25} />
      <rect x={-2} y={HEADER - 2} width={W + 4} height={3} fill="#120b06" opacity={0.6} />
    </>
  );
}

export function Rack({
  L,
  width,
  hot,
  onHot,
  onPick,
}: {
  L: Layout;
  width: number;
  hot: Gear | null;
  onHot: (g: Gear | null) => void;
  onPick: (g: Gear) => void;
}) {
  const halves: { side: Gear; x0: number; x1: number; label: string; cta: string }[] = [
    { side: "ski", x0: -L.vbW, x1: L.split, label: "Skis", cta: "Ride skis" },
    { side: "snowboard", x0: L.split, x1: L.W + L.vbW, label: "Snowboards", cta: "Ride a snowboard" },
  ];
  const clampPct = (v: number) => Math.min(100, Math.max(0, v));
  const state = (g: Gear) => (hot === g ? "on" : hot ? "off" : "");
  return (
    <div className="rack-box" style={{ "--ratio": `${L.vbW / L.vbH}`, "--rw": `${width}px` } as CSSProperties}>
      <Layer L={L}>
        <BackLayer L={L} />
      </Layer>
      <Layer L={L} className={`rack-glow ${state("ski")}`}>
        <GlowLayer L={L} side="ski" />
      </Layer>
      <Layer L={L} className={`rack-glow ${state("snowboard")}`}>
        <GlowLayer L={L} side="snowboard" />
      </Layer>
      <Layer L={L} className={`rack-gear ${state("ski")}`}>
        <GearLayer L={L} side="ski" />
      </Layer>
      <Layer L={L} className={`rack-gear ${state("snowboard")}`}>
        <GearLayer L={L} side="snowboard" />
      </Layer>
      <Layer L={L}>
        <FrontLayer L={L} />
      </Layer>
      {halves.map((h) => {
        const left = clampPct(L.pctX(Math.max(h.x0, 0)));
        const right = clampPct(L.pctX(Math.min(h.x1, L.W)));
        return (
          <div
            key={`dim${h.side}`}
            className={`rack-dim ${state(h.side)}`}
            style={{ left: `${left}%`, width: `${right - left}%`, top: `${L.pctY(-14)}%`, bottom: 0 }}
          />
        );
      })}
      {halves.map((h) => {
        const left = clampPct(L.pctX(Math.max(h.x0, 0)));
        const right = clampPct(L.pctX(Math.min(h.x1, L.W)));
        return (
          <button
            key={h.side}
            type="button"
            className={`rack-half ${h.side} ${state(h.side)}`}
            style={{ left: `${left}%`, width: `${right - left}%` }}
            onPointerEnter={(e) => e.pointerType === "mouse" && onHot(h.side)}
            onPointerLeave={() => onHot(null)}
            onFocus={() => onHot(h.side)}
            onBlur={() => onHot(null)}
            onClick={() => onPick(h.side)}
            aria-label={h.cta}
          >
            <span className="rack-label" style={{ top: `${L.pctY(HEADER * 0.42)}%` }} aria-hidden="true">
              {h.label}
            </span>
            <span className="rack-cta" style={{ top: `${L.pctY((FLOOR_IN + LIP_BOTTOM) / 2)}%` }} aria-hidden="true">
              {h.cta}
              <svg viewBox="0 0 16 16" width="14" height="14">
                <path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </button>
        );
      })}
    </div>
  );
}
