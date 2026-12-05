import { useMemo } from "react";
import { COLORS } from "./colors";

// Deterministic pseudo-random numbers, so the forest is the same on every visit.
function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function Pine({ x, z, h }: { x: number; z: number; h: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, h * 0.1, 0]} castShadow>
        <cylinderGeometry args={[0.06 * h, 0.08 * h, h * 0.2, 6]} />
        <meshStandardMaterial color="#5b4636" roughness={0.9} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[0, h * (0.35 + i * 0.2), 0]} castShadow>
          <coneGeometry args={[h * (0.32 - i * 0.07), h * 0.42, 7]} />
          <meshStandardMaterial color={i === 2 ? COLORS.pineDark : COLORS.pine} roughness={0.85} flatShading />
        </mesh>
      ))}
    </group>
  );
}

export function Environment() {
  const trees = useMemo(() => {
    const r = rng(42);
    const out: { x: number; z: number; h: number }[] = [];
    for (let i = 0; i < 70; i++) {
      // Far side of the run (-Z) frames the shot; the near side (+Z) stays behind the camera.
      const far = i % 3 !== 0;
      const z = far ? -(8 + r() * 20) : 16 + r() * 16;
      out.push({ x: -26 + r() * 56, z, h: 2.6 + r() * 3.4 });
    }
    return out;
  }, []);

  const peaks = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 9 }, (_, i) => ({
      x: -70 + i * 20 + r() * 8, z: -75 - r() * 25, h: 22 + r() * 26, w: 20 + r() * 14,
    }));
  }, []);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[400, 400]} />
        <meshStandardMaterial color={COLORS.snow} roughness={0.95} />
      </mesh>
      {trees.map((t, i) => (
        <Pine key={i} {...t} />
      ))}
      {peaks.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]}>
          <mesh position={[0, p.h / 2, 0]}>
            <coneGeometry args={[p.w, p.h, 5]} />
            <meshStandardMaterial color={COLORS.rock} roughness={1} flatShading />
          </mesh>
          <mesh position={[0, p.h * 0.8, 0]}>
            <coneGeometry args={[p.w * 0.405, p.h * 0.4, 5]} />
            <meshStandardMaterial color={COLORS.snow} roughness={1} flatShading />
          </mesh>
        </group>
      ))}
    </group>
  );
}
