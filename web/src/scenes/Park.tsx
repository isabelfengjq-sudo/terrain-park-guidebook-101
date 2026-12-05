// Second page: the top of a terrain park, seen from the start deck. Pick the
// feature to ride: the box on the left or the tube on the right.
import { riderById } from "../rider/riders";
import type { Gear } from "../types";
import { PICKS, PLATE } from "./park/photo";
import { PhotoPicker } from "./PhotoPicker";

const GEAR_LABEL: Record<Gear, string> = { ski: "Skis", snowboard: "Snowboard" };

export function Park({
  gear,
  rider,
  onPick,
  onChangeGear,
  onChangeRider,
}: {
  gear: Gear;
  rider: string | null;
  onPick: (feature: string) => void;
  onChangeGear: () => void;
  onChangeRider: () => void;
}) {
  const name = riderById(rider)?.name;
  return (
    <PhotoPicker<string>
      scene="park"
      plate={PLATE}
      title="Pick your feature"
      subtitle="Box on the left · Tube on the right"
      items={[
        { value: "flat_box", label: "Box", cta: "Ride the box", img: PICKS.flat_box },
        { value: "tube", label: "Tube", cta: "Ride the tube", img: PICKS.tube },
      ]}
      brand={
        <button type="button" className="photo-brand" onClick={onChangeGear} title="Back to the lodge">
          Terrain Park 101
        </button>
      }
      action={
        <button type="button" className="photo-link" onClick={onChangeRider} title="Back to the rider posters">
          {GEAR_LABEL[gear]}
          {name ? ` · ${name}` : ""} · Change
        </button>
      }
      onPick={onPick}
    />
  );
}
