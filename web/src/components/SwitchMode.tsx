import type { Gear, Trick } from "../types";

export function SwitchMode({ trick, gear, onSwitch }: { trick: Trick; gear: Gear; onSwitch: (g: Gear) => void }) {
  const other: Gear = gear === "ski" ? "snowboard" : "ski";
  const label = (g: Gear) => (g === "ski" ? "Skis" : "Snowboard");
  return (
    <div className="switch">
      <p className="lead">
        Switching gear mid-day? Here's what carries over and what flips for the {trick.name}.
      </p>
      <h3>Same on both</h3>
      <ul className="same">
        {trick.switch_mode.same_on_both.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <h3>What changes</h3>
      <div className="compare">
        <div className="compare-row compare-head">
          <span />
          <span className={gear === "ski" ? "now" : ""}>Skis</span>
          <span className={gear === "snowboard" ? "now" : ""}>Snowboard</span>
        </div>
        {trick.switch_mode.what_changes.map((r) => (
          <div className="compare-row" key={r.topic}>
            <span className="topic">{r.topic}</span>
            <span className={gear === "ski" ? "now" : ""}>{r.ski}</span>
            <span className={gear === "snowboard" ? "now" : ""}>{r.snowboard}</span>
          </div>
        ))}
      </div>
      <button className="primary" onClick={() => onSwitch(other)}>
        Switch to {label(other).toLowerCase()}
      </button>
    </div>
  );
}
