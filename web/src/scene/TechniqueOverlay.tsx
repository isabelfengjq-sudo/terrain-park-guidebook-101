import { Html, Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BufferAttribute, BufferGeometry, type Group, type Mesh, Vector3 } from "three";
import type { Technique } from "../types";

// Colours from the guide page: tape red, stamp orange, paper, ink.
const RED = "#c21f2b";
const ORANGE = "#ff8a1c";
const INK = "#1d2430";
const LIFT = 0.012; // lines sit just above the snow so they never flicker into it

type V3 = [number, number, number];

/** The value of a per-frame track at time t (linear between frames). */
export function trackAt<T extends number | null>(track: T[], fps: number, t: number): T {
  const f = Math.min(Math.max(t * fps, 0), track.length - 1);
  const i = Math.floor(f), j = Math.min(i + 1, track.length - 1), a = f - i;
  const x = track[i], y = track[j];
  if (x === null || y === null) return (a < 0.5 ? x : y) as T;
  return ((x as number) + ((y as number) - (x as number)) * a) as T;
}

function v3At(track: V3[], fps: number, t: number, out: Vector3) {
  const f = Math.min(Math.max(t * fps, 0), track.length - 1);
  const i = Math.floor(f), j = Math.min(i + 1, track.length - 1), a = f - i;
  return out.set(
    track[i][0] + (track[j][0] - track[i][0]) * a,
    track[i][1] + (track[j][1] - track[i][1]) * a,
    track[i][2] + (track[j][2] - track[i][2]) * a,
  );
}

function Mark({ at, label }: { at: V3; label: string }) {
  return (
    <group position={[at[0], at[1] + LIFT, at[2]]}>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.4, 8]} />
        <meshBasicMaterial color={RED} />
      </mesh>
      <Html position={[0, 0.48, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
        <div className="tech-mark">{label}</div>
      </Html>
    </group>
  );
}

/**
 * Draws the technique on the scene: the line the feet take on the snow with its three marks,
 * the centre of mass with its plumb line down to the surface, the base of support under the
 * boots and the centre of pressure on it.
 */
export function TechniqueOverlay({ tech, fps, timeRef }: { tech: Technique; fps: number; timeRef: { current: number } }) {
  const path = useMemo(() => tech.path.map(([x, y, z]) => [x, y + LIFT, z] as V3), [tech]);
  const com = useRef<Mesh>(null);
  const cop = useRef<Mesh>(null);
  const support = useRef<Mesh>(null);
  const plumb = useRef<Group>(null);
  const tmp = useMemo(() => ({ c: new Vector3(), p: new Vector3() }), []);
  const quad = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(12), 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]);
    return g;
  }, []);

  useFrame(() => {
    const t = timeRef.current;
    const c = v3At(tech.com, fps, t, tmp.c);
    const p = v3At(tech.cop, fps, t, tmp.p);
    const onSurface = trackAt(tech.fore_aft, fps, t) !== null;
    com.current?.position.copy(c);
    if (plumb.current) {
      // from the centre of mass straight down to the surface under it
      const h = Math.max(c.y - p.y, 0.01);
      plumb.current.position.set(c.x, p.y + h / 2, c.z);
      plumb.current.scale.set(1, h, 1);
    }
    if (cop.current) {
      cop.current.visible = onSurface;
      cop.current.position.set(p.x, p.y + LIFT * 1.5, p.z);
    }
    if (support.current) {
      support.current.visible = onSurface;
      const f = Math.min(Math.round(t * fps), tech.support.length - 1);
      const a = quad.getAttribute("position") as BufferAttribute;
      tech.support[Math.max(f, 0)].forEach(([x, y, z], k) => a.setXYZ(k, x, y + LIFT, z));
      a.needsUpdate = true;
      quad.computeBoundingSphere();
    }
  });

  return (
    <group>
      <Line points={path} color={RED} lineWidth={2.5} dashed dashSize={0.25} gapSize={0.12} />
      <Mark at={tech.marks.start} label="Drop in" />
      <Mark at={tech.marks.lined_up} label="Straight from here" />
      <Mark at={tech.marks.pop} label="Pop" />

      <mesh ref={support} geometry={quad} renderOrder={5}>
        <meshBasicMaterial color={INK} transparent opacity={0.28} depthWrite={false} />
      </mesh>
      <mesh ref={com} renderOrder={10}>
        <sphereGeometry args={[0.045, 20, 14]} />
        <meshBasicMaterial color={ORANGE} depthTest={false} />
      </mesh>
      <group ref={plumb}>
        <mesh renderOrder={9}>
          <cylinderGeometry args={[0.006, 0.006, 1, 6]} />
          <meshBasicMaterial color={ORANGE} depthTest={false} transparent opacity={0.9} />
        </mesh>
      </group>
      <mesh ref={cop} rotation={[-Math.PI / 2, 0, 0]} renderOrder={10}>
        <ringGeometry args={[0.025, 0.045, 24]} />
        <meshBasicMaterial color={RED} depthTest={false} />
      </mesh>
    </group>
  );
}
