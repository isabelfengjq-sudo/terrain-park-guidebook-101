// A full-screen "photograph" with two things to pick in its bottom corners.
// The picture is a 3D render graded like film (see art/photo). The two picks
// are separate cut-outs so they can hold the corners on any screen shape.
// Picking one closes the camera's aperture on it, then calls onPick.
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700-italic.css";
import "@fontsource/barlow-condensed/800-italic.css";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import "./photo.css";

export interface PickImage {
  src: string;
  glow: string;
  ratio: number;
}

export interface PickItem<T extends string> {
  value: T;
  label: string;
  cta: string;
  img: PickImage;
}

export interface Plate {
  src: string;
  srcSet: string;
  placeholder: string;
}

export function useReducedMotion() {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduce, setReduce] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setReduce(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduce;
}

/** A point-and-shoot camera date stamp, like '98 12 5. */
export function dateStamp(d = new Date()) {
  return `'${String(d.getFullYear()).slice(2)} ${d.getMonth() + 1} ${d.getDate()}`;
}

const SIDES = ["left", "right"] as const;
const IRIS: Record<(typeof SIDES)[number], [string, string]> = { left: ["20%", "78%"], right: ["80%", "78%"] };

export function PhotoPicker<T extends string>({
  scene,
  plate,
  items,
  title,
  subtitle,
  brand,
  action,
  onPick,
}: {
  /** Names the page, for the few layout tweaks one photo needs. */
  scene: string;
  plate: Plate;
  items: [PickItem<T>, PickItem<T>];
  title: string;
  subtitle: string;
  brand: ReactNode;
  action: ReactNode;
  onPick: (v: T) => void;
}) {
  const still = useReducedMotion();
  const [hot, setHot] = useState<T | null>(null);
  const [leaving, setLeaving] = useState<T | null>(null);
  const [loaded, setLoaded] = useState(false);

  const pick = (v: T) => {
    if (leaving) return;
    if (still) return onPick(v);
    setHot(v);
    setLeaving(v);
    window.setTimeout(() => onPick(v), 900);
  };
  const state = (v: T) => (hot === v ? "on" : hot ? "off" : "");
  const leavingSide = SIDES[items.findIndex((it) => it.value === leaving)];
  const iris = leavingSide ? IRIS[leavingSide] : ["50%", "50%"];

  return (
    <div className="photo-shell">
      <div
        className={`photo photo-${scene} ${leaving ? "leaving" : ""} ${still ? "still" : ""} ${loaded ? "loaded" : ""}`}
        style={{ "--ix": iris[0], "--iy": iris[1] } as CSSProperties}
      >
        <div className="photo-world">
          <div className="plate-wrap">
            <div className="plate-blur" style={{ backgroundImage: `url("${plate.placeholder}")` }} />
            <img
              className="plate"
              src={plate.src}
              srcSet={plate.srcSet}
              sizes="100vw"
              alt=""
              decoding="async"
              fetchPriority="high"
              onLoad={() => setLoaded(true)}
            />
          </div>
          {items.map((it, i) => (
            <button
              key={it.value}
              type="button"
              className={`pick pick-${SIDES[i]} ${state(it.value)}`}
              style={{ "--ratio": it.img.ratio } as CSSProperties}
              onPointerEnter={(e) => e.pointerType === "mouse" && !leaving && setHot(it.value)}
              onPointerLeave={() => !leaving && setHot(null)}
              onFocus={() => !leaving && setHot(it.value)}
              onBlur={() => !leaving && setHot(null)}
              onClick={() => pick(it.value)}
              aria-label={it.cta}
            >
              <img className="pick-img" src={it.img.src} alt="" decoding="async" draggable={false} />
              <img className="pick-glow" src={it.img.glow} alt="" decoding="async" draggable={false} />
              <span className="pick-label" aria-hidden="true">
                <span className="tape">{it.label}</span>
                <span className="cta">
                  {it.cta}
                  <svg viewBox="0 0 16 16" width="13" height="13">
                    <path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              </span>
            </button>
          ))}
        </div>
        <header className="photo-top">
          {brand}
          {action}
        </header>
        <div className="photo-title">
          <h1>{title}</h1>
          <p>{subtitle}</p>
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
