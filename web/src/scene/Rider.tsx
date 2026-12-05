import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BoxGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  SphereGeometry,
  Vector3,
} from "three";
import type { MotionClip } from "../motion";
import type { Gear, SkeletonSpec } from "../types";
import { COLORS } from "./colors";

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);

// Capsule radius for the bone that ends at each joint (from its parent).
const BONE_RADIUS: Record<string, number> = {
  left_hip: 0.075, right_hip: 0.075, spine1: 0.105, spine2: 0.115, spine3: 0.12,
  left_knee: 0.072, right_knee: 0.072, left_ankle: 0.056, right_ankle: 0.056,
  neck: 0.05, head: 0.045, left_collar: 0.06, right_collar: 0.06,
  left_shoulder: 0.06, right_shoulder: 0.06, left_elbow: 0.05, right_elbow: 0.05,
  left_wrist: 0.042, right_wrist: 0.042,
};

const material = (color: string, roughness = 0.65, metalness = 0) =>
  new MeshStandardMaterial({ color, roughness, metalness });

function shadowed<T extends Object3D>(o: T): T {
  o.traverse((c) => {
    c.castShadow = true;
    c.receiveShadow = true;
  });
  return o;
}

interface Rig {
  root: Group;
  joints: Group[];
  byName: Record<string, Group>;
  extras: Group; // world-space gear that is placed each frame (board, poles)
  board: Group;
  poles: Mesh[];
}

function buildRig(skel: SkeletonSpec, gear: Gear): Rig {
  const body = material(COLORS.body);
  const boot = material(COLORS.boot, 0.5);
  const accent = material(COLORS.accent, 0.45);
  const lens = material(COLORS.lens, 0.15, 0.4);

  const root = new Group();
  const joints: Group[] = [];
  const byName: Record<string, Group> = {};

  for (const j of skel.joints) {
    const g = new Group();
    g.name = j.name;
    if (j.parent) {
      const parent = byName[j.parent];
      g.position.set(...j.offset);
      parent.add(g);
      // Bone from parent to this joint, drawn in the parent's frame.
      const off = new Vector3(...j.offset);
      const r = BONE_RADIUS[j.name] ?? 0.05;
      const len = Math.max(off.length() - r * 0.6, 0.001);
      if (!j.name.endsWith("_foot")) {
        const bone = new Mesh(new CapsuleGeometry(r, len, 6, 14), body);
        bone.position.copy(off).multiplyScalar(0.5);
        bone.quaternion.setFromUnitVectors(Y, off.clone().normalize());
        parent.add(bone);
      }
    } else {
      root.add(g);
    }
    joints.push(g);
    byName[j.name] = g;
  }

  // Pelvis and chest volumes, head with goggles, hands, boots.
  const pelvis = new Mesh(new SphereGeometry(1, 20, 14), body);
  pelvis.scale.set(0.16, 0.1, 0.115);
  pelvis.position.set(0, -0.02, 0);
  byName.pelvis.add(pelvis);

  const chest = new Mesh(new SphereGeometry(1, 20, 14), body);
  chest.scale.set(0.175, 0.17, 0.125);
  chest.position.set(0, 0.08, -0.005);
  byName.spine3.add(chest);

  const head = new Mesh(new SphereGeometry(0.108, 24, 18), body);
  head.position.set(0, 0.075, 0.015);
  byName.head.add(head);
  const goggles = new Mesh(new BoxGeometry(0.17, 0.055, 0.07), lens);
  goggles.position.set(0, 0.09, 0.09);
  byName.head.add(goggles);
  const strap = new Mesh(new CylinderGeometry(0.111, 0.111, 0.03, 24, 1, true), accent);
  strap.position.set(0, 0.09, 0.015);
  byName.head.add(strap);

  for (const side of ["left", "right"] as const) {
    const sign = side === "left" ? 1 : -1;
    const hand = new Mesh(new SphereGeometry(0.05, 14, 10), boot);
    hand.scale.set(1.15, 0.85, 1);
    hand.position.set(sign * 0.06, 0, 0);
    byName[`${side}_wrist`].add(hand);

    const b = new Mesh(new BoxGeometry(0.115, 0.13, 0.28), boot);
    b.position.set(0, -0.035, 0.055);
    byName[`${side}_ankle`].add(b);

    if (gear === "ski") {
      const ski = new Group();
      const skiMat = material(COLORS.skis, 0.45);
      const deck = new Mesh(new BoxGeometry(0.085, 0.022, 1.5), skiMat);
      const stripe = new Mesh(new BoxGeometry(0.02, 0.024, 1.3), accent);
      const tip = new Mesh(new BoxGeometry(0.085, 0.022, 0.16), skiMat);
      tip.position.set(0, 0.03, 0.81);
      tip.rotation.x = -0.45;
      const tail = tip.clone();
      tail.position.set(0, 0.02, -0.8);
      tail.rotation.x = 0.3;
      ski.add(deck, stripe, tip, tail);
      ski.position.set(0, -0.104, 0.02);
      byName[`${side}_ankle`].add(ski);
    }
  }

  // Board and poles live in world space: they follow the feet and hands each frame.
  const extras = new Group();
  const board = new Group();
  if (gear === "snowboard") {
    const deckMat = material(COLORS.board, 0.5);
    const deck = new Mesh(new BoxGeometry(1.28, 0.024, 0.265), deckMat);
    const noseGeo = new CylinderGeometry(0.1325, 0.1325, 0.024, 24);
    const nose = new Mesh(noseGeo, deckMat);
    nose.position.x = 0.64;
    const tail = new Mesh(noseGeo, deckMat);
    tail.position.x = -0.64;
    const stripe = new Mesh(new BoxGeometry(1.5, 0.026, 0.03), accent);
    board.add(deck, nose, tail, stripe);
    extras.add(board);
  }
  const poles: Mesh[] = [];
  if (gear === "ski") {
    const poleMat = material(COLORS.pole, 0.35, 0.6);
    for (let i = 0; i < 2; i++) {
      const p = new Mesh(new CylinderGeometry(0.011, 0.008, 1, 8), poleMat);
      poles.push(p);
      extras.add(p);
    }
  }

  shadowed(root);
  shadowed(extras);
  return { root, joints, byName, extras, board, poles };
}

const tmpA = new Vector3();
const tmpB = new Vector3();
const tmpC = new Vector3();

export function Rider(props: {
  skeleton: SkeletonSpec;
  clip: MotionClip;
  gear: Gear;
  timeRef: { current: number };
  rootRef: { current: Vector3 };
}) {
  const { skeleton, clip, gear, timeRef, rootRef } = props;
  const rig = useMemo(() => buildRig(skeleton, gear), [skeleton, gear]);
  const quats = useMemo(() => rig.joints.map((g) => g.quaternion as Quaternion), [rig]);

  useEffect(() => {
    // Map motion joint order onto rig joint order once; they share SMPL names.
    if (clip.file.joints.join() !== skeleton.joints.map((j) => j.name).join()) {
      console.warn("Motion joints do not match the skeleton; pose may be wrong.");
    }
  }, [clip, skeleton]);

  useFrame(() => {
    const t = timeRef.current;
    clip.applyPose(t, quats);
    clip.rootAt(t, rig.root.position);
    rootRef.current.copy(rig.root.position);
    rig.root.updateMatrixWorld(true);

    if (gear === "snowboard") {
      const l = rig.byName.left_ankle.getWorldPosition(tmpA);
      const r = rig.byName.right_ankle.getWorldPosition(tmpB);
      const dir = tmpC.subVectors(l, r).normalize();
      rig.board.position.set((l.x + r.x) / 2, Math.min(l.y, r.y) - 0.098, (l.z + r.z) / 2);
      rig.board.quaternion.setFromUnitVectors(X, dir);
    } else {
      (["left_wrist", "right_wrist"] as const).forEach((name, i) => {
        const hand = rig.byName[name].getWorldPosition(tmpA);
        const side = i === 0 ? -0.3 : 0.3; // skier faces +X, so their left is -Z
        const tip = tmpB.set(hand.x - 0.45, hand.y - 0.9, hand.z + side);
        const pole = rig.poles[i];
        const d = tmpC.subVectors(tip, hand);
        pole.scale.set(1, d.length(), 1);
        pole.position.addVectors(hand, tip).multiplyScalar(0.5);
        pole.quaternion.setFromUnitVectors(Y, d.normalize());
      });
    }
  });

  return (
    <>
      <primitive object={rig.root} />
      <primitive object={rig.extras} />
    </>
  );
}
