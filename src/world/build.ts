import {
  BufferGeometry,
  Float32BufferAttribute,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  Object3D,
  MeshLambertMaterial,
  type MeshStandardMaterial,
  PlaneGeometry,
  type Material,
} from 'three';
import { OCCLUSION, WORLD_SKIRT } from '../config/world';
import { mergeStatic } from '../render/merge';

const MERGED = ['prop:', 'road', 'bridge:'] as const;
import { bridgesOf, elevation, isBlocked, type AreaData } from './map/logic';
import { buildTerrain, buildWater, scatterTufts, tileHash, type TerrainMesh } from './map/terrain';
import { buildSkirt } from './map/skirt';
import { preloadAssets } from './props/assets';
import { assetsFor } from './props/logic';
import { PROP_FACTORIES, isPropModel } from './props/registry';
import { TEX } from './props/textures';
import { roadMesh } from './road/mesh';
import { bridgeMesh } from './water/bridge';
import { groundMaterial, type GroundTextures } from '../render/ground';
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

export function tuftMesh(area: AreaData): InstancedMesh | null {
  const tufts = scatterTufts(area, (x, y) => isBlocked(area, x, y));
  if (tufts.length === 0) return null;
  const blade = new PlaneGeometry(0.55, 0.55);
  blade.translate(0, 0.27, 0);
  const mesh = new InstancedMesh(blade, new MeshLambertMaterial({ map: TEX.tuft(), alphaTest: 0.5, side: DoubleSide }), tufts.length * 2);
  const dummy = new Object3D();
  tufts.forEach((t, i) => {
    for (let k = 0; k < 2; k++) {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.turn + (k * Math.PI) / 2, 0);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i * 2 + k, dummy.matrix);
    }
  });
  mesh.name = 'tufts';
  mesh.receiveShadow = true;
  return mesh;
}

export const preloadArea = (area: AreaData): Promise<void> =>
  preloadAssets(assetsFor(area.objects.filter((o) => o.kind === 'prop').map((o) => o.props.model)));

export function buildArea(area: AreaData, ground: GroundTextures): Group {
  const root = new Group();
  root.name = `area:${area.id}`;
  root.add(terrainMesh(area, ground));
  const outdoor = area.settings.interior !== true;
  if (outdoor) {
    root.add(skirtMesh(area, ground));
    const tufts = tuftMesh(area);
    if (tufts) root.add(tufts);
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
    prop.position.set(x, elevation(area, x, z), z);
    prop.rotation.y = (-Number(o.props.rotation ?? 0) * Math.PI) / 180;
    prop.name = `prop:${o.props.model}`;
    prop.traverse((n) => {
      n.castShadow = true;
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
