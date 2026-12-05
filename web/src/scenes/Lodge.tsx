// First page: a 90s snapshot of a ski lodge. Skis wait on the rack to the
// left, snowboards on the rack to the right.
import type { Gear } from "../types";
import { PICKS, PLATE } from "./lodge/photo";
import { PhotoPicker } from "./PhotoPicker";

const REPO = "https://github.com/isabelfengjq-sudo/terrain-park-guidebook-101";

export function Lodge({ onPick }: { onPick: (g: Gear) => void }) {
  return (
    <PhotoPicker<Gear>
      scene="lodge"
      plate={PLATE}
      title="Pick your gear"
      subtitle="Skis on the left · Snowboards on the right"
      items={[
        { value: "ski", label: "Skis", cta: "Ride skis", img: PICKS.ski },
        { value: "snowboard", label: "Snowboards", cta: "Ride a snowboard", img: PICKS.snowboard },
      ]}
      brand={<span className="photo-brand">Terrain Park 101</span>}
      action={
        <a className="photo-link" href={REPO} target="_blank" rel="noreferrer">
          How it's built
        </a>
      }
      onPick={onPick}
    />
  );
}
