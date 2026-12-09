import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  type Object3D,
  type MeshStandardMaterial,
  type Material,
  Vector3,
} from 'three';
import { STATIC_CELL, TERRAIN_PIECE } from '../config/graphics';
import { profile } from '../render/look';
import { GRASS, OCCLUSION, WATER, WORLD_SKIRT } from '../config/world';
import { flowerMeshes, lilyMeshes, reedMeshes, rockMesh } from '../render/decor';
import { inRegion, obstacle, scatterFlowers, scatterLilies, scatterReeds, scatterRocks, type Region } from './nature/decor';
import { distanceKeep, visibleCount, type Actor } from './nature/grass';
import { mergeStatic, shadowProxy } from '../render/merge';

const MERGED = ['prop:', 'road', 'bridge:'] as const;
import { bridgesOf, elevation, isBlocked, onStructure, rampAt, type AreaData } from './map/logic';
import { buildHorizon, buildTerrain, buildWater, tileHash, type TerrainMesh, type TileRegion, type WaterMesh } from './map/terrain';
import { buildSkirt } from './map/skirt';
import { preloadAssets } from './props/assets';
import { assetsFor } from './props/logic';
import { PROP_FACTORIES, isPropModel } from './props/registry';
import { roadMesh } from './road/mesh';
import { bridgeMesh } from './water/bridge';
import { groundMaterial, type GroundTextures } from '../render/ground';
import { buildBeds } from './map/bed';
import { waterMaterial } from '../render/water';

let groundShared: { textures: GroundTextures; material: MeshStandardMaterial } | null = null;

function sharedGround(textures: GroundTextures): MeshStandardMaterial {
  if (groundShared?.textures !== textures) {
    const material = groundMaterial(textures);
    material.userData.shared = true;
    groundShared = { textures, material };
  }
  return groundShared.material;
}

function groundMesh(data: TerrainMesh, ground: GroundTextures, name: string): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(data.positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(data.normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(data.uvs, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(data.colors, 3));
  geometry.setAttribute('aLayers', new Float32BufferAttribute(data.layers, 4));
  geometry.setAttribute('aWeights', new Float32BufferAttribute(data.weights, 4));
  geometry.setIndex(data.indices);
  geometry.computeBoundingSphere();
  const mesh = new Mesh(geometry, sharedGround(ground));
  mesh.name = name;
  mesh.receiveShadow = true;
  return mesh;
}

export const terrainMesh = (area: AreaData, ground: GroundTextures, region?: TileRegion): Mesh =>
  groundMesh(buildTerrain(area, region, profile().terrainRock), ground, 'terrain');

export function bedMesh(area: AreaData, ground: GroundTextures, region?: TileRegion): Mesh | null {
  const data = buildBeds(area, undefined, region);
  return data.indices.length > 0 ? groundMesh(data, ground, 'field-beds') : null;
}

export const skirtMesh = (area: AreaData, ground: GroundTextures): Mesh => groundMesh(buildSkirt(area), ground, 'terrain-skirt');

export const waterMesh = (area: AreaData, region?: TileRegion): Mesh | null =>
  waterOf(
    buildWater(area, area.settings.interior === true || region || area.settings.sea === true ? 0 : WORLD_SKIRT, undefined, region),
    'water',
  );

export const horizonMesh = (area: AreaData): Mesh | null =>
  area.settings.sea === true ? waterOf(buildHorizon(area), 'sea-horizon') : null;

function waterOf(data: WaterMesh, name: string): Mesh | null {
  if (data.indices.length === 0) return null;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(data.positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(data.uvs, 2));
  geometry.setAttribute('aFlow', new Float32BufferAttribute(data.flows, 2));
  geometry.setAttribute('aDepth', new Float32BufferAttribute(data.depths, 1));
  geometry.setAttribute('aSea', new Float32BufferAttribute(data.seas, 1));
  geometry.setIndex(data.indices);
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, waterMaterial());
  mesh.name = name;
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  mesh.layers.set(WATER.view.layer);
  return mesh;
}

export function decorMesh(area: AreaData, region?: Region): Group | null {
  const blocked = (x: number, z: number) => isBlocked(area, x, z) || onStructure(area, x, z);
  const flowers = flowerMeshes(scatterFlowers(area, blocked, undefined, region));
  const rocks = rockMesh(scatterRocks(area, blocked, undefined, region));
  const solid = (x: number, z: number) => obstacle(area, x, z);
  const reeds = reedMeshes(scatterReeds(area, solid, undefined, region));
  const lilies = lilyMeshes(scatterLilies(area, solid, undefined, undefined, region));
  const parts = [flowers, rocks, reeds, lilies].filter((p) => p !== null);
  if (parts.length === 0) return null;
  const g = new Group();
  g.name = 'decor';
  g.add(...parts);
  return g;
}

export function setGrassDensity(grass: Object3D | null, density: number, focus: Actor | null): void {
  grass?.children.forEach((m) => {
    if (!(m instanceof InstancedMesh)) return;
    const c = m.boundingSphere?.center;
    const near = focus && c ? Math.max(0, Math.hypot(c.x - focus.x, c.z - focus.z) - GRASS.block * 0.5) : 0;
    m.count = visibleCount(Number(m.userData.total), density * distanceKeep(near));
  });
}

export const preloadArea = (area: AreaData): Promise<void> =>
  preloadAssets(assetsFor(area.objects.filter((o) => o.kind === 'prop').map((o) => o.props.model)));

export const buildArea = (area: AreaData, ground: GroundTextures): Group => buildPart(area, ground, `area:${area.id}`);

export function buildChunk(area: AreaData, ground: GroundTextures, cx: number, cz: number, size: number): Group {
  const region = { x0: cx * size, y0: cz * size, x1: (cx + 1) * size, y1: (cz + 1) * size };
  return buildPart(area, ground, `chunk:${String(cx)}:${String(cz)}`, region);
}

export function terrainPieces(region?: TileRegion, size: number = TERRAIN_PIECE): (TileRegion | undefined)[] {
  if (!region) return [undefined];
  const out: TileRegion[] = [];
  for (let y0 = region.y0; y0 < region.y1; y0 += size)
    for (let x0 = region.x0; x0 < region.x1; x0 += size)
      out.push({ x0, y0, x1: Math.min(region.x1, x0 + size), y1: Math.min(region.y1, y0 + size) });
  return out;
}

function buildPart(area: AreaData, ground: GroundTextures, name: string, region?: TileRegion): Group {
  const root = new Group();
  root.name = name;
  const meters = region ? { x0: region.x0, z0: region.y0, x1: region.x1, z1: region.y1 } : undefined;
  const mine = (x: number, z: number) => inRegion(meters, x, z);
  for (const piece of terrainPieces(region)) root.add(terrainMesh(area, ground, piece));
  const beds = bedMesh(area, ground, region);
  if (beds) root.add(beds);
  const outdoor = area.settings.interior !== true;
  if (outdoor) {
    const horizon = region ? null : horizonMesh(area);
    if (horizon) root.add(horizon);
    else if (!region) root.add(skirtMesh(area, ground));
    const decor = decorMesh(area, meters);
    if (decor) root.add(decor);
  }
  const water = waterMesh(area, region);
  if (water) root.add(water);
  for (const o of area.objects) if (o.kind === 'road' && mine(o.x + o.w / 2, o.y + o.h / 2)) root.add(roadMesh(area, o));
  for (const b of bridgesOf(area)) if (mine(b.x + b.w / 2, b.y + b.h / 2)) root.add(bridgeMesh(b));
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
    const celled = STATIC_CELL.models.some((m) => child.name === `prop:${m}`);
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
        if (fades) owners.set(m, child);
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
