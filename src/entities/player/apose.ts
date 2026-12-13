import { Euler, Quaternion, Vector3 } from 'three';
import type { Euler3, PoseBone, Side } from './pose';

const Z_AXIS = new Vector3(0, 0, 1);
const ARM_BONES = /^(left|right)(UpperArm|LowerArm|Hand|Fingers)$/;

export const armSide = (bone: PoseBone): Side | null => {
  const side = ARM_BONES.exec(bone)?.[1];
  return side === 'left' || side === 'right' ? side : null;
};

export const armDrop = (shoulder: Vector3, elbow: Vector3): number =>
  Math.max(0, Math.atan2(shoulder.y - elbow.y, Math.abs(elbow.x - shoulder.x)));

export interface RestPose {
  apply(bone: PoseBone, rotation: Euler3, out: Quaternion): Quaternion;
}

export function restPose(drop: number): RestPose {
  const offset = { left: new Quaternion().setFromAxisAngle(Z_AXIS, -drop), right: new Quaternion().setFromAxisAngle(Z_AXIS, drop) };
  const undo = { left: offset.left.clone().invert(), right: offset.right.clone().invert() };
  const euler = new Euler();
  return {
    apply(bone, [x, y, z], out) {
      out.setFromEuler(euler.set(x, y, z));
      const side = armSide(bone);
      if (!side) return out;
      if (bone.endsWith('UpperArm')) return out.multiply(undo[side]);
      return out.premultiply(offset[side]).multiply(undo[side]);
    },
  };
}
