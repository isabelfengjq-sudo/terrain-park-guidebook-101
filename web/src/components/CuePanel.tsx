import { useEffect, useState } from "react";
import type { Content, Cue, Gear, Metric, PhaseId, Trick } from "../types";
import { PHASES, cueApplies } from "../types";
import { PHASE_LABEL } from "./Viewer";

function CueItem({ cue, metric }: { cue: Cue; metric?: Metric }) {
  return (
    <li>
      <span>{cue.text}</span>
      {metric && (
        <span className={`metric-tag ${metric.confidence}`} title={metric.definition}>
          {metric.confidence === "not_measurable_yet" ? `${metric.name}: not measurable yet` : `Measured: ${metric.name}`}
        </span>
      )}
    </li>
  );
}

/** Cues that span most of the trick are shown once; the rest open with the current phase. */
export function CuePanel(props: { content: Content; trick: Trick; gear: Gear; feature: string; phase: PhaseId }) {
  const { content, trick, gear, feature, phase } = props;
  const metrics = Object.fromEntries(content.metrics.map((m) => [m.id, m]));
  const cues = trick.cues.filter((c) => cueApplies(c, gear, feature));
  const throughout = cues.filter((c) => c.phase.length >= 3);
  const [pinned, setPinned] = useState<PhaseId | null>(null);
  useEffect(() => setPinned(null), [phase]);
  const open = pinned ?? phase;

  return (
    <div className="cues">
      <section className="cue-group always">
        <h3>
          Throughout
          <span className="goal">Hold these from the approach to the landing.</span>
        </h3>
        <ol>
          {throughout.map((c) => (
            <CueItem key={c.id} cue={c} metric={c.metric ? metrics[c.metric] : undefined} />
          ))}
        </ol>
      </section>
      {PHASES.map((p) => {
        const own = cues.filter((c) => c.phase.length < 3 && c.phase.includes(p));
        const goal = trick.phases.find((x) => x.id === p)?.goal;
        const isOpen = open === p;
        return (
          <section key={p} className={`cue-group ${p === phase ? "active" : ""} ${isOpen ? "open" : ""}`}>
            <button className="cue-head" aria-expanded={isOpen} onClick={() => setPinned(p)}>
              <span className="cue-title">
                {PHASE_LABEL[p]}
                <span className="count">{own.length}</span>
              </span>
              <span className="goal">{goal}</span>
            </button>
            {isOpen && (
              <ol>
                {own.map((c) => (
                  <CueItem key={c.id} cue={c} metric={c.metric ? metrics[c.metric] : undefined} />
                ))}
              </ol>
            )}
          </section>
        );
      })}
    </div>
  );
}
