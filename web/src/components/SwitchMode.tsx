import type { Gear, Trick } from "../types";

const ON: Record<Gear, string> = { ski: "on skis", snowboard: "on a snowboard" };

/** What carries over between skis and a snowboard for this trick, and what flips. */
export function SwitchMode({ trick, gear, onSwitch }: { trick: Trick; gear: Gear; onSwitch: (g: Gear) => void }) {
  const other: Gear = gear === "ski" ? "snowboard" : "ski";
  return (
    <div className="switch">
      <div className="card-head">
        <h2>Skis vs board</h2>
      </div>
      <p className="card-goal">Riding both? Here's what carries over for the {trick.name} and what changes.</p>
      <h3>Same on both</h3>
      <ul className="plain">
        {trick.switch_mode.same_on_both.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <h3>What changes</h3>
      <div className="compare">
        <div className="compare-row compare-head">
          <span />
          <span className={gear === "ski" ? "now" : ""}>Skis</span>
          <span className={gear === "snowboard" ? "now" : ""}>Board</span>
        </div>
        {trick.switch_mode.what_changes.map((r) => (
          <div className="compare-row" key={r.topic}>
            <span className="topic">{r.topic}</span>
            <span className={gear === "ski" ? "now" : ""}>{r.ski}</span>
            <span className={gear === "snowboard" ? "now" : ""}>{r.snowboard}</span>
          </div>
        ))}
      </div>
      <button type="button" className="card-action" onClick={() => onSwitch(other)}>
        Watch it {ON[other]}
      </button>
    </div>
  );
}
