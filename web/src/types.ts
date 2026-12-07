// Mirrors tp101/schema.py. The Python side validates; the site trusts content.json.

export type Gear = "ski" | "snowboard";
export type PhaseId = "approach" | "takeoff" | "slide" | "exit";
export const PHASES: PhaseId[] = ["approach", "takeoff", "slide", "exit"];

export interface Feature {
  id: string;
  name: string;
  family: string;
  profile: string;
  cross_section: string;
  diameter_in: number[] | null;
  surface: string;
  entry: string[];
  typical_difficulty: number;
  why_it_matters: string;
  rider_checks: string[];
  sources: string[];
}

export interface Metric {
  id: string;
  name: string;
  definition: string;
  unit: string;
  confidence: "high" | "medium" | "low" | "not_measurable_yet";
}

export interface Source {
  title: string;
  url: string | null;
}

export interface Cue {
  id: string;
  text: string;
  phase: PhaseId[];
  scope: "both" | Gear;
  feature: string;
  metric: string | null;
  sources: string[];
}

export interface Trick {
  id: string;
  name: string;
  family: string;
  rotation_deg: number;
  difficulty: number;
  gear: Gear[];
  features: string[];
  prerequisites: string[];
  next_tricks: string[];
  phases: { id: PhaseId; goal: string }[];
  cues: Cue[];
  common_mistakes: { mistake: string; likely_cause: string; fix: string; cues: string[] }[];
  switch_mode: {
    same_on_both: string[];
    what_changes: { topic: string; ski: string; snowboard: string }[];
  };
  safety: { park_smart: string[]; notes: string[]; sources: string[] };
  memo_example: { rider: string; notes: string[] } | null;
}

export interface Content {
  features: Feature[];
  metrics: Metric[];
  sources: Record<string, Source>;
  tricks: Trick[];
  motions: Record<string, MotionEntry>;
}

export interface SkeletonSpec {
  name: string;
  rest_root_height: number;
  joints: { name: string; parent: string | null; offset: [number, number, number] }[];
}

export interface MotionEntry {
  file: string;
  source: string;
  takes: number;
  /** rig reference only: the clip in the rider models, and the common mistakes, each a clip of its own */
  figure_clip?: string;
  mistakes?: Record<string, { file: string; cue: string; figure_clip: string }>;
}

export interface MotionFile {
  format: string;
  fps: number;
  joints: string[];
  phases: { id: PhaseId; start: number; end: number }[];
  meta: {
    trick: string;
    gear: Gear;
    feature: string;
    stance: string | null;
    source: {
      kind: "stand_in" | "rider_clip" | "rider_template" | "rig_reference";
      note: string;
      credits?: { credit: string; url: string }[];
    };
    feature_geometry: { top: number; ramp_start: number; ramp_end: number; length: number };
    variant?: string; // rig reference: "clean" or a common mistake
    cue?: string | null; // the cue a mistake breaks
    figure_clip?: string; // the same clip in the rider models (public/riders/*.glb)
    technique?: Technique; // centre of mass, weight split and the line (tp101/technique.py)
  };
  root_pos: [number, number, number][];
  quats: number[][];
}

export const cueApplies = (c: Cue, gear: Gear, feature: string) =>
  (c.scope === "both" || c.scope === gear) && (c.feature === "all" || c.feature === feature);

type V3 = [number, number, number];
type PhaseSplit = { fore_aft: number | null; side: number | null; com_offset: number | null };

/** Technique tracks, one entry per frame. Splits are null in the air. */
export interface Technique {
  com: V3[]; // centre of mass
  cop: V3[]; // centre of pressure on the surface
  path: V3[]; // the feet's line on the snow
  support: [V3, V3, V3, V3][]; // the boots' soles: the base of support
  fore_aft: (number | null)[]; // board: share on the front foot. Ski: heel 0 .. toe 1
  side: (number | null)[]; // board: heel edge 0 .. toe edge 1. Ski: share on the right ski
  marks: { start: V3; lined_up: V3; pop: V3 };
  line: { lined_up_m_before_pop: number; heading_at_pop_deg: number; offset_at_pop_cm: number; max_heading_deg: number };
  by_phase: Record<string, PhaseSplit>;
  riders?: { takes: number } & Record<string, Record<string, [number, number] | null> | number>;
}
