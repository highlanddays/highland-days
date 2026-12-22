import {
  BufferAttribute,
  BufferGeometry,
  type Color,
  InstancedMesh,
  LOD,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  SkinnedMesh,
  Vector3,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SHADOW_PROXY } from '../config/graphics';
import { drain, type Steps } from '../engine/slicer';
import { cloneMaterial } from './material';
import { release } from './segments';

interface Piece {
  geometry: BufferGeometry;
  material: Material;
  cast: boolean;
  receive: boolean;
}

type Mapped = Material & {
  map?: Texture | null;
  normalMap?: Texture | null;
  roughnessMap?: Texture | null;
  roughness?: number;
  metalness?: number;
  color?: Color;
  flatShading?: boolean;
  vertexColors: boolean;
};

const texKey = (t: Texture | null | undefined) =>
  t ? `${t.source.uuid}:${String(t.wrapS)}:${String(t.wrapT)}:${String(t.magFilter)}:${String(t.minFilter)}` : '-';

const MERGE_SOURCES = 256;
const canonical = new Map<string, Material>();
const plainMaps = new Map<string, Texture>();

const bakeable = (map: Texture | null | undefined): map is Texture => !!map && map.rotation === 0;

function keyOf(m: Mapped): string {
  const map = m.map;
  if (map && !bakeable(map)) return `uuid:${m.uuid}`;
  return [
    m.type,
    m.color ? 'vc' : '',
    texKey(map),
    texKey(m.normalMap),
    texKey(m.roughnessMap),
    String(m.roughness ?? ''),
    String(m.metalness ?? ''),
    String(m.transparent),
    String(m.opacity),
    String(m.side),
    String(m.flatShading ?? false),
    String(m.color ? true : m.vertexColors),
    String(m.alphaTest),
    String(m.depthWrite),
    String(m.blending),
    Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : '',
    JSON.stringify(m.userData.glow ?? null),
  ].join('|');
}

function plainMap(map: Texture): Texture {
  const key = `${map.source.uuid}:${String(map.wrapS)}:${String(map.wrapT)}:${String(map.magFilter)}:${String(map.minFilter)}`;
  let plain = plainMaps.get(key);
  if (!plain) {
    plain = map.clone();
    plain.repeat.set(1, 1);
    plain.offset.set(0, 0);
    plain.needsUpdate = true;
    plainMaps.set(key, plain);
  }
  return plain;
}

function shared(m: Mapped): Material {
  const key = keyOf(m);
  if (key.startsWith('uuid:')) return m;
  let c = canonical.get(key);
  if (!c) {
    c = cloneMaterial(m);
    const cm = c as Mapped;
    if (cm.map) cm.map = plainMap(cm.map);
    if (cm.normalMap) cm.normalMap = plainMap(cm.normalMap);
    if (cm.roughnessMap) cm.roughnessMap = plainMap(cm.roughnessMap);
    if (cm.color) {
      cm.color.setRGB(1, 1, 1);
      cm.vertexColors = true;
    }
    c.userData.shared = true;
    c.userData.sources = [];
    c.userData.from = [];
    canonical.set(key, c);
  }
  const sources = c.userData.sources as string[];
  const from = c.userData.from as string[];
  if (m.name && !sources.includes(m.name)) sources.push(m.name);
  if (from.length < MERGE_SOURCES && !from.includes(m.uuid)) from.push(m.uuid);
  return c;
}

function slice(geometry: BufferGeometry, start: number, count: number): BufferGeometry {
  const out = new BufferGeometry();
  for (const [name, attr] of Object.entries(geometry.attributes)) {
    const a = attr as BufferAttribute;
    out.setAttribute(name, new BufferAttribute(a.array.slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize, a.normalized));
  }
  return out;
}

function bakeUv(geometry: BufferGeometry, map: Texture | null | undefined): void {
  const uv = geometry.getAttribute('uv') as BufferAttribute | undefined;
  if (!uv || !bakeable(map)) return;
  const { x: rx, y: ry } = map.repeat;
  const { x: ox, y: oy } = map.offset;
  if (rx === 1 && ry === 1 && ox === 0 && oy === 0) return;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rx + ox, uv.getY(i) * ry + oy);
}

export function bakeColor(geometry: BufferGeometry, source: Mapped): void {
  const color = source.color;
  if (!color || keyOf(source).startsWith('uuid:')) return;
  const count = geometry.getAttribute('position').count;
  const old = source.vertexColors ? (geometry.getAttribute('color') as BufferAttribute | undefined) : undefined;
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    out[i * 3] = color.r * (old ? old.getX(i) : 1);
    out[i * 3 + 1] = color.g * (old ? old.getY(i) : 1);
    out[i * 3 + 2] = color.b * (old ? old.getZ(i) : 1);
  }
  geometry.setAttribute('color', new BufferAttribute(out, 3));
}

function pieces(mesh: Mesh, relative: Matrix4): Piece[] {
  const base = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  base.applyMatrix4(relative);
  const materials = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as Mapped[];
  const total = (base.getAttribute('position') as BufferAttribute).count;
  const groups = Array.isArray(mesh.material) && base.groups.length > 0 ? base.groups : [{ start: 0, count: total, materialIndex: 0 }];
  const out: Piece[] = [];
  for (const g of groups) {
    const source = materials[g.materialIndex ?? 0];
    if (!source || g.count <= 0) continue;
    const geometry = groups.length === 1 ? base : slice(base, g.start, g.count);
    bakeUv(geometry, source.map);
    bakeColor(geometry, source);
    out.push({ geometry, material: shared(source), cast: mesh.castShadow, receive: mesh.receiveShadow });
  }
  return out;
}

const mergeable = (node: Object3D): node is Mesh =>
  node instanceof Mesh &&
  !(node instanceof SkinnedMesh) &&
  !(node instanceof InstancedMesh) &&
  node.userData.dynamic !== true &&
  node.userData.shadowOnly !== true &&
  !node.morphTargetInfluences;

const isLod = (node: Object3D): node is LOD => node instanceof LOD;

function collect(node: Object3D, root: Object3D, meshes: Mesh[], lods: LOD[]): void {
  if (node !== root && isLod(node)) {
    lods.push(node);
    return;
  }
  if (node !== root && mergeable(node)) meshes.push(node);
  for (const child of node.children) collect(child, root, meshes, lods);
}

export interface OwnedRange {
  owner: Object3D;
  start: number;
  count: number;
}

export const mergeStatic = (root: Object3D, owners?: ReadonlyMap<Object3D, Object3D>): number => drain(mergeSteps(root, owners));

export function* mergeSteps(root: Object3D, owners?: ReadonlyMap<Object3D, Object3D>): Steps<number> {
  root.updateMatrixWorld(true);
  const inverse = new Matrix4().copy(root.matrixWorld).invert();
  const meshes: Mesh[] = [];
  const lods: LOD[] = [];
  collect(root, root, meshes, lods);
  let levels = 0;
  for (const lod of lods) for (const level of lod.levels) levels += yield* mergeSteps(level.object);
  if (meshes.length < 2 && !meshes.some((m) => owners?.has(m))) return levels + meshes.length;
  const buckets = new Map<
    string,
    { material: Material; cast: boolean; receive: boolean; geometries: BufferGeometry[]; owners: (Object3D | null)[] }
  >();
  for (const mesh of meshes) {
    const relative = new Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
    for (const p of pieces(mesh, relative)) {
      const attrs = Object.keys(p.geometry.attributes).sort().join(',');
      const key = `${p.material.uuid}|${attrs}|${String(p.cast)}|${String(p.receive)}`;
      let b = buckets.get(key);
      if (!b) {
        b = { material: p.material, cast: p.cast, receive: p.receive, geometries: [], owners: [] };
        buckets.set(key, b);
      }
      b.geometries.push(p.geometry);
      b.owners.push(owners?.get(mesh) ?? null);
    }
    yield;
  }
  for (const mesh of meshes) {
    mesh.removeFromParent();
    if (mesh.userData.shared !== true) release(mesh.geometry);
  }
  let count = 0;
  for (const b of buckets.values()) {
    const ranges: OwnedRange[] = [];
    let start = 0;
    b.geometries.forEach((g, i) => {
      const n = g.getAttribute('position').count;
      const owner = b.owners[i];
      const last = ranges.at(-1);
      if (owner && last?.owner === owner && last.start + last.count === start) last.count += n;
      else if (owner) ranges.push({ owner, start, count: n });
      start += n;
    });
    const geometry = b.geometries.length === 1 ? b.geometries[0] : mergeGeometries(b.geometries, false);
    if (!geometry) continue;
    if (b.geometries.length > 1) for (const g of b.geometries) g.dispose();
    geometry.computeBoundingSphere();
    const merged = new Mesh(geometry, b.material);
    merged.name = 'merged';
    merged.castShadow = b.cast;
    merged.receiveShadow = b.receive;
    if (ranges.length > 0) merged.userData.owners = ranges;
    root.add(merged);
    count++;
    yield;
  }
  return levels + count;
}

export const SHADOW_LAYER = 1;

const proxyMaterials = new Map<string, Material>();

function proxyMaterial(source: Material): Material {
  const key = `${String(source.side)}|${String(source.shadowSide)}`;
  let m = proxyMaterials.get(key);
  if (!m) {
    m = new MeshBasicMaterial({ side: source.side, colorWrite: false, depthWrite: false });
    m.shadowSide = source.shadowSide;
    m.userData.shared = true;
    proxyMaterials.set(key, m);
  }
  return m;
}

const underLod = (node: Object3D, root: Object3D): boolean => {
  for (let p = node.parent; p && p !== root; p = p.parent) if (isLod(p) || !p.visible) return true;
  return false;
};

const castsPlainShadow = (mesh: Mesh): boolean => {
  if (Array.isArray(mesh.material) || mesh.customDepthMaterial || mesh.customDistanceMaterial) return false;
  return !mesh.material.transparent && mesh.material.alphaTest === 0;
};

function triangles(mesh: Mesh, relative: Matrix4, cell: number, add: (key: string, a: Vector3, b: Vector3, c: Vector3) => void): void {
  const pos = mesh.geometry.getAttribute('position') as BufferAttribute;
  const index = mesh.geometry.index;
  const total = index ? index.count : pos.count;
  const at = (i: number, v: Vector3) => v.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(relative);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  for (let t = 0; t + 2 < total; t += 3) {
    at(t, a);
    at(t + 1, b);
    at(t + 2, c);
    const cx = Math.floor((a.x + b.x + c.x) / 3 / cell);
    const cz = Math.floor((a.z + b.z + c.z) / 3 / cell);
    add(`${String(cx)}:${String(cz)}`, a, b, c);
  }
}

export const shadowProxy = (root: Object3D, cell: number = SHADOW_PROXY.cell): number => drain(shadowSteps(root, cell));

export function* shadowSteps(root: Object3D, cell: number = SHADOW_PROXY.cell): Steps<number> {
  root.updateMatrixWorld(true);
  const inverse = new Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<string, { material: Material; xyz: number[] }>();
  const nodes: Mesh[] = [];
  root.traverse((child) => {
    if (child.name !== 'merged' || !(child instanceof Mesh)) return;
    const node = child as Mesh;
    if (node.castShadow && node.visible && castsPlainShadow(node) && !underLod(node, root)) nodes.push(node);
  });
  for (const node of nodes) {
    const material = proxyMaterial(node.material as Material);
    triangles(node, new Matrix4().multiplyMatrices(inverse, node.matrixWorld), cell, (key, a, b, c) => {
      const id = `${material.uuid}|${key}`;
      let bucket = buckets.get(id);
      if (!bucket) {
        bucket = { material, xyz: [] };
        buckets.set(id, bucket);
      }
      bucket.xyz.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    });
    node.castShadow = false;
    yield;
  }
  for (const b of buckets.values()) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(b.xyz), 3));
    geometry.computeBoundingSphere();
    const proxy = new Mesh(geometry, b.material);
    proxy.name = 'shadow-proxy';
    proxy.castShadow = true;
    proxy.receiveShadow = false;
    proxy.layers.set(SHADOW_LAYER);
    root.add(proxy);
  }
  return buckets.size;
}
