import { Group, Mesh, MeshStandardMaterial, type Material } from 'three';
import { WATER_TANK } from '../../config/world';
import { asset, assetReady, fit } from './assets';

const tinted = new Map<string, MeshStandardMaterial>();

function paint(source: Material, hex: string): Material {
  if (!(source instanceof MeshStandardMaterial)) return source;
  const key = `${source.uuid}|${hex}`;
  let made = tinted.get(key);
  if (!made) {
    made = source.clone();
    made.color.set(hex);
    made.roughness = WATER_TANK.roughness;
    made.name = `toren:${hex}`;
    made.userData.shared = true;
    tinted.set(key, made);
  }
  return made;
}

export function waterTank(radius: number, hex: string): Group {
  const g = new Group();
  g.name = 'toren';
  if (!assetReady(WATER_TANK.file)) return g;
  const model = fit(asset(WATER_TANK.file), radius * 2, 'xz');
  model.traverse((node) => {
    if (node instanceof Mesh && !Array.isArray(node.material)) node.material = paint(node.material as Material, hex);
  });
  return g.add(model);
}
