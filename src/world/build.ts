import {
  BufferAttribute,
  BufferGeometry,
  Group,
  InstancedMesh,
  Mesh,
  type Object3D,
  type MeshStandardMaterial,
  type Material,
  Vector3,
} from 'three';
import { STATIC_CELL } from '../config/graphics';
import { profile } from '../render/look';
import { GRASS, OCCLUSION, WATER } from '../config/world';
import { flowerMeshes, lilyMeshes, reedMeshes, rockMesh } from '../render/decor';
import { inRegion } from './nature/decor';
import { distanceKeep, farKeep, visibleCount, type Actor } from './nature/grass';
import { mergeSteps, shadowSteps } from '../render/merge';
import { drain, type Steps } from '../engine/slicer';
import { centerOf } from '../render/bounds';
import { release } from '../render/segments';
import { bridgesOf, elevation, rampAt, type AreaData } from './map/logic';
import { propSeed } from './map/hash';
import { buildHorizon, type TerrainMesh, type TileRegion, type WaterMesh } from './map/terrain';
import { buildSkirt } from './map/skirt';
import { preloadAssets } from './props/assets';
import { assetsFor } from './props/logic';
import { PROP_FACTORIES, isPropModel } from './props/registry';
import { roadMesh } from './road/mesh';
import { bridgeMesh } from './water/bridge';
import { isWaterTile, waterSurface } from './water/logic';
import { groundMaterial, type GroundTextures } from '../render/ground';
import { waterMaterial } from '../render/water';
import { surfaceSet } from '../render/surfaces';
import {
  chunkRegion,
  metersOf,
  packGround,
  packWater,
  partData,
  type DecorData,
  type GroundArrays,
  type PartData,
  type WaterArrays,
} from './stream/chunkData';

export { terrainPieces } from './stream/chunkData';

const MERGED = ['prop:', 'road', 'bridge:'] as const;

let groundShared: { textures: GroundTextures; material: MeshStandardMaterial } | null = null;

function sharedGround(textures: GroundTextures): MeshStandardMaterial {
  if (groundShared?.textures !== textures) {
    const material = groundMaterial(textures);
    material.userData.shared = true;
    groundShared = { textures, material };
  }
  return groundShared.material;
}

function groundMesh(data: GroundArrays, ground: GroundTextures, name: string): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(data.positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(data.normals, 3));
  geometry.setAttribute('uv', new BufferAttribute(data.uvs, 2));
  geometry.setAttribute('color', new BufferAttribute(data.colors, 3));
  geometry.setAttribute('aLayers', new BufferAttribute(data.layers, 4));
  geometry.setAttribute('aWeights', new BufferAttribute(data.weights, 4));
  geometry.setIndex(new BufferAttribute(data.indices, 1));
  geometry.computeBoundingSphere();
  const mesh = new Mesh(geometry, sharedGround(ground));
  mesh.name = name;
  mesh.receiveShadow = true;
  return mesh;
}

export function farMeshes(terrain: TerrainMesh, water: WaterMesh, ground: GroundTextures): { terrain: Mesh; water: Mesh | null } {
  return {
    terrain: groundMesh(packGround(terrain), ground, 'far-terrain'),
    water: water.indices.length > 0 ? waterOf(packWater(water), 'far-water', sharedFarWater()) : null,
  };
}

export const skirtMesh = (area: AreaData, ground: GroundTextures): Mesh =>
  groundMesh(packGround(buildSkirt(area)), ground, 'terrain-skirt');

export function horizonMesh(area: AreaData): Mesh | null {
  if (area.settings.sea !== true) return null;
  const data = buildHorizon(area);
  return data.indices.length > 0 ? waterOf(packWater(data), 'sea-horizon') : null;
}

let farWaterShared: { set: ReturnType<typeof surfaceSet>; material: MeshStandardMaterial } | null = null;

function sharedFarWater(): MeshStandardMaterial {
  const set = surfaceSet('water');
  if (farWaterShared?.set !== set) {
    const material = waterMaterial();
    material.userData.shared = true;
    farWaterShared = { set, material };
  }
  return farWaterShared.material;
}

function waterOf(data: WaterArrays, name: string, material: MeshStandardMaterial = waterMaterial()): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(data.positions, 3));
  geometry.setAttribute('uv', new BufferAttribute(data.uvs, 2));
  geometry.setAttribute('aFlow', new BufferAttribute(data.flows, 2));
  geometry.setAttribute('aDepth', new BufferAttribute(data.depths, 1));
  geometry.setAttribute('aSea', new BufferAttribute(data.seas, 1));
  geometry.setIndex(new BufferAttribute(data.indices, 1));
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  mesh.layers.set(WATER.view.layer);
  return mesh;
}

function* decorSteps(data: DecorData): Steps<Group | null> {
  const makers = [
    () => flowerMeshes(data.flowers),
    () => rockMesh(data.rocks),
    () => reedMeshes(data.reeds),
    () => lilyMeshes(data.lilies),
  ];
  const g = new Group();
  g.name = 'decor';
  for (const make of makers) {
    const part = make();
    if (part) g.add(part);
    yield;
  }
  return g.children.length > 0 ? g : null;
}

export function setGrassDensity(grass: Object3D | null, density: number, focus: Actor | null, far = 1): void {
  grass?.children.forEach((m) => {
    if (!(m instanceof InstancedMesh)) return;
    const c = m.boundingSphere?.center;
    const near = focus && c ? Math.max(0, Math.hypot(c.x - focus.x, c.z - focus.z) - GRASS.block * 0.5) : 0;
    m.count = visibleCount(Number(m.userData.total), density * distanceKeep(near) * farKeep(near, far));
  });
}

export const preloadModels = (models: Iterable<unknown>): Promise<void> => preloadAssets(assetsFor(models));

export const preloadArea = (area: AreaData): Promise<void> =>
  preloadModels(area.objects.filter((o) => o.kind === 'prop').map((o) => o.props.model));

export const buildArea = (area: AreaData, ground: GroundTextures): Group =>
  buildPart(area, ground, `area:${area.id}`, undefined, partData(area, undefined, profile().terrainRock));

export const buildChunk = (area: AreaData, ground: GroundTextures, cx: number, cz: number, size: number, data?: PartData): Group =>
  drain(chunkSteps(area, ground, cx, cz, size, data));

export function chunkSteps(area: AreaData, ground: GroundTextures, cx: number, cz: number, size: number, data?: PartData): Steps<Group> {
  const region = chunkRegion(cx, cz, size);
  return partSteps(area, ground, `chunk:${String(cx)}:${String(cz)}`, region, data ?? partData(area, region, profile().terrainRock));
}

const buildPart = (area: AreaData, ground: GroundTextures, name: string, region: TileRegion | undefined, data: PartData): Group =>
  drain(partSteps(area, ground, name, region, data));

function* partSteps(area: AreaData, ground: GroundTextures, name: string, region: TileRegion | undefined, data: PartData): Steps<Group> {
  const root = new Group();
  root.name = name;
  const meters = metersOf(region);
  const mine = (x: number, z: number) => inRegion(meters, x, z);
  for (const piece of data.pieces) {
    root.add(groundMesh(piece, ground, 'terrain'));
    yield;
  }
  if (data.beds) root.add(groundMesh(data.beds, ground, 'field-beds'));
  if (area.settings.interior !== true) {
    const horizon = region ? null : horizonMesh(area);
    if (horizon) root.add(horizon);
    else if (!region) root.add(skirtMesh(area, ground));
    const decor = data.decor ? yield* decorSteps(data.decor) : null;
    if (decor) root.add(decor);
  }
  if (data.water) {
    root.add(waterOf(data.water, 'water'));
    yield;
  }
  for (const o of area.objects)
    if (o.kind === 'road' && mine(o.x + o.w / 2, o.y + o.h / 2)) {
      root.add(roadMesh(area, o));
      yield;
    }
  for (const b of bridgesOf(area))
    if (mine(b.cx, b.cy)) {
      root.add(bridgeMesh(b));
      yield;
    }
  for (const o of area.objects) {
    if (o.kind !== 'prop' || !isPropModel(o.props.model)) continue;
    const x = o.x + o.w / 2;
    const z = o.y + o.h / 2;
    if (!mine(x, z)) continue;
    const prop = PROP_FACTORIES[o.props.model](o.props, propSeed(x, z));
    const ramp = o.props.model === 'stairs' ? rampAt(area, x, z) : null;
    const floats = o.props.model === 'boat' && isWaterTile(area, Math.floor(x), Math.floor(z));
    prop.position.set(x, ramp ? ramp.base : floats ? waterSurface(area, x, z) : elevation(area, x, z), z);
    prop.rotation.y = (-Number(o.props.rotation ?? 0) * Math.PI) / 180;
    prop.name = `prop:${o.props.model}`;
    prop.traverse((n) => {
      n.castShadow = n.userData.shadow !== false;
      n.receiveShadow = true;
    });
    root.add(prop);
    yield;
  }
  const cells = new Map<string, Group>();
  const cellOf = (child: Object3D): Group => {
    const celled = child.name.startsWith('prop:');
    const c = celled ? child.getWorldPosition(new Vector3()) : null;
    const key = c ? `${String(Math.floor(c.x / STATIC_CELL.size))}:${String(Math.floor(c.z / STATIC_CELL.size))}` : 'all';
    let g = cells.get(key);
    if (!g) {
      g = new Group();
      g.name = `statics:${key}`;
      root.add(g);
      cells.set(key, g);
    }
    return g;
  };
  root.updateMatrixWorld(true);
  const owners = new Map<Object3D, Object3D>();
  for (const child of [...root.children]) {
    const fades = OCCLUSION.fade.some((m) => child.name === `prop:${m}`);
    if (fades && child.getObjectsByProperty('isLOD', true).length > 0) yield* mergeSteps(child);
    else if (fades || MERGED.some((p) => child.name.startsWith(p))) {
      const meshes: Object3D[] = [];
      child.traverse((n) => {
        if (n instanceof Mesh && n.userData.dynamic !== true) meshes.push(n);
      });
      const cell = cellOf(child);
      for (const m of meshes) {
        cell.attach(m);
        if (fades && m.userData.seeThrough !== true) owners.set(m, child);
      }
    }
  }
  for (const g of cells.values()) yield* mergeSteps(g, owners);
  yield* shadowSteps(root);
  yield* centerSteps(root);
  return root;
}

function* centerSteps(root: Object3D): Steps<void> {
  for (const child of root.children) {
    if (child.name === 'decor')
      for (const kind of child.children) {
        if (kind.children.length === 0) centerOf(kind);
        else for (const block of kind.children) centerOf(block);
      }
    else if (child.name.startsWith('statics:') || child.name.startsWith('prop:')) centerOf(child);
    else continue;
    yield;
  }
}

export function disposeTree(root: Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh) || node.userData.shared === true) return;
    release(node.geometry as BufferGeometry);
    const materials: Material[] = Array.isArray(node.material) ? (node.material as Material[]) : [node.material as Material];
    for (const m of materials) if (m.userData.shared !== true) m.dispose();
  });
  root.removeFromParent();
}
