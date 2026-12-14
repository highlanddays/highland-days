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
import { FLOWERS, LILIES, REEDS, ROCKS } from '../config/world';
import { flowerCell } from '../world/props/logic';
import { decorBlocks, FLOWER_COLORS, type Flower, type Lily, type Reed, type Rock } from '../world/nature/decor';
import { flowerMaterial } from './foliage';

export interface FlowerData {
  positions: number[];
  normals: number[];
  colors: number[];
  uvs: number[];
  bend: number[];
  mask: number[];
}

type V3 = [number, number, number];
type UV = [number, number];

const CELL = 1 / FLOWERS.atlas.grid;

function cards() {
  const d: FlowerData = { positions: [], normals: [], colors: [], uvs: [], bend: [], mask: [] };
  const vertex = (p: V3, n: V3, uv: UV, shade: number, mask: number) => {
    d.positions.push(...p);
    d.normals.push(...n);
    d.uvs.push(...uv);
    d.colors.push(shade, shade, shade);
    d.bend.push(Math.min(1, Math.max(0, p[1])));
    d.mask.push(mask);
  };
  const quad = (corners: [V3, V3, V3, V3], n: V3, cell: number, shade: [number, number], mask = 0, span: UV = [0, 1]) => {
    const [u, v] = flowerCell(cell);
    const bottom = v + CELL * (1 - span[0]);
    const top = v + CELL * (1 - span[1]);
    const uv: UV[] = [
      [u, bottom],
      [u + CELL, bottom],
      [u + CELL, top],
      [u, top],
    ];
    for (const k of [0, 1, 2, 0, 2, 3]) vertex(corners[k] ?? [0, 0, 0], n, uv[k] ?? [0, 0], k < 2 ? shade[0] : shade[1], mask);
  };
  const disc = (cell: number, center: V3, radius: number, rim: number, segments: number, turn = 0) => {
    const [u, v] = flowerCell(cell);
    const mid: UV = [u + CELL / 2, v + CELL / 2];
    const at = (k: number): [V3, UV] => {
      const a = turn + (k / segments) * Math.PI * 2;
      return [
        [Math.cos(a) * radius, rim, Math.sin(a) * radius],
        [mid[0] + (Math.cos(a) * CELL) / 2, mid[1] + (Math.sin(a) * CELL) / 2],
      ];
    };
    for (let k = 0; k < segments; k++) {
      const [p0, uv0] = at(k);
      const [p1, uv1] = at(k + 1);
      vertex(center, [0, 1, 0], mid, 1, 0);
      vertex(p1, [0, 1, 0], uv1, 1, 0);
      vertex(p0, [0, 1, 0], uv0, 1, 0);
    }
  };
  return { d, vertex, quad, disc };
}

export function cardGeometry(d: FlowerData): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(d.positions, 3));
  g.setAttribute('normal', new Float32BufferAttribute(d.normals, 3));
  g.setAttribute('color', new Float32BufferAttribute(d.colors, 3));
  g.setAttribute('uv', new Float32BufferAttribute(d.uvs, 2));
  g.setAttribute('aBend', new Float32BufferAttribute(d.bend, 1));
  g.setAttribute('aBlade', new Float32BufferAttribute(new Array<number>(d.bend.length).fill(0), 1));
  g.setAttribute('aMask', new Float32BufferAttribute(d.mask, 1));
  g.computeBoundingSphere();
  return g;
}

function cardInstances(mesh: InstancedMesh, phases: readonly number[], cells?: readonly UV[]): void {
  const grass = new Float32Array(phases.length * 2);
  const cell = new Float32Array(phases.length * 2);
  phases.forEach((phase, i) => {
    grass[i * 2] = 1;
    grass[i * 2 + 1] = phase;
    cell.set(cells?.[i] ?? [0, 0], i * 2);
  });
  mesh.geometry.setAttribute('aGrass', new InstancedBufferAttribute(grass, 2));
  mesh.geometry.setAttribute('aCell', new InstancedBufferAttribute(cell, 2));
}

export function flowerData(): FlowerData {
  const { d, vertex, quad } = cards();
  const { leaf, stem } = FLOWERS.atlas;
  const w = FLOWERS.stemWidth / 2;
  const blade = (y: number, angle: number, length: number, width: number, rise: number) => {
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const half = width / 2;
    quad(
      [
        [dz * half * 0.4, y, -dx * half * 0.4],
        [-dz * half * 0.4, y, dx * half * 0.4],
        [dx * length - dz * half, y + rise, dz * length + dx * half],
        [dx * length + dz * half, y + rise, dz * length - dx * half],
      ],
      [0, 1, 0],
      leaf,
      [0.8, 1],
    );
  };
  const [u, v] = flowerCell(0);
  const mid: UV = [u + CELL / 2, v + CELL / 2];
  const { radius, cup, sink, segments, tilt } = FLOWERS.head;
  for (const s of FLOWERS.stems) {
    const top: V3 = [s.lean[0], s.height, s.lean[1]];
    for (const [ax, az] of [
      [1, 0],
      [0, 1],
    ] as const)
      quad(
        [
          [-ax * w, 0, -az * w],
          [ax * w, 0, az * w],
          [top[0] + ax * w * 0.7, top[1], top[2] + az * w * 0.7],
          [top[0] - ax * w * 0.7, top[1], top[2] - az * w * 0.7],
        ],
        [az, 0, -ax],
        stem,
        [0.7, 1],
      );
    const r = radius * s.head;
    const cos = Math.cos(tilt * s.face);
    const sin = Math.sin(tilt * s.face);
    const place = (x: number, y: number, z: number): V3 => [top[0] + x, top[1] + y * cos - z * sin, top[2] + y * sin + z * cos];
    const center = place(0, -sink, 0);
    const rim = (k: number): [V3, UV] => {
      const a = (k / segments) * Math.PI * 2;
      return [place(Math.cos(a) * r, cup, Math.sin(a) * r), [mid[0] + (Math.cos(a) * CELL) / 2, mid[1] + (Math.sin(a) * CELL) / 2]];
    };
    for (let k = 0; k < segments; k++) {
      const [p0, uv0] = rim(k);
      const [p1, uv1] = rim(k + 1);
      vertex(center, [0, 1, 0], mid, 1, 1);
      vertex(p1, [0, 1, 0], uv1, 1, 1);
      vertex(p0, [0, 1, 0], uv0, 1, 1);
    }
  }
  FLOWERS.leaf.at.forEach((y, i) => {
    blade(y, i * Math.PI + 0.7, FLOWERS.leaf.length, FLOWERS.leaf.width, FLOWERS.leaf.rise);
  });
  const { count, length, width, rise, y } = FLOWERS.rosette;
  for (let i = 0; i < count; i++) blade(y, (i / count) * Math.PI * 2 + 0.3, length, width, rise);
  return d;
}

let flowerBase: BufferGeometry | null = null;

export function flowerGeometry(): BufferGeometry {
  flowerBase ??= cardGeometry(flowerData());
  return flowerBase;
}

function flowerBlock(key: string, flowers: readonly Flower[]): InstancedMesh {
  const mesh = new InstancedMesh(flowerGeometry().clone(), flowerMaterial(), flowers.length);
  const dummy = new Object3D();
  flowers.forEach((f, i) => {
    dummy.position.set(f.x, f.y, f.z);
    dummy.rotation.set(0, f.turn, 0);
    dummy.scale.set(f.size, f.height, f.size);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  cardInstances(
    mesh,
    flowers.map((f) => f.phase),
    flowers.map((f) => flowerCell(FLOWER_COLORS.indexOf(f.color))),
  );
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

const rockKey = (r: Rock): number => {
  const h = Math.sin(r.x * 12.9898 + r.z * 78.233) * 43758.5453;
  return (r.foot || r.manual ? 0 : 1) + (h - Math.floor(h));
};

export const thinningOrder = (rocks: readonly Rock[]): Rock[] => [...rocks].sort((a, b) => rockKey(a) - rockKey(b));

export function rockMesh(list: readonly Rock[]): InstancedMesh | null {
  if (list.length === 0) return null;
  const rocks = thinningOrder(list);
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
  mesh.userData.total = rocks.length;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

export function reedData(blades: number = REEDS.blades, plumes: number = REEDS.plumes): FlowerData {
  const { d, quad } = cards();
  const { blade, plume, cells, shade } = REEDS;
  const lerp = (r: readonly [number, number], t: number) => r[0] + (r[1] - r[0]) * t;
  const add = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  for (let k = 0; k < blades; k++) {
    const a = (k / blades) * Math.PI * 2 + 0.4;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const lean = lerp(blade.lean, ((k * 7) % blades) / Math.max(1, blades - 1));
    const top = lerp(blade.top, ((k * 37) % 5) / 4);
    const side: V3 = [-dz, 0, dx];
    const w = blade.width / 2;
    const n: V3 = [dx * 0.4, 0.9, dz * 0.4];
    const base: V3 = [0, 0, 0];
    const mid: V3 = [dx * lean * 0.35, top * blade.mid, dz * lean * 0.35];
    const tip: V3 = [dx * lean, top, dz * lean];
    quad([add(base, side, -w), add(base, side, w), add(mid, side, w), add(mid, side, -w)], n, cells.blade, [shade[0], shade[1]], 0, [
      0,
      blade.mid,
    ]);
    quad([add(mid, side, -w), add(mid, side, w), add(tip, side, w), add(tip, side, -w)], n, cells.blade, [shade[1], shade[2]], 0, [
      blade.mid,
      1,
    ]);
  }
  for (let k = 0; k < plumes; k++) {
    const a = (k / Math.max(1, plumes)) * Math.PI * 2 + 1.3;
    const root: V3 = [Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05];
    const h = lerp(plume.stalk, k / Math.max(1, plumes - 1));
    const from = h - plume.length * plume.sink;
    for (const [ax, az] of [
      [1, 0],
      [0, 1],
    ] as const) {
      const side: V3 = [ax, 0, az];
      const n: V3 = [az, 0.3, -ax];
      const s = plume.stem / 2;
      const w = plume.width / 2;
      const lo = add(root, [0, from, 0], 1);
      const hi = add(root, [0, from + plume.length, 0], 1);
      quad([add(root, side, -s), add(root, side, s), add(lo, side, s), add(lo, side, -s)], n, cells.blade, [shade[0], shade[1]]);
      quad([add(lo, side, -w), add(lo, side, w), add(hi, side, w), add(hi, side, -w)], n, cells.plume, [shade[1], shade[2]]);
    }
  }
  return d;
}

let reedBase: BufferGeometry | null = null;

export function reedGeometry(): BufferGeometry {
  reedBase ??= cardGeometry(reedData());
  return reedBase;
}

function reedBlock(key: string, reeds: readonly Reed[]): InstancedMesh {
  const mesh = new InstancedMesh(reedGeometry().clone(), flowerMaterial(), reeds.length);
  const dummy = new Object3D();
  reeds.forEach((r, i) => {
    dummy.position.set(r.x, r.y, r.z);
    dummy.rotation.set(0, r.turn, 0);
    dummy.scale.set(r.size, r.height, r.size);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  cardInstances(
    mesh,
    reeds.map((r) => r.phase),
  );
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

export function lilyPadData(segments: number = LILIES.pad.segments): FlowerData {
  const { d, disc } = cards();
  disc(LILIES.cells.pad, [0, LILIES.pad.center, 0], 0.5, LILIES.pad.rim, segments);
  return d;
}

export function lilyFlowerData(): FlowerData {
  const { d, disc } = cards();
  for (const ring of LILIES.rings)
    disc(LILIES.cells.bloom, [0, ring.base, 0], ring.radius, ring.base + ring.rise, LILIES.segments, ring.turn);
  return d;
}

export function lilyMeshes(lilies: readonly Lily[]): Group | null {
  if (lilies.length === 0) return null;
  const g = new Group();
  g.name = 'lilies';
  const dummy = new Object3D();
  const place = (name: string, data: FlowerData, list: readonly Lily[]) => {
    if (list.length === 0) return;
    const mesh = new InstancedMesh(cardGeometry(data), flowerMaterial(), list.length);
    list.forEach((l, i) => {
      dummy.position.set(l.x, l.y, l.z);
      dummy.rotation.set(0, l.turn, 0);
      dummy.scale.setScalar(l.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    cardInstances(
      mesh,
      list.map(() => 0),
    );
    mesh.name = name;
    mesh.userData.items = list;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.computeBoundingSphere();
    g.add(mesh);
  };
  place('lily-pads', lilyPadData(), lilies);
  place(
    'lily-flowers',
    lilyFlowerData(),
    lilies.filter((l) => l.bloom),
  );
  return g;
}
