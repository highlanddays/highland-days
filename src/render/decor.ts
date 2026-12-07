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
import { flowerCell } from '../world/props/logic';
import { decorBlocks, FLOWER_COLORS, type Flower, type Lily, type Reed, type Rock } from '../world/nature/decor';
import { flowerMaterial, grassMaterial } from './foliage';

export interface FlowerData {
  positions: number[];
  normals: number[];
  colors: number[];
  uvs: number[];
  bend: number[];
  mask: number[];
}

type V3 = [number, number, number];

const rgb = (hex: string): [number, number, number] => {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
};

export function flowerData(): FlowerData {
  const d: FlowerData = { positions: [], normals: [], colors: [], uvs: [], bend: [], mask: [] };
  const { grid, leaf, stem } = FLOWERS.atlas;
  const size = 1 / grid;
  const vertex = (p: V3, n: V3, uv: [number, number], shade: number, mask: number) => {
    d.positions.push(...p);
    d.normals.push(...n);
    d.uvs.push(...uv);
    d.colors.push(shade, shade, shade);
    d.bend.push(Math.min(1, Math.max(0, p[1])));
    d.mask.push(mask);
  };
  const quad = (corners: [V3, V3, V3, V3], n: V3, cell: number, shade: [number, number], mask = 0) => {
    const [u, v] = flowerCell(cell);
    const uv: [number, number][] = [
      [u, v + size],
      [u + size, v + size],
      [u + size, v],
      [u, v],
    ];
    for (const k of [0, 1, 2, 0, 2, 3]) vertex(corners[k] ?? [0, 0, 0], n, uv[k] ?? [0, 0], k < 2 ? shade[0] : shade[1], mask);
  };
  const w = FLOWERS.stemWidth / 2;
  for (const [ax, az] of [
    [1, 0],
    [0, 1],
  ] as const)
    quad(
      [
        [-ax * w, 0, -az * w],
        [ax * w, 0, az * w],
        [ax * w * 0.7, 1, az * w * 0.7],
        [-ax * w * 0.7, 1, -az * w * 0.7],
      ],
      [az, 0, -ax],
      stem,
      [0.7, 1],
    );
  FLOWERS.leaf.at.forEach((y, i) => {
    const angle = i * Math.PI + 0.7;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const half = FLOWERS.leaf.width / 2;
    const { length, rise } = FLOWERS.leaf;
    quad(
      [
        [dz * half * 0.4, y, -dx * half * 0.4],
        [-dz * half * 0.4, y, dx * half * 0.4],
        [dx * length - dz * half, y + rise, dz * length + dx * half],
        [dx * length + dz * half, y + rise, dz * length - dx * half],
      ].map((p) => [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0] as V3) as [V3, V3, V3, V3],
      [0, 1, 0],
      leaf,
      [0.8, 1],
    );
  });
  const { radius, cup } = FLOWERS.head;
  const [u, v] = flowerCell(0);
  const center: V3 = [0, 1, 0];
  const corners: [V3, [number, number]][] = [
    [
      [-radius, 1 + cup, -radius],
      [u, v],
    ],
    [
      [radius, 1 + cup, -radius],
      [u + size, v],
    ],
    [
      [radius, 1 + cup, radius],
      [u + size, v + size],
    ],
    [
      [-radius, 1 + cup, radius],
      [u, v + size],
    ],
  ];
  corners.forEach(([p, uv], k) => {
    const [q, quv] = corners[(k + 1) % 4] ?? corners[0] ?? [p, uv];
    vertex(center, [0, 1, 0], [u + size / 2, v + size / 2], 1, 1);
    vertex(q, [0, 1, 0], quv, 1, 1);
    vertex(p, [0, 1, 0], uv, 1, 1);
  });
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
  g.setAttribute('uv', new Float32BufferAttribute(d.uvs, 2));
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
  const cells = new Float32Array(flowers.length * 2);
  flowers.forEach((f, i) => {
    dummy.position.set(f.x, f.y, f.z);
    dummy.rotation.set(0, f.turn, 0);
    dummy.scale.set(f.size, f.height, f.size);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    grass[i * 2] = 1;
    grass[i * 2 + 1] = f.phase;
    cells.set(flowerCell(FLOWER_COLORS.indexOf(f.color)), i * 2);
  });
  mesh.geometry.setAttribute('aGrass', new InstancedBufferAttribute(grass, 2));
  mesh.geometry.setAttribute('aCell', new InstancedBufferAttribute(cells, 2));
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
