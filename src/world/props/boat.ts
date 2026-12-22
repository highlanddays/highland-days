import { Group, type Object3D } from 'three';
import { BOATS } from '../../config/world';
import { asset, assetReady, fit, sizeOf } from './assets';
import { bobAt } from './logic';

export type BoatStyle = (typeof BOATS.styles)[number];

export const FLOAT = 'boat-float';

export function boat(style: BoatStyle, seed: number): Group {
  const g = new Group();
  g.name = 'perahu';
  const { file, length, draft } = BOATS.models[style];
  if (!assetReady(file)) return g;
  const hull = fit(asset(file), length, 'xz');
  const size = sizeOf(hull);
  if (size.z > size.x) hull.rotation.y = Math.PI / 2;
  const float = new Group();
  float.name = FLOAT;
  float.userData.phase = seed;
  float.userData.style = style;
  float.userData.draft = draft;
  float.position.y = -draft;
  float.add(hull);
  float.traverse((node) => {
    node.userData.dynamic = true;
  });
  return g.add(float);
}

export function floatAt(node: Object3D, time: number): void {
  const { y, roll, pitch } = bobAt(time, Number(node.userData.phase ?? 0), BOATS.bob);
  node.position.y = y - Number(node.userData.draft ?? 0);
  node.rotation.set(roll, 0, pitch);
}
