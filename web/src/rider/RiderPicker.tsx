// Between the gear and the feature: pick who rides. The page is an '80s-'90s ski poster (cream paper, a striped
// sunset over the range, ski tracks in the snow) with one poster per rider, under the same film as the photo pages.
// Picking a rider closes the aperture on its poster, starts loading its 3D model, then calls onPick.
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700-italic.css";
import "@fontsource/barlow-condensed/800-italic.css";
import { useLoader } from "@react-three/fiber";
import { useCallback, useRef, useState, type CSSProperties } from "react";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { figureUrl } from "../scene/FigureRider";
import { dateStamp, useReducedMotion } from "../scenes/PhotoPicker";
import "../scenes/photo.css";
import type { Gear } from "../types";
import { type Rider, ridersFor } from "./riders";
import "./riders.css";

const GEAR_LABEL: Record<Gear, string> = { ski: "Skis", snowboard: "Snowboard" };
const COUNT = ["", "One", "Two", "Three", "Four", "Five"];
const TILT = ["-1.4deg", "0.9deg", "-0.6deg"];

export function RiderPicker({
  gear,
  onPick,
  onChangeGear,
}: {
  gear: Gear;
  onPick: (rider: string) => void;
  onChangeGear: () => void;
}) {
  const riders = ridersFor(gear);
  const still = useReducedMotion();
  const page = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const [hot, setHot] = useState<string | null>(null);
  const [shown, setShown] = useState(0);
  const [leaving, setLeaving] = useState<{ id: string; x: number; y: number } | null>(null);

  const pick = (r: Rider, el: HTMLElement) => {
    if (leaving) return;
    // The model is ~2 MB: start it now, while the iris closes and the park loads.
    useLoader.preload(GLTFLoader, figureUrl(r.id));
    if (still) return onPick(r.id);
    const box = el.querySelector(".poster")?.getBoundingClientRect() ?? el.getBoundingClientRect();
    const at = page.current?.getBoundingClientRect();
    setHot(r.id);
    setLeaving({ id: r.id, x: box.left + box.width / 2 - (at?.left ?? 0), y: box.top + box.height / 2 - (at?.top ?? 0) });
    window.setTimeout(() => onPick(r.id), 900);
  };
  const state = (id: string) => (hot === id ? "on" : hot ? "off" : "");

  // On phones the posters slide sideways; the dots follow the one in the middle.
  const onScroll = useCallback(() => {
    const el = row.current;
    if (!el) return;
    const mid = el.scrollLeft + el.clientWidth / 2;
    const off = Array.from(el.children, (c) => {
      const b = c as HTMLElement;
      return Math.abs(b.offsetLeft + b.offsetWidth / 2 - mid);
    });
    setShown(off.indexOf(Math.min(...off)));
  }, []);
  const showPoster = (i: number) =>
    (row.current?.children[i] as HTMLElement | undefined)?.scrollIntoView({
      behavior: still ? "auto" : "smooth",
      inline: "center",
      block: "nearest",
    });
  const who = gear === "ski" ? "skiers" : "snowboarders";

  return (
    <div className="riders-shell">
      <div
        ref={page}
        className={`riders riders-${gear} ${leaving ? "leaving" : ""} ${still ? "still" : ""}`}
        style={{ "--n": riders.length, "--ix": `${leaving?.x ?? 0}px`, "--iy": `${leaving?.y ?? 0}px` } as CSSProperties}
      >
        <div className="riders-paper" aria-hidden="true" />
        <PosterScene />

        <header className="riders-top">
          <button type="button" className="riders-brand" onClick={onChangeGear} title="Back to the lodge">
            Terrain Park 101
          </button>
          <button type="button" className="riders-link" onClick={onChangeGear} title="Back to the gear rack">
            {GEAR_LABEL[gear]} · Change
          </button>
        </header>

        <div className="riders-title">
          <h1>Pick your rider</h1>
          <p>
            {COUNT[riders.length] ?? riders.length} {who} · '80s to '90s
          </p>
        </div>

        <div className="riders-row" ref={row} onScroll={onScroll}>
          {riders.map((r, i) => (
            <button
              key={r.id}
              type="button"
              className={`rider ${state(r.id)}`}
              style={
                {
                  "--tilt": TILT[i % TILT.length],
                  "--name": r.ink.name,
                  "--offset": r.ink.offset,
                  "--band": r.ink.band,
                  "--band-text": r.ink.bandText,
                  // Fill the poster's width with the name, up to a cap for short ones.
                  "--fit": `${Math.min(27, 92 / (r.name.length * 0.52)).toFixed(2)}cqw`,
                } as CSSProperties
              }
              onPointerEnter={(e) => e.pointerType === "mouse" && !leaving && setHot(r.id)}
              onPointerLeave={() => !leaving && setHot(null)}
              onFocus={() => !leaving && setHot(r.id)}
              onBlur={() => !leaving && setHot(null)}
              onClick={(e) => pick(r, e.currentTarget)}
              aria-label={`Ride with ${r.name}: ${r.title}, ${r.era}, shown throwing a ${r.trick}`}
            >
              <span className="poster" aria-hidden="true">
                <span className="poster-photo">
                  <img src={r.portrait} alt="" decoding="async" draggable={false} />
                  <span className="poster-mark">Park 101</span>
                  <span className="poster-season">{r.season}</span>
                  <span className="poster-trick">{r.trick}</span>
                </span>
                <span className="poster-name">{r.name}</span>
                <span className="poster-band">
                  <span>{r.era}</span>
                  <span className="poster-bar">
                    {r.swatches.map((c) => (
                      <i key={c} style={{ background: c }} />
                    ))}
                  </span>
                </span>
              </span>
              <span className="rider-cta" aria-hidden="true">
                Ride with {r.name}
                <svg viewBox="0 0 16 16" width="13" height="13">
                  <path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </button>
          ))}
        </div>

        <div className="riders-dots" role="group" aria-label="Riders">
          {riders.map((r, i) => (
            <button
              key={r.id}
              type="button"
              className={shown === i ? "on" : ""}
              onClick={() => showPoster(i)}
              aria-label={`Show ${r.name}`}
              aria-current={shown === i}
            />
          ))}
        </div>

        <div className="film" aria-hidden="true">
          <div className="film-wash" />
          <div className="film-leak" />
          <div className="film-grain" />
          <div className="film-vignette" />
        </div>
        <div className="date-stamp" aria-hidden="true">
          {dateStamp()}
        </div>
      </div>
    </div>
  );
}

// ---------- the poster's own picture: a striped sunset, two ranges, pines and ski tracks ----------

type Pt = [number, number];

/** Mountain range outline (peaks and saddles, left to right) closed down to the ground line. */
function range(pts: Pt[], ground: number) {
  return `M${pts[0][0]},${ground} ${pts.map(([x, y]) => `L${x},${y}`).join(" ")} L${pts[pts.length - 1][0]},${ground}Z`;
}

/** Snow caps: each peak gets a cap that runs a share of the way down both slopes, with a jagged lower edge. */
function caps(pts: Pt[], share = 0.34) {
  const out: string[] = [];
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i];
    const [lx, ly] = pts[i - 1];
    const [rx, ry] = pts[i + 1];
    if (y >= ly || y >= ry) continue;
    const at = (px: number, py: number, t: number): Pt => [x + (px - x) * t, y + (py - y) * t];
    const l = at(lx, ly, share);
    const r = at(rx, ry, share);
    const m1 = at(lx, ly, share * 0.55);
    const m2 = at(rx, ry, share * 0.6);
    const mid: Pt = [(l[0] + r[0]) / 2, Math.max(l[1], r[1]) - (r[1] - y) * 0.15];
    const zig = [l, [m1[0] + 6, m1[1] + 16], mid, [m2[0] - 4, m2[1] + 14], r] as Pt[];
    out.push(`M${x},${y} ${zig.map(([a, b]) => `L${a.toFixed(1)},${b.toFixed(1)}`).join(" ")}Z`);
  }
  return out.join(" ");
}

/** A small pine: three stacked triangles on a trunk. */
function pine(x: number, base: number, h: number) {
  const w = h * 0.42;
  const tier = (top: number, bottom: number, half: number) => `M${x},${top} L${x + half},${bottom} L${x - half},${bottom}Z`;
  return [
    tier(base - h, base - h * 0.55, w * 0.55),
    tier(base - h * 0.78, base - h * 0.28, w * 0.78),
    tier(base - h * 0.55, base - h * 0.06, w),
    `M${x - h * 0.04},${base - h * 0.08} h${h * 0.08} v${h * 0.08} h${-h * 0.08}Z`,
  ].join(" ");
}

const FAR: Pt[] = [
  [-20, 520], [70, 470], [150, 498], [250, 418], [330, 470], [420, 400], [520, 462], [610, 430], [700, 476], [800, 438],
  [890, 480], [1000, 404], [1090, 458], [1190, 392], [1280, 452], [1370, 420], [1460, 470], [1540, 430], [1620, 470],
];
const NEAR: Pt[] = [
  [-20, 590], [60, 548], [150, 470], [240, 540], [330, 500], [420, 572], [520, 520], [600, 566], [700, 532], [800, 560],
  [900, 528], [1000, 566], [1090, 500], [1180, 556], [1270, 470], [1370, 536], [1450, 494], [1540, 552], [1620, 530],
];
const PINES: [number, number, number][] = [
  [58, 700, 74], [102, 712, 92], [150, 706, 66], [188, 720, 54], [1420, 712, 70], [1468, 704, 96], [1518, 716, 62], [1556, 724, 50],
];
const STRIPES = [
  [372, 7], [398, 10], [426, 13], [456, 16], [489, 19], [525, 23],
];

function PosterScene() {
  return (
    <svg className="riders-scene" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <defs>
        <linearGradient id="rp-sun" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd45c" />
          <stop offset="0.45" stopColor="#ff9a3c" />
          <stop offset="0.8" stopColor="#f0505f" />
          <stop offset="1" stopColor="#c93a7a" />
        </linearGradient>
        <mask id="rp-sun-cut">
          <rect width="1600" height="1000" fill="#fff" />
          {STRIPES.map(([y, h]) => (
            <rect key={y} x="0" y={y} width="1600" height={h} fill="#000" />
          ))}
        </mask>
      </defs>
      <circle className="riders-sun" cx="800" cy="330" r="245" fill="url(#rp-sun)" mask="url(#rp-sun-cut)" opacity="0.92" />
      <path d={range(FAR, 640)} fill="#9fb4dc" />
      <path d={caps(FAR, 0.3)} fill="#f7f0df" opacity="0.9" />
      <path d={range(NEAR, 660)} fill="#2b3a6b" />
      <path d={caps(NEAR)} fill="#f7f0df" />
      {/* the snowfield in front of the range */}
      <path d="M-20,640 C300,610 520,650 800,628 C1080,606 1300,646 1620,620 V1000 H-20Z" fill="#f4ead3" />
      <path d="M-20,640 C300,610 520,650 800,628 C1080,606 1300,646 1620,620" fill="none" stroke="#2b3a6b" strokeOpacity="0.25" strokeWidth="2" />
      <path d={PINES.map(([x, b, h]) => pine(x, b, h)).join(" ")} fill="#24493f" />
      {/* two pairs of ski tracks swinging down the snow */}
      <g fill="none" strokeLinecap="round">
        <path d="M-30,980 C180,900 120,820 330,760 S560,700 600,664" stroke="#d23a2b" strokeWidth="3.2" />
        <path d="M-30,996 C190,914 136,834 344,774 S572,712 614,676" stroke="#d23a2b" strokeWidth="3.2" />
        <path d="M1630,940 C1420,880 1500,800 1290,750 S1050,694 1010,662" stroke="#2b3a6b" strokeWidth="3" />
        <path d="M1630,956 C1410,894 1488,816 1276,764 S1038,706 996,674" stroke="#2b3a6b" strokeWidth="3" />
      </g>
    </svg>
  );
}
