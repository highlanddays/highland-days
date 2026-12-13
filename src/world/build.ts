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
import { mergeStatic, shadowProxy } from '../render/merge';
import { bridgesOf, elevation, rampAt, type AreaData } from './map/logic';
import { buildHorizon, tileHash, type TerrainMesh, type TileRegion, type WaterMesh } from './map/terrain';
import { buildSkirt } from './map/skirt';
import { preloadAssets } from './props/assets';
import { assetsFor } from './props/logic';
import { PROP_FACTORIES, isPropModel } from './props/registry';
import { roadMesh } from './road/mesh';
import { bridgeMesh } from './water/bridge';
import { groundMaterial, type GroundTextures } from '../render/ground';
import { waterMaterial } from '../render/water';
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
    water: water.indices.length > 0 ? waterOf(packWater(water), 'far-water') : null,
  };
}

export const skirtMesh = (area: AreaData, ground: GroundTextures): Mesh =>
  groundMesh(packGround(buildSkirt(area)), ground, 'terrain-skirt');

export function horizonMesh(area: AreaData): Mesh | null {
  if (area.settings.sea !== true) return null;
  const data = buildHorizon(area);
  return data.indices.length > 0 ? waterOf(packWater(data), 'sea-horizon') : null;
}

function waterOf(data: WaterArrays, name: string): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(data.positions, 3));
  geometry.setAttribute('uv', new BufferAttribute(data.uvs, 2));
  geometry.setAttribute('aFlow', new BufferAttribute(data.flows, 2));
  geometry.setAttribute('aDepth', new BufferAttribute(data.depths, 1));
  geometry.setAttribute('aSea', new BufferAttribute(data.seas, 1));
  geometry.setIndex(new BufferAttribute(data.indices, 1));
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, waterMaterial());
  mesh.name = name;
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  mesh.layers.set(WATER.view.layer);
  return mesh;
}

function decorGroup(data: DecorData): Group | null {
  const parts = [flowerMeshes(data.flowers), rockMesh(data.rocks), reedMeshes(data.reeds), lilyMeshes(data.lilies)].filter(
    (p) => p !== null,
  );
  if (parts.length === 0) return null;
  const g = new Group();
  g.name = 'decor';
  g.add(...parts);
  return g;
}

export function setGrassDensity(grass: Object3D | null, density: number, focus: Actor | null, far = 1): void {
  grass?.children.forEach((m) => {
    if (!(m instanceof InstancedMesh)) return;
    const c = m.boundingSphere?.center;
    const near = focus && c ? Math.max(0, Math.hypot(c.x - focus.x, c.z - focus.z) - GRASS.block * 0.5) : 0;
    m.count = visibleCount(Number(m.userData.total), density * distanceKeep(near) * farKeep(near, far));
  });
}

export const preloadArea = (area: AreaData): Promise<void> =>
  preloadAssets(assetsFor(area.objects.filter((o) => o.kind === 'prop').map((o) => o.props.model)));

export const buildArea = (area: AreaData, ground: GroundTextures): Group =>
  buildPart(area, ground, `area:${area.id}`, undefined, partData(area, undefined, profile().terrainRock));

export function buildChunk(area: AreaData, ground: GroundTextures, cx: number, cz: number, size: number, data?: PartData): Group {
  const region = chunkRegion(cx, cz, size);
  return buildPart(area, ground, `chunk:${String(cx)}:${String(cz)}`, region, data ?? partData(area, region, profile().terrainRock));
}

function buildPart(area: AreaData, ground: GroundTextures, name: string, region: TileRegion | undefined, data: PartData): Group {
  const root = new Group();
  root.name = name;
  const meters = metersOf(region);
  const mine = (x: number, z: number) => inRegion(meters, x, z);
  for (const piece of data.pieces) root.add(groundMesh(piece, ground, 'terrain'));
  if (data.beds) root.add(groundMesh(data.beds, ground, 'field-beds'));
  if (area.settings.interior !== true) {
    const horizon = region ? null : horizonMesh(area);
    if (horizon) root.add(horizon);
    else if (!region) root.add(skirtMesh(area, ground));
    const decor = data.decor ? decorGroup(data.decor) : null;
    if (decor) root.add(decor);
  }
  if (data.water) root.add(waterOf(data.water, 'water'));
  for (const o of area.objects) if (o.kind === 'road' && mine(o.x + o.w / 2, o.y + o.h / 2)) root.add(roadMesh(area, o));
  for (const b of bridgesOf(area)) if (mine(b.cx, b.cy)) root.add(bridgeMesh(b));
  for (const o of area.objects) {
    if (o.kind !== 'prop' || !isPropModel(o.props.model)) continue;
    const x = o.x + o.w / 2;
    const z = o.y + o.h / 2;
    if (!mine(x, z)) continue;
    const prop = PROP_FACTORIES[o.props.model](o.props, tileHash(Math.round(x * 4), Math.round(z * 4), 7));
    const ramp = o.props.model === 'stairs' ? rampAt(area, x, z) : null;
    prop.position.set(x, ramp ? ramp.base : elevation(area, x, z), z);
    prop.rotation.y = (-Number(o.props.rotation ?? 0) * Math.PI) / 180;
    prop.name = `prop:${o.props.model}`;
    prop.traverse((n) => {
      n.castShadow = n.userData.shadow !== false;
      n.receiveShadow = true;
    });
    root.add(prop);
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
    if (fades && child.getObjectsByProperty('isLOD', true).length > 0) mergeStatic(child);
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
  for (const g of cells.values()) mergeStatic(g, owners);
  shadowProxy(root);
  return root;
}

export function disposeTree(root: Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh) || node.userData.shared === true) return;
    (node.geometry as BufferGeometry).dispose();
    const materials: Material[] = Array.isArray(node.material) ? (node.material as Material[]) : [node.material as Material];
    for (const m of materials) if (m.userData.shared !== true) m.dispose();
  });
  root.removeFromParent();
}
