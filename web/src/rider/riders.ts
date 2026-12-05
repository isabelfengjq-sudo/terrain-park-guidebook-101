// The five riders: one dressed 3D model each (web/public/riders/<id>.glb, baked by rig/bake.js) and one
// portrait, shot at night with a camera flash on the same body rig (see rig/README.md).
import type { Gear } from "../types";
import dusk from "./img/dusk.webp";
import halfpipe from "./img/halfpipe.webp";
import neon from "./img/neon.webp";
import newschool from "./img/newschool.webp";
import racer from "./img/racer.webp";

export interface Rider {
  id: string;
  gear: Gear;
  /** Short name, printed big on the poster. */
  name: string;
  /** The look, as the style board named it. */
  title: string;
  era: string;
  /** The trick in the portrait. */
  trick: string;
  /** Season sticker on the poster. */
  season: string;
  portrait: string;
  /** Poster inks: the name, its offset print, the band and the band's text. */
  ink: { name: string; offset: string; band: string; bandText: string };
  /** The look's main colours, printed as a colour bar. */
  swatches: string[];
}

export const RIDERS: Rider[] = [
  {
    id: "neon",
    gear: "ski",
    name: "Neon",
    title: "Neon one-piece",
    era: "Late '80s hot-dog",
    trick: "Daffy",
    season: "'88",
    portrait: neon,
    ink: { name: "#d92f78", offset: "#ffd21f", band: "#1b2a6b", bandText: "#ffd21f" },
    swatches: ["#d92f78", "#ffd21f", "#ff6b62", "#f3f1ec", "#ff8fbd"],
  },
  {
    id: "racer",
    gear: "ski",
    name: "Racer",
    title: "Racing two-tone",
    era: "Early '80s aerials",
    trick: "Layout backflip",
    season: "'82",
    portrait: racer,
    ink: { name: "#d6311d", offset: "#1c2550", band: "#1c2550", bandText: "#f4f1ea" },
    swatches: ["#d6311d", "#1c2550", "#f4f1ea", "#b8923f", "#e2452c"],
  },
  {
    id: "newschool",
    gear: "ski",
    name: "Newschool",
    title: "Newschool baggy",
    era: "Late '90s newschool",
    trick: "Rodeo 540 mute",
    season: "'99",
    portrait: newschool,
    ink: { name: "#2f343b", offset: "#f2b81e", band: "#d9622b", bandText: "#fbf3e4" },
    swatches: ["#2f343b", "#f1d98e", "#d9622b", "#c8ccd2", "#f2b81e"],
  },
  {
    id: "dusk",
    gear: "snowboard",
    name: "Dusk",
    title: "Dusk session",
    era: "Mid '80s freestyle",
    trick: "Japan air",
    season: "'85",
    portrait: dusk,
    ink: { name: "#1d2235", offset: "#d6342b", band: "#7a1f2b", bandText: "#efe9df" },
    swatches: ["#1d2235", "#7a1f2b", "#d6342b", "#efe9df", "#c48b3a"],
  },
  {
    id: "halfpipe",
    gear: "snowboard",
    name: "Halfpipe",
    title: "Neon halfpipe",
    era: "Early '90s halfpipe",
    trick: "McTwist",
    season: "'92",
    portrait: halfpipe,
    ink: { name: "#6a3fa0", offset: "#f2e33a", band: "#ff2f7d", bandText: "#fff7fb" },
    swatches: ["#d9d6ea", "#6a3fa0", "#f2e33a", "#ff2f7d", "#5ec8f0"],
  },
];

/** The rider the guide shows when none was picked (an old link, or after switching gear). */
const DEFAULT: Record<Gear, string> = { ski: "racer", snowboard: "dusk" };

export const ridersFor = (gear: Gear) => RIDERS.filter((r) => r.gear === gear);
export const riderById = (id: string | null | undefined) => RIDERS.find((r) => r.id === id);

/** The picked rider if it rides this gear, otherwise the gear's default. */
export function riderFor(gear: Gear, id: string | null | undefined): Rider {
  const r = riderById(id);
  return r && r.gear === gear ? r : (riderById(DEFAULT[gear]) as Rider);
}
