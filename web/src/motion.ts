import { Quaternion, Vector3 } from "three";
import type { MotionFile, PhaseId } from "./types";

/** Plays a motion file: interpolates root position and joint rotations at any time. */
export class MotionClip {
  readonly fps: number;
  readonly duration: number;
  readonly nJoints: number;
  private readonly root: Vector3[];
  private readonly rot: Quaternion[][];
  private readonly q = new Quaternion();

  constructor(readonly file: MotionFile) {
    this.fps = file.fps;
    this.nJoints = file.joints.length;
    this.root = file.root_pos.map(([x, y, z]) => new Vector3(x, y, z));
    this.rot = file.quats.map((flat) =>
      Array.from({ length: this.nJoints }, (_, j) =>
        new Quaternion(flat[4 * j], flat[4 * j + 1], flat[4 * j + 2], flat[4 * j + 3]).normalize(),
      ),
    );
    this.duration = (this.root.length - 1) / this.fps;
  }

  private frames(t: number): [number, number, number] {
    const f = Math.min(Math.max(t, 0), this.duration) * this.fps;
    const i0 = Math.floor(f);
    const i1 = Math.min(i0 + 1, this.root.length - 1);
    return [i0, i1, f - i0];
  }

  rootAt(t: number, out: Vector3): Vector3 {
    const [i0, i1, a] = this.frames(t);
    return out.lerpVectors(this.root[i0], this.root[i1], a);
  }

  jointAt(t: number, j: number, out: Quaternion): Quaternion {
    const [i0, i1, a] = this.frames(t);
    return out.slerpQuaternions(this.rot[i0][j], this.rot[i1][j], a);
  }

  /** Applies the pose at time t to joint quaternions, in joint order. */
  applyPose(t: number, targets: Quaternion[]) {
    for (let j = 0; j < this.nJoints; j++) targets[j].copy(this.jointAt(t, j, this.q));
  }

  phaseAt(t: number): PhaseId {
    const p = this.file.phases.find((p) => t >= p.start && t < p.end);
    return (p ?? this.file.phases[this.file.phases.length - 1]).id;
  }

  phaseStart(id: PhaseId): number {
    return this.file.phases.find((p) => p.id === id)?.start ?? 0;
  }
}
