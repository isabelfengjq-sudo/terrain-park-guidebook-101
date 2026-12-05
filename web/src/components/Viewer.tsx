import { useEffect, useMemo, useRef, useState } from "react";
import { MotionClip } from "../motion";
import { FIGURES } from "../scene/FigureRider";
import { type CameraPreset, Scene, type PlaybackRefs } from "../scene/Scene";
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
const SPEEDS = [0.25, 0.5, 1];
const BADGE: Record<MotionFile["meta"]["source"]["kind"], string> = {
  stand_in: "Stand-in motion",
  rider_clip: "Rider motion",
  rider_template: "Rider motion",
  rig_reference: "Reference motion",
};

export function Viewer(props: {
  skeleton: SkeletonSpec;
  motion: MotionFile;
  gear: Gear;
  onPhase: (p: PhaseId) => void;
}) {
  const { skeleton, motion, gear, onPhase } = props;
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
  const [figureByGear, setFigureByGear] = useState<Record<Gear, string>>({ ski: "racer", snowboard: "dusk" });
  const figures = FIGURES[gear];
  const showFigure = Boolean(motion.meta.figure_clip);
  const phase = clip.phaseAt(time);

  // Restart the clip when the gear or feature changes.
  useEffect(() => {
    refs.time.current = 0;
    setPreset((p) => ({ ...p, nonce: p.nonce + 1 }));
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

  const source = motion.meta.source;

  return (
    <div className="viewer">
      <div className="viewer-canvas">
        <Scene
          skeleton={skeleton}
          clip={clip}
          gear={gear}
          refs={refs}
          preset={preset}
          figure={showFigure ? figureByGear[gear] : null}
        />
        <div className="viewer-badge" title={source.note}>
          {BADGE[source.kind]}
          {source.credits?.map((c) => (
            <span key={c.credit}>
              {" · "}
              <a href={c.url} target="_blank" rel="noreferrer" style={{ color: "inherit" }}>
                {c.credit}
              </a>
            </span>
          ))}
        </div>
        <div className="viewer-presets" role="group" aria-label="Camera view">
          {(Object.keys(PRESET_LABEL) as CameraPreset[]).map((p) => (
            <button
              key={p}
              className={preset.name === p ? "chip active" : "chip"}
              onClick={() => setPreset((s) => ({ name: p, nonce: s.nonce + 1 }))}
            >
              {PRESET_LABEL[p]}
            </button>
          ))}
        </div>
        {showFigure && (
          <div
            className="viewer-figures"
            role="group"
            aria-label="Rider"
            style={{ position: "absolute", bottom: 10, right: 10, display: "flex", gap: 6 }}
          >
            {figures.map((f) => (
              <button
                key={f.id}
                className={figureByGear[gear] === f.id ? "chip active" : "chip"}
                onClick={() => setFigureByGear((s) => ({ ...s, [gear]: f.id }))}
              >
                {f.title}
              </button>
            ))}
          </div>
        )}
        <div className="viewer-hint">Drag to rotate · pinch or scroll to zoom</div>
      </div>

      <div className="viewer-controls">
        <button className="play" onClick={togglePlay} aria-label={playing ? "Pause" : "Play"}>
          {playing ? "❚❚" : "▶"}
        </button>
        <div className="timeline">
          <div className="timeline-phases">
            {motion.phases.map((p) => (
              <button
                key={p.id}
                className={`phase-seg ${phase === p.id ? "active" : ""}`}
                style={{ flexGrow: p.end - p.start }}
                onClick={() => jumpTo(p.id)}
              >
                {PHASE_LABEL[p.id]}
              </button>
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={clip.duration}
            step={0.01}
            value={time}
            aria-label="Scrub through the trick"
            onChange={(e) => {
              refs.playing.current = false;
              setPlaying(false);
              seek(Number(e.target.value));
            }}
          />
        </div>
        <div className="speeds" role="group" aria-label="Playback speed">
          {SPEEDS.map((s) => (
            <button key={s} className={speed === s ? "chip active" : "chip"} onClick={() => changeSpeed(s)}>
              {s === 1 ? "1×" : `${s}×`}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export { PHASE_LABEL, PHASES };
