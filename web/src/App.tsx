import { useCallback, useEffect, useState } from "react";
import { CuePanel } from "./components/CuePanel";
import { Memo } from "./components/Memo";
import { Mistakes } from "./components/Mistakes";
import { Selector } from "./components/Selector";
import { SwitchMode } from "./components/SwitchMode";
import { Viewer } from "./components/Viewer";
import { loadContent, loadMotion, loadSkeleton } from "./data";
import { RiderPicker } from "./rider/RiderPicker";
import { riderById, riderFor } from "./rider/riders";
import { Lodge } from "./scenes/Lodge";
import { Park } from "./scenes/Park";
import type { Content, Gear, MotionFile, PhaseId, SkeletonSpec } from "./types";

type Tab = "cues" | "switch" | "more";

// The URL says which page you are on: no gear is the lodge (pick your gear),
// gear alone is the poster wall (pick your rider), gear and rider is the park
// (pick your feature), and a feature opens the guide. A guide link without a
// rider still opens the guide, with the gear's default rider.
function readUrl(prev?: { trick: string }) {
  const p = new URLSearchParams(window.location.search);
  const g = p.get("gear");
  const gear = (g === "ski" || g === "snowboard" ? g : null) as Gear | null;
  const r = riderById(p.get("rider"));
  return {
    gear,
    rider: gear && r?.gear === gear ? r.id : null,
    feature: p.get("feature"),
    trick: p.get("trick") ?? prev?.trick ?? "fifty_fifty",
  };
}

type Params = { gear?: Gear; rider?: string; feature?: string };

export default function App() {
  const [content, setContent] = useState<Content | null>(null);
  const [skeleton, setSkeleton] = useState<SkeletonSpec | null>(null);
  const [motion, setMotion] = useState<MotionFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [{ gear, rider, feature, trick }, setSel] = useState(() => readUrl());
  const [phase, setPhase] = useState<PhaseId>("approach");
  const [tab, setTab] = useState<Tab>("cues");

  useEffect(() => {
    Promise.all([loadContent(), loadSkeleton()])
      .then(([c, s]) => {
        setContent(c);
        setSkeleton(s);
      })
      .catch((e) => setError(String(e)));
  }, []);

  useEffect(() => {
    // Back and forward move between the lodge, the park and the guide.
    const onPop = () => setSel((s) => readUrl(s));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // In the guide the figure is the picked rider, or the gear's default one.
  const figure = gear ? riderFor(gear, rider).id : null;

  useEffect(() => {
    if (!gear || !feature || !figure) return;
    const url = new URL(window.location.href);
    url.searchParams.set("gear", gear);
    url.searchParams.set("rider", figure);
    url.searchParams.set("feature", feature);
    url.searchParams.set("trick", trick);
    window.history.replaceState(window.history.state, "", url);
  }, [gear, figure, feature, trick]);

  useEffect(() => {
    if (!gear || !feature) return;
    const entry = content?.motions[`${trick}/${gear}/${feature}`];
    if (entry) loadMotion(entry.file).then(setMotion).catch((e) => setError(String(e)));
  }, [content, gear, feature, trick]);

  const onPhase = useCallback((p: PhaseId) => setPhase(p), []);

  const go = useCallback((params: Params, state: object | null) => {
    const url = new URL(window.location.href);
    url.search = "";
    if (params.gear) url.searchParams.set("gear", params.gear);
    if (params.rider) url.searchParams.set("rider", params.rider);
    if (params.feature) url.searchParams.set("feature", params.feature);
    window.history.pushState(state, "", url);
    setSel((s) => ({ ...s, gear: params.gear ?? null, rider: params.rider ?? null, feature: params.feature ?? null }));
    window.scrollTo(0, 0);
  }, []);

  // Lodge -> poster wall -> park -> guide. Going back a step uses the
  // browser's history when we came that way, so Back and our own buttons agree.
  const pickGear = useCallback((g: Gear) => go({ gear: g }, { fromLodge: true }), [go]);
  const pickRider = useCallback(
    (r: string) => {
      if (!gear) return;
      // Came from the guide's Posters button: go straight back to the same feature.
      const resume = window.history.state?.resume;
      go({ gear, rider: r, feature: typeof resume === "string" ? resume : undefined }, { fromRiders: true });
    },
    [go, gear],
  );
  const pickFeature = useCallback(
    (f: string) => gear && go({ gear, rider: rider ?? undefined, feature: f }, { fromPark: true }),
    [go, gear, rider],
  );

  const toLodge = useCallback(() => {
    if (!rider && !feature && window.history.state?.fromLodge) {
      window.history.back();
      return;
    }
    go({}, null);
  }, [go, rider, feature]);

  const toRiders = useCallback(() => {
    if (!feature && window.history.state?.fromRiders) {
      window.history.back();
      return;
    }
    if (gear) go({ gear }, feature ? { resume: feature } : null);
  }, [go, gear, feature]);

  const toPark = useCallback(() => {
    if (window.history.state?.fromPark) {
      window.history.back();
      return;
    }
    if (gear) go({ gear, rider: figure ?? undefined }, null);
  }, [go, gear, figure]);

  if (!gear) return <Lodge onPick={pickGear} />;
  if (!rider && !feature) return <RiderPicker gear={gear} onPick={pickRider} onChangeGear={toLodge} />;
  if (!feature) return <Park gear={gear} rider={rider} onPick={pickFeature} onChangeGear={toLodge} onChangeRider={toRiders} />;
  if (error) return <div className="state">Something went wrong loading the guide: {error}</div>;
  if (!content || !skeleton) return <div className="state">Loading the park…</div>;

  const trickData = content.tricks.find((t) => t.id === trick) ?? content.tricks[0];
  const featureData = content.features.find((f) => f.id === feature) ?? content.features[0];
  const ready = motion && motion.meta.gear === gear && motion.meta.feature === feature;

  return (
    <div className="app">
      <header className="top">
        <button type="button" className="brand" onClick={toLodge} title="Back to the gear rack">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M3 27 16 5l13 22z" fill="currentColor" />
            <path d="M12 12.5 16 5l4 7.5-2 1-2-2-2 2z" fill="#fff" />
          </svg>
          <div>
            <h1>Terrain Park 101</h1>
            <p>Refresh the trick before you drop in.</p>
          </div>
        </button>
        <a className="repo" href="https://github.com/isabelfengjq-sudo/terrain-park-guidebook-101" target="_blank" rel="noreferrer">
          How it's built
        </a>
      </header>

      <Selector
        content={content}
        gear={gear}
        rider={figure ?? ""}
        feature={feature}
        trick={trick}
        onChangeGear={toLodge}
        onRider={(r) => setSel((s) => ({ ...s, rider: r }))}
        onChangeRider={toRiders}
        onChangeFeature={toPark}
        onFeature={(f) => setSel((s) => ({ ...s, feature: f }))}
        onTrick={(t) => setSel((s) => ({ ...s, trick: t }))}
      />

      <main className="layout">
        <div className="stage">
          <div className="title-row">
            <h2>
              {trickData.name} <span className="muted">on a {featureData.name.toLowerCase()}</span>
            </h2>
            <span className="pill">{gear === "ski" ? "Skis" : "Snowboard"}</span>
          </div>
          {ready ? (
            <Viewer skeleton={skeleton} motion={motion} gear={gear} figure={figure} onPhase={onPhase} />
          ) : (
            <div className="viewer placeholder">Loading motion…</div>
          )}
        </div>

        <aside className="side">
          <Memo trick={trickData.id} gear={gear} example={trickData.memo_example?.notes[0]} />
          <div className="tabs" role="tablist">
            {(
              [
                ["cues", "Cues"],
                ["switch", "Switch mode"],
                ["more", "Mistakes & safety"],
              ] as [Tab, string][]
            ).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </div>
          <div className="tab-body">
            {tab === "cues" && <CuePanel content={content} trick={trickData} gear={gear} feature={feature} phase={phase} />}
            {tab === "switch" && (
              <SwitchMode trick={trickData} gear={gear} onSwitch={(g) => setSel((s) => ({ ...s, gear: g, rider: null }))} />
            )}
            {tab === "more" && <Mistakes content={content} trick={trickData} feature={featureData} />}
          </div>
        </aside>

        <div className="about">
          <div>
            <h3>About the {featureData.name.toLowerCase()}</h3>
            <p>{featureData.why_it_matters}</p>
            <ul>
              {featureData.rider_checks.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Before you try it</h3>
            <ul>
              {trickData.prerequisites.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        </div>
      </main>

      <footer className="foot">
        <p>
          The riders move on a body rig: each trick is built from its cues and checked against filmed riders. This
          guide is a practice aid, not a lesson: ride within your ability.
        </p>
      </footer>
    </div>
  );
}
