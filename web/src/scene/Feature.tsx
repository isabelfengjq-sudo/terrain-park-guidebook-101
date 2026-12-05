import { useMemo } from "react";
import { BufferGeometry, Float32BufferAttribute } from "three";
import type { MotionFile } from "../types";
import { COLORS } from "./colors";

type Geo = MotionFile["meta"]["feature_geometry"];

/** Wedge of snow that rises from the ground to the feature height. */
function rampGeometry(g: Geo, width: number) {
  const x0 = g.ramp_start, x1 = g.ramp_end, h = g.top, w = width / 2;
  // prettier-ignore
  const v = [
    x0, 0, -w,  x1, h, -w,  x1, 0, -w,
    x0, 0,  w,  x1, 0,  w,  x1, h,  w,
    x0, 0, -w,  x0, 0,  w,  x1, h,  w,   x0, 0, -w,  x1, h,  w,  x1, h, -w,
    x1, 0, -w,  x1, h, -w,  x1, h,  w,   x1, 0, -w,  x1, h,  w,  x1, 0,  w,
  ];
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(v, 3));
  geo.computeVertexNormals();
  return geo;
}

export function FeatureMesh({ featureId, geo }: { featureId: string; geo: Geo }) {
  const ramp = useMemo(() => rampGeometry(geo, featureId === "tube" ? 1.4 : 1.6), [geo, featureId]);
  const L = geo.length;

  return (
    <group>
      <mesh geometry={ramp} receiveShadow castShadow>
        <meshStandardMaterial color={COLORS.snowShade} roughness={0.95} />
      </mesh>

      {featureId === "flat_box" ? (
        <group position={[L / 2, 0, 0]}>
          <mesh position={[0, geo.top / 2 - 0.01, 0]} castShadow receiveShadow>
            <boxGeometry args={[L, geo.top - 0.02, 0.52]} />
            <meshStandardMaterial color={COLORS.boxSkirt} roughness={0.8} />
          </mesh>
          <mesh position={[0, geo.top - 0.01, 0]} castShadow receiveShadow>
            <boxGeometry args={[L, 0.02, 0.5]} />
            <meshStandardMaterial color={COLORS.boxTop} roughness={0.35} />
          </mesh>
          {[-0.255, 0.255].map((z) => (
            <mesh key={z} position={[0, geo.top - 0.012, z]} castShadow>
              <boxGeometry args={[L, 0.028, 0.02]} />
              <meshStandardMaterial color={COLORS.coping} roughness={0.3} metalness={0.7} />
            </mesh>
          ))}
        </group>
      ) : (
        <group position={[L / 2, 0, 0]}>
          <mesh position={[0, geo.top - 0.25, 0]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
            <cylinderGeometry args={[0.25, 0.25, L, 40]} />
            <meshStandardMaterial color={COLORS.tube} roughness={0.55} metalness={0.25} />
          </mesh>
          {[-L / 2 + 0.9, L / 2 - 1.1].map((x) => (
            <mesh key={x} position={[x, (geo.top - 0.25) / 2, 0]} castShadow>
              <cylinderGeometry args={[0.09, 0.1, geo.top - 0.25, 20]} />
              <meshStandardMaterial color={COLORS.post} roughness={0.6} metalness={0.2} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}
