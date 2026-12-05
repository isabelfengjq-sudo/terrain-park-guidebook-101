import { useCallback, useEffect, useState } from "react";
import { CuePanel } from "./components/CuePanel";
import { Memo } from "./components/Memo";
import { Mistakes } from "./components/Mistakes";
import { Selector } from "./components/Selector";
import { SwitchMode } from "./components/SwitchMode";
import { Viewer } from "./components/Viewer";
import { loadContent, loadMotion, loadSkeleton } from "./data";
import type { Content, Gear, MotionFile, PhaseId, SkeletonSpec } from "./types";

type Tab = "cues" | "switch" | "more";

function readUrl() {
  const p = new URLSearchParams(window.location.search);
  return {
    gear: (p.get("gear") === "snowboard" ? "snowboard" : "ski") as Gear,
    feature: p.get("feature") ?? "flat_box",
    trick: p.get("trick") ?? "fifty_fifty",
  };
}

export default function App() {
  const [content, setContent] = useState<Content | null>(null);
  const [skeleton, setSkeleton] = useState<SkeletonSpec | null>(null);
  const [motion, setMotion] = useState<MotionFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [{ gear, feature, trick }, setSel] = useState(readUrl);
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
    const url = new URL(window.location.href);
    url.searchParams.set("gear", gear);
    url.searchParams.set("feature", feature);
    url.searchParams.set("trick", trick);
    window.history.replaceState(null, "", url);
    const entry = content?.motions[`${trick}/${gear}/${feature}`];
    if (entry) loadMotion(entry.file).then(setMotion).catch((e) => setError(String(e)));
  }, [content, gear, feature, trick]);

  const onPhase = useCallback((p: PhaseId) => setPhase(p), []);

  if (error) return <div className="state">Something went wrong loading the guide: {error}</div>;
  if (!content || !skeleton) return <div className="state">Loading the park…</div>;

  const trickData = content.tricks.find((t) => t.id === trick) ?? content.tricks[0];
  const featureData = content.features.find((f) => f.id === feature) ?? content.features[0];
  const ready = motion && motion.meta.gear === gear && motion.meta.feature === feature;

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M3 27 16 5l13 22z" fill="currentColor" />
            <path d="M12 12.5 16 5l4 7.5-2 1-2-2-2 2z" fill="#fff" />
          </svg>
          <div>
            <h1>Terrain Park 101</h1>
            <p>Refresh the trick before you drop in.</p>
          </div>
        </div>
        <a className="repo" href="https://github.com/isabelfengjq-sudo/terrain-park-guidebook-101" target="_blank" rel="noreferrer">
          How it's built
        </a>
      </header>

      <Selector
        content={content}
        gear={gear}
        feature={feature}
        trick={trick}
        onGear={(g) => setSel((s) => ({ ...s, gear: g }))}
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
            <Viewer skeleton={skeleton} motion={motion} gear={gear} onPhase={onPhase} />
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
              <SwitchMode trick={trickData} gear={gear} onSwitch={(g) => setSel((s) => ({ ...s, gear: g }))} />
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
          The 3D motion is a hand-posed stand-in built from the cues. Motion from real riders, credited and used with
          permission, replaces it next. This guide is a practice aid, not a lesson: ride within your ability.
        </p>
      </footer>
    </div>
  );
}
