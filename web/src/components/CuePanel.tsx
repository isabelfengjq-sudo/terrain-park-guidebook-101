import type { Gear, PhaseId, Trick } from "../types";
import { PHASES, cueApplies } from "../types";
import { PHASE_LABEL } from "./Viewer";

/**
 * The cue card follows the clip: it shows the cues for the phase that is
 * playing, plus the few that hold for the whole trick.
 */
export function CuePanel(props: { trick: Trick; gear: Gear; feature: string; phase: PhaseId }) {
  const { trick, gear, feature, phase } = props;
  const cues = trick.cues.filter((c) => cueApplies(c, gear, feature));
  const throughout = cues.filter((c) => c.phase.length >= 3);
  const own = cues.filter((c) => c.phase.length < 3 && c.phase.includes(phase));
  const goal = trick.phases.find((x) => x.id === phase)?.goal;

  return (
    <div className="cues" aria-live="polite">
      <div className="card-head">
        <h2>{PHASE_LABEL[phase]}</h2>
        <span className="card-count">
          {PHASES.indexOf(phase) + 1} of {PHASES.length}
        </span>
      </div>
      {goal && <p className="card-goal">{goal}</p>}
      <ol className="cue-list">
        {own.map((c) => (
          <li key={c.id}>{c.text}</li>
        ))}
      </ol>
      {throughout.length > 0 && (
        <div className="whole-way">
          <h3>The whole way</h3>
          <ul>
            {throughout.map((c) => (
              <li key={c.id}>{c.text}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
