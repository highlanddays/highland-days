import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  DoubleSide,
  MeshStandardMaterial,
  Object3D,
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FLOWERS, LILIES, REEDS, ROCKS } from '../config/world';
import { decorBlocks, type Flower, type Lily, type Reed, type Rock } from '../world/nature/decor';
import { flowerMaterial, grassMaterial } from './foliage';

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

export interface PlantData {
  positions: number[];
  normals: number[];
  colors: number[];
  bend: number[];
}

type Vec = [number, number, number];

function plant(): { d: PlantData; tri: (pts: Vec[], colors: Vec[], normal?: Vec) => void } {
  const d: PlantData = { positions: [], normals: [], colors: [], bend: [] };
  return {
    d,
    tri: (pts, colors, normal) => {
      const [a, b, c] = pts;
      if (!a || !b || !c) return;
      const n: Vec =
        normal ??
        (() => {
          const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
          const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
          const x = (u[1] ?? 0) * (v[2] ?? 0) - (u[2] ?? 0) * (v[1] ?? 0);
          const y = (u[2] ?? 0) * (v[0] ?? 0) - (u[0] ?? 0) * (v[2] ?? 0);
          const z = (u[0] ?? 0) * (v[1] ?? 0) - (u[1] ?? 0) * (v[0] ?? 0);
          const l = Math.hypot(x, y, z) || 1;
          return [x / l, Math.abs(y / l) + 0.35, z / l];
        })();
      pts.forEach((p, i) => {
        d.positions.push(...p);
        d.normals.push(...n);
        d.colors.push(...(colors[i] ?? colors[0] ?? [1, 1, 1]));
        d.bend.push(Math.min(1, Math.max(0, p[1])));
      });
    },
  };
}

export function reedData(blades: number = REEDS.blades, cattails: number = REEDS.cattails): PlantData {
  const p = plant();
  const base = new Color(REEDS.color.base);
  const tip = new Color(REEDS.color.tip);
  const head = rgb(REEDS.color.head);
  const at = (t: number): Vec => {
    const c = base.clone().lerp(tip, t);
    return [c.r, c.g, c.b];
  };
  for (let k = 0; k < blades; k++) {
    const a = (k / blades) * Math.PI * 2 + 0.4;
    const lean = 0.1 + (k % 2) * 0.08;
    const top = 0.75 + ((k * 37) % 5) * 0.06;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const w = 0.03;
    const r0: Vec = [-dz * w, 0, dx * w];
    const r1: Vec = [dz * w, 0, -dx * w];
    const m0: Vec = [dx * lean * 0.4 - dz * w * 0.6, top * 0.55, dz * lean * 0.4 + dx * w * 0.6];
    const m1: Vec = [dx * lean * 0.4 + dz * w * 0.6, top * 0.55, dz * lean * 0.4 - dx * w * 0.6];
    const t: Vec = [dx * lean, top, dz * lean];
    p.tri([r0, r1, m1], [at(0), at(0), at(0.55)]);
    p.tri([r0, m1, m0], [at(0), at(0.55), at(0.55)]);
    p.tri([m0, m1, t], [at(0.55), at(0.55), at(1)]);
  }
  for (let k = 0; k < cattails; k++) {
    const a = (k / Math.max(1, cattails)) * Math.PI * 2 + 1.3;
    const ox = Math.cos(a) * 0.05;
    const oz = Math.sin(a) * 0.05;
    const h = 0.92 + k * 0.08;
    const stalk = at(0.4);
    p.tri(
      [
        [ox - 0.008, 0, oz],
        [ox + 0.008, 0, oz],
        [ox + 0.004, h, oz],
      ],
      [at(0), at(0), stalk],
    );
    p.tri(
      [
        [ox, 0, oz - 0.008],
        [ox, 0, oz + 0.008],
        [ox, h, oz + 0.004],
      ],
      [at(0), at(0), stalk],
    );
    const r = 0.026;
    const y0 = h - 0.16;
    for (let s6 = 0; s6 < 6; s6++) {
      const b0 = (s6 / 6) * Math.PI * 2;
      const b1 = ((s6 + 1) / 6) * Math.PI * 2;
      const q0: Vec = [ox + Math.cos(b0) * r, y0, oz + Math.sin(b0) * r];
      const q1: Vec = [ox + Math.cos(b1) * r, y0, oz + Math.sin(b1) * r];
      const u0: Vec = [ox + Math.cos(b0) * r, h, oz + Math.sin(b0) * r];
      const u1: Vec = [ox + Math.cos(b1) * r, h, oz + Math.sin(b1) * r];
      p.tri([q0, q1, u1], [head, head, head]);
      p.tri([q0, u1, u0], [head, head, head]);
      p.tri([u0, u1, [ox, h + 0.02, oz]], [head, head, head], [0, 1, 0]);
    }
  }
  return p.d;
}

let reedBase: BufferGeometry | null = null;

export function reedGeometry(): BufferGeometry {
  if (reedBase) return reedBase;
  const d = reedData();
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(d.positions, 3));
  g.setAttribute('normal', new Float32BufferAttribute(d.normals, 3));
  g.setAttribute('color', new Float32BufferAttribute(d.colors, 3));
  g.setAttribute('aBend', new Float32BufferAttribute(d.bend, 1));
  g.setAttribute('aBlade', new Float32BufferAttribute(new Array<number>(d.bend.length).fill(0), 1));
  g.computeBoundingSphere();
  reedBase = g;
  return g;
}

function reedBlock(key: string, reeds: readonly Reed[]): InstancedMesh {
  const mesh = new InstancedMesh(reedGeometry().clone(), grassMaterial(), reeds.length);
  const dummy = new Object3D();
  const grass = new Float32Array(reeds.length * 2);
  reeds.forEach((r, i) => {
    dummy.position.set(r.x, r.y, r.z);
    dummy.rotation.set(0, r.turn, 0);
    dummy.scale.set(r.size, r.height, r.size);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    grass[i * 2] = 1;
    grass[i * 2 + 1] = r.phase;
  });
  mesh.geometry.setAttribute('aGrass', new InstancedBufferAttribute(grass, 2));
  mesh.name = `reeds:${key}`;
  mesh.userData.total = reeds.length;
  mesh.userData.items = reeds;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.computeBoundingSphere();
  return mesh;
}

export function reedMeshes(reeds: readonly Reed[]): Group | null {
  if (reeds.length === 0) return null;
  const g = new Group();
  g.name = 'reeds';
  for (const block of decorBlocks(reeds))
    g.add(
      reedBlock(
        block.key,
        [...block.items].sort((a, b) => a.rank - b.rank),
      ),
    );
  return g;
}

export function lilyPadData(segments: number = LILIES.segments, notch: number = LILIES.notch): PlantData {
  const p = plant();
  const pad = rgb(LILIES.color.pad);
  const rim = rgb(LILIES.color.rim);
  const up: Vec = [0, 1, 0];
  const span = Math.PI * 2 - notch;
  for (let k = 0; k < segments; k++) {
    const a0 = notch / 2 + (k / segments) * span;
    const a1 = notch / 2 + ((k + 1) / segments) * span;
    const c: Vec = [0, 0.012, 0];
    const o0: Vec = [Math.cos(a0) * 0.5, 0.02, Math.sin(a0) * 0.5];
    const o1: Vec = [Math.cos(a1) * 0.5, 0.02, Math.sin(a1) * 0.5];
    p.tri([c, o1, o0], [pad, rim, rim], up);
  }
  return p.d;
}

export function lilyFlowerData(): PlantData {
  const p = plant();
  const petal = new Color(LILIES.color.petal);
  const white = new Color('#ffffff');
  const center = rgb(LILIES.color.center);
  for (const [ring, count, len, rise, turn] of [
    [0, 8, 0.24, 0.07, 0],
    [1, 6, 0.17, 0.13, 0.35],
  ] as const) {
    const tone = petal.clone().lerp(white, ring * 0.35);
    const c: Vec = [tone.r, tone.g, tone.b];
    const tipC: Vec = [Math.min(1, tone.r + 0.05), Math.min(1, tone.g + 0.08), Math.min(1, tone.b + 0.08)];
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + turn;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const base: Vec = [dx * 0.02, 0.03, dz * 0.02];
      const side1: Vec = [dx * len * 0.5 - dz * 0.05, 0.03 + rise * 0.5, dz * len * 0.5 + dx * 0.05];
      const side2: Vec = [dx * len * 0.5 + dz * 0.05, 0.03 + rise * 0.5, dz * len * 0.5 - dx * 0.05];
      const tip: Vec = [dx * len, 0.03 + rise, dz * len];
      p.tri([base, side1, tip], [c, c, tipC]);
      p.tri([base, tip, side2], [c, tipC, c]);
    }
  }
  for (let k = 0; k < 6; k++) {
    const a0 = (k / 6) * Math.PI * 2;
    const a1 = ((k + 1) / 6) * Math.PI * 2;
    p.tri(
      [
        [0, 0.1, 0],
        [Math.cos(a1) * 0.04, 0.06, Math.sin(a1) * 0.04],
        [Math.cos(a0) * 0.04, 0.06, Math.sin(a0) * 0.04],
      ],
      [center, center, center],
      [0, 1, 0],
    );
  }
  return p.d;
}

const plainGeometry = (d: PlantData) => {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(d.positions, 3));
  g.setAttribute('normal', new Float32BufferAttribute(d.normals, 3));
  g.setAttribute('color', new Float32BufferAttribute(d.colors, 3));
  g.computeBoundingSphere();
  return g;
};

export function lilyMeshes(lilies: readonly Lily[]): Group | null {
  if (lilies.length === 0) return null;
  const g = new Group();
  g.name = 'lilies';
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0, side: DoubleSide });
  material.name = 'lily';
  const dummy = new Object3D();
  const place = (name: string, data: PlantData, list: readonly Lily[], scale: number) => {
    if (list.length === 0) return;
    const mesh = new InstancedMesh(plainGeometry(data), material, list.length);
    list.forEach((l, i) => {
      dummy.position.set(l.x, l.y, l.z);
      dummy.rotation.set(0, l.turn, 0);
      dummy.scale.setScalar(l.size * scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.name = name;
    mesh.userData.items = list;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.computeBoundingSphere();
    g.add(mesh);
  };
  place('lily-pads', lilyPadData(), lilies, 1);
  place(
    'lily-flowers',
    lilyFlowerData(),
    lilies.filter((l) => l.bloom),
    1,
  );
  return g;
}
