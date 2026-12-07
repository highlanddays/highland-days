import {
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Vector2,
  type Material,
  type Side,
  type Texture,
} from 'three';
import { SURFACES } from '../../config/surfaces';
import { surfaceOf } from '../../render/surfaces';
import { repeated } from './textures';
import { bendableBox } from '../../render/segments';

const flat = new Map<string, MeshLambertMaterial>();

export function color(hex: number | string): MeshLambertMaterial {
  const key = String(hex);
  const cached = flat.get(key);
  if (cached) return cached;
  const created = new MeshLambertMaterial({ color: new Color(hex), flatShading: true });
  flat.set(key, created);
  return created;
}

const metals = new Map<string, MeshStandardMaterial>();

export function metal(hex: string, roughness = 0.45, metalness = 0.7): MeshStandardMaterial {
  const key = `${hex}:${String(roughness)}:${String(metalness)}`;
  const cached = metals.get(key);
  if (cached) return cached;
  const created = new MeshStandardMaterial({ color: new Color(hex), roughness, metalness });
  created.name = `metal:${hex}`;
  metals.set(key, created);
  return created;
}

export function textured(texture: Texture, rx = 1, ry = 1, tint?: string, side?: Side): MeshLambertMaterial | MeshStandardMaterial {
  const extra = { ...(tint ? { color: new Color(tint) } : {}), ...(side === undefined ? {} : { side }) };
  const set = surfaceOf(texture);
  if (!set) return new MeshLambertMaterial({ map: repeated(texture, rx, ry), ...extra });
  return new MeshStandardMaterial({
    map: repeated(set.map, rx, ry),
    normalMap: repeated(set.normalMap, rx, ry),
    roughnessMap: repeated(set.roughnessMap, rx, ry),
    normalScale: new Vector2(SURFACES.normalScale, SURFACES.normalScale),
    roughness: 1,
    metalness: 0,
    ...extra,
  });
}

export function box(w: number, h: number, d: number, material: Material | Material[], x = 0, y = 0, z = 0): Mesh {
  const mesh = new Mesh(bendableBox(w, h, d), material);
  mesh.position.set(x, y, z);
  return mesh;
}

export function texturedBox(w: number, h: number, d: number, texture: Texture, density: number, x = 0, y = 0, z = 0, tint?: string): Mesh {
  const side = (a: number, b: number) => textured(texture, a * density, b * density, tint);
  return box(w, h, d, [side(d, h), side(d, h), side(w, d), side(w, d), side(w, h), side(w, h)], x, y, z);
}

const SIGN_LEAN = 0.5;

export function signPanel(texture: Texture, w: number, h: number, x: number, y: number, z: number): Group {
  const g = new Group();
  g.add(box(w + 0.1, h + 0.1, 0.08, color('#3b2a20')), box(w, h, 0.05, new MeshBasicMaterial({ map: texture }), 0, 0, 0.05));
  g.position.set(x, y, z);
  g.rotation.x = -SIGN_LEAN;
  return g;
}
