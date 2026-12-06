import { useEffect, useMemo, useRef, useState } from "react";
import { MotionClip } from "../motion";
import { type CameraPreset, Scene, type PlaybackRefs } from "../scene/Scene";
import { dateStamp } from "../scenes/PhotoPicker";
import type { Gear, MotionFile, PhaseId, SkeletonSpec } from "../types";
import { PHASES } from "../types";

const PHASE_LABEL: Record<PhaseId, string> = {
  approach: "Approach",
  takeoff: "Takeoff",
  slide: "Slide",
  exit: "Exit",
};
const PRESET_LABEL: Record<CameraPreset, string> = {
  side: "Side",
  angle: "45°",
  back: "Back",
  front: "Front",
};
const SPEEDS: [number, string][] = [
  [0.25, "¼×"],
  [0.5, "½×"],
  [1, "1×"],
];

function PlayIcon({ playing }: { playing: boolean }) {
  return playing ? (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <rect x="3.5" y="2.5" width="3" height="11" rx="0.8" fill="currentColor" />
      <rect x="9.5" y="2.5" width="3" height="11" rx="0.8" fill="currentColor" />
    </svg>
  ) : (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path d="M4.5 2.6v10.8c0 .5.5.8.9.5l8.2-5.4a.6.6 0 0 0 0-1L5.4 2.1c-.4-.3-.9 0-.9.5Z" fill="currentColor" />
    </svg>
  );
}

/**
 * The trick as a photo print: the 3D rider inside a print with a white border,
 * the playback controls in the print's bottom margin, and a strip of film
 * underneath with one frame per phase of the trick.
 */
export function Viewer(props: {
  skeleton: SkeletonSpec;
  motion: MotionFile;
  gear: Gear;
  /** The rider model that plays the clip when the motion names one. */
  figure: string | null;
  /** A still of each phase for the film strip. */
  frames: Partial<Record<PhaseId, string>>;
  onPhase: (p: PhaseId) => void;
}) {
  const { skeleton, motion, gear, figure, frames, onPhase } = props;
  const clip = useMemo(() => new MotionClip(motion), [motion]);
  const refs: PlaybackRefs = {
    time: useRef(0),
    playing: useRef(true),
    speed: useRef(0.5),
  };
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(0.5);
  const [time, setTime] = useState(0);
  const [preset, setPreset] = useState<{ name: CameraPreset; nonce: number }>({ name: "angle", nonce: 0 });
  const [dragged, setDragged] = useState(false);
  const showFigure = Boolean(motion.meta.figure_clip);
  const phase = clip.phaseAt(time);

  // Restart the clip when the gear or feature changes, and frame the rider
  // again once it has taken its first step on the new clip.
  useEffect(() => {
    refs.time.current = 0;
    setPreset((p) => ({ ...p, nonce: p.nonce + 1 }));
    const id = window.setTimeout(() => setPreset((p) => ({ ...p, nonce: p.nonce + 1 })), 250);
    return () => window.clearTimeout(id);
  }, [clip]);

  // Mirror the animation clock into React a few times a second for the controls.
  useEffect(() => {
    const id = window.setInterval(() => setTime(refs.time.current), 80);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => onPhase(phase), [phase, onPhase]);

  const togglePlay = () => {
    refs.playing.current = !refs.playing.current;
    setPlaying(refs.playing.current);
  };
  const seek = (t: number) => {
    refs.time.current = t;
    setTime(t);
  };
  const jumpTo = (p: PhaseId) => {
    seek(clip.phaseStart(p) + 0.001);
    refs.playing.current = false;
    setPlaying(false);
  };
  const changeSpeed = (s: number) => {
    refs.speed.current = s;
    setSpeed(s);
  };

  const progress = clip.duration ? (time / clip.duration) * 100 : 0;

  return (
    <div className="viewer">
      <figure className="print">
        <div className="print-photo" onPointerDown={() => setDragged(true)}>
          <Scene
            skeleton={skeleton}
            clip={clip}
            gear={gear}
            refs={refs}
            preset={preset}
            figure={showFigure ? figure : null}
          />
          <div className="print-film" aria-hidden="true">
            <div className="print-wash" />
            <div className="print-grain" />
            <div className="print-vignette" />
          </div>
          <div className="views" role="group" aria-label="Camera view">
            {(Object.keys(PRESET_LABEL) as CameraPreset[]).map((p) => (
              <button
                key={p}
                type="button"
                className={preset.name === p ? "on" : ""}
                aria-pressed={preset.name === p}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setPreset((s) => ({ name: p, nonce: s.nonce + 1 }))}
              >
                {PRESET_LABEL[p]}
              </button>
            ))}
          </div>
          <div className={`drag-hint ${dragged ? "gone" : ""}`} aria-hidden="true">
            Drag to turn the camera
          </div>
          <div className="print-stamp" aria-hidden="true">
            {dateStamp()}
          </div>
        </div>

        <div className="print-controls">
          <button type="button" className="play" onClick={togglePlay} aria-label={playing ? "Pause" : "Play"}>
            <PlayIcon playing={playing} />
          </button>
          <input
            className="scrub"
            type="range"
            min={0}
            max={clip.duration}
            step={0.01}
            value={time}
            style={{ "--p": `${progress}%` } as React.CSSProperties}
            aria-label="Scrub through the trick"
            onChange={(e) => {
              refs.playing.current = false;
              setPlaying(false);
              seek(Number(e.target.value));
            }}
          />
          <div className="speeds" role="group" aria-label="Playback speed">
            {SPEEDS.map(([s, label]) => (
              <button
                key={s}
                type="button"
                className={speed === s ? "on" : ""}
                aria-pressed={speed === s}
                onClick={() => changeSpeed(s)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </figure>

      <ol className="strip" aria-label="Phases of the trick">
        {motion.phases.map((p, i) => {
          const on = phase === p.id;
          const within = on ? Math.min(100, Math.max(0, ((time - p.start) / (p.end - p.start)) * 100)) : 0;
          return (
            <li key={p.id}>
              <button
                type="button"
                className={`frame ${on ? "on" : ""}`}
                aria-current={on ? "step" : undefined}
                onClick={() => jumpTo(p.id)}
              >
                {frames[p.id] && <img src={frames[p.id]} alt="" draggable={false} />}
                <span className="frame-no" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="frame-label">{PHASE_LABEL[p.id]}</span>
                {on && <span className="frame-progress" style={{ width: `${within}%` }} />}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export { PHASE_LABEL, PHASES };
