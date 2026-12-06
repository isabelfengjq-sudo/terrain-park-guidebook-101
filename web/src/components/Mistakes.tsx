import type { Content, Feature, Trick } from "../types";

const PARK_SMART: Record<string, string> = {
  start_small: "Start small",
  make_a_plan: "Make a plan",
  always_look: "Always look",
  respect: "Respect",
  take_it_easy: "Take it easy",
};

export function Mistakes({ content, trick, feature }: { content: Content; trick: Trick; feature: Feature }) {
  const sourceIds = new Set([...trick.cues.flatMap((c) => c.sources), ...feature.sources, ...trick.safety.sources]);
  return (
    <div className="mistakes">
      <div className="card-head">
        <h2>Mistakes</h2>
      </div>
      <ul className="mistake-list">
        {trick.common_mistakes.map((m) => (
          <li key={m.mistake}>
            <strong>{m.mistake}</strong>
            <span>
              <em>Usually</em> {m.likely_cause}
            </span>
            <span>
              <em>Fix</em> {m.fix}
            </span>
          </li>
        ))}
      </ul>

      <h3>Park Smart</h3>
      <div className="smart">
        {trick.safety.park_smart.map((s) => (
          <span key={s} className="mini-tape">
            {PARK_SMART[s] ?? s}
          </span>
        ))}
      </div>
      <ul className="plain">
        {trick.safety.notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>

      <h3>Sources</h3>
      <ul className="plain sources">
        {[...sourceIds].map((id) => {
          const s = content.sources[id];
          if (!s) return null;
          return (
            <li key={id}>
              {s.url ? (
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.title}
                </a>
              ) : (
                s.title
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
