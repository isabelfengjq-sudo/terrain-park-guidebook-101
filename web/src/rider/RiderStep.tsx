// The guide's "Rider" step: swap riders in place, or go back to the poster wall.
import type { Gear } from "../types";
import { ridersFor } from "./riders";
import "./step.css";

export function RiderStep({
  gear,
  rider,
  onRider,
  onPosters,
}: {
  gear: Gear;
  rider: string;
  onRider: (id: string) => void;
  onPosters: () => void;
}) {
  return (
    <div className="rider-chips">
      {ridersFor(gear).map((r) => (
        <button
          key={r.id}
          type="button"
          className={`rider-chip ${rider === r.id ? "active" : ""}`}
          onClick={() => onRider(r.id)}
          title={`${r.title} · ${r.era}`}
          aria-pressed={rider === r.id}
        >
          <img src={r.portrait} alt="" decoding="async" />
          <span>{r.name}</span>
        </button>
      ))}
      <button type="button" className="park-view" onClick={onPosters} title="Back to the rider posters">
        Posters
      </button>
    </div>
  );
}
