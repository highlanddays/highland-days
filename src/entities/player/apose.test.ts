import { Euler, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { armDrop, armSide, restPose } from './apose';

const X = new Vector3(1, 0, 0);
const quat = (x: number, y: number, z: number) => new Quaternion().setFromEuler(new Euler(x, y, z));

describe('kompensasi A-pose maskot (P1B-08a1)', () => {
  it('sudut lengan turun diukur dari bahu ke siku, T-pose = 0', () => {
    expect(armDrop(new Vector3(0.1, 0.5, 0), new Vector3(0.2, 0.4, 0))).toBeCloseTo(Math.PI / 4);
    expect(armDrop(new Vector3(-0.1, 0.5, 0), new Vector3(-0.2, 0.4, 0))).toBeCloseTo(Math.PI / 4);
    expect(armDrop(new Vector3(0.1, 0.5, 0), new Vector3(0.3, 0.5, 0))).toBe(0);
    expect(armDrop(new Vector3(0.1, 0.5, 0), new Vector3(0.2, 0.6, 0))).toBe(0);
  });

  it('hanya tulang lengan yang dikompensasi', () => {
    expect(armSide('leftUpperArm')).toBe('left');
    expect(armSide('rightHand')).toBe('right');
    expect(armSide('leftFingers')).toBe('left');
    expect(armSide('leftUpperLeg')).toBeNull();
    expect(armSide('head')).toBeNull();
  });

  it('model T-pose: rotasi pose dipakai apa adanya', () => {
    const out = restPose(0).apply('leftUpperArm', [0.2, 0.3, -1.1], new Quaternion());
    expect(out.angleTo(quat(0.2, 0.3, -1.1))).toBeCloseTo(0);
  });

  it('lengan yang diturunkan setinggi A-pose model tidak bergerak dari bentuk aslinya', () => {
    const rest = restPose(0.75);
    expect(rest.apply('leftUpperArm', [0, 0, -0.75], new Quaternion()).angleTo(new Quaternion())).toBeCloseTo(0);
    expect(rest.apply('rightUpperArm', [0, 0, 0.75], new Quaternion()).angleTo(new Quaternion())).toBeCloseTo(0);
    expect(rest.apply('hips', [0, 0, 0.3], new Quaternion()).angleTo(quat(0, 0, 0.3))).toBeCloseTo(0);
  });

  it('arah lengan atas & bawah sama dengan pose yang sama pada model T-pose', () => {
    const drop = 0.75;
    const rest = restPose(drop);
    const upper: [number, number, number] = [-0.4, 0.1, -1.1];
    const lower: [number, number, number] = [0, -0.5, 0];
    const restArm = X.clone().applyQuaternion(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -drop));
    const qu = rest.apply('leftUpperArm', upper, new Quaternion());
    const ql = rest.apply('leftLowerArm', lower, new Quaternion());
    const tu = quat(...upper);
    const tl = quat(...lower);
    expect(restArm.clone().applyQuaternion(qu).distanceTo(X.clone().applyQuaternion(tu))).toBeCloseTo(0);
    const forearm = restArm.clone().applyQuaternion(qu.clone().multiply(ql));
    expect(forearm.distanceTo(X.clone().applyQuaternion(tu.clone().multiply(tl)))).toBeCloseTo(0);
  });
});
