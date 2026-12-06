import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef } from "react";
import { Vector3 } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { MotionClip } from "../motion";
import type { Gear, SkeletonSpec } from "../types";
import { COLORS } from "./colors";
import { Environment } from "./Environment";
import { FeatureMesh } from "./Feature";
import { FigureRider } from "./FigureRider";
import { Rider } from "./Rider";
import { TechniqueOverlay } from "./TechniqueOverlay";

export type CameraPreset = "side" | "angle" | "back" | "front";

// Camera offset from the rider, in the feature frame (+X = direction of travel).
const PRESETS: Record<CameraPreset, [number, number, number]> = {
  side: [0, 0.55, 4.6],
  angle: [-3.4, 1.1, 3.4],
  back: [-4.8, 1.3, 0],
  front: [4.6, 1.0, 0],
};

export interface PlaybackRefs {
  time: { current: number };
  playing: { current: boolean };
  speed: { current: number };
}

function Clock({ clip, refs }: { clip: MotionClip; refs: PlaybackRefs }) {
  const hold = useRef(0);
  useFrame((_, dt) => {
    if (!refs.playing.current) return;
    const step = Math.min(dt, 0.05) * refs.speed.current;
    if (refs.time.current >= clip.duration) {
      hold.current += dt; // pause briefly at the end, then loop
      if (hold.current > 0.8) {
        refs.time.current = 0;
        hold.current = 0;
      }
      return;
    }
    refs.time.current = Math.min(refs.time.current + step, clip.duration);
  });
  return null;
}

/** Keeps the camera following the rider while leaving the user free to orbit. */
function CameraRig(props: {
  rootRef: { current: Vector3 };
  preset: { name: CameraPreset; nonce: number };
}) {
  const { camera } = useThree();
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const last = useRef<Vector3 | null>(null);
  const target = useRef(new Vector3());

  useEffect(() => {
    if (!controls) return;
    const root = props.rootRef.current;
    target.current.set(root.x, root.y - 0.05, root.z);
    const [dx, dy, dz] = PRESETS[props.preset.name];
    controls.target.copy(target.current);
    camera.position.set(root.x + dx, root.y + dy, root.z + dz);
    controls.update();
    last.current = null;
  }, [props.preset, controls, camera, props.rootRef]);

  useFrame(() => {
    if (!controls) return;
    const root = props.rootRef.current;
    const want = new Vector3(root.x, root.y - 0.05, root.z);
    if (last.current) {
      // Follow along the feature fully, smooth the height so landings don't jolt the view.
      const delta = new Vector3(want.x - last.current.x, (want.y - last.current.y) * 0.25, want.z - last.current.z);
      camera.position.add(delta);
      controls.target.add(delta);
      last.current.add(delta);
    } else {
      last.current = want.clone();
    }
    controls.update();
  });
  return null;
}

export function Scene(props: {
  skeleton: SkeletonSpec;
  clip: MotionClip;
  gear: Gear;
  refs: PlaybackRefs;
  preset: { name: CameraPreset; nonce: number };
  figure?: string | null; // a dressed rider model to play the clip with, when the clip names one
  technique?: boolean; // draw the line, the centre of mass and the base of support
}) {
  const { skeleton, clip, gear, refs, preset, figure, technique } = props;
  const tech = technique ? clip.file.meta.technique : undefined;
  const rootRef = useRef(new Vector3(-7, 0.9, 0));
  const figureClip = clip.file.meta.figure_clip;
  const stick = <Rider skeleton={skeleton} clip={clip} gear={gear} timeRef={refs.time} rootRef={rootRef} />;

  return (
    <Canvas shadows dpr={[1, 2]} camera={{ fov: 40, near: 0.05, far: 500, position: [-7, 1.5, 4.6] }}>
      <color attach="background" args={[COLORS.sky]} />
      <fog attach="fog" args={[COLORS.sky, 30, 140]} />
      <hemisphereLight args={["#ffffff", "#c9d6e2", 1.1]} />
      <directionalLight
        position={[6, 12, 7]}
        intensity={2.2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-bias={-0.0004}
      />
      <Environment />
      <group position={[0, 0, 0]}>
        <FeatureMesh featureId={clip.file.meta.feature} geo={clip.file.meta.feature_geometry} />
      </group>
      {figure && figureClip ? (
        // the stick rider stands in while the model loads
        <Suspense fallback={stick}>
          <FigureRider figure={figure} clipName={figureClip} timeRef={refs.time} rootRef={rootRef} />
        </Suspense>
      ) : (
        stick
      )}
      {tech && <TechniqueOverlay tech={tech} fps={clip.fps} timeRef={refs.time} />}
      <Clock clip={clip} refs={refs} />
      <OrbitControls makeDefault enablePan={false} minDistance={1.5} maxDistance={14} maxPolarAngle={Math.PI * 0.49} />
      <CameraRig rootRef={rootRef} preset={preset} />
    </Canvas>
  );
}
