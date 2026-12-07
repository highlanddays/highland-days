import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Mesh,
  Object3D,
  type MeshStandardMaterial,
  type Material,
} from 'three';
import { GRASS, OCCLUSION, WORLD_SKIRT } from '../config/world';
import { clumpGeometry, grassMaterial } from '../render/foliage';
import { flowerMeshes, lilyMeshes, reedMeshes, rockMesh } from '../render/decor';
import { obstacle, scatterFlowers, scatterLilies, scatterReeds, scatterRocks } from './nature/decor';
import { distanceKeep, grassBlocks, scatterGrass, visibleCount, type Actor, type GrassClump } from './nature/grass';
import { mergeStatic } from '../render/merge';

const MERGED = ['prop:', 'road', 'bridge:'] as const;
import { bridgesOf, elevation, isBlocked, onStructure, rampAt, type AreaData } from './map/logic';
import { buildTerrain, buildWater, tileHash, type TerrainMesh } from './map/terrain';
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

export const terrainMesh = (area: AreaData, ground: GroundTextures): Mesh => groundMesh(buildTerrain(area), ground, 'terrain');

export const bedMesh = (area: AreaData, ground: GroundTextures): Mesh | null =>
  area.farmable.some(Boolean) ? groundMesh(buildBeds(area), ground, 'field-beds') : null;

export const skirtMesh = (area: AreaData, ground: GroundTextures): Mesh => groundMesh(buildSkirt(area), ground, 'terrain-skirt');

export function waterMesh(area: AreaData): Mesh | null {
  const data = buildWater(area, area.settings.interior === true ? 0 : WORLD_SKIRT);
  if (data.indices.length === 0) return null;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(data.positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(data.uvs, 2));
  geometry.setAttribute('aFlow', new Float32BufferAttribute(data.flows, 2));
  geometry.setAttribute('aDepth', new Float32BufferAttribute(data.depths, 1));
  geometry.setIndex(data.indices);
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, waterMaterial());
  mesh.name = 'water';
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return mesh;
}

let clump: BufferGeometry | null = null;

function blockGeometry(): BufferGeometry {
  clump ??= clumpGeometry();
  const g = new BufferGeometry();
  for (const [name, attribute] of Object.entries(clump.attributes)) g.setAttribute(name, attribute);
  g.setIndex(clump.index);
  g.boundingSphere = clump.boundingSphere?.clone() ?? null;
  return g;
}

function grassBlock(key: string, clumps: readonly GrassClump[]): InstancedMesh {
  const mesh = new InstancedMesh(blockGeometry(), grassMaterial(), clumps.length);
  const shape = new Float32Array(clumps.length * 2);
  const dummy = new Object3D();
  const tint = new Color();
  const dry = new Color(GRASS.color.dry);
  clumps.forEach((c, i) => {
    dummy.position.set(c.x, c.y, c.z);
    dummy.rotation.set(0, c.turn, 0);
    dummy.scale.set(c.width, c.height, c.width);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    tint.setScalar(1 + c.tint * GRASS.color.tint).lerp(dry, c.dry * GRASS.color.dryAmount);
    mesh.setColorAt(i, tint);
    shape[i * 2] = c.blades;
    shape[i * 2 + 1] = c.phase;
  });
  mesh.geometry.setAttribute('aGrass', new InstancedBufferAttribute(shape, 2));
  mesh.name = `grass:${key}`;
  mesh.userData.total = clumps.length;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.computeBoundingSphere();
  return mesh;
}

export function grassMesh(area: AreaData): Group | null {
  const clumps = scatterGrass(area, (x, z) => isBlocked(area, x, z) || onStructure(area, x, z));
  if (clumps.length === 0) return null;
  const g = new Group();
  g.name = 'grass';
  for (const block of grassBlocks(clumps)) g.add(grassBlock(block.key, block.clumps));
  return g;
}

export function decorMesh(area: AreaData): Group | null {
  const blocked = (x: number, z: number) => isBlocked(area, x, z) || onStructure(area, x, z);
  const flowers = flowerMeshes(scatterFlowers(area, blocked));
  const rocks = rockMesh(scatterRocks(area, blocked));
  const solid = (x: number, z: number) => obstacle(area, x, z);
  const reeds = reedMeshes(scatterReeds(area, solid));
  const lilies = lilyMeshes(scatterLilies(area, solid));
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

export function buildArea(area: AreaData, ground: GroundTextures): Group {
  const root = new Group();
  root.name = `area:${area.id}`;
  root.add(terrainMesh(area, ground));
  const beds = bedMesh(area, ground);
  if (beds) root.add(beds);
  const outdoor = area.settings.interior !== true;
  if (outdoor) {
    root.add(skirtMesh(area, ground));
    const grass = grassMesh(area);
    if (grass) root.add(grass);
    const decor = decorMesh(area);
    if (decor) root.add(decor);
  }
  const water = waterMesh(area);
  if (water) root.add(water);
  for (const o of area.objects) if (o.kind === 'road') root.add(roadMesh(area, o));
  for (const b of bridgesOf(area)) root.add(bridgeMesh(b));
  for (const o of area.objects) {
    if (o.kind !== 'prop' || !isPropModel(o.props.model)) continue;
    const x = o.x + o.w / 2;
    const z = o.y + o.h / 2;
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
  const statics = new Group();
  statics.name = 'statics';
  root.add(statics);
  root.updateMatrixWorld(true);
  for (const child of [...root.children]) {
    if (child === statics) continue;
    const fades = OCCLUSION.fade.some((m) => child.name === `prop:${m}`);
    if (fades) mergeStatic(child);
    else if (MERGED.some((p) => child.name.startsWith(p))) {
      const meshes: Object3D[] = [];
      child.traverse((n) => {
        if (n instanceof Mesh && n.userData.dynamic !== true) meshes.push(n);
      });
      for (const m of meshes) statics.attach(m);
    }
  }
  mergeStatic(statics);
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
