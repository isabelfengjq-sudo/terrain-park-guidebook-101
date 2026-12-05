import type { Content, Gear } from "../types";

const GEAR_LABEL: Record<Gear, string> = { ski: "Skis", snowboard: "Snowboard" };

function FeatureIcon({ id }: { id: string }) {
  return id === "tube" ? (
    <svg viewBox="0 0 64 28" aria-hidden="true">
      <rect x="4" y="5" width="56" height="12" rx="6" fill="currentColor" />
      <rect x="14" y="16" width="5" height="9" fill="currentColor" opacity=".7" />
      <rect x="46" y="16" width="5" height="9" fill="currentColor" opacity=".7" />
    </svg>
  ) : (
    <svg viewBox="0 0 64 28" aria-hidden="true">
      <rect x="4" y="9" width="56" height="12" rx="1.5" fill="currentColor" opacity=".7" />
      <rect x="4" y="7" width="56" height="3" fill="currentColor" />
    </svg>
  );
}

export function Selector(props: {
  content: Content;
  gear: Gear;
  feature: string;
  trick: string;
  onGear: (g: Gear) => void;
  onFeature: (f: string) => void;
  onTrick: (t: string) => void;
}) {
  const { content, gear, feature, trick } = props;
  return (
    <nav className="selector" aria-label="Choose a trick">
      <div className="step">
        <span className="step-label">1 · Gear</span>
        <div className="segmented">
          {(["ski", "snowboard"] as Gear[]).map((g) => (
            <button key={g} className={gear === g ? "active" : ""} onClick={() => props.onGear(g)}>
              {GEAR_LABEL[g]}
            </button>
          ))}
        </div>
      </div>
      <div className="step">
        <span className="step-label">2 · Feature</span>
        <div className="feature-cards">
          {content.features.map((f) => (
            <button
              key={f.id}
              className={`feature-card ${feature === f.id ? "active" : ""}`}
              onClick={() => props.onFeature(f.id)}
            >
              <FeatureIcon id={f.id} />
              <span>{f.name}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="step">
        <span className="step-label">3 · Trick</span>
        <div className="segmented">
          {content.tricks.map((t) => (
            <button key={t.id} className={trick === t.id ? "active" : ""} onClick={() => props.onTrick(t.id)}>
              {t.name}
            </button>
          ))}
          <button disabled title="Boardslides, 270s and more are on the roadmap">
            More soon
          </button>
        </div>
      </div>
    </nav>
  );
}
