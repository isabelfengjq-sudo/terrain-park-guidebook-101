import { trackAt } from "../scene/TechniqueOverlay";
import type { Gear, Technique } from "../types";

const pct = (x: number) => Math.round(x * 100);

function Bar(props: { left: string; right: string; value: number | null; zone?: [number, number]; readout: string }) {
  const { left, right, value, zone, readout } = props;
  return (
    <div className="tech-bar">
      <span className="tech-end">{left}</span>
      <div className="tech-track">
        {zone && <div className="tech-zone" style={{ left: `${zone[0] * 100}%`, width: `${(zone[1] - zone[0]) * 100}%` }} />}
        <div className="tech-mid" />
        {value !== null && <div className="tech-marker" style={{ left: `${value * 100}%` }} />}
      </div>
      <span className="tech-end">{right}</span>
      <span className="tech-readout">{value === null ? "in the air" : readout}</span>
    </div>
  );
}

/** Where the weight is right now: front and back, and across the gear. */
export function TechniqueHud({ tech, fps, time, gear }: { tech: Technique; fps: number; time: number; gear: Gear }) {
  const fa = trackAt(tech.fore_aft, fps, time);
  const side = trackAt(tech.side, fps, time);
  const board = gear === "snowboard";
  return (
    <div className="tech-hud" aria-label="Where the weight is">
      {board ? (
        <>
          <Bar left="Back foot" right="Front foot" value={fa} zone={[0.42, 0.58]}
            readout={fa === null ? "" : `${100 - pct(fa)} / ${pct(fa)}`} />
          <Bar left="Heel edge" right="Toe edge" value={side} zone={[0.25, 0.8]}
            readout={side === null ? "" : side < 0.25 ? "on the heel edge" : side > 0.8 ? "on the toe edge" : "flat base"} />
        </>
      ) : (
        <>
          <Bar left="Heels" right="Toes" value={fa} zone={[0.6, 0.85]}
            readout={fa === null ? "" : fa < 0.45 ? "in the back seat" : fa > 0.9 ? "on the toes" : "over the balls of the feet"} />
          <Bar left="Left ski" right="Right ski" value={side} zone={[0.4, 0.6]}
            readout={side === null ? "" : `${100 - pct(side)} / ${pct(side)}`} />
        </>
      )}
    </div>
  );
}
