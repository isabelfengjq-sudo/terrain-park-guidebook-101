import { useCallback, useEffect, useState } from "react";
import { loadContent, loadMotion, loadSkeleton } from "./data";
import { Guide } from "./guide/Guide";
import { Lodge } from "./scenes/Lodge";
import { Park } from "./scenes/Park";
import type { Content, Gear, MotionFile, SkeletonSpec } from "./types";

// The URL says which page you are on: no gear is the lodge (pick your gear),
// gear but no feature is the park (pick your feature), both is the guide.
function readUrl(prev?: { trick: string }) {
  const p = new URLSearchParams(window.location.search);
  const g = p.get("gear");
  return {
    gear: (g === "ski" || g === "snowboard" ? g : null) as Gear | null,
    feature: p.get("feature"),
    trick: p.get("trick") ?? prev?.trick ?? "fifty_fifty",
  };
}

export default function App() {
  const [content, setContent] = useState<Content | null>(null);
  const [skeleton, setSkeleton] = useState<SkeletonSpec | null>(null);
  const [motion, setMotion] = useState<MotionFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [{ gear, feature, trick }, setSel] = useState(() => readUrl());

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

  useEffect(() => {
    if (!gear || !feature) return;
    const url = new URL(window.location.href);
    url.searchParams.set("gear", gear);
    url.searchParams.set("feature", feature);
    url.searchParams.set("trick", trick);
    window.history.replaceState(window.history.state, "", url);
    const entry = content?.motions[`${trick}/${gear}/${feature}`];
    if (entry) loadMotion(entry.file).then(setMotion).catch((e) => setError(String(e)));
  }, [content, gear, feature, trick]);

  const go = useCallback((params: { gear?: Gear; feature?: string }, state: object | null) => {
    const url = new URL(window.location.href);
    url.search = "";
    if (params.gear) url.searchParams.set("gear", params.gear);
    if (params.feature) url.searchParams.set("feature", params.feature);
    window.history.pushState(state, "", url);
    setSel((s) => ({ ...s, gear: params.gear ?? null, feature: params.feature ?? null }));
    window.scrollTo(0, 0);
  }, []);

  // Lodge -> park -> guide. Going back a step uses the browser's history when
  // we came that way, so Back and our own buttons agree.
  const pickGear = useCallback((g: Gear) => go({ gear: g }, { fromLodge: true }), [go]);
  const pickFeature = useCallback((f: string) => gear && go({ gear, feature: f }, { fromPark: true }), [go, gear]);

  const toLodge = useCallback(() => {
    if (!feature && window.history.state?.fromLodge) {
      window.history.back();
      return;
    }
    go({}, null);
  }, [go, feature]);

  const toPark = useCallback(() => {
    if (window.history.state?.fromPark) {
      window.history.back();
      return;
    }
    if (gear) go({ gear }, null);
  }, [go, gear]);

  if (!gear) return <Lodge onPick={pickGear} />;
  if (!feature) return <Park gear={gear} onPick={pickFeature} onChangeGear={toLodge} />;
  if (error) return <div className="state">Something went wrong loading the guide: {error}</div>;
  if (!content || !skeleton) return <div className="state">Loading the park…</div>;

  const trickData = content.tricks.find((t) => t.id === trick) ?? content.tricks[0];
  const featureData = content.features.find((f) => f.id === feature) ?? content.features[0];

  return (
    <Guide
      content={content}
      skeleton={skeleton}
      motion={motion}
      gear={gear}
      trick={trickData}
      feature={featureData}
      onChangeGear={toLodge}
      onChangeFeature={toPark}
      onGear={(g) => setSel((s) => ({ ...s, gear: g }))}
    />
  );
}
