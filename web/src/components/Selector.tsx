import { RiderStep } from "../rider/RiderStep";
import type { Content, Gear } from "../types";

const GEAR_LABEL: Record<Gear, string> = { ski: "Skis", snowboard: "Snowboard" };

function GearIcon({ gear }: { gear: Gear }) {
  return gear === "ski" ? (
    <svg viewBox="0 0 28 28" aria-hidden="true">
      <path d="M8 3c1.6 0 2.4 1 2.4 2.4V24c0 .8-.6 1.3-1.4 1.3h-1c-.8 0-1.4-.5-1.4-1.3V5.4C6.6 4 7 3 8 3Z" fill="currentColor" />
      <path d="M17 3c1.6 0 2.4 1 2.4 2.4V24c0 .8-.6 1.3-1.4 1.3h-1c-.8 0-1.4-.5-1.4-1.3V5.4C15.6 4 16 3 17 3Z" fill="currentColor" opacity=".7" />
      <rect x="5.4" y="12" width="6.2" height="4" rx="1" fill="#fff" opacity=".85" />
      <rect x="14.4" y="12" width="6.2" height="4" rx="1" fill="#fff" opacity=".65" />
    </svg>
  ) : (
    <svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="9" y="2" width="10" height="24" rx="5" fill="currentColor" />
      <rect x="7.5" y="8.5" width="13" height="3" rx="1.5" fill="#fff" opacity=".85" transform="rotate(-12 14 10)" />
      <rect x="7.5" y="16.5" width="13" height="3" rx="1.5" fill="#fff" opacity=".85" transform="rotate(6 14 18)" />
    </svg>
  );
}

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
  rider: string;
  feature: string;
  trick: string;
  onChangeGear: () => void;
  onRider: (id: string) => void;
  onChangeRider: () => void;
  onChangeFeature: () => void;
  onFeature: (f: string) => void;
  onTrick: (t: string) => void;
}) {
  const { content, gear, feature, trick } = props;
  return (
    <nav className="selector" aria-label="Choose a trick">
      <div className="step">
        <span className="step-label">1 · Gear</span>
        <button type="button" className="gear-current" onClick={props.onChangeGear} title="Back to the gear rack">
          <GearIcon gear={gear} />
          <span>{GEAR_LABEL[gear]}</span>
          <span className="gear-change">Change</span>
        </button>
      </div>
      <div className="step">
        <span className="step-label">2 · Rider</span>
        <RiderStep gear={gear} rider={props.rider} onRider={props.onRider} onPosters={props.onChangeRider} />
      </div>
      <div className="step">
        <span className="step-label">3 · Feature</span>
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
          <button type="button" className="park-view" onClick={props.onChangeFeature} title="Back to the park">
            Park view
          </button>
        </div>
      </div>
      <div className="step">
        <span className="step-label">4 · Trick</span>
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
