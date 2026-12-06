// Third page: the trick itself. The park photo from the page before stays
// behind everything, softened; the rider plays inside a photo print, the
// phases run underneath as a strip of film, and the cues sit on an index card.
import "@fontsource/barlow-condensed/500.css";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/700-italic.css";
import "@fontsource/barlow-condensed/800-italic.css";
import { useCallback, useState } from "react";
import { CuePanel } from "../components/CuePanel";
import { Memo } from "../components/Memo";
import { Mistakes } from "../components/Mistakes";
import { SwitchMode } from "../components/SwitchMode";
import { Viewer } from "../components/Viewer";
import { FIGURE } from "../scene/FigureRider";
import { PLATE } from "../scenes/park/photo";
import type { Content, Feature, Gear, MotionFile, PhaseId, SkeletonSpec, Trick } from "../types";
import "../scenes/photo.css";
import "./guide.css";

const REPO = "https://github.com/isabelfengjq-sudo/terrain-park-guidebook-101";

// One still of the rider per phase, rendered from the 3D viewer (side view).
const FRAMES = import.meta.glob<string>("./stills/*.webp", { eager: true, import: "default" });
const framesFor = (gear: Gear, feature: string) =>
  Object.fromEntries(
    (["approach", "takeoff", "slide", "exit"] as PhaseId[]).map((p) => [p, FRAMES[`./stills/${gear}-${feature}-${p}.webp`]]),
  ) as Partial<Record<PhaseId, string>>;

type Tab = "cues" | "mistakes" | "switch" | "before";
const TABS: [Tab, string][] = [
  ["cues", "Cues"],
  ["mistakes", "Mistakes"],
  ["switch", "Skis vs board"],
  ["before", "Before you try it"],
];

const GEAR_LABEL: Record<Gear, string> = { ski: "Skis", snowboard: "Snowboard" };
const FEATURE_SHORT: Record<string, string> = { flat_box: "Box", tube: "Tube" };

function Before({ trick, feature }: { trick: Trick; feature: Feature }) {
  return (
    <div className="before">
      <div className="card-head">
        <h2>Before you try it</h2>
      </div>
      <h3>You should already</h3>
      <ul className="plain">
        {trick.prerequisites.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <h3>About the {feature.name.toLowerCase()}</h3>
      <p>{feature.why_it_matters}</p>
      <ul className="plain">
        {feature.rider_checks.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
    </div>
  );
}

export function Guide(props: {
  content: Content;
  skeleton: SkeletonSpec;
  motion: MotionFile | null;
  gear: Gear;
  trick: Trick;
  feature: Feature;
  onChangeGear: () => void;
  onChangeFeature: () => void;
  onGear: (g: Gear) => void;
}) {
  const { content, skeleton, motion, gear, trick, feature } = props;
  const [phase, setPhase] = useState<PhaseId>("approach");
  const [tab, setTab] = useState<Tab>("cues");
  const onPhase = useCallback((p: PhaseId) => setPhase(p), []);
  const ready = motion && motion.meta.gear === gear && motion.meta.feature === feature.id;

  return (
    <div className="guide">
      <div className="guide-bg" aria-hidden="true">
        <div className="guide-plate" style={{ backgroundImage: `url("${PLATE.src}")` }} />
        <div className="guide-shade" />
        <div className="film">
          <div className="film-wash" />
          <div className="film-leak" />
          <div className="film-grain" />
        </div>
      </div>

      <div className="guide-page">
        <header className="guide-top">
          <button type="button" className="photo-brand" onClick={props.onChangeGear} title="Back to the lodge">
            Terrain Park 101
          </button>
          <nav className="guide-change" aria-label="Change your pick">
            <button type="button" className="photo-link" onClick={props.onChangeGear} title="Back to the gear rack">
              {GEAR_LABEL[gear]} · Change
            </button>
            <button type="button" className="photo-link" onClick={props.onChangeFeature} title="Back to the park">
              {FEATURE_SHORT[feature.id] ?? feature.name} · Change
            </button>
          </nav>
        </header>

        <main className="guide-main">
          <div className="guide-stage">
            <div className="guide-title">
              <h1>{trick.name}</h1>
              <p>
                On the {feature.name.toLowerCase()}, {gear === "ski" ? "on skis" : "on a snowboard"}
              </p>
            </div>
            {ready ? (
              <Viewer
                skeleton={skeleton}
                motion={motion}
                gear={gear}
                figure={FIGURE[gear]}
                frames={framesFor(gear, feature.id)}
                onPhase={onPhase}
              />
            ) : (
              <div className="print print-loading">
                <div className="print-photo">Loading the rider…</div>
              </div>
            )}
          </div>

          <aside className="guide-side">
            <div className="card-tabs" role="tablist" aria-label="What the card shows">
              {TABS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  className={tab === id ? "on" : ""}
                  onClick={() => setTab(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="card" role="tabpanel">
              {tab === "cues" && <CuePanel trick={trick} gear={gear} feature={feature.id} phase={phase} />}
              {tab === "mistakes" && <Mistakes content={content} trick={trick} feature={feature} />}
              {tab === "switch" && <SwitchMode trick={trick} gear={gear} onSwitch={props.onGear} />}
              {tab === "before" && <Before trick={trick} feature={feature} />}
            </div>
            <Memo trick={trick.id} gear={gear} example={trick.memo_example?.notes[0]} />
          </aside>
        </main>

        <footer className="guide-foot">
          <p>
            The rider moves on a body rig: each trick is built from its cues and checked against filmed riders. This
            guide is a practice aid, not a lesson. Ride within your ability.
          </p>
          <a href={REPO} target="_blank" rel="noreferrer">
            How it's built
          </a>
        </footer>
      </div>
    </div>
  );
}
