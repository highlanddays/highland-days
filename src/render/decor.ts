import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FLOWERS, ROCKS } from '../config/world';
import { decorBlocks, type Flower, type Rock } from '../world/nature/decor';
import { flowerMaterial } from './foliage';

export interface FlowerData {
  positions: number[];
  normals: number[];
  colors: number[];
  bend: number[];
  mask: number[];
}

const rgb = (hex: string): [number, number, number] => {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
};

export function flowerData(petals: number = FLOWERS.petals): FlowerData {
  const d: FlowerData = { positions: [], normals: [], colors: [], bend: [], mask: [] };
  const stem = rgb(FLOWERS.stem);
  const center = rgb(FLOWERS.center);
  const white: [number, number, number] = [1, 1, 1];
  const tri = (pts: [number, number, number][], color: [number, number, number], mask: number, up = true) => {
    const [a, b, c] = pts;
    if (!a || !b || !c) return;
    const n = up
      ? [0, 1, 0]
      : (() => {
          const ux = b[0] - a[0];
          const uz = b[2] - a[2];
          const l = Math.hypot(ux, uz) || 1;
          return [-uz / l, 0.4, ux / l];
        })();
    for (const p of pts) {
      d.positions.push(...p);
      d.normals.push(n[0] ?? 0, n[1] ?? 1, n[2] ?? 0);
      d.colors.push(...color);
      d.bend.push(Math.min(1, Math.max(0, p[1])));
      d.mask.push(mask);
    }
  };
  const r = 0.012;
  for (let k = 0; k < 3; k++) {
    const a0 = (k / 3) * Math.PI * 2;
    const a1 = ((k + 1) / 3) * Math.PI * 2;
    const p0: [number, number, number] = [Math.cos(a0) * r, 0, Math.sin(a0) * r];
    const p1: [number, number, number] = [Math.cos(a1) * r, 0, Math.sin(a1) * r];
    const q0: [number, number, number] = [p0[0] * 0.6, 1, p0[2] * 0.6];
    const q1: [number, number, number] = [p1[0] * 0.6, 1, p1[2] * 0.6];
    tri([p0, p1, q1], stem, 0, false);
    tri([p0, q1, q0], stem, 0, false);
  }
  for (const [side, y] of [
    [1, 0.3],
    [-1, 0.5],
  ] as const) {
    const base: [number, number, number] = [0, y, 0];
    tri([base, [side * 0.05, y + 0.1, 0.022], [side * 0.11, y + 0.16, 0]], stem, 0);
    tri([base, [side * 0.11, y + 0.16, 0], [side * 0.05, y + 0.1, -0.022]], stem, 0);
  }
  const top = 1;
  for (let k = 0; k < petals; k++) {
    const a = (k / petals) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const c: [number, number, number] = [dx * 0.012, top, dz * 0.012];
    const tip: [number, number, number] = [dx * 0.085, top + 0.03, dz * 0.085];
    const s1: [number, number, number] = [dx * 0.045 - dz * 0.032, top + 0.02, dz * 0.045 + dx * 0.032];
    const s2: [number, number, number] = [dx * 0.045 + dz * 0.032, top + 0.02, dz * 0.045 - dx * 0.032];
    tri([c, s1, tip], white, 1);
    tri([c, tip, s2], white, 1);
  }
  for (let k = 0; k < 6; k++) {
    const a0 = (k / 6) * Math.PI * 2;
    const a1 = ((k + 1) / 6) * Math.PI * 2;
    tri(
      [
        [0, top + 0.045, 0],
        [Math.cos(a1) * 0.022, top + 0.025, Math.sin(a1) * 0.022],
        [Math.cos(a0) * 0.022, top + 0.025, Math.sin(a0) * 0.022],
      ],
      center,
      0,
    );
  }
  return d;
}

let flowerBase: BufferGeometry | null = null;

export function flowerGeometry(): BufferGeometry {
  if (flowerBase) return flowerBase;
  const d = flowerData();
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(d.positions, 3));
  g.setAttribute('normal', new Float32BufferAttribute(d.normals, 3));
  g.setAttribute('color', new Float32BufferAttribute(d.colors, 3));
  g.setAttribute('aBend', new Float32BufferAttribute(d.bend, 1));
  g.setAttribute('aBlade', new Float32BufferAttribute(new Array<number>(d.bend.length).fill(0), 1));
  g.setAttribute('aMask', new Float32BufferAttribute(d.mask, 1));
  g.computeBoundingSphere();
  flowerBase = g;
  return g;
}

function flowerBlock(key: string, flowers: readonly Flower[]): InstancedMesh {
  const mesh = new InstancedMesh(flowerGeometry().clone(), flowerMaterial(), flowers.length);
  const dummy = new Object3D();
  const grass = new Float32Array(flowers.length * 2);
  const petal = new Float32Array(flowers.length * 3);
  const color = new Color();
  flowers.forEach((f, i) => {
    dummy.position.set(f.x, f.y, f.z);
    dummy.rotation.set(0, f.turn, 0);
    dummy.scale.set(f.size, f.height, f.size);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    grass[i * 2] = 1;
    grass[i * 2 + 1] = f.phase;
    color.set(FLOWERS.colors[f.color]);
    petal.set([color.r, color.g, color.b], i * 3);
  });
  mesh.geometry.setAttribute('aGrass', new InstancedBufferAttribute(grass, 2));
  mesh.geometry.setAttribute('aPetal', new InstancedBufferAttribute(petal, 3));
  mesh.name = `flowers:${key}`;
  mesh.userData.total = flowers.length;
  mesh.userData.items = flowers;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.computeBoundingSphere();
  return mesh;
}

export function flowerMeshes(flowers: readonly Flower[]): Group | null {
  if (flowers.length === 0) return null;
  const g = new Group();
  g.name = 'flowers';
  for (const block of decorBlocks(flowers))
    g.add(
      flowerBlock(
        block.key,
        [...block.items].sort((a, b) => a.rank - b.rank),
      ),
    );
  return g;
}

const bump = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

export function rockGeometry(): BufferGeometry {
  const base = new IcosahedronGeometry(0.5, ROCKS.detail);
  base.deleteAttribute('uv');
  base.deleteAttribute('normal');
  const g = mergeVertices(base);
  base.dispose();
  const pos = g.getAttribute('position');
  const colors: number[] = [];
  const tone = new Color(ROCKS.color);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const k = 1 + (bump(x, y, z) - 0.5) * 2 * ROCKS.bump;
    const ny = y < 0 ? y * 0.35 : y;
    pos.setXYZ(i, x * k, (ny + 0.5 * 0.35) * k, z * k);
    const shade = 0.78 + 0.3 * Math.min(1, Math.max(0, (ny + 0.2) / 0.7));
    colors.push(tone.r * shade, tone.g * shade, tone.b * shade);
  }
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

export function rockMesh(rocks: readonly Rock[]): InstancedMesh | null {
  if (rocks.length === 0) return null;
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  material.name = 'rock-decor';
  const mesh = new InstancedMesh(rockGeometry(), material, rocks.length);
  const dummy = new Object3D();
  const tint = new Color();
  rocks.forEach((r, i) => {
    dummy.position.set(r.x, r.y - ROCKS.sink * r.size * r.squash, r.z);
    dummy.rotation.set(0, r.turn, 0);
    dummy.scale.set(r.size, r.size * r.squash, r.size * (0.85 + 0.15 * Math.abs(r.tint)));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, tint.setScalar(1 + r.tint * ROCKS.tint));
  });
  mesh.name = 'decor-rocks';
  mesh.userData.items = rocks;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}
