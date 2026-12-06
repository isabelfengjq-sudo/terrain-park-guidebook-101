import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { AnimationMixer, type Object3D, type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { Gear } from "../types";
import { applyDualQuaternionSkinning } from "./dualQuaternionSkin";
import { boardMesh, type FigureLook, poleMesh, skiMesh } from "./figureGear";

// The dressed riders, baked by rig/bake.js: one glTF model per look, holding the skinned figure, its gear anchors and
// every clip (the 50-50 on each feature, clean and with each common mistake, and the look's own air trick).
// The coach shows one rider per gear for now; rig/looks.js holds three more looks, baked with `node rig/bake.js <id>`.
export const FIGURE: Record<Gear, string> = { ski: "neon", snowboard: "dusk" };

export const figureUrl = (id: string) => `${import.meta.env.BASE_URL}riders/${id}.glb`;

const pelvisPos = new Vector3();

/** Plays one clip of a rider model at the viewer's clock; the clip's time line matches the motion file's. */
export function FigureRider(props: {
  figure: string;
  clipName: string;
  timeRef: { current: number };
  rootRef: { current: Vector3 };
}) {
  const { figure, clipName, timeRef, rootRef } = props;
  const gltf = useLoader(GLTFLoader, figureUrl(figure));

  const model = useMemo(() => {
    const root = clone(gltf.scene) as Object3D;
    const look = gltf.scene.userData.look as FigureLook | undefined;
    root.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) {
        o.frustumCulled = false; // its bounds are the bind pose's, at the origin; the rider travels 15 m
        o.castShadow = true;
        o.receiveShadow = true;
        applyDualQuaternionSkinning(o as SkinnedMesh); // bends keep their volume: no pinched knees or hips
      }
      // gear anchors carry their size; hang the look's gear on them
      const e = o.userData as { length?: number };
      if (!e.length || !look) return;
      const piece = o.name.startsWith("pole")
        ? look.pole && poleMesh(look.pole, e.length)
        : o.name === "board"
          ? look.board && boardMesh(look.board)
          : look.ski && skiMesh(look.ski);
      if (!piece) return;
      piece.traverse((c) => {
        c.castShadow = true;
      });
      o.add(piece);
    });
    return { root, pelvis: root.getObjectByName("pelvis") };
  }, [gltf]);

  const action = useMemo(() => {
    const mixer = new AnimationMixer(model.root);
    const clip = gltf.animations.find((a) => a.name === clipName) ?? gltf.animations[0];
    return { mixer, a: mixer.clipAction(clip), duration: clip.duration };
  }, [model, gltf, clipName]);

  // play in an effect, so that React's mount-unmount-mount check in development stops and restarts it cleanly
  useEffect(() => {
    action.a.play();
    return () => {
      action.a.stop();
    };
  }, [action]);

  useFrame(() => {
    action.a.time = Math.min(Math.max(timeRef.current, 0), action.duration - 1e-4);
    action.mixer.update(0);
    if (model.pelvis) {
      model.root.updateMatrixWorld(true);
      rootRef.current.copy(model.pelvis.getWorldPosition(pelvisPos));
    }
  });

  return <primitive object={model.root} />;
}
