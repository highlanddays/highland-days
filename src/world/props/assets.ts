import {
  Box3,
  BufferAttribute,
  Color,
  Group,
  LOD,
  Mesh,
  MeshLambertMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { ASSET_LOOK, BRUSH, TREE_LOD } from '../../config/world';
import { isLeafMaterial, leafMaterial, SWAY_ATTRIBUTE, treeMaterial } from '../../render/foliage';
import { loadGltf } from '../../render/gltf';
import { filterTexture } from '../../render/look';
import { assetFile, assetNode, fitScale, lodNodes, projectUVs } from './logic';
import { metal, textured } from './kit';
import { surfaceOf } from '../../render/surfaces';
import { TEX } from './textures';

const pending = new Map<string, Promise<void>>();
const loaded = new Map<string, Object3D>();
const materials = new Map<string, Material>();
const leaves = new Map<string, MeshLambertMaterial>();
export type Tint = Readonly<Record<string, string>>;

export function preloadAssets(files: readonly string[]): Promise<void> {
  return Promise.all(
    files.map((file) => {
      const path = assetFile(file);
      let p = pending.get(path);
      if (!p) {
        p = loadGltf(path).then((gltf) => {
          loaded.set(path, prepare(gltf.scene));
        });
        pending.set(path, p);
      }
      return p;
    }),
  ).then(() => undefined);
}

function prepare(scene: Object3D): Object3D {
  scene.traverse((node) => {
    if (!(node instanceof Mesh) || Array.isArray(node.material)) return;
    const name = (node.material as Material).name;
    const geometry = node.geometry as BufferGeometry;
    const { position, normal } = geometry.attributes as Record<string, BufferAttribute | undefined>;
    const look = ASSET_LOOK.textures[name];
    if (!look || !position || !normal) return;
    geometry.setAttribute('uv', new BufferAttribute(projectUVs(position.array, normal.array, look.density ?? ASSET_LOOK.uvDensity), 2));
  });
  return scene;
}

const realistic = (source: Material, geometry: BufferGeometry): source is MeshStandardMaterial =>
  source instanceof MeshStandardMaterial && (source.normalMap !== null || geometry.hasAttribute(SWAY_ATTRIBUTE));

function look(source: Material, tint: Tint, geometry: BufferGeometry, brush: boolean, keep = false): Material {
  if (keep) {
    if (source instanceof MeshPhysicalMaterial) source.transmission = 0;
    source.userData.shared = true;
    return source;
  }
  if (!realistic(source, geometry)) return lambert(source, tint);
  const sway = geometry.hasAttribute(SWAY_ATTRIBUTE);
  if (isLeafMaterial(source)) return leaf(source, sway, brush);
  if (source.userData.shared !== true) treeMaterial(source, sway, brush);
  source.userData.shared = true;
  return source;
}

function leaf(source: MeshStandardMaterial, sway: boolean, brush: boolean): MeshLambertMaterial {
  const cached = leaves.get(source.uuid);
  if (cached) return cached;
  const created = treeMaterial(leafMaterial(source), sway, brush);
  created.userData.shared = true;
  leaves.set(source.uuid, created);
  return created;
}

function lambert(source: Material, tint: Tint): Material {
  const override = tint[source.name];
  const look = ASSET_LOOK.textures[source.name];
  const keep = look?.texture === 'fabric';
  const surface = keep || !override ? look : undefined;
  const base = source instanceof MeshStandardMaterial ? source : null;
  const hex = override ?? surface?.tint ?? ASSET_LOOK.colors[source.name] ?? (base ? `#${base.color.getHexString()}` : undefined);
  const key = `${source.uuid}|${hex ?? ''}`;
  const cached = materials.get(key);
  if (cached) return cached;
  if (ASSET_LOOK.metals.includes(source.name) && hex) {
    const shiny = metal(hex, 0.4, 0.75);
    materials.set(key, shiny);
    return shiny;
  }
  const map = surface ? TEX[surface.texture]() : (base?.map ?? null);
  if (map) {
    filterTexture(map, surface !== undefined);
  }
  if (map && surface && surfaceOf(map)) {
    const real = textured(map, 1, 1, hex);
    real.flatShading = true;
    real.name = `look:${source.name}`;
    real.userData.shared = true;
    materials.set(key, real);
    return real;
  }
  const created = new MeshLambertMaterial({
    color: hex ? new Color(hex) : (base?.color.clone() ?? new Color('#ffffff')),
    map,
    flatShading: true,
  });
  created.userData.shared = true;
  materials.set(key, created);
  return created;
}

function dress(source: Object3D, tint: Tint, brush: boolean, keep = false): Object3D {
  const model = source.clone(true);
  model.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const geometry = node.geometry as BufferGeometry;
    node.material = Array.isArray(node.material)
      ? node.material.map((m: Material) => look(m, tint, geometry, brush, keep))
      : look(node.material as Material, tint, geometry, brush, keep);
    node.userData.shared = true;
  });
  return model;
}

function lodModel(levels: Object3D[], tint: Tint, brush: boolean): LOD {
  const lod = new LOD();
  levels.forEach((level, i) => {
    const model = dress(level, tint, brush);
    model.position.set(0, 0, 0);
    model.userData.lodLevel = i;
    lod.addLevel(model, i === 0 ? 0 : (TREE_LOD.distances[i - 1] ?? Infinity), TREE_LOD.hysteresis);
  });
  return lod;
}

export const assetReady = (file: string): boolean => loaded.has(assetFile(file));

export function asset(file: string, tint: Tint = {}): Group {
  const scene = loaded.get(assetFile(file));
  if (!scene) throw new Error(`aset ${file} belum dimuat`);
  const part = assetNode(file);
  const source = part === undefined ? scene : scene.getObjectByName(part);
  if (!source) throw new Error(`aset ${file}: bagian ${part ?? ''} tidak ada`);
  const lods = part === undefined ? [] : lodNodes(part, (name) => scene.getObjectByName(name) !== undefined);
  const brush = (BRUSH.assets as readonly string[]).includes(assetFile(file));
  const model =
    lods.length === 0
      ? dress(
          source,
          tint,
          brush,
          ASSET_LOOK.keep.some((p) => file.startsWith(p)),
        )
      : lodModel([source, ...lods.map((name) => scene.getObjectByName(name) ?? source)], tint, brush);
  seat(model);
  const holder = new Group();
  holder.add(model);
  holder.name = `asset:${file}`;
  return holder;
}

export function seat(model: Object3D): Object3D {
  const box = bounds(model);
  const center = box.getCenter(new Vector3());
  model.position.set(model.position.x - center.x, model.position.y - box.min.y, model.position.z - center.z);
  return model;
}

export function bounds(object: Object3D): Box3 {
  object.updateWorldMatrix(false, true);
  const box = new Box3();
  const walk = (node: Object3D): void => {
    if (Number(node.userData.lodLevel ?? 0) > 0) return;
    if (node instanceof Mesh) {
      const geometry = node.geometry as BufferGeometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      if (geometry.boundingBox) box.union(geometry.boundingBox.clone().applyMatrix4(node.matrixWorld));
    }
    node.children.forEach(walk);
  };
  walk(object);
  return box;
}

export const sizeOf = (object: Object3D): Vector3 => bounds(object).getSize(new Vector3());

export function fit(object: Object3D, target: number, axis: 'y' | 'xz' = 'y'): Object3D {
  const size = sizeOf(object);
  object.scale.multiplyScalar(fitScale(axis === 'y' ? size.y : Math.max(size.x, size.z), target));
  return object;
}
